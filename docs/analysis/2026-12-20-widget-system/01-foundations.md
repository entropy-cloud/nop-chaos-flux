# 控件体系 · 基础契约

> 性质：试验参考。定义所有控件共享的协议；单个控件文档只写增量。
> 配套：控件清单见 `00-catalog.md`，属性继承与命名见 `02-property-conventions.md`，组合模式见 `03-patterns.md`。

## 0. 这份文档定义什么

一个控件由五部分组成：

1. **元数据**：它是谁、属于哪个主分类、值模型是什么、在哪些平台可用。
2. **值协议**：它接收什么、返回什么、空值是什么、如何规范化与序列化。
3. **交互协议**：用户如何改变值、事件如何上报、校验何时发生。
4. **呈现协议**：属性、插槽、状态、变体、平台适配。
5. **可访问性协议**：role、键盘、焦点、播报、降级视图。

所有控件必须实现这五部分；没有例外。

## 1. 元数据

```ts
type Platform = 'web' | 'mobile';
type SupportLevel = 'full' | 'adapted' | 'readonly' | 'unsupported';
type ControlKind =
  | 'primitive'
  | 'input'
  | 'display'
  | 'layout'
  | 'data'
  | 'feedback'
  | 'composite'
  | 'adapter'
  | 'service';
type ValueKind =
  | 'none'
  | 'scalar'
  | 'array'
  | 'range'
  | 'record'
  | 'dataset'
  | 'tree'
  | 'entity'
  | 'file'
  | 'stream';
type DomainTag = 'admin' | 'erp' | 'banking' | 'telecom' | 'ai' | 'mobile';

interface ControlMeta {
  id: string; // 如 INP-03
  name: string; // 英文控件名，唯一
  title: string; // 本地化标题
  category: string; // 唯一主分类
  kind: ControlKind;
  valueKind: ValueKind;
  platforms: Platform[];
  support: Record<Platform, SupportLevel>;
  domainTags?: DomainTag[];
  a11yPattern?: string; // 如 combobox、grid、treeview、dialog
  inherits: string[]; // 如 ['FieldProps', 'InputProps', 'PopupProps']
}
```

规则：

- `category` 只有一个；跨领域信息用 `domainTags`，不允许同一控件出现在两个目录。
- `support` 必须显式声明；重型数据控件在移动端默认 `adapted` 或 `readonly`。
- `kind` 决定它能否持有表单值：`input`、`composite` 可以；`display`、`layout`、`feedback` 默认不能，除非实现 `ValueContract`。
- `service` 不渲染主体（如 `Toast` 的宿主 API），但必须有声明式模型。

## 2. 值协议

```ts
interface ValueContract<T> {
  valueKind: ValueKind;
  emptyValue: T;
  normalize(raw: unknown, mode: ValueMode): T;
  parse?(raw: unknown): T;
  serialize(value: T): unknown;
  equals?(a: T, b: T): boolean;
}

interface ValueMode {
  multiple?: boolean;
  range?: boolean;
  selectionMode?: 'single' | 'multiple' | 'range' | 'check';
  tree?: boolean;
}
```

### 2.1 规范形状

| `valueKind` | 规范形状                                                      | 例子                       |
| ----------- | ------------------------------------------------------------- | -------------------------- |
| `scalar`    | `string \| number \| boolean \| Decimal \| Date`              | 文本、开关、金额、日期     |
| `array`     | `T[]`，永远不是 `undefined`                                   | 多选、标签、上传、勾选集合 |
| `range`     | `[T, T]`                                                      | 日期区间、数值区间         |
| `record`    | 普通对象 `Record<string, unknown>`                            | 子表单、条件树、图表配置   |
| `dataset`   | `T[]` + 可选 `total`                                          | 表格、图表、日历事件       |
| `tree`      | `TreeNode<T>[]`                                               | 树、组织架构               |
| `entity`    | `{ type: string; id: string; label?: string; raw?: unknown }` | 人员、账户、仓库、套餐     |
| `file`      | `FileItem[]`，单文件也是单元素数组                            | 上传、采集                 |
| `stream`    | `{ chunks: Chunk[]; status: StreamStatus; error?: Error }`    | 流式文本、实时日志         |
| `none`      | `undefined`                                                   | 按钮、布局、展示           |

### 2.2 硬规则

1. **不返回 `undefined` 表示空**：用 `emptyValue`（`''`、`[]`、`null` 或控件定义的规范空值）。
2. **不原地修改**：`onChange` 必须给出新值；数组和对象做结构共享或浅拷贝。
3. **`normalize` 幂等**：`normalize(normalize(x))` 与 `normalize(x)` 相等。
4. **`null` 与空集合不同**：`null` 表示“没有值”，`[]` 表示“值是空集合”。选择控件必须声明自己用哪一种。
5. **单值与多值由 mode 判别**：`Select.type = 'single' | 'multiple'`；schema 必须能静态确定。禁止同一 mode 下返回两种不相干结构。
6. **序列化可往返**：`parse(serialize(v))` 等于 `v`（对 `equals` 成立）。
7. **值不可变用于比较**：`equals` 用深比较或稳定序列化；表格行用 `rowKey`。

### 2.3 Decimal

金额、利率、汇率、数量、税额、用量一律使用 `Decimal`，禁止 `number`。

```ts
interface Decimal {
  readonly unscaled: bigint; // 去掉小数点后的整数
  readonly scale: number; // 小数位数
  add(other: Decimal): Decimal;
  sub(other: Decimal): Decimal;
  mul(other: Decimal): Decimal;
  div(other: Decimal, scale: number, rounding: Rounding): Decimal;
  round(scale: number, rounding: Rounding): Decimal;
  compare(other: Decimal): -1 | 0 | 1;
  toFixed(scale?: number): string;
  toString(): string;
}
type Rounding = 'halfUp' | 'halfEven' | 'down' | 'up' | 'floor' | 'ceil';
```

规则：

- UI 只负责输入与展示；计算走共享 Decimal 实现或服务端。
- `NumberInput` 的 `precision`、`rounding`、`currency`、`unit` 是属性；不改变值类型。
- 图表、导出、合计在边界处显式转换，并记录舍入策略；禁止隐式 `Number(value)`。
- 尾差处理由业务显式声明（`residual: 'last' | 'largest' | 'none'`），控件不猜。

### 2.4 Date 与时间

- 值类型是 `Date`；`timeZone` 是属性，默认取平台时区。
- 仅日期时，取当地午夜；跨时区提交必须显式带 `timeZone`。
- 区间永远是 `[start, end]`，且 `start <= end`；`normalize` 负责排序。
- DST 重叠/缺失由 `DatePicker` 的 `dstPolicy: 'earlier' | 'later' | 'skip'` 决定。
- 展示格式与值分离：`format` 只影响显示，不影响值。

### 2.5 FileItem

```ts
interface FileItem {
  id: string;
  name: string;
  size: number;
  mime: string;
  url?: string;
  file?: File | Blob;
  status: 'pending' | 'uploading' | 'success' | 'error' | 'removed';
  progress?: number;
  error?: string;
  meta?: Record<string, unknown>;
}
```

上传永远是数组；`maxCount = 1` 表示单文件。删除用 `status = 'removed'` 或从数组移除，由控件声明。

### 2.6 Entity

```ts
interface EntityRef<T = unknown> {
  type: string; // 'user' | 'account' | 'warehouse' | 'plan' | ...
  id: string;
  label?: string;
  raw?: T;
}
```

实体选择的值是 `EntityRef`（或数组）；展示永远有 `label` 回退到 `id`。`raw` 只在需要时保留，不参与比较。

### 2.7 Stream

```ts
type StreamStatus = 'idle' | 'connecting' | 'streaming' | 'paused' | 'done' | 'aborted' | 'error';
interface StreamChunk {
  seq: number;
  text?: string;
  data?: unknown;
  done?: boolean;
}
```

规则：按 `seq` 去重与排序；乱序缓存有上限；`aborted` 保留已收到内容；错误不清空内容。

### 2.8 valueKind 的 accept / normalize / emit

| `valueKind` | accept（外部输入）                                      | normalize                                              | emit          | 非法值错误码         |
| ----------- | ------------------------------------------------------- | ------------------------------------------------------ | ------------- | -------------------- |
| `scalar`    | string / number / boolean / Decimal / Date / ISO string | 按控件 `type` 转换；空串转为 `emptyValue`              | 规范标量      | `E_VALUE_TYPE`       |
| `array`     | `T \| T[] \| null`                                      | `null → []`；单值 → `[值]`；按 `equals` 去重；保持顺序 | `T[]`         | `E_VALUE_TYPE`       |
| `range`     | `[T, T] \| { start, end } \| T`                         | 排序端点；缺一端 → `emptyValue`；端点相等保留          | `[T, T]`      | `E_RANGE_INVALID`    |
| `record`    | object / JSON string                                    | 解析 JSON；保留未知键；不补缺省键                      | object        | `E_VALUE_TYPE`       |
| `dataset`   | `T[] \| { items, total }`                               | 取 `items`；`total` 可缺省；不排序                     | `T[]`         | `E_VALUE_TYPE`       |
| `tree`      | `T[] \| T`                                              | 单根 → `[根]`；保留 `children`；不自动展开             | `TreeNode[]`  | `E_TREE_INVALID`     |
| `entity`    | `EntityRef \| { type, id } \| id`                       | 补 `type`；`label` 缺失保留 `undefined`；不查库        | `EntityRef`   | `E_ENTITY_INVALID`   |
| `file`      | `FileItem[] \| FileItem \| File`                        | 单值 → `[值]`；缺省 `status = 'success'`               | `FileItem[]`  | `E_FILE_INVALID`     |
| `stream`    | `AsyncIterable<Chunk> \| Chunk[]`                       | 分配 `seq`；排序；去重                                 | `StreamState` | `E_STREAM_INVALID`   |
| `none`      | `undefined`                                             | 恒为 `undefined`                                       | `undefined`   | `E_VALUE_UNEXPECTED` |

规则：表中声明的规范化是显式、幂等、可回读的（原始输入可由 `context.raw` 取得，`Field` 可提示被规范化的值）；表外的非法值抛出带错误码的 `NopException`（或模块内等价异常），交给 `Field` 显示。两种情况都不丢失用户输入。

## 3. 事件协议

```ts
interface ChangeContext {
  name?: string;
  path?: (string | number)[];
  field?: FieldRef;
  form?: FormRef;
  previousValue: unknown;
  reason: 'user' | 'program' | 'reset' | 'linkage';
  event?: Event;
  option?: Option;
  source?: string;
}

type OnChange<T> = (value: T, context: ChangeContext) => void;
```

规则：

- **值变化一律 `onChange`**；不用 `onSelect`、`onPick`、`onInput` 表达值变化。
- `onInput` 只表示“原始输入事件”（用于掩码、联想），最终值仍走 `onChange`。
- `onAction` 表示命令；`onNavigate` 表示路由；`onOpenChange(open, reason)` 表示浮层。
- 事件必须是可序列化的 action 表达式（在渲染器中），或函数（在 React 集成中）。
- 事件处理不吞异常：错误上报到 `ErrorBoundary` 或表单错误，不静默。

## 4. 校验协议

```ts
type ValidateTrigger = 'change' | 'blur' | 'submit' | 'manual';

interface Rule {
  required?: boolean;
  min?: number;
  max?: number;
  len?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string | RegExp;
  email?: boolean;
  url?: boolean;
  integer?: boolean;
  decimal?: boolean;
  validator?: (
    value: unknown,
    ctx: FieldContext,
    signal: AbortSignal,
  ) => string | void | Promise<string | void>;
  message?: string;
  trigger?: ValidateTrigger;
  deps?: string[]; // 跨字段依赖
  severity?: 'error' | 'warning';
}

interface FieldError {
  path: (string | number)[];
  code: string;
  message: string;
  severity: 'error' | 'warning';
  params?: Record<string, unknown>;
}

interface ValidationResult {
  valid: boolean;
  errors: FieldError[];
}
```

规则：

- 异步校验带 `AbortSignal`；旧请求必须取消。
- 校验期间保留用户草稿；服务端错误按 `path`/`code` 映射，不清空输入。
- 校验状态：`pristine | validating | valid | invalid | warning`。
- 表单提交前汇总所有错误；提交失败后 `ErrorSummary` 聚焦第一个错误。
- 跨字段校验用 `deps`，不使用命令式级联。
- 警告（`severity = 'warning'`）不阻止提交，但必须可见。

## 5. 表单存储协议

```ts
interface FormStore {
  readonly values: Record<string, unknown>;
  readonly errors: FieldError[];
  readonly touched: Record<string, boolean>;
  readonly dirty: boolean;
  readonly validating: boolean;
  readonly submitting: boolean;

  get(path: string): unknown;
  set(path: string, value: unknown, context?: Partial<ChangeContext>): void;
  validate(paths?: string[]): Promise<ValidationResult>;
  submit(): Promise<SubmitResult>;
  reset(initial?: Record<string, unknown>): void;
  setErrors(errors: FieldError[]): void;
  subscribe(listener: () => void): () => void;
}

interface FieldContext {
  path: (string | number)[];
  name: string;
  value: unknown;
  error?: FieldError;
  touched: boolean;
  dirty: boolean;
  validating: boolean;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  permission: PermissionDecision; // 宿主预计算的展示态（经 meta 通道下发）；渲染器不判定权限（R1）
  form: FormStore;
}

interface SubmitResult {
  ok: boolean;
  values: Record<string, unknown>;
  errors?: FieldError[];
}
```

规则：

- `dirty` 是 `values` 与 `initialValues` 的深比较，不是“发生过 change”。
- 数组字段用稳定 key（`id`），不用下标做 React key 或错误路径。
- `SubForm` 共享父 `FormStore`，路径前缀不同；`Wizard` 共享一个 store，按步骤校验。
- `reset` 恢复初始值并清空 touched/errors；不重置权限与只读状态。
- 表单与控制器的边界：控件不直接持有表单 store；通过 `FieldContext` 读写。

## 6. OptionsSource

```ts
interface Option<T = unknown> {
  label: React.ReactNode;
  value: T;
  disabled?: boolean;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  group?: string;
  children?: Option<T>[];
  raw?: unknown;
}

type OptionsSource<T = unknown> =
  | { type: 'static'; options: Option<T>[] }
  | {
      type: 'async';
      load: (params: OptionQuery, signal: AbortSignal) => Promise<OptionPage<T>>;
      search?: boolean;
      cache?: 'none' | 'session' | 'memory';
      pageSize?: number;
      dependsOn?: string[];
    }
  | {
      type: 'tree';
      options: Option<T>[];
      loadChildren?: (node: Option<T>, signal: AbortSignal) => Promise<Option<T>[]>;
      checkStrictly?: boolean;
    }
  | { type: 'adapter'; adapter: string; params?: Record<string, unknown> };

interface OptionQuery {
  keyword?: string;
  page?: number;
  pageSize?: number;
  parent?: unknown;
  values?: Record<string, unknown>;
}

interface OptionPage<T> {
  items: Option<T>[];
  total?: number;
  hasMore?: boolean;
}

interface OptionsState {
  loading: boolean;
  error?: Error;
  hasMore: boolean;
}
```

规则：

- 所有选项控件消费同一 `OptionsSource`；禁止第二套 options 模型。
- 原始数据到 `Option` 的映射用 `fieldNames`：`{ label, value, children, disabled, group }`。
- 去重按 `value`；顺序稳定；分组展平后仍保持组内顺序。
- 异步搜索必须防抖、可取消、保留旧结果直到新结果到达。
- `dependsOn` 的值变化时立即作废旧请求，并把依赖值计入缓存键；缓存命中也要校验依赖版本。
- `disabled` 与 `readOnly` 不改变选项；只改变交互。
- 空态、加载态、错误态、更多态由控件统一渲染，文案可配置。

## 7. DataSource

```ts
interface DataQuery {
  page?: number;
  pageSize?: number;
  cursor?: string;
  sorters?: { field: string; order: 'asc' | 'desc' }[];
  filters?: Record<string, unknown>;
  search?: string;
  signal?: AbortSignal;
}

interface DataPage<T> {
  items: T[];
  total?: number;
  cursor?: string;
  hasMore?: boolean;
}

interface DataSource<T> {
  mode: 'client' | 'server';
  data?: T[];
  total?: number;
  load?: (query: DataQuery) => Promise<DataPage<T>>;
  query?: DataQuery;
  selection?: {
    keys: (string | number)[];
    preserve?: boolean;
    onChange?: (keys: (string | number)[], rows: T[]) => void;
  };
  refresh?: () => void;
  loading?: boolean;
  error?: Error;
}

interface GridViewState {
  columns: string[];
  columnOrder?: string[];
  columnWidths?: Record<string, number>;
  hiddenColumns?: string[];
  pinnedColumns?: { left: string[]; right: string[] };
  density?: 'compact' | 'default' | 'comfortable';
  expandedKeys?: (string | number)[];
  groupBy?: string[];
  rowGroupBy?: string[];
  summary?: Record<string, unknown>;
  aggregations?: Record<string, 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct'>;
  export?: {
    formats: ('csv' | 'xlsx' | 'pdf')[];
    permission?: PermissionDecision;
    onExport?: (format: string, query: DataQuery) => Promise<void>;
  };
  permissions?: GridDisplayStates; // 宿主预计算的展示态；渲染器不判定权限（R1）
}

interface GridDisplayState {
  readable?: boolean; // false → 按 RedactionPolicy 掩码
  editable?: boolean;
  exportable?: boolean;
}

interface GridDisplayStates {
  rows?: Record<string, GridDisplayState>; // 按 rowKey 预计算
  columns?: Record<string, GridDisplayState>;
}
```

规则：

- `mode = server` 时不在前端持有全量数据；分页、排序、过滤都由查询参数驱动。
- 大数据用游标分页（`cursor`），不用 `offset`；`total` 可缺省。
- 跨页选择按 key 保留；`preserve` 明确是否保留不可见行。
- 刷新保留选择与滚动位置；错误不清空旧数据，用 `error` 覆盖层。
- 行标识 `rowKey` 必须稳定且唯一；没有时由控件要求显式提供，不默认下标。
- 表格、树、列表、图表、拓扑共享同一查询与选择语义。
- 行、列展示态由宿主在数据进入渲染器前计算（服务端权威，对齐 R1 与 nop-chaos-next 的前置剪枝）；渲染、复制、导出、打印统一消费同一份展示态：不可见列不进入 DOM；不可读单元格用 `RedactionPolicy` 掩码；不可导出字段在导出时由宿主再次裁剪。
- 聚合与分组可服务端下推：`aggregations`、`rowGroupBy` 由查询参数驱动；客户端聚合只能用于已加载数据，并显式标记“仅当前页”。
- 导出是数据操作，不是截图：走同一权限、脱敏与审计策略，支持流式导出与取消。

### 7.1 LiveDataSource

```ts
type Patch<T> =
  | { type: 'upsert'; items: T[]; seq: number; version: number }
  | { type: 'remove'; keys: (string | number)[]; seq: number; version: number }
  | { type: 'replace'; items: T[]; seq: number; version: number };

interface LiveDataSource<T> extends DataSource<T> {
  live?: {
    snapshot: () => T[];
    subscribe: (handler: (patch: Patch<T>) => void) => () => void;
    version: number;
    onGap?: 'reload' | 'resume';
    pause?: () => void;
    resume?: () => void;
    staleAfter?: number;
  };
}
```

规则：

- UI 不直接消费原始推送；由 `LiveDataSource` 应用补丁。
- 按 `seq` 去重、按 `version` 丢弃过期补丁；发现缺口按 `onGap` 处理。
- 断线重连先取快照再订阅，避免丢事件。
- 告警风暴必须可暂停/节流/聚合；不能每个事件全量重绘。
- 过期数据用 `staleAfter` 标记，不静默展示为最新。

### 7.2 实时连接状态机

```ts
type LiveStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'stale'
  | 'reconnecting'
  | 'paused'
  | 'closed'
  | 'error';
```

状态迁移：

```
idle → connecting → live
live → stale（超过 staleAfter 无消息）
stale → live（收到新补丁）| reconnecting（连接断开）
reconnecting → live（先取快照再订阅）| error（重试耗尽）
live/stale → paused（用户或页面隐藏）→ live（恢复并先对快照）
任意 → closed（组件卸载/显式关闭）
```

规则：

- 订阅必须鉴权；权限变化时先退订再重建，不沿用旧连接。
- 重连使用指数退避 + 抖动；恢复时先取快照再订阅，避免丢事件。
- 背压由数据源批量合并补丁，控件只做节流渲染；业务代码不处理原始推送。
- 页面隐藏默认暂停；恢复时对快照，不重放全部历史。
- 告警风暴按窗口聚合；超过阈值显示“聚合视图”，不逐条动画。

## 8. Popup 协议

```ts
type Placement =
  | 'top'
  | 'topStart'
  | 'topEnd'
  | 'bottom'
  | 'bottomStart'
  | 'bottomEnd'
  | 'left'
  | 'leftStart'
  | 'leftEnd'
  | 'right'
  | 'rightStart'
  | 'rightEnd'
  | 'center';

type Presentation =
  | 'popover'
  | 'dialog'
  | 'drawer'
  | 'sheet'
  | 'actionSheet'
  | 'fullscreen'
  | 'toast';

type CloseReason = 'esc' | 'outside' | 'mask' | 'action' | 'trigger' | 'program';

interface PopupProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, reason: CloseReason) => void;
  trigger?: 'click' | 'hover' | 'focus' | 'contextMenu' | 'longPress' | 'manual';
  anchor?: Element | DOMRect | { x: number; y: number };
  placement?: Placement;
  offset?: number;
  collision?: 'flip' | 'shift' | 'none';
  presentation?: Presentation;
  modal?: boolean;
  mask?: boolean;
  maskClosable?: boolean;
  dismissOnEsc?: boolean;
  dismissOnOutside?: boolean;
  portal?: boolean;
  keepMounted?: boolean;
  zIndex?: number;
  initialFocus?: 'first' | 'container' | string | Element;
  returnFocus?: boolean;
  animation?: 'none' | 'fade' | 'slide' | 'scale' | 'auto';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
}
```

规则：

- `Overlay` 是 `modal: true` 的弹层，`presentation` 取 `dialog | drawer | sheet | actionSheet | fullscreen`。
- `Popover` 是非模态锚定层；`Tooltip` 是不可交互的 `Popover` 特化；`Popconfirm` 是带确认动作的 `Popover`。
- `Toast` 是 `service`，用 `ToastHost` 的声明式队列；位置与呈现由宿主决定。
- 模态层必须：焦点陷阱、滚动锁、`aria-modal`、`aria-labelledby`、Esc 关闭（可配）、关闭后焦点归还触发元素。
- 移动端默认底部 sheet；支持下滑关闭、返回键、安全区。
- 关闭原因必须上报；程序关闭不能被误认为用户关闭。
- 嵌套弹层用栈管理；Esc 只关最上层。`zIndex` 由 layer stack 分配，`zIndex` 属性只做显式覆盖，不使用魔法数。

### 8.1 呈现形态决策

控件只声明语义（`presentation: 'auto'`），由宿主按“可用宽度 + 是否有锚点 + 键盘状态 + 输入模态”决定形态，并在 150ms 防抖后切换；600px 与 640px 之间设滞回，避免折叠屏、分屏和键盘弹起时来回跳变。

| 条件                        | 非模态                                      | 模态                    |
| --------------------------- | ------------------------------------------- | ----------------------- |
| 可用宽度 ≥ 600px 且存在锚点 | `popover`                                   | `dialog`                |
| 可用宽度 < 600px            | `sheet`（底部）                             | `sheet` 或 `fullscreen` |
| 无锚点 / 虚拟键盘弹起       | `sheet`                                     | `dialog` / `fullscreen` |
| 危险确认                    | `popconfirm`（宽屏）/ `actionSheet`（窄屏） | `alertdialog`           |

同一控件在两端不得出现不同语义；只允许不同呈现形态。

### 8.2 Toast 声明式队列

```ts
interface ToastMessage {
  id: string;
  variant?: 'toast' | 'notification';
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  description?: string;
  duration?: number; // 0 = 不自动关闭
  placement?: 'top' | 'bottom' | 'topStart' | 'topEnd';
  actions?: { label: string; action: string }[];
  closable?: boolean;
}

interface ToastHostProps {
  messages: ToastMessage[];
  onDismiss: (id: string, reason: 'timeout' | 'action' | 'close' | 'program') => void;
  max?: number;
  placement?: ToastMessage['placement'];
}
```

规则：

- `ToastHost` 的 `messages` 是唯一事实源；`toast()` 只是把消息压入同一队列的命令式门面。
- 不持有 toast 实例；宿主负责渲染、堆叠、超时与播报。
- `notification` = `duration: 0` + 可带 `actions`；通知中心是 `Overlay + List` 模式。
- 同屏上限与去重策略由宿主决定；重复消息合并计数而不是堆叠。
- `ToastHost` 必须有 `aria-live` 区域；错误用 `assertive`，其余 `polite`。

## 9. 权限、安全与脱敏

> 定位（2026-12-20 修正，对齐 flux `docs/architecture/security-design-requirements.md` R1 与 nop-chaos-next）：**权限 enforcement 在服务端；渲染器没有、也不得有运行时权限语义。** R1 规定不得新增代表权限判定的运行时字段，输入 schema 必须由上游平台预剪枝；"以 UI 隐藏充当安全（render-and-hide）"是禁止模式。nop-chaos-next 的参照实现：判定模型是角色交集（`evaluatePermission`——空 `requiredRoles` 即允许、平台管理员旁路、`some` 交集），客户端只做菜单过滤与路由守卫两层"UX 镜像"，扩展注入点是 `pageTransformers`（渲染前 JSON 变换）。本节的 `PermissionDecision` 因此是**宿主预计算、随 meta 通道下发的展示态**，不是渲染器内的授权判定。

```ts
/** 展示态决策：平台层在编译前计算并注入；渲染器只消费，不判定（R1）。 */
interface PermissionDecision {
  visible: boolean;
  readable: boolean;
  editable: boolean;
  exportable: boolean;
  revealable: boolean;
  reason?: string;
}

interface RedactionPolicy {
  level: 'none' | 'partial' | 'full';
  mask?: string; // 如 '**** **** 1234'
  reveal?: {
    permission: string;
    reason: 'required' | 'optional';
    audit: boolean;
    timeoutMs?: number;
  };
  copy?: boolean;
  export?: boolean;
  print?: boolean;
  screenshot?: boolean;
  log?: boolean;
}
```

规则：

- **裁剪前置**：需要隐藏的节点由平台层在 schema 进入运行时前剪枝（服务端预过滤 + 平台剪枝器或扩展 `pageTransformers`）；页面 schema 不声明权限词汇。
- `permission`/`redaction` 字段是宿主注入展示态的通道（可挂 `Field`、`Table`、`Toolbar`、`EntityPicker`、`SensitiveValue`），不是页面作者的权限声明；控件不自行推断角色。
- 不可见 ≠ 禁用：`visible = false` 不渲染；`editable = false` 渲染为只读。
- 前端展示态不是安全边界：导出、复制、揭示的强约束由服务端执行；未经授权的数据不下发（fail-closed，契约不明示安全职责）。
- `SensitiveValue` 的掩码、揭示、复制、导出、打印、截图、日志全部走同一策略对象。
- 揭示/复制/导出/打印必须产生审计事件；揭示可设超时自动重新脱敏。
- `SecureInput` 的值不得出现在 DOM 属性、日志、埋点、错误消息、剪贴板历史中；支持随机化键盘、防截屏、粘贴策略。
- 脱敏是值级策略，不是 CSS；表格、详情、导出、图表提示都复用同一策略。

### 9.1 统一安全策略适配器

`SecureInput`、`SensitiveValue`、`DocumentViewer`、`Upload`、`Table` 不各自实现合规逻辑，而是消费同一策略：

```ts
interface SecurityPolicy {
  classify(value: unknown): 'public' | 'internal' | 'confidential' | 'secret';
  redact(value: unknown, policy: RedactionPolicy): unknown;
  canReveal(decision: PermissionDecision): boolean;
  canCopy(decision: PermissionDecision): boolean;
  canExport(decision: PermissionDecision, format: string): boolean;
  canPrint(decision: PermissionDecision): boolean;
  canScreenshot(decision: PermissionDecision): boolean;
  canLog(value: unknown): boolean;
  audit(event: AuditEvent): void;
}
```

控件只声明策略等级（`policy = 'pan' | 'pin' | 'kyc' | 'pii' | ...`），由宿主注入实现。`SecurityPolicy` 属于平台/领域层（nop-chaos-next 当前不含这些能力），默认不加载；判定与 enforcement 的权威在服务端。

### 9.2 审计记录

```ts
interface AuditRecord {
  id: string;
  actor: { id: string; name?: string; tenant?: string };
  at: string; // ISO timestamp
  action: 'reveal' | 'copy' | 'export' | 'print' | 'approve' | 'change' | 'reject';
  subject: { type: string; id?: string; path?: string; businessRef?: string };
  before?: unknown; // 已脱敏或哈希，绝不存明文敏感值
  after?: unknown;
  reasonCode?: string; // 变更原因，必填策略由业务声明
  prevHash?: string;
  hash: string; // 哈希链，服务端校验
}
```

规则：

- 审计事实的权威来源是服务端不可变日志；控件只采集原因、展示前后值、触发确认。
- `before`/`after` 先脱敏或哈希再入审计；原因码是枚举，不是自由文本。
- 双人复核（SoD）与审批不能被 `ApprovalFlow` 的可视化替代；控件只承载操作与证据。
- 哈希链由服务端验证；前端不宣称“不可篡改”。

## 10. 平台能力与手势

```ts
interface PlatformCapabilities {
  pointer: 'mouse' | 'touch' | 'pen' | 'mixed';
  hover: boolean;
  touch: boolean;
  keyboard: boolean;
  viewport: {
    width: number;
    height: number;
    orientation: 'portrait' | 'landscape';
    safeArea: { top: number; right: number; bottom: number; left: number };
    visualViewport?: { width: number; height: number; offsetTop: number };
  };
  input: {
    inputMode?: string;
    enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
    ime: boolean;
    virtualKeyboard: boolean;
  };
  motion: { reduceMotion: boolean; haptics: boolean };
  colorScheme: 'light' | 'dark' | 'auto';
  forcedColors: boolean;
  direction: 'ltr' | 'rtl';
}
```

规则：

- 平台差异用 `adapt` 属性或 `support` 等级，不复制控件。
- 输入控件必须声明 `inputMode`、`enterKeyHint`、`avoidKeyboard: 'none' | 'resize' | 'scroll' | 'padding'`。
- 触控目标最小 44×44 CSS px；`compact` 只缩小视觉，不缩小命中区。
- 悬停承载的信息或操作必须有触摸等价物：`touchFallback: 'longPress' | 'alwaysVisible' | 'tap'`。
- 长按语义统一：500ms 触发、可配置、触发后抑制点击；拖拽的长按拾起要有触觉反馈与边缘自动滚动。
- 安全区由 `Page`、`Container`、`Sticky`、`Overlay`、`TabBar` 消费；开发者不需要手写 `env(safe-area-inset-*)`。

### 10.1 手势仲裁

```ts
interface GestureRegistration {
  axis: 'x' | 'y' | 'both';
  kind: 'pan' | 'pinch' | 'longPress' | 'doubleTap' | 'swipe';
  priority: number;
  threshold?: number;
  preventDefault?: boolean;
  nestedScroll?: 'allow' | 'capture' | 'none';
  onStart?: () => void;
  onMove?: (delta: { x: number; y: number; scale?: number }) => void;
  onEnd?: (velocity: { x: number; y: number }) => void;
  onCancel?: () => void;
}
```

仲裁树（从高到低）：

1. **系统手势**：边缘返回、主页、通知中心不可拦截。
2. **弹层 dismiss**：底部 sheet 下滑、抽屉横滑；超过阈值或快速滑动才关闭，否则回弹。
3. **长按拾起 / 拖拽**：长按 500ms 触发；按下后移动超过 8px 取消长按；拾起后拥有全部指针事件。
4. **横向滑动**：`|dx| > 8` 且 `|dx| > |dy| × 1.5`；交给 `SwipeCell`、`Carousel` 或横向滚动容器。
5. **纵向滚动**：`|dy| > 8`；交给最近的滚动容器；到达边界后按 `nestedScroll` 交给父级。
6. **点击**：移动 < 8px 且时长 < 500ms。

同一时刻只有一个手势拥有指针；后来者等待当前手势结束或被显式取消。嵌套滚动默认 `allow`；`capture` 表示父级优先，`none` 表示不传递。双击间隔 300ms。

可测数值：

| 项           | Web          | Android  | iOS      |
| ------------ | ------------ | -------- | -------- |
| 最小触控目标 | 44×44 CSS px | 48×48 dp | 44×44 pt |
| 相邻目标间距 | ≥ 8px        | ≥ 8dp    | ≥ 8pt    |
| 滑动阈值     | 8px          | 8dp      | 8pt      |
| 长按         | 500ms        | 500ms    | 500ms    |

`compact` 只缩小视觉，不缩小命中区；e2e 必须断言命中区尺寸。

系统边缘保留区：左右各 20 CSS px（iOS 返回手势热区约 20pt，Android 预测性返回约 24dp）。保留区内横向滑动控件降低敏感度或只接受纵向入口，不拦截系统返回。

## 11. 可访问性协议

每个控件必须声明并实现以下五项中适用的部分：

| 能力         | 契约                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| **Focus**    | 初始焦点、焦点陷阱（模态）、roving tabindex（复合控件）、关闭后归还触发元素、不可见元素不可聚焦。               |
| **Announce** | `LiveRegion`（`polite`/`assertive`）；流式文本节流播报（≥500ms 或按句子）；`aria-busy` 用于加载；错误即时播报。 |
| **Name**     | 可访问名称来源：`label` → `aria-label` → 文本内容；`Icon` 区分装饰/信息；`VisuallyHidden` 提供补充名。          |
| **Landmark** | `Page` 产出 `header/nav/main/footer`；标题层级从 h1 起；`SkipLink` 跳到主内容或错误汇总。                       |
| **Motion**   | 尊重 `prefers-reduced-motion`；轮播/流式/进度可暂停；触觉可关闭；不闪烁超过 3 次/秒。                           |

### 11.0 输入模态等价矩阵

| 交互     | 指针          | 触控        | 键盘                             | 读屏           | 语音     |
| -------- | ------------- | ----------- | -------------------------------- | -------------- | -------- |
| 悬停提示 | hover / focus | 长按或点击  | Tab 聚焦                         | 名称 + 描述    | 可选命令 |
| 右键菜单 | 右键          | 长按        | Shift+F10 / 菜单键               | 上下文菜单语义 | —        |
| 拖拽     | 拖拽          | 长按拾起    | Space 拾起 + 方向键 + Enter 放下 | 位置变化播报   | —        |
| 行内操作 | hover 显示    | 常显或滑动  | Tab 到操作                       | 按钮名         | —        |
| 图片预览 | 点击          | 点击 / 捏合 | Enter 打开，Esc 关闭             | 替代文本       | —        |
| 表格排序 | 点表头        | 点表头      | Enter / Space                    | `aria-sort`    | —        |

规则：任一控件在某个平台缺少触控、键盘或读屏路径中的任一项，`support` 必须降为 `adapted` 或 `unsupported`，并在控件文档中写明例外与替代方案。`modalities` 是控件元数据的一部分：`('pointer'|'touch'|'keyboard'|'screenReader'|'voice')[]`。

### 11.1 role 与键盘映射

| 控件族                                         | role / pattern             | 必备键盘                                                        |
| ---------------------------------------------- | -------------------------- | --------------------------------------------------------------- |
| Select、TagInput、CommandPalette、EntityPicker | `combobox` + `listbox`     | ↑↓ 移动，Enter 选中，Esc 关闭，可打印字符过滤，Backspace 删标签 |
| Menu、DropdownMenu、ContextMenu                | `menu`                     | ↑↓，Home/End，→ 子菜单，← 返回，Enter 执行，Esc 关闭            |
| Tree、PermissionTree                           | `treeview`                 | ↑↓ 节点，→ 展开/进入，← 收起/返回，Space 选择，Ctrl+A 全选      |
| Table、Spreadsheet、EditableTable              | `grid`                     | 方向键单元格，Tab 离开，Enter 编辑，Esc 取消，Ctrl+C/V          |
| Tabs、SegmentedControl                         | `tablist`                  | ←→ 切换，Home/End，Enter/Space 激活                             |
| CheckboxGroup、RadioGroup                      | `group` + `checkbox/radio` | Space 切换，方向键在组内移动                                    |
| Slider                                         | `slider`                   | ←→ 步进，Home/End，PageUp/Down                                  |
| NumberInput                                    | `spinbutton`               | ↑↓ 步进，PageUp/Down 大步，Home/End                             |
| DatePicker                                     | `dialog` + `grid`          | 方向键日期，PageUp/Down 月，Home/End 周，Enter 选择             |
| Overlay、Toast（可操作时）                     | `dialog` / `alertdialog`   | Tab 循环，Esc 关闭，初始焦点，归还焦点                          |
| Carousel、MediaPlayer                          | `region`                   | ←→，Space 播放/暂停，M 静音                                     |
| Chart、Map、Topology、FlowDesigner             | `figure` + 等价数据视图    | Tab 进入，方向键浏览数据点/节点，Enter 查看详情                 |

### 11.2 图形与画布的等价视图

`Chart`、`Map`、`TopologyGraph`、`OrgChart`、`FlowDesigner`、`Spreadsheet`、`QRCode`、`SignaturePad`、`BarcodeScanner`、`FaceCapture`、`MediaCapture` 必须提供至少一种等价路径：

1. 数据表视图（`tableView`，可滚动、可复制）。
2. 文本摘要（`ariaLabel` + 关键值）。
3. 键盘可达的替代操作（移动节点、编辑单元格、输入签名替代）。

只有 `aria-label` 不算可访问。

### 11.3 拖拽的键盘等价

`Kanban`、`Gantt`、`Transfer`、`Splitter`、`FlowDesigner`、`Tree`、`Table` 的拖拽必须提供：

- 键盘拾起/放下（如 Space 拾起，方向键移动，Enter 放下，Esc 取消）。
- 位置变化的播报（`LiveRegion`）。
- 不可拖拽时的菜单替代（“移动到…”）。

### 11.4 媒体

`MediaPlayer` 必须支持字幕轨、音轨、文字稿、音频描述；`Carousel` 必须可暂停并关闭自动播放。

### 11.5 强制对比与色彩

所有语义不能只靠颜色：`Badge`/`Tag`/`Status`/`Chart` 提供图标或文本；支持 `forced-colors` 与高对比模式。

## 12. 国际化、RTL 与格式化

- 所有面向用户的字符串来自 i18n key；控件不硬编码文案。
- `dir` 来自平台；使用逻辑 CSS 属性（`marginInlineStart` 等）；镜像图标（返回、箭头、进度方向）单独标记。
- 数字、货币、日期、相对时间用 `Intl` + `Decimal`；`timeZone` 显式传递。
- 复数、性别、序号用 ICU MessageFormat。
- 文本扩展：按钮和标签允许 200% 字号放大不截断；表格列宽可自适应。

## 13. 性能契约

| 场景           | 契约                                                     |
| -------------- | -------------------------------------------------------- |
| 大列表/表格/树 | 虚拟化；行高稳定；overscan 可配；滚动不丢选择。          |
| 远程数据       | 服务端分页/游标；前端不持有全量；取消过期请求。          |
| 图表           | Canvas/WebGL；大数据降采样；动画可关；数据表回退。       |
| 拓扑/流程      | 分层布局；视口裁剪；节点聚合；增量更新。                 |
| 流式文本       | 批量渲染（rAF/帧预算）；缓冲上限；背压；自动滚动可暂停。 |
| 实时数据       | 补丁合并；节流；暂停；过期标记；不整表重绘。             |
| 上传/采集      | 分片；并发上限；断点续传；进度节流。                     |
| 导出           | 流式；后台任务；进度与取消。                             |

性能上限必须在控件文档中声明（例如“Table 在 10 万行、20 列下保持 60fps，依赖虚拟化”），并给出降级策略。

## 14. 可观测性与审计

```ts
type ControlEvent =
  | { type: 'render'; control: string; durationMs: number }
  | { type: 'change'; control: string; path?: string; valueKind: ValueKind }
  | { type: 'error'; control: string; code: string; message: string }
  | { type: 'reveal'; control: string; policy: string; reason?: string }
  | { type: 'export'; control: string; format: string; rows?: number }
  | { type: 'action'; control: string; action: string };
```

规则：

- 敏感值永不出现在日志、埋点、错误消息、DOM 快照中；脱敏策略同样适用于遥测。
- 揭示、复制、导出、打印敏感数据必须产生审计事件；审批动作同样。
- 性能标记覆盖表格、图表、拓扑、流式文本。
- 错误上报包含控件名、错误码、路径，不包含值。

## 15. 注册与扩展

```ts
interface ControlRegistration {
  meta: ControlMeta;
  component: React.ComponentType<ControlProps>;
  defaults?: Record<string, unknown>;
  schema?: unknown; // 由 props 生成的 JSON Schema
  presets?: Record<string, Record<string, unknown>>;
  patterns?: string[];
}
```

规则：

- 新增控件必须提供 `meta`、组件、默认值、schema、至少一个测试与一份文档。
- 预置只注册 `presets`，不注册新组件。
- 适配器（实体检索、设备采集、权限剪枝、脱敏）实现统一接口，不伪装成控件；权限剪枝与脱敏策略在平台层/宿主侧运行（R1），不进入渲染器。
- 第三方扩展不得占用已有控件名；用 `vendor.name` 命名空间。

## 16. 单个控件文档模板

```markdown
# <Name> <本地化标题>

> <ID> · 主分类 · 平台 <W/M> · kind <kind> · valueKind <valueKind> · a11y <pattern>
> 继承：<BaseProps, FieldProps, ...>

## 用途

一句话职责，以及它不是什么。

## 值模型

类型、空值、规范化、序列化。

## 属性

### 继承

- FieldProps：见 `02-property-conventions.md#fieldprops`

### 专有

| 属性 | 类型 | 默认值 | 说明 |

## 事件

## 插槽

## 状态与变体

## 键盘与可访问性

## 平台适配

## 组合与相关控件

## 反例与边界
```
