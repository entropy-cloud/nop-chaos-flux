# Carousel 轮播

> DSP-16 · 展示 · 平台 W/M · kind display · valueKind none · a11y `region` + `tablist`
> 继承：BaseProps、CollectionProps

## 用途

在同一区域轮流展示多屏内容：Banner、公告、产品图、引导页。它是展示，不是分页数据控件。

## 值模型

无表单值。`activeIndex` 是视图状态。

## 属性

### 继承

- `CollectionProps`：`items`、`getKey`、`renderItem`。

### 专有

| 属性                     | 类型                      | 默认       | 说明                                  |
| ------------------------ | ------------------------- | ---------- | ------------------------------------- |
| `activeIndex`            | `number`                  | `0`        | 受控索引。                            |
| `defaultActiveIndex`     | `number`                  | `0`        | 非受控索引。                          |
| `onChange`               | `(index: number) => void` | —          | 切换。                                |
| `autoPlay`               | `boolean`                 | `false`    | 自动播放；`reduceMotion` 时强制关闭。 |
| `interval`               | `number`                  | `4000`     | 间隔毫秒。                            |
| `pauseOnHover`           | `boolean`                 | `true`     | 悬停暂停。                            |
| `pauseOnFocus`           | `boolean`                 | `true`     | 聚焦暂停。                            |
| `loop`                   | `boolean`                 | `true`     | 循环。                                |
| `effect`                 | `'slide' \| 'fade'`       | `'slide'`  | 切换效果。                            |
| `showIndicators`         | `boolean`                 | `true`     | 指示器。                              |
| `showArrows`             | `boolean`                 | `true`     | 箭头。                                |
| `gesture`                | `boolean`                 | `true`     | 触摸滑动。                            |
| `height` / `aspectRatio` | `number \| string`        | —          | 尺寸。                                |
| `dotsPosition`           | `'inside' \| 'outside'`   | `'inside'` | 指示器位置。                          |

## 事件

`onChange(index)`, `onBeforeChange(from, to)`, `onSwipe(direction)`。

## 插槽

`item`、`indicator`、`arrowPrev`、`arrowNext`、`empty`。

## 状态与变体

`idle`、`playing`、`paused`、`dragging`、`single`、`empty`。

## 键盘与可访问性

- 容器 `region` + `aria-roledescription="carousel"`；每屏 `group` + `aria-roledescription="slide"` 和“第 n 屏，共 m 屏”。
- 指示器是 `tablist`，每屏是 `tab`；←→ 切换，Home/End 到首尾。
- 自动播放必须有暂停按钮；`pauseOnFocus` 必须生效。
- 非活动屏用 `aria-hidden` 且不可聚焦。
- 尊重 `prefers-reduced-motion`。

## 平台适配

- 移动端手势滑动，指示器在底部；与页面垂直滚动做手势仲裁。
- 自动播放默认关闭；用户显式开启后也要可暂停。
- 图片懒加载，首屏优先。

## 组合与相关控件

- 图片查看 → `ImageViewer`。
- 引导页 → `Carousel` + `Steps`（或 `OnboardingTour` 模式）。
- 公告 → `NoticeBar`（单行滚动）或 `Carousel`。

## 反例与边界

- 不自动播放带声音/视频的内容。
- 不在轮播中放需要长时间阅读的表单。
- 不隐藏暂停按钮。
