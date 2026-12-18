# Dashboard 看板（`dashboard` / `dashboard-editor`）

> BI 看板二件套：运行态 `dashboard` 把布局 JSON 渲染为网格绝对定位面板；编辑态 `dashboard-editor` 提供三段式编辑器（palette/canvas/inspector + undo/redo/save）。包：`@nop-chaos/flux-renderers-dashboard`。流式响应式网格布局用 `grid`（见 [layout.md](layout.md)）；两者语义不同不可混用。

> 源码：`packages/flux-renderers-dashboard/src/dashboard-renderer.tsx` · 契约：`packages/flux-renderers-dashboard/src/dashboard-definitions.ts`

## 宿主注册

不在默认 bundle（`registerDefaultFluxRenderers`）内，宿主需单独注册：

```ts
import { registerDashboardRenderers } from '@nop-chaos/flux-renderers-dashboard';
registerDashboardRenderers(registry); // dashboard, dashboard-editor
```

- 本包**无懒加载**（`bindComponent` 直接绑定，不轻量；面板内容 renderer 如 chart/table 需宿主另行注册）。
- 面板内容类型未注册时：编辑器 palette 自动隐藏该类型；运行态渲染该面板被跳过 + dev warn。

## 最小示例（dashboard 运行态）

```jsonc
{
  "type": "dashboard",
  "cols": 12,
  "rowHeight": 40,
  "gap": 8,
  "panels": "${dashboardPanels}", // scope 中的 Panel[]，条目结构见下表
}
```

- `panels` 绑定的是 **Panel 对象数组**（不是 URL）：布局通常由 `dashboard-editor` 保存产出（`onSave.serialized`）或宿主注入 scope。
- 静态 JSON 里**内联 `panels` 数组**也能运行：但每个带已注册 `type` 的面板条目在编译期会按该 renderer 的子定义分类（容器内联 fieldRules 被忽略），产生一条 `conflicting-field-definition` warning（显式 type 优先，`x/y/w/h` 等几何字段仍由 dashboard 自身消费）。页面 schema 推荐按上例用表达式绑定，规避告警。

## `dashboard` Props

通用属性（`id`/`className`/`testid`…）见 [../README.md#5-跨组件共性](../README.md#5-跨组件共性)。

| 属性        | 类型      | 默认值         | 说明                                                                                                                                     |
| ----------- | --------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `panels`    | `Panel[]` | —              | 面板列表（结构见下表）。空数组/全非法 → 渲染 `empty`。非法条目（非对象/缺 `id`/重复 `id`/缺 `type`/`x/y/w/h` 非有限数值）跳过 + dev warn |
| `cols`      | `number`  | `12`           | 网格列数                                                                                                                                 |
| `rowHeight` | `number`  | `40`           | 行高 px                                                                                                                                  |
| `gap`       | `number`  | `8`            | 面板间距 px                                                                                                                              |
| `height`    | `number`  | 按面板底沿推导 | 画布高度 px；显式 `>0` 时优先                                                                                                            |

### 面板数据结构（`panels[]`）

编辑态与运行态共用同一坐标模型（网格单位：x/y 以 0 起；编辑坐标 → 运行渲染零转换）。

| 字段      | 类型     | 必填 | 说明                                                                                  |
| --------- | -------- | ---- | ------------------------------------------------------------------------------------- |
| `id`      | `string` | 是   | 布局内唯一；编辑态选区/undo diff 锚点                                                 |
| `type`    | `string` | 是   | 面板内容 renderer 类型（chart/table/statistics/html/text…），必须是已注册 renderer    |
| `title`   | `string` | 否   | 面板标题条（空/缺省不渲染标题条）                                                     |
| `x` / `y` | `number` | 是   | 网格坐标（0 起）；渲染时 clamp 到 `w∈[1,cols]`、`x∈[0,cols-w]`、`y≥0`、`h≥1`          |
| `w` / `h` | `number` | 是   | 宽（col 数）/ 高（row 数）                                                            |
| `props`   | `object` | 否   | 面板内容 schema props（表达式可用，渲染时经 fragment 编译求值）                       |
| `source`  | `object` | 否   | 数据绑定（如 `"${sales}"`），注入面板 fragment 的 `source` 通道（chart/table 等消费） |

## `dashboard` 插槽

| 插槽    | 作用域参数 | 说明                                                     |
| ------- | ---------- | -------------------------------------------------------- |
| `empty` | —          | 无有效面板时渲染（value-or-region；缺省 muted 空态文案） |

## `dashboard-editor` 编辑态

> 源码：`packages/flux-renderers-dashboard/src/editor/dashboard-editor-renderer.tsx` · 契约：`packages/flux-renderers-dashboard/src/editor/dashboard-editor-definitions.ts`

三段式外壳（WorkbenchShell）：左 palette（点击/拖入添加面板）、中画布（拖拽/八向 resize/网格吸附）、右 inspector。编辑会话由 editor-core 持有（working/committed 双态 + undo 栈）。

```jsonc
{
  "type": "dashboard-editor",
  "id": "board",
  "layout": "${dashboardLayout}",
  "mode": "edit",
  "commitPolicy": "manual",
  "height": 600,
  "onSave": {
    "action": "setValue",
    "args": { "path": "dashboardLayout", "value": "${event.serialized}" },
  },
}
```

### Props

| 属性                         | 类型                  | 默认值            | 说明                                                                                                                                  |
| ---------------------------- | --------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`                     | `object \| string`    | 空文档            | 初始布局 `{ panels: Panel[] }`；对象或 JSON 字符串，表达式可用。host 回推新布局且与 committed 不同 → 会话重建（controlled push-back） |
| `cols` / `rowHeight` / `gap` | `number`              | `12` / `40` / `8` | 网格参数，同 `dashboard`                                                                                                              |
| `height`                     | `number`              | `600`             | 画布高度 px                                                                                                                           |
| `mode`                       | `"edit" \| "preview"` | `edit`            | 初始模式；preview 渲染内嵌 `dashboard` 运行态                                                                                         |
| `commitPolicy`               | `"manual" \| "auto"`  | `manual`          | manual：显式 Save/`component:save` 提交；auto：每次变更即提交                                                                         |
| `statusPath`                 | `string`              | —                 | 宿主状态发布路径，发布 `{kind:"dashboard-editor", dirty, busy, error, canUndo, canRedo, selectionCount}`；未声明不发布                |

### 事件

| 事件              | payload                                        | 说明                                                                                                             |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `onSave`          | `{ serialized }`                               | `dashboard-editor:save`。commit 成功后派发；`serialized` 为 `JSON.stringify({ panels })` 字符串，host 负责持久化 |
| `onError`         | `{ code, message }`                            | `dashboard-editor:error`。保存失败时派发（`code: "save-failed"`）                                                |
| `onSessionChange` | `{ canUndo, canRedo, dirty, selection, mode }` | `dashboard-editor:sessionChange`。挂载时派发一次，之后每次会话 notify 派发                                       |
| `onModeChange`    | `{ mode }`                                     | `dashboard-editor:modeChange`。仅真实 edit/preview 迁移时派发（挂载不派发）                                      |

事件 action 参数可经 `${event.serialized}` / `${event.mode}` 等读取（动作写法见 [../04-action-system.md](../04-action-system.md)）。

### 组件方法

需目标声明 `id`，经 `component:<method>` 动作调用：

| `component:<id>` | 参数                            | 返回      | 说明                                             |
| ---------------- | ------------------------------- | --------- | ------------------------------------------------ |
| `save`           | —                               | 序列化串  | commit + 序列化；失败返回 `ok:false`（不抛错）   |
| `undo` / `redo`  | —                               | —         | 无可回退步骤时 `ok:false`（`no-undo`/`no-redo`） |
| `getLayout`      | —                               | `Panel[]` | 当前 working 面板列表                            |
| `setMode`        | `{ mode: "edit" \| "preview" }` | —         | 非法 mode 拒绝                                   |

### 会话只读投影

编辑器向 scope 发布只读快照（family `dashboard-editor`），下游表达式可读：

| 字段                                                    | 说明              |
| ------------------------------------------------------- | ----------------- |
| `layout`                                                | working 布局文档  |
| `selection`                                             | 选中面板 id 数组  |
| `mode`                                                  | `edit \| preview` |
| `runtime.canUndo` / `runtime.canRedo` / `runtime.dirty` | 会话运行标志      |

### 编辑器行为要点

- palette 目录：`chart` / `table` / `stat-tile` / `iframe` / `html` / `text` 候选 ∩ 运行时已注册 renderer；未注册自动隐藏。点击添加：新面板 `w=min(4,cols)`、`h=2`，落在第一个不重叠的网格位。拖入画布：按目录默认尺寸（`chart` / `table` / `iframe` 6×4、`html` 6×3、`stat-tile` 3×2、`text` 4×2，宽度不超过 `cols`）落在拖放点。
- 画布快捷键：Delete/Backspace 删除选中；Ctrl/Cmd+D 原地复制；Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z 撤销重做；方向键移动选中面板 1 格；Escape 清选区（焦点在输入框时不劫持）。
- 一拖拽/一 resize = 一 undo 步（事务内提交）。

## 进阶

- **面板内容渲染**：`{ type, ...props, source }` 组装为 fragment 经 `helpers.render` 渲染；`type` 未注册 → 该面板跳过 + dev warn，不抛错。
- **编译期语义**：静态内联 `panels` 数组时，每个带已注册 `type` 的条目按该 renderer 的子定义分类（容器 fieldRules 忽略，显式 type 优先），产生一条 `conflicting-field-definition` warning——面板模型的预期行为，几何字段不受影响；表达式绑定不经过条目分类，无此告警（见最小示例说明）。
- **画布高度推导**：未显式 `height` 时按 `max(y+h) × rowHeight + (max−1) × gap` 计算；容器最小渲染高 120px。
- **持久化边界**：渲染器无 IO；保存结果经 `onSave` 事件交 host 落库，回推经 `layout` prop 完成（详见 [../../docs/components/dashboard-editor/design.md](../../docs/components/dashboard-editor/design.md)）。
