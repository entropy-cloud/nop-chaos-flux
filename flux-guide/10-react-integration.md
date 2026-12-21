# 自定义渲染器 React Hooks 速查

> 编写自定义渲染器时，从 `@nop-chaos/flux-react` 导入标准 Hooks。**禁止**直接访问 store 或自建 Context 传递这些数据。
> 最小可运行注册示例见 `design-patterns/custom.md`；本文是类型与 Hooks 的完整速查。

---

## 核心类型签名

以下为自定义渲染器最常用的类型（源：`packages/flux-core/src/types/renderer-core.ts`、`packages/flux-core/src/types/resolved-node-types.ts`、`packages/flux-core/src/types/render-fragment-types.ts`；React 层签名在 `packages/flux-react-bindings/src/react-contracts.ts`）。

```ts
// 渲染器函数签名（React 层契约，@nop-chaos/flux-react-bindings）
type RendererComponent<S extends BaseSchema = BaseSchema> = (
  props: RendererComponentProps<S>,
) => RendererRenderOutput; // unknown（React 层惯例返回 ReactElement | null，见 RenderOutput 导出）

interface RendererComponentProps<S extends BaseSchema = BaseSchema> {
  id: string;
  path: SchemaPath;
  templateNode: TemplateNode<S>; // 编译产物节点（原 `schema` 成员已删除，勿再读 props.schema）
  node: NodeInstance<S>; // 节点实例
  props: Readonly<RendererResolvedProps<S>>; // 已解析的 schema 值（含捕获的逐字值）
  meta: ResolvedNodeMeta; // 已解析的元状态
  regions: Readonly<Record<string, RenderRegionHandle>>; // 子区域句柄
  events: Readonly<Record<string, RendererEventHandler | undefined>>;
  reactions: Readonly<Record<string, ReactionHandle>>; // kind:'reaction' 字段句柄
  helpers: RendererHelpers; // 稳定运行时工具
}

interface ResolvedNodeMeta {
  id?: string;
  className?: string;
  frameClassName?: string;
  when?: boolean;
  visible: boolean;
  hidden: boolean;
  disabled: boolean;
  testid?: string;
  frameWrap?: boolean | 'label' | 'group' | 'none';
  contextMenu?: unknown;
  changed: boolean;
  cid?: number;
}

interface RenderRegionHandle<R = unknown> {
  key: string;
  templateNode: TemplateNode | readonly TemplateNode[] | null;
  params?: readonly string[];
  render(options?: {
    scope?: ScopeRef;
    bindings?: Record<string, unknown>;
    instancePath?: readonly InstanceFrame[];
    scopeKey?: string;
    isolate?: boolean;
    pathSuffix?: string;
    actionScope?: ActionScope;
    componentRegistry?: ComponentHandleRegistryCore;
    ownerNodeInstance?: NodeInstance;
  }): R;
}

interface RendererHelpers {
  render: (input, options?) => RendererRenderOutput;
  evaluate: <T>(target: unknown, scope?: ScopeRef) => T;
  evaluateCompiled: <T>(target: CompiledRuntimeValue<T>, scope?: ScopeRef) => T;
  createScope: (patch?: object, options?) => ScopeRef;
  disposeScope: (scopeId: string) => void;
  dispatch: (
    action: ActionSchema | ActionSchema[] | CompiledActionProgram,
    ctx?,
  ) => Promise<ActionResult>;
  executeSource: (source: SourceSchema, options?) => Promise<ActionResult>;
}

interface RendererRegistry {
  register(definition: RendererDefinition, options?: { override?: boolean }): void;
  get(type: string): RendererDefinition | undefined;
  has(type: string): boolean;
  list(): RendererDefinition[];
}
```

`ReactionHandle`（`props.reactions[key]`）：`dispatch(ctx?)`（指令式派发，注入 `evaluationBindings` 与 per-fire AbortController）、`force(paths?)`（强制触发）、`ready()`（初始 paused → ready，首挂载必须调用）、`pause()`/`resume()`（计数式暂停）、`dispose()`、`configure(options)`（`bindingsProvider`/`scopeOverride`/`ignoreWritesTo`/`loadCallbacks`）、`getDebugState()`。schema 未声明 reaction 字段时 `props.reactions` 为空对象。handle 是 lazy 代理：运行时未 ready 前调用方法会被延迟到 ready 之后执行，不要依赖同步副作用。

---

## 注册渲染器（bindings）

组件与契约的唯二配对点是 `RendererBinding`；注册经 `@nop-chaos/flux-react`（re-export 自 `@nop-chaos/flux-react-bindings`）：

```ts
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react';

const registry = createRendererRegistry();
installBindings(registry, toRendererBindings([bindComponent(definition, MyRenderer)]));
```

| 函数                       | 签名                                                                                        | 用途                                             |
| -------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `bindComponent`            | `(definition, component) => RendererBinding`                                                | 把组件配到 `RendererDefinition` 上               |
| `toRendererBindings`       | `(entries: (RendererBinding \| RendererDefinition & { component })[]) => RendererBinding[]` | 归一化混合写法（组装/测试用）                    |
| `installBindings`          | `(registry, bindings) => registry`                                                          | 把 bindings 装进 registry（register + 绑定缓存） |
| `resolveRendererComponent` | `(definition, snapshotId?) => RendererComponent \| undefined`                               | 按 snapshot 解析可渲染组件                       |
| `createRendererRegistry`   | `(initialDefinitions?) => RendererRegistry`                                                 | 创建注册表（`@nop-chaos/flux-core`）             |

`RendererDefinition` 的契约面（`slots`/`genericSlots`/`unknownPropPolicy`/`validation`…）见 `docs/references/quick-reference.md` §RendererDefinition；重组件懒加载用 `createLazyRendererComponent`。

---

## 核心 Hooks

| Hook                                       | 返回                                    | 用途                                                                                               |
| ------------------------------------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `useRendererRuntime()`                     | `RendererRuntime`                       | 获取运行时实例                                                                                     |
| `useRendererRuntimeOrNull()`               | `RendererRuntime \| null`               | 同上，宿主外渲染时返回 null                                                                        |
| `useRenderScope()`                         | `ScopeRef`                              | 获取当前作用域引用                                                                                 |
| `useRendererEnv()`                         | `RendererEnv`                           | 当前 env（= `useRendererRuntime().env`）                                                           |
| `useScopeSelector(selector, eqFn?, opts?)` | `T`                                     | 响应式读取作用域数据（细粒度重渲染）                                                               |
| `useOwnScopeSelector(selector, eqFn?)`     | `T`                                     | 只订阅本 scope 自有键（不含继承）；无 `options` 参数（`enabled` 停用能力仅 `useScopeSelector` 有） |
| `useActionDispatcher()`                    | `Runtime['dispatch']`                   | 获取动作派发函数                                                                                   |
| `useDataSourceStatus(path, opts?)`         | `DataSourceStatusSummary \| undefined`  | 读 data-source 状态摘要                                                                            |
| `useStrictMode()`                          | `boolean`                               | 当前严格校验开关                                                                                   |
| `useRenderInstancePath()`                  | `readonly InstanceFrame[] \| undefined` | 当前实例路径（loop 上下文）                                                                        |

### useScopeSelector

```tsx
const userName = useScopeSelector((data) => data.user?.name);
const count = useScopeSelector(
  (data) => data.items?.length ?? 0,
  Object.is,
  { paths: ['items'] }, // 可选：限定监听路径以优化性能
);
```

`options` 字段：`{ enabled?: boolean; fallback?: T; paths?: readonly string[] }`

---

## 表单 Hooks

| Hook                                                    | 返回                                  | 用途                                                                              |
| ------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| `useCurrentForm()`                                      | `FormRuntime \| undefined`            | 获取最近的表单运行时                                                              |
| `useCurrentValidationScope()`                           | `ValidationScopeRuntime \| undefined` | 表单或最近校验宿主（page 兜底）                                                   |
| `useCurrentFormState(selector, eqFn?, opts?)`           | `T`                                   | 响应式读取表单 store 状态（`opts.paths`/`opts.path`/`opts.enabled`）              |
| `useCurrentValidationValues(selector, eqFn?, opts?)`    | `T`                                   | 只读 values 通道（无表单时落校验宿主）                                            |
| `useCurrentFormErrors(query?)`                          | `ValidationError[]`                   | 当前表单错误（`FormErrorQuery`：`path`/`ownerPath`/`sourceKinds`/`rule`）         |
| `useCurrentFormError(query, opts?)`                     | `ValidationError \| undefined`        | 单条错误                                                                          |
| `useCurrentFormFieldState(path, query?)`                | `FormFieldStateSnapshot`              | 字段校验状态（error/validating/touched/dirty/visited/submitting/submitAttempted） |
| `useValidationNodeState(path)`                          | `FormFieldStateSnapshot`              | 同上（query 仅 `{ path }`，等价 useChildFieldState）                              |
| `useFieldError(path)`                                   | `ValidationError \| undefined`        | 字段错误                                                                          |
| `useOwnedFieldState(path)` / `useChildFieldState(path)` | `FormFieldStateSnapshot`              | owner（ownerPath 锁定为 path）/ child 视角的字段状态                              |
| `useAggregateError(path, opts?)`                        | `ValidationError \| undefined`        | 聚合字段（input-table 等）的聚合错误                                              |
| `useCurrentFormModelGeneration()`                       | `number`                              | 表单模型代数（外部同步用）                                                        |

注意：`useCurrentFormFieldState` 返回的是**校验状态**快照；`effectiveDisabled`/`effectiveRequired`/`showError`/`interactive`/`readOnly` 这些**呈现态**由框架经 FieldFrame 注入（`selectCurrentFormFieldPresentation`），自定义控件禁用态直接读 `props.meta.disabled`。

### 表单读写示例

```tsx
function MyInput(props: RendererComponentProps<MyInputSchema>) {
  const { props: resolved, meta } = props;
  const form = useCurrentForm();

  const value = useCurrentFormState((s) => s.values[resolved.name]);
  const fieldState = useCurrentFormFieldState(resolved.name);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    form?.setValue(resolved.name, e.target.value);
  };

  return (
    <input
      value={value ?? ''}
      onChange={handleChange}
      disabled={meta.disabled}
      aria-invalid={fieldState.error ? true : undefined}
    />
  );
}
```

### FormRuntime 常用方法

```ts
form.setValue(name, value)        // 设置单值
form.setValues({ a: 1, b: 2 })    // 批量设置
form.submit()                     // 触发提交（Promise<ActionResult>）
form.reset(values?)               // 重置
form.validateForm(reason?)        // 全表校验
form.validateField(path)          // 单字段校验
form.clearErrors(path?)           // 清错误
form.appendValue(path, value)     // 数组追加
form.prependValue(path, value)    // 数组头部插入
form.insertValue(path, index, v)  // 数组指定位置插入
form.removeValue(path, index)     // 数组删除
form.moveValue(path, from, to)    // 数组移动
form.swapValue(path, a, b)        // 数组交换
form.replaceValue(path, value)    // 数组整体替换
form.refresh()                    // 重新执行 loadAction/initAction
```

---

## 上下文 Hooks

| Hook                            | 返回                                       | 用途                                                                 |
| ------------------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| `useCurrentPage()`              | `PageRuntime \| undefined`                 | 获取当前页面运行时（store + scope）                                  |
| `useCurrentSurfaceRuntime()`    | `SurfaceRuntime \| undefined`              | 获取当前 surface（弹层宿主）                                         |
| `useCurrentPickerRuntime()`     | `ActionContextPicker \| undefined`         | picker ambient（`pick` action 回调）                                 |
| `useCurrentNodeMeta()`          | `RenderNodeMeta`                           | 当前节点编译元信息（`{ id, path, type, cid?, templateNode, node }`） |
| `useCurrentNodeInstance()`      | `NodeInstance \| undefined`                | 当前节点实例                                                         |
| `useCurrentActionScope()`       | `ActionScope \| undefined`                 | 获取动作作用域                                                       |
| `useCurrentComponentRegistry()` | `ComponentHandleRegistry \| undefined`     | 组件句柄注册表（`component:<id>` 定位）                              |
| `useCurrentImportFrame()`       | `ImportFrame \| undefined`                 | `xui:imports` 词法帧                                                 |
| `useStructuralLoopContext()`    | `StructuralLoopRenderContext \| undefined` | loop/recurse 结构化上下文                                            |
| `usePageAmbientContexts()`      | `PageAmbientContextsValue \| null`         | 跨 surface 的 page ambient                                           |
| `useFormLayout()`               | `FormLayoutContextValue`                   | 表单布局（`mode`/`labelAlign`/`labelWidth`，均可选）                 |

---

## 工具 Hooks

| Hook                                                                                | 返回                                 | 用途                                   |
| ----------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------- |
| `useSchemaProps<S>(props)`                                                          | `Readonly<RendererResolvedProps<S>>` | 类型安全 props 桥接（= `props.props`） |
| `useRenderFragment()`                                                               | `RendererHelpers['render']`          | 渲染临时 schema 片段                   |
| `useDebouncedCallback` / `useDebouncedValue`                                        | 防抖回调 / 值                        | 通用防抖                               |
| `useInputComponentHandle` / `useSurfaceComponentHandle` / `useCompositeFieldHandle` | handle                               | 注册 `component:<id>` 可定位能力       |
| `useContainerDomRegistration` / `useResolvedContainer`                              | 容器 DOM 注册                        | 布局容器锚点                           |

---

## RendererComponentProps 数据来源

自定义渲染器函数签名 `(props: RendererComponentProps<S>) => ReactNode`，从 `props` 各通道读取数据：

| 来源                 | 用途                                                        |
| -------------------- | ----------------------------------------------------------- |
| `props.props`        | 已解析的 schema 值（label, variant…）                       |
| `props.meta`         | 已解析的元状态（disabled, visible, className, testid）      |
| `props.regions`      | 预编译子区域句柄（`regions.body.render()`）                 |
| `props.events`       | schema 事件处理器（`events.onClick`）                       |
| `props.reactions`    | `kind: 'reaction'` 字段的混合句柄（`dispatch()`/`force()`） |
| `props.helpers`      | 稳定运行时工具（render, evaluate, dispatch, createScope）   |
| `props.templateNode` | 编译产物节点（模板路径、arity 等；原 `schema` 通道已删除）  |

### 典型模式

```tsx
function MyRenderer(props: RendererComponentProps<MySchema>) {
  const { props: resolved, meta, regions, events, helpers } = props;
  const runtime = useRendererRuntime();
  const scope = useRenderScope();

  if (!meta.visible) return null;

  const body = regions.body?.render();
  const onClick = events.onClick;

  return (
    <div data-testid={meta.testid} className={cn('my-renderer', meta.className)}>
      {resolved.label}
      {body}
    </div>
  );
}
```
