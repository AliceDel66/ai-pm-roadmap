import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const courseDir = path.join(root, "content", "course");
const projectsDir = path.join(root, "content", "projects");
const templatesDir = path.join(root, "content", "templates");
const glossaryDir = path.join(root, "content", "glossary");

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

function splitMarkdown(raw) {
  const match = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  if (!match) return { frontmatter: "", body: raw };
  return { frontmatter: match[0].trimEnd(), body: raw.slice(match[0].length) };
}

function frontmatterValue(frontmatter, key, fallback = "") {
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, "") : fallback;
}

function chineseCount(text) {
  return (text.match(/[\u4e00-\u9fff]/g) || []).length;
}

function countImages(body) {
  const placeholders = (body.match(/图片占位：/g) || []).length;
  const generated = (body.match(/!\[[^\]]*\]\(\/images\/generated\/[^)]+\)/g) || []).length;
  return placeholders + generated;
}

function generateAuditDocument() {
  const courseFiles = listMarkdownFiles(courseDir);
  const projectFiles = listMarkdownFiles(projectsDir);
  const templateFiles = listMarkdownFiles(templatesDir);
  const glossaryFiles = listMarkdownFiles(glossaryDir);

  const courseRows = courseFiles
    .map((file) => {
      const raw = fs.readFileSync(file, "utf8");
      const { frontmatter, body } = splitMarkdown(raw);
      const title = frontmatterValue(frontmatter, "title", path.basename(file));
      const status = frontmatterValue(frontmatter, "status", "").toLowerCase();
      const rel = path.relative(root, file).replace(/\\/g, "/");
      const isIndex = path.basename(file) === "index.md";
      const statusLabel = isIndex ? "阶段首页" : status === "draft" ? "建设中" : "已人工修订";
      return `| ${rel} | ${title} | ${chineseCount(body)} | ${statusLabel} | ${body.includes("## 本节练习") ? "是" : isIndex ? "不适用" : "否"} | ${body.includes("## 本节作业") ? "是" : isIndex ? "不适用" : "否"} | ${body.includes("## 自测题") ? "是" : isIndex ? "不适用" : "否"} | ${body.includes("答案：") && body.includes("解析：") ? "是" : isIndex ? "不适用" : "否"} |`;
    })
    .join("\n");

  const projectRows = projectFiles
    .map((file) => {
      const raw = fs.readFileSync(file, "utf8");
      const { frontmatter, body } = splitMarkdown(raw);
      const title = frontmatterValue(frontmatter, "title", path.basename(file));
      return `| ${path.relative(root, file).replace(/\\/g, "/")} | ${title} | ${chineseCount(body)} | ${countImages(body)} | 待独立细化 |`;
    })
    .join("\n");

  const templateRows = templateFiles
    .map((file) => {
      const raw = fs.readFileSync(file, "utf8");
      const { frontmatter, body } = splitMarkdown(raw);
      const title = frontmatterValue(frontmatter, "title", path.basename(file));
      return `| ${path.relative(root, file).replace(/\\/g, "/")} | ${title} | ${chineseCount(body)} | ${body.includes("## 模板正文") ? "是" : "否"} | ${body.includes("## 填写示例") ? "是" : "否"} | 待独立细化 |`;
    })
    .join("\n");

  const glossaryRows = glossaryFiles
    .map((file) => {
      const raw = fs.readFileSync(file, "utf8");
      const { frontmatter, body } = splitMarkdown(raw);
      const title = frontmatterValue(frontmatter, "title", path.basename(file));
      return `| ${path.relative(root, file).replace(/\\/g, "/")} | ${title} | ${chineseCount(body)} | ${body.includes("## 需求设计影响") ? "是" : "否"} | ${body.includes("## 技术协作问题") ? "是" : "否"} | 待独立细化 |`;
    })
    .join("\n");

  return `# 内容审计报告

本文件由 \`scripts/deepen-content.mjs\`（只读扫描模式）生成，记录当前仓库课程、项目、模板和术语库的内容统计与自检状态。

## 课程内容情况

| 文件 | 标题 | 中文字符数 | 状态 | 练习 | 作业 | 自测题 | 答案解析 |
| --- | --- | ---: | --- | --- | --- | --- | --- |
${courseRows}

## 实战项目情况

| 文件 | 项目 | 中文字符数 | 图示数量 | 状态 |
| --- | --- | ---: | ---: | --- |
${projectRows}

## 模板库情况

| 文件 | 模板 | 中文字符数 | 模板正文 | 填写示例 | 状态 |
| --- | --- | ---: | --- | --- | --- |
${templateRows}

## 术语库情况

| 文件 | 术语 | 中文字符数 | 需求设计影响 | 技术协作问题 | 状态 |
| --- | --- | ---: | --- | --- | --- |
${glossaryRows}

## 内容维护规范提醒

1. 本脚本已禁用通用模板覆写逻辑，运行 \`node scripts/deepen-content.mjs\` 不会覆盖任何 \`content/\` Markdown 正文。
2. 新增课程请使用 \`node scripts/deepen-content.mjs --scaffold content/course/<stage>/<slug>.md --title "<课程标题>"\` 生成待填写骨架（仅在目标文件不存在时创建），再手写原创内容。
3. 编辑或新增课程后，必须运行 \`npm run content:verify\`、\`npm run content:audit\` 和 \`npm run build\` 验证结构、动画、图片引用与跨课重复度。
`;
}

function scaffoldNewLesson(targetRelPath, titleArg) {
  const absPath = path.resolve(root, targetRelPath);
  if (!absPath.startsWith(courseDir + path.sep)) {
    console.error("错误：--scaffold 仅允许在 content/course/ 目录下创建新课程文件。");
    process.exit(1);
  }
  if (fs.existsSync(absPath)) {
    console.error(`错误：目标文件已存在（${targetRelPath}）。为防止覆盖已编辑正文，已拒绝执行。`);
    process.exit(1);
  }

  const stageSlug = path.basename(path.dirname(absPath));
  const slug = path.basename(absPath, ".md");
  const lessonMatch = slug.match(/^(\d+)-/);
  const lessonNum = lessonMatch ? Number(lessonMatch[1]) : 1;
  const title = titleArg || slug;

  const indexFile = path.join(path.dirname(absPath), "index.md");
  let stageTitle = stageSlug;
  if (fs.existsSync(indexFile)) {
    const { frontmatter } = splitMarkdown(fs.readFileSync(indexFile, "utf8"));
    stageTitle = frontmatterValue(frontmatter, "stageTitle", stageSlug);
  }

  const scaffold = `---
title: ${title}
stage: ${stageSlug}
stageTitle: ${stageTitle}
lesson: ${lessonNum}
difficulty: 入门
duration: 35 分钟
tags:
  - AI 产品经理
objectives:
  - <!-- TODO: 填写本课学习目标 1 -->
deliverables:
  - <!-- TODO: 填写本课核心实操产出 -->
---

# ${title}

## 你将学到什么

<!-- TODO: 说明本课要解决的具体产品问题与读者学完后能产出的交付物。 -->

## 先建立直觉

<!-- TODO: 用一个贴近本课主题的具象比喻或工作场景建立直觉，禁止套用通用模板案例。 -->

[animation:ai-product-lifecycle-flow]

## 核心知识

<!-- TODO: 围绕本课主题拆解核心概念、判断框架或关键参数，并标注共享术语站内链接（如 [RAG](/glossary/rag)）。 -->

## AI 产品经理视角

<!-- TODO: 讲清该主题如何改变 AI PM 的产品决策、技术协作语言或验收标准。 -->

## 案例拆解

<!-- TODO: 结合特定业务场景完整推演决策过程、输入输出、边界与效果评估。 -->

> 图片占位：${title} 场景拆解图
> 建议文件名：${slug}-scenario-map.png
> 图片用途：<!-- TODO: 说明图片要表达的具体流程或对比关系 -->
> 生图提示词：<!-- TODO: 填写中文信息图提示词，16:9，无水印，无真实品牌 Logo -->

## 方法论

<!-- TODO: 给出本课专属的可执行步骤、对照表或检查清单。 -->

## 常见误区

<!-- TODO: 列出 3-5 条本课特有的误区及修正做法。 -->

## 本节练习

<!-- TODO: 设计至少 3 个紧扣本课场景与产出的实操练习。 -->

## 本节作业

<!-- TODO: 明确产出物格式、必须包含的维度及验收标准。 -->

## 自测题

### 题目 1

类型：单选题

问题：<!-- TODO: 编写本课理解与应用题 -->

A. <!-- 选项 A -->
B. <!-- 选项 B -->
C. <!-- 选项 C -->
D. <!-- 选项 D -->

答案：B

解析：<!-- TODO: 解释为什么选 B 以及其他选项的误区 -->

## 延伸学习

<!-- TODO: 链接相关术语（/glossary/...）、模板（/templates/...）或上下游课程（/learn/...）。 -->

## 本节小结

<!-- TODO: 用 3-5 条 bullet 总结本课核心收获。 -->
`;

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, scaffold, "utf8");
  console.log(`已创建新课程骨架：${targetRelPath}（请补充 <!-- TODO: ... --> 占位后运行 npm run content:verify）`);
}

function main() {
  const args = process.argv.slice(2);
  const scaffoldIndex = args.indexOf("--scaffold");
  if (scaffoldIndex >= 0) {
    const targetPath = args[scaffoldIndex + 1];
    if (!targetPath) {
      console.error("用法：node scripts/deepen-content.mjs --scaffold content/course/<stage>/<slug>.md [--title \"课程标题\"]");
      process.exit(1);
    }
    const titleIdx = args.indexOf("--title");
    const titleArg = titleIdx >= 0 ? args[titleIdx + 1] : "";
    scaffoldNewLesson(targetPath, titleArg);
    return;
  }

  fs.writeFileSync(path.join(root, "docs", "content-audit.md"), generateAuditDocument(), "utf8");
  console.log("已以只读模式刷新 docs/content-audit.md（未修改任何 content/ 正文文件；模板覆写功能已禁用）。");
}

main();
