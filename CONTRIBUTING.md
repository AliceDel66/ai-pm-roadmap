# 贡献指南

感谢你参与建设「AI 产品经理成长路线 / AI 产品经理学习平台」。这个项目面向新手学习者，贡献内容时请优先考虑清晰、系统、可执行，而不是炫技或堆术语。

## 贡献范围

你可以贡献：

- `content/course/` 下的课程正文、练习、作业和自测题。
- `content/projects/` 下的实战项目教程。
- `content/templates/` 下可复制使用的模板。
- `content/glossary/` 下的术语解释。
- `README.md`、文档、错别字、格式修复和内容索引。

如果需要修改 `src/`，请保持最小范围，只处理加载、路由、搜索、类型或渲染问题。

## 新增与更新课程

课程放在：

```text
content/course/<stage-slug>/<lesson-slug>.md
```

如要新增空白课程骨架，请运行脚手架命令（仅当目标文件不存在时创建，不会覆盖已有正文）：

```bash
node scripts/deepen-content.mjs --scaffold content/course/<stage-slug>/<lesson-slug>.md --title "课程标题"
```

生成后请完整替换所有 `<!-- TODO: ... -->` 占位。严禁使用通用模板批量生成正文，严禁通过仅替换课名或同义改写来凑字数。共享术语解释请优先交叉引用 `/glossary/<slug>`，可复用文档结构请引用 `/templates/<slug>`；若多节课沿用同一业务背景，每节课必须推进不同的产品决策、技术协作点或交付物。

每节课必须包含 frontmatter：

```md
---
title: 课程标题
stage: stage-03-ai-foundation
stageTitle: AI 基础知识
lesson: 1
difficulty: 入门
duration: 35 分钟
tags:
  - AI 产品经理
  - LLM
objectives:
  - 理解本节核心概念
deliverables:
  - 完成本节练习或作品集材料
---
```

课程正文建议包含这些固定板块：

- 你将学到什么
- 先建立直觉
- 核心知识
- AI 产品经理视角
- 案例拆解
- 方法论
- 工作产出示例（推荐）
- 常见误区
- 本节练习
- 本节作业
- 自测题
- 延伸学习
- 本节小结

自测题至少 5 道，严格遵循 `### 题目 N`、`类型：`、`问题：`、`选项（A./B./C./D.）`、`答案：`、`解析：` 格式，确保交互式测验组件可正确解析。练习至少 3 个，尽量让学习者能产出可放入作品集的材料。

## 新增实战项目

项目教程放在：

```text
content/projects/<project-slug>.md
```

建议包含：项目背景、目标用户、用户痛点、产品目标、MVP 范围、核心功能清单、页面结构、用户流程、AI 能力点、技术协作点、数据指标、PRD 大纲、原型说明、交互细节、Prompt 设计、风险边界、迭代方向、作品集产出、项目作业和检查清单。

项目教程应像真实项目说明书，而不是简短介绍。

## 新增模板

模板放在 `content/templates/`，必须能直接复制使用。建议包含：

- 模板用途
- 适用场景
- 使用方法
- 模板正文
- 填写示例
- 常见错误

模板正文可以用 fenced code block 包裹，方便用户复制。

## 新增术语

术语放在 `content/glossary/`，建议包含：

- 新手解释
- 专业解释
- AI 产品经理需要知道什么
- 产品场景
- 常见误区
- 相关术语

术语解释要面向产品工作，不要写成百科词条。

## 图片占位

如果课程或项目需要图片，请先保留文本占位，不直接提交未经授权的图片：

```md
> 图片占位
> 建议文件名：stage-03-llm-overview.png
> 图片用途：展示 LLM、Prompt、Token、上下文之间的关系。
> 生图提示词：中文信息图，16:9，清爽科技教育风格，蓝紫渐变，展示 LLM 输入输出流程，无水印，无真实品牌 Logo。
```

## 内容原则

- 必须原创，不能复制第三方课程、文章、书籍或商业文档。
- 不写空泛口号，多写流程、清单、判断标准和例子。
- 所有建议尽量可执行，最好能产出文档、原型、指标表或复盘材料。
- 不提交个人隐私、密钥、私有接口、真实客户数据。
- 案例可以参考公开产品体验，但必须用自己的语言重新组织。

## 提交流程与自检

1. 修改内容前先阅读 [docs/content-style-guide.md](./docs/content-style-guide.md)。
2. 保持文件名、slug、frontmatter（特别是 `stage` 与 `lesson` 顺序及进度标识）与现有结构一致。
3. 如需刷新内容统计表，可运行 `node scripts/deepen-content.mjs`（只读扫描 `content/` 并更新 `docs/content-audit.md`，不会覆盖任何课程正文）。
4. 提交前依次运行自检与构建，确保动画占位、本地图片、跨课重复度检测和站点打包全部通过：

```bash
npm run content:verify
npm run content:audit
npm run build
```

5. PR 描述中说明修改范围、验证方式、重复检测结果和是否新增图片占位。
