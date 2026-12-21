# Wizard 向导

> FRM-06 · 表单 · 平台 W/M · kind composite · valueKind record · a11y `navigation + form`
> 继承：BaseProps、FieldProps、LayoutProps、A11yProps

## 用途

分步表单：开户、KYC、导入、结算、配置。它拥有步骤状态与逐步校验，共享一个表单值；不复制每一步的表单。

## 值模型

`Record<string, unknown>`，整个向导一个值。步骤只是视图与校验分组。

## 属性

### 继承

- `FieldProps`、`LayoutProps`。

### 专有

| 属性                                   | 类型                                            | 默认           | 说明                          |
| -------------------------------------- | ----------------------------------------------- | -------------- | ----------------------------- |
| `steps`                                | `WizardStep[]`                                  | `*`            | 步骤定义。                    |
| `current`                              | `number`                                        | —              | 受控当前步骤。                |
| `defaultCurrent`                       | `number`                                        | `0`            | 非受控。                      |
| `onChange`                             | `(step: number) => void`                        | —              | 步骤变化。                    |
| `linear`                               | `boolean`                                       | `true`         | 必须按顺序。                  |
| `clickable`                            | `boolean`                                       | `false`        | 可点步骤切换。                |
| `validateOnNext`                       | `boolean`                                       | `true`         | 下一步前校验当前步。          |
| `onNext`                               | `(step, values) => boolean \| Promise<boolean>` | —              | 下一步钩子；返回 false 阻止。 |
| `onPrev`                               | `(step, values) => void`                        | —              | 上一步。                      |
| `onFinish`                             | `(values, context) => void \| Promise<void>`    | `*`            | 完成。                        |
| `nextText` / `prevText` / `finishText` | `ReactNode`                                     | i18n           | 按钮文案。                    |
| `loading`                              | `boolean`                                       | `false`        | 提交中。                      |
| `result`                               | `ReactNode`                                     | —              | 完成页。                      |
| `orientation`                          | `'horizontal' \| 'vertical'`                    | `'horizontal'` | 步骤条方向。                  |
| `progress`                             | `boolean`                                       | `true`         | 显示进度。                    |
| `preserve`                             | `boolean`                                       | `true`         | 切换步骤保留值。              |
| `draft`                                | `boolean`                                       | `false`        | 草稿。                        |
| `onDraftSave`                          | `(values) => void \| Promise<void>`             | —              | 保存草稿。                    |
| `draftKey`                             | `string`                                        | —              | 本地草稿键。                  |
| `errorSummary`                         | `boolean`                                       | `true`         | 当前步错误汇总。              |

```ts
interface WizardStep {
  key: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  content: ReactNode;
  rules?: Rule[];
  optional?: boolean;
  disabled?: boolean;
}
```

## 事件

`onChange`、`onNext`、`onPrev`、`onFinish`、`onDraftSave`、`onStepError`。

## 插槽

`header`、`steps`、`content`、`footer`、`actions`、`result`、`draft`。

## 状态与变体

`idle`、`validating`、`submitting`、`success`、`error`、`draftSaved`、`linear`、`clickable`。

## 键盘与可访问性

- 步骤条是导航列表（`ol/li`），当前 `aria-current="step"`；可点击时是按钮。
- 步骤切换后焦点移到新步骤的标题（`h2`）或第一个错误；`aria-live` 播报“第 n 步，共 m 步”。
- 每步有 heading 与说明；错误汇总可跳转。
- 上一步/下一步/完成按钮顺序稳定；提交中禁用并 `aria-busy`。
- 草稿保存有状态播报。

## 平台适配

- 移动端纵向步骤或只显示“当前/总数”；动作区吸底并避让键盘。
- 长步骤可滚动；完成按钮不遮挡内容。

## 组合与相关控件

- 步骤条 → `Steps`。
- 表单 → `Form`。
- 导入 → `DataImportWizard` 模式。
- KYC → `KYCForm` 模式。

## 反例与边界

- 不给每步建一个 Form。
- 不在未校验时允许跳到最后一步（除非显式 `linear=false`）。
- 不在切换步骤时丢失值。
- 不把草稿当成正式提交。
