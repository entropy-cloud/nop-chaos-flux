# Tabs 状态管理

> Tabs 有两条独立的所有权轴：激活指针（`valueOwnership` / `valueStatePath`）与视图集合（`itemsOwnership` / `itemsStatePath`）。组件页与配方见 `design-patterns/tabs.md`。
>
> 源码：`packages/flux-renderers-basic/src/tabs.tsx` · 视图集合管理：`packages/flux-renderers-basic/src/tabs-view-management.ts`

## 非受控 (默认)

```jsonc
{
  "type": "tabs",
  "defaultValue": "profile",
  "items": [
    { "value": "profile", "title": "基本资料", "body": [{ "type": "text", "text": "内容 1" }] },
    { "value": "security", "title": "安全设置", "body": [{ "type": "text", "text": "内容 2" }] },
  ],
}
```

`local` 所有权下激活值存组件内部 state，种子取 `defaultValue` → `value` → 第一项的 value。tab 的活动标识取 `item.value` → `item.key` → 下标。

## 受控 (scope 持久化)

```jsonc
{
  "type": "tabs",
  "valueOwnership": "scope",
  "valueStatePath": "currentTab",
  "items": [{ "title": "列表", "body": [{ "type": "table" }] }],
}
```

激活值读写 scope 的 `valueStatePath` 路径，跨组件共享、随页面存续。`value` / `defaultValue` 作为 scope 无值时的回落。

## Ownership 选项（激活轴）

> 所有权原语实现：`packages/flux-react/src/ownership.ts`

| 值           | 说明                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- |
| `local`      | 组件内部 state 管理（默认）；用户切换只改内部状态                                         |
| `controlled` | 纯受控视图：激活值完全由 `value` 表达式驱动，内部写入被忽略；激活项从集合消失时不自动纠偏 |
| `scope`      | 读写 `valueStatePath`；**声明 `scope` 但缺 `valueStatePath` 时降级为 local 并 dev warn**  |

改变激活值的通道：用户点击、`component:setValue`、删除激活项时的自动迁移（**右邻优先 → 左邻兜底**；仅剩最后一项时删除被守卫拒绝并告警 `tabs-remove-last`）。`local` / `scope` 下激活项消失会自动纠偏（写回修正值）；`controlled` 不纠偏。

## 挂载策略（mountOnEnter / unmountOnExit）

容器级默认，item 级可逐项覆盖：

| 字段            | 默认    | 说明                                              |
| --------------- | ------- | ------------------------------------------------- |
| `mountOnEnter`  | `false` | `true` 时 tab 首次激活前不挂载内容（惰性挂载）    |
| `unmountOnExit` | `false` | `true` 时切离即卸载（再激活重新挂载、重新拉数据） |

两者都缺省时所有 tab 内容常驻挂载。

## statusPath（状态发布）

```jsonc
{ "type": "tabs", "statusPath": "ui.tabsStatus" }
```

把 `{ activeValue, activeIndex, itemCount }` 发布到该 scope 路径（实现写入 tabs 节点所在 scope 的**父 scope**，顶层无父级时写入自身 scope），供联动表达式读取。

## 视图集合状态（items 轴）

`itemsOwnership` / `itemsStatePath` 管理 tab 集合本身（closable / addable / draggable 管理语义的载体，配方见 `design-patterns/tabs.md` §视图集合管理）：

| 值           | 说明                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- |
| `local`      | 缺省。首次管理变更（增/删/改名/拖拽）后集合归组件会话持有，后续 schema items 变化不再覆盖 |
| `controlled` | 集合完全由 schema `items` 驱动，一切管理变更被拒绝（`{ ok: false }`）                     |
| `scope`      | 管理变更写回 `itemsStatePath`（集合数组），跨组件共享；路径缺省时等同 local               |
