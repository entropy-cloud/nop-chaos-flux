# 表单校验

> **一句话**：校验规则直接写在**字段属性**上（`required`、`pattern`、`validate`…），编译期降级为规则，失焦/变更/提交时执行；跨字段比较可写字段属性，也可集中写在表单 `rules`。**没有** AMIS 的 `validations`。

---

## 1. 字段属性 → 规则

| 属性                                                                 | 可写在                                                                                      | 语义                                                                                                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `required: true`                                                     | 所有表单项                                                                                  | 值为空（`null` / `''` / `[]`）即不通过                                                                                                                          |
| `minLength` / `maxLength`                                            | 文本输入：`input-text` `input-email` `input-password` `textarea`                            | 字符数下限 / 上限（仅对字符串生效）                                                                                                                             |
| `pattern`                                                            | 同上                                                                                        | 正则必须匹配；必须是**回溯安全**正则（防 ReDoS：`(a+)+`、`.*.*` 这类嵌套量词 / 多个无界通配会被判为配置错误）                                                   |
| `format`                                                             | 绑定字段（BoundField）                                                                      | `'email'` / `'url'` / `'integer'` 格式校验（schema 类型仅这三个；运行时接受任意字符串，宿主可经 formatRegistry 注册更多格式，**未注册的格式名静默跳过不报错**） |
| `minItems` / `maxItems`                                              | 数组控件：`combo` `input-table` `array-editor` `key-value`                                  | 项数下限 / 上限                                                                                                                                                 |
| `equalsField` / `notEqualsField` / `requiredWhen` / `requiredUnless` | 绑定字段（BoundField）                                                                      | 与另一字段比较 / 条件必填。字段路径值都支持 `../sibling` 相对路径；比较类两者都为空视为通过                                                                     |
| `requiredWhen: { path, equals, message? }`                           | 所有表单项                                                                                  | 当作用域 `path` 的值 `=== equals`（SameValueZero）时必填                                                                                                        |
| `requiredUnless: { path, equals, message? }`                         | 所有表单项                                                                                  | 与上相反：`path` 的值**不等于** `equals` 时必填                                                                                                                 |
| `validate: { action, debounce?, message? }`                          | 文本输入类、`select`、`input-number` / `slider` / `rating` / `input-color`、`barcode-input` | [异步校验](#3-异步校验)                                                                                                                                         |

数组/组合控件还有渲染器内置规则：`key-value` 的 `uniqueKeys`（键不重复）、日期区间的半填必填（`requiredRange`）等，见各控件页。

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

**空值语义**：`required` / 条件必填判空即不通过；格式类规则（`pattern`、`format`）跳过空字符串；长度 / 项数规则按 0 参与（选填字段留空也会报 `minLength` / `minItems`）；`equalsField` / `notEqualsField` 两边都为空即通过。规则之间不短路：一个字段的所有规则都会执行并累计错误。

### 默认文案（zh-CN）

| 规则                            | 文案                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| required（含条件必填）          | `{{label}}不能为空`                                                                                                                                      |
| minLength / maxLength           | `{{label}}至少需要{{min}}个字符` / `{{label}}不能超过{{max}}个字符`                                                                                      |
| minItems / maxItems             | `{{label}}至少需要{{min}}项` / `{{label}}不能超过{{max}}项`                                                                                              |
| pattern                         | `{{label}}格式不正确`                                                                                                                                    |
| email（`input-email` 内置规则） | `{{label}}必须是有效的邮箱地址`                                                                                                                          |
| format（`format: 'email'`）     | `{{label}}邮箱格式不正确`                                                                                                                                |
| format（`format: 'url'`）       | `{{label}}URL格式不正确`                                                                                                                                 |
| format（`format: 'integer'`）   | `{{label}}必须是整数`                                                                                                                                    |
| format（其它注册格式）          | `{{label}}格式不符合{{format}}要求`（`validation.format.generic`）                                                                                       |
| equalsField / notEqualsField    | `{{label}}必须与{{field}}相同` / `{{label}}不能与{{field}}相同`（`{{field}}` = 对端字段路径）                                                            |
| 异步校验不通过                  | 后端 `message` → 规则 `message` → i18n `validation.async`（`{{label}}异步验证失败`；键缺失时英文兜底为独立硬编码串 `{{label}} failed async validation`） |

`label` 取字段 `label`，缺省取 `name`。`format` 属性的错误文案走 i18n：内建格式 `email`/`url`/`integer` 各有 zh-CN 键（`validation.format.email/url/integer`），其它经 formatRegistry 注册的格式回退 `validation.format.generic`；注册格式时可自定义 `messageKey` 指向自己的 i18n 键。自定义文案：对象型属性（`requiredWhen`、`requiredUnless`、`validate`、表单 `rules`）带 `message`；其余规则通过 i18n 的 `validation.*` 键覆盖，见 [12-i18n.md](12-i18n.md)。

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

| 项         | 说明                                                                                                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`   | 任意动作，在表单作用域内派发，可用表达式读取当前字段值                                                                                                                                               |
| 结果判定   | 动作结果的 `data` 为 `{ "valid": false, "message": "…" }` → 不通过（文案取后端 `message`，缺省用规则 `message`，再缺省走 i18n `validation.async`）；`{ "valid": true }` 或无 `valid` 键的对象 → 通过 |
| 动作失败   | `ok: false`（如请求 4xx / 5xx）**不产生字段级错误**：按校验基础设施错误上报（monitor + notify），表单结果标记不通过、提交被阻止，字段不显示红字                                                      |
| `debounce` | 防抖（ms）；`submit` / `commit` 触发的高优先级校验不防抖，立即执行                                                                                                                                   |
| `message`  | 后端未返回 `message` 且判定不通过时使用                                                                                                                                                              |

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

| 键                     | 默认    | 说明                                                                   |
| ---------------------- | ------- | ---------------------------------------------------------------------- |
| `validateWhenHidden`   | `false` | `true` 时隐藏字段仍参与校验；默认隐藏即跳过校验并清除其错误            |
| `clearValueWhenHidden` | `false` | `true` 时隐藏即清空字段值；且提交 payload 里保留该键（值为已清空的值） |

默认（两个键都关闭）隐藏字段**跳过校验且从提交 payload 中剔除**（表单内的值不清除）。策略可写在 `form` 上对全部字段生效，也可写在带该槽的字段（`hidden`、文本输入类等）上单独覆盖；字段策略逐键合并到表单策略之上。

---

## 6. 提交流程

```
submit → 全部字段标记 touched → 校验（含异步规则；异步不防抖立即执行）
  ├─ 不通过 → onValidateError（payload：error = 错误列表，data = 按字段的错误映射），聚焦第一个出错字段
  └─ 通过   → 派发 submitAction（隐藏字段按 hiddenFieldPolicy 从 payload 中剔除）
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
