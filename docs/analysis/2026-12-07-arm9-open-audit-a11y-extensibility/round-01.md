# arm9 MA2.2 开放式对抗审查 — Round 01（无障碍用户视角：键盘可达性）

> 执行：2026-12-07 · 视角：无障碍用户（只用键盘/屏幕阅读器什么操作无法完成）+ 源码信号切入（role=/aria-/tabIndex/onKeyDown 缺失模式、focus trap、Esc 关闭），不做逐页走查（MA3 范围）。
> 去重基线：已扫 arm5 MA3.4 mobile-gesture-uiux、arm7/arm8 open-audit 目录、arm8-index Deferred 区。命中历史裁决 `P1-MA3.4-002`（image-viewer 模态死锁，已修复）——本轮报告的是其**同族未修 residual**，非重开。

---

## R1-1（P1 候选）：mobile 弹层遮罩的"死键盘"惯用法 —— Esc/Enter 处理器挂在 tabIndex={-1} 的元素上，键盘路径不可达

- **在哪里**：
  - `packages/flux-renderers-mobile/src/number-keyboard.tsx:120-130`（mask：`role="button"` + `tabIndex={-1}` + `onKeyDown` Esc/Enter→cancel）
  - `packages/flux-renderers-mobile/src/wheel-picker-popup.tsx:33-39`（同一惯用法逐字复制）
  - `packages/flux-renderers-mobile/src/action-sheet.tsx:110-118`（同一惯用法，加 `closeOnMask` 门控）
  - `packages/flux-renderers-mobile/src/image-viewer.tsx:270-276`（关闭钮同惯用法；其 Esc 已由 `:103` 的 window 监听兜住）
- **是什么**：三个弹层的遮罩元素声明了 `onKeyDown`（Escape/Enter 关闭），但同一元素 `tabIndex={-1}`，永远不可能获得键盘焦点——该 keydown 处理器是**不可达死代码**。同时这三个弹层本体均无 `role="dialog"`/`aria-modal`/focus trap（对比：`barcode-scanner-overlay` 使用 `shared/hooks/use-focus-trap`，`image-viewer` 在 arm5 P1-MA3.4-002 修复后具备 dialog 语义 + window Esc）。number-keyboard 是 `position:fixed; inset:0` 的全屏覆盖层，打开后焦点仍停留在被遮挡的页面内容上，Tab 会在不可见元素间游走；数字键本身是原生 `<button>` 可 Tab，但用户 Tab 进来之前要先穿过整页被遮挡内容。
- **为什么值得关心**：arm5 已裁定同族问题（P1-MA3.4-002 image-viewer）必须用 dialog 语义 + window Esc 修复，且修复只落在 image-viewer 一处；三个同族兄弟保留了**看似支持键盘、实则永远不触发**的代码。这比"完全没有"更糟：(a) 阅读者（人和 lint）以为 Esc 关闭已实现；(b) 键盘用户在 wheel-picker/action-sheet 上完全无法取消——遮罩不可达、面板内若无取消钮则只能靠数据副作用退出；(c) 它是一个**可复制的坏模板**——下一个 mobile 弹层（现有 6+ 个 overlay）大概率继续照抄。机制上本应由 image-viewer 修复时建立共享的 `useFocusTrap`/`useOverlaySemantics` hook（仓库里已存在 `shared/hooks/use-focus-trap.ts`）并同族清扫，实际只修了单点。
- **信心**：确定（代码事实直接可验；未做浏览器实测，但 `tabIndex={-1}` 元素不入 tab 序是 DOM 规范行为）。
- **发现来源视角**：无障碍用户。
- **即时通道候选**：keyboard 用户在 action-sheet / wheel-picker-popup 无法 Esc 取消 = 核心取消回路对键盘断裂，且属已裁决 P1 的同族未修 residual。

## R1-2（P2）：可访问命名（accessible name）契约缺失——约 307 处 aria-label 手写 `String(props.props.label ?? name) || X`，回退语义漂移

- **在哪里**：全 renderer 面 grep `aria-label` 约 307 处（`packages/flux-renderers-form/src/renderers/*`、`flux-renderers-form-advanced`、`flux-renderers-data` 等）。典型样本：`input-choice-renderers.tsx:548`、`signature-renderer.tsx:316`、`verification-code-renderer.tsx:87`、`textarea-renderer.tsx:133`、`org/region-renderer.tsx:102`。
- **是什么**：`flux-core` 的 `BaseSchema`/renderer authoring contract（`renderer-prop-contracts.ts`、`renderer-authoring-contract.ts`）定义了 prop/event/scope 契约，但**没有任何 accessible-name 契约**——没有 `ariaLabel` prop，也没有"交互式 renderer 必须有可访问命名"的门禁。每个 renderer 各自手写命名表达式，回退策略至少三种并存：`|| t('...')`（i18n 兜底）、`|| undefined`（无名）、`|| placeholder`（拿占位符当名字）。前两种同一仓库内语义不同：同样无 label 的两个字段，一个读屏报"签名"，另一个什么都不报。
- **为什么值得关心**：下一个合理需求（"全部交互控件 WCAG 2.1 AA 可访问命名达标"）到来时，没有单点可改——必须逐个摸 307 处，且每处的回退正确性要人肉判断；同时今天的漂移已经产生实际可观测的不一致（无名字段的读屏体验依赖 renderer 作者是谁）。这正是"模式再多用三次就会变成维护灾难"的形状：现在约 307 次。机制上本应在 authoring contract 层提供统一 `resolveAccessibleName(label, name, fallback)` 或在 FieldFrame 层集中注入 `aria-labelledby`（form 面已有 `aria-describedby` 集中接线先例，`form.tsx:654` aria-live 说明框架层做这件事是可行的）。
- **信心**：确定（数量与回退差异 grep 可验；"是否所有 307 处都属交互控件"未逐一核，总量级可信）。

## R1-3（P2）：floating-bubble 的 click 事件只挂在 touch 事件链上——鼠标与键盘用户的主操作完全不可达

- **在哪里**：`packages/flux-renderers-mobile/src/floating-bubble.tsx:144-159, 172-204`。
- **是什么**：气泡的 `events.onClick` 派发只发生在 `onTouchEnd`（`!gesture.moved` 分支）。根元素无 `onClick`、无 `role`、无 `tabIndex`、无 `onKeyDown`、无 `aria-label`——鼠标点击不派发任何事件（合成 click 不会走 touchEnd 分支），键盘无法聚焦，读屏报不出任何角色/名称。对比同族：`floating-panel.tsx:239` 在 arm5 裁决后补了 collapse/expand 的 aria-label 按钮；`notice-bar.tsx:235-237` 用 `role="button"+tabIndex+onKeyDown` 修复了同类问题（且注释点名 kanban 同病兄弟）。floating-bubble 是该族中唯一**主事件通道本身**（而非仅辅助拖拽）touch-only 的成员。
- **为什么值得关心**：mobile 包在桌面浏览器/playground 同样可渲染；schema 作者给 bubble 配了 onClick 动作后，桌面端点击无响应是用户可直接感知的功能断裂，而键盘/读屏则完全无法使用该功能。arm5 MA3.4 的页面级走查覆盖了 floating-panel 与 image-viewer，但 floating-bubble 的"事件通道 touch-only"这一根因层面未被该轮记录——这是已裁决家族的新实例、新根因（不是拖拽 a11y，是事件派生面）。
- **信心**：很可能（代码事实确定；唯一保留是"产品是否明确定位 floating-bubble 为纯移动触屏组件"——即便如此，schema 声明的 onClick 事件在非 touch 指针下静默失效也应是文档化的契约而非偶然）。
- **发现来源视角**：无障碍用户。

## R1-4（P3）：index-bar 纯 pointer 命中（elementFromPoint），键盘加速通道缺失

- **在哪里**：`packages/flux-renderers-mobile/src/index-bar.tsx`（208 行，全文无 role/aria/tabIndex/onKeyDown/onClick）。
- **是什么**：字母索引侧栏通过 touchmove + `document.elementFromPoint` 命中选键，键盘/读屏无任何替代路径。作为列表导航加速器，其目标列表本身通常仍可键盘滚动，故影响低于 R1-3；但 WAI-ARIA APG 的列表快捷导航模式期望键盘等价物（如聚焦时上下箭头选键）。
- **为什么值得关心**：低severity但与 R1-1/R1-3 合并看呈现同一签名：mobile 包内"指针即唯一输入"的组件族无统一键盘策略钩子（对比 notice-bar/kanban 已建立的 `role=button+tabIndex+onKeyDown` 修复模式未被推广到 pointer-only 组件）。未来若增加 mobile 包桌面自适应需求，这族都要逐个补。
- **信心**：确定（代码事实）；影响定级 P3（加速器性质）。
