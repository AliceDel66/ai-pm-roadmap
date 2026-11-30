---
title: API 和接口文档怎么看？
stage: stage-05-technical-collaboration
stageTitle: 技术协作能力
lesson: 1
difficulty: 进阶
duration: 50 分钟
tags:
  - API
  - 接口文档
  - 技术协作
objectives:
  - 理解 API、入参、出参和错误码
  - 能从接口文档中识别产品影响
  - 掌握产品经理需要问的接口问题
deliverables:
  - API 接口阅读笔记
  - AI 功能接口问题清单
---

# API 和接口文档怎么看？

## 你将学到什么

接口评审会上，不少产品经理看到 Swagger 写着“调用模型生成摘要”便直接过会，联调时却问题频发：会议文本过长被静默砍半、弱网连点提交扣两次费、接口限流界面只弹 `Request Error`。本节教你审校 REST/JSON 契约的四项实操技能：

1. 看懂 Endpoint、请求方法、Auth Header 与幂等键如何守住权限与防重计费。
2. 审查入出参字段类型与上下限约束，提前补齐展示与溯源字段。
3. 区分 HTTP 与业务错误码，为 `400/401/403/429/500/504` 设计可行动提示。
4. 设定[限流](/glossary/rate-limit)与指数退避重试边界，防止重试风暴翻倍账单。

## 先建立直觉

不要把 [API](/glossary/api) 仅看成代码管道，可将其比作**跨境航空货运报关单**。

货主（前端）向海外加工厂（后端与模型）寄送会议录音稿，交接单必须写清五件事：航线与操作（Endpoint 与 Method）、身份印章（Auth Header）、箱体类型与重量上限（入参类型与长度限制）、回寄附带清单（出参结构）以及拥堵或超重退件代码（状态码与业务码）。产品经理审接口，正是检查报关单是否漏了重量上限、贴错退件码，或连按两次寄件就包两趟货机。

[animation:api-call-flow]

## 核心知识

### 1. 解剖 REST/JSON 接口契约的五个部位

| 契约部位 | 规范示例（AI 会议纪要接口） | 产品经理必核约束 |
| --- | --- | --- |
| **Endpoint 与 Method** | `POST /v1/meetings/{meetingId}/summaries` | 创建任务用 `POST`，查状态用 `GET`；长耗时需切换异步任务。 |
| **Auth 与幂等 Header** | `Authorization: Bearer <jwt>`、`Idempotency-Key` | 身份由 JWT 解析而非前端传参；强制幂等键防双击重扣额度。 |
| **Request Body 入参** | `summary_style`（枚举）、`meeting_date`、`transcript_segments[]` | 样式收敛成枚举；明确字数上下限；强制基准日期与时区。 |
| **Response Body 出参** | `summary_id`、`decisions[]`、`action_items[]`、`usage`、`trace_id` | 原型每块卡片和原声跳转时间戳都要能取到；回传用量与追踪键。 |
| **同步 / 异步阈值** | `<= 15s` 同步/流式；`> 15s` 返回 `202 Accepted` + `job_id` | 2 小时大会超时风险极高，超阈值必须转后台排队与通知。 |

```json
// POST /v1/meetings/mtg_8821/summaries
// Headers: Authorization: Bearer eyJ..., Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd
{
  "summary_style": "action_items",
  "meeting_date": "2026-04-14",
  "timezone": "Asia/Shanghai",
  "transcript_segments": [
    { "speaker": "张敏", "start_ms": 12400, "text": "下周三前发出网关压测报告。" }
  ]
}
```

若 `summary_style` 写成自由 `string` 而非枚举 `["executive", "action_items", "decisions_only"]`，脏输入极易扰乱模板；若不设字数上限（如 `100 ~ 60,000` 字符），超长会议会在模型侧被悄然截断后半段。

### 2. HTTP 状态码与业务错误码双层映射

成熟接口需要**HTTP 状态码 + 细粒度业务错误码（`error_code`）**配合，避免全吐 `200` 或只丢生硬数字：

| HTTP 状态码 | 业务错误码示例 | 典型 AI 场景 | 允许重试？ | 前端文案与兜底动作 |
| --- | --- | --- | --- | --- |
| **400** Bad Request | `INPUT_TOO_SHORT (40001)` | 有效转写不足 100 字或格式错误 | **严禁** | 提示“有效发言不足 1 分钟，暂无法提炼”，不调模型 |
| **401** Unauthorized | `TOKEN_EXPIRED (40101)` | 登录态 JWT 失效 | 刷新 Token 后 | 保留草稿并弹窗重新认证，避免丢失输入 |
| **403** Forbidden | `ACCESS_DENIED (40301)` / `QUOTA_EXCEEDED (40305)` | 无权查看保密会议或额度耗尽 | **严禁** | 区分引导“申请查看权”或“联系管理员扩容” |
| **429** Too Many Requests | `RATE_LIMITED (42901)` | 整点并发开会触发 RPM/TPM 限流 | **退避重试** | 读取 `Retry-After` 提示“排队较多，15 秒后自动重试” |
| **500** Internal Server Error | `LLM_PARSE_ERROR (50012)` | 模型吐出损坏 JSON 或服务异常 | 后端轻修 1 次 | 失败则提示“生成波动，点击重试（本次不扣额度）” |
| **504** Gateway Timeout | `UPSTREAM_TIMEOUT (50401)` | 超长会议生成超过网关等待上限 | **严禁直重发** | 引导分段总结或转异步任务，`quota_deducted=false` |

### 3. 限流与指数退避（Exponential Backoff + Jitter）

遇到 `429` 若固定短间隔循环重发，上千请求同毫秒撞击网关会酿成**重试风暴**；而 `504` 超时时上游往往仍在继续算力推理，无保护重发会让[延迟](/glossary/latency)和账单双双翻倍。产品评审需敲定三条边界：仅 `429/502/503` 进自动重试白名单（`400/401/403/504` 禁自动重发）；等待间隔按指数拉长加随机毫秒抖动（如 `1.5s+jitter -> 3s+jitter`），最多试 2 次；所有重试沿用同个 `Idempotency-Key` 保证只记账一次。

## AI 产品经理视角

审查 AI 接口比传统 CRUD 接口须格外守住四处接缝：

- **系统参数后端闭环**：`system_prompt`、`temperature` 与 `user_id` 严禁前端传入，防止抓包篡改越权。
- **失败不扣费契约化**：明确出参或账本 `quota_deducted` 标记，超时或解析失败未交付结果绝不扣客户额度。
- **出参溯源与空态约定**：如待办须含 `source_start_ms` 且约定无行动项时返 `action_items: []`，防前端渲染崩溃。
- **账本与追踪字段齐全**：响应必须回传 `trace_id`、`prompt_version` 与 `usage`，支撑毛利核算与投诉排查。

## 案例拆解

### 实战评审：「AI 会议纪要摘要接口」查出的五大隐患

后端初版接口 `POST /api/meeting/summary` 入参仅 `{ "userId": "string", "content": "string" }`、出参仅 `{ "markdown": "string" }`。产品经理在评审会上逐条穿刺，拦截五个线上隐患：

| 原草案漏洞 | 线上必爆事故 | 契约修订方案 |
| --- | --- | --- |
| **无幂等键且明文传 `userId`** | 弱网双击扣双倍点数；篡改 `userId` 可盗用他人额度 | JWT 解析 `user_id/tenant_id`；Header 强制传 UUID `Idempotency-Key` |
| **整段 `content` 无长度与基准日期** | 2 小时大会静默截断后半段；“下周三”日期幻觉 | 改结构化 `transcript_segments[]`（`100~60,000` 字），必传 `meeting_date` 与 `timezone` |
| **错误全返回 `500`** | 字数不足、无权限、限流全弹系统错误导致狂点重试 | 拆出 `40001 / 40301 / 40305 / 42901` 匹配差异化按钮提示 |
| **15s 同步超时且写死重试 3 次** | 长会耗时 24s 必报 `504`，连环重发烧 4 倍费用 | `> 15,000` 字返回 `202` 异步通知；`504` 禁重试，`429` 读 `Retry-After` 退避 |
| **出参仅一块纯 Markdown** | 无法一键同步待办、无法跳转录音时间戳、缺 `usage` | 升级为 `{ summary_id, trace_id, overview, decisions[], action_items[{ task, owner_hint, due_date, source_start_ms }], usage }` |

![AI 会议纪要摘要接口文档评审与错误码契约示意图](/images/generated/course/stage-05-technical-collaboration/01-api-and-interface-docs/01-api-and-interface-docs-scenario-map.png "展示 AI 会议纪要摘要接口的 Endpoint、Auth Header、入参约束、响应结构与 HTTP/业务错误码兜底分支")

## 方法论

### 接口契约评审“五步穿刺法”

1. **查入口与防重**：鉴权走 Header Token、高耗接口绑 `Idempotency-Key`、明确同步转 `202` 异步分水岭。
2. **卡输入上下限**：枚举化模式参数，锁死最小有效字数与最大文本上限，补齐日期时区基准。
3. **对出参映射**：对照原型核查每个展示字段类型、可空约定及溯源锚点。
4. **排错与退避**：列出 `400/401/403/429/500/504` 对应重试策略、退避阶梯、扣费口径与文案。
5. **验账本与可观测**：确认出参回传 `trace_id`、`prompt_version` 与 [Token](/glossary/token) `usage`。

## 工作产出示例

| 评审维度 | 契约字段 / 状态码 | 明确规格约束 | 页面交互与计费约定 |
| --- | --- | --- | --- |
| **幂等保护** | `Idempotency-Key` | `UUID v4` 必填，服务端缓存 5 分钟 | 重复请求返回首次 `summary_id`，只扣 1 次额度 |
| **输入边界** | `transcript_segments` | 总字符 `100 ~ 60,000` | `< 100` 报 `40001`；`> 60,000` 引导分段 |
| **溯源锚点** | `action_items[].source_start_ms` | `integer >= 0` 或 `null` | 非空渲染“回听原声”按钮；`null` 隐藏 |
| **限流退避** | `HTTP 429` (`RATE_LIMITED`) | 响应头必带 `Retry-After` 秒数 | `1.5s / 3s + jitter` 最多试 2 次 |
| **超时止损** | `HTTP 504` (`UPSTREAM_TIMEOUT`) | 同步等待上限 `25s` | 禁止重发，引导转异步或分段，`quota_deducted=false` |

## 常见误区

1. **误区：所有异常一律提示“系统繁忙”**。用户分不清缺参数（`400`）、无权限（`403`）还是排队（`429`）。
2. **误区：客户端把密钥和 `system_prompt` 放前端直连模型**。抓包即泄露且绕过安全审查。
3. **误区：遇到 `504` 超时让前端自动重试 3 次**。模型端往往已算完大半，重发会让等待和账单翻倍。
4. **误区：未约定空数组与可空值**。模型未抽出待办时返回 `null` 还是 `[]` 没说清就会让前端报错。

## 本节练习

1. **找茬练习**：审阅 `POST /v1/resumes/extract`（入参 `{text, userId}`，出参 `{result}`），找出 5 处会导致越权、截断或无法核算成本的漏洞。
2. **文案映射练习**：为合同审查接口的 `400 / 401 / 403 / 429 / 504` 各写一句 25 字内引导文案并标明是否重试。
3. **退避练习**：摘要模型限流 30 RPM，早会集中涌入 120 请求。设计含 `Idempotency-Key`、退避阶梯和 `202` 异步的防雪崩方案。

## 本节作业

使用[AI 产品技术协作清单模板](/templates/tech-collaboration-checklist-template)，输出一份**《API 接口契约评审与错误码兜底规格书》**（不少于 700 字），须含 Endpoint 与鉴权幂等头、JSON 入出参约束、6 类状态码业务映射及退避不扣费口径。

## 自测题

### 题目 1

类型：单选题

问题：评审“AI 会议纪要摘要接口”时，为防止弱网双击导致同一场会议触发两次模型推理并扣减双倍额度，最可靠的契约设计是什么？

A. 仅在前端按钮加 1 秒防抖，后端不做校验
B. 在请求头强制要求传入唯一的 `Idempotency-Key`，服务端在缓存窗内对相同键复用首次结果且不重复扣费
C. 把接口改成 `GET` 请求并在 URL 参数拼接全部转写正文
D. 每次点击更换不同的 `user_id`

答案：B

解析：前端防抖拦不住弱网自动重发；服务端基于 `Idempotency-Key` 做幂等缓存才能保证只推理、只计费一次。

### 题目 2

类型：多选题

问题：评审 `POST /v1/meetings/{meetingId}/summaries` 状态码与重试规范时，哪些设计符合高可用与体验原则？

A. 区分 `401`（登录过期）与 `403`（无权限或额度耗尽），给出不同引导
B. 仅对 `429` 和瞬时 `503` 启用带抖动的指数退避，对 `400` 参数错误严禁重试
C. 遭遇 `504` 超时时立刻自动无限重发直到成功
D. 在 `429` 响应头返回 `Retry-After` 指导客户端等待后再请求

答案：A、B、D

解析：`400` 重试无效；`504` 超时盲目重发会制造重试风暴与翻倍账单（C 错误）。

### 题目 3

类型：判断题

问题：在会议纪要接口文档中，是否返回 `trace_id` 和 `usage` 字段只影响后端日志存储，与产品功能规划及成本核算无关。

A. 正确
B. 错误

答案：B

解析：`usage` 支撑扣费与毛利核算，`trace_id` 是排障与 Bad Case 溯源唯一线索键，必须写进契约。

### 题目 4

类型：单选题

问题：原同步接口超时设 20 秒，但 1 小时以上的长会议平均需 34 秒导致频繁报 `504` 且后台仍在继续烧 Token。最合理的架构调整是什么？

A. 把所有网关的同步 HTTP 超时强行拉长到 10 分钟
B. 按文本长度分流：短会议走流式；超长会议直接返回 `202 Accepted` 与 `job_id` 转异步队列并在完成后通知用户
C. 直接限制所有用户只能传 5 分钟内录音
D. 隐藏报错信息让页面一直转圈

答案：B

解析：通过 `202` 异步任务配合完成通知，既消除长连接超时失败又能保障结果可靠交付。

### 题目 5

类型：简答题

问题：为什么指数退避里必须加入“随机抖动（Jitter）”，产品经理又要在重试策略里敲定哪三个边界？

答案：若数百个受限请求严格按固定 `1s -> 2s -> 4s` 同时重试，会在下一整秒再次集体撞击网关；随机抖动可打散并发波峰。产品须定清：允许重试的白名单状态码、最大重试次数与总等待上限、以及失败后文案与不扣费口径。

解析：考察指数退避防撞车原理与前端等待预算、计费口径对齐能力。

### 题目 6

类型：案例分析题

问题：AI 会议摘要上线后出现两类投诉：发言提“下周二给答复”常被错推成上月日期；10 秒钟杂聊试音也硬凑出三条行动项。请从接口入出参与业务码契约给出整改措施。

答案：1）入参强制要求传入 `meeting_date` 与 `timezone` 基准锚点并校验格式，消除相对时间幻觉；2）前置校验拦截有效文本低于 100 字的请求（返回 `40001` 提示发言过短且不调模型），并在出参约定无决议时返回 `action_items: []` 展示空状态提示卡片。

解析：通过入参锚点、下限错误码拦截和出参空态规范从契约层根治两类缺陷。

## 延伸学习

- 上一阶段收官：[第四阶段第 7 课：阶段项目——完成 AI 产品完整解决方案](/learn/stage-04-ai-product-design/07-stage-project-ai-product-solution)
- 下一课：[模型接入流程如何理解？](/learn/stage-05-technical-collaboration/02-model-integration)
- 关联术语：[API](/glossary/api)、[Rate Limit](/glossary/rate-limit)、[Latency](/glossary/latency)、[Token](/glossary/token)
- 实战模板：[AI 产品技术协作清单模板](/templates/tech-collaboration-checklist-template)

## 本节小结

- 评审 AI 接口紧盯五件事：幂等防重、枚举与长度边界、出参溯源与账本字段、HTTP/业务码分层、白名单指数退避。
- `400 / 401 / 403 / 504` 不可盲目自动重试；`429` 须遵循 `Retry-After` 与随机抖动退避。
- 把空态规则和失败不扣费写进契约，能省掉联调期绝大多数扯皮。
