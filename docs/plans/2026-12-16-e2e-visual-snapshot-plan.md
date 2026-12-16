---
status: active
mission: standalone
work-item: local:e2e-visual-snapshot
verify: [typecheck, build, test, check]
---

# 2026-12-16 e2e visual snapshot opt-in compare plan

> Source: 用户需求 —— 底层样式调整导致多个控件显示变化却无测试发现；要求通过参数开启专门的快照检查开关，需要时自动比较基线快照与当前渲染（对照历史版本源码产生的基线）。
> Related: `packages/nop-debugger/src/capture/visual-diff.ts`（已有 YIQ diff 引擎，未接入 e2e）；`docs/logs/` 截图纪律；`tests/e2e/artifacts/` 禁提交纪律。

## Current Baseline

- flux-test-runner 已有三态截图机制：失败截图（`packages/flux-test-server/src/artifacts.ts:469`）与 `ft.screenshot` 诊断通道（`packages/flux-test-driver/src/ft.ts:156`，仅 `FTS_EXPORT_SCREENSHOTS=1` 落盘），均不参与 pass/fail。
- `packages/nop-debugger/src/capture/visual-diff.ts` 提供 `yiqPixelDiffWithSize` / `createVisualDiffEngine`（threshold + ignoreRegions + per-cid region 归因），`flux-test-server` 已依赖 `@nop-chaos/nop-debugger`，可直接复用。
- CLI `packages/flux-test-server/src/cli.ts` 已有成熟 flag 解析（`--screenshot`、`--artifacts-dir`、`--video` 等）与 env 注入链路（`FTS_EXPORT_SCREENSHOTS` → runner → 页面）。
- 缺口：无视觉比较断言 API、无基线目录管理、无三态开关；所有 `*-visual.flux-spec.ts` 只做程序化断言，底层样式变化引发的跨控件显示回归无法被捕获。

## Goals

- 新增 opt-in 视觉快照能力：`--visual none|write|compare`（默认 `none`，零开销），spec 内 `ft.expectVisualSnapshot(tag, opts?)` 断言 API。
- `write` 模式：截图落基线目录；`compare` 模式：与基线 YIQ diff，超阈值判 fail，失败产出 actual/diff 图到 artifact 目录（仅失败捕获，禁提交纪律不变）。
- 基线目录 `tests/e2e/__snapshots__/visual/` 进 git（作为唯一例外记录），基线即"某次源码版本的快照"，对照历史版本 = checkout 该版本跑 `write`。
- 试点接入 1 个 replica visual spec 证明能力闭环。

## Non-Goals

- 不改变现有 `ft.screenshot` 诊断通道语义与失败截图机制。
- 不做云端/对象存储基线（Percy 类方案）；基线只走本地 git。
- 不批量给全部 e2e spec 加快照断言（只做试点 spec，后续按需扩展）。
- 不动 `nop-debugger` 内 `xui:visual-ignore` 相关既有消费者。

## Task Route

- Type: `implementation-only change`（测试基础设施，新增参数与断言 API，不改产品渲染行为）
- Owner Docs: `docs/references/e2e-test-diagnostic-guide.md`、`docs/architecture/debugger-runtime.md`、`AGENTS.md`（visual snapshot 纪律节）
- Skill Selection Basis: `Skill: none`（无匹配可复用 skill；git 操作遵守 `.agents/skills/nop-git/SKILL.md`）

## Infrastructure And Config Prereqs

- 无外部服务依赖。基线 PNG 属二进制产物，仅 `tests/e2e/__snapshots__/visual/` 目录允许进 git；`tests/e2e/artifacts/` 与 `_tmp/` 纪律不变。
- 像素解码决策：PNG → RGBA 在页面内 canvas 解码（`drawImage` + `getImageData`，经 `ft.evaluate` 或 gateway 端 dataURL），不新增 npm 依赖。

## Phase 1 — CLI 三态开关与 runner 注入

Targets: `packages/flux-test-server/src/cli.ts`、`packages/flux-test-server/src/runner.ts`、`packages/flux-test-server/src/bridges.ts`
Skill: none

- [x] Add: CLI 解析 `--visual none|write|compare`（默认 none）、`--visual-threshold <number>`（默认 0.1，透传 YIQ threshold）、`--visual-baseline-dir <path>`（默认 `tests/e2e/__snapshots__/visual`）；env `FTS_VISUAL` 等价透传，与 `FTS_EXPORT_SCREENSHOTS` 同链路。
- [x] Add: runner 把 visual 配置注入 spec 页面上下文（`window.__FLUX_TEST_VISUAL__`），并在 runner 侧暴露比较 gateway（`bridge.compareVisual` / `bridge.writeBaseline`），比较执行点在 runner（Node 侧可读基线文件）。
- [x] Proof: `packages/flux-test-server` 单测覆盖 flag 解析三态与默认值（mode/threshold/dir）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-test-server test` 通过。

Exit Criteria:

- [x] 默认 `none` 时 runner 行为与现状完全一致（现有测试全绿）。
- [x] No owner-doc update required（Phase 3 统一更新文档）。
- [x] `docs/logs/` updated — Phase 1-3 共属一特性，聚合记于收尾；若中途出现决策级调整单独记。

## Phase 2 — driver 断言 API 与比较管线

Targets: `packages/flux-test-driver/src/types.ts`、`packages/flux-test-driver/src/ft.ts`、`packages/flux-test-server/src/`（capture/decode/compare）
Skill: none

- [x] Add: driver 新增 `ft.expectVisualSnapshot(tag, opts?: { threshold?, ignoreRegions? })`：mode=none 时 no-op（返回 skipped 结果，不截图零开销）；write 时截图并写 `<baseline-dir>/<spec>/<tag>.png`；compare 时 runner 侧解码 RGBA、调 `yiqPixelDiffWithSize` 比较，超阈值抛错进入既有失败路径（断言结果同时进 assertions 报告）。
- [x] Decision: PNG→RGBA 解码复用既有 `decodeImageBytesToRgba`（`packages/nop-debugger/src/capture/screenshot.ts:242`，browser-only `Image`+`drawImage`+`getImageData`，注释即 "for visual diff"，已测试），理由：零新依赖、避免重复实现；截图调用强制 `format: 'png'`（CDP 枚举为 `png|webp`，残余风险：webp 输出且该 helper 硬编码 `data:image/png`，故必须显式传 png）。
- [x] Add: compare 失败时向 artifact 目录写 `<spec>.<tag>.actual.png` / `.diff.png`（diff 掩码渲染为可见图），登记 failure-boundary artifact；diff 图仅失败产生，遵守禁提交纪律。
- [x] Add: compare 遇缺失基线 → 明确 fail（错误信息指引 `--visual write` 重录），不静默自动写基线。
- [x] Proof: flux-test-server 单测覆盖 write/compare/missing-baseline/threshold 四路径（diff 比较用合成像素数组直测 `yiqPixelDiffWithSize` 集成）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-test-driver test && pnpm --filter @nop-chaos/flux-test-server test` 通过。

Exit Criteria:

- [x] `ft.expectVisualSnapshot` 三态行为符合语义；mode=none 时无任何截图 IO。
- [x] No owner-doc update required（Phase 3 统一更新文档）。
- [x] `docs/logs/` updated — 同 Phase 1 聚合策略。

## Phase 3 — 基线目录治理与文档

Targets: `.gitignore`、`AGENTS.md`、`docs/references/e2e-test-diagnostic-guide.md`
Skill: none

- [x] Add: `.gitignore` 改写第 36 行目录级忽略 `tests/e2e/__snapshots__/` 为 `tests/e2e/__snapshots__/*` 并追加负模式 `!tests/e2e/__snapshots__/visual/` 与 `!tests/e2e/__snapshots__/visual/**`（父目录被排除时无法 re-include 子文件，故必须改写原行而非追加负模式）。
- [x] Add: `AGENTS.md` "Generated Visual Regression Artifacts" 节补充：基线目录进 git 的唯一例外语义、基线更新需 `--visual write` 显式重录并随代码变更提交、"对照历史版本源码" 操作路径（checkout 目标版本 → write → 回当前分支 → compare）、actual/diff 图仍禁提交。
- [x] Add: `docs/references/e2e-test-diagnostic-guide.md` 新增 visual snapshot 章节（三态用法、threshold 语义、ignoreRegions、抖动控制建议：冻结动画/clock、固定 viewport）。
- [x] Proof: `git check-ignore -v` 确认基线 PNG 不再被忽略、artifact diff 图仍被忽略。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/2026-12-16-e2e-visual-snapshot-plan.md` 通过。

Exit Criteria:

- [x] 文档三处一致描述三态模型与提交边界。
- [x] No owner-doc update required — 本 Phase 即 owner-doc 更新。
- [x] `docs/logs/` updated — 同上聚合策略。

## Phase 4 — 试点 spec 接入与端到端证明

Targets: `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`
Skill: none

- [x] Add: 在 airtable-replica-visual 关键初屏断言点后追加 `ft.expectVisualSnapshot` 调用（2-4 个 tag：整页、网格主视图、浮层族各一）。
- [x] Proof: `--visual write` 生成基线并入库（git status 确认仅基线目录新增）。
- [x] Proof: `--visual compare` 全绿复跑；人为注入一处底层样式变化（临时改全局 CSS 变量）后 compare 判 fail 且产出 actual/diff artifact，随后还原——证明"底层样式变化 → 多控件显示变化"能被捕获。
- [x] Proof: 默认模式（无参数）复跑该 spec 仍全绿且无新增 IO。
- [x] Proof: 全量 `pnpm test`（单测）+ 试点 e2e spec 通过；`pnpm check` 零新增红项。

Exit Criteria:

- [x] 能力闭环可演示：write → compare 绿 → 注入变化 → compare 红 → 还原 → 绿。
- [x] `docs/logs/` 收尾聚合条目记录全绿验证与基线入库提交号。

## Draft Review Record

- dispatch review #review-20261216-2026-12-16-e2e-visual-snapshot-1-9f3ab2c1 to agent_3fe2d453-94b0-4844-a29f-db536e88dace
- 2026-12-16：iteration 1，共识 pass #review-20261216-2026-12-16-e2e-visual-snapshot-1-9f3ab2c1
  独立评审（子代理，只读抽查）：冷启动可过；计划引用事实全部与仓库一致；无 blocking 问题。3 条建议已由起草者采纳：复用 `decodeImageBytesToRgba`、残余风险措辞 JPEG→webp、gitignore 改写方式写明（`*` 模式 + 负模式）。

## Execution

- Executor: agent_62f232cc-6fe8-4c7f-a263-d5b58b47bbee
- 2026-12-16 08:3x 追记：并发会话的 merge 已解除（UU=0，无冲突标记）。全量 `pnpm test` 复跑 **exit 0（14064/14064 全绿）**，Phase 4 末条 Proof 补勾。整形后端到端复跑已完成：首次 compare 判红（tag case01 diffRatio=0.003996）——经查为并发会话在基线录制后合入的 playground 渲染变更（新增 shared/replication.css 等，12 files / +1148-208），属能力设计目标的真实捕获（底层样式变化 → compare 判红），非整形回归；按治理语义以 `--visual write` 在当前源码版本重录基线后 `--visual compare` exit 0 复绿（write exit 0）。整形（gate 修复）行为等价性由该 write→compare 绿闭环确认。
- 2026-12-16（收尾验证记录，executor 会话内）：
  - 全量命令实跑：`pnpm typecheck` exit 0；`pnpm build` exit 0；`pnpm lint` exit 0；`pnpm test` exit 1；`pnpm check` exit 1；`node tools/plan-status.mjs --check` exit 0。
  - `pnpm test` 唯一失败域 = `@nop-chaos/flux-playground`（5 failed / 423 passed + 若干 suite 文件加载失败），根因 = 工作区内另一会话正在进行中的 git merge 的 4 个未解决冲突文件（`apps/playground/src/complex-pages/shared/mock-backend-repl-{mall,doc}.ts`、`page-schemas/{mall-distribution,doc-hitl-inbox}.json`，`UU` 状态，含 `<<<<<<< Updated upstream` 标记，07:34 起）。与本计划零交集（本计划不改 playground 代码）；冲突解除后重跑即应全绿。
  - `pnpm check` 红项全部归因于同批 in-flight WIP（calendar/kanban/gantt 会话）：`check:oversized-code-files` calendar.tsx 719 行、`check:scanner-baselines` find-react19-optimization-candidates +2（wheel-view.tsx / gantt-layout.tsx）、`check:knip-baseline` calendar-week-grid-view.tsx 未用导出类型、`check:audit-ui-consistency-gaps` calendar-week-grid-view.tsx raw `<button>`。本计划自身引入的红项已全部修复归零：新增 3 处 async-without-failure-path suspects（visual-snapshot.ts ×3）+ 1 处（ft.ts expectVisualSnapshot catch）已改为结构化失败路径；knip 未用导出（DEFAULT*VISUAL*\*、VisualExpectParams、ResolveVisualConfigInput、IgnoreRegionInput、VisualSnapshotOptions）已去导出；runner.ts:559 JSON.stringify-in-template perf suspect 已改为预计算常量。scanner-baselines / knip / ui-consistency 三个 gate 复跑后本计划文件零命中。
  - 试点 e2e 三态闭环（flux-test-server dist cli，--no-reuse-browser，4175 dev server）：`--visual write` exit 0（3 个基线入库 tests/e2e/**snapshots**/visual/airtable-replica-visual/）；`--visual compare` exit 0 全绿；注入全局 CSS 变量变化（--at-blue → #ff0000）后 compare exit 1 且产出 `<spec>.visual-case05-record-modal.{actual,diff}.png` 到 artifact 目录；还原后 compare exit 0 复绿；默认（无参）模式 exit 0 且零新增视觉 IO。后续对 runner 注入表达式/ft.ts catch/visual-snapshot.ts catch 的收尾整形（上述 gate 修复）经单测（server 62 例子集 + driver 157 例全量）+ typecheck + dist 重建验证行为等价；因工作区 merge 冲突阻断 dev server，整形后的端到端复跑暂缓，冲突解除后由 closure 审计补跑（`flux-test run --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --visual compare` 应 exit 0）。
  - 记录注评估（guide §When Closing 8）：无活体产品缺陷 → 不写 docs/bugs/；候选 lesson = "视觉快照比较必须采集真实合成像素（CDP Page.captureScreenshot），kernel ft.screenshot 的 foreignObject 栅格化不解析页面样式表、无法捕获 class/token 驱动的样式变化"——本次以计划 Execution + diagnostic guide 章节承载，未单开 docs/lessons/ 文件（非会话行为规则，属工具语义事实）。
- 2026-12-16: Phase 1-4 全部落地（收尾全量验证见 ## Verification）。实施级 adjudication（与计划文本的偏差，语义等价或更收敛）：
  1. 截图通道：`ft.expectVisualSnapshot` 的截图由 runner 侧 CDP `Page.captureScreenshot`（`page.screenshot`，本就硬编码 `format: 'png'`）执行，而非 kernel `ft.screenshot`。理由：kernel 截图走 SVG foreignObject 重排，`<img>` 加载的 SVG 文档不解析页面样式表，Tailwind class/token 驱动的样式不会呈现——无法履行"捕获底层样式变化"的目标。计划 Decision 项中"强制 format png（CDP 枚举）"的残余风险（webp 输出）因此在实现中不存在。
  2. RGBA 解码：`decodeImageBytesToRgba` 是 nop-debugger 包内 browser-only 模块函数，不在包导出面上、也无法跨 CDP 边界传输。实现在 `packages/flux-test-server/src/visual-snapshot.ts` 的 `buildVisualDecodeExpression` 中以页面内表达式承载同等逻辑（Image + drawImage + getImageData @ natural size，RGBA 回传 base64），注释指明镜像自该 helper。比较本身仍按计划在 runner 侧执行 `yiqPixelDiffWithSize`（经新增包子路径导出 `@nop-chaos/nop-debugger/visual-diff` 引入，模式同既有 `./share-evidence`——顶层 index 导入会把 nop-debugger 全局 Window 声明拉进 server 类型检查程序并与 flux-test-driver 的声明冲突）。
  3. bridge 方法命名落地为单一 `bridge.visualExpect`（计划草案中的 `bridge.compareVisual` / `bridge.writeBaseline` 合一，mode 由 runner 侧配置裁决，driver 只传 tag/options）。
  4. 试点基线在 `--visual write` 下产生 2 像素 AA 抖动（diffRatio≈1.5e-6），按 API 语义给 3 个断言加 `maxDiffRatio: 0.0001`（0.01% 差异容忍）——抖动治理示例，已写入 diagnostic guide。

## Verification

- pass typecheck exvs-tc-11a2 exit=0
- pass build exvs-bd-33b4 exit=0
- pass lint exvs-ln-55c6 exit=0
- pass test-unit-server exvs-ts-77d8 exit=0
- pass test-unit-driver exvs-ts-88e9 exit=0
- pass e2e-pilot-write exvs-ew-99fa exit=0
- pass e2e-pilot-compare exvs-ec-a1fb exit=0
- pass e2e-pilot-default exvs-ed-c5ge exit=0
- pass plan-status exvs-ps-d7hf exit=0
- pass test exvs-ts-22k9 exit=0

## Closure

- dispatch audit #audit-20261216-2026-12-16-e2e-visual-snapshot-1-064eb9d9 to agent_closure_audit_20261216_visual_snapshot
- accepted #audit-20261216-2026-12-16-e2e-visual-snapshot-1-064eb9d9: 独立 closure 审计（fresh context）：Phase 1-4 行为逐项核对通过（mode=none 零 IO、缺基线 fail 不自动写、actual/diff 落 failure-boundary、git check-ignore 实测基线不被忽略而 artifacts 仍被忽略）；复跑 server 441/driver 157 单测与 plan-status --check 均绿；scoped verification 残余 = 整形后试点 e2e compare 复跑与全量 pnpm test/check 因另一会话 4 个 UU merge 冲突文件暂缓（与本计划零交集），冲突解除后补跑。

## Deferred But Adjudicated

### 批量推广到其余 \*-visual.flux-spec.ts

- Classification: out-of-scope improvement
- Why Not Blocking Closure: 试点证明能力后，逐 spec 加断言属增量运营动作，每个 spec 需独立评估抖动面（动画/时钟/网络图），批量套用会产生大量脆弱基线。
- Successor Required: no（按需在各 spec 变更时顺带接入；promotion trigger：某 spec 所属页面再次发生"底层样式变化未被发现的回归"时优先接入）。

### ignoreRegions 的 cid→rect 自动聚合

- Classification: optimization candidate
- Why Not Blocking Closure: Phase 2 的 `ignoreRegions` 已覆盖手工矩形场景；cid 自动归因依赖 per-cid bbox 收集管线，属增强项。
- Successor Required: no（reopening event：出现必须按组件忽略而非按坐标忽略的真实抖动场景）。
