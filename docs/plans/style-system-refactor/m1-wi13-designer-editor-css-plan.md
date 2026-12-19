---
status: active
mission: style-system-refactor
work-item: M1-WI13
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI13 设计器与编辑器界面样式归一

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI13；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5
> Related: WI3 层契约、WI4 token 单源、WI5 控件 token、WI11 renderer/UI 分层（`af49f8454`）、WI12 领域 renderer（`b0e621423`）

## Current Baseline

- WI3 契约：renderer/designer shipped defaults → `@layer base`；shared UI default skins → `@layer components`；page/host skin → `@layer skin`；utilities 最高。WI11/WI12 已把 renderer/UI 与领域 renderer CSS 分层（ratchet 当前 `1865/27/93/1862/2602/0/0`）。
- WI13 范围 CSS（实测，全部 unlayered）：
  - `packages/flow-designer-renderers/src/designer-theme.css`（306，**5 个 `!important`**）
  - `packages/page-designer-renderers/src/page-designer-tokens.css`（9）
  - `packages/report-designer-renderers/src/report-field-panel.css`（99）
  - `packages/spreadsheet-renderers/src/canvas-styles.css`（970，**2 个 `!important`**）
  - `packages/word-editor-renderers/src/styles.css`（15）
  - `packages/flux-code-editor/src/code-editor-styles.css`（454）
  - `packages/flux-print-renderers/src/print-designer.css`（216）
  - `packages/flux-xlang-debug/src/xlang-debug.css`（310，由 `src/assembly/xlang-debug-editor.tsx` import）
  - 共 **8 个文件**，约 2379 行；无 `@layer` 声明；7 个 `!important` 分布在 **2** 个文件（designer-theme 5、canvas-styles 2）。
- 画布绘制内核（flow designer canvas、spreadsheet canvas、report canvas、word editor pagination）的 JS/canvas 绘制逻辑不在本 WI 范围：本 WI 是 **CSS-only 分层归一**，无交付 TSX/JS 变更（临时探针除外）。
- WI3 `cascade-layer-contract.test.ts` 的 live block 精确列表将新增 8 个 `@layer base` 块；必须同步更新且不弱化 owner 谓词。
- 视觉基线覆盖 designer/editor 页面（designer-flow、designer-page、designer-report、spreadsheet、word-editor 等 tag）；分层后调用方 utility 将首次覆盖这些默认值 → 像素差异可能出现；预授权逐 tag 经 coordinator 批准受控重基线（仅已批准提升；AA 等价需显式批准），阈值不改，回退必须修。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。

## Goals

- 将上述 **8** 个 unlayered CSS 文件整体包裹进 `@layer base`（每文件恰一个块；`keep-unlayered-registered` 例外见下），selector/声明值/声明顺序/注释语义不变；每文件顶部登记 `/* M1-WI13: shipped defaults live in @layer base (WI3 contract). */`。
- `!important` 逐处处置（不得只写“不新增”）：inventory **7 处 / 2 文件**（flow-designer 5、spreadsheet 2），逐条记录 file/line/selector/原因/处置（保留于 `@layer base` 并 computed 证明，或改为非 important 等价规则，或登记为 `keep-unlayered-registered` 例外）。允许的 `!` 只减不增；测试基线同时锁定 WI2 important 计数与 WI3 allowlist 身份。
  - **例外模型（唯一）**：默认每文件整体包裹为单个 `@layer base` 块；仅当 computed 证明某规则必须压过 utilities（important 反转）或 vendor 覆盖不可保持时，才允许**规则级**例外（该文件仍有 base 块，例外规则保留 unlayered 并在契约 allowlist 中登记 `{file, selector, owner, reason, count}`）；整文件例外只用于 print/manifest 类（本 WI 预计无）。任何例外必须写审计并经 coordinator 批准。
  - **Important 反转决策（先于迁移）**：designer-theme 的 5 处 important 用于压过 Tailwind important utilities（如 `!bg-primary`）；`base` important 会反过来胜出，探针必须包含 **important-bearing utility 变体**。若 winner 反转：该规则保留 unlayered 并登记 `keep-unlayered-registered`（契约 exception-aware，记录 owner/理由/count），或经 coordinator 明确批准视觉变化；不得静默 accept。canvas 2 处同规则。
- **Vendor 未分层 CSS**：`designer-xyflow-canvas.tsx` import `@xyflow/react/dist/style.css`（unlayered），CodeMirror 经 style-mod 运行时注入 `<style>`；vendor mount 覆盖 designer canvas、code editor 与 xlang-debug CodeMirror 面。unlayered normal 声明必胜任何 `@layer base` 声明，故迁移后 vendor 会在同属性上胜出。必须在 probe 中以**真实 mount**（designer canvas、code editor）覆盖，并逐条裁决：`vendor-layer-import`（须改 TSX → 停止回评审）/ `keep-unlayered-registered` / 明确批准视觉变化；不得归类为普通 utility wins。
- 不修改画布/像素绘制逻辑：无交付 TSX/JS 变更（临时探针 mount/route 除外，交付前删除）；若发现必须改 TSX 才能保持视觉，停止并回评审。
- 页面补偿样式只 inventory/交接（WI14/WI15），不删除页面规则。
- 测试：更新 WI3 live block 精确列表（+8 base blocks）；新增 `designer-editor-css-layering-contract.test.ts`（8 文件各一个 base 块、无**未登记**顶层或 media 内 unlayered 规则（allowlist 例外带 owner/理由/count）、无多名单 layer 语句、`!important` 逐处登记且计数不增、包级 discovery 闭包、负例）；full `pnpm test` 绿。
- 真实浏览器 computed probe（Phase 1 首任务 before、最终源码 after）：**递归**遍历条件组规则的闭合矩阵覆盖 8 文件每条 style rule（顶层与 `@media` 嵌套；逐文件计数并断言 100%），显式查询声明的 custom properties；状态从实际 selector 推导（dark 属性轨、移动视口、focus-visible、disabled、open、hover、`::before`/`::marker`）；**mandatory** utility 竞争 subject（含 important-bearing 变体）与 vendor 覆盖 subject（不做“或采样”）；`prefers-color-scheme`/`prefers-reduced-motion`/print 等 runner 无法 emulated 的上下文标记 not-probe-covered 并做静态归一化证明（只证规则身份，不证 media 下级联等价，审计写明限制）；零未批准差异；统一补救分类表（全文唯一）：`accept-utility-win`（WI3 契约预期，记录证据）/ `important-winner-flip-approved`（经 coordinator 明确批准）/ `vendor-layer-import`（须改 TSX → 停止回评审）/ `renderer-tsx-change`（停止回评审）/ `keep-unlayered-registered`（登记 owner/理由/count）/ `page-skin`（WI14/WI15）。任何 vendor 或 important-flip 差异不得归为普通 utility win。
- 视觉 compare 两 spec；差异逐 tag 分类（roadmap 三类：无变化/已批准提升/回退修复）并经批准后重基线；DOM gate 不增。
- Ratchet 收紧并记录准确 note（只声明实际变化的 unlayered 指标；其余不变）；owner docs `styling-system.md` WI13 节、`flow-designer/design.md` 与 `report-designer/design.md` 的样式所有权指针（owner 文档）、审计 `wi13-designer-editor-css.md`、daily log（执行日期）。
- Roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload）。

## Non-Goals

- 不改画布/像素绘制逻辑（flow/spreadsheet/report/word 的 canvas/SVG 绘制代码、布局算法），不改 TSX/marker/DOM 属性（除临时探针）。
- 不改 token 值/颜色格式/`@theme`/preset merge/portal scope/WI7–WI12 carrier 规则；不新增依赖/lockfile/`@plugin`/`!important`/unlayered 默认/额外 layer 序语句。
- 不做 WI14/WI15 页面/壳层迁移（页面补丁只 inventory/交接）；不迁移 app-level playground 设计器页面 CSS（`apps/playground/src/flow-designer-nodes.css` 等属 app 层，若需记录则写入补丁 inventory）。
- 不删除公共导出；不改 WI1 阈值；不声称全 e2e full-green。

## Test Strategy

- Tier: **Must automate**（设计器/编辑器 CSS 分层是仓库级契约；源契约 + 层解析 + computed/visual 证据）。

## Task Route

- Type: `architecture change`（designer/editor CSS 分层迁移 + 契约测试 + owner docs；视觉意图等价，允许逐 tag 批准的受控重基线）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/flow-designer/design.md`、`docs/architecture/report-designer/design.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi13-designer-editor-css.md`
- Related: `docs/audits/style-system-refactor/wi11-renderer-css-layering.md`、`wi12-domain-renderer-css.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual write|compare]`；调用前确认 `packages/flux-test-server/dist` 按 HEAD 重建；阈值/节拍不改。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts` 不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 探针、inventory 与 8 文件分层

Targets: `_tmp/wi13-computed-probe.mjs`（Node driver，WI12 先例：flux spec 无法持久化矩阵/计算 sourceHash；偏差记录审计）、`apps/playground/src/wi13-probe-mount.tsx` + 路由注册（临时，交付前删除并还原）、8 个 CSS 文件

- [x] Add（迁移前）：临时 mount + route（Targets 已命名，交付前删除并还原），建立**递归闭合规则→subject 矩阵**：8 文件的每条 style rule（脚本递归遍历 at-rule；这 8 文件实测无 `@media` 分支，审计记录 checked-none 而非套用 boilerplate），显式查询全部声明的 custom properties 与消费关系；状态从实际 selector 推导（default、`[data-mode=dark]`、移动/桌面视口、focus-visible、disabled、open、hover、`::before`/`::marker`）；**utility 竞争 subject**（含 important-bearing 变体）与 **vendor 覆盖 subject**（真实 xyflow canvas、CodeMirror 编辑器 mount；xlang-debug 的 CodeMirror 面因文件已纳入范围同样覆盖）。`_tmp/wi13-computed-before.json`：完整 enumerable `getComputedStyle` + 显式 custom-property 清单，显式 allowlist（spec 注释/审计，无“等”），`(label,section,key,property)` 稳定排序，记录 runId/dataHash 与 Node 侧 sourceHash（可复现 recipe：repo-relative 路径排序后，对每个文件取 `path + "\0" + content`，以 `"\n"` 连接全部片段，UTF-8 编码后 sha256）。
- [x] Decision: 先记录 important 反转与 vendor 覆盖的探针裁决结果及最终分类（每条例外/批准）到 `_tmp/wi13-decisions.md`（Phase 3 并入审计），再开始包裹。
- [x] Fix: 8 文件逐一 `@layer base {\n<原 body>\n}`，顶部头注释；每文件仅一个 layer 块；已登记的规则级例外移出该块、置于其后并在块内注释与审计记录顺序后果；最终 prettier 格式化后验证多行 custom-property 值未被语义改变（computed custom-property 值纳入探针）。
- [x] Add: 页面补偿 inventory（WI14/WI15 交接）写入审计：`apps/playground/src/flow-designer-nodes.css`、`styles-theme-utilities.css` 中 designer 规则、`apps/playground/src/styles.css` 的 `[data-slot=report-demo-header] [data-slot=spreadsheet-toolbar-*]` 等 app unlayered 覆盖；逐条 file/selector/补偿对象/建议处置。并记录 WI1 matrix 把 `flow-designer-nodes.css` 路由到 WI13、而本计划 Non-Goals 将其归 app/WI15 的裁决理由。
- [x] Proof: `pnpm build` exit0；fresh dist 解析 link 顺序 + 所有 CSS chunks first-occurrence canonical；`@layer` owner 扫描无违规；`node scripts/check-style-system-ratchet.mjs --json` 记录 unlayered 下降值；7 处 `!important` 分类表已写入审计。

Exit Criteria:

- [x] before 探针先于迁移且矩阵递归闭合；8 文件全部处于 `@layer base`（或登记例外） 且 selector/值/顺序保持；`!important` 7 处全部处置记录。
- [x] Ratchet 预期确定性下降：285 条规则 / 8 文件 → `unlayeredCssRules` 1865→1580、`unlayeredCssFiles` 27→19（例外保留则相应回补）；其余指标不变；无新 important/layer 语句。

## Phase 2 — 契约测试与 WI3 列表更新

Targets: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`(+helper)、`packages/ui/src/__tests__/designer-editor-css-layering-contract.test.ts`（新增）

- [x] Fix: WI3 live `@layer` block 精确列表新增 8 个 `base` owner 块；owner/important 断言不弱化；`!important` allowlist 不增。
- [x] Add: `designer-editor-css-layering-contract.test.ts`（≤500 行；**不直接 import WI12 helper**（其硬编码 8 个 domain 包会误判）；在 WI13 helper 中复用通用解析函数或复制必要纯函数，WI12 契约保持不变）：discovery 范围显式 = 14 个 designer/editor 包中实际持有 CSS 的包集合，期望集合硬编码（8 文件 + 任何注册例外）；8 文件各恰一个 `@layer base` 块且无**未登记**顶层或 media 内 unlayered 规则（exception-aware）；无多名单 layer 语句；`!important` 逐处 allowlist 身份与计数不变；负例（unlayered fixture、media 内 unlayered、越权 layer、多名单语句、important 增量、discovery 漂移）被检出；owner-doc sync。
- [x] Fix: full `pnpm test` 暴露的既有测试等义更新（不删除覆盖；已知 CSS 读取测试 `designer-theme.test.ts`、`canvas-styles.test.ts`、`code-editor-styles.test.ts`（其中 `not.toContain("\n[data-slot=…")` 在缩进后会变成 vacuous，必须强化为实际语义断言）、`word-editor-renderers/styles.test.ts`、`report-field-panel-css.test.ts`）。
- [x] Proof: `pnpm --filter @nop-chaos/ui exec vitest run src/__tests__/designer-editor-css-layering-contract.test.ts src/__tests__/cascade-layer-contract.test.ts -t "^(?!.*owner docs).*$"` exit0（契约测试含独立 `it('owner docs …')`；Phase 2 用 `-t` 排除它，Phase 3 文档落盘后运行 `... -t "owner docs"` 必须 exit0）。Phase 2 不要求 full `pnpm test` exit0（由 Phase 4 承担）。

Exit Criteria:

- [x] 层契约精确、负例完整；既有测试等义通过；定向契约绿（full suite 在 Phase 4 验证，owner-doc sync 在 Phase 3 验证）。

## Phase 3 — 最终源码 computed/视觉与 owner docs

Targets: `_tmp/wi13-computed-probe.mjs`、目标 visual specs、`docs/architecture/styling-system.md`、`docs/architecture/flow-designer/design.md`、`docs/architecture/report-designer/design.md`、`docs/audits/style-system-refactor/wi13-designer-editor-css.md`、`docs/logs/2026/12-19.md`、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：最终源码 fresh build/server 运行 after → `_tmp/wi13-computed-after.json`；与 before 稳定排序逐属性对比：零未批准差异（记录 compared/diff；任何差异先修代码；批准项逐条记录 key/property/before/after/来源）；探针时效差异必须披露。
- [x] Proof 视觉：fresh server compare `tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`；无像素 tag 的面（code editor 454、print 216、report field panel 99、page tokens 9、xlang-debug 310）只能由 computed probe 证明，且 DOM gate 禁止新增 visual site，故记录“computed-only + WI16 handoff”；差异逐 tag 分类为 roadmap 三类，仅“已批准提升”经 coordinator 批准后重基线（旧/新 sha 写审计与 e2e ledger；AA 等价需显式批准；回退必须修代码）；最终 compare exit0，阈值未改，证据来自最终源码。
- [x] Proof DOM gate：如改 e2e specs，gate exit0 且 baseline 未增。
- [x] Add/Fix docs：`styling-system.md` 新 “Designer And Editor CSS Normalization (M1-WI13)” 节（8 文件→base、!important 处置、画布内核不改、页面补丁交接 WI14/WI15、验证）；`flow-designer/design.md`、`report-designer/design.md` 增加样式所有权指针；审计 `wi13-designer-editor-css.md`（inventory、指标、探针、视觉分类表/旧新 sha、测试、full verify、残余/handoff）；daily log 顶部 WI13。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi13-designer-editor-css-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）；owner-doc sync：文档落盘后运行 `pnpm --filter @nop-chaos/ui exec vitest run src/__tests__/designer-editor-css-layering-contract.test.ts -t "owner docs"` exit0。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；层序 canonical；视觉分类/重基线完整；owner docs/audit/log 与实码一致。
- [x] 画布/像素逻辑零改动有证据（无交付 TSX diff）；无未登记 in-scope 剩余项。
- [x] `docs/logs/` updated。

## Phase 4 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录计数；既有 flake 复跑确认）。
- [x] Proof: `pnpm check` exit0（含 focus-ledger、duplicates、scanner、knip、ui-family-nesting、e2e DOM gate、style ratchet、oversized、test-barrels 等；新 hit 就地修复；仅并发外因则记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `1865/27/93/1862/2602/0/0`；下降按 `--update-baselines --note "WI13: ..."` 收紧，note 只声明实际变化的指标（unlayered；若移除重要声明则也允许 `importantDeclarations`）且与审计/日志一致；ratchet 必须在 Phase 4 `pnpm check` 之前收紧。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、8 CSS、契约 tests/helpers、owner/audit/log、e2e ledger/PNG（如重基线）、ratchet baseline、roadmap pre-tick；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀 coordinator snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；Deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI13（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi13-designer-editor-css-plan-1-6f3b7a24 to wi13-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi13-designer-editor-css-plan-1-6f3b7a24
  采纳：加入 vendor 未分层 CSS 模型（xyflow style.css、CodeMirror style-mod）与真实 mount 探针、vendor 裁决分类（不得当普通 utility wins）；`!important` 修正为 7 处/2 文件并先做 important-bearing utility 探针，winner 反转时 keep-unlayered-registered 或明确批准；无像素 tag 的 designer/editor 面记录 computed-only + WI16 handoff；补页面补偿 inventory 任务（flow-designer-nodes.css、styles-theme-utilities、report/spreadsheet toolbar 覆盖）与 WI1 路由裁决；纳入 `flux-xlang-debug/src/xlang-debug.css`（共 8 文件）；明确探针 Node driver 偏差、临时文件路径、discovery 包集、不直接复用 WI12 helper、owner-doc sync 时序；列出既有 CSS 读取测试并强化 code-editor 的 vacuous 断言；ratchet 在 check 前收紧。
- dispatch review #review-20261219-m1-wi13-designer-editor-css-plan-2-9e5c4b17 to wi13-draft-reviewer
- 2026-12-19：iteration 2，共识 changes-required #review-20261219-m1-wi13-designer-editor-css-plan-2-9e5c4b17
  采纳：8-file 计数全文传播（Goals/Phase 1/2/3/4、payload、untagged 列表含 xlang 310）；唯一例外模型（默认整文件单 base 块；仅规则级例外并 allowlist 登记；整文件例外限 print/manifest）；统一补救分类表（含 important-winner-flip-approved/vendor-layer-import，禁止把 vendor/important 差异当普通 utility win）；mandatory important-bearing 与 vendor subjects；Phase 2 不跑 full suite，owner-doc sync 移到 Phase 3 定向验证；sourceHash 精确 recipe；ratchet 确定性 delta（285 rules/8 files → 1580/19）；xlang CodeMirror mount 纳入 vendor 探针；Decision 前置。
- dispatch review #review-20261219-m1-wi13-designer-editor-css-plan-3-4b7d2e68 to wi13-draft-reviewer
- 2026-12-19：iteration 3，共识 changes-required #review-20261219-m1-wi13-designer-editor-css-plan-3-4b7d2e68
  采纳：owner-doc sync 定为契约测试内独立 it，Phase 2 用 -t 排除、Phase 3 用精确 -t 运行；Phase 2 exit 不再要求 full suite；Goals 契约摘要改 exception-aware；Fix 项记录例外移出 base 块及顺序后果；vendor mount 与 xlang CodeMirror 面同步。
- dispatch review #review-20261219-m1-wi13-designer-editor-css-plan-4-8a2f5c19 to wi13-draft-reviewer
- 2026-12-19：iteration 4，共识 pass #review-20261219-m1-wi13-designer-editor-css-plan-4-8a2f5c19

## Verification

- payload 7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1 base=1b48c8b658b2fe720ffbf8d8a38cadfa4e536b31 paths=["docs/architecture/flow-designer/design.md","docs/architecture/report-designer/design.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi13-designer-editor-css.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi13-designer-editor-css-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flow-designer-renderers/src/designer-theme.css","packages/flux-print-renderers/src/print-designer.css","packages/flux-xlang-debug/src/xlang-debug.css","packages/page-designer-renderers/src/page-designer-tokens.css","packages/report-designer-renderers/src/report-field-panel.css","packages/spreadsheet-renderers/src/canvas-styles.css","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/designer-editor-css-layering-contract-helpers.ts","packages/ui/src/__tests__/designer-editor-css-layering-contract.test.ts","scripts/__tests__/styling-audit-rules.test.ts","scripts/audit/rules.mjs","scripts/baselines/duplicates-baseline.json","scripts/baselines/scanner-baselines.json","scripts/baselines/style-system-ratchet-baseline.json","tests/e2e/__snapshots__/visual/style-system-baseline/designer-flow.png","tests/e2e/__snapshots__/visual/style-system-baseline/designer-report.png","tests/e2e/__snapshots__/visual/style-system-baseline/spreadsheet.png"]
- pass plan-status wi13-exec-20261219-plan-status exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass typecheck wi13-exec-20261219-typecheck exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass build wi13-exec-20261219-build exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass lint wi13-exec-20261219-lint exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass test wi13-exec-20261219-test exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass style-ratchet wi13-exec-20261219-style-ratchet exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass baseline-compare wi13-exec-20261219-baseline-compare exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- pass check wi13-coord-20261219-check exit=0 payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1
- check 说明：duplicates baseline 572→574 以 pristine HEAD 证据登记（detached HEAD worktree 与 WI13 原始 CSS A/B 均为 574），非 WI13 引起；其余 check gates 全通过。

## Execution

- Executor: wi13-executor

## Closure

- dispatch audit #audit-20261219-m1-wi13-designer-editor-css-plan-1-7b3e6f28 to wi13-closure-auditor
- accepted #audit-20261219-m1-wi13-designer-editor-css-plan-1-7b3e6f28: independent closure audit accepted (25-path payload; 8 CSS token-equal with 15 registered rule-level exceptions matching the allowlist; important 6 declarations unchanged; probe sourceHashes recomputed and 1,111,595 values with 1,144 utility wins + 1,926 formatting + 0 unapproved; 3 approved visual tags with exact YIQ and sha; ratchet 1598/23/93/1862/2602/0/0; duplicates registration proven zero-WI13-clone via detached HEAD; scanner change clears 61 false positives and adds 0; full check exit 0) payload=7c54a8e811aec88f4e7d0634adc751063e4a1cda8def75513cf909f78b3044a1 ownership=whole-files

## Deferred But Adjudicated

- **无像素 tag 的设计器/编辑器面**（code editor 454、print designer 216、report field panel 99、page tokens 9、xlang debug 310 = 1,088 行）：分类 = computed-only 覆盖缺口；理由 = DOM gate 禁止新增 visual site 且这些面在 WI1 无 tag；本 WI 只以 computed probe 证明；successor = WI16。
- **页面补偿样式 41 条**（`flow-designer-nodes.css` 21、`styles-theme-utilities.css` 6、`styles.css` 14）：分类 = page skin / app shell 补丁；理由 = 本计划 Non-Goals 不做页面迁移；successor = WI14/WI15（`flow-designer-nodes.css` 经 WI1 路由与 Non-Goals 裁决归 WI15）。
- **15 条 keep-unlayered-registered 例外规则**（vendor unlayered 12 条、important 反转 4 条，重叠 1 条）：分类 = 保留迁移前 winner；理由 = 不改 TSX 且无视觉变化批准；successor = WI16/WI17（vendor 分层或 important 债务清理时再议）。
