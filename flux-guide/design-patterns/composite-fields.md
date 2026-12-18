# 复合字段 (Composite Fields)

> `object-field`、`variant-field`、`detail-field`、`detail-view` 编辑**结构化对象值**，共享 projected scope（投影作用域）模式：在父表单内创建子表单上下文，子字段值组合成一个对象写回父表单；`array-field`（第 5 节）用同类投影模式编辑数组值。表格化对象数组用 `combo` / `input-table`（见 `combo-input-table.md`）；`array-editor` / `tag-list` / `key-value` 等简单集合字段见 `form-advanced-fields.md`。
>
> 类型定义见 `flux-guide/flux-types/schema.d.ts`（`ObjectFieldSchema`、`VariantFieldSchema`、`DetailFieldSchema`、`DetailViewSchema`、`ArrayFieldSchema`），源码目录：`packages/flux-renderers-form-advanced/src/composite-field/`、`packages/flux-renderers-form-advanced/src/variant-field/`、`packages/flux-renderers-form-advanced/src/detail-view/`。

通用表单项属性见 `../README.md#5-跨组件共性`；`transformInAction` 等值适配动作的写法见 `../04-action-system.md`。

---

## 1. ObjectField：对象子表单

> 源码：`packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

将多个子字段组合成一个对象值，适用于地址、联系信息等结构化数据。

```jsonc
{
  "type": "form",
  "id": "profileForm",
  "submitAction": { "action": "ajax", "args": { "url": "/api/profile", "method": "post" } },
  "body": [
    { "type": "input-text", "name": "name", "label": "姓名", "required": true },
    {
      "type": "object-field",
      "name": "address",
      "label": "地址",
      "body": [
        { "type": "input-text", "name": "street", "label": "街道" },
        { "type": "input-text", "name": "city", "label": "城市", "required": true },
        { "type": "input-text", "name": "zip", "label": "邮编" },
      ],
    },
    {
      "type": "button",
      "label": "提交",
      "onClick": { "action": "component:submit", "componentId": "profileForm" },
    },
  ],
}
```

提交数据结构：`{ "name": "张三", "address": { "street": "…", "city": "…", "zip": "…" } }`。

### Props

| 属性                 | 类型                             | 默认值 | 说明                                                                 |
| -------------------- | -------------------------------- | ------ | -------------------------------------------------------------------- |
| `body`               | `SchemaInput`                    | 必填   | 子字段 region；子字段用相对 `name`，写回 `address.street` 等子路径   |
| `transformInAction`  | `ActionSchema \| ActionSchema[]` | -      | 值进入子表单时的转换（raw → working draft）                          |
| `transformOutAction` | `ActionSchema \| ActionSchema[]` | -      | 子字段每次写回时的转换（working → committed 后再写父字段，支持异步） |

### 进阶

- 校验：`validation.kind: 'field'`、valueKind `object`；子字段错误挂在 `name.` 前缀路径下，父表单提交时递归校验。
- 声明了任一 transform 后进入「working value」模式：编辑期间改动落在内部 draft 值上，经 `transformOutAction` 得到提交值再写父字段；子表单提交契约（recurse-submit）会等待未完成的异步 transformOut。
- 无父表单时（如页面 scope）同样可用：写回 scope 路径 `address.street`，并在提交校验 owner 上重验该子树。
- 复合层 `readOnly`/`disabled` 会通过 form-layout 传导给全部子字段（整组只读）。

---

## 2. VariantField：多态字段

> 源码：`packages/flux-renderers-form-advanced/src/variant-field/variant-field.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

按当前值的形态/选择切换不同的编辑界面，适用于支付方式、通知渠道等多态场景。**注意：该组件 `unknownPropPolicy: closed`，只接受下表属性，多写会报 `unknown-property`。**

```jsonc
{
  "type": "variant-field",
  "name": "paymentMethod",
  "label": "支付方式",
  "selectorMode": "tabs",
  "defaultVariant": "creditCard",
  "variants": [
    {
      "key": "creditCard",
      "label": "信用卡",
      "content": [
        { "type": "input-text", "name": "cardNumber", "label": "卡号", "required": true },
        { "type": "input-text", "name": "expiry", "label": "有效期", "required": true },
      ],
    },
    {
      "key": "bankTransfer",
      "label": "银行转账",
      "content": [
        { "type": "input-text", "name": "accountNumber", "label": "账号", "required": true },
      ],
    },
    {
      "key": "alipay",
      "label": "支付宝",
      "content": [
        { "type": "input-text", "name": "alipayId", "label": "支付宝账号", "required": true },
      ],
    },
  ],
}
```

### Props

| 属性                                                               | 类型                                | 默认值 | 说明                                                                                              |
| ------------------------------------------------------------------ | ----------------------------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `variants`                                                         | `VariantOption[]`                   | 必填   | 见下表；每个 option 携带 `content`/`viewer` region                                                |
| `selectorMode`                                                     | `'tabs' \| 'select'`                | `tabs` | 切换器形态（其它值按 `tabs` 渲染）；也可用 `selector: { mode, label }`（`selector.mode` 优先）    |
| `selector`                                                         | `{ mode?: string, label?: string }` | -      | 切换器配置（优先级高于 `selectorMode`）                                                           |
| `defaultVariant`                                                   | `string`                            | 首个   | 无 match 命中且值未命中时的初始 variant key                                                       |
| `detectVariantAction`                                              | `ActionSchema \| ActionSchema[]`    | -      | 自动检测动作：收到 `{ value, variants }`（key 数组）参数，返回 variant key 字符串或 `{ variant }` |
| `transformInAction` / `transformOutAction` / `validateValueAction` | `ActionSchema \| ActionSchema[]`    | -      | 值适配（见「共享能力」）                                                                          |

`VariantOption`：

| 字段                | 类型                             | 说明                                                           |
| ------------------- | -------------------------------- | -------------------------------------------------------------- |
| `key`               | `string`                         | variant 标识（必填）                                           |
| `label`             | `string`                         | 切换器显示文字（必填）                                         |
| `content`           | `SchemaInput`                    | 编辑态 region（必填）；子字段相对 name 写回该 variant 的对象值 |
| `viewer`            | `SchemaInput`                    | 只读态 region；缺省回退 `content`（整组只读呈现）              |
| `match`             | `VariantMatch`                   | 值自动匹配规则，见下                                           |
| `initialValue`      | `SchemaValue`                    | 切换到该 variant 时写入的初始值（缺省 `null`）                 |
| `transformInAction` | `ActionSchema \| ActionSchema[]` | 切换到该 variant 时迁移当前值（in(raw) → 新初值）              |

`match`（按顺序扫描，首个命中生效）：

| `kind`       | 命中条件                                             |
| ------------ | ---------------------------------------------------- |
| `typeof`     | `typeof value === match.value`                       |
| `array`      | 值为数组                                             |
| `has-key`    | 值为普通对象且含 `match.key` 键                      |
| `shape`      | 值为普通对象且包含 `match.requiredKeys` 全部键       |
| `expression` | 在 `{ value }` 绑定的 scope 中求值 `match.when` 为真 |

### 事件

| 事件                  | payload               | 说明                                                                  |
| --------------------- | --------------------- | --------------------------------------------------------------------- |
| `detectVariantAction` | `{ value, variants }` | 每次 field 值变化重跑；match 已命中时不执行；结果须为已知 variant key |

### 进阶

- **active variant 决策顺序**：`match` 命中 > `detectVariantAction` 检测结果 > 用户手动切换 > 初始值（match → `defaultVariant` → 首个 variant）。值变化后 match 重新命中会覆盖用户选择。
- **切换语义**：切换时清空该字段错误，写入目标 variant 的 `initialValue`（缺省 `null`）并 touch；前一个 variant 的子字段值随整体对象被替换（不保留）。
- 值为对象（valueKind `object`）；子字段校验经 `name.` 前缀参与父表单提交。
- 只读/禁用态隐藏切换器，渲染 `viewer`（无则 `content` + 整组只读）。

---

## 3. DetailField：表单绑定的详情编辑

> 源码：`packages/flux-renderers-form-advanced/src/detail-view/detail-field.tsx` · 契约：`packages/flux-renderers-form-advanced/src/detail-view/detail-field-definition.ts`

表单内用 `viewer` 显示只读摘要，点按钮在弹层 **draft form** 中编辑，确认后写回父表单字段；取消丢弃。

```jsonc
{
  "type": "form",
  "id": "orderForm",
  "body": [
    { "type": "input-text", "name": "orderNo", "label": "订单号" },
    {
      "type": "detail-field",
      "name": "shippingAddress",
      "label": "收货地址",
      "triggerLabel": "编辑地址",
      "surface": { "mode": "dialog", "title": "编辑收货地址" },
      "viewer": [
        {
          "type": "text",
          "text": "${shippingAddress.city} ${shippingAddress.street} ${shippingAddress.zip}",
        },
      ],
      "content": [
        { "type": "input-text", "name": "street", "label": "街道", "required": true },
        { "type": "input-text", "name": "city", "label": "城市", "required": true },
      ],
    },
  ],
}
```

### Props

| 属性                                                               | 类型                               | 默认值               | 说明                                                                                |
| ------------------------------------------------------------------ | ---------------------------------- | -------------------- | ----------------------------------------------------------------------------------- |
| `viewer`                                                           | `SchemaInput`                      | 字段值字符串         | 摘要 region；缺省直接显示字段值的字符串形式（空显示 `—`）                           |
| `content`                                                          | `SchemaInput`                      | 必填                 | 弹层内 draft form 的编辑字段（相对 name）                                           |
| `triggerLabel`                                                     | `string`                           | `编辑 {label}`       | 打开弹层按钮文字（inline 模式为编辑区 aria-label）                                  |
| `editMode`                                                         | `'surface' \| 'inline'`            | `surface`            | `inline`：viewer 本身可点击，原地变为单行输入框（Enter 确认 / Esc 取消 / 失焦提交） |
| `surface`                                                          | `{ mode, title, size, placement }` | `{ mode: 'dialog' }` | 弹层配置，见下表                                                                    |
| `transformInAction` / `transformOutAction` / `validateValueAction` | `ActionSchema \| ActionSchema[]`   | -                    | 值适配（见「共享能力」）                                                            |

`surface`：

| 字段        | 取值                                     | 默认      | 说明                            |
| ----------- | ---------------------------------------- | --------- | ------------------------------- |
| `mode`      | `'dialog' \| 'drawer'`                   | `dialog`  | 弹窗或抽屉                      |
| `title`     | `string`                                 | 空        | 弹层标题                        |
| `size`      | `'sm' \| 'default' \| 'lg' \| 'xl'`      | `default` | 仅 dialog；非法值回退 `default` |
| `placement` | `'left' \| 'right' \| 'top' \| 'bottom'` | `bottom`  | 仅 drawer；非法值回退 `bottom`  |

### 工作流与行为

- 打开：`transformInAction`（若声明）转换当前字段值 → 建 draft form（初始值为转换结果）。
- 确认：draft 表单整体 `submit` 校验 → `validateValueAction` → `transformOutAction` → 写回父字段 `name` → 父字段 commit 校验（失败则回滚写回并在弹层报错）。
- 取消 / 关闭：直接丢弃 draft；draft 有改动时 X/ESC/点遮罩会先弹「放弃修改」确认（dirty guard）。
- `readOnly`：隐藏打开按钮（surface 模式）、draft 内容只读、弹层底部只有「关闭」。
- 校验：`validation.kind: 'field'`（valueKind `object`），draft 打开期间以 summary-gate 子契约挂到父校验 scope。

---

## 4. DetailView：独立详情编辑

> 源码：`packages/flux-renderers-form-advanced/src/detail-view/detail-view.tsx` · 契约：`packages/flux-renderers-form-advanced/src/detail-view/detail-view-definition.ts`

与 `detail-field` 同一套 draft-form 弹层编辑，但**不绑定表单字段名**：数据来自 `data`（静态对象）或 scope/表单上的 `scopePath` 路径，确认后逐键写回。

```jsonc
{
  "type": "detail-view",
  "scopePath": "serverInfo",
  "label": "服务器信息",
  "triggerLabel": "编辑",
  "surface": { "mode": "drawer", "title": "编辑服务器信息", "placement": "right" },
  "viewer": [{ "type": "text", "text": "名称: ${serverInfo.name} | 状态: ${serverInfo.status}" }],
  "content": [
    { "type": "input-text", "name": "name", "label": "名称" },
    {
      "type": "select",
      "name": "status",
      "label": "状态",
      "options": [
        { "label": "运行中", "value": "active" },
        { "label": "维护中", "value": "maintenance" },
      ],
    },
  ],
}
```

### Props

| 属性                                                                                                                   | 类型              | 默认值        | 说明                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------- | ---------------------------------------------------------------------------------------------------------------- |
| `scopePath`                                                                                                            | `string`          | 回退用 `name` | 读取/写回的数据路径（scope 或父表单值）                                                                          |
| `data`                                                                                                                 | `object`          | -             | 静态数据源；声明后 draft 以它为初值；确认仍写回 scopePath/scope（无 `scopePath` 时 draft 键合并进当前 scope 根） |
| `viewer` / `content` / `triggerLabel` / `surface` / `transformInAction` / `transformOutAction` / `validateValueAction` | 同 `detail-field` | -             | 语义一致，见上节；`viewer` 缺省渲染为空（`label` 仍显示）                                                        |

### detail-field vs detail-view

| 特性     | `detail-field`                   | `detail-view`                                                                        |
| -------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| 数据绑定 | `name` 绑定父表单字段            | `scopePath` / `data`，无 `name` 也可用                                               |
| 校验分类 | `field` 级（valueKind `object`） | `container` 级                                                                       |
| 确认写回 | 整个对象写回字段                 | 默认整对象写回 `scopePath`；transformOut 返回 `{ updates }`/`{ patch }` 时拆为逐键写 |
| 典型场景 | 表单内嵌详情编辑                 | 页面级独立详情编辑                                                                   |

### 进阶

- 非 object 的 scope 标量值会被包成 `{ __value: … }` 供 draft 编辑；confirm 结果同样支持标量（经 `__value` 写回原路径）。`transformOutAction` 可返回 `{ updates: {…} }` 或 `{ patch: [{ path, value }] }` 让确认拆为对 `scopePath.<key>` 的逐键写。
- 确认链路：submit 校验 → `validateValueAction` → `transformOutAction` → 逐键 apply → 父级（表单 `validateSubtree(scopePath)` 或校验 owner）校验 → 失败整体回滚 → draft 本地再校验；任何一步失败都不留脏写（含异常路径回滚）。
- draft 打开期间以 summary-gate 子契约挂到父校验 scope；确认中（confirming）阻塞重复提交。

---

## 5. ArrayField：对象/标量数组子表单

> 源码：`packages/flux-renderers-form-advanced/src/composite-field/array-field.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

`array-field` 编辑**数组**值。`itemKind: 'object'` 每项是子字段子表单（相对 name 写回 `contacts.0.name`）；`itemKind: 'scalar'`（默认）每项是一个标量值。与 `array-editor`（仅标量、固定单输入框）的选型对比见 `form-advanced-fields.md`。

```jsonc
{
  "type": "array-field",
  "name": "contacts",
  "label": "联系人",
  "itemKind": "object",
  "addable": true,
  "removable": true,
  "item": [
    { "type": "input-text", "name": "name", "label": "姓名" },
    { "type": "input-email", "name": "email", "label": "邮箱" },
  ],
}
```

标量数组（`itemKind: 'scalar'`）——`item` 放**单个**控件，其值即数组项（行内用裸字段名绑定，校验参数别名 `value`）：

```jsonc
{
  "type": "array-field",
  "name": "tags",
  "label": "标签",
  "itemKind": "scalar",
  "item": { "type": "input-text", "label": "标签", "required": true },
}
```

### Props

| 属性                    | 类型                    | 默认值   | 说明                                                                                                       |
| ----------------------- | ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `itemKind`              | `'scalar' \| 'object'`  | `scalar` | 每项形态                                                                                                   |
| `item`                  | `SchemaInput`           | 必填     | 每项模板（region，参数 `index`/`value`，经 `$slot.index`/`$slot.value` 访问）                              |
| `itemKey`               | `string`                | -        | 仅 object：项身份字段（稳定 key）；重复值告警并回退索引身份                                                |
| `addable` / `removable` | `boolean`               | `true`   | 追加（新项：scalar 为 `''`、object 为 `{}`）与移除按钮；无排序按钮                                         |
| `removeWhen`            | `string`                | -        | 删除门控：项仅当表达式为真可移除；在项 scope 求值，裸名 `value`（整项）/`index` 可用，求值错误按可移除处理 |
| `scalarItemValidation`  | `{ label?, required? }` | -        | 仅 scalar：项级必填校验元数据；通常由工具链从 `item` 首个控件的 `label`/`required` 派生                    |

### 进阶

- 没有 `minItems`/`maxItems`（区别于 `combo`/`input-table`）；值写回父表单用 `appendValue`/`removeValue`，无父表单时写 scope。
- scalar 模式每个项注册为子字段路径 `name.<index>`，`required` 校验空串/空值并在父表单提交时经 recurse-submit 契约一并提交。
- 整组 `readOnly`/`disabled` 传导到每项字段，并隐藏「添加/移除」。

---

## 共享能力

`object-field` / `variant-field` / `detail-field` / `detail-view` 都支持值适配动作（`array-field` 不支持）：

- **`transformInAction`**：值进入编辑界面时的转换。注入参数：`value`（原值）、`readOnly`、`name`。
- **`transformOutAction`**：编辑值落盘前的转换。注入参数：`value`（编辑值）、`originalValue`、`readOnly`、`name`；支持异步。
- **`validateValueAction`**：自定义校验。注入参数：`value`、`originalValue`、`name`；返回 `{ valid: boolean, issues?: [{ level, message, path? }] }`。

动作**未显式声明 `args`** 时上述参数整体注入为 `args`；一旦显式声明 `args` 则完全不注入（模板里也读不到 `value` 等参数）。自定义转换逻辑用 `xui:imports` 命名空间动作——`invoke` 收到的 payload 即上述参数：

```jsonc
{
  "type": "object-field",
  "name": "profile",
  "label": "档案",
  "xui:imports": [{ "from": "profile-lib", "as": "profileLib" }],
  "transformInAction": { "action": "profileLib:toDraft" },
  "transformOutAction": { "action": "profileLib:toPersisted" },
  "body": [
    { "type": "input-text", "name": "firstName", "label": "名" },
    { "type": "input-text", "name": "lastName", "label": "姓" },
  ],
}
```
