# ReportDesigner 报表设计器

> DAT-11 · 数据 · 平台 W（M: readonly） · kind data · valueKind record · a11y `application + panels`
> 继承：BaseProps、LayoutProps、A11yProps

## 用途

设计报表/打印模板：画布、组件面板、属性面板、组件树、预览、保存/发布。它是设计时工具，不是运行时报表查看器（运行时用 `DocumentViewer` 或 `Table`）。

## 值模型

```ts
interface Report {
  id?: string;
  name: string;
  page: PageSetup;
  bands: Band[];
  components: ReportComponent[];
  dataSources: DataSourceDef[];
  parameters: ParameterDef[];
  version?: number;
}
```

组件树是权威模型；画布是它的可视化投影。

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性            | 类型                                        | 默认    | 说明             |
| --------------- | ------------------------------------------- | ------- | ---------------- |
| `value`         | `Report`                                    | `*`     | 受控文档。       |
| `defaultValue`  | `Report`                                    | 空报表  | 非受控。         |
| `onChange`      | `(report: Report, reason) => void`          | —       | 文档变化。       |
| `components`    | `Record<string, ReportComponentDef>`        | 内建    | 可用组件注册表。 |
| `selectedId`    | `string`                                    | —       | 当前选中组件。   |
| `onSelect`      | `(id: string \| null) => void`              | —       | 选择。           |
| `preview`       | `boolean`                                   | `false` | 预览模式。       |
| `onPreview`     | `(report: Report) => void`                  | —       | 预览。           |
| `onSave`        | `(report: Report) => void \| Promise<void>` | —       | 保存。           |
| `onPublish`     | `(report: Report) => void \| Promise<void>` | —       | 发布。           |
| `toolbar`       | `ReactNode`                                 | 默认    | 工具栏。         |
| `propertyPanel` | `boolean`                                   | `true`  | 属性面板。       |
| `componentTree` | `boolean`                                   | `true`  | 组件树。         |
| `grid`          | `number \| false`                           | `8`     | 网格。           |
| `snap`          | `boolean`                                   | `true`  | 吸附。           |
| `zoom`          | `number`                                    | `1`     | 缩放。           |
| `readOnly`      | `boolean`                                   | `false` | 只读。           |
| `history`       | `boolean`                                   | `true`  | 撤销/重做。      |

## 事件

`onChange`、`onSelect`、`onPreview`、`onSave`、`onPublish`、`onUndo`、`onRedo`、`onDropComponent`、`onPageChange`。

## 插槽

`toolbar`、`canvas`、`palette`、`propertyPanel`、`componentTree`、`preview`、`statusBar`。

## 状态与变体

`design`、`preview`、`readonly`、`dirty`、`saving`、`error`、`empty`。

## 键盘与可访问性

- 三大面板（组件树、画布、属性）都有明确地标与标题；Tab 顺序合理。
- 组件树是 `tree`，可用方向键；画布中的组件可通过树选中，编辑属性用普通表单。
- 拖拽新增组件必须有“插入到当前位置”的菜单等价操作。
- 画布缩放控件可键盘操作；状态变化播报。
- 属性面板使用 `Form`/`Field` 的标准可访问性。

## 平台适配

- Mobile：`readonly`。查看、缩放、打开属性；编辑在桌面完成。
- 平板可 `adapted`：折叠面板、触摸拖拽。

## 组合与相关控件

- 属性编辑 → `Form`。
- 组件树 → `Tree`。
- 画布 → `ScrollArea` + `Grid`。
- 运行时查看 → `DocumentViewer`。

## 反例与边界

- 不把画布当唯一事实源；组件树与属性面板必须同步。
- 不在移动端强行完整设计。
- 不丢失撤销历史与未保存提示。
