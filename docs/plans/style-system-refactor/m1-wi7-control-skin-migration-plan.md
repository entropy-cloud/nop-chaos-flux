---
status: draft
mission: style-system-refactor
work-item: M1-WI7
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI7 输入与动作控件默认皮肤迁移

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI7；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5 P0/P1
> Related: WI3 层契约（`3e65f7721`）、WI4 token 单一来源（`25c5904b5`）、WI5 控件/字段语义 token（`ce829b5cb`）、WI6 Portal scope（`ea437335d`）

## Current Baseline

- WI3 固定：共享 UI 组件默认皮肤归 `@layer components`，canonical carrier `packages/ui/src/styles/components.css`（由 `packages/ui/src/styles/index.css` 在 `base.css` 后引入）；WI7–WI9 将 `cva()`/Tailwind class table 默认迁入该文件，使用组件自有 `data-slot`/`data-variant`/`data-size`/`data-state`/ARIA 挂点；不得写 `!important`/unlayered 新规则/新 cva utility 默认；节点级 utility 与消费者 `className` 仍优先（utilities 层）。当前 `components.css` 仍为空 carrier（仅 `@layer components { /* comment */ }`）。
- WI5 已冻结 token 与兼容矩阵（`docs/architecture/styling-system.md` §Control Size, Density And Field Typography Contract、`docs/audits/style-system-refactor/wi5-control-density-contract.md`）：`--control-height-xs/sm/md/lg`、`--control-padding-x(-compact)`、`--field-padding-x`、`--control-icon-size-{xs,sm,md}`、`--control-gap-{xs,md}`、`--control-font-size-{xs,sm,base,compact}`、`--control-line-height-{xs,sm,base}`、`--control-font-weight`、`--field-textarea-min-height`、`--control-border-width`、`--control-ring-width`、`--control-disabled-opacity`、`--control-radius`、`--control-radius-compact`。`packages/theme-tokens/src/control-size-contract.test.ts` 目前读取组件 TSX 的“字面 utility 或 `var(--token)`”，允许 WI7 迁移后改为 token 消费/属性契约。
- 当前 WI7 范围（9 个 UI 控件文件 + 2 个集成点）：
  - `button.tsx`：`cva` base + 13 个 variant（default/primary/outline/secondary/ghost/destructive/link/info/success/warning/danger/light/dark）+ size（default/xs/sm/lg/icon/icon-xs/icon-sm/icon-lg）+ `nop-haptic`；Button 当前未输出 `data-variant`/`data-size`；`buttonVariants` 被 `calendar.tsx`、`flux-renderers-basic/src/button.tsx`（href anchor 分支）复用；`flux-renderers-basic/src/button.tsx` anchor 分支只带 `data-slot="button"` + `className={cn(buttonVariants(...), ...)}`，disabled 追加 `pointer-events-none opacity-60`。
  - `button-group.tsx`：`buttonGroupVariants` orientation（horizontal/vertical）与 `ButtonGroupText`/`ButtonGroupSeparator` 默认 utility。
  - `input.tsx`（`data-size` default/sm、`nop-input`；InputGroupInput 覆盖 `data-slot="input-group-control"`）、`textarea.tsx`（`nop-textarea`；InputGroupTextarea 覆盖 `data-slot="input-group-control"`）、`input-group.tsx`（`InputGroup` 复杂 has/focus-within/dark utility、`inputGroupAddonVariants` 4 align、`inputGroupButtonVariants` 4 size、`InputGroupButton` 当前把 `data-size={size}` 作为 Button props 覆盖并靠 cva utility 叠加按钮尺寸、InputGroupText、InputGroupInput/Textarea 覆盖类）。
  - `select.tsx`：SelectGroup/Value/Trigger（data-size xs/sm/default、data-placeholder、_:data-slot=select-value、icon chevron）/Content（animation `animate-in/fade-in-0/zoom-in-95/slide-in-_`、ring、popover）/Label/Item（focus/data-disabled/indicator）/Separator/ScrollUp/ScrollDown 默认 utilities；`select.tsx` 已含 WI6 scope portal plumbing 不动。
  - `native-select.tsx`：wrapper/group/native-select/icon 默认 utilities；size xs/sm/default 差异（xs `text-xs`、`rounded-md` calc 例外；sm compact radius；icon `size-4`/right-2.5 等）。
  - `toggle.tsx`：`toggleVariants` variant default/outline + size default/sm/lg + hover/focus/aria-pressed/data-state=on/dark utility；Toggle 当前无 `data-variant`/`data-size` 属性。
  - `toggle-group.tsx`：ToggleGroup + ToggleGroupItem 有 `data-variant/data-size/data-spacing/data-orientation` 与大量 group 变体规则（spacing=0 圆角/边框/has-data icon padding、first/last），当前用 `toggleVariants` + utility；context 逻辑保持。
- 已验证的 CSS 编译机制（coordinator 只读/临时 probe，未保留改动）：`packages/ui/src/styles/components.css` 顶部需 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @plugin "tailwindcss-animate";` 后，`@layer components { selector { @apply ...; } }` 在 `pnpm --filter @nop-chaos/ui build && pnpm --filter @nop-chaos/flux-playground build` 中成功产出 `ui-*.css` 的 components 层规则（包括 data-size / focus-visible / dark / animate-in 等变体）；无 @reference 时 `@apply` 报 unknown utility。UI 样式经 `main.tsx` 的 `@nop-chaos/ui/styles.css` 单独输出为 `ui-*.css`（不是 index.css），验证须先 build UI 并在 fresh server 检查两份 CSS。
- 现有测试将因 ownership 迁移需同步改写（不得删除/弱化覆盖）：`packages/ui/src/__tests__/button-pressed-variants.test.ts`、`packages/ui/src/components/ui/button.test.tsx`、`packages/ui/src/components/ui/v12c-p1-ui-consistency.test.tsx`、`packages/ui/src/components/ui/v12f-p2-ui-consistency.test.tsx`、`packages/flux-renderers-basic/src/__tests__/button-primary-and-anchor-disabled.test.tsx`、`packages/flux-renderers-basic/src/__tests__/button-anchor-visual-contract.test.tsx`、`packages/ui/src/__tests__/cascade-layer-contract.test.ts`（当前断言 components.css 精确等于空 `@layer components { }`，迁移后须更新为非空规则 + reference 契约，live layer ownership 仍只允许一个 components block）；`packages/theme-tokens/src/control-size-contract.test.ts`+helper（当前读 TSX 字面/var，迁移后对已迁控件读取 components.css token 消费 + TSX data attrs/markers）；可能还有 `packages/flux-renderers-form-advanced/src/__tests__/v12c-p1-row-action-button-baseline.test.tsx`、`toolbar-spec-consistency.test.ts` 等（toolbar 测试的 h-7/min-w-7/px-1.5 是 renderer 作为调用方传给 Button 的显式 className，应保留/继续可通过）。其余失败测试由 full test 输出逐个按新契约修正，不以删除行为断言解决。
- 基线/护栏：WI2 ratchet 当前 `2465/46/93/2375/2602/0/0`；WI7 无页面 CSS/token 值/视觉意图变化，指标只允许持平或下降（若下降按 WI2 政策用 `--update-baselines --note` 收紧并记录，禁止任何一项增长）；WI1 视觉基线（`style-system-baseline` + `airtable-replica-visual`）须 exit 0 且不更新 PNG/阈值（发现任何视觉差必须先修正迁移等价性）。
- 共享工作树并发风险：HEAD 可能被其他 session 推进/产生 swept commit；严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/` 或其它并发改动。

## Goals

- 把 9 个控件文件的默认视觉 skin（base + variant + size + orientation/align/spacing/state/dark/ARIA 变体）从 TSX `cva()`/Tailwind class 字符串迁入 `packages/ui/src/styles/components.css` 的单个 `@layer components` 块；顶部加 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @plugin "tailwindcss-animate";`（或经证明等价的显式 CSS 声明；不得依赖 app tailwind.config 路径）。TSX 仅保留语义 marker class（`nop-haptic`/`nop-button`/`nop-input`/`nop-textarea`/`nop-toggle`/`nop-button-group` 等）、消费者 `className`、行为/状态逻辑与 `data-*` 属性；不再保留默认视觉 utility 字符串（动画/插件 utilities 也通过 @plugin+@apply 或等义 CSS 进 components.css）。
- 组件属性契约：Button 输出 `data-variant`/`data-size`（并保留 data-slot/loading/aria-busy/disabled）；Toggle 输出 `data-variant`/`data-size`；ToggleGroup/Item 保留已有 data-variant/data-size/data-spacing/data-orientation 并正确转发 context；ButtonGroup orientation；Input/Textarea/Select/NativeSelect size 属性；InputGroup addon data-align、InputGroupButton 使用显式 `data-input-group-size`（不覆盖 Button 的 `data-size` 语义）、InputGroupText 加稳定 `data-slot="input-group-text"`（或等价 marker，需文档/测试固定）。既有 data-slot 字符串（button/input/textarea/select-_/native-select_/toggle*/button-group*/input-group\*）保持稳定；InputGroupInput/Textarea 的 `data-slot="input-group-control"` 保留并继续被 Input/Textarea base skin 覆盖。
- WI5 token 真消费：在 components.css 的 applicable 规则中使用 `--control-*`/`--field-*`（高度/共享 padding/字段 padding/icon/gap/typography+unitless ratio/textarea min-height/radius/radius-compact/border-width/ring-width/disabled-opacity/weight）；保持全部兼容差异/例外原样（Button xs 10px compact 用 `--control-radius-compact`，Button sm/Toggle sm 12px `min(...,12px)` literal 例外，Toggle sm radius 12px，NativeSelect xs `rounded-md` calc literal、Select xs `text-sm`、Input sm `text-sm`、Input/Textarea mobile base→md sm、compact/remark line-height 继承、所有 vertical/end/icon-inline/min-width/icon-only/file padding 仍组件私有 literal）。不得把 compact 错用于 12px/rounded-md。
- 保留公共兼容导出：`buttonVariants`/`toggleVariants`/`buttonGroupVariants` 仍导出且可用（改为返回语义 marker class，不再返回 default utility 字符串；calendar 与 flux anchor 调用点改用 data attrs/markers 并保持既有外观）；`buttonVariants({variant:'primary'})` 等 variant 合规；不破坏 `data-slot`/DOM marker 结构契约（`nop-button`、`nop-haptic` 等保留，widget-markers-contract 保持通过）。
- 测试锁定新契约：新增 `packages/ui/src/__tests__/control-default-skin-contract.test.ts`（源/CSS 契约：9 文件默认 utilities 已迁出/无 cva utility 默认、components.css 单 layer block 含必要选择器/状态/dark/ARIA/animation、无 `!important`/unlayered、所有 WI5 mapped token 实际使用且例外精确、公共 helper 标记/属性和组件汇聚 data attrs）；更新 WI3/WI5 契约测试与所有受影响的既有测试为语义等价断言（属性/marker/CSS 规则文本或真实浏览器/视觉），不删减行为覆盖。
- Owner doc `docs/architecture/styling-system.md` 更新（WI7 完成状态/迁移矩阵/CSS carrier 规则/属性契约/交接 WI8/WI17）；审计快照 `docs/audits/style-system-refactor/wi7-control-skin-migration.md`（迁移文件/selector/token 对照、测试清单、视觉 compare/runIds、ratchet before/after、残余与 handoff）；daily log 顶部 WI7 条目；roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload 由 commit-plan 规范化）。
- 验证：full `pnpm typecheck/build/lint/test/check` exit0；targeted UI/flux renderer/theme-tokens tests；fresh build 后 `node scripts/check-e2e-dom-assertion-gate.mjs` exit0（DOM gate baseline 不增）；WI2 ratchet exit0 且无增长（如有下降按规程收紧并记录）；`style-system-baseline` + `airtable-replica-visual` visual compare exit0 且 PNG/阈值零改动（fresh server；必要时先 build UI；`4175`/`4176` 可能 stale，需 fresh managed server/base-url 并记录）。

## Non-Goals

- 不迁移 `Checkbox`/`RadioGroup`/`Switch`/`Tabs`/`Badge`/`Card`/`Menu`/`Command`/`Dialog`/`Sheet`/`Drawer`/`AlertDialog`/`Popover`/`Tooltip` 等 WI8/WI9 范围；不迁移 `Calendar` 自身 chrome（只适配 buttonVariants 输出/aria），不迁移 `InputOTP`、`Slider`、`Combobox`、`Pagination` 等其它 UI 控件；`InputGroup` 属输入族纳入本 WI。
- 不改任何 token 值/颜色格式/`@theme` 映射/preset merge/theme scope/portal plumbing；不改 WI3 layers.css、WI2 baseline 指标（除非下降按规程收紧）、WI1 PNG/阈值；不改 renderer 默认 skin/页面 CSS/host skin；不新增 React 控件/schema 字段。
- 不删除 `buttonVariants`/`toggleVariants`/`buttonGroupVariants` 导出；不改变消费者显式 `className` utility 优先级（utilities 层始终高于 components 层）；不把 renderer 调用方显式类（如 toolbar 的 `h-7 min-w-7 px-1.5`）当作默认 skin 迁移或删除。
- 不新增依赖/lockfile（`@reference` 使用已有 root `tailwindcss`/`tailwindcss-animate` 与 workspace theme-tokens；若 `check:workspace-manifest-deps` 强制声明且无法避免，记录并仅做最小 manifest/lock 变更——优先不改）；不改第三方/Base UI；不引入 `!important`/unlayered 默认 CSS。

## Task Route

- Type: `architecture change`（UI 默认皮肤承载迁移 + token 采用 + 测试契约更新 + owner docs；视觉意图等价）
- Owner Docs: `docs/architecture/styling-system.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi7-control-skin-migration.md`
- Related: `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`、`wi5-control-density-contract.md`、`docs/architecture/renderer-markers-and-selectors.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享工作树：仅显式交付路径；不触碰/不纳入并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、其它 session 源码；若 HEAD 被并发提交推进，记录并使用干净 delivery flow（必要时按 WI6 先例从 base 建临时交付 worktree，避免 sweep 破坏 receipt）。
- 视觉验证：fresh managed dev server（不要信任可能 stale 的 4175/4176；如用 `--base-url` 记录）；先 `pnpm --filter @nop-chaos/ui build` + playground build 使 `ui-*.css` 更新；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`；不改 PNG/阈值。
- 交付前格式化：changed md/json/css 用 `pnpm exec prettier --write`，changed ts/tsx 用 `pnpm exec eslint --fix`；coordinator 写完 receipt 后再 prettier-check；不绕过 hook。
- 离线、不新增依赖/不改 lockfile；若 `components.css` 的 `@reference "tailwindcss"`/`@plugin "tailwindcss-animate"` 在完整 build 或 check 中报 manifest 约束，优先使用等价显式 CSS/既有配置解决，避免依赖新增。
- 既有 dev 工具：UI package build 会复制 `src/styles/**` 到 `dist/styles/**`；CSS 改动必须在该 build 后验证；tests/e2e DOM gate baseline 不得增加。

## Phase 1 — CSS carrier 与动作控件 Button/ButtonGroup/Toggle 迁移

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{button,button-group,toggle,toggle-group,calendar}.tsx`、`packages/flux-renderers-basic/src/button.tsx`

- [ ] Add/Fix: `packages/ui/src/styles/components.css`：
  - 顶部 `@reference "tailwindcss";`、`@reference "../../../theme-tokens/src/styles.css";`、`@plugin "tailwindcss-animate";`；仅一个既有 `@layer components { ... }` 块（不新增 layer 语句/其它 layer；不写 `!important`/unlayered）。
  - **Button**：从 `button.tsx` 迁移 base（`inline-flex shrink-0 … rounded-lg border border-transparent bg-clip-padding … transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4` 等）→ `[data-slot='button'], .nop-button` base 规则；13 个 variant 规则（`[data-slot='button'][data-variant='…'], .nop-button-variant-…`；包含 hover/aria-expanded/aria-pressed/data-active/dark/focus-visible 全部原分支与颜色/opacity）；8 个 size 规则（default/xs/sm/lg/icon/icon-xs/icon-sm/icon-lg；含 `has-data-[icon=inline-end]`/`inline-start`、`in-data-[slot=button-group]` 例外、icon-only `size-6/7/8/9`）；保持 Button xs compact `--control-radius-compact`、Button sm `min(...,12px)` literal、Toggle sm 12px literal；base/variant/size 采用 WI5 token（height/padding/font/line-height/weight/icon/gap/radius/border-width/ring-width/disabled opacity）；确保 @apply 优先级/状态选择器与旧 utilities 等价（base < variant/size；hover/focus/aria/dark/disabled 正确覆盖）。`@apply` 不可识别时用等价显式声明，最终编译 CSS 必须含预期声明。
  - **ButtonGroup**：迁移 base + orientation 规则到 `[data-slot='button-group']`/`[data-orientation='horizontal'|'vertical']`（含 `*:focus-visible:relative/z-10`、嵌套 group gap、select-trigger/input child 规则、first/last 圆角/边框负值限制规则）；`ButtonGroupText` 用 `[data-slot='button-group-text']`（含 `[&_svg]` 规则）；`ButtonGroupSeparator` 用 `[data-slot='button-group-separator']`（orientation 规则）。不得修改 group DOM 语义/role。
  - **Toggle / ToggleGroup**：迁移 toggle base（含 hover/focus-visible/aria-pressed/data-state=on/dark/aria-invalid/disabled/icon size）、variant default/outline、size default/sm/lg（sm compact typography/no line-height、sm radius 12px literal）到 `[data-slot='toggle']` + `[data-variant]`/`[data-size]` 及兼容 `.nop-toggle*` marker（如保留 helper）；迁移 ToggleGroup 与 ToggleGroupItem 全部默认/context/group-data 规则到 `[data-slot='toggle-group']` / `[data-slot='toggle-group-item'][data-variant][data-size][data-spacing][data-orientation]` 及 group variants（spacing=0 padding/radius/border、first/last、focus z-10 等）；保持 spacing CSS var `--gap` 机制与 orientation 属性。
- [ ] Fix TSX:
  - `button.tsx`：移除 `cva`/`VariantProps` 依赖与 utility 默认字符串；定义/导出 variant/size 联合类型及兼容 `buttonVariants`（返回 `nop-haptic nop-button nop-button-variant-<variant> nop-button-size-<size>` 语义 marker，不返回 utility 默认；保留 `buttonVariants({variant,size})` 调用形态与 primary 等 13 variant）。Button 渲染 `data-slot="button" data-variant={variant} data-size={size}`、`data-loading`/`aria-busy`/`disabled`/type 保持，className `cn(buttonVariants({ variant, size }), className)`（或等价 markers；事件/插槽/loading Spinner 不变）。
  - `button-group.tsx`：移除 `cva` utility 默认；保留 `buttonGroupVariants` 导出为语义 marker helper（orientation 合法，不再返回 utility 默认）；ButtonGroup 输出 role=group/data-slot/data-orientation+`nop-button-group` marker；ButtonGroupText/Separator 保留 data-slot 与 marker/消费者类，不残留默认 utility 字符串。
  - `toggle.tsx`：移除 cva utility 默认；保留 `toggleVariants` 导出为语义 marker helper；Toggle 增加 `data-variant={variant}`/`data-size={size}`，className marker+消费者；`toggle-group.tsx` 移除 toggleVariants/toggle-group utility 字符串，保留 context sizing/spacing/orientation 数据属性并只输出 marker/消费者 className（ToggleGroupItem 输出 `data-variant`/`data-size`/`data-spacing` 与 marker）。
  - `calendar.tsx`：适配 `buttonVariants` marker 返回（移入 `className` 的 marker 能由 components.css 规则命中；保持 `buttonVariant` prop 行为；不改日历布局/尺寸/类调用点其它 utility）。
  - `packages/flux-renderers-basic/src/button.tsx` anchor 分支：移除 `buttonVariants` utility 假设；`<a data-slot="button" data-variant={variant} data-size={size}>` + `className={cn(buttonVariants({variant,size}), commonProps.className, effectiveDisabled && 'pointer-events-none opacity-60')}`（markers + data attrs 让 components CSS 命中；保留 disabled/rel/target/click 行为与显式 disabled utility）。`Button` 非 anchor 分支传 variant/size 属性不变。
- [ ] Proof: `pnpm --filter @nop-chaos/ui build` + `pnpm --filter @nop-chaos/flux-playground build` exit0；检查编译产物 `apps/playground/dist/assets/ui-*.css` 含 `@layer components` Button/ButtonGroup/Toggle/ToggleGroup 规则（DOM `[data-slot=button]`、variant/size、focus/disabled/dark、toggle-group spacing 等），无 `@reference`/`@apply` 残留在输出；UI 针对性组件 tests（button/button-group/toggle-group/calendar 相关）按新属性契约调整后绿；typecheck UI/flux-renderers-basic exit0。

Exit Criteria:

- [ ] Button/ButtonGroup/Toggle/ToggleGroup 默认视觉全部在 components.css carrier；TSX 无默认 utility/cva 皮肤；data attrs/markers/兼容 helpers 与 calendar/flux anchor 完整接入。
- [ ] 所有 WI5 mapped token 在该范围内真实消费，例外保持；无 `!important`/新层/新依赖。
- [ ] `docs/logs/` updated — 聚合在 Phase 4 条目。

## Phase 2 — 输入控件 Input/Textarea/InputGroup 与 Select/NativeSelect 迁移

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{input,textarea,input-group,select,native-select}.tsx`

- [ ] Add/Fix components.css rules（继续同一 `@layer components` 块，不新增 layer）：
  - **Input**：base `[data-slot='input'], [data-slot='input-group-control'][data-slot='input-group-control']` 或 `.nop-input` 规则迁移 `w-full min-w-0 rounded-lg border border-input bg-transparent py-1 … file:* placeholder:text-muted-foreground focus-visible:* disabled:* aria-invalid:* dark:* md:text-sm`；size default/sm 规则 `data-[size=default]:h-8 …`/`data-[size=sm]:h-7 …`（使用 control height/field padding/compact padding/font tokens；mobile base→md sm 保持 base 字体/行高比例与 md 0.875 比例；`file:h-6`、file text-sm/font-medium 等 component-private 保持 literal）；保持 InputGroupInput 的 `data-slot="input-group-control"` override 规则（在原 Input 组件 utility 中有 `rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent` + InputGroupInput 的 `flex-1 …`）迁移到相应选择器且优先级能覆盖 Input base（组件层内按 source/selector 特异性安排，或 class marker 组合）。
  - **Textarea**：base `min-h-16 … rounded-lg border border-input bg-transparent px-2.5 py-2 text-base … md:text-sm` 等迁移到 `[data-slot='textarea'], .nop-textarea`（InputGroupTextarea 通过 marker/`[data-slot='input-group-control']` 复用 + 其 `flex-1 resize-none rounded-none border-0 bg-transparent py-2 shadow-none ring-0 …` override 规则）；使用 `--field-textarea-min-height`、`--control-padding-x`、`--control-font-size-{base,sm}`/line-height、border/ring/disabled tokens；vertical/private 保持 literal。
  - **InputGroup**：`InputGroup` base 全量复杂 has/focus-within/in-data combobox/dark/disabled/invalid/align block/input padding 规则迁移到 `[data-slot='input-group']`（保留 `group/input-group` marker 行为）；InputGroupAddon base + 4 align 规则迁移到 `[data-slot='input-group-addon']` + `[data-align='inline-start'|'inline-end'|'block-start'|'block-end']`（含 focus-visible/group-disabled/kbd/svg、order/padding/has-button has-kbd 负 margin 等）；InputGroupButton 的 `inputGroupButtonVariants` base + 4 size 规则迁移到 Button 专用 attribute（如 `[data-slot='button'][data-input-group-size='xs'|'sm'|'icon-xs'|'icon-sm']`；确保 Button base/variant/ghost 与 override 顺序/优先级保持原视觉、`shadow-none` 等）；InputGroupText 用 `[data-slot='input-group-text']`/marker（加 data-slot）；InputGroupInput/Textarea override 规则同 Input/Textarea。垂直/负 margin/组件私有字面值保持原样。
  - **Select**：SelectTrigger（data-slot/data-size/default/sm/xs、placeholder、`*:data-[slot=select-value]`、chevron icon size-4、border/ring/disabled/aria-invalid/dark/hover）迁移到 `[data-slot='select-trigger']` + size 规则；使用 h/px/radius tokens 与 10px compact / 12px default exceptions、text-sm tokens、icon token；SelectContent（data-slot=select-content、data-align-trigger、animation `animate-in/fade-in-0/zoom-in-95/slide-*`、popover/ring/shadow/duration/overflow/origin/w/h`等）迁移；SelectLabel/SelectItem（含 focus/data-disabled/indicator/item text/children svg/span rules）/SelectSeparator/ScrollUp/ScrollDown footer icon 等所有默认 utilities 迁移对应 data-slot selectors；SelectGroup/Value utility 字符串也迁入（select-group/select-value data-slot 已存在；必要 marker 保留）。保持 WI6 portal`container` 逻辑与 positioner/z-index 不动。
  - **NativeSelect**：wrapper（group/native-select/relative/w-fit/has-disabled opacity）、select（h/pl/pr/py/text/rounded/border/input/focus/disabled/aria-invalid/dark/size xs/sm/default rules、sm compact radius、xs rounded-md calc literal + text-xs + py-0、icon chevron absolute top-1/2/right-2.5/size-4/translate/text-muted-foreground）迁移到 `[data-slot='native-select-wrapper']`/`[data-slot='native-select']`/`[data-slot='native-select-icon']` + data-size selectors；使用 tokens height/icon/font/label etc；保持 `data-size` page contract。
- [ ] Fix TSX:
  - `input.tsx`：去 utility 默认，className `cn('nop-input', className)`；`data-slot="input"` 与 `data-size={size}` 保持（props 覆盖 data-slot 供 InputGroup 使用仍生效）；InputProps/`size` 类型不变。
  - `textarea.tsx`：去 utility 默认；className `cn('nop-textarea', className)`；ref/data-slot 保持。
  - `input-group.tsx`：去 cva/utility defaults（保留 focus registry/context/onClick/onKeyDown 行为与 refs）；InputGroup base marker；Addon data-slot/data-align/marker；InputGroupButton 传 `data-input-group-size={size}`（不再把 size 当 data-size 覆盖 Button 属性；保留 variant 转发与 className 消费者，让 CSS override）；InputGroupText 加 `data-slot="input-group-text"` + marker；InputGroupInput/Textarea 保留 `data-slot="input-group-control"` + marker（由 CSS 复用 base/override，className 仅消费者）。type API 不变。
  - `select.tsx`：各子组件去除默认 utility 字符串，输出 marker/`data-slot`（已有）和消费者 className；`size`/`data-size`、placeholder、portal container、animation state data attrs 保持由 CSS 命中；SelectItem indicator 结构/icon/class 迁移到 marker/data-slot selector；SelectScroll\* data-slot 保持；不改变 Portal provider behavior。
  - `native-select.tsx`：去 utility 默认，保留 data-slot/data-size/wrapper/icon 结构、marker classes/消费者 className；icon 字段 data-slot 保持。
- [ ] Proof: UI build + playground build exit0；编译产物 `ui-*.css` 含 Input/Textarea/InputGroup/Select/NativeSelect 规则与 tokens；相关已有 tests（input/textarea/select/native-select/input-group-addon-focus/按钮等）按新属性/CSS 契约调整后绿；`pnpm --filter @nop-chaos/ui typecheck` exit0。

Exit Criteria:

- [ ] Input/Textarea/InputGroup/Select/NativeSelect 默认视觉全部在 components.css；TSX 仅 marker/属性/消费者类；WI6 portal 逻辑与既有 DOM 结构保持。
- [ ] token 消费与所有 WI5 例外/垂直私有 padding/file h-6/size tiers 一致；无新依赖/层/`!important`。
- [ ] `docs/logs/` updated — 聚合在 Phase 4 条目。

## Phase 3 — 新契约测试、既有测试适配与护栏

Targets: `packages/ui/src/__tests__/control-default-skin-contract.test.ts`（新增）、`packages/ui/src/__tests__/button-pressed-variants.test.ts`、`packages/ui/src/__tests__/cascade-layer-contract.test.ts`、`packages/ui/src/components/ui/{button,button-group,input,textarea,select,native-select,toggle,toggle-group}.test.tsx`（受影响处）、`packages/ui/src/components/ui/{v12c-p1-ui-consistency,v12f-p2-ui-consistency}.test.tsx`、`packages/flux-renderers-basic/src/__tests__/{button-primary-and-anchor-disabled,button-anchor-visual-contract}.test.tsx`、`packages/theme-tokens/src/control-size-contract.test.ts`(+helper)、其它 full-test 暴露的受影响测试（逐一记录）

- [ ] Add: `packages/ui/src/__tests__/control-default-skin-contract.test.ts`：
  - 源契约：读取 9 个 TSX 文件 + `components.css`：断言 migrated TSX 无默认 utility 字符串/cva utility 返回（允许 markers、消费者 className 与行为类）；断言 Button/Toggle/Input/Select/NativeSelect/InputGroup 必要 data 属性仍被渲染；组件 support helpers（buttonVariants/toggleVariants/buttonGroupVariants）返回 markers 不含 `bg-|h-8|rounded-lg|px-` 等 utility default；`@reference` 两行 + `@plugin tailwindcss-animate` 存在且仅一个 `@layer components` 块；无 `!important`/无 unlayered rule（复用 WI3 helper 或自解析）。
  - CSS 规则覆盖矩阵：断言 components.css 含每个控件 family selector 与 base/variant/size/state/dark/ARIA 关键规则（Button 13 variants × size、Toggle variants/sizes、ButtonGroup orientations、Input/Textarea/InputGroup/Select/NativeSelect/ToggleGroup data attributes/state/placeholder/focus/invalid/dark/animation/indicator/icon 等）；所有 WI5 mapped token 名在 components.css 中实际使用（读取规则体出现 `var(--control-...)`/`var(--field-...)`），且例外 literal 仍存在（Button xs compact vs sm 12px、Toggle sm 12px、NativeSelect xs calc/rounded-md、Select xs text-sm、Input/Textarea md 断点、compact no line-height、vertical/private paddings/file h-6/min-w/icon-only）。
  - 负例：临时/纯 helper 验证 utility 默认回流 TSX、缺组件 selector、错误把 12px/rounded-md 映射到 compact token、缺 token 消费、`!important`/额外 layer/新 unlayered 规则会被检出。
  - owner-doc sync：styling-system 含 WI7 节/关键关键词；audit 文件存在（Phase 4 文档落盘后绿）。
- [ ] Fix: WI3 contract test `packages/ui/src/__tests__/cascade-layer-contract.test.ts` 的“empty carrier”断言改为 WI7 后契约（存在且仅一个 `@layer components` block + @reference/@plugin 与规则；live layer ownership 列表仍 exact 10 blocks）；不削弱其它 owner/important 断言。WI5 `control-size-contract.test.ts` helper 调整：对已迁控件从 TSX 字面/var 改为读取 components.css 对应 selector 的 token 消费 + TSX attributes/markers，保持原矩阵/例外断言；旧 literal-or-token 契约不可简单删除；新增负例。
- [ ] Fix: 更新上述列出的既有测试为语义等价断言：
  - `button-pressed-variants.test.ts`：改断言 components.css 对 default/primary/outline/secondary/ghost 等 variant 含 `aria-pressed`/`data-active` 规则且颜色与 hover 一致（或通过 HTML+CSS 真实 computed? happy-dom 不加载；源契约规则断言可）+ `buttonVariants` marker contract；保留原 pressed-state 覆盖全部 variants，不删除。
  - `button.test.tsx`: 断言 variant/size 走 `data-variant`/`data-size` 和 marker/class 不透传默认 utility；loading/type 不变。
  - `button-primary-and-anchor-disabled` / `button-anchor-visual-contract`: 断言 data-variant/size、marker class、disabled anchor `pointer-events-none`/aria-disabled 等；CSS contract 覆盖 primary/danger/outline/h-9/h-8 规则（不要只断言 marker 字符串）；anchor 保留全部行为断言。
  - `v12c-p1-ui-consistency` / `v12f-p2-ui-consistency`：NativeSelect/SelectTrigger/Input 的 size 断言改为 data-size + CSS 选择器/token 断言（保留 xs h-7 / not h-6、Input default/sm 语义）；Badge/Command/其它未迁移断言不动。
  - `input.test.tsx`/`textarea.test.tsx`/`select.test.tsx`/`native-select.test.tsx`/`button-group.test.tsx` 等 sanity tests：保留角色/数据属性/交互断言；若断言旧 class 字符串改 data/CSS 语义；各类 class helper tests（calendar/toolbar 等）按需调整。
  - 其它 full `pnpm test` 暴露的测试：若因迁移预期变化更新为等义断言并记录清单；若暴露真实视觉/行为 bug 则修代码而非改断言。
- [ ] Proof: `pnpm --filter @nop-chaos/ui test` exit0；`pnpm --filter @nop-chaos/theme-tokens test` exit0；`pnpm --filter @nop-chaos/flux-renderers-basic test` exit0；`pnpm test` full exit0（记录计数）；新契约负例有效。

Exit Criteria:

- [ ] 新源/CSS 契约测试 + 负例完整；WI3/WI5 契约更新且不弱化原覆盖；所有受影响测试以语义等价方式通过，full unit suite green。
- [ ] 组件 CSS 单层 `@layer components`、无 `!important`/unlayered；token 消费/兼容例外精确；无 utility 默认回流 TSX。
- [ ] `docs/logs/` updated — 聚合在 Phase 4 条目。

## Phase 4 — Owner docs、审计快照、日志与交付验证

Targets: `docs/architecture/styling-system.md`、`docs/audits/style-system-refactor/wi7-control-skin-migration.md`、`docs/logs/2026/12-18.md`、`docs/roadmaps/style-system-refactor-roadmap.md`、`scripts/baselines/style-system-ratchet-baseline.json`（仅当 ratchet 下降并按规程收紧时）

- [ ] Add: `docs/architecture/styling-system.md` 新节 “Control Default Skin Migration (M1-WI7)”：更新旧“Until migration existing TSX class tables remain historical source”表述为 WI7 已迁范围；列 9 文件 + calendar/flux anchor；components.css reference/@plugin/单 components 层；Selector/attribute 契约（data-slot/data-variant/data-size/data-spacing/data-orientation/data-align/data-input-group-size/state/aria；markers/兼容 helpers）；WI5 token 消费与例外矩阵；消费者 utility 优先级、无 `!important`；WI8/WI9/WI17 未迁项/后继；验证方法（build UI 复制 dist、fresh server visual）；链接审计快照。
- [ ] Add: `docs/audits/style-system-refactor/wi7-control-skin-migration.md`：迁移前后文件/class table→CSS selector 映射、9 文件属性/标记契约、token 使用表、例外/私有值保留清单；测试清单/新增契约/负例；ratchet before→after 与是否收紧/note；fresh build 产物 `ui-*.css`/`index-*.css` 检查；visual compare runIds/exit/无 PNG/threshold 改动；full verification exit codes/runIds；残余/交接（WI8 其他 UI chrome、WI9 浮层、WI10 field CSS、WI17 收口、InputGroup/兼容 helper 说明）。
- [ ] Add: `docs/logs/2026/12-18.md` 顶部 `## style-system-refactor M1-WI7 …` 聚合条目（当前 date title 之后）：迁移摘要、测试/验证/视觉 exit、ratchet note、record-note/lesson 评估。
- [ ] Decision: 交付前 executor 对 changed md/json/css 执行 prettier、changed ts/tsx eslint --fix；coordinator 写完 receipt 后再 prettier-check；不绕过 hook；不要修改 Draft Review Record/Closure/roadmap tick（coordinator closure 后 tick）。
- [ ] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md` exit0（除预期未完成项外无错误）；文档内容与实码/tests/产物一致；owner-doc sync 绿。

Exit Criteria:

- [ ] styling-system/audit/log 与实码一致，明确 WI8/WI17 交接和兼容 helpers；无未登记的残余迁移工作。
- [ ] ratchet 无增长，若下降 baseline 已按规程收紧并在 audit/log 记录；WI1 视觉基线无变化。
- [ ] 并发 flux-guide/knip/skills/其它 session 改动未纳入 payload。

## Phase 5 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi7-control-skin-migration-plan.md`、本次交付文件集

- [ ] Proof: `pnpm typecheck` exit0。
- [ ] Proof: `pnpm build` exit0（含 UI styles dist 复制、flux-bundle/preset；检查 `apps/playground/dist/assets/ui-*.css` 与 `index-*.css` 中 components 规则存在且无 `@reference/@apply` 残留，关键 token 声明存在）。
- [ ] Proof: `pnpm lint` exit0。
- [ ] Proof: `pnpm test` exit0（full；记录 tasks/files/tests 计数；无既有 flake 未确认）。
- [ ] Proof: `pnpm check` exit0（含 WI2 style ratchet、scanner/duplicates/knip/workspace-manifest/e2e DOM gate/oversized/test-barrels 等；无新增 hit；若仅并发 flux-guide/knip 外因导致非零，记录真实 exit/原因且不触碰并发文件）。
- [ ] Proof: `node scripts/check-style-system-ratchet.mjs`（+ `--json`）exit0；记录 before→after 指标；任何指标不得高于 `2465/46/93/2375/2602/0/0`；若下降按 `--update-baselines --note "WI7 ..."` 收紧并核对 baseline/审计/日志一致（否则不改 baseline）。
- [ ] Proof: `node scripts/check-e2e-dom-assertion-gate.mjs` exit0（baseline 未增）；真实浏览器验证：fresh managed dev server（记录 base-url；避免 stale 4175/4176）+ 先 build UI/playground，`node packages/flux-test-server/dist/cli.js run --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --timeout 180000 --visual compare` exit0；`...airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` exit0；记录 runIds，无 PNG/阈值改动；如失败先修迁移等价性，不得直接改基线。
- [ ] Proof: `git status --short`/`git diff --name-only` 核对交付路径：本计划、components.css、9 UI 控件文件、calendar/flux anchor、UI/theme-tokens/flux-renderers-basic 受影响 tests+helper、WI3/WI5 契约 tests、owner/audit/log、roadmap（pre-tick，commit-plan 规范化）、条件 baseline json；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/` 等并发/临时产物。

Exit Criteria:

- [ ] frontmatter `verify` 每个 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator snapshot 后写入）。
- [ ] Phase 1–5 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [ ] 无未登记 in-scope 剩余项；deferred 写清分类/阻塞理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI7 `[ ]` 改 `[x]`（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），执行 `node tools/commit-plan.mjs --snapshot ...`、写入 payload 行、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 固定点后 `--commit`。共享 worktree 若被并发 sweep 污染，按 WI6 先例在干净 base worktree 完成合法 delivery commit 并合并回主分支/保留并发历史，不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi7-control-skin-migration-plan-1-2f6b9d31 to wi7-draft-reviewer

## Verification

## Closure

## Deferred But Adjudicated
