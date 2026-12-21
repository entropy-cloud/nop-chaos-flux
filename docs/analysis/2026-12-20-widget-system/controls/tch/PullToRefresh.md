# PullToRefresh 下拉刷新

> TCH-01 · 触控 · 平台 M · kind primitive · valueKind none · a11y 无自身语义（需替代按钮）
> 继承：BaseProps、PlatformProps

## 用途

列表顶部下拉触发刷新：消息、订单、流水、告警。它是滚动区域的能力，不是页面控件。

## 值模型

无值。`refreshing` 是状态，`onRefresh` 是动作。

## 属性

| 属性           | 类型                          | 默认         | 说明                         |
| -------------- | ----------------------------- | ------------ | ---------------------------- |
| `refreshing`   | `boolean`                     | `false`      | 刷新中。                     |
| `onRefresh`    | `() => void \| Promise<void>` | `*`          | 刷新；Promise 结束自动收起。 |
| `threshold`    | `number`                      | `60`         | 触发阈值。                   |
| `maxDistance`  | `number`                      | `120`        | 最大下拉距离。               |
| `disabled`     | `boolean`                     | `false`      | 禁用。                       |
| `text`         | `ReactNode`                   | i18n         | 下拉提示。                   |
| `loadingText`  | `ReactNode`                   | i18n         | 刷新中。                     |
| `successText`  | `ReactNode`                   | i18n         | 成功。                       |
| `errorText`    | `ReactNode`                   | i18n         | 失败。                       |
| `duration`     | `number`                      | `200`        | 回弹动画。                   |
| `haptic`       | `boolean`                     | `false`      | 触觉反馈。                   |
| `scrollTarget` | `Ref \| string`               | 最近滚动容器 | 绑定的滚动区域。             |
| `indicator`    | `ReactNode`                   | 默认         | 自定义指示器。               |

## 事件

`onRefresh`、`onStateChange(state)`（`pull`/`ready`/`refreshing`/`success`/`error`）。

## 插槽

`indicator`、`text`、`icon`。

## 状态与变体

`idle`、`pulling`、`ready`、`refreshing`、`success`、`error`、`disabled`。

## 键盘与可访问性

- 下拉手势没有键盘等价物：必须提供一个可见的“刷新”按钮（可放在工具栏或列表头部）。
- 刷新状态用 `aria-live="polite"` 播报；不逐像素播报。
- `prefers-reduced-motion` 时缩短或取消回弹动画。

## 平台适配

- 只在移动端；与 `ScrollArea` 绑定。
- 嵌套滚动时只有最外层可触发；横向滑动优先（手势仲裁）。
- 安全区顶部偏移。
- 触屏与鼠标滚轮不冲突。

## 组合与相关控件

- 列表 → `List` + `PullToRefresh` + `InfiniteScroll`。
- 滚动容器 → `ScrollArea.pullToRefresh`。
- 刷新失败 → `Alert` 或 toast，保留旧数据。

## 反例与边界

- 不在非滚动区域使用。
- 不嵌套两层下拉刷新。
- 不把刷新做成唯一的数据更新方式。
