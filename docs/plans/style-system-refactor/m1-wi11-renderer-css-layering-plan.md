---
status: active
mission: style-system-refactor
work-item: M1-WI11
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI11 基础控件、数据与内容渲染器样式归一

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI11；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5
> Related: WI3 层契约、WI4 token 单源、WI5 控件 token、WI7–WI10（`55fb901b2`/`61828dbc5`/`4c830dae0`/`c1ba352b4`）

## Current Baseline

- WI3 契约：renderer/designer 的 shipped defaults 放 `@layer base`，共享 UI 组件默认皮肤放 `@layer components`（carrier `packages/ui/src/styles/components.css`），页面/host skin 放 `@layer skin`，节点显式 utility 最高。
- 当前 WI11 范围 CSS 的层状态（实测）：
  - 已分层：`packages/flux-renderers-basic/src/styles.css`（`@layer base`，82 行）。
  - **未分层**：`packages/flux-renderers-form/src/styles.css`（187）、`packages/flux-renderers-content/src/styles.css`（56）、`packages/flux-renderers-content/src/diff-view/diff-view.css`（894）、`packages/flux-renderers-layout/src/styles.css`（359）、`packages/flux-renderers-form-advanced/src/styles.css`（140）、`packages/ui/src/styles/table.css`（152）、`packages/ui/src/styles/mobile.css`（117）。
  - **排除/已确认**：`packages/flux-renderers-mobile/src/styles.css` 属 WI12（roadmap mobile renderers；WI1 matrix 同）；`packages/flux-renderers-data` 无私有 CSS（checked, none）；`packages/flux-renderers-basic/src/styles.css` 已为 `@layer base`（仅记录，不改）。共 7 个迁移文件、243 条顶层 unlayered 规则、74 个声明 custom properties、97 个消费关系（ratchet collector 实测；mobile renderer 排除后）。
  - 未分层意味着这些默认规则**压过所有 layered utility**（含 schema 节点显式 className 与 Tailwind utilities），正是“页面必须打补丁才能工作”的来源；WI3 已登记 unlayered 为待迁移债务（WI2 ratchet `unlayeredCssRules` 当前 2464）。
- WI2 ratchet 当前 `2464/46/93/1862/2602/0/0`；本 WI 的等值包裹只会使 `unlayeredCssRules`/`unlayeredCssFiles` 显著下降（243 条 → 约 2221 规则；46 → 约 39 文件），其余指标不会因而下降（`!important` 若保留则计数不变），必须按规程收紧 baseline 并记录准确 note；任何指标不得增长。
- WI3 `cascade-layer-contract.test.ts` 目前精确列出 live `@layer` blocks（10 个）；本 WI 新增多个 `@layer base`/`components` 块后必须更新该精确列表与 owner 断言（不弱化 owner 规则）。
- 视觉基线：basic/form/content/layout/table 等覆盖多个 tag（`form-default`、`complex-standard-crud`、`mobile-pda`、`data-table`、`content-card`、`scheduling-*` 等）。迁移后调用方 utility 将首次真正覆盖这些默认值 → 像素差异可能出现；预授权“逐 tag 经 coordinator 批准受控重基线（仅已批准提升）”，阈值不改，回退必须修。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。

## Goals

- 将上述 **7** 个 CSS 文件的 shipped defaults 迁入正确的 `@layer`（mobile renderer 属 WI12）：
  - renderer 私有默认（form/content/layout/form-advanced/diff-view）→ `@layer base`（package-owned shipped defaults；mobile renderer 归 WI12）。
  - 共享 UI 基件默认（`packages/ui/src/styles/table.css`、`mobile.css`）→ `@layer components`（`packages/ui/src/styles/**` owner 允许）。优先级理由：components 高于 renderer 的 `@layer base`，使共享 UI 基件默认能覆盖 renderer 默认、同时仍低于 utilities；`mobile.css` 是 helper/global-token CSS，归 components 而非 base 以保持该优先级并与其 UI 使用面一致。
  - 不改变任何 selector、声明值、声明顺序或文件拆分；仅包裹 `@layer <name> { … }`（必要时按现有块边界整体包裹，保持相对顺序）。
- 使默认值可被覆盖：迁移后 schema/节点级 utility 与页面 skin 能按层胜出。对每处原先依赖“unlayered 压过 utility”的规则做 computed 对比，并按**补救分类**处置（不得声称 specificity 可跨层取胜）：（声明顺序唯一例外为 Phase 2 记录的 `@import` 前置调整。）
  - `accept-utility-win`：utility 胜出是 WI3 契约的预期结果，保留并记录 computed 差异；
  - `renderer-tsx-change`：必须改 renderer TSX 才能保持语义，需在计划中显式声明范围并由审计批准；
  - `keep-unlayered-registered`：确需覆盖 utility 的规则保留 unlayered 并登记为明确例外（owner/理由/计数，ratchet 允许该项不下降）；
  - `page-skin`：仅 apps 可写 `@layer skin`，交 WI14/WI15 记录。
    任何差异不得用重基线掩盖；若视觉变化，按 roadmap 三类分类并经批准。
- “无页面级补丁才能工作”的规则：本 WI **只做 inventory 与交接**，不删除页面 CSS（页面/host skin 属 WI14/WI15，且删除需 patch-on/off 证据）。inventory 页面 CSS 中补偿这些 unlayered 默认的补丁（至少 53 条直接 `data-slot` 覆盖，分布于 deepseek/sundial/linear/replication/airtable/notion/antdpro 等），逐条记录 file/selector/补偿对象/建议处置，写入审计并交 WI14/WI15。
- 测试：更新 WI3 live layer 精确列表与 owner/important 断言；新增/更新 `renderer-css-layering-contract.test.ts`（或扩展 cascade contract）：断言 7 文件全部处于批准层、无未登记 unlayered 顶层规则（与 Phase 2 exit 同的 exception-aware 措辞）、`!important` 不增（例外见登记）、UI table/mobile 在 components、renderer 在 base；页面 skin 文件仍只在 skin（如存在）；负例（unlayered 规则、越权层、重复 layer 语句）被检出。full `pnpm test` 绿。
- 真实浏览器 computed probe（Phase 1 首任务 before、最终源码 after）零未批准差异；视觉 compare 两 spec，逐 tag 分类经批准后重基线（仅已批准提升）；DOM gate 不增。
- Ratchet 收紧（预计 unlayeredCssRules/Files 大降），baseline note 与审计/日志一致；owner docs `styling-system.md` WI11 节、`renderer-markers-and-selectors.md`（如需）、审计 `wi11-renderer-css-layering.md`、daily log；roadmap 仅 coordinator closure 后 tick。

## Non-Goals

- 不迁移 WI12 领域 renderer（AI、**mobile renderer**、scheduling/industrial/map/graph/pivot/dashboard）与 WI13 designer/editor CSS；不做 WI14/WI15 页面/壳层迁移（页面补丁只 inventory/交接，不删除）。
- 不改变 selector/值/视觉意图；不新增/复制 token 标尺；不改 token 值/`@theme`/preset/portal scope/components carrier 的 WI7–WI10 规则。
- 不新增依赖/lockfile/`@plugin`/`!important`/unlayered 默认/额外 layer 序语句；不删除公共导出；不改 WI1 阈值；不声称全 e2e full-green。
- 不把 `_tmp`/探针/日志纳入交付；不触碰并发文件。

## Test Strategy

- Tier: **Must automate**（层所有权是仓库级契约；需源契约 + 层解析 + computed/visual 证据）。

## Task Route

- Type: `architecture change`（renderer/UI 默认 CSS 分层迁移 + 契约测试 + owner docs；视觉意图等价，允许逐 tag 批准的受控重基线）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/renderer-runtime.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi11-renderer-css-layering.md`
- Related: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`、`wi10-field-typography-migration.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 `pnpm --filter @nop-chaos/ui build` + playground build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual write|compare]`；调用前确认 `packages/flux-test-server/dist` 按 HEAD 重建；阈值/节拍不改。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts`，不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 探针、inventory 与页面补丁清单

Targets: `_tmp/wi11-computed-probe.flux-spec.ts`（临时）、`apps/playground/src/wi11-probe-mount.tsx` + 临时路由注册文件（交付前删除）、`_tmp/wi11-inventory.md`（审计草稿）

- [x] Add（迁移前）：临时 mount + route，建立**闭合规则→subject 矩阵**（不得写“主要规则”）：对 7 个 CSS 文件的每条顶层规则至少一个 subject（243 条规则 → subject 表），并额外覆盖文件声明的 74 个 custom properties 与 97 个消费关系的显式查询清单；状态/视图矩阵：default/sm/xs、horizontal/vertical、dark、density 各档、mobile/desktop 视口（含 ≤640px 与 1440px）、focus-visible、disabled、invalid、open/closed、`::before`/`::after`/`::marker` 伪元素。**必须包含 utility 与默认规则竞争的 subject**（例如 diff-view `.nop-diff-three-col-pane.border-r` 与 `border-r` utility 在 ≤640px 的竞争、media 内 `!important` 规则）。页面补丁适用页至少覆盖 airtable record modal、mobile-pda 以及 inventory 中补丁最集中的代表页（deepseek 或 sundial 之一）；DPR 2/3 与 `prefers-color-scheme` 分支**不在探针覆盖**（runner `deviceScaleFactor` 固定 1、spec API 无 setEmulatedMedia/CDP escape）；改为静态归一化 diff 证明：对无补救改动的文件移除新增 `@layer` 包裹后与迁移前逐字节相同；`content/styles.css` 需先归一化记录的 `@import` 前置调整；若某规则采用 `keep-unlayered-registered`/`page-skin`，证明范围限定为 DPR/prefers-color-scheme 分支本身。审计标记 “not probe-covered, structurally unchanged”；本 WI 不删除页面补丁，故无需 patch-off 证据，但矩阵记录补丁生效状态以便 WI14/WI15。`_tmp/wi11-computed-probe.flux-spec.ts` 捕获 `_tmp/wi11-computed-before.json`：完整 enumerable `getComputedStyle` + 显式 custom-property 查询清单，显式 allowlist（写入 spec 注释/审计，无“等”），`(label,section,key,property)` 稳定排序，runId/hash/sourceHash。状态用真实交互，evaluate 仅读取并记录理由。
- [x] Add inventory（`_tmp/wi11-inventory.md`，最终并入审计）：对 7 个文件列出 unlayered 顶层规则数、selector 类型、是否含 `!important`、是否依赖 unlayered 优先级的证据（在有/无层下的 computed 对比）、目标层；对页面 CSS（`apps/playground/src/**/*.css`）搜索补偿这些默认的补丁规则，逐条记录 file/selector/补偿对象/可否删除证据。
- [x] Proof: before JSON 与 inventory 存在并记录 runId；未做任何迁移。

Exit Criteria:

- [x] before 探针先于迁移；7 文件与页面补丁 inventory 完整；无 tracked 改动（除本计划）。

## Phase 2 — 7 个 CSS 文件分层迁移

Targets: `packages/flux-renderers-{form,content,layout,form-advanced}/src/**/*.css`（含 content diff-view）、`packages/ui/src/styles/{table,mobile}.css`、`packages/ui/src/__tests__/cascade-layer-contract.test.ts`(+helper)

- [x] Fix: 每文件**一个** `@layer <name> { … }` 块包裹（不新增重复块；WI3 live-block 精确列表在同一 Phase 更新，避免跨 Phase 预期红窗）：renderer 默认 → `@layer base { … }`；UI table/mobile → `@layer components { … }`。仅增加 `@layer` 包裹，不改 selector/值/声明顺序/注释语义（唯一例外：Phase 2 记录的 `@import` 前置调整）；每文件顶部登记 `/* M1-WI11: shipped defaults live in @layer <name> (WI3 contract). */`。
  - `packages/flux-renderers-content/src/styles.css` 末尾有 `@import './diff-view/diff-view.css';`：`@import` 不能嵌套在 `@layer` 块内。明确方案：把该 `@import` 移到文件最顶部（在任何规则/包裹之前），其余规则整体包裹；或把 import 移到入口（若移到入口，入口文件必须加入 payload）。记录该顺序调整，并在 built output 断言 diff-view 规则仍存在（dist/bundle 的既有脆弱性一并登记：`flux-renderers-content/dist/styles.css` 保留 import、diff-view.css 未复制到 dist、`flux-bundle/dist/style.css` 无 diff-view 规则）。
- [x] Inventory: in-scope `!important` 唯一出现为 `packages/flux-renderers-content/src/diff-view/diff-view.css:630`（`grid-template-columns: 1fr !important`，≤640px media；已在 WI3 historical allowlist）。处置：默认保留于 `@layer base`（important 在 base 的级联位置会变），以 computed 在 ≤640px 证明外观不变；若可安全删除则删除并收紧 allowlist。测试基线同时定义两项且只减不增：(a) WI2 全仓 `importantDeclarations` 计数（迁移前 93）；(b) WI3 per-file allowlist 身份与文件数（迁移前 10）。
- [x] Fix: 对 inventory 中“依赖 unlayered 才正确”的规则，按 Goals 的补救分类逐条处置（`accept-utility-win` / `renderer-tsx-change` / `keep-unlayered-registered` / `page-skin`）；不得以“调整 specificity”跨层取胜，不得新增 `!important`。
- [x] Proof: `pnpm build` exit0；解析 built CSS first-occurrence layer order canonical；`@layer` owner 扫描无违规；`node scripts/check-style-system-ratchet.mjs --json` 记录 unlayered 下降值（预期显著）；无 `!important` 增长。

Exit Criteria:

- [x] 7 文件全部处于批准层；无**未登记**的 unlayered 顶层规则（`keep-unlayered-registered` 例外必须在审计与契约 allowlist 中带 owner/理由/计数）；`renderer-tsx-change` 必须已在计划声明 TSX 路径并获批；layer ownership 契约更新后通过；ratchet 无增长。

## Phase 3 — 契约测试、WI3 列表更新与既有测试等义更新

Targets: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`(+helper)、新增或扩展 renderer layering contract、受影响 renderer/UI 测试

- [x] Fix: `cascade-layer-contract.test.ts` 的 live `@layer` block 精确列表更新为迁移后的 owner 集合（owner 谓词不弱化；仍拒绝越权/未知/重复多名单语句）；`!important` allowlist 不增（若迁移后某文件 important 计数下降则收紧）。
- [x] Add: `renderer-css-layering-contract.test.ts`（或并入 cascade contract）：断言 7 文件处于批准层、无未登记顶层 unlayered 规则（allowlist 精确）、无 `@layer a,b;` 多名单语句、UI table/mobile 在 components、renderer 在 base、diff-view 在 base；负例（unlayered fixture、越权 layer fixture、重复语句）被检出；owner-doc sync（styling-system WI11 节、audit 存在）。
- [x] Fix: full `pnpm test` 暴露的既有测试（renderer DOM/marker、table/mobile、layout、diff-view、form 等 class/style 断言）逐个等义更新（不删除覆盖；若断言依赖旧 unlayered 优先级，改断言新层语义 + computed/规则契约）。
- [x] Proof: `pnpm test` full exit0（记录计数与已知 flake 复跑）；契约负例有效。

Exit Criteria:

- [x] 层契约精确、负例完整；既有测试等义通过；full suite green。

## Phase 4 — 最终源码 computed/视觉与页面补丁处置

Targets: `_tmp/wi11-computed-probe.flux-spec.ts`、目标 visual specs

- [x] Proof computed：最终源码 fresh build/server 运行 after → `_tmp/wi11-computed-after.json`；与 before 稳定排序逐属性对比：零未批准差异（记录 compared/diff；任何差异先修代码；经批准项逐条记录 key/property/before/after/来源）。
- [x] Handoff: 页面补丁 inventory（file/selector/补偿对象/建议）写入审计并交 WI14/WI15；本 WI 不删除页面规则。
- [x] Proof 视觉：fresh server compare `tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`；差异逐 tag 分类为 roadmap 三类，仅“已批准提升”经 coordinator 批准后重基线（旧/新 sha 写审计与 e2e ledger；回退必须修代码）；最终 compare exit0，阈值未改，证据来自最终源码。
- [x] Proof DOM gate：如改 e2e specs，gate exit0 且 baseline 未增。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；视觉分类/重基线完整；页面补丁 inventory 完整且 owner（WI14/WI15）明确。
- [x] 无未登记 in-scope 剩余项。

## Phase 5 — Owner docs、审计、日志与最终仓库验证

Targets: `docs/architecture/styling-system.md`、`docs/architecture/renderer-runtime.md`（如需）、`docs/audits/style-system-refactor/wi11-renderer-css-layering.md`、`docs/logs/2026-12-19.md`（执行日期；若当日文件不存在则创建）、`docs/testing/e2e-baseline-ledger.md`（如重基线）、`scripts/baselines/style-system-ratchet-baseline.json`（当收紧）

- [x] Add/Fix docs：`styling-system.md` 新 “Renderer CSS Layering Normalization (M1-WI11)” 节（7 文件→层映射、页面补丁处置、可覆盖性契约、WI12/WI14/WI15 交接、验证）；审计 `wi11-renderer-css-layering.md`（inventory、before/after unlayered 指标、测试/契约更新、computed before/after runId、视觉分类表/旧新 sha、页面补丁表、full verify、残余/handoff）；daily log 顶部 WI11；如重基线更新 e2e ledger。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs --update-baselines --note "2026-12-19 WI11: ..."`（仅当指标下降）→ baseline；`--json` 与 baseline/审计/日志三处一致；note 必须按实际结果准确说明（若 diff-view `!important` 被移除，则 importantDeclarations 93→92、allowlist 10→9 也要写入）：值保持不变的包裹只会降低 `unlayeredCssRules`（243 条 → 约 2221）与 `unlayeredCssFiles`（46 → 约 39），其余指标不会因本迁移下降；不得含“视觉未改”等与事实不符的 note。
- [x] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check` 全部 exit0（新 hit 就地修复；仅并发外因则记录真实 exit）。
- [x] Checked-none: duplicates、scanner、knip、focus ledger 在本迁移中无 marker/DOM 属性变化，预期不受影响；最终以 `pnpm check` 对应 gate 结果为准（若变化记录原因）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi11-renderer-css-layering-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、7 CSS 文件、契约 tests/helpers、受影响测试、owner/audit/log、e2e ledger/PNG（如重基线）、ratchet baseline、roadmap pre-tick；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀 coordinator snapshot 后写入）。
- [x] Phase 1–5 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；Deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI11（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi11-renderer-css-layering-plan-1-8f2c4d19 to wi11-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261218-m1-wi11-renderer-css-layering-plan-1-8f2c4d19
  采纳：范围收敛为 7 文件（mobile renderer 归 WI12，data checked-none，basic 已分层仅记录）；补继承 successor（Combobox、renderer 字段排版/node-error、UI Label/Field、table anatomy）到 Deferred；content styles.css 的 `@import diff-view` 移到顶部并断言 built output 仍含 diff-view 规则、登记 dist/bundle 脆弱性；探针改为闭合规则→subject 矩阵（269 规则、82 custom props/128 消费、状态/视图/伪元素/utility 竞争 subject、两个复刻页）；`!important`（diff-view:630）逐条处置并定义测试基线；删除“specificity 跨层取胜”表述，改补救分类（accept-utility-win/renderer-tsx-change/keep-unlayered-registered/page-skin）；页面补丁只 inventory/交接 WI14/WI15，不删除；日期改 2026-12-19；ratchet note 仅 unlayered 指标下降；Phase 5 补 plan-status proof；每文件单一 @layer 块。
- dispatch review #review-20261218-m1-wi11-renderer-css-layering-plan-2-5a7e2c84 to wi11-draft-reviewer
- 2026-12-19：iteration 2，共识 changes-required #review-20261218-m1-wi11-renderer-css-layering-plan-2-5a7e2c84
  采纳：清除全部 8-file/mobile 残留（目标列表、Phase 2 标题/Targets、计数改为 mobile 排除后的 243 规则/74 declared/97 consumed；ratchet 投影 243→约 2221、46→39）；Phase 4 不再删除页面 CSS，仅 inventory/交接；exit/契约改为 exception-aware（keep-unlayered-registered 需 allowlist+审计；renderer-tsx-change 需声明 TSX 路径并获批）；diff-view:630 `!important` 显式 inventory/处置与测试基线（WI2 93 计数 + WI3 10 文件 allowlist）；ratchet note 只声明 unlayered 指标变化。
- dispatch review #review-20261218-m1-wi11-renderer-css-layering-plan-3-4b7c9e21 to wi11-draft-reviewer
- 2026-12-19：iteration 3，共识 changes-required #review-20261218-m1-wi11-renderer-css-layering-plan-3-4b7c9e21
  采纳：DPR 2/3 与 prefers-color-scheme 分支不再要求探针（runner deviceScaleFactor 固定 1、无 setEmulatedMedia/CDP escape），改为静态归一化 diff（去 @layer 包裹后与迁移前逐字节相同）并标记 not probe-covered；清除剩余 8-file/mobile 残留；Phase 2 Targets 增加 cascade-layer-contract test/helper；@import 到入口时入口文件入 payload；Goals 增补声明顺序例外交叉引用；`!important` 基线同时锁定 WI2 计数与 WI3 allowlist。
- dispatch review #review-20261218-m1-wi11-renderer-css-layering-plan-4-9f6d2b58 to wi11-draft-reviewer
- 2026-12-19：iteration 4，共识 pass #review-20261218-m1-wi11-renderer-css-layering-plan-4-9f6d2b58

## Verification

- payload a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54 base=bfb427219ee83281414900a305fd982f3832ef6d paths=["docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi11-renderer-css-layering.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi11-renderer-css-layering-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flux-renderers-content/src/diff-view/diff-view.css","packages/flux-renderers-content/src/styles.css","packages/flux-renderers-form-advanced/src/styles.css","packages/flux-renderers-form/src/styles.css","packages/flux-renderers-layout/src/styles.css","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/renderer-css-layering-contract.test.ts","packages/ui/src/styles/mobile.css","packages/ui/src/styles/table.css","scripts/baselines/style-system-ratchet-baseline.json","tests/e2e/__snapshots__/visual/airtable-replica-visual/case01-grid-initial.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case02-group-density.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-antdpro.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-linear.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-notion.png"]
- pass plan-status wi11-coord-20261219-plan-status exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass typecheck wi11-coord-20261219-typecheck exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass build wi11-coord-20261219-build exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass lint wi11-coord-20261219-lint exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass test wi11-coord-20261219-test exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass check wi11-coord-20261219-check exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass style-ratchet wi11-coord-20261219-style-ratchet exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- pass baseline-compare wi11-coord-20261219-baseline-compare exit=0 payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54
- 运行证据：`pnpm test` 全量 exit0（TW11 gate log）；`pnpm check` exit0；`pnpm typecheck`/`build`/`lint` exit0（49/49 cached tasks）；`node scripts/check-style-system-ratchet.mjs` exit0，`2221/39/93/1862/2602/0/0`（baseline 已按 WI11 note 收紧）；DOM gate baseline 未增。
- 视觉 compare（6 张已分类 PNG 重基线后）：style run `2026-12-18T18-41-41-340Z-style-system-baseline` exit0；airtable run `2026-12-18T18-46-08-875Z-airtable-replica-visual` exit0；阈值未改。
- Computed probe：before `_tmp/wi11-computed-before.json` / after `_tmp/wi11-computed-after2.json`，2,058,399 属性；default 变体 36 条差异均已解释（24 条 diff-view `.border-r` utility 选择器预期胜出、12 条 wizard-status 绝对定位探针耦合伪差），utility 变体差异为设计目的；探针 JSON 未内嵌 runId/sourceHash 的局限已在审计记录。

## Execution

- Executor: wi11-executor
- 执行说明：executor首次运行因配额错误中断；coordinator 续跑完成迁移、探针、测试与文档。按 active 计划 Phase 1–5 执行；未改 Draft Review Record/Closure，未 tick roadmap（coordinator closure 后），未触碰并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`。
- 实际实现：7 文件`@layer` 包裹（selector/值/顺序保持；最终缩进由 prettier 统一）（renderer→base、UI table/mobile→components；content `@import` 前置）；探针矩阵 243 规则/74 declared/97 consumed 由 executor 生成，before/after 各 614 subjects × 3 阶段；临时 mount/route/subjects 已删除，ingest server 仅 `_tmp`。
- 视觉裁决：style 3 tag（antdpro/linear/notion）与 airtable case01/case02 为“已批准提升”（层契约使调用方 utility 生效；A/B 实验证实 table.css 分层是 case01 差异来源）；case05 为 4,330 像素、最大通道差 6 的 AA 级差异 → “等价”。6 张 PNG 受控重基线，阈值未改。
- record-note 评估：无需 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（层优先级已在 WI3/WI7 owner doc 覆盖）。

## Closure

- dispatch audit #audit-20261219-m1-wi11-renderer-css-layering-plan-1-5c9e4a17 to wi11-closure-auditor
- rejected #audit-20261219-m1-wi11-renderer-css-layering-plan-1-5c9e4a17: missing page-patch inventory, no e2e ledger/sha, wrong rebaseline count (5 vs 6), incomplete visual adjudication, inaccurate byte-preserved claim, missing built-output diff-view evidence.
- dispatch audit #audit-20261219-m1-wi11-renderer-css-layering-plan-2-8d1f5b37 to wi11-closure-auditor
- rejected #audit-20261219-m1-wi11-renderer-css-layering-plan-2-8d1f5b37: remaining stale claims in delivered docs, count inconsistencies, inventory line-number errors/missing disposition, audit not prettier-formatted, duplicate §7 heading.
- dispatch audit #audit-20261219-m1-wi11-renderer-css-layering-plan-3-1a7c4e95 to wi11-closure-auditor
- rejected #audit-20261219-m1-wi11-renderer-css-layering-plan-3-1a7c4e95: §8 inventory prose count 91 vs 113 rows, promised selector column missing.
- dispatch audit #audit-20261219-m1-wi11-renderer-css-layering-plan-4-3f9d2a61 to wi11-closure-auditor
- accepted #audit-20261219-m1-wi11-renderer-css-layering-plan-4-3f9d2a61: independent closure audit accepted on fourth audit (22-path payload, 29/29 boxes, 8 bound pass lines, 7 layered CSS files verified byte-equivalent modulo whitespace/documented import, WI3+layering contracts 18/18, ratchet 2221/39/93/1862/2602/0/0, probe 2,058,399 comparisons with adjudicated default-variant diffs, 6 PNGs with sha256 recorded in audit and e2e ledger, inventory 113 rows consistent) payload=a0b0e45d0386e1c40096d4168cd596299738ba9fc5a4ef2ce0ebaa3715dfea54 ownership=whole-files

## Deferred But Adjudicated

### Combobox floating layer (WI9 successor)

- Classification: `deferred migration debt`
- Why Not Blocking Closure: WI9 explicitly deferred Combobox (16-part composite; its carrier is effectively WI7 InputGroup) to WI11; WI11's scope is renderer/UI CSS layering, so it remains un-migrated and is not silently claimed.
- Successor Required: yes — WI14 page migration or a later UI control pass, as recorded in the WI9 audit.

### Renderer-private field typography and `.nop-node-error` residuals

- Classification: `deferred migration debt`
- Why Not Blocking Closure: WI10 inventoried these values (0.875rem errors, label weights, node-error typography) as not matching the WI5 token family; changing them would alter visuals. They stay unchanged and registered.
- Successor Required: yes — WI17 vocabulary closure or a dedicated field-typography redesign.

### UI `Label`/`Field` typography adoption

- Classification: `deferred migration debt`
- Why Not Blocking Closure: separate UI label system recorded by WI8/WI10; no token family covers it without a design change.
- Successor Required: yes — later UI field migration (WI17).

### Table anatomy tokens adoption

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI5 listed table tokens as existing anatomy (`--table-*`), and WI11 moves `table.css` into `components` without changing token semantics; deeper table token consolidation belongs to WI12/WI16 visual acceptance.
- Successor Required: yes if adopted later.
