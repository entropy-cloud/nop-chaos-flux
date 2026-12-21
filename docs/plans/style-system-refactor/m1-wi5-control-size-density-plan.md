---
status: active
mission: style-system-refactor
work-item: M1-WI5
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI5 控件尺寸、密度与字段排版最小契约

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI5；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §3.3/§5 P0/P1
> Related: WI1–WI4 已交付（`837fac3df` / `322b8a251` / `3e65f7721` / `25c5904b5`）；WI3 层契约、WI4 token 单一来源与 preset 扩展契约

## Current Baseline

- 主题/token 基础设施已就绪：`packages/theme-tokens/src/styles.css` 是共享 token 唯一值源 + 39-key `@theme static inline`；`tailwind-preset` 只负责 surface/shadows/radius formulas/fontFamily/animation/darkMode/plugins 与 additive merge；WI2 ratchet 当前 `2465/46/93/2375/2602/0/0`；共享 `--space-*` 共 **11** 个（包含 `--space-block-gap: 12px`；`container-spacing-design.md` 旧表漏列此条，本 WI 补表）。
- 控件尺寸/排版目前仍是组件内字面 class（无专属语义变量）：
  - Button：`h-6`(xs)/`h-7`(sm)/`h-8`(default)/`h-9`(lg)，水平 padding `px-2`(xs)/`px-2.5`(sm/default/lg)，字号 `text-xs`(xs)/`text-[0.8rem]`(sm)/`text-sm`(default/lg)，gap `gap-1`(xs/sm)/`gap-1.5`(default/lg)，图标 `size-3`/`size-3.5`/`size-4`，圆角 `rounded-lg`（默认）、`rounded-[min(var(--radius-md),10px)]`（xs，10px）、`rounded-[min(var(--radius-md),12px)]`（sm，12px 与 Toggle sm 同类例外）。
  - Input：`h-8 px-3 text-base md:text-sm`（default）/`h-7 px-2 text-sm`（sm）；Textarea `min-h-16 px-2.5 py-2 text-base md:text-sm`。SelectTrigger：`h-8`（default）/`h-7`（sm/xs）、`pl-2.5 pr-2 py-2 text-sm`、`rounded-lg` 或 `rounded-[min(var(--radius-md),10px)]`(sm)、图标 `size-4`；NativeSelect：`h-8 pl-2.5 pr-8 py-1 text-sm`（default）/`h-7 py-0.5 sm`/`h-7 text-xs xs`、`rounded-lg`/`min(...,10px)`(sm)/`rounded-md`(xs；WI4 preset 公式 `calc(var(--radius) - 2px)`=10px，不等同 compact 的 `min(var(--radius-md),10px)`).
  - Toggle：`h-8 min-w-8 px-2.5 text-sm`（default）/`h-7 min-w-7 px-2.5 text-[0.8rem]`（sm）/`h-9 min-w-9 px-2.5 text-sm`（lg），sm 圆角 `rounded-[min(var(--radius-md),12px)]`=12px；Tabs list `h-8`、TabsTrigger `rounded-md`（calc 公式 10px）`ring-[3px]`/`text-sm`；Checkbox/RadioGroupItem `size-4`（16px），Checkbox indicator icon `size-3.5`、radio dot `size-2`，Checkbox square radius `4px`/circle full，border 1px；Switch `data-[size=default]` `32px×18.4px`、thumb `size-4`（1rem），sm `24px×14px`、thumb `size-3`（0.75rem）。
  - 其余水平 paddings/min-width 属组件私有：`has-data-[icon=inline-end]:pr-2` / `pr-1.5`、`has-data-[icon=inline-start]:pl-2` / `pl-1.5`、Select/NativeSelect 的 `pr-2`/`pr-8`、TabsTrigger `pl-1 pr-1`、Toggle `min-w-7/8/9`、Button icon-only `size-6/7/8/9`、Input `file:h-6` 等；本 WI 以兼容表登记为 `component-private / WI7–WI8`，不强行全部 token 化。
  - 字段排版在 `packages/flux-react/src/default-spacing.css` 硬编码：`field-label 13px / 500 / line-height 1.4`（left/right 顶部 padding 6px）、`field-error`/`field-hint`/`field-description` `12px / 1.4`、`field-remark`/`field-label-remark` `11px`、fieldset legend `0.875rem / 500`。UI 侧另一套排版：`Label` `text-sm leading-none font-medium`；`FieldLabel` `leading-snug`；`FieldTitle` `text-sm leading-snug font-medium`；`FieldLegend` legend `text-base`/label `text-sm`、`font-medium`；`FieldDescription` `text-sm leading-normal font-normal`。本 WI 明确登记为 WI8/WI10 后继，不混入 Flux renderer 字段 token。
- 边框/焦点：control 边框 1px（`border-input`）；focus-visible `ring-3`（3px）`border-ring`（TabsTrigger/Badge 用 `ring-[3px]` 同值不同写法）；invalid `border-destructive` + ring 3px；disabled `opacity-50`；默认控件圆角 `rounded-lg` = `var(--radius)`（12px）；compact Button xs/Select sm/NativeSelect sm `min(var(--radius-md),10px)`（10px）；Button sm/Toggle sm `min(var(--radius-md),12px)`（12px 例外）；NativeSelect xs/TabsTrigger `rounded-md`（`calc(var(--radius) - 2px)` 10px 独立公式，不能等同于 compact）；Input 无 sm 半径区分（仍 12px）。
- Tailwind v4 字号行高语义（`theme.css`/build 实测）：`text-xs` line-height 是 unitless ratio `calc(1 / 0.75)`、`text-sm` `calc(1.25 / 0.875)`、`text-base` `calc(1.5 / 1)`，不是固定 1rem/1.25rem；`text-[0.8rem]` 不设 line-height（继承）。
- 分析明确的漂移/同名不同义（本 WI 只冻结兼容映射并显式标注，不统一、不改视觉）：Button/Toggle `sm` 字号 `0.8rem` vs Input/Select/NativeSelect `sm` `text-sm`；Input `sm` padding 8px vs Button/Toggle/Select `sm` 10px；Input default padding 12px vs Button/Toggle/Select 10px；Select `xs` 仍 `text-sm` 而 NativeSelect `xs` 为 `text-xs`；Button `xs` 半径 10px / Button `sm` & Toggle `sm` 12px；NativeSelect `xs`/TabsTrigger `rounded-md` 是 calc 独立公式；Input/Textarea `text-base`（<md）后 `md:text-sm` vs Select 始终 `text-sm`；vertical padding 各控件不同且不入 token；Badge 几何（`h-5` 20px、`rounded-4xl`、`px-2`、`gap-1`、`text-xs`、icon `size-3`、`ring-[3px]`）与 UI `Label`/`Field` 排版为 WI8/WI10 后继。
- 当前共享 token 文件中无 `--control-*`/`--field-*`/`--selection-*`/`--switch-*`；`default-spacing.css` 未消费字段排版 token。工作树有并发 `flux-guide/**`、`knip.json` hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx` 等外部改动，必须排除。

## Goals

- 在 `packages/theme-tokens/src/styles.css` 的唯一 bare `:root` 增加最小语义 token 集（仅主题/密度/跨组件所需，不复制 Tailwind 基础标尺），默认值与现行控件/字段样式逐项兼容；不修改组件 TSX、默认间距 CSS、主题块或任何视觉效果。
- 明确两条独立轴：**geometry size**（height/padding/icon/gap/radius）与 **typography size**（font-size/line-height ratio/compact），避免 `sm` 同名不同义；把现存差异写成显式兼容映射/outlier，不在本 WI 强行统一（统一留 WI7–WI9）；line-height token 采用 Tailwind 的 unitless ratio（`calc(1 / .75)` 等）保持缩放语义。
- 字段排版 token（label/message/remark/legend 的字号/行高/字重/内边距）由 theme-tokens 拥有，默认值与 `default-spacing.css` 当前值完全一致；WI10 迁移 CSS 消费这些 token，本 WI 仅冻结契约；UI `Label`/`Field` 排版与 Badge 几何明确记入兼容表/后继。
- 密度可通过 host/page **scope** 覆盖 `--control-*`/`--field-*`/`--selection-*`/`--switch-*` 语义 token 实现，且不违反 WI4 合约：本 WI 显式把该族定义为“允许在非 global host/page scope 覆盖的语义控制 token 类”（global `:root` 仍禁止；共享 base/radius/sidebar 名继续禁止），同步更新 WI4 owner doc/`validatePageSkinDeclaration`/token-contract 测试及 synthetic fixtures。
- `--space-*` 继续只管布局间距（11 个 token 集合；补 owner doc 漏列 `--space-block-gap`）；普通局部 padding/gap 继续用 Tailwind utility，禁止新增 `--padding-4` 之类标尺副本/引用 `--spacing-*`/`--text-*`。
- 写入可执行契约测试：token 名/值/唯一来源、不复制标尺、组件 class 表与默认间距 CSS 的兼容映射（允许既有字面值或已迁移的 token 引用）、WI4 scope-override 合约、drift/outlier/后继登记、owner-doc/审计快照同步；WI1 视觉基线零回退，WI2 ratchet 保持 `2465/46/93/2375/2602/0/0`。

## Non-Goals

- 不迁移 Button/Input/Select/Toggle/Checkbox/Radio/Switch/Tabs/Badge 等组件 class 表到变量（WI7/WI8）；不迁移 `default-spacing.css` 到 token 消费（WI10）。
- 不统一/修复上述 `sm` 字号、padding、radius、mobile text 等漂移；不改变任何控件视觉尺寸或主题值。
- 不做 WI6 Portal/局部主题作用域；不改 WI4 `@theme` 颜色映射/preset merge 语义（仅新增 sanctioned control-token scope override 规则）；不改表 token（`--table-*` 已存在，WI11 处理）。
- 不新增 `data-density` 全局属性选择器/运行时密度切换；host/page 通过 scoped 覆盖 CSS 变量实现；不新增 React 控件/schema 字段。
- 不重命名/复制 Tailwind `--spacing`/`--text-*` 标尺；不把每个组件私有垂直/end padding、icon-inline padding、Toggle min-width、TabsTrigger pl/pr、Button icon-only size、Input file h-6 等全部变量化（逐项登记为 component-private WI7/WI8 交接）。
- 不迁移 Badge 几何或 UI `Label`/`Field` 排版（登记为 WI8/WI10 后继，不在本 WI token 范围）。

## Task Route

- Type: `architecture change`（token 契约 + source-contract 测试 + owner docs；无产品视觉行为变化）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/container-spacing-design.md`、`docs/architecture/theme-compatibility.md`（仅 WI4 scope-override carve-out 同步）
- Audit snapshot: `docs/audits/style-system-refactor/wi5-control-density-contract.md`
- Related: `docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`、WI4 `token-contract`/owner docs/audit
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：`flux-guide/**`、`knip.json` 并发 hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx` 不纳入交付，且不得修改；显式路径白名单。
- 视觉验证：dev server `http://127.0.0.1:4175`；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`；不改 PNG/阈值。
- 交付前格式化：changed md/json/css 用 `pnpm exec prettier --write`，changed ts/tsx 用 `pnpm exec eslint --fix`；coordinator 写完 receipt 后再 prettier-check；不绕过 hook。
- 离线、不新增依赖/不改 lockfile（仅 CSS 新 token + 测试/文档）。

## Phase 1 — 最小控件/字段语义 token 落库与 WI4 scope-override 合约对齐

Targets: `packages/theme-tokens/src/styles.css`、`docs/architecture/theme-compatibility.md`、`packages/theme-tokens/src/token-contract.test.ts`、`packages/theme-tokens/src/__tests__/token-contract-helpers.ts`

- [x] Add: 在 `packages/theme-tokens/src/styles.css` 的现有 bare `:root` 块内（space tokens 附近，带 `M1-WI5` 注释）加入以下语义 token，值必须逐项精确（rem 用于现 Tailwind rem 几何/字号，px 用于字段 px、Switch track 的 px 任意值与静态字段值）；不在主题块/应用 CSS 重复定义，不改其他规则：
  - **Geometry height**：`--control-height-xs: 1.5rem;`、`--control-height-sm: 1.75rem;`、`--control-height-md: 2rem;`、`--control-height-lg: 2.25rem;`、`--field-textarea-min-height: 4rem;`。
  - **Horizontal padding（仅共享语义值）**：`--control-padding-x: 0.625rem;`（10px，Button/Toggle 的 px-2.5、Select/NativeSelect 起始 pl-2.5、Textarea x）、`--control-padding-x-compact: 0.5rem;`（8px，Button xs + Input sm 的兼容值）、`--field-padding-x: 0.75rem;`（12px，Input default px-3）。end/icon-inline/垂直 padding 不入 token，全部列入审计兼容表 component-private 后继（WI7/WI8）。
  - **Icon / gap**：`--control-icon-size-xs: 0.75rem;`、`--control-icon-size-sm: 0.875rem;`、`--control-icon-size-md: 1rem;`、`--control-gap-xs: 0.25rem;`、`--control-gap-md: 0.375rem;`。
  - **Control typography**：`--control-font-size-xs: 0.75rem;`、`--control-font-size-sm: 0.875rem;`、`--control-font-size-base: 1rem;`、`--control-font-size-compact: 0.8rem;`、`--control-line-height-xs: calc(1 / 0.75);`、`--control-line-height-sm: calc(1.25 / 0.875);`、`--control-line-height-base: calc(1.5 / 1);`、`--control-font-weight: 500;`。（与 Tailwind v4 unitless ratio 一致，保持单项覆盖缩放；`compact` 现行 `text-[0.8rem]` 未显式设 line-height，约定继承父级，不造 `--control-line-height-compact` 假值；文档注明。）
  - **Field typography**：`--field-label-font-size: 13px;`、`--field-label-line-height: 1.4;`、`--field-label-font-weight: 500;`、`--field-label-padding-top: 6px;`、`--field-message-font-size: 12px;`、`--field-message-line-height: 1.4;`、`--field-remark-font-size: 11px;`、`--fieldset-legend-font-size: 0.875rem;`、`--fieldset-legend-font-weight: 500;`。（remark 现行未设 line-height，约定继承，不造值；error/hint/description 共用 message token）。
  - **Border / focus / radius / disabled**：`--control-border-width: 1px;`（selection checkbox/radio 复用此宽度，不再建重复 token）、`--control-ring-width: 3px;`（focus-visible 与 invalid 当前同为 3px，共用；TabsTrigger/Badge `ring-[3px]` 同值）、`--control-disabled-opacity: 0.5;`、`--control-radius: var(--radius);`（`rounded-lg` = 12px 当前）、`--control-radius-compact: min(var(--radius-md), 10px);`（10px；仅 Button xs / Select sm / NativeSelect sm；`rounded-md` 的 `calc(var(--radius) - 2px)` 与 `min(...,12px)` 均为显式独立例外，不建错误别名）。
  - **Selection controls**：`--selection-control-size: 1rem;`、`--selection-control-radius: 4px;`（square checkbox；circle 用 rounded-full 不建 token）、`--selection-control-indicator-size: 0.875rem;`（checkbox check/minus 14px）、`--radio-indicator-size: 0.5rem;`（radio dot 8px）。
  - **Switch**：`--switch-width-sm: 24px;`、`--switch-height-sm: 14px;`、`--switch-width-md: 32px;`、`--switch-height-md: 18.4px;`、`--switch-thumb-size-sm: 0.75rem;`、`--switch-thumb-size-md: 1rem;`（thumb 与 `size-3`/`size-4` 均为 rem，不用 px；track 为现行 px 任意值）。
  - 所有 token 保持普通 custom property（无 `!important`、无 `@layer` 变化、不写入 `@theme`）；不新增 `--padding-*`/`--gap-*`/`--text-*` 数字标尺副本，也不引用 `--spacing-*`/`--text-*` 标尺（仅允许 `var(--radius)`/`var(--radius-md)`）。
- [x] Fix: WI4 scope-override 合约 carve-out：更新 `docs/architecture/theme-compatibility.md` 的 token ownership/host-page extension 节，明确 `--control-*`/`--field-*`/`--selection-*`/`--switch-*` 是 sanctioned scope-overridable semantic control tokens（density/typography），允许 host/page 在非 global scope（如 `.nop-theme-root`/page root class）覆盖；仍禁止在 global `:root` 重定义，也仍禁止覆盖共享 base/radius/sidebar token 名。同步修改 `packages/theme-tokens/src/__tests__/token-contract-helpers.ts` 的 `validatePageSkinDeclaration`（新增 CONTROL_TOKEN 前缀判定：非 global 允许、global 拒绝，报错清晰），并在 `token-contract.test.ts` 加 synthetic fixtures：`.at-root` 设置 `--control-height-md: 1.75rem` 合法；`:root` 设置同 token 拒绝（must be scoped）；`--background`/`--radius` 仍拒绝；host/page `.at-root { --host-x }` 仍合法。WI4 现有 39-key/单源/legacy 测试保持全绿。
- [x] Proof: `pnpm --filter @nop-chaos/theme-tokens build` exit 0 且 `dist/styles.css` 与 src 同内容含 tokens；`pnpm --filter @nop-chaos/theme-tokens test` exit 0（含更新后的 WI4 token-contract 29+ 用例与新 carve-out）；`node scripts/check-style-system-ratchet.mjs` exit 0 且 7 项指标保持 `2465/46/93/2375/2602/0/0`（仅在同一 `:root` 规则内加声明，不增规则/颜色/任意值）。

Exit Criteria:

- [x] 上述 token 名/值完整落库，仅在 bare `:root` 定义一次；未改任何组件 CSS/TSX/间距规则/主题值；WI4 scope override 合约已显式化并有正反 fixture。
- [x] WI2 ratchet 指标不变；no additional owner-doc update required in this phase（Phase 3 统一写 styling-system/container-spacing 文档；theme-compatibility carve-out 属 Phase 1 必做）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 2 — 控件兼容映射与字段排版契约测试

Targets: `packages/theme-tokens/src/control-size-contract.test.ts`（新增；若需拆分纯扫描 helper，放 `packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts`，规则同 WI4）

- [x] Add: `packages/theme-tokens/src/control-size-contract.test.ts`（source-contract；读取 repo 文件，不依赖 dist/浏览器；Phase 2 文档同步断言需在 Phase 3 docs 落盘后取绿，属同一 closure slice）：
  - **token 注册表精确锁定**：解析 `packages/theme-tokens/src/styles.css` 的 bare `:root` 与 4 个主题块，提取 `--control-*`/`--field-*`/`--selection-*`/`--switch-*` 声明，断言名称→值集合恰好等于 Phase 1 注册表（无缺失/无多余 family token；`--control-line-height-*` 为 unitless calc ratio、`--switch-thumb-size-*` 为 rem、`--control-font-size-base`/`--control-line-height-base` 存在；无 `--selection-control-border-width` 重复 token）；均只在 bare `:root` 定义、主题块不覆盖；无 `!important`；值不引用 `--spacing`/`--text-*`/`--font-*` 标尺（仅允许 `var(--radius)`/`var(--radius-md)`）；新增 token 名不匹配通用数字标尺（如 `/^--(?:padding|gap|text)-\d+$/`）；既有 `--space-*` 集合恰好 11 个（断言包含 `--space-block-gap` 且无新增/缺失）。
  - **geometry 兼容映射**：对当前组件源文件（`packages/ui/src/components/ui/{button,input,textarea,select,native-select,toggle,tabs,checkbox,radio-group,switch,badge,label,field}.tsx`）断言兼容映射，并允许“现行字面 utility/任意值”或“已迁移的语义 token 消费”两种形式（使 WI7–WI9 迁移无需弱化测试）：
    - 高度：`h-6` ↔ `--control-height-xs`、`h-7` ↔ `--control-height-sm`、`h-8` ↔ `--control-height-md`、`h-9` ↔ `--control-height-lg` 在 Button 4 档、Input/Select/NativeSelect/Toggle 对应档、Tabs list `h-8`、Textarea `min-h-16` ↔ `--field-textarea-min-height` 出现；Button icon-only `size-6/7/8/9`/Toggle `min-w-7/8/9` 与同档 height 对齐登记为 derived geometry；Input `file:h-6` 登记为 derived control-height-xs。
    - 水平 padding：`px-2`(Button xs/Input sm) ↔ `--control-padding-x-compact`；Button/Toggle `px-2.5`、Select/NativeSelect `pl-2.5`、Textarea `px-2.5` ↔ `--control-padding-x`；Input default `px-3` ↔ `--field-padding-x`；显式断言其余 end/icon-inline/vertical/min-width/tabs pl/pr 等 component-private 值存在且在审计快照登记为不进 token 的 WI7/WI8 后继（不声称 `--control-padding-x` 覆盖整个 padding）。
    - 图标/gap：Button/Toggle icon `size-3`/`size-3.5`/`size-4` ↔ `--control-icon-size-{xs,sm,md}`；`gap-1`/`gap-1.5` ↔ `--control-gap-{xs,md}`。
    - 边框/焦点/disabled/radius：`border`(1px) ↔ `--control-border-width`（含 selection 复用）；`ring-3` 与 TabsTrigger/Badge `ring-[3px]` ↔ `--control-ring-width`；`opacity-50` ↔ `--control-disabled-opacity`；`rounded-lg` ↔ `--control-radius`；仅 Button xs / Select sm / NativeSelect sm 的 `rounded-[min(var(--radius-md),10px)]` ↔ `--control-radius-compact`；Button sm/Toggle sm 的 `rounded-[min(var(--radius-md),12px)]`（12px）与 NativeSelect xs/TabsTrigger 的 `rounded-md`（`calc(var(--radius) - 2px)`=10px）作为独立例外登记且绝不匹配 compact token 公式。
    - selection/switch：Checkbox/RadioGroupItem `size-4` ↔ `--selection-control-size`、Checkbox check indicator `size-3.5` ↔ `--selection-control-indicator-size`、radio dot `size-2` ↔ `--radio-indicator-size`、square radius `rounded-[4px]`（live `checkbox.tsx` 精确类名）↔ `--selection-control-radius`；Switch `w-[32px] h-[18.4px]`/`w-[24px] h-[14px]` ↔ switch track tokens、thumb `size-4`/`size-3` ↔ `--switch-thumb-size-{md,sm}`（rem）。
  - **typography 兼容映射**：Button xs `text-xs` ↔ `--control-font-size-xs`+`--control-line-height-xs`; Button default/lg/Toggle default/lg/Select/NativeSelect/Input md+/Textarea md+ `text-sm` ↔ `--control-font-size-sm`+`--control-line-height-sm`; Input/Textarea base `text-base` ↔ `--control-font-size-base`+`--control-line-height-base`; Button/Toggle sm `text-[0.8rem]` ↔ `--control-font-size-compact`（无 line-height token、继承父级，文档登记）；TabsTrigger `text-sm` ↔ sm 字号/比例 token；NativeSelect xs `text-xs` ↔ `--control-font-size-xs`+`--control-line-height-xs`；Button/Toggle/TabsTrigger `font-medium` ↔ `--control-font-weight`；断言 `--control-line-height-*` 值等于 Tailwind unitless ratios（`calc(1 / 0.75)`/`calc(1.25 / 0.875)`/`calc(1.5 / 1)`）并有消费映射断言（literal utility 可解释为 ratio 或 token var 替代）。
  - **drift/outlier 与后继登记**：断言审计快照/owner doc 记录了全部 drift/outlier：Button/Toggle sm 0.8rem、Input sm 8px vs 10px、Input default 12px vs 10px、Select xs text-sm vs NativeSelect xs text-xs、Button xs 10px / Button sm & Toggle sm 12px / NativeSelect xs & TabsTrigger `rounded-md` calc 公式、Input/Textarea mobile base vs sm、vertical padding 不入 token、compact/remark line-height 继承、component-private paddings/min-widths/icon-only/file h-6；Badge 几何（`h-5` 20px、`rounded-4xl`、`px-2`、`gap-1`、`text-xs`、icon `size-3`、`ring-[3px]`）与 UI Label/Field 排版（`Label text-sm leading-none font-medium`；`FieldLabel leading-snug`；`FieldTitle text-sm leading-snug font-medium`；`FieldLegend legend text-base/label text-sm font-medium`；`FieldDescription text-sm leading-normal font-normal`）登记为 out-of-M1-WI5-contract / successor WI8/WI10。
  - **字段排版兼容映射**：解析 `packages/flux-react/src/default-spacing.css`：对 `.nop-field` label（13px/500/1.4/label-left top-padding 6px）、error/hint/description（12px/1.4）、remark（11px）、legend（0.875rem/500）逐项断言，声明值必须是兼容字面值或对应的 `var(--field-*)` token（允许 WI10 迁移，不锁死字面）；同时断言 token 默认值等于这些兼容值。
  - **owner-doc 同步**：`docs/architecture/styling-system.md` 含 `## Control Size, Density And Field Typography Contract (M1-WI5)` 与关键 token 名/density scope override 说明；`docs/architecture/container-spacing-design.md` 含 `## Field Typography Tokens (M1-WI5)` 与 token 表、`--space-block-gap` 行；`docs/architecture/theme-compatibility.md` 含控制 token 可作为 scope override 的 carve-out；审计快照存在且 token 数值与源码一致。关键标题/名称/值断言即可，不锁长段落。
  - **负例**：通过纯 helper/临时字符串测试证明 token 改值、缺项、重复定义、非法标尺副本、覆盖 shared token、global `:root` control override 被拒绝/检出（至少覆盖注册表与 scope-override helper 两类）。
- [x] Proof: `pnpm --filter @nop-chaos/theme-tokens test` exit 0（现有 styles/index/token-contract + 新 control-size contract 全绿；新 helper 无 unused exports）；负例在测试内可稳定复现。

Exit Criteria:

- [x] token 注册表、组件源兼容映射、字段 CSS 兼容映射、typography ratio、scope override carve-out、drift/outlier/后继记录与 owner-doc 同步测试均 live 绿；负例证明契约不是空断言。
- [x] No owner-doc update required（Phase 3 统一写文档）。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、审计快照与日志

Targets: `docs/architecture/styling-system.md`、`docs/architecture/container-spacing-design.md`、`docs/audits/style-system-refactor/wi5-control-density-contract.md`、`docs/logs/2026/12-18.md`

- [x] Add: `docs/architecture/styling-system.md` 新增 “Control Size, Density And Field Typography Contract (M1-WI5)” 节：语义 token 表（geometry/height/padding/icon/gap/typography+unitless ratios/field/border-radius-focus/selection/switch）；两条独立轴（geometry size vs typography size）；现行控件兼容矩阵（component×size 的 height/padding/font/line-height/icon/gap/radius 以及所有 drift/outlier 显式记录，含 Button xs/sm 半径、rounded-md 独立公式、component-private paddings/min-widths/icon-only/file h-6、Badge 与 UI Label/Field 后继）；普通局部 padding/gap 继续 Tailwind utility，禁止标尺副本（不新增 `--padding-4` 等，不引用 `--spacing-*`/`--text-*`）；密度契约（host/page 在非 global scope 覆盖 `--control-*`/`--field-*`/`--selection-*`/`--switch-*`，与 WI4 carve-out 一致；不在 theme 块重复、不用 `!important`；`--space-*` 只管布局）；迁移交接（WI7–WI9 用 token 替换控件 class 表且保持视觉；WI10 用 field tokens 替换 `default-spacing.css` 字面值；WI17 收口）。链接审计快照。
- [x] Add: `docs/architecture/container-spacing-design.md` 新增 “Field Typography Tokens (M1-WI5)” 节：field label/message/remark/legend token 与当前 `default-spacing.css` 字面值映射表；说明本 WI 不改 spacing 规则/默认节奏，WI10 将 CSS 字面值迁移到 `var(--field-*)`；layout spacing tokens（`--space-*`，11 条）与 field typography tokens 的边界；**补齐 Spacing Tokens 表漏列的 `--space-block-gap` | 12px | Gap inside block sections**（与源码一致）。
- [x] Add: `docs/audits/style-system-refactor/wi5-control-density-contract.md`：决策与证据——完整 token 注册表 name/value，组件兼容矩阵与完整 drift/outlier 列表（含 Button sm/Toggle sm 12px、rounded-md calc 例外、component-private paddings/min-widths/icon-only/file h-6、Badge/UI Label/Field WI8/WI10 后继、vertical padding 不入 token、compact/remark line-height 继承），负例/测试结果、WI2 指标保持 `2465/46/93/2375/2602/0/0`、构建产物含 token 证据、WI1 visual compare runIds/exit、后续 WI7–WI10/WI17 交接与残余风险（tokens 尚未被消费者使用，WI7/8/10 才迁移，故本 WI 视觉零变化）。
- [x] Add: `docs/logs/2026/12-18.md` 顶部新增 `## style-system-refactor M1-WI5 …` 聚合条目（date title 后，新条目在 WI4 之前）：token 摘要、兼容/drift 决策、WI4 carve-out、测试/验证 exit code、record-note 评估。
- [x] Decision: 交付前 executor 对 changed md/json/css 执行 prettier、changed ts 执行 eslint --fix；coordinator 写完 receipt 后再 prettier-check；不绕过 hook。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md` exit 0（除预期未完成项外无结构错误）；文档 token 数字/值与 live 源码/测试一致。

Exit Criteria:

- [x] styling-system、container-spacing、theme-compatibility carve-out 三份 owner doc 完整、不矛盾、指明 WI7–WI10 消费责任；审计快照/日志齐全。
- [x] drift/outlier、Badge/UI Label/Field 后继与 non-Goals 明确，无未登记的 in-scope 剩余项；本计划不写 roadmap tick（post-closure 见 Delivery Coordination）。
- [x] 并发 flux-guide/knip/skills 改动未纳入交付；tokens 尚未被组件/CSS 消费，视觉零变化有 compare 证据。

## Phase 4 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0；构建产物 CSS 中 `--control-height-md:2rem`、`--field-label-font-size:13px` 等新 tokens 存在（检查 `apps/playground/dist/assets/index-*.css`/`packages/theme-tokens/dist/styles.css`，记录证据），组件渲染样式与重构前一致。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（含新 control-size contract 测试与既有 theme-tokens/styles/overlay/table 测试；若遇既有 flake 反复确认，不掩盖）。
- [x] Proof: `pnpm check` exit 0（含 WI2 style ratchet、scanner/duplicates/knip/wiring 等；任何新 hit 就地修复/登记；若仅并发 flux-guide/knip 外因导致非零，记录真实 exit/原因且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+ `--json`）exit 0 且指标仍 `2465/46/93/2375/2602/0/0`（无 baseline 改动）；与 baseline/审计快照对账一致。
- [x] Proof: 视觉基线无回退：`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` exit 0；`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` exit 0；不改 PNG/阈值/组件。
- [x] Proof: `git status --short`/`git diff --name-only` 核对交付路径：本计划、theme-tokens styles/test(+helper)、WI4 token-contract test/helper、theme-compatibility/styling-system/container-spacing owner docs、audit snapshot、daily log（roadmap tick 由 coordinator closure 后写）；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`zz-flux-guide-probe.test.tsx`。

Exit Criteria:

- [x] frontmatter `verify` 每个 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator 在 snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 无未登记的 in-scope 剩余项；deferred 写清分类、不阻塞理由、successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI5 的 `[ ]` 改为 `[x]`（唯一 roadmap 写入；commit-plan 的 roadmap tick 是 finalization metadata，不进入 payload），然后执行 `node tools/commit-plan.mjs --snapshot ...`、写入 `- payload <sha> base=<sha> paths=[...]`、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 确认固定点后 `--commit`。hook 若再改文档则按 WI1 先例 reset/重新审计，不绕过 hook。该段为交付说明，不是 Phase 复选计数。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`zz-flux-guide-probe.test.tsx`；共享工作树并发改动以显式路径白名单交付。

## Draft Review Record

- dispatch review #review-20261218-m1-wi5-control-size-density-plan-1-4d8b2f63 to wi5-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi5-control-size-density-plan-1-4d8b2f63
  采纳：Button xs 半径 10px、Button sm 与 Toggle sm 同为 `min(...,12px)`=12px 例外；NativeSelect xs/TabsTrigger `rounded-md` 为 `calc(var(--radius) - 2px)` 独立公式，不等同 compact；Switch thumb 改 rem（0.75rem/1rem）；新增 `--control-font-size-base`、unitless ratio `--control-line-height-{xs,sm,base}`（compact 继承）；`--control-*`/`--field-*`/`--selection-*`/`--switch-*` 列为 sanctioned scope-overridable control tokens，更新 `theme-compatibility.md` + WI4 `validatePageSkinDeclaration`/tests（非 global scope 允许，global `:root` 拒绝，shared base/radius 仍拒绝）；水平 padding 仅 token 化公共 10/8/12px 值，end/icon-inline/vertical/min-width/icon-only/file h-6 等登记 component-private WI7/WI8；删除重复 `--selection-control-border-width`（复用 `--control-border-width`）；`--space-*` 修正为 11 个并补 `--space-block-gap` 表行；Badge 几何 + UI Label/Field 排版登记 out-of-contract 后继 WI8/WI10 并放入 Deferred；TabsTrigger/Badge ring-[3px]、Button icon-only 等纳入兼容映射/登记；owner-doc sync 说明 Phase 3 后取绿；交付白名单补 `zz-flux-guide-probe.test.tsx`。
- dispatch review #review-20261218-m1-wi5-control-size-density-plan-2-8e4f1c72 to wi5-draft-reviewer
- 2026-12-18：iteration 2，共识 pass #review-20261218-m1-wi5-control-size-density-plan-2-8e4f1c72

## Verification

- payload 5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6 base=25c5904b5d88100541baea45d490cbfa9ed87508 paths=["docs/architecture/container-spacing-design.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi5-control-density-contract.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts","packages/theme-tokens/src/__tests__/token-contract-helpers.ts","packages/theme-tokens/src/control-size-contract.test.ts","packages/theme-tokens/src/styles.css","packages/theme-tokens/src/token-contract.test.ts"]
- pass plan-status wi5-exec-20261218-plan-status exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass typecheck wi5-exec-20261218-typecheck exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass build wi5-exec-20261218-build exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass lint wi5-exec-20261218-lint exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass test wi5-exec-20261218-test exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass check wi5-exec-20261218-check exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass style-ratchet wi5-exec-20261218-style-ratchet exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6
- pass baseline-compare wi5-exec-20261218-baseline-compare exit=0 payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6

## Execution

- Executor: wi5-executor
- 执行说明：按 active 计划 Phase 1–4 执行并勾选计数域；未 commit/stage，未勾 roadmap，未改 Draft Review Record / Closure，未触碰 `flux-guide/` 目录、`knip.json` hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`。Phase 1 在 `styles.css` 现有 bare `:root` 加入 45 个 M1-WI5 token（含 `--radio-indicator-size`；字段 legend 前缀为 `--fieldset-*`）并按计划完成 WI4 carve-out（helper `CONTROL_TOKEN` 前缀判定 + token-contract fixtures + theme-compatibility 文档）。Phase 2 新增 `control-size-contract.test.ts`（13 tests）与纯扫描 helper `src/__tests__/control-size-contract-helpers.ts`（计划允许的测试支持文件，≤500 行，无 unused export）覆盖注册表/geometry/typography/field CSS/drift/owner-doc sync/负例；镜像部分组件断言按 helper 纯函数返回 issue 列表，仍逐项断言 literal-or-token。Phase 3 三份 owner docs、audit snapshot、daily log 已落盘。偏差：`--fieldset-legend-*` 作为 `--field-*` 字段排版族的一部分被纳入 sanctioned scope-override 前缀（`--control|field|fieldset|selection|switch`），文档与 tests 一致；无其它计划外产品改动。record-note 评估：无新 bug/lesson。验证详情与证据见 `docs/audits/style-system-refactor/wi5-control-density-contract.md`。

## Closure

- dispatch audit #audit-20261218-m1-wi5-control-size-density-plan-1-3f7a9c12 to wi5-closure-auditor
- accepted #audit-20261218-m1-wi5-control-size-density-plan-1-3f7a9c12: independent closure audit accepted (0 Blocking / 0 Major / 1 Minor — `--radio-indicator-size` outside sanctioned scope-override regex/docs; 12-path payload, 45 tokens, 31/31 boxes, theme-tokens 43/43, ratchet 2465/46/93/2375/2602/0/0, both visual compare runs exit 0) payload=5914cb5b3b86d7c94bfb205c7077d81e60c9354731f98481286dec3a64fe1af6 ownership=whole-files

## Deferred But Adjudicated

### Badge geometry adoption (WI8)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: Badge (`h-5` 20px, `rounded-4xl`, `px-2`, `gap-1`, `text-xs`, icon `size-3`, `ring-[3px]`) is existing content-chrome geometry recorded in the WI5 audit compatibility/outlier table; WI5 minimum contract covers action/field/selection/switch controls and must not change Badge visuals; WI8 owns Badge migration and may add its tokens.
- Successor Required: yes — WI8 selection/content chrome migration.

### UI `Label`/`Field` typography adoption (WI8/WI10)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: UI `Label`/`Field` typography (`Label text-sm leading-none font-medium`; `FieldLabel leading-snug`; `FieldTitle text-sm leading-snug font-medium`; `FieldLegend legend text-base/label text-sm font-medium`; `FieldDescription text-sm leading-normal font-normal`) is a separate label system from Flux renderer field typography; WI5 freezes the renderer field tokens and records UI values as outliers/successor; no visual change in WI5.
- Successor Required: yes — WI8 UI controls and WI10 field typography migration.
