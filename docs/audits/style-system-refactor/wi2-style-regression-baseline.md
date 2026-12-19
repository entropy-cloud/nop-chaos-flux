# M1-WI2 样式回退基线度量快照（Style Regression Baseline）

> 计划：`docs/plans/style-system-refactor/m1-wi2-style-regression-ratchet-plan.md`
> 扫描器：`scripts/check-style-system-ratchet.mjs`（入口；实现拆为 `scripts/style-system-ratchet/{collect,css-scan,source-scan}.mjs` 以满足 oversized-code-files 门禁，入口 re-export `collectStyleMetrics` / `evaluateStyleRatchet` / `formatSummary`）
> 基线：`scripts/baselines/style-system-ratchet-baseline.json`
> Owner doc：`docs/architecture/styling-system.md` §Style Regression Guard And Migration Metrics (M1-WI2)
> 实测元数据（历史记录，拍摄于 2026-12-17）：`measuredAt=2026-12-17T17:10:29.338Z`，`sourceCommit=837fac3df127136b2de3d34ec76d82a2954c46b5`，`_header.lastUpdated=2026-12-17`（由 `--update-baselines` 写入，非手工填写）。
> 本 WI 只建立度量与护栏，不改任何生产 CSS/TSX/JSON schema 运行行为；基准债务留给 WI3+ 收敛。
>
> **对账状态（2026-12-19，M1-WI17）：historical superseded。** 本文是 WI2 执行时的度量快照。live baseline 现为 `1562/23/34/1862/2565/0/0`（`scripts/baselines/style-system-ratchet-baseline.json`，WI17 重登记且 metrics 未变），已不再等于下方 §1/§3/§4/§6 的旧值；这些旧值只作历史记录保留，不得再被引用为当前值。当前残余账本与门禁定性见 `docs/audits/style-system-refactor/wi17-residual-baseline.md` 与 `docs/architecture/styling-system.md` §Guardrail Settlement And Residual Baseline (M1-WI17)。

## 1. 历史实测 metrics（2026-12-17 快照；已被 WI17 取代）

> 下表是 WI2 拍摄时的值，**不是当前值**。当前 live baseline：`1562/23/34/1862/2565/0/0`（见 WI17 审计与 `scripts/baselines/style-system-ratchet-baseline.json`）。

命令：`node scripts/check-style-system-ratchet.mjs --json`（与 baseline JSON、本表逐项对账）。

| metric                                 | 定义（口径见 §2）                                    | 实测值 |
| -------------------------------------- | ---------------------------------------------------- | -----: |
| `unlayeredCssRules`                    | 不在 `@layer` 内的最外层顶层 style rule 数           |  2,468 |
| `unlayeredCssFiles`                    | 含 ≥1 条未分层顶层 style rule 的 CSS 文件数          |     46 |
| `importantDeclarations`                | 注释/字符串之外 `!\s*important\b` 的出现次数         |     93 |
| `arbitraryUtilityTokens`               | 源码字符串中任意值 utility token 出现次数            |  2,375 |
| `literalColorTokens`                   | CSS + 源码字符串中 hex / 非 var() 颜色函数出现次数   |  2,602 |
| `duplicateGlobalTokenNames`            | 出现在 >1 个产品 CSS 文件中的全局 custom property 名 |     43 |
| `duplicateGlobalTokenExtraDefinitions` | Σ(owner files − 1)，即重复定义的多余份数             |     44 |

扫描面规模：51 个 `.css` 文件（含 `packages/flux-test-server/src/theme/tokens.css`）、3,060 个非 CSS 源文件，共 3,111 个被扫描文件。closure-audit rework 将测试路径排除对齐 shared `isTestFile` 子串谓词（额外排除 29 个零贡献的 `test-support*` 辅助文件），七项 metrics 不变。`unlayeredCssRules` 分布：3 个完全分层文件为 0 条（`packages/flux-react/src/default-spacing.css`、`packages/flux-renderers-basic/src/styles.css`、`apps/playground/src/flow-designer-nodes.css`）；3 个部分分层文件分别为 `apps/playground/src/styles-theme-utilities.css` 4 条、`packages/flux-renderers-graph/src/styles.css` 10 条、`packages/ui/src/styles/base.css` 1 条；另 2 个 CSS 文件无 style rule。

`duplicateGlobalTokenNames`=43、`duplicateGlobalTokenExtraDefinitions`=44 的派生关系：43 个重复名分布在 3 个 owner 文件组，34 个名共享 2 个文件、8 个 `--sidebar*` 名共享 2 个文件、`--radius` 共享 3 个文件 → 34×1 + 8×1 + 1×2 = 44。

## 2. 口径与范围（与计划 Phase 1 逐条一致）

- **文件范围**：仅 `packages/` 与 `apps/` 下递归；排除目录 `node_modules`、`dist`、`.turbo`、`coverage`、`temp`、`test-results`、`.git`；排除测试路径（shared `isTestFile` 同源子串谓词 `/(?:\.test\.|\.spec\.|__tests__|test-support)/`，覆盖 `*.test-support.ts(x)`、`test-support.tsx`、`foo-test-support.ts` 等）。路径一律 posix 相对路径并按字典序输出/累计，保证确定性。
- **CSS 指标**扫描所有剩余 `.css`（含 `packages/flux-test-server/src/theme/tokens.css`）；**字符串指标**扫描剩余 `.ts/.tsx/.js/.jsx/.mjs/.cjs/.json`。静态 CSS 本身不参与 arbitrary utility 扫描。
- **CSS 词法**：块结构解析前移除 `/*...*/` 注释（保留换行）并把字符串字面量内容清空为不可见占位，使其中的 `{`、`}`、`;`、`!important`、颜色都不参与结构/匹配；`url(...)` 括号按普通括号深度处理。
- **`unlayeredCssRules` / `unlayeredCssFiles`**：最小 CSS 块状态机识别块种类。`@layer` 块内（含其内部嵌套的 `@media/@supports/@container` 等）不计；`@media` 等分组 at-rule 内的顶层 style rule 若不在 layer 内照常计；`@keyframes`、`@font-face`、`@property`、`@page`、`@counter-style` 等 opaque at-rule 内部不当作 style rule；原生 CSS 嵌套只计最外层 style rule；`@layer a, b;` 这类语句不产生块也不误计。文件只要 ≥1 条未分层顶层 style rule 即计入 `unlayeredCssFiles`。
- **`importantDeclarations`**：在结构词法处理后的 CSS 上匹配 `/!\s*important\b/gi` 的**出现次数**（不是声明条数），注释与字符串内不计。
- **源码字符串提取**：JS/TS 系列使用既有 devDependency `typescript` 的**parser**（`ts.createSourceFile`，`ScriptTarget.Latest`、`setParentNodes=true`，按扩展名选 `ScriptKind.TS/TSX/JS/JSX`）遍历 AST，只收集 `StringLiteral`（含 JSX 属性字符串）、`NoSubstitutionTemplateLiteral` 与 `TemplateHead`/`TemplateMiddle`/`TemplateTail` 的 `.text` chunk；`RegularExpressionLiteral`、注释、标识符、JSX 文本节点不进入字符串集，因此正则引号/正文撇号不会污染或截断后续字符串。模板 `${...}` 表达式本身不并入 chunk，其内部字符串由 AST 递归收集。字符串按 `.text` 原文处理，不额外 unescape。JSON 用 `JSON.parse` 递归收集对象 key 与字符串 value；解析失败直接报错（不静默跳过）。
- **`arbitraryUtilityTokens`**：对每个提取到的字符串内容按空白切分候选 token，但跟踪方括号/圆括号/引号深度，括号或引号内空白不切分（支持 `[&_[data-slot=form-actions]]`、`[&_svg:not([class*='size-'])]` 等嵌套）；`:` 变体分段同样只在括号深度 0 且引号外切分（括号内的冒号不拆段，因此 `has-[>img:first-child]:pt-0` 与 `bg-[url(data:image/svg+xml;...)]` 保持完整）。满足以下任一条件计 1（同一 token 重复出现按出现次数计，不跨 metric 去重）：
  - 存在由 `:` 分隔的段，段首匹配 `!?-?[a-z][a-z0-9-]*-\[`（如 `text-[13px]`、`bg-[#fff]`、`data-[state=open]:...`、负值 `-mt-[3px]`），且其后存在配对的 `]`；
  - 存在以 `[` 开头的段（token 起始或 `:` 之后），其配对括号体（忽略括号体内引号内容）包含 `&` 或 `:`（如 `[&_svg]:size-4`、`[&_[data-slot=form-actions]]:sticky`、`[mask-type:luminance]`、`hover:[mask-type:luminance]`）。
  - 反例不计：`properties[name]`、`foo[bar]`、CSS 属性选择器 `[data-slot="x"]`、`[aria-orientation='vertical']`、纯 JS 代码（非字符串）。
- **`literalColorTokens`**：计数单位=出现次数，扫描去掉注释/字符串的 CSS 与源码提取字符串：
  - 任意 hex token `#[0-9a-fA-F]{3,8}\b` 计 1（含 `var(--x, #fff)` fallback 与任意值 class 内的 `#fff`）；该正则是**确定性保守 heuristic**，可能命中 5/7 位片段或 `url(#abc)` 片段，WI2 不内联修正该口径，后继按同一 baseline 口径解释。
  - 颜色函数 `rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color|hwb` 的整段平衡括号调用内**不含 `var(`** 时计 1（`hsl(var(--x))`、`hsl(var(--x, ...))`、`oklch(var(--x))`、`color-mix(in hsl, hsl(var(--primary)) 24%, transparent)` 的外层/内层均不计；`rgb(1 2 3 / .5)`、`oklch(0.7 0.1 200)`、`var(--x, rgb(1 2 3))` 中的 `rgb` 计 1）。`color-mix(` 本身不计函数调用；其内部独立字面颜色函数按同一 var 规则计数。`diff-view.css` 的 158 个 `oklch` 字面调用计入。
  - 同一 token 如 `bg-[#fff]` 同时计入 arbitrary 与 literal，允许双重计数，不跨 metric 去重。
- **`duplicateGlobalTokenNames` / `duplicateGlobalTokenExtraDefinitions` / `duplicateGlobalTokens`**：仅扫描产品 CSS（排除 `packages/flux-test-server/**`；其 CSS 仍参与其他 CSS 指标）。块状态机跟踪每条声明的直接选择器 prelude；一条声明视为全局 token 定义当且仅当它在 `@theme` at-rule 块内，或其**subject 复合选择器**是 `:root`（允许 `:root` 带属性/伪类资格，如 `:root[data-theme='classic'][data-mode='dark']`、`:root:not(...)`；不允许 `:root` 后有后代/子代 combinator，如 `:root:not(...) .nop-diff-view`、`:root .foo`，那属于局部作用域）。复合选择器列表逗号分隔中任一 selector 的 subject 满足即可。自定义属性声明 `--name\s*:`（忽略注释/字符串，排除 `var(--x)` 引用与 `@property --x` 声明）。按 token 名分组到 owner 文件集合（同文件多 selector 只算一个文件）；`duplicateGlobalTokenNames` = 出现在 >1 文件的 token 名数量，`duplicateGlobalTokenExtraDefinitions` = Σ(files−1)，`duplicateGlobalTokens` = name → sorted files。`.at-root` 等页面 scope token 与非 root subject 的局部 token 不计。

## 3. 重复全局 token 摘要（来自 baseline `duplicateGlobalTokens`）

- **base palette / radius / shadow / semantic 等 34 名**，owner：`apps/playground/src/styles.css` + `packages/theme-tokens/src/styles.css`：
  `--accent`, `--accent-foreground`, `--background`, `--border`, `--card`, `--card-foreground`, `--chart-1`, `--chart-2`, `--chart-3`, `--chart-4`, `--chart-5`, `--destructive`, `--destructive-foreground`, `--foreground`, `--info`, `--input`, `--muted`, `--muted-foreground`, `--popover`, `--popover-foreground`, `--primary`, `--primary-foreground`, `--radius-lg`, `--radius-md`, `--radius-sm`, `--radius-xl`, `--ring`, `--secondary-foreground`, `--secondary-surface`, `--secondary-surface-hover`, `--success`, `--success-bg`, `--warning`, `--warning-bg`。
- **`--radius`（1 名，3 owner）**：`apps/playground/src/styles-theme-utilities.css` + `apps/playground/src/styles.css` + `packages/theme-tokens/src/styles.css`（该 sample 的 3-way 重复即 2 个 extra definitions）。
- **`--sidebar*`（8 名）**，owner：`apps/playground/src/styles-theme-utilities.css` + `packages/theme-tokens/src/styles.css`：
  `--sidebar`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-ring`。
- 排除项确认：`packages/flux-test-server/src/theme/tokens.css` 是独立 viewer/console 主题，未被计入任何 owner 集合（其 CSS 仍计入 `unlayeredCssRules` 等 CSS 指标）。

## 4. 各 metric 热点文件 Top-N（`collectStyleMetrics().byFile` 导出）

### 4.1 `unlayeredCssRules`（Top 12）

| 文件                                                          | 规则数 |
| ------------------------------------------------------------- | -----: |
| `apps/playground/src/pih-replica/pih-replica.css`             |    226 |
| `apps/playground/src/complex-pages/deepseek-replica.css`      |    168 |
| `apps/playground/src/linear-replica/linear-replica.css`       |    154 |
| `apps/playground/src/complex-pages/shared/replication.css`    |    145 |
| `packages/flux-renderers-ai/src/styles.css`                   |    136 |
| `apps/playground/src/sundial-replica/sundial-replica.css`     |    122 |
| `apps/playground/src/landing-replica/landing-replica.css`     |    120 |
| `apps/playground/src/airtable-replica/airtable-replica.css`   |    119 |
| `packages/spreadsheet-renderers/src/canvas-styles.css`        |    113 |
| `apps/playground/src/notion-replica/notion-replica.css`       |     98 |
| `packages/flux-renderers-content/src/diff-view/diff-view.css` |     95 |
| `packages/flux-test-server/src/theme/tokens.css`              |     95 |

### 4.2 `importantDeclarations`（Top 10，全部有命中的文件）

| 文件                                                                       | 次数 |
| -------------------------------------------------------------------------- | ---: |
| `apps/playground/src/sundial-replica/sundial-replica.css`                  |   41 |
| `apps/playground/src/complex-pages/shared/replication.css`                 |   17 |
| `packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css` |   14 |
| `apps/playground/src/styles.css`                                           |    7 |
| `packages/flow-designer-renderers/src/designer-theme.css`                  |    4 |
| `packages/ui/src/styles/base.css`                                          |    4 |
| `apps/playground/src/styles-theme-utilities.css`                           |    2 |
| `packages/spreadsheet-renderers/src/canvas-styles.css`                     |    2 |
| `apps/playground/src/airtable-replica/airtable-replica.css`                |    1 |
| `packages/flux-renderers-content/src/diff-view/diff-view.css`              |    1 |

### 4.3 `arbitraryUtilityTokens`（Top 12）

| 文件                                                                    | 次数 |
| ----------------------------------------------------------------------- | ---: |
| `apps/playground/src/complex-pages/page-schemas/sundial-settings.json`  |  162 |
| `apps/playground/src/complex-pages/page-schemas/sundial-workbench.json` |  101 |
| `packages/ui/src/components/ui/drawer.tsx`                              |   55 |
| `apps/playground/src/complex-pages/page-schemas/sundial-analytics.json` |   54 |
| `apps/playground/src/pages/performance-table-page.tsx`                  |   46 |
| `packages/ui/src/components/ui/sidebar-layout.tsx`                      |   45 |
| `packages/ui/src/components/ui/navigation-menu.tsx`                     |   44 |
| `packages/ui/src/components/ui/sheet.tsx`                               |   42 |
| `apps/playground/src/pages/home-page.tsx`                               |   39 |
| `apps/playground/src/pages/flux-basic-page.tsx`                         |   37 |
| `apps/playground/src/pages/debugger-lab-page.tsx`                       |   36 |
| `packages/ui/src/components/ui/input-group.tsx`                         |   34 |

### 4.4 `literalColorTokens`（Top 12）

| 文件                                                                    | 次数 |
| ----------------------------------------------------------------------- | ---: |
| `apps/playground/src/complex-pages/page-schemas/sundial-settings.json`  |  165 |
| `packages/flux-renderers-content/src/diff-view/diff-view.css`           |  158 |
| `apps/playground/src/styles.css`                                        |  153 |
| `apps/playground/src/complex-pages/shared/replication.css`              |  123 |
| `apps/playground/src/complex-pages/page-schemas/sundial-workbench.json` |  118 |
| `packages/spreadsheet-renderers/src/canvas-styles.css`                  |   92 |
| `packages/flow-designer-renderers/src/designer-theme.css`               |   91 |
| `packages/theme-tokens/src/styles.css`                                  |   71 |
| `apps/playground/src/linear-replica/linear-replica.css`                 |   57 |
| `apps/playground/src/pages/three-gallery-schemas.tsx`                   |   56 |
| `apps/playground/src/complex-pages/page-schemas/sundial-analytics.json` |   54 |
| `apps/playground/src/sundial-replica/sundial-replica.css`               |   53 |

> 热点仅用于 WI3+ 排序参考，不构成本 WI 的修复范围。`byFile` 由扫描器公开返回（`unlayeredCssRules` / `importantDeclarations` / `arbitraryUtilityTokens` / `literalColorTokens`），不是 baseline JSON 的字段。

## 5. 基线更新政策与后继 WI 约定

- **默认 check 只读**：`node scripts/check-style-system-ratchet.mjs`（`pnpm check:style-system-ratchet`，已接入 `pnpm check`）加载 baseline、扫描 live 树、比较后退出；**不修改任何文件**。任一 metric `current > baseline` 或有新 token 名 / 已有 token 的新 owner 文件 → 退出 1；`current < baseline` 仅打印收紧提示并退出 0。
- **显式重录**：只有 `--update-baselines` 会写 baseline；`--note <text>` 或作者手工在 `_header.reRegistrationNotes` 追加原因（UTC 日期 + metrics delta + 理由）。脚本保留已有 notes，不自造原因。重录时 `metrics` 与 `duplicateGlobalTokens` 是确定性内容；`measuredAt`（完整 ISO UTC）、`_header.lastUpdated`（UTC 日期）、`sourceCommit`（root 内 `git rev-parse HEAD` 成功时的 40 位 SHA，否则 `null`）是运行元数据。
- **schemaVersion 1 固定结构**：`_header.{description,lastUpdated,scope?,reRegistrationNotes?}`、`measuredAt`、`sourceCommit`、`metrics`（必须恰好 7 个键，有限非负数）、`duplicateGlobalTokens`（name → 排序后 owner 文件数组，派生名数量与 extraDefinitions 必须与 metrics 一致）；缺键/多键/非法值/不一致 → 退出 1。`--json` 只输出可 `JSON.parse` 的 `{metrics, duplicateGlobalTokens}`（无额外文本），退出码沿 check/update 语义；`--root <dir>`、`--baseline <file>` 供临时 fixture。
- **WI3–WI17 使用规则**：后续 WI 只允许让计数下降（或持平），不得以“搬移”方式绕过：新增债务需先在计划中登记并解释，不能默认抬高基线；需重登记时按上一条写 reason。更改某样式面前按 WI1 矩阵 §4 补/引用对应视觉基线 tag。迁移顺序与各面族 owner 沿用 WI1 矩阵与 roadmap：WI4 token 单源 → WI7/WI8 UI 控件 → WI9 overlay → WI10 布局/表单默认 → WI11 basic/content/data → WI12 AI → WI13–WI15 其余 renderer/app 面 → 最终 WI17 清零或降至批准的残余基线。
- **residual risk（已知且登记）**：前五类 metric 是 totals-only ratchet，允许在同一 metric 内跨文件搬移（例如把任意值 class 从一个文件改到另一个文件）而总数不变；`duplicateGlobalTokens` 额外按 owner 文件集合检测新增，因此重复 token 的 owner 迁移仍会被抓到。该残余风险由本 WI 接受并在 owner doc 记录，WI3+ 需要通过 review/审计关注文件归属变化。
- **hex heuristic**：见 §2 的 `#[0-9a-fA-F]{3,8}\b` 说明；不是严格的颜色语义解析，WI3+ 不应把该计数当作精确字面颜色清单。

## 6. 验证与对账

> 历史验证快照（2026-12-17/18，当时三处相等）。当前对账：`node scripts/check-style-system-ratchet.mjs --json` = `1562/23/34/1862/2565/0/0`，与 `scripts/baselines/style-system-ratchet-baseline.json` 相等；本文 §1 的旧值不再参与该等式。当前残余逐文件对账由 `scripts/__tests__/check-style-system-ratchet.test.ts` 对 `scripts/baselines/style-system-residual-baseline.json` 执行。

- `pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/check-style-system-ratchet.test.ts`：原 26 个用例（含 `--json` 收紧提示走 stderr 与 `test-support` 子串排除回归；CSS 词法/层/嵌套/opaque/根 selector 语义、AST 字符串/正则/JSX/JSON/.mjs、任意值与颜色策略、baseline schema/ratchet/+1/−1/--json/--note、live 树）全绿；WI17 追加残余 baseline 对账 3 例后共 29 例全绿。
- `node scripts/check-style-system-ratchet.mjs --json` 的 metrics 与 `scripts/baselines/style-system-ratchet-baseline.json` 相等；live 树默认 check 退出 0。临时 baseline 下逐项 +1 的 fixture 用例退出 1（新重复 token 名/新 owner 文件退出 1），逐项 −1 退出 0 并输出收紧提示。
- `pnpm check:wiring-coverage` 退出 0（新 `check:style-system-ratchet` 识别为 wired）、`pnpm check:baseline-line-keys` 退出 0（baseline JSON 无 line-keyed current-state salt）。
- 验证细目与最终 runId / payload 由计划 `## Verification` 与交付协调者维护；本快照不重复抄写大表。
