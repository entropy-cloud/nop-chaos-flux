# M1-WI5 控件尺寸、密度与字段排版最小契约审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md`
> Owner docs：`docs/architecture/styling-system.md` §Control Size, Density And Field Typography Contract (M1-WI5)、`docs/architecture/container-spacing-design.md` §Field Typography Tokens (M1-WI5)、`docs/architecture/theme-compatibility.md` §Theme Token Single Source And Extension Contract (M1-WI4) 的 scope-override carve-out
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> 相对 WI4 HEAD：`25c5904b5d88100541baea45d490cbfa9ed87508`（2026-12-18）。

## 1. 交付决策

- `packages/theme-tokens/src/styles.css` 的现有 bare `:root` 中新增一组 M1-WI5 语义 token，作为控件几何、控件排版与字段排版的唯一默认值来源；值逐项等于当前组件 / `default-spacing.css` 的字面值，**不迁移任何组件 class 表、不改任何主题值、不改视觉**。
- 两条轴彼此独立：geometry（height / padding / icon / gap / radius）与 typography（font-size / line-height ratio / weight）。`sm` 在两个轴上同名不同义，本 WI 显式冻结差异，统一留给 WI7–WI9。
- `--control-line-height-{xs,sm,base}` 采用 Tailwind v4 的 unitless ratio（`calc(1 / 0.75)` / `calc(1.25 / 0.875)` / `calc(1.5 / 1)`）；`compact`（`text-[0.8rem]`）现行未设 line-height，故意不造 `--control-line-height-compact`。字段 remark 同理继承、不造 line-height token。
- `--switch-thumb-size-{sm,md}` 用 rem（对应 `size-3`/`size-4`），switch track 用现行 px 任意值（`24px×14px` / `32px×18.4px`）；`--control-border-width` 被 selection checkbox/radio 复用，**不新增** `--selection-control-border-width`。
- WI4 carve-out：`--control-*` / `--field-*` / `--fieldset-legend-*` / `--selection-*` / `--switch-*` 是 sanctioned **scope-overridable** semantic control tokens，允许在非 global host/page scope（`.nop-theme-root`、`.at-root`、嵌入 widget root）覆盖；global `:root` 仍禁止，共享 base/radius/sidebar 名（`--background`、`--radius`、`--sidebar*` 等）仍禁止。`validatePageSkinDeclaration` 按前缀判定并给 global 明确报错。
- `--space-*` 仍是 11 个布局间距 token（含 `--space-block-gap`）；本 WI 只补齐 owner doc 漏列行，不新增/删除。普通局部 padding/gap 继续 Tailwind utility，不新增 `--padding-4` 等数字标尺副本，不引用 `--spacing-*`/`--text-*`/`--font-*`。
- 仅允许的 `var()` 引用是 `--radius` 与 `--radius-md`；所有 token 为普通 custom property，无 `!important`、无 `@theme` 变化、无 `@layer` 变化。

## 2. Token 注册表（全量 45 个，bare `:root` 单源）

`| Token | Value |` 两列与 live `packages/theme-tokens/src/styles.css` 逐项一致（由 `control-size-contract.test.ts` 对照断言）。

| Token                                | Value                         |
| ------------------------------------ | ----------------------------- |
| `--control-height-xs`                | `1.5rem`                      |
| `--control-height-sm`                | `1.75rem`                     |
| `--control-height-md`                | `2rem`                        |
| `--control-height-lg`                | `2.25rem`                     |
| `--field-textarea-min-height`        | `4rem`                        |
| `--control-padding-x`                | `0.625rem`                    |
| `--control-padding-x-compact`        | `0.5rem`                      |
| `--field-padding-x`                  | `0.75rem`                     |
| `--control-icon-size-xs`             | `0.75rem`                     |
| `--control-icon-size-sm`             | `0.875rem`                    |
| `--control-icon-size-md`             | `1rem`                        |
| `--control-gap-xs`                   | `0.25rem`                     |
| `--control-gap-md`                   | `0.375rem`                    |
| `--control-font-size-xs`             | `0.75rem`                     |
| `--control-font-size-sm`             | `0.875rem`                    |
| `--control-font-size-base`           | `1rem`                        |
| `--control-font-size-compact`        | `0.8rem`                      |
| `--control-line-height-xs`           | `calc(1 / 0.75)`              |
| `--control-line-height-sm`           | `calc(1.25 / 0.875)`          |
| `--control-line-height-base`         | `calc(1.5 / 1)`               |
| `--control-font-weight`              | `500`                         |
| `--field-label-font-size`            | `13px`                        |
| `--field-label-line-height`          | `1.4`                         |
| `--field-label-font-weight`          | `500`                         |
| `--field-label-padding-top`          | `6px`                         |
| `--field-message-font-size`          | `12px`                        |
| `--field-message-line-height`        | `1.4`                         |
| `--field-remark-font-size`           | `11px`                        |
| `--fieldset-legend-font-size`        | `0.875rem`                    |
| `--fieldset-legend-font-weight`      | `500`                         |
| `--control-border-width`             | `1px`                         |
| `--control-ring-width`               | `3px`                         |
| `--control-disabled-opacity`         | `0.5`                         |
| `--control-radius`                   | `var(--radius)`               |
| `--control-radius-compact`           | `min(var(--radius-md), 10px)` |
| `--selection-control-size`           | `1rem`                        |
| `--selection-control-radius`         | `4px`                         |
| `--selection-control-indicator-size` | `0.875rem`                    |
| `--radio-indicator-size`             | `0.5rem`                      |
| `--switch-width-sm`                  | `24px`                        |
| `--switch-height-sm`                 | `14px`                        |
| `--switch-width-md`                  | `32px`                        |
| `--switch-height-md`                 | `18.4px`                      |
| `--switch-thumb-size-sm`             | `0.75rem`                     |
| `--switch-thumb-size-md`             | `1rem`                        |

分组读法：高度与字段 textarea `--control-height-*` / `--field-textarea-min-height`；共享水平 padding `--control-padding-x*` / `--field-padding-x`；icon/gap `--control-icon-size-*` / `--control-gap-*`；control typography `--control-font-size-*` / `--control-line-height-*` / `--control-font-weight`；字段排版 `--field-*` / `--fieldset-legend-*`；border/focus/disabled/radius `--control-border-width` / `--control-ring-width` / `--control-disabled-opacity` / `--control-radius*`；selection `--selection-*` / `--radio-indicator-size`；switch `--switch-*`。

## 3. 组件兼容矩阵（source-contract 锁定 literal-or-token）

测试对 live 组件源（`packages/ui/src/components/ui/{button,input,textarea,select,native-select,toggle,tabs,checkbox,radio-group,switch,badge,label,field}.tsx`）逐项断言：允许现行字面 utility / 任意值，**或**迁移后的对应 `var(--token)` 消费（WI7–WI9 迁移无需弱化契约）。

| 组件                      | Size / state           | Height                                                                               | 水平 padding                                          | Typography                                                            | Icon / gap                                                        | Radius                                                       |
| ------------------------- | ---------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| Button                    | xs / sm / default / lg | `h-6`=xs，`h-7`=sm，`h-8`=md，`h-9`=lg；icon-only `size-6/7/8/9` 为 derived geometry | `px-2` xs=compact；`px-2.5` = `--control-padding-x`   | `text-xs` xs；`text-[0.8rem]` sm；`text-sm` default/lg；`font-medium` | `size-3`/`size-3.5`/`size-4`；`gap-1` xs/sm、`gap-1.5` default/lg | `rounded-lg`；xs compact 10px；sm 12px 例外                  |
| Input                     | sm / default           | `h-7` sm / `h-8` default；`file:h-6` derived                                         | `px-2` sm=compact；`px-3` default=`--field-padding-x` | `text-sm` sm；`text-base` 后 `md:text-sm`                             | `ring-3`、`opacity-50`                                            | `rounded-lg`（无 sm 半径区别）                               |
| Textarea                  | default                | `min-h-16` = `--field-textarea-min-height`                                           | `px-2.5` = `--control-padding-x`                      | `text-base` 后 `md:text-sm`                                           | `ring-3`、`opacity-50`                                            | `rounded-lg`                                                 |
| Select (SelectTrigger)    | xs / sm / default      | `h-7` xs/sm、`h-8` default                                                           | `pl-2.5` = `--control-padding-x`；`pr-2` private      | 所有 size 均 `text-sm`                                                | `gap-1.5`；icon `size-4`                                          | `rounded-lg`；sm compact（10px）                             |
| NativeSelect              | xs / sm / default      | `h-8` default、`h-7` sm/xs                                                           | `pl-2.5` = `--control-padding-x`；`pr-8` private      | `text-sm` default/sm；`text-xs` xs                                    | icon `size-4`                                                     | `rounded-lg` default；sm compact；xs `rounded-md` 公式       |
| Toggle                    | sm / default / lg      | `h-7`/`h-8`/`h-9`；`min-w-7/8/9` derived                                             | `px-2.5` = `--control-padding-x`                      | `text-sm` default/lg；`text-[0.8rem]` sm；`font-medium`               | sm `size-3.5`，fallback `size-4`；`gap-1`                         | `rounded-lg`；sm 12px 例外                                   |
| Tabs                      | list / trigger         | list `h-8`                                                                           | trigger `px-1.5` private                              | trigger `text-sm`、`font-medium`                                      | trigger `gap-1.5`、icon `size-4`                                  | list `rounded-lg`；trigger `rounded-md` 公式                 |
| Checkbox / RadioGroupItem | default                | `size-4` = `--selection-control-size`                                                | —                                                     | —                                                                     | checkbox indicator `size-3.5`；radio dot `size-2`；border 1px     | checkbox square `rounded-[4px]`；circle/radio `rounded-full` |
| Switch                    | sm / default           | track `w-[24px] h-[14px]` / `w-[32px] h-[18.4px]`                                    | —                                                     | —                                                                     | thumb `size-3` sm / `size-4` default                              | `rounded-full`                                               |

字段 CSS（`packages/flux-react/src/default-spacing.css`）的兼容断言：label `font-size 13px`、`font-weight 500`、`line-height 1.4`、label-left/right `padding-top 6px`；error/hint/description `font-size 12px`、`line-height 1.4`；remark `font-size 11px`（无 line-height、继承）；legend `font-size 0.875rem`、`font-weight 500`。每项的声明值必须是兼容字面值或对应的 `var(--field-*)` / `var(--fieldset-legend-*)` token（允许 WI10 迁移）；token 默认值与之逐项相等。

## 4. Drift / outlier / 后继登记（全部本 WI 不统一）

- `Button/Toggle sm 0.8rem`：Button/Toggle sm 用 `text-[0.8rem]`（`--control-font-size-compact`，继承 line-height），而 `Input/Select/NativeSelect sm text-sm` 用 0.875rem token pair；统一留给 WI8/WI9。
- `Input sm 8px vs Button/Toggle/Select sm 10px`：Input sm `px-2` 对应 `--control-padding-x-compact`；Button/Toggle/Select sm 用 10px `--control-padding-x`。
- `Input default 12px vs Button/Toggle/Select default 10px`：Input default `px-3` 对应 `--field-padding-x`；Button/Toggle/Select default 用 10px。
- `Select xs text-sm vs NativeSelect xs text-xs`：Select xs 保持 `text-sm`；NativeSelect xs 用 `text-xs`。
- `Button xs 10px`：compact radius `min(var(--radius-md), 10px)`；`Button sm / Toggle sm 12px`：`rounded-[min(var(--radius-md),12px)]` 为独立例外；`NativeSelect xs / TabsTrigger` 的 `rounded-md calc(var(--radius) - 2px)` 是 10px 的独立 preset 公式，**绝不能**混同为 `--control-radius-compact`。
- `Input/Textarea mobile text-base vs md:text-sm`：`md` 以下 base typography，之后 sm；Select 始终 `text-sm`。
- `vertical padding` 不入 token：Input `py-1`、Textarea `py-2`、Select `py-2`、NativeSelect `py-1`/`py-0.5`/`py-0`、TabsTrigger `py-0.5` 均为组件私有，交 WI7/WI8。
- `compact and remark line-height inherit`：没有 `--control-line-height-compact` 假值；`text-[0.8rem]` 不设 line-height，field remark 规则不设 line-height，二者按父级继承。
- `component-private`：end/icon-inline paddings（`has-data-[icon=inline-end]:pr-2` / `pr-1.5`、`has-data-[icon=inline-start]:pl-2` / `pl-1.5`）、Select/NativeSelect `pr-2` / `pr-8`、TabsTrigger `pl-1` / `pr-1`、Toggle `min-w-7/8/9`、Button `icon-only size-6/7/8/9`、Input `file:h-6`、以及全部 vertical padding 都明确不进 token 族，交 WI7/WI8；`--control-padding-x` 不声称覆盖全部 padding。
- `out-of-M1-WI5-contract` —— Badge geometry（WI8 后继）：`h-5`（20px）、`rounded-4xl`、`px-2`、`gap-1`、`text-xs`、icon `size-3`、`ring-[3px]`；其中 `focus-visible:ring-[3px]` 与 `--control-ring-width` 同值 3px，但 Badge 的采用属于 WI8。
- `out-of-M1-WI5-contract` —— UI `Label`/`Field` typography（WI8/WI10 后继）：`Label text-sm leading-none font-medium`；`FieldLabel leading-snug`；`FieldTitle text-sm leading-snug font-medium`；`FieldLegend legend text-base / label text-sm / font-medium`；`FieldDescription text-sm leading-normal font-normal`。这是独立于 Flux renderer 字段排版的 UI label 系统，本 WI 不混入。

## 5. WI4 scope-override carve-out 同步

- `docs/architecture/theme-compatibility.md` 的 token classes 表新增 semantic control tokens 行，并在 host/page scope 命名节新增 “Sanctioned control-token scope overrides (M1-WI5)” 条目：允许非 global host/page scope 覆盖 `--control-*` / `--field-*` / `--fieldset-legend-*` / `--selection-*` / `--switch-*`；global `:root` 与共享 base/radius/sidebar 名仍禁止。
- `packages/theme-tokens/src/__tests__/token-contract-helpers.ts` 的 `validatePageSkinDeclaration` 新增 control 前缀判定：非 global 允许；global 报 `must be scoped to a non-global host/page container; global :root overrides are forbidden`；共享 token 名先命中既有 shared 错误。
- `packages/theme-tokens/src/token-contract.test.ts` 新增 synthetic fixtures：`.at-root` / `.nop-theme-root` 设置 control token 合法；`:root` 设置 control token 拒绝（must be scoped）；`--background` / `--radius` 仍拒绝；`.at-root { --host-accent }` 仍合法。既有的 39-key / 单源 / legacy 测试保持全绿。
- WI4 live global 扫描仍只关心 global `:root`/`@theme` 块；页面 scope 的 control token 覆盖不在失败集内，且不改变 WI2 的 duplicate global token 计数（仍 0/0）。

## 6. 契约测试与负例（live + synthetic）

- 文件：`packages/theme-tokens/src/control-size-contract.test.ts`（source-contract，读 repo 源，不依赖 dist/浏览器）；纯扫描 helper `packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts`（为 500 行预算拆分，`src/**/__tests__` 不进入 dist）。
- token 注册表：精确名字→值 45 项；只在 bare `:root` 定义、四个主题块不覆盖；无 `!important`；不引用 `--spacing-*`/`--text-*`/`--font-*`；无 generic numeric scale 名；无 `--selection-control-border-width`；无 `--control-line-height-compact`；既有 `--space-*` 恰 11 个且含 `--space-block-gap`。
- geometry：Button 4 档高度、Input/Select/NativeSelect/Toggle 对应档、Tabs list `h-8`、Textarea `min-h-16`；icon-only / Toggle min-width / `file:h-6` derived；共享水平 padding 与 component-private 字面值；icon/gap；border/focus/disabled/radius；compact 仅 Button xs / Select sm / NativeSelect sm；12px 与 rounded-md 公式例外；selection/switch。
- typography：Button xs / sm/default / Input base→sm / Select / NativeSelect xs / Toggle / TabsTrigger `text-sm` / `font-medium` / unitless ratios / compact 无 line-height token；field CSS literal-or-var 映射；Badge 与 UI Label/Field 的 out-of-contract 登记。
- 负例（纯 helper）：改值（`--control-height-md` 2rem→1.75rem）、缺项（`--switch-height-md`）、重复（同 block / theme block）、非法标尺副本（`--padding-4`）、非法标尺引用（`var(--spacing-4)`）、`!important`、重复 border token（`--selection-control-border-width`）均被 `validateControlTokenRegistry` 检出；`:root` control override 被 `validatePageSkinDeclaration` 拒绝、`.at-root` 同名覆盖通过、`.at-root --background` 被共享 token 规则拒绝。负例同时用“清空某个组件源后兼容 helper 必报 issue”证明兼容断言非空断言。
- 定向运行：`pnpm --filter @nop-chaos/theme-tokens test` —— 4 files / 43 tests passed（`index.test.ts` 2、`styles.test.ts` 12、`token-contract.test.ts` 16、`control-size-contract.test.ts` 13），exit 0。
- 运行：`pnpm --filter @nop-chaos/theme-tokens build` exit 0，`dist/styles.css` 与 src 同内容（含新 tokens）。

## 7. WI2 ratchet（不变）

- `node scripts/check-style-system-ratchet.mjs` exit 0；`--json` 的 metrics 与 baseline 一致：`2465/46/93/2375/2602/0/0`（unlayeredCssRules / unlayeredCssFiles / importantDeclarations / arbitraryUtilityTokens / literalColorTokens / duplicateGlobalTokenNames / duplicateGlobalTokenExtraDefinitions）。
- 原因：仅在既有一个 bare `:root` 规则内新增 custom-property 声明，不新增规则 / 颜色 / 任意值 utility / `!important`，也不新增重复 global token；**未改** `scripts/baselines/style-system-ratchet-baseline.json`。

## 8. 构建产物 token 证据

- `pnpm build` exit 0（49/49 tasks）；playground 产物 `apps/playground/dist/assets/index-Bf93X4Fg.css`（sha256 `dd38c222d21d510020a1564bfabfee26f5943b14fde1eba5856222b13a93b66c`，544,034 bytes）、`packages/theme-tokens/dist/styles.css` 已检查。
- 新 tokens 在 minified playground CSS 中命中 45/45：`--control-height-md:2rem`、`--field-label-font-size:13px`、`--switch-height-md:18.4px`、`--control-radius-compact:min(var(--radius-md),10px)` 等；`packages/theme-tokens/dist/styles.css` 45/45 命中。WI4 after CSS 为 `index-CLyWIvAU.css`（542,392 bytes），本次 `index-Bf93X4Fg.css`（544,034 bytes）增量仅来自新增 custom-property 声明；未改组件/规则/主题值，故渲染样式应等价（由视觉 compare 证明）。
- `packages/theme-tokens/dist/styles.css` 与 `packages/theme-tokens/src/styles.css` 直接对比（copy-build-assets 复制）：`cmp` exit 0、完全一致（无输出）；dist 中 family token 计数 45。

## 9. 视觉基线（不改 PNG/阈值）

- `node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare`：run `2026-12-17T21-34-59-495Z-style-system-baseline`，exit 0（41,218ms，1 passed / 0 failed / 1 total）。
- `node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare`：run `2026-12-17T21-35-47-192Z-airtable-replica-visual`，exit 0（8,125ms，1 passed / 0 failed / 1 total）。
- 仅这两个相关视觉 spec（不声称 full e2e）；未改 PNG、阈值、组件，tokens 尚无消费者，预期视觉零变化。

## 10. 仓库验证

- `pnpm typecheck`：exit 0（49/49 tasks）。
- `pnpm build`：exit 0（49/49 tasks）。
- `pnpm lint`：exit 0。
- `pnpm test`：exit 0（93/93 tasks；log 汇总 2,174 test files / 18,664 tests passed，另有 2 skipped files / 4 skipped tests；首轮无 flake）。
- `pnpm check`：exit 0（含 `check:style-system-ratchet`、`check:scanner-baselines`、`check:duplicates-baseline`、`check:knip-baseline` 等）。
- `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md`：exit 0（`receipt integrity: PASS`；Phase 1–4 计数域 31/31 已勾选、8 个 verify pass 行齐全，只剩预期的 independent closure acceptance）。

## 11. 交付白名单（显式路径）

- `packages/theme-tokens/src/styles.css`
- `packages/theme-tokens/src/control-size-contract.test.ts`（新增）
- `packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts`（新增，测试支持文件）
- `packages/theme-tokens/src/token-contract.test.ts`
- `packages/theme-tokens/src/__tests__/token-contract-helpers.ts`
- `docs/architecture/theme-compatibility.md`
- `docs/architecture/styling-system.md`
- `docs/architecture/container-spacing-design.md`
- `docs/audits/style-system-refactor/wi5-control-density-contract.md`（新增，本文件）
- `docs/logs/2026/12-18.md`
- `docs/plans/style-system-refactor/m1-wi5-control-size-density-plan.md`

未触碰：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`、`_tmp/`（执行临时产物可弃）、`tests/e2e/artifacts/**`、`tests/e2e/__snapshots__/**`、`docs/roadmaps/style-system-refactor-roadmap.md`、Draft Review Record、Closure、WI2 baseline、任何组件 TSX/CSS、`default-spacing.css`、主题值、`scripts/**`。未 stage / commit。

## 12. 交接与残余风险

- **WI7–WI9**：用 tokens 替换组件 class 表（`@layer components` / marker hooks，遵守 WI3 层序），保持本文件矩阵与全部 drift 原样；`--control-radius-compact` 仅给 Button xs / Select sm / NativeSelect sm；12px 与 `rounded-md` 公式例外不得误用。
- **WI10**：用 `var(--field-*)` / `var(--fieldset-legend-*)` 替换 `default-spacing.css` 字面值，保留 selector scope 与继承语义并重跑 WI1 基线；不在该迁移里新增 spacing token。
- **WI8**：Badge geometry 与 UI Label/Field typography 的采用（如需要），不得静默扩大 WI5 token set。
- **WI17**：词汇/债务收口。
- **残余风险**：tokens 目前无 live 消费者（WI7–WI10 才迁移），因此本 WI 视觉零变化；若某组件未来采用 token 后与当前 literals 有细微差异，由对应迁移 WI 的视觉 compare 捕获。`--control-radius-compact` 使用 `min(var(--radius-md), 10px)`，与 `rounded-md` 的 `calc(var(--radius) - 2px)` 在默认 `--radius = 12px` 下同值 10px 但语义不同，后续主题覆盖 `--radius` 时两者会分叉，这是保留的显式例外而非缺陷。`fieldset-legend` 属于字段排版族前缀 `--fieldset-*`，与 `--field-*` 同受 scope-override carve-out 约束。
- **record-note 评估**：无需新增 `docs/bugs/`（无产品缺陷，只有登记好的既有 drift/例外）；无需新增 `docs/lessons/`（无新跨会话规则；Tailwind unitless ratio 与现有 WI4 约定一致）。
