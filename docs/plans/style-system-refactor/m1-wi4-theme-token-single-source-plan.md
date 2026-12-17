---
status: active
mission: style-system-refactor
work-item: M1-WI4
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI4 主题 token 单一来源与扩展契约

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI4；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §4.3 / §6
> Related: WI1/WI2/WI3 交付（`837fac3df` / `322b8a251` / `3e65f7721`）；WI3 层序契约见 `docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md`

## Current Baseline

- WI4 前置：WI3 已固定 `@layer properties, theme, base, components, skin, utilities` 与 owner 契约；WI2 当前 baseline `unlayeredCssRules=2468 / unlayeredCssFiles=46 / importantDeclarations=93 / arbitraryUtilityTokens=2375 / literalColorTokens=2602 / duplicateGlobalTokenNames=43 / duplicateGlobalTokenExtraDefinitions=44`。
- **重复 token 来源**（WI2 实测）：43 个重复全局 custom-property 名 / 44 个 extra owner 定义，来自 `theme-tokens` 与 `apps/playground/src/styles.css` 的 `:root`/`@theme inline`（31 个 app-root 共享名 + 4 个 `--radius-*` + 8 个 `--sidebar*`）及 `styles-theme-utilities.css` 的 `:root`/`.dark` 块。另：`@theme inline` 的 29 个 `--color-*` 颜色映射与 `tailwind-preset` 的 32 个 flattened `colors` key 构成第二映射源，两者并集 **39 个 semantic color key**；当前有效值中 `danger-foreground` 来自 app `@theme`（`hsl(var(--danger-foreground))`）而非 preset（`primary-foreground`）。
- **删除 app token 块前必须保留有效视觉值**：theme-tokens 的 classic-light / glass-light 块缺 `--popover` / `--popover-foreground`，当前由 app `:root` 的 `30 20% 98%` / `25 15% 35%` 生效（约 28 个 `bg-popover`/`text-popover-foreground` 消费点）；必须把该两值加入两个 light theme 块。`--info-bg` 仅定义于 app `:root` 且全仓无消费，可去除并记录；其余共享 token 在 theme-tokens 有效解析（`--radius` 保持 12px）。sidebar 当前在 utilities `:root`/`.dark` 被覆盖为 full color `hsl(var(--card))`，与 preset `hsl(var(--sidebar…))` 嵌套成非法颜色；移除覆盖后由 theme-tokens channel/vars 解析为合法 channel（契约修复；无 baseline 路由渲染 Sidebar，审计记录为已批准语法修复/无 pixel 证据）。
- **Tailwind 映射双源**：`apps/playground/src/styles.css` 的 `@theme inline` 生成 `--color-*` CSS 变量与部分 utility；`packages/tailwind-preset/src/index.ts` 的 `baseThemeExtension.colors` 也映射同一批 semantic colors，`borderRadius` 映射为 `var(--radius-*)`，而 playground `@theme inline` 用 `calc(var(--radius) ± …)`（当前构建 `.rounded-sm/md/lg/xl` 即 8/10/12/16px）。实测移除 `@theme inline` 会让 raw CSS 依赖的 `--color-*` 变量消失、`bg-warning-bg` 等缺失、`rounded-md` 变 `var(--radius-md)`（12px），所以必须先把 canonical 映射迁到 owner 再删 app 重复块，并用构建/视觉基线验证。
- `tailwind-preset` 当前 `mergeThemeExtension` 只做一层浅合并（嵌套 `colors.host` 仅靠不冲突才成功；嵌套覆盖会替换整块），无 additive/conflict 校验测试；`HostTokenExtension`/`defineHostTokenExtension` 仅做类型辅助。
- raw CSS 消费者仍使用 `var(--color-muted|primary|success|warning|destructive|...)`（例如 scheduling calendar/barcode-input），迁移后这些 `--color-*` 变量必须继续由 theme-tokens 的 canonical `@theme static inline` 生成。
- 工作树共享约束：`flux-guide/**`、`docs/skills/ui-ux-audit-prompt.md`、`knip.json` 的并发 flux-guide hunk、`.zcode/`、临时 `zz-flux-guide-probe.test.tsx` 均不属于本 WI；交付用显式路径白名单。

## Goals

- 把全部共享全局 token **值**收敛到唯一 owner `packages/theme-tokens/src/styles.css`（bare `:root` + 4 个主题块 + canonical `@theme static inline` 颜色映射）；产品 app CSS 不再声明共享 token 根/重复 palette/radius/sidebar。
- 固定 token 分类/命名/颜色格式契约：HSL-channel token 只能被 `hsl(var(--x))` 消费（主题块解析后必须是 `H S% L%` 通道三元组）；surface/overlay 等 full-color token 以完整 CSS 颜色消费（`var(--x)`），不得被 `hsl()` 二次包裹；**新** host/page skin 扩展必须 namespace（host 用 `--host-*`，page/skin 用页面自有前缀如 `--at-*`/`--nt-*`/`--sd-*`/`--repl-*`/`--page-*`），只在 scope 内声明；新扩展不得重新定义共享 base token 名。现有页面 scope 皮肤（如 `airtable-replica.css` / `notion-replica.css` / `bisheng` / `cal` / `pih` / `stripe` / `linear` / `deepseek` 的 `.at-root, .at-dialog { --background …; --foreground …; --card … }` 等）以及 `replication.css` global `:root --repl-*` 属于已存在 legacy 债务，保留不迁移，由 WI15 收口；live 契约扫描只约束 global `:root`/`@theme` 的 theme-tokens-owned 名，不宣称 live 页面 scope 已合规。
- 圆角等几何 token 唯一来源：只由 `theme-tokens` 定义 `--radius`/`--radius-*`；`tailwind-preset` 的 `borderRadius` 使用与现行视觉等价的 `calc(var(--radius) ± …)` 映射（不重复声明 token，不改变当前 utility 输出）。
- Tailwind 映射单一来源：颜色映射从 app `@theme inline` 迁入 `theme-tokens`（canonical `@theme static inline`，供 Tailwind v4 生成 `--color-*` 变量与 utility）；canonical color mapping 是 29 个现行 key + 10 个 preset-only key（`danger`, `secondary`, `sidebar`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring`）的 **39-key 并集**，全部用直接 `hsl(var(--token))` 形式；`tailwind-preset` 的 JS base theme 不再重复 semantic colors，且 `createNopTailwindPreset(extension)` 对 `colors` 下任何 reserved semantic key（flat 或 nested）都拒绝；延展采用**深度、additive、无冲突、无 mutation** 合并：plain object 递归合并，extension 只能新增新 namespace/key（如 `colors.host.accent`、`backgroundColor.surface-brand`），覆盖 base leaf 或 reserved color key 抛带 path 错误；数组替换仅限新 key。
- 落地可执行契约测试（theme-tokens 格式/单一来源 + preset 合并/扩展 + 文档同步）、审计快照与 daily log；通过 WI2 ratchet 合理下降新 baseline（duplicate token → 0，unlayered 规则按删除块数下降）并保持 WI1 视觉基线无回退。
- 不修改组件 class 表、renderer/designer 规则、token 视觉值、WI1 PNG/阈值；不改 WI3 层序契约。

## Non-Goals

- 不做 WI5 控件尺寸/密度/字段排版 token，不做 WI6 Portal 主题继承，不做 WI7–15 组件/渲染器/页面迁移。
- 不重命名现有页面品牌 token（`--at-*`/`--nt-*`/`--sd-*` 等保留）；不强制页面/主题迁移到 `@layer skin`（层迁移属 WI13/WI15）。
- 不改变现有主题值/主题切换属性/`data-mode` 契约；不新增主题注册表/JS ThemeProvider。
- 不删除未使用但可能被外部宿主消费的共享 token（除确认无引用的 `--info-bg` 外；不确定者在契约测试中保留/迁移）。
- 不修改 `tailwind.config.ts` 的结构（继续 `presets: [nopTailwindPreset]`）与 playground 主题切换实现。
- 不清理既有 `!important`/unlayered 页面债（除本 WI 移除的重复根 token 块）；不触碰并发 flux-guide/knip 共享文件。

## Task Route

- Type: `architecture change`（token 单一来源 + preset 扩展合并契约 + 测试/文档；无视觉意图变化）
- Owner Docs: `docs/architecture/theme-compatibility.md`、`docs/architecture/styling-system.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi4-theme-token-contract.md`
- Related: `packages/theme-tokens/src/styles.css`、`packages/tailwind-preset/src/index.ts`、`docs/audits/style-system-refactor/wi2-style-regression-baseline.md`（历史快照，不改写）
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree/并发排除同上；任何时刻 `knip.json` 不进入本 WI payload（并发 flux-guide hunk）；不要修改 `flux-guide/**`/`docs/skills/ui-ux-audit-prompt.md`/`.zcode/`/`zz-flux-guide-probe.test.tsx`。
- 视觉验证：dev server `http://127.0.0.1:4175`；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`；不修改 PNG/阈值。
- 交付前格式化：changed md/json/css 用 `pnpm exec prettier --write`，changed ts/tsx 用 `pnpm exec eslint --fix`；coordinator 写完 receipt 后再 prettier-check；不得绕过 hook。
- 离线无网络：lockfile 若无需变更则不要动；pnpm 依赖不新增。

## Phase 1 — 单一来源落地：theme-tokens canonical mapping、app 去重、preset 映射/合并

Targets: `packages/theme-tokens/src/styles.css`、`packages/theme-tokens/src/index.ts`（仅在需类型/命名契约时）、`apps/playground/src/styles.css`、`apps/playground/src/styles-theme-utilities.css`、`packages/tailwind-preset/src/index.ts`、`scripts/baselines/style-system-ratchet-baseline.json`

- [x] Add: `packages/theme-tokens/src/styles.css` 成为唯一共享全局 token 值源：
  - 移除 `apps/playground/src/styles.css` 的 `:root { ... }` 32-token 块与整个 `@theme static inline { ... }` 块；移除 `apps/playground/src/styles-theme-utilities.css` 底部 `:root { --radius; --sidebar* }` 与 `.dark { --sidebar* }` 块。保留所有页面/host 命名空间 token（`.nop-theme-root`、`[data-mode='dark'] .nop-theme-root` 的 `--nop-*` 等）及 `.nop-card`/工具类等现有规则；不移除任何页面专属 selector/样式。
  - 核对原 playground `:root` 的 32 个 token 在 theme-tokens 的 bare `:root` + 4 个主题块各自有效解析：除 `--info-bg`（全仓 grep 无消费，可去除并记录）外全部已覆盖；classic-light 与 glass-light 两块需补 `--popover: 30 20% 98%;`、`--popover-foreground: 25 15% 35%;`（沿用 app `:root` 现行有效值，防止 popover 约 28 个消费者变回 bare 值）；其余保持 theme-tokens 现有经典/glass 主题值，不得改变默认视觉。
  - 把 playground `@theme inline` 的 29 个 semantic color 映射**原值**与 preset-only 的 10 个 key 全部迁入 `packages/theme-tokens/src/styles.css` 的 canonical `@theme static inline { ... }` 块（放在 token 定义之后；Tailwind v4 从 `@import '@nop-chaos/theme-tokens/styles.css'` 处理，已由原型 build 验证；39-key 并集见 Goals；新增 10 key 值用直接 `hsl(var(--token))`：`--color-danger: hsl(var(--danger))`、`--color-secondary: hsl(var(--secondary))`、`--color-sidebar: hsl(var(--sidebar))`、`--color-sidebar-foreground: hsl(var(--sidebar-foreground))`、`--color-sidebar-primary: hsl(var(--sidebar-primary))`、`--color-sidebar-primary-foreground: hsl(var(--sidebar-primary-foreground))`、`--color-sidebar-accent: hsl(var(--sidebar-accent))`、`--color-sidebar-accent-foreground: hsl(var(--sidebar-accent-foreground))`、`--color-sidebar-border: hsl(var(--sidebar-border))`、`--color-sidebar-ring: hsl(var(--sidebar-ring))`；`--color-danger-foreground` 保持现行有效值 `hsl(var(--danger-foreground))`（非 preset 旧值 `primary-foreground`）；不得把 `hsl(var(--sidebar, var(--card)))` 等 nested fallback 带入 canonical（theme-tokens 提供所有 sidebar token）。`--radius-*` 不写入 `@theme inline`（由 preset `borderRadius` 映射承担，避免重复定义与视觉变化）。不得把 `@theme inline` 留在 app 源（app 仅 import theme-tokens）。
  - `styles-theme-utilities.css` 的 `--sidebar*` full-color 覆盖不得回流；`theme-tokens` 的 `--sidebar*`（channel/vars）为唯一来源，移除 app 覆盖后 `hsl(var(--sidebar*))` 解析为合法 channel（此前为 nested `hsl(hsl(...))` 非法值；审计按已批准语法修复记录）；`--radius` 只在 theme-tokens 定义（保持解析 12px）。
- [x] Fix: `packages/tailwind-preset/src/index.ts`：
  - 删除 `baseThemeExtension.colors`（semantic color utilities/CSS vars 由 theme-tokens canonical `@theme static inline` 提供；避免双源）；保留 `backgroundColor.surface*`、`boxShadow`、`fontFamily`、`animation`、`keyframes`、`darkMode`、`plugins`。
  - `borderRadius` 改为现行视觉等价公式：`sm: 'calc(var(--radius) - 4px)'`、`md: 'calc(var(--radius) - 2px)'`、`lg: 'var(--radius)'`、`xl: 'calc(var(--radius) + 4px)'`（替代 `var(--radius-sm/md/lg/xl)`），使删掉 app `@theme inline` 后 `.rounded-*` 输出与重构前一致（8/10/12/16px）。
  - 在 preset 中定义/导出 `RESERVED_SEMANTIC_COLOR_KEYS`（39 个 canonical **top-level color key**，测试与 theme-tokens CSS `@theme static inline` 的 key 集合对账；不新增跨包依赖）：`createNopTailwindPreset(extension)` 对 `colors` 的 reserved 顶层 key 直接赋值（如 `colors.primary`、`colors['secondary-surface']`）或落在 reserved 顶层 key 之下的路径（如 `colors.sidebar.foreground`，因 `sidebar` reserved）抛 reserved-key 错误，即使 `baseThemeExtension.colors` 已移除；新 namespace 下的路径（如 `colors.host.primary`、`colors.host.primary.foreground`）允许新增。
  - 重写 `mergeThemeExtension` 为纯函数 `deepAdditiveMerge(base, extension, { reservedColorKeys })`（导出供测试）：plain object 递归合并；数组/原始值仅允许设置**不存在**的 key；extension 任何与 base 已有 leaf/key 冲突的路径抛带 JSON path 错误（如 `backgroundColor.surface` 覆盖）；`colors` 下任何 reserved 39-key 冲突在合并前抛错；不 mutate `base`/`extension`；新增 `colors.host.*`/`backgroundColor.surface-brand` 成功。`createNopTailwindPreset(extension)` 继续返回 `darkMode + theme.extend merged + plugins`。
- [x] Proof: 基线采集禁用当前 `apps/playground/dist`（可能残留原型/旧构建，`rounded-md` 可见 `var(--radius-md)` 12px 误差）；executor 先确认 `apps/playground/src/styles.css`/`packages/theme-tokens/src/styles.css` 已恢复为重构前 HEAD 源，再跑一次 clean `pnpm --filter @nop-chaos/flux-playground build` 把新产出的 `index-*.css` 保存到 `_tmp/wi4-baseline/`（含 hash/关键片段）作为 before；应用 Phase1 改动后 rebuild 再对照：39 个 semantic `--color-*` 变量存在且等价（尤其 `--color-danger-foreground:hsl(var(--danger-foreground))`、`--color-sidebar*` 合法可解析），`.bg-warning-bg`/`.bg-danger`/`.bg-secondary`/`.bg-sidebar`/`.text-sidebar-foreground` 等 utility 存在；`.rounded-sm/md/lg/xl` 仍产出 calc(var(--radius)±…)/var(--radius)（8/10/12/16px）等价；`apps/playground/src/styles.css` 无 `@theme`/`:root` 共享 token；theme-tokens 唯一声明 radius/token 值；classic/glass light 的 `--popover`/`--popover-foreground` 生效值保持 `30 20% 98%` / `25 15% 35%`；`node scripts/check-style-system-ratchet.mjs` 在 baseline 更新后 exit 0。
- [x] Fix: 用 `node scripts/check-style-system-ratchet.mjs --update-baselines --note "2026-12-18 WI4: theme-tokens single source; duplicateGlobalTokenNames 43->0 / duplicateGlobalTokenExtraDefinitions 44->0; removed app root/theme duplicate blocks; unlayeredCssRules 2468->2465 (minus :root/.dark removed), other metrics unchanged 46/93/2375/2602"` 更新 WI2 baseline；复核实际 metrics（预期 `unlayeredCssRules=2465`、`unlayeredCssFiles=46`、`importantDeclarations=93`、`arbitraryUtilityTokens=2375`、`literalColorTokens=2602`、`duplicateGlobalTokenNames=0`、`duplicateGlobalTokenExtraDefinitions=0`；实际值以脚本为准、不得增长），记录到审计快照与日志，baseline `_header.reRegistrationNotes` 含原因。

Exit Criteria:

- [x] 重复全局 token 来源 metrics 清零；unlayered 规则按删除的 app 重复 `:root`/`.dark` 块下降且无任何指标上升；baseline 已按实际值重登记。
- [x] app 源无共享 token 值/主题映射重复定义；theme-tokens 的 canonical `@theme static inline` 生成 raw CSS 所需全部 `--color-*` 变量和 utility；preset borderRadius 映射保持视觉等价。
- [x] No owner-doc update required（Phase 3 统一写 owner docs）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 2 — Token 分类/格式/命名与 preset 合并契约测试

Targets: `packages/theme-tokens/src/token-contract.test.ts`（新增）、`packages/theme-tokens/src/__tests__/token-contract-helpers.ts`（新增测试支持）、`packages/tailwind-preset/src/index.test.ts`、`packages/tailwind-preset/src/closure.test.ts`（必要时 `packages/theme-tokens/src/index.test.ts`）

- [x] Add: `packages/theme-tokens/src/token-contract.test.ts`（source-contract；解析 `styles.css` blocks 与 `@theme static inline`，不依赖构建产物）：
  - **颜色格式分类**：断言 `@theme static inline` 恰好包含 39 个 canonical color mapping keys（29 原有 + `danger`、`secondary`、`sidebar`、`sidebar-foreground`、`sidebar-primary`、`sidebar-primary-foreground`、`sidebar-accent`、`sidebar-accent-foreground`、`sidebar-border`、`sidebar-ring`），每个值为直接 `hsl(var(--token))`（无 nested fallback）；对 bare `:root` + 4 个主题块各自合并后的有效声明递归解析 `var(--token)` 链，断言最终为 bare HSL channel 三元组（`^\s*\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%\s*$`）；mapping 引用 token 在 bare `:root` + 4 个主题块各自合并后的主题状态可解析；bare-only 不做断言（`--secondary`、`--secondary-foreground`、`--secondary-surface`、`--secondary-surface-hover` 等 `--secondary*` 允许只依赖主题块）。`--danger-foreground` 映射值为 `hsl(var(--danger-foreground))`（现行 app `@theme` 有效值），不得回到 `primary-foreground`。
  - **命名/单一来源**：解析所有 `packages/**`+`apps/**` 源码 `.css` 的 `:root`/`@theme` 块；断言 `theme-tokens`-owned 的 base token 名（canonical `@theme` 映射引用的 token + theme-tokens `:root`/主题块键）只在 `packages/theme-tokens/src/styles.css` 定义（排除 `packages/flux-test-server/**` viewer）；`apps/playground/src/styles.css` 无 `@theme`、无 `:root` token 定义；`styles-theme-utilities.css` 无 `:root`/`.dark` token 定义；**不**禁止 legacy 页面 `:root` 的 `--repl-*` 等 page-prefixed 现有块（审计记录为 WI15 legacy debt）；`tailwind-preset` 的 `RESERVED_SEMANTIC_COLOR_KEYS`（39）与 CSS `@theme inline` 颜色 key 集合必须相等（读取 theme-tokens 源断言）。现有页面 scope 皮肤对共享 token 的覆盖（`airtable-replica.css`/`notion-replica.css`/`bisheng`/`cal`/`pih`/`stripe`/`linear`/`deepseek` 等 `.at-root, .at-dialog { --background/--foreground/--card/--popover/... }`）不列入 live 失败集，全部登记为 WI15 legacy debt；测试只约束 theme-tokens-owned 名在 global `:root`/`@theme` 的唯一来源 + 新扩展的 synthetic fixture。
  - **radius/geometry 单源**：断言 `--radius`/`--radius-sm/md/lg/xl` 只在 theme-tokens 定义；`tailwind-preset` borderRadius 映射为 `sm calc(var(--radius) - 4px)` / `md calc(var(--radius) - 2px)` / `lg var(--radius)` / `xl calc(var(--radius) + 4px)` 且不含 `var(--radius-sm|md|lg|xl)` 直接重复；`--shadow-*`/`--space-*`/`--table-*`/`--overlay-*` 等共享 geometry token 只在 theme-tokens 定义。
  - **host/page skin 命名规则**：合成 fixture 断言（helper 纯函数）：`--host-*` 命名被 host extension 接受并按显式格式映射（完整颜色 `var(--host-*)`，或显式声明 channel `hsl(var(--host-*))`）；页面前缀（`--at-*`/`--nt-*`/`--sd-*`/`--repl-*`/`--page-*`）允许在 scope class 内声明；共享 theme-tokens-owned token 名不得在页面 scope 内重新定义（synthetic fixtures `--background`/`--primary`/`--radius`/`--sidebar*` 失败）；live 树 `replication.css` 现有 global `:root --repl-*` 与各复刻页 scope 内共享 token 覆盖均不失败（WI15 legacy debt，记入 `## Deferred But Adjudicated`），由合成 fixture 证明新页面 scope 共享 token 重定义/新 global brand token 违约。
- [x] Add: `packages/tailwind-preset/src/index.test.ts` 与 `closure.test.ts` 更新/新增：
  - 深度 additive merge：extension 新增 `colors.host.*`（含 nested `{primary:{DEFAULT,foreground}}`）与 `backgroundColor.surface-brand` 成功保留 base 的 `backgroundColor.surface*`/`boxShadow`/`fontFamily`；extension 覆盖已有 base leaf（如 `backgroundColor.surface`）抛带 path 错误；任何 extension 在 `colors` 的 reserved 顶层 key 直接赋值（`colors.primary`、`colors['secondary-surface']`、`colors.warning` 对象）或落在 reserved 顶层 key 下（`colors.sidebar.foreground`）都抛 reserved-key 错误，即使 `baseThemeExtension.colors` 已删除；`colors.host.primary` / `colors.host.primary.foreground` 明确允许；不 mutate base/extension（`nopTailwindPreset` 原值不变）；数组/原始值作为 leaf：覆盖 `fontFamily.sans` 拒绝，新 `fontFamily.mono` 允许。
  - preset 不再含 base semantic `colors` 映射（`nopTailwindPreset.theme.extend.colors` undefined）；`borderRadius` 断言新公式；closure.test 仍断言 preset 消费的 `var(--x)`（backgroundColor surfaces/boxShadow/shadow/borderRadius formulas）均在 theme-tokens 定义（预期 14 unique vars ≥10）；追加解析 theme-tokens `@theme inline` 的 39 个 `--color-*` 引用的 token 在 theme-tokens 有定义（闭包覆盖）。
  - host/page mapping contract：`createNopTailwindPreset({ colors: { host: { accent: 'var(--host-accent)' }, page: { 'page-accent': 'var(--page-accent)' } } })` 成功且值保持完整颜色（不包 `hsl()`）；文档示例与 helper 一致。
- [x] Add: owner-doc sync 轻量断言（`docs/architecture/theme-compatibility.md` 含 “Theme Token Single Source And Extension Contract (M1-WI4)” 标题与格式/命名/preset merge 关键词；`styling-system.md` 含对应链接/节标题，且不再声明 preset 拥有 colors/sidebar 映射）。
- [x] Proof: `pnpm --filter @nop-chaos/theme-tokens test` exit 0；`pnpm --filter @nop-chaos/tailwind-preset test` exit 0；live contract tests 全绿且新增 negative fixtures 生效。

Exit Criteria:

- [x] 任何重复共享 token 声明、HSL/full-color 格式混用、app 局部 `@theme`/`:root` 共享定义、radius 重复来源、preset 覆盖 base leaf/reserved semantic color key/旧式浅合并回归都会使 contract test 失败；live 树全绿。
- [x] preset extension merge 契约（additive/deep/no-mutation/reserved & base conflict errors）被单测钉住；host/page full-color mapping 不再被 `hsl()` 错包。
- [x] No owner-doc update required（Phase 3 统一写文档）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、审计快照与日志

Targets: `docs/architecture/theme-compatibility.md`、`docs/architecture/styling-system.md`、`docs/audits/style-system-refactor/wi4-theme-token-contract.md`、`docs/logs/2026/12-18.md`

- [x] Add: `docs/architecture/theme-compatibility.md` 新增 “Theme Token Single Source And Extension Contract (M1-WI4)” 节（简洁，细节链接审计快照）：token 分类/命名/颜色格式表（HSL-channel vs full-color vs geometry/shadows/typography；消费方式 `hsl(var(--x))` vs `var(--x)`；禁止混用/禁止 `hsl()` 包 full-color）；唯一来源清单（值 + 39-key canonical `@theme static inline` color mapping 在 `theme-tokens/src/styles.css`；radius 仅在 theme-tokens；Tailwind utility radius 公式来自 preset）；host/page skin 扩展命名与作用域（`--host-*` 经 `HostTokenExtension`/`createNopTailwindPreset(extension)` 显式映射；页面前缀如 `--at-*`/`--nt-*`/`--sd-*`/`--repl-*`/`--page-*` 仅在 scope 内；新 host/page 扩展禁止覆盖共享 base token 名、禁止页面写全局 `:root` 品牌 token；现有页面 scope 共享 token 覆盖与 `replication.css --repl-*` 明确列为 WI15 legacy debt（不在本 WI 迁移））；preset 合并约定（deep additive, base leaf/reserved color key conflict error, no mutation；完整颜色 `var(--host-*)`、channel token 才 `hsl(var(--host-*))`）；host 集成必须把 `@nop-chaos/theme-tokens/styles.css` 纳入 Tailwind 编译链（`@import` 于 tailwind 入口；JS preset 不再提供 semantic colors，`flux-bundle/style.css` 本身不含 theme-tokens 主样式；HostTokenExtension 用法）；与 WI5/WI6/WI7+ 的迁移交接。
- [x] Add: `docs/architecture/styling-system.md` 新增 “Theme Token Ownership And Extension Contract (M1-WI4)” 短节，并更新 §Shared Token Ownership Baseline / 相关段落中“tailwind-preset 拥有 colors/sidebar 映射”的过时表述为 theme-tokens 拥有值+canonical `@theme static inline` 颜色映射、preset 仅保留 backgroundColor surfaces/boxShadow/borderRadius={calc formulas}/fontFamily/animation/keyframes/darkMode/plugins 与 additive extension merge；链接 theme-compatibility 详节与审计快照。
- [x] Add: `docs/audits/style-system-refactor/wi4-theme-token-contract.md`：决策与证据快照——删除/迁移文件清单、39-key semantic color mapping 迁移清单（含 preset-only 10 key 与 danger-foreground 取值理由）、light block `--popover*` 值保留、`--info-bg` 去留、token 格式分类与实测结果、WI2 baseline before→after metrics 与 `--note`（含 `unlayeredCssRules=2465`、duplicate=0/0）、preset merge 契约/测试、构建 CSS 等价证据（surface colors/utilities/radius formulas、sidebar 非法 hsl 嵌套修复分类为已批准语法修复/无 pixel 证据）、WI1 视觉 compare runIds/exit（style-system-baseline + airtable，不改 PNG）、legacy 页面 scope 共享 token 覆盖（airtable/notion/bisheng/cal/pih/stripe/linear/deepseek）与 `replication.css` `--repl-*` global root 债务（WI15）与 flux-guide 归属、后续 WI 交接与残余风险。
- [x] Add: `docs/logs/2026/12-18.md` 顶部（date title 后、WI3 之前）新增 `## style-system-refactor M1-WI4 …` 聚合条目：交付摘要、metrics before→after、测试/构建/视觉验证 exit code、record-note 评估。
- [x] Decision: 交付前 executor 对 changed md/json/css 执行 prettier、changed ts 执行 eslint --fix；coordinator 写完 receipt 后再次 prettier-check；不绕过 hook。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md` exit 0（除预期未完成项外无结构错误）；文档命令/数值与实测一致。

Exit Criteria:

- [x] owner docs/审计快照完整、与 live code/tests/baseline 数值一致；后继 WI 可直接引用 token 格式/命名/preset 扩展契约。
- [x] 日志有 WI4 聚合条目与 record-note 评估；本计划不写 roadmap tick（post-closure 动作见 `## Delivery Coordination (outside counting domain)`）。
- [x] 未把并发 flux-guide/knip/skills 改动纳入交付。

## Phase 4 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0；检查 playground 构建 CSS：`--color-*` 变量齐全（semantic colors）、`.bg-warning-bg`/`.text-danger-foreground` 等 utility 存在、`.rounded-sm/md/lg/xl` 值/公式与重构前等价（calc(var(--radius)±…) / var(--radius)）、无第二个 `--radius-sm` 等 token 声明（theme-tokens 唯一）。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（含 theme-tokens/tailwind-preset 新契约测试；若有既有 flake 如 UI sonner 反复确认，不掩盖）。
- [x] Proof: `pnpm check` exit 0（含 `check:style-system-ratchet`、wiring、knip、docs 等；新 hit 就地修复/登记）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs` exit 0 且与更新后 baseline 一致（`duplicateGlobalTokenNames=0`、`duplicateGlobalTokenExtraDefinitions=0`、`unlayeredCssRules` 实测下降、其余不升）；`--json` 可解析且与 baseline/审计快照三处对账。
- [x] Proof: 视觉基线无回退：`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` exit 0；airtable compare exit 0（不改 PNG/阈值；若有差异按 WI1 三类分类并阻止未批准回退）。
- [x] Proof: `git status --short`/`git diff --name-only` 核对交付路径集合：本计划、Phase1/2 源/test/baseline、owner/audit docs、daily log（roadmap tick 由 coordinator 在 closure 后写）；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`。

Exit Criteria:

- [x] frontmatter `verify` 每个 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator 在 snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 无未登记的 in-scope 剩余项；如有 deferred，写清分类、不阻塞理由、successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI4 的 `[ ]` 改为 `[x]`（唯一 roadmap 写入；commit-plan 的 roadmap tick 是 finalization metadata，不进入 payload），然后执行 `node tools/commit-plan.mjs --snapshot ...`、写入 `- payload <sha> base=<sha> paths=[...]`、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 确认固定点后 `--commit`。hook 若再改文档则按 WI1 先例 reset/重新审计，不绕过 hook。该段为交付说明，不是 Phase 复选计数。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`；若共享工作树出现并发改动，以显式路径白名单交付。

## Draft Review Record

- dispatch review #review-20261218-m1-wi4-theme-token-single-source-plan-1-7f4a2c91 to wi4-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi4-theme-token-single-source-plan-1-7f4a2c91
  Reviewer findings adopted: (1) canonical color mapping expanded to 39-key union incl preset-only 10 keys, direct hsl(var(--token)) forms, danger-foreground kept as hsl(var(--danger-foreground)); (2) preset reserved semantic color keys guard (39) in deep additive merge + tests; (3) light theme blocks gain --popover/--popover-foreground old app values to preserve visuals; info-bg confirmed unused; sidebar invalid nested hsl fixed and documented as approved syntax repair; (4) page/host naming contract only enforces theme-tokens-owned shared names + synthetic fixtures, legacy replication.css --repl-\* global root recorded as WI15 deferred debt; (5) owner docs stale preset-ownership statements updated + host Tailwind import requirement explicit + flux-guide stale docs deferred with successor.
- dispatch review #review-20261218-m1-wi4-theme-token-single-source-plan-2-2b8e6d47 to wi4-draft-reviewer
- 2026-12-18：iteration 2，共识 changes-required #review-20261218-m1-wi4-theme-token-single-source-plan-2-2b8e6d47
  Reviewer findings adopted: (1) page-scope shared-token overrides across replica CSS (airtable/notion/bisheng/cal/pih/stripe/linear/deepseek `.at-root,.at-dialog{--background…}`) recorded with `--repl-*` as WI15 legacy debt; contract wording narrowed to new host/page extensions and live global `:root`/`@theme` scan only; (2) removed stale `dist` baseline capture — require clean restored-source fresh build before capture and only compare fresh before/after; (3) bare-root exception now covers all `--secondary*` tokens; (4) reserved-key matching explicitly top-level colors key or path under it; `colors.host.primary*` allowed.
- dispatch review #review-20261218-m1-wi4-theme-token-single-source-plan-3-9c3d5e81 to wi4-draft-reviewer
- 2026-12-18：iteration 3，共识 pass #review-20261218-m1-wi4-theme-token-single-source-plan-3-9c3d5e81

## Verification

- payload bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722 base=3e65f7721b5916bcc4db2c0609e53142f19af378 paths=["apps/playground/src/styles-theme-utilities.css","apps/playground/src/styles.css","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi4-theme-token-contract.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi4-theme-token-single-source-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/tailwind-preset/src/closure.test.ts","packages/tailwind-preset/src/index.test.ts","packages/tailwind-preset/src/index.ts","packages/theme-tokens/src/__tests__/token-contract-helpers.ts","packages/theme-tokens/src/styles.css","packages/theme-tokens/src/token-contract.test.ts","scripts/baselines/style-system-ratchet-baseline.json"]
- pass plan-status wi4-exec-20261218-plan-status exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass typecheck wi4-exec-20261218-typecheck exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass build wi4-exec-20261218-build exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass lint wi4-exec-20261218-lint exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass test wi4-exec-20261218-test exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass check wi4-exec-20261218-check exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass style-ratchet wi4-exec-20261218-style-ratchet exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- pass baseline-compare wi4-exec-20261218-baseline-compare exit=0 payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722
- 运行证据：定向 `pnpm --filter @nop-chaos/theme-tokens test` 29/29（3 files）、`pnpm --filter @nop-chaos/tailwind-preset test` 16/16（2 files）exit 0；`pnpm typecheck` 49/49 tasks exit 0；`pnpm build` 49/49 tasks exit 0，playground after CSS `index-CLyWIvAU.css`（sha256 `2b08f6ae…6a37`，542,392B）与 fresh before `index-GkiTXmfZ.css`（`c77d8feb…3bee`，543,130B）对比：semantic `--color-*` 14→39（原 14 值 0 差异）、`.bg-danger`/`.bg-secondary`/`.bg-sidebar`/`.text-sidebar-foreground`/`.bg-warning-bg`/`.text-danger-foreground` 存在、`.rounded-sm/md/lg/xl` 公式一致、light popover 值保留；`pnpm lint` exit 0；`pnpm test` exit 0（93/93 tasks；log 汇总 2,173 test files / 18,650 tests，首轮无 flake）；`pnpm check` exit 0（含 check:style-system-ratchet/check:scanner-baselines/check:duplicates/check:knip-baseline；自产 hit 修复见 audit §8）；`node scripts/check-style-system-ratchet.mjs` exit 0（`2465/46/93/2375/2602/0/0`）；视觉 compare `style-system-baseline` run `2026-12-17T20-15-50-436Z-style-system-baseline` exit 0（41,664ms，1 passed）、`airtable-replica-visual` run `2026-12-17T20-16-33-208Z-airtable-replica-visual` exit 0（8,108ms，1 passed）；未改 PNG/阈值，仅这两个相关视觉 spec（不声称 full e2e）。细节见 `docs/audits/style-system-refactor/wi4-theme-token-contract.md`。

## Execution

- Executor: wi4-executor
- 执行说明：按已批准计划 Phase 1–4 执行；未 commit/stage，未勾 roadmap，未改 Draft Review Record/Closure，未触碰 flux-guide 目录、knip.json、docs/skills/ui-ux-audit-prompt.md、.zcode/。相对计划字面：canonical mapping 采用 `@theme static inline`（Tailwind v4 plain inline 仅 emit 引用的 14 个 `--color-*`，static 使 39 个变量全部 emit 且 utility 内联输出不变）；纯扫描 helper 为 `packages/theme-tokens/src/__tests__/token-contract-helpers.ts`（测试支持文件，已在审计白名单）；sidebar 8 个 mapping key 按字母序以避免与 flux-test-server viewer `@theme` 的 duplicate clone（`check:duplicates` 573→572）。首轮 `pnpm check` 自产命中（test 顶层 mutable Set → scanner +1；mapping clone → duplicates +1）已修复后全量重跑 exit 0；fresh before/after 构建等价、WI2 baseline 与两个视觉 compare 记录见审计快照。

## Closure

- dispatch audit #audit-20261218-m1-wi4-theme-token-single-source-plan-1-5e8a3c27 to wi4-closure-auditor
- rejected #audit-20261218-m1-wi4-theme-token-single-source-plan-1-5e8a3c27: rework required — `docs/architecture/theme-compatibility.md` current-baseline bullet still claimed `@nop-chaos/tailwind-preset` maps sidebar utilities; after WI4 mapping lives in theme-tokens canonical `@theme static inline`. Fix bullet, extend owner-doc sync assertion to reject stale phrase, and clarify audit manifest 15 paths incl roadmap pre-tick. All other checks passed.
- dispatch audit #audit-20261218-m1-wi4-theme-token-single-source-plan-2-6a9d4f18 to wi4-closure-auditor
- accepted #audit-20261218-m1-wi4-theme-token-single-source-plan-2-6a9d4f18: independent read-only closure re-audit accepted — stale theme-compatibility preset-sidebar bullet corrected to theme-tokens canonical 39-key `@theme static inline` mapping, doc-sync regression assertion added (theme-tokens 29/29), audit manifest 15 paths incl pre-tick roadmap corrected; token single source/39 keys/light popover/sidebar repair/reserved-key deep-additive preset merge/ratchet 2465-46-93-2375-2602-0-0/built CSS equivalence/visual compare runIds verified; 3 Closure Findings [x], 36 phase boxes [x]; legacy replica page-scope/--repl-\* debt deferred WI15 and flux-guide docs deferred. payload=bdecb7e45a068cdc0929d3f0ff150a7af841c329dbfbc2922e828a09a7ee2722 ownership=whole-files

## Closure Findings

- [x] Fix: remove stale `docs/architecture/theme-compatibility.md` current-baseline bullet (`@nop-chaos/tailwind-preset` maps sidebar utilities) → theme-tokens canonical `@theme static inline` 39-key mapping owns sidebar/color utilities and preset carries no semantic colors; extend `token-contract.test.ts` owner-doc sync assertion to reject the stale phrase (`docs` drift caught).
- [x] Fix: clarify WI4 audit snapshot §2 manifest as 15 payload paths = 14 changed files + pre-tick `docs/roadmaps/style-system-refactor-roadmap.md` (roadmap row added; no longer listed as untouched).
- [x] Proof: re-run `pnpm --filter @nop-chaos/theme-tokens test` (29/29) exit 0 after doc/test edit; format docs/ts; re-snapshot payload and re-dispatch closure audit.

## Deferred But Adjudicated

### flux-guide theming docs ownership statement (`flux-guide/14-theming.md`, README)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `flux-guide/**` has unrelated concurrent worktree edits (excluded from this delivery); owner docs `theme-compatibility.md`/`styling-system.md` carry the authoritative theme-tokens color-mapping ownership and Tailwind import requirement; user-facing behavior is unchanged after owner-doc alignment.
- Successor Required: yes — WI5 or later docs sync updates `flux-guide/14-theming.md` / `flux-guide/README.md` once `flux-guide/**` is clean.

### Legacy page-scope shared-token overrides and global `:root` page tokens (`--repl-*`)

- Classification: `deferred migration debt`
- Why Not Blocking Closure: existing replica/page scope skins (`.at-root, .at-dialog { --background …; --foreground …; --card …; --primary … }` in airtable/notion/bisheng/cal/pih/stripe/linear/deepseek CSS) and `replication.css` global `:root --repl-*` declarations stay visually unchanged and are not shared theme-tokens global-root declarations; WI4 contract only enforces live global `:root`/`@theme` ownership for theme-tokens-owned names and adds synthetic fixtures for new page/host extensions; WI15 owns cleanup and migration.
- Successor Required: yes — WI15 migrates remaining page-scope shared-token overrides and global `:root` page tokens into approved skin scope.
