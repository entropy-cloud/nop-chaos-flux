# 移动端原生组件专题

> `@nop-chaos/flux-renderers-mobile` 提供面向移动端的 16 个组件：触摸手势容器、底部弹层、展示类（倒计时/通知栏/滚轮）。所有组件只负责手势检测与 UI 呈现，**没有 `api` 类取数属性**——数据请求一律由事件（`onRefresh` / `onLoadMore` / `onSelect`…）挂动作完成（见 `../04-action-system.md`）。

## 组件清单

| type                | 文件                                     | 定位                                               |
| ------------------- | ---------------------------------------- | -------------------------------------------------- |
| `pull-refresh`      | [pull-refresh.md](pull-refresh.md)       | 下拉刷新容器（方向锁定 down）；上拉加载不用它。    |
| `infinite-scroll`   | [infinite-scroll.md](infinite-scroll.md) | 触底自动加载下一页的容器；刷新首页不用它。         |
| `swipe-cell`        | [swipe-cell.md](swipe-cell.md)           | 左右滑出操作区的单元格；行内快捷删除 / 归档。      |
| `countdown`         | [countdown.md](countdown.md)             | 倒计时文本（时长或目标时间戳），纯展示。           |
| `notice-bar`        | [notice-bar.md](notice-bar.md)           | 单行通知栏：溢出跑马灯、多条轮播、可关闭。         |
| `floating-panel`    | [floating-panel.md](floating-panel.md)   | 多锚点可拖拽的底部面板；移动端详情 / 筛选抽屉。    |
| `floating-bubble`   | [floating-panel.md](floating-panel.md)   | 可拖拽磁吸悬浮球，作快捷入口。                     |
| `action-sheet`      | [action-sheet.md](action-sheet.md)       | 触发按钮 + 底部选项面板（列表 / 宫格）。           |
| `number-keyboard`   | [action-sheet.md](action-sheet.md)       | 受控虚拟数字键盘；只派发事件，不写表单。           |
| `index-bar`         | [index-bar.md](index-bar.md)             | 侧边字母索引条，通讯录式长列表快速定位。           |
| `image-viewer`      | [image-viewer.md](image-viewer.md)       | 全屏图片预览：捏合缩放 / 横滑翻页 / 下滑关闭。     |
| `picker-view`       | [wheel-picker.md](wheel-picker.md)       | 内联滚轮（无弹层）；表单字段用 wheel-picker。      |
| `wheel-picker`      | [wheel-picker.md](wheel-picker.md)       | 滚轮弹层选择，确认后写表单；纯内联用 picker-view。 |
| `wheel-date-picker` | [wheel-picker.md](wheel-picker.md)       | 滚轮日期选择（YYYY-MM-DD）。                       |
| `wheel-time-picker` | [wheel-picker.md](wheel-picker.md)       | 滚轮时间选择（HH:mm）。                            |
| `wheel-cascader`    | [wheel-picker.md](wheel-picker.md)       | 滚轮级联选择（父子列联动）。                       |

## 宿主前提

以下均可在源码中证实：

- **触摸事件**：`pull-refresh` / `swipe-cell` / `floating-panel` / `floating-bubble` / `index-bar` / `picker-view` / `image-viewer` 只监听 `touchstart` / `touchmove` / `touchend` / `touchcancel`，不监听鼠标事件，鼠标无法驱动；桌面调试需开启浏览器触摸模拟。
- **滚动检测**：`infinite-scroll` 依赖 `IntersectionObserver`（以最近的可滚动祖先为 root）；`swipe-cell` / `notice-bar` 用 `ResizeObserver` 跟随尺寸变化。
- **弹层族**：`action-sheet` / `number-keyboard` / wheel 弹层 / `image-viewer` 渲染 `position: fixed` 全屏层——全局 z-index 坐席 + 打开期间锁定页面滚动（共享 `useLockScroll`，所有权契约见 `docs/architecture/mobile-responsive-baseline.md` §11.5；closeReason 词汇见 `docs/architecture/surface-lifecycle-callbacks.md`）；前三者底部带 `nop-safe-bottom` 安全区内边距。
- **内置文案**：走 i18n `flux.mobile.*` 键（代码内置中文 defaultValue），宿主需初始化 i18n（见 `../12-i18n.md`）。
- **注册**：`registerMobileRenderers(registry)`（`@nop-chaos/flux-renderers-mobile`），注册方式见 `../README.md`。

## 通用约定

- **事件驱动取数**：事件 payload 会同时作为表达式变量注入动作 args，例如 `pull-refresh` 的 `onRefresh` 里可写 `${threshold}`、`infinite-scroll` 的 `onLoadMore` 里可写 `${source}`。
- **手势轴向**：手势组件用 `touch-action` 声明轴向所有权（如下拉刷新 `pan-x`、滑动单元格 `pan-y`），避免与页面滚动/浏览器手势抢事件。
- **触摸目标**：滚轮类触发按钮最小 44px（`min-h-11`），滚轮行高默认 44px；动作面板条目与数字键盘按键 48px。
- 通用属性（`id` / `className` / `when` / `disabled` / `testid` 等）见 `../README.md#5-跨组件共性`。
