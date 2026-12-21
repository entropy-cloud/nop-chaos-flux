# SignaturePad 签名板

> INP-10 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `img + alternative input`
> 继承：BaseProps、FieldProps、A11yProps

## 用途

手写签名：合同签署、柜面确认、收货签收、审批签字。它输出可嵌入表单的签名数据，不是图片上传控件。

## 值模型

`string`，默认是 PNG data URL；`exportFormat = 'svg'` 时是 SVG 字符串。空值 `''`。`normalize`：裁剪空白边、按 `maxSize` 缩放、保持透明背景（除非 `backgroundColor`）。

## 属性

### 继承

- `FieldProps`、`BaseProps`。

### 专有

| 属性                      | 类型                       | 默认            | 说明                       |
| ------------------------- | -------------------------- | --------------- | -------------------------- |
| `width`                   | `number`                   | `100%`          | 画布宽。                   |
| `height`                  | `number`                   | `160`           | 画布高。                   |
| `penColor`                | `string`                   | `'#111827'`     | 笔迹颜色。                 |
| `backgroundColor`         | `string`                   | `'transparent'` | 背景。                     |
| `lineWidth`               | `number`                   | `2`             | 基础线宽。                 |
| `minDistance`             | `number`                   | `1`             | 采点最小距离。             |
| `smoothing`               | `number`                   | `0.5`           | 平滑系数，0–1。            |
| `trim`                    | `boolean`                  | `true`          | 导出时裁剪空白。           |
| `exportFormat`            | `'png' \| 'jpeg' \| 'svg'` | `'png'`         | 导出格式。                 |
| `maxSize`                 | `number`                   | `1024`          | 导出最长边像素。           |
| `undo` / `redo` / `clear` | `boolean`                  | `true`          | 工具按钮。                 |
| `typeMode`                | `boolean`                  | `false`         | 允许打字签名作为等价输入。 |
| `onEnd`                   | `(value: string) => void`  | —               | 一次笔迹结束。             |

## 事件

`onChange`、`onBegin`、`onEnd`、`onUndo`、`onClear`。

## 插槽

`toolbar`、`hint`、`typedAlternative`。

## 状态与变体

`idle`、`drawing`、`filled`、`disabled`、`readOnly`、`error`。`typeMode` 是同一控件的输入模式，不是新控件。

## 键盘与可访问性

- 画布是 `img` 语义，带“签名，已签署/未签署”的替代文本。
- 必须提供非绘图等价输入：`typeMode` 的打字签名，或上传已有签名图片。
- 撤销/清除按钮可键盘操作；画布本身不要求键盘绘制。
- 签名值变化不逐笔播报。

## 平台适配

- 用 Pointer Events；绘制时阻止页面滚动（手势仲裁中优先级高于滚动）。
- 高 DPI 画布；移动端横屏可扩大画布。
- 触控笔压感可选；不依赖压感才能签署。

## 组合与相关控件

- 合同签署 → `DocumentViewer` + `SignaturePad` + `Checkbox`（同意条款）。
- 柜面确认 → `Keypad` + `SignaturePad`。
- 图片签名 → `Upload`，不是本控件。

## 反例与边界

- 不用 `SignaturePad` 采集指纹/人脸。
- 不把签名当唯一的法律证据；需要时间戳、身份、审计记录配合。
- 不返回 canvas 元素；只返回值。
