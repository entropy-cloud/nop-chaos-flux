# 范例：CRUD + 弹窗（内嵌查询表单 + 主提交表单 + submitScope）

> 演示 `submitScope: 'surface'` 把弹窗内的**主编辑表单**标记为 surface 生命周期回调的触发者：弹窗同时包含一个内嵌 CRUD 的**查询表单**（只过滤内层列表）和用户记录的**主编辑表单**，只有主表单提交才关弹窗并刷新外层列表。
>
> 源码：`packages/flux-renderers-data/src/crud-renderer.tsx` · surface 回调：`packages/flux-action-core/src/action-dispatcher/built-in-actions.ts`
>
> 参考：
>
> - `docs/architecture/surface-lifecycle-callbacks.md` — 设计依据
> - `flux-guide/design-patterns/page-dialog-drawer.md` §6 — 编写模式

---

## 场景

页面级 CRUD 列出用户。点击"编辑"打开弹窗，弹窗内含：

1. 内嵌 CRUD（加载该用户的相关记录），带**查询表单**（只过滤内层列表）
2. 该用户记录的**主编辑表单**

主编辑表单提交后：弹窗关闭、外层页面级 CRUD 刷新。查询表单提交时**不**影响外层 CRUD——那是内层列表的局部关注点。

靠只给主编辑表单设 `submitScope: 'surface'` 来实现；查询表单不走 form 提交流程，`submitScope` 与它无关。

---

## Schema

```jsonc
{
  "type": "page",
  "title": "Users",
  "body": [
    {
      "type": "crud",
      "id": "users-page-list",
      "name": "users-page-list",
      "loadAction": {
        "action": "ajax",
        "dependsOn": ["__init_load__"],
        "args": { "url": "/api/users", "method": "get" },
      },
      "columns": [
        { "name": "id", "label": "ID" },
        { "name": "name", "label": "姓名" },
        {
          "type": "operation",
          "label": "操作",
          "buttons": [
            {
              "type": "button",
              "label": "编辑",
              "onClick": {
                "action": "openDialog",
                "args": {
                  "title": "编辑用户",
                  "size": "lg",
                  "data": { "id": "${id}", "name": "${name}" },
                  "body": [
                    {
                      "type": "crud",
                      "id": "user-activity-list",
                      "name": "user-activity-list",
                      "loadAction": {
                        "action": "ajax",
                        "dependsOn": ["id"],
                        "args": { "url": "/api/users/${id}/activity", "method": "get" },
                      },
                      "queryForm": {
                        "body": [{ "type": "input-text", "name": "keyword", "label": "搜索记录" }],
                      },
                      "columns": [
                        { "name": "ts", "label": "时间" },
                        { "name": "event", "label": "事件" },
                      ],
                    },
                    {
                      "type": "form",
                      "id": "edit-user-form",
                      "submitScope": "surface",
                      "data": { "id": "${id}", "name": "${name}" },
                      "submitAction": {
                        "action": "ajax",
                        "args": {
                          "url": "/api/users/${id}",
                          "method": "put",
                        },
                        "messages": { "success": "已保存" },
                      },
                      "body": [
                        { "type": "input-text", "name": "name", "label": "姓名", "required": true },
                      ],
                    },
                  ],
                  "onSubmitSuccess": { "action": "refreshNearest" },
                  "onClose": { "action": "refreshNearest" },
                  "closeOnSubmit": true,
                },
              },
            },
          ],
        },
      ],
    },
  ],
}
```

---

## 关键点

- **外层 `users-page-list`（CRUD）**：经 `loadAction` 取数。页面没有 `data-source` 声明，`refreshNearest` 会沿组件注册表的 `findFirstInScope` 路径找到它。
- **内层 `user-activity-list`（弹窗内的 CRUD）**：自带 `queryForm`。该查询表单的提交被 crud 接管（`component:querySubmit`），根本不走 form 提交流程——`submitScope` 对它无意义，surface 回调只可能由主编辑表单触发。
- **`edit-user-form`（主表单）**：显式标记 `submitScope: 'surface'`。提交成功后在弹窗宿主的 ctx（页面 scope）里触发弹窗的 `onSubmitSuccess` 钩子。
- **`onSubmitSuccess`** 在**弹窗宿主** scope（页面 scope）里执行 `refreshNearest`：从页面 scope 向上找到外层 `users-page-list`——不会命中 `user-activity-list`（它住在 dialog scope，不在宿主 scope 链上）。
- **弹窗关闭**经 `closeOnSubmit: true`（AMIS 语义——按钮点击与回车提交都会关弹窗，且在 `onSubmitSuccess` 刷新执行之后）。提交按钮本身只触发 `submitForm`；`submitForm.then: closeSurface` 的替代写法只覆盖按钮点击、不覆盖回车提交（见 `design-patterns/page-dialog-drawer.md` §6.2）。
- **`onClose`** 也做刷新——覆盖用户经 ESC / 点遮罩取消而未提交的情况。注意 `onClose` 在**每次关闭**都触发（含 `closeOnSubmit` 的提交后关闭），所以成功提交时外层列表实际刷新两次；此处刷新幂等无害，但不要在 `onClose` 放非幂等动作（toast / 计数等）。

## 查询表单提交时发生什么

1. 内建 **搜索** 按钮派发 `component:querySubmit` 到所属 crud（查询表单未声明 `actions` 时自动生成）；回车提交在无 `submitAction` 的表单上是 no-op
2. crud 应用查询值并重派发自身的 `loadAction`（本例即内层 `user-activity-list`）
3. **form 提交流程根本不走**——`submitAction` / form 级 `onSubmitSuccess` / `submitScope` 都不参与该流程，surface 回调无从触发
4. 外层 `users-page-list` 不受影响

这正是多 form 场景需要的行为。

> 与本指南其它 crud 范例一致：`loadAction` 是 reaction 契约，`dependsOn` 必填（挂载即取用私有 marker 路径）；`$crud.*` 只在各自 crud 子树内可读。
