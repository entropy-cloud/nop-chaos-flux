# Collapse 折叠面板

> 手风琴/折叠面板组（默认多开）。互斥单面板切换用 `tabs`（见 `tabs.md`）；表单字段分组用 `fieldset`。

> 源码：`packages/flux-renderers-layout/src/collapse-renderer.tsx` · 契约：`packages/flux-renderers-layout/src/definitions/collapse.ts`

## Props

| 属性                     | 类型                                       | 默认值    | 说明                                                                                                                 |
| ------------------------ | ------------------------------------------ | --------- | -------------------------------------------------------------------------------------------------------------------- |
| `items`                  | `CollapseItemSchema[]`                     | —         | 必填。面板项，见下节                                                                                                 |
| `value` / `defaultValue` | `string \| number \| (string \| number)[]` | —         | 当前展开的 key（`multiple=false` 为单 key，`multiple=true` 为 key 数组）。local 归属下种子取 `defaultValue ?? value` |
| `valueOwnership`         | `'local' \| 'controlled' \| 'scope'`       | `'local'` | 展开态归属。`controlled` 只读 `value`、点击仅派发；`scope` 需配 `valueStatePath`，缺 path 降级 local 并给开发态警告  |
| `valueStatePath`         | string                                     | —         | scope 模式读写路径（写回单开时为 key 或 `null`）                                                                     |
| `multiple`               | `boolean`                                  | `true`    | 允许多面板同时展开                                                                                                   |
| `collapsible`            | `boolean`                                  | `true`    | 面板可再折叠；`false` 时已展开面板不可收起                                                                           |

通用属性见 `../README.md#5-跨组件共性`。

## 面板项字段（items[]）

| 字段       | 类型                                                                   | 说明                             |
| ---------- | ---------------------------------------------------------------------- | -------------------------------- |
| `key`      | `string \| number`                                                     | 面板 key，缺省回退索引           |
| `title`    | value-or-region                                                        | 触发器标题（缺 title 回退 key）  |
| `body`     | region                                                                 | 面板内容                         |
| `leading`  | region                                                                 | 标题前自定义节点（如图标）       |
| `count`    | value/表达式                                                           | 尾部等宽计数                     |
| `tone`     | `'brand' \| 'info' \| 'warning' \| 'danger' \| 'success' \| 'neutral'` | 语义色调条（非法值不渲染色调条） |
| `disabled` | boolean/表达式                                                         | 禁止切换                         |

title/body/leading region 的作用域参数：`$slot.item` / `$slot.index` / `$slot.key`。

## 事件

| 事件       | payload                             | 说明                                                                                    |
| ---------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `onChange` | `{ value, expandedKeys, multiple }` | 展开态变化时派发。`value`：multiple=false 为单 key 或 `null`，multiple=true 为 key 数组 |

## 基本用法

```json
{
  "type": "collapse",
  "items": [
    { "key": "basic", "title": "基本信息", "body": [{ "type": "text", "text": "姓名：张三" }] },
    {
      "key": "contact",
      "title": "联系方式",
      "body": [{ "type": "text", "text": "电话：13800138000" }]
    },
    { "key": "address", "title": "地址", "body": [{ "type": "text", "text": "北京市朝阳区" }] }
  ]
}
```

## 单面板模式

```json
{
  "type": "collapse",
  "multiple": false,
  "items": [
    {
      "key": "overview",
      "title": "概览",
      "body": [{ "type": "chart", "chartType": "bar", "source": "${data}" }]
    },
    { "key": "detail", "title": "详情", "body": [{ "type": "table", "source": "${details}" }] }
  ]
}
```

## 受控展开

```json
{
  "type": "collapse",
  "value": "${openPanels}",
  "valueOwnership": "scope",
  "valueStatePath": "openPanels",
  "multiple": true,
  "items": [
    { "key": "a", "title": "面板 A", "body": [{ "type": "text", "text": "内容 A" }] },
    { "key": "b", "title": "面板 B", "body": [{ "type": "text", "text": "内容 B" }] }
  ],
  "onChange": { "action": "showToast", "args": { "message": "面板切换" } }
}
```

## 语义化 trigger（tone / count / leading）

`tone`/`count`/`leading` 让分组头语义可表达（渲染器输出 marker，视觉由宿主 CSS 定制）——典型场景是"色调条 + 彩色标题 + 等宽计数"的任务分组头（如 Sundial 工作台的逾期/今天/未来 7 天分组）：

```json
{
  "type": "collapse",
  "items": [
    {
      "key": "overdue",
      "title": "逾期",
      "tone": "danger",
      "count": 3,
      "leading": { "type": "icon", "icon": "flag", "size": 14, "color": "#d25151" },
      "body": [{ "type": "text", "text": "整理季度报税材料" }]
    },
    { "key": "today", "title": "今天", "tone": "brand", "count": "${todayCount}", "body": [] }
  ]
}
```

- `tone` → trigger 根 `data-tone` 属性 + `[data-slot="collapse-tone-bar"]` 色调条
- `count` → `[data-slot="collapse-count"]`（等宽计数，monospace 由宿主 CSS 控制）
- `leading` → `[data-slot="collapse-leading"]`（title 前自定义节点）

未声明这些字段时 trigger 与既有行为完全一致。marker 契约详见 `docs/architecture/styling-system.md`「Collapse 语义 trigger marker 契约」。
