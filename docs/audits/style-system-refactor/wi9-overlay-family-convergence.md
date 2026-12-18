# M1-WI9 弹层家族样式收敛审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi9-overlay-family-convergence-plan.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载。
> 相对 WI8 后基线：`61828dbc5`（WI8 交付）；执行时 HEAD `61828dbc5` + 未提交的 WI9 改动。

## 1. 交付决策

- 8 个共享弹层 UI 源（dialog / sheet / drawer / alert-dialog / popover / hover-card / tooltip / navigation-menu）的默认视觉 skin 从 TSX class table 迁入 `packages/ui/src/styles/components.css` 的**同一个** `@layer components` 块；carrier 头部保持恰为两条 `@reference`（tailwindcss、theme-tokens）+ dark `@custom-variant`，无 `@plugin`、无 `!important`。
- **UI-only 命名空间**：所有新 carrier hook 为 `nop-ui-*`。既有 renderer/app marker（`nop-dialog`、`nop-drawer`、`nop-hover-card`、`nop-tooltip`、`nop-navigation-menu`、`nop-toaster`）保持原样且不被 repurpose。
- `data-slot` 值全部保留（含 `drawer-popup`/`drawer-content` 双面）。
- `navigationMenuTriggerStyle` 仍是导出 `cva()` shell，只返回 marker（`nop-ui-navigation-menu-trigger group group/navigation-menu-trigger`），`VariantProps` 兼容性不变。
- **Combobox：显式 defer**。理由：16 个部件、41 个 className 的复合输入控件（InputGroup + chips），其浮动层不参与 overlay anatomy/size ladder；实际 carrier 是 WI7 的 InputGroup skin，`nop-combobox` marker 已存在；无 overlay 行为测试覆盖。Successor：WI11（renderer/basic 控件规范化），fallback WI14。计划 `## Deferred But Adjudicated` 条目保留。
- **Sonner/Toaster：concluded boundary**。`ToasterProps` 无 `container`（只有 `containerAriaLabel`），内部 portal 无法接入 WI6 portal-container 契约；Toaster 保持 sonner-owned、行为不变（`sonner.tsx` 仅加边界注释）。
- 不新增 token / layer / 依赖 / `@plugin` / `!important`；dark 变体沿用 `@custom-variant`。

## 2. 迁移矩阵（族 → marker / data → carrier 规则）

| 族             | 文件                | 新增 marker（摘要）                                                                                              | data 状态                                                                                                     | carrier 规则要点                                                                                                                                                                                                                                                                                                    |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dialog         | dialog.tsx          | `nop-ui-dialog-overlay/-content/-header/-body/-footer/-title/-description/-close`                                | 新增 `data-contained`、`data-top-anchored`、`data-no-center`、`data-draggable`、`data-full`；保留 `data-size` | overlay：`inset-0 isolate`、`duration-100`、backdrop-blur、enter/exit fade；content：flex/col、`max-w-[calc(100%-2rem)]`/`max-h-[calc(100dvh-2rem)]`（full 例外）、fixed/absolute、top/left + translate 条件、enter/exit；header 拖拽面；body form-actions sticky；footer button min-width；title/description/close |
| Sheet          | sheet.tsx           | `nop-ui-sheet-overlay/-content/-header/-footer/-title/-description/-close`                                       | 保留 `data-side`、`data-size`、starting/ending                                                                | overlay：`fixed`、`transition-opacity duration-150`、starting/ending opacity-0；content：`fixed` transition 200 ease-in-out、四 side 几何 + border、starting/ending translate（含 `sm:` tier cap 由 `[data-size]` 规则消费）                                                                                        |
| Drawer         | drawer.tsx          | `nop-ui-drawer-overlay/-viewport/-popup/-handle/-header/-body/-footer/-title/-description/-close/-resize-handle` | 新增 `data-contained`；保留 `data-size`、`data-resizable`、`data-direction`、`data-swipe-direction`           | **视觉 skin 绑 Popup**；viewport/overlay 的 fixed/absolute；四 swipe-direction 几何 + starting/ending translate + size cap；grab handle；resize handle 四方向 cursor/focus；header/footer/body/title/description/close                                                                                              |
| AlertDialog    | alert-dialog.tsx    | `nop-ui-alert-dialog-overlay/-content/-header/-footer/-media/-title/-description`                                | 保留 `data-size`（映射后 tier）                                                                               | overlay fixed + fade + `data-closed:pointer-events-none`；content `fixed top-1/2 left-1/2 grid w-full` + translate、tier max-width、fade+zoom；header/footer/media/title/description；footer button min-width                                                                                                       |
| Popover        | popover.tsx         | `nop-ui-popover-positioner/-content/-header/-title/-description`                                                 | 保留 Base UI side/open/closed                                                                                 | positioner `isolate`；content `w-72 p-2.5`、`origin-(--transform-origin)`、enter/exit fade+zoom+side 位移；header/title/description                                                                                                                                                                                 |
| HoverCard      | hover-card.tsx      | `nop-ui-hover-card-positioner/-content`                                                                          | 保留 side/open/closed                                                                                         | positioner `isolate`；content `w-64 p-2.5`、同 popover 动画                                                                                                                                                                                                                                                         |
| Tooltip        | tooltip.tsx         | `nop-ui-tooltip-positioner/-content/-arrow`                                                                      | 保留 side/open/closed                                                                                         | positioner `isolate`；content 反色 `bg-foreground text-background`、无 ring/shadow、kbd 规则、fade+zoom+side 位移；arrow side 几何（4 个保留 `!`）                                                                                                                                                                  |
| NavigationMenu | navigation-menu.tsx | `nop-ui-navigation-menu-root/-trigger/-positioner/-popup/-content/-viewport/-list/-item/-link/-indicator/-arrow` | 保留 `data-popup-open`、`data-open`、`data-activation-direction`、starting/ending                             | root/list/item/trigger（cva shell）；popup `rounded-[var(--radius)]` + 默认 shadow 显式化 + scale/opacity；content 过渡 + activation-direction 位移；indicator/arrow                                                                                                                                                |

结构 wrapper（显式 allowlist）：drawer contained root `relative block size-full`、drawer content `group/drawer-content flex h-full flex-col`。

## 3. Preset-only / inert / anatomy token

- **preset 解析值**：`bg-surface-overlay` → `background-color: var(--surface-overlay)`；`rounded-lg→var(--radius)`、`rounded-md→calc(var(--radius)-2px)`、`rounded-sm→calc(var(--radius)-4px)`、`rounded-t/b/l/r-xl→calc(var(--radius)+4px)`、`shadow-md/lg→shadow-[var(--shadow-md|lg)]`（保留 `--tw-shadow` 组合，避免覆盖 ring 的 box-shadow 组合）；navigation popup 的裸 `shadow` 是 Tailwind 默认标尺值（无项目 token），显式写 `--tw-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)` + 组合。
- **inert utilities**：`font-heading` 保留 TSX（5 个 title 文件）+ contract allowlist；`xs:w-(--popup-width)`、`easing-[ease]` 删除并登记（app 中无编译规则）。
- **dead utilities 删除并登记**（Base UI 1.3.0 无对应属性）：tooltip `data-[state=delayed-open]`；navigation-menu content `data-[motion^=from-]`、`group-data-[viewport=false]`；navigation indicator `data-[state=hidden|visible]`。
- **Anatomy token 表**：只消费既有 5 个 token；**不新增**。

| 候选 token                                | 各族实际值                                                                        | 裁决                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `--overlay-anatomy-header-padding-y`      | dialog 16px（pb-0）、sheet 16px、drawer 16px（pb-0）、alert 0（grid 无 padding）  | 不新增：等于 `--spacing` 标尺值（p-4）且 alert 不一致，保持 family literal |
| `--overlay-anatomy-footer-padding-y`      | dialog/sheet/drawer/alert 均 16px                                                 | 不新增：等于 Tailwind 标尺（py-4），非共享非标尺值                         |
| `--overlay-anatomy-close-inset`           | dialog/sheet/drawer 均 8px（top-2 right-2）                                       | 不新增：等于 Tailwind 标尺（2 × --spacing）                                |
| `--overlay-anatomy-description-font-size` | dialog/sheet/drawer/alert 14px（text-sm）、popover description 继承、tooltip 12px | 不新增：等于 Tailwind 标尺且非全族一致，保持 family literal                |

## 4. `!important` 处置表

| 位置                      | 原形态                                                                     | 处置                                           | 理由/证据                                                                                                                                                                                                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tooltip.tsx arrow         | `data-[side=inline-end]:top-1/2!`、`inline-start`、`left`、`right`（4 处） | **保留 TSX**（contract allowlist 恰为这 4 条） | Base UI arrow middleware 写 inline `top`（`useAnchorPositioning.js` `arrowStyles: { position:'absolute', top: y, left: x }`）；computed probe：tooltip content 高 28px、arrow 高 10px，`top` 计算值 14px（=50%），inline 居中值应为 (28−10)/2=9px，去掉 `!` 箭头下移 5px；`left` 的 inline px 值（39.25px / −4px）证明 inline 机制生效。carrier 0 处 `!` |
| command.tsx CommandDialog | DialogContent `rounded-xl!`                                                | **收缩为非 important `rounded-xl`**            | utilities 层对 components carrier 天然胜出；preset `rounded-xl` = `calc(var(--radius)+4px)` = 16px，computed 不变（probe：command-dialog content border-radius 16px）                                                                                                                                                                                    |
| command.tsx CommandItem   | `in-data-[slot=dialog-content]:rounded-lg!`                                | **收缩为非 important**                         | 同上；`rounded-lg` = `var(--radius)` = 12px，utilities 层胜出，computed 不变                                                                                                                                                                                                                                                                             |

允许的 `!` 只减不增：8 个弹层文件仅剩 tooltip arrow 4 条；CommandInput→InputGroup 的 4 条 `!` 属 WI7/WI8-owned（WI8 审计已登记）。

## 5. 动画映射（旧 utility 组合 → 显式规则）

| 族 / 部件                             | 旧组合                                                                                                                  | 显式规则                                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dialog overlay                        | `animate-in fade-in-0` / `animate-out fade-out-0`                                                                       | `[data-open]`/`[data-closed]`：`--tw-enter/exit-*` reset、`animation-name: enter/exit`、`animation-duration: 0.15s`                              |
| Dialog content                        | 同上（非 draggable 且非 noCenter 时加 `zoom-in-95`/`zoom-out-95`）                                                      | 同上 + `:not([data-draggable]):not([data-no-center])[data-open] { --tw-enter-scale: .95 }`（字面保留 `.95`）                                     |
| Sheet overlay/content                 | `data-starting-style:opacity-0 data-ending-style:opacity-0` + side `translate-*`（±2.5rem）                             | `[data-starting-style]`/`[data-ending-style]` 规则 + `[data-side=...]` translate；`duration-150/200` 的 plugin animation-duration 副作用显式补写 |
| Drawer overlay                        | `animate-in fade-in-0` / `animate-out fade-out-0`                                                                       | 同 Dialog overlay                                                                                                                                |
| Drawer popup                          | `animate-in`/`animate-out`（无 fade 类）+ swipe direction starting/ending translate                                     | `--tw-enter/exit-*: initial`、animation-name/duration；direction 规则 + `:is([data-starting-style],[data-ending-style])` translate               |
| AlertDialog overlay                   | `animate-in fade-in-0` / `data-closed:pointer-events-none animate-out fade-out-0`                                       | open/closed 规则 + closed pointer-events-none                                                                                                    |
| AlertDialog content                   | `animate-in fade-in-0 zoom-in-95` / `animate-out fade-out-0 zoom-out-95`                                                | open/closed：opacity 0、scale `.95`                                                                                                              |
| Popover / HoverCard / Tooltip content | `animate-in fade-in-0 zoom-in-95` + side `slide-in-from-*` / `animate-out fade-out-0 zoom-out-95`                       | open/closed 规则（含 `--tw-enter-scale: .95`）+ side translate 变量（`-0.5rem`/`0.5rem` 字面）                                                   |
| NavigationMenu popup                  | `transition-[...] duration-[0.35s] ease-[...]` + `data-starting/ending-style:scale-90 opacity-0`、ending `duration-150` | 规则 + `animation-duration/timing-function` 显式；ending 规则覆盖 animation-duration 0.15s                                                       |
| NavigationMenu content                | `transition-[opacity,transform,translate]` + activation-direction starting/ending translate                             | 规则 + 4 条 direction 规则（`translate-x-[±50%]` 字面保留）                                                                                      |

## 6. 测试清单

- 新增 `packages/ui/src/__tests__/overlay-family-skin-contract.test.ts`（17 tests）+ `overlay-family-skin-contract-helpers.ts`（真实 detector：findRule / ruleBodiesFor / familyHas / selectorGroupContaining / groupedSelectorMembers / hasImportant / tokenConsumed / classStrings / classTokens / disallowedUtilities / importantTokens / dataSlotOnlyOverlaySelectors / presetDependentUtilityTokens / uiMarkers；含负例）。
- 等义更新：`packages/ui/src/components/ui/dialog.test.tsx`、`alert-dialog.test.ts`、`drawer.test.tsx`、`drawer-body-scroll-resize.test.tsx`、`sheet.test.tsx`、`overlay-size-ladder.test.tsx`、`portal-scope-matrix.test.tsx`、`theme-contract.test.tsx`、`v12c-p1-ui-consistency.test.tsx`、`v12f-p2-ui-consistency.test.tsx`（class-string → marker/data + carrier 规则断言，未删除行为覆盖）。
- `scripts/audit/build-focus-ledger.mjs`：CONTROL_CARRIER_MARKERS 增加 8 文件映射；`--update` 后生成区与更新前逐行相同（69 files，无 tag 退化）。
- `@nop-chaos/ui`：84 files / 485 tests（含新契约 17）。

## 7. 真实浏览器 computed probe

- 临时 mount `apps/playground/src/wi9-probe-mount.tsx` + `App.tsx` 临时路由 `#/wi9-probe`（交付前删除）、临时 Vite sink（`vite.config.ts` 中间件，交付前删除）；探针 `_tmp/wi9-computed-probe.flux-spec.ts`。
- 属性集闭合：完整 enumerable `getComputedStyle` + 显式 custom property 查询清单（`--tw-enter/exit-*`、`--popup-*`、`--positioner-*`、`--drawer-*`）；allowlist 为空；`(label,key,property)` 稳定排序；每轮 run 内重复采集两次，unstable = 0。
- 状态覆盖：Dialog 全 size/full/contained/top-anchored/no-center/not-draggable/consumer override；Sheet 四 side + size + override；Drawer 四 direction + resizable + contained；AlertDialog 两 tier + media + override；Popover（default/top/`w-auto p-3`/`w-56 p-1`）；HoverCard；Tooltip 六 side + align-start + override；NavigationMenu open + override；CommandDialog；dark 通过 `data-theme=classic data-mode=dark`；starting/ending 状态以属性级注入捕获（瞬时帧不可确定性捕获，已披露）；focus-visible 用真实 Tab 遍历（探针中 dialog header 未在 60 次 Tab 内命中，focus 证据由 `dialog-focus-contract` 单测承载）。
- **before**：保留产物 `_tmp/wi9-computed-before.json` 的 run `2026-12-18T13-53-56-935Z-wi9-computed-probe`（capturedAt `2026-12-18T13:54:05.819Z`；stash 迁移源码后采集；此前审计误写 13-36-19，已按产物更正），834 × 2 modes subjects，1,611,198 property values，dataHash `e08b3f661f523bbfd67f5717525a0b349e12c6c153308a9219fb8aefb2d57a70`。sourceHash 值不可由保留产物复算，故不在此引用（唯一可验证的 before/after 等价性证据是 dataHash 与逐属性 diff）。
- **after**：run `2026-12-18T14-12-45-659Z-wi9-computed-probe`（**接近最终源码**：此后 `navigation-menu.tsx`（14:15）与 `components.css`（14:23）还有两项等价改动，见下方时效披露），同 subject 数，dataHash `5d04c2d97c36c73ec986c4f2d46591e6bfec2fece355e1e491b0974d9cfeb264`。
- **结果：逐属性对比，86 条差异，全部归入以下 2 组已批准消费者覆盖（0 未批准）**：
  1. CommandDialog `DialogHeader className="sr-only"`（3 subjects × light/dark + title/description 子节点）：迁移前 header 自身 `relative`（components 默认）与 `sr-only`（utilities）竞争后仍占 16px 流内高度；迁移后 `sr-only` 完整生效（position absolute、1×1px、clip），即 a11y 隐藏语义正确实现。protocolok：WI3 层契约 + `sr-only` 语义。旧值 `position: relative; height: 16px` → 新值 `position: absolute; height: 1px`。
  2. AlertDialog consumer `className="max-w-2xl"`：迁移前被 `data-[size=sm]:max-w-[var(--overlay-size-sm)]`（更高 specificity 的 utilities）压制（computed max-width 480px）；迁移后 utilities 层胜出（672px）。protocolok：WI3 层契约（消费者显式 utility 生效）。样式系统仍建议调用方用 `size` 而不是 `max-w-*`。
- 无其他差异：drawer/nav/sheet 的 starting/ending 状态、tooltip arrow、dark 变体、size ladder、contained geometry、动画变量全部逐属性一致。
- 工具 arrow `!` 的补充测量（`_tmp/wi9-arrow-probe.flux-spec.ts`，属性级实验）：tooltip content 28px、arrow 10px；side=right/inline-end 的 inline `top` 为 9px（另一实例 5px），带 `top-1/2!` 时 computed top=14px（=28px 的 50%），临时移除 4 个 important class 后 computed top 回到 9px/5px → 保留 `!` 是 5–9px 的定位修正，无法用非 important 规则替代（inline style 优先）。
- 探针时效披露：after 捕获之后还有两项变更 —— (a) navigation popup 的 `shadow` 从 carrier 字面移回 TSX 注册例外（声明值相同、`--tw-shadow` 与 ring 组合表达式相同 → box-shadow computed 等价，理由：carrier 字面会新增 2 个 literal color 使 ratchet 增长）；(b) prettier 格式化（仅空白；`--tw-enter/exit-scale: .95` 经 `prettier-ignore` 保留原字面以维持 computed 串）。两项均不改变已捕获的任何 computed 值，但探针不声称覆盖最终字节。
- 探针 mount/route/sink 已在交付前删除；`_tmp/wi9-computed-*.json` 为 gitignored 证据，不进 payload。

## 8. 层序与产物

- `pnpm build` exit 0（见 §11）。fresh dist 的 `apps/playground/dist/index.html` link 顺序与所有 CSS chunk first-occurrence 保持 `properties<theme<base<components<skin<utilities`（canonical）；`ui-*.css` 单 `@layer components` 块、无 `@plugin`、components 内无 `!important`；`@reference`/`@apply` 仅存在于源码，构建产物中已编译消失。
- DOM gate：未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增（`node scripts/check-e2e-dom-assertion-gate.mjs` exit 0）。

## 9. 视觉基线裁决

- 在最终源码（fresh server `http://127.0.0.1:4199`，UI dist 按最终 carrier 重建）上 `--visual compare`：`style-system-baseline` run `2026-12-18T14-49-18-959Z-style-system-baseline` exit 0、`airtable-replica-visual` run `2026-12-18T14-50-34-587Z-airtable-replica-visual` exit 0 → **0 个 tag 差异，无需重基线**（分类表为空；阈值未改）。
- 视觉证据限制：`results.json` 不记录 visual 条目/模式，因此“0 差异”由上述两次 `--visual compare` 调用（命令与退出码）及 runner 日志证明，而非 results 内容本身；本审计保留该限制，不声称独立可从 results 复算。
- 与 computed probe 一致：两处已批准差异只出现在 CommandDialog/AlertDialog 消费者覆盖，不在这 36 个基线 tag 的首屏内。

## 10. Ratchet

- `node scripts/check-style-system-ratchet.mjs --json`：`2464/46/93/2083/2602/0/0` → `2464/46/93/1862/2602/0/0`（arbitraryUtilityTokens −221，来自 TSX class table 迁出；其余不变、无增长）。按规程 `--update-baselines --note "2026-12-18 WI9: ..."` 收紧，note 与本审计/日志一致。

## 11. 完整验证

| key              | 命令                                          | 结果                                                                |
| ---------------- | --------------------------------------------- | ------------------------------------------------------------------- |
| plan-status      | `node tools/plan-status.mjs --check <plan>`   | 见计划 `## Verification`                                            |
| typecheck        | `pnpm typecheck`                              | 见计划 `## Verification`                                            |
| build            | `pnpm build`                                  | 见计划 `## Verification`                                            |
| lint             | `pnpm lint`                                   | 见计划 `## Verification`                                            |
| test             | `pnpm test`                                   | 见计划 `## Verification`                                            |
| check            | `pnpm check`                                  | 见计划 `## Verification`                                            |
| style-ratchet    | `node scripts/check-style-system-ratchet.mjs` | 见计划 `## Verification`                                            |
| baseline-compare | `--visual compare` 两个 spec                  | `style-system-baseline` / `airtable-replica-visual` 均 exit 0（§9） |

## 12. 残余与交接

- **WI11**：Combobox 浮动层（本 WI 显式 defer；fallback WI14）。
- **WI14/WI15**：`apps/playground/src/styles.css` 的 `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` unlayered 覆盖与 `--dialog-overlay-bg` 唯一残余 consumer（删除会改变 computed，故保留）。
- **WI16**：全项目最终视觉重基线。
- **WI17**：ratchet/词汇收口。
- **残余风险**：`nop-ui-*` 不是 host selector 契约；carrier 依赖宿主用 Tailwind v4 编译 `@nop-chaos/ui/styles.css`（theme-compatibility 已注明）。
- 临时产物：`apps/playground/src/wi9-probe-mount.tsx`、`App.tsx` 临时路由、`vite.config.ts` 临时 sink 已在交付前删除；`_tmp/wi9-*` 保留为 gitignored 证据。
