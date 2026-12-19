# Gantt 甘特图（`gantt`）

> 企业级甘特图：任务层级、依赖链接、资源分配、基线对比、分段任务、多刻度缩放与撤销。

> 源码：`packages/flux-renderers-scheduling/src/gantt/gantt.tsx` · 契约：`packages/flux-renderers-scheduling/src/definitions/gantt.ts`

## 最小示例

```json
{
  "type": "gantt",
  "tasks": [
    {
      "id": 1,
      "text": "需求分析",
      "start": "2026-07-01",
      "end": "2026-07-10",
      "type": "task",
      "progress": 100
    },
    {
      "id": 2,
      "text": "UI 设计",
      "start": "2026-07-11",
      "end": "2026-07-20",
      "type": "task",
      "progress": 60
    },
    {
      "id": 3,
      "text": "开发阶段",
      "start": "2026-07-21",
      "end": "2026-08-20",
      "type": "project",
      "progress": 30
    }
  ],
  "links": [
    { "id": 1, "source": 1, "target": 2, "type": "finish_to_start" },
    { "id": 2, "source": 2, "target": 3, "type": "finish_to_start" }
  ],
  "defaultZoom": "week",
  "draggable": true,
  "editable": true
}
```

**链接类型**：`finish_to_start` / `start_to_start` / `finish_to_finish` / `start_to_finish`。
**任务类型**：`task` / `project`（汇总条）/ `milestone`（里程碑）。

## 多层级任务

```json
{
  "type": "gantt",
  "tasks": [
    {
      "id": "p1",
      "text": "V2.0 项目",
      "start": "2026-07-01",
      "end": "2026-09-30",
      "type": "project",
      "open": true,
      "children": [
        {
          "id": "t1",
          "text": "需求",
          "start": "2026-07-01",
          "end": "2026-07-15",
          "type": "task",
          "progress": 100,
          "parent": "p1"
        },
        {
          "id": "m1",
          "text": "里程碑: 封版",
          "start": "2026-09-01",
          "end": "2026-09-01",
          "type": "milestone",
          "parent": "p1"
        }
      ]
    }
  ]
}
```

> 层级通过 `tasks[].children` 嵌套声明，子任务同时显式写 `parent` 引用父 id。

## 里程碑、分段与基线

```json
{
  "type": "gantt",
  "tasks": [
    {
      "id": 1,
      "text": "热修复",
      "start": "2026-07-01",
      "end": "2026-07-08",
      "type": "task",
      "progress": 80,
      "segments": [
        { "start": "2026-07-01", "end": "2026-07-03", "progress": 100 },
        { "start": "2026-07-04", "end": "2026-07-08", "progress": 60 }
      ],
      "baselines": [
        {
          "id": 1,
          "taskId": 1,
          "baseStart": "2026-06-28",
          "baseEnd": "2026-07-05",
          "baseDuration": 7,
          "baseProgress": 100
        }
      ]
    },
    { "id": 2, "text": "正式发布", "start": "2026-07-10", "end": "2026-07-10", "type": "milestone" }
  ],
  "links": [{ "id": 1, "source": 1, "target": 2, "type": "finish_to_start" }]
}
```

- `segments`：任务分段（如实际/计划拆分），每段独立起止与进度
- `baselines`：基线对比（灰色底条），`baseProgress` 可选
- 任务数据字段全集：`id` / `text` / `type` / `start` / `end` / `duration?` / `progress?` /
  `parent?` / `open?` / `children?` / `segments?` / `baselines?` / `selectedClass?`（选中时附加类名）

## 自定义列与缩放级别

```json
{
  "type": "gantt",
  "tasks": [],
  "columns": [
    { "name": "text", "label": "任务名称", "width": 250, "sortable": true },
    { "name": "start", "label": "开始日期", "width": 120 },
    { "name": "end", "label": "结束日期", "width": 120 },
    { "name": "progress", "label": "进度", "width": 100, "align": "center" }
  ],
  "zoomLevels": [
    {
      "key": "day",
      "label": "日",
      "minCellWidth": 30,
      "maxCellWidth": 80,
      "scales": [
        { "unit": "hour", "step": 6, "format": "%H:%M" },
        { "unit": "day", "format": "%m-%d" }
      ]
    },
    { "key": "week", "label": "周", "scales": [{ "unit": "day", "step": 1 }, { "unit": "week" }] }
  ],
  "defaultZoom": "week",
  "cellWidth": 40,
  "taskBarHeight": 28,
  "showWeekends": true,
  "showToday": true
}
```

> `scales[].format` 是 strftime 风格 token（`%Y %y %m %d %e %H %M %V %q %b` 等，实现见
> `packages/flux-renderers-scheduling/src/gantt/utils/date.ts` 的 `FORMAT_TOKENS`）；
> 缺省按 `unit` 给默认格式（如 hour → `%H:00`、week → `W%V`）。

## Props

| 属性               | 类型                | 默认值         | 说明                                                                                                                                                  |
| ------------------ | ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tasks`            | `GanttTaskData[]`   | `[]`           | 任务数组（字段全集见上）                                                                                                                              |
| `links`            | `GanttLinkData[]`   | `[]`           | 依赖链接（`source`/`target`/`type` ×4）                                                                                                               |
| `resources`        | `GanttResource[]`   | -              | 资源列表（`id`/`text`）                                                                                                                               |
| `assignments`      | `GanttAssignment[]` | -              | 资源分配（`taskId`/`resourceId`/`units`）                                                                                                             |
| `columns`          | `GanttColumn[]`     | 内置五列       | 左侧表格列；缺省 `text`/`start`/`end`/`duration`/`predecessor`（`name`/`label`/`width`/`sortable`/`fixed`/`resizable`/`align`/`minWidth`/`maxWidth`） |
| `zoomLevels`       | `GanttZoomLevel[]`  | day/week/month | 缩放级别（`key`/`label`/`scales`/`minCellWidth`/`maxCellWidth`）                                                                                      |
| `defaultZoom`      | `string`            | `'week'`       | 初始缩放 key                                                                                                                                          |
| `cellWidth`        | `number`            | `40`           | 单元格宽度 px                                                                                                                                         |
| `taskBarHeight`    | `number`            | `28`           | 任务条高度 px                                                                                                                                         |
| `draggable`        | `boolean`           | `true`         | 任务条拖拽改期                                                                                                                                        |
| `editable`         | `boolean`           | `true`         | 双击行内编辑/键盘编辑                                                                                                                                 |
| `linkable`         | `boolean`           | `true`         | 依赖连线绘制                                                                                                                                          |
| `showWeekends`     | `boolean`           | `true`         | 显示周末列                                                                                                                                            |
| `showToday`        | `boolean`           | `true`         | 显示今日线                                                                                                                                            |
| `toolbarClassName` | `string`            | -              | 工具栏类名                                                                                                                                            |
| `taskBarClassName` | `string`            | -              | 任务条容器类名                                                                                                                                        |
| `editorClassName`  | `string`            | -              | 内联编辑器类名                                                                                                                                        |
| `emptyClassName`   | `string`            | -              | 空状态类名                                                                                                                                            |

通用属性见 `../README.md#5-跨组件共性`；动作写法见 `../04-action-system.md`。

## 插槽

| 插槽                                                  | 作用域参数（`$slot.xxx` / `${task}` 等） | 说明                         |
| ----------------------------------------------------- | ---------------------------------------- | ---------------------------- |
| `taskBar`                                             | `task`                                   | 自定义任务条渲染             |
| `toolbar`                                             | -                                        | 工具栏区域                   |
| `editor`                                              | `task`、`onSave`、`onCancel`             | 内联任务编辑器               |
| `text` / `start` / `end` / `duration` / `predecessor` | `task`                                   | 按列名覆写左侧表格单元格渲染 |
| `empty`                                               | -                                        | 空状态                       |
| `loading`                                             | -                                        | 加载中（value-or-region）    |

## 事件

| 事件                    | payload                                                | 说明                                                      |
| ----------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| `onTaskClick`           | `{ _taskId }`                                          | 任务点击（同时选中该任务）                                |
| `onTaskDoubleClick`     | `{ _taskId }`                                          | 任务双击（打开内联编辑器）                                |
| `onTaskDragEnd`         | `{ _taskId, changes }`（start/end 字符串变更）         | 拖拽改期结束                                              |
| `onTaskEdit`            | `{ _taskId, changes }` 或 `{ _taskId, deleted: true }` | 编辑型变更统一通道：编辑器保存/行内提交/键盘改期/键盘删除 |
| `onLinkClick`           | `{ _linkId }`                                          | 依赖线点击                                                |
| `onLinkDragEnd`         | `{ _sourceId, _targetId, _linkType }`                  | 依赖线拖拽绘制完成                                        |
| `onEmptyCellClick`      | -                                                      | 空白单元格点击                                            |
| `onZoomChange`          | `{ zoom }`（缩放 key）                                 | 缩放级别变化                                              |
| `onScroll`              | `{ scrollLeft, scrollTop }`                            | 滚动事件（高频，需在 handler 内防抖）                     |
| `onMount` / `onUnmount` | -                                                      | 挂载完成 / 卸载前                                         |

## 组件方法（`component:<id>`）

| 方法            | 参数         | 说明                                               |
| --------------- | ------------ | -------------------------------------------------- |
| `zoomIn`        | -            | 时间线放大一级                                     |
| `zoomOut`       | -            | 时间线缩小一级                                     |
| `scrollToToday` | -            | 滚动到今天                                         |
| `scrollToTask`  | `{ taskId }` | 滚动到目标任务（缺 `taskId` 返回 `{ ok: false }`） |
| `undo`          | -            | 撤销最近一次已提交的任务/依赖变更                  |
| `redo`          | -            | 重做最近一次被撤销的变更                           |

`zoomIn` / `zoomOut` / `scrollToToday` / `scrollToTask` 同时是 schema reaction：工具栏
按钮与 `component:` 调用都会同步派发同名 reaction（如需要可在 reaction 里接自定义动作）。

## 进阶

- 拖拽、连线、键盘改期/删除、编辑器保存都走命令式撤销栈，经 Ctrl/Cmd+Z
  （redo 再加 Shift）或工具栏 undo/redo 按钮（栈空时禁用）触发；可交互性受 `draggable` /
  `editable` / `linkable` 三开关控制（缺省全部开启）。
- 关键路径（CPM）按任务+链接自动派生并高亮，无需配置；挂载且今天在时间轴范围内时
  自动居中一次，后续滚动不干预。
- 数据 props（`tasks`/`links`/`resources`/`assignments`）在运行时引用变化时重新灌入
  store（数据源刷新联动），本地未提交编辑以 store 现态为准。
