# Gantt 甘特图

> DAT-07 · 数据 · 平台 W（M: readonly） · kind data · valueKind dataset · a11y `grid + task list`
> 继承：BaseProps、DataProps、A11yProps

## 用途

时间轴任务计划：项目排期、施工、维护窗口、生产计划。它显示任务条、依赖、里程碑、资源与进度。

## 值模型

`Task[]`：

```ts
interface Task {
  id: string;
  name: string;
  start: Date;
  end: Date;
  progress?: number;
  dependencies?: string[];
  milestone?: boolean;
  resourceId?: string;
  parentId?: string;
  collapsed?: boolean;
  baseline?: { start: Date; end: Date };
  status?: string;
  raw?: unknown;
}
```

## 属性

### 继承

- `DataProps`：`dataSource`、`loading`、`error`、`permissions`、`export`。

### 专有

| 属性                    | 类型                                                          | 默认          | 说明           |
| ----------------------- | ------------------------------------------------------------- | ------------- | -------------- |
| `tasks`                 | `Task[]`                                                      | `*`           | 任务。         |
| `viewMode`              | `'hour' \| 'day' \| 'week' \| 'month' \| 'quarter' \| 'year'` | `'day'`       | 时间粒度。     |
| `startDate` / `endDate` | `Date`                                                        | 数据范围      | 可视范围。     |
| `columns`               | `Column<Task>[]`                                              | 默认列        | 左侧任务表列。 |
| `taskRender`            | `(task) => ReactNode`                                         | 名称          | 任务条内容。   |
| `onTaskClick`           | `(task) => void`                                              | —             | 点击。         |
| `onTaskDrop`            | `(task, start, end) => void`                                  | —             | 拖动改期。     |
| `onTaskResize`          | `(task, start, end) => void`                                  | —             | 调整时长。     |
| `onProgressChange`      | `(task, progress) => void`                                    | —             | 进度调整。     |
| `dependencies`          | `boolean`                                                     | `true`        | 显示依赖。     |
| `onDependencyCreate`    | `(from, to) => void`                                          | —             | 新建依赖。     |
| `criticalPath`          | `boolean`                                                     | `false`       | 关键路径。     |
| `milestones`            | `boolean`                                                     | `true`        | 里程碑。       |
| `resources`             | `Resource[]`                                                  | `[]`          | 资源行。       |
| `rowHeight`             | `number`                                                      | `36`          | 行高。         |
| `barHeight`             | `number`                                                      | `20`          | 任务条高。     |
| `zoom`                  | `number`                                                      | `1`           | 缩放。         |
| `todayMarker`           | `boolean`                                                     | `true`        | 今日线。       |
| `baseline`              | `boolean`                                                     | `false`       | 基线对比。     |
| `scrollToTask`          | `string`                                                      | —             | 滚动到任务。   |
| `readOnly`              | `boolean`                                                     | 移动端 `true` | 只读。         |

## 事件

`onTaskClick`、`onTaskDrop`、`onTaskResize`、`onProgressChange`、`onDependencyCreate`、`onViewModeChange`、`onScroll`。

## 插槽

`toolbar`、`taskBar`、`taskListCell`、`milestone`、`dependencyTooltip`、`empty`、`loading`。

## 状态与变体

`editable`、`readonly`、`virtual`、`criticalPath`、`baseline`、`resource`、`loading`、`empty`。

## 键盘与可访问性

- 左侧任务表是 `grid` 或 `table`；任务条是按钮，有名称、起止时间、进度、依赖的可访问名。
- 方向键在任务间移动，Enter 打开详情，Space 拾起后方向键改期、Enter 放下、Esc 取消。
- 时间轴刻度有文本标签；缩放后仍有可读范围。
- 必须有任务列表/表格等价视图；拖拽有键盘等价与播报。

## 平台适配

- Mobile：`readonly` 优先；可缩放、滚动、点开详情。编辑在桌面完成。
- 触控拖拽需长按拾起、边缘自动滚动。
- 横屏更佳；声明支持等级。

## 组合与相关控件

- 看板 → `Kanban`。
- 日历 → `CalendarView`。
- 任务明细 → `Table`。
- 流程 → `FlowDesigner`（不同语义）。

## 反例与边界

- 不用甘特图做普通表格。
- 不让拖拽成为唯一编辑方式。
- 不在移动端强行提供完整编辑。
- 依赖环必须阻止并提示。
