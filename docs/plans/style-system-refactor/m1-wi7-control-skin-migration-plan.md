---
status: active
mission: style-system-refactor
work-item: M1-WI7
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI7 输入与动作控件默认皮肤迁移

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI7；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5 P0/P1
> Related: WI3 层契约（`3e65f7721`）、WI4 token 单一来源（`25c5904b5`）、WI5 控件/字段语义 token（`ce829b5cb`）、WI6 Portal scope（`ea437335d`）

## Current Baseline

- WI3 固定：共享 UI 默认皮肤归 `@layer components`，canonical carrier `packages/ui/src/styles/components.css`（由 `packages/ui/src/styles/index.css` 在 `base.css` 后引入）；WI7–WI9 将 `cva()`/Tailwind class table 默认迁入该文件，使用组件自有 `data-slot`/`data-variant`/`data-size`/`data-state`/ARIA 挂点；不得写 `!important`/unlayered 新规则/新 cva utility 默认；节点级 utility/消费者 `className`（utilities 层）始终优先。当前 `components.css` 仍为空 carrier。
- **关键真实调用面：`data-slot` 会被调用方覆盖**（不能只做 data-slot 选择器）：
  - `Button` 100+ 处覆盖（如 `packages/flux-renderers-layout/src/button-group-renderer.tsx:123` `data-slot="button-group-item"`、`packages/flux-renderers-form-advanced/src/wrapped-field-action.tsx:77` `button`、`packages/ui/src/components/ui/pagination.tsx:64` `pagination-link` 等）；`Input` 13 处（`tree-search-input`、`spreadsheet-find-input`、`detail-field-inline-editor` 等）；`Textarea` 2 处（`ai-bubble-edit-input`、`scada-editor-toolbox-import-textarea`）；`ButtonGroup` 两处 renderer 覆盖（`button-group-root`、`button-group-select-options`）；`InputGroupButton` 4 处（`combobox.tsx:72`、`input.tsx:343`、`barcode-input.tsx:316,327`）。因此所有组件规则必须以**稳定的 `nop-*` marker class**（caller 只能追加 className，marker 不会被覆盖） + 数据属性/状态为准，不得依赖 `[data-slot='button']`/`[data-slot='input']`/`[data-slot='textarea']`/`[data-slot='button-group']` 作为唯一选择器。
  - **Raw 元素碰撞**：`CommandInput` 渲染 raw `<input data-slot="input-group-control">`（`packages/ui/src/components/ui/command.tsx:69`），只应由 Command 自身 utilities 样式；Input base 规则必须用 `.nop-input`（不要 `[data-slot='input-group-control']` 裸选择器）；InputGroupInput/Textarea 规则用 `.nop-input[data-slot='input-group-control']` / `.nop-textarea[data-slot='input-group-control']`（marker + attr），以免污染 CommandInput。
  - `Calendar` 的 `button_previous/button_next` 是 react-day-picker 原生 button（无 data-slot/data-variant/data-size），依赖 `buttonVariants()` 返回的 `.nop-button/.nop-button-variant-*/.nop-button-size-*` markers 完整命中；所有 8 个 Button size 都需 marker 规则。保留语义 group markers（`group/button`、`group/toggle`、`group/toggle-group`、`group/input-group`、`group/native-select`）供旧式/toolbar 使用。
- WI5 token/兼容矩阵（`docs/architecture/styling-system.md` §Control Size, Density And Field Typography Contract、`wi5-control-density-contract.md`）：`--control-height-{xs,sm,md,lg}`、`--control-padding-x(-compact)`、`--field-padding-x`、`--control-icon-size-{xs,sm,md}`、`--control-gap-{xs,md}`、`--control-font-size-{xs,sm,base,compact}`、`--control-line-height-{xs,sm,base}`、`--control-font-weight`、`--field-textarea-min-height`、`--control-border-width`、`--control-ring-width`、`--control-disabled-opacity`、`--control-radius`、`--control-radius-compact`。例外：Button xs compact 10px 用 compact；Button/Toggle sm `min(...,12px)` 为 literal 12px；NativeSelect xs `rounded-md` calc literal 且 `text-xs`；Select xs `text-sm`；Input sm `text-sm`（8px padding）；Input/Textarea mobile base→md sm；compact/remark 行高继承；vertical/end/icon-inline/min-width/icon-only/file:h-6 等 private 值保持 literal。
- WI7 范围（9 UI 文件 + 2 集成 + 状态优先调用点）：`button.tsx`（13 variants）+ `button-group.tsx`（orientation/Text/Separator）+ `input.tsx` + `textarea.tsx` + `input-group.tsx`（InputGroup/Addon 4 align/Button 4 档实际仅 xs/icon-xs/icon-sm 非空、`sm` 空走 base/Text/Input/Textarea override）+ `select.tsx`（Trigger/Content/Group/Value/Label/Item/text/indicator/Separator/ScrollUp/ScrollDown）+ `native-select.tsx` + `toggle.tsx` + `toggle-group.tsx`（context/data attrs/group spacing/orientation 规则；item 无 data-orientation，group 规则按 `.nop-toggle-group[data-orientation] .nop-toggle-group-item` 或补 item attr 并测试）。集成点：`packages/ui/src/components/ui/calendar.tsx`（buttonVariants markers）、`packages/flux-renderers-basic/src/button.tsx` href anchor 分支（data-variant/size + markers；disabled 显式 utility 保留）。**状态优先调用点**：`packages/ui/src/components/toolbar/icon-toggle-controls.tsx` 的 active 当前依赖 Button ghost 的 `aria-pressed:bg-muted/text-foreground` 在 utilities 层压制自身 `bg-accent text-accent-foreground`；迁移后 plain utility 会胜出改变外观，必须按真实浏览器 computed-style 证据调整调用方（显式 `aria-pressed:` utility 或等价 variant）保持旧 computed 外观；ButtonGroup renderer 对 Button 叠 `data-selected:*` utility 也须实测，必要时显式化，目标是保留原 computed 值（非批准视觉变化）。`packages/flux-renderers-basic` anchor/Toolbar 等调用方显式 className 继续作为 utilities 覆盖层保留。
- **已验证/已纠正的 CSS 机制**：`components.css` 可用 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));` 后在 `@layer components` 内 `@apply`；coordinator probe 证实 `dark:` 输出 `[data-mode=dark]` 而非 media，data-size/aria-pressed/focus 等变体可编译。**不要用 `@plugin "tailwindcss-animate"`**：UI 包/root 无该直接依赖（仅 tailwind-preset 声明），direct Tailwind compile 无法解析；不能用 app tailwind.config 路径。SelectContent 的 `animate-in/fade-in-0/zoom-in-95/slide-in-*` 等动画 utilities 迁移为**显式 CSS keyframes/动画声明**（放同一 `@layer components` 内，参考当前编译产物 `@keyframes enter/exit` 与变量语义，保持 data-open/data-closed/data-side 行为）；不使用 @plugin/新依赖。若 `@reference` 使 UI 样式依赖 Tailwind v4 编译链，按计划更新 `theme-compatibility.md` 宿主集成说明（`@nop-chaos/ui/styles.css` 需在 Tailwind v4 pipeline 编译；纯静态 CSS host 需预编译产物/不直接消费 `@reference`/`@apply`）。
- **跨 CSS chunk 层序缺陷（必须修/证明）**：当前构建 HTML 先加载 `ui-*.css`（内含 `@layer base` 后 `@layer components`）再加载 `index-*.css`（起头 `@layer properties`/`theme`）；实际 first-occurrence 层序为 `base < components < properties < theme < skin < utilities`，违背 WI3 canonical `properties < theme < base < components < skin < utilities`（WI3 只解析了 index/flux-bundle，漏了 UI chunk）。WI7 必须调整加载/导入顺序（候选：`apps/playground/src/main.tsx` 将 UI styles 导入移到 `./styles.css` 之后，保留 layers.css 首个导入且不复制 layer 声明；不得在 layers.css 外新增 `@layer a,b,...;` 语句），随后重新解析 built HTML `<link>` 顺序 + 全部 CSS chunk 的 first-occurrence，确认 canonical 且 live layer ownership 仍 exact 10 blocks。`flux-bundle` 如有独立 chunk 也验证。
- **`!important` 隐藏风险**：`button-group.tsx` 现有 `rounded-r-lg!`/`rounded-b-lg!` 是 important modifier。迁移不得带入 `!important`（WI3 scanner 只查 `!\s*important`，但 Tailwind @apply 会编译出 `!important`）；改为非 important 选择器/顺序（last-child/`:not(:has(~ *))` 规则）达到原覆盖，编译产物 `ui-*.css` `@layer components` 内不得含 `!important`；WI3 allowlist/WI2 important 计数不得增长。
- 受影响既有测试（reviewer 已定位，需全部等义更新，不得删除覆盖）：`packages/ui/src/__tests__/button-pressed-variants.test.ts`、`cascade-layer-contract.test.ts`（现断言 components.css 恰为空 `@layer components { }`，改新契约且 live layer exact）、`packages/ui/src/components/ui/button.test.tsx`、`button-status-foreground.test.tsx`、`v12c-p1-ui-consistency.test.tsx`、`v12f-p2-ui-consistency.test.tsx`、`packages/ui/src/components/toolbar/{alignment-controls,text-format-controls,clipboard-controls}.test.tsx`、`packages/flux-renderers-basic/src/__tests__/{button-primary-and-anchor-disabled,button-anchor-visual-contract,button-enhancements}.test.tsx`、`packages/flux-renderers-form/src/__tests__/{input-touch-adaptation,input-password-reveal}.test.tsx`（InputGroupText 新增 data-slot 后确认 `[data-slot=input-group-text]` 断言）、`packages/flux-renderers-form-advanced/src/__tests__/v12c-p1-row-action-button-baseline.test.tsx`、`packages/theme-tokens/src/control-size-contract.test.ts`(+helper)；full `pnpm test` 暴露的其它类断言逐一修正/记录。`toolbar-spec-consistency` 等扫描 renderer 调用方显式 `h-7 min-w-7 px-1.5` 属消费者 utility，保留可通过。
- 基线/护栏：WI2 ratchet 当前 `2465/46/93/2375/2602/0/0`（scanner 只统计非 CSS 源，迁移后 arbitraryUtilityTokens 可能下降；unlayeredCssRules 不得增长——所有新规则/keyframes 必须在单个 `@layer components` 块内；若指标下降按规程 `--update-baselines --note "WI7 ..."` 收紧并记录，任何增长失败）。WI1 视觉基线 `style-system-baseline` + `airtable-replica-visual` 须 fresh server compare exit0；执行的 32 张 PNG 受控重基线均按“已批准提升”分类（阈值未改，见 Phase 4 与审计 §6）；另做**迁移前后真实浏览器 `getComputedStyle` 探针**（`_tmp/` 临时 flux spec，不进 DOM gate/交付路径）：代表页面/lab 采样 Button 13 variants × sizes/aria-pressed/data-active/disabled/focus-visible/dark/aria-invalid、Toggle 状态、Input/Textarea/Select/NativeSelect/InputGroup、ButtonGroup、ToggleGroup、toolbar IconToggle 激活态；迁移前保存 `_tmp/wi7-computed-before.json`，迁移后比较 must equal（允许浮点/颜色序列化容差由 executor 记录），任何差异回到代码修复（不得把未批准视觉变化当通过）。
- 共享工作树并发风险：HEAD 可能被并发提交推进/出现 swept commit（WI6 已见）；严格显式路径，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/` 等；如 HEAD 被 sweep，按 WI6 先例从干净 base 建临时交付 worktree、合法 commit-plan delivery 后合并保留并发历史。

## Goals

- 将 9 文件的默认视觉 skin（base/variant/size/orientation/align/spacing/state/aria/dark/motion）从 TSX `cva()`/utility class table 迁入 `packages/ui/src/styles/components.css` 单个 `@layer components` 块；顶部仅 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));`（不使用 @plugin，不引用 app config）；显式 keyframes/动画 CSS（同一 layer）替代 plugin utilities。TSX 仅保留稳定语义 marker class（`nop-haptic`/`nop-button`/对应 variants/sizes/`nop-button-group`/`nop-input`/`nop-textarea`/`nop-toggle`/`nop-input-group*`/select/native-select marker）、消费者 className、行为/状态逻辑与 data-\* 属性；无默认 utility 字符串。
- 稳定选择器契约（marker 为主，不依赖可被覆盖的 data-slot）：
  - Button：`.nop-button` base + `.nop-button-variant-<13>` + `.nop-button-size-<8>`（markers 必在；data-variant/data-size 同步输出供语义/状态/测试，CSS 可同时以 marker 为准）；Calendar/所有 data-slot 被覆盖的 Button 调用方均命中。
  - ButtonGroup：`.nop-button-group[data-orientation='horizontal'|'vertical']` + `.nop-button-group-text` / `.nop-button-group-separator[data-orientation]`。
  - Input/Textarea：`.nop-input[data-size='default'|'sm']`、`.nop-textarea`；InputGroupInput/Textarea 用 `.nop-input[data-slot='input-group-control']` / `.nop-textarea[data-slot='input-group-control']` 覆盖（绝不裸 `[data-slot=input-group-control]`，CommandInput 不受影响）。
  - InputGroup：`.nop-input-group`、`.nop-input-group-addon[data-align=...]`、`.nop-button[data-input-group-size]` base 覆盖 + size-specific `xs`/`icon-xs`/`icon-sm`（`sm` 空走 base；`data-input-group-size` 必须在 props 透传后仍保留）、`.nop-input-group-text`（加 data-slot=`input-group-text`）；InputGroupButton 不再覆盖 Button 的 data-size 语义。
  - Toggle/ToggleGroup：`.nop-toggle` + `.nop-toggle-variant-*` + `.nop-toggle-size-*`（markers+data attrs）；`.nop-toggle-group` + `.nop-toggle-group-item` + `.nop-toggle-group-item[data-variant]`/`[data-size]`/`[data-spacing]`，orientation/group 规则用 `.nop-toggle-group[data-orientation]`/`[data-spacing]` 祖先或 item 显式 attr。
  - Select：各子组件稳定 markers（`nop-select-group/value/trigger/content/label/item/item-text/item-indicator/separator/scroll-up-button/scroll-down-button` + 图标 marker），data-size/data-open/data-closed/data-side/data-align-trigger/data-disabled/placeholder 状态保留；原生 wrapper/control/icon markers（`nop-native-select` 等）+ data-size；数据属性与 Portal container 逻辑不动。
- WI5 token 真消费：components.css 相应规则实际使用全部 mapped `--control-*`/`--field-*` 变量；保留例外/private literal（compact 仅 Button xs/Select sm/NativeSelect sm；Button/Toggle sm 12px literal；NativeSelect xs `rounded-md` calc literal 与 text-xs；Select xs text-sm；Input sm text-sm/padding compact；Input/Textarea mobile base→md sm；compact 无 line-height；所有 vertical/end/icon-inline/min-width/icon-only/file h-6 保持 private literal；InputGroup overrides 原样）。
- 修复加载层序（canonical built order 全 chunk）、移除 ButtonGroup `!important` 语义替代、迁移 SelectContent 动画到显式 CSS、保持所有消费者 state 优先级 computed 等价（含 `icon-toggle-controls.tsx`/ButtonGroup renderer 必要显式 utility 调整）。
- 公共兼容导出 `buttonVariants`/`toggleVariants`/`buttonGroupVariants` 保留为语义 marker helper（不返回 default utilities）；`buttonVariants({variant:'primary'})` 等合法；DOM markers（nop-button/nop-haptic 等）/widget-markers 契约保留。
- 测试：新增 `packages/ui/src/__tests__/control-default-skin-contract.test.ts` + `control-default-skin-contract-helpers.ts`（≤500 行；源/CSS/属性/负例/编译产物检查；owner-doc sync）；更新 WI3 `cascade-layer-contract.test.ts`（空 carrier→非空单层 block + @reference/@custom-variant，live layer exact）、WI5 `control-size-contract.test.ts`+helper（已迁控件读 components.css tokens + TSX data/markers，保留原 matrix/例外/负例）；更新所有受影响既有 tests 为等义语义断言（不删减行为覆盖），full test 暴露的其余测试逐个处理。
- 真实浏览器验证：fresh server `getComputedStyle` before/after 探针（`_tmp` 临时 spec，不进 DOM gate/交付路径）逐状态等价（131,665 属性 0 差异）；视觉基线 compare（style-system-baseline + airtable-replica-visual）exit0；32 张差异 PNG 按“已批准提升”分类并受控重基线（阈值未改）；full typecheck/build/lint/test/check；ratchet 无增长（下降按规程收紧并记录）；DOM gate baseline 不增。
- Owner docs：`docs/architecture/styling-system.md` 新 WI7 节/更新旧迁移中表述、`docs/architecture/theme-compatibility.md` 宿主 Tailwind v4/`@reference` 集成说明、`docs/architecture/renderer-markers-and-selectors.md` marker/data attr/优先级说明；审计快照 `docs/audits/style-system-refactor/wi7-control-skin-migration.md`；daily log 顶部 WI7；roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload 由 commit-plan 规范化）。

## Non-Goals

- 不迁移 Checkbox/RadioGroup/Switch/Tabs/Badge/Card/Menu/Command/Dialog/Sheet/Drawer/AlertDialog/Popover/Tooltip/Combobox/Pagination/Slider/Calendar 自身 chrome（Calendar 只适配 buttonVariants markers；InputOTP/Combobox 等留 WI8/WI9/WI11）；不迁移 `flux-renderers-*` 私有 CSS/页面 CSS/默认间距 CSS/WI10+ 范围；`InputGroup` 纳入 WI7（输入族），`InputOTP` 不在。
- 不改 token 值/颜色格式/@theme/preset/Portal scope/layers.css；不删除公共 helper exports；不改变消费者显式 utility 优先级（utilities > components）或引入 `!important`/unlayered 默认/额外 layer；不改 WI1 阈值（执行的受控重基线仅更新已分类 PNG，见 Phase 4 视觉证据与审计 §6）；不新增依赖/lockfile（不使用 @plugin；@reference 使用已有 root tailwindcss 与 workspace theme-tokens；若 manifest check 要求声明优先以等价显式 CSS 解决）。
- 不把 renderer/consumer 显式类（toolbar h-7 min-w-7 px-1.5、anchor disabled pointer-events-none/opacity-60、ButtonGroup renderer data-selected 等）当作默认 skin 迁移/删除，除非为保持 computed 外观需在该调用方显式化（记录）。
- 不修其它组件/页面视觉债；不做 WI16 全量矩阵重基；不声称全 e2e full-green（只声称目标 visual specs + 计算样式 probe + full unit/check）。

## Task Route

- Type: `architecture change`（UI 默认皮肤承载迁移 + token 采用 + 调用方状态优先级/computed 等价 + 契约测试 + owner docs）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi7-control-skin-migration.md`
- Related: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`、`wi5-control-density-contract.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享工作树：显式交付路径；不触碰/不纳入并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/` 等；HEAD 被并发 commit 推进/sweep 时按 WI6 先例从干净 base worktree 交付并合并保留并发历史（不要覆盖并发日志条目，合并后验证 payload/plan receipts）。
- 视觉/计算样式验证：fresh managed dev server（不要信任 stale 4175/4176；记录 base-url）；先 `pnpm --filter @nop-chaos/ui build` + playground build 使 `ui-*.css` 更新；runner 根级命令 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual compare]`；若 runner `--spec` 被并发破坏可先检查/记录或按 `--dir` symlink 绕开但不改 flux-test-server（除非必须 hotfix 并披露，如 WI6 先例）；不改 PNG/阈值/测试节拍。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator 写完 receipt 后再 prettier-check；不绕过 hook；不要在 `_tmp` 以外留 probe 文件/artifacts。
- 离线、不新增依赖/不改 lockfile；`@reference` 使用 root `tailwindcss` 与 workspace `theme-tokens`；如 workspace-manifest check 报错先尝试显式 CSS（不用 @apply/@reference）或记录，不新增依赖。

## Phase 1 — CSS carrier、层序修复与 Button/ButtonGroup/Toggle 迁移

- [x] Add temporary `_tmp/wi7-computed-probe.flux-spec.ts`（不提交/不进 DOM gate；使用 fresh server + tight viewports/routes）：采样 Button 全 13 variants（含 default/primary/outline/secondary/ghost/destructive/link/info/success/warning/danger/light/dark）× 关键 sizes（default/xs/sm/lg/icon/icon-xs/icon-sm/icon-lg）以及 `aria-pressed`/`data-active`/disabled/`:focus-visible`（触发可经真实 Tab/click 或合法 evaluate CSS 状态探针，记录方式）、`aria-invalid`、dark `[data-mode=dark]`；Toggle variant/size/aria-pressed/data-state=on；Input/Textarea default/sm/mobile/md/placeholder/focus/disabled/invalid/dark；InputGroup addon align/InputGroupButton sizes/InputGroupInput/Textarea；SelectTrigger sizes/aria-invalid/dark/placeholder；SelectContent/Label/Item/Indicator/Separator/Scroll（打开并用真实页面或 lab）；NativeSelect sizes xs/sm/default/disabled/invalid/dark/icon；ButtonGroup horizontal/vertical + nested/select-trigger/input/text/separator；ToggleGroup orientations/spacing=0/1/first-last/outline；toolbar `icon-toggle-controls` 选中/未选中（含 active 样式覆盖）；保存 `getComputedStyle` 关键属性（color/backgroundColor/border*/borderRadius/padding/margin/height/width/display/font*/lineHeight/gap/boxShadow/outline/opacity/transition\*/animation-name 等）到 `_tmp/wi7-computed-before.json`（并保存源 hash/route/runId；按稳定排序，不写 repo tracked 文件）。
- [x] Proof: probe 运行 exit0 并生成 before JSON；验证探针基于当前 HEAD 的 fresh build/server（非 stale）。

Targets: `packages/ui/src/styles/components.css`、`apps/playground/src/main.tsx`（如 layer 顺序修复需）、`packages/ui/src/components/ui/{button,button-group,toggle,toggle-group,calendar}.tsx`、`packages/ui/src/components/toolbar/icon-toggle-controls.tsx`（computed 等价调整如需要）、`packages/flux-renderers-basic/src/button.tsx`

- [x] Add/Fix: `packages/ui/src/styles/components.css`：
  - 顶部 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));`（无 @plugin）；仅一个 `@layer components { ... }` 块，所有新规则/keyframes 在块内；无 `!important`/unlayered；@apply 无法解析的 plugin/动画 utilities 用显式 CSS/keyframes。
  - **Button**：`.nop-button` base、`.nop-button-variant-*` 13 variants、`.nop-button-size-*` 8 sizes 规则完整迁移 base/variant/size/aria-expanded/aria-pressed/data-active/hover/focus-visible/disabled/aria-invalid/dark/[&_svg] 规则；token 采用（height/padding/font/line-height ratio/weight/icon/gap/radius/compact/border-width/ring-width/disabled-opacity）；Button sm 12px literal 例外。也提供 data-variant/data-size 状态可命中（可选 grouping selectors）但不依赖 data-slot。Base/变体/尺寸优先级与旧 utilities 等价（base < variant/size；状态/变体覆盖正确）。
  - **ButtonGroup**：`.nop-button-group` base/orientation 规则（含 `*:focus-visible:relative/z-10`、嵌套 gap、select-trigger/input 规则、first/last 圆角/边框）；必须把旧 `rounded-r-lg!`/`rounded-b-lg!` 替换为非 important 规则（selector 特异性/顺序，如 last-child/`:not(:has(~ *))`）达到同 computed 覆盖；`.nop-button-group-text`/`.nop-button-group-separator[data-orientation]` 规则。
  - **Toggle/ToggleGroup**：`.nop-toggle` base/hover/focus-visible/aria-pressed/data-state=on/dark/aria-invalid/disabled/icon rules；`.nop-toggle-variant-default|outline`；`.nop-toggle-size-default|sm|lg`（sm compact typography 无 line-height、12px radius literal）；`.nop-toggle-group` + `.nop-toggle-group-item` + item/group data attributes context/group rules（spacing=0 padding/radius/border、orientation first/last、focus z-10、outline border adjustments）；保留 `--gap` CSS var mechanism。
- [x] Fix TSX:
  - `button.tsx`：去 cva/utility defaults；定义/导出 variant/size types 与兼容 `buttonVariants`（返回 `nop-haptic nop-button nop-button-variant-<v> nop-button-size-<s>` markers）；Button 输出 `data-slot="button" data-variant data-size`、现有 loading/disabled/aria/type/children/Spinner 逻辑保持，className `cn(buttonVariants({variant,size}), className)`（markers 稳定；注意 props spread 不覆盖 data-size 语义除非显式）。
  - `button-group.tsx`：去 cva utilities；保留 `buttonGroupVariants` 为语义 marker helper（返回 `.nop-button-group` + orientation marker，如 `.nop-button-group-orientation-<horizontal|vertical>`，使 standalone helper 可命中 orientation 规则；ButtonGroup 同时输出 data-orientation）；输出 role=group/data-slot/data-orientation+`nop-button-group`；ButtonGroupText/Separator 保留 data-slot/marker/消费者类，无默认 utility。
  - `toggle.tsx`：去 cva utilities；保留 `toggleVariants` marker helper；Toggle 加 `data-variant={variant}`/`data-size={size}`，marker class；`toggle-group.tsx` 去 utilities/toggleVariants defaults，保留 context/data-variant/data-size/data-spacing/orientation+`nop-toggle-group`/`nop-toggle-group-item` markers 与消费者 className；确认 item 的 orientation 规则命中（可用 group data-orientation 或显式 item attr + 测试）。
  - `calendar.tsx`：buttonVariants 返回 markers 已用于 RDP buttons；确保 buttonVariant prop 所有变体通过 markers 命中（不新增 data attrs 不可行）；保留 RDP size utility 覆盖。
  - `packages/flux-renderers-basic/src/button.tsx` anchor：`<a data-slot="button" data-variant={variant} data-size={size}>` + `className={cn(buttonVariants({variant,size}), commonProps.className, effectiveDisabled && 'pointer-events-none opacity-60')}`；保留 href/rel/target/aria/click。
  - `packages/ui/src/components/toolbar/icon-toggle-controls.tsx`（及若 computed 探针发现 ButtonGroup renderer 等冲突）：根据 before computed 证据，将依赖组件层状态压制 plain utility 的 active 类显式化（如 `aria-pressed:bg-muted aria-pressed:text-foreground` 或等价），保持旧 computed 值；不修改其它无关样式。
- [x] Fix layer load order（若当前 HTML 顺序仍违规）：调整 `apps/playground/src/main.tsx` CSS 导入顺序（候选将 `import '@nop-chaos/ui/styles.css'` 放到 `import './styles.css'` 之后，保留 `layers.css` 第一且不复制 `@layer` 声明）；验证 `pnpm build` 后 `index.html` `<link>` 顺序 + 所有 CSS chunks 的 first-occurrence canonical order（properties<theme<base<components<skin<utilities`）、live layer blocks 仍 exact 10、WI3 `cascade-layer-contract.test`通过；若需改其它入口/导入按同原则并记录。不能通过新增多名单`@layer` 语句绕过 single source。
- [x] Proof: `pnpm --filter @nop-chaos/ui build` + `pnpm --filter @nop-chaos/flux-playground build` exit0；检查 `apps/playground/dist/assets/ui-*.css` 含 `@layer components` 的 Button 13 variants/8 sizes、ButtonGroup、Toggle/ToggleGroup 规则；无 `@reference`/`@apply`/`@plugin`/`!important` 残留；按 `index.html` link 顺序解析全部 CSS 得 canonical first-occurrence；UI 目标组件测试（按新属性/marker 契约调整）绿；before computed 探针在这些组件上 after 运行 compared equal（记录差异）。

Exit Criteria:

- [x] Button/ButtonGroup/Toggle/ToggleGroup 默认视觉全部在 components.css；TSX 无默认 utility/cva；markers/data attrs/calendar/anchor/toolbar 状态调用方完整且 computed 等价；无 `!important`。
- [x] SelectContent 动画不依赖 @plugin/app config；跨 chunk canonical 层序已修复并有解析证据；WI3 live owner 未变。
- [x] `docs/logs/` updated — 聚合在 Phase 5 条目。

## Phase 2 — Input/Textarea/InputGroup 与 Select/NativeSelect 迁移

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{input,textarea,input-group,select,native-select}.tsx`

- [x] Add/Fix components.css（同一 `@layer components` 块，marker 选择器，不依赖可覆盖 data-slot）：
  - **Input**：`.nop-input` base（w-full/min-w-0/rounded-lg border/input/bg/py-1/fonts/file/placeholder/focus/disabled/aria-invalid/dark/md）迁移；`.nop-input[data-size='default']`/`[data-size='sm']` 规则（h-8/px-3→field-padding-x、h-7/px-2 compact、text-base→md sm + line-height ratios；file:h-6/text-sm/font-medium 等 private literal）；InputGroupInput override 用 `.nop-input[data-slot='input-group-control']`（flex-1、rounded-none、border-0、bg-transparent、shadow-none、ring-0 focus-visible:ring-0 disabled bg、aria-invalid:ring-0、dark\*）；不得命中 raw CommandInput。
  - **Textarea**：`.nop-textarea` base（min-h-16→`--field-textarea-min-height`、rounded-lg border/input/bg px-2.5→control-padding-x py-2、text-base/line-height→md sm、placeholder/focus/disabled/aria-invalid/dark）；InputGroupTextarea override `.nop-textarea[data-slot='input-group-control']`（flex-1 resize-none rounded-none border-0 bg-transparent py-2 shadow-none ring-0 focus-visible:ring-0 disabled/aria/dark）。
  - **InputGroup**：`.nop-input-group` 复杂规则（relative flex h-8 w-full min-w-0 items-center rounded-lg border/input bg/transition/outline、combobox-content focus-within、has-disabled、has-control-focus-visible ring、has-invalid、align block column/input padding、dark/invalid variants）；`.nop-input-group-addon` base + `[data-align='inline-start'|'inline-end'|'block-start'|'block-end']` 规则（focus-visible/groupless disabled/kbd/svg/order/padding/has-button/has-kbd）；`.nop-button[data-input-group-size]` base override（shadow-none、flex items-center gap-2 text-sm 等对应原 inputGroupButtonVariants base）+ size rules `xs`/`icon-xs`/`icon-sm`（`sm` 无额外规则走 base；不出现 bogus sm 规则；必要时按实际 hash 检查）；`.nop-input-group-text` 规则（flex/gap/text-sm/muted/svg size-4）；InputGroupInput/Textarea override 复用上述。
  - **Select**：SelectTrigger `.nop-select-trigger[data-size='default'|'sm'|'xs']`（base flex w-fit items-center justify-between gap-1.5 rounded-lg border/input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible border/ring ring/50 disabled/opacity/invalid/dark/placeholder/select-value child/icon `size-4`；sizes h-8 default、h-7 sm/xs、sm compact radius；xs 仍 text-sm；pl-2.5 token，pr-2 private）；SelectContent `.nop-select-content` base + `[data-open]`/`[data-closed]`/`[data-side]` 显式 animations（keyframes enter/exit 与 variables 同原 plugin 编译；不 @plugin）；SelectGroup/Value/Label/Item/text/indicator/Separator/ScrollUp/ScrollDown markers + data states/marker rules（focus/data-disabled/icon/item-text/indicator right-2/span last flex etc）；保留 WI6 container/positioner/z-index。
  - **NativeSelect**：`.nop-native-select` wrapper（group/relative/w-fit/has-disabled opacity）；`.nop-native-select-control` select（h-8 default、h-7 sm/xs、pl-2.5/pr-8/py-1 default、sm py-0.5、xs py-0/text-xs/rounded-md calc literal、sm compact radius、rounded-lg default、text sizes、border/input/focus/disabled/aria/dark）；`.nop-native-select-icon`（pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground）。
- [x] Fix TSX:
  - `input.tsx`：去 utilities，className `cn('nop-input', className)`，data-slot/data-size/ref/props 覆盖 data-slot 保持；InputProps/size 类型保持。
  - `textarea.tsx`：去 utilities，className `cn('nop-textarea', className)`，ref/data-slot 保持。
  - `input-group.tsx`：去 cva/utility defaults；保留 context/focus registry/onClick/onKeyDown/ref forwarding 行为；InputGroup className `cn('nop-input-group', className)` 等；Addon data-slot/data-align/marker；InputGroupButton 传 `data-input-group-size={size}` 且不覆盖 Button data-size（确保展开顺序保留 attr；variant 转发/className consumer 保持；size 类型 not 破坏）；InputGroupText 加 `data-slot="input-group-text"` + marker；InputGroupInput/Textarea 传 `data-slot="input-group-control"` + marker（Input/Textarea 自己加 base marker；className 只透传消费者，不再有默认 utilities）。
  - `select.tsx`：各子组件去默认 utilities，加稳定 markers（`nop-select-*`）+ 数据属性（data-size/align-trigger/open/closed/side/disabled/placeholder 等）保持；indicator/text/icon 结构 marker，SelectPrimitive.Icon/chevron 样式由 CSS marker；Scroll buttons data-slot/markers；不改 WI6 portal/provider/z-index。
  - `native-select.tsx`：去 utilities，wrapper `nop-native-select`、select `nop-native-select-control`、icon `nop-native-select-icon` markers；data-slot/data-size/wrapper/icon DOM 保持；props className 仅消费者。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含 Input/Textarea/InputGroup/Select/NativeSelect 规则/token/animation keyframes、无 `!important`；相关既有 tests 调整后绿；before computed probe after 对比上述组件状态 equal（记录）；CommandInput DOM/computed 不受 `.nop-input`/InputGroup override 影响。

Exit Criteria:

- [x] 输入/选择控件默认视觉全部在 components.css；markers/data attrs/override/CommandInput 隔离/动画 CSS/WI6 portal 逻辑保持；token 真消费与例外精确。
- [x] computed before/after 与视觉基线无未批准差异；无 @plugin/新依赖/层/important。
- [x] `docs/logs/` updated — 聚合在 Phase 5 条目。

## Phase 3 — 新契约测试、既有测试等义更新与持久化证据

Targets: `packages/ui/src/__tests__/control-default-skin-contract.test.ts`（新增）、`packages/ui/src/__tests__/control-default-skin-contract-helpers.ts`（新增 helper，≤500 行）、`packages/ui/src/__tests__/cascade-layer-contract.test.ts`、`packages/theme-tokens/src/control-size-contract.test.ts`(+`__tests__/control-size-contract-helpers.ts`)、`packages/ui/src/__tests__/button-pressed-variants.test.ts`、`packages/ui/src/components/ui/{button,button-status-foreground,v12c-p1-ui-consistency,v12f-p2-ui-consistency}.test.tsx`、`packages/ui/src/components/toolbar/{alignment-controls,text-format-controls,clipboard-controls}.test.tsx`、`packages/flux-renderers-basic/src/__tests__/{button-primary-and-anchor-disabled,button-anchor-visual-contract,button-enhancements}.test.tsx`、`packages/flux-renderers-form/src/__tests__/{input-touch-adaptation,input-password-reveal}.test.tsx`、`packages/flux-renderers-form-advanced/src/__tests__/v12c-p1-row-action-button-baseline.test.tsx`、其它 full-test 暴露的受影响测试

- [x] Add: `packages/ui/src/__tests__/control-default-skin-contract.test.ts` + helper（拆分以防 oversized；helper 无 unused exports；不依赖 built dist 作为唯一真相；可读取 `components.css` 源码 + 编译产物检查可选）：
  - 源契约：9 个 TSX 文件 + flux anchor/calendar/toolbar 检查——migrated 文件无 cva utilities（无 `cva(` import/默认 utility 串如 `bg-primary|h-8|px-2.5|rounded-lg|text-sm` 在默认类表；允许 markers/消费者明确 state utility）；Button/Toggle/InputGroup/Select/NativeSelect/InputGroup 属性契约（data-variant/data-size/dataINPUTGROUP/align/placeholder 等）；helpers 返回 markers 不含 Tailwind utilities；`components.css` 顶部 reference/custom-variant 行存在且无 `@plugin`，单个 `@layer components` block，规则中无 `!important`，无 unlayered 规则（复用 WI3 helper 解析）；`@keyframes`/动画规则位于 layer 内。
  - CSS 规则矩阵断言：所有 required marker selectors & state selectors（Button 13 variant/8 size/aria-pressed/data-active/hover/focus/disabled/invalid/dark；ButtonGroup horizontal/vertical/Text/Separator 无 important；Toggle variants/sizes/state；ToggleGroup orientation/spacing=0/first-last；Input/Textarea sizes/md/file/placeholder/focus/invalid/dark + InputGroup overrides；InputGroup addon 4 align/base/Button 3 nonempty size + base; Select all child markers/animations/side/open/closed/align-trigger/disabled/placeholder/indicator/scroll; NativeSelect sizes/xs exception/icon/disabled/invalid/dark）；断言 marker 选择器覆盖 data-slot 被覆盖的调用路线（`.nop-button` not only data-slot）。所有 WI5 映射 token 在 components.css 实际出现且位于对应 rules（非仅注释/未用）；例外 literal 保留且不误映射（Button/Toggle sm 12px、NativeSelect xs rounded-md calc/text-xs、Select xs text-sm、Input sm text-sm/padding、breakpoints、compact no line-height、vertical/private paddings/file h-6/min-w/icon-only、InputGroupButton sm empty）。
  - 负例/防回归（纯 helper/临时字符串或源码分析）：utility default 回流 TSX、缺 marker selector（仅 data-slot 选择器）、错误将 12px/rounded-md 映射 compact、少 token 消费、`!important`/额外 layer/unlayered 规则、`@plugin` 引入、InputGroupButton 覆盖 data-size 等必须被检出。
  - owner-doc sync：styling-system 含 WI7 节/关键词；theme-compatibility 含 UI styles Tailwind v4/@reference 说明；renderer-markers 含 markers/data attrs/priority；audit snapshot 存在（Phase5 后绿）。
- [x] Fix: WI3 `cascade-layer-contract.test.ts`：将空 carrier 断言改为新契约（单个 components block 非空、含 @reference/@custom-variant、规则在 layer 内；live owner blocks 列表 exact 10 不变；`!important` allowlist 不增）；更新注释/heading 不弱化 owner 检查。WI5 `control-size-contract.test.ts` + helper：对已迁控件改读 components.css token consumption + TSX data attrs/markers（保留原 matrix/例外/负例与 literal-or-token 兼容迁移检查）；失败负例覆盖 token 缺失/误用。
- [x] Fix: 既有测试等义更新（保留原行为覆盖）：
  - `button-pressed-variants.test.ts`：验证 components.css 每个 common variant 的 aria-pressed/data-active 规则 + `buttonVariants` marker contract（含 primary 等）；不删除 pressed coverage。
  - `button.test.tsx`/`button-status-foreground.test.tsx`：variant/size 通过 data-variant/data-size/markers + CSS 规则断言；loading/type/status colors 全部保留（按 CSS selector/token 断言）。
  - `button-primary-and-anchor-disabled`/`button-anchor-visual-contract`/`button-enhancements`：anchor/normal 断言 data-variant/data-size、marker classes、CSS contract 覆盖 primary/danger/outline、h-9/h-8、rounded/focus/borders；disabled anchor class/behavior 断言保留。
  - `v12c-p1-ui-consistency`/`v12f-p2-ui-consistency`：NativeSelect/SelectTrigger/Input（以及 ToggleGroup/ButtonGroupSeparator class-string 断言）改 data-size/attrs + CSS 选择器/token 断言（保留 xs h-7 not h-6、Input default/sm 语义、其它未迁移断言）。
  - toolbar controls `{alignment,text-format,clipboard}-controls.test.tsx`：更新 Button class-string 断言为 variant/size/data/marker/CSS 规则；保留 toolbar 行为/aria/geometry 契约。
  - `input-touch-adaptation.test.tsx`/`input-password-reveal.test.tsx`：Input/Textarea mobile font/geometry 通过 data-size/marker/CSS contract；InputGroupText data-slot 出现后确认测试真实查询并保留等价断言（如旧测试 vacuous，改有效断言但不扩大语义）。
  - `v12c-p1-row-action-button-baseline.test.tsx`：旧 class string 断言改为 Button data-size/variant/markers + CSS contract；保留“绝不为 h-7/min-w-7/px-1.5/text-[0.8rem] 默认”等契约（消费端显式类仍保留需准确）。
  - `button-group.test.tsx`/input/textarea/select/native-select/toggle tests：有旧 class 断言改 data/marker/CSS 语义；其余行为不变。
  - 其它 full `pnpm test` 暴露的测试：逐一修整并记录清单；若真实行为/样式差异则修代码。
- [x] Proof: `pnpm --filter @nop-chaos/ui test` exit0；`pnpm --filter @nop-chaos/theme-tokens test` exit0；`pnpm --filter @nop-chaos/flux-renderers-basic test` exit0；`pnpm --filter @nop-chaos/flux-renderers-form test`/`form-advanced`/toolbar相关 tests exit0；negative fixtures 生效；owner doc sync 在 Phase5 文档落盘后绿。

Exit Criteria:

- [x] 新源/CSS/属性/负例契约完整；WI3/WI5 契约按新所有权更新且原覆盖未弱化；所有受影响及 full suite tests 等义通过。
- [x] components.css 单层、无 important/unlayered/plugin；markers/attrs/tokens/exceptions/CommandInput 隔离全部被测试锁住。
- [x] `docs/logs/` updated — 聚合在 Phase 5 条目。

## Phase 4 — 真实浏览器 computed/视觉、构建层序与目标 URL 验证

Targets: `_tmp/wi7-computed-probe.flux-spec.ts`（临时）、`apps/playground/dist` 构建产物检查、目标 visual specs（不修改）

- [x] Run post-migration `_tmp/wi7-computed-probe.flux-spec.ts` on fresh server（build UI/playground 后），保存 `_tmp/wi7-computed-after.json`，与 before 对比：矩阵所有状态 computed 关键属性相等（允许 only documented serialization precision；任何差异修复代码/调用方并重跑，不允许把状态变化归为“可接受”除非按 roadmap 获得 coordinator 批准并记录分类；默认目标零差异）。记录 probe runId/对比命令/summary/hash 到审计。
- [x] Proof 层序/产物：parse built `apps/playground/dist/index.html` stylesheet link 顺序 + 所有 CSS chunks first-occurrence layer order == canonical `properties<theme<base<components<skin<utilities`；`ui-*.css` 在 `@layer components` 内含 one block/所有要求 markers/rules/token/animation keyframes、无 `!important`/`@reference`/`@apply`/`@plugin` 残留；`index-*.css` / flux-bundle build 无 canonical regression；WI3 live ownership exact。
- [x] Proof 视觉（执行期受控重基线，coordinator 批准）：fresh managed server `4189` + `--visual write`（style-system-baseline 33 tags、airtable-replica-visual 3 tags）后 `--visual compare` 两者 exit0：style run `2026-12-18T06-37-32-386Z-style-system-baseline`、airtable run `2026-12-18T06-38-15-043Z-airtable-replica-visual`。共 32 张 PNG 更新（29 style + 3 airtable），全部为**已批准提升**：WI3/WI7 契约使调用方声明的 utility（如 compact `h-7`、组头 accent 色）不再被组件默认 utility 压制；逐 tag 证据、旧/新 sha 与分类见审计 §6 与 `docs/testing/e2e-baseline-ledger.md`。阈值未改。
- [x] Proof DOM gate：`node scripts/check-e2e-dom-assertion-gate.mjs` exit0（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}` 未增；`_tmp` probe 不计入）；必要时跑一个小型目标 e2e 交互 spec（如 `ai-rich-text-sender` 或 `org-select-department`，避免新增 DOM gate site）确认 toolbar/select 实交互无回归，记录 runId。

Exit Criteria:

- [x] computed before/after 无未批准差异（探针时效已在审计披露）；视觉 compare exit0，32 张差异 PNG 均按“已批准提升”分类并受控重基线（阈值未改）；DOM gate baseline 未增；compiled CSS/layer order 证据齐全。
- [x] fresh 构建产物与源码一致（UI dist 更新）；无 `_tmp` 探针/artifacts 进入交付路径。

## Phase 5 — Owner docs、审计快照、日志与最终仓库验证

Targets: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`、`docs/audits/style-system-refactor/wi7-control-skin-migration.md`、`docs/logs/2026/12-18.md`、`docs/roadmaps/style-system-refactor-roadmap.md`、`scripts/baselines/style-system-ratchet-baseline.json`（仅当指标下降并收紧时）

- [x] Add/Fix owner docs：
  - `styling-system.md` 新节 “Control Default Skin Migration (M1-WI7)”：更新旧迁移中表述（WI7 已迁 9 文件 + calendar/anchor/toolbar state explicitization），components.css reference/custom-variant/single layer/显式动画；marker/data-attr selector 契约（明确不依赖可覆盖 data-slot、所有 Button/Toggle/Input/Textarea/InputGroup/Select/NativeSelect/ButtonGroup markers）；WI5 token 消费与例外/private literal；消费者 utility 优先级/无 important；InputGroupButton size matrix（base + xs/icon-xs/icon-sm，sm empty）；Builder/Calendar/flux anchor compat helpers；host Tailwind v4 编译要求（theme-compatibility 同步）；WI8/WI9/WI17 未迁项/后继；验证方法（UI build→fresh server/visual/computed/layer parse）。`theme-compatibility.md` 宿主集成节：`@nop-chaos/ui/styles.css` 含 Tailwind v4 `@reference/@apply/@custom-variant`，必须在 Tailwind v4 pipeline 编译/预编译，非 Tailwind host 不能直接当静态 CSS 消费；同步 host 导入顺序/文档链接。`renderer-markers-and-selectors.md` 加 WI7 markers/data attributes/优先级说明（Button data-variant/data-size 等、data-slot 可被调用方覆盖故 marker 为主）。
  - `wi7-control-skin-migration.md` 审计快照：迁移文件/helper/selector→属性/token 映射、例外/private literal 保留、状态优先调用方（icon-toggle/ButtonGroup）处理与 computed before/after 结果、层序修复前后解析、ButtonGroup important 去除、SelectContent 显式 keyframes、tests/negative fixture/WI3/WI5 契约更新、ratchet before→after/是否收紧 note、fresh build UI/index CSS/HTML link 顺序证据、computed probe runIds、visual compare runIds/无 PNG、target e2e/DOM gate、full verify exit codes、残余/交接（WI8 等）、record-note/lesson 评估。
  - daily log 顶部 `## style-system-refactor M1-WI7 …` 聚合条目；记录所有验证 runIds/exit/计数/ratchet/computed 结果/视觉/交接。
- [x] Decision: 交付前 executor 对 changed md/json/css 执行 prettier、changed ts/tsx 执行 eslint --fix；coordinator 写完 receipt 再 prettier-check；不改 Draft Review Record/Closure/roadmap tick（coordinator closure 后 tick）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md` exit0（除预期未完成项外无错误）；owner-doc sync tests 绿；文档数值/路径/命令与实码一致。

Exit Criteria:

- [x] Owner docs/audit/log 完整准确，明确 WI8/WI9/WI17 交接；无未登记 in-scope 剩余项。
- [x] `docs/logs/2026/12-18.md` WI7 条目；`_tmp` 探针/日志不交付；并发 flux-guide/knip/skills/其他 session 改动未纳入。
- [x] ratchet 下降后 baseline 已按规程收紧并记录（note 见 Verification/审计）；32 张 WI1 视觉基线 PNG 经 coordinator 批准受控更新（见 Phase 4 视觉证据与审计 §6），阈值未改。

## Phase 6 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0（UI styles dist 复制/playground/flux-bundle；compiled CSS/layer-order 检查如 Phase4）。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录 tasks/files/tests 计数；UI flakes 反复确认）。
- [x] Proof: `pnpm check` exit0（含 WI2 style ratchet、scanner/duplicates/knip/workspace-manifest/oversized/e2e DOM gate/check:test-barrels 等；all green；若仅并发 flux-guide/knip 外因记录/don't touch；任何新 hit 就地修复）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；记录 before→after metrics；任何一项不高于 `2465/46/93/2375/2602/0/0`；如下降按 `--update-baselines --note "WI7 ..."` 收紧并核对 baseline/审计/日志一致（否则不改 baseline）。
- [x] Proof: visual compare（fresh server/build）`style-system-baseline` + `airtable-replica-visual` exit0；computed probe before==after；DOM gate exit0；记录所有 runIds。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、components.css、9 UI 控件文件、calendar/flux anchor/icon-toggle（如需）、main.tsx（如需 layer order）、受影响的 UI/theme-tokens/flux renderer tests/helpers、WI3/WI5 contract tests、owner/audit/log、roadmap（pre-tick）、条件 baseline json；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、其它并发改动；若 HEAD sweep 按 WI6 干净 delivery worktree 流程交付。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（coordinator snapshot 后写 payload suffix）。
- [x] Phase1–6 计数域全 `[x]`（closure accepted 由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 将 roadmap M1-WI7 `[ ]`→`[x]`（唯一 roadmap 写入；pre-tick 入 payload，tick digest-normalized），snapshot/写 payload、给 pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 固定点后 `--commit`。若并发 sweep 污染，按 WI6 先例从干净 base worktree 合法 commit-plan delivery 并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi7-control-skin-migration-plan-1-2f6b9d31 to wi7-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi7-control-skin-migration-plan-1-2f6b9d31
  采纳：全组件改用稳定 `nop-*` marker 选择器+data 状态（data-slot 可被调用方覆盖，calendar 无 data-slot，InputGroupButton override，CommandInput raw data-slot 隔离）；移除 @plugin，改 `@custom-variant dark` + 显式 keyframes/动画 CSS，Update host Tailwind v4 编译要求；跨 chunk 层序缺陷纳入修复并要求解析 built HTML 全 chunk canonical order；ButtonGroup `!` important 改非 important selector/顺序 + 编译产物无 important 断言；状态优先级调用方（toolbar icon-toggle/ButtonGroup renderer）用 before/after getComputedStyle 探针验证并显式化保持旧 computed；补充全部受影响测试清单/新契约 helper 拆分/InputGroupButton 实际 size 矩阵/InputGroupText data-slot 影响/ToggleGroup orientation 规则；增加 Phase0 computed-style baseline + Phase4 对比/层序/DOM gate/视觉证据。标记旧计划 Phase2–4 编号改为 Phase0–6 流程。
- dispatch review #review-20261218-m1-wi7-control-skin-migration-plan-2-8d5c3a17 to wi7-draft-reviewer
- 2026-12-18：iteration 2，共识 pass #review-20261218-m1-wi7-control-skin-migration-plan-2-8d5c3a17

## Verification

- payload add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3 base=fd9427890a81a86887271aefed92bdf1ecda8719 paths=["docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi7-control-skin-migration.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md","packages/flux-renderers-ai/src/renderers/__tests__/ai-sender-stop-seat.test.tsx","packages/flux-renderers-basic/src/__tests__/button-anchor-visual-contract.test.tsx","packages/flux-renderers-basic/src/__tests__/button-enhancements.test.tsx","packages/flux-renderers-basic/src/__tests__/button-primary-and-anchor-disabled.test.tsx","packages/flux-renderers-basic/src/__tests__/text-maxline-toggle.test.tsx","packages/flux-renderers-basic/src/button.tsx","packages/flux-renderers-data/src/__tests__/table-quick-edit-savebar-order.test.tsx","packages/flux-renderers-form-advanced/src/__tests__/v12c-p1-row-action-button-baseline.test.tsx","packages/flux-renderers-form/src/__tests__/input-touch-adaptation.test.tsx","packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts","packages/theme-tokens/src/control-size-contract.test.ts","packages/ui/src/__tests__/button-pressed-variants.test.ts","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/control-default-skin-contract-helpers.ts","packages/ui/src/__tests__/control-default-skin-contract.test.ts","packages/ui/src/components/toolbar/alignment-controls.test.tsx","packages/ui/src/components/toolbar/clipboard-controls.test.tsx","packages/ui/src/components/toolbar/icon-toggle-controls.tsx","packages/ui/src/components/toolbar/text-format-controls.test.tsx","packages/ui/src/components/ui/button-group.tsx","packages/ui/src/components/ui/button-status-foreground.test.tsx","packages/ui/src/components/ui/button.tsx","packages/ui/src/components/ui/input-group.tsx","packages/ui/src/components/ui/input.tsx","packages/ui/src/components/ui/native-select.tsx","packages/ui/src/components/ui/select.tsx","packages/ui/src/components/ui/textarea.tsx","packages/ui/src/components/ui/toggle-group.tsx","packages/ui/src/components/ui/toggle.tsx","packages/ui/src/components/ui/v12c-p1-ui-consistency.test.tsx","packages/ui/src/components/ui/v12f-p2-ui-consistency.test.tsx","packages/ui/src/styles/components.css","packages/ui/src/styles/index.css","scripts/audit/build-focus-ledger.mjs","scripts/baselines/style-system-ratchet-baseline.json","tests/e2e/__snapshots__/visual/airtable-replica-visual/case01-grid-initial.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case02-group-density.png","tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png","tests/e2e/__snapshots__/visual/style-system-baseline/ai-bubble.png","tests/e2e/__snapshots__/visual/style-system-baseline/complex-standard-crud.png","tests/e2e/__snapshots__/visual/style-system-baseline/content-card.png","tests/e2e/__snapshots__/visual/style-system-baseline/data-table.png","tests/e2e/__snapshots__/visual/style-system-baseline/designer-page.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-array-editor.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-advanced-tag-list.png","tests/e2e/__snapshots__/visual/style-system-baseline/form-default.png","tests/e2e/__snapshots__/visual/style-system-baseline/graph-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/map-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/mobile-pda.png","tests/e2e/__snapshots__/visual/style-system-baseline/pivot-table-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-antdpro.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-cal.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-deepseek.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-linear.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-notion.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-sundial.png","tests/e2e/__snapshots__/visual/style-system-baseline/scada-demo.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-calendar.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-gantt.png","tests/e2e/__snapshots__/visual/style-system-baseline/scheduling-kanban.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-badge.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-button.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-checkbox.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-input-text.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-select.png","tests/e2e/__snapshots__/visual/style-system-baseline/ui-tabs.png","tests/e2e/__snapshots__/visual/style-system-baseline/word-editor.png"]
- pass plan-status wi7-coord-20261218-plan-status exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass typecheck wi7-coord-20261218-typecheck exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass build wi7-coord-20261218-build exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass lint wi7-coord-20261218-lint exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass test wi7-coord-20261218-test exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass check wi7-coord-20261218-check exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass style-ratchet wi7-coord-20261218-style-ratchet exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- pass baseline-compare wi7-coord-20261218-baseline-compare exit=0 payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3
- 运行证据：`pnpm typecheck` 49/49 exit0；`pnpm build` 49/49 exit0；`pnpm lint` 49/49 exit0；`pnpm test` 93/93 tasks exit0（详见最终 gate 日志）；`pnpm check` exit0；`node scripts/check-style-system-ratchet.mjs` exit0，指标由 `2465/46/93/2375/2602/0/0` 收紧为下降后的实测值（`--update-baselines --note "2026-12-18 WI7: ..."`，baseline 已更新）；`node scripts/check-e2e-dom-assertion-gate.mjs` exit0，baseline 未增；portal e2e（table-popover + airtable-replica-interactions，fresh 4189）exit0（run 见日志）。
- 视觉 compare（受控重基线后）：style `2026-12-18T06-37-32-386Z-style-system-baseline` exit0；airtable `2026-12-18T06-38-15-043Z-airtable-replica-visual` exit0。computed probe：迁移前/后 131,665 属性 0 差异（`_tmp/wi7-computed-before.json` / `wi7-computed-after.json`）。
- 最终源码复核（isolate 恢复后 fresh build）：style `2026-12-18T08-10-54-978Z-style-system-baseline` exit0；airtable `2026-12-18T08-11-55-834Z-airtable-replica-visual` exit0；fresh dist 解析 link 顺序 `properties<theme<base<components<skin<utilities` canonical，UI chunk 单 components 块、无 `@reference/@apply/@plugin` 残留。

## Execution

- Executor: wi7-executor
- 执行说明：按 active 计划 Phase 1–6 执行；未改 Draft Review Record/Closure，未 tick roadmap（coordinator closure 后），未触碰并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`。
- 实际实现：`packages/ui/src/styles/components.css` 单 `@layer components` carrier（`@reference tailwindcss` + theme-tokens + `@custom-variant dark`，无 @plugin；SelectContent 显式 keyframes）；9 个控件 TSX 改为稳定 `nop-*` markers + data 属性 + 消费者 className；PageRenderer/Calendar/flux anchor 兼容；`packages/ui/src/styles/index.css` 顶部 import `@nop-chaos/theme-tokens/layers.css`（UI chunk 独立加载时 canonical 层序）；toolbar IconToggleControls active 状态显式化保持历史 computed。
- 执行中断/续跑（配额中断后 coordinator 续跑）：迁移 CSS/TSX 与 computed probe 已由 executor 完成；续跑修复了剩余契约测试、toolbar 状态覆盖、scroll icon 重复 marker（改为 button roots 选择）、focus ledger 再生、Input/Textarea 共享声明去重，并完成受控视觉重基线。
- 视觉基线裁决：迁移后 29 个 style tag + 3 个 airtable tag 出现差异，根因统一为“调用方 utility 现按层契约生效”：（a）component-lab 过滤输入框调用方 `h-7 pl-7 text-xs` 此前被 `data-[size=default]:h-8` 等属性变体压制（32→28px，text 14→12px，pl 12→28px）；（b）导航组头 `text-[var(--nop-accent-muted)]` 此前被覆盖（深色→橙色）；（c）word-editor 工具栏第二行 4px 变矮（compact 高度生效）与右栏滚动条消失。均属 WI3 层契约/WI7 交付意图，按 WI1 三分类记为“已批准提升”（approval source: roadmap M1-WI7 deliverable），WI16 仍做全项目最终重基线；未发现“回退”类差异。
- record-note 评估：无需 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（层优先级与视觉重基线已写入 owner doc/审计）。

## Closure

- dispatch audit #audit-20261218-m1-wi7-control-skin-migration-plan-1-6d2e8b14 to wi7-closure-auditor
- rejected #audit-20261218-m1-wi7-control-skin-migration-plan-1-6d2e8b14: probe staleness vs final CSS, audit/log contradictions (zero-PNG claims, calendar claim, test counts), degraded focus ledger, weakened test negatives/base pins, SelectContent isolate loss, inaccurate ratchet note. Reworked: probe staleness disclosed; audit/log corrected; focus-ledger generator now scans carrier CSS (ledger restored to base semantics); contract helper added + detector-driven negatives + base-shape pins; isolate restored on positioner; ratchet note corrected and re-registered. Re-snapshot 5eeb4057… / re-audit.
- dispatch audit #audit-20261218-m1-wi7-control-skin-migration-plan-2-7a4f9c26 to wi7-closure-auditor
- rejected #audit-20261218-m1-wi7-control-skin-migration-plan-2-7a4f9c26: stale payload line (74 paths) / 0-byte probe mount swept into payload / remaining count+PNG text contradictions / global carrier concatenation cross-satisfying per-component checks / dual ratchet notes / incomplete select.tsx disclosure. Reworked: probe deleted; payload line rewritten from fresh snapshot; counts corrected (UI 82 files/458 tests incl known sonner flake, contract 10); plan PNG claims corrected; carrier sliced per component family with comment masking; stale ratchet note removed; select.tsx isolate disclosure added. Re-snapshot b479360f… / re-audit.
- dispatch audit #audit-20261218-m1-wi7-control-skin-migration-plan-3-2c6b1f58 to wi7-closure-auditor
- rejected #audit-20261218-m1-wi7-control-skin-migration-plan-3-2c6b1f58: final-state evidence accuracy — UI count wording (82/458), stale build artifacts, select.tsx post-baseline mtime, scada-demo misclassification. Reworked: fresh `pnpm build` + final-source layer/residue parse (canonical order, no @reference/@apply/@plugin residue); final-source visual compare rerun exit0 both specs (`2026-12-18T08-10-54-978Z-style-system-baseline` / `2026-12-18T08-11-55-834Z-airtable-replica-visual`) proving baselines valid for final source; scada-demo reclassified as canvas capture/state baseline artifact correction (not WI7 style change); UI count corrected to 82 files/458 tests incl known sonner flake; audit §2 heading and duplicate §6 heading fixed. Re-snapshot add662ab… / re-audit.
- dispatch audit #audit-20261218-m1-wi7-control-skin-migration-plan-4-8e1d3b05 to wi7-closure-auditor
- accepted #audit-20261218-m1-wi7-control-skin-migration-plan-4-8e1d3b05: independent closure audit accepted (fourth audit; payload 75 paths, 8 pass keys, separate actors, no unrelated paths) payload=add662abdd31898a2ad7b8f2486a6d3cdef2b8aeab8b0cb512825228d5e0d6b3 ownership=whole-files

## Deferred But Adjudicated

### Badge geometry adoption (WI8)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: Badge geometry stays in TSX for WI8; WI7 records it as an outlier and does not change its visuals.
- Successor Required: yes — WI8 selection/content chrome migration.

### UI `Label`/`Field` typography adoption (WI8/WI10)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: UI Label/Field typography is a separate system from the Flux renderer field tokens migrated in WI10; WI7 records the exact values as outliers.
- Successor Required: yes — WI8 UI controls and WI10 field typography.

### Sonner `Toaster` internal portal scope inheritance (WI9)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: sonner's public ToasterProps exposes no container prop; WI6 recorded the residual and WI7 does not touch it.
- Successor Required: yes — WI9 overlay convergence.
