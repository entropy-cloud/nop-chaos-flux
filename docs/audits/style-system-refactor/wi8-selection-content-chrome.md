# M1-WI8 选择与内容 chrome 控件默认皮肤迁移审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi8-selection-content-chrome-plan.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载。
> 相对 WI7 后基线：`55fb901b2`（WI7 交付）；执行时 HEAD `ffcb2fedf`。

## 1. 交付决策

- 10 个共享 UI 源（checkbox / radio-group / switch / tabs / badge / card / dropdown-menu / context-menu / menubar / command）的默认视觉 skin 从 TSX class table 迁入 `packages/ui/src/styles/components.css` 的**同一个** `@layer components` 块（WI7 carrier 头部与块不变，仅新增规则）；TSX 只保留 `nop-ui-*` marker、data 属性、`peer`/`group/*` marker、行为/状态逻辑与登记保留的跨组件消费者覆盖。
- **UI-only 命名空间**：所有新 carrier hook 为 `nop-ui-*`。既有 renderer marker（`nop-checkbox`/`nop-switch`/`nop-radio-group`/`nop-tabs`/`nop-card`/`nop-command`/`nop-menubar`/`nop-context-menu`/`nop-dropdown-menu`）保持原样、不被 repurpose；renderer CSS 继续只认这些。
- `data-slot` 保留原值（含 CommandInput `input-group-control`），marker 仅新增不改写。
- 不新增 token / layer / 依赖 / `@plugin` / `!important`；dark 变体沿用 `@custom-variant`。

## 2. 迁移矩阵（族 → marker / data → carrier 规则）

| 族         | 文件                                   | 新增 marker（摘要）                                                                                                                                   | data 状态                                                                                 | carrier 规则要点                                                                                                                                                                                                                                                                 |
| ---------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkbox   | checkbox.tsx                           | `nop-ui-checkbox`, `-indicator`, `-dot`                                                                                                               | `data-shape`（Base UI checked/indeterminate/invalid/disabled）                            | base 尺寸/边框/after/焦点环/禁用/无效/dark/checked/indeterminate；`[data-shape='square']` 用 `--selection-control-radius`，circle `rounded-full`；indicator `[&>svg]:size-(--selection-control-indicator-size)` + square indeterminate 切换；dot `size-(--radio-indicator-size)` |
| RadioGroup | radio-group.tsx                        | `nop-ui-radio-group`, `-item`, `-indicator`, `-dot`                                                                                                   | `data-layout="default"`（无 render 时）                                                   | `[data-layout='default']` 才 grid/gap-2；item 尺寸/token 边框/after/焦点/禁用/无效/dark/checked；dot 绝对居中                                                                                                                                                                    |
| Switch     | switch.tsx                             | `nop-ui-switch`, `-thumb`                                                                                                                             | `data-size`（Base UI checked/unchecked/disabled）                                         | `[data-size='default'/'sm']` 读 `--switch-width/height-*`；thumb 按祖先 `data-size` 读 `--switch-thumb-size-*`、checked 位移、dark 颜色                                                                                                                                          |
| Tabs       | tabs.tsx                               | `nop-ui-tabs`, `-list`, `-list-variant-*`, `-trigger`, `-content`                                                                                     | `data-orientation`（root/list）、`data-variant`（list）、Base UI `data-active`（trigger） | orientation 布局；list 读 `--control-radius`；trigger 显式 `rounded-[calc(var(--radius)-2px)]`、`text-[length:var(--control-font-size-sm)]`+line-height、`--control-ring-width`、after underline；line active after；content 排版                                                |
| Badge      | badge.tsx                              | `nop-ui-badge`, `-variant-default/secondary/destructive/outline/ghost/link/success/warning`                                                           | `data-slot="badge"` + variant（useRender state 不变）                                     | base `h-5`/`rounded-4xl`/`px-2`/`py-0.5`/`text-xs`/`gap-1`/`font-medium`/focus/`[&>svg]:size-3`（非 important）；8 variants                                                                                                                                                      |
| Card       | card.tsx                               | `nop-ui-card`, `-header/-title/-description/-action/-content/-footer`                                                                                 | `data-size`, `data-interactive`（onClick 时）                                             | `rounded-[calc(var(--radius)+4px)]`；`[data-size='sm']`；`[data-interactive]` focus ring；各 part 规则；`font-heading` 留 TSX                                                                                                                                                    |
| Menu 家族  | dropdown-menu / context-menu / menubar | `nop-ui-dropdown-menu-*` / `nop-ui-context-menu-*` / `nop-ui-menubar-*`（content/item/label/separator/shortcut/indicator/sub-trigger/sub-content 等） | Base UI open/closed/side/highlighted/disabled/checked/variant/inset                       | 共享 `:is(...)` 分组选择器承载 content/item/label/separator/shortcut/sub-trigger/indicator 共同 skin；family 差异规则在后；enter/exit 显式 keyframes + data-side 位移；sub-content 追加 marker                                                                                   |
| Command    | command.tsx                            | `nop-ui-command`, `-input-wrapper`, `-input`, `-list`, `-empty`, `-group`, `-separator`, `-item`, `-item-indicator`, `-shortcut`, `-search-icon`      | cmdk data-selected/disabled；保留 `data-slot="input-group-control"`                       | `nop-ui-command-input` 承载 input 自身默认样式，**绝不带 `nop-input`**；`no-scrollbar` 留 TSX（inert）；跨组件 `!` 覆盖保留并登记                                                                                                                                                |

## 3. WI5 token 消费与 literal 例外

- **消费**：`--selection-control-size/radius/indicator-size`、`--radio-indicator-size`、`--switch-width/height/thumb-size-{sm,md}`、`--control-ring-width`、`--control-disabled-opacity`、`--control-border-width`、`--control-radius`、`--control-gap-md`、`--control-font-size-sm`、`--control-font-weight`、`--control-icon-size-md`。
- **literal 例外（WI5 无该语义 token；WI17 前不新增）**：Badge `h-5`/`rounded-4xl`/`px-2`/`py-0.5`/`text-xs`/`gap-1`/icon `size-3`/`ring-[3px]`；Tabs list `p-[3px]`/trigger `h-[calc(100%-1px)]`/`px-1.5 py-0.5`/after 偏移；Card/Menu/Command 的 scale、`w-(--anchor-width)`/`min-w-*`、`p-1`/`py-1`/`px-1.5`、item 圆角 `calc(var(--radius)-*)`、Command `rounded-sm` → `calc(var(--radius)-4px)`。
- **preset 解析值**：carrier 只 reference tailwindcss + theme-tokens，故 `rounded-lg→var(--radius)`、`rounded-md→calc(var(--radius)-2px)`、`rounded-sm→calc(var(--radius)-4px)`、`rounded-xl→calc(var(--radius)+4px)`、`shadow-*→var(--shadow-*)` 全部显式书写。TabsTrigger 的 WI5 `rounded-md` 期望已改为显式 `rounded-[calc(var(--radius)-2px)]`。

## 4. `!important` 处置表

| 位置                            | 原形态                                                                | 处置                                                          | 理由/证据                                                                                      |
| ------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| badge.tsx base                  | `[&>svg]:size-3!`                                                     | 迁入 carrier 非 important `[&>svg]:size-3`                    | 消费者 `size-3`/`h-3 w-3` 均 12px；utilities 层即使胜出值相同；computed probe badge svg 0 差异 |
| menubar.tsx MenubarItem         | `data-[variant=destructive]:*:[svg]:text-destructive!`                | 迁入 carrier 非 important                                     | computed probe menubar destructive item svg 颜色 0 差异；无更高优先级竞争规则                  |
| menubar.tsx MenubarCheckboxItem | 同上                                                                  | 迁入 carrier 非 important                                     | 同上                                                                                           |
| command.tsx Command root        | `rounded-xl!`                                                         | 迁入 carrier 非 important `rounded-[calc(var(--radius)+4px)]` | 默认 skin 非跨组件覆盖；无 important 消费者                                                    |
| command.tsx CommandDialog       | `rounded-xl!`（DialogContent）                                        | **保留 TSX**                                                  | 跨组件消费者覆盖（WI9 DialogContent）                                                          |
| command.tsx CommandInput        | `h-8! rounded-lg! shadow-none! *:data-[slot=input-group-addon]:pl-2!` | **保留 TSX**                                                  | 跨组件消费者覆盖（WI7 InputGroup）                                                             |
| command.tsx CommandItem         | `in-data-[slot=dialog-content]:rounded-lg!`                           | **保留 TSX**                                                  | 跨组件消费者覆盖（WI9 dialog content）                                                         |

允许的 `!` 只减不增（carrier 内 0 处）。

## 5. 测试清单

- 新增 `packages/ui/src/__tests__/selection-content-skin-contract.test.ts`（10 tests）+ `selection-content-skin-contract-helpers.ts`（真实 detector：findRule / ruleBodiesFor / familyHas / tokenConsumed / hasImportant / classStrings / classTokens / disallowedUtilities / dataSlotOnlyMenuSelectors / selectorGroupContaining；含负例）。
- 等义更新：`packages/ui/src/components/ui/badge.test.tsx`、`checkbox.test.tsx`、`tabs.test.tsx`、`v12c-p1-ui-consistency.test.tsx`、`v12f-p2-ui-consistency.test.tsx`、`packages/ui/src/__tests__/command-item-selected-accent.test.tsx`（class-string → marker + carrier 规则断言，未删除行为覆盖）；`packages/theme-tokens/src/control-size-contract.test.ts` + helper（Checkbox/RadioGroup/Switch/Tabs/Badge 改读 carrier 族级切片；Tabs 圆角断言改显式值）。
- 追加等义更新（full `pnpm test` 暴露）：`flux-renderers-basic/src/__tests__/basic-coverage-gaps.test.tsx`（Badge `bg-*` → variant marker）、`basic-page-and-layout-structure.test.tsx`（tabs root `flex-col` → carrier orientation 规则）、`flux-renderers-content/src/status.test.tsx`（Badge `bg-*` → variant marker）。未删除行为覆盖。
- 未受影响/保持通过：`basic-tabs-behavior`（renderer `.nop-tabs-root`/`.nop-tabs-content` null）、`widget-markers-contract`、`choice-markers-contract`（renderer `nop-*` marker）、`flux-renderers-content/src/card.test.tsx`、command a11y/portal 测试。
- 既有 flake：`flux-renderers-data/src/__tests__/table-lazy-children-scope-dispose.test.tsx` 在并发满载的 full run 中偶发失败、隔离复跑 3/3 绿（与 WI8 触达面无关，未改该测试）。
- 计数：`@nop-chaos/ui` 83 files / 468 tests；`@nop-chaos/theme-tokens` 4 files / 43 tests；full suite 计数见 §10。

## 6. 真实浏览器 computed probe

- 临时 mount `apps/playground/src/wi8-probe-mount.tsx` + 临时路由 `#/lab/wi8-probe`（交付前删除）；探针 `_tmp/wi8-computed-probe.flux-spec.ts`；属性集闭合 = 完整 `getComputedStyle` enumerable − 显式 allowlist（空）+ 显式 `--tw-*` 查询清单；`(label,section,key,property)` 稳定排序。
- 状态配方：checked/indeterminate/disabled/invalid/size/variant/layout/open-side 用组件 props；focus-visible 用真实 Tab 遍历；菜单 open 用真实 click、submenu 真实 click、highlight 真实 ArrowDown；context menu 真实右键；command dialog 真实 click + Escape；dark 用 `data-mode`。`ft.evaluate` 仅用于读取 computed/activeElement。
- **before**：run `2026-12-18T09-53-46-560Z-wi8-computed-probe`，381 subjects，sourceHash `22017b19063ca9b4...`，dataHash `d6e7c4c32b51feb4...`（迁移前源码，含 stash 复跑）。
- **after（最终源码）**：run `2026-12-18T10-10-24-843Z-wi8-computed-probe`，381 subjects，sourceHash `562ccd2439244384...`，dataHash `209fc591c6c5e2b5...`（保留产物 `_tmp/wi8-computed-after.json` 的实际元数据；此前审计误抄为 `68c62789…`/`ee8ddfde…`，无任何产物支持，已按 closure audit 更正）。原始 `dataHash` 与 before 不同仅因 `getComputedStyle` 属性插入顺序：对 data 做 canonical 排序后 `sha256=2193537442d22187`，两者逐字节相同。
- **结果：369,924 个属性逐一对比，0 差异，0 missing，0 extra。**
- **探针时效披露**：after 捕获（18:10）早于 components.css 的最终 prettier 格式化（18:40）；经 stash 对象核对，此后唯一变化是格式（`.95`→`0.95`、`:is()` 换行），语义未变，故证据仍有效但不声称覆盖最终字节。
- **command focus-ledger 核对**：`.nop-ui-command-input` 自身不含 `focus-visible` 规则；ledger 中 command 的 `focus-visible` tag 仍来自 command.tsx 注释字面量，未被 WI8 改变（ledger 与 HEAD 一致、`check:focus-ledger` in sync、无 tag 退化）。该 tag 非 carrier 规则驱动，记录而不强行改 tag。 无“已批准提升”式探针豁免（无差异需要批准）。

## 7. 层序与产物

- `pnpm build` exit 0（49/49 tasks）。fresh dist 的 `apps/playground/dist/index.html` link 顺序与所有 CSS chunk first-occurrence 保持 `properties<theme<base<components<skin<utilities`（canonical）；`ui-*.css` 单 `@layer components` 块、无 `@plugin`、components 内无 `!important`；`@reference`/`@apply` 仅存在于源码，构建产物中已编译。
- DOM gate：未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增。

## 8. 视觉基线裁决与受控重基线

- **控制实验**：把全部 WI8 迁移改动 stash（pre-WI8 源码）后，同一 visual scan（逐 tag try/catch）exit 0、**0 个 tag 差异**；恢复迁移后 26 个 tag 差异（23 style + 3 airtable）。补充（closure audit 后）：style 控制 run 为 `2026-12-18T10-14-56-278Z-style-system-baseline`（33/33 diffRatio=0）；airtable 控制当时未留 run，已补跑 stash 窗口内的 `2026-12-18T12-24-23-714Z-airtable-replica-visual` exit 0（3/3 diffRatio=0）。同日另一次 style 控制复跑在 `scada-demo` 上出现既有 canvas 异步采集波动（非样式差异），以 10:14 的干净控制 run 为准。因此差异全部由 WI8 引起。执行者先前汇报的“24 style + 3 airtable = 27”为计数笔误，实测差异集为 **23 + 3 = 26**；协调者批准的分类原则适用于该实测集合，未写任何无差异 tag。
- **分类**：全部“已批准提升”（WI1 三分类），approval source = WI3 层契约（utilities > components），与 WI7 相同。无“回退”类。
- **根因**：① Badge 的消费者 utility（如 `text-[10px]`）现在按层契约生效：迁移前 `cn()` 把 Badge 自身 `text-xs` 与消费者 `text-[10px]` 合并去重，line-height 走继承 15px；迁移后 carrier `text-xs` 生效 → 13.33px（font-size 本来已是 10px）。② Card 的消费者 `p-4` 现在完整生效（carrier `py-4`/`has-data-footer:pb-0` 不再压制），deepseek 页 padding-bottom 0→16px 并级联 −16px 高度（该 tag 5.55% 的主因）。
- **replica-deepseek 特别说明**：diffRatio 0.055502，布局探针证实唯一真实几何变化为 Card `padding-bottom 0→16px` 及其高度级联；其余为 Badge 行高。
- **阈值未改**（maxDiffRatio 0.0001 / visual threshold 0.1）；未改页面 CSS 或组件源码以迎合基线。
- **WI16 仍拥有最终全项目重基线**；本次只重基线被 WI8 影响的 26 个 tag。

| suite                   | tag                        | before sha256 (16) | after sha256 (16)  | diffRatio | root cause                                                                       |
| ----------------------- | -------------------------- | ------------------ | ------------------ | --------- | -------------------------------------------------------------------------------- |
| style-system-baseline   | ui-button                  | `22c6c1a6e1c97f1a` | `a0409bdc044c984b` | 0.000314  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ui-input-text              | `ff7e19a38d2fc8a0` | `f3f839d557aca4af` | 0.000196  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ui-select                  | `624fe8a4c59922d5` | `4717b6d7dc5c0601` | 0.000196  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ui-checkbox                | `2d3d1163a6d649cb` | `8ba9fe48aed61262` | 0.000196  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ui-tabs                    | `7047e7ce9c085895` | `24f1e52bb44b947d` | 0.000265  | Badge consumer text-size wins                                                    |
| style-system-baseline   | content-card               | `e82ede57016daa69` | `32178d2d54838db0` | 0.000807  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ui-badge                   | `5eeb585208fdc119` | `84bfb62a0c28efed` | 0.000302  | Badge consumer text-size wins                                                    |
| style-system-baseline   | data-table                 | `8ad876784124b6a8` | `4dcb4005e435a90e` | 0.000206  | Badge consumer text-size wins                                                    |
| style-system-baseline   | form-default               | `9fd8827885347aa6` | `66ceb1f58801bfee` | 0.000196  | Badge consumer text-size wins                                                    |
| style-system-baseline   | ai-bubble                  | `20c74d44689577fe` | `49f83b5fe87064c8` | 0.000809  | Badge consumer text-size wins                                                    |
| style-system-baseline   | complex-standard-crud      | `06f7f4af5b8d27e8` | `c699e81a9f7f6d7f` | 0.001519  | Badge consumer text-size wins                                                    |
| style-system-baseline   | mobile-pda                 | `3873b268a61a4ac3` | `8e2ecd93c7a1ef4c` | 0.002392  | Badge consumer text-size wins                                                    |
| style-system-baseline   | form-advanced-array-editor | `d5be2a0a29f5033c` | `6a823383f82085a1` | 0.000399  | Badge consumer text-size wins                                                    |
| style-system-baseline   | form-advanced-tag-list     | `fe59c838cee0cb45` | `b7b921fe18209f9c` | 0.000399  | Badge consumer text-size wins                                                    |
| style-system-baseline   | scheduling-kanban          | `0f37d1140705c867` | `36dc040de41ad959` | 0.000985  | Badge consumer text-size wins                                                    |
| style-system-baseline   | scheduling-calendar        | `41b572ac50b2f3e7` | `a98e8e2445a0625a` | 0.000985  | Badge consumer text-size wins                                                    |
| style-system-baseline   | word-editor                | `cb2a06f68fe4854e` | `d9c1eb8c50780ae6` | 0.000735  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-notion             | `d20e03d5ae322000` | `f710f71b0bd4b47b` | 0.001519  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-sundial            | `f0795434206c8a29` | `83304b3df857d43d` | 0.001730  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-linear             | `599cb7ee7c9c1b28` | `d44a4ec8122f598e` | 0.001627  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-antdpro            | `5b92069ae7fc2ea5` | `b089398f65d55f57` | 0.001582  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-cal                | `bd43ea6f13d9ceab` | `7598f49f894222e7` | 0.001399  | Badge consumer text-size wins                                                    |
| style-system-baseline   | replica-deepseek           | `0cc2fce102607203` | `8c3b534033a9159a` | 0.055502  | Badge text-size + **Card consumer `p-4` wins** (padding-bottom 0→16px, dominant) |
| airtable-replica-visual | case01-grid-initial        | `a2c6bbfd57e9713a` | `a09592bd44b62902` | 0.001478  | Badge consumer text-size wins                                                    |
| airtable-replica-visual | case02-group-density       | `e206d4ebde3d47fd` | `a09592bd44b62902` | 0.001481  | Badge consumer text-size wins                                                    |
| airtable-replica-visual | case05-record-modal        | `7c66e8591b6251c9` | `c9244eddcfcfd9e7` | 0.005316  | Badge consumer text-size wins                                                    |

- 重基线后 compare：两 spec 各连续两次 exit 0（style `2026-12-18T10-34-45-065Z` / `2026-12-18T10-35-32-914Z`；airtable `2026-12-18T10-36-44-786Z` / `2026-12-18T10-36-58-335Z`）。中间一次 `form-advanced-array-editor` 失败由“基线在过滤子集 run 中采集、调试器活动徽标状态不同”导致；在**全序列上下文**重录该 tag 后稳定，未改阈值/页面 CSS/组件源码。

## 9. Ratchet

- `node scripts/check-style-system-ratchet.mjs --json`：`2464/46/93/2235/2602/0/0` → `2464/46/93/2083/2602/0/0`（arbitraryUtilityTokens −152，来自 TSX class table 迁出；其余不变，无增长）。按规程 `--update-baselines --note "2026-12-18 WI8: ..."` 收紧。

## 10. 完整验证

- `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check`：exit 0（计数与 runId 见计划 `## Verification`）。
- 目标 packages：`@nop-chaos/ui` 83/468 绿；`@nop-chaos/theme-tokens` 4/43 绿；`check:duplicates` 572 clones（baseline，未增）；`check:ui-family-nesting` exit 0；`check:focus-ledger` in sync 且 10 个文件 tag 无退化。
- Visual compare（重基线后）：`style-system-baseline` run `2026-12-18T10-34-45-065Z-style-system-baseline（复跑 `2026-12-18T10-35-32-914Z-style-system-baseline` 亦 exit 0）`、`airtable-replica-visual` run `2026-12-18T10-36-44-786Z-airtable-replica-visual（复跑 `2026-12-18T10-36-58-335Z-airtable-replica-visual` 亦 exit 0）`，均 exit 0。

## 11. 残余与交接

- **WI9**：navigation-menu + 浮层家族；CommandDialog 的 DialogContent 覆盖在 WI9 收敛时复核。
- **WI10**：UI `Label`/`Field` 排版（WI5 登记 successor；本次未触碰）。
- **WI16/WI17**：Badge 几何与最终全项目视觉重基线；ratchet/词汇收口。
- **残余风险**：carrier 依赖宿主用 Tailwind v4 编译 `@nop-chaos/ui/styles.css`（theme-compatibility 已注明）；`nop-ui-*` 不是 host selector 契约，host 应继续用 `data-slot`/role。
- 临时产物：`apps/playground/src/wi8-probe-mount.tsx` 与 `#/lab/wi8-probe` 路由已在交付前删除；`_tmp/wi8-computed-*.json`、`_tmp/wi8-visual-scan/`、`_tmp/flux-runs/` 保留为 gitignored 证据，不进 payload。
