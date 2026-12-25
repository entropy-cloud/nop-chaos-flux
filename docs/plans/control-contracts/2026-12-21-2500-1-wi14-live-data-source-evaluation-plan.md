---
status: active
mission: control-contracts
work-item: M4-WI14
verify: [anchors, guide, docs, format]
---

# 2026-12-21 WI14 实时数据协议（LiveDataSource）评估计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M4-WI14
> Related: `docs/architecture/api-data-source.md`、`docs/architecture/renderer-env.md`、`docs/components/data-source/design.md`、`docs/discussions/2026-07-21-env-stream-and-websocket-extension.md`

## Current Baseline

- **`env.openSocket` 已存在并已实施**（非本 WI 新建）：`packages/flux-core/src/types/renderer-api.ts:170-238` 定义 `WebSocketOptions`（protocols/headers/binaryType/signal）、`WebSocketConnection`（结构化 `onopen/onmessage/onclose/onerror`、send/close、readyState）与 `WebSocketOpener`；`packages/flux-core/src/utils/renderer-env.ts:33,73,104` 的 `decorateRendererEnv` 支持 openSocket hook；`docs/architecture/renderer-env.md` §3.3 记录职责、abort、错误模型、capability check；`docs/backlog/missing-components-and-designer-roadmap.md` 记录 `stream/openSocket` 2026-07-23 已实施。
- **现有消费先例**：
  - `packages/flux-renderers-3d/src/data-source/industrial-adapter.ts:37-175` 的 `IndustrialAdapter` 仅消费 `env.openSocket`（capability check、同步返回、`on*` 赋值），自己实现 `ReconnectionManager` 指数退避（maxRetries 10/base 500ms/max 30s）、subscribe 帧、address→tag 映射/类型转换、scope.update；`packages/flux-renderers-3d/src/renderer/hooks/use-data-sources.ts` 做 `dataSources` effect 接线（变更时 disconnectAll/重连）。`use-data-sources.test.tsx` 覆盖 openSocket 缺失/调用；`IndustrialAdapter` 不是通用 LiveDataSource 协议。
  - `packages/flux-xlang-debug/src/client/debug-client.ts:47,81-` 消费 `openSocket` 建立调试 WS 客户端，`xlang-debug-editor.tsx` 做 capability check/缺失错误；连接/重连/协议属于该领域 adapter。
- **data-source 明确不做 ws**：`docs/components/data-source/design.md:129` 记录 roadmap 裁定 `ws` 低优先“当前不实现”，理由：ws 是连接生命周期（open/message/close/reconnect），HTTP 请求生命周期（请求→成功/失败）语义不同，混入会污染 sendOn/initFetch 契约，归独立 plan。
- **提案责任未在核心实现**：LiveDataSource 提案的 snapshot+增量、seq/version 去重、断线重连、背压、暂停、过期等责任当前没有 flux runtime 通用层；各领域 adapter 自行实现的重连/映射/状态发布不等同通用协议。`env.stream`（SSE/NDJSON）属于 HTTP 流式响应（`renderer-env.md` §3.2），不是双向长连接。
- **WheelPicker 家族已定型**：5 个注册 type（`picker-view`、`wheel-picker`、`wheel-date-picker`、`wheel-time-picker`、`wheel-cascader`）共享 `wheel-view.tsx` 内核，`docs/components/wheel-picker/design.md:7-15,24-40` 已记录；roadmap WI14 注明确“不作 WI”，本 WI 不新增 `WheelPicker` 类型/不改滚轮实现。
- 这是一项 M4 人工裁定 gate 的评估材料（业务范围不预置结论），AI 只产出评估材料/owner doc；本 WI 不新建连接层、不改 `env`/data-source/runtime/renderer/包，docs-only。根用户直接目标“执行 control-contracts-roadmap.md 直到彻底完成”授权本 WI 范围内的 docs-only 评估交付，不授权实现 LiveDataSource 或任何运行时协议。
- 工作树有并发 dirty flux-guide 文件，本 WI 不触碰；现有 owner docs 无 LiveDataSource evaluation 节。

## Goals

- 在既有 owner 文档中落位 **LiveDataSource / openSocket 评估材料**（不另建竞争 owner 文档）：
  - `docs/architecture/api-data-source.md` 新增 `## LiveDataSource / OpenSocket Evaluation (WI14)` 节：清晰区分 `data-source`（HTTP request/source lifecycle）与 `env.openSocket`（低层双向连接原语）职责；对照表评估提案责任（snapshot+delta、seq/version 去重、断线重连、背压、暂停、过期）当前由谁拥有、核心是否已有、缺失后果；记录 **不新建 LiveDataSource 协议层/不新增连接层** 的评估结论（评估材料/推荐）及理由：现有 `openSocket` 原语 + 领域 adapter 已覆盖已有用例（3D industrial、xlang debug），通用协议需求/责任契约未汇总且无跨域 demand；`ws` 不混入 data-source `sendOn/initFetch` 契约；保留 future trigger：若出现跨 renderer/跨域真实需求，须另立人工批准 plan-first 定义独立 `LiveDataSource` owner（状态机/重连/seq/version/背压/暂停/过期/测试/降级），复用 `env.openSocket` 而不扩建 `data-source.ws`。
  - `docs/architecture/renderer-env.md` §3.3 增补使用边界短段：`openSocket` 只是连接原语，不提供自动重连/退避/去重/背压/暂停/过期状态机；消费者必须 capability check、缺失时 fallback/error、负责连接生命周期/事件清理/abort/signal；指向 `api-data-source.md` WI14 评估与现有先例（IndustrialAdapter/xlang debug）；不改变接口/实现。
  - `docs/components/data-source/design.md` §12 风险/后续：将既有 ws 段落更新为 WI14 evaluation 指针（仍不实现 ws；评估结论不新增协议；触发条件与 owner 指针）。
- 在日志记录 WheelPicker 家族已定型、本 WI 不改滚轮家族、未新增 `WheelPicker` 类型/未改 `wheel-view`（仅评估记录）。
- 运行文档验证（anchors/guide/docs/format），无代码/门禁变更；不声称 full-green。

## Non-Goals

- 不实现 LiveDataSource / 连接层 / 重连 / seq-version 去重 / 背压 / 暂停 / 过期；不新增 `data-source.ws` 字段或任何 schema/runtime 字段。
- 不修改 `env.openSocket`、`WebSocketOpener`、`decorateRendererEnv`、flux-action/runtime/data-source 代码、`use-data-sources`/`IndustrialAdapter`/debug-client 行为、不新增/修改测试。
- 不改变既有 `docs/components/data-source/design.md:129` 的 ws 不实现裁定，不把 `env.stream` 与 WebSocket 混同。
- 不新增/修改 WheelPicker 家族、不新增 `WheelPicker` 类型、不改 `wheel-picker/design.md`（其家族已定型；本 WI 只评估实时数据协议）。
- 不修改 `docs/analysis/` 与并发 dirty flux-guide 文件；不设置未批准业务范围。
- 不做未来 LiveDataSource 接口/具体协议拍板（仅产出评估材料与触发条件；实现需人工批准）。

## Test Strategy

- Tier: **Not applicable** — docs-only evaluation material/owner documentation; no runtime/code change.
- Verification: `anchors`、`guide`、`docs`、`format`；人工 proof 检查评估矩阵/职责区分/当前先例引用/触发条件齐全，无代码或实现声明。

## Task Route

- Type: `verification or audit work`（docs-only LiveDataSource 评估材料与 owner 文档）
- Owner Docs: `docs/architecture/api-data-source.md`、`docs/architecture/renderer-env.md`、`docs/components/data-source/design.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Human Approval Gate (M4 人工裁定 / 业务范围)

- 授权来源：根用户直接目标指令“执行 control-contracts-roadmap.md 直到彻底完成”；范围仅限 WI14 docs-only 评估材料 + owner doc，不授权新建 LiveDataSource 协议/连接层、运行时/环境接口或任何产品实现。未来是否立项 LiveDataSource 需人工裁定（本 WI 只记录评估材料与未来触发条件，不预设实施）；任何未来实现须另立 plan-first + 独立 review/closure。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无新依赖。
- 验证命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2500-1-wi14-live-data-source-evaluation-plan.md docs/architecture/api-data-source.md docs/architecture/renderer-env.md docs/components/data-source/design.md docs/logs/2026/12-21.md`
- docs-only，不运行全量 typecheck/build/test/check，不声称 full-green；验证范围限定文档。

## Phase 1 — 证据盘点、评估矩阵落位与 owner 文档更新

Targets: `docs/architecture/api-data-source.md`、`docs/architecture/renderer-env.md`、`docs/components/data-source/design.md`
Skill: none

- [x] Proof: 先核对 live 证据：renderer-api openSocket 接口/options/connection（:170-238）、renderer-env §3.3 与 decorator hooks（`renderer-env.ts:33,73,104`）、IndustrialAdapter 消费与重连逻辑（`:37-175`）、use-data-sources dataSources 接线、xlang debug client openSocket 消费/缺失路径、`docs/components/data-source/design.md:129` 既有 ws 不实现裁定、`env.stream` 与 data-source HTTP 生命周期文档、WheelPicker design 5 type/共享内核（`wheel-picker/design.md:7-15,24-40`）与 5 个注册 type；记录哪些提案责任已有领域实现、哪些核心缺失。
- [x] Decision: 写入评估材料（owner 文档）：`LiveDataSource` 当前**不进入 Flux core / 不新增连接层**；保持 `data-source` HTTP 生命周期与 `openSocket` 低层传输分离；现有领域 adapter（IndustrialAdapter/xlang debug client）自持重连/映射/生命周期，`env.openSocket` 已足够作为宿主注入连接原语；提案的快照+增量/seq-version 去重/背压/暂停/过期无统一核心/跨域 demand，不能以 data-source.ws 混入实现。
- [x] Add: `docs/architecture/api-data-source.md` 新增 `## LiveDataSource / OpenSocket Evaluation (WI14)`：职责对照（data-source HTTP request lifecycle、env.stream SSE/NDJSON、env.openSocket bidirectional transport、domain adapter responsibilities）；责任评估表（snapshot+delta/seq-version dedupe/reconnect/backpressure/pause/expiry：current owner/exists?/gap/decision）；评估结论（no new protocol now，保留 future trigger：真实跨域需求 → 独立人工批准 plan 定义 LiveDataSource owner，复用 openSocket、不扩建 data-source.ws，列出未来计划必须覆盖项）；引用 live 文件/先例，不写新 API。
- [x] Fix: `docs/architecture/renderer-env.md` §3.3 增加 openSocket 使用边界/责任短段（仅连接原语、capability check、消费者自持 reconnect/退避/去重/背压/暂停/过期与事件清理、host fallback；先例 IndustrialAdapter/xlang debug；WI14 评估指针；接口/实现不变）。
- [x] Fix: `docs/components/data-source/design.md` §12 的 ws 段落追加 WI14 evaluation 指针/结论（仍不实现 ws；不新建协议；触发条件和 owner 指针）；不改既有 HTTP/data-source 契约。
- [x] Proof: grep 评估节/责任表/结论/未来 trigger/现有先例路径存在且引用真实；运行 `anchors`/`guide`/`docs`/`format`。

Exit Criteria:

- [x] 三份 owner 文档包含 LiveDataSource/openSocket 评估材料、职责矩阵、结论与未来触发条件，未新建连接层/协议实现。
- [x] WheelPicker 家族仅记录已定型/不在本 WI scope，未新增类型/改滚轮代码/文档；无代码/门禁变更；无日志条目（Phase 2）。

## Phase 2 — 日志与最终验证

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI14 聚合收口记录（LiveDataSource 评估结论/未来触发、openSocket 职责边界/先例、WheelPicker 已定型未改、验证结论）。
- [x] Proof: 运行 `anchors`、`guide`、`docs`、`format` 全部 exit 0，记录四条 pass 行（带 payload）；`git status` 确认仅交付路径改动、并发 dirty flux-guide 其他文件未触碰；`node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2500-1-wi14-live-data-source-evaluation-plan.md` 通过。

Exit Criteria:

- [x] 日志更新；四项验证 pass 并记录；无 full-green 声称；无代码/运行时/协议实现变更。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2500-1-wi14-live-data-source-evaluation-plan.md`
- `docs/architecture/api-data-source.md`
- `docs/architecture/renderer-env.md`
- `docs/components/data-source/design.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI14 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi14-20261221-1-648fd8a0 to wi14reviewer
- 2026-12-21：iteration 1，共识 accepted #review-ccwi14-20261221-1-648fd8a0
  - 独立复审接受；执行采纳 minor：backlog 仅证实已实施，日期 2026-07-23 归 renderer-env §3.3/§4.3；IndustrialAdapter 用 domain-local `ReconnectionManager`（reconnection-manager.ts）；data-source/design.md:129 原句保留、WI14 指针 append-only。

## Closure Findings

## Verification

- payload 916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e base=b92159681dd73106627e8b01b008885f36261188 paths=["docs/architecture/api-data-source.md","docs/architecture/renderer-env.md","docs/components/data-source/design.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2500-1-wi14-live-data-source-evaluation-plan.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors ccwi14-20261221-anchors exit=0 payload=916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e
- pass guide ccwi14-20261221-guide exit=0 payload=916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e
- pass docs ccwi14-20261221-docs exit=0 payload=916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e
- pass format ccwi14-20261221-format exit=0 payload=916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e

## Execution

- Executor: wi14executor

## Closure

- dispatch audit #audit-ccwi14-20261221-1-e25a5241 to wi14auditor

- accepted #audit-ccwi14-20261221-1-e25a5241: scope, citation, docs-only, verification and exact payload checks pass; closure accepted. payload=916f70cfbd4b33e0d685d161ffdd7b35a5b20047d5891ecadece5e72c4d5bf8e ownership=whole-files

## Deferred But Adjudicated

### LiveDataSource 协议层实现（快照/增量/去重/重连/背压/暂停/过期）

- Classification: `out-of-scope improvement`（未来人工裁定/plan-first）
- Why Not Blocking Closure: WI14 交付物是评估材料 + owner 文档（docs-only）；现有 `env.openSocket` 只有连接原语，领域 adapter 已覆盖已有先例；无跨域 demand，不能在本 WI 新建连接层或把 ws 混入 data-source HTTP 生命周期。评估结论和未来触发条件已写入 owner docs。
- Successor Required: `yes` — 若出现真实跨 renderer/跨域需求，先人工批准独立 LiveDataSource 协议 plan（定义状态机/重连/seq-version/背压/暂停/过期/测试/降级），复用 openSocket，不扩建 `data-source.ws`。

### WheelPicker 家族评估

- Classification: `out-of-scope improvement`（已定型，不作 WI）
- Why Not Blocking Closure: 5 个注册 type 共享 WheelView 内核，`docs/components/wheel-picker/design.md` 已记录；roadmap 明确不作 WI，本 WI 不新增 `WheelPicker` 类型/不改实现。
- Successor Required: `no`
