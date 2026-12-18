---
status: active
mission: style-system-refactor
work-item: M1-WI9
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI9 弹层家族样式收敛

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI9；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5 P0/P1
> Related: WI3 层契约、WI4 token 单源、WI5 控件 token、WI6 Portal scope（`ea437335d`）、WI7（`55fb901b2`）、WI8（`61828dbc5`）

## Current Baseline

- WI3 固定共享 UI 默认皮肤归 `@layer components`（carrier `packages/ui/src/styles/components.css`）；carrier 头部 `@reference "tailwindcss"; @reference "../../../theme-tokens/src/styles.css"; @custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));`，无 `@plugin`。WI7/WI8 已建立 `nop-ui-*` marker 命名空间。
- WI6 已交付 `ThemeScope`/`PortalScopeBridge`/`usePortalContainer`，全部 Base UI portal 已接 scope；`Dialog`/`Drawer` contained geometry 仍只由显式 `containerElement` 决定；z-index/focus/animation 已测试。
- **Carrier 解析约束**：carrier 只 reference `tailwindcss` + theme-tokens，不含 app preset。`bg-surface-overlay`（dialog/sheet/drawer/alert-dialog overlay）来自 `packages/tailwind-preset` 的 `backgroundColor.surface-overlay`，在 carrier 中不可解析 → 必须写 `background-color: var(--surface-overlay)`。preset 覆盖的 radius/shadow（`rounded-lg/md/sm/xl/*-xl`、`shadow-md/lg`）在 carrier 中会退化为 Tailwind 默认值 → 必须写显式解析值（`var(--radius)`、`calc(var(--radius) - 2px)`、`var(--shadow-md)` 等）。8 文件现有 6×`rounded-lg`、3×`rounded-md`、`rounded-sm`、`rounded-tl-sm`、`rounded-{t,r,l,b}-xl`、3×`shadow-md`、`shadow-lg`。
- **Inert utilities**（app 中无编译规则）：`font-heading`（dialog/sheet/drawer/alert-dialog/popover 的 title）、`xs:w-(--popup-width)`、`easing-[ease]`（navigation-menu）。它们不能进 carrier；保留 TSX 或删除并在契约测试 allowlist/审计登记。
- **既有 `!important`**：`tooltip.tsx` arrow 4 处 `top-1/2!`；`command.tsx:39-48` 的跨组件 `!` 覆盖目标包括 WI9 `DialogContent`（WI8 审计已交 WI9 复核）。必须逐条处置（迁入非 important / 保留消费者覆盖并登记），允许的 `!` 只减不增。
- **动画**：`animate-in/out`、`fade-in-0`、`zoom-in-95`、`slide-in-from-*`/`slide-out-to-*` 只来自 app preset 的 `tailwindcss-animate`；carrier 内已有 `enter`/`exit` keyframes（Select 使用）。迁移必须逐家族枚举组合（fade/zoom、各 side translate、`-52` 距离、transition vs keyframe 家族、starting/ending-style），并复刻 `animate-in` 的 `--tw-enter-*: initial` 重置与 150ms duration、`duration-*` → animation-duration 语义。不得 @plugin。
- **Marker/属性**：现有 renderer/app markers 必须保留且不复用：`nop-dialog`/`nop-drawer`（dialog-host.tsx:369,489）、`nop-hover-card`、`nop-tooltip`、`nop-navigation-menu`、`nop-toaster`。`navigationMenuTriggerStyle` 是导出的 cva helper（navigation-menu.tsx:61-63,175）→ 必须决定兼容 shell（WI8 先例：保留 cva 返回 marker 以维持 `VariantProps`）。`drawer` 有两个面：Popup（`data-slot="drawer-popup"`，视觉 skin）与内部 Content（`data-slot="drawer-content"`，flex wrapper）→ 共享 content-surface 规则必须针对 popup，不能误套 content。
- **条件几何**：contained/top-anchored/no-center/draggable/full/resizable 今天是 utility 三元表达式（dialog.tsx:115,204-219,314；drawer.tsx:127,194,204,217-223）。迁入 CSS 必须新增并命名 data 属性（`data-contained`、`data-top-anchored`、`data-no-center`、`data-draggable`、`data-full`、`data-resizable` 等），并更新断言 `classList` 的测试（drawer.test.tsx:83-88、portal-scope-matrix.test.tsx:296-320）。
- **Anatomy token 现状**：`--overlay-size-*`、`--overlay-anatomy-{body-padding-x,footer-gap,footer-button-min-width,title-font-size,content-border-radius}`；dialog title 已消费 title token（此前说 literal 是错的）。各家族 anatomy 实际不同：content radius dialog/alert 6px、drawer 16px、sheet 0、popover/hover/nav 12px、tooltip 10px；header padding dialog 16px、sheet/drawer 24px、alert 0；shadow sheet `lg`、popover/hover/nav `md`、dialog/alert ring、tooltip none；tooltip 是 `bg-foreground/text-background` 而非 popover。**共享选择器只能承载跨分组 computed 相同的属性**，其余由各家族规则覆盖。
- **范围待判**：`combobox.tsx`（41 className、零 carrier 规则）是现有浮动层；WI7 计划把它留给 WI8/WI9/WI11，roadmap WI9 scope 为“现有浮动层”。本计划必须明确纳入或显式 defer 并记录。`apps/playground/src/styles.css:178-183` 覆盖 `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']`（`--dialog-overlay-bg` 唯一残余 consumer，theme-tokens:176）；roadmap WI9 deliverable 含“删去无需重复的页面覆盖点”，必须 inventory 并分配（现在删除 / WI14 / WI15 并记录）。
- 现有测试（须等义更新）：`dialog.test.tsx`、`dialog-focus-contract`、`sheet.test.tsx`、`sheet-focus-contract`、`sheet-gesture-close`、`drawer.test.tsx`、`drawer-focus-contract`、`drawer-body-scroll-resize`、`alert-dialog.test.ts`、`alert-dialog-focus-contract`、`alert-dialog-action-loading-contract`、`popover.test.tsx`、`tooltip.test.tsx`、`use-dialog-drag.test.tsx`、`overlay-family-zindex`、`overlay-size-ladder`、`overlay-zindex`、`overlay-close-lifecycle-contract`、`v12c-p1-ui-consistency.test.tsx:57-64`（sheet close top-2/right-2）、`v12f-p2-ui-consistency.test.tsx:212-215`（DialogHeader focus-visible:outline-1）、`theme-contract.test.tsx:50`、`command-dialog-a11y.test.tsx`、`dialog-host-*.test.tsx`、`portal-scope-matrix`/`theme-scope`（WI6 契约，引用而不重复拥有）。`docs/testing/focus-management-ledger.md` 由生成器更新，必须进入 payload。
- 视觉：首屏 33 tag 不含打开态弹层；`airtable-replica-visual` case05 为已打开 record modal（WI6/WI8 已重基线）。打开态可能变化 → computed probe + 两 spec compare；预授权逐 tag 批准重基线（仅“已批准提升”），阈值不改。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、其它 session 源文件。

## Goals

- 8 个弹层 UI 文件（dialog/sheet/drawer/alert-dialog/popover/hover-card/tooltip/navigation-menu；combobox 是否纳入见 Phase 1 决策）默认 skin 迁入 `components.css` 单 `@layer components`，使用 `nop-ui-*` markers（完整 marker 表：dialog overlay/content/header/body/footer/title/description/close；sheet overlay/content/header/footer/title/description/close；drawer overlay/viewport/popup/handle/header/body/footer/title/description/close/resize-handle；alert-dialog overlay/content/header/footer/media/title/description；popover content/header/title/description；hover-card content；tooltip content/arrow；navigation-menu root/trigger/positioner/popup/content/viewport/list/item/link/indicator/arrow（`nop-navigation-menu` 同时出现在 Root 与 Positioner，不能作为两者唯一选择器，必须用 `nop-ui-navigation-menu-root`/`-positioner` 区分））。TSX 保留既有 data-slot、marker、group markers、行为/状态、消费者 className；drawer 的结构性 wrapper utility（如 `relative block size-full`、`group/drawer-content flex h-full flex-col`）列入显式 allowlist 并登记。
- 新增 data 属性契约并测试：`data-contained`、`data-top-anchored`、`data-no-center`、`data-draggable`、`data-full`、`data-resizable`（drawer）、`data-size`/`data-side`/`data-open`/`data-closed` 等既有状态保持；group markers（`group/alert-dialog-content`、`group/drawer-content`、`group/navigation-menu` 等）留 TSX。
- Anatomy：形成**具体 token 表**（name/value/consumer families/相对标尺的理由），只新增真正跨家族共享且不等于 Tailwind 标尺的值；每个新 token 同步 `theme-tokens` 测试（`styles.test.ts` 的 plan-490 断言）与 styling-system token 表。共享选择器只承载跨分组 computed 一致的属性（例如 content-surface 的 `bg-popover`/`text-popover-foreground`/`ring` 对 tooltip 不适用；radius/shadow/anatomy 各家族差异显式覆盖）。
- `!important` 逐条处置表：tooltip arrow `top-1/2!` ×4（改为非 important 等价规则或保留并登记，computed 证明）；command 对 DialogContent 的跨组件 `!` 覆盖保留在 TSX 并登记（或由 WI9 anatomy 规则吸收）；允许的 `!` 只减不增。
- 动画：为每个家族逐项列出旧 utility → 显式 CSS（keyframes/变量重置/duration/ease/starting-ending），computed 等价。
- `bg-surface-overlay` 等 preset-only utility 全部写显式解析值；无裸 `rounded-*`/`shadow-*`；inert utilities 显式 allowlist/删除登记。
- 测试：新增 `overlay-family-skin-contract.test.ts`(+helper)：carrier 单层/无 important/无 plugin、8 文件无默认 utility、marker/data 矩阵、anatomy token、共享选择器、动画组合、inert allowlist、`!` allowlist、负例真实 detector、owner-doc sync；focus-ledger 生成器补 8 文件映射且 tag 不退化；既有弹层测试等义更新；full `pnpm test` 绿。
- 真实浏览器 computed probe（Phase 1 首任务 before、near-final after + 审计披露的两项等价改动）零未批准差异；视觉 compare 两 spec，逐 tag 分类经批准后重基线（仅已批准提升）；ratchet 不增；DOM gate 不增；owner docs（styling-system/theme-compatibility/renderer-markers）、审计、daily log、roadmap pre-tick。

## Non-Goals

- 不迁移页面/复刻页 CSS 的 `.xx-dialog` 重复声明与页面 `!important` 补丁（WI14/WI15）；但 `apps/playground/src/styles.css` 的弹层 overlay 覆盖必须在本 WI inventory 并分配。
- 不做 WI10 字段排版、WI11–13 renderer/designer 私有 CSS、WI16 最终全项目重基线、WI17 词汇收口。
- 不改弹层行为（z-index、focus trap、contained geometry、动画时序语义、gesture close、resize、portal container 优先级）；不新增/删除弹层组件或 schema 字段。
- 不改 token 值/颜色格式/`@theme`/preset merge/layers.css；不 repurpose renderer markers；不新增依赖/lockfile/`@plugin`/`!important`/unlayered 默认/额外 layer；不删除公共导出；不改 WI1 阈值；不声称全 e2e full-green。
- 不为 sonner 打补丁或改第三方库；Toaster 内部 portal 记录为 concluded boundary（sonner `ToasterProps` 无 `container`，只有 `containerAriaLabel`）。

## Test Strategy

- Tier: **Must automate**（弹层家族是共享公共 UI API；marker/anatomy/animation 契约需源契约 + 行为测试 + computed/visual 证据）。

## Task Route

- Type: `architecture change`（UI 弹层默认皮肤承载迁移 + anatomy 统一 + 契约测试 + owner docs；视觉意图等价，允许逐 tag 批准的受控重基线）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-markers-and-selectors.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi9-overlay-family-convergence.md`
- Related: `wi6-portal-theme-scope.md`、`wi7-control-skin-migration.md`、`wi8-selection-content-chrome.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 `pnpm --filter @nop-chaos/ui build` + playground build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 [--visual write|compare]`；调用前确认 `packages/flux-test-server/dist` 已按 HEAD 重建（stale dist 是真实故障源）；阈值/节拍不改。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts` 不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 探针、范围裁决与 carrier 基础设施

Targets: `_tmp/wi9-computed-probe.flux-spec.ts`（临时）、`apps/playground/src/wi9-probe-mount.tsx` + 临时路由注册文件（交付前删除）、`packages/ui/src/styles/components.css`、`packages/theme-tokens/src/styles.css`（仅当 anatomy token 决策新增）

- [x] Add（迁移前）：临时 mount + route 注册（记录文件并在交付前删除）打开代表状态：Dialog（sizes xs..xl/default/full、contained、top-anchored、no-center、draggable、dark、focus-visible、starting/ending）、Sheet（side top/right/bottom/left × sizes）、Drawer（sides、resizable、contained、dark）、AlertDialog（tiers）、Popover/HoverCard/Tooltip（open、side、arrow）、NavigationMenu（open、viewport）、以及**每族至少一个消费者覆盖**（CommandDialog、Popover `w-auto p-3`、table-header/cell popover、image preview Dialog、DialogHost surface）；Toaster 存在性。`_tmp/wi9-computed-probe.flux-spec.ts` 捕获 `_tmp/wi9-computed-before.json`：完整 enumerable `getComputedStyle`（custom properties 不在 enumerable，`--tw-*` 用显式查询清单）+ 显式 allowlist（写入 spec 注释/审计，无“等”），`(label,section,key,property)` 稳定排序，runId/hash/sourceHash。状态用真实交互（click/Escape/Tab/ArrowDown/data-mode），evaluate 仅读取并记录理由。
- [x] Decision: `combobox.tsx` 纳入 WI9（若其浮动层默认 skin 与 menu/select 同族，纳入并加 marker/测试）或显式 defer（记录理由与 successor WI11/WI14）。`apps/playground/src/styles.css:178-183` 的 `[data-slot=dialog-overlay]`/`[data-slot=drawer-overlay]` 覆盖 + `--dialog-overlay-bg` 残余 consumer 逐项分配：可安全删除（computed 证明）→ 本 WI 删除；否则 → WI14/WI15 记录。
- [x] Add anatomy token 表（仅在证据支持时新增；不得复制 Tailwind 标尺）：候选评估 `--overlay-anatomy-header-padding-y`、`--overlay-anatomy-footer-padding-y`、`--overlay-anatomy-close-inset`、`--overlay-anatomy-description-font-size`，每个候选必须给出各家族实际值是否一致、与 `--spacing`/现有 token 的关系；不一致则不新增并保持家族 literal（登记）。每个采纳 token 同步 `theme-tokens/src/styles.test.ts` 与 styling-system token 表。
- [x] Add 共享 carrier 基础规则（`@layer components`，`nop-ui-*` markers）：只承载跨分组 computed 相同的属性（例如可验证的 overlay 基座/共享 transition/state 属性），分组选择器避免 jscpd clone；radius/shadow/anatomy/tooltip 反色等家族差异不得放入共享规则（由 Phase 2/3 覆盖）。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含共享规则与采纳 token，单 components 块，无 `@reference/@apply/@plugin` 残留、无 `!important`；before JSON 存在且 runId/hash 记录。

Exit Criteria:

- [x] before 探针先于迁移；combobox 与页面覆盖点已裁决；anatomy token 表有证据；共享规则不改变任何 computed 值。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 2 — Dialog/AlertDialog/Sheet/Drawer 迁移

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{dialog,alert-dialog,sheet,drawer}.tsx`

- [x] Add 家族规则：`.nop-ui-dialog-*`、`.nop-ui-alert-dialog-*`、`.nop-ui-sheet-*`、`.nop-ui-drawer-*`（完整 marker 表见 Goals；drawer 视觉 skin 绑 popup，content 只保留 flex wrapper 语义）；base/size/side/state/dark/starting-ending/animation；size ladder 全部 `var(--overlay-size-*)`；content radius/body padding/footer gap/title size 用 anatomy token（或登记 literal）；contained/top-anchored/no-center/draggable/full/resizable 的 data 属性规则；动画按枚举的旧组合复刻（fade/zoom/slide per side、变量 reset、duration）。
- [x] Fix TSX：4 文件去默认 utility，保留 data-slot、marker、data-size/side/state、新增 data 属性、refs/context/行为、消费者 className；`DialogContent` 的 `containerElement ?? undefined` 与 WI6 portal 逻辑保持；`SHEET_SIDE_SIZE_CAPS`（现名）改为 marker/data-size 或 CSS token 驱动，不留 utility 串；Drawer resize/gesture data attrs 保持；group markers 保留。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含 4 族规则/tokens/动画、无 important；定向弹层测试（等义更新）绿；阶段性 computed 对这 4 族无未解释差异。

Exit Criteria:

- [x] 4 族默认皮肤在 carrier；TSX 仅 marker/data/行为；anatomy/size token 消费完整；无新 layer/依赖/important。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 3 — Popover/HoverCard/Tooltip/NavigationMenu（及 Combobox，如裁决纳入）

Targets: `packages/ui/src/styles/components.css`、`packages/ui/src/components/ui/{popover,hover-card,tooltip,navigation-menu,sonner}.tsx`（+ `combobox.tsx` 如纳入）

- [x] Add 规则：`.nop-ui-popover-*`、`.nop-ui-hover-card-*`、`.nop-ui-tooltip-content`/`-arrow`（tooltip 反色/无 ring/shadow 的差异显式）、`.nop-ui-navigation-menu-*`（完整表见 Goals；`navigationMenuTriggerStyle` 按 Goals 契约保留 cva shell 返回 marker）；combobox 如纳入则 `.nop-ui-combobox-*`。保留 WI6 portal container。动画逐组合复刻。
- [x] Fix TSX：文件去默认 utility（`navigationMenuTriggerStyle` 改 marker 输出），保留 marker/data/behavior；`tooltip.tsx` arrow 的 `top-1/2!` 按 `!` 处置表处理；dead utilities（`data-[state=delayed-open]`、`data-[motion^=from-]`、`data-[state=hidden|visible]`、`group-data-[viewport=false]`）核查 Base UI 1.3.0 是否有对应属性：无则删除并登记（不迁移无效规则）。`sonner.tsx` 不改行为，记录 Toaster boundary。
- [x] Proof: UI build + playground build exit0；`ui-*.css` 含规则；定向测试绿；Tooltip arrow/navigation viewport computed 无未解释差异。

Exit Criteria:

- [x] 4 族（+combobox 如纳入）默认皮肤在 carrier；Toaster 边界结论记录；dead utilities 已裁决；无 important 增量/层/依赖。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 4 — 契约测试、focus ledger 与既有测试等义更新

Targets: `packages/ui/src/__tests__/overlay-family-skin-contract.test.ts`（新增）、`packages/ui/src/__tests__/overlay-family-skin-contract-helpers.ts`（如需）、`scripts/audit/build-focus-ledger.mjs`、`docs/testing/focus-management-ledger.md`（再生成，入 payload）、受影响弹层/UI 测试

- [x] Add `overlay-family-skin-contract.test.ts`（≤500 行；超限拆 helper）：
  - carrier 单层/无 important；源 carrier 头部**恰为**两条 `@reference`（tailwindcss、theme-tokens）+ dark `@custom-variant`，无 `@plugin`（built artifact 中 `@reference/@apply` 已编译消失是另一条独立断言）；8 文件（+combobox 如纳入）无默认 utility；inert utilities 与保留 `!` 覆盖为显式 allowlist 并逐条登记。
  - marker/data 规则矩阵：每族各部件 base/state/side/size/dark/animation/starting-ending；drawer popup≠content；group markers；`bg-surface-overlay` 显式值；无裸 `rounded-*`/`shadow-*`。
  - anatomy token 消费与 size ladder；共享选择器只含跨分组一致属性（负例：把 tooltip 纳入 popover surface 共享规则会被检测）。
  - 动画组合：每族旧 utility 集合 → 显式规则集合（fade/zoom/slide per side、变量 reset、duration），缺一失败。
  - 负例真实 detector：utility 回流、仅 data-slot 选择器、missing marker、important 回流、preset-only utility 误用、inert utility 误入 carrier、`!` 未登记。
  - owner-doc sync（styling-system WI9 节、renderer-markers、audit）。
- [x] Fix `scripts/audit/build-focus-ledger.mjs`：补 8 文件（+combobox）marker 映射，`--update` 后确认原 tags 不退化；ledger 进入 payload。
- [x] Fix 既有测试：上述清单逐文件等义更新（marker/data/CSS 规则/行为断言，不删除覆盖）；full `pnpm test` 暴露项逐个修整并记录。
- [x] Proof: `pnpm --filter @nop-chaos/ui test` exit0；`pnpm test` full exit0（记录计数与已知 sonner flake 复跑）。

Exit Criteria:

- [x] 新契约+负例完整；focus ledger 无退化且入 payload；既有测试等义通过；full suite green。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 5 — 最终源码 computed/视觉、层序与 owner docs

Targets: `_tmp/wi9-computed-probe.flux-spec.ts`、`tests/e2e/flux/style-system-baseline.flux-spec.ts`、`tests/e2e/flux/airtable-replica-visual.flux-spec.ts`、`docs/architecture/{styling-system,theme-compatibility,renderer-markers-and-selectors}.md`、`docs/audits/style-system-refactor/wi9-overlay-family-convergence.md`、`docs/logs/2026/12-18.md`、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：最终源码 fresh build/server 运行 after → `_tmp/wi9-computed-after.json`；与 before 稳定排序逐属性对比：零未批准差异（记录 compared/diff；任何差异先修代码；批准项逐条记录 key/property/before/after/来源）。
- [x] Proof 层序/产物：fresh `pnpm build` 后解析 HTML link 顺序 + 所有 CSS chunks first-occurrence canonical；`ui-*.css` 单 components 块、无残留、components 内无 important。
- [x] Proof 视觉：fresh server compare `tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts`；差异逐 tag 分类为 roadmap 三类，仅“已批准提升”经 coordinator 逐 tag 批准后 `--visual write` 重基线（旧/新 sha 写审计与 e2e ledger；回退必须修代码）；最终 compare exit0，阈值未改，证据来自最终源码。
- [x] Proof DOM gate：如改 e2e specs，`node scripts/check-e2e-dom-assertion-gate.mjs` exit0 且 baseline 未增。
- [x] Add/Fix docs：`styling-system.md` 新 “Overlay Family Convergence (M1-WI9)” 节（状态/迁移文件/完整 marker 表/anatomy token 表/共享选择器原则/动画映射/`!` 处置/inert/combobox 裁决/WI14/WI16 交接/验证）；`theme-compatibility.md` 弹层 anatomy/Toaster boundary；`renderer-markers-and-selectors.md` 弹层 marker/data 契约；`wi9-overlay-family-convergence.md` 审计（迁移矩阵、anatomy、`!` 表、动画、inert、测试清单、computed before/after、层序、视觉分类表、ratchet、full verify、残余/handoff）；daily log 顶部 WI9 条目；`docs/components/dialog/design.md`/`drawer/design.md` 如含过时 marker/anatomy 期望则加指针更新。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi9-overlay-family-convergence-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）；owner-doc sync 绿。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；层序 canonical；视觉分类/重基线完整；owner docs/audit/log 与实码一致。
- [x] Toaster 边界、combobox、页面覆盖点、WI14/WI16 交接明确；无未登记 in-scope 剩余项；并发改动未纳入。
- [x] `docs/logs/` updated（本 Phase 条目）。

## Phase 6 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录计数；既有 flake 复跑确认）。
- [x] Proof: `pnpm check` exit0（focus-ledger/duplicates/scanner/knip/ui-family-nesting/e2e DOM gate/style ratchet/oversized/test-barrels 等；新 hit 就地修复；仅并发外因则记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `2464/46/93/2083/2602/0/0`；下降按 `--update-baselines --note "2026-12-18 WI9: ..."` 收紧且 note 与审计/日志一致。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、carrier、8 弹层 TSX（+combobox 如纳入）、theme-tokens（如 anatomy 新增）+styles.test、UI/theme-tokens 受影响 tests+helpers、focus ledger 与生成器、owner/audit/log、e2e ledger（如重基线）、目标 PNG（如重基线）、roadmap（pre-tick）；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator snapshot 后写入）。
- [x] Phase 1–6 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI9（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi9-overlay-family-convergence-plan-1-5b9e3c72 to wi9-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi9-overlay-family-convergence-plan-1-5b9e3c72
  采纳：carrier 解析规则（preset-only utility 如 `bg-surface-overlay` 必须写 `var(--surface-overlay)`；裸 rounded/shadow 禁止；inert utilities allowlist/删除登记）；`!important` 逐条处置表（tooltip arrow 4×、command 跨组件覆盖）；动画逐家族枚举（变量 reset/duration/ease/starting-ending）；marker 词汇修正（`.nop-ui-sheet-*`、`SHEET_SIDE_SIZE_CAPS`、drawer popup vs content、`navigationMenuTriggerStyle` cva shell、保留的既有 markers）；data 属性契约（contained/top-anchored/no-center/draggable/full/resizable）与测试；anatomy token 证据表与“共享选择器只承载跨分组一致属性”，修正 dialog title 已消费 token；combobox 范围裁决与 playground overlay 覆盖点分配；测试清单补齐（v12c sheet close、v12f DialogHeader、theme-contract、command-dialog-a11y、dialog-host、portal-scope-matrix/theme-scope、overlay-close-lifecycle-contract）与 focus ledger 入 payload；Phase 5 精确路径与两个视觉 spec 命名；探针含消费者覆盖/starting-ending；dead utilities 核查 Base UI 1.3.0；portal-scope 断言引用 WI6 契约；探针路由注册文件临时化；调用 flux-test 前重建 dist；component design docs 指针。
- dispatch review #review-20261218-m1-wi9-overlay-family-convergence-plan-2-3e8d5a96 to wi9-draft-reviewer
- 2026-12-18：iteration 2，共识 changes-required #review-20261218-m1-wi9-overlay-family-convergence-plan-2-3e8d5a96
  采纳：marker 表补全（sheet/drawer description、drawer viewport/handle、navigation-menu root/positioner/popup；`nop-navigation-menu` 复用于 Root+Positioner 需用 `nop-ui-*` 区分）；Phase 4 头部断言改为“源 carrier 恰为两条 @reference + dark @custom-variant，无 @plugin”，built artifact 编译消失另断言；starting/ending 必测；Test Strategy 移除 WI6 已拥有的 portal 措辞；Deferred 预置 combobox 与 playground overlay override 的 successor 条目。
- dispatch review #review-20261218-m1-wi9-overlay-family-convergence-plan-3-9a1c4f27 to wi9-draft-reviewer
- 2026-12-18：iteration 3，共识 pass #review-20261218-m1-wi9-overlay-family-convergence-plan-3-9a1c4f27

## Verification

- payload 766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed base=61828dbc58750a0c7769ad88507b5b1d0cf6eb32 paths=["docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi9-overlay-family-convergence.md","docs/components/dialog/design.md","docs/components/drawer/design.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi9-overlay-family-convergence-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/flux-react/src/frame-slot-meta.test.tsx","packages/ui/src/__tests__/overlay-family-skin-contract-helpers.ts","packages/ui/src/__tests__/overlay-family-skin-contract.test.ts","packages/ui/src/__tests__/selection-content-skin-contract.test.ts","packages/ui/src/components/ui/alert-dialog.test.ts","packages/ui/src/components/ui/alert-dialog.tsx","packages/ui/src/components/ui/command.tsx","packages/ui/src/components/ui/dialog.test.tsx","packages/ui/src/components/ui/dialog.tsx","packages/ui/src/components/ui/drawer-body-scroll-resize.test.tsx","packages/ui/src/components/ui/drawer.test.tsx","packages/ui/src/components/ui/drawer.tsx","packages/ui/src/components/ui/hover-card.tsx","packages/ui/src/components/ui/navigation-menu.tsx","packages/ui/src/components/ui/overlay-size-ladder.test.tsx","packages/ui/src/components/ui/popover.tsx","packages/ui/src/components/ui/portal-scope-matrix.test.tsx","packages/ui/src/components/ui/sheet.test.tsx","packages/ui/src/components/ui/sheet.tsx","packages/ui/src/components/ui/sonner.tsx","packages/ui/src/components/ui/theme-contract.test.tsx","packages/ui/src/components/ui/tooltip.tsx","packages/ui/src/components/ui/v12c-p1-ui-consistency.test.tsx","packages/ui/src/components/ui/v12f-p2-ui-consistency.test.tsx","packages/ui/src/styles/components.css","scripts/audit/build-focus-ledger.mjs","scripts/baselines/style-system-ratchet-baseline.json"]
- pass plan-status wi9-exec-20261218-plan-status exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass typecheck wi9-exec-20261218-typecheck exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass build wi9-exec-20261218-build exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass lint wi9-exec-20261218-lint exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass test wi9-exec-20261218-test exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass check wi9-exec-20261218-check exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass style-ratchet wi9-exec-20261218-style-ratchet exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed
- pass baseline-compare wi9-exec-20261218-baseline-compare exit=0 payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed

## Execution

- Executor: wi9-executor
- 执行说明：按 active 计划 Phase 1–6 执行；未改 Draft Review Record/Closure，未 tick roadmap（coordinator closure 后），未触碰并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`。
- 实际实现：8 个弹层 UI 文件默认 skin 迁入 carrier 单 `@layer components`（`nop-ui-*` marker）；preset-only utility 写显式解析值；动画逐家族显式复刻；新增 data 属性契约；`navigationMenuTriggerStyle` 保留 cva shell；Combobox defer、Toaster concluded boundary、playground overlay 覆盖交 WI14/WI15；tooltip arrow 4 个 `!` 保留、command 两处 `!` 收缩。
- record-note 评估：无需 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（`.95` 字面与 layer 契约已由 carrier 注释/owner doc 覆盖）。
- 范围/收尾：探针 mount、临时路由与 Vite sink 已删除；`_tmp/wi9-*` 为 gitignored 证据，不交付。

## Closure

- dispatch audit #audit-20261218-m1-wi9-overlay-family-convergence-plan-1-7e3b9f42 to wi9-closure-auditor
- rejected #audit-20261218-m1-wi9-overlay-family-convergence-plan-1-7e3b9f42: before run id, contract test count, Toaster claim, focus-ledger payload no-op, near-final probe label, daily-log visual pair, visual evidence limitation, unreproducible sourceHash. Corrected in audit/log; re-snapshot.
- dispatch audit #audit-20261218-m1-wi9-overlay-family-convergence-plan-2-9c4d6e08 to wi9-closure-auditor
- accepted #audit-20261218-m1-wi9-overlay-family-convergence-plan-2-9c4d6e08: independent closure audit accepted on re-audit (all 8 prior accuracy findings verified fixed; implementation unchanged and previously verified sound) payload=766327a8de1e0b656386dbe0da0708236097a3d8d4bd9bf7d4a281fbce4958ed ownership=whole-files

## Deferred But Adjudicated

### Combobox floating layer (only if Phase 1 defers it)

- Classification: `deferred migration debt`
- Why Not Blocking Closure: Phase 1 must record the explicit include-or-defer decision with evidence; if deferred, combobox keeps its current TSX skin, is listed in the WI9 audit, and is not silently claimed as migrated.
- Successor Required: yes — WI11 renderer/basic control normalization or WI14 page migration, as recorded in the WI9 audit.

### Playground overlay override (`[data-slot=dialog-overlay]`/`[data-slot=drawer-overlay]` + `--dialog-overlay-bg`)

- Classification: `out-of-scope improvement` (if not safely removable now)
- Why Not Blocking Closure: Phase 1 inventories the override and assigns an owner; if computed evidence shows removal is unsafe it is recorded for WI14/WI15 rather than changed blindly in WI9.
- Successor Required: yes if deferred — the owner recorded in the WI9 audit.
