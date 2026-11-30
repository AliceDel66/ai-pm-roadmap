import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeDuplicates, formatDuplicateReport } from './lib/duplicate-detector.mjs';

const root = process.cwd();
const wordSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });

// 防空壳硬底线（仅防未填写骨架，不鼓励为凑字数堆砌通用段落）
const hardFloors = {
  courseLesson: 800,
  courseProjectLesson: 1000,
  stage06Lesson: 1000,
  stageIndex: 400,
  project: 2000,
  projectImages: 8,
  template: 800,
  glossary: 200,
  complexGlossary: 300,
};

// 推荐篇幅提示线（低于此值仅输出人工复核建议，不阻断审核）
const recommendedFloors = {
  courseLesson: 1800,
  courseProjectLesson: 2200,
  stage06Lesson: 2400,
  stageIndex: 800,
};

const complexGlossaryTerms = new Set([
  'context-window.md',
  'embedding.md',
  'vector-database.md',
  'rag.md',
  'agent.md',
  'workflow.md',
  'fine-tuning.md',
  'function-calling.md',
  'multi-modal.md',
  'prompt-injection.md',
  'tool-calling.md',
  'knowledge-base.md',
  'retrieval.md',
  'guardrails.md',
]);

const STOP_WORDS = new Set([
  '的', '了', '和', '与', '及', '在', '把', '为', '对', '从', '到', '中', '上', '下', '里', '内', '外',
  '一', '一个', '一份', '一种', '一张', '一套', '一组', '一项', '一些', '三', '五', '1', '2', '3', '5',
  '理解', '掌握', '能够', '能', '会', '知道', '学会', '完成', '写出', '输出', '形成', '补充', '展示',
  '建立', '区分', '识别', '制定', '综合', '运用', '结合', '准备', '整理', '分析', '说明', '设计',
  '进行', '使用', '需要', '自己', '真实', '基本', '核心', '常见', '主要', '相关', '如何', '什么',
  '怎么', '哪些', '为什么', '是否', '可以', '通过', '不同', '完整', '初稿', '工作', '方法', '能力',
  '产品', '经理', 'ai', 'pm', '项目', '场景', '系统', '模型', '基础', '学习', '阶段', '课程', '文档',
  '内容', '流程', '功能', '问题', '方案', '材料', '清单', '表格', '表', '图', '卡', '点', '第',
  '放入', '用于', '不是', '能写', '之间', '中的', '涉及', '意义', '东西', '概念的',
]);

const SYNONYM_GROUPS = [
  ['评估', '评测', '评价', '打分', '测试集', '验收'],
  ['流程图', '状态图', '流转图', '状态机', '链路图', '泳道图', '流程'],
  ['风险', '风控', '合规', '安全', '越权', '幻觉', '兜底'],
  ['作品集', '项目展示', '面试作品', '落地方案', '项目材料', '作品'],
  ['学习计划', '行动路线', '补齐路线', '成长计划', '行动表', '30天', '90天'],
  ['自评', '短板诊断', '评分', '短板'],
  ['调研', '访谈', '研究'],
  ['需求', '诉求', '痛点', '验收'],
  ['接口', 'api', '契约'],
  ['成本', '费用', '预算', '单价', 'token', '算力'],
  ['商业化', '定价', '收费', '订阅', '积分', '毛利', '付费', '转化'],
  ['权限', 'rbac', '隔离', '密级'],
  ['对照表', '对比表', '分析表', '拆解表', '评估表', '矩阵', '差异'],
  ['协作', '研发', '算法', '联调', '工程', '技术'],
  ['看板', '指标', '埋点', '监控'],
  ['原型', '页面', '交互', '线框'],
  ['体验', '可用性', '痛点', '交互', '实测'],
  ['价值', '收益', '提效', 'roi'],
  ['结构', '框架', '模块', '大纲'],
  ['笔记', '总结', '拆解', '分析'],
  ['罗列', '堆砌', '拼盘', '照抄', '截图'],
  ['启发', '借鉴', '改进', '取舍'],
  ['边界', '能力边界', '失效模式', '分工', '局限'],
  ['流式响应', '流式输出', '流式', 'sse', '首字'],
  ['模型接入', '网关', '路由', '接入'],
  ['擅长', '适合', '适用', '胜任'],
];

function expandSynonyms(term) {
  const out = new Set([term]);
  for (const group of SYNONYM_GROUPS) {
    if (group.some((g) => term.includes(g) || g.includes(term))) {
      for (const g of group) out.add(g);
    }
  }
  return [...out];
}

function listMarkdownFiles(dir) {
  const result = [];
  if (!fs.existsSync(dir)) return result;
  for (const name of fs.readdirSync(dir)) {
    const filePath = path.join(dir, name);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) result.push(...listMarkdownFiles(filePath));
    if (stat.isFile() && name.endsWith('.md')) result.push(filePath);
  }
  return result.sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

function splitMarkdown(raw) {
  const match = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  if (!match) return { frontmatter: '', body: raw };
  return { frontmatter: match[0], body: raw.slice(match[0].length) };
}

function parseFrontmatterMeta(frontmatter) {
  const getList = (key) => {
    const m = frontmatter.match(new RegExp(`^${key}:\\s*\\r?\\n((?:\\s+-\\s+.+\\r?\\n?)+)`, 'm'));
    if (!m) return [];
    return m[1]
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/^-\s+/, '').trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  };
  const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
  const statusMatch = frontmatter.match(/^status:\s*(.+)$/m);
  return {
    title: titleMatch ? titleMatch[1].trim().replace(/^['"]|['"]$/g, '') : '',
    status: statusMatch ? statusMatch[1].trim().replace(/^['"]|['"]$/g, '').toLowerCase() : 'published',
    objectives: getList('objectives'),
    deliverables: getList('deliverables'),
  };
}

function chineseCount(text) {
  return (text.match(/[\u4e00-\u9fff]/g) || []).length;
}

function hasAll(text, sections) {
  return sections.every((section) => text.includes(section));
}

function relative(filePath) {
  return path.relative(root, filePath).replace(/\\/g, '/');
}

function extractSections(body) {
  const map = new Map();
  for (const part of body.split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n');
    if (nl === -1) continue;
    map.set(part.slice(0, nl).trim(), part.slice(nl + 1));
  }
  return map;
}

function extractTopicTerms(text) {
  const terms = new Set();
  for (const seg of wordSegmenter.segment(text.toLowerCase())) {
    if (!seg.isWordLike) continue;
    const w = seg.segment.trim();
    if (w.length < 2 && !/^[a-z0-9]+$/.test(w)) continue;
    if (STOP_WORDS.has(w) || /^\d+$/.test(w)) continue;
    terms.add(w);
  }
  return [...terms];
}

function normCompact(text, title) {
  let out = text;
  if (title) {
    out = out.replace(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '');
  }
  return out.replace(/\s+/g, '').toLowerCase();
}

function hitTerm(term, compactText) {
  return expandSynonyms(term).some((syn) => compactText.includes(syn));
}

export function auditObjectiveAlignment(frontmatter, body) {
  const { title, objectives, deliverables } = parseFrontmatterMeta(frontmatter);
  const secs = extractSections(body);
  const explainCompact = normCompact(
    ['你将学到什么', '核心知识', 'AI 产品经理视角', '案例拆解', '方法论']
      .map((k) => secs.get(k) || '')
      .join('\n'),
    title,
  );
  const practiceCompact = normCompact(
    ['工作产出示例', '本节练习', '本节作业', '自测题']
      .map((k) => secs.get(k) || '')
      .join('\n'),
    title,
  );
  const outputCompact = normCompact(
    ['工作产出示例', '本节练习', '本节作业']
      .map((k) => secs.get(k) || '')
      .join('\n'),
    title,
  );

  const errors = [];
  const warnings = [];

  if (objectives.length < 2) {
    errors.push(`frontmatter objectives 少于 2 条（当前 ${objectives.length} 条）`);
  }
  if (deliverables.length < 1) {
    errors.push('frontmatter 缺少 deliverables');
  }

  for (const obj of objectives) {
    const terms = extractTopicTerms(obj);
    if (!terms.length) continue;
    const eHits = terms.filter((t) => hitTerm(t, explainCompact)).length;
    const pHits = terms.filter((t) => hitTerm(t, practiceCompact)).length;
    if (eHits === 0 || pHits === 0) {
      errors.push(`学习目标未落地: "${obj}" [${terms.join(',')}]（讲解命中 ${eHits}/${terms.length}，练习/自测命中 ${pHits}/${terms.length}）`);
    } else if (eHits / terms.length < 0.3 || pHits / terms.length < 0.3) {
      warnings.push(`学习目标对齐偏弱: "${obj}"（讲解 ${(eHits / terms.length * 100).toFixed(0)}%，练习/自测 ${(pHits / terms.length * 100).toFixed(0)}%）`);
    }
  }

  for (const del of deliverables) {
    const terms = extractTopicTerms(del);
    if (!terms.length) continue;
    const oHits = terms.filter((t) => hitTerm(t, outputCompact)).length;
    if (oHits === 0) {
      errors.push(`交付物未落地: "${del}" [${terms.join(',')}]（产出区命中 0/${terms.length}）`);
    } else if (oHits / terms.length < 0.3) {
      warnings.push(`交付物对齐偏弱: "${del}"（产出区命中 ${(oHits / terms.length * 100).toFixed(0)}%）`);
    }
  }

  return { errors, warnings };
}

function validateQuizSection(body, filePath, checkFn) {
  const start = body.indexOf('## 自测题');
  if (start === -1) return;
  const tail = body.slice(start);
  const nextSection = tail.slice('## 自测题'.length).search(/\n## (延伸学习|本节小结)/);
  const quizSection = nextSection === -1 ? tail : tail.slice(0, '## 自测题'.length + nextSection);
  const questionBlocks = quizSection
    .replace(/^## 自测题\s*/, '')
    .split(/\n(?=### 题目 \d+)/)
    .map((block) => block.trim())
    .filter(Boolean);

  checkFn(questionBlocks.length >= 5, filePath, `自测题数量 ${questionBlocks.length} 少于 5 道`);

  questionBlocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const label = lines[0]?.replace(/^###\s*/, '') || `题目 ${idx + 1}`;
    const typeLine = lines.find((line) => line.startsWith('类型：'));
    const questionLine = lines.find((line) => line.startsWith('问题：'));
    const answerLine = lines.find((line) => line.startsWith('答案：'));
    const explanationLine = lines.find((line) => line.startsWith('解析：'));

    checkFn(Boolean(typeLine), filePath, `${label} 缺少“类型：”`);
    checkFn(Boolean(questionLine), filePath, `${label} 缺少“问题：”`);
    checkFn(Boolean(answerLine), filePath, `${label} 缺少“答案：”`);
    checkFn(Boolean(explanationLine), filePath, `${label} 缺少“解析：”`);

    if (typeLine && /单选|多选|判断/.test(typeLine)) {
      const options = lines.filter((line) => /^[A-D]\.\s+/.test(line));
      const minOpts = typeLine.includes('判断') ? 2 : 4;
      checkFn(options.length >= minOpts, filePath, `${label} 选项不足 ${minOpts} 个`);
    }
  });
}

function runAuditCli() {
  const failures = [];
  const warnings = [];
  const report = [];

  function check(condition, filePath, message) {
    if (!condition) failures.push(`${relative(filePath)} - ${message}`);
  }

  const courseFiles = listMarkdownFiles(path.join(root, 'content', 'course'));
  const projectFiles = listMarkdownFiles(path.join(root, 'content', 'projects'));
  const templateFiles = listMarkdownFiles(path.join(root, 'content', 'templates'));
  const glossaryFiles = listMarkdownFiles(path.join(root, 'content', 'glossary'));

  let draftCount = 0;

  report.push(`课程 Markdown 数量：${courseFiles.length}`);
  for (const file of courseFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const { frontmatter, body } = splitMarkdown(raw);
    const { status } = parseFrontmatterMeta(frontmatter);
    const isDraft = status === 'draft';
    if (isDraft) draftCount += 1;

    const count = chineseCount(body);
    const isIndex = path.basename(file) === 'index.md';
    const isStage06 = relative(file).includes('stage-06-real-projects/');
    const isStageProject = path.basename(file).includes('stage-project');

    const hardMin = isIndex
      ? hardFloors.stageIndex
      : isStage06
        ? hardFloors.stage06Lesson
        : isStageProject
          ? hardFloors.courseProjectLesson
          : hardFloors.courseLesson;
    const recMin = isIndex
      ? recommendedFloors.stageIndex
      : isStage06
        ? recommendedFloors.stage06Lesson
        : isStageProject
          ? recommendedFloors.courseProjectLesson
          : recommendedFloors.courseLesson;

    check(frontmatter.trim().startsWith('---'), file, '缺少 frontmatter');
    check(!frontmatter.includes('## '), file, 'frontmatter 疑似混入正文标题');

    if (isDraft) {
      warnings.push(`${relative(file)} - 处于建设中（status: draft），暂不阻断完成态校验（当前 ${count} 中文字）`);
      continue;
    }

    check(count >= hardMin, file, `中文字符数 ${count} 低于防空壳底线 ${hardMin}`);
    if (count < recMin) {
      warnings.push(`${relative(file)} - 中文字符数 ${count} 低于推荐篇幅 ${recMin}（请确认内容已讲透而非凑字）`);
    }

    if (!isIndex) {
      check(
        hasAll(body, ['## 你将学到什么', '## 先建立直觉', '## 核心知识', '## AI 产品经理视角', '## 案例拆解', '## 方法论', '## 常见误区', '## 本节练习', '## 本节作业', '## 自测题', '## 延伸学习', '## 本节小结']),
        file,
        '课程结构不完整',
      );
      validateQuizSection(body, file, check);
      const alignment = auditObjectiveAlignment(frontmatter, body);
      for (const err of alignment.errors) failures.push(`${relative(file)} - ${err}`);
      for (const warn of alignment.warnings) warnings.push(`${relative(file)} - ${warn}`);
    } else {
      check(hasAll(body, ['## 阶段定位', '## 适合人群', '## 学习目标', '## 课程地图', '## 推荐学习方式', '## 阶段产出', '## 阶段项目说明']), file, '阶段首页结构不完整');
    }
  }

  if (draftCount > 0) {
    report.push(`建设中课程（status: draft）：${draftCount}`);
  }

  report.push(`实战项目 Markdown 数量：${projectFiles.length}`);
  for (const file of projectFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const { body } = splitMarkdown(raw);
    const count = chineseCount(body);
    const placeholderImages = (body.match(/图片占位：/g) || []).length;
    const generatedImages = (body.match(/!\[[^\]]*\]\(\/images\/generated\/[^)]+\)/g) || []).length;
    const totalImages = placeholderImages + generatedImages;
    check(count >= hardFloors.project, file, `中文字符数 ${count} 低于防空壳底线 ${hardFloors.project}`);
    check(totalImages >= hardFloors.projectImages, file, `图片资源（占位或已生成） ${totalImages} 少于 ${hardFloors.projectImages}`);
    check(hasAll(body, ['## 项目概述', '## 适合学习阶段', '## 项目背景', '## 目标用户', '## 用户痛点', '## 产品目标', '## MVP 范围', '## 核心功能清单', '## 页面结构', '## 用户流程', '## AI 能力点', '## 技术协作点', '## 数据指标设计', '## PRD 大纲', '## 原型设计说明', '## Prompt 设计', '## 风险与边界', '## 迭代方向', '## 作品集产出', '## 项目作业', '## 检查清单']), file, '项目教程结构不完整');
  }

  report.push(`模板 Markdown 数量：${templateFiles.length}`);
  for (const file of templateFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const { body } = splitMarkdown(raw);
    const count = chineseCount(body);
    check(count >= hardFloors.template, file, `中文字符数 ${count} 低于防空壳底线 ${hardFloors.template}`);
    check(hasAll(body, ['## 模板用途', '## 适用场景', '## 使用前准备', '## 使用方法', '## 模板正文', '## 填写示例', '## 常见错误', '## 检查清单']), file, '模板结构不完整');
  }

  report.push(`术语 Markdown 数量：${glossaryFiles.length}`);
  for (const file of glossaryFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const { body } = splitMarkdown(raw);
    const count = chineseCount(body);
    const minimum = complexGlossaryTerms.has(path.basename(file)) ? hardFloors.complexGlossary : hardFloors.glossary;
    check(count >= minimum, file, `中文字符数 ${count} 低于防空壳底线 ${minimum}`);
    check(hasAll(body, ['## 新手解释', '## 专业解释', '## AI 产品经理需要知道什么', '## 产品场景', '## 需求设计影响', '## 技术协作问题', '## 常见误区', '## 相关术语']), file, '术语结构不完整');
  }

  const courseDuplicateAnalysis = analyzeDuplicates({ files: courseFiles, repoRoot: root });
  report.push(formatDuplicateReport(courseDuplicateAnalysis));

  if (courseDuplicateAnalysis.summary.errorCount > 0) {
    failures.push(`课程目录存在 ${courseDuplicateAnalysis.summary.errorCount} 项跨课重复阻断问题（详见上方重复检测报告）`);
  }

  // 对 projects/templates/glossary 给出非阻断重复度提示，方便后续分批治理
  const otherDirs = [
    { label: 'projects', files: projectFiles },
    { label: 'templates', files: templateFiles },
    { label: 'glossary', files: glossaryFiles },
  ];
  const otherSummaries = otherDirs.map(({ label, files }) => {
    const res = analyzeDuplicates({ files, repoRoot: root, separateIndices: false });
    return `${label}(${files.length}篇): 平均长行 Dice ${(res.summary.avgLineDice * 100).toFixed(1)}%，阻断线索 ${res.summary.errorCount}`;
  });
  report.push(`非阻断历史待治理目录重复度参考：${otherSummaries.join(' | ')}`);

  console.log(report.join('\n'));

  if (warnings.length > 0) {
    console.log(`\n人工复核提示（${warnings.length} 条，不阻断审核）：`);
    for (const warning of warnings) console.log(`- ${warning}`);
  }

  if (failures.length > 0) {
    console.log('\n内容审计未通过：');
    for (const failure of failures) console.log(`- ${failure}`);
    process.exit(1);
  }

  console.log('\n内容审计通过：所有课程、项目、模板、术语结构完整，学习目标对齐，且课程跨课重复检测达标。');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runAuditCli();
}
