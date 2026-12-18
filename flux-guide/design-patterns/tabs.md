# Tab 导航布局（`tabs`）

> 互斥面板 + 激活指针。用 `items` 数组（非 `tabs`）；激活态用 `value` / `valueOwnership` / `valueStatePath`（非 amis 的 `activeKey*`）。状态归属机制详见 `../08-tabs-state.md`；通用属性见 `../README.md#5-跨组件共性`。

> 源码：`packages/flux-renderers-basic/src/tabs.tsx` · 契约：`packages/flux-renderers-basic/src/tabs-renderer-definition.ts`

## 最小示例

```jsonc
{
  "type": "tabs",
  "items": [
    { "title": "基本信息", "body": [{ "type": "text", "text": "内容 1" }] },
    { "title": "安全设置", "body": [{ "type": "text", "text": "内容 2" }] },
  ],
}
```

## Props

| 属性                                    | 类型                                 | 默认值         | 说明                                                                                                              |
| --------------------------------------- | ------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------- |
| `items`                                 | `Item[]`                             | 无             | tab 集合，字段见下表                                                                                              |
| `value` / `defaultValue`                | `string \| number`                   | 无             | 受控值 / local 种子（最终回落第一项）                                                                             |
| `valueOwnership`                        | `'local' \| 'controlled' \| 'scope'` | `'local'`      | 激活轴所有权（语义见 `../08-tabs-state.md`）                                                                      |
| `valueStatePath`                        | `string`                             | 无             | `scope` 所有权下的读写路径                                                                                        |
| `itemsOwnership`                        | `'local' \| 'controlled' \| 'scope'` | `'local'`      | 集合轴所有权                                                                                                      |
| `itemsStatePath`                        | `string`                             | 无             | `scope` 集合所有权下的读写路径                                                                                    |
| `statusPath`                            | `string`                             | 无             | 发布 `{ activeValue, activeIndex, itemCount }`                                                                    |
| `mountOnEnter`                          | `boolean`                            | `false`        | 首次激活前不挂载内容（item 级可覆盖）                                                                             |
| `unmountOnExit`                         | `boolean`                            | `false`        | 切离即卸载（item 级可覆盖）                                                                                       |
| `orientation`                           | `'horizontal' \| 'vertical'`         | `'horizontal'` | 排布方向                                                                                                          |
| `variant`                               | `'default' \| 'line'`                | `'default'`    | 外观档                                                                                                            |
| `tabsMode`                              | `string`                             | `''`           | amis 兼容档：`line`/`simple`/`strong` 映射 `variant: 'line'`；`vertical`/`sidebar` 映射 `orientation: 'vertical'` |
| `sidePosition`                          | `'left' \| 'right'`                  | `'left'`       | `tabsMode: 'sidebar'` 时侧靠边                                                                                    |
| `closable`                              | `boolean`                            | 无             | tab 渲染关闭 ✕（item 级 `closable` 可覆盖；最后一项不渲染 ✕，仅剩一项时 `removeTab` 拒绝）                        |
| `addable`                               | `boolean`                            | 无             | 列表尾渲染 `+`，点击追加新 tab（不自动激活）                                                                      |
| `draggable`                             | `boolean`                            | 无             | tab 拖拽重排                                                                                                      |
| `contentClassName` / `toolbarClassName` | `string`                             | 无             | 内容区 / 工具栏类名                                                                                               |

`items[]` 字段：

| 字段                             | 类型                | 说明                                        |
| -------------------------------- | ------------------- | ------------------------------------------- |
| `value` / `key`                  | `string \| number`  | 活动标识（`value` → `key` → 下标）          |
| `title` / `label`                | `string`            | 标题文本（`title` 优先；也可用 title 插槽） |
| `icon` / `badge`                 | `string`            | 图标（lucide 名）/ 徽标文本                 |
| `disabled`                       | `boolean \| string` | 禁用该 tab                                  |
| `mountOnEnter` / `unmountOnExit` | `boolean`           | 逐项覆盖容器默认                            |
| `closable`                       | `boolean`           | 逐项覆盖容器 `closable`                     |

## 事件

| 事件          | payload（同时作为 `evaluationBindings`，args 可裸读键）                 | 说明                                  |
| ------------- | ----------------------------------------------------------------------- | ------------------------------------- |
| `onChange`    | `{ type: 'tabs:change', value, activeValue, index, activeIndex, item }` | 激活 tab 切换后                       |
| `onTabAdd`    | `{ type: 'tabs:tab-add', item, index }`                                 | 追加 tab 后；激活由作者经本事件链驱动 |
| `onTabClose`  | `{ type: 'tabs:tab-close', value, index, item, nextActiveValue }`       | 删除 tab 后                           |
| `onTabRename` | `{ type: 'tabs:tab-rename', value, index, title, item }`                | 改名后                                |
| `onTabMove`   | `{ type: 'tabs:tab-move', value, fromIndex, toIndex }`                  | 拖拽落位后                            |

## 插槽

| 插槽           | 作用域参数（`$slot.xxx`） | 说明                                |
| -------------- | ------------------------- | ----------------------------------- |
| `toolbar`      | —                         | 容器级工具栏（渲染在 tab 列表上方） |
| item `title`   | `item` / `index` / `key`  | 自定义标题（覆盖 `title` 文本）     |
| item `body`    | `item` / `index` / `key`  | 面板内容                            |
| item `toolbar` | `item` / `index` / `key`  | 面板级工具栏（渲染在面板内容之前）  |

## 组件方法

| `component:<id>` | 参数                 | 返回                  | 说明                                                                                                  |
| ---------------- | -------------------- | --------------------- | ----------------------------------------------------------------------------------------------------- |
| `setValue`       | `{ value? }`         | data=写入值           | 切换激活 tab（缺省回落第一项）                                                                        |
| `getValue`       | —                    | 当前激活值            | 读激活值                                                                                              |
| `addTab`         | `{ item, index? }`   | `{ value, index }`    | 追加/插入 tab；缺 value 自动生成 `tab-<序号>`；越界 index 追加；item 缺 title/label 或 value 重复被拒 |
| `removeTab`      | `{ value }`          | `{ nextActiveValue }` | 按 value 删除；删激活项自动迁移指针（右邻优先 → 左邻兜底）；最后一项拒绝删除                          |
| `renameTab`      | `{ value, title }`   | data=value            | 改名；空白标题被拒                                                                                    |
| `moveTab`        | `{ value, toIndex }` | `{ toIndex }`         | 移动到目标下标（钳制在集合范围内）                                                                    |

`controlled` 集合所有权下 add/remove/rename/move 一律拒绝。

## 视图集合管理（closable / addable / draggable）

多视图数据库形态的管理侧组合：

```jsonc
{
  "type": "tabs",
  "closable": true,
  "addable": true,
  "draggable": true,
  "itemsOwnership": "scope",
  "itemsStatePath": "ui.viewItems",
  "valueOwnership": "scope",
  "valueStatePath": "activeView",
  "onTabClose": { "action": "showToast", "args": { "message": "已关闭 ${value}" } },
  "items": [
    { "title": "表格视图", "body": [{ "type": "table" }], "closable": false },
    { "title": "看板视图", "body": [{ "type": "kanban" }] },
  ],
}
```

- `closable`：tab 内 ✕ 走 `removeTab` 通道；无内建删除确认，需经 `onTabClose` 链 + `confirm` 动作自组
- `addable`：`+` 追加缺省标题走 i18n `flux.tabs.newTab`、value 自动生成、不自动激活——激活经 `onTabAdd` 链 + `component:setValue` 驱动
- `draggable`：原生拖拽，落位走 `moveTab` 通道
- 集合写回 `itemsStatePath`（`scope`）或组件会话集合（`local`）；激活项被删时同一写链自动迁移指针

## 进阶

- 条件禁用：item 支持 `disabled`（可见不可点，接受布尔表达式）；tab 的条件显隐无内建通道——用 `when` 包裹整个 `tabs` 或经 `itemsOwnership: 'scope'` 增删 items 实现。
- `mountOnEnter` + `unmountOnExit` 组合可实现「首次进入才加载、切走即释放」的重面板；数据源重拉依赖卸载重挂载。
- 深层联动读激活态：`statusPath` 发布 `{ activeValue, activeIndex, itemCount }`，比在 `onChange` 里 `setValue` 更适合只读消费。
- `tabsMode` 是 amis 迁移兼容层，新 schema 直接用 `variant` / `orientation`。
- 移动端水平 tabs 支持整面板左右滑动切换（阈值 50px；起始于按钮/输入框/横向滚动区内的手势不劫持）。
