---
status: active
mission: style-system-refactor
work-item: M1-WI1
verify: [plan-status, typecheck, build, lint, test, check, baseline-compare]
---

# M1-WI1 样式面清单与重构前视觉基线

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI1；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`
> Related: `docs/plans/2026-12-16-e2e-visual-snapshot-plan.md`（`--visual write|compare` 能力来源）

## Current Baseline

- 重构尚未开始；产品代码 HEAD = `c1cde0c8cf07f499bc6bf54ca82487e002190006`（2026-12-17 08:46 +0800）。工作区仅有本次 roadmap 激活用的文档改动（roadmap、分析报告、roadmaps/README 行、ui-ux-audit-prompt 微调），没有生产样式改动。
- `--visual none|write|compare` 像素基线能力已存在：runner 侧 CDP `Page.captureScreenshot` 采集真实合成像素，基线位于 `tests/e2e/__snapshots__/visual/<specBase>/<tag>.png` 并允许入库；默认 `none` 零截图 IO；缺失基线在 compare 下明确 fail。说明见 `docs/references/e2e-test-diagnostic-guide.md` §Visual Snapshot Compare。
- 当前已提交的视觉基线只有 `tests/e2e/__snapshots__/visual/airtable-replica-visual/` 3 个 PNG（case01-grid-initial / case02-group-density / case05-record-modal，约 1.3 MB）。在 HEAD 上执行 `--visual compare` 时 `case05-record-modal` 已 stale：`diffRatio=0.011480 > maxDiffRatio=0.0001`（基线录制提交 `ea796346a`）。diff 区域只在 modal 底部条带（y≈855–899）：旧图没有 sticky 的 `form-actions`，HEAD 有；这正是 `packages/ui/src/components/ui/dialog.tsx:330–334` 的 DialogBody sticky footer，其来源是已合入的 `6d3241c2b`（提交说明：`ui DialogBody: nested form-actions stick to the visible bottom edge (H5-01: long-form primary action buried below the scroll fold)`）。另：`ea796346a` 树缺 `3a38f3205` 才提交的 `packages/flux-core/src/keymap-guard.ts` / `packages/flux-renderers-data/src/crud-renderer-toolbar-sections.tsx`（`git cat-file -e ea:<path>` 失败），无法直接 serve，因此 HEAD 是唯一可复现的重构前录制源。
- 24 个文件名含 visual 的 flux spec（22 个 `*-visual*.flux-spec.ts` + 2 个 `visual-*.flux-spec.ts`）目前除 airtable 的 3 个 tag 外全部只有程序化断言；没有样式面清单、覆盖矩阵或按提交固定的基线 manifest。
- 样式资产规模（当前实测）：`packages/**` 36 个 CSS 文件 / 8469 行；`apps/**` 15 个 CSS 文件 / 11771 行；`packages/ui/src/components/ui/` 115 个组件 tsx class 表；`apps/playground/src/complex-pages/page-schemas/` 65 个 schema。仅少数文件使用 `@layer`，其余为未分层规则；`!important`、任意值/字面色、重复 token 来源尚无 ratchet（归 WI2）。
- `pnpm check:e2e-dom-assertion-gate` 的白名单类目基线为 visual=23 / axe=5 / realInput=688 / crossTab=0 / evaluate=1790，只减不增（历史上有充分理由的 `reRegistrationNotes` 先例）。新 spec 不得新增 `ft.evaluate` / `ft.screenshot` / `ft.mouse` / `ft.keyboard` 等受计站点；唯一例外是 1 处 `ft.clock.setFixedTime`（见 Phase 1），须在 `scripts/baselines/e2e-dom-assertion-baseline.json` 以 re-registration note 登记 realInput 688→689。
- 环境事实：playground dev server 监听 `http://127.0.0.1:4175`（本工作树）；`pnpm --filter @nop-chaos/flux-test-server exec flux-test` 在本机找不到 bin，可执行入口是仓库根 `node packages/flux-test-server/dist/cli.js run ...`。不启动替代服务器。

## Goals

- 建立一份全量样式面清单与覆盖矩阵：所有 CSS 源文件 + 非 CSS 样式来源，按 owner / 层状态 / 现有视觉保护 / 后继 WI 归类。
- 在重构前提交上录制固定的真实合成像素基线：新增一个覆盖主要样式面的 `style-system-baseline` suite，并刷新已 stale 的 airtable 基线；基线 manifest 记录源提交、环境、tag → PNG、sha256 与字节数。
- 把操作说明落到 owner docs：如何 write / compare / 默认运行、环境前置、失败判读、基线更新与提交流程。
- 不改变生产样式、不新增 React 控件。

## Non-Goals

- 不做 WI2 的未分层 CSS / `!important` / 任意值 / 字面色 / 重复 token 基线计数与 ratchet 门禁。
- 不改 cascade 层、token 所有权、控件尺寸/排版契约或 Portal 主题继承（WI3–WI6）。
- 不迁移控件、渲染器、设计器或复刻页样式（WI7–WI15）。
- 不为每个页面/每个状态补基线；本轮用代表性路由覆盖每个面族，矩阵把未覆盖项映射到后继 WI（7–13/16）。后继 WI 在改动前必须为自身范围补基线或引用既有 tag。
- 不新增、不改写现有程序化断言，不放宽已有 `maxDiffRatio`。不改变失败截图 / `ft.screenshot` 诊断通道语义。
- 不提交 `_tmp/`、`tests/e2e/artifacts/`、诊断截图或 `.zcode/`。

## Task Route

- Type: `verification or audit work`（测试基础设施 + 文档；无生产运行时行为改动）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/references/e2e-test-diagnostic-guide.md`
- Skill Selection Basis: `Skill: none`。复用的是既有 `flux-test --visual` 通道；没有可套用的仓库 skill。

## Infrastructure And Config Prereqs

- dev server：`curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4175/` 应返回 200。若不在，按 `docs/references/e2e-test-diagnostic-guide.md` 的 dev server 命令启动；本工作树已有一个监听时不要另起。
- runner 需为最新 dist：`pnpm --filter @nop-chaos/flux-test-server build`（需要时）。
- 运行形式（仓库根）：
  - write：`node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual write`
  - compare：`node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`
  - default：`node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000`
  - 新 suite 单次约 35–43 秒；runner 默认 timeout 是 30s，故所有新 suite 命令必须带 `--timeout 180000`（不改 `cli.ts` 的 specTimeouts 表，避免触碰 flux-test-server 源码）。
- 失败 actual/diff 落在 `_tmp/flux-runs/<run>/`（gitignored）；禁止提交。
- 基线写入需固定 `1440×900` viewport。必须在首次 `ft.goto('/#/')` 载入之后、路由循环之前调用一次 `ft.clock.setFixedTime(Date.parse('2026-06-30T00:00:00Z'))`，固定 `gantt` / `lab/calendar` / `scada-demo` 等由 `new Date()`/`Date.now()` 驱动的内容（已在 33 路由原型上两次 compare 绿验证）。不得通过放宽阈值消除抖动。

## Phase 1 — 样式基线 suite 与重构前基线

Targets: `tests/e2e/flux/style-system-baseline.flux-spec.ts`、`tests/e2e/__snapshots__/visual/style-system-baseline/`、`tests/e2e/__snapshots__/visual/airtable-replica-visual/`、`scripts/baselines/e2e-dom-assertion-baseline.json`

- [x] Add: 新建 `style-system-baseline.flux-spec.ts`，覆盖下列 33 个 tag（route）。结构：开场 `ft.setViewportSize(1440, 900)` → `ft.goto('/#/')` → 稳定 → `ft.clock.setFixedTime(Date.parse('2026-06-30T00:00:00Z'))`（仅此 1 处 `ft.clock`）；随后每 tag：`ft.goto('/#/')` bounce → `ft.goto('/#/<route>')` → 到达门 → `ft.waitFor({type:'stability'}, {timeoutMs: 15000})` → 约 800–1000ms settle → `ft.expectVisualSnapshot(tag, { maxDiffRatio: 0.0001 })`。到达门：lab 路由用 `component-lab-renderer-id` 文本；complex-pages 用 `complex-page-title` 可见；其余用 `ft.locator('main, .nop-designer, .nop-graph, .nop-map, .nop-pivot, .nop-word-editor-page, [data-slot="gantt-layout"]').first()` 可见（实测覆盖 `flow-designer` / `word-editor` / `graph-demo` / `map-demo` / `pivot-table-demo` 这几个没有 `<main>` 的页；`[data-slot="page-root"]` 在源码中不存在，不得使用）。除唯一 `ft.clock.setFixedTime` 外，只使用不受 `check:e2e-dom-assertion-gate` 计数的 driver API（`goto` / `setViewportSize` / `waitFor` / 语义 `expectWeb` / `expectVisualSnapshot`）。
  - 基础/表单/数据/内容/AI/移动/排程/设计器：`ui-button`→`lab/button`；`ui-input-text`→`lab/input-text`；`ui-select`→`lab/select`；`ui-checkbox`→`lab/checkbox`；`ui-tabs`→`lab/tabs`；`content-card`→`lab/card`；`ui-badge`→`lab/badge`；`data-table`→`lab/table`；`form-default`→`lab/form`；`ai-bubble`→`lab/ai-bubble`；`complex-standard-crud`→`complex-pages/standard-crud`；`mobile-pda`→`complex-pages/wms-pda-receiving`；`scheduling-gantt`→`gantt`；`designer-flow`→`flow-designer`。
  - 扩展渲染器/设计器：`form-advanced-array-editor`→`lab/array-editor`；`form-advanced-tag-list`→`lab/tag-list`；`scheduling-kanban`→`lab/kanban`；`scheduling-calendar`→`lab/calendar`；`dashboard-demo`→`dashboard-demo`；`map-demo`→`map-demo`；`graph-demo`→`graph-demo`；`pivot-table-demo`→`pivot-table-demo`；`scada-demo`→`scada-demo`；`designer-page`→`page-designer`；`designer-report`→`report-designer`；`spreadsheet`→`spreadsheet`；`word-editor`→`word-editor`。
  - 复刻页：`replica-notion`→`complex-pages/notion-database`；`replica-sundial`→`complex-pages/sundial-workbench`；`replica-linear`→`complex-pages/linear-issues`；`replica-antdpro`→`complex-pages/antdpro-list`；`replica-cal`→`complex-pages/cal-booking`；`replica-deepseek`→`complex-pages/deepseek-harness-console`。
- [x] Add: 用窄范围 `ignoreConsoleErrors` 只豁免既有 component-lab demo 的 `[flux] schema error`（同时含 `playground://component-lab/`）；其它 console error 仍按默认门失败，并写明这是既有债务。
- [x] Fix: 在 HEAD 重新 `--visual write` 既有 `airtable-replica-visual` 的 3 个基线（当前 compare stale：case05 diffRatio=0.011480），随后 `--visual compare` 必须绿。矩阵/manifest 中把这次按 roadmap 三类分类为 **已批准提升**（不是“非本轮样式改动”以外的第四类）：证据=旧 PNG 缺 sticky form-actions、HEAD 有且仅在底部条带 diff；来源=`dialog.tsx:330–334`（6d3241c2b，H5-01“long-form primary action buried below the scroll fold”，已随 andon UI/UX audit remediation 批准）；并注明 `ea796346a` 树不可 serve、旧基线早已 stale。不得把其它区域变化归入本次刷新。
- [x] Fix: 在 `scripts/baselines/e2e-dom-assertion-baseline.json` 登记 `realInput` 688→689（+1 来自新 suite 唯一 `ft.clock.setFixedTime`）并在 `reRegistrationNotes` 写明理由（固定 gantt/calendar/scada 的 `new Date()/Date.now()` 渲染时间，避免跨日/秒级漂移）；`_header.lastUpdated` 改 2026-12-17。其它类目不变。
- [x] Proof: 新 suite `--visual write` exit 0 且 `tests/e2e/__snapshots__/visual/style-system-baseline/` 出现 33 个 PNG；`--visual compare` 连续两次 exit 0；刷新后的 airtable `--visual compare` exit 0；新 suite default 模式 exit 0。
- [x] Proof: 若某个候选路由在合并后的 suite 里连续两次 compare 不稳定，只能从 suite 移除并把原因与后继 WI 登记到矩阵；不得降低 `maxDiffRatio`。最终 tag 数 = 33 −（登记的移除项）。
- [x] Proof: `pnpm check:e2e-dom-assertion-gate` 通过；totals 只允许 realInput 688→689 这一处 re-registered 变化（visual 23 / axe 5 / crossTab 0 / evaluate 1790 不变）。

Exit Criteria:

- [x] 所有保留 tag 均有已录制 PNG，且连续两次 compare 通过；airtable 3 个刷新后 compare 通过。
- [x] 新 spec 不含 `ft.evaluate` / `ft.screenshot` / `ft.mouse` / `ft.keyboard`；除唯一已登记的 `ft.clock.setFixedTime` 站点外 DOM 白名单门 totals 不变。
- [x] No owner-doc update required（Phase 3 统一写 owner docs）。
- [x] `docs/logs/` updated — 与 Phase 2/3 聚合为一条 WI1 收尾记录（待收尾写入）。

## Phase 2 — 样式面清单、覆盖矩阵与基线 manifest

Targets: `docs/audits/style-system-refactor/wi1-style-surface-matrix.md`

- [x] Add: 全量样式面清单。逐个列出 `packages/**` 与 `apps/**` 下全部非 node_modules/dist CSS 文件（当前 36 + 15 = 51），至少含：路径、owner 包/应用、行数、`@layer` 状态、消费者（`apps/playground/src/styles.css` import / 包入口等）。再列非 CSS 样式来源：`packages/theme-tokens/src/styles.css` 与 `packages/tailwind-preset/src/`、`apps/playground/src/styles.css` 的 `@theme inline`/`:root`、`packages/ui/src/components/ui/*.tsx` 的 class 表、`packages/flux-react/src/default-spacing.css`、各 renderer/designer 的 tsx 样式 class、65 个 complex-pages schema 的 `className`/`classAliases`、内联 `style` 使用面。按层消费者分类（theme/base、UI 控件、Flux 默认、renderer、designer/editor、app shell、复刻页）。
- [x] Add: 覆盖矩阵。按面族（tokens/preset、UI controls、overlay、layout/form defaults、各 renderer 包、designer/editor、app shell、replica pages、schema-level styling）列：owner doc、现有程序化视觉 spec（例如 airtable-replica-visual、ai-bubble-visual、scheduling-visual-tokens 等，需实测 grep 得出）、WI1 基线 tag（或 none）、缺口与承接 WI（7–13/16）。每个面族要么有至少一个 tag，要么明确写出后继 WI 补基线的义务。
- [x] Add: 基线 manifest。记录：源提交 `c1cde0c8cf07f499bc6bf54ca82487e002190006`（重构前代码状态）、录制日期、runner 命令、viewport 1440×900、主题/mode（classic/light）、浏览器来源、tag → 相对 PNG 路径 → sha256 → 字节数；并记录 airtable 3 个刷新条目的旧基线 stale 证据与分类。manifest 的 hash 用 `shasum -a 256` 实测填入。
- [x] Add: 对比操作说明（可链接 diagnostic guide 但须有本 WI 的可用命令与边界）：write / compare / default 三态；缺失基线 fail 不自动写；失败 actual/diff 在 `_tmp/flux-runs` 且禁提交；改基线 = 先分类（等价/已批准提升/回退）→ 批准来源 → `--visual write` → compare → 随代码提交 PNG；stale 刷新须写原因。
- [x] Proof: 清单对账命令与结果写进文档（CSS 文件数 = 当前 `find` 数、行数求和、33 个 suite PNG + 3 个 airtable PNG、manifest sha256 与磁盘一致）；所有列出路径存在。

Exit Criteria:

- [x] 每个 package/app CSS 源都出现在清单中；每个面族映射到基线 tag 或明确的后继 WI 缺口（不得沉默省略）。
- [x] manifest hash 与磁盘一致；源提交与重构前 HEAD 一致；stale 刷新有证据与分类。
- [x] No owner-doc update required（Phase 3 统一写 owner docs）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、roadmap 与日志

Targets: `docs/architecture/styling-system.md`、`docs/references/e2e-test-diagnostic-guide.md`、`docs/roadmaps/style-system-refactor-roadmap.md`、`docs/logs/2026/12-17.md`

- [x] Add: `styling-system.md` 新增 “Style Surface Inventory And Pre-Refactor Baseline (M1-WI1)” 节：链接矩阵/manifest，声明这是 WI2 ratchet 与后续 WI 基线扩展的入口；说明 WI1 只建立基线，不改生产样式。
- [x] Add: `e2e-test-diagnostic-guide.md` 新增 “Style-system baseline suite (M1-WI1)” 小节：33 tag/面族覆盖摘要、运行命令、两次 compare 通过的意义、失败/刷新流程、与诊断 `ft.screenshot` 的区别、artifact 边界。同时把该文档既有 §Visual Snapshot Compare 的三态命令示例改成仓库里实际可用的根级 `node packages/flux-test-server/dist/cli.js run ...` 形式（当前 `pnpm --filter ... exec flux-test` 在此环境找不到 bin），并在小节里说明 runner build 前置。
- [x] Decision: roadmap 激活文档随 WI1 交付一并提交：`docs/roadmaps/style-system-refactor-roadmap.md`（含 WI1 勾选）、`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`、`docs/roadmaps/README.md` 的 roadmap 行。无关的 `docs/skills/ui-ux-audit-prompt.md` 改动与 `.zcode/` 保持不提交。交付前确认这组文件集合（见 Phase 4）。
- [x] Add: 在 `docs/logs/2026/12-17.md` 顶部新增 `## style-system-refactor M1-WI1 …` 聚合条目：基线 suite/tag 数、matrix 位置、命令修正、验证结果与记录注评估（无 bug 笔记/lesson 的判断写清）。
- [x] Decision: roadmap M1-WI1 的 `[x]` 由 coordinator 在本计划 closure accepted 之后、delivery commit 之前写入（唯一 roadmap 写入；commit-plan 的 roadmap tick 属 finalization metadata，不入 payload）。不把该动作列为待勾计数域项，避免 closure audit 前出现永远无法完成的前置条件。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi1-style-surface-baseline-plan.md` exit 0；`node tools/plan-status.mjs --roadmap docs/roadmaps/style-system-refactor-roadmap.md` 的完成计数与 WI1 勾选一致。
- [x] Proof: 文档内命令逐条实际跑通（至少 compare + default；write 已在 Phase 1 跑过）。

Exit Criteria:

- [x] 两份 owner docs 都指向矩阵并在本次实际校核过命令；roadmap 只勾 WI1。
- [x] `docs/logs/2026/12-17.md` 有 WI1 聚合条目，含 record-note 评估。
- [x] 没有把历史 README/skill 提示改动或 `.zcode/` 扫进交付。

## Phase 4 — 仓库验证与交付准备

Targets: 本计划、`docs/plans/style-system-refactor/`、工作区验证（不改产品代码）

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（全量单测；若出现已存在且在册的失败，记录原样失败与归因，不宣称通过）。
- [x] Proof: `pnpm check` exit 0；任何新 hit 必须先修/登记，不得只写“既有”。
- [x] Proof: `node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` 连跑两次 exit 0；airtable compare exit 0；default 模式 exit 0。
- [x] Proof: `git status --short` 核对交付路径集合，不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/` 和无关的 `docs/skills/ui-ux-audit-prompt.md`。
- [x] Decision: 交付前用 `node tools/commit-plan.mjs --snapshot ... -- <explicit paths>` 取 payload，把 `- payload <sha> base=<sha> paths=[...]` 写入 Verification；所有 pass 行追加 `payload=<sha>`；closure accepted 行追加 `payload=<sha> ownership=whole-files`；再次 snapshot 确认固定点。

Exit Criteria:

- [x] frontmatter `verify` 的每个 key 都在 `## Verification` 有 `exit=0` 的 pass 行。
- [x] Phase 1–4 全部计数域复选为 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 没有未登记的 in-scope 剩余项；如有 deferred，按模板写明分类、不阻塞理由与 successor。

## Draft Review Record

- dispatch review #review-20261217-m1-wi1-style-surface-baseline-plan-1-7c4e2a91 to wi1-draft-reviewer
- 2026-12-17：iteration 1，共识 changes-required #review-20261217-m1-wi1-style-surface-baseline-plan-1-7c4e2a91
  Reviewer findings adopted: (1) 5 个无 `<main>` 路由的到达门改真实 per-route marker（`.nop-designer` / `.nop-word-editor-page` / `.nop-graph` / `.nop-map` / `.nop-pivot`），不再用不存在的 `[data-slot="page-root"]`；(2) 固定时钟：开场后一次 `ft.clock.setFixedTime(2026-06-30T00:00:00Z)` 并在 e2e DOM 门登记 realInput 688→689；(3) 新 suite 命令加 `--timeout 180000`（33 路由实测 35–43s > 默认 30s）；(4) airtable stale 刷新按 roadmap 三类归为“已批准提升”，证据为 dialog sticky form-actions H5-01 6d3241c2b，并说明 ea 树不可 serve；(5) 计数 basis 澄清为 24 个 visual 相关 spec；(6) stability wait 显式 timeoutMs；(7) roadmap tick 不作为 closure 前待勾项，改由 coordinator 在 closure 后写。
- dispatch review #review-20261217-m1-wi1-style-surface-baseline-plan-2-b3d92f10 to wi1-draft-reviewer
- 2026-12-17：iteration 2，共识 pass #review-20261217-m1-wi1-style-surface-baseline-plan-2-b3d92f10

## Execution

- Executor: wi1-executor
- 2026-12-17 execution notes (coordinator recorded from executor report):
  - Landed: `tests/e2e/flux/style-system-baseline.flux-spec.ts` (33 tags) + 33 PNGs; refreshed 3 `airtable-replica-visual` PNGs; `scripts/baselines/e2e-dom-assertion-baseline.json` realInput 688→689 with note; matrix/manifest `docs/audits/style-system-refactor/wi1-style-surface-matrix.md`; owner docs; daily log; `knip.json` entry for the new dynamically loaded spec (existing sundial-overlay-dark precedent; `pnpm check` knip hit cleared); `tests/e2e/flux/airtable-replica-visual.flux-spec.ts` only adds `await sleep(500)` before case05 snapshot to settle hover-row transition + dialog entrance frames (no assertion/threshold change; classified baseline stability, not a style change).
  - Evidence: style-system-baseline write run `2026-12-17T14-36-06-921Z-style-system-baseline` exit 0 (34.2s), compare ×2 exit 0 (41.1s each), default exit 0 (31.6s), post-comment re-verify compare ×2 + default exit 0; airtable settle refresh write exit 0, compare ×3 exit 0, default exit 0; manifest 36/36 sha256+bytes match disk; DOM gate totals visual 23 / axe 5 / realInput 689 / crossTab 0 / evaluate 1790.
  - Airtable stale classification: `case05-record-modal` diff against old baseline confined to bottom strip (y=855–899) = approved sticky form-actions improvement H5-01 (`dialog.tsx:330–334`, commit `6d3241c2b`, approved via andon UI/UX remediation); old baseline source commit `ea796346a` cannot be served (missing modules committed later in `3a38f3205`); case01/case02 re-record is anti-aliasing jitter within tolerance (equivalent). Full evidence in matrix §5.3.
  - Coordinator check before closure: re-ran style-system-baseline compare (run `2026-12-17T15-36-35-816Z-style-system-baseline`, exit 0, 41.5s) and airtable compare (run `2026-12-17T15-37-18-530Z-airtable-replica-visual`, exit 0, 8.1s); `pnpm check:e2e-dom-assertion-gate` exit 0 (realInput 689).
  - Delivery reconciliation (2026-12-17 23:50 +0800): first `commit-plan --commit` ran the repository pre-commit hook, which Prettier-formatted the staged Markdown docs, then the helper rejected the commit because the delivered blobs differed from the verified payload. Per `roadmap-goal-execution.md`, the hook was not bypassed: the local unpushed delivery commit was reset (`git reset --mixed HEAD~1`), the formatted payload was re-snapshotted (`base=c1cde0c8c…`), all pass/audit lines were re-bound to the new hash, and the independent closure auditor re-accepted the formatted payload before re-delivery. Only Markdown whitespace/table alignment changed; code/tests/PNGs are identical to the audited payload.

## Verification

- payload 26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6 base=c1cde0c8cf07f499bc6bf54ca82487e002190006 paths=["docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi1-style-surface-matrix.md","docs/logs/2026/12-17.md","docs/plans/style-system-refactor/m1-wi1-style-surface-baseline-plan.md","docs/references/e2e-test-diagnostic-guide.md","docs/roadmaps/README.md","docs/roadmaps/style-system-refactor-roadmap.md","knip.json","scripts/baselines/e2e-dom-assertion-baseline.json","tests/e2e/__snapshots__/visual/airtable-replica-visual/case01-grid-initial.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case02-group-density.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png","tests/e2e/__snapshots__/visual/style-system-baseline/ai-bubble.png","tests/e2e/__snapshots__/visual/style-system-baseline/complex-standard-crud.png","tests/e2e/__snapshots__/visual/style-system-baseline/content-card.png","tests/e2e/__snapshots__/visual/style-system-baseline/dashboard-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/data-table.png","tests/e2e/__snapshots__/visual/style-system-baseline/designer-flow.png","tests/e2e/__snapshots__/visual/style-system-baseline/designer-page.png","tests/e2e/__snapshots__/visual/style-system-baseline/designer-report.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-array-editor.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-tag-list.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-default.png","tests/e2e/__snapshots__/visual/style-system-baseline/graph-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/map-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/mobile-pda.png","tests/e2e/__snapshots__/visual/style-system-baseline/pivot-table-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-antdpro.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-cal.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-deepseek.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-linear.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-notion.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-sundial.png","tests/e2e/__snapshots__/visual/style-system-baseline/scada-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-calendar.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-gantt.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-kanban.png","tests/e2e/__snapshots__/visual/style-system-baseline/spreadsheet.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-badge.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-button.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-checkbox.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-input-text.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-select.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-tabs.png","tests/e2e/__snapshots__/visual/style-system-baseline/word-editor.png","tests/e2e/flux/airtable-replica-visual.flux-spec.ts","tests/e2e/flux/style-system-baseline.flux-spec.ts"]
- pass plan-status wi1-exec-20261217-plan-status exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass typecheck wi1-exec-20261217-typecheck exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass build wi1-exec-20261217-build exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass lint wi1-exec-20261217-lint exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass test wi1-exec-20261217-fulltest exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass check wi1-coord-20261217-check exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6
- pass baseline-compare wi1-exec-20261217-baseline-compare exit=0 payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6

## Closure

- dispatch audit #audit-20261217-m1-wi1-style-surface-baseline-plan-1-2f6a9c31 to wi1-closure-auditor
- accepted #audit-20261217-m1-wi1-style-surface-baseline-plan-1-2f6a9c31: independent read-only closure audit accepted — 51 CSS files / 20,240 lines + non-CSS style sources inventory complete, every surface family mapped; 36 PNG manifest sha256/bytes match disk; 33-tag spec uses only allowed APIs (single registered ft.clock.setFixedTime), DOM gate realInput 688→689 with others unchanged; no production style/runtime changes; airtable stale refresh classified 已批准提升 (sticky form-actions H5-01 / 6d3241c2b) with bottom-strip evidence; owner docs + daily log accurate. Non-blocking note: matrix §3 key-label wording (3,495 = 3,476 className + 19 \*ClassName keys) is imprecise but count is correct. payload=8b7d6ce2fb3a3a23eb06c089d353cde7c7b58a79bf81d3d94b4d1f5390df6944 ownership=whole-files
  Note: the acceptance above covered the pre-commit payload; the repository pre-commit hook then Prettier-formatted Markdown docs and the local delivery commit was reset for reconciliation. The authoritative delivery acceptance is the latest audit receipt below (same semantic content, formatted payload).
- dispatch audit #audit-20261217-m1-wi1-style-surface-baseline-plan-2-e6b4a7d2 to wi1-closure-auditor
- accepted #audit-20261217-m1-wi1-style-surface-baseline-plan-2-e6b4a7d2: independent read-only reconciliation audit accepted formatted payload — hook Prettier formatting only; 47/48 blobs identical to prior commit, plan differs only in reconciliation note + receipt hashes; spec/gate/PNG/manifest/doc facts re-verified (51 CSS/20,240 lines, 36 manifest rows match disk, 33 tags, one registered ft.clock site, DOM gate realInput 689), prettier --check passes on delivery docs/JSON, no hook bypass; pnpm check rerun exit 0 after formatting. payload=26abc838c0db9428b67c83d3418bd9733d7c96d569f60a5b91002eecc0c264e6 ownership=whole-files

## Deferred But Adjudicated
