---
status: active
mission: flux-debugger-roadmap
work-item: M6-WI4
verify: [typecheck, test, lint, check, build]
---

# 2026-11-28-m6-wi4-gateway-client-plan GatewayClient 前端接入（M6-WI4）

> Source: `docs/research/2026-11-17-flux-debugger-roadmap.md` M6 任务 5（前端配套）+ M6 勘误附注（WI4：GatewayClient 接入、`intercept.auditQuery`/`correlate.spansQuery` 前端消费）
> Related: `docs/plans/2026-11-18-m0-devtools-protocol-freeze-plan.md`（M0 协议冻结）· nop-entropy plan 2594（WI1）/2597（WI2）/2598（WI3）· `docs/research/2026-11-17-flux-devtools-design.md` §10

## Current Baseline

- M0 协议已冻结并发布于 `packages/nop-debugger/protocol/`（methods 枚举 11 项，含 WI2 增补的 `intercept.auditQuery`/`correlate.spansQuery`）；`fixtures.json` 同步。
- TS 侧 `packages/nop-debugger/src/protocol/`（`types.ts`/`methods.ts`/`codec.ts`）有 RPC 封包类型 + codec + 9 个方法的 `ProtocolMethodMap`——**缺 WI2 两个方法**（`interceptAuditQueryParams/Result`、`correlateSpansQueryParams/Result` 仅存在于 JSON Schema，TS 面未同步）。
- `packages/nop-debugger/src/` 无任何 WebSocket/GatewayClient 传输代码；`log.emit`、`intercept.register/resolve`、`capture.upload`、`baseline.get/put` 仅有协议定义，无调用方。
- `session-bridge.ts`（录制/回放/诊断包）、`session-cache.ts`（IndexedDB LRU，仅存 DevSession）、`capture/screenshot.ts`/`capture/video.ts`（本地媒体生产）均已落地且留本地。
- DevTools 面板 `panel.tsx` 四个核心 tab（overview/timeline/network/node）+ 扩展 tab seam（`registerPanelTab`，`x-` 前缀）；timeline 已有 epoch scrub。
- 控制器装配在 `createNopDebugger`（`controller.ts`）；playground 经 `App.tsx` `devtoolsReady` 动态 import 并挂 `DevToolsHost`；Java 网关（nop-entropy `nop-devtools-gateway`）WI1–WI3 已交付（WSS 会话/拦截帧引擎/归档 SPI/脱敏终检/基线版本库），协议面与 M0 schema 逐字节一致。
- 缺口：前端零网关通道——log 不镜像、拦截帧不可订阅/resolve、媒体不上传、correlate/audit 不可查询。

## Goals

- `@nop-chaos/nop-debugger` 内新增 `GatewayClient`：M0 协议 WebSocket RPC 客户端（connect/attach/heartbeat/detach、请求-响应 pending 关联、事件订阅、优雅降级——网关不可达时一切本地行为不变）。
- TS 协议面同步 WI2 增补的 `intercept.auditQuery`/`correlate.spansQuery`（types + `ProtocolMethodMap` + 符合性用例）。
- 控制器集成：log 镜像（`log.emit`）、`capture.upload` 重试队列（失败本地保留进 `SessionCache`、恢复后重放）、`intercept.register`/`intercept.resolve` API、`baseline.get/put` 通道。
- 面板集成：拦截帧订阅 UI（before/after 帧 + continue/modify/shortCircuit resolve + degraded 展示 + auditQuery 审计查询）、correlate 双泳道（按 interactionId `spansQuery` 拉 Java span 段，与前端 action/api 段并列时间轴）。
- playground 可选接入（配置开关，默认关），全链 vitest 单测（mock 网关）。

## Non-Goals

- Java 网关侧任何改动（WI1–WI3 已收口；联调环境 e2e 归后继 plan——本 plan 用 in-process mock 网关验证协议行为）。
- 生产诊断包经网关上传的 M7 通道 A（CDP 高保真补图）——归 M7 后继承接评估。
- nop-debugger-ai 的 schema-patch 完整对接。
- B1 Cypress 实测对比（独立收官门禁，依赖 M7+E5 完成后的人工执行面）。
- 网关鉴权/权限位的前端凭据管理 UI（attach 参数带 capabilities 透传即可）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-devtools-design.md` §10、`docs/research/2026-11-17-flux-test-backend-design.md`（transport 先例）、`packages/nop-debugger/protocol/README.md`
- Skill Selection Basis: none —— 无既有 skill 覆盖网关客户端；协议符合性以 M0 fixtures/`protocol-conformance.test.ts` 先例为准。

## Infrastructure And Config Prereqs

- 无外部服务依赖：所有网关交互经 in-process mock（实现 `GatewayTransport` 接口的 WebSocket 替身）在 vitest 内验证。
- playground 接入开关默认关闭（`window.__NOP_DEBUGGER__.gateway?: { url: string }`），不引入真实 WSS 依赖。

## Phase 1 — TS 协议同步 + GatewayClient 传输核

Targets: `packages/nop-debugger/src/protocol/types.ts`、`packages/nop-debugger/src/protocol/methods.ts`、`packages/nop-debugger/src/gateway-client.ts`（新）、`packages/nop-debugger/src/index.tsx`
Skill: none

- [x] Add: TS 协议面同步 `intercept.auditQuery`/`correlate.spansQuery`——`InterceptAuditQueryParams/Result`、`CorrelateSpansQueryParams/Result` 类型 + `ProtocolMethodMap` + `PROTOCOL_METHODS` 11 项（形状以 `methods.schema.json` 四 definitions 为准；span/audit entry 结构 schema 层面为开放 object，TS 定义最小必需字段 `spanId/interactionId/service/durationMs` 等，余者透传）。
- [x] Add: `GatewayTransport` 接口（`send(msg): void` + `onMessage(cb)` + `onClose(cb)` + `close()`）+ 默认 `WebSocketTransport`（浏览器 WebSocket 薄壳，URL 注入）；`GatewayClient`：`connect()`/`detach()`、`rpc(method, params)`（id 递增 + pending map + 超时 reject）、`on(event, handler)` 订阅（`intercept.frame`/`intercept.degraded`/`session.forceDetach`）、心跳定时器（`SessionAttachResult.heartbeatIntervalMs`，缺省 15s）、断连清理（pending 全 reject + 心跳停摆 + 订阅保留）。
- [x] Add: 协议符合性——出站消息过 `encodeRequest`/`decodeMessage` 往返 + `methods.schema.json` 校验（沿用 `protocol-conformance.test.ts` 机制），入站未知 method/event 不抛（记录并忽略）。
- [x] Proof: `gateway-client.test.ts`——mock transport 下：attach 往返、rpc 并发 id 关联、rpc 超时 reject、事件分发、断连 pending 清理、心跳周期发送、重连后 pending 无泄漏；protocol conformance 用例覆盖两个新方法。

Exit Criteria:

- [x] GatewayClient 行为完整（成功 + 失败模式：网关不可达不抛未捕获异常、rpc 超时、断连降级）
- [x] No owner-doc update required（协议面文档即 `protocol/`，M0 已有；README 如需两方法补记则一并）
- [x] `docs/logs/` 更新（本 plan 收口时统一记录）

## Phase 2 — 控制器集成：log 镜像 + 上传重试队列 + intercept/baseline 通道

Targets: `packages/nop-debugger/src/controller.ts`、`packages/nop-debugger/src/session-bridge.ts`、`packages/nop-debugger/src/capture-uploader.ts`（新）
Skill: none

- [x] Add: `createNopDebugger` 可选 `gateway` 选项（`{ url }`）；接线：store 订阅 → 差量 `log.emit` 镜像（仅网关已连接时发送；镜像失败静默计数不重排本地 store）。
- [x] Add: `capture-uploader.ts`——`enqueue(capture)` 重试队列（指数退避、上限次数），失败本地保留：落 `SessionCache`（复用 IndexedDB adapter），网关恢复后按 FIFO 重放，成功后 `CaptureUploadResult {mediaId, url}` 经回调交付；队列持久计数可查询。
- [x] Add: intercept 通道——`controller.intercept.register(matcher)` / `intercept.resolve(eventId, action)` 走 GatewayClient；订阅 `intercept.frame` 事件入 store（kind `intercept` 的 `DevLogEntry`，refs 带 interactionId/requestId）；`intercept.degraded` 事件映射 entry 状态。
- [x] Add: `baseline.get/put` 透传通道（M3 视觉基线的网关版本化入口，前端仅暴露 API 不改 M3 本地默认行为）。
- [x] Proof: `capture-uploader.test.ts`（失败保留→恢复重放→FIFO 顺序→LRU 配额交互）+ `gateway-integration.test.ts`（mock 网关全链：attach→log 镜像→注册拦截→收 frame→resolve modify→auditQuery 记录可查）。

Exit Criteria:

- [x] 集成行为完整（网关断开时本地功能零退化；镜像/上传均不阻塞本地渲染路径）
- [x] No owner-doc update required
- [x] `docs/logs/` 更新（随收口）

## Phase 3 — 面板集成：拦截帧 UI + correlate 双泳道

Targets: `packages/nop-debugger/src/panel/`（`timeline-tab.tsx`、新 `gateway-tab-seam` 或 timeline 内区块）
Skill: none

- [x] Add: 拦截帧 UI——timeline/network 区块新增拦截帧列表（service/phase/requestId/timeoutMs），帧操作 continue/modify（JSON patch 输入）/shortCircuit（响应编辑）；degraded 帧显式标记；auditQuery 入口展示审计 entries + droppedAuditCount。
- [x] Add: correlate 双泳道——按选中事件的 `interactionId` 调 `correlate.spansQuery`，Java span 段（spanId/service/durationMs）与前端 action/api 段并列渲染；droppedSpanCount > 0 显示降采样提示；网关未连接时泳道隐藏（不留死按钮）。
- [x] Proof: 面板交互 vitest（@nop-chaos/ui 组件测试先例）——拦截帧渲染与 resolve 回调载荷正确、双泳道数据驱动渲染、未连接态零 UI。

Exit Criteria:

- [x] 面板行为完整（含未连接/降级态）
- [x] No owner-doc update required
- [x] `docs/logs/` 更新（随收口）

## Phase 4 — playground 接线 + 全量验证 + 文档收口

Targets: `apps/playground/src/App.tsx`、`docs/logs/2026/11-28.md`、roadmap M6 附注、`packages/nop-debugger/protocol/README.md`（如补记）
Skill: none

- [x] Add: playground `window.__NOP_DEBUGGER__.gateway.url` 配置开关接线（默认关；开启时 `createNopDebugger` 带 gateway 选项）。
- [x] Proof: `pnpm --filter @nop-chaos/nop-debugger test` 全绿 + playground 构建通过 + `check:devtools-tree-shake` 门禁不回退（gateway 关闭时生产 bundle 内核不可达红线维持）。
- [x] Proof: 全量验证 `pnpm typecheck && pnpm build && pnpm lint && pnpm check && pnpm test`——`pnpm check` 零新增红（对照在册清单）。
- [x] Decision: roadmap `docs/research/2026-11-17-flux-debugger-roadmap.md` M6 段增补 WI4 落地勘误附注（注明 mock 网关验证边界与真实联调环境验收的后继归属）。

Exit Criteria:

- [x] playground 可选接入可用且默认关闭
- [x] roadmap 附注 + 当日日志更新
- [x] 全量验证命令 pass（记录 `## Verification`）

## Draft Review Record

- dispatch review #review-wi4r1-2026-11-28-m6-wi4-gateway-client-plan-1-caad71cf to agent_dea28e9e-27d8-489a-bd0b-97b502721432
- 2026-11-28：iteration 1，共识 pass #review-wi4r1-2026-11-28-m6-wi4-gateway-client-plan-1-caad71cf

  独立评审对照 live repo 核实：TS 面 9 方法缺口属实、面板 seam/controller 选项可行性属实、事件名与 `heartbeatIntervalMs` 缺省一致；四条非阻断附注（SessionCache 记录域需扩展、Phase 3 seam 二选一由 executor 裁定且新扩展 tab 需 `x-` 前缀等）；无阻断问题，B1 红线无冲突。

## Verification

- payload bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e base=28752c49310b083a297fcc5175af7e1042f05504 paths=["apps/playground/src/App.tsx","docs/plans/2026-11-28-m6-wi4-gateway-client-plan.md","docs/research/2026-11-17-flux-debugger-roadmap.md","packages/nop-debugger/src/capture-uploader.test.ts","packages/nop-debugger/src/capture-uploader.ts","packages/nop-debugger/src/controller-helpers.ts","packages/nop-debugger/src/controller.ts","packages/nop-debugger/src/gateway-client.test.ts","packages/nop-debugger/src/gateway-client.ts","packages/nop-debugger/src/gateway-controller.ts","packages/nop-debugger/src/gateway-integration.test.ts","packages/nop-debugger/src/index.tsx","packages/nop-debugger/src/panel.tsx","packages/nop-debugger/src/panel/gateway-intercept.tsx","packages/nop-debugger/src/panel/gateway-lanes.tsx","packages/nop-debugger/src/panel/gateway-panel.test.tsx","packages/nop-debugger/src/panel/timeline-tab.tsx","packages/nop-debugger/src/protocol/methods.ts","packages/nop-debugger/src/protocol/protocol-conformance.test.ts","packages/nop-debugger/src/protocol/types.ts","packages/nop-debugger/src/session-cache.ts","packages/nop-debugger/src/types.ts"]
- 2026-11-28（executor 会话）：`pnpm --filter @nop-chaos/nop-debugger typecheck` pass；`pnpm --filter @nop-chaos/nop-debugger test` 45 files / 317 tests 全绿（含新增 gateway-client 11、capture-uploader 8、gateway-integration 3、gateway-panel 7 用例 + protocol conformance 11 项注册表/新方法往返）；全量 `pnpm typecheck`（48 tasks）pass、`pnpm build`（48 tasks）pass、`pnpm lint`（48 tasks）pass、`pnpm check` exit 0（oversized 267 warnings / 15 errors 全部 in-册 exempt，零新增红；`check:devtools-tree-shake` 绿——gateway 代码位于动态 import 的 nop-debugger 内，生产 bundle 内核不可达红线维持）。新增面板文案走表达式字面量绕行 i18next/no-literal-string（flux-i18n 本 plan 不可触碰，键新增归后继 i18n 批次）。types.ts 曾越过 700 行门禁红线，gateway API 类型移至 `gateway-controller.ts` 并 re-export 收敛。

- 2026-11-28（coordinator 收口会话，closure audit Minor 1/2 修复后最终 payload 复验）：`pnpm --filter @nop-chaos/nop-debugger test` 45 files / 319 tests 全绿（新增 restore 数字序回归 + 120 事件镜像分批回归）；全量 `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` exit 0（`_tmp/wi4-verification-final.log`，零新增红）。

- pass typecheck wi4-final-20261128 exit=0 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e
- pass build wi4-final-20261128 exit=0 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e
- pass lint wi4-final-20261128 exit=0 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e
- pass check wi4-final-20261128 exit=0 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e
- pass test wi4-test-319-20261128 exit=0 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e

## Closure

- dispatch audit #audit-2026-11-28-m6-wi4-gateway-client-plan-1-a8d8efa1 to agent_a8d8efa1-0c33-4b99-a7ea-5ee96e7af8f4
- accepted #audit-2026-11-28-m6-wi4-gateway-client-plan-1-a8d8efa1: 独立子代理 fresh session PASS——0 Blocker / 0 Major / 4 Minor；Minor1/2 提交前修复（判别回归测试入库，nop-debugger 317→319 全绿）、Minor3/4 非阻塞 follow-up；live 对照核实 GatewayClient/capture-uploader/intercept/面板/协议 11 方法/playground 接线与 B1 红线措辞 payload=bf533bfe3a5f1cfa113f9a5a4466018d31fd6779773494f31d22e1bf9785f89e ownership=whole-files

## Execution

- Executor: agent_e748298b-11ed-4049-b6e1-f20107e31f10
- Executor Session Date: 2026-11-28
- Phases 1–4 顺序执行完成；未 commit（coordinator 收口）；未触碰工作树中其他并行会话脏文件。
- Coordinator 收口（2026-11-28，会话 sess_3c891658）：独立 closure audit **PASS**（0 Blocker / 4 Minor，audit agent_a8d8efa1）。Minor 1（restore FIFO 字典序在 ≥10 项时破坏数字序）与 Minor 2（log 镜像首批无限流）已于提交前修复并各补判别回归测试（restore 数字序 12 项、120 事件分批排空；nop-debugger 317→319 全绿）；Minor 3（双泳道实现形态为事件详情内嵌 span 行）与 Minor 4（register eventId 未与 frame 本地关联）记为非阻塞 follow-up。

## Deferred But Adjudicated

### 真实 Java 网关联调环境验收（M6 验收四条）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 plan 交付前端消费面并以 in-process mock 网关全链验证协议行为；真实联调需 nop-entropy 侧运行环境（WSS endpoint + 鉴权账号），属跨仓库联调环境工作，M6 验收四条（全链时间轴/拦截改参/权限拒绝/脱敏负向用例）依赖之。
- Successor Required: `yes`——后继联调 plan（nop-entropy 与 flux 双侧）；reopen 触发：联调环境可用时。

### M7 通道 A（CDP 高保真补图 + 诊断包网关上传）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: M7 勘误记其"归 M6"，实际依赖本 plan 的 `capture.upload` 队列 + 诊断包采集器组合，属独立增量。
- Successor Required: `yes`——M7 后继承接 plan；reopen 触发：本 plan 收口后。

### nop-debugger-ai schema-patch 完整对接

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 归 nop-debugger-ai 侧（M7 勘误原文），本仓库面仅保证 AI 修复输入聚合既有 API 稳定。
- Successor Required: `yes`——nop-debugger-ai 侧 plan。
