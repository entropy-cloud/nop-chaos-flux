# Splitter 分隔面板

> LAY-08 · 布局 · 平台 W/M（M: adapted） · kind layout · valueKind array · a11y `separator`
> 继承：BaseProps、LayoutProps、PlatformProps、A11yProps

## 用途

可拖拽的分栏：代码/预览、主表/详情、左侧导航/内容、对账左右栏。它不是普通的 Grid 间距。

## 值模型

`number[]`，各面板的尺寸（像素或百分比，由 `unit` 决定）。空值使用 `defaultSize`。`normalize`：总数守恒、夹到每面板 `min/max`、按顺序。

## 属性

### 继承

- `LayoutProps`、`PlatformProps`。

### 专有

| 属性           | 类型                         | 默认           | 说明           |
| -------------- | ---------------------------- | -------------- | -------------- |
| `panels`       | `PanelConfig[]`              | `*`            | 面板配置。     |
| `direction`    | `'horizontal' \| 'vertical'` | `'horizontal'` | 分隔方向。     |
| `size`         | `number[]`                   | —              | 受控尺寸。     |
| `defaultSize`  | `number[]`                   | 均分           | 非受控。       |
| `onResize`     | `(sizes: number[]) => void`  | —              | 拖动中。       |
| `onResizeEnd`  | `(sizes: number[]) => void`  | —              | 拖动结束。     |
| `gutterSize`   | `number`                     | `6`            | 分隔条尺寸。   |
| `snap`         | `boolean`                    | `false`        | 吸附。         |
| `snapOffset`   | `number`                     | `24`           | 吸附阈值。     |
| `persistKey`   | `string`                     | —              | 尺寸持久化键。 |
| `keyboardStep` | `number`                     | `10`           | 键盘调整步长。 |
| `disabled`     | `boolean`                    | `false`        | 禁止拖动。     |

```ts
interface PanelConfig {
  key: string;
  content: ReactNode;
  min?: number;
  max?: number;
  defaultSize?: number;
  collapsible?: boolean;
  collapsed?: boolean;
}
```

## 事件

`onResize`、`onResizeEnd`、`onCollapse(key, collapsed)`。

## 插槽

`panel`、`gutter`、`handle`。

## 状态与变体

`horizontal`、`vertical`、`nested`、`collapsed`、`disabled`、`dragging`。

## 键盘与可访问性

- 分隔条 `role="separator"`，`aria-orientation`，`aria-valuenow/min/max`，`aria-controls` 指向面板。
- ←→ 或 ↑↓ 调整，Home/End 到极值，Enter 折叠/展开，双击恢复均分。
- 面板内容保持可聚焦；分隔条本身可 Tab 到达。
- 尺寸变化播报“面板宽度 320 像素”。

## 平台适配

- 移动端默认上下堆叠或只读；需要分栏时提供切换按钮而不是拖动。
- `support.mobile = 'adapted'`：允许单面板全屏 + 切换。
- 触控分隔条命中区 ≥ 44×44。

## 组合与相关控件

- 普通布局 → `Grid`/`Flex`。
- 对账 → `ReconciliationPanel` 模式。
- 代码预览 → `CodeEditor + RichTextViewer`。

## 反例与边界

- 不嵌套超过两层分栏。
- 不给分隔条设置 `tabindex=-1`。
- 不把关键内容放在可被拖到 0 宽的面板里。
