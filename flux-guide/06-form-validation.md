# 表单校验

> **一句话**：校验规则直接写在**字段属性**上（`required`、`pattern`、`validate`…），编译期降级为规则，失焦/变更/提交时执行；跨字段比较可写字段属性，也可集中写在表单 `rules`。**没有** AMIS 的 `validations`。

---

## 1. 字段属性 → 规则

| 属性                                         | 可写在                                                           | 语义                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `required: true`                             | 所有表单项                                                       | 值为空（`null` / `''` / `[]`）即不通过                                                                        |
| `minLength` / `maxLength`                    | 文本输入：`input-text` `input-email` `input-password` `textarea` | 字符数下限 / 上限（仅对字符串生效）                                                                           |
| `pattern`                                    | 同上                                                             | 正则必须匹配；必须是**回溯安全**正则（防 ReDoS：`(a+)+`、`.*.*` 这类嵌套量词 / 多个无界通配会被判为配置错误） |
| `format`                                     | 所有表单项                                                       | `'email'` / `'url'` / `'integer'` 格式校验                                                                    |
| `minItems` / `maxItems`                      | 数组控件：`combo` `input-table` `array-editor` `key-value`       | 项数下限 / 上限                                                                                               |
| `equalsField` / `notEqualsField`             | 所有表单项                                                       | 与另一字段的值相等 / 不等。值为字段路径，支持 `../sibling` 相对路径；两者都为空视为通过                       |
| `requiredWhen: { path, equals, message? }`   | 所有表单项                                                       | 当作用域 `path` 的值 `=== equals` 时必填                                                                      |
| `requiredUnless: { path, equals, message? }` | 所有表单项                                                       | 与上相反：`path` 的值**不等于** `equals` 时必填                                                               |
| `validate: { action, debounce?, message? }`  | 文本输入类、`select`、`barcode-input`                            | [异步校验](#3-异步校验)                                                                                       |

```jsonc
{
  "type": "form",
  "body": [
    {
      "type": "input-text",
      "name": "username",
      "label": "用户名",
      "required": true,
      "minLength": 3,
      "pattern": "^[a-z0-9]+$",
    },
    { "type": "input-text", "name": "email", "label": "邮箱", "format": "email" },
    {
      "type": "input-text",
      "name": "company",
      "label": "公司",
      "requiredWhen": { "path": "employment", "equals": "employed" },
    },
    { "type": "input-password", "name": "pwd", "label": "密码", "required": true },
    { "type": "input-password", "name": "pwd2", "label": "确认密码", "equalsField": "pwd" },
  ],
}
```

**通则**：除 `required`（及条件必填）外，所有规则都**跳过空值**——选填字段留空即通过，格式类规则只检查非空字符串。

### 默认文案（zh-CN）

| 规则                  | 文案                              | 规则                         | 文案                                |
| --------------------- | --------------------------------- | ---------------------------- | ----------------------------------- |
| required              | `{{label}}不能为空`               | pattern                      | `{{label}}格式不正确`               |
| minLength / maxLength | `{{label}}至少/不能超过 N 个字符` | email                        | `{{label}}必须是有效的邮箱地址`     |
| minItems / maxItems   | `{{label}}至少/不能超过 N 项`     | equalsField / notEqualsField | `{{label}}必须/不能与{{field}}相同` |

`label` 取字段 `label`，缺省取 `name`。自定义文案：对象型属性（`requiredWhen`、`validate`、表单 `rules`）带 `message`；其余规则的全局文案通过 i18n 的 `validation.*` 键覆盖，见 [12-i18n.md](12-i18n.md)。

---

## 2. 表单级 `rules`（跨字段）

把规则集中写在表单上，适合规则不属于任何一个字段、或要对已有字段追加比较的场景。只支持两种：

```jsonc
{
  "type": "form",
  "rules": [
    {
      "rule": "equalsField",
      "field": "confirmPassword",
      "target": "password",
      "message": "两次输入的密码不一致",
    },
    { "rule": "notEqualsField", "field": "newPassword", "target": "oldPassword" },
  ],
  "body": [],
}
```

| 键        | 说明                                 |
| --------- | ------------------------------------ |
| `rule`    | `equalsField` 或 `notEqualsField`    |
| `field`   | 被校验的字段路径（错误挂在该字段上） |
| `target`  | 用于比较的另一字段路径               |
| `message` | 可选，自定义文案                     |

---

## 3. 异步校验

```jsonc
{
  "type": "input-text",
  "name": "username",
  "label": "用户名",
  "validate": {
    "action": {
      "action": "ajax",
      "args": { "url": "/api/check-username", "params": { "name": "${username | TRIM}" } },
    },
    "debounce": 500,
    "message": "用户名已被占用",
  },
}
```

| 项         | 说明                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`   | 任意动作，在表单作用域内派发，可用表达式读取当前字段值                                                                                                |
| 结果判定   | 动作结果的 `data` 为 `{ "valid": false, "message": "…" }` → 不通过；`{ "valid": true }` → 通过；动作失败（`ok: false`）→ 不通过，错误取动作的 `error` |
| `debounce` | 防抖（ms）                                                                                                                                            |
| `message`  | 不通过且后端未给 `message` 时使用，默认 `{{label}}异步验证失败`                                                                                       |

---

## 4. 触发与显示

| 属性          | 取值                                                   | 默认                 | 可写在                                     |
| ------------- | ------------------------------------------------------ | -------------------- | ------------------------------------------ |
| `validateOn`  | `change` / `blur` / `submit`，单个或数组               | `blur`               | 字段；或 `form` 上作为表单内全部字段的默认 |
| `showErrorOn` | `touched` / `dirty` / `visited` / `submit`，单个或数组 | `touched` + `submit` | 同上                                       |

字段上的写法覆盖表单默认。提交时所有字段会被标记为 `touched`，因此 `submit` 触发的错误一律可见。

---

## 5. 隐藏字段：`hiddenFieldPolicy`

字段因 `visible: false` / `hidden: true` 被隐藏时（`when: false` 不算，见 [02-expression-syntax.md](02-expression-syntax.md) §8），表单按策略处理它：

| 键                     | 默认    | 说明                                                        |
| ---------------------- | ------- | ----------------------------------------------------------- |
| `validateWhenHidden`   | `false` | `true` 时隐藏字段仍参与校验；默认隐藏即跳过校验并清除其错误 |
| `clearValueWhenHidden` | `false` | `true` 时隐藏即清空字段值                                   |

写在 `form` 上对全部字段生效，也可写在 `hidden` / 文本输入类字段上单独覆盖。

---

## 6. 提交流程

```
submit → 全部字段标记 touched → 校验（含异步规则）
  ├─ 不通过 → onValidateError（payload：error = 错误列表，data = 按字段的错误映射），聚焦第一个出错字段
  └─ 通过   → 派发 submitAction（隐藏字段按 hiddenFieldPolicy 从值中剔除）
        ├─ 成功 → onSubmitSuccess（result.data 为响应数据）
        └─ 失败 → onSubmitError（error 为请求错误）
```

| 相关配置                                                | 说明                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `submitAction`                                          | 提交请求（[API 配置](03-api-config.md)）；未配置时提交只做校验并返回表单值           |
| `submitScope`                                           | `local`（默认）只触发本表单回调；`surface` 时同时触发所在 dialog / drawer 的提交回调 |
| `scrollToFirstError`                                    | `true` 时出错后平滑滚动到第一个错误字段                                              |
| `onValidateError` / `onSubmitSuccess` / `onSubmitError` | 生命周期动作（写法见 [04-action-system.md](04-action-system.md)）                    |

**组件方法**（`component:<id>` + `componentId`）：`submit`、`validate`（返回 `{ ok, errors }`）、`reset`、`setValue`、`setValues`、`getValues`、`refresh`（重跑 `loadAction`）。表单的完整属性见 [design-patterns/form.md](design-patterns/form.md)。
