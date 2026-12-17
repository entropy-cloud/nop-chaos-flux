---
status: active
mission: style-system-refactor
work-item: M1-WI2
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet]
---

# M1-WI2 样式回退护栏与迁移度量

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI2；`docs/audits/style-system-refactor/wi1-style-surface-matrix.md`
> Related: `docs/plans/style-system-refactor/m1-wi1-style-surface-baseline-plan.md`（WI1 已交付，commit `837fac3df`）

## Current Baseline

- WI1 已交付（commit `837fac3df`）：51 个 CSS / 20,240 行的样式面清单、33+3 像素基线、owner docs 与 runbook 已入库；WI1 明确把未分层 CSS、`!important`、任意值/字面色、重复 token 来源的计数与 ratchet 留给 WI2。
- 当前没有这些指标的 checker/baseline：`package.json` 的 `check` 链、`scripts/baselines/` 均无对应入口。
- 在 HEAD `837fac3df` 上按本计划 Phase 1 口径做的原型测量（**参考值**；权威数值由落地脚本 `--update-baselines` 输出并写入 baseline，最终口径细节差异可能导致小幅变化）：
  - 未分层 CSS：51 个 CSS 文件中有 6 个出现 `@layer`——3 个完全分层（`flux-react/src/default-spacing.css`、`flux-renderers-basic/src/styles.css`、`apps/playground/src/flow-designer-nodes.css`），3 个部分分层（`apps/playground/src/styles-theme-utilities.css` 4 条未分层规则、`flux-renderers-graph/src/styles.css` 10 条、`ui/src/styles/base.css` 1 条）；另 2 个 CSS 文件无 style rule；**46 个文件含至少一条未分层顶层 style rule，规则总数 2,468**。
  - `!important`：CSS 中 93 处（注释/字符串不计）。
  - 任意值工具类 / 字面色：原型口径（`.ts/.tsx/.js/.jsx/.json` 字符串字面量 + 全部 CSS）约 2,241 个任意值 class token、2,439 个字面色 token。最终口径需加入 `.mjs/.cjs` 与 CSS Color 4 字面函数（`oklch/oklab/lab/lch/color/hwb`，现有 `diff-view.css` 中已有 158 个 `oklch` 字面调用），因此最终数值可能高于/低于参考值，以脚本输出为准。
  - 重复全局 token 来源（产品 CSS，排除测试基建 `packages/flux-test-server/src/theme/tokens.css` 的独立 viewer 主题）：`theme-tokens` / playground `styles.css` `@theme inline` / `:root` / `styles-theme-utilities.css` 之间 43 个重复 token 名、44 个额外 owner-file 定义。
- 仓库既有基线门禁先例：`scripts/check-scanner-baselines.mjs`（numeric ratchet + `--update-baselines` + baseline JSON）、`scripts/check-e2e-dom-assertion-gate.mjs`（总计数 + 回归红/下降绿的测试）；`scripts/__tests__/` 采用真实 CLI + 临时目录 fixture 的测试形态；`package.json` 的 `check` 聚合链受 `check:wiring-coverage` 约束。
- 交付 hook 事实（WI1 实证）：`.husky/pre-commit` 运行 `lint-staged`；`*.{json,md,css}` 会被 Prettier 重排，`*.{ts,tsx}` 会被 eslint --fix；`.mjs` 不在 lint-staged 匹配内。若在 `commit-plan --snapshot` 前不先格式化，hook 会改写 staged blob 导致 payload mismatch。因此本计划在交付前由 executor 先对改动过的文档/JSON/TS/`.mjs` 执行格式化并复查 snapshot 固定点。

## Goals

- 提供一个真实可跑的样式回退门禁：`node scripts/check-style-system-ratchet.mjs`（wired 为 `pnpm check:style-system-ratchet`，并入 `pnpm check`）。
- 度量并 ratchet 四类债务：未分层 CSS、`!important`、任意值/字面色、重复全局 token 来源；任何指标或重复 token 文件集上升即 exit 1，下降保持 exit 0 并提示可收紧基线。
- 建立 `scripts/baselines/style-system-ratchet-baseline.json`（含口径、measuredAt/sourceCommit、metrics、duplicateGlobalTokens 映射）并配可执行契约测试。
- 在 `docs/architecture/styling-system.md` 写清定义、范围排除、基线更新政策、命令与后继 WI 使用规则；附 WI2 度量快照/热点审计记录与 daily log。
- 不改生产样式/运行时，不清理既有债务（本 WI 只建立度量与护栏；债务收敛由 WI3+ 逐步完成）。

## Non-Goals

- 不做 WI3 的层职责契约/组件默认皮肤迁移；不改任何产品 CSS/TSX/JSON schema 生产样式。
- 不清理既有 `!important` / 未分层规则 / 字面色 / 重复 token（基线如实登记，后续 WI 降计数）。
- 不改 `check:scanner-baselines` 的既有 scanner 基线，不修改 `find-styling-suspects` 规则；本门禁独立统计 WI2 指标。
- 不新增视觉基线、不改 e2e spec/PNG（WI1 基线保持不变；验证只重跑既有相关命令）。
- 不统计测试文件（`*.test.*` / `*.spec.*` / `__tests__` / `test-support`），不扫描 `node_modules` / `dist` / `.turbo` / `coverage` / `temp` / `test-results`。
- 不把 `packages/flux-test-server/src/theme/tokens.css` 的独立 viewer 主题计入“重复全局 token 来源”（它仍在 CSS 面计数与 WI1 清单中，也仍参与其他指标扫描）。
- 不做自动修复器，也不在默认 check 模式自动写基线。

## Task Route

- Type: `implementation-only change`（新增检查脚本/基线/测试/文档；无产品行为变化）
- Owner Docs: `docs/architecture/styling-system.md`
- Related Docs: `docs/audits/style-system-refactor/wi1-style-surface-matrix.md`、`docs/audits/style-system-refactor/wi2-style-regression-baseline.md`（新增度量快照）
- Skill Selection Basis: `Skill: none`（复用现有 checker/baseline 先例，无匹配 skill）。

## Infrastructure And Config Prereqs

- 基线文件默认位置 `scripts/baselines/style-system-ratchet-baseline.json`；脚本默认从仓库根扫描，支持 `--root <dir>` 供临时 fixture 测试、`--baseline <file>` 指定基线、`--update-baselines` 显式重录、`--json` 输出可机读汇总（已确定支持，非可选）。
- 默认模式不得修改任何文件；基线与 live 数值隔离，fixture 测试不得触碰仓库基线（临时目录内写临时 baseline）。
- 运行入口（仓库根）：`node scripts/check-style-system-ratchet.mjs`、`pnpm check:style-system-ratchet`；脚本不得依赖网络/浏览器/新 npm 包（可用仓库既有 devDependency `typescript` 的 `ts.createSourceFile` AST 提取字符串字面量）。
- 测试命令：`pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/check-style-system-ratchet.test.ts`（也随 `pnpm test:scripts` 收集）。
- 交付前格式化（WI1 hook 教训）：`pnpm exec prettier --write` 覆盖改动过的 md/json/mjs（`.mjs` 不在 lint-staged 但按 repo 风格格式化），`pnpm exec eslint --fix` 覆盖改动过的 ts；然后重新 `node tools/commit-plan.mjs --snapshot ...` 确认 hash 固定；不得绕过 hook。coordinator 写完 receipt 后再次 `pnpm exec prettier --check` 已改动文档再提交。

## Phase 1 — 样式回退度量的确定性扫描器与契约测试

Targets: `scripts/check-style-system-ratchet.mjs`、`scripts/style-system-ratchet/collect.mjs`、`scripts/style-system-ratchet/css-scan.mjs`、`scripts/style-system-ratchet/source-scan.mjs`、`scripts/__tests__/check-style-system-ratchet.test.ts`

- [x] Add: `scripts/check-style-system-ratchet.mjs`，确定性扫描 + 导出纯函数供测试（所有导出都必须被脚本自身或测试使用，避免 knip 新 hit）：至少 `collectStyleMetrics(options)`、`evaluateStyleRatchet(current, baseline)`、`formatSummary(metrics)`；CLI 支持 `--root`、`--baseline`、`--update-baselines`、`--json`。
- [x] Add: 指标扫描契约（实现与测试必须同时钉住）：
  - **文件范围**：`packages/` + `apps/` 为根，递归排除目录 `node_modules`、`dist`、`.turbo`、`coverage`、`temp`、`test-results`、`.git`；排除测试路径（`isTestFile` 同源：`/\.(test|spec)\./`、`/__tests__/`、`test-support`）。CSS 指标扫描所有剩余 `.css`（包括 `packages/flux-test-server/src/theme/tokens.css`）；字符串指标扫描剩余 `.ts/.tsx/.js/.jsx/.mjs/.cjs/.json`。路径全部 posix 相对路径并排序。
  - **CSS 词法**：注释（`/*...*/`）移除但保留换行；字符串字面量在结构解析中作为不可见占位（不参与括号/分号），避免 `{}`/`;` 混淆；`url(...)` 括号按普通括号深度处理。
  - **任意值/字面色字符串提取（源码）**：JS/TS 系列用仓库既有 devDependency `typescript` 的 **parser**（`ts.createSourceFile(..., ScriptTarget.Latest, true, scriptKind)`，按扩展名选 `ScriptKind.TS/TSX/JS/JSX`）后做 AST 遍历，只收集 `StringLiteral`（含 JSX 属性字符串如 `className="..."`）、`NoSubstitutionTemplateLiteral` 与 `TemplateHead`/`TemplateMiddle`/`TemplateTail` 的 `.text` 字面量 chunk；`RegularExpressionLiteral`、注释、标识符、JSX 文本节点（如正文撇号 `Don't`）不进入字符串集，regex 里的引号不得截断/污染后续字符串。**不得用裸 `ts.createScanner`**：无 parser 上下文时 `/` 被当作 SlashToken，live 树有 38 个含引号正则的源文件会复现污染（如 `render-html.ts` / `blob-download.ts` 的假 token 与遗漏）。JSON 用 `JSON.parse` 递归收集对象 key 与字符串 value（解析失败直接报错，不静默跳过）。模板字面量 `${...}` 表达式不并入 chunk，只通过 AST 遍历递归收集其内部字符串字面量。字符串按 `.text` 原文处理（不额外 unescape）。CSS 文件不参与 arbitrary utility 扫描。
  - **`unlayeredCssRules` / `unlayeredCssFiles`**：最小 CSS 块状态机识别块种类；`@layer` 块内（含嵌套 `@media/@supports/@container` 等）的规则不计；`@keyframes`、`@font-face`、`@property`、`@page`、`@counter-style` 等 opaque at-rule 内部不当作 style rule；原生 CSS 嵌套只计最外层 style rule；一个文件只要含 ≥1 条未分层顶层 style rule 就计入 files。必须复现参考值：46 个文件、2,468 条规则；完全分层 3 文件（default-spacing.css / basic styles.css / flow-designer-nodes.css）；部分分层 3 文件（styles-theme-utilities.css 4 / graph styles.css 10 / ui base.css 1）。
  - **`importantDeclarations`**：结构词法后匹配 `/!\s*important\b/gi` 的出现次数（不是声明条数；注释、字符串内不计）；参考值 93。
  - **`arbitraryUtilityTokens`**：对每个提取到的字符串内容，按空白切分为候选 token，但必须跟踪方括号/圆括号/引号深度，空白在括号内不切分（支持嵌套 `[]`、`[&_[data-slot=form-actions]]`、`[&_svg:not([class*='size-'])]` 等）；`:` 变体分段同样**只在括号/圆括号深度 0 且引号外切分**（括号内冒号不拆段，例如 `has-[>img:first-child]:pt-0`、`bg-[url(data:image/svg+xml;...)]` 的 token 必须仍可匹配 bracket 内的冒号/URL）。候选 token 满足以下任一条件计 1（同一 token 重复出现按出现次数计，不跨 metric 去重）：
    - 存在由 `:` 分隔的段，段首匹配 `(?:^|:)!?-?[a-z][a-z0-9-]*-\[`（如 `text-[13px]`、`bg-[#fff]`、`data-[state=open]:...`、`has-[[data-x]]:`、负值 `-mt-[3px]`），且其后存在配对的 `]`；
    - 存在以 `[` 开头的段（token 起始或 `:` 之后），其配对括号体（忽略括号体内的引号内容）包含 `&` 或 `:`（如 `[&_svg]:size-4`、`[&_[data-slot=form-actions]]:sticky`、`[mask-type:luminance]`、`hover:[mask-type:luminance]`）。
      反例不得计入：`properties[name]`、`foo[bar]`、CSS 属性选择器 `[data-slot="x"]`（不含 `&`/`:`）、`[aria-orientation='vertical']`、纯 JS 代码（非字符串）。该指标要求最终实现后重新实测并在 baseline 记录实际值（参考原型 2,241 不含 bracket 起始的任意属性/变量；口径以本条为准）。
  - **`literalColorTokens`**：计数单位=出现次数。CSS（注释移除后）与源码提取字符串中：
    - 任意 hex token `#[0-9a-fA-F]{3,8}\b` 计 1（包括 `var(--x, #fff)` 的 fallback 与任意值 class 里的 `#fff`）；
    - 颜色函数调用 `rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color|hwb` 的**整段平衡括号调用内不含 `var(`** 时计 1；例如 `hsl(var(--x))`、`hsl(var(--x, 10% 20% 30%))`、`oklch(var(--x))`、`color-mix(in hsl, hsl(var(--primary)) 24%, transparent)` 的外层/内层均不计；`rgb(1 2 3 / .5)`、`oklch(0.7 0.1 200)`、`var(--x, rgb(1 2 3))` 中的 rgb 计 1。`color-mix(` 本身不计函数调用，但其中的 hex 或独立字面颜色函数按上述规则计。需有配对括号/引号解析，不能只靠非贪婪正则；`oklch` 等 Color 4 函数必须纳入（`diff-view.css` 现有 158 个 `oklch` 调用计入）。
    - 同一 token 如同为任意值（`bg-[#fff]`）同时计入 `arbitraryUtilityTokens` 与 `literalColorTokens`，允许双重计数，不跨 metric 去重。
  - **`duplicateGlobalTokenNames` / `duplicateGlobalTokenExtraDefinitions` / `duplicateGlobalTokens`**：仅扫描产品 CSS（排除 `packages/flux-test-server/**`）。CSS 块状态机跟踪每条声明的直接选择器 prelude；一个声明视为全局 token 定义当且仅当它在 `@theme` at-rule 块内，或它的 **subject 复合选择器** 是 `:root`（允许 `:root` 带属性/伪类资格如 `:root[data-theme='classic'][data-mode='dark']`、`:root:not(...)`；不允许 `:root` 后有后代/子代 combinator 如 `:root:not(...) .nop-diff-view`、`:root .foo`，那属于局部作用域）。复合选择器列表（逗号分隔）中任一 selector 满足即可。自定义属性声明 `--name\s*:`（忽略注释/字符串，排除 `var(--x)` 引用与 `@property --x` 声明）。按 token 名分组到 owner 文件集合（同文件多 selector 只算一个文件）；`duplicateGlobalTokenNames` = 出现在 >1 文件的 token 名数量，`duplicateGlobalTokenExtraDefinitions` = Σ(files−1)，`duplicateGlobalTokens` = name → sorted files。页面 scope token（`.at-root` 等）与非 root subject 的局部 token 不计。fixture 必须证明 `:root:not([data-mode='light']) .scope { --x: ... }` 不计、两个文件各在 `.scope` 定义 `--x` 不算重复，而两个文件各在 `:root` / `@theme` 定义 `--x` 算重复。
- [x] Add: baseline schema 与 ratchet 语义：
  - baseline JSON 结构固定：`schemaVersion: 1`、`_header: { description, lastUpdated, scope?, reRegistrationNotes?[] }`、`measuredAt`（ISO 8601 UTC 字符串，`new Date().toISOString()`）、`sourceCommit`（在 `--root` 内 `git rev-parse HEAD` 成功时为 40 位 SHA，否则 `null`）、`metrics`（必须**恰好**包含 7 个键：`unlayeredCssRules`、`unlayeredCssFiles`、`importantDeclarations`、`arbitraryUtilityTokens`、`literalColorTokens`、`duplicateGlobalTokenNames`、`duplicateGlobalTokenExtraDefinitions`，均为有限非负数；缺键/多键/非法值 → exit 1）、`duplicateGlobalTokens`（object，name → 排序后的文件路径数组；它的派生名数量与 extraDefinitions 必须与 `metrics` 中对应值一致，否则 exit 1）。
  - 默认 check：加载 baseline（缺失/损坏/结构非法 → exit 1）；比较 current 与 baseline：任一 metric `current > baseline` 收集 failure；`current < baseline` 收集收紧提示但不失败；`duplicateGlobalTokens` 出现新 token 名，或已有 token 的文件集合相对基线新增文件 → failure；baseline 有而 current 缩小/消失的 token 仅提示。全部通过 exit 0 并打印一行 summary（metrics 顺序稳定）；有 failure 时打印每条具体信息并 exit 1。默认模式绝不写文件。
  - `--update-baselines`：重新扫描并写 baseline（仅显式调用时）。`metrics` 与 `duplicateGlobalTokens` 是**确定性内容**；`measuredAt`/`_header.lastUpdated`/`sourceCommit` 是运行元数据（实际 UTC 时间与当前 HEAD），不要求跨运行字节一致（测试只断言 metrics/map 相等，不固定时间）。保留原 `_header.reRegistrationNotes`；每次基线更新由作者在 `_header.reRegistrationNotes` 追加原因（UTC 日期 + metrics delta + 理由），或通过可选 `--note <text>` 传入由脚本写入该数组；脚本不得伪造原因。`_header.lastUpdated` 用 `new Date().toISOString().slice(0,10)`，`measuredAt` 用完整 ISO；fixture 无 git 时 `sourceCommit: null`。
  - `--json`：标准输出为可直接 `JSON.parse` 的 `{ metrics, duplicateGlobalTokens }`（无额外文本），退出码仍遵循 check/update 语义；其他模式 stdout 为人类 summary、错误到 stderr。
- [x] Add: `scripts/__tests__/check-style-system-ratchet.test.ts`（vitest + `mkdtemp` fixture + 临时 baseline；不触碰仓库 baseline；文件级 fixture 用 `--root`/`--baseline` 运行真实 CLI）：
  - CSS 解析：`@layer components { .a{} }` 不计未分层；未层 `.a{}`、`@media { .b{} }` 计入；`@layer a, b;` 不误计；`@keyframes` 帧不当作 style rule；原生嵌套只计外层；注释/字符串中的 `!important` 与颜色不计；`:root` 带属性计入、`:root ... .scope` 不计、`.scope` 局部 token 不计重复；`@theme` 计入。
  - 字符串/任意值/颜色：`text-[13px]`、`bg-[#fff]`、`data-[state=open]:...`、`has-[>img:first-child]:pt-0`、`bg-[url(data:image/svg+xml;charset=utf-8,...)]`、`[&_svg]:size-4`、`[&_[data-slot=form-actions]]:sticky`、`[mask-type:luminance]`、`hover:[mask-type:luminance]` 计入；`properties[name]`、`foo[bar]`、`[data-slot="x"]` 不计；正则字面量含两种引号（`/"/g`、`/'/`、`/[",\n]/`）与 JSX 正文撇号（`Don't`）不产生假 token/不截断其后的真实字符串，JSX `className="..."` 与正则之后的字符串正常计入；`hsl(var(--x))` 不计，`rgb(1 2 3 / .5)`、`oklch(0.7 0.1 200)`、`var(--x, rgb(1 2 3))` 计；`var(--x, #fff)` 的 hex 计；JSON key/value 与 JSX `className="..."` 字符串被扫描；`.test.ts` 与 `__tests__` 不被扫描；`.mjs` 被扫描。
  - Ratchet：真实 CLI 对临时 root 的 metrics 逐项 +1 → exit 1；−1 → exit 0 且输出收紧提示；duplicateGlobalTokens 新名字/新 owner 文件 → exit 1；baseline 缺键/多键 → exit 1；`--update-baselines` 生成 baseline 后默认 check exit 0 且字段完整（`sourceCommit` 在非 git fixture 为 null）；`--json` 可解析且 metrics 与 baseline 一致。
  - Live 树：`node scripts/check-style-system-ratchet.mjs` 在落地 baseline 后 exit 0；独立调用 `collectStyleMetrics` 的结果与 committed baseline 无 failure（下降不算 failure）；测试不得写仓库 baseline。
- [x] Proof: `pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/check-style-system-ratchet.test.ts` exit 0；`node scripts/check-style-system-ratchet.mjs --json` 输出稳定 JSON（配合临时/已落地 baseline 均可）。

Exit Criteria:

- [x] 扫描器默认模式不修改文件、输出排序稳定；注释/字符串/嵌套括号/scope 选择器/Color 4 函数等边界由测试钉住。
- [x] 默认模式在 baseline 写入后 exit 0；任一指标或重复 token 文件集上升在 fixture 上稳定 exit 1。
- [x] No owner-doc update required（Phase 3 统一写文档）。
- [x] `docs/logs/` updated — 与 Phase 2/3 聚合为一条 WI2 收尾记录（Phase 3 写入）。

## Phase 2 — 基线落库、门禁接线与度量快照

Targets: `scripts/baselines/style-system-ratchet-baseline.json`、`package.json`、`docs/audits/style-system-refactor/wi2-style-regression-baseline.md`

- [x] Add: 在当前工作树用 `node scripts/check-style-system-ratchet.mjs --update-baselines` 生成 `scripts/baselines/style-system-ratchet-baseline.json`；`sourceCommit`/`measuredAt`/`lastUpdated` 用脚本从实际测量时点/HEAD 取得（不手工硬编码日期或 SHA；若 HEAD 在工作树中是 WI1 交付提交 `837fac3df`，记录实际输出即可）。
- [x] Add: `package.json` 增 `"check:style-system-ratchet": "node scripts/check-style-system-ratchet.mjs"`，并把 `pnpm check:style-system-ratchet` 接入 `check` 聚合链（位置靠近 `check:ui-family-nesting`/`check:audit-ui-consistency-gaps` 均可；必须被 `check:wiring-coverage` 识别为 wired）。不新增其他 package 依赖。
- [x] Add: `docs/audits/style-system-refactor/wi2-style-regression-baseline.md`：记录 metric 定义/scope/exclusions（与 Phase 1 逐条一致）、实测 `metrics` 表与 `duplicateGlobalTokens` 摘要（从实际 baseline / `--json` 输出填，不得写未核对数字）、各 metric 热点文件 Top-N（用 `collectStyleMetrics` 的 byFile 内部结果或等价只读脚本导出，路径存在）、重复 token 名按 owner 文件分组摘录（如 `--radius*` / `--sidebar*` / base palette）、基线更新政策与 WI3–WI17 约定（只允许下降或有依据重登记；totals-only 允许跨文件搬移的 residual risk 在 owner doc 记录）；注明 hex `#...` 正则 `#[0-9a-fA-F]{3,8}\b` 是确定性保守 heuristic（可能命中 5/7 位片段或 `url(#abc)` 片段），WI2 不内联修正该口径。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs` exit 0 且 `pnpm check:style-system-ratchet` exit 0；`pnpm check:wiring-coverage` exit 0；`pnpm check:baseline-line-keys` exit 0（baseline JSON 中不得含 `file.ts:123` 线锚 salt；热点路径如需行号只写审计 md）。
- [x] Proof: 用临时 baseline（/tmp 或 `_tmp` 临时文件，不改仓库 baseline）把任一 metric 调低 1 复现 exit 1，再用真实 baseline exit 0；或由 Phase 1 单测覆盖并在审计快照引用该测试结果。
- [x] Proof: 三处数值对账：`node scripts/check-style-system-ratchet.mjs --json` 的 metrics/duplicate token 与 baseline JSON、审计快照表格一致。

Exit Criteria:

- [x] 基线落库，`metrics`/`duplicateGlobalTokens` 可由 `--update-baselines` 确定性重建（时间/commit 元数据随运行变化）；默认检查 exit 0；任一指标/重复 token 来源增长 exit 1；下降不失败。
- [x] `check` 聚合链包含新门禁且 `check:wiring-coverage` 通过；新增文件无其他 check 新 hit。
- [x] No owner-doc update required（Phase 3 统一写 owner doc）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、度量快照与日志

Targets: `docs/architecture/styling-system.md`、`docs/audits/style-system-refactor/wi2-style-regression-baseline.md`、`docs/logs/2026/12-17.md`、`docs/roadmaps/style-system-refactor-roadmap.md`（tick 仅在 closure 后由 coordinator 写入）

- [x] Add: `docs/architecture/styling-system.md` 新增 “Style Regression Guard And Migration Metrics (M1-WI2)” 节（保持简洁，避免把 61KB 文档继续膨胀；细节链接 WI2 审计快照）：脚本/baseline 路径、可直接运行命令、metric 定义与 scope/exclusions（含 hex 正则 heuristic 说明）、ratchet 政策（只增红、只降绿并提示收紧；每次 `--update-baselines` 由作者在 `_header.reRegistrationNotes` 追加或 `--note` 记录原因；totals-only 允许跨文件搬移的 residual risk）、与 WI1 清单/WI3–WI15 迁移顺序/WI17 最终清零或降至批准基线的关系。
- [x] Add: `docs/logs/2026/12-17.md` 顶部（date title 后）新增 `## style-system-refactor M1-WI2 …` 聚合条目（实测 metrics、检查入口、验证 exit code 摘要、record-note 评估：无 bug/lesson 或说明是否必要）。
- [x] Decision: 交付前 executor 对改动过的 md/json/mjs 执行 `pnpm exec prettier --write`、对改动过的 ts 执行 `pnpm exec eslint --fix`，再交回 coordinator 做 snapshot/commit；coordinator 写完 receipt 后再次 `prettier --check` 相关文档（避免 WI1 hook payload mismatch 重演；`.mjs` 虽不在 lint-staged 也按其风格格式化）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi2-style-regression-ratchet-plan.md` exit 0（除预期未完成项外无结构错误）；文档里引用的命令在仓库根实际跑通，文档数字与 baseline 一致（三处对账）。

Exit Criteria:

- [x] owner doc 与审计快照完整描述定义/政策/命令；后继 WI 可直接执行；不复制大表到多个 owner doc。
- [x] 日志有 WI2 聚合条目与 record-note 评估；本计划不写入 roadmap tick（post-closure 动作见 `## Closure` 下的 Delivery Coordination 说明）。
- [x] 未把无关的既有工作区改动纳入交付（`docs/skills/ui-ux-audit-prompt.md`、`.zcode/` 等保持不提交）。

## Phase 4 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi2-style-regression-ratchet-plan.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（全量单测；如有既有失败如实记录，不掩盖）。
- [x] Proof: `pnpm check` exit 0（含新 `check:style-system-ratchet`；任何新 hit 必须就地修复/登记）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs` exit 0；`pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/check-style-system-ratchet.test.ts` exit 0；`pnpm check:style-system-ratchet` exit 0。
- [x] Proof: `git status --short` / `git diff --name-only` 核对交付路径集合：本计划、scripts 新文件、baseline JSON、package.json、owner/audit docs、daily log（roadmap tick 由 coordinator 在 closure 后写入）；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、无关 `docs/skills/ui-ux-audit-prompt.md`。

Exit Criteria:

- [x] frontmatter `verify` 每个 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator 在 snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 无未登记的 in-scope 剩余项；如有 deferred，写清分类、不阻塞理由、successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI2 的 `[ ]` 改为 `[x]`（唯一 roadmap 写入；commit-plan 的 roadmap tick 是 finalization metadata，不进入 payload），然后执行 `node tools/commit-plan.mjs --snapshot ...`、写入 `- payload <sha> base=<sha> paths=[...]`、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 确认固定点后 `--commit`。hook 若再改文档则按 WI1 先例 reset/重新审计，不绕过 hook。该段为交付说明，不是 Phase 复选计数。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`；若共享工作树出现并发改动，以显式路径白名单交付。

## Draft Review Record

- dispatch review #review-20261217-m1-wi2-style-regression-ratchet-plan-1-6d2f8b47 to wi2-draft-reviewer
- 2026-12-17：iteration 1，共识 changes-required #review-20261217-m1-wi2-style-regression-ratchet-plan-1-6d2f8b47
  Reviewer findings adopted: (1) corrected layered-file facts (3 fully layered / 3 partially / 2 no-rule; 46 files with unlayered rules = 2468); (2) duplicate token selector narrowed to subject compound `:root` / `@theme` (excludes `:root ... .scope` descendant blocks), with fixture; (3) literal colors include CSS Color 4 functions (`oklch/oklab/lab/lch/color/hwb`), var/no-var fallback policy pinned, occurrences and no cross-metric dedupe stated; (4) deterministic lexer contract via TypeScript scanner + JSON parse; arbitrary token grammar with nested brackets/bare arbitrary variants/properties and negative fixtures; same extension scope as Current Baseline; `flux-test-server` scope explicit; (5) baseline metadata generated at runtime (no hardcoded date/SHA), schema keys & validation pinned; (6) post-closure roadmap tick and commit-plan steps moved to Delivery Coordination prose outside the counting domain; `--json` fixed as supported; knip exports/usage, `.mjs` formatting, totals-only relocation residual risk, and doc-size concision noted.
- dispatch review #review-20261217-m1-wi2-style-regression-ratchet-plan-2-a1d6c4e8 to wi2-draft-reviewer
- 2026-12-17：iteration 2，共识 changes-required #review-20261217-m1-wi2-style-regression-ratchet-plan-2-a1d6c4e8
  Reviewer findings adopted: (1) string extraction switched to parser-backed `ts.createSourceFile` AST walk (no bare scanner; regex/JSX text/apostrophe fixtures); (2) colon segmentation pinned bracket-aware with `has-[>img:first-child]:pt-0` / url token fixtures; (3) metadata vs metrics determinism and `--note`/manual `reRegistrationNotes` reason policy clarified; (4) hex regex heuristic documented; (5) owner doc remains concise and links audit snapshot.
- dispatch review #review-20261217-m1-wi2-style-regression-ratchet-plan-3-c5b7e2f9 to wi2-draft-reviewer
- 2026-12-17：iteration 3，共识 pass #review-20261217-m1-wi2-style-regression-ratchet-plan-3-c5b7e2f9

## Execution

- Executor: wi2-executor
- Implementation note: scanner split into `scripts/style-system-ratchet/{collect,css-scan,source-scan}.mjs` with `scripts/check-style-system-ratchet.mjs` as entry/re-export to stay below the tracked oversized-code-files limit; all files <500 lines and the split is recorded in the audit snapshot + daily log. Contract tests 26/26 pass (25 pre-rework + new `--json` tightening regression); coordinator re-ran the live gate (`ok` metrics match baseline) and the targeted vitest suite exit 0 before snapshot.

## Verification

- payload f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b base=837fac3df127136b2de3d34ec76d82a2954c46b5 paths=["docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi2-style-regression-baseline.md","docs/logs/2026/12-17.md","docs/plans/style-system-refactor/m1-wi2-style-regression-ratchet-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","package.json","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/check-style-system-ratchet.mjs","scripts/style-system-ratchet/collect.mjs","scripts/style-system-ratchet/css-scan.mjs","scripts/style-system-ratchet/source-scan.mjs"]
- pass plan-status wi2-exec-20261218-plan-status exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass typecheck wi2-exec-20261218-typecheck exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass build wi2-exec-20261218-build exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass lint wi2-exec-20261218-lint exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass test wi2-exec-20261218-test exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass check wi2-exec-20261218-check exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b
- pass style-ratchet wi2-exec-20261218-style-ratchet exit=0 payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b

## Closure

- dispatch audit #audit-20261218-m1-wi2-style-regression-ratchet-plan-1-8f3c2a71 to wi2-closure-auditor
- rejected #audit-20261218-m1-wi2-style-regression-ratchet-plan-1-8f3c2a71: rework required before closure — (1) `--json` stdout polluted by tightening hints when any metric is below baseline (breaks parseable `{metrics, duplicateGlobalTokens}`), add shrink+`--json` regression test; (2) test-path exclusion predicate narrower than shared `isTestFile` (`test-support` substring files such as `*.test-support.tsx` currently scanned; 29 files present, zero current metric contribution), align predicate + fixture test and docs wording. Everything else verified accepted except these two blocking defects.
- dispatch audit #audit-20261218-m1-wi2-style-regression-ratchet-plan-2-7d4e9a52 to wi2-closure-auditor
- accepted #audit-20261218-m1-wi2-style-regression-ratchet-plan-2-7d4e9a52: independent read-only re-audit accepted rework payload — --json stdout pure JSON under tightening with stderr hints + regression test (26/26 pass), test-path predicate aligned to shared isTestFile substring (29 zero-contribution test-support files excluded; scan 3,111 files), metrics unchanged 2468/46/93/2375/2602/43/44, baseline metadata refreshed with note, no production changes. payload=e0ef31ff1cd1537951fa295df88c330a6d03807b9b654e9d676822b66977ad1e ownership=whole-files
- dispatch audit #audit-20261218-m1-wi2-style-regression-ratchet-plan-3-4b8e1d63 to wi2-closure-auditor
- accepted #audit-20261218-m1-wi2-style-regression-ratchet-plan-3-4b8e1d63: independent read-only final audit accepted docs-only test-count correction (26/26) — three documentation lines only; code/test/baseline unchanged (baseline sha256 f07ae145…), fixed-point snapshot confirmed f10b2334…, zero stale hashes/unchecked boxes. payload=f10b233478ca5f9e5d3691e60d025d47376eca37139c7ad1c6fbb35140e3a65b ownership=whole-files

## Closure Findings

- [x] Fix: `--json` check mode must keep stdout pure parseable JSON even when metrics are below baseline (tightening hints go to stderr or are suppressed under `--json`); add a shrink + `--json` regression test in `scripts/__tests__/check-style-system-ratchet.test.ts`.
- [x] Fix: test-path exclusion in `scripts/style-system-ratchet/collect.mjs` must match shared `isTestFile` substring predicate `/(?:\.test\.|\.spec\.|__tests__|test-support)/` (covers `*.test-support.ts(x)`, `test-support.tsx`, `foo-test-support.ts`, etc.); add fixture proving a `*.test-support.ts` file is excluded; update owner/audit docs wording from `test-support/` to `test-support` substring if needed.
- [x] Proof: after fixes re-run targeted vitest (include new cases), live style-ratchet gate exit 0, live `--json` parseable, and docs/baseline reconciliation; metrics must remain 2468/46/93/2375/2602/43/44 (unless fix legitimately changes and is documented).

## Deferred But Adjudicated
