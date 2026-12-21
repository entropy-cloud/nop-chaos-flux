# 控件体系 · 属性约定

> 性质：试验参考。定义属性如何分层、命名、继承与文档化。
> 值协议、校验、表单、选项、数据、浮层、权限、手势、可访问性见 `01-foundations.md`。

## 1. 继承图

```
BaseProps
├── FieldProps
│   └── InputProps
├── ActionProps
├── LayoutProps
├── PermissionProps
├── PlatformProps
└── A11yProps

OptionProps      （可与 FieldProps 组合）
DataProps        （可与 LayoutProps 组合）
CollectionProps  （可与 LayoutProps 组合）
PopupProps       （见 01-foundations.md）
MediaProps
ChartProps
```

规则：

- 控件文档必须声明 `inherits: [BaseProps, FieldProps, InputProps]` 这样的列表。
- 继承是多组合，不是单链；`Select` 同时继承 `FieldProps`、`InputProps`、`OptionProps`、`PopupProps`。
- 子层可以收窄父层类型（协变），不能放宽。
- 同名属性只允许在一层定义；子层不得重复定义只为了改默认值——默认值写在控件 `defaults` 里。

## 2. 通用规则

### 2.1 受控与非受控

| 形态       | 属性                    | 规则                                     |
| ---------- | ----------------------- | ---------------------------------------- |
| 受控       | `value` + `onChange`    | 值完全由外部决定；控件不私存。           |
| 非受控     | `defaultValue`          | 仅初始化；后续由控件内部状态维护。       |
| 浮层受控   | `open` + `onOpenChange` | 同上。                                   |
| 浮层非受控 | `defaultOpen`           | 同上。                                   |
| 数据受控   | `dataSource`            | 数据永远由外部提供；控件只维护视图状态。 |

- 同时传 `value` 与 `defaultValue` 时 `value` 优先，并在开发模式警告。
- 受控控件不得在内部“偷偷”更新值；必须等待外部回传。
- 切换受控/非受控是错误，开发模式警告。

### 2.2 `undefined`、`null` 与空集合

| 值          | 含义                | 例子                   |
| ----------- | ------------------- | ---------------------- |
| `undefined` | 属性未提供 / 不适用 | 可选属性               |
| `null`      | 有意的“无值”        | 数字输入清空、实体未选 |
| `''`        | 空字符串值          | 文本输入清空           |
| `[]`        | 空集合值            | 多选、上传、标签       |
| `{}`        | 空记录              | 子表单初始化           |

控件必须声明自己的 `emptyValue`；不得在不同 mode 下混用。

### 2.3 联合类型与判别

- 用判别联合，不用“多个可选布尔”：
  ```ts
  // 好
  type Selection = { type: 'single'; value?: T } | { type: 'multiple'; value: T[] };
  // 坏
  interface Bad {
    single?: boolean;
    multiple?: boolean;
    value?: T | T[];
  }
  ```
- 判别键固定用 `type` 或 `mode`；同一控件内只用一种。
- `valueKind` 必须能由 schema 静态推出；推导函数写在控件文档中。

### 2.4 插槽与 render prop

| 方式        | 何时用                                | 例子                          |
| ----------- | ------------------------------------- | ----------------------------- |
| `slots.xxx` | schema 可序列化、低代码配置、默认推荐 | `slots.header`、`slots.empty` |
| `renderXxx` | React 集成的函数式场景                | `renderItem`、`renderOption`  |
| `xxxRender` | 已废弃写法，不再新增                  | —                             |

同一插槽只提供一种方式；同时提供时 `slots` 优先并警告。

### 2.5 样式属性

- `className` / `style` 是逃生舱，所有控件都支持。
- 布局间距、颜色、圆角、字号优先用 token 与 `variant`/`tone`/`size`，不得用 `style` 绕过主题。
- `xxxClassName` / `xxxStyle` 只能用于文档声明的内部区域，不得成为隐藏 API。

### 2.6 多态与 ref

- `as` 只允许在语义合理的控件上（`Text`、`Container`、`Link`、`Button`）；表单控件不允许改变语义元素。
- 所有控件 `forwardRef` 到最外层可聚焦元素或根节点。
- `key` 由调用方负责；控件内部列表必须用业务 key，不用下标。

### 2.7 响应式

```ts
type Responsive<T> = T | { base?: T; sm?: T; md?: T; lg?: T; xl?: T; '2xl'?: T };
```

断点：`sm 640`、`md 768`、`lg 1024`、`xl 1280`、`2xl 1536`（移动优先）。

- 只有布局属性默认支持 `Responsive`：`direction`、`gap`、`columns`、`span`、`padding`、`width`。
- 行为属性（`multiple`、`mode`、`value`）不得响应式，避免同一控件在不同宽度下语义变化。
- 平台适配用 `adapt`，不用媒体查询堆叠。

## 3. BaseProps

所有控件继承。

| 属性         | 类型                          | 默认     | 说明                                                         |
| ------------ | ----------------------------- | -------- | ------------------------------------------------------------ |
| `id`         | `string`                      | 自动生成 | DOM id；表单错误关联依赖它。                                 |
| `name`       | `string`                      | —        | 表单字段名；同时作为 `FormStore` 的默认路径。                |
| `className`  | `string`                      | —        | 根元素类名。                                                 |
| `style`      | `CSSProperties`               | —        | 根元素内联样式，仅作逃生舱。                                 |
| `hidden`     | `boolean`                     | `false`  | 不渲染；与 `visibleOn` 同时存在时任一为隐藏即隐藏。          |
| `visibleOn`  | `string \| boolean`           | —        | 表达式；在表单/页面作用域求值。                              |
| `disabledOn` | `string \| boolean`           | —        | 表达式；运行时禁用。                                         |
| `testId`     | `string`                      | —        | 稳定测试标识，透传为 `data-testid`。                         |
| `as`         | `ElementType`                 | 控件默认 | 多态元素；仅限允许的控件。                                   |
| `ref`        | `Ref`                         | —        | 根节点或主控件引用。                                         |
| `permission` | `PermissionDecision`          | 宿主注入 | 展示态；见 `PermissionProps`。页面 schema 不声明权限（R1）。 |
| `platform`   | `'auto' \| 'web' \| 'mobile'` | `auto`   | 强制平台分支，仅测试/嵌入式场景使用。                        |
| `adapt`      | `Record<string, unknown>`     | —        | 平台适配覆盖；键由控件文档声明。                             |
| `dir`        | `'ltr' \| 'rtl' \| 'auto'`    | `auto`   | 文本方向。                                                   |
| `lang`       | `string`                      | 平台     | BCP 47 语言标签。                                            |

## 4. FieldProps

继承 `BaseProps`；所有表单控件继承。

| 属性              | 类型                                         | 默认         | 说明                                                       |
| ----------------- | -------------------------------------------- | ------------ | ---------------------------------------------------------- |
| `label`           | `ReactNode`                                  | —            | 字段标签；不要与控件内部标题重复。                         |
| `labelPosition`   | `'top' \| 'start' \| 'end' \| 'hidden'`      | `'top'`      | 标签位置；`hidden` 仍保留可访问名。                        |
| `labelWidth`      | `number \| string`                           | —            | 仅 `start`/`end` 有效。                                    |
| `description`     | `ReactNode`                                  | —            | 字段说明，显示在标签下或控件下。                           |
| `hint`            | `ReactNode`                                  | —            | 短提示；与 `description` 不同时显示时，`hint` 更靠近控件。 |
| `placeholder`     | `string`                                     | —            | 占位；不得替代标签。                                       |
| `required`        | `boolean`                                    | `false`      | 必填标记与校验；`requiredMessage` 可覆盖文案。             |
| `requiredMessage` | `string`                                     | i18n 默认    | 必填错误文案。                                             |
| `defaultValue`    | `unknown`                                    | `emptyValue` | 非受控初始值。                                             |
| `value`           | `unknown`                                    | —            | 受控值。                                                   |
| `valuePath`       | `string`                                     | `name`       | 表单中的值路径；支持 `a.b[0].c`。                          |
| `rules`           | `Rule[]`                                     | `[]`         | 校验规则，见 `01-foundations.md`。                         |
| `validateOn`      | `'change' \| 'blur' \| 'submit' \| 'manual'` | `'submit'`   | 默认校验时机。                                             |
| `error`           | `string \| FieldError`                       | —            | 外部错误；服务端错误优先显示。                             |
| `showError`       | `boolean`                                    | `true`       | 是否渲染错误。                                             |
| `prefix`          | `ReactNode`                                  | —            | 控件前置内容。                                             |
| `suffix`          | `ReactNode`                                  | —            | 控件后置内容。                                             |
| `clearable`       | `boolean`                                    | `false`      | 允许清空；清空后值为 `emptyValue`。                        |
| `loading`         | `boolean`                                    | `false`      | 控件级加载；禁用交互但保留值。                             |
| `readOnly`        | `boolean`                                    | `false`      | 只读；值可聚焦、可复制，不可修改。                         |
| `disabled`        | `boolean`                                    | `false`      | 禁用；不可聚焦（除非 `focusableWhenDisabled`）。           |
| `status`          | `Status`                                     | `'idle'`     | 语义状态，见 §16。                                         |

## 5. InputProps

继承 `FieldProps`；可编辑控件继承。

| 属性           | 类型                                                                                  | 默认              | 说明                                         |
| -------------- | ------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------- |
| `maxLength`    | `number`                                                                              | —                 | 最大字符数；按 Unicode 字符计数。            |
| `minLength`    | `number`                                                                              | —                 | 最小字符数。                                 |
| `pattern`      | `string \| RegExp`                                                                    | —                 | 输入模式；不通过时阻止提交并提示。           |
| `inputMode`    | `'text' \| 'numeric' \| 'decimal' \| 'email' \| 'tel' \| 'url' \| 'search' \| 'none'` | 控件决定          | 软键盘类型；移动端必填。                     |
| `enterKeyHint` | `'enter' \| 'done' \| 'go' \| 'next' \| 'previous' \| 'search' \| 'send'`             | —                 | 回车键语义。                                 |
| `autoComplete` | `string`                                                                              | `'off'`（敏感值） | HTML autocomplete token；敏感字段默认关闭。  |
| `autoFocus`    | `boolean`                                                                             | `false`           | 自动聚焦；同一页面只允许一个。               |
| `spellCheck`   | `boolean`                                                                             | `false`           | 拼写检查。                                   |
| `trim`         | `boolean`                                                                             | 控件决定          | 失焦时去首尾空白；密码/签名等不得 trim。     |
| `transform`    | `(raw: string) => string`                                                             | —                 | 输入时变换（掩码、大小写）；不得改变语义值。 |
| `showCount`    | `boolean`                                                                             | `false`           | 显示字符计数；需配合 `maxLength`。           |
| `addonBefore`  | `ReactNode`                                                                           | —                 | 输入框外前置（货币、协议）。                 |
| `addonAfter`   | `ReactNode`                                                                           | —                 | 输入框外后置（单位、后缀）。                 |
| `allowClear`   | `boolean`                                                                             | 同 `clearable`    | 兼容别名，不新增使用。                       |
| `onFocus`      | `(e: FocusEvent) => void`                                                             | —                 | 聚焦事件。                                   |
| `onBlur`       | `(e: FocusEvent) => void`                                                             | —                 | 失焦事件。                                   |
| `onKeyDown`    | `(e: KeyboardEvent) => void`                                                          | —                 | 键盘事件；不得吞掉可访问性按键。             |
| `onPaste`      | `(e: ClipboardEvent) => void`                                                         | —                 | 粘贴；敏感控件可阻止。                       |

## 6. OptionProps

可与 `FieldProps` 组合；所有选项型控件继承。

| 属性             | 类型                                                 | 默认           | 说明                                      |
| ---------------- | ---------------------------------------------------- | -------------- | ----------------------------------------- |
| `options`        | `Option<T>[]`                                        | `[]`           | 静态选项；与 `optionsSource` 二选一。     |
| `optionsSource`  | `OptionsSource<T>`                                   | —              | 统一选项源，见 `01-foundations.md`。      |
| `fieldNames`     | `{ label, value, children, disabled, group }`        | 标准名         | 原始数据字段映射。                        |
| `multiple`       | `boolean`                                            | `false`        | 多值；值模型切换为 `T[]`。                |
| `maxTagCount`    | `number \| 'responsive'`                             | —              | 多选标签最多显示数。                      |
| `allowCreate`    | `boolean`                                            | `false`        | 允许创建不存在选项；必须提供 `onCreate`。 |
| `onCreate`       | `(input: string) => Option<T> \| Promise<Option<T>>` | —              | 创建选项。                                |
| `searchable`     | `boolean`                                            | 控件决定       | 可搜索；异步时触发 `onSearch`。           |
| `filterOption`   | `(input: string, option: Option<T>) => boolean`      | 默认包含匹配   | 本地过滤。                                |
| `onSearch`       | `(keyword: string) => void`                          | —              | 远程搜索；配合 `searchDebounce`。         |
| `searchDebounce` | `number`                                             | `300`          | 搜索防抖，毫秒。                          |
| `emptyText`      | `ReactNode`                                          | i18n           | 空选项文案。                              |
| `loading`        | `boolean`                                            | —              | 选项加载中。                              |
| `listHeight`     | `number`                                             | 控件决定       | 下拉列表高度。                            |
| `virtual`        | `boolean`                                            | 大列表自动开启 | 虚拟滚动。                                |

## 7. DataProps

可与 `LayoutProps` 组合；所有数据型控件继承。

| 属性               | 类型                          | 默认                 | 说明                                 |
| ------------------ | ----------------------------- | -------------------- | ------------------------------------ |
| `dataSource`       | `DataSource<T>`               | —                    | 统一数据源，见 `01-foundations.md`。 |
| `columns`          | `Column<T>[]`                 | —                    | 列定义；表格、透视、树表共享。       |
| `rowKey`           | `keyof T \| (row: T) => Key`  | 必填                 | 行标识；不默认下标。                 |
| `pagination`       | `false \| PaginationConfig`   | `false`              | 分页；服务端模式必须配合查询。       |
| `selection`        | `false \| SelectionConfig<T>` | `false`              | 行选择；跨页保留。                   |
| `sorters`          | `Sorter[]`                    | `[]`                 | 排序状态。                           |
| `filters`          | `Record<string, unknown>`     | `{}`                 | 过滤状态。                           |
| `virtual`          | `boolean`                     | 大列表自动开启       | 虚拟滚动。                           |
| `loading`          | `boolean`                     | `dataSource.loading` | 加载态。                             |
| `error`            | `Error`                       | `dataSource.error`   | 错误态；不清空旧数据。               |
| `emptyText`        | `ReactNode`                   | i18n                 | 空态。                               |
| `rowClassName`     | `string \| (row) => string`   | —                    | 行样式。                             |
| `onRowClick`       | `(row, index, event) => void` | —                    | 行点击；不是值变化。                 |
| `onRowDoubleClick` | 同上                          | —                    | 行双击。                             |
| `permissions`      | `GridPermissions`             | —                    | 行/列/单元格权限。                   |
| `toolbar`          | `ReactNode`                   | —                    | 表格工具区。                         |
| `title`            | `ReactNode`                   | —                    | 表格标题。                           |
| `footer`           | `ReactNode`                   | —                    | 汇总/页脚。                          |

## 8. CollectionProps

用于 `List`、`Timeline`、`Carousel`、`Menu`、`Steps` 等条目型控件。

| 属性           | 类型                                    | 默认                               | 说明           |
| -------------- | --------------------------------------- | ---------------------------------- | -------------- |
| `items`        | `T[]`                                   | `[]`                               | 条目数据。     |
| `getKey`       | `(item: T, index: number) => Key`       | `item.id ?? index`（开发模式警告） | 稳定 key。     |
| `renderItem`   | `(item: T, index: number) => ReactNode` | —                                  | 条目录渲染。   |
| `empty`        | `ReactNode`                             | i18n                               | 空态。         |
| `header`       | `ReactNode`                             | —                                  | 头部。         |
| `footer`       | `ReactNode`                             | —                                  | 尾部。         |
| `virtual`      | `boolean`                               | 大列表自动开启                     | 虚拟滚动。     |
| `itemHeight`   | `number \| ((index) => number)`         | 控件决定                           | 虚拟滚动行高。 |
| `hasMore`      | `boolean`                               | `false`                            | 是否还有更多。 |
| `onLoadMore`   | `() => void`                            | —                                  | 触底加载。     |
| `loadMoreText` | `ReactNode`                             | i18n                               | 加载更多文案。 |

## 9. ActionProps

用于 `Button`、`Link`、`Toolbar`、菜单项。

| 属性           | 类型                              | 默认       | 说明                                                         |
| -------------- | --------------------------------- | ---------- | ------------------------------------------------------------ |
| `onClick`      | `(e) => void \| Promise<void>`    | —          | 点击；异步时自动进入 loading。                               |
| `action`       | `string \| ActionConfig`          | —          | 渲染器动作表达式；与 `onClick` 二选一。                      |
| `href`         | `string`                          | —          | 链接地址；`Link` 必填其一。                                  |
| `target`       | `string`                          | —          | 链接目标。                                                   |
| `confirm`      | `string \| ConfirmConfig`         | —          | 执行前确认；危险动作推荐。                                   |
| `loading`      | `boolean`                         | `false`    | 加载中；阻止重复点击。                                       |
| `icon`         | `ReactNode`                       | —          | 图标。                                                       |
| `iconPosition` | `'start' \| 'end'`                | `'start'`  | 图标位置。                                                   |
| `tooltip`      | `ReactNode`                       | —          | 悬停提示；不是可访问名的替代。                               |
| `type`         | `'button' \| 'submit' \| 'reset'` | `'button'` | 表单语义。                                                   |
| `danger`       | `boolean`                         | `false`    | 危险动作的语义快捷方式；等价 `tone = 'danger'`，不新增控件。 |

## 10. LayoutProps

用于布局容器。

| 属性         | 类型                                                                | 默认        | 说明                     |
| ------------ | ------------------------------------------------------------------- | ----------- | ------------------------ |
| `direction`  | `'row' \| 'column' \| 'row-reverse' \| 'column-reverse'`            | `'row'`     | 主轴方向。               |
| `gap`        | `number \| string \| Responsive`                                    | `0`         | 间距；走 spacing token。 |
| `align`      | `'start' \| 'center' \| 'end' \| 'stretch' \| 'baseline'`           | `'stretch'` | 交叉轴对齐。             |
| `justify`    | `'start' \| 'center' \| 'end' \| 'between' \| 'around' \| 'evenly'` | `'start'`   | 主轴对齐。               |
| `wrap`       | `boolean`                                                           | `false`     | 是否换行。               |
| `padding`    | `number \| string \| Responsive`                                    | 控件决定    | 内边距。                 |
| `margin`     | `number \| string \| Responsive`                                    | `0`         | 外边距。                 |
| `span`       | `number \| Responsive`                                              | —           | 栅格跨度。               |
| `offset`     | `number \| Responsive`                                              | `0`         | 栅格偏移。               |
| `order`      | `number \| Responsive`                                              | `0`         | 排序。                   |
| `columns`    | `number \| Responsive`                                              | `12`        | 栅格列数。               |
| `maxWidth`   | `number \| string`                                                  | —           | 最大宽度。               |
| `minWidth`   | `number \| string`                                                  | —           | 最小宽度。               |
| `height`     | `number \| string`                                                  | —           | 高度。                   |
| `fullHeight` | `boolean`                                                           | `false`     | 撑满可用高度。           |

## 11. MediaProps

用于 `MediaPlayer`、`Image`、`MediaCapture`、`DocumentViewer`。

| 属性          | 类型                                                       | 默认        | 说明                                    |
| ------------- | ---------------------------------------------------------- | ----------- | --------------------------------------- |
| `src`         | `string \| MediaSource`                                    | —           | 媒体地址。                              |
| `poster`      | `string`                                                   | —           | 视频封面。                              |
| `controls`    | `boolean`                                                  | `true`      | 原生/自定义控制条。                     |
| `autoPlay`    | `boolean`                                                  | `false`     | 自动播放；无 `muted` 时浏览器可能拒绝。 |
| `muted`       | `boolean`                                                  | `false`     | 静音。                                  |
| `loop`        | `boolean`                                                  | `false`     | 循环。                                  |
| `playsInline` | `boolean`                                                  | `true`      | 移动端内联播放。                        |
| `captions`    | `CaptionTrack[]`                                           | `[]`        | 字幕轨。                                |
| `transcript`  | `ReactNode`                                                | —           | 文字稿。                                |
| `objectFit`   | `'contain' \| 'cover' \| 'fill' \| 'none' \| 'scale-down'` | `'contain'` | 填充方式。                              |
| `onEnded`     | `() => void`                                               | —           | 播放结束。                              |
| `onError`     | `(e) => void`                                              | —           | 媒体错误。                              |

## 12. ChartProps

`Chart` 的声明式契约；图表类型不是值模型的联合。

```ts
interface ChartProps<T> {
  data: T[];
  encoding: {
    x?: Encoding;
    y?: Encoding | Encoding[];
    series?: Encoding;
    color?: Encoding;
    size?: Encoding;
    shape?: Encoding;
    angle?: Encoding;
    radius?: Encoding;
    text?: Encoding;
  };
  mark:
    | 'line'
    | 'bar'
    | 'area'
    | 'point'
    | 'arc'
    | 'rect'
    | 'rule'
    | 'text'
    | 'boxplot'
    | 'candlestick';
  preset?: string;
  transform?: Transform[];
  scale?: Record<string, ScaleConfig>;
  axes?: AxisConfig;
  legend?: LegendConfig;
  tooltip?: TooltipConfig;
  tableView?: boolean;
  ariaLabel?: string;
}

interface Encoding {
  field: string;
  type?: 'nominal' | 'ordinal' | 'quantitative' | 'temporal';
  format?: string;
  title?: string;
  aggregate?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct';
}
```

规则：

- `data` 永远是 `T[]`；层级数据用 `path`/`parent` 字段，图数据用 `source`/`target` 字段。
- `preset` 只填默认的 `mark`/`encoding`/`scale`，不是新控件。
- 每种图必须有数据表回退（`tableView`）与 `ariaLabel`。
- 大数据降采样；时间轴按时区显式展示。
- 图表不承担编辑；编辑用 `Spreadsheet` 或 `Table.editMode`。

## 13. PlatformProps

| 属性            | 类型                                                    | 默认       | 说明                             |
| --------------- | ------------------------------------------------------- | ---------- | -------------------------------- |
| `platforms`     | `('web' \| 'mobile')[]`                                 | 控件元数据 | 支持平台；运行时只读。           |
| `support`       | `Record<Platform, SupportLevel>`                        | 控件元数据 | 支持等级；运行时只读。           |
| `adapt`         | `Record<string, unknown>`                               | —          | 平台适配覆盖；键由控件文档声明。 |
| `touchFallback` | `'longPress' \| 'alwaysVisible' \| 'tap'`               | 控件决定   | 悬停信息的触摸等价物。           |
| `avoidKeyboard` | `'none' \| 'resize' \| 'scroll' \| 'padding'`           | `'scroll'` | 软键盘避让方式。                 |
| `safeArea`      | `boolean \| ('top' \| 'right' \| 'bottom' \| 'left')[]` | 控件决定   | 是否消费安全区。                 |
| `orientation`   | `'portrait' \| 'landscape' \| 'auto'`                   | `'auto'`   | 方向适配。                       |
| `responsive`    | `Responsive<LayoutProps>`                               | —          | 布局属性断点覆盖。               |

## 14. PermissionProps

| 属性         | 类型                     | 默认     | 说明                                                           |
| ------------ | ------------------------ | -------- | -------------------------------------------------------------- |
| `permission` | `PermissionDecision`     | 宿主注入 | 展示态（宿主编译前预计算）；页面 schema 不声明权限词汇（R1）。 |
| `redaction`  | `RedactionPolicy`        | —        | 脱敏策略；敏感值控件必填；掩码是展示策略，不是安全边界。       |
| `audit`      | `boolean \| AuditConfig` | `false`  | 是否记录揭示/复制/导出/打印；权威日志在服务端。                |
| `policy`     | `string`                 | —        | 安全策略名（`pan`、`pin`、`kyc`、`pii`）；实现由宿主注入。     |

规则：权限 enforcement 在服务端，裁剪在 schema 进入运行时前完成（平台层/扩展 `pageTransformers`）；渲染器只消费宿主注入的展示态——不可见不渲染，不可编辑为只读；导出与打印复用同一策略。

## 15. A11yProps

所有控件都支持，且每份控件文档必须声明实际行为。

| 属性                    | 类型                               | 默认     | 说明                             |
| ----------------------- | ---------------------------------- | -------- | -------------------------------- |
| `ariaLabel`             | `string`                           | —        | 无可见标签时的可访问名。         |
| `ariaLabelledBy`        | `string`                           | —        | 可访问名来源 id。                |
| `ariaDescribedBy`       | `string`                           | —        | 描述来源 id。                    |
| `ariaLive`              | `'off' \| 'polite' \| 'assertive'` | `'off'`  | 动态内容播报。                   |
| `role`                  | `string`                           | 控件默认 | 覆盖 role 仅限有理由时。         |
| `tabIndex`              | `number`                           | 控件默认 | 焦点顺序。                       |
| `focusableWhenDisabled` | `boolean`                          | `false`  | 禁用但仍可聚焦（用于读屏发现）。 |
| `keyboard`              | `KeyboardConfig`                   | 控件默认 | 键盘映射覆盖；不能移除必备键。   |

## 16. 词汇表

### 16.1 Status

| 值         | 含义         |
| ---------- | ------------ |
| `idle`     | 正常、无状态 |
| `loading`  | 加载中       |
| `success`  | 成功         |
| `warning`  | 警告         |
| `error`    | 错误         |
| `disabled` | 禁用         |
| `readonly` | 只读         |

### 16.2 Tone

`neutral`、`primary`、`info`、`success`、`warning`、`danger`、`critical`。

语义色必须同时有图标或文本；不得只靠颜色。

### 16.3 Size / Shape / Density

- `size`: `xs | sm | md | lg | xl`
- `shape`: `default | square | round | circle | icon`
- `density`: `compact | default | comfortable`

### 16.4 Variant

`variant` 是控件局部词汇，但同名必须同义。允许的标准名：

| 名称        | 含义             |
| ----------- | ---------------- |
| `default`   | 控件默认外观     |
| `outline`   | 描边             |
| `ghost`     | 无背景、悬停显现 |
| `text`      | 纯文本           |
| `link`      | 链接样式         |
| `solid`     | 实心             |
| `soft`      | 低饱和底色       |
| `segmented` | 分段             |
| `card`      | 卡片式选项       |
| `chips`     | 标签式选项       |
| `wheel`     | 移动端滚轮呈现   |

新增 `variant` 必须在控件文档登记；不得在不同控件中赋予不同含义。

## 17. 事件与插槽命名

### 17.1 事件

| 名称                 | 何时用                              | 载荷                        |
| -------------------- | ----------------------------------- | --------------------------- |
| `onChange`           | 值变化（唯一入口）                  | `(value, ChangeContext)`    |
| `onInput`            | 原始输入，不改变最终值              | `(raw: string, event)`      |
| `onAction`           | 命令/菜单项执行                     | `(action: string, context)` |
| `onNavigate`         | 路由跳转                            | `(target: string, context)` |
| `onOpenChange`       | 浮层开关                            | `(open, reason)`            |
| `onLoad` / `onError` | 数据/媒体生命周期                   | `(payload)`                 |
| `onSearch`           | 搜索关键词变化                      | `(keyword)`                 |
| `onScroll`           | 滚动                                | `(event)`                   |
| `onReachEnd`         | 触底                                | `()`                        |
| `onRefresh`          | 下拉刷新                            | `()`                        |
| `onDismiss`          | Toast/标签关闭                      | `(id, reason)`              |
| `onSelect`           | 仅用于不改变值的选中（如 Tab 激活） | `(key)`                     |

### 17.2 插槽

标准插槽名：`header`、`footer`、`prefix`、`suffix`、`empty`、`loading`、`error`、`actions`、`item`、`option`、`label`、`description`、`icon`、`toolbar`、`summary`。

- `slots` 是 schema 序列化的规范方式；`renderXxx` 是 React 便捷方式。
- 插槽内容可以是字符串、渲染器节点或 React 节点（由宿主决定）。
- 插槽不改变控件的值协议；需要值的插槽用作用域参数传入。

## 18. 类型约定

- 泛型：`ControlProps<T, V>`；`T` 是条目类型，`V` 是值类型。
- 条件值类型：`type ValueOf<P> = P extends { multiple: true } ? T[] : T`。
- 可选属性用 `?`；不要用 `| undefined` 再写一遍。
- 数组属性默认 `[]`，不使用 `undefined` 表示空。
- 边界输入用 `unknown`，进入控件后立即 `parse`/`normalize`。
- 不用 `any`；确需逃生舱用 `unknown` + 类型守卫。
- 组件类型用 `ComponentType<P>`；render prop 用 `(arg: A) => ReactNode`。
- `Ref` 用 `React.Ref<HTMLElement>`；不要自造 ref 对象。

## 19. 禁止模式

| 禁止                                  | 原因           | 正确做法                  |
| ------------------------------------- | -------------- | ------------------------- |
| `onSelect` / `onPick` 表示值变化      | 事件词汇分叉   | `onChange`                |
| `isDisabled`、`isLoading`             | 布尔前缀不一致 | `disabled`、`loading`     |
| 同时提供 `enableX` 与 `disableX`      | 两个事实源     | 一个 `x` 布尔或 `variant` |
| `value` 与 `checked` 并存             | 两个值协议     | 只保留 `value`            |
| `rowKey` 默认下标                     | 选择错行       | 必填稳定 key              |
| 返回 `undefined` 表示空数组           | 类型不稳定     | `[]`                      |
| 用 `style` 覆盖主题间距/颜色          | 破坏主题       | token 或 `variant`        |
| 同一个 `variant` 名在不同控件含义不同 | 词汇失控       | 登记标准词汇              |
| 平台分叉成两个控件                    | 长期分叉       | `adapt` / `support`       |
| 视觉变体新增控件                      | 清单膨胀       | `variant`                 |
| 在控件内部存表单值                    | 双事实源       | `FieldContext`            |
| 隐式 `Number(decimal)`                | 精度丢失       | `Decimal`                 |
| 在日志/错误中带敏感值                 | 合规风险       | `SecurityPolicy.redact`   |
| 用媒体查询改变行为属性                | 语义漂移       | 只对布局属性响应式        |

## 20. 控件文档模板与检查清单

每份控件文档必须包含：

1. 元数据行：`ID · 主分类 · 平台/支持 · kind · valueKind · a11y pattern · 继承`。
2. 用途：一句话职责 + “它不是什么”。
3. 值模型：类型、`emptyValue`、`normalize`、`serialize`、mode 如何影响值。
4. 属性：继承层 + 专有属性表。
5. 事件：只列专有事件，通用事件引用 §17。
6. 插槽：标准 + 专有。
7. 状态与变体：`status`、`variant`、`tone`、`size`、`shape` 的实际取值。
8. 键盘与可访问性：role、按键、焦点、播报、等价视图。
9. 平台适配：`support` 等级、`adapt` 键、触控/键盘/读屏差异。
10. 组合与相关控件：preset、pattern、替代控件。
11. 反例与边界：常见误用、性能上限、已知限制。

属性表格式：

```markdown
| 属性       | 类型     | 默认 | 说明                         |
| ---------- | -------- | ---- | ---------------------------- |
| `maxCount` | `number` | `1`  | 最多文件数；单文件也是数组。 |
```

规则：类型用 TS；默认值写精确值；必填属性在说明前加 `*`；不要在控件文档重复继承属性。

## 21. 重命名与废弃

- 不保留永久别名；一个主名字。
- 重命名走 codemod；保留一个发布周期的 `@deprecated` 与运行时警告，然后删除。
- 规范文档只写当前名字，不写“曾经叫 X”。
- 历史记录写 `docs/logs/` 或 `docs/analysis/`。
