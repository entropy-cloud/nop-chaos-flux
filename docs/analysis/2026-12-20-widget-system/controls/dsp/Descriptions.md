# Descriptions 描述列表

> DSP-17 · 展示 · 平台 W/M · kind display · valueKind record · a11y `description list`
> 继承：BaseProps、LayoutProps

## 用途

键值详情：详情页、回单、审计信息、只读表单。它是只读展示，不承担编辑。

## 值模型

`Record<string, unknown>` 或 `DescriptionItem[]`。空值 `{}`。

```ts
interface DescriptionItem {
  key: string;
  label: ReactNode;
  children: ReactNode;
  span?: number;
  labelStyle?: CSSProperties;
  contentStyle?: CSSProperties;
}
```

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性         | 类型                         | 默认           | 说明                         |
| ------------ | ---------------------------- | -------------- | ---------------------------- |
| `items`      | `DescriptionItem[]`          | —              | 条目；与 `data` 二选一。     |
| `data`       | `Record<string, unknown>`    | —              | 原始记录；由 `column` 映射。 |
| `column`     | `number \| Responsive`       | `3`            | 每行列数。                   |
| `layout`     | `'horizontal' \| 'vertical'` | `'horizontal'` | 标签与值的位置。             |
| `bordered`   | `boolean`                    | `false`        | 带边框表格样式。             |
| `size`       | `'sm' \| 'md' \| 'lg'`       | `'md'`         | 密度。                       |
| `colon`      | `boolean`                    | `true`         | 标签后冒号。                 |
| `title`      | `ReactNode`                  | —              | 标题。                       |
| `extra`      | `ReactNode`                  | —              | 右上角操作。                 |
| `emptyText`  | `ReactNode`                  | i18n           | 空值占位。                   |
| `labelWidth` | `number \| string`           | —              | 标签宽度。                   |

## 事件

`onItemClick(key, item)`（可选）。

## 插槽

`title`、`extra`、`label`、`content`、`empty`。

## 状态与变体

`horizontal`、`vertical`、`bordered`、`responsive`。长内容跨列。

## 键盘与可访问性

- `dl/dt/dd`；视觉顺序与 DOM 顺序一致。
- 值中的链接/按钮可聚焦，标签不是焦点。
- 超长值可换行，不截断关键审计信息。
- 响应式降列不改变阅读顺序。

## 平台适配

- 移动端默认 1 列、`vertical` 标签在上；表格样式保留。
- 长数字和账号允许换行或等宽字体。

## 组合与相关控件

- 可编辑 → `Form`。
- 表格 → `Table`。
- 审计 → `AuditTrail` 模式。
- 回单 → `InvoiceViewer` 模式。

## 反例与边界

- 不用 `Descriptions` 编辑值。
- 不隐藏空字段而不说明；用 `emptyText` 或显式省略策略。
- 不把敏感值直接渲染；用 `SensitiveValue`。
