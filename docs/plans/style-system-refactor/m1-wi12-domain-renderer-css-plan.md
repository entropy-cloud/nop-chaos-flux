---
status: active
mission: style-system-refactor
work-item: M1-WI12
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI12 领域渲染器样式归一

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI12；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5
> Related: WI3 层契约、WI4 token 单源、WI5 控件 token、WI10 字段排版、WI11 renderer/UI CSS 分层（`af49f8454`）

## Current Baseline

- WI3 契约：renderer/designer shipped defaults → `@layer base`；shared UI default skins → `@layer components`；page/host skin → `@layer skin`；utilities 最高。
- WI12 范围 CSS（实测行数/层状态）：
  - `packages/flux-renderers-ai/src/styles.css`（982，unlayered）
  - `packages/flux-renderers-mobile/src/styles.css`（198，unlayered）
  - `packages/flux-renderers-scheduling/src/styles.css`（4）、`calendar/calendar.css`（453）、`gantt/gantt.css`（172）、`kanban/kanban.css`（202）、`barcode-input/barcode-input.css`（43）均 unlayered；`calendar/utils/calendar-print.css`（66，unlayered，**14 个 `!important` 全在 `@media print`**，WI3 已列为 sanctioned print）
  - `packages/flux-renderers-industrial/src/styles.css`（61）、`industrial/src/editor/styles.css`（274）、`map/src/styles.css`（93）、`pivot/src/styles.css`（11）、`dashboard/src/styles.css`（3）unlayered
  - `packages/flux-renderers-graph/src/styles.css`（69）：第 1–9 行已是一个 `@layer base` 块，但 11–69 行仍有 **10 条顶层 unlayered 规则**（WI2 collector 实测）；本 WI 把这 10 条按原顺序并入既有 base 块（不新增第二个块），graph test 仅钉第一个 base 块，必须回归验证。
  - `flux-renderers-3d` 无 CSS（canvas 绘制，记录 checked-none）。
  - `packages/flux-renderers-scheduling/src/styles.css` 只有 4 行 `@import` manifest、0 条规则：**不可包裹**（`@import` 在 layer 内会被浏览器丢弃），保持原样并在契约中断言 import-only；被它 import 的文件各自分层。
  - 精确 wrap 集合 = 上述 13 个 unlayered 文件中除 `scheduling/styles.css`（manifest）与 `calendar-print.css`（见下）→ **11 个文件包裹进 `@layer base`**，另 graph 合并 10 条规则。
- 本 WI 为 **CSS-only 分层归一**：不改任何 TSX、marker、DOM 属性、画布/像素绘制逻辑（canvas/webgl/graph/map/scheduling 画布代码零改动）；只包裹 `@layer base` 并保持 selector/值/顺序。
- 唯一 in-scope `!important`：`calendar-print.css` 的 14 处（print media，sanctioned）。**决定：`calendar-print.css` 保持 unlayered**，登记为 `keep-unlayered-registered`（owner: scheduling print；理由：迁入 base 会把 important 级联顺序反转——base important 会压过 utilities/skin important，而 print 上下文无法用探针证明，也没有宿主覆盖路径；保持现状零视觉风险；count=14 固定）。其它 11 个包裹文件 0 important；WI3 allowlist 身份不变（10 文件）。
- WI2 ratchet 当前 `2221/39/93/1862/2602/0/0`；本 WI 预计 `unlayeredCssRules`/`unlayeredCssFiles` 大幅下降（11 文件约 2400 行 + graph 10 条；calendar-print 与 manifest 保留），其余指标不变（important/颜色计数不因包裹变化）；下降后按规程收紧 baseline 并写准确 note。
- WI3 `cascade-layer-contract.test.ts` 的 live block 精确列表将新增 **11** 个 `@layer base` 块（graph 的块已存在、仅并入规则，不新增）；必须同步更新且不弱化 owner 谓词。
- 视觉基线覆盖 AI、scheduling（gantt/calendar/kanban）、mobile-pda、map/graph/pivot/dashboard 等 tag；分层后调用方 utility 将首次覆盖这些默认值 → 像素差异可能出现；预授权逐 tag 经 coordinator 批准受控重基线（仅已批准提升；AA 等价需显式批准），阈值不改，回退必须修。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。

## Goals

- 将精确集合中的 **11** 个 unlayered CSS 文件整体包裹进 `@layer base`（每文件恰一个块），并把 graph 的 10 条 unlayered 规则按序并入其既有 base 块（不新增重复块）；selector/声明值/声明顺序/注释语义不变；每文件顶部登记 `/* M1-WI12: shipped defaults live in @layer base (WI3 contract). */`。`scheduling/styles.css` 保持 import-only；`calendar-print.css` 保留 unlayered 并登记 14 important 例外；3D 无 CSS 记录 checked-none。
- 保留 `calendar-print.css` 的 14 个 print `!important`（sanctioned）且**保持 unlayered**，按 `keep-unlayered-registered` 登记（owner/理由/count），不改 print 规则、不新增任何 `!important`。
- 不修改画布/像素绘制逻辑：本 WI 无**交付** TSX/JS 变更（临时探针 mount/route 除外，交付前删除）；若发现必须改 TSX 才能保持视觉，则停止并回到计划评审，不在执行中扩大范围。
- 页面补偿样式只 inventory/交接（WI14/WI15），不删除页面规则。
- 测试：更新 WI3 live block 精确列表（**+11** base blocks；graph 不新增块）；新增/扩展 `domain-renderer-css-layering-contract.test.ts`（11 包裹文件各一个 base 块 + graph 单块、无顶层或 media 内 unlayered 规则、无多名单 layer 语句、calendar-print important 计数=14 且唯一、graph 单块、负例）；full `pnpm test` 绿。
- 真实浏览器 computed probe（Phase 1 首任务 before、最终源码 after）：**递归**遍历条件组规则（`@media` 等）的闭合矩阵覆盖 11 个包裹文件 + graph 的每条 style rule（顶层与嵌套；逐文件计数），显式查询声明的 custom properties；状态从实际 selector 推导（dark 属性轨、移动视口、focus-visible、disabled、open、hover、`::before`/`::marker`）；`prefers-color-scheme`/`prefers-reduced-motion`/print 因 runner 无 emulateMedia 标记 **not probe-covered** 并以静态归一化证明（剥离新增 wrapper 后与迁移前逐字节相同；该证明只建立规则身份、不证明 media 条件下的级联等价，审计必须写明此限制）；零未批准差异。差异按完整补救分类表处理：`accept-utility-win`（WI3 契约预期，记录证据）/ `renderer-tsx-change`（须停止并回评审）/ `keep-unlayered-registered`（owner/理由/count 登记）/ `page-skin`（WI14/WI15 记录）。
- 视觉 compare 两 spec；差异逐 tag 分类（roadmap 三类）并经批准后重基线；DOM gate 不增。
- Ratchet 收紧并记录准确 note（只有 unlayered 指标变化）；owner docs `styling-system.md` WI12 节、`theme-compatibility.md`（如需）、审计 `wi12-domain-renderer-css.md`、daily log（执行日期）。
- Roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload）。

## Non-Goals

- 不改画布/图表/像素绘制逻辑（canvas/webgl/SVG 绘制代码、graph/map/gantt/calendar 渲染算法），不改 TSX/marker/DOM 属性。
- 不迁移 WI13 designer/editor CSS（flow/page/report/spreadsheet/word）；不做 WI14/WI15 页面/壳层迁移（页面补丁只 inventory/交接）。
- 不改 token 值/颜色格式/`@theme`/preset merge/portal scope/WI7–WI11 carrier 规则；不新增依赖/lockfile/`@plugin`/`!important`/unlayered 默认/额外 layer 序语句。
- 不删除公共导出；不改 WI1 阈值；不声称全 e2e full-green。

## Test Strategy

- Tier: **Must automate**（共享领域 renderer CSS 分层是仓库级契约；源契约 + 层解析 + computed/visual 证据）。

## Task Route

- Type: `architecture change`（领域 renderer CSS 分层迁移 + 契约测试 + owner docs；视觉意图等价，允许逐 tag 批准的受控重基线）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi12-domain-renderer-css.md`
- Related: `docs/audits/style-system-refactor/wi11-renderer-css-layering.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual write|compare]`；调用前确认 `packages/flux-test-server/dist` 按 HEAD 重建；阈值/节拍不改。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts` 不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 探针、inventory 与 11 文件分层（graph 并入）

Targets: `_tmp/wi12-computed-probe.flux-spec.ts`（临时）、`apps/playground/src/wi12-probe-mount.tsx` + 路由注册（临时，交付前删除）、11 个包裹 CSS 文件 + `packages/flux-renderers-graph/src/styles.css`（合并规则）

- [x] Add（迁移前）：临时 mount + route（Targets 已列，交付前删除），建立**递归闭合规则→subject 矩阵**：对 11 个包裹文件 + graph 的每条 style rule（含 `@media` 内嵌套；脚本递归遍历 at-rule 并逐文件计数，断言 100% 覆盖），显式查询全部声明的 custom properties 与消费关系；状态从实际 selector 推导（default、`[data-mode=dark]`、mobile/desktop 视口、focus-visible、disabled、open/closed、hover、`::before`/`::marker`）；**utility 竞争 subject**：对每个可同时收到同属性 utility 的规则建立 utility 变体（或记录采样规则），确保 before/after 比较能暴露“utilities 现在胜出”。`prefers-color-scheme`（AI 9 条 dark media）、`prefers-reduced-motion`（4 条）、print（calendar-print 12 条嵌套规则）标记 **not probe-covered** 并提供静态归一化证明。`_tmp/wi12-computed-probe.flux-spec.ts` 捕获 `_tmp/wi12-computed-before.json`：完整 enumerable `getComputedStyle` + 显式 custom-property 清单，显式 allowlist（写入 spec 注释/审计，无“等”），`(label,section,key,property)` 稳定排序，记录 runId/dataHash；sourceHash 由采集脚本在 Node 侧按明确 recipe（排序文件列表、分隔符、UTF-8）计算并写入 meta。
- [x] Fix: 11 文件逐一分层：`@layer base {\n<原 body>\n}`，顶部头注释；graph 把 10 条规则按原顺序追加进既有 base 块；`scheduling/styles.css` 与 `calendar-print.css` 原样；每文件仅一个 layer 块。最终文件经 prettier 格式化（多行 custom-property 值如 `--ai-sender-mono`/`--ai-md-mono` 需验证未被 reflow，computed custom-property 值纳入探针对比）。
- [x] Proof: `pnpm build` exit0；fresh dist 解析 link 顺序 + 所有 CSS chunks first-occurrence canonical；`@layer` owner 扫描无违规；`node scripts/check-style-system-ratchet.mjs --json` 记录 unlayered 下降值；无 important 增长。

Exit Criteria:

- [x] before 探针先于迁移且矩阵递归闭合；11 文件处于 `@layer base`、graph 单 base 块（10 条已并入）、manifest import-only、calendar-print 保持 unlayered 且 important=14；3D 记录。
- [x] Ratchet unlayered 大降、其余不变；无新 important/layer 语句。

## Phase 2 — 契约测试与 WI3 列表更新

Targets: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`(+helper)、`packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts`（新增）

- [x] Fix: WI3 live `@layer` block 精确列表新增 11 个 `base` owner 块（graph 已存在且不新增块）；owner/important 断言不弱化；`!important` allowlist 不增（calendar-print 已在 sanctioned print）。
- [x] Add: `domain-renderer-css-layering-contract.test.ts`（≤500 行；复用/修正 WI11 helper）：按 8 个包 discovery `*.css` 与硬编码期望集合（14 文件 = 11 包裹 + graph + scheduling manifest + calendar-print）完全一致（防 graph 式漂移）；11 包裹文件各恰一个 `@layer base` 块且无顶层或 `@media` 内 unlayered 规则（helper 必须递归任意条件组规则（至少 `@media screen { .x {} }` 形态），含负例）；graph 恰一个 base 块且其内包含原 10 条规则的 selector（不再有顶层 unlayered）；`scheduling/styles.css` 保持 import-only；`calendar-print.css` 保持 unlayered 且 important 恰 14（唯一非零）；WI3 important allowlist 身份不变（10 文件）；无多名单 layer 语句；负例（unlayered fixture、media 内 unlayered、越权 layer、多名单语句、important 增量、graph 漂移）被检出；owner-doc sync。
- [x] Fix: full `pnpm test` 暴露的既有测试等义更新（不删除覆盖）。
- [x] Proof: `pnpm --filter @nop-chaos/ui test` exit0；`pnpm test` full exit0（记录计数与已知 flake 复跑）。

Exit Criteria:

- [x] 层契约精确、负例完整；既有测试等义通过；full suite green。

## Phase 3 — 最终源码 computed/视觉与 owner docs

Targets: `_tmp/wi12-computed-probe.flux-spec.ts`、目标 visual specs、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`（如需）、`docs/audits/style-system-refactor/wi12-domain-renderer-css.md`、`docs/logs/2026/12-19.md`、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：最终源码 fresh build/server 运行 after → `_tmp/wi12-computed-after.json`；与 before 稳定排序逐属性对比：零未批准差异（记录 compared/diff；任何差异先修代码；批准项逐条记录 key/property/before/after/来源）。探针时效（after 早于最终格式化的差异）必须披露。
- [x] Proof print 契约：文本断言 `calendar-print.css` 中 `@media print` 与 `@page` 规则在保持 unlayered 时不变，并在审计记录“not probe-covered”；无需 theme-compatibility 覆盖路径，因为该文件未迁层。
- [x] Proof 视觉：fresh server compare `tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`；差异逐 tag 分类为 roadmap 三类，仅“已批准提升”经 coordinator 批准后重基线（旧/新 sha 写审计与 e2e ledger；AA 等价需显式批准；回退必须修代码）；最终 compare exit0，阈值未改，证据来自最终源码。
- [x] Proof DOM gate：如改 e2e specs，gate exit0 且 baseline 未增。
- [x] Add/Fix docs：`styling-system.md` 新 “Domain Renderer CSS Normalization (M1-WI12)” 节（11 文件→base、graph 并入既有块、3D/manifest/calendar-print 记录、页面补丁交接、WI13/WI14 交接、验证）；`theme-compatibility.md` 仅如需；审计 `wi12-domain-renderer-css.md`（inventory、指标、探针、视觉分类表/旧新 sha、测试、full verify、残余/handoff）；daily log 顶部 WI12。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi12-domain-renderer-css-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）；owner-doc sync 绿。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；层序 canonical；视觉分类/重基线完整；owner docs/audit/log 与实码一致。
- [x] 画布/像素逻辑零改动有证据（无 TSX diff）；无未登记 in-scope 剩余项。
- [x] `docs/logs/` updated。

## Phase 4 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录计数；既有 flake 复跑确认）。
- [x] Proof: `pnpm check` exit0（含 focus-ledger、duplicates、scanner、knip、ui-family-nesting、e2e DOM gate、style ratchet、oversized、test-barrels 等；新 hit 就地修复；仅并发外因则记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `2221/39/93/1862/2602/0/0`；下降按 `--update-baselines --note "WI12: ..."` 收紧，note 只声明实际变化的指标且与审计/日志一致。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、12 CSS、契约 tests/helpers、owner/audit/log、e2e ledger/PNG（如重基线）、ratchet baseline、roadmap pre-tick；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀 coordinator snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；Deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI12（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi12-domain-renderer-css-plan-1-2b6e8f13 to wi12-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi12-domain-renderer-css-plan-1-2b6e8f13
  采纳：graph 实为部分分层（10 条 unlayered），改为并入既有 base 块并回归 graph test；wrap 集合精确化（13 unlayered − scheduling/styles.css import manifest − calendar-print.css = 11 个包裹，manifest 断言 import-only）；calendar-print 14 个 print important 决定保持 unlayered 并登记为 keep-unlayered-registered（迁层会反转 important 级联且 print 不可探针、无覆盖路径），print 以文本契约 + 静态证明记录；探针改为递归遍历 @media 等条件组、逐文件计数、状态从 selector 推导、prefers-color-scheme/reduced-motion/print 标记 not probe-covered 并静态证明；补 utility 竞争 subject 与完整补救分类表；契约改为真实 graph 状态、包级 discovery 闭包、media 内 unlayered 负例、manifest import-only、WI3 allowlist 身份不变；sourceHash 记录可复现 recipe；prettier 多行 custom property 验证并纳入探针；日志路径 docs/logs/2026/12-19.md；“无交付 TSX/JS 变更”与临时探针路径列明。
- dispatch review #review-20261219-m1-wi12-domain-renderer-css-plan-2-7c4a9e26 to wi12-draft-reviewer
- 2026-12-19：iteration 2，共识 changes-required #review-20261219-m1-wi12-domain-renderer-css-plan-2-7c4a9e26
  采纳：统一计数词汇（11 个新 base 块；graph 并入既有块；12 个变更 CSS 文件；WI3 live list +11），修正 Phase 1 标题与 owner-doc 描述；calendar-print 改为 unlayered keep-registered 措辞；注明静态归一化只证明规则身份、不证明 media 下级联等价；discovery 契约硬编码 14 文件期望集。
- dispatch review #review-20261219-m1-wi12-domain-renderer-css-plan-3-5e8c1a47 to wi12-draft-reviewer
- 2026-12-19：iteration 3，共识 pass #review-20261219-m1-wi12-domain-renderer-css-plan-3-5e8c1a47

## Verification

- payload 12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1 base=af49f84541960c690540ffa59b0ce0c665310a1d paths=["docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi12-domain-renderer-css.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi12-domain-renderer-css-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/markdown-content.test.tsx","packages/flux-renderers-ai/src/styles.css","packages/flux-renderers-dashboard/src/styles.css","packages/flux-renderers-graph/src/styles.css","packages/flux-renderers-industrial/src/editor/styles.css","packages/flux-renderers-industrial/src/styles.css","packages/flux-renderers-map/src/styles.css","packages/flux-renderers-mobile/src/styles.css","packages/flux-renderers-pivot/src/styles.css","packages/flux-renderers-scheduling/src/barcode-input/barcode-input.css","packages/flux-renderers-scheduling/src/calendar/calendar.css","packages/flux-renderers-scheduling/src/gantt/gantt.css","packages/flux-renderers-scheduling/src/kanban/kanban.css","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/domain-renderer-css-layering-contract-helpers.ts","packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts","scripts/__tests__/styling-audit-rules.test.ts","scripts/audit/rules.mjs","scripts/baselines/scanner-baselines.json","scripts/baselines/style-system-ratchet-baseline.json","tests/e2e/__snapshots__/visual/style-system-baseline/ai-bubble.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-kanban.png"]
- pass plan-status wi12-exec-20261219-plan-status exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass typecheck wi12-exec-20261219-typecheck exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass build wi12-exec-20261219-build exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass lint wi12-exec-20261219-lint exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass test wi12-exec-20261219-test exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass check wi12-exec-20261219-check exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass style-ratchet wi12-exec-20261219-style-ratchet exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1
- pass baseline-compare wi12-exec-20261219-baseline-compare exit=0 payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1

## Execution

- Executor: wi12-executor

## Closure

- dispatch audit #audit-20261219-m1-wi12-domain-renderer-css-plan-1-4d9b7e21 to wi12-closure-auditor
- accepted #audit-20261219-m1-wi12-domain-renderer-css-plan-1-4d9b7e21: independent closure audit accepted (28-path payload; CSS token-identical modulo wrapper with graph rules merged; manifest/calendar-print unchanged; WI3+domain contracts 25/25 and graph 22/22; ratchet 1865/27/93/1862/2602/0/0 with −356 decomposition verified; probe sourceHashes/matrix/dataHash recomputed and 1,449 diffs = 979 utility wins + 470 formatting + 0 unapproved; 2 approved visual improvements with full sha ledger; full verify exit0) payload=12b0e553c929930d989f3489f22a3096bdc07fafc149235f1c0b1ed58ce163d1 ownership=whole-files

## Deferred But Adjudicated
