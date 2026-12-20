# Steps 步骤条

> NAV-06 · 导航 · 平台 W/M · kind primitive · valueKind scalar · a11y `list`
> 继承：BaseProps、A11yProps

## 用途

展示流程进度：下单、审批、开户、导入、工单。它显示阶段，不承载阶段内容（内容在 `Wizard`）。

## 值模型

`number`（当前步骤索引，从 0 或 1，由 `startIndex` 明确）或 `string`（key）。空值表示尚未开始。

## 属性

| 属性             | 类型                                         | 默认           | 说明                       |
| ---------------- | -------------------------------------------- | -------------- | -------------------------- |
| `items`          | `StepItem[]`                                 | `*`            | 步骤。                     |
| `current`        | `number \| string`                           | `0`            | 当前步骤。                 |
| `status`         | `'wait' \| 'process' \| 'finish' \| 'error'` | `'process'`    | 当前步骤状态。             |
| `direction`      | `'horizontal' \| 'vertical'`                 | `'horizontal'` | 方向。                     |
| `labelPlacement` | `'horizontal' \| 'vertical'`                 | `'horizontal'` | 标签位置。                 |
| `size`           | `'sm' \| 'md' \| 'lg'`                       | `'md'`         | 尺寸。                     |
| `clickable`      | `boolean`                                    | `false`        | 可点击切换。               |
| `onChange`       | `(index: number \| string) => void`          | —              | 点击切换。                 |
| `progressDot`    | `boolean \| ((iconDot, item) => ReactNode)`  | `false`        | 点状样式。                 |
| `percent`        | `number`                                     | —              | 进度百分比（可替代步骤）。 |
| `responsive`     | `boolean`                                    | `true`         | 窄屏自动竖向或紧凑。       |

```ts
interface StepItem {
  key?: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  status?: 'wait' | 'process' | 'finish' | 'error';
  disabled?: boolean;
}
```

## 事件

`onChange`、`onStepClick(index)`。

## 插槽

`icon`、`title`、`description`、`progressDot`。

## 状态与变体

`horizontal`、`vertical`、`dot`、`navigation`、`error`、`finish`、`process`、`wait`。

## 键盘与可访问性

- `ol/li`；当前项 `aria-current="step"`。
- 可点击时每项是按钮，Enter/Space 切换；不可点击时无焦点。
- 状态有文本或图标，不只靠颜色。
- 错误步骤有“错误”可访问名。

## 平台适配

- 移动端默认竖向或只显示当前/总数；可横向滚动。
- 触控目标 ≥ 44×44（可点击时）。

## 组合与相关控件

- 分步表单 → `Wizard`。
- 审批记录 → `ApprovalFlow` 模式。
- 标签页 → `Tabs`（不是步骤）。

## 反例与边界

- 不用步骤条替代标签页。
- 不让错误步骤静默跳过。
- 不在步骤过多时强行横向挤压。
