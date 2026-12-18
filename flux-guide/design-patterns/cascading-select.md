# 远程选项联动

> `select` 没有 `source` 字段；远程选项用 `data-source` 节点准备，结果经节点 `name` 发布到 scope，再绑定到 `options`（`options` 也接受内联 `{ "type": "source", ... }` 描述符，由运行时执行、`optionsSourceState` 呈现加载/错误态；需要联动刷新时用 data-source 节点）。`data-source` 的 `action` 是字符串，`args` 同级；`refreshSource` 的目标用顶层 `targetId`。数据源机制详见 [`data-source.md`](./data-source.md) 与 [`../05-data-flow.md`](../05-data-flow.md)。

> 源码：`packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx` · 远程搜索：`packages/flux-renderers-form/src/renderers/use-select-remote-search.ts`

## 省市区级联

```json
[
  {
    "type": "data-source",
    "name": "provinces",
    "action": "ajax",
    "args": { "url": "/api/provinces" }
  },
  {
    "type": "select",
    "name": "province",
    "label": "省份",
    "options": "${provinces}",
    "onChange": { "action": "refreshSource", "targetId": "cities" }
  },
  {
    "type": "data-source",
    "name": "cities",
    "action": "ajax",
    "args": { "url": "/api/cities?province=${province}" },
    "sendOn": "province"
  },
  {
    "type": "select",
    "name": "city",
    "label": "城市",
    "options": "${cities}",
    "visible": "${province}"
  }
]
```

## 从上下文变量加载

```json
[
  {
    "type": "data-source",
    "name": "roleOptions",
    "action": "ajax",
    "args": { "url": "/api/roles" }
  },
  { "type": "select", "name": "role", "label": "角色", "options": "${roleOptions}" }
]
```

## 条件加载 + 多选

```json
[
  {
    "type": "data-source",
    "name": "permissionOptions",
    "action": "ajax",
    "args": { "url": "/api/permissions?role=${role}" },
    "sendOn": "role"
  },
  {
    "type": "select",
    "name": "permissions",
    "label": "权限",
    "multiple": true,
    "options": "${permissionOptions}",
    "visible": "${role}"
  }
]
```

**关键点**：`data-source` 节点通过 `sendOn` 控制是否发送请求；选项数据绑定到 select 的 `options`（非 `source`）；联动刷新上游数据源用 `refreshSource` + 顶层 `targetId`；`data-source` 的 `name` 不要与表单字段同名（字段会写同名 scope 路径，覆盖选项数组）。

## 远程搜索（searchSource）

`searchable` 只开本地过滤；要键入即查远程，需再声明 `searchSource` 动作（300ms 防抖，trim 后的输入作为 `${searchQuery}` 在派发时求值）：

```jsonc
{
  "type": "select",
  "name": "owner",
  "label": "负责人",
  "searchable": true,
  "searchSource": {
    "action": "ajax",
    "args": { "url": "/api/users?q=${searchQuery}" },
  },
  "searchMergeMode": "replace", // 远程结果整体替换本地选项（默认 append 追加）
  "options": [{ "label": "我", "value": "me" }],
}
```

- **不要写 `filterOption: false`**：查询输入被 `filterOption !== false` 门控，写 `false` 会连远程搜索一起关掉（本地过滤也不生效）。
- 选中远程结果后，回显标签从远程结果缓存池解析，查询清空后仍能显示。
- 本地 `options` 可与远程结果共存（`append`）或被替换（`replace`）。
- 远程加载中 select 显示 loading 并暂停交互；失败在控件下方渲染错误文本。

> 组织架构类选择（人员/部门/省市区）不要用 select 拼装，直接用 `user-select` / `department-select` / `input-city`，见 [`form-extra-fields.md`](./form-extra-fields.md)。
