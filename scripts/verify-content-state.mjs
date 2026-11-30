import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeDuplicates, formatDuplicateReport } from "./lib/duplicate-detector.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const contentTargets = [
  "content/course",
  "content/projects",
  "content/templates",
  "content/glossary",
];

const animationIndexPath = path.join(repoRoot, "src/data/animations/index.ts");
const animationPattern = /^\s*\[animation:([^\]]+)\]\s*$/gm;
const generatedImagePattern = /!\[[^\]]*\]\((\/images\/generated\/[^)\s]+?\.png)(?:\s+"[^"]*")?\)/g;

async function collectMarkdownFiles(targets) {
  const files = [];

  async function walk(currentPath) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(currentPath, entry.name);

      if (entry.isDirectory()) {
        await walk(entryPath);
        continue;
      }

      if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(entryPath);
      }
    }
  }

  for (const target of targets) {
    await walk(path.join(repoRoot, target));
  }

  return files.sort((left, right) => left.localeCompare(right));
}

async function getRegisteredAnimationIds() {
  const source = await fs.readFile(animationIndexPath, "utf8");
  const ids = new Set();
  const registryKeyPattern = /["']([^"']+)["']\s*:/g;
  let match;

  while ((match = registryKeyPattern.exec(source)) !== null) {
    ids.add(match[1]);
  }

  return ids;
}

function extractAnimationIds(markdown) {
  const ids = [];
  let match;
  animationPattern.lastIndex = 0;

  while ((match = animationPattern.exec(markdown)) !== null) {
    ids.push(match[1].trim());
  }

  return ids;
}

function normalizeBlock(block) {
  return block
    .replace(/<!--([\s\S]*?)-->/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isComparableBlock(block) {
  if (block.length < 80) {
    return false;
  }

  if (/^#{1,6}\s/.test(block)) {
    return false;
  }

  if (/^\[animation:[^\]]+\]$/.test(block)) {
    return false;
  }

  if (/^!\[[^\]]*\]\([^)]*\)$/.test(block)) {
    return false;
  }

  return true;
}

function findDuplicateBlocks(markdown) {
  const seen = new Map();
  const duplicates = [];
  const blocks = markdown.split(/\n\s*\n/g);

  blocks.forEach((block, index) => {
    const normalized = normalizeBlock(block);

    if (!isComparableBlock(normalized)) {
      return;
    }

    if (seen.has(normalized)) {
      duplicates.push({
        firstBlock: seen.get(normalized),
        repeatedBlock: index + 1,
        preview: normalized.slice(0, 120),
      });
      return;
    }

    seen.set(normalized, index + 1);
  });

  return duplicates;
}

function toRelativePath(filePath) {
  return path.relative(repoRoot, filePath).replace(/\\/g, "/");
}

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

const markdownFiles = await collectMarkdownFiles(contentTargets);
const courseMarkdownFiles = await collectMarkdownFiles(["content/course"]);
const registeredAnimationIds = await getRegisteredAnimationIds();

const missingAnimations = [];
const unknownAnimations = [];
const duplicateBlocks = [];
const missingImages = [];
const unfinishedTodos = [];
let animationPlaceholderCount = 0;

for (const filePath of markdownFiles) {
  const markdown = await fs.readFile(filePath, "utf8");
  const relativePath = toRelativePath(filePath);
  const animationIds = extractAnimationIds(markdown);

  animationPlaceholderCount += animationIds.length;

  if (animationIds.length === 0) {
    missingAnimations.push(relativePath);
  }

  for (const animationId of animationIds) {
    if (!registeredAnimationIds.has(animationId)) {
      unknownAnimations.push({ file: relativePath, animationId });
    }
  }

  const duplicates = findDuplicateBlocks(markdown);
  for (const duplicate of duplicates) {
    duplicateBlocks.push({ file: relativePath, ...duplicate });
  }

  generatedImagePattern.lastIndex = 0;
  let imgMatch;
  while ((imgMatch = generatedImagePattern.exec(markdown)) !== null) {
    const publicRel = imgMatch[1].replace(/^\/+/, "");
    const absImgPath = path.join(repoRoot, "public", publicRel);
    if (!(await fileExists(absImgPath))) {
      missingImages.push({ file: relativePath, imageUrl: imgMatch[1] });
    }
  }

  if (markdown.includes("<!-- TODO:")) {
    unfinishedTodos.push(relativePath);
  }
}

const duplicateAnalysis = analyzeDuplicates({
  files: courseMarkdownFiles,
  repoRoot,
});

console.log(`Checked ${markdownFiles.length} markdown files.`);
console.log(`Found ${animationPlaceholderCount} animation placeholders.`);
console.log(`Registered ${registeredAnimationIds.size} animation ids.`);
console.log(formatDuplicateReport(duplicateAnalysis));

if (missingAnimations.length > 0) {
  console.error("\nFiles missing animation placeholders:");
  for (const file of missingAnimations) {
    console.error(`- ${file}`);
  }
}

if (unknownAnimations.length > 0) {
  console.error("\nUnknown animation ids:");
  for (const item of unknownAnimations) {
    console.error(`- ${item.file}: ${item.animationId}`);
  }
}

if (duplicateBlocks.length > 0) {
  console.error("\nDuplicate long blocks inside files:");
  for (const item of duplicateBlocks) {
    console.error(
      `- ${item.file}: block ${item.repeatedBlock} repeats block ${item.firstBlock} (${item.preview}...)`,
    );
  }
}

if (missingImages.length > 0) {
  console.error("\nMissing local image files referenced by markdown:");
  for (const item of missingImages) {
    console.error(`- ${item.file}: ${item.imageUrl}`);
  }
}

if (unfinishedTodos.length > 0) {
  console.error("\nFiles still containing scaffold TODO markers:");
  for (const file of unfinishedTodos) {
    console.error(`- ${file}`);
  }
}

const hasErrors =
  missingAnimations.length > 0 ||
  unknownAnimations.length > 0 ||
  duplicateBlocks.length > 0 ||
  missingImages.length > 0 ||
  unfinishedTodos.length > 0 ||
  duplicateAnalysis.summary.errorCount > 0;

if (hasErrors) {
  process.exit(1);
}

console.log("Content state verification passed.");
