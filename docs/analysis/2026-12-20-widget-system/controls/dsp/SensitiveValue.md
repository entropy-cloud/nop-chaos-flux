# SensitiveValue 敏感值

> DSP-18 · 展示 · 平台 W/M · kind display · valueKind scalar · a11y `text`
> 继承：BaseProps、PermissionProps、A11yProps

## 用途

展示需要脱敏、受控揭示和审计的敏感值：银行账号、卡号、余额、身份证、手机号、薪资、KYC 资料。它是值级策略，不是 CSS 模糊。

## 值模型

`scalar`（string / number / Decimal）。展示的是策略处理后的值；原始值只在内存中，不进入 DOM 属性、日志或导出。

## 属性

### 继承

- `PermissionProps`：`permission`、`redaction`、`audit`、`policy`。

### 专有

| 属性              | 类型                                                                           | 默认     | 说明                                      |
| ----------------- | ------------------------------------------------------------------------------ | -------- | ----------------------------------------- |
| `value`           | `scalar`                                                                       | `*`      | 原始值。                                  |
| `format`          | `'text' \| 'account' \| 'card' \| 'phone' \| 'idCard' \| 'money'`              | `'text'` | 展示格式；只影响显示。                    |
| `mask`            | `string`                                                                       | 策略决定 | 掩码模板，如 `'**** **** **** {last4}'`。 |
| `level`           | `'none' \| 'partial' \| 'full'`                                                | 策略决定 | 脱敏级别。                                |
| `visible`         | `boolean`                                                                      | —        | 受控揭示。                                |
| `defaultVisible`  | `boolean`                                                                      | `false`  | 非受控揭示。                              |
| `onVisibleChange` | `(visible: boolean) => void`                                                   | —        | 揭示变化。                                |
| `reveal`          | `{ permission: string; reason: 'required' \| 'optional'; timeoutMs?: number }` | 策略     | 揭示条件。                                |
| `copyable`        | `boolean`                                                                      | 策略     | 复制；受策略约束。                        |
| `exportable`      | `boolean`                                                                      | 策略     | 导出；受策略约束。                        |
| `printable`       | `boolean`                                                                      | 策略     | 打印；受策略约束。                        |
| `watermark`       | `string`                                                                       | —        | 揭示时的水印。                            |
| `onReveal`        | `() => void`                                                                   | —        | 揭示事件（审计）。                        |
| `onCopy`          | `() => void`                                                                   | —        | 复制事件（审计）。                        |
| `reasonRequired`  | `boolean`                                                                      | 策略     | 揭示前必须填写原因。                      |

## 事件

`onReveal`、`onCopy`、`onExport`、`onPrint`、`onVisibleChange`、`onReasonSubmit(reason)`。

## 插槽

`prefix`、`suffix`、`revealTrigger`、`copy`、`actions`、`reasonDialog`。

## 状态与变体

`masked`、`revealed`、`expired`（超时重新脱敏）、`denied`、`loading`、`error`。不同级别用文本/图标区分，不只靠颜色。

## 键盘与可访问性

- 读屏只读到掩码后的文本；“显示”按钮有可访问名与 `aria-pressed`。
- 揭示后超时自动恢复掩码，并播报“已重新隐藏”。
- 原因对话框是 `dialog`，焦点陷阱，提交后揭示。
- 不用 `aria-label` 泄露原始值；不在 title 中放原文。
- 复制按钮只在策略允许时出现，并播报结果。

## 平台适配

- 移动端“按住查看”是可选交互，必须同时有按钮入口；按住时显示水印与倒计时。
- 防截屏由平台能力尽力而为；不能作为唯一保护。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 表格单元格 → `Table` 列的 `render` 返回 `SensitiveValue`。
- 详情 → `Descriptions` 的值。
- 导出 → 同一 `RedactionPolicy` 在导出管道再执行一次。
- 安全输入 → `SecureInput`。

## 反例与边界

- 不用 CSS `filter: blur()` 或透明文本伪装脱敏；DOM 中仍有原文。
- 不把脱敏后的值作为表单值提交。
- 不在日志、错误消息、图表 tooltip 中泄露原文。
- 不把“揭示”当成永久权限；默认超时。
