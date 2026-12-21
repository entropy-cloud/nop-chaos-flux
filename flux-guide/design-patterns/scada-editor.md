# Scada Editor Canvas 组态编辑器（`scada-editor-canvas`）

> 工业组态**编辑态**画布（leafer-editor，`@nop-chaos/flux-renderers-industrial/editor`）：
> 图元库面板 + 属性面板 + 工具箱 + undo/redo + 连线编辑。组态 JSON 数据面见
> `../19-scada.md`；运行态组件见 `scada-editor.md`（同一 config 结构双态通用）。

> 源码：`packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx` · 契约：`packages/flux-renderers-industrial/src/editor/renderer-definitions.ts`

## 最小示例

```json
{
  "type": "scada-editor-canvas",
  "id": "editor-canvas",
  "width": 960,
  "height": 520,
  "mode": "edit",
  "config": {
    "version": 1,
    "variables": [],
    "symbols": [
      {
        "id": "demo-rect",
        "type": "scada-rect",
        "x": 200,
        "y": 160,
        "width": 160,
        "height": 120,
        "fill": "#1565c0"
      }
    ]
  },
  "events": {
    "onReady": { "action": "showToast", "args": { "level": "info", "message": "编辑器就绪" } },
    "onSessionChange": {
      "action": "showToast",
      "args": { "level": "info", "message": "canUndo=${event.canUndo} 选区=${event.selection}" }
    }
  }
}
```

## Props

| 属性              | 类型                                              | 默认值     | 说明                                                                                                                        |
| ----------------- | ------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| `config`          | `string \| object`                                | 空场景     | 初始组态 JSON（与 `scada-canvas` 同构）；运行时 `parseScadaConfig`/`validateScadaConfig` 校验                               |
| `width`/`height`  | `number`                                          | 容器自适应 | 画布尺寸 px                                                                                                                 |
| `mode`            | `'edit' \| 'preview'`                             | `'edit'`   | `edit` 装配 leafer Editor（手柄/选区/transform）；`preview` 退化为运行态浏览                                                |
| `commitPolicy`    | `'manual' \| 'auto'`                              | `'manual'` | 提交策略，见「提交语义」                                                                                                    |
| `viewport`        | `{ fit?: 'contain' \| 'fill'; center?: boolean }` | -          | 初始视口策略（仅挂载时应用一次）                                                                                            |
| `statusPath`      | `string`                                          | -          | 宿主运行时状态发布路径：`{ kind, dirty, busy, error, canUndo, canRedo, selectionCount, mode, status }`                      |
| `templateStorage` | 表达式 → `ScadaTemplateStorage`                   | -          | 宿主注入模板存储回调（`listTemplates`/`saveTemplate`/`deleteTemplate`）；缺省模板弹窗显示未接线提示                         |
| `stationStorage`  | 表达式 → `ScadaStationStorage`                    | -          | 宿主注入站点/画面存储回调（`loadStation`/`saveStation`/`loadScreen`/`saveScreen`/`deleteScreen`；画面即序列化 config 文档） |
| `previewMock`     | `true \| { intervalMs }`                          | -          | preview 模式内建 mock 点源：进入 preview 自动开始随机游走注入，离开停止并还原场景                                           |
| `events`          | `ScadaEditorCanvasEvents`（整体 prop）            | -          | 编辑器事件钩子，见下表                                                                                                      |

通用属性见 `../README.md#5-跨组件共性`。

## 插槽

| 插槽        | 说明                                                         |
| ----------- | ------------------------------------------------------------ |
| `palette`   | 图元库面板（缺省内置面板按 category 分组，host 可 override） |
| `inspector` | 属性面板（缺省内置）                                         |
| `toolbox`   | 工具箱面板（缺省内置，见「工具箱」）                         |
| `statusBar` | 状态栏（缺省内置）                                           |
| `loading`   | 加载态模板                                                   |
| `empty`     | 空态模板                                                     |
| `error`     | 错误态模板                                                   |

## 事件

| 事件                | payload                                                         | 说明                                              |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------- |
| `onReady`           | -                                                               | 编辑器挂载且初始 config 装载完成                  |
| `onError`           | `{ code, message }`                                             | config 校验/构建失败                              |
| `onSelectionChange` | `{ listNodeIds }`                                               | 选区变化                                          |
| `onModeChange`      | `{ mode: 'edit' \| 'preview' }`                                 | edit/preview 切换                                 |
| `onSessionChange`   | `{ canUndo, canRedo, selection, mode }`                         | 任意 working-copy 变更（属性编辑/移动/undo/redo） |
| `onSave`            | `{ serialized }`（`serializedConfig` 为兼容别名，同值，将移除） | 手动保存；`auto` 策略下每次 session 变更自动触发  |
| `onLoad`            | `{ config }`（解析后对象）                                      | `component:load` 装入外部 config                  |

## 组件方法（`component:<id>`）

运行态同名 8 句柄（编辑态语义差异标注；运行态另有 `destroy`，编辑态句柄不含）+ 编辑器扩展 11 句柄：

| 方法             | 参数                            | 说明                                                                  |
| ---------------- | ------------------------------- | --------------------------------------------------------------------- |
| `fit` / `center` | -                               | 视口适配/居中                                                         |
| `getSymbols`     | -                               | working copy 场景树快照（`{ id, type }[]`）                           |
| `getSymbol`      | `{ id }`                        | 读单个图元解析 props                                                  |
| `exportConfig`   | -                               | 序列化 working copy                                                   |
| `importConfig`   | `{ config }`                    | 校验 + 替换 working copy + 重置 undo/redo                             |
| `setPointValue`  | `{ pointId, value }`            | 编辑态不可用（显式 not-supported 错误）                               |
| `getPointTable`  | -                               | 编辑态返回空表                                                        |
| `addSymbol`      | `{ node }`                      | 向 working copy 追加图元（入 undo 栈）                                |
| `removeSymbol`   | `{ nodeId }`                    | 删除图元（入 undo 栈）                                                |
| `updateSymbol`   | `{ nodeId, patch }`             | 补丁更新图元（入 undo 栈）                                            |
| `save`           | -                               | 提交 working copy，返回序列化 config 字符串并派发 `scada-editor:save` |
| `load`           | `{ config }`                    | 装入外部 config 替换 working copy + 重置 session                      |
| `group`          | `{ nodeIds }`                   | 选区成组为 `scada-group`（入 undo 栈）                                |
| `ungroup`        | `{ groupId }`                   | 解散分组（入 undo 栈）                                                |
| `undo` / `redo`  | -                               | 撤销/重做                                                             |
| `previewInject`  | `{ values }`（pointId → value） | preview 模式注入点值                                                  |
| `previewClear`   | -                               | 清除注入的 preview 点值                                               |

**提交语义**：`manual`（缺省）下编辑态 working copy 与运行态不自动同步，宿主经
`component:save` 显式提交（payload 见 `onSave`）；`auto` 下每次 session 变更（编辑/undo/
redo/load）自动 save + `onSave`（transform 拖拽逐帧跳过，事务终止兜底，防逐帧序列化）。
宿主改 `config` prop → 运行时重新 load；改 `mode` prop → 运行时切模式（初次挂载跳过防循环）。

**双态隔离**：编辑态与运行态共享 leafer 引擎但事件通道隔离——编辑操作只更新 working
copy 几何 + selection，不派发 `symbol:*` 运行事件；测试句柄命名空间隔离（编辑态
`window.__flux_scada_editor_<cid>` / 运行态 `window.__flux_scada_<cid>`）。

## Undo/Redo

diff 命令栈（forward + inverse 增量，无全量快照）：transform 族一拖拽 = 一 undo 步；
连续同方向对齐/分布/层级在合并窗口内合并为 1 步；undo/redo 往返一致。

## 工具箱

工具箱面板（`toolbox` region 缺省内容）编排：视图（fit/center/reset/zoom）、对齐/分布
（selection ≥2 对齐 / ≥3 分布）、层级（置顶/置底/上移/下移，working copy 数组重排）、
复制粘贴（编辑器内 clipboard，不接 OS）、导入导出（导出复用运行态序列化面；导入弹确认
对话框→校验→替换 working copy + 重置 undo 栈）、图元库浏览（内置图元只读清单）、连线
管理（列出/断开 connections）。

**默认 UI + 键盘层**：Delete/Backspace 删除选区、Ctrl+Z / Ctrl+Y（或 Ctrl+Shift+Z）
撤销/重做、Ctrl+C/X/V 编辑器内剪贴板、Ctrl+G / Ctrl+Shift+G 成组/解组、方向键微调
（Shift=10px）；输入控件聚焦时不劫持。palette 拖拽落点在指针处。

## 测试句柄（e2e 程序化断言）

`window.__flux_scada_editor_<cid>`（恒开，与运行态命名空间隔离）：

- `session`：`workingConfig` / `committedBaseline` / `canUndo` / `canRedo` / `selection` / `mode`
- `engine`（ScadaEditorEngine）/ `editor` / `app`（leafer 实例）
- 操作：`switchMode` / `setSelection` / `clearSelection` / `save` / `load` / `addSymbol` /
  `removeSymbol`（单删）/ `removeSymbols`（批量单 undo entry）/ `updateSymbol` / `group` /
  `ungroup` / `undo` / `redo`
- `preview`：`inject` / `clear` / `mockStart` / `mockStop` / `isMockRunning`
- `connection`：`connect` / `disconnect` / `listConnections`（连线编辑）
- `undoRedo`：`undo` / `redo` / `getStackState` / `pushUndo`
- `toolbox`：`fit` / `center` / `zoomAt` / `resetView` / `getViewport` / `align` /
  `distribute` / `toTop` / `toBottom` / `moveUp` / `moveDown` / `copy` / `cut` / `paste` /
  `getClipboard` / `exportConfig` / `importConfig` / `listSymbolLibrary`
