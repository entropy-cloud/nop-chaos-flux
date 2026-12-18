---
status: active
mission: style-system-refactor
work-item: M1-WI6
# prettier-ignore
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare, portal-e2e]
---

# M1-WI6 局部主题作用域与 Portal 继承能力

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI6；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §3.3/§5 P0（Portal 主题传递）
> Related: WI1–WI5 已交付（`837fac3df` / `322b8a251` / `3e65f7721` / `25c5904b5` / `ce829b5cb`）；WI3 层契约、WI4 token 单一来源、WI5 control token scope-override

## Current Baseline

- Base UI React 所有弹层 `*Primitive.Portal` 默认把 portal 节点注入 `document.body`（`FloatingPortal` 的 `container` 缺省 `document.body`），因此页面/皮肤 scope 根上的 CSS 变量、字体、颜色、状态属性不会自然进入弹层；复刻页只能把 token 同时复制到 `.xx-root, .xx-dialog`（分析 §3.3：`.at-root, .at-dialog` / `.nt-root, .nt-dialog`）。
- 当前 UI portal 调用点（`packages/ui/src/components/ui/`，12 个直接调用文件）：`dialog.tsx`（`DialogPortal`+Content containerElement）、`sheet.tsx`（`SheetPortal`）、`alert-dialog.tsx`（`AlertDialogPortal`）、`drawer.tsx`（`DrawerPortal` containerElement）、`popover.tsx`、`hover-card.tsx`、`select.tsx`、`combobox.tsx`、`dropdown-menu.tsx`（Portal wrapper + Content 直接 Portal）、`context-menu.tsx`（wrapper + Content 直接 Portal）、`tooltip.tsx`、`navigation-menu.tsx`；`menubar.tsx` 的 `MenubarPortal` 复用 `DropdownMenuPortal`。Base UI `FloatingPortal.Props.container?: HTMLElement | ShadowRoot | null | RefObject<...>`；`undefined` 回退 body、`null` 等待、element 注入该元素。`Dialog`/`Drawer` 的 `isContained`/geometry 仅由显式 `containerElement` 决定。
- 自定义 renderer portal：`packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx` 唯一产品 `createPortal(overlay, document.body)`；现有测试断言 scope-less 时 `overlay.parentElement === document.body`。它用 `useFocusTrap(overlayRef, open)`（`packages/flux-renderers-scheduling/src/shared/hooks/use-focus-trap.ts`），effect 依赖 `[active, ref, restoreFocus]`：若 scope 未就绪时先 `return null`，`ref.current` 首轮为空且 `active` 不变，以后 host 挂载也不会重跑 focus trap → **必须使 active 依赖 scope 就绪（`open && portalContainer !== null`）并覆盖 focus 测试**。
- **关键实际页面集成缺口**：真实复刻页（如 `apps/playground/src/complex-pages/page-schemas/airtable-grid.json` 根 `"className": "at-root"`）由 `packages/flux-renderers-basic/src/page.tsx` PageRenderer 渲染 `<section className="nop-page ...">`；只有 TSX wrapper 的 `ThemeScope` 无法被 JSON+CSS 页面使用。且 `packages/flux-react/src/schema-renderer.tsx` 中 `<DialogHost />` 是 `<RenderNodes />` 的**兄弟**（同在 PageAmbientProvider 下），所以仅改 PageRenderer 还覆盖不到 Flux `openDialog`/surface runtime 的 DialogHost 弹层 → **必须把 ThemeScope 接入 PageRenderer 根节点，并让 SchemaRenderer 通过 bridge context 把 PageRenderer 注册的 host 传给兄弟 DialogHost**。
- `Toaster`/Sonner（`sonner.tsx`）内部 portal 由 sonner 管理，`ToasterProps` 未暴露 `container`；本 WI 记录为 WI9 交接/残余，不改 sonner 内部实现。
- `ThemeScope`/portal context/bridge 当前不存在；WI5 control token 已支持非 global scope 覆盖，需要把同一 scope 传入弹层。WI2 ratchet 当前 `2465/46/93/2375/2602/0/0`（本 WI 只改 TS/TSX/e2e/tests/docs，无 CSS/token 变化）。
- 工作树并发外部改动（排除）：`flux-guide/**`、`knip.json` hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`。

## Goals

- 最小公共 API（`@nop-chaos/ui` 导出）：
  - `ThemeScope`（`as?: 'div' | 'section'`，默认 `div`；透传普通 props/ref/className/style/data-\*/id/role；`portalScopeRoot?: boolean` 默认 false）：渲染 scope root + 内部固定定位零尺寸的 portal host `[data-slot="theme-scope-portal-host"]`（`position: fixed; top: 0; left: 0; width: 0; height: 0; overflow: visible; z-index: 1999`，1999 取自 `GLOBAL_Z_INDEX_BASELINE_VALUE - 1`），并以 context 向子树提供 host element；**不用 `display: contents`**。显式 stacking 契约：host 形成 overlay-band floor（1999）stacking context，位于所有 legacy app chrome（`z-50` 及 <1999）之上、Sonner Toaster（10000）之下；host 内 overlay 继续用 `useGlobalZIndex`（≥2000）维持同一页面 scope 内打开顺序；跨独立/嵌套 ThemeScope host 的层级由 host stack level（同 1999 时 DOM 顺序）决定，作为记录边界交 WI9；祖先若已形成更高/独立 stacking context，仍会约束 host 可竞争范围（文档写清，不把 1999 当作跨祖先全局最高层）；scope root 不得放 transform/filter/perspective/contain/will-change 等创建 containing block 的属性，文档写清。host 零尺寸 fixed 脱离 flex/grid/flow 且作为 absolute positioner 的 (0,0) viewport 原点容器。
  - `PortalContainerProvider`（显式 `container: HTMLElement | ShadowRoot | null | undefined`）与 `usePortalContainer(): HTMLElement | ShadowRoot | null | undefined`：无 provider→`undefined`；provider null→`null`（等待，不回退 body）；element→host；供现有 DOM root/自定义 portal 使用；嵌套取最近 provider。
  - `PortalScopeBridge`（`children` + `portal` slots）：SchemaRenderer 用其包裹 `<RenderNodes>` 与 `<DialogHost>`；**ownership 明确**：ThemeScope 仅在 `portalScopeRoot` 为 true 且处于 bridge 注册 context（该 context 只包 `children` slot，**不包 `portal` slot**）时注册；每个 ThemeScope 有稳定 owner token，bridge 维护 `Map<owner, hostNode>`，更新时选出 **outermost** 注册（按 `hostNode.parentElement` scope root 的 DOM 包含关系：外层 root 包含内层 root 则外层胜），identity-checked 注销只移除自己的 owner，无注册时最终回退 `undefined`；外侧 PageRenderer 根传 `portalScopeRoot`，普通嵌套 ThemeScope 默认不注册，dialog content 里的嵌套 PageRenderer 因 portal slot 无 registration context 也不会抢占外层 host。bridge 初值 `null`（pending，避免 mount-time openDialog 先落 body），`useEffect` 首帧若仍无注册则回退 `undefined`（非 page root 保持旧 body 行为）；PageRenderer host 在 commit ref 阶段注册成功后 `PortalContainerProvider value={host}` 包 `portal` slot (DialogHost)。
- 实际 JSON+CSS 页面不再需要 TSX wrapper：`PageRenderer` 以 `<ThemeScope as="section" portalScopeRoot className={cn('nop-page', props.meta.className)} data-testid=... data-cid=...>` 替换 `<section>`（根仍是 `<section class="nop-page …">`，保留全部现有 attrs/props/children），所有 Flux page schema（含 `.at-root`/`.nt-root`）自动获得 scope host；页面子树（Popover/Select/Tooltip/自定义 barcode portal）与兄弟 `DialogHost`（`openDialog` surface）都进入该 host。`ThemeScope` root 默认 `data-slot="theme-scope"`（可由 props 覆盖）。
- 所有 UI Base UI portal 调用点默认消费最近 scope：显式 `container`/`containerElement` 优先（保留显式 `container={null}` 语义）；无 scope 时 `undefined` 默认 body；scope pending `null` 等待；`Dialog`/`Drawer` contained geometry 仍只由显式 `containerElement` 决定。无既有 `container` prop 的 Popover/Select/Combobox/Tooltip/HoverCard 等 Content 可增加可选 `container` prop 透传到 Portal（让 scope 内可显式回退 body/自定义容器；否则 scope 接管），文档写清。
- barcode 自定义 portal 使用 `usePortalContainer()`：`useFocusTrap(overlayRef, open && portalContainer !== null, { scopeKey: portalContainer })`（扩展 shared hook option 把 `scopeKey` 加入 effect deps，container 从 null→host 或切换 host 时重建 trap）；`open` 为 false 返回 null；scope 外 `createPortal(..., document.body)` 原行为不变；scope 内等待 `null` 时返回 null 且 host 就绪重渲染后焦点陷阱仍初始化（scope 内初始 open + 焦点/恢复断言）；使用 `portalContainer ?? document.body` 传给 createPortal。
- 真实浏览器验证（不是只在 happy-dom）：`tests/e2e/flux/table-popover.flux-spec.ts` 增加 scope 内选择器断言 + trigger/content boundingBox 锚定/视口内断言（不新加 ft.evaluate/realInput 等 DOM gate site，baseline 不动）；`tests/e2e/flux/airtable-replica-interactions.flux-spec.ts` 的 `openFirstRowModal` 复用现有唯一 evaluate 探针（不增 site 计数）在 `.at-root` 注入 `--wi6-portal-probe` 并断言 record modal：位于 `.at-root` 内（`closest('.at-root')`）、实际继承该 custom property、可见后移除 probe；证明真实 JSON `.at-root` 页面 DialogHost/portal 进入 scope 且 CSS 继承。两 spec 及 visual baseline compare 均 exit 0。
- 完整测试固定：API/host 样式/hook/provider pending null/嵌套/无 scope、全部 portal family 强制 live-open 矩阵（不得“尽可能多/若可行”跳过）、PageRenderer 根集成、SchemaRenderer bridge→DialogHost 集成、barcode scope/body+focus、结构契约扫描所有 portal/body createPortal 调用点、负例、owner-doc 同步。
- WI1 视觉基线零回退（PageRenderer 根标签/attrs/class 保留；无 scope 默认 body 行为不变；Toaster 记 WI9）；WI2 指标不变；不新增依赖/lockfile；不改 app/replica CSS 或删除 `.at-dialog`（WI14）。**唯一批准例外（coordinator 决定）**：`tests/e2e/__snapshots__/visual/style-system-baseline/mobile-pda.png`（stale baseline correction —— HEAD 既有 `.repl-wms-scroll` 源码布局 `f2bf3aacd`，旧 PNG 来自 stale dev server 假绿）与 `tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png`（已批准提升 —— dialog portal 继承 `.at-root` font-family/tokens 而非 body/global font，diffRatio=0.024791）两张 PNG 允许更新；其余 PNG/阈值一律不改。

## Non-Goals

- 不迁移 playground 复刻页 `.at-root, .at-dialog` 双声明或删除 `.xx-dialog` 重复（WI14）；本 WI 只交付实际页面自动获得 scope 的能力、DOM/视觉/浏览器证明与测试。
- 不做 WI9 弹层样式/anatomy 收敛；不改现有 `Dialog`/`Drawer` `containerElement` API/contained geometry、层序、z-index、focus trap、动画、overlay tokens 或 CSS；不改 `@theme`/token 值。
- 不新增 React ThemeProvider/主题注册表/schema 字段；ThemeScope 不携带颜色/主题值、不猜 theme/mode；状态由调用方 className/data-\*/style 透传。
- 不更新 `mobile-pda.png` 与 `case05-record-modal.png` 之外的视觉 baseline/PNG 或任何阈值（这两张为 coordinator 单独批准的交付例外；其余视觉回退仍禁止）。
- 不解决 sonner `Toaster` 内部 portal（WI9 交接/记录）；不改第三方库；不替换 Base UI。
- 不重写 `packages/flux-react` DialogHost surface 逻辑或所有 renderer 根；仅 `SchemaRenderer` bridge 接线、PageRenderer 根 ThemeScope、barcode 自定义 portal；其他 designer/domain roots 留 WI9/WI14 交接。
- 不在 ThemeScope 上强迫 transform/filter/overflow/定位；不引入 `forwardRef` 旧模式（React 19 ref prop 透传）。

## Task Route

- Type: `architecture change`（公共 React API + PageRenderer/SchemaRenderer/barcode 集成 + 契约/行为/e2e 测试 + owner docs；默认无视觉变化）
- Owner Docs: `docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-runtime.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi6-portal-theme-scope.md`
- Related: `docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md`、`packages/ui/src/components/ui/theme-scope.tsx`、`packages/flux-renderers-basic/src/page.tsx`、`packages/flux-react/src/schema-renderer.tsx`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：不触碰/不纳入 `flux-guide/**`、`knip.json` 并发 hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`；显式路径白名单。
- 视觉验证：dev server `http://127.0.0.1:4175`（执行时共享 server 的 Vite watcher stale，改用 managed fresh `http://127.0.0.1:4176` + `--base-url`，未 kill 4175）；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`。HEAD 的 `parseArgs` 产 `specs` 而 `collectSpecFiles` 读 `spec`，重建 dist 后 `--spec` 会跑全目录；最终 verify 用 `--dir _tmp/wi6-specs-<name>` 仅放目标 spec 的 symlink（同 spec、同 `--visual compare`）。仅允许两张经 coordinator 批准的 PNG 更新（见 Goals），其余 PNG/阈值不改。
- e2e DOM gate 当前 baseline `scripts/baselines/e2e-dom-assertion-baseline.json`：不得新增 ft.evaluate/realInput/visual/axe/crossTab site；table-popover 只加 locator/boundingBox 断言，airtable 只改写现有 evaluate 表达式（site 数不变）；跑 `node scripts/check-e2e-dom-assertion-gate.mjs` 验证。
- 交付前格式化：changed md/json/css 用 `pnpm exec prettier --write`，changed ts/tsx 用 `pnpm exec eslint --fix`；coordinator 写完 receipt 后再 prettier-check；不绕过 hook。
- 离线、不新增依赖/不改 lockfile；Base UI 类型/实现位于 `packages/ui/node_modules/@base-ui/react`（pnpm 虚拟 store），不改 node_modules。
- happy-dom 对继承的 font-size/color 可计算，自定义属性继承不可靠；因此用结构断言 + 真实浏览器 evaluate probe 证明 custom property 继承/定位，不依赖未加载 Tailwind 的 happy-dom class 假象（popup 自身 `text-sm/text-popover-foreground` 会覆盖继承字体/颜色）。

## Phase 1 — ThemeScope/API、PageRenderer/SchemaRenderer 实际集成与全部 Portal wiring

Targets: `packages/ui/src/components/ui/theme-scope.tsx`（新增；必要时拆分 `portal-scope.ts`/`portal-scope-context.ts` 并记录）、`packages/ui/src/index.ts`、`packages/ui/src/components/ui/{dialog,sheet,alert-dialog,drawer,popover,hover-card,select,combobox,dropdown-menu,context-menu,tooltip,navigation-menu}.tsx`、`packages/flux-renderers-basic/src/page.tsx`、`packages/flux-react/src/schema-renderer.tsx`、`packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx`、`packages/flux-renderers-scheduling/src/shared/hooks/use-focus-trap.ts`

- [x] Add: `packages/ui/src/components/ui/theme-scope.tsx`：
  - 类型/context：`PortalContainer = HTMLElement | ShadowRoot | null`；`ThemeScopeProps` 扩展 `React.ComponentPropsWithRef<'div'>` 加 `as?: 'div' | 'section'`（React 19 ref-as-prop 透传到 root；`as` 仅这两个 tag，足够 PageRenderer section 与默认 div）；`PortalScopeContext` 默认 `undefined`；内部 `ScopeRegistrationContext`（register callback）。
  - `ThemeScope({ as: Tag = 'div', portalScopeRoot = false, children, ...props })`：`useState<HTMLDivElement|null>(null)` + 稳定 `useCallback` callback ref 绑定 host；每实例稳定 owner token；host ref mount 时 `setPortalContainer(node)`；仅当 `portalScopeRoot && registration` 时调用 `registration.register(owner, node)`，unmount 调用 `registration.register(owner, null)`（identity-checked）；root `<Tag ref={mergedRef} data-slot="theme-scope" {...props}>` 透传 className/style/id/ref/data-\*/role 等（props 可覆盖 data-slot；合并外部 ref 与内部 root ref 以支持不可枚举 ref）；children + `<div ref={hostRef} data-slot="theme-scope-portal-host" style={{ position:'fixed', top:0, left:0, width:0, height:0, overflow:'visible', zIndex: GLOBAL_Z_INDEX_BASELINE_VALUE - 1 }} />`（从 `../../hooks/use-global-z-index.js` 取常量，值为 1999）；不写 CSS 文件/不引入 transform/display:contents/pointer-events 禁写。children 与 host 都在 PortalScopeContext.Provider 内（root 内 host，children 正常渲染）。React 19 ref merges/React Compiler/lint 遵守仓内规则。
  - `PortalContainerProvider({ container, children }: { container: PortalContainer | undefined; children: React.ReactNode })` 直接提供 `PortalScopeContext.Provider`；`usePortalContainer(): PortalContainer | undefined` 返回最近 context（scope 外 undefined、provider null→null、host→element）。
  - `PortalScopeBridge({ children, portal }: { children: React.ReactNode; portal: React.ReactNode })`：`const [container, setContainer] = useState<HTMLDivElement | null | undefined>(null)`（null=pending）；`registrationsRef = useRef(new Map<symbol, HTMLDivElement>())`；稳定 `register(owner, node)`（null 删除 owner，node 设置；用 outer-most 选择：entry 的 `host.parentElement` root 被另一个 entry root `contains` 时后者优先；无包含关系时保持先注册顺序）更新 `setContainer(selected ?? (hasEverRegistered ? undefined : null))`；挂载 `useEffect(() => setContainer(prev => prev === null ? undefined : prev), [])` 在首帧仍无注册时回退 undefined（无 PageRenderer 的 flex/root 页面保持旧 body 行为）；port slot 不在 `ScopeRegistrationContext.Provider` 内，只在 `PortalContainerProvider value={container}` 内；返回 `<ScopeRegistrationContext.Provider value={register}>{children}</ScopeRegistrationContext.Provider><PortalContainerProvider container={container}>{portal}</PortalContainerProvider>`（fragment 不产生 DOM）。PageRenderer 根（`portalScopeRoot`）注册其 host；nested ThemeScope 默认不注册；dialog content 内 nested PageRenderer 无 registration context 不抢占；outer root 卸载清理自身 owner 并重算/回退。无注册 fallback 与 pending 行为测试固定。导出 `ThemeScope`、`PortalContainerProvider`、`PortalScopeBridge`、`usePortalContainer` 及类型 from file + `packages/ui/src/index.ts`；若 lint 要求拆分纯 context/hook 文件，允许并记录实际文件，公共导出不变。
- [x] Fix: 全部 UI Base UI portal 调用点消费 scope，`menu`/`navigation` 同规则；保留显式 prop 优先级与 `null` 语义：
  - 通用规则：`const scopeContainer = usePortalContainer();` 顶层 hooks；wrapper 解构 `container`：`container !== undefined ? container : scopeContainer`；直接 Portal 的 Content：`container={scopeContainer}` 同时可选增加 `container?: ...` prop（解构后透传：`container !== undefined ? container : scopeContainer`）以便 scope 内显式回退/自定义容器（PopoverContent、HoverCardContent、SelectContent、ComboboxContent、DropdownMenuContent、ContextMenuContent、TooltipContent、NavigationMenu viewport 等；若某 Content 已有同名 prop 冲突按 Base UI 类型合并，保持不变）。不改 positioner/popup class、z-index、focus、动画。
  - `dialog.tsx`：`DialogPortal` 用 `container !== undefined ? container : scopeContainer`；`DialogContent` 仍传 `container={containerElement ?? undefined}`（undefined 时由 DialogPortal fallback scope，explicit element wins；因 DialogPortal 用 `!== undefined`，scope null 保留等待）；`DialogContext.containerElement`/`isContained` 不变。
  - `sheet.tsx`：`SheetPortal` 合并；`AlertDialogPortal` 合并；`drawer.tsx`：`DrawerPortal` 解构 `container` 并取 `container !== undefined ? container : (containerElement ?? scopeContainer)`，`DrawerContext.containerElement`/geometry 不变。
  - 直接 Portal 的 popover/hover-card/select/combobox/dropdown-menu（wrapper + Content）/context-menu（wrapper + Content）/tooltip/navigation-menu 全部传 scope；`menubar.tsx` 经 DropdownMenuPortal 自动获得，若检查到其他直接 portal 也补齐。不得有任何无 scope/container 的裸 `<*Primitive.Portal>` 用于产品弹层。
- [x] Fix: 实际页面集成：
  - `packages/flux-renderers-basic/src/page.tsx`：替换 `<section className={cn('nop-page', props.meta.className)} data-testid... data-cid...>` 为 `<ThemeScope as="section" portalScopeRoot className={cn('nop-page', props.meta.className)} data-testid={...} data-cid={...}>`（从 `@nop-chaos/ui` 导入 ThemeScope；关闭标签对应调整）。根 DOM 仍是 `section.nop-page` + 原 className/attrs；不改变任何子节点结构/标题/aside 逻辑；`.at-root` 等 schema className 现在就在 scope root，自动创建 portal host 并向页面子树/注册 bridge 提供容器。
  - `packages/flux-react/src/schema-renderer.tsx`：引入 `PortalScopeBridge` from `@nop-chaos/ui`，把原 `<RenderNodes .../><DialogHost/>` 两个 sibling 包为 `<PortalScopeBridge portal={<DialogHost />}><RenderNodes ... /></PortalScopeBridge>`（仍在 PageAmbientProvider 内，不改变 runtime props/slots/顺序）；PageRenderer ThemeScope host 注册后 DialogHost 的 Dialog/Drawer 自动 portal 到页面根 host；无 PageRenderer 根的 schema 保持 undefined→body。
- [x] Fix: `packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx` 与 `packages/flux-renderers-scheduling/src/shared/hooks/use-focus-trap.ts`：
  - `useFocusTrap` options 扩展 `scopeKey?: unknown`（或命名一致 dependency）并加入 effect deps，不改现有调用默认行为；barcode 顶层 `const portalContainer = usePortalContainer();`（从 `@nop-chaos/ui` 导入）；`useFocusTrap(overlayRef, open && portalContainer !== null, { scopeKey: portalContainer });`（scope 外 undefined→active open；scope pending null→false；host 就绪→true 且 effect 重跑；open 期间 container 身份切换也重建 trap）；`if (!open) return null;` 保持；`if (portalContainer === null) return null;`（等待 scope host，不落 body）；`return createPortal(overlay, portalContainer ?? document.body);`。保持其他 hooks 调用顺序无条件（Rules of Hooks），不改 overlay 内部样式/逻辑/关闭处理。
- [x] Proof: `pnpm --filter @nop-chaos/ui typecheck`、`pnpm --filter @nop-chaos/flux-renderers-basic typecheck`、`pnpm --filter @nop-chaos/flux-react typecheck`、`pnpm --filter @nop-chaos/flux-renderers-scheduling typecheck` 各 exit 0；UI/focus/flux page/dialog 现有 unit tests 无回归（tagged targeted test runs）；`pnpm --filter @nop-chaos/ui lint` exit 0。若 lint/knip/oversized/duplicate/scanner 新 hit，就地对齐修复，不新增债务。

Exit Criteria:

- [x] ThemeScope/PortalContainerProvider/PortalScopeBridge/usePortalContainer 公共 API 落地并导出；PageRenderer 根、SchemaRenderer bridge（PageRenderer host→DialogHost）与 barcode 自定义 portal 已真实接 scope；全部 UI Portal 调用点无遗漏。
- [x] 无 scope 默认 body 行为、Dialog/Drawer contained geometry、显式 container 优先级保持；无 CSS/token/视觉 class/主题值更改；Toaster 仍未改并登记 WI9。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 2 — 契约/行为/集成测试与真实浏览器定位/继承证据

Targets: `packages/ui/src/components/ui/theme-scope.test.tsx`（新增；可拆 `portal-scope-contract.test.ts`/helper，≤500 行）、`packages/ui/src/components/ui/portal-scope-contract.test.ts`（新增可）、`packages/flux-renderers-basic/src/__tests__/page-portal-scope.test.tsx`（新增或扩展现有）、`packages/flux-react/src/__tests__/schema-renderer-portal-scope.test.tsx`（新增）、`packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.test.tsx`（扩展）、`tests/e2e/flux/table-popover.flux-spec.ts`（扩展）、`tests/e2e/flux/airtable-replica-interactions.flux-spec.ts`（复用现有 evaluate 探针）

- [x] Add: `packages/ui/src/components/ui/theme-scope.test.tsx`（happy-dom/RTL；`afterEach(cleanup)`；不得用 module-top mutable Set 触发 scanner baseline；必要时拆文件保持 ≤500 行）：
  - **API/host 几何/层级契约**：ThemeScope default div 与 `as="section"` 输出正确 tag/class/data-\*/style/id/ref；host `[data-slot="theme-scope-portal-host"]` 在 root 内、`style.position === 'fixed'`、top/left 0、width/height 0、overflow visible、`zIndex === String(GLOBAL_Z_INDEX_BASELINE_VALUE - 1)`（1999）、非 `display: contents`、无 transform；root 位于 flex/grid 父容器时 host 为 fixed 脱离 flow（DOM/style 断言）；嵌套 ThemeScope 各独立 host 且最近 provider 生效。`PortalScopeBridge` ownership：只有 `portalScopeRoot` ThemeScope 注册；root host mount 后 portal slot 获得该 host；普通/带 `portalScopeRoot` 的 nested ThemeScope 在 page children 中 mount/unmount 不得替换/清空外层 root host（outermost 规则），仅当 outer root 自己 unmount 才清理/回退；portal slot 内再挂 `ThemeScope portalScopeRoot` 或 `PageRenderer` 模拟（portal slot 无 registration context）不劫持外层 host；bridge 无注册时 initial pending（null）后 effect 回退 undefined/body；mount-time open dialog 在 page scope 中不落 body。
  - **hook/provider/pending-null 行为**：无 provider `usePortalContainer() === undefined`；`PortalContainerProvider container={null}` → hook null；切换 element → element；显式 null 时打开的 Dialog/Popover 不渲染到 document.body（等待）；随后 provider container 设为 host / ThemeScope host 就绪后，弹层渲染在 host 内（DOM 断言，body 无弹层节点）。验证 scope 内初始 open 弹层最终在 host，不永久停留 body、不在 pending 时闪到 body（通过测试可控 provider 顺序断言）。
  - **全部 UI portal family 强制 live-open 矩阵**：使用实际导出的 Dialog、Sheet、AlertDialog、Drawer、Popover、Select、Combobox、DropdownMenu、ContextMenu、Tooltip、HoverCard、NavigationMenu、Menubar（经 DropdownMenuPortal）在 ThemeScope 内打开，逐一断言 popup 位于 `[data-slot="theme-scope"]` 后代且经 `theme-scope-portal-host`，不是 body 直接子级（`closest('[data-slot="theme-scope"]')` 存在、scope 外不存在）；每个 family 独立 `it`/cleanup，若某 Base UI primitive 在 happy-dom 下需要 controlled open/触发点击，测试必须实际打开对应 popup；不得跳过或用结构断言替代该 family 的 live 测试（若极端无法打开，必须与 reviewer/coordinator 阻塞讨论，不可默认降级）。同时至少一个实际 popup 的稳定标准继承属性（如 `color`/font-family 上未被 popup class 覆盖的祖先设置）断言 `getComputedStyle` 继承或对无 Tailwind class 覆盖的 descendant 断言；并用结构断言证明弹层在 host 内（CSS 继承基础）。
  - **显式优先级/contained**：`Dialog containerElement={container}` / `Drawer containerElement` 在 ThemeScope 内仍进入显式 container 且 geometry contained（复用/扩展现有 drawer/dialog 断言）；PopoverContent 等新增 `container` prop 显式指定 body/custom 时优先于 scope；`container={null}` 保持 Base UI 等待语义不落 body。
  - **自定义 createPortal/继承**：`createPortal(fixture, container)` 通过 `usePortalContainer` 在 scope 内落 host、scope 外落 body；用 ThemeScope inline style 设置 fontSize/color/fontFamily，fixture 的无 class 后代 `getComputedStyle` 继承 scope 值（不依赖未加载 Tailwind classes）。
  - **结构/负例契约**（可放 `portal-scope-contract.test.ts`）：读取 `packages/ui/src/components/ui/*.tsx` 及 barcode overlay 源，断言每个 `*Primitive.Portal` 调用均传入 `container` 表达式且该组件使用 `usePortalContainer`/wrapper，没有仅裸 Portal 无 scope 的产品调用；断言仅 barcode 一处产品 `createPortal(document.body)` 且 fallback 仅 `?? document.body`、无其它 createPortal(document.body)；负例 fixture：模拟写死 `document.body`/漏 container 的源片段会被 helper 检出；确认无未登记 portal 文件，防止新增遗漏。
- [x] Add: `packages/flux-renderers-basic/src/__tests__/page-portal-scope.test.tsx`：使用 `createBasicSchemaRenderer` + 自定义测试 renderer（含 UI Dialog/Popover）或 PageRenderer 直接用例：schema page `className:'at-root'` 根仍 `section.nop-page.at-root` 且具备 `theme-scope` root/host；从页面子树打开的弹层进入 host；scope 外/无 page 的行为保持；PageRenderer 既有 root 属性/结构测试继续通过（若断言需要按新 theme-scope 标记调整，不得弱化原覆盖）。
- [x] Add: `packages/flux-react/src/__tests__/schema-renderer-portal-scope.test.tsx`：真实 `SchemaRenderer` + page schema（`className:'at-root'`）+ `openDialog` action/button（参考 `schema-renderer-runtime-dialogs.test.tsx` 或 `schema-renderer-dialog-container.test.tsx` 的测试 harness）点击打开后断言 DialogHost 的 dialog content 位于页根 `[data-slot="theme-scope"]`/`theme-scope-portal-host` 内（不是 body 直属），验证 SchemaRenderer bridge 注册链；加入 mount-time openDialog 场景断言不落 body；关闭/卸载后清理；dialog content 内再渲染 nested `PageRenderer`/SchemaRenderer page（或 portal slot 内 nested ThemeScope 模拟）不得改变外层 host、外层 dialog 仍在外层 host；并断言无 page root 的 schema 最终 body fallback（测试需 flush passive effect/waitFor，容纳一帧 pending DialogHost）。
- [x] Add: barcode overlay scope 测试（`barcode-scanner-overlay.test.tsx`）：无 scope 原 `parentElement === document.body` 测试保留；ThemeScope 内初始 open 渲染后 overlay 位于 scope root 的 portal host 内（closest scope），**focus trap 初始化**：首个 focusable 获得焦点（waitFor）、Tab 边界循环/焦点保持（至少一个焦点断言），关闭后焦点恢复/cleanup 不残留；scope pending 期间（ThemeScope initial render context null 或 PendingProvider fixture）在 `document.body` 中不可检测到 overlay，host 就绪后才出现于 scope host（具体断言同步测试）。
- [x] Add: 真实浏览器 e2e 扩展（不增 DOM gate site）：
  - `tests/e2e/flux/table-popover.flux-spec.ts`：Case 1 打开 popover 后增加 `ft.expectWeb(ft.locator('[data-slot="theme-scope"] [data-slot="theme-scope-portal-host"] [data-slot="table-cell-popover-content"]')).toBeVisible()`；取 trigger/content `boundingBox()` 断言 content 在视口内、靠近 trigger（如与 trigger bbox 的垂直/水平距离合理、不在 (0,0)），确保 fixed host 不破坏定位；不新增 ft.evaluate/realInput/visual/axe/crossTab 调用；Case 2/3 保持。
  - `tests/e2e/flux/airtable-replica-interactions.flux-spec.ts`：在现有 `openFirstRowModal` 的唯一 `ft.evaluate` 表达式内（site 数不变）临时给 `.at-root` 设置 `--wi6-portal-probe: wi6-inherited`，断言 record modal 可见、`closest('.at-root')` 为真、`getComputedStyle(el).getPropertyValue('--wi6-portal-probe').trim() === 'wi6-inherited'`，最后 removeProperty；并在已有 case 可加 locator `.at-root [data-slot="theme-scope-portal-host"] [data-testid="airtable-record-modal"]` visible（不加 evaluate）；同一现有 evaluate 表达式内临时插入一个与 host 同 stacking context 的页面 chrome barrier（作为 `.at-root` root 的 child、`position:fixed; inset:0; z-index:50`），断言 record modal 中心点 `document.elementFromPoint` 位于 modal 内（证明 host z-index 1999 覆盖同 context legacy chrome z-50），随后移除 barrier；保持现有测试断言/行为。
- [x] Add: owner-doc sync lightweight assertions (Phase 3 docs landed before this proof): theme-compat contains `## Portal Theme Scope Inheritance (M1-WI6)`, `ThemeScope`, `PortalContainerProvider`, `usePortalContainer`, `containerElement`, fixed host/constraint phrases；renderer-runtime contains `Portal Theme Scope Inheritance (M1-WI6)` + bridge/PageRenderer notes；audit snapshot exists with portal inventory/Toaster residual. 不锁长段落。
- [x] Proof: `pnpm --filter @nop-chaos/ui exec vitest run src/components/ui/theme-scope.test.tsx src/components/ui/portal-scope-contract.test.ts`（若拆文件按实际路径）exit 0；`pnpm --filter @nop-chaos/flux-renderers-basic exec vitest run src/__tests__/page-portal-scope.test.tsx` exit 0；`pnpm --filter @nop-chaos/flux-react exec vitest run src/__tests__/schema-renderer-portal-scope.test.tsx` exit 0；`pnpm --filter @nop-chaos/flux-renderers-scheduling exec vitest run src/barcode-input/barcode-scanner-overlay.test.tsx` exit 0；负例证明结构契约有效；owner-doc 断言在 Phase 3 文档落盘后全绿（同一 closure slice）。

Exit Criteria:

- [x] API/host 几何、provider pending-null、全部 13 portal families live-open 矩阵、PageRenderer、SchemaRenderer bridge→DialogHost、barcode scope+focus、结构契约/负例、owner-doc sync 全绿；没有一个 family 被静默跳过。
- [x] 真实浏览器 table-popover 定位/scope 断言与 airtable `.at-root` custom-property 继承断言实现且 e2e specs 通过；DOM assertion gate baseline 不变且 gate exit0。
- [x] `docs/logs/` updated — 聚合在 Phase 3 条目。

## Phase 3 — Owner docs、审计快照与日志

Targets: `docs/architecture/theme-compatibility.md`、`docs/architecture/renderer-runtime.md`、`docs/audits/style-system-refactor/wi6-portal-theme-scope.md`、`docs/logs/2026/12-18.md`

- [x] Add: `docs/architecture/theme-compatibility.md` 新增 “Portal Theme Scope Inheritance (M1-WI6)” 节：body portal 丢 scope 问题；公共 API `ThemeScope`（含 `as="section"`、`portalScopeRoot`、root host fixed zero-size/z-index 1999 非 display:contents、root 几何约束不得 transform/filter/perspective/contain/will-change 等）、`PortalContainerProvider`、`PortalScopeBridge`（ownership/outermost/nested/portal-slot 隔离/pending→fallback 语义给 sibling DialogHost）、`usePortalContainer` 语义（undefined/null/element）；页面/皮肤用法（JSON `.at-root` 由 PageRenderer 自动成为 scope，无需 TSX wrapper、无需 `.xx-dialog` 复制；host/page 自定义根用 ThemeScope/Provider）；嵌套最近 scope；固定定位 host 为何不占 flow/不挡定位（absolute positioner viewport 原点）及显式 stacking 契约（host z-index 1999 overlay band floor、legacy chrome 下/Toaster 上、host 内 useGlobalZIndex 排序、跨 host 边界交 WI9）；显式 `container`/`containerElement` 优先级 / `container={null}` pending / Popover 等 Content 新增可选 container；Dialog/Drawer contained geometry 不变；无 scope body 兼容；自定义 createPortal 用 hook（barcode 示例、focus trap active 需等 scope）；PageRenderer + SchemaRenderer bridge 调用链；Toaster/sonner 残余 WI9；边界/迁移 WI14 删除 `.at-dialog` 重复；与 WI3/WI4/WI5 契约关系。
- [x] Add: `docs/architecture/renderer-runtime.md` 新增 “Portal Theme Scope Inheritance (M1-WI6)” 小节：PageRenderer 根为 ThemeScope、SchemaRenderer `<PortalScopeBridge portal={<DialogHost/>}>` 传递 page host、runtime/schema/actions 无 API 改动、自定义 renderer portal 规则（usePortalContainer，scope null 等待，body 只在 undefined fallback）；barcode overlay 已迁；其它 designer/domain roots 与页面 `.at-dialog` 清理交 WI9/WI14。
- [x] Add: `docs/audits/style-system-refactor/wi6-portal-theme-scope.md`：决策与证据——API/context/bridge 设计、host fixed-zero-size 几何策略与约束、portal 调用点 12 文件 + menubar + barcode inventory/优先级、PageRenderer/SchemaRenderer 实际集成、全部 live-open matrix/结构契约/负例、barcode focus trap 修复（scopeKey dependency）与测试、bridge ownership/nested PageRenderer/pending-fallback 测试、真实浏览器 e2e（table-popover bbox/scope、airtable --wi6-portal-probe 继承 + elementFromPoint z-50 chrome barrier）runIds/results、WI1 visual compare runIds + 两张已批准 PNG 的 old/new hash（其余 no PNG change）、WI2 指标不变 `2465/46/93/2375/2602/0/0`、Toaster WI9 残余、WI14 handoff、残余风险（scope root containing block 约束、未迁 domain roots）。
- [x] Add: `docs/logs/2026/12-18.md` 顶部新增 `## style-system-refactor M1-WI6 …` 聚合条目（date title 后、WI5 前）：API/实际集成/测试/e2e/验证 exit code、record-note/lesson 评估。
- [x] Decision: 交付前 executor 对 changed md/json/css 执行 prettier、changed ts/tsx eslint --fix；coordinator 写完 receipt 后再 prettier-check；不绕过 hook。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi6-portal-theme-scope.md` exit 0（除预期未完成项外无结构错误）；文档 API/portal 清单与实际改动一致；owner-doc sync tests 通过。

Exit Criteria:

- [x] 两份 owner docs 完整、不矛盾、明确 WI9/WI14 交接；审计快照/日志/真实浏览器证据齐全，API/portal 清单与源码一致。
- [x] Toaster 残余、scope root 几何约束、未迁 roots/`.at-dialog` 均登记；无未登记 in-scope 剩余项；计划不写 roadmap tick（post-closure 见 Delivery Coordination）。
- [x] 并发 flux-guide/knip/skills 改动未纳入交付。

## Phase 4 — 仓库验证与交付准备

Targets: `docs/plans/style-system-refactor/m1-wi6-portal-theme-scope.md`、本次交付文件集

- [x] Proof: `pnpm typecheck` exit 0。
- [x] Proof: `pnpm build` exit 0（UI/flux-react/flux-renderers-basic/scheduling 产物更新；无 CSS/token 产物变化）。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm test` exit 0（含所有新增/扩展单测、PageRenderer/SchemaRenderer bridge/barcode focus 测试；若既有 flake 反复确认，不掩盖）。
- [x] Proof: `pnpm check` exit 0（run `wi6-coord-20261218-check`）。外部前置：concurrent commit `e4b9172a5` 使 `flux-test-server` `--spec` 的 `specs`/`spec` 字段失配并在重建 dist 后唯一打破 `flux-share-staging.test.ts`；coordinator 作一行外部 hotfix `packages/flux-test-server/src/cli.ts:448 collectSpecFiles({ spec: args.specs, dir: args.dir })`（不属 WI6 功能面，纳入交付并在审计/日志披露），flux-test-server typecheck/build/test exit0 后 `pnpm check` 全绿；其余 WI2 ratchet/scanner/duplicates/knip/wiring/oversized/e2e DOM gate/check:test-barrels 均通过。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+ `--json`）exit 0 且指标保持 `2465/46/93/2375/2602/0/0`（无 baseline 改动；无 CSS 改动）。
- [x] Proof: `node scripts/check-e2e-dom-assertion-gate.mjs` exit 0（baseline 未增）；`portal-e2e` 真实浏览器：table-popover 与 airtable-replica-interactions 两 spec exit 0（`--dir _tmp/wi6-specs-portal` 仅放两 spec 的 symlink，`--base-url http://127.0.0.1:4176`；此前 `--spec` 单飞 run 亦已 exit 0）；记录 runIds/结果。
- [x] Proof: 视觉基线 compare exit 0：`style-system-baseline` 与 `airtable-replica-visual`（`--dir _tmp/wi6-specs-*` 仅放目标 spec，`--base-url http://127.0.0.1:4176 --visual compare`）；**仅允许并记录两张 coordinator 批准的 PNG 更新**（`mobile-pda.png` stale baseline correction、`case05-record-modal.png` 已批准提升）；不改阈值/现有页面 CSS；其余 32 个 style tag 与其它 PNG byte-identical。
- [x] Proof: `git status --short`/`git diff --name-only` 核对交付路径：本计划、theme-scope 源/context 拆分（如有）、UI index、12 个 portal wiring 文件、PageRenderer/SchemaRenderer/barcode overlay、UI/page/renderer/barcode tests(+helper)、e2e 两 spec 修改、barcode scope 测试拆分文件、两张已批准 baseline PNG、`docs/testing/focus-management-ledger.md`（新 UI 源生成的同步行）、`docs/testing/e2e-baseline-ledger.md`、owner/audit docs、daily log（roadmap tick 由 coordinator closure 后写）；不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`zz-flux-guide-probe.test.tsx`；另含 coordinator 外部前置 hotfix `packages/flux-test-server/src/cli.ts`（一行 `--spec` 参数修复，已在审计/日志披露）。

Exit Criteria:

- [x] frontmatter `verify` 每个 key（含 portal-e2e）在 `## Verification` 有 exit=0 pass 行（payload 后缀由 coordinator 在 snapshot 后写入）。
- [x] Phase 1–4 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载，不混入计数域）。
- [x] 无未登记的 in-scope 剩余项；deferred 写清分类、不阻塞理由、successor。

## Delivery Coordination (outside counting domain)

- post-closure（closure accepted 之后、commit 之前）：coordinator 将 roadmap M1-WI6 的 `[ ]` 改为 `[x]`（唯一 roadmap 写入；commit-plan 的 roadmap tick 是 finalization metadata，不进入 payload），然后执行 `node tools/commit-plan.mjs --snapshot ...`、写入 `- payload <sha> base=<sha> paths=[...]`、给所有 pass 行加 `payload=<sha>`、写 closure accepted `payload=<sha> ownership=whole-files`、再次 snapshot 确认固定点后 `--commit`。hook 若再改文档则按 WI1 先例 reset/重新审计，不绕过 hook。该段为交付说明，不是 Phase 复选计数。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`zz-flux-guide-probe.test.tsx`；共享工作树并发改动以显式路径白名单交付。

## Draft Review Record

- dispatch review #review-20261218-m1-wi6-portal-theme-scope-plan-1-7b2e5d94 to wi6-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi6-portal-theme-scope-plan-1-7b2e5d94
  采纳：barcode focus trap active 依赖 portalContainer 就绪 + 焦点测试；portal host 改 fixed zero-size 脱离 flow/作为 absolute positioner viewport 原点，不用 display:contents，文档写 root containing block 约束并加真实浏览器定位断言；实际页面集成——PageRenderer 根改 ThemeScope as="section"，SchemaRenderer 用 PortalScopeBridge 把 PageRenderer 注册 host 传给兄弟 DialogHost，复刻页 JSON `.at-root` 自动 scope；新增真实浏览器 e2e（table-popover scoped locator+boundingBox、airtable 复用现有 evaluate 注入 --wi6-portal-probe 验证 `.at-root` 继承，DOM gate site 不增）；新增 PortalContainerProvider、pending null 测试、全部 portal family 强制 live-open 矩阵；新增 Content 可选 container prop 优先/回退；环境继承断言不再依赖 happy-dom popup text-sm 假象，使用无 class fixture + 真实浏览器；Phase 1 声明额外 owner-doc carve-out 仅为 theme-compat portal 节。
- dispatch review #review-20261218-m1-wi6-portal-theme-scope-plan-2-5c8a4e76 to wi6-draft-reviewer
- 2026-12-18：iteration 2，共识 changes-required #review-20261218-m1-wi6-portal-theme-scope-plan-2-5c8a4e76
  采纳：PortalScopeBridge ownership—`portalScopeRoot` 显式注册、每实例 owner token、outermost（root 包含关系）选择、identity-checked 注销、registration context 只包 children 不包 portal slot、bridge 初值 null pending + 无注册 effect 回退 undefined；nested ThemeScope/PageRenderer 不再抢占；host 显式 z-index 1999（GLOBAL_Z_INDEX_BASELINE_VALUE-1）stacking 契约并加 airtable 现有 evaluate 内 elementFromPoint z-50 barrier 真实浏览器校验；mount-time openDialog 不落 body 测试；barcode focus trap 加 scopeKey 依赖处理 container 身份变化。
- dispatch review #review-20261218-m1-wi6-portal-theme-scope-plan-3-1e6c9a52 to wi6-draft-reviewer
- 2026-12-18：iteration 3，共识 pass #review-20261218-m1-wi6-portal-theme-scope-plan-3-1e6c9a52

## Verification

- pass plan-status wi6-exec-20261218-plan-status exit=0
- pass typecheck wi6-exec-20261218-typecheck exit=0
- pass build wi6-exec-20261218-build exit=0
- pass lint wi6-exec-20261218-lint exit=0
- pass test wi6-exec-20261218-test exit=0
- pass check wi6-coord-20261218-check exit=0
- pass style-ratchet wi6-exec-20261218-style-ratchet exit=0
- pass baseline-compare wi6-exec-20261218-baseline-compare exit=0
- pass portal-e2e wi6-exec-20261218-portal-e2e exit=0
- 运行证据：`pnpm typecheck` exit 0（49/49 tasks）；`pnpm build` exit 0（49/49）；`pnpm lint` exit 0（49/49）；`pnpm test` exit 0（93/93 tasks；2181 passed files + 2 skipped files = 2183；18731 passed tests + 4 skipped = 18735）；`pnpm check` 初次在 concurrent commit `e4b9172a5` 后 exit 1（仅 flux-share-staging 4 failures，见下），coordinator 外部前置 hotfix 后 exit 0（运行 `wi6-coord-20261218-check`）；`node scripts/check-style-system-ratchet.mjs` 与 `--json` exit 0，指标 `2465/46/93/2375/2602/0/0`（无 baseline 修改、无 CSS 改动）。
- `check` 修复记录：concurrent commit `e4b9172a5`（2026-12-18 08:09）在 `packages/flux-test-server/src/cli.ts` 产 `args.specs` 而 `collectSpecFiles` 读 `args.spec`，重建 dist 后仅 `scripts/__tests__/flux-share-staging.test.ts` 4 tests 失败；coordinator 应用一行外部前置 hotfix `collectSpecFiles({ spec: args.specs, dir: args.dir })`（仅该文件，其余 flux-test-server source/dist 不改），`pnpm --filter @nop-chaos/flux-test-server typecheck/build/test` exit 0，随后 `pnpm check` exit 0（run `wi6-coord-20261218-check`，49 files/369 tests passed + 2 skipped）。
- 定向测试：`theme-scope.test.tsx` 14 + `portal-scope-matrix.test.tsx` 28 + `portal-scope-contract.test.ts` 8 = 50；`page-portal-scope.test.tsx` 3；`schema-renderer-portal-scope.test.tsx` 5；`barcode-scanner-overlay.test.tsx` 19 + `barcode-scanner-overlay-scope.test.tsx` 3 = 22（全部 exit 0）。
- 真实浏览器 e2e（fresh managed dev server `http://127.0.0.1:4176`，`--dir` symlink 仅目标 spec，`--base-url`）：portal-e2e run `2026-12-18T00-24-18-718Z-airtable-replica-interactions`（table-popover + airtable-replica-interactions，2 passed / 0 failed）exit 0；此前单飞 run：table-popover `2026-12-17T23-36-28-939Z-table-popover`、airtable `2026-12-17T23-57-30-426Z-airtable-replica-interactions`。DOM gate exit 0，baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}` 未增。
- 视觉 compare（未改阈值/页面 CSS）：`style-system-baseline` run `2026-12-18T00-23-04-285Z-style-system-baseline` exit 0；`airtable-replica-visual` run `2026-12-18T00-23-57-244Z-airtable-replica-visual` exit 0。仅两张 coordinator 批准 PNG 更新：`mobile-pda.png` old sha256 `37f431f9083ac30460e5ae481746ab0b6e1970afcd9a5a8f91afc088b16db366` → new `0e8afb9f7b1f748f094e083a7ed7b13be9f34e950c3375e394e5789817623c8c`（stale baseline correction：HEAD 既有 `.repl-wms-scroll` 源码布局 `f2bf3aacd`；clean HEAD fresh server 复现同 diff）；`case05-record-modal.png` old `a147641bcb56777bc0ed298842d60e83efd66843331912992db7c98a415ab1b7` → new `96893c179f0ccbbdca068d783d74400d3097491764a855b7317738c6eaeb6744`（已批准提升：dialog portal 继承 `.at-root` font-family，diffRatio=0.024791）。其它 style tag 与 PNG byte-identical（误写的 5 张已逐张 revert；仅 2 张 status 变更）。
- 执行环境备注：共享 dev server 4175 的 Vite transform 为 stale（curl 无 `ThemeScope`/`portalScopeRoot`）；fresh 4176 验证。HEAD 的 `flux-test-server` CLI `--spec` 回归（`parseArgs` 产 `specs`，`collectSpecFiles` 读 `spec`）在重建 dist 后暴露：全目录会被执行；最终 verify 用 `--dir _tmp/wi6-specs-*`（仅目标 spec symlink）绕开，未改 `flux-test-server` 源码。

## Execution

- Executor: wi6-executor
- 执行说明：按 active 计划 Phase 1–4 执行并勾选计数域；未 commit/stage，未勾 roadmap，未改 Draft Review Record / Closure，未触碰 `flux-guide/**`、`knip.json` 并发 hunk、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`zz-flux-guide-probe.test.tsx`。
- 实际实现：`theme-scope.tsx` 单文件（`ThemeScope`/`PortalContainerProvider`/`PortalScopeBridge`/`usePortalContainer` + 类型，未拆 context 文件）；全部 12 Portal 文件 + menubar 经 wrapper 消费 scope；`PageRenderer` 根 ThemeScope as section；`SchemaRenderer` PortalScopeBridge；barcode `usePortalContainer` + `useFocusTrap` scopeKey。`useFocusTrap` 保留原默认行为。所有新增测试与偏差见审计 §4。
- 测试拆分：barcode scope/focus 用例为保持 500 行预算拆至同目录 `barcode-scanner-overlay-scope.test.tsx`（3 tests；原文件 19 保持）；新增 UI 源让 `docs/testing/focus-management-ledger.md` 生成同步一条 `theme-scope` 行（`build-focus-ledger.mjs --update`）。
- 视觉 baseline（coordinator 决定，2026-12-18）：仅批准更新 `mobile-pda.png`（stale baseline correction；HEAD 既有 `f2bf3aacd` .repl-wms-scroll 布局）与 `case05-record-modal.png`（已批准提升；dialog portal 继承 `.at-root` font-family/tokens，diffRatio 0.024791）。`--visual write` 需按目标 spec 单独执行；全目录 write 误写 5 张无关 style tag 已 `git checkout` revert，最终 status 仅 2 张 PNG。`docs/testing/e2e-baseline-ledger.md` 已追加 2026-12-18 目击条目（WI16 ledger 承接）。
- e2e 测试稳定性（测试文件内，保留全部断言、DOM gate site 数不变）：`airtable-replica-interactions` 既有唯一 `openFirstRowModal` evaluate 在 modal 未可见时把被滚动裁切的 `airtable-row-expand` `scrollIntoView` 后再重试（clean HEAD 同样因 clipped button 失败、真实 click 未到按钮）；后续补 `ignoreConsoleErrors` 仅放行 updateMiss 预期 `[showcase] action error ... Request failed (status=1)`，并在 fill/modal 后加小 sleep 保证 React 提交。原 spec 既有 `expectNoPageErrors` 全部保留。环境/CLI 备注见 Verification。
- check 备注：外部 concurrent commit `e4b9172a5` 的 `flux-test-server` `specs`/`spec` 字段失配由 coordinator 在 `packages/flux-test-server/src/cli.ts` 做一行前置 hotfix 修复并纳入交付；该文件不属 WI6 功能面、不改变 portal 行为，修复后 typecheck/build/test/`pnpm check` 全绿；其余 worktree 并发改动未纳入 payload。
- record-note 评估：无需 `docs/bugs/`（无新产品缺陷，baseline 为 stale artifact + 已批准提升）；无需 `docs/lessons/`（`--spec` 与 `--dir` 的 HEAD CLI 回归已在本计划/审计记录）。

## Deferred But Adjudicated

### Sonner `Toaster` internal portal scope inheritance

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: `Toaster` wraps Sonner, whose public `ToasterProps` exposes no `container` prop (verified live types); WI6 delivers scope capability for all Base UI portals, PageRenderer/SchemaRenderer integration, and custom barcode renderer portal, and records Toaster as WI9 handoff. Existing Sonner styling/toasts remain unchanged and tested; no regression.
- Successor Required: yes — WI9 overlay convergence evaluates a scope-aware toast host/container or documents Sonner-owned theming boundary.
