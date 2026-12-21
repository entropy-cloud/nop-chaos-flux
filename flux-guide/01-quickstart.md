# 快速入门

> **一句话**：Flux 页面是一棵 JSON。每个节点靠 `type` 指定渲染器，`label` / `body` / `columns` 等是它的属性，字符串里可写 `${…}` 表达式，行为靠 `onXxx` 事件接动作。下面是最常用的骨架，全部可直接粘贴运行；细节点标题后的链接。

---

## 页面与数据

### 1. 最简页面

```json
{ "type": "page", "title": "首页", "body": [{ "type": "text", "text": "Hello" }] }
```

### 2. 页面取数（`data-source` + 兄弟节点消费）

组件没有 `api` 字段，请求下沉为 `data-source` 节点，结果按 `name` 发布。见 [05-data-flow.md](05-data-flow.md)。

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "data-source",
      "name": "profile",
      "action": "ajax",
      "args": { "url": "/api/profile" },
    },
    { "type": "text", "text": "用户：${profile.name}，角色：${profile.role}" },
  ],
}
```

### 3. 表达式与条件显隐

见 [02-expression-syntax.md](02-expression-syntax.md)。

```jsonc
[
  {
    "type": "select",
    "name": "type",
    "label": "类型",
    "options": [
      { "label": "A", "value": "a" },
      { "label": "B", "value": "b" },
    ],
  },
  // 表达式结果必须是布尔
  {
    "type": "input-text",
    "name": "detail",
    "label": "详情",
    "visible": "${type === 'a'}",
    "required": true,
  },
  {
    "type": "text",
    "text": "共 ${items | COUNT} 条，合计 ${items | ARRAYMAP: i => i.amount | SUM | FORMATNUMBER:2}",
  },
]
```

### 4. 布局容器

见 [design-patterns/layout.md](design-patterns/layout.md)。

```jsonc
{
  "type": "flex",
  "gap": "md",
  "align": "center",
  "body": [
    { "type": "text", "text": "左" },
    { "type": "button", "label": "右" },
  ],
}
```

---

## 表单

### 5. 表单 + 校验 + 提交

见 [06-form-validation.md](06-form-validation.md)、[design-patterns/form.md](design-patterns/form.md)。

```jsonc
{
  "type": "form",
  "id": "myForm",
  "submitAction": { "action": "ajax", "args": { "url": "/api/submit", "method": "POST" } },
  "onSubmitSuccess": {
    "action": "showToast",
    "args": { "level": "success", "message": "提交成功" },
  },
  "body": [
    { "type": "input-text", "name": "name", "label": "姓名", "required": true, "minLength": 2 },
    { "type": "input-email", "name": "email", "label": "邮箱" },
  ],
  "actions": [
    {
      "type": "button",
      "label": "提交",
      "variant": "primary",
      "onClick": { "action": "submitForm" },
    },
  ],
}
```

### 6. 弹窗表单（新增后关闭并刷新）

刷新挂在表单的 `onSubmitSuccess` 链上（先 `closeSurface` 再刷新）。不要写在 `openDialog` 的 `then` 里——弹窗打开后 `then` 立即执行，不会等关闭。

```jsonc
{
  "type": "button",
  "label": "新增",
  "onClick": {
    "action": "openDialog",
    "args": {
      "title": "新增用户",
      "body": {
        "type": "form",
        "submitAction": { "action": "ajax", "args": { "url": "/api/users", "method": "POST" } },
        "onSubmitSuccess": {
          "action": "closeSurface",
          "then": { "action": "refreshSource", "targetId": "pagedUsers" },
        },
        "body": [{ "type": "input-text", "name": "name", "label": "姓名", "required": true }],
      },
    },
  },
}
```

### 7. 下拉选择的四种选项来源

```jsonc
[
  // 静态
  {
    "type": "select",
    "name": "level",
    "label": "级别",
    "options": [
      { "label": "高", "value": 1 },
      { "label": "低", "value": 0 },
    ],
  },
  // 字典（宿主 env.loadDict）
  { "type": "select", "name": "city", "label": "城市", "dict": "city" },
  // 远程一次性拉取，绑定到 options
  { "type": "select", "name": "tag", "label": "标签", "options": "${tags}" },
  // 远程搜索：动作在含 searchQuery 的作用域里派发，结果需为 [{ label, value }] 数组
  {
    "type": "select",
    "name": "owner",
    "label": "负责人",
    "searchable": true,
    "searchSource": {
      "action": "ajax",
      "args": { "url": "/api/users/search", "params": { "q": "${searchQuery}" } },
    },
  },
]
```

同时声明多个来源时的优先级：**`dict` > `options`**（`select` 有非空 `groups` 时 `groups` 优先于 `options`）；标准选项形状为 `{ label, value, disabled?, disabledTip? }`，权威词表见 `docs/references/widget-vocabulary.md` §6。远程搜索结果合并方式由 `searchMergeMode` 控制（默认 `append`，可 `replace`）。

### 8. 级联联动（上级选择驱动下级取数）

```jsonc
[
  { "type": "select", "name": "province", "label": "省份", "options": "${provinces}" },
  // initFetch: false → 不自动请求；dependsOn → province 变化时重新请求
  {
    "type": "data-source",
    "name": "cities",
    "action": "ajax",
    "args": { "url": "/api/cities", "params": { "province": "${province}" } },
    "initFetch": false,
    "dependsOn": ["province"],
  },
  { "type": "select", "name": "city", "label": "城市", "options": "${cities}" },
]
```

### 9. 明细编辑（Combo）

见 [design-patterns/combo-input-table.md](design-patterns/combo-input-table.md)。

```jsonc
{
  "type": "combo",
  "name": "items",
  "label": "明细",
  "addable": true,
  "removable": true,
  "reorderable": true,
  "minItems": 1,
  "items": [
    { "type": "input-text", "name": "product", "placeholder": "商品" },
    { "type": "input-number", "name": "quantity", "placeholder": "数量" },
  ],
}
```

### 10. 文件上传

见 [design-patterns/file-upload.md](design-patterns/file-upload.md)。

```jsonc
{
  "type": "input-file",
  "name": "attachments",
  "label": "附件",
  "multiple": true,
  "maxFiles": 5,
  "accept": ".pdf,.doc",
  "uploadAction": { "action": "ajax", "args": { "url": "/api/upload", "method": "POST" } },
}
```

---

## 数据展示

### 11. CRUD 列表页

见 [design-patterns/crud.md](design-patterns/crud.md)。

```jsonc
[
  {
    "type": "data-source",
    "name": "pagedUsers",
    "action": "ajax",
    "args": { "url": "/api/users", "params": { "page": "${page}", "pageSize": "${pageSize}" } },
  },
  {
    "type": "crud",
    "id": "users-crud",
    "source": "${pagedUsers}",
    "itemKey": "id",
    "onRefresh": { "action": "refreshSource", "targetId": "pagedUsers" },
    "selection": "multiple",
    "columns": [
      { "name": "id", "label": "ID" },
      { "name": "name", "label": "姓名" },
    ],
    "listActions": [{ "type": "button", "label": "新增", "variant": "primary" }],
    "footerToolbar": [
      { "type": "pagination" },
      { "type": "statistics", "total": "${pagedUsers.total}" },
    ],
  },
]
```

服务端分页、查询表单、操作列、`loadAction` 取数等完整写法见 crud 页。`$crud`（CRUD 注入的状态变量）**只能在 CRUD 自身子树内**使用，例如它的 `loadAction`。

### 12. 普通表格

见 [design-patterns/table.md](design-patterns/table.md)。

```jsonc
{
  "type": "table",
  "source": "${users}",
  "itemKey": "id",
  "columns": [
    { "name": "name", "label": "姓名" },
    { "name": "age", "label": "年龄" },
  ],
}
```

### 13. 图表

见 [design-patterns/chart.md](design-patterns/chart.md)。

```json
{
  "type": "chart",
  "chartType": "bar",
  "source": "${monthlySales}",
  "xAxis": { "dataKey": "month" },
  "height": 300
}
```

### 14. 循环渲染（Loop）

见 [07-structural-nodes.md](07-structural-nodes.md)。

```jsonc
{
  "type": "loop",
  "items": "${users}",
  "itemName": "user",
  "indexName": "idx",
  "body": [{ "type": "text", "text": "${idx + 1}. ${user.name}" }],
  "empty": [{ "type": "empty", "description": "暂无用户" }],
}
```

---

## 动作与联动

见 [04-action-system.md](04-action-system.md)。

### 15. 动作链：请求 → 成功提示 / 失败兜底

分支里用 `result`（成功结果）和 `error`（失败错误）读取上一步。

```jsonc
{
  "type": "button",
  "label": "保存",
  "onClick": {
    "action": "ajax",
    "args": { "url": "/api/save", "method": "POST", "data": { "name": "${name}" } },
    "then": { "action": "showToast", "args": { "level": "success", "message": "已保存" } },
    "onError": {
      "action": "showToast",
      "args": { "level": "error", "message": "${error.message}" },
    },
  },
}
```

### 16. 二次确认后执行

```jsonc
{
  "type": "button",
  "label": "删除",
  "variant": "destructive",
  "onClick": {
    "action": "confirm",
    "args": { "message": "确定删除该记录？", "title": "确认" },
    "then": { "action": "ajax", "args": { "url": "/api/users/${id}", "method": "DELETE" } },
  },
}
```

### 17. 调用组件方法 / 写作用域

`component:<方法>` 以 `componentId` 定位目标；方法清单见各组件页「组件方法」。

```jsonc
[
  { "type": "input-text", "name": "keyword", "label": "关键词" },
  {
    "type": "table",
    "id": "tbl",
    "source": "${rows}",
    "columns": [{ "name": "name", "label": "名称" }],
  },
  {
    "type": "button",
    "label": "重置",
    "onClick": [
      { "action": "setValue", "args": { "path": "keyword", "value": "" } },
      { "action": "component:refresh", "componentId": "tbl" },
    ],
  },
]
```

### 18. 数据变化触发副作用（Reaction）

见 [18-reactions.md](18-reactions.md)。

```jsonc
{
  "type": "reaction",
  "watch": "${order.total}",
  "when": "${order.total > 10000}", // 注意：reaction 的 when 是该组件自身的触发门（prop），不是通用显隐 meta
  "actions": {
    "action": "showToast",
    "args": { "level": "warning", "message": "金额超过审批阈值" },
  },
}
```

---

## 导航与分组

见 [design-patterns/tabs.md](design-patterns/tabs.md)、[design-patterns/wizard.md](design-patterns/wizard.md)。

### 19. Tabs

```jsonc
{
  "type": "tabs",
  "items": [
    { "title": "基本信息", "body": [{ "type": "input-text", "name": "name", "label": "姓名" }] },
    {
      "title": "安全设置",
      "body": [{ "type": "input-password", "name": "password", "label": "新密码" }],
    },
  ],
}
```

### 20. 分步向导（Wizard）

```jsonc
{
  "type": "wizard",
  "steps": [
    {
      "title": "基本信息",
      "body": [{ "type": "input-text", "name": "name", "label": "姓名", "required": true }],
    },
    { "title": "联系方式", "body": [{ "type": "input-email", "name": "email", "label": "邮箱" }] },
  ],
  "onComplete": { "action": "ajax", "args": { "url": "/api/register", "method": "POST" } },
}
```

---

## 接下来读什么

| 需要                                    | 去哪                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 某个组件的全部属性                      | [README 的组件索引](README.md#4-组件索引) → 对应 `design-patterns/` 页面；字段类型查 `flux-types/schema.d.ts`   |
| 表达式 / 动作 / 数据流 / 校验的完整规则 | [02](02-expression-syntax.md) · [04](04-action-system.md) · [05](05-data-flow.md) · [06](06-form-validation.md) |
| 宿主接入（React 侧）                    | [11-host-integration.md](11-host-integration.md)                                                                |
