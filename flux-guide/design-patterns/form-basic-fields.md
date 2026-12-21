# 表单基础字段

> 所有表单字段继承 `BoundFieldSchemaBase`（`name`/`label`/`required`/`readOnly`/`hint`/`description`…，见 [`../README.md#5-跨组件共性`](../README.md#5-跨组件共性)）；校验属性（`validateOn`/`showErrorOn`/`pattern`/`minLength`…）统一见 [`../06-form-validation.md`](../06-form-validation.md)。所有字段接口见 `flux-types/schema.d.ts`。

---

## 0. 字段默认值（value 属性）

> 源码：`packages/flux-renderers-form/src/field-utils/field-handlers.tsx`（`useDefaultValuePush`）

每个表单字段都可以设置 `value` 属性作为默认值。当 form data 中没有该字段时，`value` 自动推入 form state。

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "switch",
      "name": "hidden",
      "label": "是否隐藏",
      "trueValue": 1,
      "falseValue": 0,
      "value": 0,
    },
    {
      "type": "select",
      "name": "status",
      "label": "状态",
      "value": "1",
      "options": [
        { "label": "启用", "value": "1" },
        { "label": "禁用", "value": "0" },
      ],
    },
  ],
}
```

**`value` 可以是表达式**：

```jsonc
{
  "type": "input-number",
  "name": "total",
  "label": "合计",
  "value": "${price * quantity}",
}
```

表达式在渲染期求值，控件拿到的始终是具体值。当引用变量（如 `price`）变化时，`total` 自动更新。用户手动编辑后，表达式不再覆盖。

**优先级**：form `data` 中的值 > `value` 属性 > 空。`select`/`checkbox`/`switch`/`input-number` 还接受 amis 风格的 `defaultValue`（其余字段各自的 `defaultValue` 见对应字段页，如 `icon-picker` / `array-editor`），仅在未写 `value` 时生效，走同一条默认值推送通道。

---

## 1. Textarea 多行文本

> 源码：`packages/flux-renderers-form/src/renderers/textarea-renderer.tsx`

```jsonc
{
  "type": "textarea",
  "name": "bio",
  "label": "简介",
  "placeholder": "请输入个人简介",
  "rows": 4,
  "maxLength": 500,
  "showCounter": true,
}
```

| 属性                                                  | 类型      | 默认值 | 说明                                                              |
| ----------------------------------------------------- | --------- | ------ | ----------------------------------------------------------------- |
| `rows`                                                | `number`  | `4`    | 初始行数。                                                        |
| `minRows` / `maxRows`                                 | `number`  | -      | 声明任一即启用自动高度（按行高钳制，超高内部滚动）。              |
| `showCounter`                                         | `boolean` | -      | 右下角字数统计；有 `maxLength` 时显示 `n / max`，否则只显示 `n`。 |
| `clearable`                                           | `boolean` | -      | 有值且非只读时在底部显示清除按钮。                                |
| `trimContents`                                        | `boolean` | -      | 失焦时自动去掉首尾空白。                                          |
| `placeholder` / `minLength` / `maxLength` / `pattern` | -         | -      | 同 input-text；`maxLength` 同时是原生截断。                       |

组件方法：`component:clear`（清为 `''`）、`component:reset`（回到挂载初始值）、`component:focus`。

## 2. Checkbox 单个复选框

> 源码：`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "checkbox",
      "name": "agree",
      "label": "同意协议",
      "required": true,
    },
    {
      "type": "checkbox",
      "name": "done",
      "option": { "label": "完成任务" },
      "shape": "circle",
    },
  ],
}
```

**值类型**：`boolean`（可用 `trueValue`/`falseValue` 映射为任意值）。无组件方法。

| 属性                       | 类型                     | 默认值           | 说明                                                                  |
| -------------------------- | ------------------------ | ---------------- | --------------------------------------------------------------------- |
| `option`                   | `{ label, value? }`      | -                | 复选框旁显示的标签文本（渲染只用 `label`）。                          |
| `trueValue` / `falseValue` | `unknown`                | `true` / `false` | 勾选/未勾选写入表单的值。                                             |
| `shape`                    | `"square"` \| `"circle"` | `square`         | `circle` 渲染圆形复选框（`data-shape` 输出，适合任务行/列表行勾选）。 |
| `defaultValue`             | `unknown`                | -                | 未写 `value` 时的初始值。                                             |

## 3. Switch 开关

> 源码：`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "switch",
      "name": "enabled",
      "label": "启用状态",
      "option": { "onLabel": "开启", "offLabel": "关闭" },
    },
  ],
}
```

**值类型**：`boolean`（可用 `trueValue`/`falseValue` 映射为任意值）。

| 属性                       | 类型                      | 默认值           | 说明                                               |
| -------------------------- | ------------------------- | ---------------- | -------------------------------------------------- |
| `option`                   | `{ onLabel?, offLabel? }` | -                | 开/关状态旁显示的文本（缺省用内置文案「开/关」）。 |
| `trueValue` / `falseValue` | `unknown`                 | `true` / `false` | 开/关写入表单的值。                                |
| `defaultValue`             | `unknown`                 | -                | 未写 `value` 时的初始值。                          |

组件方法：`component:focus`。

## 4. RadioGroup 单选组

> 源码：`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "radio-group",
      "name": "gender",
      "label": "性别",
      "options": [
        { "label": "男", "value": "male" },
        { "label": "女", "value": "female" },
      ],
    },
  ],
}
```

**值类型**：选项的原始 `value`（`string` / `number` / `boolean`；回显用 `Object.is` 严格匹配，不转字符串）。

| 属性                 | 类型                                                                            | 默认值       | 说明                                                              |
| -------------------- | ------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------- |
| `options`            | `{ label, value, disabled?, disabledTip? }[]`（或 `${scopeVar}` / source 绑定） | -            | 选项列表；`disabled` 选项可见不可选。                             |
| `optionsSourceState` | -                                                                               | -            | `options` 走 source 绑定时的瞬态（loading/error），一般无需手写。 |
| `dict`               | `string`                                                                        | -            | 字典名，经宿主 `env.loadDict` 加载选项；优先级高于 `options`。    |
| `direction`          | `"horizontal"` \| `"vertical"`                                                  | `horizontal` | 排列方向；移动端选项超过 3 个时自动纵向堆叠。                     |

组件方法：`component:focus`。

## 5. CheckboxGroup 复选组

> 源码：`packages/flux-renderers-form/src/renderers/checkbox-group-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "checkbox-group",
      "name": "skills",
      "label": "技能",
      "checkAll": true,
      "maxSelected": 3,
      "options": [
        { "label": "JavaScript", "value": "js" },
        { "label": "TypeScript", "value": "ts" },
        { "label": "React", "value": "react" },
      ],
    },
  ],
}
```

**值类型**：`(string | number | boolean)[]`（空选为 `[]`）。

| 属性                             | 类型                           | 默认值       | 说明                                                           |
| -------------------------------- | ------------------------------ | ------------ | -------------------------------------------------------------- |
| `options` / `optionsSourceState` | 同 radio-group                 | -            | 选项列表 / source 瞬态。                                       |
| `dict`                           | `string`                       | -            | 字典名，经宿主 `env.loadDict` 加载选项；优先级高于 `options`。 |
| `checkAll`                       | `boolean`                      | -            | 头部渲染「全选」框（支持半选态；受 `maxSelected` 钳制）。      |
| `maxSelected`                    | `number`                       | -            | 选中数上限；到达后其余选项禁用并显示提示。                     |
| `minSelected`                    | `number`                       | -            | 选中数下限；低于下限禁止再取消并显示提示。                     |
| `direction`                      | `"horizontal"` \| `"vertical"` | `horizontal` | 排列方向。                                                     |

组件方法：`component:clear`（清回 `[]`）、`component:focus`。

## 6. InputNumber 数字输入

> 源码：`packages/flux-renderers-form/src/renderers/input-number-renderer.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input-renderer-definitions-aux.ts`

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "input-number",
      "name": "age",
      "label": "年龄",
      "min": 0,
      "max": 150,
      "step": 1,
    },
    {
      "type": "input-number",
      "name": "price",
      "label": "价格",
      "min": 0,
      "precision": 2,
      "prefix": "¥",
    },
  ],
}
```

**值类型**：`number`（清空为 `undefined`）。

| 属性                | 类型                                               | 默认值      | 说明                                                                                      |
| ------------------- | -------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------- |
| `min` / `max`       | `number`                                           | -           | 范围钳制（失焦与步进时收敛）。                                                            |
| `step`              | `number`                                           | `1`         | 步进量（步进按钮 / 方向键）。                                                             |
| `precision`         | `number`                                           | -           | 小数位数，失焦时按 `precisionMode` 收敛。                                                 |
| `precisionMode`     | `"round"` \| `"truncate"` \| `"ceil"` \| `"floor"` | `round`     | 舍入模式（如 `precision: 1` 时 1.25 → round 1.3 / truncate 1.2 / ceil 1.3 / floor 1.2）。 |
| `prefix` / `suffix` | `string`                                           | -           | 输入框前后缀文本。                                                                        |
| `showStepper`       | `boolean`                                          | `true`      | 右侧上下步进按钮（支持长按连续步进）；`false` 隐藏。                                      |
| `keyboard`          | `boolean`                                          | `true`      | `false` 关闭上/下方向键步进（步进按钮不受影响）。                                         |
| `inputMode`         | `string`                                           | `"decimal"` | 移动端软键盘类型。                                                                        |
| `placeholder`       | `string`                                           | -           | 占位文本。                                                                                |
| `defaultValue`      | `unknown`                                          | -           | 未写 `value` 时的初始值。                                                                 |

组件方法：`component:clear`（清为 `undefined`）、`component:reset`（回到挂载初始值）、`component:focus`。

## 7. InputDate 日期选择

> 源码：`packages/flux-renderers-form/src/renderers/input-date-renderer.tsx`

popover 月历选择字段，完整属性表与日期字段族（`input-datetime`/`input-time`/`date-range`/`input-month`/`input-quarter`/`input-year`）见 [`date-fields.md`](./date-fields.md)。

```jsonc
{
  "type": "input-date",
  "name": "birthday",
  "label": "生日",
  "valueFormat": "YYYY-MM-DD",
  "clearable": true,
}
```

## 8. Fieldset 表单分组

> 源码：`packages/flux-renderers-form/src/renderers/fieldset.tsx`

form 内的分组容器（非独立表单，支持 `collapsible` 折叠与 `columnCount` 网格），完整属性表见 [`form.md`](./form.md#嵌套表单-fieldset)。

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "fieldset",
      "title": "安全设置",
      "body": [
        { "type": "input-password", "name": "password", "label": "密码", "required": true },
        { "type": "input-password", "name": "confirmPassword", "label": "确认密码" },
      ],
    },
  ],
}
```

## Select 下拉选择

> 源码：`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx` · 契约：`packages/flux-renderers-form/src/renderers/input.tsx`（`SelectRenderer` 绑定）

```jsonc
{
  "type": "select",
  "name": "role",
  "label": "角色",
  "placeholder": "请选择",
  "searchable": true,
  "options": [
    { "label": "管理员", "value": "admin" },
    { "label": "普通用户", "value": "user" },
  ],
}
```

**值类型**：单选为选项的原始 `value`（未选 `undefined`）；`multiple: true` 为 `value[]`（空选 `[]`）。

| 属性                | 类型                                                                        | 默认值               | 说明                                                                                                                |
| ------------------- | --------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `options`           | `{ label, value, disabled?, disabledTip? }[]` / `${scopeVar}` / source 绑定 | -                    | 选项列表；移动端渲染为底部弹层。                                                                                    |
| `groups`            | `{ label, options }[]`                                                      | -                    | 分组选项（渲染分组标题；与 `dict` 同配时 `dict` 优先）。                                                            |
| `dict`              | `string`                                                                    | -                    | 字典名，经宿主 `env.loadDict` 加载选项（同名字典请求跨实例去重复用，结果缓存）。                                    |
| `multiple`          | `boolean`                                                                   | -                    | 多选（chips 形态，可再搜索）。                                                                                      |
| `searchable`        | `boolean`                                                                   | -                    | 可输入过滤；默认本地子串过滤，配 `searchSource` 时转远程搜索（见 [`cascading-select.md`](./cascading-select.md)）。 |
| `clearable`         | `boolean`                                                                   | 未写时 = `!required` | 已选时显示清除按钮。                                                                                                |
| `filterOption`      | `boolean` \| `{ ignoreCase? }`                                              | -                    | `false` 关闭本地过滤（配远程搜索用）；`{ ignoreCase: false }` 区分大小写。                                          |
| `searchPlaceholder` | `string`                                                                    | -                    | 搜索输入占位（缺省用 `placeholder`）。                                                                              |
| `noResultsText`     | `string`                                                                    | -                    | 无结果文案（缺省用内置文案）。                                                                                      |
| `noMatchText`       | `string`                                                                    | -                    | 已选值在选项中找不到时的回显文案。                                                                                  |
| `virtual`           | `boolean`                                                                   | -                    | `true` 且选项超过 100 条时切换虚拟滚动。                                                                            |
| `searchSource`      | ActionSchema                                                                | -                    | 远程搜索动作；需与 `searchable` 同开，`${searchQuery}` 在派发时求值，300ms 防抖。                                   |
| `searchMergeMode`   | `"append"` \| `"replace"`                                                   | `append`             | 远程结果与本地选项的合并方式。                                                                                      |
| `optionTemplate`    | region（`$slot.option` / `$slot.index`）                                    | -                    | 自定义选项渲染。                                                                                                    |
| `placeholder`       | `string`                                                                    | -                    | 占位文本。                                                                                                          |
| `defaultValue`      | `unknown`                                                                   | -                    | 未写 `value` 时的初始值。                                                                                           |

组件方法：`component:clear`（单选 `undefined` / 多选 `[]`）、`component:focus`、`component:open`（打开下拉）。

## InputText / InputEmail / InputPassword

> 源码：`packages/flux-renderers-form/src/renderers/input.tsx`（实现与契约同文件）

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "input-text",
      "name": "name",
      "label": "姓名",
      "required": true,
      "trimContents": true,
    },
    { "type": "input-email", "name": "email", "label": "邮箱", "required": true },
    {
      "type": "input-password",
      "name": "password",
      "label": "密码",
      "revealPassword": true,
      "showStrength": true,
      "nativeAutoComplete": "new-password",
    },
  ],
}
```

三者共享同一套属性（`input-email` 额外内置 email 格式校验；`revealPassword`/`showStrength` 仅 `input-password` 有效）：

| 属性                                  | 类型                                         | 默认值  | 说明                                                                               |
| ------------------------------------- | -------------------------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `placeholder`                         | `string`                                     | -       | 占位文本。                                                                         |
| `prefix` / `suffix`                   | `string`                                     | -       | 输入框前后缀文本。                                                                 |
| `clearable`                           | `boolean`                                    | -       | 有值且非只读时显示清除按钮。                                                       |
| `trimContents`                        | `boolean`                                    | -       | 失焦时自动去掉首尾空白。                                                           |
| `showCounter`                         | `boolean`                                    | -       | 字数统计（有 `maxLength` 时显示 `n / max`）。                                      |
| `minLength` / `maxLength` / `pattern` | `number` / `number` / `string`               | -       | 原生约束 + 校验规则（见 [`../06-form-validation.md`](../06-form-validation.md)）。 |
| `nativeAutoComplete`                  | `string`                                     | -       | 原生 `autocomplete` 属性值。                                                       |
| `inputMode`                           | `string`                                     | -       | 移动端软键盘类型（`input-email` 缺省 `email`，其余为浏览器默认）。                 |
| `revealPassword`                      | `boolean`                                    | -       | （password）显示明文/密文切换按钮。                                                |
| `showStrength`                        | `boolean`                                    | -       | （password）有值时在输入框下方渲染密码强度条。                                     |
| `validate`                            | `{ action, debounce?, message? }`            | -       | 异步校验动作（如用户名查重）。                                                     |
| `hiddenFieldPolicy`                   | `object`                                     | -       | 隐藏字段策略。                                                                     |
| `suggestSource`                       | `string`                                     | -       | 建议选项来源：`data-source` 节点名；输入时经 `refreshSource` 拉取并下拉提示。      |
| `suggestDebounce`                     | `number`                                     | `300`   | 建议刷新防抖（ms）。                                                               |
| `suggestTrigger`                      | `"input"` \| `"focus"` \| `"manual"`         | `input` | 建议触发时机。                                                                     |
| `suggestMinInputLength`               | `number`                                     | `1`     | 触发建议的最小输入长度。                                                           |
| `suggestEmpty`                        | `string`                                     | -       | 无建议时的占位文案。                                                               |
| `suggestTemplate`                     | region（`$slot.suggestion` / `$slot.index`） | -       | 自定义建议项渲染。                                                                 |

组件方法：`component:clear`（清为 `''`）、`component:reset`（回到挂载初始值）、`component:focus`。

---

## 字段通用属性速查

| 属性                                              | 说明                                               |
| ------------------------------------------------- | -------------------------------------------------- |
| `name`                                            | 字段名（绑定到表单数据，必填）。                   |
| `label`                                           | 标签文本（也可为模板/region）。                    |
| `required` / `readOnly`                           | 必填 / 只读。                                      |
| `hint` / `description` / `remark` / `labelRemark` | 提示与描述（`hint`/`description` 也可为 region）。 |
| `labelAlign` / `labelWidth` / `mode`              | 字段级标签布局（覆盖 form 级默认）。               |
| `value` / `defaultValue`                          | 初始值（见上文第 0 节）。                          |
| `onChange` / `onBlur`                             | 字段事件动作，payload `{ name, value }`。          |

校验时机与规则（`validateOn`/`showErrorOn`/`requiredWhen`/`equalsField`…）见 [`../06-form-validation.md`](../06-form-validation.md)。
