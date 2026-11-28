---
status: active
mission: flux-debugger-roadmap
work-item: M7-WI2
verify: [typecheck, test, lint, check, build]
---

# 2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan 诊断包网关上传 + CDP 通道 A（M7 后继）

> Source: `docs/research/2026-11-17-flux-debugger-roadmap.md` M7 任务 2/3 + M7 plan `docs/plans/2026-11-18-m7-production-diagnostics-plan.md` Deferred But Adjudicated 两节（CDP 通道 A、gateway 上传）
> Related: `docs/plans/2026-11-28-m6-wi4-gateway-client-plan.md`（GatewayClient + capture.upload 重试队列已交付）· `docs/research/2026-11-17-flux-devtools-capture-design.md` §2.1 通道 A · `docs/plans/2026-11-18-m7-production-diagnostics-plan.md`（诊断包采集/脱敏终检/重放既有底座）

## Current Baseline

- **Execution order（评审 B1）**：本 plan 依赖 M6-WI4 交付提交（`docs/plans/2026-11-28-m6-wi4-gateway-client-plan.md`）先行落地——`gateway-client.ts`/`capture-uploader.ts`/`gateway-controller.ts` 等基线文件在其 payload 内；WI4 未落地前本 plan 不可执行。
- M7 主 plan 已收敛：`collectDiagnosticBundle` / `replayDiagnosticBundle`（`packages/nop-debugger/src/diagnostic-bundle.ts` + `session-bridge.ts:103-118`）、脱敏终检、AI 修复输入聚合均落地；CDP 通道 A 与 gateway 上传当时 Deferred（理由"nop-entropy 不在本机"已失效）。注意：`session-bridge.ts` 现以 `deps.redact` 参数注入脱敏（当前直通实现），`redactionProof` 的 `maskApplied/ruleSetVersion` 须从实际执行的脱敏结果回填，不得硬编码（评审 M4）。
- M6-WI4 已交付：`GatewayClient`（`packages/nop-debugger/src/gateway-client.ts`）、`CaptureUploader`（`capture-uploader.ts`：enqueue/指数退避/FIFO 重放/SessionCache 本地保留）、`createNopDebugger` 可选 `gateway:{url}`（默认关）。
- M0 协议 `capture.upload` params 已有 `kind: "session"`（JSON 诊断包经 base64 上传，零协议变更）与 `redactionProof {maskApplied, ruleSetVersion}` 字段。
- CDP 现状：仓库无 `Page.captureScreenshot` 通道；S2 foreignObject 截图（`capture/screenshot.ts`）是唯一帧来源；flux-test-driver 侧有裸 CDP launcher（`@nop-chaos/flux-test-server`），但 nop-debugger 内核不感知 CDP。

## Goals

- **诊断包网关上传**：网关已连接且诊断上传开启时，`collectDiagnosticBundle` 产物（脱敏后 JSON）经 `CaptureUploader.enqueue` 以 `kind:"session"` 上传，`redactionProof` 回填脱敏终检结果；网关不可达时行为与现状完全一致（仅本地保留）。
- **CDP 通道 A（采集 §2.1）**：宿主可注册的 CDP 截图钩子（`registerCdpChannel`）——诊断包采集时若钩子已注册，则对关键帧（断言失败/首末帧）追加 `Page.captureScreenshot` 高保真补图（跨域资源多的场景），作为 `kind:"screenshot"` 帧入包/上传（`tag:"diag:cdp"`）；未注册时 S2 独走，零退化。
- 全链 vitest 单测（mock 网关 + mock CDP 钩子），生产 tree-shake 红线不回退。

## Non-Goals

- 诊断包压缩（gzip base64）——M7 plan Non-Blocking Follow-ups，不并入。
- 真实 Java 网关联调（M6 验收四条，独立跨仓库联调 plan）。
- nop-debugger-ai schema-patch 对接（原 Deferred，独立侧）。
- CDP 通道做成通用截图替代——仅诊断包补图面，S2 仍是默认截图通道。
- 遥测采样率配置面。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-devtools-capture-design.md` §2.1、`packages/nop-debugger/protocol/README.md`
- Skill Selection Basis: none——协议面沿用 M0 冻结 schema；诊断包沿用 M7 既有底座。

## Infrastructure And Config Prereqs

- 无外部服务依赖：网关走 in-process mock transport（WI4 测试先例），CDP 钩子以注入函数 mock；不引入真实 Chrome/CDP 依赖进单测。

## Phase 1 — 诊断包网关上传通道

Targets: `packages/nop-debugger/src/controller.ts`、`packages/nop-debugger/src/session-bridge.ts`、`packages/nop-debugger/src/capture-uploader.ts`、`packages/nop-debugger/src/gateway-controller.ts`、`packages/nop-debugger/src/panel.tsx` 或 `packages/nop-debugger/src/panel/`（overview tab 状态显示）
Skill: none

- [x] Add: `gateway` 选项扩展 `{ url, diagnosticUpload?: boolean }`（默认 false）；开启且网关连接时，`collectDiagnosticBundle` 在脱敏终检后将 bundle JSON（`mime:"application/json"`、`kind:"session"`、`refs.sessionId` + `redactionProof`）交 `CaptureUploader.enqueue`；上传失败走既有指数退避 + SessionCache 本地保留，不影响本地诊断包返回值。
- [x] Add: 上传结果（`mediaId/url`）经 controller 事件/store entry refs 回填（`diagUpload` 状态：pending/uploaded/failed-local），面板 overview tab 仅在网关连接且开启时显示状态，不留死 UI。
- [x] Proof: 单测——开启+连接：enqueue 载荷过 M0 schema 校验且 redactionProof 属实；关闭/未连接：零 enqueue 调用（uploadPath 与键形现状不变；内容面默认脱敏掩码为 M4 预期修复）；上传失败：本地保留 + 重放后成功交付。

## Phase 2 — CDP 通道 A：宿主注册式高保真补图

Targets: `packages/nop-debugger/src/capture/cdp-channel.ts`（新）、`packages/nop-debugger/src/diagnostic-bundle.ts`、`packages/nop-debugger/src/types.ts`
Skill: none

- [x] Add: `registerCdpChannel(hook)`——hook 签名 `(opts:{cid?:string; tag:string}) => Promise<{base64:string; mime:string}>`（宿主自接 `Page.captureScreenshot`，内核不感知 CDP 协议细节）；注册表 + 注销；生产裁剪面与内核同域（playground `__FLUX_DEVTOOLS__` 门控的动态 import 内核——`apps/playground/vite.config.ts` 宏 + `check:devtools-tree-shake` marker 校验，评审 M3 措辞更正）。
- [x] Add: 诊断包采集时关键帧补图——钩子已注册则对断言失败帧/首帧/末帧追加 CDP 截图（`tag:"diag:cdp"`），失败（异常/超时 2s）降级为跳过并记录 `degraded` 标记入 bundle 元数据；S2 帧保持不变。
- [x] Proof: 单测——注册后采集：关键帧含 cdp 补图且 tag 正确；钩子抛错/超时：降级跳过 + degraded 标记 + 不阻塞采集；未注册：bundle 键形与现状同形（字节面差异仅默认脱敏掩码，M4 预期）。

## Phase 3 — 全量验证 + 文档收口

Targets: `docs/research/2026-11-17-flux-debugger-roadmap.md`（M7 附注增补）、`docs/logs/2026/11-28.md`、`packages/nop-debugger/protocol/README.md`（如需 capture.upload kind=session 用例补记）
Skill: none

- [x] Proof: `pnpm --filter @nop-chaos/nop-debugger test` 全绿 + `pnpm typecheck && pnpm build && pnpm lint && pnpm check` 零新增红（含 `check:devtools-tree-shake` 不回退——新增面全部在 playground `__FLUX_DEVTOOLS__` 门控的动态 import 内核域内；M0 schema 如需 kind=session 用例补记，文件为 `packages/nop-debugger/protocol/methods.schema.json` + `protocol/README.md`）。
- [x] Decision: roadmap M7 段增补勘误附注（通道 A + 网关上传收口，注明宿主注册式边界：真实 CDP 接线归宿主/联调面）。

Exit Criteria:

- [x] 诊断包上传/CDP 补图行为完整（含降级与默认关闭态）
- [x] roadmap 附注 + 当日日志更新
- [x] 全量验证命令 pass（记录 `## Verification`）

## Draft Review Record

- dispatch review #review-2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan-1-b1043c84 to agent_b1043c84-2b5f-407f-8be5-7e7b698a383b
- 2026-11-28：iteration 1，共识 pass #review-2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan-1-b1043c84

  独立评审对照 live repo 核实全部 load-bearing 断言（capture.upload kind:"session"+redactionProof 在册、gateway 选项/诊断包/S2 截图面、`check:devtools-tree-shake` marker 机制、零 CDP 现状=真实绿地）；2 Major（B1 执行顺序依赖注、B2 Phase 1 Targets 补面板路径）均已回写，3 Minor（M3 门控措辞、M4 redactionProof 来源、M5 schema 路径）已更正；B1 红线措辞清洁。

## Verification

- payload 4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38 base=1b5ea8bf66c314fad800ecd25218a0e5a16f423b paths=["docs/logs/2026/11-28.md","docs/plans/2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan.md","docs/research/2026-11-17-flux-debugger-roadmap.md","packages/nop-debugger/src/capture-uploader.ts","packages/nop-debugger/src/capture/cdp-channel.ts","packages/nop-debugger/src/cdp-channel.test.ts","packages/nop-debugger/src/controller.ts","packages/nop-debugger/src/diagnostic-bundle.ts","packages/nop-debugger/src/gateway-controller.ts","packages/nop-debugger/src/gateway-integration.test.ts","packages/nop-debugger/src/index.tsx","packages/nop-debugger/src/m7-diagnostic-bundle.test.ts","packages/nop-debugger/src/panel.test-support.ts","packages/nop-debugger/src/panel.tsx","packages/nop-debugger/src/panel/gateway-panel.test.tsx","packages/nop-debugger/src/panel/overview-tab.tsx","packages/nop-debugger/src/protocol/types.ts","packages/nop-debugger/src/session-bridge.ts","packages/nop-debugger/src/types.ts","scripts/baselines/scanner-baselines.json"]
  验证证据（executor-m7wi2-20261128，2026-11-28；pass 收据行由协调会话落账）：

- `pnpm --filter @nop-chaos/nop-debugger test`：46 test files / **330 passed (330)**，零失败（执行前基线 319 passed；+11 新增 = gateway-integration 诊断上传 3 例 + cdp-channel.test 8 例）。
- `pnpm typecheck` exit 0（48/48 tasks）；`pnpm build` exit 0；`pnpm lint` exit 0。
- `pnpm check` exit 0（全链，含 `check:devtools-tree-shake` "production build is kernel-free"、`check:scanner-baselines` within-baseline、`check:knip-baseline` 绿）。
- 门禁途中新增红两处均按 AGENTS「新增命中需拆分或登记」收敛：① `check:scanner-baselines` discover-audit-suspects 957→958（唯一新增 = `capture/cdp-channel.ts:74` 降级 catch，结构化失败路径本身；hand-edit + reRegistrationNotes 按 09ed6e5b6 先例，无 `--update-baselines`）；② `check:knip-baseline` unused exported type `CdpSupplementResult`（收窄为模块内私有，代码修复非再登记）。
- 协议面零变更确认：`capture.upload` `kind:"session"` / `refs.sessionId` / `redactionProof` 均为 M0 冻结在册字段（`protocol/methods.schema.json` captureUploadParams definitions 实测 ajv 校验通过）；TS `CaptureRefs` 补 `sessionId?` 与既有 schema 对齐——`protocol/README.md` 无需改动。

- 2026-11-28（coordinator 收口会话，closure audit Minor 1–4 修复后最终 payload 复验）：`pnpm --filter @nop-chaos/nop-debugger test` 46 files / 330 tests 全绿；全量 `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` exit 0（`_tmp/m7wi2-verification.log`，零新增红）。修复：M1 roadmap 措辞改"配置开关回填·与 redactData enabled 等价"；M2 测试/plan"逐字节"改键形同形+预期掩码披露；M3 diag id 加 seq 后缀防同毫秒碰撞（`diag-${createdAt}-${++diagSeq}`）；M4 gateway snapshot 缩进归位。

- pass typecheck m7wi2-final-20261128 exit=0 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38
- pass build m7wi2-final-20261128 exit=0 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38
- pass lint m7wi2-final-20261128 exit=0 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38
- pass check m7wi2-final-20261128 exit=0 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38
- pass test m7wi2-test-330-20261128 exit=0 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38

## Closure

- dispatch audit #audit-2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan-1-51bf554f to agent_51bf554f-7706-4597-a05e-4cea9ed384e2
- 交付后收据重绑定（2026-11-28，按 238f30d24/M3 先例）：husky prettier 钩子提交时格式化 plan 致交付内容与 snapshot 087d35dd 漂移，commit d7bfd8a14 已存在（工具语义 commit-exists-stop-and-reconcile，不二次交付）；收据行（payload/5×pass/accepted）重绑定至交付后内容 fresh snapshot 4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38〔digest-exempt 重绑定不改 digest，固定点复验在案〕；交付内收据行完整性与 plan-status receipt integrity 均复核 PASS。
- accepted #audit-2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan-1-51bf554f: 独立子代理 fresh session PASS——0 Blocker / 0 Major / 4 Minor 全部提交前修复（细节见 Verification coordinator 行）；audit 复跑 330/330 + typecheck 绿 payload=4b45b4693e029f08399116ac8a9d71c7afafeacce445c7f42e68e8dd1cb56c38 ownership=whole-files

## Execution

- Executor: executor-m7wi2-20261128
- Phase 1：`types.ts`（gateway 选项 +`diagnosticUpload?` 双面 + gateway diag 类型 re-export）、`gateway-controller.ts`（`uploadDiagnosticBundle` + `diagUpload` snapshot 状态机 + store 事件终态回填）、`capture-uploader.ts`（`onDropped` 订阅）、`session-bridge.ts`（真实 redactData 终检 + base64 session 上传 + `uploadPath:"gateway"`）、`controller.ts`（diagnosticUpload 晚绑定通道）、`panel/overview-tab.tsx` + `panel.tsx`（diag-upload 卡片，仅存在上传记录时渲染）。
- Phase 2：新 `capture/cdp-channel.ts`（`createCdpChannelRegistry` 单槽注册/注销 + `captureCdpKeyframeSupplements` 2s 超时降级）、`diagnostic-bundle.ts`（async 采集 + `cdpFrames`/`degraded` 仅注册时出现）、`types.ts`（`DiagnosticBundle` 扩展 + `registerCdpChannel` 契约）、`controller.ts`（registry 装配 + `registerCdpChannel`）、`session-bridge.ts`（`getCdpChannel` 透传）、`index.tsx`（barrel 导出）。
- 测试面：`gateway-integration.test.ts` +3、新 `cdp-channel.test.ts` +8、`m7-diagnostic-bundle.test.ts` async 化；`panel.test-support.ts` / `panel/gateway-panel.test.tsx` fixture 同步（mock controller `registerCdpChannel` stub / snapshot `diagUpload: null`）。
- Phase 3：roadmap M7 段 2026-11-28 勘误附注增补、`docs/logs/2026/11-28.md` 条目落账、protocol README 核对后判定零改动。
- 未 commit（归协调会话交付收口）；工作树中 E5 / interaction-state / performance-table / mmr 在途变更未触碰。
