# 条件显隐与集合展开

> 条件字段是通用属性：`when`（所有节点）、`visible` / `hidden` / `disabled`（视觉控件，支持布尔或 `${}` 表达式）。字段定义与校验行为见 `../06-form-validation.md`；表达式写法见 `../02-expression-syntax.md`。

## 显隐（visible）

```jsonc
[
  {
    "type": "select",
    "name": "method",
    "label": "方式",
    "options": [
      { "label": "邮件", "value": "email" },
      { "label": "短信", "value": "sms" },
    ],
  },
  {
    "type": "input-email",
    "name": "email",
    "label": "邮箱",
    "visible": "${method==='email'}",
    "required": "${method==='email'}",
  },
  { "type": "input-text", "name": "phone", "label": "手机", "visible": "${method==='sms'}" },
]
```

`visible=false` 的表单字段默认**跳过验证**且不进提交 payload（值保留）；`hiddenFieldPolicy: { validateWhenHidden: true }` 可让隐藏字段继续参与验证（见 `../06-form-validation.md`）。

## 条件激活 (when)

```jsonc
[
  {
    "type": "data-source",
    "name": "permissionOptions",
    "action": "ajax",
    "args": { "url": "/api/permissions" },
  },
  {
    "type": "fragment",
    "when": "${showAdvanced}",
    "body": [
      { "type": "input-text", "name": "adminCode", "label": "管理员代码" },
      {
        "type": "select",
        "name": "permissions",
        "label": "权限",
        "multiple": true,
        "options": "${permissionOptions}",
      },
    ],
  },
]
```

`when=false` 的子树整体不激活、不参与生命周期；`when` 适用于包括 reaction / keyboard 等非视觉节点在内的所有节点。当前实现里 `when=false` 与 `visible=false` 都是节点不挂载，按语义选择即可。

## Loop 集合展开

> 源码：`packages/flux-renderers-basic/src/loop.tsx` · 契约：`packages/flux-renderers-basic/src/definitions/layout.ts`

```jsonc
{
  "type": "loop",
  "items": "${users}",
  "itemName": "user",
  "indexName": "idx",
  "body": [
    {
      "type": "container",
      "body": [
        { "type": "text", "text": "${idx + 1}. ${user.name}" },
        { "type": "text", "text": "邮箱: ${user.email}" },
      ],
    },
  ],
  "empty": [{ "type": "empty", "description": "暂无数据" }],
}
```

每项一个子作用域（`itemName` / `indexName` 绑定，缺省 `item` / `index`）；实例 key 取 `keyBy` → `item.id` → `item.key` → `item.name` → 下标。loop 全部字段见 `../07-structural-nodes.md`。

## 选项联动（data-source + sendOn）

> 源码：`packages/flux-renderers-data/src/data-source-renderer.tsx` · 契约：`packages/flux-renderers-data/src/definitions/data-source.ts`

```jsonc
[
  {
    "type": "select",
    "name": "province",
    "label": "省份",
    "options": [
      { "label": "广东", "value": "gd" },
      { "label": "浙江", "value": "zj" },
    ],
  },
  {
    "type": "data-source",
    "name": "cities",
    "dependsOn": ["province"],
    "sendOn": "province",
    "action": "ajax",
    "args": { "url": "/api/cities", "data": { "province": "${province}" } },
  },
  {
    "type": "select",
    "name": "city",
    "label": "城市",
    "options": "${cities}",
    "visible": "${province !== ''}",
  },
]
```

`dependsOn` 触发重跑、`sendOn` 门控是否真正发请求；级联细节见 `../18-reactions.md`。

## 禁用条件

```jsonc
{ "type": "switch", "name": "superAdmin", "label": "超级管理员", "disabled": "${role!=='admin'}" }
```

`disabled` 只禁交互不禁显示；隐藏且要求不参与校验用 `visible` / `hidden`。
