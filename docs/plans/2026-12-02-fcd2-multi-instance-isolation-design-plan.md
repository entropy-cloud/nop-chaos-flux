---
status: active
mission: flux-cli-performance-roadmap
work-item: D2
verify: [doc-check]
---

# 2026-12-02-fcd2 D2 设计文档—单窗口多实例隔离契约与 in-page Spike 判据

> Source: `docs/backlog/flux-cli-performance-roadmap.md` §Phase Status D2
> Related: D1（`docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md` 创建 `docs/architecture/flux-test-runner-v2.md`，为本 plan 硬前置）；汇入 `docs/architecture/flux-test-runner-v2.md` §5，作为 P4 隔离测试矩阵与 P5 in-page spike 的唯一验收依据。

## Current Baseline

- `packages/flux-test-server/src/launcher.ts:176-198` 当前通过 `Target.createTarget` 在默认 BrowserContext 创建 Tab，仅用 `Page.addScriptToEvaluateOnNewDocument` 清空 `localStorage`/`sessionStorage`，**未创建独立 `BrowserContext`**（cookie、IndexedDB、CacheStorage、权限、下载目录跨并发 Tab 共享）。
- `packages/flux-test-server/src/bridges.ts:11-32,50-160` 将 `downloadDir`、`uploadDir`、`downloadBehaviorSet`、`capturedDownload`、`downloadWaiters`、`axeInjected` 放在进程级单 `BridgeState`；`Browser.grantPermissions`（`:63`）与 `Browser.setDownloadBehavior`（`:71-75`）均未传 `browserContextId`；`Browser.downloadWillBegin` 事件在 browser 级派发且仅携带 `{ frameId, guid, url, suggestedFilename }`（无 `sessionId`/`browserContextId`），并发下会错配 `downloadWaiters`；`bridges.ts:109` 用 `${Date.now()}-${process.pid}` 拼 `batchDir`，同毫秒并发 `setInputFiles` 会目录碰撞覆写同名文件；且 `navigator.clipboard` 在操作系统层跨 `BrowserContext` 共享系统剪贴板（`cal`/`notion`/`linear` replica spec 均读写剪贴板）。
- `packages/flux-test-server/src/clock-shim.ts:65` 在目标页偏移 `performance.now`（`fixed + (realPerfNow() - perfAnchor)`）并包装 `setTimeout`/`Date`，而 `packages/flux-test-driver/src/helpers.ts:24-30`（`monotonicNow`）、`locator.ts:14,279-281`、`expect-web.ts:123`、`expect.ts:336`、`kernel.ts:177-179,242,263,273` 均未缓存原生 `performance.now` / `setTimeout` / `Date.now`，并发与假时钟下易发生驱动计时跳变。
- `route`/网络拦截现状：`flux-test-server` 当前未启用 CDP `Fetch.enable`，spec 通过 `ft.addInitScript`（`bridges.ts:53-58`、`ft.ts:159-169`，按 `page.sessionId` 天然隔离于单 Tab，但在 P5 in-page 多实例下会全局冲突）及共享 dev/mock server 交互。
- `packages/flux-test-server/src/artifacts.ts:35-39,252-354` 按 `sessionId` 过滤 CDP 事件，但 `UnattributedException`（`:35-39,345-353`）无 `targetId`/`spec` 归属字段且 `runner.ts:156` 使用单闭包 `window: SpecEventWindow | null`，无法在并发多 Tab 间隔离事件与异常归属。
- `in-page` 多实例（单页内同时挂载多个 Flux app 实例以进一步压缩浏览器 Tab 开销）尚无可行性论证与 go/no-go 判据。

## Goals

- 在 `docs/architecture/flux-test-runner-v2.md` 编写 **§5 单窗口多实例与隔离契约**：
  1. **N Target / Per-Spec `BrowserContext` 池隔离矩阵（11 维）**：
     - 明确锁定 **per-spec `BrowserContext`**（`Target.createBrowserContext` + `Target.createTarget({ browserContextId })` + `Target.disposeBrowserContext`）为并发隔离底线（将「per-worker-slot 复用 + 显式擦除」记为备选方案及弃用理由与残余风险）。
     - 逐项定义 11 维隔离契约与 CDP 原语：① cookie；② localStorage/sessionStorage；③ IndexedDB/CacheStorage；④ route/网络拦截（现行 `addInitScript` per-`sessionId` + 共享 mock server 无状态/分命名空间边界 + 未来 per-`sessionId` CDP `Fetch` 预留）；⑤ fake clock 与驱动原生时钟缓存（覆盖 `helpers.ts` / `locator.ts` / `expect-web.ts` / `expect.ts` / `kernel.ts`）；⑥ console/pageerror/`UnattributedException`（补 `targetId`/`spec` 归属契约）事件按 `targetId`/`sessionId` 归界；⑦ permissions（`Browser.grantPermissions` 传 `browserContextId`）+ **OS 剪贴板隔离策略**（per-page 剪贴板虚拟化或 runner 级剪贴板互斥锁，解决跨 `BrowserContext` 共享系统剪贴板竞态）；⑧ download（`Browser.setDownloadBehavior` 传 `browserContextId` + 按主 `frameId` 经 `Page.getFrameTree` 路由 `Browser.downloadWillBegin` 至对应 context 的 `downloadWaiters`）；⑨ upload（per-context `uploadDir` + 单调递增序号/nonce 消除 `bridges.ts:109` 同毫秒目录冲突）；⑩ `axeInjected`（按 `SpecExecutionContext` 归界）；⑪ viewport/touch/timezone/emulation（per-`sessionId` 隔离，含 `Emulation.setTimezoneOverride`）。
  2. **P4 隔离契约测试矩阵规范（6 类对抗测试，完整覆盖 11 维）**：
     - ① Storage & Cookie 交叉读写（cookie / localStorage / sessionStorage / IndexedDB / CacheStorage）；
     - ② Route/InitScript 与 Mock 网络拦截互不干扰；
     - ③ Fake Clock + Timezone 并发交叉（Tab A 冻结 2000 年 + UTC，Tab B 真时钟 + Asia/Shanghai，且驱动超时不漂移）；
     - ④ 错误/Console/UnattributedException 归属隔离（Tab A 抛未捕获异常不污染 Tab B 报告）；
     - ⑤ Permissions/Clipboard + Download + Upload 并发竞态（双 Tab 同时写不同剪贴板内容、同时触发下载按 `frameId` 归属、同毫秒上传同名文件不覆写）；
     - ⑥ Axe + Viewport + Touch 模拟状态隔离（Tab A 改 mobile viewport + touch + axe 不影响 Tab B 桌面视口）。
  3. **P5 in-page 多实例可行性 Spike 判据（5 项硬判据 + Go/No-Go 先行）**：
     - 判据 1：Flux `createRuntime` / store / registry 多实例挂载零模块级全局单例泄漏；
     - 判据 2：DOM 根容器 / Portal（Dialog/Popover/Tooltip/Toaster）/ `z-index` / CSS 变量作用域隔离；
     - 判据 3：Hash 路由（`window.location.hash`）与全局事件（`window` keydown/resize/error/`addInitScript`）去冲突方案；
     - 判据 4：现有 249 个 spec 与 `ft` API 改造成本上限（无需大规模重写 spec，或可由透明适配层承接）；
     - 判据 5：实测定量收益门禁（相对 P1+P4 多 Target `BrowserContext` 池，净全量 wall 收益 ≥15% 且 6 类隔离测试零回退）。
     - **Go/No-Go 裁决绑定**：5 项全过判 Go → 依 roadmap 横切 7 预授权向 Phase Status 追加落地行；任一项不过判 No-Go → 走 roadmap 横切 9-① 书面放弃并记录到 P5 plan `## Human Sign-Off` 节（无人工签字即视为未裁剪、scope 仍开放）。

## Non-Goals

- 不修改任何运行时或测试代码（实施在 P1、P4 与 P5——其中 `runner.ts:156` 单 `window` 与按 `targetId` 路由在 P1 落地，11 维强化与 6 类隔离测试在 P4 落地，in-page spike 在 P5 落地）。
- 不在本 plan 预判 P5 的 Go/No-Go 结论（只定可验证判据与实验方案）。

## Task Route

- Type: `architecture change`（并发隔离契约与 spike 判据设计）
- Owner Docs: `docs/architecture/flux-test-runner-v2.md` §5；`docs/backlog/flux-cli-performance-roadmap.md`
- Skill Selection Basis: `none`

## Infrastructure And Config Prereqs

- **前置依赖**：D1（`docs/plans/2026-12-02-fcd1-concurrency-execution-model-design-plan.md`）必须先落盘并创建 `docs/architecture/flux-test-runner-v2.md`（含 §5 占位节）；本 plan 在 D1 之后执行填充 §5。
- **verify 键绑定**：`doc-check` = `pnpm check:docs-garbled && pnpm check:active-doc-code-anchors && pnpm check:windows-safe-filenames && node tools/plan-status.mjs --check docs/plans/2026-12-02-fcd2-multi-instance-isolation-design-plan.md`
- **执行地**：独立 worktree `../nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`）。
- No other infra prereqs beyond existing baseline.

## Test Strategy

- Tier: **Not applicable** — pure architecture design documentation with zero runtime behavioral change; verified by `doc-check`.

## Phase 1 — 编写 `docs/architecture/flux-test-runner-v2.md` §5 隔离契约与 Spike 判据

Targets: `docs/architecture/flux-test-runner-v2.md`
Skill: none

- [x] Decision: 锁定 **per-spec `BrowserContext`**（`Target.createBrowserContext` / `Target.disposeBrowserContext`）为并发隔离底线（将 per-worker-slot 复用+擦除记为弃用备选与理由）；`--no-multi-instance` 回退默认 BrowserContext 串行执行；确定 `Browser.downloadWillBegin` 按 `frameId` 路由与 OS 剪贴板隔离策略（虚拟化/互斥锁二选一在 §5 给出推荐与权衡）。
- [x] Add: 在 `docs/architecture/flux-test-runner-v2.md` 填充 §5：完整 11 维隔离矩阵（cookie / localStorage+sessionStorage / IndexedDB+Cache / route+addInitScript+mock / fake clock+驱动原生时钟缓存 / error+console+UnattributedException 归属 / permissions+OS 剪贴板 / download 按 frameId 路由 / upload per-context+nonce / axeInjected / viewport+touch+timezone+emulation）、`Target.disposeBrowserContext` 回收生命周期、P4 6 类交叉污染对抗测试矩阵、P5 in-page 多实例 5 项硬判据与 Go/No-Go 决策表（绑定横切 7 Go 预授权追加与横切 9-① No-Go 人工签字 `## Human Sign-Off`）。
- [x] Proof: 核对所有引用到的 CDP 方法（`Target.createBrowserContext`、`Target.disposeBrowserContext`、`Browser.setDownloadBehavior`、`Browser.downloadWillBegin`、`Page.getFrameTree`、`Browser.grantPermissions`、`Emulation.setTimezoneOverride`）及仓内源码锚点准确无误，同时监控 `docs/architecture/flux-test-runner-v2.md` 体积保持 < 40 KB 软上限内。

Exit Criteria:

- [x] §5 覆盖 roadmap D2 全部维度（11 维隔离矩阵 + 6 类 P4 测试规范 + 5 项 P5 判据）
- [x] P4 与 P5 验收标准可直接转化为可执行测试与实验脚本
- [x] No log entry required at Phase 1 (recorded in Phase 2)

## Phase 2 — Roadmap 同步与文档静态门禁

Targets: `docs/backlog/flux-cli-performance-roadmap.md`、`docs/logs/2026/12-02.md`
Skill: none

- [x] Add: 核对 roadmap Phase Status D2 行 plan 路径注记（状态在 closure audit 通过前保持 `planned`，`done` 仅由独立 closure audit 通过后翻写，符合 roadmap 规则 2）；追加 `docs/logs/2026/12-02.md` D2 设计决策条目。
- [x] Proof: 运行 `doc-check` 全链确认 exit 0。

Exit Criteria:

- [x] `doc-check` 全绿
- [x] `docs/logs/2026/12-02.md` 已记录 D2 关键决策（per-spec BrowserContext 隔离底线、frameId 下载路由、剪贴板并发策略与 P5 5 项判据）

## Draft Review Record

- dispatch review #review-20261202-fcd2-multi-instance-isolation-design-plan-1-32b77d9e to agent_32b77d9e-fb58-43a8-8208-ed38db603098
- 2026-12-02：iteration 1，共识 revised #review-20261202-fcd2-multi-instance-isolation-design-plan-1-32b77d9e

  采纳全部 3 Blocking / 3 Major / 1 Minor：B1 锁定 per-spec `BrowserContext` 隔离底线（弃用 per-worker-slot 模糊并列）；B2 补齐 3 个并发 CDP/OS 盲点（`Browser.downloadWillBegin` 按 `frameId` 路由、OS 剪贴板跨 Context 共享策略、`bridges.ts:109` 同毫秒 `uploadDir` 目录冲突）；B3 显式声明 D1 硬前置依赖；M1 逐条枚举 6 类 P4 测试与 5 项 P5 判据、补齐 `timezone+emulation` 及横切 7/9-① 双向绑定；M2 钉死 `clock-shim.ts:65`、5 处驱动未缓存时钟锚点与 `addInitScript` 现行 route 口径；M3 明确 roadmap 规则 2 状态写入时机与 Non-Goals P1/P4/P5 分工；m1 补 Phase 1 日志豁免、`UnattributedException` 归属契约与 40 KB 监控。

- dispatch review #review-20261202-fcd2-multi-instance-isolation-design-plan-2-32b77d9e to agent_32b77d9e-fb58-43a8-8208-ed38db603098
- 2026-12-02：iteration 2，共识 pass #review-20261202-fcd2-multi-instance-isolation-design-plan-2-32b77d9e

  iter-1 全部 7 项修订经逐条复核闭合（0 Blocking / 0 Major / 0 Minor），计划激活。

## Execution

- Executor: agent_dfd94a4d-3609-47bd-8948-388b774e2014

## Verification

- payload 974cf83d8717cc21ec80b8e11cf5758d9d98afa20f1a7eb3befb34d08c5a70f3 base=80b183dc2b88b8f5c56be7a46f6675151c115676 paths=["docs/architecture/flux-test-runner-v2.md","docs/backlog/flux-cli-performance-roadmap.md","docs/logs/2026/12-02.md","docs/plans/2026-12-02-fcd2-multi-instance-isolation-design-plan.md"]
- pass doc-check 20261202-d2 exit=0 payload=974cf83d8717cc21ec80b8e11cf5758d9d98afa20f1a7eb3befb34d08c5a70f3

## Closure

- dispatch audit #audit-20261202-fcd2-multi-instance-isolation-design-plan-1-a7f3c91b to agent_ddd06bfc-a3be-4ca3-8d13-6c5d6d92fd3f
- accepted #audit-20261202-fcd2-multi-instance-isolation-design-plan-1-a7f3c91b: D2 independent closure audit accepted (0 Blocking / 0 Major / 0 Minor; flux-test-runner-v2.md §5 per-spec BrowserContext floor, 11-dim isolation matrix incl. frameId download routing / OS clipboard / upload nonce / 5 clock cache points, 6 P4 adversarial tests, 5 P5 hard criteria + 横切 7/9-1 bindings; doc-check exit 0) payload=974cf83d8717cc21ec80b8e11cf5758d9d98afa20f1a7eb3befb34d08c5a70f3 ownership=whole-files

## Deferred But Adjudicated
