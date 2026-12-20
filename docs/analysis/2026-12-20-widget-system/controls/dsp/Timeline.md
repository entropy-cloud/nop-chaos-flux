# Timeline 时间线

> DSP-14 · 展示 · 平台 W/M · kind display · valueKind dataset · a11y `list`
> 继承：BaseProps、CollectionProps

## 用途

按时间展示事件：审批记录、交易流水、变更历史、告警处置。它是只读数据展示，不承担编辑（编辑用 `Form` 或 `Table.editMode`）。

## 值模型

`TimelineItem[]`：

```ts
interface TimelineItem {
  key: string;
  title: ReactNode;
  description?: ReactNode;
  time?: Date | string;
  status?: 'default' | 'success' | 'warning' | 'error' | 'processing';
  icon?: ReactNode;
  color?: string;
  content?: ReactNode;
  actions?: ActionConfig[];
}
```

## 属性

### 继承

- `CollectionProps`：`items`、`getKey`、`renderItem`、`empty`。

### 专有

| 属性          | 类型                               | 默认     | 说明               |
| ------------- | ---------------------------------- | -------- | ------------------ |
| `mode`        | `'left' \| 'right' \| 'alternate'` | `'left'` | 节点位置。         |
| `reverse`     | `boolean`                          | `false`  | 倒序。             |
| `pending`     | `boolean \| ReactNode`             | `false`  | 末尾“进行中”节点。 |
| `pendingText` | `ReactNode`                        | i18n     | 进行中文案。       |
| `itemRender`  | `(item, index) => ReactNode`       | —        | 自定义节点。       |
| `timeFormat`  | `string`                           | 地区     | 时间格式。         |

## 事件

`onItemClick`、`onAction(action, item)`。

## 插槽

`dot`、`title`、`description`、`time`、`actions`、`pending`。

## 状态与变体

`default`、`success`、`warning`、`error`、`processing`、`pending`。状态有图标或文本，不只靠颜色。

## 键盘与可访问性

- 有序列表语义（`ol/li`）；每项有标题与时间，时间用 `<time datetime>`。
- 动作按钮可聚焦，名称清楚；时间线本身不拦截键盘。
- 交替布局在读屏中仍按时间顺序输出，不按视觉左右。

## 平台适配

- 移动端固定左侧，`alternate` 自动降级；长描述换行。
- 大量条目虚拟化或分页。

## 组合与相关控件

- 审计 → `AuditTrail` 模式。
- 交易 → `TransactionTimeline` 模式。
- 审批 → `ApprovalFlow` 模式。

## 反例与边界

- 不用时间线编辑数据。
- 不按视觉位置打乱 DOM 顺序。
- 不省略时间或状态文本。
