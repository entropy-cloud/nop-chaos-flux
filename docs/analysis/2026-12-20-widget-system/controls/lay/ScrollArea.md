# ScrollArea 滚动区域

> LAY-09 · 布局 · 平台 W/M · kind layout · valueKind none · a11y `region`（可滚动时）
> 继承：BaseProps、LayoutProps、PlatformProps

## 用途

自定义滚动容器：固定高度列表、代码区、聊天记录、横向卡片带。它也是下拉刷新与无限滚动的宿主。

## 值模型

无值。滚动位置是视图状态，可通过 `scrollTo` 命令式控制。

## 属性

### 继承

- `LayoutProps`、`PlatformProps`。

### 专有

| 属性                          | 类型                                        | 默认         | 说明           |
| ----------------------------- | ------------------------------------------- | ------------ | -------------- |
| `maxHeight` / `height`        | `number \| string`                          | —            | 容器高度。     |
| `orientation`                 | `'vertical' \| 'horizontal' \| 'both'`      | `'vertical'` | 滚动方向。     |
| `scrollbar`                   | `'auto' \| 'always' \| 'hover' \| 'hidden'` | `'auto'`     | 滚动条策略。   |
| `scrollbarSize`               | `number`                                    | `8`          | 滚动条尺寸。   |
| `smooth`                      | `boolean`                                   | `false`      | 平滑滚动。     |
| `overscroll`                  | `'auto' \| 'contain' \| 'none'`             | `'contain'`  | 过度滚动行为。 |
| `onScroll`                    | `(event, position) => void`                 | —            | 滚动（节流）。 |
| `onReachStart` / `onReachEnd` | `() => void`                                | —            | 到达边界。     |
| `threshold`                   | `number`                                    | `48`         | 触底阈值。     |
| `hasMore`                     | `boolean`                                   | `false`      | 还有更多。     |
| `loadingMore`                 | `boolean`                                   | `false`      | 加载更多中。   |
| `onLoadMore`                  | `() => void`                                | —            | 触底加载。     |
| `pullToRefresh`               | `boolean`                                   | `false`      | 启用下拉刷新。 |
| `refreshing`                  | `boolean`                                   | `false`      | 刷新中。       |
| `onRefresh`                   | `() => void`                                | —            | 下拉刷新。     |
| `viewportRef`                 | `Ref`                                       | —            | 视口引用。     |
| `stickyHeader`                | `boolean`                                   | `false`      | 子项吸顶。     |
| `virtual`                     | `boolean`                                   | 大列表自动   | 虚拟化。       |

## 事件

`onScroll`、`onReachStart`、`onReachEnd`、`onLoadMore`、`onRefresh`。

## 插槽

`default`、`top`、`bottom`、`loadingMore`、`refreshIndicator`。

## 状态与变体

`vertical`、`horizontal`、`both`、`hiddenScrollbar`、`refreshing`、`loadingMore`、`noMore`。

## 键盘与可访问性

- 内容溢出时容器可聚焦：`tabindex="0"` + `aria-label`（“可滚动区域：...”）。
- ↑↓/PageUp/PageDown/Home/End 必须能滚动；隐藏滚动条不隐藏键盘能力。
- 不得形成键盘陷阱：Tab 能离开。
- 触底加载用 `aria-live` 播报，不重复。

## 平台适配

- 移动端惯性滚动、安全区、软键盘避让。
- `PullToRefresh` 与 `InfiniteScroll` 通过属性接入，而不是在外面再包一层抢手势。
- 横向滚动与 `SwipeCell`/`Carousel` 的手势仲裁由能力层处理。

## 组合与相关控件

- 下拉刷新 → `PullToRefresh`。
- 无限滚动 → `InfiniteScroll`。
- 虚拟列表 → `List`/`Table` 内建。
- 分隔面板 → `Splitter`。

## 反例与边界

- 不嵌套同方向滚动容器。
- 不在滚动区里放 `position: sticky` 之外的双层吸顶。
- 不用滚动区替代分页而不加载更多提示。
