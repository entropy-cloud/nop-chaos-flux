# Monitor：运行时遥测

> `<SchemaRenderer monitor>` 是一个**独立于 env 的遥测 prop**（类型 `RendererMonitor`，`packages/flux-core/src/types/monitor.ts`）。当前实现是最小通道：**只发 `error` 变体事件**（render boundary + compile 占位 + action 诊断兜底），不捕获 notify/fetcher，也没有动作生命周期 / API / 渲染生命周期事件族。不传则完全不启用，不影响任何运行时行为。

---

## Prop 与 payload

```ts
// packages/flux-core/src/types/monitor.ts
interface RendererMonitorErrorEvent {
  type: 'error';
  phase: 'compile' | 'render' | 'action' | 'expression' | 'api';
  error: unknown;
  nodeId?: string;
  path?: string;
  details?: Record<string, unknown>;
}
type RendererMonitor = (event: RendererMonitorErrorEvent) => void;
```

- `SchemaRendererProps.monitor?: RendererMonitor`（`packages/flux-core/src/types/renderer-hooks.ts`）；与 `11-host-integration.md` 的 `RendererEnv` 是相互独立的入口。
- monitor **不属于 `RendererEnv`**：prop 换引用不会重建 runtime（SchemaRenderer 内部走 ref 委托，`packages/flux-react/src/schema-renderer.tsx:265-267`）。

---

## 触发时机（当前全部 emit 点）

| phase        | 触发时机                                                                                                                    | payload 要点                                                                                               | 源码                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `render`     | 节点 `NodeErrorBoundary.componentDidCatch`                                                                                  | `{ error, nodeId }`                                                                                        | `packages/flux-react/src/node-error-boundary.tsx:150-154`                     |
| `render`     | 根 `SchemaRootErrorBoundary.componentDidCatch`                                                                              | `{ error }`                                                                                                | `packages/flux-react/src/node-error-boundary.tsx:109-112`                     |
| `render`     | runtime/page/surface **创建失败**（`creation` memo 落失败分支，effect 中补发）                                              | `{ error, details: { source: 'runtime-creation' } }`                                                       | `packages/flux-react/src/schema-renderer.tsx:325-337`                         |
| `compile`    | error 编译节点以占位降级渲染时，`CompileErrorPlaceholder` 挂载 effect 每节点发一次                                          | `{ error: Error('Schema compile failed at <path>: <code message>; ...'), path, details: { diagnostics } }` | `packages/flux-react/src/compile-error-placeholder.tsx`                       |
| `action`     | `onActionError` 诊断回调**自身 throw** 的兜底（fire-and-forget）                                                            | `{ error, details: { source: 'onActionError-hook' } }`                                                     | `packages/flux-action-core/src/action-dispatcher/action-diagnostics.ts:24-41` |
| `expression` | 类型联合中的保留位；**当前无 emit 点**                                                                                      | —                                                                                                          | `packages/flux-core/src/types/monitor.ts` 注释标明为已知缺口                  |
| `api`        | 类型联合中的保留位；**当前无 emit 点**（runtime 宿主问题报告 `reportRuntimeHostIssue` 只走 `env.notify`，不再转发 monitor） | —                                                                                                          | `packages/flux-core/src/utils/runtime-host-reporting.ts`                      |

传递链路：prop → `monitorRef` 稳定包装 → 两路分发——① `createRendererRuntime({ monitor })` → action dispatcher ctx（`packages/flux-runtime/src/runtime-factory.ts:624`）；② `<MonitorContext value={props.monitor}>` 包住编译树（`packages/flux-react/src/schema-renderer.tsx:576-577`）→ boundary / 占位组件消费。

根编译失败时 `<SchemaRenderer>` 渲染 error 样式占位（`<SchemaRootCompileError>`：`data-slot="schema-root-error"`、`data-mode="error"`，文案 `Schema compile failed: …`，`packages/flux-react/src/schema-renderer.tsx:199-207`）；只有 import 预加载中才渲染 loading 态（`data-slot="schema-root-status"` + `Schema is preparing.`）。

emit 语义：fire-and-forget。monitor 回调自身 throw 被吞掉并 `console.warn('[flux] monitor threw:', ...)`，绝不影响主流程（`packages/flux-react/src/monitor-emit.ts`）。

---

## 宿主接法

```tsx
import type { RendererMonitor } from '@nop-chaos/flux-core';

const monitor: RendererMonitor = (event) => {
  if (event.type === 'error') {
    apm.recordError(event.error, {
      phase: event.phase,
      nodeId: event.nodeId,
      path: event.path,
      details: event.details,
    });
  }
};

<SchemaRenderer
  schemaUrl="app://main"
  schema={schema}
  env={env}
  formulaCompiler={compiler}
  monitor={monitor}
/>;
```

典型用途：

- **渲染健康监控**：`phase: 'render'` 事件 ≈ 用户看到过 fallback Alert（节点级降级或整页失败）。
- **编译问题可见性**：生产 strict 关闭时编译失败不 throw，`phase: 'compile'` 事件 + `details.diagnostics` 是唯一的结构化信号（配合 `data-flux-compile-error` DOM 锚点）。
- **诊断钩子自愈追踪**：`phase: 'action'` 事件说明宿主自己的 `onActionError` 抛了异常。

---

## 当前未覆盖的范围（已知缺口）

以下均以源码为准（`packages/flux-core/src/types/monitor.ts` 头注释）：

- 只有 `error` 变体；无 `action:start/end`、`api:request/response`、`render:start/end`、`notify` 等事件族。
- **不自动捕获 `env.notify` / `env.fetcher`**——业务错误 toast（`env.notify('error', msg)`）不产生 monitor 事件；宿主要捕获需在自己的 env 实现里埋点。
- 表达式求值错误监控走 `ExpressionExecutionEnv.monitor.onError`（`RendererEnv` 上的可选字段，`packages/flux-core/src/types/expression-env-types.ts`），与 `<SchemaRenderer monitor>` 是两条通道，尚未打通。
- E2E 捕获业务错误 toast 也不能依赖 monitor（无 notify 变体）：用宿主 notify 实现埋点，或依赖 flux-test runner 的默认浏览器错误门（console.error / pageerror / unhandled rejection，见 `13-testing.md`）。
