# 下拉刷新（`pull-refresh`）

> 容器型手势组件：下拉内容区域超过阈值后松手，触发 `onRefresh` 动作刷新数据。方向锁定为 `down`——上拉加载更多用 [`infinite-scroll`](infinite-scroll.md)。

> 源码：`packages/flux-renderers-mobile/src/pull-refresh.tsx` · 契约：`packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`

## 最小示例

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "data-source",
      "id": "src",
      "name": "listData",
      "action": "ajax",
      "args": { "url": "/api/list" },
    },
    {
      "type": "pull-refresh",
      "onRefresh": { "action": "refreshSource", "targetId": "listData" },
      "body": [{ "type": "text", "text": "${listData}" }],
    },
  ],
}
```

## Props

| 属性                | 类型     | 默认值            | 说明                                       |
| ------------------- | -------- | ----------------- | ------------------------------------------ |
| `direction`         | `"down"` | `"down"`          | 锁定为下拉；上拉加载属于 `infinite-scroll` |
| `threshold`         | number   | `60`              | 触发刷新的下拉距离（px）                   |
| `pullingText`       | string   | i18n「下拉刷新」  | 未达阈值时的提示                           |
| `loosingText`       | string   | i18n「释放刷新」  | 达到阈值后的提示                           |
| `loadingText`       | string   | i18n「加载中...」 | 加载中的提示（伴随 spinner）               |
| `successText`       | string   | i18n「刷新成功」  | 成功提示                                   |
| `successDuration`   | number   | `500`             | 成功/失败提示的停留时长（ms）              |
| `animationDuration` | number   | `300`             | 松手回弹动画时长（ms）                     |
| `disabled`          | boolean  | `false`           | 禁用后不绑定任何触摸处理                   |

通用属性见 `../README.md#5-跨组件共性`。

## 事件

| 事件        | payload                                     | 说明                                                                                                               |
| ----------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `onRefresh` | `{ type: "refresh", direction, threshold }` | 完成下拉（松手时位移 ≥ `threshold`）后派发；`direction` 恒为 `"down"`，payload 同时注入动作 args（`${threshold}`） |

状态机：`normal → pulling → loosing → loading → success | error → normal`。`pulling` / `loosing` 是拖拽过程中的瞬时态；`onRefresh` 完成后进入 `success`，reject 进入 `error`（显示「刷新失败」，无 spinner），两者停留 `successDuration` 后自动回到 `normal`。

## 插槽

| 插槽   | 说明                     |
| ------ | ------------------------ |
| `body` | 被下拉手势覆盖的内容区域 |

## 进阶

- **失败可见**：`onRefresh` reject 不是静默复位——进入 `error` 态显示「刷新失败」（该文案无对应 prop，走固定 i18n），停留 `successDuration` 后可再次下拉重试。
- **阻尼曲线**：下拉超过 `threshold` 后按 rubberband 双曲曲线做视觉阻尼（渐近饱和于 2×threshold）；释放判定始终读原始位移，阻尼只影响视觉。
- **不重复触发**：`loading` / `success` 期间的再次下拉被忽略；系统 `touchcancel`（多指、来电、滚动接管）不视为松手，直接回弹且不派发 `onRefresh`。
- **指示器不占布局**：提示条为 `position: absolute` 外溢元素，threshold 内 body 的屏幕位移与手指 1:1，超过后按阻尼曲线渐近 2×threshold；body 内容不足一屏仍可拖拽。
