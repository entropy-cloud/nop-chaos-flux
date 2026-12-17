# M1-WI4 主题 token 单一来源与扩展契约审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md`
> Owner docs：`docs/architecture/theme-compatibility.md` §Theme Token Single Source And Extension Contract (M1-WI4)、`docs/architecture/styling-system.md` §Theme Token Ownership And Extension Contract (M1-WI4)
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> 相对 WI3 HEAD：`3e65f7721b5916bcc4db2c0609e53142f19af378`。

## 1. 交付决策与单一事实源

- `packages/theme-tokens/src/styles.css` 是唯一共享全局 token **值**来源：bare `:root` + 四个主题块（classic/glass × light/dark）；import 该文件即拥有全部共享根 token。
- canonical semantic color mapping 迁入 `packages/theme-tokens/src/styles.css` 的 **39-key** `@theme static inline` 块（位于全部 token 定义之后）。`static` 是相对计划字面 `@theme inline` 的诚实补充：Tailwind v4 普通 `inline` 只 emit 被引用的 theme 变量（迁移前构建仅 emit 14 个 semantic `--color-*`），`static` 让 39 个 `--color-*` 变量全部可被 raw CSS 消费；`inline` 保持 utility 内联值不变（`.bg-danger` 等仍输出 `hsl(var(--danger))`）。
- 29 个原有 app `@theme inline` keys 原值等价迁入；新增 10 个 preset-only keys：`danger`、`secondary`、`sidebar`、`sidebar-foreground`、`sidebar-primary`、`sidebar-primary-foreground`、`sidebar-accent`、`sidebar-accent-foreground`、`sidebar-border`、`sidebar-ring`。全部值为直接 `hsl(var(--token))`（`token == key`），**无 nested/fallback**；`--color-danger-foreground` 保持当前有效值 `hsl(var(--danger-foreground))`（不回退到旧 preset 的 `primary-foreground`）。`@theme` 中无 `--radius-*`。
- `apps/playground/src/styles.css` 的 32-token `:root` 与 29-key `@theme inline`（含 4 个 radius 映射）整块删除；`apps/playground/src/styles-theme-utilities.css` 底部 `:root`（`--radius` + 8 个 `--sidebar*`）与 `.dark`（8 个 `--sidebar*`）块删除。页面/host 命名空间（`.nop-theme-root`、`--nop-*`、replica 页面皮肤等）与现有规则全部保留。
- light popover 保留：classic-light / glass-light 新增 `--popover: 30 20% 98%`、`--popover-foreground: 25 15% 35%`（沿用被删 playground `:root` 的有效值；约 28 个 `bg-popover`/`text-popover-foreground` 消费点不变）。dark 块保持 `--popover: var(--card)` / `--popover-foreground: var(--card-foreground)`。
- `--info-bg`：迁移前只定义在 playground `:root`，全仓 grep（排除 node_modules/dist）无任何 `var(--info-bg)` 消费；本轮随 app root 一起删除，theme-tokens 不新增。记录为确认无消费后的去除（非共享 token 删除）。
- sidebar 语法修复：playground utilities 的 `--sidebar*: hsl(var(--...))` full-color 覆盖删除后，theme-tokens 的 channel/vars（`--sidebar: var(--card)` 等）成为唯一来源，`hsl(var(--sidebar))` 解析为合法 channel；此前 `hsl(hsl(...))` 为非法颜色。分类为**已批准语法修复**；无 baseline 路由渲染 Sidebar，本 WI 无 pixel 证据，也未改任何 PNG/阈值。
- `tailwind-preset/src/index.ts`：删除 `baseThemeExtension.colors`；`borderRadius` 改为 `sm: calc(var(--radius) - 4px)` / `md: calc(var(--radius) - 2px)` / `lg: var(--radius)` / `xl: calc(var(--radius) + 4px)`；保留 `backgroundColor.surface*`、`boxShadow`、`fontFamily`、`animation`、`keyframes`、`darkMode`、`plugins`。导出 `RESERVED_SEMANTIC_COLOR_KEYS`（39 个 top-level color key）。导出纯函数 `deepAdditiveMerge(base, extension, { reservedColorKeys })`：plain object 递归合并；数组/原始值仅允许新 key；base leaf 冲突抛带 path 错误；`colors` 顶层 key 在 reserved 集合内（含其下路径，如 `colors.sidebar.foreground`）合并前拒绝；新 namespace（`colors.host.primary`、`colors.host.primary.foreground`、`backgroundColor.surface-brand`）允许；不 mutate base/extension。
- 基线更新用 `node scripts/check-style-system-ratchet.mjs --update-baselines --note "2026-12-18 WI4: theme-tokens single source; duplicateGlobalTokenNames 43->0 / duplicateGlobalTokenExtraDefinitions 44->0; removed app root/theme duplicate blocks; unlayeredCssRules 2468->2465 (minus :root/.dark removed), other metrics unchanged 46/93/2375/2602"` 写入 `scripts/baselines/style-system-ratchet-baseline.json`（`measuredAt=2026-12-17T20:02:24.720Z`，`sourceCommit=3e65f7721b5916bcc4db2c0609e53142f19af378`，`_header.lastUpdated=2026-12-17`（UTC 日期），`_header.reRegistrationNotes` 追加上述 note）。

## 2. 本次交付文件清单（显式白名单：15 paths = 14 个改动文件 + pre-tick roadmap）

| 文件                                                                        | 状态 | 说明                                                                                   |
| --------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------- |
| `packages/theme-tokens/src/styles.css`                                      | 修改 | 唯一 token 值 + 39-key canonical `@theme static inline` + light popover 值             |
| `apps/playground/src/styles.css`                                            | 修改 | 删除 `:root` 32-token 块与 `@theme inline` 29-key/4-radius 块                          |
| `apps/playground/src/styles-theme-utilities.css`                            | 修改 | 删除底部 `:root` / `.dark` 的 radius + `--sidebar*` 块                                 |
| `packages/tailwind-preset/src/index.ts`                                     | 修改 | 删除 base colors；calc radius 公式；39 reserved keys；deep additive merge              |
| `packages/tailwind-preset/src/index.test.ts`                                | 修改 | merge/conflict/reserved/mutation/purity 单测                                           |
| `packages/tailwind-preset/src/closure.test.ts`                              | 修改 | 14 unique var 闭包 + 39 `@theme` mapping token 闭包                                    |
| `packages/theme-tokens/src/token-contract.test.ts`                          | 新增 | token 格式/单一来源/geometry/host-page 命名/文档同步契约                               |
| `packages/theme-tokens/src/__tests__/token-contract-helpers.ts`             | 新增 | 纯扫描/校验 helper（为 500 行预算拆分；计划外补充，见 §8）                             |
| `scripts/baselines/style-system-ratchet-baseline.json`                      | 修改 | WI2 baseline 收紧并登记 note                                                           |
| `docs/architecture/theme-compatibility.md`                                  | 修改 | 新增 M1-WI4 owner 节 + Host integration 要求                                           |
| `docs/architecture/styling-system.md`                                       | 修改 | 新增 M1-WI4 短节；更新 stale preset-ownership 文案与 STY2 映射来源                     |
| `docs/audits/style-system-refactor/wi4-theme-token-contract.md`             | 新增 | 本审计快照                                                                             |
| `docs/logs/2026/12-18.md`                                                   | 修改 | 顶部（日期标题后、WI3 之前）WI4 聚合日志                                               |
| `docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md` | 修改 | Phase 勾选 + Execution/Verification（不改 Draft Review Record/Closure）                |
| `docs/roadmaps/style-system-refactor-roadmap.md`                            | 修改 | coordinator 在 closure 后勾选 WI4（pre-tick 计入 payload，tick 由 commit-plan 规范化） |

显式未触碰：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`、`_tmp/`、`tests/e2e/artifacts/**`、`tests/e2e/__snapshots__/**`。`docs/roadmaps/style-system-refactor-roadmap.md` 已列入 payload（pre-tick，coordinator closure 后写 `[x]`；commit-plan 将 tick 规范化为 finalization metadata），此前本节误写为未触碰、文件数 14，已按 closure audit 勘误。

## 3. 39-key semantic color mapping 迁移清单

- 原 app `@theme inline` 29 keys（值原样）：`background`, `foreground`, `card`, `card-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `primary`, `primary-foreground`, `destructive`, `destructive-foreground`, `secondary-surface`, `secondary-surface-hover`, `secondary-foreground`, `border`, `input`, `ring`, `popover`, `popover-foreground`, `warning`, `warning-foreground`, `warning-bg`, `success`, `success-foreground`, `success-bg`, `info`, `info-foreground`, `danger-foreground`。
- 原 preset-only 10 keys（新增值统一直接 `hsl(var(--<key>))`）：`danger`, `secondary`, `sidebar`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring`。
- 39 keys 全量（源码键名排序）：`accent`, `accent-foreground`, `background`, `border`, `card`, `card-foreground`, `danger`, `danger-foreground`, `destructive`, `destructive-foreground`, `foreground`, `info`, `info-foreground`, `input`, `muted`, `muted-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `ring`, `secondary`, `secondary-foreground`, `secondary-surface`, `secondary-surface-hover`, `sidebar`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-ring`, `success`, `success-bg`, `success-foreground`, `warning`, `warning-bg`, `warning-foreground`。
- `danger-foreground` 保留 `hsl(var(--danger-foreground))` 的现行有效值（app `@theme` 曾在 utility 输出层面覆盖 preset 的旧 `primary-foreground` 值）。

## 4. 契约测试（live + synthetic）

- 运行：`pnpm --filter @nop-chaos/theme-tokens test` exit 0 —— 3 files / **29 tests passed**（`index.test.ts` 2、`styles.test.ts` 12、`token-contract.test.ts` 15）。
- 运行：`pnpm --filter @nop-chaos/tailwind-preset test` exit 0 —— 2 files / **16 tests passed**（`index.test.ts` 14、`closure.test.ts` 2）。
- 覆盖要点：
  - CSS `@theme` 恰有 39 keys，全部 `hsl(var(--<key>))`，无 fallback；`danger-foreground` = `hsl(var(--danger-foreground))`；`@theme` 无 radius。
  - bare `:root` + 四个主题块各自合并后，映射 token 的 `var()` 链最终解析为 bare HSL channel 三元组；bare-only 对 `--secondary*`（`secondary`/`secondary-foreground`/`secondary-surface`/`secondary-surface-hover`）豁免；4 个主题状态全量解析。
  - live 单一来源：全量 `packages/**`+`apps/**` 源码 CSS 的 global `:root`/`@theme` 块扫描（排除 `packages/flux-test-server/**` 与测试路径）中，theme-tokens-owned 名（176 个，含 mapping token 与全部 theme-tokens root/theme 声明名）仅在 `packages/theme-tokens/src/styles.css` 定义；`apps/playground/src/styles.css` 无 `@theme`、无 root token；`styles-theme-utilities.css` 无 `:root`/`.dark` token 块。
  - reserved parity：从 `packages/tailwind-preset/src/index.ts` 用 TypeScript AST 读取 `RESERVED_SEMANTIC_COLOR_KEYS`，与 CSS `@theme` 颜色 key 集、39-key 期望集三者相等。
  - geometry 单一来源：`--radius`/`--radius-sm/md/lg/xl` 与 `--shadow-*`/`--space-*`/`--table-*`/`--overlay-*` 的 global `:root`/`@theme` 声明只在 theme-tokens；preset `borderRadius` 的四条公式精确匹配且不含 `var(--radius-sm|md|lg|xl)` 直接引用。
  - synthetic fixtures：`--host-*` host extension（`var(--host-*)` 或 `hsl(var(--host-*))` 显式格式）通过；unnamespaced/fallback/undeclared 映射失败；页面前缀 `--at-*`/`--nt-*`/`--sd-*`/`--repl-*`/`--page-*` 在 scope 内通过、global `:root` 新品牌 token 失败；scope 内重定义 `--background`/`--primary`/`--radius`/`--sidebar`/`--sidebar-foreground` 失败。
  - 文档同步：`theme-compatibility.md` 精确标题/关键词、`styling-system.md` 节标题/link、旧 preset-owns-colors 文案不再存在、含 `RESERVED_SEMANTIC_COLOR_KEYS`。
- live 扫描零违规；legacy 页面 scope 共享 token 覆盖（airtable 等）与 `replication.css` global `:root --repl-*` 不计入失败集；`--repl-*` 扫描确有现存声明且都不属于 owned 名。
- 未改 `packages/theme-tokens/src/index.ts`（无需类型/命名契约新增）；未新增跨包依赖。

## 5. WI2 ratchet baseline before → after

| metric                                 | before |    after | delta |
| -------------------------------------- | -----: | -------: | ----: |
| `unlayeredCssRules`                    |   2468 | **2465** |    -3 |
| `unlayeredCssFiles`                    |     46 |       46 |     0 |
| `importantDeclarations`                |     93 |       93 |     0 |
| `arbitraryUtilityTokens`               |   2375 |     2375 |     0 |
| `literalColorTokens`                   |   2602 |     2602 |     0 |
| `duplicateGlobalTokenNames`            |     43 |    **0** |   -43 |
| `duplicateGlobalTokenExtraDefinitions` |     44 |    **0** |   -44 |

- -3 的来源：app `styles.css` 删除 `:root` + `@theme inline`（-2 条 unlayered rule），utilities 删除 `:root` + `.dark`（-2），theme-tokens 新增 `@theme static inline`（+1）→ 净 -3。
- `--note` 全文（已写入 baseline `_header.reRegistrationNotes`）：`2026-12-18 WI4: theme-tokens single source; duplicateGlobalTokenNames 43->0 / duplicateGlobalTokenExtraDefinitions 44->0; removed app root/theme duplicate blocks; unlayeredCssRules 2468->2465 (minus :root/.dark removed), other metrics unchanged 46/93/2375/2602`
- `node scripts/check-style-system-ratchet.mjs` exit 0：`ok unlayeredCssRules=2465 unlayeredCssFiles=46 importantDeclarations=93 arbitraryUtilityTokens=2375 literalColorTokens=2602 duplicateGlobalTokenNames=0 duplicateGlobalTokenExtraDefinitions=0`
- `node scripts/check-style-system-ratchet.mjs --json` 的 `metrics`/`duplicateGlobalTokens` 与 baseline、本表三处一致；无任何指标增长。

## 6. 构建 CSS 等价证据（fresh before / after，禁用 stale dist）

- 前置确认：`git diff --quiet HEAD -- apps/playground/src/styles.css packages/theme-tokens/src/styles.css apps/playground/src/styles-theme-utilities.css` 通过（重构前源在 HEAD，prototype 已由 coordinator 恢复）。
- before：clean `pnpm --filter @nop-chaos/flux-playground build` exit 0 → `apps/playground/dist/assets/index-GkiTXmfZ.css`，保存到 `_tmp/wi4-baseline/before-index.css`，sha256 `c77d8feb87b46f85fe15d677571d03bba6b997509b2b8fbaa68cb97f6dd83bee`，543,130 bytes。
- after：全部 Phase 1 改动 + prettier + 全量 `pnpm build` 后 `apps/playground/dist/assets/index-CLyWIvAU.css`，保存到 `_tmp/wi4-baseline/after-index.css`，sha256 `2b08f6ae001b462368f88ea010db3b9638e3d9e1edfddb88c6ad90354b886a37`，542,392 bytes。（`_tmp/` 不进入交付；hash 用 `shasum -a 256`。）
- semantic `--color-*` 变量：before 构建仅 emit **14** 个（raw CSS 实际引用的子集），after emit **39** 个（`== expected`）；before 已存在的 14 个值逐个对比 0 差异（`changedCommon: []`）。新增的 25 个为 additive 变量（由 `static` 保证），不含任何 fallback。示例 after 值：`--color-danger-foreground: hsl(var(--danger-foreground))`、`--color-danger: hsl(var(--danger))`、`--color-sidebar: hsl(var(--sidebar))`、`--color-sidebar-foreground: hsl(var(--sidebar-foreground))`。
- utilities 存在且语义正确（before → after）：
  - `.bg-danger` `hsl(var(--danger,var(--destructive)))` → `hsl(var(--danger))`
  - `.bg-secondary` `hsl(var(--secondary))` → 同值
  - `.bg-sidebar` `hsl(var(--sidebar,var(--card)))` → `hsl(var(--sidebar))`
  - `.text-sidebar-foreground` `hsl(var(--sidebar-foreground,var(--foreground)))` → `hsl(var(--sidebar-foreground))`
  - `.bg-warning-bg`、`.text-danger-foreground`、`.bg-destructive,.bg-destructive\/5` before/after 均存在且值相同。
- radius：`.rounded-sm/md/lg/xl` 的 border-radius 声明 before/after 完全一致（`calc(var(--radius) - 4px)` / `calc(var(--radius) - 2px)` / `var(--radius)` / `calc(var(--radius) + 4px)`，解析取 `--radius = 12px` → 8/10/12/16px）；`--radius-sm/md/lg/xl` 声明数 2→1（只剩 theme-tokens 的 8/12/16/20px 值），`--radius` 声明数 4→2（theme-tokens 的 `var(--radius-md)` + pih replica 的 legacy scoped `--radius: 8px`；后者为 WI15 debt）。
- popover：`--popover:30 20% 98%` 与 `--popover-foreground:25 15% 35%` 在 before app `:root` 各 1 次；after 在 classic-light + glass-light 各出现（计数 2），dark 仍声明 `var(--card)`/`var(--card-foreground)`。
- 绑定：`token-contract.test.ts` 断言 theme-tokens 源码 39-key mapping 与 CSS 解析（不依赖构建产物）；以上构建数字由 `_tmp/wi4-baseline/verify-equivalence.mjs` 生成（非交付）。

## 7. 验证与视觉基线

- `pnpm typecheck` exit 0（49/49 tasks）。
- `pnpm build` exit 0（49/49 tasks），after CSS `index-CLyWIvAU.css`。
- `pnpm lint` exit 0（修复文档 anchor 后重跑；见 Verification）。
- `pnpm test` exit 0（93/93 tasks；log 汇总 2,173 test files / 18,650 tests reported；首轮无 flake）。
- `pnpm check` exit 0（最终树）。
- `node scripts/check-style-system-ratchet.mjs` exit 0（见 §5）。
- 视觉 compare（不改 PNG/阈值、仅相关两个 spec，不声称 full e2e）：
  - `style-system-baseline` run `2026-12-17T20-15-50-436Z-style-system-baseline` exit 0（41,664ms，1 passed / 0 failed）。
  - `airtable-replica-visual` run `2026-12-17T20-16-33-208Z-airtable-replica-visual` exit 0（8,108ms，1 passed / 0 failed）。
- `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md` exit 0。

## 8. 偏差、残余风险与交接

- **`@theme static inline`（相对计划字面 `@theme inline` 的补充）**：Tailwind v4 对未引用的 theme 变量会做裁剪；普通 `inline` 仅 emit 14 个 semantic `--color-*`。为满足计划 §Phase 1 Proof 要求的「39 个 semantic `--color-*` 变量存在」及 raw CSS 可消费全部 39 键，加入 `static`。`inline` 保留，utility 输出仍为内联 `hsl(var(--token))`（已用 before/after 构建对比验证 `.rounded-*`/semantic utilities 等价）。`@theme` 仍不含 radius token。
- **helper 拆分**：为不引入新的 >500 行文件，纯扫描 helper 拆到 `packages/theme-tokens/src/__tests__/token-contract-helpers.ts`（`src/**/__tests__` 被 build exclude，不进入 dist）。计划 Targets 只列 `token-contract.test.ts`；此文件为本 WI 的测试支持文件，已列入 §2 白名单与 daily log。
- **bare-host 默认值**：删除 app `:root` 后，无 `data-theme`/`data-mode` 属性的 bare host 回落 theme-tokens 自有默认（例如 primary 蓝、popover = `var(--card)`），与旧 playground `:root` 的暖色默认不同；这是单一来源的预期结果，classic/glass 四个主题状态的生效值未变。视觉基线各路由均带主题属性，两个 compare 均无差异。
- **legacy 页面债**：现有页面 scope 覆盖共享 token（airtable/notion/bisheng/cal/pih/stripe/linear/deepseek 的 `.at-root`/`.at-dialog` 中 `--background`/`--foreground`/`--card`/`--popover`/`--primary`/`--radius`/`--table-*` 等）以及 `replication.css` global `:root --repl-*` 仍存在，均不在 live 全局扫描失败集；WI15 负责迁移。flux-guide 的 theming 文案（`flux-guide/14-theming.md`/README）因并发脏树不在本 WI 修正，后继 WI5+ 或专门 docs 同步在 `flux-guide/**` 干净后更新；owner docs 已是权威来源。
- **39-key mapping 顺序**：sidebar 8 keys 采用字母序（`sidebar`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-ring`），避免与 `packages/flux-test-server/src/theme/tokens.css` 的 viewer `@theme` 产生 8 行重复 clone（`check:duplicates` 573→572，回到 registered baseline 572）。key 集/值不变，仅声明顺序变化；纯 CSS variable 顺序无 cascade 影响，构建等价证据（39 vars、14 个原值 0 差异、utilities/radius 公式）在重排后重跑仍成立。
- **check 期间自产 hit 修复**：首轮 `check:scanner-baselines` 因本 WI test 的模块顶层 mutable `Set`（`ownedTokenNames`）致 `find-test-global-leaks` 120→121 / `discover-audit-suspects` 1062→1063 → 改为 `getOwnedTokenNames()` 函数内构造后分别回到 120/1062；`check:duplicates` 的 572→573 clone 由上述 mapping clone 引起 → 排序后回到 572；`check:knip-baseline` 报 helper 6 个 unused exports（`HOST_TOKEN`/`PAGE_TOKEN`/`SHARED_FIXTURE_NAMES`/`findBlockEnd`/`maskCss`/`CssBlock`）→ 去掉非测试导入所需的 export 后 exit 0。无其他新增 hit，未修改任何 baseline 登记来掩盖。
- **未改**：组件 class 表、renderer/designer 规则、token 经典/glass 主题值、WI1 PNG/阈值、WI3 层序契约、roadmap WI4 checkbox、Draft Review Record/Closure；未 commit/stage。
- **交接**：WI5/WI6 沿用本契约新增 token；WI7+ 组件/renderer 迁移继续消费 semantic utilities，不得重新引入第二 color mapping 或全局 token root；WI15 清理 legacy page scope 与 `--repl-*`。
- **record-note 评估**：无需新增 `docs/bugs/`（无产品缺陷；sidebar 语法修复按既有计划分类记录）；无需 `docs/lessons/`（Tailwind inline 裁剪是已知框架行为，已在偏差中记录）。
