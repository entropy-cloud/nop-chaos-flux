import type {
  ActionSchema,
  ActionShapeFields,
  BaseSchema,
  BoundFieldSchemaBase,
  HiddenFieldPolicy,
  SchemaObject,
  SchemaValue,
  SourceSchema,
  ValidationRule,
} from '@nop-chaos/flux-core';

export type FormCrossFieldRuleKind = Extract<
  ValidationRule['kind'],
  'equalsField' | 'notEqualsField'
>;

export interface FormCrossFieldRule extends SchemaObject {
  rule: FormCrossFieldRuleKind;
  field: string;
  target: string;
  message?: string;
}

/**
 * Configuration shape for on-demand tree sources (lazy children / remote search).
 *
 * Stored without `type: 'source'` so the runtime source-prop auto-resolver does
 * NOT pick it up. Renderers reconstruct a full {@link SourceSchema} via
 * `{ type: 'source', ...config }` immediately before invoking
 * `helpers.executeSource(...)`. This keeps the request path on the data-source
 * runtime (X3 §1/§3 — no component-level api shortcut) while preserving the
 * descriptor for on-demand, parameterised invocation.
 */
export interface TreeSourceConfig extends ActionShapeFields {
  formula?: SchemaValue;
}

export interface SelectOptionSchema {
  [key: string]: import('@nop-chaos/flux-core').SchemaValue;
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
  disabledTip?: string;
}

export type SelectOptionsValue = SelectOptionSchema[] | SourceSchema;

export interface SelectOptionGroup {
  [key: string]: import('@nop-chaos/flux-core').SchemaValue;
  label: string;
  options: SelectOptionSchema[];
}

export interface InputSchema extends BoundFieldSchemaBase {
  placeholder?: string;
  inputMode?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  prefix?: string;
  suffix?: string;
  clearable?: boolean;
  trimContents?: boolean;
  showCounter?: boolean;
  nativeAutoComplete?: string;
  revealPassword?: boolean;
  showStrength?: boolean;
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
  suggestSource?: string;
  suggestDebounce?: number;
  suggestTrigger?: 'input' | 'focus' | 'manual';
  suggestMinInputLength?: number;
  suggestTemplate?: BaseSchema[];
  suggestEmpty?: string;
}

export interface HiddenSchema extends BoundFieldSchemaBase {
  type: 'hidden';
  value?: string | number | boolean;
  hiddenFieldPolicy?: HiddenFieldPolicy;
}

export interface FormSchema extends BaseSchema {
  type: 'form';
  body?: BaseSchema[];
  actions?: BaseSchema[];
  data?: Record<string, any>;
  mode?: 'normal' | 'horizontal' | 'inline';
  labelAlign?: 'top' | 'left' | 'right';
  labelWidth?: string | number;
  gap?: number | string;
  statusPath?: string;
  valuesPath?: string;
  autoInit?: boolean;
  initAction?: ActionSchema | ActionSchema[];
  loadAction?: ActionSchema | ActionSchema[];
  autoLoad?: boolean;
  submitAction?: ActionSchema | ActionSchema[];
  onSubmitSuccess?: ActionSchema | ActionSchema[];
  onSubmitError?: ActionSchema | ActionSchema[];
  onValidateError?: ActionSchema | ActionSchema[];
  /**
   * Submit scope. Determines whether this form's submit also triggers the
   * enclosing surface's `onSubmitSuccess` / `onSubmitError` callback.
   *
   * - `'local'` (default): only fires this form's own lifecycle handlers.
   * - `'surface'`: also fires the enclosing surface's lifecycle callbacks
   *   (dispatched in owner ctx).
   *
   * Current implementation:
   * - Default is `'local'`; authors must explicitly declare `'surface'` to
   *   trigger surface callbacks. There is **no single-form auto-promotion**.
   * - No compile-time or runtime validation that at most one form per
   *   surface declares `'surface'` — if multiple forms do, each submit fires
   *   the same callback. Business must ensure only the primary form opts in.
   *
   * See `docs/architecture/surface-lifecycle-callbacks.md` §Form Submit Scope.
   */
  submitScope?: 'local' | 'surface';
  /**
   * AMIS-parity submit target: deliver this form's values to the named
   * component (typically a crud) instead of (or alongside) `submitAction`.
   * Resolution goes through the component registry (`id` or `name`); the
   * target's `querySubmit` capability receives `{ values }` and merges them
   * into its own query — the aside-filter-form → crud reload pattern.
   */
  target?: string;
  hiddenFieldPolicy?: HiddenFieldPolicy;
  bodyClassName?: string;
  actionsClassName?: string;
  columnCount?: number;
  submitOnChange?: boolean;
  preventEnterSubmit?: boolean;
  autoFocus?: boolean;
  scrollToFirstError?: boolean;
  static?: boolean | string;
  rules?: FormCrossFieldRule[];
}

export type { FieldsetSchema } from './renderers/fieldset.js';

export interface SelectSchema extends InputSchema {
  options?: SelectOptionsValue;
  groups?: SelectOptionGroup[];
  dict?: string;
  multiple?: boolean;
  searchable?: boolean;
  clearable?: boolean;
  filterOption?: boolean | { ignoreCase?: boolean };
  searchPlaceholder?: string;
  noResultsText?: string;
  noMatchText?: string;
  virtual?: boolean;
  optionTemplate?: BaseSchema[];
  /** On-demand action schema for remote search. When `searchable` AND `searchSource`
   * are both set, typing triggers a debounced (300ms) action dispatch with
   * `${searchQuery}` available in scope/args. Results merge with local options
   * per `searchMergeMode`. When undefined, `searchable` falls back to local
   * substring filtering (backward compatible). */
  searchSource?: ActionSchema;
  /** How remote search results merge with local options:
   * `'append'` (default) — remote results are appended to local options;
   * `'replace'` — remote results replace local options entirely while search is active. */
  searchMergeMode?: 'append' | 'replace';
}

export interface TextareaSchema extends InputSchema {
  rows?: number;
  minRows?: number;
  maxRows?: number;
}

export interface RadioGroupSchema extends InputSchema {
  options?: SelectOptionsValue;
  /** Dictionary name resolved through `env.loadDict` (same semantics as `select.dict`). */
  dict?: string;
  direction?: 'horizontal' | 'vertical';
}

export interface CheckboxGroupSchema extends InputSchema {
  options?: SelectOptionsValue;
  /** Dictionary name resolved through `env.loadDict` (same semantics as `select.dict`). */
  dict?: string;
  checkAll?: boolean;
  maxSelected?: number;
  minSelected?: number;
  direction?: 'horizontal' | 'vertical';
}

export interface InputTreeSchema extends InputSchema {
  type: 'input-tree';
  options?: SelectOptionsValue;
  treeMode?: 'normal' | 'radio' | 'checkbox';
  childrenKey?: string;
  labelField?: string;
  valueField?: string;
  cascade?: boolean;
  searchable?: boolean;
  onlyLeaf?: boolean;
  showPathLabel?: boolean;
  enableNodePath?: boolean;
  pathSeparator?: string;
  /**
   * Show a clear affordance next to the tree while a selection exists.
   * Single-select clears to `undefined`, multi-select to `[]`.
   * Mirrors `TreeSelectSchema.clearable` (opt-in).
   */
  clearable?: boolean;
  /**
   * Number of visible (flattened) tree options at which to switch from full
   * rendering to virtualised rendering via `@tanstack/react-virtual`. Defaults
   * to `100` (matching `select`). Set to `0` to disable virtualisation.
   */
  virtualThreshold?: number;
  /**
   * On-demand source descriptor for lazy child loading. When a node is marked
   * `deferChildren: true` (see `TreeOptionRecord`), expanding it triggers an
   * `executeSource` call with this descriptor. The descriptor's request may
   * reference `${expandedNodeValue}` in `args`/`api.data` to fetch the right
   * children. When undeclared, `deferChildren` nodes degrade to no children
   * (dev schema warn).
   */
  childrenSource?: TreeSourceConfig;
  /**
   * On-demand source descriptor for remote search. When `searchable: true` AND
   * `searchSource` is declared, the query (debounced) drives an
   * `executeSource` call whose result replaces `options`. The descriptor's
   * request may reference `${searchQuery}`. When undeclared, `searchable`
   * falls back to local substring filtering (backward compat).
   */
  searchSource?: TreeSourceConfig;
}

export interface TreeSelectSchema extends InputSchema {
  type: 'tree-select';
  options?: SelectOptionsValue;
  treeMode?: 'normal' | 'radio' | 'checkbox';
  childrenKey?: string;
  labelField?: string;
  valueField?: string;
  cascade?: boolean;
  searchable?: boolean;
  onlyLeaf?: boolean;
  showPathLabel?: boolean;
  enableNodePath?: boolean;
  pathSeparator?: string;
  clearable?: boolean;
  placeholder?: string;
  /** @see InputTreeSchema.virtualThreshold */
  virtualThreshold?: number;
  /** @see InputTreeSchema.childrenSource */
  childrenSource?: TreeSourceConfig;
  /** @see InputTreeSchema.searchSource */
  searchSource?: TreeSourceConfig;
}

export interface CheckboxSchema extends InputSchema {
  option?: {
    label: string;
    value?: string | boolean;
  };
  trueValue?: SchemaValue;
  falseValue?: SchemaValue;
  /** Visual shape of the control (default 'square'). 'circle' renders a circular checkbox. */
  shape?: 'square' | 'circle';
}
export interface SwitchSchema extends InputSchema {
  option?: {
    onLabel?: string;
    offLabel?: string;
  };
  trueValue?: SchemaValue;
  falseValue?: SchemaValue;
}

/**
 * Button-group styled single/multiple select field (AMIS button-group-select).
 * Implemented in `button-group-select-renderer.tsx`; registered in
 * `renderers/input.tsx` (`inputRendererDefinitions`).
 */
export interface ButtonGroupSelectSchema extends InputSchema {
  type: 'button-group-select';
  options?: SelectOptionsValue;
  multiple?: boolean;
  direction?: 'horizontal' | 'vertical';
  /** Dictionary name resolved through `env.loadDict` (same semantics as `select.dict`). */
  dict?: string;
}

export interface TagListSchema extends InputSchema {
  tags?: string[];
}

export interface KeyValueSchema extends InputSchema {
  addLabel?: string;
  uniqueKeys?: boolean | { message?: string };
  minItems?: number;
  maxItems?: number;
}

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
}

export interface ArrayEditorSchema extends InputSchema {
  itemLabel?: string;
  minItems?: number;
  maxItems?: number;
}

export interface ArrayEditorItem {
  id: string;
  value: string;
}

export interface InputNumberSchema extends BoundFieldSchemaBase {
  type: 'input-number';
  placeholder?: string;
  inputMode?: string;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  precisionMode?: 'round' | 'truncate' | 'ceil' | 'floor';
  prefix?: string;
  suffix?: string;
  showStepper?: boolean;
  keyboard?: boolean;
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
}

export interface InputDateSchema extends BoundFieldSchemaBase {
  type: 'input-date';
  placeholder?: string;
  valueFormat?: string;
  displayFormat?: string;
  minDate?: string;
  maxDate?: string;
  utc?: boolean;
  clearable?: boolean;
}

export interface InputDatetimeSchema extends BoundFieldSchemaBase {
  type: 'input-datetime';
  placeholder?: string;
  valueFormat?: string;
  displayFormat?: string;
  timeFormat?: string;
  minDate?: string;
  maxDate?: string;
  utc?: boolean;
  clearable?: boolean;
  /** Sundial-style hour/minute steppers（±hourStep / ±minuteStep，循环步进）。默认 false（数字输入框）。 */
  steppers?: boolean;
  /** 小时步进量，0-23 循环（默认 1）。 */
  hourStep?: number;
  /** 分钟步进量，0-59 循环（默认 5）。 */
  minuteStep?: number;
}

export interface InputTimeSchema extends BoundFieldSchemaBase {
  type: 'input-time';
  placeholder?: string;
  valueFormat?: string;
  displayFormat?: string;
  minTime?: string;
  maxTime?: string;
  clearable?: boolean;
  /** Sundial-style hour/minute steppers（±hourStep / ±minuteStep，循环步进）。默认 false（原生 time input）。 */
  steppers?: boolean;
  /** 小时步进量，0-23 循环（默认 1）。 */
  hourStep?: number;
  /** 分钟步进量，0-55 循环（默认 5）。 */
  minuteStep?: number;
}

export type DateRangePresetRelative =
  | 'today'
  | 'yesterday'
  | 'last7days'
  | 'last30days'
  | 'thisMonth'
  | 'lastMonth';

export interface DateRangePresetSchema extends SchemaObject {
  label: string;
  value: { start: string; end: string } | { relative: DateRangePresetRelative };
}

export interface DateRangeSchema extends BoundFieldSchemaBase {
  type: 'date-range';
  placeholder?: string;
  rangeKind?: 'date' | 'datetime' | 'time';
  valueFormat?: string;
  displayFormat?: string;
  delimiter?: string;
  minDate?: string;
  maxDate?: string;
  utc?: boolean;
  clearable?: boolean;
  shortcuts?: Array<{ label: string; start: string; end: string }>;
  /** 相对时间预设（BI）：绝对区间或相对档位，选中后解析为绝对区间写入值。 */
  presets?: DateRangePresetSchema[];
}

/**
 * Period input family (W3d). Month/quarter/year share a single canonical owner
 * per kind and distinguish single-value vs range via `selectionMode` — no
 * second `*-range` canonical type (design §2/§12).
 */
export interface InputPeriodSchema extends BoundFieldSchemaBase {
  type: 'input-month' | 'input-quarter' | 'input-year';
  placeholder?: string;
  /** `single` (default) emits one period value; `range` emits delimiter-joined start,end. */
  selectionMode?: 'single' | 'range';
  valueFormat?: string;
  displayFormat?: string;
  delimiter?: string;
  minDate?: string;
  maxDate?: string;
  clearable?: boolean;
  shortcuts?: Array<{ label: string; start: string; end: string }>;
}

export interface MarkdownEditorSchema extends BoundFieldSchemaBase {
  type: 'markdown-editor';
  placeholder?: string;
  /**
   * Editor view layout. Named `viewMode` (not `mode`) because
   * `BoundFieldSchemaBase.mode` is reserved for field layout (normal/horizontal).
   * split (default): side-by-side edit+preview; edit: editor only; preview: preview only.
   */
  viewMode?: 'split' | 'edit' | 'preview';
  /** Show the markdown syntax toolbar. Defaults to `true`. */
  toolbar?: boolean;
}

/**
 * Missing-components L1 form atoms (plan 503): slider / rating / input-color.
 * All three are scalar bound fields reusing the shared bound-field base
 * (name/label/readOnly/required/…) and the shared validate/hiddenFieldPolicy
 * contract; type names follow the amis-baseline-matrix L1 flip (2026-09-25).
 */
export interface SliderSchema extends BoundFieldSchemaBase {
  type: 'slider';
  min?: number;
  max?: number;
  /** Strictly positive; `<= 0` falls back to `1` at runtime. */
  step?: number;
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
}

export interface RatingSchema extends BoundFieldSchemaBase {
  type: 'rating';
  /** Star count. Defaults to `5`; clamped to `>= 1`. */
  count?: number;
  allowHalf?: boolean;
  allowClear?: boolean;
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
}

export interface InputColorSchema extends BoundFieldSchemaBase {
  type: 'input-color';
  /** Commit format: `#rrggbb` (default, alpha dropped) or `rgba(r, g, b, a)`. Named `valueFormat` (date-family precedent) because `BoundFieldSchemaBase.format` is value validation. */
  valueFormat?: 'hex' | 'rgba';
  /** Preset swatches shown above the free-form input (hex/rgba strings). */
  presetColors?: string[];
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
}

export { type InputSignatureSchema } from './schemas-signature.js';
export { type VerificationCodeSchema } from './schemas-verification.js';
export { type CronEditorSchema } from './schemas-cron.js';

export {
  type DepartmentSelectSchema,
  type OrgNode,
  type OrgNodePage,
  type OrgSelectSchema,
  type UserSelectSchema,
} from './schemas-org.js';
