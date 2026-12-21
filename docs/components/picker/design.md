# Picker 组件设计

## 1. 组件定位

- `picker` 是弹层选择字段 renderer，用来通过内嵌表单、列表或局部页面选择最终值。
- 它是 advanced form family 的选择壳，不是通用 dialog 或 table 的别名。
- **边界裁定（W4c 收敛）**：picker 是**字段值选择壳**：值 owner = 表单字段；打开态 = 复用既有 dialog/drawer surface owner。弹层配置经 `pickerPopup`（type/size/title 等），弹层内容 = `pickerSchema` region（唯一内容定义）；picker 通过 handle 对外（`open`/`clear` 经 `useInputComponentHandle` 的 `openMenu`/`clearValue` slot），不重造与 dialog/table/list 平行的子系统协议。
- **v3 契约（plan-2026-09-02-2028）**：AMIS 风格的 `pickerDialog` / `valueKey` / `labelKey` / 顶层 `options` / 顶层 `loadAction` 已移除，调用方迁移至 `pickerPopup` / `valueField` / `labelField` / `pickerSchema`（对照 `flux-guide/09-amis-migration.md`）。
- **WI8 共享 helper 指针**：`picker-helpers.ts` 的 `mapSelectionRows` 用 `@nop-chaos/flux-core` 的 `readOptionField` 读取 `valueField`/`labelField`（默认 literal property 查找，dotted key 按字面量）；author-facing 字段名及 `joinValues`/`extractValue`/`delimiter` 值编码语义不变。

## 2. 与 AMIS 或既有产品的能力对照

- 对应 AMIS `picker`。
- Flux 应优先用 `dialog` / `drawer` + field value owner 的组合语言表达它，而不是复制历史大而全 picker 协议。

## 3. Flux 中的 renderer/type 定义

- 目标 `type: 'picker'`
- 归属 `@nop-chaos/flux-renderers-form-advanced`（roadmap 权威；本节早期写作 `flux-renderers-form` 为 drift，W4c 收敛）。随 `registerFormAdvancedRenderers` 注册。

## 4. schema 设计

- 核心字段为 `name`、`label`、`pickerPopup`（弹层配置对象或 boolean）、`pickerSchema`（弹层内容，任意 schema）、`valueField`、`labelField`、`multiple`、`required`，辅以 `labelTpl`、`overflowConfig`、`delimiter`、`itemClearable`、`resetValue`、`joinValues`、`extractValue`、`embed`、`labelResolveAction`、`autoFill`、`readOnly`。~~`clearable`~~ 已移除（2026-12-19 契约对齐：未注册进 renderer 定义；条目级清除用 `itemClearable`）。`pickerPopup` 子键仅消费 `type`/`title`/`size`（~~`height`/`showMask`/`closeOnEsc`/`closeOnOutside`/`showCloseButton`~~ 已移除，2026-12-19 契约对齐：声明零消费）。

## 5. 字段分类

- `label`: `value-or-region`
- `name`、`pickerPopup`、`valueField`、`labelField`、`multiple`、`required`: `value`
- `pickerSchema`: `region`（regionKey `pickerSchema`，唯一弹层内容定义）
- `onPick`: `event`

## 6. regions 与 slot 约定

- `pickerSchema` region 是唯一内容定义（G1 裁决：无 `pickerSchema` 则无默认内容构建——popup-only 打开空弹层，Confirm 为 no-op close；选择写回语义由 `pickerSchema` 内容经 `selectionStatePath`/`pick` action 承载）。

## 7. 运行期状态归属

- 字段值归表单 owner；打开态归内部 surface owner。

## 8. 事件、动作与组件句柄能力

- 推荐句柄为 `component:open`、`component:clear`。picker 的 open/clear 非 item-op，**不复用** `createCompositeFieldHandle`（method-locked addItem/removeItem/moveItem）；经 `useInputComponentHandle`（`InputHandleMethod` 含 `'open'/'clear'`）的 `openMenu`/`clearValue` slot 注册，与既有 input 句柄基座一致，不重造 open/clear 协议。

## 9. 数据源、表达式、导入能力接入点

- picker 内部数据源与选择 UI 应继续复用 `dialog`、`table`、`list`、`tree` 等既有 owner 语义。

## 10. 样式与 DOM marker 约定

- 根节点输出 `nop-picker` marker。
- 根节点被 FieldFrame 包裹：`data-slot="field-control"` 由 FieldFrame 输出，根节点不再重复。
- 当前实现**无弹层搜索输入**（本文档旧版宣称的 `type="search"` 搜索框与 `flux.picker.search` i18n 键在代码/i18n 资源中均不存在，R2-2a 复核 D-2 坐实）；搜索能力待后续批次补齐后再登记契约。
- 选中回显当前直接显示 `valueField` 原始值，`labelField` 映射**未作用于选中回显**（R2-2a-F4-102，修复批待办）；候选列表内的 label 映射不受影响。

## 11. 实现拆分建议

- field bridge、surface bridge、selection result mapping 分开实现。

## 12. 风险、取舍与后续阶段

- 最大风险是重新发明一套与 dialog/table/list 平行的子系统协议——已通过复用 dialog surface（ui Dialog 组件）+ valueKey/labelKey 归一化 helper + useInputComponentHandle 句柄收敛，边界见 §1。自由 pickerDialog region 模板为首版 Non-Goal（successor）。
