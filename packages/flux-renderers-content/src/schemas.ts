import type {
  ActionSchema,
  BaseSchema,
  OwnershipMode,
  SchemaInput,
  SchemaObject,
  SchemaValue,
} from '@nop-chaos/flux-core';

export interface DiffFileMeta extends SchemaObject {
  /** 文件名（含路径） */
  fileName: string;
  /** 旧版本内容字符串 */
  oldContent?: string;
  /** 新版本内容字符串 */
  newContent?: string;
  /** 语法高亮语言标识 */
  language?: string;
  /** 文件变更状态 */
  status: 'added' | 'modified' | 'deleted';
}

export interface DiffViewSchema extends BaseSchema {
  type: 'diff-view';
  /** 旧版本内容字符串。与 files 字段互斥，提供 files 时忽略此字段 */
  oldContent?: string;
  /** 新版本内容字符串。与 files 字段互斥，提供 files 时忽略此字段 */
  newContent?: string;
  /** 基版本内容字符串（三栏对比时必需）。与 files 字段互斥 */
  middleContent?: string;
  /** 多文件变更列表。与 oldContent/newContent 互斥——提供 files 时忽略旧/新内容字段 */
  files?: DiffFileMeta[];
  /** 当前查看的文件索引，默认 0 */
  activeFileIndex?: number;
  /** 语法高亮语言标识 */
  language?: string;
  /** 视图模式 split/unified，默认 split */
  viewType?: 'split' | 'unified';
  /** 是否显示行号 */
  showLineNumbers?: boolean;
  /** 是否显示字符级内联差异高亮 */
  showInlineDiff?: boolean;
  /** 长 hunk 折叠阈值 */
  defaultCollapsedLines?: number;
  /** 是否自动换行 */
  wrapLines?: boolean;
  /** 声明 reaction 槽（接口补全 M1b Phase 2——renderer 反应通道键）。 */
  toggleViewType?: boolean;
  setViewType?: string;
  expandAll?: boolean;
  collapseAll?: boolean;
  onLineClick?: ActionSchema | ActionSchema[];
  onHunkExpand?: ActionSchema | ActionSchema[];
}

export interface SeparatorSchema extends BaseSchema {
  type: 'separator';
  /** 分隔方向，默认 'horizontal' */
  orientation?: 'horizontal' | 'vertical';
  /** 纯装饰性分隔（无语义），透传 ui Separator */
  decorative?: boolean;
  // `label` 继承 BaseSchema（string）。renderer definition 用 value-or-region 规则，
  // 使其既可写纯文本也可写受限 schema（与 field renderer 的 label 约定一致）。
}

export type SpinnerSize = 'sm' | 'md' | 'lg';

export interface SpinnerSchema extends BaseSchema {
  type: 'spinner';
  // `label` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
  /** 指示符尺寸，默认 'md' */
  size?: SpinnerSize;
  /** 节点可见性由 meta.visible 承载（frozen META_FIELDS）；为 false 时整节点不渲染 */
}

export type ProgressVariant = 'default' | 'success' | 'warning' | 'danger';

export interface ProgressSchema extends BaseSchema {
  type: 'progress';
  /** 当前进度值 */
  value?: number;
  /** 最大值，默认 100 */
  max?: number;
  // `label` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
  /** 视觉变体，默认 'default' */
  variant?: ProgressVariant;
  /** 是否显示数值，默认 false */
  showValue?: boolean;
}

export interface EmptySchema extends BaseSchema {
  type: 'empty';
  /** 空态标题（value-or-region） */
  title?: SchemaInput;
  /** 空态描述（value-or-region） */
  description?: SchemaInput;
  /** 空态插图资源标识（lucide 图标名或图片 URL） */
  image?: string;
  /** 空态 CTA 操作区 region */
  actions?: SchemaInput;
}

export type ResultStatus = 'success' | 'error' | 'warning' | 'info';

export interface ResultSchema extends BaseSchema {
  type: 'result';
  /** Final-state semantics mapping to the default icon and semantic color. Defaults to 'info'. */
  status?: ResultStatus;
  /** Custom icon (lucide icon name); overrides the status default. */
  icon?: string;
  /** Result title (value-or-region). */
  title?: SchemaInput;
  /** Result description (value-or-region). */
  description?: SchemaInput;
  /** Action area region. */
  actions?: SchemaInput;
}

export type CardVariant = 'default' | 'sm';

export interface CardSchema extends BaseSchema {
  type: 'card';
  /** 卡片标题（value-or-region） */
  title?: SchemaInput;
  /** 顶部壳 region */
  header?: SchemaInput;
  /** 主内容 region */
  body?: SchemaInput;
  /** 尾部 region */
  footer?: SchemaInput;
  /** 操作区 region（渲染到 footer 区域的 CTA 行） */
  actions?: SchemaInput;
  /** 顶部图片 URL */
  image?: string;
  /** 顶部图片 className（作者控制尺寸/比例，经 cn() 合并到默认 base，可覆盖硬编码几何） */
  imageClassName?: string;
  /** 视觉变体，默认 'default'（映射 ui Card size） */
  variant?: CardVariant;
  onClick?: ActionSchema | ActionSchema[];
}

// ───────────────────────────── W1a 内容展示组 ─────────────────────────────

export interface LinkSchema extends BaseSchema {
  type: 'link';
  // `label` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
  /** 导航地址 */
  href?: string;
  /** 打开方式，如 '_blank' */
  target?: '_self' | '_blank' | '_parent' | '_top';
  /** rel 属性，缺省时 target=_blank 自动补 noopener/noreferrer */
  rel?: string;
  /** [G7-R2-视角11-01] 下载语义：true 渲染 download=""（浏览器生成文件名），字符串作为保存文件名。
   * 对 data:/blob: 同源导出链接必须设置，否则现代浏览器拦截顶层导航导致"点击下载"无响应；
   * blob: 链接仅在设置 download 时 href 才通过安全守卫（未设置则 href 被清空、链接不可导航）。 */
  download?: boolean | string;
  /** 禁用态（与 meta.disabled 语义一致） */
  disabled?: boolean | string;
  onClick?: ActionSchema | ActionSchema[];
}

export type ImageFit = 'contain' | 'cover' | 'fill' | 'none' | 'scale-down';

export interface ImageSchema extends BaseSchema {
  type: 'image';
  /** 图片资源地址（可来自表达式/source） */
  src?: string;
  /** 替代文本 */
  alt?: string;
  /** title 属性 */
  title?: string;
  /** 点击放大预览开关 */
  preview?: boolean;
  /** object-fit，默认 'cover' */
  fit?: ImageFit;
  /** 宽度（数字 px 或字符串） */
  width?: number | string;
  /** 高度（数字 px 或字符串） */
  height?: number | string;
  /** 原生懒加载 loading="lazy"（旧浏览器 IntersectionObserver fallback） */
  lazy?: boolean;
  /** Fetcher action schema for auth-protected image sources. When present, the image
   * is loaded by dispatching this action; the response is converted to a data URI
   * and used as the img src, enabling auth-protected access without exposing tokens. */
  fetcher?: ActionSchema;
  onClick?: ActionSchema | ActionSchema[];
  /** 加载失败回调（触发后显示回退占位） */
  onLoadError?: ActionSchema | ActionSchema[];
}

export interface ImageCompareSchema extends BaseSchema {
  type: 'image-compare';
  /** 前图（overlay 层，随分隔线裁切显示） */
  before?: SchemaValue;
  /** 后图（base 层，完整显示） */
  after?: SchemaValue;
  /** 分隔线初始位置（0-100 百分比，默认 50；初始播种，非 reactive） */
  defaultPosition?: number;
  /** alt 文案（双图共用；无障碍基线） */
  alt?: string;
  /** 分隔线拖拽方向：horizontal（默认，左右对比）| vertical（上下对比） */
  orientation?: 'horizontal' | 'vertical';
}
export interface JsonViewSchema extends BaseSchema {
  type: 'json-view';
  /** 待展示的 JSON 数据（任意可序列化值） */
  value?: SchemaValue;
  /** 折叠层级：true 全折叠 / false 全展开 / number 默认展开层级，默认展开 */
  collapsed?: boolean | number;
  /** 是否显示复制按钮 */
  showCopy?: boolean;
  /** 空态（value-or-region） */
  empty?: SchemaInput;
}

export interface MarkdownSchema extends BaseSchema {
  type: 'markdown';
  /** Markdown 源文本（可来自表达式/source） */
  content?: string;
  /** Remote markdown source URL or expression. When present and `content` is absent,
   * the markdown content is fetched from this URL before rendering. */
  src?: string;
  /** 是否允许内嵌 HTML（默认 false 转义；开启时同样过 sanitize 门禁） */
  allowHtml?: boolean;
  /** code fence 语法高亮开关（G4I：渲染器级整文档开关，默认 false 行为零变化；见 markdown/design.md §2a） */
  codeHighlight?: boolean;
  /** 空态（value-or-region） */
  empty?: SchemaInput;
}

export interface HtmlSchema extends BaseSchema {
  type: 'html';
  /** 原始 HTML 字符串（默认经 DOMPurify sanitize） */
  content?: string;
  /** 是否启用 sanitize，默认 true；false 为显式 trusted 逃生口（调用方自负） */
  sanitize?: boolean;
  /** 空态（value-or-region） */
  empty?: SchemaInput;
}

// ───────────────────────────── W2a 数据组合组 ─────────────────────────────

export type CardsSelectionMode = 'single' | 'multiple' | 'none';

export interface CardsResponsiveColumns extends SchemaObject {
  /** Column count for the small-screen bucket (viewport < 768px). Defaults to 1 when unset. */
  sm?: number;
  /** Column count for the large-screen bucket (viewport ≥ 768px). Falls back to `lg` then 3. */
  md?: number;
  /** Column count for the large-screen bucket (viewport ≥ 768px). Falls back to `md` then 3. */
  lg?: number;
}

/**
 * Page-mode pagination configuration (M3 plan 2026-11-27-mmr-m3 Phase 2). Cards
 * renders no pagination UI of its own — the driver is whoever writes the scope
 * state (a host footer, an action). `mode` is intentionally absent: cards
 * slices by page only; cumulative/infinite collection semantics are not part
 * of the cards contract (authored `mode` is an unknown-property diagnostic).
 */
export interface CardsPaginationConfig extends SchemaObject {
  /** Opt-in gate. When falsy, cards renders all items (no slicing) — the pre-M3 standalone behavior. */
  enabled?: boolean;
  /** Items per page. Defaults to 10 (list pagination parity). */
  pageSize?: number;
  /** 1-based current page seed for local/controlled ownership. Defaults to 1. */
  currentPage?: number;
  /** Total item count used for page clamping. Defaults to items.length. */
  total?: number;
}

export interface CardsSchema extends BaseSchema {
  type: 'cards';
  /**
   * 唯一集合字段：卡片集合数据数组（表达式值绑定，从 scope 读取）。
   * M3 dual-source channel: when the template declares NO items (the CRUD
   * carrier case), rows arrive reactively through the `$crud.rows` scope
   * binding. Authored items always win when present.
   */
  items?: SchemaValue;
  /**
   * 卡片网格列数。`number` → 全断点统一列数；`{ sm?, md?, lg? }` → per-breakpoint（经 `useIsMobile()`
   * 派生：< 768 → `sm`，≥ 768 → `lg ?? md`）。缺省（undefined）= 原默认行为（mobile 1 / sm 2 / lg 3，
   * 由 Tailwind `sm:grid-cols-2 lg:grid-cols-3` 表达）。
   */
  columns?: number | CardsResponsiveColumns;
  /** 单卡片模板 region（运行在每条记录的 item/index 作用域内） */
  card?: SchemaInput;
  /** 空态（value-or-region） */
  empty?: SchemaInput | string;
  /** 单项 key 字段，缺省按 index 派生 */
  keyField?: string;
  /** 选择模式：none 禁用、single 互斥、multiple 累积（选择为 local controlled state，renderer 自维护） */
  selectionMode?: CardsSelectionMode;
  /**
   * Page-mode pagination configuration. Opt-in via `pagination.enabled`;
   * interaction state lives per `paginationOwnership` (defaults 'local').
   * Cards renders no pagination UI — the page advances by scope/action writes
   * (CRUD carrier: the crud footer writes the shared scope path).
   */
  pagination?: CardsPaginationConfig;
  /** Where pagination interaction state lives: local = seeded state, controlled = pure view of `pagination.currentPage`, scope = read `paginationStatePath`. */
  paginationOwnership?: OwnershipMode;
  /** Scope path holding `{ currentPage, pageSize }` (scope ownership). */
  paginationStatePath?: string;
  onItemClick?: ActionSchema | ActionSchema[];
  onSelectionChange?: ActionSchema | ActionSchema[];
}

export type AlertLevel = 'info' | 'success' | 'warning' | 'error' | 'danger';

export interface AlertSchema extends BaseSchema {
  type: 'alert';
  /** 反馈级别，映射视觉变体，默认 'info' */
  level?: AlertLevel;
  /** 自定义图标（lucide 图标名），缺省按 level 派生 */
  icon?: string;
  /** 是否可关闭，默认 false */
  closable?: boolean;
  /** 标题（value-or-region） */
  title?: SchemaInput;
  /** 主要反馈内容（value-or-region） */
  body?: SchemaInput;
  /** 可选操作区 region */
  actions?: SchemaInput;
  onClose?: ActionSchema | ActionSchema[];
}

// ───────────────────────────── W3c 值映射组 ─────────────────────────────

export interface MappingSchema extends BaseSchema {
  type: 'mapping';
  /** 待映射的值（可来自表达式） */
  value?: SchemaValue;
  /** 映射表：键为值的字符串形式，值为命中后的展示结果（文本/badge 片段） */
  map?: Record<string, SchemaValue>;
  /** 未命中时优先显示的默认标签 */
  defaultLabel?: string;
  /** 值为空或未命中且无 defaultLabel 时的占位文本 */
  placeholder?: string;
  /** Dynamically-loaded map source. When an expression resolves to a map object
   * (Record<string, unknown>), its entries merge with the static `map` array,
   * with source entries winning on key conflict ("loader wins" precedence). */
  source?: import('@nop-chaos/flux-core').SchemaValue;
  /** 命中项的可选模板区（命中时经 item region 渲染，替代 map 查找的纯文本） */
  item?: SchemaInput;
}

export type StatusLevel =
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'default'
  | 'processing'
  | 'pending'
  | 'inactive';

export interface StatusSchema extends BaseSchema {
  type: 'status';
  /** 业务状态值（可来自表达式/source） */
  value?: SchemaValue;
  /** 状态值→展示文本映射表 */
  labelMap?: Record<string, SchemaValue>;
  /** 状态值→语义级别映射表（投影到 Badge 语义色） */
  levelMap?: Record<string, SchemaValue>;
  /** 状态值→图标名映射表（lucide 图标名） */
  iconMap?: Record<string, SchemaValue>;
  /** 值为空或未命中时的占位文本 */
  placeholder?: string;
}

/**
 * Plan 785 — amount-in-words: read-only financial uppercase display
 * (zh-CN 人民币大写). Value is converted via the shared `amountInWords`
 * utility in flux-core; non-finite/non-numeric input renders empty.
 */
export interface AmountInWordsSchema extends BaseSchema {
  type: 'amount-in-words';
  /** 金额（number 或 numeric string；可来自表达式/source） */
  value?: SchemaValue;
  /** 值为空或不可数值化时的占位文本 */
  placeholder?: string;
}

// ───────────────────────────── W4a 多媒体组 ─────────────────────────────

export interface AudioSchema extends BaseSchema {
  type: 'audio';
  /** 音频资源地址（可来自表达式/source） */
  src?: string;
  /** 封面地址（音频无视频帧，poster 作为视觉封面） */
  poster?: string;
  /** 自动播放（受浏览器自动播放策略约束） */
  autoPlay?: boolean;
  /** 循环播放 */
  loop?: boolean;
  /** 显示原生控件，默认 true */
  controls?: boolean;
  /** 文本替代轨（章节/描述；音频本体无字幕轨，但章节/元数据轨合法） */
  tracks?: MediaTrackSchema[];
  // `title` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
  onLoadError?: ActionSchema | ActionSchema[];
}

export interface VideoSchema extends BaseSchema {
  type: 'video';
  /** 视频资源地址（可来自表达式/source） */
  src?: string;
  /** 封面地址（播放前展示的预览帧） */
  poster?: string;
  /** 自动播放（受浏览器自动播放策略约束） */
  autoPlay?: boolean;
  /** 循环播放 */
  loop?: boolean;
  /** 显示原生控件，默认 true */
  controls?: boolean;
  /** 静音播放（仅 video：autoplay 场景常需 muted 才能生效） */
  muted?: boolean;
  /** 视频宽度（数字单位 px，字符串支持任意 CSS 单位） */
  width?: number | string;
  /** 视频高度（数字单位 px，字符串支持任意 CSS 单位） */
  height?: number | string;
  /** 字幕/音轨（WCAG 1.2.2 captions 能力；渲染为 <track> 子元素） */
  tracks?: MediaTrackSchema[];
  // `title` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
  onLoadError?: ActionSchema | ActionSchema[];
}

export interface MediaTrackSchema extends SchemaObject {
  /** track 类型：captions / subtitles / descriptions / chapters / metadata */
  kind: 'captions' | 'subtitles' | 'descriptions' | 'chapters' | 'metadata';
  /** track 资源地址（WebVTT 等） */
  src: string;
  /** 语言标签（BCP 47） */
  srcLang?: string;
  /** 供用户代理展示的标题 */
  label?: string;
  /** 默认启用该 track */
  default?: boolean;
}

export interface CarouselItemSchema extends SchemaObject {
  /** 轮播项媒体地址（图片/视频） */
  image?: string;
  /** 轮播项标题 */
  title?: string;
  /** 轮播项说明文字 */
  caption?: string;
}

export interface CarouselSchema extends BaseSchema {
  type: 'carousel';
  /** 轮播项集合（每项可带 image / title / caption） */
  items?: CarouselItemSchema[];
  /** 自动轮播 */
  autoPlay?: boolean;
  /** 自动轮播间隔（毫秒），默认 5000 */
  interval?: number;
  /** 循环（末尾回到开头） */
  loop?: boolean;
  /** 显示前后切换控件，默认 true */
  controls?: boolean;
  /** 显示底部指示点，默认 true */
  indicators?: boolean;
  onChange?: ActionSchema | ActionSchema[];
}

export type QrCodeLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrCodeSchema extends BaseSchema {
  type: 'qrcode';
  /** 待编码的值（可来自表达式/source） */
  value?: SchemaValue;
  /** 二维码尺寸（px），默认 128 */
  size?: number;
  /** 纠错等级 L/M/Q/H，默认 M */
  level?: QrCodeLevel;
  /** 前景色（深色模块），默认 #000 */
  foreground?: string;
  /** 背景色（浅色模块），默认 #fff */
  background?: string;
  /** 加载/生成失败回调（与 image/audio/video 家族一致，触发后显示失败占位） */
  onLoadError?: ActionSchema | ActionSchema[];
  // `label` 继承 BaseSchema（string）；renderer definition 用 value-or-region 规则。
}
