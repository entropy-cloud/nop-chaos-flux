# DynamicRenderer 动态加载

> 运行时拉取一段 Flux schema 并就地渲染（服务端下发表单/区块）。整页级「按路径取 schema」用宿主 `env.loadPage`（见 `../11-host-integration.md`）。

> 源码：`packages/flux-renderers-basic/src/dynamic-renderer.tsx` · 契约：`packages/flux-renderers-basic/src/aux-renderer-definitions.ts`

## 最小示例

```json
{
  "type": "dynamic-renderer",
  "loadAction": { "action": "ajax", "args": { "url": "/api/dynamic-form-schema" } },
  "body": [{ "type": "spinner" }]
}
```

- `loadAction` 的 `result.data` 必须是含字符串 `type` 的 schema 对象（如 `{ "type": "form", "body": [...] }`）；不是 schema 则落错误态
- `body` 是加载中/未加载时的 fallback 内容（加载中额外显示 Spinner + 加载文案）
- `autoLoad` 默认 `true`（挂载即触发）

## Props

| 属性         | 类型           | 默认值 | 说明                                                                                           |
| ------------ | -------------- | ------ | ---------------------------------------------------------------------------------------------- |
| `loadAction` | `ActionSchema` | —      | 拉取 schema 的动作；缺省（且 `autoLoad` 开启）时组件直接处于错误态（`loadAction is required`） |
| `autoLoad`   | `boolean`      | `true` | `false` 时不自动加载，只渲染 `body`，等 `component:refresh`                                    |
| `body`       | region         | —      | 加载中/未加载的 fallback 内容                                                                  |

通用属性见 `../README.md#5-跨组件共性`。

## 组件方法

| `component:<id>` | 参数 | 返回     | 说明                                                                                                |
| ---------------- | ---- | -------- | --------------------------------------------------------------------------------------------------- |
| `refresh`        | —    | `{ ok }` | 重新评估并执行 `loadAction`；先中止在途请求。`loadAction` 缺失或求值抛错返回 `{ ok: false, error }` |

```json
{
  "type": "dynamic-renderer",
  "id": "dynamicArea",
  "loadAction": { "action": "ajax", "args": { "url": "/api/dynamic-content?section=${section}" } },
  "body": [{ "type": "spinner" }]
}
```

```json
{
  "type": "button",
  "label": "刷新",
  "onClick": { "action": "component:refresh", "componentId": "dynamicArea" }
}
```

## 进阶

- **自动重载**：`loadAction` 的变化检测键为 `action|api|data`（`api` 取 `args.api ?? args.url`，`data` 取 `args.data`，均字符串化比较）——解析结果变化时自动重新加载。
- **请求取消**：每次加载经 AbortController 串联；`refresh` 或组件卸载都会中止前一次在途请求（中止的结果不会覆盖新结果）。
- **错误态**：加载失败/响应非 schema 时渲染 destructive 错误条（`role="alert"`），不影响页面其余部分；修正后 `refresh` 即恢复。
