# ColorPicker 颜色选择

> INP-08 · 输入 · 平台 W/M · kind input · valueKind scalar · a11y `textbox + dialog`
> 继承：BaseProps、FieldProps、PopupProps、A11yProps

## 用途

选择或输入颜色：主题、状态色、标签色、图表系列色。它不是任意字符串输入。

## 值模型

`string`。规范形式由 `format` 决定：`#rrggbb`、`#rrggbbaa`、`rgb(...)`、`hsl(...)`。空值 `''` 表示未选。`normalize`：解析并转为目标格式；非法值保留原始输入并标错，不静默变黑。

## 属性

### 继承

- `FieldProps`、`PopupProps`（呈现形态与关闭协议）。

### 专有

| 属性               | 类型                      | 默认          | 说明                         |
| ------------------ | ------------------------- | ------------- | ---------------------------- |
| `format`           | `'hex' \| 'rgb' \| 'hsl'` | `'hex'`       | 值格式。                     |
| `alpha`            | `boolean`                 | `false`       | 是否支持透明度。             |
| `presets`          | `string[]`                | 主题色板      | 预设颜色。                   |
| `showInput`        | `boolean`                 | `true`        | 可手动输入。                 |
| `showEyedropper`   | `boolean`                 | 支持时 `true` | 屏幕取色；需浏览器能力检测。 |
| `showClear`        | `boolean`                 | `true`        | 清空。                       |
| `onChangeComplete` | `(value: string) => void` | —             | 关闭面板或停止拖动后提交。   |

## 事件

`onChange`、`onChangeComplete`、`onClear`。

## 插槽

`swatch`、`presets`、`input`、`trigger`。

## 状态与变体

`idle`、`open`、`dragging`、`disabled`、`readOnly`、`error`。触发器显示色块 + 文本值。

## 键盘与可访问性

- 触发器是 textbox + 色块；点击打开 `dialog` 语义的弹层。
- 弹层内：色相/饱和度/亮度/透明度各是带标签的滑块；预设是按钮组。
- 十六进制输入支持 `#` 前缀、3/6/8 位；非法时 `aria-invalid` 并保留输入。
- 色块不能是唯一信息；同时显示文本值。

## 平台适配

- 移动端默认底部 sheet；取色器区域需要足够大的触控目标。
- 原生吸管在移动端通常不可用，隐藏而不是禁用。
- 键盘弹起时面板避让。

## 组合与相关控件

- 主题设置 → `SettingsPage` + `ColorPicker`。
- 图表系列色 → `ArrayField` + `ColorPicker`。
- 标签色 → `Tag` 的编辑态。

## 反例与边界

- 不用 `ColorPicker` 选任意 CSS（渐变、变量）；用 `CodeEditor` 或文本。
- 不做无文本反馈的纯色块。
- 不在每次拖动时提交到服务端；用 `onChangeComplete`。
