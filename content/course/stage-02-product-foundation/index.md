---
title: 产品经理基础能力
stage: stage-02-product-foundation
stageTitle: 产品经理基础能力
order: 2
difficulty: 入门
duration: 2 周
lessonCount: 7
tags:
  - 用户调研
  - 需求分析
  - PRD
objectives:
  - 掌握用户调研、需求分析、竞品分析的基本方法
  - 能写出 AI 产品功能 PRD
  - 能用流程图和原型表达产品方案
deliverables:
  - 用户访谈提纲
  - 竞品分析表
  - AI 聊天助手 PRD
project: AI 聊天助手 PRD 与低保真原型
tools:
  - Figma
  - FigJam
  - 飞书
audience:
  - 新手产品经理
  - 想补齐产品基本功的转行者
faqs:
  - q: 没做过产品能直接学 AI 产品吗？
    a: 可以，但必须补产品基本功，否则 AI 方案会停留在概念层。
---

# 产品经理基础能力

## 阶段定位

第一阶段建立了 AI 产品经理的岗位认知，而第二阶段解决“如何把判断写进团队可执行交付物”的问题。新手在实战中常卡在四个环节：访谈只会做意愿问卷、竞品分析只贴首页截图、PRD 只写一句“调用大模型生成”、原型漏掉排队和违规拦截。本阶段七节课程把传统产品基本功放进概率系统语境重构，帮你产出可评审的文档与原型，并顺利衔接第三阶段技术原理。

[animation:user-research-flow]

## 适合人群

- 准备转行做 AI 产品、需补齐调研、需求拆解、PRD 与推进实操的新人。
- 有传统产品经验，但尚未掌握概率约束、流式状态机与离线评测门禁的在职 PM。
- 日常使用生成式工具、希望沉淀面试可深挖作品集全案的求职者与学生。

## 学习前置条件

建议先完成第一阶段内容，理解 [LLM](/glossary/llm)、[Prompt](/glossary/prompt)、[RAG](/glossary/rag) 边界及 [人工兜底](/glossary/human-handoff) 理念。备好文档（飞书/Notion）与流程图工具（FigJam/draw.io），不要求会写代码，但需愿意动手写表格与状态规则。

## 学习目标

1. 用“任务回放法”挖出真实语料噪音、作业阻塞与容错红线。
2. 从抱怨与“指定技术解”中剥离伪需求，建立可测验收口径表。
3. 开展假设驱动竞品分析，横向拆解入口、上下文挂载、溯源与付费墙。
4. 编写含上下文裁剪、JSON 输出 Schema、异常矩阵与离线门禁的 AI PRD。
5. 绘制涵盖流式反馈、异步排队、违规拦截与局部重绘的低保真原型。
6. 运用数据清洗前置、三道门禁与风险台账推进 AI 项目六周交付。
7. 串联完成“职场效率 AI 聊天助手”MVP 全案，沉淀求职作品集。

## 课程地图

| 课次 | 课程名称 | 解决的具体问题 | 实战场景与核心产出 |
| --- | --- | --- | --- |
| 第 1 课 | [用户调研如何服务 AI 产品设计？](/learn/stage-02-product-foundation/01-user-research) | 破除意愿问卷误区，挖出真实语料与容错红线 | B2B 销售拜访纪要助手；访谈提纲与原话编码表 |
| 第 2 课 | [如何把用户表达转成产品需求？](/learn/stage-02-product-foundation/02-requirement-analysis) | 剥离情绪发泄与技术指定，定义可测试口径 | HR 简历初筛与提纲助手；需求分级与验收口径表 |
| 第 3 课 | [竞品分析如何避免只截图？](/learn/stage-02-product-foundation/03-competitive-analysis) | 围绕假设做机制实测，输出可借鉴与避坑结论 | 三类 AI 文档/搜索产品；假设驱动机制对比矩阵 |
| 第 4 课 | [AI 产品 PRD 应该怎么写？](/learn/stage-02-product-foundation/04-prd-writing) | 补全 Prompt 规格、Schema、异常降级与埋点门禁 | 项目周报与风险预警助手；AI PRD 核心规格卡 |
| 第 5 课 | [原型和用户流程怎么表达 AI 产品方案？](/learn/stage-02-product-foundation/05-prototype-and-user-flow) | 表达异步排队、流式等待、违规拦截与局部重绘 | 电商商品图批量生成工具；状态机与 3 页交互标注 |
| 第 6 课 | [AI 产品项目如何推进协作？](/learn/stage-02-product-foundation/06-project-management) | 对齐数据清洗前置、离线门禁与灰度回滚止损 | 内部合规问答 MVP；6 周双轨交付计划与风险台账 |
| 第 7 课 | [阶段项目：完成 AI 聊天助手 PRD 与低保真原型](/learn/stage-02-product-foundation/07-stage-project-prd) | 串联全阶段方法，输出可评审、可面试的 MVP 全案 | 职场效率 AI 聊天助手；PRD 骨架、原型与检查表 |

## 推荐学习方式

建议两周完成本阶段，每周投入五至六小时。前六天每学一课即套用对应模板完成作业，落盘后反问自己“研发、算法、测试拿到它还缺什么”。最后三天主攻第 7 课阶段项目，将零散成果收束为完整逻辑闭环。

## 阶段核心能力

1. **取证与划界**：透过抱怨锁定卡点，划清 AI 辅助与人类拍板的权责线。
2. **规格翻译**：将模糊需求转译为输入字段、输出契约与量化门槛。
3. **异常状态设计**：为延迟、排队、误判和拦截预留清晰的界面承接。
4. **门禁推进**：把数据洁净度、评测通过率与安全审查找进关键路径。

## 阶段产出

结合站内实战模板可沉淀五份作品集资产：
- [用户调研模板](/templates/user-research-template)：《访谈提纲与原话编码表》
- [AI 产品需求池模板](/templates/requirement-pool-template)：《需求去噪与验收口径表》
- [竞品分析模板](/templates/competitive-analysis-template)：《假设驱动机制对比矩阵》
- [PRD 文档模板](/templates/prd-template)：《AI 功能规格与异常降级 PRD》
- [AI 产品上线验收模板](/templates/launch-acceptance-template)：《6 周风险台账与检查表》

## 常见问题

### 1. 找不到真实企业员工调研怎么办？

可找有同类作业经历的朋友做 20 分钟任务回放访谈，或自己完整跑三遍现场任务录屏复盘卡点，核心是只记录已发生事实。

### 2. 不擅长高保真视觉稿怎么办？

评审阶段最看重区块分布、状态枚举与异常交互规则，清晰的灰盒线框配编号标注比空洞的精修视觉更有说服力。

### 3. 本阶段需要写代码吗？

不需要写代码，但要看懂 JSON 输出契约、Trace 埋点字段与样本通过率门槛，才能与研发测试对齐标准。

## 阶段项目说明

第 7 课阶段项目聚焦打造[职场效率 AI 聊天助手](/projects/chat-assistant) MVP，面向 0 至 3 年职场人收敛“周报生成、会议纪要、文案润色”三项高频任务，串联调研证据、真伪剥离、竞品取舍、完整 PRD 骨架、3 页低保真原型及上线检查表，形成面试核心作品。

![产品经理基础能力 阶段学习地图](/images/generated/course/stage-02-product-foundation/index/stage-02-product-foundation-learning-map.png "产品经理基础能力阶段学习地图：展示从调研、需求、竞品、PRD、原型、项目管理到阶段项目落地的完整路线")
