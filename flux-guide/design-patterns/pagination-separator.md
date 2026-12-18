# Pagination 分页 / Separator 分隔线

> 轻量展示组件：`pagination` 是受控分页器（独立于 table/crud 使用），`separator` 是分隔线（flux-renderers-content）。字段定义见 `flux-types/schema.d.ts`（源：`packages/flux-renderers-data/src/pagination-renderer.tsx`、`packages/flux-renderers-content/src/separator.tsx`）。

## 1. Pagination（`pagination`）

受控组件：显式传 `total`/`currentPage`/`pageSize` 并自行接 `onChange` 回写 scope。**不要**放进 crud 的 `footerToolbar`（不联动，crud 分页见 `crud.md` §分页：三套机制；table 自带内建分页栏，见 `table.md` Props `pagination`）。

```jsonc
{
  "type": "page",
  "body": [
    {
      "type": "data-source",
      "name": "users",
      "action": "ajax",
      "args": {
        "url": "/api/users",
        "params": { "page": "${pageState.currentPage}", "perPage": "${pageState.pageSize}" },
      },
    },
    {
      "type": "table",
      "source": "${users?.items}",
      "columns": [{ "name": "name", "label": "姓名" }],
    },
    {
      "type": "pagination",
      "total": "${users?.total}",
      "currentPage": "${pageState.currentPage}",
      "pageSize": "${pageState.pageSize}",
      "mode": "with-page-size",
      "onChange": {
        "action": "setValues",
        "args": {
          "values": { "pageState": { "currentPage": "${currentPage}", "pageSize": "${pageSize}" } },
        },
      },
    },
  ],
}
```

### Props

| 属性              | 类型                           | 默认值              | 说明                                                |
| ----------------- | ------------------------------ | ------------------- | --------------------------------------------------- |
| `currentPage`     | `number`                       | `1`                 | 当前页码（1-based）；越界值钳位到 `[1, totalPages]` |
| `pageSize`        | `number`                       | `10`                | 每页条数                                            |
| `total`           | `number`                       |                     | 总条数（`totalPages = ceil(total / pageSize)`）     |
| `pageSizeOptions` | `number[]`                     | `[10, 20, 50, 100]` | `with-page-size` 模式下可选每页条数                 |
| `mode`            | `'simple' \| 'with-page-size'` | `simple`            | 仅页码 / 含每页条数选择器                           |
| `statusPath`      | `string`                       |                     | 发布只读分页摘要的 scope 路径                       |

### 事件

| 事件               | payload                                        | 说明                                                                    |
| ------------------ | ---------------------------------------------- | ----------------------------------------------------------------------- |
| `onChange`         | `{ currentPage, pageSize, total }`             | 页码变化（页码点击/前后翻页/改页大小后重置到第 1 页）；报告钳位后的页码 |
| `onPageSizeChange` | `{ pageSize, currentPage, totalPages, total }` | 页大小选择器变化（currentPage 重置为 1，避免空页）                      |

## 2. Separator（`separator`）

```jsonc
{
  "type": "page",
  "body": [
    { "type": "text", "text": "第一部分" },
    { "type": "separator" },
    { "type": "text", "text": "第二部分" },
    { "type": "separator", "label": "基本信息" },
    { "type": "text", "text": "详情内容" },
  ],
}
```

### Props

| 属性          | 类型                         | 默认值       | 说明                                                                                  |
| ------------- | ---------------------------- | ------------ | ------------------------------------------------------------------------------------- |
| `orientation` | `'horizontal' \| 'vertical'` | `horizontal` | 分隔方向                                                                              |
| `decorative`  | `boolean`                    |              | 纯装饰分隔：输出 `aria-hidden` + `role="none"`，移出无障碍树                          |
| `label`       | `string \| SchemaInput`      |              | 带标题分隔线（`线 — 文字 — 线` 布局）；声明 label 时强制水平布局（垂直 + 文字不成立） |
