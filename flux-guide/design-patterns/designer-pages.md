# 设计器 / 编辑器页面渲染器（designer / report / spreadsheet / word-editor）

> 宿主内嵌的**设计器与编辑器工作台**渲染器族：整页级 `*-page` 工作台外壳 + 页内构件（画布、面板、工具栏等）。它们由四个**域包**提供，通常由宿主应用注册后经 schema/路由挂载，**不手写在业务 JSON 里**。通用属性（`id`/`title`/`className`/`visible`/`testid`…）见 [`../README.md#5-跨组件共性`](../README.md#5-跨组件共性)。

## 宿主接入（通用）

1. **注册**：任一注册表上调用域包的注册入口（这些包不在 `@nop-chaos/flux` 默认集内）：

| 域包                                   | 注册入口                                    | 类型                                                                                                                |
| -------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `@nop-chaos/flow-designer-renderers`   | `registerFlowDesignerRenderers(registry)`   | `designer-page`、`designer-field`、`designer-canvas`、`designer-palette`、`designer-node-card`、`designer-edge-row` |
| `@nop-chaos/report-designer-renderers` | `registerReportDesignerRenderers(registry)` | `report-designer-page`、`report-field-panel`、`report-inspector`、`report-inspector-shell`、`report-toolbar`        |
| `@nop-chaos/spreadsheet-renderers`     | `registerSpreadsheetRenderers(registry)`    | `spreadsheet-page`                                                                                                  |
| `@nop-chaos/word-editor-renderers`     | `registerWordEditorRenderers(registry)`     | `word-editor-page`                                                                                                  |

```ts
import { createDefaultRegistry } from '@nop-chaos/flux-react';
import { registerFlowDesignerRenderers } from '@nop-chaos/flow-designer-renderers';

const registry = createDefaultRegistry();
registerFlowDesignerRenderers(registry);
```

2. **渲染**：`*-page` 类型走整页 `SchemaRenderer`；`actionScopePolicy: 'new'` —— 每个页面实例创建独立动作作用域，宿主可在其上 `registerNamespace`（如 `designer:navigate-back`），经 SchemaRenderer 的 `actionScope` prop 挂入。
3. **能力发布**：各 page 声明 `hostContract`（family + capability publication，region-scoped、可传递继承）——page regions 内的子树自动获得该域的构件能力，无需再注册。
4. **宿主快照回传**：page 的 `statusPath` 把设计器宿主摘要（选中节点、dirty 状态等）发布到 scope 指定路径，供宿主工作台读取。

---

## designer 族（流程设计器）

深入文档：`../../docs/architecture/flow-designer/design.md`（配置项 `config-schema.md`、树模式 `tree-mode.md`、宿主 API `api.md`）。

### `designer-page`（流程设计器页面）

> 源码：`packages/flow-designer-renderers/src/designer-page.tsx` · 契约：`packages/flow-designer-renderers/src/renderer-definitions.ts`

domain-host-renderer（workbench-shell、builder-facing），graph / tree 双文档模式。

```jsonc
{
  "type": "designer-page",
  "title": "流程设计器",
  "config": { "version": "1.0", "kind": "workflow", "nodeTypes": [] },
  "document": {
    "id": "flow-1",
    "kind": "workflow",
    "name": "示例流程",
    "version": "1.0",
    "nodes": [],
    "edges": [],
  },
  "statusPath": "designerStatus",
}
```

| 属性                                                                           | 类型                             | 说明                                                                                                                                                                                |
| ------------------------------------------------------------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config`                                                                       | `DesignerConfig`（必填）         | 设计器宿主配置：`version`/`kind`/`nodeTypes` 必带，另有 `edgeTypes`/`palette`/`shell`/`toolbar`/`features`/`rules`/`canvas`/`classAliases`/`documentMode` 等（见 config-schema.md） |
| `document`                                                                     | `GraphDocument`                  | 初始图文档（`id/kind/name/version/nodes/edges`）；graph 模式必填                                                                                                                    |
| `treeDocument`                                                                 | `TreeDocument`                   | 树模式初始文档（`config.documentMode: 'tree'` 时必填）                                                                                                                              |
| `treeDocumentEpoch` / `treeDocumentAckSessionId` / `treeDocumentAckDispatchId` | `number` / `string` / `number`   | 宿主授权树文档替换 / 待写回头确认                                                                                                                                                   |
| `treeDocumentChangeAction`                                                     | `ActionSchema \| ActionSchema[]` | 每次树变更提交派发的单根动作                                                                                                                                                        |
| `readOnly`                                                                     | `boolean`                        | 只读打开（禁止变更）                                                                                                                                                                |
| `statusPath`                                                                   | `string`                         | 向宿主边界外发布设计器摘要                                                                                                                                                          |

插槽：`toolbar` / `inspector` / `dialogs`（region）。`title` 走通用 title region。

### 页内构件

| type                 | 定位                                          | 关键 props                                                                       | 源码                                                          |
| -------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `designer-canvas`    | 画布表面（xyflow 渲染层）                     | 无专有 props                                                                     | `packages/flow-designer-renderers/src/designer-canvas.tsx`    |
| `designer-palette`   | 左侧节点面板（nodeTypes 驱动）                | 无专有 props                                                                     | `packages/flow-designer-renderers/src/designer-palette.tsx`   |
| `designer-node-card` | 画布上的节点卡片                              | `nodeId`                                                                         | `packages/flow-designer-renderers/src/designer-node-card.tsx` |
| `designer-edge-row`  | 连线属性行                                    | `edgeId`                                                                         | `packages/flow-designer-renderers/src/designer-edge-row.tsx`  |
| `designer-field`     | 属性面板字段行（label 走 title/label region） | `fieldType`（`'text' \| 'number' \| 'select' \| 'textarea'`）、`options`、`name` | `packages/flow-designer-renderers/src/designer-field.tsx`     |

构件由 page 的 region 契约自动装配；宿主自定义 shell 时可在 region schema 中显式使用。

---

## report-designer 族（报表设计器）

深入文档：`../../docs/architecture/report-designer/design.md`（配置 `config-schema.md`、检查器 `inspector-design.md`、宿主契约 `contracts.md`、`api.md`）。

### `report-designer-page`（报表设计器页面）

> 源码：`packages/report-designer-renderers/src/page-renderer.tsx` · 契约：`packages/report-designer-renderers/src/renderers.tsx`

domain-host-renderer（workbench-shell、builder-facing），表格画布 + 字段面板 + 检查器一体。

| 属性         | 类型           | 说明                                                                                                                                                                                                                                                                                   |
| ------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `document`   | object（必填） | 初始报表模板文档                                                                                                                                                                                                                                                                       |
| `config`     | object（必填） | 运行时配置：`kind`、`fieldSources[]`、`maxUndoDepth`、`features`（`fieldPanel`/`inspector`/`preview`/`expressionEditor`/`dragFieldToCell`/`dragFieldToRange`/`customPropertyPanels`）、`inspector`（`mode: 'panel' \| 'drawer'`、`body`、`byTarget`、`byProfile`）、`preview.provider` |
| `profile`    | object         | 可选报表 profile 适配器                                                                                                                                                                                                                                                                |
| `adapters`   | object         | 可选宿主适配器袋                                                                                                                                                                                                                                                                       |
| `statusPath` | `string`       | 发布报表设计器宿主摘要                                                                                                                                                                                                                                                                 |

插槽：`toolbar` / `fieldPanel` / `inspector` / `dialogs` / `body`（region）。

### 页内构件

| type                     | 定位                              | 关键 props                                                                                                      | 源码                                                                   |
| ------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `report-field-panel`     | 字段源面板（拖拽插入单元格）      | `fieldSources[]`、`emptyLabel`、`showFieldSourceHeader`、`dragEnabled`、`keyboardInsertEnabled`；`title` region | `packages/report-designer-renderers/src/field-panel-renderer.tsx`      |
| `report-inspector`       | 选中目标检查器                    | `body` region、`emptyLabel`、`noSelectionLabel`                                                                 | `packages/report-designer-renderers/src/report-designer-inspector.tsx` |
| `report-inspector-shell` | 检查器外壳（空态/错误态包装）     | `noSelectionLabel`、`emptyLabel`、`errorLabel`；`title` region                                                  | `packages/report-designer-renderers/src/inspector-shell-renderer.tsx`  |
| `report-toolbar`         | 报表工具栏（defaults + 覆盖合并） | `itemsOverride[]`（`{ type, intent: 'neutral'\|'primary'\|'danger'\|'warning'\|'success'\|'info', ... }`）      | `packages/report-designer-renderers/src/report-designer-toolbar.tsx`   |

---

## `spreadsheet-page`（电子表格页面）

> 源码：`packages/spreadsheet-renderers/src/page-renderer.tsx` · 契约：`packages/spreadsheet-renderers/src/renderers.tsx`

`@nop-chaos/spreadsheet-renderers`。domain-host-renderer（workbench-shell、builder-facing）。深入文档：`../../docs/architecture/spreadsheet/design.md`。

| 属性         | 类型                          | 说明                                                                     |
| ------------ | ----------------------------- | ------------------------------------------------------------------------ |
| `document`   | `SpreadsheetDocument`（必填） | 初始工作簿文档                                                           |
| `config`     | object                        | 宿主配置旋钮：`defaultRowHeight` / `defaultColumnWidth` / `maxUndoDepth` |
| `readOnly`   | `boolean`                     | 锁定编辑交互（宿主投影保持可读）                                         |
| `statusPath` | `string`                      | 发布电子表格宿主摘要                                                     |

插槽：`toolbar` / `body` / `dialogs`（region）。

---

## `word-editor-page`（文档编辑器页面）

> 源码：`packages/word-editor-renderers/src/word-editor-page.tsx` · 契约：`packages/word-editor-renderers/src/renderers.tsx`

`@nop-chaos/word-editor-renderers`。domain-host-renderer（workbench-shell、builder-facing）。深入文档：`../../docs/architecture/word-editor/design.md`。

| 属性                             | 类型                       | 说明                                                                      |
| -------------------------------- | -------------------------- | ------------------------------------------------------------------------- |
| `config`                         | object                     | 侧面板契约：`leftPanel.generator` / `rightPanel.generator`（`'default'`） |
| `initialDocument`                | `WordDocument`             | 初始文档数据                                                              |
| `datasets`                       | `Dataset[]`                | 编辑器可用的数据集定义                                                    |
| `initialCharts` / `initialCodes` | `DocChart[]` / `DocCode[]` | 兼容保留（当前零消费）                                                    |
| `statusPath`                     | `string`                   | 发布文档编辑器宿主摘要                                                    |
| `readOnly`                       | `boolean`                  | 只读模式（锁定编辑交互）                                                  |

| 事件     | payload                                           | 说明                           |
| -------- | ------------------------------------------------- | ------------------------------ |
| `onBack` | `{ type, nativeEvent?, currentTarget?, target? }` | 从工作台返回（规范化动作事件） |
| `onSave` | `{ serialized, data, paperSettings, savedAt }`    | 保存完成                       |

插槽：`toolbar` / `leftPanel` / `rightPanel`（region）。

---

## 进阶

- `*-page` 的 `document` 是**非受控初值**：运行期变更走域内命令通道/`treeDocumentChangeAction`，宿主摘要经 `statusPath` 回读；不要试图用重渲染覆写 `document`。
- 四个域包的宿主契约（manifest / hostContract / capability publication）分别由 `designerHostContract` / `reportDesignerHostContract` / `spreadsheetHostContract` / `wordEditorHostContract` 从包入口导出，宿主可据此做注册完备性校验。
- 这些 type 的 props 契约是 `unknownPropPolicy: 'closed'`（page 类）——写错属性名会被编译器报 `unknown-property`；构件类多为 `open`。
- 纯展示/轻量场景不需要这些域包；嵌入式表格编辑用 `input-table`（见 `composite-fields.md`），流程图展示用 graph 域渲染器。
