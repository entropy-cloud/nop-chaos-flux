import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type {
  PageSchema,
  ContainerSchema,
  FlexSchema,
  TextSchema,
  ButtonSchema,
  IconSchema,
  BadgeSchema,
  DialogSchema,
  DrawerSchema,
  CommandPaletteSchema,
  TabsSchema,
  FragmentSchema,
  LoopSchema,
  RecurseSchema,
  ScopeDebugSchema,
} from './schemas.js';

/**
 * M1a Phase 5 spike (plan 2026-11-22-mmr-m1a-metamodel-core-plan):
 * `fields[]` → `slots: Record<SlotKey<S>, Slot>` type-level trial for the
 * basic package. Each record is the hand-converted slot view of the
 * corresponding definition's fields; typecheck measures (a) explicit-slot
 * counts, (b) schema keys missing from TS interfaces, (c) renderers needing
 * Partial whitelists. Runtime definitions still carry `fields` — compiler
 * consumption of the slots form is M1b.
 *
 * Measured results (typecheck-driven, red/green verified):
 * - Formula revision: `SchemaObject` carries `[key: string]: SchemaValue`,
 *   so the roadmap's plain `keyof` SlotKey collapsed to `never` (Record
 *   accepted anything). SlotKey now strips the index signature on both
 *   sides (NamedSchemaKeys); with it, TS2353/TS2739/TS2561 all bite.
 * - Zero missing keys (no TS2739) after the two strips below: fields ≡
 *   named schema keys for all 15 definitions.
 * - Generic-key overrides stripped (BaseSchema named keys excluded by the
 *   formula, yet definitions declare real contracts on them):
 *   `title`(page/dialog/drawer/tabs), `name`(text), `label`(button/
 *   keyboard) — 7 members. M1b needs a generic-key override channel.
 * - Interface-incomplete keys stripped (field exists, interface lacks it):
 *   flex `body`, button `onClick`, tabs `onChange`, dialog/drawer `onOpen`
 *   dialog/drawer `onClose` (6 members across 5 definitions). Event keys (COMMON_EVENT_FIELDS /
 *   `onOpen`) and the flex region key are absent from schema interfaces.
 * - Meta-key contract overrides: button declares `disabled` twice (a meta
 *   declaration and a prop declaration carrying the contract); `disabled` is
 *   a MetaKey excluded from SlotKey, so its prop contract needs the same
 *   generic-key override channel as title/name/label.
 * - Zero Partial whitelists needed for Record coverage itself.
 */

const pageSlots: Record<SlotKey<PageSchema>, Slot> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  aside: { key: 'aside', kind: 'region', regionKey: 'aside' },
  extra: { key: 'extra', kind: 'region', regionKey: 'extra' },
  breadcrumb: { key: 'breadcrumb', kind: 'prop', shape: {"kind": "array", "item": {"kind": "unknown"}}, authoring: {"displayName": "Breadcrumb", "description": "Page-header breadcrumb entries ({ label, href? }); accepts an array or an expression resolving to one. Rendered above the title row; malformed entries are skipped.", "editorType": "expression"} },
  data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
  subTitle: { key: 'subTitle', kind: 'prop', shape: { kind: 'unknown' } },
  remark: { key: 'remark', kind: 'prop', shape: { kind: 'unknown' } },
  asidePosition: { key: 'asidePosition', kind: 'prop', shape: { kind: 'unknown' } },
  asideResizable: { key: 'asideResizable', kind: 'prop', shape: { kind: 'unknown' } },
  asideMinWidth: { key: 'asideMinWidth', kind: 'prop', shape: { kind: 'unknown' } },
  asideMaxWidth: { key: 'asideMaxWidth', kind: 'prop', shape: { kind: 'unknown' } },
  asideSticky: { key: 'asideSticky', kind: 'prop', shape: { kind: 'unknown' } },
  modalContainer: { key: 'modalContainer', kind: 'prop', shape: { kind: 'unknown' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  asideClassName: { key: 'asideClassName', kind: 'prop', shape: { kind: 'unknown' } },
  bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: { kind: 'unknown' } },
  headerClassName: { key: 'headerClassName', kind: 'prop', shape: { kind: 'unknown' } },
  footerClassName: { key: 'footerClassName', kind: 'prop', shape: { kind: 'unknown' } },
  toolbarClassName: { key: 'toolbarClassName', kind: 'prop', shape: { kind: 'unknown' } },
  footerFixed: { key: 'footerFixed', kind: 'prop', shape: { kind: 'unknown' } },
};

const containerSlots: Record<SlotKey<ContainerSchema>, Slot> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  direction: { key: 'direction', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "row"}, {"kind": "literal", "value": "column"}]}, authoring: {"displayName": "Direction", "description": "Container axis. \"col\" (amis short form) is rejected at compile time; use \"column\".", "editorType": "select", "defaultValue": "row"} },
  wrap: { key: 'wrap', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Wrap", "editorType": "switch"} },
  align: { key: 'align', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "start"}, {"kind": "literal", "value": "center"}, {"kind": "literal", "value": "end"}, {"kind": "literal", "value": "stretch"}]}, authoring: {"displayName": "Align", "editorType": "select", "defaultValue": "stretch"} },
  gap: { key: 'gap', kind: 'prop', shape: { kind: 'unknown' } },
  responsiveDirection: { key: 'responsiveDirection', kind: 'prop', shape: { kind: 'unknown' } },
  responsiveWrap: { key: 'responsiveWrap', kind: 'prop', shape: { kind: 'unknown' } },
  bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: { kind: 'unknown' } },
  headerClassName: { key: 'headerClassName', kind: 'prop', shape: { kind: 'unknown' } },
  footerClassName: { key: 'footerClassName', kind: 'prop', shape: { kind: 'unknown' } },
  onClick: { key: 'onClick', kind: 'event', payload: {"kind": "object", "fields": {"type": {"kind": "string"}, "nativeEvent": {"kind": "unknown"}, "currentTarget": {"kind": "unknown"}, "target": {"kind": "unknown"}}, "optional": ["nativeEvent", "currentTarget", "target"]}, authoring: {"displayName": "Click", "description": "Runs when the container root is activated."} },
};

const flexSlots: Record<SlotKey<FlexSchema>, Slot> = {
  direction: { key: 'direction', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "row"}, {"kind": "literal", "value": "column"}, {"kind": "literal", "value": "row-reverse"}, {"kind": "literal", "value": "column-reverse"}]}, authoring: {"displayName": "Direction", "description": "Flex axis. Invalid values (e.g. \"col\") silently degrade at runtime \u2014 schema-level contract catches typos at compile time.", "editorType": "select", "defaultValue": "row"} },
  wrap: { key: 'wrap', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Wrap", "description": "Whether children wrap to the next line (flex-wrap).", "editorType": "switch"} },
  align: { key: 'align', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "start"}, {"kind": "literal", "value": "center"}, {"kind": "literal", "value": "end"}, {"kind": "literal", "value": "stretch"}, {"kind": "literal", "value": "baseline"}]}, authoring: {"displayName": "Align (cross axis)", "editorType": "select", "defaultValue": "stretch"} },
  justify: { key: 'justify', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "start"}, {"kind": "literal", "value": "center"}, {"kind": "literal", "value": "end"}, {"kind": "literal", "value": "between"}, {"kind": "literal", "value": "around"}, {"kind": "literal", "value": "evenly"}]}, authoring: {"displayName": "Justify (main axis)", "editorType": "select", "defaultValue": "start"} },
  alignContent: { key: 'alignContent', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "start"}, {"kind": "literal", "value": "center"}, {"kind": "literal", "value": "end"}, {"kind": "literal", "value": "between"}, {"kind": "literal", "value": "around"}, {"kind": "literal", "value": "evenly"}, {"kind": "literal", "value": "stretch"}]}, authoring: {"displayName": "Align Content", "description": "Cross-axis distribution of multi-line flex lines.", "editorType": "select", "defaultValue": "stretch"} },
  gap: { key: 'gap', kind: 'prop', shape: { kind: 'unknown' } },
  responsiveDirection: { key: 'responsiveDirection', kind: 'prop', shape: { kind: 'unknown' } },
  responsiveWrap: { key: 'responsiveWrap', kind: 'prop', shape: { kind: 'unknown' } },
  onClick: { key: 'onClick', kind: 'event', payload: {"kind": "object", "fields": {"type": {"kind": "string"}, "nativeEvent": {"kind": "unknown"}, "currentTarget": {"kind": "unknown"}, "target": {"kind": "unknown"}}, "optional": ["nativeEvent", "currentTarget", "target"]}, authoring: {"displayName": "Click", "description": "Runs when the flex root is activated."} },
};

const textSlots: Record<SlotKey<TextSchema>, Slot> = {
  text: { key: 'text', kind: 'prop', shape: { kind: 'unknown' }, allowSource: true },
  body: { key: 'body', kind: 'prop', shape: { kind: 'unknown' } },
  tag: { key: 'tag', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "span"}, {"kind": "literal", "value": "p"}, {"kind": "literal", "value": "h1"}, {"kind": "literal", "value": "h2"}, {"kind": "literal", "value": "h3"}, {"kind": "literal", "value": "h4"}, {"kind": "literal", "value": "h5"}, {"kind": "literal", "value": "h6"}, {"kind": "literal", "value": "label"}, {"kind": "literal", "value": "div"}]}, authoring: {"displayName": "Tag", "description": "HTML tag wrapping the text. Defaults to \"span\".", "editorType": "select", "defaultValue": "span"} },
  copyable: { key: 'copyable', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Copyable", "description": "Whether the text exposes a copy-to-clipboard action.", "editorType": "switch"} },
  maxLine: { key: 'maxLine', kind: 'prop', shape: { kind: 'unknown' } },
  maxLineToggle: { key: 'maxLineToggle', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Max Line Toggle", "description": "Show a \"show more\" affordance when text exceeds maxLine.", "editorType": "switch"} },
};

const buttonSlots: Record<SlotKey<ButtonSchema>, Slot> = {
  variant: { key: 'variant', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "default"}, {"kind": "literal", "value": "primary"}, {"kind": "literal", "value": "destructive"}, {"kind": "literal", "value": "outline"}, {"kind": "literal", "value": "secondary"}, {"kind": "literal", "value": "ghost"}, {"kind": "literal", "value": "link"}, {"kind": "literal", "value": "info"}, {"kind": "literal", "value": "success"}, {"kind": "literal", "value": "warning"}, {"kind": "literal", "value": "danger"}, {"kind": "literal", "value": "light"}, {"kind": "literal", "value": "dark"}]}, authoring: {"displayName": "Variant", "editorType": "select", "defaultValue": "default"} },
  size: { key: 'size', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "default"}, {"kind": "literal", "value": "xs"}, {"kind": "literal", "value": "sm"}, {"kind": "literal", "value": "lg"}, {"kind": "literal", "value": "icon"}, {"kind": "literal", "value": "icon-xs"}, {"kind": "literal", "value": "icon-sm"}, {"kind": "literal", "value": "icon-lg"}]}, authoring: {"displayName": "Size", "editorType": "select", "defaultValue": "default"} },
  loading: { key: 'loading', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Loading", "description": "Shows a spinner and forces disabled. Accepts an expression string (subsumes amis loadingOn).", "editorType": "switch"} },
  icon: { key: 'icon', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Icon", "description": "Lucide icon name rendered before the label.", "editorType": "text"} },
  rightIcon: { key: 'rightIcon', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Right Icon", "description": "Lucide icon name rendered after the label.", "editorType": "text"} },
  tooltip: { key: 'tooltip', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Tooltip", "description": "Hover tooltip text shown when the button is enabled.", "editorType": "text"} },
  disabledTip: { key: 'disabledTip', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Disabled Tip", "description": "Tooltip text shown when the button is disabled (overrides tooltip).", "editorType": "text"} },
  tooltipPlacement: { key: 'tooltipPlacement', kind: 'prop', shape: { kind: 'unknown' } },
  countDown: { key: 'countDown', kind: 'prop', shape: { kind: 'unknown' } },
  countDownTpl: { key: 'countDownTpl', kind: 'prop', shape: { kind: 'unknown' } },
  countDownStorage: { key: 'countDownStorage', kind: 'prop', shape: { kind: 'unknown' } },
  href: { key: 'href', kind: 'prop', shape: { kind: 'unknown' } },
  target: { key: 'target', kind: 'prop', shape: { kind: 'unknown' } },
  rel: { key: 'rel', kind: 'prop', shape: { kind: 'unknown' } },
  block: { key: 'block', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Block", "description": "Renders the button at full width.", "editorType": "switch"} },
  active: { key: 'active', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Active", "description": "Toggle/pressed state. Adds data-active and aria-pressed.", "editorType": "switch"} },
};

const iconSlots: Record<SlotKey<IconSchema>, Slot> = {
  icon: { key: 'icon', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Icon", "description": "Lucide icon name (kebab-case).", "editorType": "text", "defaultValue": "star"} },
  size: { key: 'size', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "number"}, {"kind": "literal", "value": "sm"}, {"kind": "literal", "value": "md"}, {"kind": "literal", "value": "lg"}]}, authoring: {"displayName": "Size", "description": "Numeric pixel size (e.g. 24) or named token (sm/md/lg). Renderer falls back to 16 on invalid values.", "editorType": "text", "defaultValue": "md"} },
  color: { key: 'color', kind: 'prop', shape: { kind: 'unknown' } },
};

const badgeSlots: Record<SlotKey<BadgeSchema>, Slot> = {
  text: { key: 'text', kind: 'prop', shape: { kind: 'unknown' } },
  level: { key: 'level', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "info"}, {"kind": "literal", "value": "success"}, {"kind": "literal", "value": "warning"}, {"kind": "literal", "value": "danger"}]}, authoring: {"displayName": "Level", "description": "Semantic color level. Maps to bg-{level} tokens.", "editorType": "select", "defaultValue": "info"} },
};

const dialogSlots: Record<SlotKey<DialogSchema>, Slot> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  actions: { key: 'actions', kind: 'region', regionKey: 'actions' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  onConfirm: { key: 'onConfirm', kind: 'event', payload: {"kind": "object", "fields": {"surfaceId": {"kind": "string"}, "kind": {"kind": "string"}, "open": {"kind": "boolean"}}}, authoring: {"displayName": "Confirm", "description": "Runs when the user activates the auto-generated Confirm button (only fires when \"confirm\" is truthy and \"actions\" is omitted)."} },
  data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
  open: { key: 'open', kind: 'prop', shape: { kind: 'unknown' } },
  defaultOpen: { key: 'defaultOpen', kind: 'prop', shape: { kind: 'unknown' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  container: { key: 'container', kind: 'prop', shape: { kind: 'unknown' } },
  closeOnOutsideClick: { key: 'closeOnOutsideClick', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on outside click", "description": "Closes the dialog when the overlay is clicked. Defaults to true.", "editorType": "switch"} },
  draggable: { key: 'draggable', kind: 'prop', shape: { kind: 'unknown' } },
  allowFullscreen: { key: 'allowFullscreen', kind: 'prop', shape: { kind: 'unknown' } },
  closeOnEsc: { key: 'closeOnEsc', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on Esc", "description": "Closes the dialog when the Escape key is pressed. Defaults to true.", "editorType": "switch"} },
  size: { key: 'size', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "xs"}, {"kind": "literal", "value": "sm"}, {"kind": "literal", "value": "md"}, {"kind": "literal", "value": "lg"}, {"kind": "literal", "value": "xl"}, {"kind": "literal", "value": "full"}]}, authoring: {"displayName": "Size", "description": "Preset size token. The host maps the six tiers onto the surface geometry; \"full\" expands to 100vw/100vh (dialog) or 100% (drawer).", "editorType": "select"} },
  width: { key: 'width', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "string"}, {"kind": "number"}]}, authoring: {"displayName": "Width override", "description": "Explicit width (number = px, otherwise CSS length). Overrides the size-derived width when set.", "editorType": "text"} },
  height: { key: 'height', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "string"}, {"kind": "number"}]}, authoring: {"displayName": "Height override", "description": "Explicit height (number = px, otherwise CSS length). Overrides the size-derived height when set.", "editorType": "text"} },
  showCloseButton: { key: 'showCloseButton', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Show close button", "description": "Renders the top-right close affordance. Defaults to true.", "editorType": "switch"} },
  showMask: { key: 'showMask', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Show mask", "description": "Renders the surface overlay mask. Defaults to true.", "editorType": "switch"} },
  confirm: { key: 'confirm', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "boolean"}, {"kind": "string"}]}, authoring: {"displayName": "Confirm", "description": "When truthy and \"actions\" is omitted, auto-generates [Cancel][Confirm] buttons. Boolean true uses the i18n default; a string provides the confirm button label.", "editorType": "text"} },
  isolate: { key: 'isolate', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Scope isolation", "description": "When true, cuts off parent scope inheritance \u2014 the dialog body only sees own data. Defaults to false.", "editorType": "switch"} },
  bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Body className", "description": "className applied to DialogBody.", "editorType": "text"} },
  headerClassName: { key: 'headerClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Header className", "description": "className applied to DialogHeader.", "editorType": "text"} },
  footerClassName: { key: 'footerClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Footer className", "description": "className applied to DialogFooter.", "editorType": "text"} },
};

const drawerSlots: Record<SlotKey<DrawerSchema>, Slot> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  actions: { key: 'actions', kind: 'region', regionKey: 'actions' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  onConfirm: { key: 'onConfirm', kind: 'event', payload: {"kind": "object", "fields": {"surfaceId": {"kind": "string"}, "kind": {"kind": "string"}, "open": {"kind": "boolean"}}}, authoring: {"displayName": "Confirm", "description": "Runs when the user activates the auto-generated Confirm button (only fires when \"confirm\" is truthy and \"actions\" is omitted)."} },
  data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
  open: { key: 'open', kind: 'prop', shape: { kind: 'unknown' } },
  defaultOpen: { key: 'defaultOpen', kind: 'prop', shape: { kind: 'unknown' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  container: { key: 'container', kind: 'prop', shape: { kind: 'unknown' } },
  side: { key: 'side', kind: 'prop', shape: { kind: 'unknown' } },
  closeOnOutside: { key: 'closeOnOutside', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on outside click", "description": "Closes the drawer when the overlay is clicked. Defaults to true. Mirrors dialog closeOnOutsideClick (E2f asymmetric-bug fix).", "editorType": "switch"} },
  resizable: { key: 'resizable', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Resizable", "description": "Renders a resize handle on the drawer edge. Local state (resets on reopen).", "editorType": "switch"} },
  closeOnEsc: { key: 'closeOnEsc', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on Esc", "description": "Closes the drawer when the Escape key is pressed. Defaults to true.", "editorType": "switch"} },
  size: { key: 'size', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "xs"}, {"kind": "literal", "value": "sm"}, {"kind": "literal", "value": "md"}, {"kind": "literal", "value": "lg"}, {"kind": "literal", "value": "xl"}, {"kind": "literal", "value": "full"}]}, authoring: {"displayName": "Size", "description": "Preset size token. The host maps the six tiers onto the surface geometry; \"full\" expands to 100vw/100vh (dialog) or 100% (drawer).", "editorType": "select"} },
  width: { key: 'width', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "string"}, {"kind": "number"}]}, authoring: {"displayName": "Width override", "description": "Explicit width for left/right drawers (number = px, otherwise CSS length). Overrides the size-derived width.", "editorType": "text"} },
  height: { key: 'height', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "string"}, {"kind": "number"}]}, authoring: {"displayName": "Height override", "description": "Explicit height for top/bottom drawers (number = px, otherwise CSS length). Overrides the size-derived height.", "editorType": "text"} },
  showCloseButton: { key: 'showCloseButton', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Show close button", "description": "Renders the surface-level close affordance. Defaults to true.", "editorType": "switch"} },
  showMask: { key: 'showMask', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Show mask", "description": "Renders the surface overlay mask. Defaults to true.", "editorType": "switch"} },
  confirm: { key: 'confirm', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "boolean"}, {"kind": "string"}]}, authoring: {"displayName": "Confirm", "description": "When truthy and \"actions\" is omitted, auto-generates [Cancel][Confirm] buttons. Boolean true uses the i18n default; a string provides the confirm button label.", "editorType": "text"} },
  isolate: { key: 'isolate', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Scope isolation", "description": "When true, cuts off parent scope inheritance \u2014 the drawer body only sees own data. Defaults to false.", "editorType": "switch"} },
  bodyClassName: { key: 'bodyClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Body className", "description": "className applied to DrawerBody.", "editorType": "text"} },
  headerClassName: { key: 'headerClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Header className", "description": "className applied to DrawerHeader.", "editorType": "text"} },
  footerClassName: { key: 'footerClassName', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Footer className", "description": "className applied to DrawerFooter.", "editorType": "text"} },
};

const command_paletteSlots: Record<SlotKey<CommandPaletteSchema>, Slot> = {
  items: { key: 'items', kind: 'prop', shape: { kind: 'unknown' } },
  groups: { key: 'groups', kind: 'prop', shape: { kind: 'unknown' } },
  source: { key: 'source', kind: 'prop', shape: { kind: 'unknown' }, allowSource: true },
  placeholder: { key: 'placeholder', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Placeholder", "description": "Search input placeholder text. Defaults to the i18n \"search\" message.", "editorType": "text"} },
  shouldFilter: { key: 'shouldFilter', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Should Filter", "description": "cmdk built-in query filtering. Disable to drive items with schema expressions (external filtering). Defaults to true.", "editorType": "switch"} },
  emptyText: { key: 'emptyText', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Empty text", "description": "Empty state copy shown when no items match. Defaults to the i18n \"no results\" message.", "editorType": "text"} },
  hotkey: { key: 'hotkey', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Hotkey", "description": "Local invocation key binding, e.g. \"mod+k\". No-op on controlled palettes (open prop); no conflict arbitration \u2014 global keybindings are G-B2 scope.", "editorType": "text"} },
  open: { key: 'open', kind: 'prop', shape: { kind: 'unknown' } },
  defaultOpen: { key: 'defaultOpen', kind: 'prop', shape: { kind: 'unknown' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  container: { key: 'container', kind: 'prop', shape: { kind: 'unknown' } },
  closeOnEsc: { key: 'closeOnEsc', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on Esc", "description": "Closes the palette when the Escape key is pressed. Defaults to true.", "editorType": "switch"} },
  closeOnOutsideClick: { key: 'closeOnOutsideClick', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Close on outside click", "description": "Closes the palette when the overlay or outside area is pressed. Defaults to true.", "editorType": "switch"} },
  showMask: { key: 'showMask', kind: 'prop', shape: {"kind": "boolean"}, authoring: {"displayName": "Show mask", "description": "Renders the overlay mask. Defaults to true.", "editorType": "switch"} },
  onOpen: { key: 'onOpen', kind: 'event', payload: {"kind": "object", "fields": {"surfaceId": {"kind": "string"}, "kind": {"kind": "string"}, "open": {"kind": "boolean"}}}, authoring: {"displayName": "Open", "description": "Runs after the surface becomes open."} },
  onCommand: { key: 'onCommand', kind: 'event', payload: {"kind": "object", "fields": {"id": {"kind": "string"}, "item": {"kind": "unknown"}, "groupId": {"kind": "string"}}}, authoring: {"displayName": "Command", "description": "Runs when a command item is executed, after the palette closes (close-then-dispatch)."} },
  onClose: { key: 'onClose', kind: 'event', payload: { kind: 'object', fields: { surfaceId: { kind: 'string' }, kind: { kind: 'string' }, open: { kind: 'boolean' } } }, authoring: { displayName: 'Close', description: 'Runs after the surface becomes closed.' } },
};

const tabsSlots: Record<SlotKey<TabsSchema>, Slot> = {
  toolbar: { key: 'toolbar', kind: 'region', regionKey: 'toolbar' },
  items: { key: 'items', kind: 'prop', shape: {"kind": "array", "item": {"kind": "schema-definition", "fieldRules": {"title": {"kind": "region", "regionKey": "titleRegionKey", "params": ["item", "index", "key"]}, "body": {"kind": "region", "regionKey": "bodyRegionKey", "params": ["item", "index", "key"]}, "toolbar": {"kind": "region", "regionKey": "toolbarRegionKey", "params": ["item", "index", "key"]}, "disabled": "prop"}}}, authoring: {"displayName": "Items", "description": "Tab item collection. Each item carries title (region) / body / toolbar regions plus key/disabled flags.", "editorType": "object-array"} },
  value: { key: 'value', kind: 'prop', shape: { kind: 'unknown' } },
  defaultValue: { key: 'defaultValue', kind: 'prop', shape: { kind: 'unknown' } },
  valueOwnership: { key: 'valueOwnership', kind: 'prop', shape: { kind: 'unknown' } },
  valueStatePath: { key: 'valueStatePath', kind: 'prop', shape: { kind: 'unknown' } },
  statusPath: { key: 'statusPath', kind: 'prop', shape: { kind: 'unknown' } },
  mountOnEnter: { key: 'mountOnEnter', kind: 'prop', shape: { kind: 'unknown' } },
  unmountOnExit: { key: 'unmountOnExit', kind: 'prop', shape: { kind: 'unknown' } },
  orientation: { key: 'orientation', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "horizontal"}, {"kind": "literal", "value": "vertical"}]}, authoring: {"displayName": "Orientation", "editorType": "select", "defaultValue": "horizontal"} },
  variant: { key: 'variant', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "default"}, {"kind": "literal", "value": "line"}]}, authoring: {"displayName": "Variant", "editorType": "select", "defaultValue": "default"} },
  tabsMode: { key: 'tabsMode', kind: 'prop', shape: { kind: 'unknown' } },
  sidePosition: { key: 'sidePosition', kind: 'prop', shape: { kind: 'unknown' } },
  closable: { key: 'closable', kind: 'prop', shape: { kind: 'unknown' } },
  draggable: { key: 'draggable', kind: 'prop', shape: { kind: 'unknown' } },
  addable: { key: 'addable', kind: 'prop', shape: { kind: 'unknown' } },
  itemsOwnership: { key: 'itemsOwnership', kind: 'prop', shape: {"kind": "union", "anyOf": [{"kind": "literal", "value": "local"}, {"kind": "literal", "value": "controlled"}, {"kind": "literal", "value": "scope"}]}, authoring: {"displayName": "Items Ownership", "description": "Collection ownership axis for view management. local: component-session collection after the first management mutation; scope: mutations write back to itemsStatePath; controlled: mutations are refused.", "editorType": "select", "defaultValue": "local"} },
  itemsStatePath: { key: 'itemsStatePath', kind: 'prop', shape: {"kind": "string"}, authoring: {"displayName": "Items State Path", "description": "Scope read/write path for the tab item collection under itemsOwnership: 'scope'.", "editorType": "expression"} },
  contentClassName: { key: 'contentClassName', kind: 'prop', shape: { kind: 'unknown' } },
  toolbarClassName: { key: 'toolbarClassName', kind: 'prop', shape: { kind: 'unknown' } },
  onTabAdd: { key: 'onTabAdd', kind: 'event' },
  onTabClose: { key: 'onTabClose', kind: 'event' },
  onTabRename: { key: 'onTabRename', kind: 'event' },
  onTabMove: { key: 'onTabMove', kind: 'event' },
};

const fragmentSlots: Record<SlotKey<FragmentSchema>, Slot> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  data: { key: 'data', kind: 'prop', shape: { kind: 'unknown' } },
  isolate: { key: 'isolate', kind: 'prop', shape: { kind: 'unknown' } },
};

const loopSlots: Record<SlotKey<LoopSchema>, Slot> = {
  empty: { key: 'empty', kind: 'region', regionKey: 'empty' },
  items: { key: 'items', kind: 'prop', shape: { kind: 'unknown' } },
  itemName: { key: 'itemName', kind: 'prop', shape: { kind: 'unknown' } },
  indexName: { key: 'indexName', kind: 'prop', shape: { kind: 'unknown' } },
  keyName: { key: 'keyName', kind: 'prop', shape: { kind: 'unknown' } },
  itemData: { key: 'itemData', kind: 'prop', shape: { kind: 'unknown' }, lazyEval: true, params: ["item", "index", "key"] },
  keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
  body: { key: 'body', kind: 'region', params: ["item", "index"] },
};

const recurseSlots: Record<SlotKey<RecurseSchema>, Slot> = {
  items: { key: 'items', kind: 'prop', shape: { kind: 'unknown' } },
  itemName: { key: 'itemName', kind: 'prop', shape: { kind: 'unknown' } },
  indexName: { key: 'indexName', kind: 'prop', shape: { kind: 'unknown' } },
  keyName: { key: 'keyName', kind: 'prop', shape: { kind: 'unknown' } },
  itemData: { key: 'itemData', kind: 'prop', shape: { kind: 'unknown' }, lazyEval: true, params: ["item", "index", "key"] },
  keyBy: { key: 'keyBy', kind: 'prop', shape: { kind: 'unknown' } },
  maxDepth: { key: 'maxDepth', kind: 'prop', shape: { kind: 'unknown' } },
};

const scope_debugSlots: Record<SlotKey<ScopeDebugSchema>, Slot> = {
  defaultExpand: { key: 'defaultExpand', kind: 'prop', shape: { kind: 'unknown' } },
  dataPaths: { key: 'dataPaths', kind: 'prop', shape: { kind: 'unknown' } },
};

export const slotsSpike = {
  page: pageSlots,
  container: containerSlots,
  flex: flexSlots,
  text: textSlots,
  button: buttonSlots,
  icon: iconSlots,
  badge: badgeSlots,
  dialog: dialogSlots,
  drawer: drawerSlots,
  command_palette: command_paletteSlots,
  tabs: tabsSlots,
  fragment: fragmentSlots,
  loop: loopSlots,
  recurse: recurseSlots,
  scope_debug: scope_debugSlots,
};
