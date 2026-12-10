---
status: active
mission: flux-cli-performance-roadmap
work-item: P4
verify: [p4-verify]
---

# 2026-12-03-fcp4 P4 多实例隔离强化（OS 剪贴板虚拟化 + frameId 下载路由 + 6 类对抗测试矩阵）

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status P4（依赖 P1 已 done `a59b98b3` 与 D2 已 done `ce332d31`）
> Related: `docs/architecture/flux-test-runner-v2.md` §5.2–§5.4（唯一权威契约）；P1 Phase 3 真机实证 `linear-replica-interactions.flux-spec.ts` 在 4 并发下命中共享 OS 剪贴板竞态（`got "userId"`），正是本 plan 维⑦ 根治对象。

## Current Baseline

- P1 已落地 per-spec `BrowserContext`（维①②③基础）、per-context `axeInjected`（维⑩）、per-spec `uploadDir` nonce 目录（维⑨）及 `Browser.grantPermissions`/`Browser.setDownloadBehavior` 传 `browserContextId`，但仍遗留 D2 §5.2 明确的 **4 处隔离缺口** 与 **§5.4 全部 6 类对抗测试（T1–T6）**：
  1. **维⑦ OS 剪贴板竞态（已由 P1 249 真机跑实证复现！）**：`navigator.clipboard` 跨 `BrowserContext` 共享 OS 系统剪贴板，致 `linear-replica-interactions.flux-spec.ts` 并发下读到相邻 spec 写入的 `"userId"`；需按 §5.2 ⑦ 落地**缺省 per-page 内存剪贴板虚拟化**（`Page.addScriptToEvaluateOnNewDocument` 注入，受 `grantPermissions` 权限位门控，未授权页拒访）。
  2. **维⑧ `Browser.downloadWillBegin` `frameId` 路由**：`bridges.ts` 当前共享单一 `downloadWaiters` / `capturedDownload` / `downloadDir`，未按 `Page.getFrameTree` + `Page.frameAttached`/`Page.frameDetached` 维护 `Map<frameId, targetId>`，并发下载会交叉满足对方 `waitForDownload` 且落入共享目录。
  3. **维⑥ `UnattributedException` 归属**：`packages/flux-test-server/src/artifacts.ts:35-39,345-353` 的 `UnattributedException` 尚未携带 `targetId`/`spec` 字段，并发多 Tab 关窗后异常无法归源。
  4. **§5.3 完整回收与 §5.4 T1–T6 对抗验证矩阵**：缺 6 类并发交叉污染对抗测试（真机/集成覆盖 cookie/storage/IndexedDB/Cache、route/initScript、fake clock+timezone+原生驱动时钟、console/pageerror/unattributed 归属、clipboard+download+upload 竞态、axe+viewport+touch）。

## Goals

- 补齐 `docs/architecture/flux-test-runner-v2.md` §5.2–§5.3 剩余全部隔离原语，并在真机 Chrome + 并发 worker 池上跑通 §5.4 **全部 6 类对抗测试（T1–T6）** + **P1 剪贴板冲突真机回归（`linear-replica-interactions` 与其它剪贴板 spec 并发 0 污染）**：
  1. **维⑦ Per-page 内存剪贴板虚拟化（`clipboard-shim.ts` 新建 + `launcher.ts`/`bridges.ts` 接入）**：在 `isolatedContext: true` 新建页通过 `Page.addScriptToEvaluateOnNewDocument` 注入隔离内存 `navigator.clipboard`（`writeText`/`readText`/`write`/`read`），权限状态由 `bridge.grantPermissions` 同步到该页（未授权调用 `readText` 抛 `NotAllowedError`，对齐浏览器安全语义；授权后独立内存存储，彻底消灭 OS 剪贴板跨 Tab 竞态）。
  2. **维⑧ Per-context `downloadDir` + `frameId` 路由（`bridges.ts` + `spec-context.ts`）**：每 Context 独立 `downloadDir`（teardown best-effort 删除）；建立 `Map<frameId, targetId>`（建页/导航完成及 `armDownload` 时经 `Page.getFrameTree` 登记，辅以 `Page.frameAttached`/`Page.frameDetached` 维护），`Browser.downloadWillBegin` 严格按 `event.params.frameId` 路由至对应 Context 的 `downloadWaiters`/`capturedDownload`（孤立事件丢弃不污染）。
  3. **维⑥ `UnattributedException` 归属增强（`artifacts.ts` + `runner.ts`）**：`UnattributedException` 新增可选 `{ targetId?: string; spec?: string }`，关窗后 `Runtime.exceptionThrown` 回填来源 `targetId` 与 `spec`。
  4. **§5.4 T1–T6 6 类对抗测试矩阵（单测 + 真机 Chrome 集成测试）**：覆盖全部 11 维交叉污染对抗（T1 Storage/Cookie/IDB/Cache、T2 Route/InitScript/Mock、T3 FakeClock+Timezone+原生时钟超时、T4 Console/PageError/UnattributedException、T5 Clipboard+Download+Upload 并发竞态、T6 Axe+Viewport+Touch）。
  5. **双包导出面（横切 5）**：`packages/flux-test-server/src/index.ts` 增量仅随 `UnattributedException` 可选字段（若未导出则零变更，如有新增导出在 Phase 1 明确列出）；`packages/flux-test-driver/src/index.ts` **零变更**。

## Non-Goals

- 不修改 daemon 协议或 profile 孤儿扫描逻辑（归 P3）。
- 不做 in-page 多实例 spike（归 P5）。

## Task Route

- Type: `implementation-only change`（按 D2 §5.2–§5.4 契约补齐多实例隔离与对抗测试）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §5.2–§5.4；`docs/backlog/flux-cli-performance-roadmap.md` P4
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置**：在 P3 提交落地后执行（避免并发改动 `bridges.ts`/`launcher.ts`/`spec-context.ts` 冲突）。
- **verify 键绑定**：`p4-verify` = `pnpm --filter @nop-chaos/flux-test-server typecheck && pnpm --filter @nop-chaos/flux-test-server build && pnpm --filter @nop-chaos/flux-test-server lint && pnpm --filter @nop-chaos/flux-test-server test && pnpm check:oversized-code-files && pnpm check:src-artifacts && pnpm check:windows-safe-filenames && pnpm check:active-doc-code-anchors && node tools/plan-status.mjs --check docs/plans/2026-12-03-fcp4-multi-instance-isolation-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No data migration.

## Test Strategy

- Tier: **Must automate** — concurrency isolation contract (T1–T6 adversarial tests covering all 11 dimensions + live Chrome multi-tab verification). Proof items precede implementation.

## Phase 1 — 先红测试 + 剪贴板虚拟化、Download `frameId` 路由与 `UnattributedException` 归属

Targets: `packages/flux-test-server/src/clipboard-shim.ts`（新建）、`packages/flux-test-server/src/download-router.ts`（新建，提取 per-context `downloadDir` 与 `frameId` 路由）、`packages/flux-test-server/src/spec-diagnostics.ts`（新建，由 `spec-context.ts` 提取 `finalizeSpecDiagnostics` 保持单文件 <650 行）、`packages/flux-test-server/src/bridges.ts`、`packages/flux-test-server/src/artifacts.ts`、`packages/flux-test-server/src/launcher.ts`、`packages/flux-test-server/src/spec-context.ts`、`packages/flux-test-server/src/runner.ts`、`packages/flux-test-server/src/bridges.test.ts`、`packages/flux-test-server/src/artifacts.test.ts`、`packages/flux-test-server/src/launcher.test.ts`
Skill: none

- [x] Proof: 先写失败单测覆盖：① `clipboard-shim` 在未授权时 `readText()`/`read()` 抛 `NotAllowedError`，授权后双页独立内存读写互不串扰（`bridges.test.ts`）；② 并发双 Context 各自 `armDownload` 后收到带不同 `frameId`（含动态 `Page.frameAttached` 子帧与 `Page.frameDetached` 撤销）的 `Browser.downloadWillBegin` 精确命中对应 `waitForDownload`（孤立 `frameId` 丢弃，teardown 拒绝挂起 waiter 并删独立 `downloadDir`）；③ `UnattributedException` 携带准确 `targetId` 与 `spec`（`artifacts.test.ts`）；先跑红确认失败后再实施。
- [x] Add: 新建 `clipboard-shim.ts`（导出 `buildClipboardShimSource()`、`buildClipboardGrantSource(permissions)`、`hasClipboardPermission()`）并在 `launcher.ts` 隔离 Context 建页时经 `Page.addScriptToEvaluateOnNewDocument` 注入、在 `bridges.ts` `bridge.grantPermissions` 同步授权位（当前文档 `page.evaluate` + `Page.addScriptToEvaluateOnNewDocument` 跨刷新持久）；新建 `download-router.ts` 并在 `bridges.ts`/`spec-context.ts`/`runner.ts` 实现 per-context `downloadDir` + `Map<frameId, targetId>`（`Page.getFrameTree` + `Page.frameAttached`/`frameDetached`/`frameNavigated`）路由与 `disposeSpecContext` 清理；在 `artifacts.ts`/`runner.ts` 为 `UnattributedException` 补 `targetId`/`spec` 归属；`packages/flux-test-driver/src/index.ts` 与 `packages/flux-test-server/src/index.ts` 零导出面破坏。

Exit Criteria:

- [x] Phase 1 新增单测与既有 `flux-test-server` 单测全绿（43 files / 371 tests passed，含 Phase 1 新增 3 项 proof + `artifacts.test.ts` 归属断言）
- [x] 无文件超 700 行红线（所有改动/新建源码与测试文件严格 < 650 行，最大 `runner.ts` 635 行、`spec-context.ts` 降为 546 行）
- [x] No log entry required at Phase 1 (consolidated in Phase 2)

## Phase 2 — T1–T6 6 类真机并发隔离对抗测试矩阵 + `linear` 剪贴板回归实证

Targets: `packages/flux-test-server/src/isolation-matrix.test.ts`（新建，481 行，真机 Chrome 并发对抗 T1–T6 集成测试，本地无 Chrome 时由 `discoverBrowserExecutable()` 显式 fail-fast 报错而非静默 skip）、`packages/flux-test-server/src/isolation-matrix.test-support.ts`（新建，162 行，进程内 loopback HTTP 夹具 + 确定性 `/barrier` 并发同步）、`_tmp/flux-cli-perf/2026-12-03-p4/`、`docs/logs/2026/12-03.md`、本 plan
Skill: none

- [x] Add: 编写 `isolation-matrix.test.ts` 在真实 Chrome（`workers >= 2`）上并发执行 §5.4 全部 **6 类对抗测试（T1–T6）**（连续 4 轮复跑 6/6 全绿，耗时 4.8–9.5s）：
  - T1：Storage & Cookie（cookie / localStorage / sessionStorage / IndexedDB / CacheStorage）双向并发写零可见 + `--no-multi-instance` 对照；
  - T2：Route / `addInitScript` 与本地 HTTP mock server 并发拦截零串扰；
  - T3：Fake Clock（2000-01-01 UTC）∥ 真时钟（Asia/Shanghai）并发交叉 + 原生驱动时钟超时精准触发；
  - T4：Console / PageError / 窗外 `UnattributedException`（校验 `targetId` 与 `spec`）零污染并行绿页；
  - T5：Clipboard（授权 A/B 4 轮并发读写异值 + 未授权 C 拒访 `NotAllowedError`）+ 同毫秒 `frameId` 并发 Download（含真机物理磁盘双 `downloadDir` 验证与 teardown 清理）+ 同毫秒同名 Upload（`same.txt` `'AAA'` vs `'BBB'`）零覆写；
  - T6：Axe + Mobile Viewport (375×667) + Touch ∥ Desktop Viewport (1280×800) + 独立首次 `axeRun` 零串扰。
- [x] Proof: 真机 4 并发（Vite 严格端口 `14275`，`nop-chaos-flux-master` 树，报告 `_tmp/flux-cli-perf/2026-12-03-p4/clipboard-replicas.json`）实测：
  - **全部 4 个健康剪贴板 spec 4 并发连续 3 轮（含 P1 实证中覆写 `"userId"` 的直接污染源 `code-editor.flux-spec.ts`）**：`linear-replica-interactions.flux-spec.ts` + `code-editor.flux-spec.ts` + `text-icon-visual-fields.flux-spec.ts` + `ai-coverage-widgets.flux-spec.ts` **12/12 全绿**（Round 1 冷启动 4/4 `53.8s`，Round 2 4/4 `18.6s`，Round 3 4/4 `18.8s`，`linear` 3/3 全部通过，彻底消除 P1 `got "userId"` OS 剪贴板竞态）；
  - **3 复刻 spec 并发对照（`linear`/`notion`/`cal`）**：`linear-replica-interactions` **PASS**（`8236ms`，剪贴板 3 处断言全过）；`notion-replica-interactions`（Case 05 弹窗底边复制按钮点击）与 `cal-replica-interactions`（Case 09 单选校验未过）与 P1 `--serial` 基线（`_tmp/flux-cli-perf/2026-12-02-p1/serial.json`）报错逐字一致，均属 `master` playground 既有 UI 失败（零剪贴板串扰）；
  - 运行完整 `p4-verify` 确认全绿，并在 `docs/logs/2026/12-03.md` 记录 P4 证据与 When Closing #8 record-note 评估。
- [x] Follow-up: `No owner-doc update required`（契约由 `docs/architecture/flux-test-runner-v2.md` §5.2–§5.4 承载）。

Exit Criteria:

- [x] T1–T6 6 类真机并发隔离对抗测试全部通过（覆盖全部 11 维，零污染证据在案，44 files / 377 tests 全绿）
- [x] 4 并发剪贴板实跑验证全绿（4 个健康剪贴板 spec 含 `linear`+`code-editor` 3 轮 12/12 全绿，消除 P1 `got "userId"` 竞态；`notion`/`cal` 与 P1 `--serial` 基线 1:1 既有失败对照披露在案）
- [x] `p4-verify` 全绿，日志与 record-note 评估落盘
- [x] No owner-doc update required

## Execution

- Executor: agent_e04d3591-1540-455b-bf8e-5e56da42cd55

## Draft Review Record

- dispatch review #review-20261203-fcp4-multi-instance-isolation-plan-1-aa3de3a5 to agent_aa3de3a5-d459-409b-a3fc-e97d3b6331a7
- 2026-12-03：iteration 1，共识 pass #review-20261203-fcp4-multi-instance-isolation-plan-1-aa3de3a5

  首轮审查 0 Blocking / 0 Major：§5.2–§5.4 剪贴板虚拟化、`frameId` 下载路由、`UnattributedException` 归属、T1–T6 对抗矩阵与 `p4-verify` 全部核实通过，计划激活。执行注记：Phase 1 接线时一并更新 `packages/flux-test-server/src/runner.ts`。

## Verification

- payload 5c46b86fee9a9792ac06d1e3dedcf3f25593c19eddf63944883f3c9ccec4f59f base=cdea1cf1adede9e9b6144b9bd88db0e27c6b5c5e paths=["docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-03.md","docs/plans/2026-12-03-fcp4-multi-instance-isolation-plan.md","packages/flux-test-server/src/artifacts.test.ts","packages/flux-test-server/src/artifacts.ts","packages/flux-test-server/src/bridges.test.ts","packages/flux-test-server/src/bridges.ts","packages/flux-test-server/src/clipboard-shim.ts","packages/flux-test-server/src/download-router.ts","packages/flux-test-server/src/isolation-matrix.test-support.ts","packages/flux-test-server/src/isolation-matrix.test.ts","packages/flux-test-server/src/launcher.test.ts","packages/flux-test-server/src/launcher.ts","packages/flux-test-server/src/runner.ts","packages/flux-test-server/src/spec-context.ts","packages/flux-test-server/src/spec-diagnostics.ts"]
- pass p4-verify 20261203-p4 exit=0 payload=5c46b86fee9a9792ac06d1e3dedcf3f25593c19eddf63944883f3c9ccec4f59f

## Closure

- dispatch audit #audit-20261203-fcp4-multi-instance-isolation-plan-1-7f3c9a41 to agent_34612f9d-ac0f-4bf1-9979-a9ce07b77136
- accepted #audit-20261203-fcp4-multi-instance-isolation-plan-1-7f3c9a41: P4 independent closure audit accepted (0 Blocking / 0 Major / 2 Minor; §5.2-§5.4 clipboard virtualization shim, frameId download routing + per-context downloadDir cleanup, UnattributedException targetId/spec attribution, real-Chrome fail-fast T1-T6 6/6 matrix across all 11 dimensions, 4-worker clipboard proof 12/12 passed eliminating P1 userId race, driver & server index.ts zero breaking diff, 44 files / 377 tests green, p4-verify exit 0) payload=5c46b86fee9a9792ac06d1e3dedcf3f25593c19eddf63944883f3c9ccec4f59f ownership=whole-files

## Deferred But Adjudicated
