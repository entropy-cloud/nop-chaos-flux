# Icon 图标

> DSP-05 · 展示 · 平台 W/M · kind display · valueKind none · a11y 装饰或 `img`
> 继承：BaseProps

## 用途

渲染图标，并明确它是装饰性还是信息性。它是图标注册表的消费端，不是按钮（按钮用 `Button shape="icon"`）。

## 值模型

无值。`name` 或 `svg`/children 提供图形。

## 属性

| 属性     | 类型                  | 默认           | 说明                                             |
| -------- | --------------------- | -------------- | ------------------------------------------------ |
| `name`   | `string`              | —              | 注册表中的图标名。                               |
| `svg`    | `string \| ReactNode` | —              | 自定义 SVG；与 `name` 二选一。                   |
| `size`   | `number \| Size`      | `'md'`         | 尺寸。                                           |
| `color`  | `string`              | `currentColor` | 颜色。                                           |
| `spin`   | `boolean`             | `false`        | 旋转（加载）；尊重减少动效。                     |
| `rotate` | `number`              | `0`            | 旋转角度。                                       |
| `label`  | `string`              | —              | 信息性图标的可访问名；提供时不再 `aria-hidden`。 |

## 事件

无。

## 插槽

`default`（自定义 SVG 内容）。

## 状态与变体

`decorative`（默认）、`informative`（有 `label`）、`spin`。

## 键盘与可访问性

- 默认 `aria-hidden="true"` 且不可聚焦。
- 信息性图标必须 `role="img"` + `aria-label`。
- 图标不能是唯一交互入口；外包按钮并给按钮可访问名。

## 平台适配

- 图标尺寸不随 `compact` 缩小到不可见；最小 16px。
- 高对比模式下使用 `currentColor`。

## 组合与相关控件

- 按钮 → `Button`。
- 状态 → `Badge`。
- 空态 → `StateView`。

## 反例与边界

- 不用图标替代文本标签（除非在已知图标语义的工具条，并有可访问名）。
- 不在图标组件里绑定点击行为。
