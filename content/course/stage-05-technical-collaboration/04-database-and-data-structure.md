---
title: 数据库和数据结构对产品有什么影响？
stage: stage-05-technical-collaboration
stageTitle: 技术协作能力
lesson: 4
difficulty: 进阶
duration: 50 分钟
tags:
  - 数据库
  - 数据结构
  - 产品字段
objectives:
  - 理解产品字段和数据库之间的关系
  - 知道状态、权限、历史记录为什么要提前设计
  - 能写出 AI 产品数据字段说明
deliverables:
  - AI 聊天助手数据字段表
  - 状态流转与权限说明
---

# 数据库和数据结构对产品有什么影响？

## 你将学到什么

不少产品经理把数据库表结构视为研发内部黑盒，结果上线不到两月便被工程一句“没留字段”卡死迭代：想做“重新生成多版本切换”，旧回答已被原地覆盖；想查新版提示词为何招致差评，消息表缺版本号；客户解约要求删除上传合同，却发现附件表没做租户隔离混在全局存储桶里。

这一节带你站在功能反推数据的角度，掌握四项底层协作准则：

1. 吃透七张核心表（`users / sessions / messages / attachments / citations / feedbacks / prompt_versions`）关键字段与功能约束。
2. 理解外键关联与引用快照如何撑起分支对比、不可变证据溯源与版本效果归因。
3. 落地多租户行级隔离与千万级历史会话全文检索的底层工程规范。
4. 厘清交互层“软删除”与法规层面“彻底物理擦除”之间的生命周期闭环。

## 先建立直觉

如果前台交互是医院明亮的门诊窗口，关系库就是地下严格编号归档的**电子病历档案室**。

每次问诊（`sessions`）必须绑定患者与院区号（`users` 与 `tenant_id`）；医生的每轮回复（`messages`）需标明衍生自哪句提问（`parent_message_id`），否则修改会涂抹掉前版处方；化验附件（`attachments`）必须挂在具体那轮提问下，免得数十页病历里分不清附件对应哪次对话；引用的诊疗指南（`citations`）不能只写条目编号，必须把**当时那句话的原文复印快照**钉进档案，以免明年指南修订后老病历对不上证据；随访评价与指南版本号（`feedbacks` 与 `prompt_versions`）则是质量回溯的生命线。

[animation:database-design-flow]

## 核心知识

### 1. 决定产品功能上限的七张核心关系表

产品经理不必写建表 SQL，但评审时须确保七张业务表具备以下字段：

| 核心表名 | 业务定位 | 必须确认的核心字段 | 缺失后会封死什么产品功能？ |
| --- | --- | --- | --- |
| **`users`** | 账号与配额主体 | `user_id`、`tenant_id`、`role`、`quota_tier`、`status`、`deleted_at` | 无法区隔角色权限，离职账号停用后仍可能凭旧令牌消耗算力。 |
| **`sessions`** | 对话工作区目录 | `session_id`、`tenant_id`、`user_id`、`title`、`scene_code`、`pinned`、`deleted_at` | 侧边栏做不了置顶、按模板筛选与 30 天回收站还原。 |
| **`messages`** | 单轮问答核心实体 | `message_id`、`session_id`、`tenant_id`、`parent_message_id`、`role`、`content`、`status`、`prompt_version_id`、`input_tokens`、`output_tokens`、`latency_ms`、`trace_id` | 少 `parent_message_id` 做不了“多版本重新生成切换”；少 `prompt_version_id` 无法归因差评波动；少 `status` 留不住断流半截稿。 |
| **`attachments`** | 附件生命周期管理 | `attachment_id`、`tenant_id`、`session_id`、`message_id`、`file_name`、`storage_key`、`parse_status`、`error_reason` | 若不绑定 `message_id` 只挂 `session_id`，同会话传两份文件时历史记录就乱套；无 `parse_status` 报不出“OCR 失败”。 |
| **`citations`** | 可信原文溯源快照 | `citation_id`、`message_id`、`tenant_id`、`doc_id`、`chunk_id`、`doc_version`、`snippet_snapshot`、`page_no` | 只存 `chunk_id` 不存 `snippet_snapshot`，知识库改写或删档后，历史回答点击引用就会报错或显示错位新条款！ |
| **`feedbacks`** | 赞踩与坏例池 | `feedback_id`、`message_id`、`tenant_id`、`user_id`、`rating`、`reason_tags[]`、`expected_answer`、`triage_status` | 不挂 `message_id` 和结构化标签（如“引用过期/算错”），收齐差评也无法定向改 Prompt。 |
| **`prompt_versions`** | 提示词配置资产库 | `prompt_version_id`、`scene_code`、`version_tag`、`system_prompt`、`model_params_json`、`release_stage` | 每次改字都要代码发版；线上出幻觉时无法一分钟后台热回滚。 |

### 2. 多租户隔离与全文检索约束

- **全表冗余 `tenant_id` 防水平越权**：切忌只在主表存 `tenant_id` 而让 `attachments`、`citations`、`feedbacks` 靠外键间接联查。一旦新接口按 `attachment_id` 直查下载却漏写联表校验，A 客户就能枚举 ID 越权窥视 B 客户机密合同。七张表全部须自带非空 `tenant_id` 并由 ORM 中间件强制校验。
- **历史全文检索规范**：千万行级别下，`LIKE '%关税%'` 会全表扫描拖死数据库。产品需敲定三点：搜索范围（标题 + 正文 + 附件名）、采用倒排索引（如 PostgreSQL `tsvector` 或 ES）支持中文分词与高亮、以及索引必须过滤 `tenant_id` 与 `deleted_at IS NULL`（禁搜出已删对话）。

### 3. 数据删除合规与计费账本分离

用户点击“删除历史对话”分三阶段推进：
1. **前台软删除**：`sessions.deleted_at` 置位，界面隐藏或进 30 天回收站防手误。
2. **合规物理擦除**：依据 PIPL/GDPR，注销账号或客户退场满冷静期（7–30 天）后执行不可逆清除——置空 `messages.content`、`feedbacks` 原文，销毁对象存储里的 `attachments` 原件及向量切片。
3. **计费流水匿名留存**：销毁对话文本时**绝不删除月度 Token 扣费账单**，需把成本表与正文拆离或剥离文本，仅保留 `tenant_id`、匿名哈希 ID 与消耗费用供财务核账。

## AI 产品经理视角

对接 DBA 和后端时，产品经理聚焦守住三条业务边界：

- **分支新增而非原地覆盖**：点“重新生成”或“编辑重发”必须 `INSERT` 新行并用 `parent_message_id` 串联，界面才能出现 `< 1 / 2 >` 版本切换与独立评价。
- **核心统计列不可埋入大杂烩 JSON**：凡后续看板要做聚合、筛选或告警的字段（`prompt_version_id`、`status`、`latency_ms`、`input_tokens`），一律立为独立结构化列并建索引，拒绝全塞进 `extra_json`。
- **租户级留存周期配置**：不同行业要求迥异（金融留存 3 年审计 vs 隐私工具 7 天自动焚毁），需支持租户级 `retention_days` 驱动定时清理。

## 案例拆解

### 从三起返工事故，看「企业合同审查台」七表重构

某 SaaS 团队初版只建了两张简表：`conversations(id, user_id, history_json)` 与 `files(id, url)`。上线一个半月连爆三起事故，被迫推翻重构为规范七表：

1. **事故一：点“重新生成”覆盖丢失旧版严谨建议**。因多轮挤在同个 `history_json`，重生成直接抹掉了前版文本。重构拆出 `messages` 与 `parent_message_id` 实现双版本切换对比。
2. **事故二：知识库修编后，半年前报告点开引用显示半年后新法规**。因只存 `chunk_id` 未留快照导致证据错位。重构独立出 `citations` 表固化 `doc_version` 与 `snippet_snapshot`。
3. **事故三：银行客户解约销毁授信合同，却因无租户前缀漏删**。原 `files` 表混放于公用桶目录。重构全七表加 `tenant_id` 与分租户路径 `tenants/{tenant_id}/`，实现一键级联清理原件且留存匿名账本。

![AI 产品核心关系型数据表与多租户隔离设计示意图](/images/generated/course/stage-05-technical-collaboration/04-database-and-data-structure/04-database-and-data-structure-scenario-map.png "展示 users、sessions、messages、attachments、citations、feedbacks 与 prompt_versions 七张核心关系型表的主外键联动、多租户隔离及合规删除机制")

## 方法论

### 数据结构协作“五要素规格法”

1. **表对象**：划定实体独立边界（会话、消息、快照、反馈、提示词版本）。
2. **核心字段与枚举**：标清必留业务字段及 `status` 枚举值域。
3. **关联与快照**：明确绑定颗粒度（如附件挂 `message_id`）及需冻存快照字段。
4. **搜索与看板用途**：写明前端搜索词与日报聚合列以指引加索引。
5. **隔离与清理周期**：锁死 `tenant_id` 校验、软删期及物理擦除 SLA。

## 工作产出示例

| 数据表 | 核心字段摘要 | 支撑能力与指标 | 隔离与合规约定 |
| --- | --- | --- | --- |
| `users` | `user_id`, `tenant_id`, `role`, `quota_tier`, `status` | 权限管控、配额拦截、离职停用 | 注销 30 天后匿名化 PII，保留脱敏结算ID |
| `sessions` | `session_id`, `tenant_id`, `user_id`, `title`, `scene_code`, `deleted_at` | 目录树、场景筛选、30 天回收站 | 软删除置 `deleted_at`；到期异步物理清库 |
| `messages` | `message_id`, `session_id`, `tenant_id`, `parent_message_id`, `content`, `status`, `prompt_version_id`, `input_tokens`, `output_tokens`, `trace_id` | 分支重生成切换、版本归因、耗时与成本账 | 硬清理置空 `content`，保留脱敏 Token 行 |
| `attachments` | `attachment_id`, `tenant_id`, `session_id`, `message_id`, `storage_key`, `parse_status` | 单轮附件展示、OCR 态提示、文件名检索 | 强制校验 `tenant_id`；硬删连带销毁原件 |
| `citations` | `citation_id`, `message_id`, `tenant_id`, `doc_id`, `doc_version`, `snippet_snapshot`, `page_no` | 原文弹窗核验、不可变历史证据固化 | 冻结快照不随后续知识库修订覆写变动 |
| `feedbacks` | `feedback_id`, `message_id`, `tenant_id`, `rating`, `reason_tags`, `expected_answer` | 差评聚类、坏例回流、工单闭环 | 退场周期同步脱敏清理用户手写期望文本 |
| `prompt_versions` | `prompt_version_id`, `scene_code`, `version_tag`, `system_prompt`, `release_stage` | 效果 A/B 对比、热更新与一分钟回滚 | 只增新版本不覆写旧版，仅管理员可见 |

## 常见误区

1. **误区：把整场对话塞成一条大 JSON 存进 `sessions`**。结果单轮赞踩、全文高亮、分支重生成和分版本算账统统无法实现。
2. **误区：只记 `model_name`，漏记 `prompt_version_id`**。提示词改版导致准确率下跌时毫无头绪。
3. **误区：子表不带 `tenant_id` 全靠外键联查**。未来任意一处直查附件或引用接口忘加联表就会泄露跨企机密。
4. **误区：把页面“软删除”等价于法规“数据彻底擦除”**。合规审计要求冷期满后物理销毁正文、原件及向量切片。

## 本节练习

1. **分支扩充练习**：V1.5 需支持对某段回复点“重写”并切回旧版，只用递增 `turn_number` 会怎样冲突？应补充哪两个字段？
2. **快照说明练习**：简述为什么 `citations` 已存 `doc_id` 和 `chunk_id` 后，仍坚持要求增加 `snippet_snapshot` 字段。
3. **删除合规练习**：用户将涉密投标对话移入 30 天回收站，全文搜索框还能否搜出该记录？第 31 天物理擦除时哪些表清零、哪些计数保留？

## 本节作业

参照[PRD 文档模板](/templates/prd-template)，为你的多租户 AI 工作台编写**《核心七表业务字段与安全合规规格说明书》**（不少于 700 字），完整覆盖 `users / sessions / messages / attachments / citations / feedbacks / prompt_versions`，标明核心字段、防水平越权边界与软硬删除周期。

## 自测题

### 题目 1

类型：单选题

问题：为支持用户对某条 AI 回复点击“重新生成”并左右切换对比第 1 版和第 2 版内容，同时分别统计两版的赞踩反馈，`messages` 表最核心的设计是？

A. 每次重新生成用 `UPDATE` 原地覆盖原有回复
B. 把整场对话所有版本拼成一块纯文本
C. 每次生成独立 `INSERT` 新行，靠 `parent_message_id`（与分支号）挂向同一条父提问并各持独立 `message_id`
D. 强制新建一个完全重复的 `sessions` 会话

答案：C

解析：`parent_message_id` 构造树形分支，不覆写旧版且使 `citations` 与 `feedbacks` 准确挂到具体版本。

### 题目 2

类型：多选题

问题：多租户 AI SaaS 数据库设计中，哪些策略能防范跨企业越权泄密与历史追溯失效？

A. 七张业务主子表全量冗余 `tenant_id` 并强制执行行级查询校验
B. 在 `citations` 表持久化记录引用瞬间的 `doc_version` 与 `snippet_snapshot` 原文快照
C. 所有企业的附件统一按自增数字编号混存在同个公共存储目录
D. `messages` 表记录 `prompt_version_id` 与 `trace_id` 方便质量归因与审计

答案：A、B、D

解析：全表携带 `tenant_id` 防水平越权直查；`snippet_snapshot` 锁住历史证据；C 混放目录易致越权泄密。

### 题目 3

类型：判断题

问题：用户在前端删除对话记录后，后端将 `sessions.deleted_at` 置位并从列表隐藏，这已经彻底满足《个人信息保护法》关于“擦除个人数据”的要求。

A. 正确
B. 错误

答案：B

解析：软删除只是界面隐藏，原文、附件与向量切片仍在存储里；合规擦除需冷却期满物理清零。

### 题目 4

类型：单选题

问题：Product 看板想对比“Prompt V1.0 与 V1.1 上线后的赞踩率与耗时差异”，却发现建库时漏掉哪个关联字段导致历史数据彻底无法拆分？

A. `user_avatar`
B. `prompt_version_id`
C. `session_pinned`
D. `file_mime_type`

答案：B

解析：若不在生成消息行固化 `prompt_version_id`，后续改版覆写配置后历史记录就丧失版本归因维度。

### 题目 5

类型：简答题

问题：当消息表累积到千万行级别时，为什么不能靠 `LIKE '%关键词%'` 实现历史搜索？提全文检索需求须对齐哪三点？

答案：`LIKE '%关键词%'` 前后带通配符无法命中普通索引，会引发全表扫描打满数据库 CPU。产品须对齐三点：索引涵盖范围（标题/正文/附件名）、中文分词与异步刷新 SLA、以及强制叠加 `tenant_id` 和 `deleted_at IS NULL` 过滤条件。

解析：考察全表扫描性能瓶颈认知及检索范围、时效、权限三要素。

### 题目 6

类型：案例分析题

问题：某 AI 面试系统最初将提问、回答、打分明细、Token 与评分模板版本全塞在 `interviews.detail_json` 单字段。现需统计“技术岗 v3 模板近 30 天平均分与单场成本”、支持关键词搜评语、并在候选人注销时删除简历与原文。指出三大缺陷并写拆表建议。

答案：缺陷：1）统计维度埋在大 JSON 无法建索引聚合，统计必超时；2）文本与系统字段混杂，难精确分词检索；3）文本隐私与财务计费粘连，删原文会毁掉账单。建议拆成：`sessions`（场次）、`messages`（结构化存 `prompt_version_id` 与 Token）、`attachments`（独立存简历路径及 `tenant_id`）、`feedbacks/evaluations`（得分评语）及 `prompt_versions`，注销时清空正文与附件但保留脱敏 Token 账单流水。

解析：考察把“大杂烩单字段 JSON”重构成规范多表架构的工程分析能力。

## 延伸学习

- 上一课：[流式响应为什么影响聊天体验？](/learn/stage-05-technical-collaboration/03-streaming-response)
- 下一课：[向量数据库和 RAG Pipeline 如何协作？](/learn/stage-05-technical-collaboration/05-vector-database-and-rag-pipeline)
- 关联术语：[API](/glossary/api)、[Cache](/glossary/cache)、[RAG](/glossary/rag)、[Guardrails](/glossary/guardrails)
- 实战模板：[PRD 文档模板](/templates/prd-template)

## 本节小结

- 表结构决定产品天花板：`parent_message_id`、`prompt_version_id` 与 `snippet_snapshot` 支撑版本对比、归因和证据溯源。
- 全表落实 `tenant_id` 行级过滤，严防附件或引用子表接口水平越权。
- 区分界面软删除与法律物理擦除，并用匿名化计费流水保持财务可审计。
