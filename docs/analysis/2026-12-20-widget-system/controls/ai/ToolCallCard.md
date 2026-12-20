# ToolCallCard 工具调用卡

> AI-04 · 智能 · 平台 W/M · kind composite · valueKind record · a11y `disclosure + status`
> 继承：BaseProps、A11yProps

## 用途

展示一次工具调用的参数、状态、耗时、结果、错误与授权：搜索、代码执行、数据库查询、外部 API。它是可审计的执行记录，不是普通卡片。

## 值模型

```ts
interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  status: 'pending' | 'running' | 'success' | 'error' | 'denied' | 'timeout' | 'cancelled';
  result?: unknown;
  error?: string;
  startedAt?: Date;
  finishedAt?: Date;
  durationMs?: number;
  requiresApproval?: boolean;
  riskLevel?: 'low' | 'medium' | 'high' | 'critical';
}
```

## 属性

| 属性            | 类型                          | 默认      | 说明       |
| --------------- | ----------------------------- | --------- | ---------- |
| `call`          | `ToolCall`                    | `*`       | 调用记录。 |
| `defaultOpen`   | `boolean`                     | `false`   | 默认展开。 |
| `collapsible`   | `boolean`                     | `true`    | 可折叠。   |
| `renderResult`  | `(result, call) => ReactNode` | JSON 查看 | 结果渲染。 |
| `showArguments` | `boolean`                     | `true`    | 显示参数。 |
| `showDuration`  | `boolean`                     | `true`    | 显示耗时。 |
| `onRetry`       | `() => void`                  | —         | 重试。     |
| `onCancel`      | `() => void`                  | —         | 取消。     |
| `onApprove`     | `() => void`                  | —         | 授权。     |
| `onDeny`        | `() => void`                  | —         | 拒绝。     |
| `approvalText`  | `ReactNode`                   | i18n      | 授权说明。 |
| `riskLevel`     | `ToolCall['riskLevel']`       | 调用内    | 风险级别。 |

## 事件

`onRetry`、`onCancel`、`onApprove`、`onDeny`、`onOpenChange`、`onArgumentCopy`。

## 插槽

`header`、`icon`、`arguments`、`result`、`error`、`actions`、`approval`、`footer`。

## 状态与变体

`pending`、`running`、`success`、`error`、`denied`、`timeout`、`cancelled`、`awaitingApproval`。

## 键盘与可访问性

- 头部是 disclosure 按钮，`aria-expanded`/`aria-controls`；参数与结果是区域。
- 状态有文本（“运行中”“成功”“失败”），不只靠颜色或动画。
- 结果代码块可复制、可横向滚动；长结果折叠。
- 授权按钮明确“允许/拒绝”，拒绝是安全默认；高风险调用必须人工确认。
- 完成/失败用 `aria-live` 播报一次。

## 平台适配

- 移动端紧凑头部，详情展开；参数和结果横向滚动。
- 授权用底部 sheet；指纹/密码可结合 `SecureInput`。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 人机确认 → `HumanInTheLoop` 模式。
- 结果表格 → `Table`。
- 代码结果 → `CodeEditor(readOnly)`。
- 审批 → `ApprovalFlow`。

## 反例与边界

- 不自动执行高风险工具而不确认。
- 不隐藏错误或超时。
- 不在参数中泄露密钥；用 `SensitiveValue` 或脱敏。
- 不把工具调用当普通消息气泡。
