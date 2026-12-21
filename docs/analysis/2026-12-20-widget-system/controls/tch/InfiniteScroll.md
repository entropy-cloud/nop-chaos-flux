# InfiniteScroll 无限滚动

> TCH-02 · 触控 · 平台 M（桌面列表同样适用） · kind primitive · valueKind none · a11y 需“加载更多”按钮
> 继承：BaseProps、PlatformProps

## 用途

滚动到底部时自动加载下一页：消息流、流水、日志、商品列表。它是数据加载能力，不是列表本身。

## 值模型

无值。`hasMore`、`loading`、`error` 是状态；`onLoadMore` 是动作。

## 属性

| 属性             | 类型                          | 默认         | 说明                     |
| ---------------- | ----------------------------- | ------------ | ------------------------ |
| `hasMore`        | `boolean`                     | `true`       | 是否还有更多。           |
| `loading`        | `boolean`                     | `false`      | 加载中。                 |
| `onLoadMore`     | `() => void \| Promise<void>` | `*`          | 加载更多。               |
| `threshold`      | `number`                      | `200`        | 距底部多少像素触发。     |
| `direction`      | `'down' \| 'up'`              | `'down'`     | 正向或反向（聊天）。     |
| `disabled`       | `boolean`                     | `false`      | 禁用。                   |
| `error`          | `Error`                       | —            | 加载失败；停止自动重试。 |
| `onRetry`        | `() => void`                  | —            | 重试。                   |
| `loadMoreText`   | `ReactNode`                   | i18n         | 加载中。                 |
| `noMoreText`     | `ReactNode`                   | i18n         | 没有更多。               |
| `errorText`      | `ReactNode`                   | i18n         | 失败。                   |
| `scrollTarget`   | `Ref \| string`               | 最近滚动容器 | 绑定滚动区。             |
| `immediateCheck` | `boolean`                     | `true`       | 内容不足一屏时立即加载。 |

## 事件

`onLoadMore`、`onReachEnd`、`onRetry`、`onStateChange(state)`。

## 插槽

`loading`、`noMore`、`error`、`retry`。

## 状态与变体

`idle`、`loading`、`hasMore`、`noMore`、`error`、`disabled`、`reverse`。

## 键盘与可访问性

- 自动加载不能是唯一方式：提供“加载更多”按钮，键盘可触发。
- 加载/到底/失败状态用 `aria-live="polite"` 播报，节流。
- 新内容插入时保持焦点与滚动锚点；不在用户阅读时强制跳到底部。
- 反向列表（聊天）进入时定位到底部，向上加载历史。

## 平台适配

- 移动端与桌面都适用；移动端指纹区、惯性滚动。
- 与 `PullToRefresh` 共存时分别占用顶部/底部手势。
- 与横向 `SwipeCell` 做手势仲裁。

## 组合与相关控件

- 列表 → `List`、`Table`、`Timeline`。
- 分页 → `Pagination.mode='loadMore'`。
- 数据源 → `DataSource` 游标分页。

## 反例与边界

- 不在失败后无限自动重试。
- 不把“没有更多”静默隐藏。
- 不在加载时清空已加载内容。
