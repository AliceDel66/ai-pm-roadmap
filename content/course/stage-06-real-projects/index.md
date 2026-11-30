---
title: AI 产品实战项目
stage: stage-06-real-projects
stageTitle: AI 产品实战项目
order: 6
difficulty: 综合
duration: 4-6 周
lessonCount: 7
tags:
  - 项目实战
  - 作品集
  - AI 应用
objectives:
  - 完成 6 类典型 AI 产品项目拆解
  - 掌握从背景、用户、MVP、页面、AI 能力到指标的项目方法
  - 形成可用于求职和开源展示的作品集材料
deliverables:
  - AI 聊天助手项目方案
  - RAG 知识库项目方案
  - AI 产品经理作品集
project: AI 产品经理作品集
tools:
  - Figma
  - FigJam
  - Markdown
  - 表格工具
audience:
  - 已完成前五阶段学习的学习者
  - 准备作品集和面试的 AI 产品经理候选人
faqs:
  - q: 项目必须上线吗？
    a: 不必须。更关键的是问题定义、方案完整度、验证过程和复盘。
---

# AI 产品实战项目

## 阶段定位

第四阶段训练了单点交互，第五阶段打通了接口契约；第六阶段则进入**端到端项目实战与作品集交付**。立项与面试里，考官直接追问：面对真实业务如何切出 MVP、怎么把上下文配额、权限过滤、积分退还与审批阈值写成可落地数值规则，以及灰度暴露故障时如何定位根因。

本阶段覆盖六大赛道实战与作品集装配，衔接对应 `/projects/...` 说明书与 `/templates/...` 模板，带你产出拿得出手的硬核交付物。

[animation:portfolio-building-flow]

## 适合人群

- 已完成前五阶段学习、需要将零散知识点装订成完整求职作品集的转型候选人。
- 首次主导生成式 AI 需求立项与研发联调、缺乏端到端规则建模与灰测经验的产品经理。
- 准备大厂或 AI 创业团队业务面，需要真实“取舍细节 + 踩坑复盘”谈资的从业者。

## 学习前置条件

开始前需具备三项基础：能写出含异常分支的标准 [PRD 模板](/templates/prd-template) 文档；理解上下文窗口、向量检索、工具调用与流式返回的基本协同方式；愿意从第一周抽样到第四周复盘逐关演练，不做只画页面的“截屏型选手”。

## 学习目标

1. 面向六类典型 AI 赛道，独立给出清晰的一期 MVP 切刀与“坚决不做清单”。
2. 把模糊体感落地为硬性数值规则（如 8K 上下文预算、RBAC 预过滤、90 秒生图熔断、转人工置信线与幂等审批）。
3. 掌握四周项目推进节奏与每个里程碑的跨团队准出卡点。
4. 具备根据灰测负反馈回溯数据管道、工程状态机或商业漏斗根因的能力。
5. 按照“两主一辅”与五段式叙事结构重构作品集，并完成限时答辩准备。

## 课程地图

| 序号 | 实战课程 | 核心工程决策与数值规则 | 交付资产与关联项目页 |
| --- | --- | --- | --- |
| 1 | [实战项目一：AI 聊天助手产品设计](/learn/stage-06-real-projects/01-ai-chat-assistant-project) | 四类结构化模板、8K 上下文滑动预算、SSE 断流保留、D7 模板复用指标 | `WorkPilot` 规格书；关联[聊天助手项目](/projects/chat-assistant) |
| 2 | [实战项目二：企业知识库问答系统](/learn/stage-06-real-projects/02-rag-knowledge-base-project) | 检索前 RBAC 过滤、BM25+向量混合召回、句级引用抽屉、拒答阈值与过期治理 | `DocVault` 权限与阈值卡；关联[知识库项目](/projects/knowledge-rag) |
| 3 | [实战项目三：AI 图片生成平台](/learn/stage-06-real-projects/03-ai-image-platform-project) | L1/L2/L3 参数分层、异步队列超时熔断、两阶段积分冻结退还、版权双审 | `SnapSku` 状态机与账本；关联[图片平台项目](/projects/image-platform) |
| 4 | [实战项目四：AI 智能客服系统](/learn/stage-06-real-projects/04-ai-customer-service-project) | 三层意图路由、只读查单与越权隔离、高危低置信移交摘要包、分层质检 | `OmniCare` 路由与移交契约；关联[智能客服项目](/projects/customer-service) |
| 5 | [实战项目五：AI Agent 自动化工作流平台](/learn/stage-06-real-projects/05-ai-agent-workflow-project) | L0/L1/L2 工具分级、Trace 可观测、发券改价审批网关、幂等键与快照回滚 | `OpsFlow` 工具表与审批契约；关联[工作流项目](/projects/agent-workflow) |
| 6 | [实战项目六：AI 产品官网与商业化落地](/learn/stage-06-real-projects/06-ai-saas-commercialization-project) | 缓存+限频沙盒、24h Aha 激活、订阅+加油包定价、扣试吃摊销净毛利核算 | `DeckForge` 定价与毛利表；关联[商业化项目](/projects/commercial-site) |
| 7 | [阶段项目：整理 AI 产品经理作品集](/learn/stage-06-real-projects/07-stage-project-portfolio) | 2 主 1 辅选题矩阵、五段式页面配比、反例改写对照、3/10 分钟面试话术 | 完整个人作品集；关联[作品集模板](/templates/portfolio-template) |

![AI 产品实战项目阶段学习地图：串联六大垂直 AI 实战项目交付规格与两主一辅作品集整合](/images/generated/course/stage-06-real-projects/index/stage-06-real-projects-learning-map.png "第六阶段全景路线：展示聊天助手、RAG 知识库、图片生成、智能客服、Agent 工作流、SaaS 商业化与作品集交付")

## 推荐学习方式

切忌六个项目平均用力，建议用**四周冲刺 + 两主一辅**推进：第一周先通读第 1 至 3 课并选定匹配求职方向的 **2 个主项目 + 1 个辅项目**；第二、三周结合对应 `/projects/...` 说明书逐项填实[PRD 模板](/templates/prd-template)、[RAG 模板](/templates/rag-product-design-template)或[Agent 模板](/templates/agent-product-design-template)，刻意补全具体数字规则与排障复盘；第四周通过第 7 课集中脱水装订作品集并录音模拟答辩。

## 阶段核心能力

- **MVP 切刀与取舍力**：顶住大而全诱惑，划清一期边界保住上线周期与核心准确率。
- **规则数值建模力**：精准写下 Token 预算、置信拒答线、队列超时阈值、积分账本与毛利线。
- **风控与兜底设计力**：围绕身份鉴权、只读隔离、不可逆审批与自动退赔构筑产品防线。
- **灰测排障归因力**：顺着日志与埋点定位数据、工程或商业漏洞，用二期数据证明改进有效。

## 阶段产出

学完本阶段你将沉淀：两套高颗粒度主项目全案规格（含契约表、状态机、评测口径与复盘实录）、一套辅项目亮点摘要卡，以及一套符合[项目复盘模板](/templates/project-retrospective-template)标准、可直接投递的《AI 产品经理作品集》。

## 常见问题

### 1. 六个项目必须全部写成万字长文吗？

不需要。通读六课掌握不同赛道的工程与商业差异后，把 80% 精力集中打透“2 主 1 辅”三个项目即可，深度远胜于数量堆砌。

### 2. 没有真实线上公司数据，指标与复盘怎么写才不假？

可使用公开行业基线做商业测算，并用自建 50–100 条评测样本亲自跑出坏例统计表，在作品集中坦诚注明“测试环境自建基线验证”，严禁捏造虚假上线营收。

### 3. 学完第六阶段如何进入第七阶段？

本阶段训练单个项目的工程交付与作品集表达；进入[高阶 AI 产品经理能力](/learn/stage-07-advanced-ai-pm)后，将继续拔高至规模化成本治理、安全合规与高阶面试博弈。

## 阶段项目说明

第 7 课[整理 AI 产品经理作品集](/learn/stage-06-real-projects/07-stage-project-portfolio)为收官课。参照[作品集模板](/templates/portfolio-template)，把项目重构为五段结构并通过反例洗稿，完成面试级材料装订。
