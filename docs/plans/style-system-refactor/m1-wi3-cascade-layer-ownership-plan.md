---
status: active
mission: style-system-refactor
work-item: M1-WI3
verify: [plan-status, typecheck, build, lint, test, check, baseline-compare]
---

# M1-WI3 级联层与样式所有权契约

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI3；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §6 P0
> Related: `docs/plans/style-system-refactor/m1-wi1-style-surface-baseline-plan.md`（commit `837fac3df`）、`docs/plans/style-system-refactor/m1-wi2-style-regression-ratchet-plan.md`（commit `322b8a251`）

## Current Baseline

- WI1（837fac3df）已固定 33+3 像素基线与样式面清单；WI2（322b8a251）已落地 style-system ratchet（当前基线 `unlayeredCssRules=2468 / unlayeredCssFiles=46 / importantDeclarations=93 / arbitraryUtilityTokens=2375 / literalColorTokens=2602 / duplicateGlobalTokenNames=43 / duplicateGlobalTokenExtraDefinitions=44`）。
- 当前没有 `skin` 级联层：Tailwind v4 自带的 layer order 声明是 `theme, base, components, utilities`，同时生成器会 emit Tailwind 内部 fallback 层 `@layer properties`（现有构建产物中 properties 位于最前、早于 theme；当前 Chrome 因 `@supports` 不触发看不到其影响，但不支持 `@property` 的浏览器里 properties 顺序不能被打乱）。`apps/playground/src/main.tsx` 在 CSS imports 之前还 import 了携带 CSS 的 `App`（`calendar-print.css` 等），因此 canonical order 必须作为 main.tsx 的第一条 import（先于 App/React/UI/CSS）；`packages/flux-bundle/src/style.css` 当前无 layer order 声明。
- `@layer` 现状（WI1 清单/WI2 扫描）：`@layer base` 出现在 `packages/ui/src/styles/base.css`、`packages/flux-react/src/default-spacing.css`、`packages/flux-renderers-basic/src/styles.css`、`packages/flux-renderers-graph/src/styles.css`、`apps/playground/src/styles-theme-utilities.css`；`@layer utilities` 出现在 `apps/playground/src/styles-theme-utilities.css` 与 `apps/playground/src/flow-designer-nodes.css`；没有任何手写 `@layer components` / `@layer skin` 块。
- `!important` 现状 93 处分布在 10 个 CSS 文件：可批准的 `@media (prefers-reduced-motion: reduce)`（`packages/ui/src/styles/base.css` 4 处）与 `@media print`（`packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css` 14 处）；其余 8 个文件为登记的历史债务（sundial-replica 41、replication 17、styles.css 7、designer-theme 4、styles-theme-utilities 2、canvas-styles 2、airtable-replica 1、diff-view 1）。
- 组件默认皮肤（Button/Input/Select/Tabs/Card/Dialog 等）目前仍以 TSX `cva()`/Tailwind utility class 表为主要载体（如 `packages/ui/src/components/ui/button.tsx`），属于后续 WI7–WI9 的迁移源；WI3 只固定承载契约与基础设施，不改组件 class 表、不迁移现有 unlayered 规则（避免未批准视觉变化）。
- `.husky/pre-commit`（lint-staged：`*.{json,md,css}` Prettier、`*.{ts,tsx}` eslint --fix）：改动的 md/json/css 与 ts 在 coordinator snapshot 前必须已格式化，避免 WI1 记录的 hook 改写 payload 事件。

## Goals

- 建立单一事实源的级联层级：`@layer properties, theme, base, components, skin, utilities;`，按序生效且先于任何分层规则与 Tailwind 导入声明；`properties` 是 Tailwind v4 内部 fallback 层（无源码作者规则），必须位于最前以保持现有构建产物的有效顺序。
- 定义并落地各层职责/所有权/禁止项，以及“组件默认皮肤由 `@layer components` 承载（canonical carrier `packages/ui/src/styles/components.css`，由 `packages/ui/src/styles/index.css` 引入）、页面/宿主 skin 只进入 `@layer skin`（apps/host 侧）、节点级 utility 最高、unlayered 仅为待迁移历史债务”的契约。
- 固定覆盖优先级与 `!important` 规则：禁止用 `!important` 解决层间覆盖竞争；只有 reduced-motion 无障碍 reset 与 print 媒体允许（及登记历史债务只减不增）；`@layer components`/`@layer skin` 内禁止 `!important`；`!important` 文件级 allowlist 之外的新文件一律失败，allowlist 文件内新增位置由 WI2 全局计数 ratchet 约束（不重复计数）。
- 落地可执行契约测试（静态 CSS 扫描 + fixture 断言 + 层序/入口导入顺序/owner 谓词/`!important` 政策），并让后续 WI 有明确迁移路径（不改当前生产视觉；WI1 像素基线必须仍通过）。
- 更新 owner docs（styling-system、renderer-markers-and-selectors）、WI3 审计快照与 daily log；WI2 ratchet 指标不增。

## Non-Goals

- 不迁移任何 UI 组件的默认皮肤/cva class 表（WI7–WI9）；不迁移 unlayered 规则到 layer（WI10–WI15）；不移除既有历史 `!important`。
- 不改 token 值/token 来源/圆角映射（WI4）；不新增控件尺寸/排版 token（WI5）；不做 portal scope（WI6）。
- 不改 Tailwind 默认主题变量；不改页面 schema；不新增 React 控件/页面专用样式。
- 不修改 WI1 视觉基线 PNG（除非发现未解释回退，届时阻止合并并修复），不修改 WI2 baseline/ratchet 规则，不删除或放宽现有测试。
- 不处理外部宿主自己的样式表（只定义并记录宿主必须遵守的导入顺序与层级契约）。

## Task Route

- Type: `architecture change`（CSS 级联层基础设施 + 契约测试 + owner docs；不迁移组件视觉）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`
- Skill Selection Basis: `Skill: none`（无匹配 skill；复用仓库既有 source-contract vitest 形态）。

## Infrastructure And Config Prereqs

- 当前工作树为共享 worktree：`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`.zcode/` 等并发/预存改动不纳入交付；交付路径使用显式白名单（见 Phase 4）。
- `pnpm install --lockfile-only --offline`（或等价离线 lockfile 更新）用于 `packages/flux-bundle/package.json` 新增 workspace devDependency 后的 `pnpm-lock.yaml` 同步；不得引入网络依赖。
- 视觉验证：dev server 需在 `http://127.0.0.1:4175` 可达（本工作树现有）；若缺失按 `docs/references/e2e-test-diagnostic-guide.md` 启动。runner 入口为仓库根 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`。
- 交付前格式化：changed md/json/css 用 `pnpm exec prettier --write`，changed ts/tsx 用 `pnpm exec eslint --fix`；coordinator 写完 receipt 后再 `prettier --check` 相关文档。不得绕过 pre-commit hook。

## Phase 1 — 级联层单一事实源与承载点基础设施

Targets: `packages/theme-tokens/src/layers.css`、`packages/theme-tokens/package.json`、`vite.workspace-alias.ts`、`apps/playground/src/main.tsx`、`packages/flux-bundle/src/style.css`、`packages/flux-bundle/package.json`、`pnpm-lock.yaml`、`packages/ui/src/styles/components.css`、`packages/ui/src/styles/index.css`

- [x] Add: 新建 `packages/theme-tokens/src/layers.css`，内容为唯一 canonical 层序声明 `@layer properties, theme, base, components, skin, utilities;`（允许注释说明；不得包含 token/规则/其他层序列表）。该文件是 layer order 的唯一 authored 来源；`properties` 必须保留在最前以匹配 Tailwind v4 生成器产物中既有 properties→theme→base→components→utilities 的有效顺序（`node_modules/tailwindcss/index.css` 声明自身缺少 properties，但生成器 emit `@layer properties{` fallback；缺失 properties 会把它移到 utilities 之后并在无 `@property` 浏览器破坏 utilities）。
- [x] Add: `packages/theme-tokens/package.json` 增加 `"./layers.css": { "default": "./dist/layers.css" }` export；build script 的 `copy-build-assets.mjs` 同时复制 `src/layers.css` → `dist/layers.css`（保留原 `src/styles.css` → `dist/styles.css`）。
- [x] Add: `vite.workspace-alias.ts` 增加 `'@nop-chaos/theme-tokens/layers.css'` → `packages/theme-tokens/src/layers.css` alias（放在 `@nop-chaos/theme-tokens/styles.css` 附近）。
- [x] Fix: `apps/playground/src/main.tsx` 将 `import '@nop-chaos/theme-tokens/layers.css';` 作为**整文件第一条 import**（在最顶部、位于 React/ReactDOM/`import { App }`/`@nop-chaos/ui/styles.css`/`./styles.css` 之前；`App` 的传递 CSS 在现有构建产物中最先出现 calendar-print，必须让 layers.css 先于任何可能携带 CSS 的模块被解析；其余既有 import 顺序保持）。
- [x] Fix: `packages/flux-bundle/src/style.css` 第一条非注释语句改为 `@import '@nop-chaos/theme-tokens/layers.css';`，其余 imports 保持原顺序；`packages/flux-bundle/package.json` devDependencies 增加 `"@nop-chaos/theme-tokens": "workspace:*"`（build-time only，不进入运行时 peer）；运行 `pnpm install --lockfile-only --offline` 更新 `pnpm-lock.yaml`（如 CLI 不支持则等价离线更新，不得手工漏项）。共享 `knip.json` 含无关并发 `flux-guide` hunk，不纳入交付也不修改；实际 `knip` 报告（根与 `--workspace packages/flux-bundle`）未把 `@nop-chaos/theme-tokens` 记为 unused，因此无需 ignoreDependencies 或 knip baseline 条目（曾试登记的 `scripts/baselines/knip-baseline.json` 行经复核移除，基线保持原样）。
- [x] Add: 新建 `packages/ui/src/styles/components.css` 作为组件默认皮肤的 canonical carrier：包含 `@layer components { /* M1-WI3 carrier; WI7-WI9 migrate component default skins here */ }`（可空块/仅注释，不得含会改变现状视觉的规则）；`packages/ui/src/styles/index.css` 增加 `@import './components.css';`（放在 base.css 之后、table/mobile 之前或之后均可，层内无规则故无视觉影响）。
- [x] Proof: `pnpm --filter @nop-chaos/theme-tokens build` 后 `packages/theme-tokens/dist/layers.css` 存在且与 src 同内容；`pnpm --filter @nop-chaos/ui build` 后 `dist/styles/components.css` 存在并被 `dist/styles/index.css` 引入；`pnpm --filter @nop-chaos/flux build` exit 0（prove layers import resolves through alias in bundle build）；`pnpm check:package-css-exports` exit 0；`pnpm check:workspace-manifest-deps` exit 0；`pnpm check:knip-baseline` exit 0。

Exit Criteria:

- [x] canonical 层序只存在于 `layers.css`；playground 入口与 flux-bundle 样式先于其他源码导入它；theme-tokens export/build 与 alias 三处可用。
- [x] `components.css` carrier 存在、被 UI 样式入口引入、无视觉规则；既有 CSS 规则未迁移、未改值（WI2 指标不变）。
- [x] No owner-doc update required（Phase 3 统一更新 docs）。
- [x] `docs/logs/` updated — 与 Phase 2/3 聚合为一条 WI3 收尾记录（Phase 3 写入）。

## Phase 2 — 契约测试（层序、所有权、覆盖与 `!important`）

Targets: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`、`packages/ui/src/__tests__/cascade-layer-contract-helpers.ts`（纯扫描 helper，为 oversized-code-files 门禁拆分；亦可在 `packages/theme-tokens/src/styles.test.ts`/`packages/flux-bundle/src/index.test.tsx` 扩展，但不得弱化现有断言）

- [x] Add: 新建 `packages/ui/src/__tests__/cascade-layer-contract.test.ts`（站点读取 workspace root，形态同 `styling-no-helper-css.test.ts`），覆盖：
  - **层序单一来源**：`packages/theme-tokens/src/layers.css` 仅含 canonical `@layer properties, theme, base, components, skin, utilities;`（解析为恰好 6 个不重复层名且严格 `properties < theme < base < components < skin < utilities`；properties 必须最先，skin 在 components 与 utilities 之间，utilities 最后）；扫描所有 `packages/**`+`apps/**` 源码 CSS，除 `layers.css` 外不得出现任何 `@layer ...;` 层语句（包括单名 `@layer base;`/`@layer skin;` 与 multi-name，注释/字符串安全；仅允许 `@layer <name> {` 块）。`theme-tokens/package.json` 的 `./layers.css` export 指向 `./dist/layers.css` 且 build script 含 layers.css 复制；`vite.workspace-alias.ts` 映射 layers.css→src；所有 packages/apps 源码 `.css` 中不得出现第二个 multi-name `@layer` 顺序声明（忽略注释/字符串；仅 layers.css 允许）。`apps/playground/src/main.tsx` 的 `@nop-chaos/theme-tokens/layers.css` import 是所有 import 的第一条（先于 React、App、`@nop-chaos/ui/styles.css`、`./styles.css`）；`packages/flux-bundle/src/style.css` 第一条非注释语句是 layers.css import；`packages/flux-bundle/package.json` devDependencies 含 `@nop-chaos/theme-tokens`。
  - **层所有权扫描**：解析所有 `packages/**` + `apps/**` 源码 `.css`（排除 node_modules/dist/.turbo/coverage）中的 `@layer <name> {` 块（含嵌套块，注释/字符串安全）；层名必须在 6 个合法层内，且按 owner 谓词校验：
    - `properties`：Tailwind v4 内部 fallback 层，禁止任何源码 `@layer properties {` 块；只能出现在 `layers.css` 的顺序声明中。
    - `base`：package-owned shipped defaults/reset 的合法迁移目的地——允许任何 `packages/**/src/**/*.css`（覆盖 UI styles、flux-react default-spacing、各 renderer/designer/editor 包，WI10–WI13 可把默认规则迁入 base）；历史 app 例外仅 `apps/playground/src/styles-theme-utilities.css`；其它 `apps/**` 不得写 `@layer base`（页面/host skin 属 skin 层）。
    - `components`：只允许 `packages/ui/src/styles/**`（共享 UI 组件默认皮肤；后续 WI7–WI9 的 cva 默认迁入此处；其它 package/应用不得写 `@layer components`）；且必须存在 `components.css` 的 `@layer components` 块并由 `index.css` import。
    - `skin`：只允许 `apps/**`（host/page-owned；任何 `packages/**` 含 `@layer skin` 即失败）。
    - `utilities`：只允许历史例外 `apps/playground/src/styles-theme-utilities.css`、`apps/playground/src/flow-designer-nodes.css`；`packages/**` 禁止手写 `@layer utilities` 块（Tailwind 生成的 utilities 不算源码规则）。
    - `theme`：禁止任何源码 `@layer theme {` 块（Tailwind 生成不算；仅 layers.css 的顺序声明允许）。
    - 对 owner 谓词写纯 helper 的合成 fixture 断言（正面：`apps/x/skin.css` 的 `@layer skin`、`packages/ui/src/styles/components.css` 的 `@layer components`、`packages/flux-renderers-ai/src/styles.css` 的 `@layer base`、`packages/flow-designer-renderers/src/theme.css` 的 `@layer base` 通过；反面：`packages/x/css` 里 `@layer skin`、`apps/x` 里 `@layer components`、`apps/playground/src/page.css` 的 `@layer base`、`packages/x` 里 `@layer utilities`、任何源码 `@layer properties`、`packages/x` 里额外 `@layer theme, base, components, skin, utilities;` 或单独 `@layer skin;` 语句被拒绝），并断言 live 树扫描零违规（live `@layer` owner 仅 Phase1+既有 allowlist）。
  - **`!important` 政策**：剥离注释/字符串后扫描 CSS `!\s*important\b`；任何出现文件必须在 allowed set = sanctioned（`packages/ui/src/styles/base.css`、`packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css`）+ 8 个登记历史债务文件（`apps/playground/src/sundial-replica/sundial-replica.css`、`apps/playground/src/complex-pages/shared/replication.css`、`apps/playground/src/styles.css`、`packages/flow-designer-renderers/src/designer-theme.css`、`apps/playground/src/styles-theme-utilities.css`、`packages/spreadsheet-renderers/src/canvas-styles.css`、`apps/playground/src/airtable-replica/airtable-replica.css`、`packages/flux-renderers-content/src/diff-view/diff-view.css`）。允许文件中的 `!important` 若在 `@layer components`/`@layer skin` 块内一律失败（live 无）；`base.css` 的 4 处必须在 `@media (prefers-reduced-motion: reduce)` 块内，`calendar-print.css` 的 14 处必须在 `@media print` 块内；allowed set 之外的新文件（如 renderer 或 app 页面）出现 `!important` 即失败；allowed set 的历史文件内新增位置不重复做 per-file 断言，由 WI2 全局 `importantDeclarations` ratchet 约束（add+remove 交换不被双重计数捕获，已在审计快照记为 residual risk）。用合成 fixture 证明 `@layer components { .x{color:red !important} }`、`@layer skin { ... !important }` 与非 allowed 文件的 `!important` 被拒绝，allowed 文件的 `@media print`/reduced-motion 合法。
  - **契约文档同步**（轻量断言）：`docs/architecture/styling-system.md` 含 “Cascade Layer Contract (M1-WI3)” 标题并列出 6 个层名（含 properties）、顺序、`components.css` carrier 与 `!important` 政策关键词；`docs/architecture/renderer-markers-and-selectors.md` 含指向该节的链接/层选择规则。避免断言整段长文案引发无意义脆性（关键 token/标题/路径即可）。
- [x] Proof: `pnpm --filter @nop-chaos/ui test -- cascade-layer-contract` exit 0（或等价 targeted vitest 命令）；`pnpm --filter @nop-chaos/theme-tokens test` exit 0；`pnpm --filter @nop-chaos/flux test` exit 0（如触及 flux-bundle package manifest/style）；live 扫描与合成 fixture 全部通过。

Exit Criteria:

- [x] 任何未知层、重复层序声明、层名越权 owner、`components.css` carrier 缺失/未引入、或新增非批准 `!important` 都会让契约测试失败；live 树全绿。
- [x] 契约测试不依赖构建产物（可读 src/manifest；dist 存在性只由 Phase 1/4 的 build proof 验证）。
- [x] No owner-doc update required（Phase 3 统一写文档）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、审计快照与日志

Targets: `docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/architecture/theme-compatibility.md`、`docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`、`docs/logs/2026/12-18.md`

- [x] Add: `docs/architecture/styling-system.md` 新增 “Cascade Layer Contract (M1-WI3)” 节（简洁，指向审计快照；不要重复大表）：canonical order `properties < theme < base < components < skin < utilities`（properties 为 Tailwind v4 内部 fallback 层，仅由 layers.css 声明、无源码规则）；layer 职责/owner/允许与禁止内容表（theme 仅 Tailwind 生成的 theme 变量/无源码块；base reset+全局默认；components 共享 UI 组件默认皮肤，carrier `packages/ui/src/styles/components.css`/`packages/ui/src/styles/**`，用 `data-slot`/`data-variant`/`data-size`/`data-state`/ARIA 挂点；skin 仅 apps/host、以页面根/scope/theme 属性限定；utilities 为 Tailwind 生成+schema 节点显式 className/classAliases 最高层）；组件默认皮肤承载迁移规则（WI7–WI9 将 cva utility 默认迁入 components layer，新默认不得再进 cva utilities；迁移前现有 class 表是历史源；不改变当前视觉）；覆盖优先级与 `!important` 规则（不得用于层竞争；仅 reduced-motion/print；components/skin 永不使用；历史债务只减不增、WI2 ratchet 管计数）；unlayered 规则为待迁移债务、新 CSS 禁止新增；宿主导入顺序（必须在 Tailwind 与 UI 样式前 import `@nop-chaos/theme-tokens/layers.css`）与 `flux-bundle/style.css` 已内置；WI4/WI7–15/WI17 的迁移责任与验证要求（每次迁移保留层语义并用 WI1 视觉基线对比）。
- [x] Add: `docs/architecture/theme-compatibility.md` 的 host integration 步骤补一句：在导入 Tailwind/UI/theme-tokens 样式之前必须先 `import '@nop-chaos/theme-tokens/layers.css'`（或 `@import` 于 CSS 顶部）以固定 canonical 层序；`@nop-chaos/flux/style.css` 已内置该 import。
- [x] Add: `docs/architecture/renderer-markers-and-selectors.md` 新增 “Cascade Layers And Marker Selectors (M1-WI3)” 短节：`data-slot`/`data-*`/ARIA/根 marker 是跨层稳定挂点；组件默认规则在 components layer 用组件自有 slot/state；base 承载全局元素/布局默认与 package-owned renderer/designer shipped defaults；skin 只允许在 host/app scope 内基于文档化挂点覆盖或设 token，不得重造内部结构/不得 `!important`；utilities 由 schema 节点显式使用；unlayered 选择器属历史债务；链接 styling-system 契约节。
- [x] Add: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`：WI3 交付决策与证据快照——canonical order 文件/入口导入列表、新文件清单、live `@layer` owner 表、`!important` allowed set 与理由、契约测试用例清单与结果、WI2 指标保持值、像素基线比较结果（spec/runId/exit）、后续 WI 迁移检查表（WI4 token 单源、WI7–9 组件默认迁 components、WI10–13 renderer/designer、WI14–15 skin+`!important` 清理、WI17 收口）、非目标/残余风险。
- [x] Add: `docs/logs/2026/12-18.md` 顶部（date title 后）新增 `## style-system-refactor M1-WI3 …` 聚合条目：交付摘要、契约要点、测试/验证 exit code、record-note 评估（无 bug/lesson 或说明理由）。
- [x] Decision: 交付前 executor 对改动过的 md/json/css 执行 `pnpm exec prettier --write`、对改动过的 ts/tsx 执行 `pnpm exec eslint --fix`，再交回 coordinator 做 snapshot/commit；coordinator 写完 receipt 后再次 `prettier --check` 相关文档，避免 WI1 hook payload mismatch 重演。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md` exit 0（除预期未完成项外无结构错误）；文档命令在仓库根实际跑通；文档与测试/live 事实一致。

Exit Criteria:

- [x] owner docs/审计快照完整、无相互矛盾；后继 WI 可直接照契约迁移；未把大表复制到多个 owner doc。
- [x] 日志有 WI3 聚合条目与 record-note 评估；本计划不写 roadmap tick（post-closure 动作见 `## Delivery Coordination (outside counting domain)`）。
- [x] 未把无关的并发/预存工作区改动纳入交付。

## Phase 4 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0；用解析方式（非 substring grep；lightningcss 可能输出 `@layer components,skin;` 等合并语句）检查构建产物：playground 构建 CSS 与 `packages/flux-bundle/dist/style.css` 的**首个 layer 声明/规则的 first-occurrence 顺序**必须是 `properties < theme < base < components < skin < utilities`，且 canonical order 声明出现在任何分层规则之前；把实际文件路径/解析命令/输出记入审计快照或 Execution。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（含新契约测试；如有既有失败如实记录）。
- [x] Proof: `pnpm check` exit 0（含 WI2 `check:style-system-ratchet`；任何新 hit 就地修复/登记）。
- [x] Proof: `pnpm check:style-system-ratchet` exit 0 且 metrics 与 WI2 baseline 完全一致（新增 layers.css/components.css 不产生任何规则/颜色/token 计数变化，参考值 2468/46/93/2375/2602/43/44；若因合法空载体文件无规则确认为 0 变化，若 get 到变化必须解释并重新评估，不能默默放宽）。
- [x] Proof: 视觉基线无回退：`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` exit 0；`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` exit 0（两次真实 compare；必要时重试确认非偶发；不得改 PNG/阈值）。
- [x] Proof: `git status --short` / `git diff --name-only` 核对交付路径集合：本计划、Phase1 文件（含 `pnpm-lock.yaml` 若变）、契约测试、owner/audit docs、daily log（roadmap tick 由 coordinator 在 closure 后写入）；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`。

Exit Criteria:

- [x] frontmatter `verify` 每个 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator 在 snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 无未登记的 in-scope 剩余项；如有 deferred，写清分类、不阻塞理由、successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI3 的 `[ ]` 改为 `[x]`（唯一 roadmap 写入；commit-plan 的 roadmap tick 是 finalization metadata，不进入 payload），然后执行 `node tools/commit-plan.mjs --snapshot ...`、写入 `- payload <sha> base=<sha> paths=[...]`、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 确认固定点后 `--commit`。hook 若再改文档则按 WI1 先例 reset/重新审计，不绕过 hook。该段为交付说明，不是 Phase 复选计数。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`；若共享工作树出现并发改动，以显式路径白名单交付。

## Draft Review Record

- dispatch review #review-20261218-m1-wi3-cascade-layer-ownership-plan-1-9e4b7a2c to wi3-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi3-cascade-layer-ownership-plan-1-9e4b7a2c
  Reviewer findings adopted: (1) canonical order adds Tailwind v4 `properties` first (`properties, theme, base, components, skin, utilities`) with no source-owned blocks; build proof parses emitted first-occurrence layer sequence rather than substring grep; (2) layers.css import must be main.tsx's first import before React/App/transitive CSS; (3) ownership predicates widened: package-owned renderer/designer CSS may use `@layer base` (legal destination for WI10–WI13), components remains UI-styles-only, apps-only skin, legacy utilities; added fixtures; (4) flux-bundle devDependency requires `knip.json` ignoreDependencies and `pnpm check:knip-baseline` proof; (5) single-name `@layer name;` statements outside layers.css forbidden; `!important` allowed-file new-position limitation now accurately states WI2 total ratchet only; (6) theme-compatibility host integration docs updated; flux-guide docs deferred with explicit entry; build `@nop-chaos/flux` proof added.
- dispatch review #review-20261218-m1-wi3-cascade-layer-ownership-plan-2-3c7a5e91 to wi3-draft-reviewer
- 2026-12-18：iteration 2，共识 pass #review-20261218-m1-wi3-cascade-layer-ownership-plan-2-3c7a5e91

## Verification

- payload 529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da base=322b8a251c9e8a46443dff94f328fb33a8514360 paths=["apps/playground/src/main.tsx","docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi3-cascade-layer-contract.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/flux-bundle/package.json","packages/flux-bundle/src/style.css","packages/theme-tokens/package.json","packages/theme-tokens/src/layers.css","packages/ui/src/__tests__/cascade-layer-contract-helpers.ts","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/styles/components.css","packages/ui/src/styles/index.css","pnpm-lock.yaml","vite.workspace-alias.ts"]
- pass plan-status wi3-exec-20261218-plan-status exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass typecheck wi3-exec-20261218-typecheck exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass build wi3-exec-20261218-build exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass lint wi3-exec-20261218-lint exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass test wi3-coord-20261218-test exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass check wi3-coord-20261218-check exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- pass baseline-compare wi3-exec-20261218-baseline-compare exit=0 payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da
- 运行证据：定向契约测试 14/14 exit 0；theme-tokens/flux 包测试各 14/14 exit 0；`pnpm check:style-system-ratchet` exit 0（2468/46/93/2375/2602/43/44 不变）；`pnpm check:knip-baseline`/`check:package-css-exports`/`check:workspace-manifest-deps` exit 0；`pnpm test` 首轮 UI `sonner.test.tsx` 时序型失败后重跑 93/93 tasks exit 0；构建产物解析：playground `index-GkiTXmfZ.css` first-occurrence `properties@0→theme@2089→base@7744→components/skin@17013→utilities@17036`，flux-bundle canonical 6 名声明 @1522 先于 `@layer base` @1729（\_tmp 解析脚本，非交付）；视觉 compare `style-system-baseline` run `2026-12-17T18-05-36-292Z-style-system-baseline` 41,130ms exit 0、`airtable-replica-visual` run `2026-12-17T18-06-28-846Z-airtable-replica-visual` 8,008ms exit 0。专项退出码与命令明细见审计快照（非交付日志在 `_tmp/wi3-*`）。

## Execution

- Executor: wi3-executor
- 执行说明：独立 executor 按已批准计划执行 Phase 1–4；契约扫描 helper 拆至 `packages/ui/src/__tests__/cascade-layer-contract-helpers.ts`（Phase 2 Targets 已登记），以满足 oversized-code-files 门禁。 并发交付修正：共享 `knip.json` 携带无关并发 `flux-guide` hunk，不能作为 whole-file 交付；已撤回本 WI 在 `knip.json` 的 flux-bundle ignoreDependencies 编辑（保留并发 hunk 不动）。closure audit 复核发现 knip 根/workspace 报告均未把 `@nop-chaos/theme-tokens` 记为 unused，故 `scripts/baselines/knip-baseline.json` 的临时登记已撤销（基线保持原样，不进入本 WI payload）；协调者最终树重跑 `pnpm check` exit 0（含 `check:knip-baseline`）。离线 lockfile：`pnpm install --lockfile-only --offline` 因本机缺 pnpm metadata（`ERR_PNPM_NO_OFFLINE_META` @eslint/js@9.39.4）失败，未联网；等价离线补齐 workspace link 后 `pnpm install --lockfile-only --offline --frozen-lockfile` exit 0。

## Closure

- dispatch audit #audit-20261218-m1-wi3-cascade-layer-ownership-plan-1-61d9f4a8 to wi3-closure-auditor
- rejected #audit-20261218-m1-wi3-cascade-layer-ownership-plan-1-61d9f4a8: rework required — (1) contract test still asserted a flux-bundle knip.json ignoreDependencies that coordinator had reverted for shared-file isolation (targeted suite 13/14, recorded test evidence stale); removed the stale knip assertion and kept devDependency/peer assertions; (2) temporary knip baseline registration for @nop-chaos/theme-tokens was over-registered because knip root/workspace reports do not flag it; removed registration, restored knip-baseline.json to original, and corrected knip wording in plan/audit/log; (3) coordinator re-ran targeted contract test 14/14, full pnpm test exit0, pnpm check exit0 after fixes; payload changes so closure re-audit required.
- dispatch audit #audit-20261218-m1-wi3-cascade-layer-ownership-plan-2-8b2e6f47 to wi3-closure-auditor
- accepted #audit-20261218-m1-wi3-cascade-layer-ownership-plan-2-8b2e6f47: independent read-only re-audit accepted final payload — CA-01 stale knip assertion removed, targeted contract tests 14/14 exit 0; CA-02 knip baseline restored to HEAD and excluded from payload (knip root/workspace report no theme-tokens issue; check:knip-baseline exit 0 with only pre-existing shrink hints); CA-03 log/plan/audit wording corrected; all mechanics/scope/ratchet checks pass (metrics 2468/46/93/2375/2602/43/44; 18 paths; excluded concurrent flux-guide/knip.json/docs-skills). Non-blocking cosmetic residuals (log/audit mention of knip in test-coverage wording) left for later docs cleanup. payload=529b45c0812ecfa613c399ea45954a16627dbf764ae7cd72b3effe23baeff5da ownership=whole-files

## Deferred But Adjudicated

### flux-guide theming docs mention layers.css import

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `flux-guide/**` has unrelated concurrent worktree edits (not ours) and is outside WI3's owner docs; affected user-facing behavior is unchanged while owner docs (`styling-system.md`/`theme-compatibility.md`) carry the canonical import-order contract.
- Successor Required: yes — a later docs alignment (WI4 or dedicated flux-guide sync) updates `flux-guide/README.md` / `flux-guide/14-theming.md` once `flux-guide/**` is clean.
