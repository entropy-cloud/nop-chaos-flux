---
status: active
mission: style-system-refactor
work-item: M1-WI8
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI8 选择与内容 chrome 控件默认皮肤迁移

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI8；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5 P0/P1
> Related: WI3 层契约、WI4 token 单一来源、WI5 控件/字段 token、WI6 Portal scope、WI7 输入/动作控件迁移（`55fb901b2`）

## Current Baseline

- WI7 已把 9 个输入/动作控件默认 skin 迁入 `packages/ui/src/styles/components.css` 的单个 `@layer components`；可复用结论：marker-first（`data-slot` 可被调用方覆盖）、carrier 头部 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));`、无 `@plugin`（动画用显式 keyframes）、WI5 token 真消费、最终源码上的 computed probe、视觉基线逐 tag 分类。
- **Marker 命名空间冲突（本轮实测）**：`nop-checkbox`/`nop-switch`/`nop-radio-group` 已由 renderer wrapper 使用（`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx`，`choice-markers-contract.test.tsx` 锁定）；`nop-tabs` 已由 `packages/flux-renderers-basic/src/tabs.tsx:483` 使用，且 `basic-tabs-behavior.test.tsx`/`widget-markers-contract.test.tsx` 明确要求 `.nop-tabs-root`/`.nop-tabs-content` 为 null；`.nop-card`、`.nop-command`、`.nop-dropdown-menu` 等也已出现在 renderer/app CSS。**因此 WI8 的 UI carrier 一律使用 UI-only 命名空间 `nop-ui-*`**（如 `nop-ui-checkbox`、`nop-ui-checkbox-indicator`、`nop-ui-radio-group`、`nop-ui-radio-group-item`、`nop-ui-radio-group-indicator`、`nop-ui-switch`、`nop-ui-switch-thumb`、`nop-ui-tabs`、`nop-ui-tabs-list`、`nop-ui-tabs-trigger`、`nop-ui-tabs-content`、`nop-ui-badge`、`nop-ui-card`、`nop-ui-card-header/title/description/content/footer/action`、`nop-ui-dropdown-menu-*`、`nop-ui-context-menu-*`、`nop-ui-menubar-*`、`nop-ui-command-*`），不新增/不修改 renderer 根 marker，不改 `renderer-markers-and-selectors.md` 的 renderer root 规则之外的 UI 契约（该文档必须更新 UI marker 命名空间说明）。
- **Carrier `@apply` 解析环境**：components.css 只 reference `tailwindcss` + theme-tokens，**不包含 app `tailwind.config.ts` 的 preset**。因此所有在 preset 中被覆盖的 utility 必须写显式解析值，不得用裸 `rounded-md/lg/xl/sm`、`shadow-*`：以 `var(--radius)` 表达（`rounded-(--control-radius)`、`rounded-[var(--radius)]`、`rounded-[calc(var(--radius)-2px)]`、`rounded-[calc(var(--radius)+4px)]`、`shadow-[var(--shadow-md)]` 等）。已证实 app 编译值：`rounded-lg=var(--radius)`、`rounded-xl=calc(var(--radius)+4px)`、`rounded-md=calc(var(--radius)-2px)`、`rounded-sm=calc(var(--radius)-4px)`、`shadow-md=var(--shadow-md)`。`font-heading`/`no-scrollbar` 等 app 无编译规则的 inert utility 必须在 TSX 保留或删除并登记（不得 @apply）。`peer`/`group/*` 等纯 marker 必须留在 TSX，不进 carrier。
- **`!important` 处置（每处必须分类）**：`badge.tsx` `[&>svg]:size-3!`（迁移为非 important 且证明消费者：`flux-renderers-content/src/status.tsx` `size-3`、`flux-renderers-ai/src/renderers/ai-tool-call-frame.tsx` `h-3 w-3`，当前均 12px；若 consumer 显式 utility 在 utilities 层必胜 components，验证视觉不变或保留 TSX consumer class）；`menubar.tsx` `text-destructive!`（菜单项）：由 computed probe 决定非 important 规则是否等价，最终处置（迁移或保留消费者语义）写入审计，不得留“或”式未决；`command.tsx` `rounded-xl!`/`h-8!`/`rounded-lg!`/`shadow-none!`/`pl-2!`/`in-data-[slot=dialog-content]:rounded-lg!`（CommandDialog 对 WI9 DialogContent、CommandInput 对 WI7 InputGroup 的**消费者覆盖**，不属于 Command 默认 skin：保留在 TSX 并登记为跨组件消费者覆盖，不迁入 carrier；`CommandInput` 的 `h-8! rounded-lg! ...` 是调用方显式覆盖，保留）。允许的 `!` 只减不增。
- 当前范围（10 个 UI 源）：`checkbox.tsx`、`radio-group.tsx`、`switch.tsx`、`tabs.tsx`、`badge.tsx`、`card.tsx`、`dropdown-menu.tsx`、`context-menu.tsx`、`menubar.tsx`、`command.tsx`。`navigation-menu.tsx` 属浮层导航，WI9 交接。
- **Menu 所有权**：`menubar.tsx` 的多数组件复用 DropdownMenu（`MenubarContent→DropdownMenuContent`、`MenubarItem→DropdownMenuItem`、`MenubarLabel/Separator/Shortcut/SubTrigger/SubContent` 同；`DropdownMenuPopup`/`DropdownMenuPositioner` 亦在 WI8 范围，`flow-designer-renderers/src/dingflow/ding-flow-add-node-menu.tsx` 为真实消费者）；`DropdownMenuSubContent` 通过运行时 data-slot 覆盖叠加 sub-content marker。carrier 必须用**共享分组选择器**为共同 skin 建一条规则（如 `.nop-ui-dropdown-menu-content, .nop-ui-menubar-content, .nop-ui-context-menu-content, .nop-ui-dropdown-menu-sub-content { … }`），menubar 专属规则只写差异并置于共享规则之后；不允许四份近似规则（`.jscpd.json` 对 CSS `minLines:6/minTokens:50`，当前 baseline 572 clones）。
- **Focus ledger**：`scripts/audit/build-focus-ledger.mjs` 的 `CONTROL_CARRIER_MARKERS` 只含 WI7 文件；WI8 迁移会把 badge/card/checkbox/command/menubar/radio-group/switch/tabs 的 `focus-visible` 从 TSX 移出。必须为 WI8 文件补 marker 映射并 `--update`，保持原有 tag，否则 `check:focus-ledger` 会保存退化数据（WI7 closure audit 已拒绝过同类）。
- 既有测试受影响清单（search 实测，需逐文件等义更新）：`packages/ui/src/components/ui/{checkbox,radio-group,tabs,badge,card,command,dialog?}.test.tsx` 实际存在的文件、`v12c-p1-ui-consistency.test.tsx`（Badge/Command）、`v12f-p2-ui-consistency.test.tsx`（Card focus、Menubar indicator/trigger、CommandInput outline）、`packages/flux-renderers-basic/src/__tests__/{basic-tabs-behavior,widget-markers-contract}.test.tsx`（tabs root/content null 契约）、`packages/flux-renderers-form/src/__tests__/choice-markers-contract.test.tsx`（renderer markers 不变）、`packages/flux-renderers-content/src/card.test.tsx`、`command-item-selected-accent.test.tsx`、`command-dialog-a11y/portal` 测试（若 data-slot 保持）、`packages/theme-tokens/src/control-size-contract.test.ts`(+helper)（已迁控件改读 carrier 族级切片；Tabs `rounded-md` 断言需与 carrier 显式 `calc(var(--radius) - 2px)` 对齐，不能保留裸 `rounded-md` 期望）；full `pnpm test` 暴露的其它类断言。
- 基线/护栏：WI2 当前 `2464/46/93/2235/2602/0/0`；本 WI 预计 arbitraryUtilityTokens 下降，unlayered 不得增长；下降后按规程收紧。视觉：预先授权受控重基线，但只允许 roadmap 三类（无变化/已批准提升/回退修复）中的“已批准提升”，逐 tag 由 coordinator 批准；阈值不改；重基线证据必须来自最终源码。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、其它 session 源文件。

## Goals

- 把 10 个文件的默认视觉 skin 迁入 `packages/ui/src/styles/components.css` 的单个 `@layer components`（沿用 WI7 carrier 头部，不新增 layer/@plugin/依赖），TSX 仅保留 `nop-ui-*` marker、data 属性、`peer`/`group/*`、行为/状态逻辑、消费者 className（含保留的跨组件 `!` 覆盖）。
- Marker/data 契约：新增 `nop-ui-*` markers（上文完整表）；保留既有 renderer markers 不变。data 属性：Checkbox `data-shape`；RadioGroup 布局用显式 `data-layout="default"`（当未传 render 时）；Switch `data-size`；TabsList `data-variant`；TabsTrigger 状态由 Base UI `data-active`；Badge `data-slot="badge"` + variant（useRender state 不变）；Card `data-size` + `data-interactive`（由 `typeof onClick === 'function'` 决定，CSS 用 `[data-interactive]`）；Menu 各部件既有 data 状态保持。
- 复用 WI5 token：selection（size/radius/indicator/radio dot）、switch（track/thumb）、`--control-ring-width`、`--control-disabled-opacity`、`--control-border-width`、`--control-font-size-*`、`--control-font-weight`、`--control-radius*`。Badge/Tabs/Card/Menu 无对应 WI5 token 的 geometry literal 保留并在审计矩阵登记“WI5 无该语义 token；WI17 前不新增”；不得静默扩大 WI5 token 集。
- Helper 兼容契约（保留 cva shell 以维持 `VariantProps` 类型）：
  - `badgeVariants = cva('nop-ui-badge', { variants: { variant: { default: 'nop-ui-badge-variant-default', …8 } }, defaultVariants: { variant: 'default' } })`（`VariantProps<typeof badgeVariants>` 类型不变）。
  - `tabsListVariants = cva('nop-ui-tabs-list', { variants: { variant: { default: 'nop-ui-tabs-list-variant-default', line: 'nop-ui-tabs-list-variant-line' } }, defaultVariants: { variant: 'default' } })`。
  - Toggle/Button 已在 WI7 定义；不新增重复 helper。
- 测试：新增 `packages/ui/src/__tests__/selection-content-skin-contract.test.ts`（+helper 如需，≤500 行）覆盖 carrier 单层/无 important/无 plugin、TSX 无默认 utility、marker/data/规则矩阵、token 消费与 literal 例外、Badge important 处置、menu 共享选择器、CommandInput 隔离、真实 detector 负例、owner-doc sync；`control-size-contract` 对已迁控件做族级切片；所有受影响测试等义更新；full `pnpm test` 绿。
- 真实浏览器 computed probe：**Phase 1 首任务先建探针 mount 与矩阵并在迁移前捕获 before**（见 Phase 1 首任务），最终源码捕获 after 并逐属性对比，零未批准差异。
- 视觉：最终源码 fresh build/server，两 spec 经分类与受控重基线后 compare exit0；审计记录分类表/旧新 sha、e2e ledger。
- Owner docs：`styling-system.md` WI8 节（迁移状态/矩阵/例外/helper/`nop-ui-*` 命名空间/WI9/WI17 交接）、`renderer-markers-and-selectors.md` **必须**更新 UI marker 命名空间/优先级（不再“如需”）、审计 `wi8-selection-content-chrome.md`、daily log；roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload）。
- Deferred 交接：WI5 遗留的 Badge geometry（WI8）与 UI Label/Field typography（WI8/WI10）的本次裁决见 `## Deferred But Adjudicated`（Badge geometry 继续 defer 至 WI16/WI17；Label/Field 交 WI10）；若不在本 WI 采纳，保留 WI5 记录并说明理由。

## Non-Goals

- 不迁移 `navigation-menu`、Dialog/Sheet/Drawer/AlertDialog/Popover/Tooltip 等浮层家族（WI9）；不迁移其它 UI 控件（WI11）；不迁移 renderer 私有 CSS/页面 CSS/default-spacing（WI10+）。
- 不改变组件视觉意图、token 值、颜色格式、`@theme`、preset merge、portal scope、layers.css；不新增 WI5 token 名；不改 WI1 阈值；不删除公共 helper 导出。
- 不改变消费者显式 utility 优先级（utilities > components）；不新增 `!important`（仅保留既有跨组件覆盖并登记）；不新增 unlayered 默认/额外 layer/依赖/lockfile（无 @plugin）。
- 不改 Menu 的 z-index/positioner/portal 逻辑；不把 renderer/consumer 显式类当默认 skin 迁移。
- 不声称全 e2e full-green；只声称目标 visual specs + computed probe + full unit/check。

## Test Strategy

- Tier: **Must automate**（共享 UI 默认 skin 与 marker/属性契约是公共 API 回归面；新增契约测试、族级 WI5 契约、既有测试等义迁移、computed/visual 证据缺一不可）。

## Task Route

- Type: `architecture change`（UI 默认皮肤承载迁移 + token 采用 + marker 契约 + owner docs；视觉意图等价，允许逐 tag 批准的受控重基线）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi8-selection-content-chrome.md`
- Related: `docs/audits/style-system-refactor/wi5-control-density-contract.md`、`wi7-control-skin-migration.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、其它 session 源码；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式验证：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 `pnpm --filter @nop-chaos/ui build` + playground build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual write|compare]`；不改阈值/节拍。
- e2e DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts`，不得增加 ft.evaluate/realInput/visual/axe/crossTab site（当前 `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 探针与选择控件 Checkbox/RadioGroup/Switch

Targets: `_tmp/wi8-computed-probe.flux-spec.ts`（临时）、`apps/playground/src/wi8-probe-mount.tsx`（临时；交付前删除）、`packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{checkbox,radio-group,switch}.tsx`

- [x] Add（迁移前，先于任何 carrier 编辑）：临时 `apps/playground/src/wi8-probe-mount.tsx` 挂载 WI8 控件矩阵（Checkbox square/circle × checked/unchecked/indeterminate/disabled/invalid/focus-visible；RadioGroup render/非 render 布局 + item checked/disabled/invalid；Switch sm/default × checked/unchecked/disabled/dark；Tabs list default/line × horizontal/vertical + trigger active/inactive/disabled；Badge 8 variants + icon/outline；Card default/sm × interactive/static；Dropdown/Context/Menubar/Command 打开态 item/label/separator/shortcut/checkbox/radio/sub-trigger/indicator/disabled/highlighted + data-side 变体），并提供临时 route `/lab/wi8-probe` 或 lab id。`_tmp/wi8-computed-probe.flux-spec.ts` 在 fresh server 捕获 `_tmp/wi8-computed-before.json`：属性集**闭合** = 对每个元素完整遍历 `getComputedStyle` 的全部 enumerable 属性（注意：custom properties 不在 enumerable 中，`--tw-*` 动画变量必须作为显式查询清单写入 spec 注释并纳入对比，不得静默遗漏）（含 transform/translate/scale/margin/min-max/overflow/flex-direction/align-items/justify-content/inset/pointer-events/cursor/border-style/text-align/white-space/--tw-\* 等），仅排除显式 allowlist（每条写入 spec 注释与审计并给原因；不得使用“等”式开放列表）；`(section,key,property)` 稳定排序；保存 runId/hash/sourceHash。状态触发配方：focus-visible 用真实键盘 Tab/交互，checked/indeterminate/disabled/invalid 用组件 props，open/side/highlighted 用真实 click/keyboard 打开菜单并 hover/ArrowDown，dark 用 `data-mode` 属性；每个状态在审计记录触发方式及是否使用 evaluate（仅无可避免时记录原因）。探针只用 `_tmp`/临时 route，不进 DOM gate/交付 payload。
- [x] Add carrier 规则（同一 `@layer components`，`nop-ui-*` marker-first，无 important）：
  - Checkbox：`.nop-ui-checkbox` base（size-(--selection-control-size)、border、after inset、focus-visible ring、disabled、aria-invalid、dark、data-checked/indeterminate）＋ `[data-shape='square']` `border-radius: var(--selection-control-radius)`/circle `9999px`；`.nop-ui-checkbox-indicator` base `[&>svg]:size-(--selection-control-indicator-size)` + square indeterminate 切换 + circle dot `size-(--radio-indicator-size) rounded-full bg-current`。`peer`/`group/...` 留 TSX。
  - Radio：`.nop-ui-radio-group` base grid/gap 仅当 `[data-layout='default']`；`.nop-ui-radio-group-item` base（size-(--selection-control-size)、rounded-full、border、after、focus/disabled/invalid/dark/data-checked）；`.nop-ui-radio-group-indicator`；dot `.nop-ui-radio-group-dot`（size-(--radio-indicator-size) absolute center rounded-full bg-primary-foreground）。
  - Switch：`.nop-ui-switch` base + `[data-size='default']`/`[data-size='sm']`（var(--switch-width/height-_)）；`.nop-ui-switch-thumb` base + `[data-size=…]` thumb size（var(--switch-thumb-size-_)）、checked translate、dark 颜色（利用 TSX `group/switch` + 祖先 `data-size`：`.nop-ui-switch[data-size='default'] .nop-ui-switch-thumb`，不依赖 group-data 若可；若必须保留 group-data 则 selector 写 `.group\/switch[data-size=...]` 并测试）。
- [x] Fix TSX：三文件去默认 utility，保留 data-slot/data-shape/data-size/`peer`/`group/switch`/markers、children 结构与 dot/indicator。
- [x] Proof: `pnpm --filter @nop-chaos/ui build` + playground build exit0；`ui-*.css` 含三族规则、tokens、单 components 块、无 important；定向 checkbox/radio/switch 测试（等义更新）绿；Phase 5 最终探针中三族零差异。

Exit Criteria:

- [x] before 探针已先于迁移捕获（runId/hash 记录）；三族默认皮肤在 carrier；TSX 仅 marker/data/行为；WI5 token 消费与 literal 登记；无新 token/层/依赖。
- [x] `docs/logs/` updated（Phase 6 聚合）。

## Phase 2 — Tabs/Badge/Card 内容 chrome

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{tabs,badge,card}.tsx`

- [x] Add carrier 规则：
  - Tabs：`.nop-ui-tabs` orientation 布局；`.nop-ui-tabs-list` base + `[data-variant='default'|'line']`（h-8/h-fit、p-[3px]、圆角用 `rounded-(--control-radius)` 以同时满足 WI5 chrome 契约）；`.nop-ui-tabs-trigger` 全部状态/line/default data-active/after underline/dark/group 规则；`h-[calc(100%-1px)]`、`rounded-[calc(var(--radius)-2px)]`（**显式解析值替代裸 `rounded-md`**）、px/py、text-sm/line-height、gap、icon size、focus ring 用 `--control-ring-width`；`.nop-ui-tabs-content`。
  - Badge：`.nop-ui-badge` base（h-5/rounded-4xl/px-2/py-0.5/text-xs/gap-1/font-medium/focus/has-data icon/aria-invalid 等 literal；`[&>svg]:size-3!` 改为无 important 的 `[&>svg]:size-3`（编译为子选择器 width/height 0.75rem，WI5 helper 的 `size-3` 契约仍满足；consumers `size-3`/`h-3 w-3` 均为 12px，utilities 层即使胜出值相同，验证视觉不变））+ `.nop-ui-badge-variant-*` 8 variants。
  - Card：`.nop-ui-card` base + `[data-size='sm']` + `[data-interactive]`（focus ring/haptic 保留 JSX `nop-haptic`）；`.nop-ui-card-{header,title,description,content,footer,action}`；`font-heading` 若 app 无编译规则则保留在 TSX（登记）。
- [x] Fix TSX：`tabs.tsx` 去默认 utility，保留 data-slot/data-variant/data-orientation、cva helper（marker 输出、`VariantProps` 类型）；`badge.tsx` cva shell + marker variants，useRender state 不变；`card.tsx` 去 utility，保留 data-size/data-interactive/role/tabIndex/onClick/onKeyDown/`nop-haptic`（interactive），`font-heading`/inert utility 保留 TSX 并登记。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含三族规则、Badge 无 important；定向 tabs/badge/card 与 v12c/v12f 相关测试（等义更新）绿；最终探针三族零差异。

Exit Criteria:

- [x] 三族默认皮肤在 carrier；TSX marker/data/行为/helper 类型兼容；无 important/层/依赖；literal 矩阵登记；`rounded-md` 解析值冲突已消除。
- [x] `docs/logs/` updated（Phase 6 聚合）。

## Phase 3 — Menu 类（Dropdown/Context/Menubar/Command）

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{dropdown-menu,context-menu,menubar,command}.tsx`

- [x] Add carrier 规则：共享分组选择器承载共同 menu skin（content/item/label/separator/shortcut/checkbox-item/radio-item/indicator/sub-trigger/sub-content），menubar/context/dropdown 专有差异在其后单独规则；`nop-ui-command-*` 独立规则。迁移全部默认 utility（保持 data-highlighted/disabled/state/inset/variant、group markers、icon size、animation：复用/新增本 carrier 的显式 keyframes）。`CommandDialog`/`CommandInput` 的跨组件 `!` 覆盖保留 TSX 并登记；`CommandInput` 是 `InputGroup` 内的 raw `CommandPrimitive.Input`（不经 `Input`）：**保留 `data-slot="input-group-control"`**（InputGroup 的 `has-[[data-slot=input-group-control]:focus-visible]` 焦点环契约依赖它，`v12f` 有断言），仅增加 `nop-ui-command-input` marker（或独立 `data-command-input` 属性），由 `.nop-ui-command-input`（及 wrapper `.nop-ui-command-input-wrapper`）规则承载其默认样式；它**绝不携带 WI7 的 `nop-input` marker**。负例同时断言：该 input 上无 `nop-input`、且 InputGroup 焦点环仍命中；正例断言原 `input-group-control` slot 仍在。`CommandDialog`/`CommandInput` 保留的跨组件 `!` 覆盖在“无默认 utility”断言中显式 allowlist 并逐条登记。
- [x] Fix TSX：4 文件去默认 utility 字符串，保留 data-slot/`nop-ui-*` markers、状态/结构/图标/data-open/closed/side、消费者 className；`menubar.tsx` 的 `MenubarPortal` 复用 DropdownMenuPortal 且 WI6 scope 不破坏；`command.tsx` CommandInput/CommandDialog 覆盖保留。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含菜单规则、共享选择器、单 components 块、无 important；`node scripts/check-duplicates.mjs` 不超 baseline（若不超则记录；新增 clone 必须合并规则而非登记）；`node scripts/audit/check-ui-family-class-nesting.mjs` exit0；定向 menu/command 测试（等义更新）绿；CommandInput 探针无 Input skin 泄漏。

Exit Criteria:

- [x] Menu 家族默认皮肤在 carrier 且共享规则无新增 clone；TSX marker/data/行为保留；跨组件 `!` 覆盖逐条登记；CommandInput 隔离被测试锁定。
- [x] `docs/logs/` updated（Phase 6 聚合）。

## Phase 4 — 新契约测试、WI5 族级切片、focus ledger 与既有测试等义更新

Targets: `packages/ui/src/__tests__/selection-content-skin-contract.test.ts`（新增）、`packages/theme-tokens/src/control-size-contract.test.ts`(+helper)、`scripts/audit/build-focus-ledger.mjs`、`docs/testing/focus-management-ledger.md`（再生成）、受影响的 UI/renderer 测试

- [x] Add `selection-content-skin-contract.test.ts`（≤500 行；超限拆 `selection-content-skin-contract-helpers.ts`，复用 WI7 detector 形态）：
  - carrier 单层/无 `!important`/无 `@plugin`/`@reference` 头部；10 个 TSX 无 cva utility 默认；显式 allowlist = `nop-ui-*`/data 属性/`peer`/`group/*`/消费者 className（含登记保留的跨组件 `!` 覆盖）与 inert utilities 留在 TSX 的清单（`font-heading`、`no-scrollbar` 等，逐条登记原因），allowlist 之外的 utility 断言失败。
  - 规则矩阵：每族 `nop-ui-*` base/state/dark/group/animation/data 属性关键规则；Badge 8 variants；Tabs variant/data-active/after；Card size/interactive；Menu 共享组与各子系统；Checkbox shape/indicator；Radio layout/dot；Switch size/thumb。
  - token 消费与例外 literal（Badge h-5/rounded-4xl、Tabs、Card、Menu 等登记 literal 不被误映射）。
  - 真实 detector 负例（复用 WI7 `findRule`/`tokenConsumed`/`hasDefaultUtility`/`hasImportant`）：utility 回流、缺 marker、缺 token、Badge important 回流、menu 仅 data-slot 选择器、CommandInput 被 `.nop-ui-*` 命中、12px/rounded-md 误映射。
  - owner-doc sync（styling-system WI8 节、renderer-markers UI marker 说明、audit 存在）。
- [x] Fix `packages/theme-tokens/src/control-size-contract.test.ts`(+helper)：对 Checkbox/RadioGroup/Switch/Tabs/Badge 已迁控件改读 carrier 规则（沿用 WI7 `carrierFamilyRules` 族级切片，不全局拼接；Tabs 断言 `rounded-[calc(var(--radius)-2px)]` 显式值而非裸 `rounded-md`；Badge important 改非 important 后同步），保留原矩阵/例外/负例；UI Label/Field 仍 TSX。
- [x] Fix `scripts/audit/build-focus-ledger.mjs`：为 WI8 迁移文件补 `CONTROL_CARRIER_MARKERS`（checkbox → `.nop-ui-checkbox`、radio-group → `.nop-ui-radio-group`、switch → `.nop-ui-switch`、tabs → `.nop-ui-tabs`、badge → `.nop-ui-badge`、card → `.nop-ui-card`、command → `.nop-ui-command`、menubar → `.nop-ui-menubar`、dropdown-menu → `.nop-ui-dropdown-menu`、context-menu → `.nop-ui-context-menu`），`--update` 后确认原 `focus-visible` tag 全部保留（不得退化）。 特别核对 `command`：其现有 tag 源自 TSX 注释，须验证 `.nop-ui-command` 规则是否真的携带 `focus-visible`，否则映射到实际携带该规则的 marker（如 `.nop-ui-command-input`）或记录 tag 变化理由。
- [x] Fix 既有测试：按 Current Baseline 清单逐文件把 class-string 断言改为 marker/data/CSS 规则等义断言（不删除行为覆盖；不得放宽到仅 marker 而丢 CSS 契约）；`basic-tabs-behavior`/`widget-markers` 的 renderer marker null 断言保持通过（`nop-ui-*` 不污染 renderer root）；full `pnpm test` 暴露项逐个修整并记录清单。
- [x] Proof: `pnpm --filter @nop-chaos/ui test` exit0；`pnpm --filter @nop-chaos/theme-tokens test` exit0；`pnpm test` full exit0（记录计数，注明 sonner 已知 flake 复跑）；负例有效；focus ledger in sync 且无 tag 退化。

Exit Criteria:

- [x] 新契约+负例完整；WI5 族级切片未弱化；focus ledger 保持原 tag；所有受影响测试等义通过；full unit suite green。
- [x] `docs/logs/` updated（Phase 6 聚合）。

## Phase 5 — 最终源码 computed/视觉、层序与 owner docs

Targets: `_tmp/wi8-computed-probe.flux-spec.ts`、`apps/playground/dist` 检查、目标 visual specs、`docs/architecture/styling-system.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/wi8-selection-content-chrome.md`、`docs/logs/2026/12-18.md`、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：所有迁移/测试修复完成后，在最终源码 fresh build/server 重跑探针 → `_tmp/wi8-computed-after.json`；与 Phase 1 before 稳定排序逐属性比较：零未批准差异（记录 compared/diff 数量、容差；任何差异先修代码再重跑；若经 coordinator 批准为“已批准提升”，必须在审计逐条记录 key/property/before/after/批准来源，默认不得以此掩盖）。
- [x] Proof 层序/产物：fresh `pnpm build` 后解析 `apps/playground/dist/index.html` link 顺序 + 所有 CSS chunks first-occurrence == `properties<theme<base<components<skin<utilities`；`ui-*.css` 单 components 块、无 `@reference/@apply/@plugin` 残留、components 内无 `!important`（既有 base reduced-motion 4 处块外允许）。
- [x] Proof 视觉：fresh server + compare；若有差异逐 tag 分类为 roadmap 三类（无变化/已批准提升/回退修复），仅“已批准提升”经 coordinator 逐 tag 批准后 `--visual write` 重基线（旧/新 sha 写审计与 e2e ledger；回退必须修代码）；最终 compare exit0，阈值未改。重基线必须在最终源码上重新采集。
- [x] Proof DOM gate：如 e2e specs 改动，`node scripts/check-e2e-dom-assertion-gate.mjs` exit0 且 baseline 未增。
- [x] Add/Fix docs：`styling-system.md` 新 “Selection And Content Chrome Migration (M1-WI8)” 节（状态/迁移文件/`nop-ui-*` 命名空间与 renderer marker 区分/selector+data 契约/helper/`VariantProps`/WI5 token 与 literal 例外/Badge important 处置/`rounded-md` 解析值/WI9/WI17 交接/验证）；`renderer-markers-and-selectors.md` 必须补 UI marker 命名空间与优先级说明；`wi8-selection-content-chrome.md` 审计（迁移矩阵、测试清单、token/例外、important 处置表、computed before/after runId+结果、层序、视觉分类表、ratchet、full verify、残余/handoff）；daily log 顶部 WI8 条目；`## Deferred But Adjudicated` 对 WI5 的 Badge geometry / Label-Field 逐条给出本次采纳或继续 defer + 理由/successor。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi8-selection-content-chrome-plan.md` 在回执写入后 exit0（执行期只要求“除预期 pending/draft 原因外无结构错误”，记录真实 exit）；owner-doc sync tests 绿。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；层序 canonical；视觉分类/重基线完整（旧新 sha），或零差异；owner docs/audit/log 与实码一致；Deferred 交接明确。
- [x] 无未登记 in-scope 剩余项；并发改动未纳入。
- [x] `docs/logs/` updated（本 Phase 条目）。

## Phase 6 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录 tasks/files/tests 计数；sonner 等既有 flake 复跑确认并记录）。
- [x] Proof: `pnpm check` exit0（含 focus-ledger、duplicates、scanner、knip、ui-family-nesting、e2e DOM gate、style ratchet、oversized、test-barrels 等；任何新 hit 就地修复；若仅并发外部原因记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；before→after 记录；任何指标不高于 `2464/46/93/2235/2602/0/0`；如下降按 `--update-baselines --note "2026-12-18 WI8: ..."` 收紧，note 必须与审计/日志（含视觉重基线事实）一致。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、carrier、10 控件 TSX、UI/theme-tokens/renderer 受影响 tests+helpers、focus ledger generator、owner/audit/log、e2e ledger（如重基线）、目标 PNG（如重基线）、roadmap（pre-tick）；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator snapshot 后写入）。
- [x] Phase 1–6 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI8（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），执行 snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。若并发 sweep 污染，按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi8-selection-content-chrome-plan-1-3a7c5e21 to wi8-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi8-selection-content-chrome-plan-1-3a7c5e21
  采纳：marker 命名空间改 `nop-ui-*`（避免 renderer `nop-checkbox/nop-switch/nop-radio-group/nop-tabs/nop-card` 冲突与 tabs root/content null 契约）；carrier 只 reference tailwindcss+theme-tokens，故 preset 覆盖的 radius/shadow 一律显式 `var(--radius)` 值，inert utility（font-heading/no-scrollbar）留 TSX 或删除登记，`peer`/group 留 TSX；`!important` 逐处分类（Badge svg 非 important+consumer 验证、menubar destructive 保留/登记、CommandDialog/CommandInput 跨组件覆盖保留）；probe 改为 Phase 1 首个任务（mount/matrix/properties/stable sort/before runId），最终源码 after 对比；focus ledger 补 WI8 marker 映射并 `--update` 保 tag；menu 共享分组选择器+优先级+duplicates/scanner 计划；测试清单按实测修正（v12c Badge/Command、v12f Card/Menubar/CommandInput、basic-tabs、choice-markers、content card、command a11y 等）；Deferred 逐条处理 WI5 遗留（Badge geometry、Label/Field）；renderer-markers 文档更新改 mandatory；视觉分类改用 roadmap 三类并逐 tag 批准；plan-status 期望改为“除预期原因外无结构错误”；helper 保留 cva shell 以保 `VariantProps`，明确 RadioGroup `data-layout`/Card `data-interactive`/Badge+Tabs helper 输出；补 Test Strategy。
- dispatch review #review-20261218-m1-wi8-selection-content-chrome-plan-2-6e9b2d47 to wi8-draft-reviewer
- 2026-12-18：iteration 2，共识 changes-required #review-20261218-m1-wi8-selection-content-chrome-plan-2-6e9b2d47
  采纳：CommandInput 契约定为 raw `CommandPrimitive.Input` 加 `data-slot="command-input"`+`nop-ui-command-input`，由 command 规则承载，绝不带 `nop-input`（负例断言），跨组件 `!` 覆盖显式 allowlist；TabsList 圆角改 `rounded-(--control-radius)` 满足 WI5 chrome 契约，Badge svg 用非 important `[&>svg]:size-3` 保留 `size-3` 片段并验证 consumers 12px；探针属性集改为完整 `getComputedStyle` enumerable 减去显式 allowlist（写入 spec 注释/审计，禁止“等”），并定义每个状态的真实交互触发配方与 evaluate 使用理由；Goals RadioGroup 统一 `data-layout`；DropdownMenuPopup/Positioner 纳入范围；契约测试显式 allowlist inert utilities/跨组件 `!`；Deferred 补 WI5 两项 successor 裁决（Badge geometry → WI16/WI17，Label/Field → WI10）。
- dispatch review #review-20261218-m1-wi8-selection-content-chrome-plan-3-9d4e6a18 to wi8-draft-reviewer
- 2026-12-18：iteration 3，共识 changes-required #review-20261218-m1-wi8-selection-content-chrome-plan-3-9d4e6a18
  采纳：Phase 1 探针任务正文改为闭合属性集（完整 getComputedStyle enumerable − 显式 allowlist，无“等”）+ 每状态真实交互配方与 evaluate 理由；CommandInput 保留 data-slot="input-group-control"（InputGroup 焦点环契约），仅加 nop-ui-command-input marker，负例同时断言无 nop-input 且焦点环仍命中；WI5 successor 条目从 Goals 移入真正的 `## Deferred But Adjudicated` 并闭合行内 code span；修正 caria/dialog?/Phase 0 措辞。
- dispatch review #review-20261218-m1-wi8-selection-content-chrome-plan-4-7c2a1b93 to wi8-draft-reviewer
- 2026-12-18：iteration 4，共识 pass #review-20261218-m1-wi8-selection-content-chrome-plan-4-7c2a1b93

## Verification

- payload d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8 base=ffcb2fedf48ecd468f09336a5c8bbd41bad82721 paths=["docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi8-selection-content-chrome.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi8-selection-content-chrome-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flux-renderers-basic/src/__tests__/basic-coverage-gaps.test.tsx","packages/flux-renderers-basic/src/__tests__/basic-page-and-layout-structure.test.tsx","packages/flux-renderers-content/src/status.test.tsx","packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts","packages/theme-tokens/src/control-size-contract.test.ts","packages/ui/src/__tests__/command-item-selected-accent.test.tsx","packages/ui/src/__tests__/selection-content-skin-contract-helpers.ts","packages/ui/src/__tests__/selection-content-skin-contract.test.ts","packages/ui/src/components/ui/badge.test.tsx","packages/ui/src/components/ui/badge.tsx","packages/ui/src/components/ui/card.tsx","packages/ui/src/components/ui/checkbox.test.tsx","packages/ui/src/components/ui/checkbox.tsx","packages/ui/src/components/ui/command.tsx","packages/ui/src/components/ui/context-menu.tsx","packages/ui/src/components/ui/dropdown-menu.tsx","packages/ui/src/components/ui/menubar.tsx","packages/ui/src/components/ui/radio-group.tsx","packages/ui/src/components/ui/switch.tsx","packages/ui/src/components/ui/tabs.test.tsx","packages/ui/src/components/ui/tabs.tsx","packages/ui/src/components/ui/v12c-p1-ui-consistency.test.tsx","packages/ui/src/components/ui/v12f-p2-ui-consistency.test.tsx","packages/ui/src/styles/components.css","scripts/audit/build-focus-ledger.mjs","scripts/baselines/style-system-ratchet-baseline.json","tests/e2e/__snapshots__/visual/airtable-replica-visual/case01-grid-initial.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case02-group-density.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png","tests/e2e/__snapshots__/visual/style-system-baseline/ai-bubble.png","tests/e2e/__snapshots__/visual/style-system-baseline/complex-standard-crud.png","tests/e2e/__snapshots__/visual/style-system-baseline/content-card.png","tests/e2e/__snapshots__/visual/style-system-baseline/data-table.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-array-editor.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-tag-list.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-default.png","tests/e2e/__snapshots__/visual/style-system-baseline/mobile-pda.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-antdpro.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-cal.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-deepseek.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-linear.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-notion.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-sundial.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-calendar.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-kanban.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-badge.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-button.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-checkbox.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-input-text.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-select.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-tabs.png","tests/e2e/__snapshots__/visual/style-system-baseline/word-editor.png"]
- pass plan-status wi8-coord-20261218-plan-status exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass typecheck wi8-coord-20261218-typecheck exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass build wi8-coord-20261218-build exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass lint wi8-coord-20261218-lint exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass test wi8-coord-20261218-test exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass check wi8-coord-20261218-check exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass style-ratchet wi8-coord-20261218-style-ratchet exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- pass baseline-compare wi8-coord-20261218-baseline-compare exit=0 payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8
- 运行证据：`pnpm test` 93/93 tasks exit0（续跑完成）；`pnpm check` exit0（369 tests + 2 skipped scripts）；`pnpm typecheck`/`pnpm build`/`pnpm lint` exit0；`node scripts/check-style-system-ratchet.mjs` exit0，`2464/46/93/2083/2602/0/0`（baseline 已按 WI8 note 收紧）；DOM gate exit0 未增；duplicates 572；focus-ledger in sync；ui-family-nesting ok。
- 视觉 compare（受控重基线后）：style `2026-12-18T10-34-45-065Z-style-system-baseline`（复跑 `2026-12-18T10-35-32-914Z`）exit0；airtable `2026-12-18T10-36-44-786Z-airtable-replica-visual`（复跑 `2026-12-18T10-36-58-335Z`）exit0；26 个 tag 已逐 tag 批准，阈值未改。
- computed probe：before `2026-12-18T09-53-46-560Z-wi8-computed-probe` / after `2026-12-18T10-10-24-843Z-wi8-computed-probe`，381 subjects / 369,924 properties，0 差异。

## Execution

- Executor: wi8-executor
- 执行说明：按 active 计划 Phase 1–6 执行；未改 Draft Review Record/Closure，未 tick roadmap（coordinator closure 后），未触碰并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`。
- 实际实现：`packages/ui/src/styles/components.css` 单 `@layer components` 增 10 族（Checkbox/Radio/Switch/Tabs/Badge/Card/Dropdown/Context/Menubar/Command）`nop-ui-*` marker 规则与共享菜单分组选择器；TSX 去默认 utility 并保留 data-slot/data/peer/group/行为；Badge `!` 去除、menubar destructive 与 CommandDialog/CommandInput 跨组件覆盖保留登记；`badgeVariants`/`tabsListVariants` 保留 cva shell 返回 marker；focus ledger 生成器补 WI8 marker 映射。
- 执行中断/续跑：executor 两次因模型/配额错误中断；续跑由 coordinator 完成最终全量 `pnpm test`、`pnpm check`、typecheck/build/lint 复跑与 `basic-page-and-layout-structure` 的 `process.cwd()` 路径修复（package-relative）。
- 视觉基线：控制实验（stash 全部 WI8 改动）零差异，证明 26 个 tag 差异全部由 WI8 引起；全部“已批准提升”（Badge 消费者字号生效；replica-deepseek 含 Card 消费者 `p-4` 生效），coordinator 逐 tag 批准后受控重基线；逐 tag 旧/新 sha、diffRatio、根因见审计 §8 与 `docs/testing/e2e-baseline-ledger.md`；阈值未改，WI16 仍承接最终全项目重基线。
- record-note 评估：无需 `docs/bugs/`（无产品缺陷，差异为层契约预期的已批准提升）；无需 `docs/lessons/`（层优先级与重基线流程已由 WI7 owner doc/审计覆盖）。

## Closure

- dispatch audit #audit-20261218-m1-wi8-selection-content-chrome-plan-1-4b8e2c71 to wi8-closure-auditor
- rejected #audit-20261218-m1-wi8-selection-content-chrome-plan-1-4b8e2c71: after-probe metadata in audit did not match the retained artifact; airtable control evidence missing. Corrected metadata to 562ccd24…/209fc591… with canonical-equality note; completed the airtable stash-window control run; added probe-timeliness and command focus-ledger disclosures.
- dispatch audit #audit-20261218-m1-wi8-selection-content-chrome-plan-2-8f5a1d63 to wi8-closure-auditor
- accepted #audit-20261218-m1-wi8-selection-content-chrome-plan-2-8f5a1d63: independent closure audit accepted (re-audit; 59-path payload, 8 pass keys, separate actors, no unrelated paths, 26 approved PNG refresh, ratchet 2464/46/93/2083/2602/0/0) payload=d671ed0b8c03464a5293dca2f8f1624f67872053cdaf06c745fe88edaa8863f8 ownership=whole-files

## Deferred But Adjudicated

### WI5 successor: Badge geometry adoption

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI8 migrates Badge's skin into the carrier while preserving its exact geometry (`h-5`, `rounded-4xl`, `px-2`, `py-0.5`, `text-xs`, icon 12px); no WI5 token exists for that scale and inventing one is a design change. The literal geometry is registered in the WI5/WI8 matrices, and WI16's final visual acceptance owns any redesign.
- Successor Required: yes — WI16 visual acceptance / WI17 vocabulary closure if a Badge scale token is ever introduced.

### WI5 successor: UI `Label`/`Field` typography adoption

- Classification: `deferred migration debt`
- Why Not Blocking Closure: UI Label/Field typography belongs to the field-typography family owned by WI10; WI8 leaves those TSX values untouched and records them as WI5 outliers.
- Successor Required: yes — WI10 field typography migration.
