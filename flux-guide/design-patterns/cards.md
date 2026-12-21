# 卡片列表（`cards`）

> `cards` 以响应式网格渲染卡片集合：`items`（表达式绑定数据）+ `card`（每张卡片的模板 region）。**没有** `source`/`itemSchema` 字段；行内自定义模板（非卡片网格）用 `list`（见 `list.md`）。

> 源码：`packages/flux-renderers-content/src/cards-renderer.tsx` · 契约：`packages/flux-renderers-content/src/cards-renderer-definition.ts`

## 最小示例

```jsonc
[
  {
    "type": "data-source",
    "name": "products",
    "action": "ajax",
    "args": { "url": "/api/products" },
  },
  {
    "type": "cards",
    "items": "${products}",
    "card": {
      "type": "card",
      "header": { "type": "text", "text": "${$slot.item.name}" },
      "body": [
        { "type": "image", "src": "${$slot.item.image}" },
        { "type": "text", "text": "${$slot.item.description}" },
        { "type": "text", "text": "价格: ¥${$slot.item.price}" },
      ],
      "footer": [{ "type": "button", "label": "购买", "variant": "default" }],
    },
  },
]
```

`card` region 运行在每张卡片的 item scope：`${item.xxx}` / `${index}` 顶层裸读，`$slot.item` / `$slot.index` 显式取卡上下文；请求下沉到 `data-source` 节点。

## Props

通用属性见 `../README.md#5-跨组件共性`。

| 属性                  | 类型                                            | 默认值                          | 说明                                                                                                                                                               |
| --------------------- | ----------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `items`               | `SchemaValue`                                   |                                 | 集合数据（表达式绑定）。模板未声明 `items` 时（crud 载体场景）行数据经 `$crud.rows` 通道响应式流入；显式 `items` 优先                                              |
| `card`                | `SchemaInput`                                   |                                 | 每张卡片模板（region，参数 `item`/`index`）                                                                                                                        |
| `empty`               | `SchemaInput \| string`                         |                                 | 空态（value-or-region）                                                                                                                                            |
| `columns`             | `number \| {sm?, md?, lg?}`                     | `sm:grid-cols-2 lg:grid-cols-3` | 网格列数：`number` 全断点统一（非法值回退 3）；对象按视口取 `<768 → sm ?? 1`、`≥768 → lg ?? md ?? 3`（inline style 实现）；未声明用 Tailwind 默认类                |
| `selectionMode`       | `'none' \| 'single' \| 'multiple'`              | `none`                          | 卡片选择（本地受控 state；single 互斥 / multiple 累积）                                                                                                            |
| `keyField`            | `string`                                        | `id`                            | 稳定卡片键字段（缺字段回退下标）                                                                                                                                   |
| `pagination`          | `{ enabled?, pageSize?, currentPage?, total? }` | 不启用                          | 页模式切片，`enabled` 是开启门（默认全量渲染；`pageSize` 默认 10）。**cards 不渲染分页 UI**——翻页靠 scope/action 写入（crud 载体：crud 底部分页写共享 scope 路径） |
| `paginationOwnership` | `'local' \| 'controlled' \| 'scope'`            | `local`                         | 分页状态归属：`local` 种子状态；`controlled` 纯视图（`pagination.currentPage`）；`scope` 读 `paginationStatePath`                                                  |
| `paginationStatePath` | `string`                                        |                                 | `scope` 所有权下持有 `{ currentPage, pageSize }`（crud 载体绑定 crud 拥有的路径，底部分页直接驱动载体且不重挂载）                                                  |

## 事件

payload 以 `evaluationBindings` 暴露给 action args（payload 键可裸读）；`onItemClick` 的 dispatch scope 是该卡片作用域（`item`/`index` 可裸读）。

| 事件                | payload                                                          | 说明           |
| ------------------- | ---------------------------------------------------------------- | -------------- |
| `onItemClick`       | `{ type:'cards:item-click', item, index, key }`                  | 点击卡片       |
| `onSelectionChange` | `{ type:'cards:selection-change', selectedKeys, selectionMode }` | 本地选择集变化 |

## 插槽

| 插槽    | 作用域参数（`$slot.xxx`） | 说明                  |
| ------- | ------------------------- | --------------------- |
| `card`  | `item`, `index`           | 每张卡片模板          |
| `empty` |                           | 空态（valueFallback） |

## 要点

- 无组件方法、无分页事件：翻页由写 scope 的宿主驱动（或作为 `crud` 的 `listMode: 'cards'` 载体，由 crud 底部分页接管，见 `crud.md` §行渲染载体）。
- 带查询的卡片页 = 查询区 + `data-source` + `cards(items)` 组合：查询区把筛选值发布到 scope，`data-source` 经 `dependsOn` 联动重取，`cards` 只消费（查询区见 `page-templates.md` §QueryFilter；级联取数见 `data-source.md`）。
- 卡片内交互：`onItemClick` 派发行级动作；卡片内按钮的 action scope 是该卡片作用域（`item` 字段可裸读）。
