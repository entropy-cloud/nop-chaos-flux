# ImageViewer 图片预览

> DSP-07 · 展示 · 平台 W/M · kind display · valueKind none · a11y `dialog`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

全屏查看一组图片：缩放、旋转、翻转、切换、下载。它是浮层，不是图片本身。

## 值模型

无值。`images` 与 `index` 是展示状态。

## 属性

### 继承

- `PopupProps`：`open`、`onOpenChange`、`mask`、`dismissOnEsc`、`returnFocus` 等。

### 专有

| 属性                    | 类型                                                                        | 默认        | 说明               |
| ----------------------- | --------------------------------------------------------------------------- | ----------- | ------------------ |
| `images`                | `{ src: string; alt: string; caption?: ReactNode; downloadUrl?: string }[]` | `*`         | 图片集合。         |
| `index`                 | `number`                                                                    | `0`         | 当前索引。         |
| `defaultIndex`          | `number`                                                                    | `0`         | 非受控索引。       |
| `onIndexChange`         | `(index: number) => void`                                                   | —           | 切换。             |
| `zoomable`              | `boolean`                                                                   | `true`      | 缩放。             |
| `rotatable`             | `boolean`                                                                   | `true`      | 旋转。             |
| `flippable`             | `boolean`                                                                   | `false`     | 翻转。             |
| `minScale` / `maxScale` | `number`                                                                    | `0.5` / `5` | 缩放范围。         |
| `wheelZoom`             | `boolean`                                                                   | `true`      | 滚轮缩放。         |
| `doubleClickZoom`       | `boolean`                                                                   | `true`      | 双击缩放。         |
| `swipe`                 | `boolean`                                                                   | `true`      | 手势切换。         |
| `toolbar`               | `boolean \| ReactNode`                                                      | `true`      | 工具栏。           |
| `downloadable`          | `boolean`                                                                   | `false`     | 下载按钮；需权限。 |
| `onDownload`            | `(image, index) => void`                                                    | —           | 下载回调。         |

## 事件

`onIndexChange`、`onOpenChange`、`onZoom`、`onRotate`、`onDownload`。

## 插槽

`toolbar`、`caption`、`counter`、`thumbnail`。

## 状态与变体

`open`、`loading`、`error`、`zoomed`、`single`、`gallery`。

## 键盘与可访问性

- `role="dialog"` + `aria-modal`；标题是当前图片的 alt/caption。
- ←→ 切换，+/- 缩放，R 旋转，Esc 关闭，Tab 在工具栏内循环。
- 打开时焦点进入关闭按钮或图片；关闭后归还触发元素。
- 索引播报“第 n 张，共 m 张”；缩放比例播报。
- 图片 alt 必填；工具栏按钮有可访问名。

## 平台适配

- 移动端：捏合缩放、双击缩放、滑动切换、下滑关闭；安全区。
- 手势与页面滚动仲裁；缩放边界回弹。
- 长按保存需权限提示。

## 组合与相关控件

- 缩略图 → `Image`。
- 文档 → `DocumentViewer`。
- 视频 → `MediaPlayer`。

## 反例与边界

- 不用 `ImageViewer` 查看 PDF/OFD。
- 不在图片之间切换时丢失缩放状态策略（每图独立或重置，需明确）。
- 不隐藏关闭按钮。
