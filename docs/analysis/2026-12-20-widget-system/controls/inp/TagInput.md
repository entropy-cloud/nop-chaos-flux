# TagInput 标签输入

> INP-05 · 输入 · 平台 W/M · kind input · valueKind array · a11y `combobox + listbox`
> 继承：BaseProps、FieldProps、InputProps、OptionProps、A11yProps

## 用途

多值自由输入：关键词、收件人、白名单、错误码、批次号。与 `Select multiple` 的区别是允许创建不存在的值；与 `CheckboxGroup` 的区别是值来自用户输入而不是固定选项。

## 值模型

`TagItem[]`，`TagItem = { value: string; label?: string; meta?: unknown }`。空值 `[]`。`normalize`：去空、去重（默认大小写敏感）、保持顺序、截断到 `maxTags`。

## 属性

### 继承

- `FieldProps`、`InputProps`、`OptionProps`（可选建议）。

### 专有

| 属性            | 类型                                             | 默认             | 说明                       |
| --------------- | ------------------------------------------------ | ---------------- | -------------------------- |
| `allowCreate`   | `boolean`                                        | `true`           | 允许创建新标签。           |
| `maxTags`       | `number`                                         | —                | 最大标签数。               |
| `maxTagLength`  | `number`                                         | —                | 单个标签最大长度。         |
| `delimiters`    | `string[]`                                       | `[',', 'Enter']` | 分隔符；Enter 始终生效。   |
| `splitPaste`    | `boolean`                                        | `true`           | 粘贴时按分隔符拆分。       |
| `dedupe`        | `boolean`                                        | `true`           | 去重。                     |
| `caseSensitive` | `boolean`                                        | `true`           | 去重与匹配是否区分大小写。 |
| `tagVariant`    | `'default' \| 'outline'`                         | `'default'`      | 标签外观。                 |
| `onCreate`      | `(input: string) => TagItem \| Promise<TagItem>` | —                | 创建标签；可异步校验。     |
| `onRemove`      | `(tag: TagItem, index: number) => void`          | —                | 移除。                     |
| `onTagClick`    | `(tag: TagItem) => void`                         | —                | 点击标签。                 |
| `renderTag`     | `(tag: TagItem) => ReactNode`                    | —                | 自定义标签。               |
| `inputValue`    | `string`                                         | —                | 受控输入框内容。           |
| `onInputChange` | `(value: string) => void`                        | —                | 输入变化。                 |

## 事件

`onChange(TagItem[], context)`、`onCreate`、`onRemove`、`onTagClick`、`onInputChange`。

## 插槽

`tag`、`prefix`、`suffix`、`suggestions`、`empty`。

## 状态与变体

`idle`、`focus`、`filled`、`error`、`warning`、`disabled`、`readOnly`、`maxReached`。

## 键盘与可访问性

- `combobox` + `listbox`；容器是组合框，输入是 textbox。
- Enter 创建；Backspace 在空输入时删除最后一个；←→ 在标签间移动；Delete 删除。
- 增删通过 `aria-live` 播报“已添加 X”“已移除 X”。
- 每个标签的删除按钮有可访问名“移除 X”。

## 平台适配

- 移动端标签换行、输入区自动增高；键盘避让。
- 长按标签可进入批量删除（可选）。

## 组合与相关控件

- 固定选项多选 → `CheckboxGroup` 或 `Select multiple`。
- 收件人 → `EntityPicker`。
- 建议来源 → `OptionsSource`。

## 反例与边界

- 不用 `TagInput` 编辑有序列表（用 `ArrayField`）。
- 不在标签中存复杂对象；需要时用 `meta` 并保持 `value` 可序列化。
- 不对每个按键触发远程请求；用防抖。
