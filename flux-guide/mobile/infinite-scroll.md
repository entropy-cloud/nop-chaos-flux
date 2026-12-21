# 触底加载（`infinite-scroll`）

> 容器型手势组件：哨兵元素进入视口（或贴近视口）时自动触发 `onLoadMore` 加载下一页。下拉刷新用 [`pull-refresh`](pull-refresh.md)，两者可嵌套互补。

> 源码：`packages/flux-renderers-mobile/src/infinite-scroll.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

## 最小示例

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "infinite-scroll",
      "hasMore": "${pageState.hasMore}",
      "loading": "${pageState.loading}",
      "error": "${pageState.error}",
      "onLoadMore": {
        "action": "ajax",
        "args": { "url": "/api/list?page=${pageState.next}" },
        "then": { "action": "setValue", "args": { "path": "pageState.loading", "value": false } },
      },
      "body": [{ "type": "text", "text": "${pageState.items}" }],
    },
  ],
}
```

## Props

| 属性             | 类型              | 默认值                     | 说明                                                                                |
| ---------------- | ----------------- | -------------------------- | ----------------------------------------------------------------------------------- |
| `distance`       | number            | `200`                      | 触发加载的提前量（px），作为 IntersectionObserver 的 bottom rootMargin              |
| `immediateCheck` | boolean           | `true`                     | 挂载时若内容不足一屏（哨兵贴近视口）立即触发一次加载                                |
| `hasMore`        | boolean           | —                          | 宿主受控：`false` 表示已全部加载（finished 态）；`true`/未设置 继续可加载           |
| `loading`        | boolean           | —                          | 宿主受控：`true` 时显示加载中并暂停自动触发                                         |
| `error`          | boolean \| string | —                          | 宿主受控：`true`/字符串进入 error 态并暂停自动加载；非空字符串覆盖 `errorText` 显示 |
| `loadingText`    | string            | i18n「加载中...」          | 加载中文案                                                                          |
| `finishedText`   | string            | i18n「没有更多了」         | 完成文案                                                                            |
| `errorText`      | string            | i18n「加载失败，点击重试」 | 错误文案（`error` 为非空字符串时被覆盖）                                            |
| `disabled`       | boolean           | `false`                    | 禁用滚动加载                                                                        |

通用属性见 `../README.md#5-跨组件共性`。

## 事件

| 事件         | payload                        | 说明                                                                                                                                                    |
| ------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onLoadMore` | `{ type: "loadmore", source }` | `source` 区分触发路径：`intersection`（哨兵进入视口）/ `immediate`（挂载时不足一屏）/ `retry`（点击错误重试按钮）；payload 注入动作 args（`${source}`） |

## 插槽

| 插槽   | 说明                                     |
| ------ | ---------------------------------------- |
| `body` | 列表内容；组件内部在其后追加哨兵与状态条 |

## 进阶

- **受控三态**：`hasMore` / `loading` / `error` 是宿主驱动的 schema props（可绑表达式）。状态判定顺序：`error` → error；`hasMore === false` → finished；`loading` → loading。组件自身不发请求，结果由宿主写回这些 props。
- **错误只能手动重试**：`error` 态完全暂停自动加载（观察器与 `immediateCheck` 都被拦），仅错误条上的重试按钮可恢复；宿主清除 `error`（即使不动 `loading`）也会解除组件内部的 in-flight 保护。
- **嵌套内滚列表可用**：哨兵会向上找第一个 `overflow-y: auto/scroll` 祖先作为观察 root，找不到才退回视口——页面头部 + 内滚列表 + 底栏的布局也能正常触底。
- **动作失败不崩**：`onLoadMore` reject / 同步抛错由组件吞掉（DEV 构建打印诊断），失败应通过 `error` prop 呈现给用户。
