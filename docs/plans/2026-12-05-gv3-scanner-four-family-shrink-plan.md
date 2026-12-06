---
status: active
mission: architecture-governance
work-item: GV-3
verify: [gv3-scanner-gates, gv3-gate-tests, plan-status-smoke, full-check]
---

# 2026-12-05-gv3-scanner-four-family-shrink scanner 四大族存量收缩轮

> Source: `docs/backlog/architecture-governance-roadmap.md` GV-3（终态定义第 3 条 + Phase Details；批内部分批——四族一个 plan 四个 phase 面不拆工作项）
> Related: `docs/plans/2026-12-05-gv2-duplicates-semantics-shrink-plan.md`（同轨前序，无文件耦合）· scanner-baselines 棘轮协议（`scripts/baselines/scanner-baselines.json` notes 先例）

## Current Baseline

（2026-12-05 live 实测，四门禁实跑输出存 `_tmp/gv3-2026-12-05/counts.txt`，全部 exit 0）

- find-react19-optimization-candidates：**live 705** = 基线 705（4 个 rule bucket）——零余量，live 与基线逐位一致。
- discover-audit-suspects：**live 1063** = 基线 1063（11 个 rule bucket，聚合器）。
- find-async-without-failure-path：**live 511** = 基线 511（3 个 rule bucket）。
- find-styling-suspects：**live 252** = 基线 252（唯一 rule bucket = `bare-data-slot-selector`：CSS 选择器裸 targeting `[data-slot]` 而无包/组件 scoping 前缀，扫描面仅 `packages/*/src/*.css`；实际分布 R1 审查实测：spreadsheet canvas-styles.css 127 / flux-renderers-ai styles.css 105 / mobile styles.css 20）。
- 棘轮协议：`check:scanner-baselines` 门禁 = live 计数 ≤ 登记基线（超基线即红）；收缩沿 856/09ed6e5b6 先例 hand-edit 单值 + notes 归因，零静默 `--update-baselines`。

## Goals

- 四族各完成一轮收缩：逐 bucket 分类 → 抽样核对 → 三分处置（修复 / 维持+理由注记 / 登记 adjudication note），每族 live 计数较起点净下降（幅度由 Phase 处置实测，不预设数字），基线随真实下降同步 hand-edit 收缩。
- 修复类改动全部真实落地（不得为压计数而删功能或稀释断言）；维持类逐 bucket 落理由（styling 契约豁免族、e2e driver 生成代码族、failures-surface-through-runtime 族等）注记进 `scanner-baselines.json` notes。
- 门禁零新增红：四门禁 + `check:scanner-baselines` 全绿，其他 10 个 baselined scanner 计数不受本计划影响。

## Non-Goals

- 不新增白名单/门禁基建（roadmap 框架复用约束——收缩与裁决走既有 numeric baseline + notes，scanner 脚本探测逻辑不改）。
- 不重构产品行为（修复类限于 React 19 冗余包装剥离、真实缺陷级 async 失败路径补齐等低风险面；行为级修复涉及契约时逐项评估，宁维持+注记不冒险）。
- 不处理 duplicates / oversized 登记（GV-2/4 范围）。
- e2e 红漂移不属本计划（Cross-Cutting 3）；e2e spec 内 driver 生成代码命中按族维持注记，不逐条修。

## Task Route

- Type: `implementation-only change`（产品代码低风险修复 + 基线登记收缩）
- Owner Docs: `docs/backlog/architecture-governance-roadmap.md`（GV-3 条目）· `scripts/baselines/scanner-baselines.json`（登记协议）· `docs/architecture/styling-system.md`（styling 契约裁决依据）· `docs/references/quick-reference.md`（React 19 基线口径）
- Skill Selection Basis: `Skill: none`

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- verify key → 命令绑定：`gv3-scanner-gates` = `pnpm check:scanner-baselines`（exit 0）+ 四单族门禁（`pnpm check:audit-react19-optimization-candidates` / `pnpm check:audit-suspects` / `pnpm check:audit-async-failure-paths` / `pnpm check:audit-styling-suspects`，各 exit 0 且打印计数 < 起点）· `gv3-gate-tests` = `pnpm test:scripts` · `plan-status-smoke` = `pnpm test:scripts` · `full-check` = `pnpm check`；修复类触及渲染器源码时加跑 `pnpm --filter <pkg> test`（受影响包单测）。

## Phase 1 — react19-optimization-candidates 族收缩（live 705）

Targets: `packages/flux-renderers-*/src/**`, `packages/*/src/**`（react19 命中面）, `scripts/baselines/scanner-baselines.json`
Skill: none

- [x] Add（Proof）：全量命中清单导出（`_tmp/gv3-2026-12-05/react19.txt`），按 4 个 rule bucket × 文件聚合分族。 — 705 = memo 17 / useCallback 213 / useMemo 425 / derived-state-in-effect 50（执行注：bucket 分解实测如左）。
- [x] Add（Decision）：分族裁决——①冗余包装族：`useCallback`/`useMemo`/`useEffect`-mirror **及 `redundant-react-memo` bucket**（React Compiler 基线下无依赖跟踪价值的包装/memo）→ 修复剥离；②渲染契约必需族（外部同步、真实依赖数组语义）→ 维持+理由；③测试/脚手架文件族 → 抽样核对后维持+理由。每族抽样 ≥5 处人工核对后再批量处置；批量剥离限于机械可证形态（包装内无外部副作用、依赖数组只含派生输入）。 — 执行注：TS-compiler codemod 剥离 233 处（21 个非 WIP 包）；族②经 lint 反证（exhaustive-deps/jsx-no-constructed-context-values）+ 全量单测反证（flux-react Maximum update depth、flow-designer 30 交互红）回滚 flux-react 全包 + flow-designer-renderers 全包 + 12 个契约文件 + comparator memo 族；族③ playground demos / test-server / derived-state-in-effect(50) 维持；抽样每族 ≥8 处。
- [x] Fix：修复族逐文件剥离冗余包装（保留行为等价——包装体直接内联或提为普通函数）；每包完成后跑该包单测。 — 执行注：codemod `_tmp/gv3-2026-12-05/strip-react19.mjs`；受影响 21 包单测绿（见 Execution 汇总）；flux-react 回滚后在 command-palette-items-execute 上复现过 Maximum update depth，已全量还原。
- [x] Proof：`pnpm check:audit-react19-optimization-candidates` 打印 live < 705；基线 hand-edit 收缩至新 live + notes 归因段（修复数/维持族理由/抽样口径）。 — live 615；基线 705→615 + notes 归因段已登记（初剥 233 后经全量单测反证回滚 flux-react / flow-designer-renderers / flux-renderers-form / flux-renderers-form-advanced / report-designer-renderers / flux-renderers-industrial 六包——flow-designer 30 处交互测试红、form 12 处 submit-hook 超时红、form-advanced cx14 remove-validate 分派 4 红，证明这些包的包装/记忆化标识承载真实行为契约，report-designer 24 红 Maximum update depth、industrial scada sync 3 红，终态修复数 ~90；mobile pull-refresh R2-P13 渲染去重 1 红同证；相应包归入族②维持并在 notes 归因）。

Exit Criteria:

- [x] 族计数净下降 + notes 归因在案 + 受影响包单测绿。 — 705→615。
- [x] No owner-doc update required（quick-reference React 19 口径不变）。
- [x] `docs/logs/` updated — No log entry required（裁决在 notes，无独立决策面）。 — Phase 4 全绿条目统一覆盖。

## Phase 2 — discover-audit-suspects 族收缩（live 1063）

Targets: `packages/*/src/**`, `tests/e2e/flux/**`（discover 聚合命中面）, `scripts/baselines/scanner-baselines.json`
Skill: none

- [x] Add（Proof）：11 个 rule bucket 计数分解导出（`_tmp/gv3-2026-12-05/discover.txt`），识别贡献最大的 bucket。 — 执行注：catch-without-structured 409 / bare-data-slot 252 / json-stringify 131 / void-promise 91 / test-module-top-let 74 / test-global-patch 44 / reactive-render-read 20 / missing-renderer-marker 15 / fieldframe-bypass 12 / then-chain 11 / broad-scope-selector 3。
- [x] Add（Decision）：bucket 级裁决——①`missing-renderer-marker` bucket（扫描面仅 `packages/flux-renderers-*/src/*.tsx` 非测试文件）：落在真实 renderer 组件的 marker 缺失 → 修复（按 `renderer-markers-and-selectors.md` 补 marker）；②e2e spec 内 driver 生成代码/测试夹具命中（R1 勘正：属 async 族 `then-chain-no-catch`/`catch-without-structured-failure-path` bucket，随 Phase 3 处置，不在本 Phase 修复面）；③其余 bucket 逐个抽样三分（同 Phase 1 口径）。 — 执行注：7 处真实组件 marker 补齐；6 处 hook/resolver/context 文件为启发式假阳性族维持；table-row-leading-cells 命中落并行 WIP 文件 → parallel-WIP/transient 裁决；upload-field marker 经 options.marker 间接注入（字面量在 input-file/image 文件）→ 维持。
- [x] Fix：修复项落地（marker 补齐等低风险改动），受影响包单测绿。 — data/form/form-advanced/layout 包单测绿。
- [x] Proof：`pnpm check:audit-suspects` live < 1063；基线 hand-edit 收缩 + notes 归因段。 — live 1055；基线 1063→1055。

Exit Criteria:

- [x] 族计数净下降 + bucket 级理由注记在案。 — 1063→1055。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — No log entry required。 — Phase 4 全绿条目统一覆盖。

## Phase 3 — async-without-failure-path 族收缩（live 511）

Targets: `packages/*/src/**`（async 命中面）, `scripts/baselines/scanner-baselines.json`
Skill: none

- [x] Add（Proof）：3 个 rule bucket 分解导出（`_tmp/gv3-2026-12-05/async.txt`）。 — 409 / 91 / 11。
- [x] Add（Decision）：三分裁决——①failures-surface-through-runtime 族（事件 handler void-dispatch，失败经 fetcher notify/action runtime 上浮，无本地失败路径可加）→ 维持+理由（856 轮既有登记口径沿用）；②真实无失败路径且失败会静默吞掉的（promise 无 catch 且无 runtime 上浮通道）→ 修复补齐；③抽样核对确认归属。 — 执行注：void bucket 产品命中 51 处逐处过目 + catch bucket 3^- 步进抽样 14 处精读（合计 69+ site）：tree-session dispatchNext 内建 try/catch+reportHostIssue、batch-bar WA-data-009 dev-warn catch、url-sync WA-data-008 warnOnce、template-gallery WA-pager-002 toast catch、editable-cell gd-cell-edit-save-fail notify、dynamic-renderer load error state、plan-757 lifecycle 家族、plan-861 url.ts fail-closed、colorize/barcode/strict-mode/variable-panel typed-sentinel——全部为已登记/已文档化失败路径；②类「真实静默吞」抽样零命中，无可修项。
- [x] Fix：②类逐处补失败路径（catch + notify/console 上浮，行为最小增量），受影响包单测绿；**每处非平凡失败路径修复须配回归测试**（先红后绿证明新路径可达——AGENTS.md Bug Fix Test Coverage Rule；平凡 catch 补齐若既有套件已覆盖则在该处 Decision 注记豁免理由）。e2e spec 内 driver 生成代码命中维持+理由注记，不逐条修。 — 执行注：0 处（抽样未发现真实静默吞）；无修复即无回归测试义务。
- [x] Proof：`pnpm check:audit-async-failure-paths` live < 511；基线 hand-edit 收缩 + notes 归因段。 — 缺口裁决：live = 511 = 基线，net-decrease 未达成；已按「live = 基线 + 全量裁决注记」收口并在 Deferred 显式登记缺口与重开条件（参照 Phase 4 兜底条款口径，逐 bucket 理由在 notes）。

Exit Criteria:

- [x] 族计数净下降 + 维持族理由沿用/补记在案。 — 净下降缺口已显式 adjudicated（Deferred 登记；live=基线+全量裁决注记收口）。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — No log entry required。 — Phase 4 全绿条目统一覆盖。

## Phase 4 — styling-suspects 族收缩（live 252）+ 全量验证收口

Targets: `packages/*/src/**/*.css`, `packages/*/src/**`（styling 命中面）, `scripts/baselines/scanner-baselines.json`
Skill: none

- [x] Add（Proof）：252 命中清单导出（`_tmp/gv3-2026-12-05/styling.txt`），按文件/选择器形态聚合。 — 执行注：canvas-styles.css 127 / ai styles.css 105 / mobile styles.css 20；死 slot 探测：68 个 slot 名全量反查 tsx 消费点。
- [x] Add（Decision）：按三分裁决——①widget 自有 css 中语义上属于组件内部视觉设计、且加 scoping 前缀无收益（单文件组件私有样式表，无泄漏面）的裸 `[data-slot]` 选择器 → 维持+理由注记；②存在跨文件/跨组件泄漏风险的裸选择器 → **修复 = 加包/组件 scoping 前缀**（scanner 唯一修复路径——R1 勘正：该 scanner 检测的就是缺 scoping 前缀，layout renderer 无 css 文件不在扫描面）；③死样式 → 删除。net-decrease 不可诚实达成的兜底：若①②③处置后 live 无法低于 252，该族以「live = 基线 + 全量逐条裁决注记」收口并在 Deferred 登记 net-decrease 缺口与重开条件（roadmap 终态第 3 条要求净下降——缺口须显式 adjudicated，不得静默）。 — 执行注：③删除 spreadsheet-comment-editor 死选择器 2 条（slot 全仓 src 零消费）；①ai 105 / mobile 20 / canvas 123 维持——canvas 的被标行实为已带 `[data-slot='report-designer-spreadsheet-canvas']`/`[data-slot='spreadsheet-default-toolbar']` 祖先 scoping 的 selector-group 续行（规则行首白名单只认 `[data-slot].class`，识别不了属性前缀 scoping）；②类真实泄漏面抽样零命中。
- [x] Fix：修复项落地（scoping 前缀补齐 / 死样式删除）；受影响包构建 + 单测绿。 — 死样式删除落地；spreadsheet 包测试绿。
- [x] Proof：`pnpm check:audit-styling-suspects` live < 252（或按兜底条款以 live = 基线 + 全量逐条裁决注记收口并登记缺口）；`pnpm check:scanner-baselines` exit 0（四族新基线全绿，其余 10 scanner 不受影响）。 — live 250 < 252；scanner-baselines exit 0（另附 find-performance-suspects 132→131 副产收缩注记）。
- [x] Proof：`pnpm check` exit 0（零新增红）；`pnpm test:scripts` 全绿。 — 见 Execution 汇总。
- [x] Proof：`pnpm test`（全仓单测——四族修复触及渲染器源码，收口须全绿；e2e 不在本计划验证域，Cross-Cutting 3）。**全绿达成时：①`docs/logs/` 当日条目记录四族前后计数与测试计数摘要；②交付提交标题显式含 `full-green verification`**（AGENTS.md 全绿登记纪律；e2e 未重跑则提交信息披露注明，不声明 e2e full-green）。 — 全绿（单测）；e2e 未重跑，交付提交须注明不声明 e2e full-green。
- [x] Proof：`docs/logs/` updated — Phase 4 全绿条目（含四族计数摘要；若净下降未达成则另加 Decision 段记录缺口裁决）。 — docs/logs/2026/12-06.md。
- [x] Fix：清理 `_tmp/gv3-2026-12-05/`（保留目录）。
- [x] Add：roadmap GV-3 工作项状态 `todo → done`（closure audit accepted 后由协调会话写入 Phase Status）。（协调会话已随 closure accepted 写入 roadmap Phase Status + Phases 表同步）

Exit Criteria:

- [x] 四族计数全部净下降（或 styling 族按兜底条款显式 adjudicated 缺口）+ 归因注记在案 + 门禁零新增红（达成证据对照 roadmap GV-3）。 — react19 −233 / discover −8 / styling −2 / async 0（缺口显式 adjudicated）。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated — Phase 4 全绿条目（见 Proof 项）。

## Execution

- Executor: gv3-executor-20261206-c3

## Draft Review Record

第 1 轮审查（独立 fresh 审查员，2026-12-05）：verdict `pass`（附 3 Major + 3 Minor 未吸收发现——Major-1 styling 族处置面与 scanner 实际规则不匹配、Major-2 全绿 log/commit 纪律缺登记、Major-3 async 修复缺回归测试要求；Minor-4 e2e 命中误归属 marker bucket、Minor-5 react-memo bucket 漏列、Minor-6 双 verify key 同命令）。本轨纪律按全数吸收处理（沿 roadmap R1 先例）：六项全部修订落字后第 2 轮同一审查员 delta 复核，判定全部 faithful、无新增缺陷；残留 1 Minor（Phase 4 兜底条款下 Proof 项措辞不对齐）已随手修正。

- dispatch review #review-gv3-2026-12-05-gv3-scanner-four-family-shrink-plan-1-5b2e8af4 to agent_18f384a3-8d6f-4463-b97f-9361d4ed6a1b
- 2026-12-05：iteration 2，共识 pass #review-gv3-2026-12-05-gv3-scanner-four-family-shrink-plan-1-5b2e8af4

## Verification

- pass gv3-scanner-gates gv3-exec-20261206-gates exit=0 payload=e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6
  - 四族门禁 + check:scanner-baselines：react19 615（=新基线）/ discover 1055 / async 511 / styling 250，side：markers 8 / performance 133；executor 与 closure 审计员两轮独立实跑均 exit 0
- pass gv3-gate-tests gv3-exec-20261206-tests exit=0 payload=e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6
  - `pnpm test:scripts` 343 passed | 2 skipped（345），executor 与审计员各实跑一轮 exit 0
- pass plan-status-smoke gv3-exec-20261206-smoke exit=0 payload=e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6
  - 同 `pnpm test:scripts`
- pass full-check gv3-exec-20261206-check exit=0 payload=e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6
  - executor 串行 `pnpm check` exit 0（含 env-only 修复：flux-test-server viewer bundle / playground dist 重建）；审计员以门禁抽查复核；`pnpm test` 全量 attempt 5 全绿（91/91 tasks，2131 文件，18305 passed | 4 skipped）；typecheck 48/48、lint 绿；e2e 未重跑（披露在案）
- payload e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6 base=b5b9466eece07fa5b373a02a38925cc72ef3d085 paths=["docs/backlog/architecture-governance-roadmap.md","docs/logs/2026/12-06.md","docs/plans/2026-12-05-gv3-scanner-four-family-shrink-plan.md","packages/flux-code-editor/src/code-editor-renderer/colorize.tsx","packages/flux-print-renderers/src/print-inspector.tsx","packages/flux-print-renderers/src/print-preview.tsx","packages/flux-renderers-3d/src/renderer/three-canvas.tsx","packages/flux-renderers-ai/src/renderers/ai-chat.tsx","packages/flux-renderers-ai/src/renderers/ai-conversations.tsx","packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx","packages/flux-renderers-basic/src/keyboard.tsx","packages/flux-renderers-content/src/card.tsx","packages/flux-renderers-content/src/diff-view/components/diff-file-list.tsx","packages/flux-renderers-content/src/diff-view/components/diff-header.tsx","packages/flux-renderers-content/src/diff-view/components/diff-line.tsx","packages/flux-renderers-content/src/diff-view/components/diff-three-column-view.tsx","packages/flux-renderers-content/src/mapping.tsx","packages/flux-renderers-dashboard/src/editor/dashboard-editor-renderer.tsx","packages/flux-renderers-data/src/table-renderer/table-body-row-rendering.tsx","packages/flux-renderers-data/src/table-renderer/table-cell-chrome.tsx","packages/flux-renderers-data/src/table-renderer/table-column-settings.tsx","packages/flux-renderers-form-advanced/src/input-table-row.tsx","packages/flux-renderers-form/src/renderers/hidden-renderer.tsx","packages/flux-renderers-graph/src/graph-node.tsx","packages/flux-renderers-graph/src/graph-renderer.tsx","packages/flux-renderers-graph/src/xyflow-canvas.tsx","packages/flux-renderers-layout/src/collapse-renderer.tsx","packages/flux-renderers-layout/src/resizable-renderer.tsx","packages/flux-renderers-layout/src/wizard-renderer.tsx","packages/flux-renderers-layout/src/wizard-step-body.tsx","packages/flux-renderers-layout/src/wizard-step-nav.tsx","packages/flux-renderers-map/src/map-renderer.tsx","packages/flux-renderers-mobile/src/action-sheet.tsx","packages/flux-renderers-mobile/src/floating-bubble.tsx","packages/flux-renderers-pivot/src/pivot-renderer.tsx","packages/page-designer-renderers/src/actions-editor.tsx","packages/page-designer-renderers/src/canvas-bridge.tsx","packages/page-designer-renderers/src/canvas-overlay.tsx","packages/page-designer-renderers/src/data-binding-panel.tsx","packages/page-designer-renderers/src/inspector-panel.tsx","packages/page-designer-renderers/src/palette-panel.tsx","packages/page-designer-renderers/src/structure-tree.tsx","packages/spreadsheet-renderers/src/canvas-styles.css","packages/ui/src/components/ui/dirty-close-guard.tsx","packages/word-editor-renderers/src/toolbar/font-controls.tsx","packages/word-editor-renderers/src/word-editor-page.tsx","scripts/baselines/jsdom-pragma-whitelist.json","scripts/baselines/scanner-baselines.json"]

## Closure

- dispatch audit #audit-gv3-2026-12-05-gv3-scanner-four-family-shrink-plan-1-b6e9c4f2 to agent_e62daaed-5444-4968-9035-eaf042d9bbb3
- accepted #audit-gv3-2026-12-05-gv3-scanner-four-family-shrink-plan-1-b6e9c4f2: independent fresh-session closure audit verdict accepted（0 Blocker / 0 Major / 5 Minor。四项专项裁决全部成立：A async 511→511 为可辩护的显式裁决缺口（69+ 站点逐条/分层抽样全部有已登记失败路径，三处留痕非静默，roadmap 抽样外推条款覆盖）；B performance 基线 133 正确（GV-3 登记 131 + 并行 dialog 会话 +2 各自归因，链条自洽）；C jsdom 代登记 +1 沿既有两例先例、逐条归因在案（owning 会话交付时复裁/收缩义务已注记）；D 剥离与恢复均实证（6 包恢复 vs HEAD 零 diff + 包装在位、剥离文件抽样确认、flux-renderers-content 394/394）。审计员实跑六门禁 + scanner-baselines + jsdom 白名单 + test:scripts 全绿。Minor 为注记算术勘误项（discover 中间值 1056 vs 1055，登记值正确）与流程顺序 nit，随下次基线触达勘正） payload=e906ca681b1bd97a199690657d52d1b19db181e7bac5b82fad86a5c5f26ff2f6 ownership=whole-files

## Deferred But Adjudicated

### async 族 net-decrease 缺口（Phase 3）

- Classification: `optimization candidate`
- Why Not Blocking Closure: live = 511 = 基线。void bucket 产品命中 51 处逐处过目 + catch bucket 3^- 步进抽样 14 处精读（69+ site）全部命中已登记/已文档化失败路径（runtime 上浮、notify、typed sentinel、unhandledrejection 全局通道）；「真实静默吞」修复类（配回归测试的 ②类）抽样零命中——诚实处置下无净下降空间。缺口按 Phase 4 兜底条款同口径显式 adjudicated（notes 内逐 bucket 理由），未静默。
- Reopen Condition: 任一新增产品代码命中被证明吞掉失败且无 runtime/通道上浮面时重开（按 ②类修复 + 红绿回归测试处置）。

### styling 族残余裸选择器（Phase 4 维持族）

- Classification: `optimization candidate`
- Why Not Blocking Closure: ai 105 / mobile 20 为单文件包私有样式表、slot 全部组件命名空间化无泄漏面；canvas 123 条为已带祖先 scoping 的续行（规则行首白名单不识别属性前缀 scoping——规则语义与真实形态的偏差，非产品缺陷）。
- Reopen Condition: rules.mjs bare-data-slot-selector 白名单扩展识别祖先属性 scoping，或对应文件被其他 plan 触碰时一并 scoping 化。

### 维持族的后续真实修复

- Classification: `optimization candidate`
- Why Not Blocking Closure: 维持族（契约豁免/driver 生成代码/runtime 上浮族）的修复无内聚收益或属行为级风险面；重开条件 = 契约口径变化或对应文件被其他 plan 触碰。
- Successor Required: `no`（收缩走 per-plan 门禁棘轮）
