# Surface Lifecycle Callbacks And Owner-Scoped Refresh

## Purpose

本文档定义 surface family（`dialog` / `drawer` / future `sheet`）的生命周期回调机制，以及配套的 owner-scoped 刷新动作。用它回答：

- `openDialog` / `openDrawer` 如何在 owner 侧响应 surface 内部的事件（form 提交成功/失败、surface 关闭）
- surface 关闭或提交后如何刷新外层数据源 / CRUD，**且不要求 schema 作者知道外层组件的 id / name**
- callback 的执行 scope 为什么必须是 owner，而不是 surface child scope
- 新增 `refreshNearest` 与现有 `refreshTable` / `refreshSource` / `component:refresh` 的分工
- callback 与 `messages` / `onError` 链的关系（callback 是补充，不是替代）

## Position

- `docs/architecture/surface-owner.md` 拥有 surface family 的 owner taxonomy、runtime 模型、stacking 规则、scope 初始化规则。
- 本文只收口 surface lifecycle callback 的窄规则和 owner-scoped refresh 动作。
- `docs/architecture/action-algebra-formal-spec.md` / `docs/architecture/action-scope-and-imports.md` 拥有 action 通用语义；本文档定义的 callback 和 `refreshNearest` 服从那些通用规则，不在此重述。
- `flux-guide/design-patterns/page-dialog-drawer.md` 与 `flux-guide/design-patterns/crud.md` 提供 authoring 视角的范例，与本文档对齐。

## Core Claim

Surface lifecycle callback 是 **owner-side reaction**，不是 surface 内部 event bus。

这条核心 claim 决定了下面所有规则：

- callback 的字段位置在 `openDialog` / `openDrawer` 的 `args` 上（owner 视角声明），**不在 surface body 内部**
- callback 的 dispatch ctx 是 owner ctx（用 surface 打开时保存的 owner runtime / scope / node 引用重建），**不是 surface child scope**
- callback 内执行的 action 默认面向 owner（如 `refreshNearest` 从 owner scope 开始向上查找），而不是面向 surface body

## Lifecycle Hook Schema

`OpenDialogActionSchema.args` / `OpenDrawerActionSchema.args` 在原有的 `title` / `size` / `data` / `body` / `header` / `footer` / `actions` 等字段之外，新增三个可选 callback 字段：

```ts
export interface OpenDialogActionSchema extends ActionShapeFields {
  action: 'openDialog';
  args: {
    title?: string;
    size?: string;
    data?: object;
    body: SchemaInput;
    // ... 现有 surface 字段 ...

    // ── lifecycle callbacks（owner scope 执行） ──
    onClose?: ActionSchema | ActionSchema[];
    onSubmitSuccess?: ActionSchema | ActionSchema[];
    onSubmitError?: ActionSchema | ActionSchema[];
    // ── 提交成功后自动关闭（AMIS closeOnSubmit 语义） ──
    closeOnSubmit?: boolean;
  };
}
```

| 字段              | 触发时机                                                                                                    | `$formData` | `$result`       | `$hook`            | 典型用途                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ----------- | --------------- | ------------------ | ------------------------------------------------------- |
| `onClose`         | surface 被关闭时（任意路径：手动关闭、`closeSurface` action、ESC、outside click、`closeOnSubmit` 自动关闭） | ✗           | ✗               | `'close'`          | 关闭后刷新列表、清理临时状态                            |
| `onSubmitSuccess` | surface body 内的 form submit ajax 返回成功后                                                               | ✓           | ✓ ajax response | `'submit:success'` | 提交成功后刷新列表、自定义副作用（导航、上报、关闭）    |
| `onSubmitError`   | surface body 内的 form submit ajax 返回失败后                                                               | ✓           | ✓ error payload | `'submit:error'`   | 自定义错误恢复（重置字段、跳转错误页、上报埋点）        |
| `closeOnSubmit`   | 默认 `false`；`true` 时在 `submit:success` 的 onSubmitSuccess hook 跑完后自动关闭                           | ✗           | ✗               | ✗                  | 提交成功自动关闭（按钮与 Enter 提交均生效），推荐主路径 |

> **`closeOnSubmit` 语义**：开关字段，非 callback。`true` 时关闭决策只绑定提交成功——先跑 `onSubmitSuccess`（owner 侧刷新等副作用）再关闭；`submit:error` 不关闭；hook 失败（`{ok:false}` 或抛错）不改变关闭决策（见 §Hook Error Semantics）。自动关闭路径同样触发 `onClose`（fire-and-forget），见 §Close Hook。

三个字段都是可选。不写就没有 callback，surface 行为与没有 lifecycle callback 时完全一致。

> **字段命名说明**：上表的 schema 字段名（作者视角）是 `onClose` / `onSubmitSuccess` / `onSubmitError`。runtime 内部存储为 `entry.onCloseNodes` / `entry.onSubmitSuccessNodes` / `entry.onSubmitErrorNodes`（类型 `ActionSchema | ActionSchema[]`，dispatch 时经 `runtime.dispatch` 编译执行，不预编译为 `ActionNode[]`），与现有 `entry.onClose`（function 类型，declarative surface 专用）共存。详见 §Hook Triggering Semantics。

## Form Submit Scope

surface body 内可能存在多个 form。常见场景：

- **dialog 内搜索 form + 编辑 form**：搜索 form 的 submit 不应触发外部刷新
- **主 form + 子 form**（combo / object-field / array-field 内嵌）：子 form 的 submit 是局部行为
- **多 step form**：每个 step 可能各自是独立 form

为了让 surface callback 只响应"主提交 form"的 submit，form schema 引入 `submitScope` 字段：

```ts
export interface FormSchema extends BoundFieldSchemaBase {
  // ...
  /**
   * 提交作用域。决定 form 提交后是否触发所在 surface 的 callback。
   *
   * - 'local' (默认): 只触发 form 自己的 lifecycle handler（onSubmitSuccess / onSubmitError）
   * - 'surface': 同时触发所在 surface 的 onSubmitSuccess / onSubmitError callback（在 owner ctx 执行）。
   *   此外，form mount 时自动注册到 surface 的 `surfaceForm` 字段，使 surface footer 中的
   *   action 按钮（如 `submitForm`）能零参数定位该 form。
   *
   * 多 form surface 场景（dialog 内搜索 form + 编辑 form）只在主 form 上设 'surface'。
   * 单 form surface 场景建议仍显式声明，消除歧义。
   */
  submitScope?: 'local' | 'surface';
}
```

### 为什么是 form 字段，不是 action 字段

候选方案是在 ajax/submitAction 上加开关（如 `triggersSurfaceCallback: false`）。这种做法被否决，理由：

- **破坏 action 与上下文的独立性**：ajax action 设计上应处处可复用，给它加 surface 概念会让 action 与 surface 耦合
- **多 submit 路径要重复配置**：一个 form 可能既有 ajax 又有其他 action，逐个开关易漏
- **form 是 lifecycle 概念的天然载体**：form 本来就有 lifecycle handler（`onSubmitSuccess` / `onSubmitError`），在 form 上声明 lifecycle 范围语义自洽

### Single-Form Default

> **Status: planned, not yet implemented.** Flux 当前没有 schema-level 校验或自动提升。`submitScope` 默认 `'local'`，必须显式声明 `'surface'` 才触发 surface callback。

设计意图（待实现）：surface body 内**只有一个 form** 且未显式设 `submitScope` 时，编译期自动视为 `'surface'` + 输出 warning（建议显式声明）。

理由：

- 老 schema（单 form dialog）默认就能用 surface callback，不破坏现有写法
- 多 form 场景必须显式区分，避免歧义

**实现依赖**：schema validator（`packages/flux-core/src/schema-validator/` 或同级），与现有 schema 校验同层。flux 当前没有 runtime schema validator（详见 `docs/plans/2026-07-28-1430-surface-lifecycle-callbacks.md` §Deferred But Adjudicated）。在 schema validator 落地前，作者必须在主提交 form 上显式写 `submitScope: 'surface'`。

### Multi-Form Validation

> **Status: planned, not yet implemented.**

设计意图（待实现）：同一 surface body 内最多一个 form 设 `submitScope: 'surface'`。多个时编译期报错：

```
schema-validation-error: at most one form per surface body may declare
submitScope='surface'; found N (form ids: a, b)
```

这是硬约束，不可降级为 warning。理由：多个 `submitScope: 'surface'` form 的 submit 都会触发同一个 surface callback，业务无法区分是哪个 form 触发，语义模糊。

**当前现实**：runtime 不做校验。如果多个 form 都标了 `'surface'`，它们的 submit 都会触发同一 callback（行为可观察，但不会失败）。业务侧需自行保证只有一个主 form。schema validator 落地后会强制校验。

### 嵌套 form 处理

`submitScope` 的作用域是**最近的包含 surface**。嵌套场景：

- surface body → CRUD → CRUD 的 filter form：filter form 的 `submitScope: 'surface'` 会指向**外层 surface**（CRUD 不是 surface）
- surface body → dialog（嵌套）→ form：form 的 `submitScope: 'surface'` 指向最近的 dialog

不需要在 schema 里指明"哪个 surface"，由 runtime 根据 surface child scope 链自动确定。

### 与现有 `submitAction` 的关系

`submitScope` 不改变 `submitAction` 的行为：

- `submitAction` 仍是 form 提交时执行的 action（通常是 ajax）
- `submitScope` 决定 submit 完成后是否额外触发 surface callback

执行顺序：

```
form.submitAction (ajax)
  ↓
ajax default notifications (messages.success / messages.failed / 默认 error toast)
  ↓
form lifecycle handlers (form schema 的 onSubmitSuccess / onSubmitError，在 form ctx 执行)
  ↓
[仅当 form.submitScope === 'surface']
surface submit hooks (openDialog args.onSubmitSuccess / args.onSubmitError，在 owner ctx 执行)
```

## Owner-Context Execution Model

Callback dispatch 时，ctx 强制重建为 owner ctx，使用 surface 打开时保存的 owner runtime / scope / node 引用。

### Owner Context Reconstruction

surface 打开时（`surfaceRuntime.open`）必须保存以下 owner 引用到 `SurfaceEntry`：

- `ownerScope`：`ScopeRef`（已有字段）
- `ownerNodeInstance`：`NodeInstance`（已有字段）
- `ownerActionCtx`：**新增字段**，保留 caller 当时的 runtime / actionScope / componentRegistry / page / surfaceRuntime / evaluationBindings 引用

callback 触发时构造的 ctx：

```ts
// live implementation: packages/flux-runtime/src/surface-hooks.ts dispatchInOwner
const ownerCtx: ActionContext = {
  ...entry.ownerActionCtx,
  scope: (entry.ownerScope ?? entry.ownerActionCtx.scope) as ScopeRef,
  nodeInstance: entry.ownerNodeInstance ?? entry.ownerActionCtx.nodeInstance,
  prevResult: payload.result as ActionResult | undefined,
  evaluationBindings: {
    ...(entry.ownerActionCtx.evaluationBindings ?? {}),
    $formData: payload.formData ?? {},
    $result: payload.result,
    $hook: payload.hookName,
  },
};
return entry.ownerActionCtx.runtime.dispatch(nodes, ownerCtx);
```

### Why Owner Scope, Not Surface Child Scope

让 callback 在 surface child scope 执行看起来"自然"，但实际不能解决任何业务诉求，并带来三个问题：

1. `refreshNearest` 从 surface child scope 开始向上查找时，会先命中 surface body 内部嵌套的 CRUD（如果有），而不是 owner 侧的外部 CRUD。语义错误。
2. callback 里想做 `setValue` / `setValues` 写回 owner 状态时，写到 surface child scope 会在 surface 关闭后丢失。
3. callback 想调 `component:refresh` / `openDialog` / `closeSurface` 等需要 componentRegistry / surfaceRuntime 的 action 时，surface child ctx 里这些对象要么是 surface 自己的（语义错），要么是 undefined（dispatch 失败）。

因此 callback 必须在 owner ctx 执行。如果业务确实需要操作 surface 内部状态，应该通过 surface body 内的 form / component 自己的事件钩子（如 form 的 `onSubmitSuccess` 字段，是 form 的 lifecycle handler，不是 surface 的 callback），而不是通过 surface lifecycle callback。

### `$formData` vs `ctx.form`

`$formData` 是 callback dispatch 时通过 `evaluationBindings` 注入的 **plain values snapshot**（提交时的 form values 一次性快照）。

`ctx.form` 是 form runtime 对象（含 validate / submit / setValues 等 capability handle）。

两者命名相近但语义不同：

- `$formData.fieldName` 读 form 提交时的字段值（snapshot）
- `ctx.form.capabilities.invoke('setValues', ...)` 调 form 的 capability（如果 callback 想从外部操作 form；这种情况罕见，通常改用 form 自己的 lifecycle handler）

callback 默认不传 `ctx.form`（因为 callback 在 owner ctx 执行，与 surface child 的 form runtime 跨 context）。如果 callback 需要操作 form，应在 form schema 的 `onSubmitSuccess` 字段里写（那是 form lifecycle handler，在 form ctx 执行），而不是在 surface `args.onSubmitSuccess` 里写。

## Close Reason Contract

> **Status: contract target (not yet implemented).** 本节定义关闭原因（`CloseReason`）的规范闭集、入口路径分类、传播契约与硬规则。当前 live code 尚未传播 reason，缺口逐项见本节末 `Implementation Gap`；本 WI 仅文档化契约，不改运行时行为。

### 词表（closed vocabulary）

```ts
export type CloseReason =
  | 'outside-press' // 用户手势：UI mask/外部点击
  | 'escape-key' // 用户手势：Esc 键
  | 'close-press' // 用户手势：UI chrome 显式关闭按钮（X）
  | 'action-close' // 程序关闭：closeSurface/closeDialog/closeDrawer action 或 component:close/toggle 关闭分支
  | 'submit-auto-close' // 程序关闭：closeOnSubmit: true 自动关闭
  | 'programmatic'; // 程序关闭缺省：runtime/cleanup/受控外部翻转/未提供 reason 的归一值
```

| token               | 类别     | 入口路径（关闭由哪条路径发起）                                                                                                                |
| ------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `outside-press`     | 用户手势 | UI chrome 的 Base UI `onOpenChange(false, { reason: 'outside-press' })` 且通过 topmost / `closeOnOutside` 仲裁                                |
| `escape-key`        | 用户手势 | UI chrome 的 Base UI `onOpenChange(false, { reason: 'escape-key' })` 且通过 topmost / `closeOnEsc` 仲裁                                       |
| `close-press`       | 用户手势 | UI chrome 自己的显式关闭按钮点击（`handleCaptureCloseClick` 捕获 close slot），不经 `onOpenChange`                                            |
| `action-close`      | 程序关闭 | schema action `closeSurface` / `closeDialog` / `closeDrawer`（含 top-most 回退），或 `component:close` / `component:toggle` 的关闭分支        |
| `submit-auto-close` | 程序关闭 | `closeOnSubmit: true` 在 `submit:success` 及其 `onSubmitSuccess` hook 跑完后自动关闭（成功/失败 hook 结果均不改变关闭决策）                   |
| `programmatic`      | 程序关闭 | 缺省/归一值：runtime teardown、entry cleanup、声明式受控 open 外部翻转、未提供 reason 的 `close(id)` / `closeTop()` 调用、Base UI 其它 reason |

词表是**规范闭集**，不接受开放字符串透传：任何进入 hook payload / `$closeReason` / 声明式 `onClose` payload 的 reason 必须是上述六个 token 之一。

### 入口路径分类与优先级

1. **按关闭入口路径分类，不按物理点击来源分类。** schema 作者声明的 `closeSurface` / `closeDialog` / `closeDrawer` / `component:close` 即使由用户点击或回车触发，仍归 `action-close`；只有 UI chrome 自己的 mask / Esc 检测器与显式 X 关闭按钮捕获产生用户手势 token。
2. **入口路径优先级**（多条描述同时成立时从上到下取第一条）：
   1. UI chrome 显式关闭按钮捕获（`handleCaptureCloseClick` 命中 close slot，如 `[data-slot="dialog-close"]` / `[data-slot="drawer-close"]`）→ `close-press`。它不经过 Base UI `onOpenChange`，必须在捕获点直接产生 token。
   2. UI chrome `onOpenChange(false, eventDetails)` 经 `shouldSuppressClose`（`closeOnOutside: false` / `closeOnEsc: false`）与 `shouldClose(reason)` 仲裁放行后：原始 reason 为 `outside-press` → `outside-press`；原始 reason 为 `escape-key` → `escape-key`；其它任何值 → `programmatic`。
   3. schema action（`closeSurface` / `closeDialog` / `closeDrawer`）与 component handle 关闭分支（`component:close` / `component:toggle` 关闭）→ `action-close`。
   4. `closeOnSubmit: true` 自动关闭路径 → `submit-auto-close`。
   5. 其它所有关闭入口（runtime teardown、entry cleanup、声明式受控 open 外部翻转、直接 `surfaceRuntime.close` / `closeTop` 且未带 reason、legacy 调用）→ `programmatic`。
3. **Base UI 其它 reason 归一。** UI 原语可能上报 `trigger-press` / `focus-out` / `imperative-action` / `none` 等非词表字符串，或缺失 reason。仲裁阶段（`shouldSuppressClose` / `shouldClose`）仍可读取原始 UI reason（topmost 只抑制 `outside-press` / `escape-key`；`closeOnOutside: false` / `closeOnEsc: false` 只抑制对应原始 reason）；越过 UI 边界后一律归一为 `programmatic`，不得作为用户 token 或开放字符串泄漏给 hook 消费者。
4. **硬规则（程序关闭不得伪装用户关闭）。** 用户手势 token（`outside-press` / `escape-key` / `close-press`）只保留给真实 UI chrome 手势；任何程序关闭（action、component handle、`closeOnSubmit`、runtime/cleanup、legacy 调用缺省）**不得**合成或伪装成 `outside-press` / `escape-key` / `close-press`。缺省 reason 一律归一为 `programmatic`。消费者**不得**仅凭 `hookName === 'close'` 推断用户主动关闭，必须检查 `reason` / `$closeReason`。

### 传播契约（目标 API 与入口 → token 映射）

1. **UI 边界**
   - `packages/flux-react/src/surface-chrome-shell.tsx`：`onOpenChange` 在 `shouldSuppressClose` 与 `shouldClose` 仲裁后把原始 UI reason 归一为 `CloseReason`，并把 `reason` 传给 `handleClose(reason)`；`handleCaptureCloseClick` 命中 X 关闭按钮时调用 `handleClose('close-press')`。
   - `packages/flux-react/src/dialog-host.tsx`：`handleClose(reason?: CloseReason)`；surface 有声明式 `__handleOpenChange` 时调 `handleDeclarativeOpenChange(false, reason)`，否则调 `surfaceRuntime.close(surface.id, reason)`。
2. **SurfaceRuntime 与 action/adapter**
   - `SurfaceRuntime.close(surfaceId: string, reason?: CloseReason)` / `closeTop(reason?: CloseReason)` 接受可选 reason，缺省在入口统一归一为 `programmatic`。
   - `closeSurface` / `closeDialog` / `closeDrawer` action（`action-adapter.ts`）传 `action-close`：带目标时 `close(surfaceId | dialogId, 'action-close')`，无目标 top-most 回退时 `closeTop('action-close')`。
   - `triggerHook` 的 `closeOnSubmit` 自动关闭分支调 `close(entry.id, 'submit-auto-close')`。
   - runtime teardown / cleanup 缺省 `programmatic`。
3. **action-style hook payload（`HookPayload.reason` + `$closeReason`）**
   - `HookPayload` 增加 `reason?: CloseReason`。
   - `dispatchInOwner` 在 `$formData` / `$result` / `$hook` 之外注入 `$closeReason`：仅 `close` hook 携带归一后的关闭原因；submit hooks（`submit:success` / `submit:error`）没有关闭原因（`$closeReason` 为 undefined）。
   - action-style `onCloseNodes` 经 `surfaceRuntime.close(..., reason)` 触发的 payload 读取 `reason` / `$closeReason`。
4. **声明式 surface 传播**
   - `use-surface-renderer.ts`：`handleSurfaceOpenChange(nextOpen, reason?)` 与 `__handleOpenChange(false, reason)` 签名接受 reason；关闭时统一归一一次（缺省 `programmatic`），同一 reason 同时用于 `onClose` 事件 payload 与 `surfaceRuntime.close(id, reason)`。
   - `onClose` 事件 payload 统一为 `{ surfaceId, kind, open: false, reason }`（缺省归一为 `programmatic`）；`onOpen` / `onConfirm` payload 保持现状，不携带 reason。
   - `SurfaceEntry.onClose` 接受 `(reason?: CloseReason)`。
   - `use-surface-renderer.ts` 的 cleanup / 受控关闭 effect 直接调用 `entry.onClose` 时传入归一 reason：cleanup 与受控外部关闭为 `programmatic`；用户手势经 `__handleOpenChange(false, reason)` 传入用户 token。
   - `component:close` / `component:toggle` 关闭分支经 surface handle binding 的 `setOpen(false, 'action-close')`（目标契约扩展；`open` / `toggle` 的打开分支只调 `setOpen(true)`，无 reason）记录并携带 `action-close`，由声明式关闭 effect 消费，避免被误标为 `programmatic`。
5. **同一入口同一 reason**：action-style `onCloseNodes` 与声明式 `onClose` 必须观测到同一关闭入口的同一 reason；同一次关闭中先到者生效，重复 close 不重复触发 hook。

### Implementation Gap（live code 核实）

以下是当前 live baseline，**全部尚未实现**上述目标契约；本节是目标规范，不是已落地声明：

- `packages/flux-runtime/src/surface-hooks.ts:4-8`：`HookPayload` 只有 `result` / `formData` / `hookName`，无 `reason`；`:45-49` 的 `dispatchInOwner` 只注入 `$formData` / `$result` / `$hook`，无 `$closeReason`。
- `packages/flux-runtime/src/surface-runtime.ts:248` `close(surfaceId)` 与 `:278` `closeTop()` 均无 reason 参数；`:264` / `:290` 只以 `{ hookName: 'close' }` 分发；`triggerHook` 的 `closeOnSubmit` 自动关闭（`:325`、`:345`）调用 `this.close(entry.id)`，无 reason。
- `packages/flux-react/src/surface-chrome-shell.tsx:70-86`：读取原始 reason 并在 `shouldClose` 仲裁后直接调用 `props.handleClose()`（`:86`），reason 在此丢弃；`handleClose` prop 类型（`:56`）无 reason 参数；`:89-99` 的 `handleCaptureCloseClick` 在 X 按钮点击时调 `props.handleClose()`（`:97`），无 `close-press`。
- `packages/flux-react/src/dialog-host.tsx:210-220`：`handleDeclarativeOpenChange` / `handleClose` 均无 reason 参数（`:215` `handleDeclarativeOpenChange(false)`、`:219` `surfaceRuntime.close(surface.id)`）；`:368-380` / `:487-493` 的 `shouldClose` 只读取原始 reason 做 topmost 仲裁。
- `packages/flux-runtime/src/action-adapter.ts:262-283`：`closeDialog` / `closeDrawer` / `closeSurface` 调用 `close(surfaceId)` / `close(ctx.dialogId)` / `closeTop()`，均无 reason。
- `packages/flux-renderers-basic/src/use-surface-renderer.ts:206-236`：`handleSurfaceOpenChange(nextOpen)` 无 reason；关闭 payload（`:218`）为 `{ surfaceId, kind, open: false }`；`__handleOpenChange`（`:242`）无 reason 参数；`entry.onClose`（`:282-285`）payload 与 `:391`、`:414` 的 `existing.onClose?.()` 无 reason；`:223`、`:394`、`:416` 的 `close` 调用无 reason；`:493-498` 的 `setOpen(nextOpen)` 无 reason。
- `packages/flux-core/src/types/runtime.ts:272` 的 `SurfaceEntry.onClose` 签名为 `() => ...`，无 reason 参数；`packages/flux-runtime/src/surface-component-handle.ts:8` 的 `setOpen(open: boolean)` 无 reason 参数。
- 当前没有 `CloseReason` 类型。实现该契约及对应测试须由后续独立代码计划承接（见本计划 `Deferred But Adjudicated`）；本 WI 不改运行时行为。

## Hook Triggering Semantics

### Close Hook

`surfaceRuntime.close(surfaceId)` removes the entry first (preserving the existing sync close contract that callers rely on), then **fire-and-forgets** `onCloseNodes` asynchronously (only action-style openDialog/openDrawer entries have this field; declarative surface's `entry.onClose` is a function, handled by `use-surface-renderer.ts`, and is not part of this mechanism):

```ts
// live implementation (packages/flux-runtime/src/surface-runtime.ts close())
close(surfaceId) {
  const removed = store.remove(surfaceId);
  if (!removed) return;

  // Snapshot hook info before disposeEntry clears entry-owned resources.
  const closeNodes = removed.onCloseNodes;
  const ownerActionCtx = removed.ownerActionCtx;

  disposeEntry(removed);
  republishActiveStatuses();

  // Fire onCloseNodes asynchronously after dispose (fire-and-forget).
  // close() stays sync; hook errors are reported via reportRuntimeHostIssue
  // (level 'warning'), not thrown.
  if (closeNodes && ownerActionCtx) {
    dispatchInOwner({ ...removed, ownerActionCtx }, closeNodes, { hookName: 'close' }).catch(
      (err) => {
        reportRuntimeHostIssue({
          env: ownerActionCtx.runtime.env,
          level: 'warning',
          message: 'Surface onClose hook failed',
          error: err,
          phase: 'action',
          details: { surfaceId, hookName: 'close' },
        });
      },
    );
  }
}
```

`onCloseNodes` fires for any close path:

- 用户点击 close 按钮 / mask / 按 ESC
- schema 调 `closeSurface` action
- 父级 runtime teardown

> 关闭原因（`reason` / `$closeReason`）的闭集词表、入口路径分类、传播契约与当前实现缺口见 §Close Reason Contract。

不触发 `onCloseNodes` 的路径：

- 整个 page runtime 强制 dispose（如 SPA 卸载）—— 这种情况所有 callback 都不保证触发
- 同一 surface 内多次 close 调用（去重后只触发一次）

declarative surface（`type: 'dialog'` / `type: 'drawer'`）的 close 路径**保持现状**：`entry.onClose` (function) 由 `use-surface-renderer.ts` 的 onClose 调用点（事件 handler 包装与 cleanup 路径）直接调用，不经 `dispatchInOwner`。两套机制共存，互不干扰。详见 `surface-owner.md` §Declarative And Action-Opened Surfaces。

> **设计权衡（为什么是 sync fire-and-forget 而不是 async）**：让 `close()` 改为 async 会破坏所有现有调用方（`use-surface-renderer.ts` 的 unmount cleanup、`dialog-host.tsx` 的 close 处理、`action-adapter.ts` 的 closeSurface/closeDialog/closeDrawer）。这些调用方依赖 close 立即移除 entry 并触发 React unmount。把 close 改 async 会引入 race（mask 点击后 React tree 还没卸载，用户可能再次点击）。sync + fire-and-forget 保持了 close 的"立即生效"语义，hook 作为副作用异步执行不阻塞 UI 响应。

### Submit Hooks

form 的 submit hook 由 **`packages/flux-renderers-form/src/renderers/form.tsx`** 在创建 lifecycle handler 时注入。form.tsx 读 schema 的 `submitScope` 字段，并通过 `useCurrentSurfaceRuntime()` hook 获取 surface runtime；当 form submit 完成（成功或失败）后，在 form 自己的 lifecycle handler 末尾调 `surfaceRuntime.triggerHook(entry, hookName, payload)`：

```ts
// live implementation in form.tsx setLifecycleHandlers
const triggerSurfaceSubmitHook = async (hookName, result) => {
  if (!surfaceRuntimeForHook?.triggerHook || !surfaceId) return;
  const entry = surfaceRuntimeForHook.store.getState().entries.find((e) => e.id === surfaceId);
  if (!entry) return;
  try {
    await surfaceRuntimeForHook.triggerHook(entry, hookName, {
      result,
      formData: { ...ownedForm.store.getState().values },
      hookName,
    });
  } catch (err) {
    console.warn(`[form] surface ${hookName} hook failed:`, err);
  }
};

// onSubmitSuccess lifecycle handler:
// 1. await form's own onSubmitSuccess action (form schema)
// 2. await triggerSurfaceSubmitHook('submit:success', result)
// similarly for onSubmitError
```

**关键约束**：

- **只触发 `submitScope: 'surface'` 的 form**（详见 §Form Submit Scope）。多 form surface 场景下，只有显式声明 `'surface'` 的 form（或单 form 自动启用）的 submit 才会触发 callback。
- submit hooks 只对 surface body 内的 form submit 生效。如果 surface body 没有提交 form（纯展示），不会触发。
- submit hooks 只对 **action-style** openDialog/openDrawer 有效（`onSubmitSuccessNodes` / `onSubmitErrorNodes` 字段只有 action-style entry 才有）。declarative surface 内的 form submit 不触发 surface callback（declarative surface 已有自己的 onSubmitSuccess 触发路径，由 `use-surface-renderer.ts` 透传）。
- submit hooks 不替代 ajax 默认的 error→notify（详见 §Relationship With Ajax Default Notifications）。
- submit hooks 在 form lifecycle handler 之后触发（form 自己的 `onSubmitSuccess` 字段先执行，然后才是 surface `args.onSubmitSuccess`）。
- submit hooks 默认不自动关闭 surface。**`closeOnSubmit: true` 时**：`submit:success` 的 onSubmitSuccess hook 跑完后自动关闭（先刷新后关闭，按钮与 Enter 两条提交路径统一生效）；`submit:error` 不关闭；hook 失败不改变关闭决策（见 §Hook Error Semantics）。

> **设计权衡（为什么触发位置在 form.tsx 而不是 form-runtime-submit-flow.ts）**：`form-runtime-submit-flow.ts` 是 form runtime 的纯函数式 submit 流程，不持有 surfaceRuntime / dialogId / schema 等 React-context-bound 信息。让 submit-flow 持有这些会破坏其纯函数性。`form.tsx` 是 React 组件，通过 `useCurrentSurfaceRuntime()` 和 `props.props.submitScope` 拿到这些信息天然合适。lifecycle handler 包装方式让 form-runtime-submit-flow 不变。

### Hook Error Semantics

hook 内 action 抛错的处理契约：

- **hook 抛错不阻塞 surface close 流程**：`close` 用 Promise.catch 包裹 `dispatchInOwner`，捕获错误后经 `reportRuntimeHostIssue`（level `warning`）上报 host issue 通道。entry 已在 dispatch 前 dispose，hook 失败不影响 close 主流程。
- **hook 抛错不阻塞 form submit 流程**：`triggerHook` 内部 try/catch，submit 本身的成功状态不被 hook 失败影响
- **owner runtime 已 teardown 时**：`dispatchInOwner` 调用 `entry.ownerActionCtx.runtime.dispatch` 时可能抛错（runtime 对象已失效），错误被上层 catch 捕获并 `console.warn`。flux 当前 `ActionContextRuntime` 不暴露 `disposed` 字段，因此**没有显式 pre-check**，依赖 try/catch 兜底
- hook 抛错时，错误信息走 action dispatcher 默认 error notify（一次 toast），与普通 action 失败一致

#### closeOnSubmit × hook 失败交互（契约）

`closeOnSubmit` 的关闭决策**只绑定 form 提交成功**，与 hook 执行结果解耦：

- hook action 返回 `{ok:false}`（如 `refreshNearest` 的 `notFound: 'error'`）→ 提交已成功，surface 照常关闭
- hook 抛错（如 owner runtime 已 teardown）→ `triggerHook` 捕获后返回 `{ok:false, error}`，surface 照常关闭
- 两种失败表征（返回值失败 / 抛错）产生**相同**的关闭结果——无分叉；hook 失败是 owner 侧副作用失败，不是提交失败
- `submit:error` 路径无论 hook 结果如何都**不关闭**（§6.2「提交失败不关闭」）
- 诊断：`triggerHook` 永不抛错，统一以 `result.ok` 表达成败；`form.tsx` 消费 `result.ok`，失败时 `console.warn('[form] surface submit hook failed:', error)`。作者如需「hook 必须成功否则保留 dialog」的语义，应改用显式编排路径（`submitForm.then: closeSurface`，见 §Triggering Order）并在 hook 内自行处理失败分支

实现锚点：`packages/flux-runtime/src/surface-runtime.ts` `triggerHook`（单点关闭决策）与 `packages/flux-renderers-form/src/renderers/form.tsx` `triggerSurfaceSubmitHook`。

### Triggering Order

同一个 surface lifecycle 内可能触发多次 hook。约定顺序：

```
form.submitAction (ajax)
  ↓
ajax default notifications (messages.success / messages.failed / 默认 error toast)
  ↓
form lifecycle handlers (form schema 的 onSubmitSuccess / onSubmitError 字段)
  ↓
surface submit hooks (openDialog args.onSubmitSuccess / args.onSubmitError)
  ↓
[推荐路径 closeOnSubmit: true] close() 自动触发（submit:success 的 hook 跑完后）
[显式编排路径 submitForm.then] closeSurface 等 UI 后置操作（仅按钮点击生效，Enter 失效）
  ↓
surface close hook (openDialog args.onClose)
  ↓
disposeEntry
```

**双路径关闭模型**：

1. **推荐路径：`closeOnSubmit: true`**（openDialog/openDrawer args）——关闭绑定提交流程本身，`submit:success` 的 onSubmitSuccess hook 跑完后自动 close()。按钮点击提交与 **Enter 内置提交**统一生效（两条路径都汇合到 `triggerHook('submit:success')`），刷新（owner 侧 hook）先于关闭执行。nop-entropy 生成器默认输出此路径。
2. **显式编排路径：`submitForm.then: closeSurface`**——关闭写在提交按钮的 `then` 链中，**仅按钮点击生效**（Enter 走 form 内置提交，不经过按钮 onClick，提交成功但 dialog 不关）。保留用于需要在提交后做额外 UI 编排的场景，但不再是推荐写法。

**`closeSurface` 的职责分离**：无论走哪条路径，`closeSurface` 都不应放在 `onSubmitSuccess` 中：

- `onSubmitSuccess` 是 owner 侧的数据回调（刷新、导航、上报），不是 UI 控制点
- `closeSurface` 是 UI 动作（关闭浮层），属于提交后的 UI 后置操作
- 把 `closeSurface` 放在 `onSubmitSuccess` 中会导致关闭与刷新的时序耦合，且与两条规范路径重复

推荐写法（路径 1，主路径）：

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": {
      /* form with submitScope: 'surface' */
    },
    "onSubmitSuccess": { "action": "refreshNearest" },
    "closeOnSubmit": true,
  },
}
```

```jsonc
// surface footer 提交按钮：无需 then closeSurface
{
  "type": "button",
  "label": "提交",
  "level": "primary",
  "onClick": { "action": "submitForm" },
}
```

显式编排路径（路径 2，保留形态）：

```jsonc
{
  "type": "button",
  "label": "提交",
  "level": "primary",
  "onClick": {
    "action": "submitForm",
    "then": { "action": "closeSurface" },
  },
}
```

这确保 `refreshNearest` 在 dialog 仍打开时执行（用户看到刷新完成），然后关闭。

注意：`onClose` 是否在 submit 成功后触发**取决于关闭路径**——closeOnSubmit 自动关闭路径（当前推荐主路径）会在 submit 成功后进入 close hook（fire-and-forget 触发 `args.onClose`）；`submitForm.then: closeSurface` 路径同样在关闭时进入 close hook。两条路径的 onClose 行为一致；「submit 成功后不触发 onClose」的说法只在 dialog 一直保持打开（未设置任何关闭动作）时成立。如果想让「用户取消也刷新」，在 `onClose` 中更新即可。

## Status Path Publication（状态发布 / statusPath）

surface 通过 `statusPath`（action-style 的 `args.statusPath` / declarative 的 `statusPath`）把生命周期状态发布到 owner scope（`publishOwnerStatus` → `scope.update(statusPath, summary)`）：

```ts
{
  id: surfaceId,
  kind: 'dialog' | 'drawer' | 'sheet',
  open: boolean,
  active: boolean, // 是否栈顶 surface
  opening: false,
  closing: false,
}
```

`statusPath` 缺省时不发布任何状态（`publishOwnerStatus` 对 undefined statusPath 为 no-op）。

### Owner-Scope Resolution Rule

三处状态发布点统一使用同一解析形态：

```
ownerScope ?? scope.parent ?? scope
```

- `publishSurfaceStatus` / `clearSurfaceStatus`（open/close 生命周期）：解析 `entry.ownerScope ?? entry.scope.parent ?? entry.scope`
- `publishClosed`（`use-surface-renderer.ts` 显式发布 closed summary）：解析 `input.ownerScope ?? input.scope.parent ?? input.scope`。`ownerScope` 为**可选输入**（2026-08-09 契约收口新增，向后兼容：现有调用点不传时回退链与历史行为完全一致）

### Action-Style vs Declarative

- **action-style（`openDialog`/`openDrawer` action）**：`open()` 时 adapter 传 `options.ownerScope = ctx.scope`，`entry.ownerScope` 恒存在 → 状态发布到 action 触发点的 owner scope（page / 外层组件 scope）
- **declarative（`type: dialog` / `type: drawer`）**：`openSurface` 不传 ownerScope，`entry.ownerScope` 为 undefined → 回退 `entry.scope.parent ?? entry.scope`（`use-surface-renderer.ts` 创建 surface child scope 的父级 = 声明点 `node.scope`）；`use-surface-renderer.ts` 的三个 `publishClosed` 调用点（unmount cleanup / 显式关闭 / ref 捕获 cleanup 路径）回退链统一为 `declarativeScope ?? node.scope`（cleanup 路径经 ref 捕获，形态一致）

## `refreshNearest` Action

### Schema

```ts
export interface RefreshNearestActionSchema extends ActionShapeFields {
  action: 'refreshNearest';
  args?: {
    targetType?: 'crud' | 'data-source' | 'tree' | 'form' | 'auto'; // 默认 'auto'
    notFound?: 'silent' | 'error'; // 默认 'silent'
  };
}
```

### Semantics

`refreshNearest` 从 `ctx.scope` 开始沿 `scope.parent` 链向上查找，命中第一个具备 `refresh` capability 的 component 或第一个 data-source entry，调用其 refresh：

- target 是 CRUD 或 tree（通过 component handle）→ `handle.capabilities.invoke('refresh', {}, ctx)` → 重跑 loadAction（CRUD）或重新加载（tree）
- target 是 data-source（通过 source registry）→ `runtime.refreshDataSource({ name, scope })`

`auto` 模式下不区分类型，按"最近"匹配。`crud` / `data-source` / `tree` 模式限定特定类型。

### Finding Algorithm

live 实现见 `packages/flux-runtime/src/refresh-nearest.ts` 的 `findNearestRefreshable`（示意要点，以 live 为准）：

```ts
async function findNearestRefreshable({ startScope, componentRegistry, runtime, targetType }) {
  let scope = startScope;
  while (scope) {
    // 组件路径：沿 registry.parent 链逐个 registry 查询该 scope bucket
    if (wantComponent) {
      let registry = componentRegistry;
      while (registry) {
        const handle = registry.findFirstInScope?.(scope, (h) =>
          targetType === 'auto'
            ? h.type === 'crud' || h.type === 'tree' || h.type === 'form'
            : h.type === targetType,
        );
        if (handle) return { kind: 'component', handle, scope };
        registry = registry.parent;
      }
    }

    // 数据源路径：runtime 级 source registry 查询该 scope bucket
    if (wantSource) {
      const entry = runtime.findFirstInScope(scope);
      if (entry) return { kind: 'source', name: entry.name, scope: entry.scope };
    }

    scope = scope.parent;
  }
  return null;
}
```

`auto` 匹配集为 `crud` / `tree` / `form` 三类 component handle（按 `handle.type` 属性判断），`data-source` 模式走 source registry 路径。

**实现现状**：`ComponentHandleRegistry.findFirstInScope` 与 `SourceRegistry.findFirstInScope` 均已实现（`component-handle-registry.ts` 的 `handlesByScopeId` scope-id 索引 + `source-registry.ts` 的既有 scope bucket 直读）。两者按 `scope.id` 精确匹配 bucket，在 bucket 内按 predicate 找第一个；scope 链遍历由 `refreshNearest` 调用方负责（两者都不沿 parent 链向上）。开销可控（同一 scope 下 CRUD / data-source 通常很少）。

### `notFound` Behavior

- `silent`（默认）：找不到任何 refreshable target 时返回 `{ ok: true, data: { found: false } }`，不抛错
- `error`：找不到时返回 `{ ok: false, error: new Error('refreshNearest found no refreshable target') }`

### Relationship With `refreshTable` / `refreshSource` / `component:refresh`

| 动作                | 适用场景                                                                              | 是否需要 id/name     |
| ------------------- | ------------------------------------------------------------------------------------- | -------------------- |
| `refreshTable`      | bump `ctx.page.refreshTick`（仅触发订阅了 refreshTick 的组件，目前只有 PageRenderer） | 不需要               |
| `refreshSource`     | 刷新指定 name 的 data-source                                                          | **需要** targetId    |
| `component:refresh` | 调指定 component 的 refresh capability                                                | **需要** componentId |
| `refreshNearest`    | 沿 scope 链向上找最近的 refreshable 目标（CRUD / tree / data-source）                 | **不需要**           |

四个动作语义互补，不替代。`refreshTable` / `refreshSource` / `component:refresh` 都要求作者显式指定目标，适合"明确知道要刷谁"的场景。`refreshNearest` 适合"作者只知道有一个外层列表，不关心它的 id"的场景，例如：

- schema 复用：同一个 dialog body 被多个 CRUD 引用，提交后都刷新 caller
- 嵌套弹窗：dialog 内部再开 dialog，最内层提交后刷新最近的外层 CRUD
- 通用按钮：toolbar 上的"刷新"按钮不知道自己在哪个 CRUD 里

### Why Not Extend `refreshSource` To Walk Scope Chain

替代方案是让 `refreshDataSource({ name, scope })` 在 `scope` 精确匹配失败时沿 parent 链向上查找。这能解决 source 路径，但有两个问题：

- 不能解决 loadAction 模式（CRUD 没有注册为 source）
- 容易误刷上层同名的 source（嵌套场景歧义）

`refreshNearest` 显式区分 component / source 两种 target，并通过 `targetType` 让作者限定类型，语义更清晰。

## Relationship With Ajax Default Notifications

flux 的 ajax action 已经有完整的 success / error 通知机制，surface callback 是**补充**，不是替代。

### Default Ajax Notification Behavior

ajax action 在不写任何 callback / messages / onError 时：

- 成功：默认不 toast（除非配 `messages.success`）
- 失败：默认 toast 后端 msg（`response.msg` > `response.data.message` > `response.data.msg` > 兜底文案），恰好触发一次

实现位置：

- `packages/flux-runtime/src/async-data/request-runtime.ts:80-118`：fetcher 非 OK 响应转 Error，message 优先级如上
- `packages/flux-action-core/src/action-dispatcher/action-execution.ts:200-225`：dispatcher 兜底 `notify('error', result.error.message)`

测试 `packages/flux-runtime/src/__tests__/request-runtime-error-notify.test.ts:11-34` 验证此契约。

### Authoring Decision Matrix

| 场景                                   | 推荐做法                                                              | 不推荐                                                                   |
| -------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 成功后默认 toast                       | 配 `messages.success`                                                 | 在 `onSubmitSuccess` 里 `showToast`                                      |
| 成功后引用 form 数据的 toast           | 配 `messages.success` 用 `${field}` 表达式（ajax 在 form scope 处理） | 在 `onSubmitSuccess` 用 `$formData.field`（除非需要在 owner scope 引用） |
| 失败后显示后端错误                     | **什么都不配**（ajax 默认行为已自动 toast 后端 msg）                  | 在 `onSubmitError` 里 `showToast`（重复 toast，会触发两次）              |
| 失败后自定义文案                       | 配 `messages.failed`                                                  | 在 `onSubmitError` 里 `showToast`（除非要覆盖默认）                      |
| 失败后做副作用（重置字段、跳转、上报） | 用 `onSubmitError` callback                                           | 用 `onError` 链（onError 会抑制默认 toast）                              |
| 成功后刷新外部 CRUD                    | `onSubmitSuccess: { action: 'refreshNearest' }`                       | `then: { action: 'component:refresh', componentId: 'xxx' }`（需知 id）   |
| dialog 关闭后刷新（无论提交与否）      | `onClose: { action: 'refreshNearest' }`                               | 依赖 `closeSurface` then 链（ctx 不切换，会失败）                        |

### Why `onSubmitError` Exists If Ajax Already Toasts

`onSubmitError` 不替代 ajax 默认 toast，而是用于非 toast 的自定义错误处理：

- 重置某些字段（让用户重试）
- 跳转到错误页 / 错误详情
- 上报埋点（如失败次数计数、错误日志）
- 根据错误 code 决定是否关闭 dialog（例如某些业务错误仍要保留 dialog 让用户继续编辑）

如果业务只需要"显示后端错误"，不需要配 `onSubmitError`——ajax 默认行为已覆盖。

## Relationship With `onError` Chain

`onError` 是 action 自己的字段（`ActionShapeFields.onError`），它会在 ajax 失败时执行，**并抑制默认 error toast**。

`onSubmitError`（surface callback）不抑制默认 toast，与 `onError` 互不干扰。如果业务同时在 ajax 的 `onError` 和 surface `onSubmitError` 都写了 action：

- `onError` 执行（默认 toast 被抑制）
- `onSubmitError` 执行（不抑制已经被 `onError` 抑制的 toast，但本身也不发新 toast）

这种组合很少用。一般建议：

- 想完全控制错误处理 → 用 `onError`（接受默认 toast 被抑制）
- 想保留默认 toast + 额外副作用 → 用 `onSubmitError` callback

## Relationship With Declarative Surface

declarative `type: 'dialog'` / `type: 'drawer'`（走 `useSurfaceRenderer`）已有 function-based `onClose`（React unmount 触发）。**本设计的 `onSubmitSuccess` / `onSubmitError` submit hooks 只对 action-style surface 生效**：

- declarative surface 的 `onClose` 由 React unmount 触发，由 surface-runtime 通过 `useSurfaceRenderer` 透传（function-based，schema `onClose` 事件经 renderer events 派发）
- declarative surface 的 form submit **不触发** surface submit hooks——`use-surface-renderer.ts` 创建 declarative entry 时不写 `onSubmitSuccessNodes` / `onSubmitErrorNodes`，`triggerHook` 对无 hook 节点的 entry 走 `skipped` 分支（与 §Submit Hooks「只对 action-style 有效」一致）。declarative surface 内的 form 复用 form 自己的 lifecycle handler（form schema 的 `onSubmitSuccess` / `onSubmitError` 字段）

> **行为对齐为未承诺项**：是否让 declarative surface 也支持 schema 声明的 `onSubmitSuccess` / `onSubmitError` surface callback（与 action-style 对齐）是产品演进决策，未列入当前契约；如需对齐应单独立项。当前两种 authoring 入口在 submit hooks 上**有意保持差异**（declarative 仅 function-based onClose；action-style 三个 hook 全支持）。close 路径的双轨共存描述见 `surface-owner.md` §Declarative And Action-Opened Surfaces。

## Authoring Examples

### 标准 CRUD + 编辑 dialog（最常见场景）

```jsonc
{
  "type": "crud",
  "id": "list",
  "loadAction": { "action": "ajax", "args": { "url": "/r/User__findPage" } },
  "columns": [
    { "name": "name", "label": "姓名" },
    {
      "type": "operation",
      "buttons": [
        {
          "type": "button",
          "label": "编辑",
          "onClick": {
            "action": "openDialog",
            "args": {
              "title": "编辑",
              "data": { "id": "${id}" },
              "closeOnSubmit": true,
              "body": {
                "type": "form",
                "submitScope": "surface",
                "submitAction": {
                  "action": "ajax",
                  "args": { "url": "/r/User__update" },
                  "messages": { "success": "保存成功" },
                },
                "body": [
                  /* ... */
                  {
                    "type": "button",
                    "label": "提交",
                    "level": "primary",
                    "onClick": { "action": "submitForm" },
                  },
                ],
              },
              "onSubmitSuccess": { "action": "refreshNearest" },
            },
          },
        },
      ],
    },
  ],
}
```

### 嵌套 dialog（dialog 内部 CRUD 再开 dialog）

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": {
      "type": "crud", // 嵌套 CRUD
      "loadAction": {
        /* ... */
      },
      "columns": [
        {
          "type": "operation",
          "buttons": [
            {
              "onClick": {
                "action": "openDialog",
                "args": {
                  "body": { "type": "form", "submitScope": "surface" /* ... */ },
                  "onSubmitSuccess": { "action": "refreshNearest" },
                  // refreshNearest 从 inner dialog 的 owner（=嵌套 CRUD）开始查找
                  // 命中嵌套 CRUD，而不是外层 CRUD
                },
              },
            },
          ],
        },
      ],
    },
  },
}
```

### `onSubmitError` 做非 toast 副作用

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": {
      "type": "form",
      "submitScope": "surface",
      "submitAction": {
        /* ajax */
      },
    },
    // 失败时：默认 toast 已显示后端 msg，这里只做埋点上报
    "onSubmitError": {
      "action": "ajax",
      "args": {
        "url": "/r/Audit__log",
        "method": "post",
        "data": { "event": "form_submit_failed", "form": "${$formData}" },
      },
    },
  },
}
```

### 多 form surface（搜索 form + 主提交 form）

```jsonc
{
  "action": "openDialog",
  "args": {
    "body": [
      {
        "type": "crud",
        "id": "dialog-list",
        "loadAction": {
          /* ajax */
        },
        "queryForm": {
          // CRUD queryForm 内嵌的 form，submitScope 默认 'local'
          // 即使整个 dialog 设了 onSubmitSuccess，搜索 form 的 submit 不会触发
          "body": [{ "type": "input-text", "name": "keyword", "label": "关键字" }],
        },
        "columns": [
          /* ... */
          {
            "type": "operation",
            "buttons": [
              {
                "type": "button",
                "label": "编辑",
                "onClick": {
                  "action": "openDialog",
                  "args": {
                    "body": {
                      "type": "form",
                      "submitScope": "surface",
                      "submitAction": {
                        /* ajax */
                      },
                    },
                    "onSubmitSuccess": { "action": "refreshNearest" },
                    //              ↑
                    //  这里"nearest"是内层 dialog 的 owner（=外层 dialog body 的 CRUD）
                    //  而不是最外层 page 的 CRUD
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  },
}
```

注意：嵌套 dialog 中 `submitScope: 'surface'` 指向**最近的包含 surface**（内层 dialog），不会冒泡到外层 dialog。

## Non-Goals

本设计不解决以下问题：

- **跨 surface 的状态同步**：如果两个同时打开的 dialog 需要同步状态，应通过 statusPath 或共享 owner scope，不在 lifecycle callback 内做。
- **surface preload / prefetch**：surface 打开前的数据预取不在 lifecycle callback 范围。
- **surface close prevent**：阻止 surface 关闭（如"有未保存修改"）通过 form 的 dirty 检测 + beforeClose 机制，不在 lifecycle callback 范围。未来如需要再设计。
- **batch surface 操作**：一次关闭多个 surface、批量刷新多个 owner，不在 lifecycle callback 范围。

## Related Documents

- `docs/architecture/surface-owner.md` — surface family owner taxonomy、runtime 模型、scope 初始化规则
- `docs/architecture/action-algebra-formal-spec.md` — action 通用语义
- `docs/architecture/action-scope-and-imports.md` — action scope 模型
- `docs/architecture/scope-ownership-and-isolation.md` — scope ownership 与 isolation
- `flux-guide/04-action-system.md` — authoring 视角的 action 列表
- `flux-guide/design-patterns/page-dialog-drawer.md` — authoring 范例
- `flux-guide/design-patterns/crud.md` — CRUD 操作范例
- `flux-guide/flux-types/common.d.ts` — schema 类型定义

## SurfaceScopeProviders Context Rule

`SurfaceScopeProviders`（`flux-react/src/dialog-host-surface.tsx`）是 dialog/drawer body 渲染时的 context 提供者。它**必须**包含 `<SurfaceContext.Provider>`，将 `surfaceRuntime` 传递给 dialog 内的所有子组件。

**不提供 `SurfaceContext` 的后果**：

1. dialog 内的 form renderer 调用 `useCurrentSurfaceRuntime()` 返回 `undefined`
2. form 无法通过 `setSurfaceForm` 注册为 surface form
3. `submitForm` action 无法通过 `getSurfaceForm` 找到表单 → 表单不提交，只关闭 dialog
4. `triggerSurfaceSubmitHook` 无法找到 surface entry → dialog 级别 `onSubmitSuccess` 不执行
5. `refreshNearest` 不触发 → CRUD 表格不刷新

**实现约束**：

- `SurfaceRenderContext` 接口必须包含 `surfaceRuntime?: SurfaceRuntime` 字段
- `DialogView` 和 `DrawerView` 构造 `surfaceContext` 时必须传入 `surfaceRuntime`
- `SurfaceScopeProviders` 渲染时必须包含 `<SurfaceContext.Provider value={props.surfaceRuntime}>`
