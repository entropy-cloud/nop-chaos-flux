# Pagination 分页 / Separator 分隔线

> 轻量展示组件：`pagination` 是自持状态的分页器（独立于 table/crud 使用），`separator` 是分隔线。

## 1. Pagination（`pagination`）

`currentPage`/`pageSize`/`pageSizeOptions` 是**初始种子**（组件内部 state，schema 值变化不回灌）；翻页经 `onChange` 报告钳位后的页码，宿主把它写回 scope 驱动数据重取。**不要**放进 crud 的 `footerToolbar`（不联动，crud 分页见 `crud.md` §分页：三套机制；table 自带内建分页栏，见 `table.md` Props `pagination`）。

> 源码：`packages/flux-renderers-data/src/pagination-renderer.tsx` · 契约：`packages/flux-renderers-data/src/w2a-data-composition-definitions.ts`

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

| 属性              | 类型                           | 默认值              | 说明                                                                                                                 |
| ----------------- | ------------------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `currentPage`     | `number`                       | `1`                 | 初始页码（1-based）；越界值钳位到 `[1, totalPages]`                                                                  |
| `pageSize`        | `number`                       | `10`                | 初始每页条数                                                                                                         |
| `total`           | `number`                       |                     | 总条数（`totalPages = ceil(total / pageSize)`）                                                                      |
| `pageSizeOptions` | `number[]`                     | `[10, 20, 50, 100]` | `with-page-size` 模式下可选每页条数                                                                                  |
| `mode`            | `'simple' \| 'with-page-size'` | `simple`            | 仅页码 / 含每页条数选择器                                                                                            |
| `statusPath`      | `string`                       |                     | 发布只读分页摘要 `{kind:'pagination', currentPage, pageSize, total, totalPages, canGoNext, canGoPrev}` 到 scope 路径 |

### 事件

payload 以 `evaluationBindings` 暴露给 action args（payload 键可裸读）。

| 事件               | payload                                                                            | 说明                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `onChange`         | `{ type:'pagination:change', currentPage, pageSize, total }`                       | 页码变化（页码点击/前后翻页/改页大小后的重置）；报告钳位后的页码                                    |
| `onPageSizeChange` | `{ type:'pagination:page-size-change', pageSize, currentPage, totalPages, total }` | 页大小选择器变化（currentPage 重置为 1，避免空页）；随后还会补发一次 `onChange`（`currentPage: 1`） |

## 2. Separator（`separator`）

> 源码：`packages/flux-renderers-content/src/separator.tsx` · 契约：`packages/flux-renderers-content/src/content-renderer-definitions.ts`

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
| `decorative`  | `boolean`                    | `false`      | 纯装饰分隔：输出 `aria-hidden` + `role="none"`，移出无障碍树                          |
| `label`       | `string \| SchemaInput`      |              | 带标题分隔线（`线 — 文字 — 线` 布局）；声明 label 时强制水平布局（垂直 + 文字不成立） |
