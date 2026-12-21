# 范例：行内编辑（逐行保存）

> 演示 `quickEdit.body` 声明每列的编辑控件 + `quickSaveItemAction` 决定单行如何保存 + 用挂载 marker 让 CRUD 取一次数。无弹窗、每行独立保存。

> 源码：`packages/flux-renderers-data/src/crud-renderer.tsx` · 行内保存条：`packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx`

## 场景

季度预算表：Q1–Q4 单元格可直接改，行尾自动出现"保存"条（有未保存脏值时），提交该行整行草稿。

## Schema

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "crud",
      "id": "budget-crud",
      "itemKey": "id",
      "loadAllData": true,

      // 1) 挂载即触发一次：dependsOn 塞个永不写入的私有 marker
      "loadAction": {
        "action": "ajax",
        "dependsOn": ["__budget_load__"],
        "args": { "url": "/api/budget", "method": "get" },
      },

      // 2) 单行保存：includeScope:"*" 把该行草稿一起提交
      "quickSaveItemAction": {
        "action": "ajax",
        "args": { "url": "/api/budget/save", "method": "post", "includeScope": "*" },
        "messages": { "success": "保存成功" },
        "then": [{ "action": "component:refresh", "componentId": "budget-crud" }],
      },

      "columns": [
        { "name": "department", "label": "部门", "width": 160 },

        // 3) quickEdit.body：name 直接用 <字段> 写回行草稿（行 scope 已将记录字段展开到顶层）；frameWrap:false 去掉表单项外框
        {
          "name": "q1",
          "label": "Q1 预算(万)",
          "width": 130,
          "quickEdit": {
            "body": { "type": "input-number", "name": "q1", "min": 0, "frameWrap": false },
          },
        },
        {
          "name": "q2",
          "label": "Q2 预算(万)",
          "width": 130,
          "quickEdit": {
            "body": { "type": "input-number", "name": "q2", "min": 0, "frameWrap": false },
          },
        },
        {
          "name": "q3",
          "label": "Q3 预算(万)",
          "width": 130,
          "quickEdit": {
            "body": { "type": "input-number", "name": "q3", "min": 0, "frameWrap": false },
          },
        },
        {
          "name": "q4",
          "label": "Q4 预算(万)",
          "width": 130,
          "quickEdit": {
            "body": { "type": "input-number", "name": "q4", "min": 0, "frameWrap": false },
          },
        },

        { "name": "total", "label": "年度合计", "width": 120 },
      ],
    },
  ],
}
```

## 为什么这样接

| 关键点                                          | 说明                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quickEdit.body.name`                           | 行 scope 已将记录字段展开到顶层，`name` 直接用 `<字段>` 即可（不用 `record.` 前缀）。                                                                                                                                                       |
| `frameWrap: false`                              | 去掉表单项 label/边框，让控件直接铺进单元格。                                                                                                                                                                                               |
| 行内保存条（自动）                              | 声明 `quickSaveItemAction`（或 `quickSaveAction`）后，quickEdit inline 列所在行的行尾自动追加 draft 保存条（`data-slot="table-row-save-bar"`：取消/保存 + 保存中 spinner），行内有脏值或保存中才出现——**不要**在 `columns` 里手写保存按钮。 |
| `includeScope: "*"` + `then: component:refresh` | 保存把整行草稿一起提交（后端按整行 update），成功后回读本 CRUD 拿落库后的整行数据。                                                                                                                                                         |
| `dependsOn: ["__budget_load__"]`                | CRUD 自带 `loadAction` 没有"挂载即取"开关；用私有 marker 触发一次（见 `design-patterns/data-source.md`）。                                                                                                                                  |

> 易错点：行内保存字段是 **`quickSaveItemAction`**（单行优先；`quickSaveAction` 为表级兜底）。触发保存的是内建行尾保存条，没有任何 `actionType: "quickSaveItem"` 之类的按钮动作类型。
>
> 真实完整版见 `apps/playground/src/complex-pages/page-schemas/inline-edit-table.json`。
