import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dryRun = process.argv.includes("--dry-run");
const contentDirs = [
  path.join(root, "content", "course"),
  path.join(root, "content", "projects"),
  path.join(root, "content", "templates"),
  path.join(root, "content", "glossary"),
];

function listMarkdownFiles(dir) {
  const result = [];
  if (!fs.existsSync(dir)) return result;

  for (const name of fs.readdirSync(dir)) {
    const filePath = path.join(dir, name);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) result.push(...listMarkdownFiles(filePath));
    if (stat.isFile() && name.endsWith(".md")) result.push(filePath);
  }

  return result.sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function relative(filePath) {
  return path.relative(root, filePath).replace(/\\/g, "/");
}

function titleFromMarkdown(raw, filePath) {
  const frontmatterTitle = raw.match(/^title:\s*(.+)$/m);
  if (frontmatterTitle) {
    return frontmatterTitle[1].trim().replace(/^['"]|['"]$/g, "");
  }

  const h1 = raw.match(/^#\s+(.+)$/m);
  if (h1) return h1[1].trim();

  return path.basename(filePath, ".md");
}

function animationFor(filePath, raw) {
  const rel = relative(filePath).toLowerCase();
  const title = titleFromMarkdown(raw, filePath).toLowerCase();
  const text = `${rel} ${title}`;

  if (text.includes("traditional-pm") || text.includes("ai-pm-vs") || text.includes("skill-model")) {
    return "traditional-pm-vs-ai-pm";
  }
  if (text.includes("user-research") || text.includes("用户调研")) {
    return "user-research-flow";
  }
  if (text.includes("requirement") || text.includes("需求")) {
    return "requirement-analysis-flow";
  }
  if (text.includes("competitive") || text.includes("竞品")) {
    return "competitive-analysis-flow";
  }
  if (text.includes("prd")) return "prd-writing-flow";
  if (text.includes("prototype") || text.includes("user-flow") || text.includes("原型")) {
    return "prototype-flow";
  }
  if (text.includes("streaming") || text.includes("流式")) {
    return "streaming-response-flow";
  }
  if (
    text.includes("prompt") ||
    text.includes("temperature") ||
    text.includes("top-p") ||
    text.includes("llm-basics")
  ) {
    return "prompt-flow";
  }
  if (
    text.includes("rag") ||
    text.includes("knowledge") ||
    text.includes("retrieval") ||
    text.includes("rerank") ||
    text.includes("chunk") ||
    text.includes("embedding") ||
    text.includes("vector")
  ) {
    return "rag-flow";
  }
  if (
    text.includes("agent") ||
    text.includes("workflow") ||
    text.includes("function-calling") ||
    text.includes("tool-calling")
  ) {
    return "agent-flow";
  }
  if (text.includes("evaluation") || text.includes("评估") || text.includes("dataset") || text.includes("fine-tuning")) {
    return "model-evaluation-flow";
  }
  if (text.includes("api") || text.includes("interface") || text.includes("model-integration") || text.includes("接口")) {
    return "api-call-flow";
  }
  if (text.includes("database") || text.includes("data-structure") || text.includes("数据库")) {
    return "database-design-flow";
  }
  if (
    text.includes("log") ||
    text.includes("monitor") ||
    text.includes("cache") ||
    text.includes("rate-limit") ||
    text.includes("latency")
  ) {
    return "logs-monitoring-flow";
  }
  if (text.includes("model-cost") || text.includes("cost") || text.includes("token") || text.includes("成本")) {
    return "cost-optimization-flow";
  }
  if (text.includes("image") || text.includes("multi-modal") || text.includes("图片") || text.includes("多模态")) {
    return "ai-image-generation-flow";
  }
  if (text.includes("customer") || text.includes("handoff") || text.includes("客服")) {
    return "customer-service-flow";
  }
  if (text.includes("commercial") || text.includes("saas") || text.includes("商业化")) {
    return "commercialization-funnel";
  }
  if (text.includes("growth") || text.includes("retention") || text.includes("增长") || text.includes("留存")) {
    return "growth-retention-flow";
  }
  if (text.includes("metric") || text.includes("data-metrics") || text.includes("指标")) {
    return "metrics-analysis-flow";
  }
  if (
    text.includes("risk") ||
    text.includes("compliance") ||
    text.includes("safety") ||
    text.includes("guardrails") ||
    text.includes("hallucination") ||
    text.includes("moderation") ||
    text.includes("风险") ||
    text.includes("安全") ||
    text.includes("合规")
  ) {
    return "risk-compliance-flow";
  }
  if (
    text.includes("portfolio") ||
    text.includes("interview") ||
    text.includes("career") ||
    text.includes("retrospective") ||
    text.includes("作品集") ||
    text.includes("面试") ||
    text.includes("职业")
  ) {
    return "portfolio-building-flow";
  }

  return "ai-product-lifecycle-flow";
}

function insertAnimationPlaceholder(raw, filePath) {
  if (/^\s*\[animation:[^\]]+\]\s*$/m.test(raw)) return raw;

  const animationId = animationFor(filePath, raw);
  const markers = [
    "## 先建立直觉",
    "## 阶段定位",
    "## 项目概述",
    "## 模板用途",
    "## 新手解释",
  ];

  for (const marker of markers) {
    const index = raw.indexOf(marker);
    if (index === -1) continue;

    const searchFrom = index + marker.length;
    const nextSection = raw.slice(searchFrom).search(/\n##\s+/);
    if (nextSection === -1) {
      return `${raw.trimEnd()}\n\n[animation:${animationId}]\n`;
    }

    const insertAt = searchFrom + nextSection;
    return `${raw.slice(0, insertAt).trimEnd()}\n\n[animation:${animationId}]\n${raw.slice(insertAt)}`;
  }

  return `${raw.trimEnd()}\n\n[animation:${animationId}]\n`;
}

let animationInserted = 0;

for (const dir of contentDirs) {
  for (const filePath of listMarkdownFiles(dir)) {
    const before = fs.readFileSync(filePath, "utf8");
    const after = insertAnimationPlaceholder(before, filePath);

    if (after !== before) {
      animationInserted += 1;
      if (!dryRun) {
        fs.writeFileSync(filePath, after, "utf8");
      } else {
        console.log(`[dry-run] 缺失动画占位，可补充：${relative(filePath)}`);
      }
    }
  }
}

console.log(
  `动画占位检查完成${dryRun ? "（dry-run）" : ""}：仅补充缺失动画占位 ${animationInserted} 个文件（已禁用正文字数补丁逻辑）。`,
);
