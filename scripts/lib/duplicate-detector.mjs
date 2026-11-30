import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STANDARD_HEADINGS = new Set([
  "你将学到什么",
  "先建立直觉",
  "核心知识",
  "AI 产品经理视角",
  "案例拆解",
  "方法论",
  "工作产出示例",
  "常见误区",
  "本节练习",
  "本节作业",
  "自测题",
  "延伸学习",
  "本节小结",
  "阶段定位",
  "适合人群",
  "学习前置条件",
  "学习目标",
  "课程地图",
  "推荐学习方式",
  "阶段核心能力",
  "阶段产出",
  "常见问题",
  "阶段项目说明",
]);

export const DEFAULT_THRESHOLDS = {
  paragraphMinEffectiveChars: 55,
  maskedExactMinEffectiveChars: 45,
  paragraphJaccardError: 0.8,
  clusterMinFiles: 3,
  pairError: {
    lineDice: 0.25,
    shingleJaccard: 0.22,
    shingleContainment: 0.3,
  },
  pairWarning: {
    lineDice: 0.12,
    shingleJaccard: 0.12,
    shingleContainment: 0.18,
  },
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toRel(repoRoot, filePath) {
  return path.relative(repoRoot, filePath).replace(/\\/g, "/");
}

function parseMeta(raw, filePath) {
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  let bodyStartLine = 1;
  let frontmatter = "";
  if (fmMatch) {
    frontmatter = fmMatch[1];
    bodyStartLine = fmMatch[0].split(/\r?\n/).length;
    if (fmMatch[0].endsWith("\n")) bodyStartLine -= 1;
    // Actually count newlines in fmMatch[0]
    bodyStartLine = (fmMatch[0].match(/\r?\n/g) || []).length + 1;
  }
  const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
  const stageTitleMatch = frontmatter.match(/^stageTitle:\s*(.+)$/m);
  const h1Match = raw.match(/^#\s+(.+)$/m);

  const title = titleMatch
    ? titleMatch[1].trim().replace(/^["']|["']$/g, "")
    : h1Match
      ? h1Match[1].trim()
      : path.basename(filePath, ".md");
  const stageTitle = stageTitleMatch
    ? stageTitleMatch[1].trim().replace(/^["']|["']$/g, "")
    : "";
  const h1Title = h1Match ? h1Match[1].trim() : "";

  return {
    title,
    stageTitle,
    h1Title,
    fmEndLine: fmMatch ? (fmMatch[0].match(/\r?\n/g) || []).length : 0,
  };
}

function effectiveLength(text) {
  const matches = text.match(/[\u4e00-\u9fffA-Za-z0-9]/g);
  return matches ? matches.length : 0;
}

function normalizeInline(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function maskTitles(text, meta) {
  let out = text;
  const candidates = [meta.title, meta.h1Title, meta.stageTitle]
    .filter((t) => t && t.length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const candidate of candidates) {
    out = out.replace(new RegExp(escapeRegExp(candidate), "g"), "<LESSON_TITLE>");
  }
  return out;
}

function isNoiseLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^<!--[\s\S]*-->$/.test(trimmed)) return true;
  if (/^\[animation:[^\]]+\]$/.test(trimmed)) return true;
  if (/^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) return true;
  if (/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(类型|答案)：/.test(trimmed)) return true;
  if (/^[A-D]\.\s*(正确|错误)\s*$/.test(trimmed)) return true;
  if (/^```/.test(trimmed)) return true;
  return false;
}

function isStandardHeadingText(headingText) {
  const clean = headingText.trim();
  if (STANDARD_HEADINGS.has(clean)) return true;
  if (/^题目\s*\d+$/.test(clean)) return true;
  return false;
}

function charShingles(text, k = 5) {
  const compact = text
    .replace(/<LESSON_TITLE>/g, "§")
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .toLowerCase();
  const set = new Set();
  if (compact.length < k) {
    if (compact.length > 0) set.add(compact);
    return set;
  }
  for (let i = 0; i <= compact.length - k; i += 1) {
    set.add(compact.slice(i, i + k));
  }
  return set;
}

function jaccard(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const item of small) {
    if (large.has(item)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function containment(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const item of small) {
    if (large.has(item)) inter += 1;
  }
  return inter / small.size;
}

function diceSets(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  return (2 * inter) / (setA.size + setB.size);
}

function extractDocumentFeatures(filePath, repoRoot) {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);
  const meta = parseMeta(raw, filePath);
  const relPath = toRel(repoRoot, filePath);

  let currentSection = "引言";
  let inFrontmatter = lines[0]?.trim() === "---";
  let passedFrontmatter = !inFrontmatter;
  let inCodeFence = false;

  const blocks = [];
  let buf = [];
  let bufStartLine = 0;
  let bufEndLine = 0;
  let bufSection = currentSection;

  const longLinesMasked = new Set();
  const docMaskedSegments = [];

  const flushBlock = () => {
    if (buf.length === 0) return;
    const joined = buf.join(" ");
    const rawNorm = normalizeInline(joined);
    const maskedNorm = normalizeInline(maskTitles(joined, meta));
    const rawEff = effectiveLength(rawNorm);
    const maskedEff = effectiveLength(maskedNorm);

    if (rawEff >= 20) {
      docMaskedSegments.push(maskedNorm);
    }

    // Filter out single-sentence glossary/course link references (< 45 chars) or short tags
    const isShortGlossaryRef =
      rawEff < DEFAULT_THRESHOLDS.maskedExactMinEffectiveChars &&
      (/术语|延伸阅读|参考/.test(rawNorm) || /^[-*]\s+/.test(joined.trim()));

    if (!isShortGlossaryRef && (rawEff >= DEFAULT_THRESHOLDS.maskedExactMinEffectiveChars || maskedEff >= DEFAULT_THRESHOLDS.maskedExactMinEffectiveChars)) {
      blocks.push({
        file: relPath,
        section: bufSection,
        startLine: bufStartLine,
        endLine: bufEndLine,
        rawNorm,
        maskedNorm,
        rawEff,
        maskedEff,
        rawShingles: charShingles(rawNorm, 5),
        maskedShingles: charShingles(maskedNorm, 5),
      });
    }

    buf = [];
    bufStartLine = 0;
    bufEndLine = 0;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const line = lines[i];

    if (inFrontmatter && !passedFrontmatter) {
      if (i > 0 && line.trim() === "---") {
        passedFrontmatter = true;
      }
      continue;
    }

    if (/^\s*```/.test(line)) {
      flushBlock();
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushBlock();
      const headingText = headingMatch[2].trim();
      if (!isStandardHeadingText(headingText) || headingMatch[1].length >= 2) {
        currentSection = headingText;
      }
      continue;
    }

    if (line.trim() === "") {
      flushBlock();
      continue;
    }

    if (isNoiseLine(line)) {
      flushBlock();
      continue;
    }

    const maskedLine = normalizeInline(maskTitles(line, meta));
    if (effectiveLength(maskedLine) >= 15) {
      longLinesMasked.add(maskedLine);
    }

    if (buf.length === 0) {
      bufStartLine = lineNo;
      bufSection = currentSection;
    }
    bufEndLine = lineNo;
    buf.push(line.trim());
  }
  flushBlock();

  const docShingles = charShingles(docMaskedSegments.join(" "), 5);

  return {
    filePath,
    relPath,
    isIndex: path.basename(filePath) === "index.md",
    title: meta.title,
    blocks,
    longLinesMasked,
    docShingles,
  };
}

function previewText(text, max = 80) {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function compareGroup(docs, thresholds) {
  const duplicateParagraphs = [];
  const templateSubstitutions = [];
  const similarPairs = [];
  const warningPairs = [];

  // Map for cluster detection of title-masked identical/near-identical blocks
  const maskedExactClusters = new Map();

  for (let i = 0; i < docs.length; i += 1) {
    const docA = docs[i];

    for (const block of docA.blocks) {
      if (block.maskedEff >= thresholds.maskedExactMinEffectiveChars) {
        const key = block.maskedNorm;
        if (!maskedExactClusters.has(key)) maskedExactClusters.set(key, []);
        maskedExactClusters.get(key).push(block);
      }
    }

    for (let j = i + 1; j < docs.length; j += 1) {
      const docB = docs[j];

      // 1 & 2: Block-level comparisons
      let matchedBlocksCount = 0;
      let bestSample = null;

      for (const bA of docA.blocks) {
        for (const bB of docB.blocks) {
          // Rule 1: duplicate-paragraph (rawNorm)
          if (
            bA.rawEff >= thresholds.paragraphMinEffectiveChars &&
            bB.rawEff >= thresholds.paragraphMinEffectiveChars
          ) {
            const rawExact = bA.rawNorm === bB.rawNorm;
            const rawSim = rawExact ? 1 : jaccard(bA.rawShingles, bB.rawShingles);
            if (rawExact || rawSim >= thresholds.paragraphJaccardError) {
              matchedBlocksCount += 1;
              if (!bestSample || rawSim > bestSample.similarity) {
                bestSample = {
                  similarity: rawSim,
                  preview: previewText(bA.rawNorm, 80),
                  fileA: docA.relPath,
                  linesA: `L${bA.startLine}-${bA.endLine}`,
                  fileB: docB.relPath,
                  linesB: `L${bB.startLine}-${bB.endLine}`,
                };
              }
              duplicateParagraphs.push({
                rule: "duplicate-paragraph",
                similarity: Number(rawSim.toFixed(4)),
                exact: rawExact,
                fileA: docA.relPath,
                sectionA: bA.section,
                linesA: `L${bA.startLine}-${bA.endLine}`,
                fileB: docB.relPath,
                sectionB: bB.section,
                linesB: `L${bB.startLine}-${bB.endLine}`,
                preview: previewText(bA.rawNorm, 80),
              });
              continue;
            }
          }

          // Rule 2: template-substitution (titleMasked differs from raw, or exact >= 45)
          if (
            bA.maskedEff >= thresholds.maskedExactMinEffectiveChars &&
            bB.maskedEff >= thresholds.maskedExactMinEffectiveChars
          ) {
            const maskedExact = bA.maskedNorm === bB.maskedNorm;
            const bothLong =
              bA.maskedEff >= thresholds.paragraphMinEffectiveChars &&
              bB.maskedEff >= thresholds.paragraphMinEffectiveChars;
            const maskedSim = maskedExact
              ? 1
              : bothLong
                ? jaccard(bA.maskedShingles, bB.maskedShingles)
                : 0;

            if (maskedExact || maskedSim >= thresholds.paragraphJaccardError) {
              matchedBlocksCount += 1;
              if (!bestSample || maskedSim > bestSample.similarity) {
                bestSample = {
                  similarity: maskedSim,
                  preview: previewText(bA.maskedNorm, 80),
                  fileA: docA.relPath,
                  linesA: `L${bA.startLine}-${bA.endLine}`,
                  fileB: docB.relPath,
                  linesB: `L${bB.startLine}-${bB.endLine}`,
                };
              }
              templateSubstitutions.push({
                rule: "template-substitution",
                similarity: Number(maskedSim.toFixed(4)),
                exact: maskedExact,
                fileA: docA.relPath,
                sectionA: bA.section,
                linesA: `L${bA.startLine}-${bA.endLine}`,
                fileB: docB.relPath,
                sectionB: bB.section,
                linesB: `L${bB.startLine}-${bB.endLine}`,
                preview: previewText(bA.maskedNorm, 80),
              });
            }
          }
        }
      }

      // Rule 3: Document-pair overall similarity
      const lineDice = diceSets(docA.longLinesMasked, docB.longLinesMasked);
      const shingleJaccard = jaccard(docA.docShingles, docB.docShingles);
      const shingleContainment = containment(docA.docShingles, docB.docShingles);

      const isPairError =
        lineDice >= thresholds.pairError.lineDice ||
        shingleJaccard >= thresholds.pairError.shingleJaccard ||
        shingleContainment >= thresholds.pairError.shingleContainment;

      const isPairWarning =
        !isPairError &&
        (lineDice >= thresholds.pairWarning.lineDice ||
          shingleJaccard >= thresholds.pairWarning.shingleJaccard ||
          shingleContainment >= thresholds.pairWarning.shingleContainment);

      if (isPairError || isPairWarning) {
        const reasons = [];
        const th = isPairError ? thresholds.pairError : thresholds.pairWarning;
        if (lineDice >= th.lineDice) {
          reasons.push(`去课名长行 Dice ${(lineDice * 100).toFixed(1)}% >= ${(th.lineDice * 100).toFixed(0)}%`);
        }
        if (shingleJaccard >= th.shingleJaccard) {
          reasons.push(`5-gram Jaccard ${(shingleJaccard * 100).toFixed(1)}% >= ${(th.shingleJaccard * 100).toFixed(0)}%`);
        }
        if (shingleContainment >= th.shingleContainment) {
          reasons.push(`5-gram 包含度 ${(shingleContainment * 100).toFixed(1)}% >= ${(th.shingleContainment * 100).toFixed(0)}%`);
        }

        const entry = {
          rule: "similar-lesson-pair",
          severity: isPairError ? "ERROR" : "WARNING",
          fileA: docA.relPath,
          titleA: docA.title,
          fileB: docB.relPath,
          titleB: docB.title,
          lineDice: Number(lineDice.toFixed(4)),
          shingleJaccard: Number(shingleJaccard.toFixed(4)),
          shingleContainment: Number(shingleContainment.toFixed(4)),
          matchedBlocksCount,
          reasons,
          sample: bestSample,
        };

        if (isPairError) similarPairs.push(entry);
        else warningPairs.push(entry);
      }
    }
  }

  // Summarize template clusters appearing in >= 3 distinct files
  const templateClusters = [];
  for (const [maskedNorm, occurrences] of maskedExactClusters.entries()) {
    const distinctFiles = new Set(occurrences.map((o) => o.file));
    if (distinctFiles.size >= thresholds.clusterMinFiles) {
      templateClusters.push({
        rule: "template-cluster",
        fileCount: distinctFiles.size,
        preview: previewText(maskedNorm, 80),
        occurrences: occurrences.map((o) => ({
          file: o.file,
          section: o.section,
          lines: `L${o.startLine}-${o.endLine}`,
        })),
      });
    }
  }
  templateClusters.sort((a, b) => b.fileCount - a.fileCount);

  return {
    duplicateParagraphs,
    templateSubstitutions,
    templateClusters,
    similarPairs,
    warningPairs,
  };
}

export function analyzeDuplicates({
  files,
  repoRoot = process.cwd(),
  thresholds = DEFAULT_THRESHOLDS,
  separateIndices = true,
} = {}) {
  const docs = files.map((file) => extractDocumentFeatures(file, repoRoot));
  const groups = separateIndices
    ? [
        { name: "lessons", docs: docs.filter((d) => !d.isIndex) },
        { name: "indices", docs: docs.filter((d) => d.isIndex) },
      ].filter((g) => g.docs.length >= 2)
    : [{ name: "all", docs }];

  const result = {
    thresholds,
    totalFiles: docs.length,
    groups: {},
    errors: {
      duplicateParagraphs: [],
      templateSubstitutions: [],
      templateClusters: [],
      similarPairs: [],
    },
    warnings: {
      similarPairs: [],
    },
    summary: {
      errorCount: 0,
      warningCount: 0,
      maxLineDice: 0,
      maxShingleJaccard: 0,
      maxShingleContainment: 0,
      avgLineDice: 0,
    },
  };

  let allPairCount = 0;
  let sumLineDice = 0;

  for (const group of groups) {
    const groupRes = compareGroup(group.docs, thresholds);
    result.groups[group.name] = {
      fileCount: group.docs.length,
      ...groupRes,
    };

    // Compute pairwise stats across group
    for (let i = 0; i < group.docs.length; i += 1) {
      for (let j = i + 1; j < group.docs.length; j += 1) {
        const dA = group.docs[i];
        const dB = group.docs[j];
        const ld = diceSets(dA.longLinesMasked, dB.longLinesMasked);
        const sj = jaccard(dA.docShingles, dB.docShingles);
        const sc = containment(dA.docShingles, dB.docShingles);
        allPairCount += 1;
        sumLineDice += ld;
        if (ld > result.summary.maxLineDice) result.summary.maxLineDice = Number(ld.toFixed(4));
        if (sj > result.summary.maxShingleJaccard) result.summary.maxShingleJaccard = Number(sj.toFixed(4));
        if (sc > result.summary.maxShingleContainment) result.summary.maxShingleContainment = Number(sc.toFixed(4));
      }
    }

    result.errors.duplicateParagraphs.push(...groupRes.duplicateParagraphs);
    result.errors.templateSubstitutions.push(...groupRes.templateSubstitutions);
    result.errors.templateClusters.push(...groupRes.templateClusters);
    result.errors.similarPairs.push(...groupRes.similarPairs);
    result.warnings.similarPairs.push(...groupRes.warningPairs);
  }

  result.summary.avgLineDice = allPairCount > 0 ? Number((sumLineDice / allPairCount).toFixed(4)) : 0;
  result.summary.errorCount =
    result.errors.duplicateParagraphs.length +
    result.errors.templateSubstitutions.length +
    result.errors.similarPairs.length;
  result.summary.warningCount = result.warnings.similarPairs.length;

  return result;
}

export function formatDuplicateReport(analysis, { maxItems = 15 } = {}) {
  const lines = [];
  const { summary, errors, warnings } = analysis;

  lines.push(
    `跨课重复检测：扫描 ${analysis.totalFiles} 个文件 | 平均去课名长行 Dice ${(summary.avgLineDice * 100).toFixed(1)}% | 最高长行 Dice ${(summary.maxLineDice * 100).toFixed(1)}% | 最高 5-gram Jaccard ${(summary.maxShingleJaccard * 100).toFixed(1)}% | 阻断项 ${summary.errorCount} | 人工复核项 ${summary.warningCount}`,
  );

  if (errors.templateClusters.length > 0) {
    lines.push(`\n[ERROR] 跨多课套版段落簇（共 ${errors.templateClusters.length} 簇，显示前 ${Math.min(maxItems, errors.templateClusters.length)} 簇）：`);
    for (const cluster of errors.templateClusters.slice(0, maxItems)) {
      const locs = cluster.occurrences
        .slice(0, 4)
        .map((o) => `${o.file}:${o.lines}[${o.section}]`)
        .join(", ");
      const more = cluster.occurrences.length > 4 ? ` 等 ${cluster.fileCount} 课` : "";
      lines.push(`- 命中 ${cluster.fileCount} 课 | 摘要：${cluster.preview}`);
      lines.push(`  定位：${locs}${more}`);
    }
  }

  if (errors.similarPairs.length > 0) {
    lines.push(`\n[ERROR] 高相似课程对（共 ${errors.similarPairs.length} 对，显示前 ${Math.min(maxItems, errors.similarPairs.length)} 对）：`);
    const sorted = [...errors.similarPairs].sort((a, b) => b.lineDice - a.lineDice || b.shingleJaccard - a.shingleJaccard);
    for (const pair of sorted.slice(0, maxItems)) {
      lines.push(
        `- ${pair.fileA} <-> ${pair.fileB} | 依据：${pair.reasons.join("；")}${pair.sample ? ` | 示例(${pair.sample.linesA} vs ${pair.sample.linesB})：${pair.sample.preview}` : ""}`,
      );
    }
  }

  if (errors.duplicateParagraphs.length > 0) {
    lines.push(`\n[ERROR] 长段落跨课直接重复（共 ${errors.duplicateParagraphs.length} 处，显示前 ${Math.min(maxItems, errors.duplicateParagraphs.length)} 处）：`);
    for (const item of errors.duplicateParagraphs.slice(0, maxItems)) {
      lines.push(
        `- ${item.fileA}:${item.linesA}[${item.sectionA}] <-> ${item.fileB}:${item.linesB}[${item.sectionB}] | 相似度 ${(item.similarity * 100).toFixed(1)}% | 摘要：${item.preview}`,
      );
    }
  }

  if (errors.templateSubstitutions.length > 0) {
    lines.push(`\n[ERROR] 仅替换课名的套版段落（共 ${errors.templateSubstitutions.length} 处，显示前 ${Math.min(maxItems, errors.templateSubstitutions.length)} 处）：`);
    for (const item of errors.templateSubstitutions.slice(0, maxItems)) {
      lines.push(
        `- ${item.fileA}:${item.linesA}[${item.sectionA}] <-> ${item.fileB}:${item.linesB}[${item.sectionB}] | 去课名相似度 ${(item.similarity * 100).toFixed(1)}% | 摘要：${item.preview}`,
      );
    }
  }

  if (warnings.similarPairs.length > 0) {
    lines.push(`\n[WARNING] 需人工复核的中等相似课程对（共 ${warnings.similarPairs.length} 对）：`);
    for (const pair of warnings.similarPairs.slice(0, maxItems)) {
      lines.push(
        `- ${pair.fileA} <-> ${pair.fileB} | 指标：长行 Dice ${(pair.lineDice * 100).toFixed(1)}%，5-gram Jaccard ${(pair.shingleJaccard * 100).toFixed(1)}%，包含度 ${(pair.shingleContainment * 100).toFixed(1)}% | 依据：${pair.reasons.join("；")}`,
      );
    }
  }

  return lines.join("\n");
}

function collectMarkdown(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...collectMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) result.push(full);
  }
  return result.sort((a, b) => a.localeCompare(b));
}

// CLI entry
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes("--json");
  const repoRoot = process.cwd();
  const dirIndex = args.indexOf("--dir");
  const filesIndex = args.indexOf("--files");

  let files = [];
  if (filesIndex >= 0) {
    for (let k = filesIndex + 1; k < args.length; k += 1) {
      if (args[k].startsWith("--")) break;
      files.push(path.resolve(repoRoot, args[k]));
    }
  } else {
    const targetDir = dirIndex >= 0 && args[dirIndex + 1] ? args[dirIndex + 1] : "content/course";
    files = collectMarkdown(path.resolve(repoRoot, targetDir));
  }

  const analysis = analyzeDuplicates({ files, repoRoot, separateIndices: filesIndex < 0 });
  if (jsonOutput) {
    console.log(JSON.stringify(analysis, null, 2));
  } else {
    console.log(formatDuplicateReport(analysis));
  }

  if (analysis.summary.errorCount > 0) {
    process.exit(1);
  }
}
