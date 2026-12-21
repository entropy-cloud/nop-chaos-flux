# Fieldset 字段组

> FRM-03 · 表单 · 平台 W/M · kind composite · valueKind none · a11y `group`
> 继承：BaseProps、LayoutProps、A11yProps

## 用途

把相关字段分成一组：基本信息、联系方式、权限、高级设置。它提供分组标题、说明、折叠与栅格，不引入新的值模型。

## 值模型

无值。子字段各自有值。

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性           | 类型                      | 默认      | 说明                                 |
| -------------- | ------------------------- | --------- | ------------------------------------ |
| `legend`       | `ReactNode`               | `*`       | 组标题；渲染为 `legend` 或 heading。 |
| `description`  | `ReactNode`               | —         | 组说明。                             |
| `children`     | `ReactNode`               | `*`       | 字段。                               |
| `columns`      | `number \| Responsive`    | 继承 Form | 组内列数。                           |
| `collapsible`  | `boolean`                 | `false`   | 可折叠。                             |
| `defaultOpen`  | `boolean`                 | `true`    | 默认展开。                           |
| `open`         | `boolean`                 | —         | 受控展开。                           |
| `onOpenChange` | `(open: boolean) => void` | —         | 展开变化。                           |
| `disabled`     | `boolean`                 | `false`   | 组内禁用。                           |
| `readOnly`     | `boolean`                 | `false`   | 组内只读。                           |
| `bordered`     | `boolean`                 | `false`   | 边框。                               |
| `size`         | `Size`                    | 继承      | 尺寸。                               |

## 事件

`onOpenChange`。

## 插槽

`legend`、`description`、`default`、`extra`。

## 状态与变体

`open`、`collapsed`、`disabled`、`readOnly`、`bordered`、`error`（组内有错误）。

## 键盘与可访问性

- 原生 `fieldset` + `legend`；可折叠时头部是 disclosure 按钮，`aria-expanded`/`aria-controls`。
- 组内错误汇总可聚焦到第一个错误字段。
- 标题层级由 `headingLevel` 决定，不跳过层级。

## 平台适配

- 移动端默认单列；可折叠组用于高级设置。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 单字段 → `Field`。
- 多步 → `Wizard`。
- 标签页分组 → `Tabs` + `Fieldset`。

## 反例与边界

- 不用 `Fieldset` 承载独立值模型（用 `SubForm`）。
- 不嵌套过深；两层足够。
- 不在折叠组里隐藏必填错误而不提示。
