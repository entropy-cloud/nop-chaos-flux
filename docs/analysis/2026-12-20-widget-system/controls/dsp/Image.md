# Image 图片

> DSP-06 · 展示 · 平台 W/M · kind display · valueKind none · a11y `img`
> 继承：BaseProps

## 用途

展示图片：内容图、缩略图、插图、头像之外的图片。预览由 `ImageViewer` 承担。

## 值模型

无值。`src` 是展示数据。

## 属性

| 属性                 | 类型                                                       | 默认      | 说明                                 |
| -------------------- | ---------------------------------------------------------- | --------- | ------------------------------------ |
| `src`                | `string`                                                   | `*`       | 图片地址。                           |
| `alt`                | `string`                                                   | `*`       | 替代文本；装饰图必须显式 `alt=""`。  |
| `width` / `height`   | `number \| string`                                         | —         | 尺寸。                               |
| `aspectRatio`        | `number \| string`                                         | —         | 宽高比；设置后按比例布局，避免抖动。 |
| `fit`                | `'cover' \| 'contain' \| 'fill' \| 'none' \| 'scale-down'` | `'cover'` | 填充方式。                           |
| `radius`             | `number \| string`                                         | `0`       | 圆角。                               |
| `lazy`               | `boolean`                                                  | `true`    | 懒加载。                             |
| `placeholder`        | `ReactNode`                                                | 骨架      | 加载占位。                           |
| `fallback`           | `ReactNode`                                                | 错误图标  | 加载失败回退。                       |
| `preview`            | `boolean \| ImageViewerProps`                              | `false`   | 点击预览。                           |
| `caption`            | `ReactNode`                                                | —         | 图注；渲染为 `figcaption`。          |
| `onLoad` / `onError` | `(event) => void`                                          | —         | 生命周期。                           |

## 事件

`onLoad`、`onError`、`onClick`（预览时）。

## 插槽

`placeholder`、`fallback`、`caption`、`overlay`。

## 状态与变体

`loading`、`loaded`、`error`、`previewable`。有 `caption` 时用 `figure`。

## 键盘与可访问性

- `img` + `alt`；信息图必须有描述性 alt，不用文件名。
- 装饰图 `alt=""` 且不可聚焦。
- `preview` 时外层是按钮，Enter/Space 打开；预览器管理焦点。
- 长图不因截断丢失 alt 信息。

## 平台适配

- 懒加载与响应式 `srcset`；移动端避免超大原图。
- 长按保存/分享需权限与提示（可选）。
- 预览手势由 `ImageViewer` 处理。

## 组合与相关控件

- 全屏查看 → `ImageViewer`。
- 视频/音频 → `MediaPlayer`。
- 文档 → `DocumentViewer`。
- 头像 → `Avatar`。

## 反例与边界

- 不省略 `alt`。
- 不用 `background-image` 承载信息图。
- 不在图片上放不可聚焦的点击操作。
