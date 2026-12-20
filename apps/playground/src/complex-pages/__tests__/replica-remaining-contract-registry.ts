/**
 * M1-WI15 remaining-pages / app-shell contract registry (see
 * docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md).
 *
 * Registered exceptions and frozen counts for the eight non-pilot replicas and
 * the playground shell. Registries may shrink with a conscious update, never
 * grow silently. No module-level mutable state: every value is a frozen literal.
 */

export type RemainingPageId =
  | 'antdpro'
  | 'bisheng'
  | 'cal'
  | 'deepseek'
  | 'landing'
  | 'linear'
  | 'pih'
  | 'stripe';

interface RemainingPageSkin {
  css: string;
  rootClass: string;
  dialogClass?: string;
}

export const REMAINING_PAGE_SKINS: Record<RemainingPageId, RemainingPageSkin> = {
  antdpro: { css: 'antdpro-replica/antdpro-replica.css', rootClass: 'adp-root', dialogClass: 'adp-dialog' },
  bisheng: { css: 'bisheng-replica/bisheng-replica.css', rootClass: 'bs-root' },
  cal: { css: 'cal-replica/cal-replica.css', rootClass: 'cal-root', dialogClass: 'cal-dialog' },
  deepseek: { css: 'complex-pages/deepseek-replica.css', rootClass: 'dsh-root' },
  landing: { css: 'landing-replica/landing-replica.css', rootClass: 'lp-root' },
  linear: { css: 'linear-replica/linear-replica.css', rootClass: 'ln-root', dialogClass: 'ln-dialog' },
  pih: { css: 'pih-replica/pih-replica.css', rootClass: 'pih-root', dialogClass: 'pih-dialog' },
  stripe: { css: 'stripe-replica/stripe-replica.css', rootClass: 'st-root', dialogClass: 'st-dialog' },
};

/** Additional in-scope files that are not replica page skins. */
export const SHELL_FILES = [
  'complex-pages/shared/replication.css',
  'styles.css',
  'styles-theme-utilities.css',
  'flow-designer-nodes.css',
];

/**
 * Shared base token names owned by theme-tokens. A page scope may only pin them
 * as a registered light-isolation set or a registered dark variant.
 */
export const SHARED_BASE_TOKENS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'secondary',
  'secondary-foreground',
  'border',
  'input',
  'ring',
  'primary',
  'primary-foreground',
  'destructive',
  'destructive-foreground',
  'radius',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-ring',
  'table-header-bg',
  'table-striped-bg',
  'table-hover-bg',
  'chart-1',
  'success',
  'warning',
  'info',
];

interface SharedTokenScopeEntry {
  file: string;
  selector: string;
  tokens: string[];
  count: number;
  owner: string;
  reason: string;
}

const ISOLATION_REASON =
  'light-only replica pins shadcn/table tokens so global dark cannot repaint it; kept unless computed-equal in every probed state/mode';

export const SHARED_TOKEN_SCOPE_REGISTRY: SharedTokenScopeEntry[] = [
  {
    file: 'bisheng-replica/bisheng-replica.css',
    selector: '.bs-root',
    tokens: ['accent', 'accent-foreground', 'background', 'border', 'card', 'card-foreground', 'foreground', 'input', 'muted', 'muted-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground', 'ring', 'secondary', 'secondary-foreground'],
    count: 17,
    owner: 'bisheng replica skin',
    reason: ISOLATION_REASON,
  },
  {
    file: 'cal-replica/cal-replica.css',
    selector: '.cal-root',
    tokens: ['accent', 'accent-foreground', 'background', 'border', 'card', 'card-foreground', 'foreground', 'input', 'muted', 'muted-foreground', 'popover', 'popover-foreground', 'secondary', 'secondary-foreground'],
    count: 14,
    owner: 'cal replica skin',
    reason: ISOLATION_REASON,
  },
  {
    file: 'cal-replica/cal-replica.css',
    selector: "html[data-mode='dark'] .cal-root",
    tokens: ['accent', 'accent-foreground', 'background', 'border', 'card', 'card-foreground', 'foreground', 'input', 'muted', 'muted-foreground', 'popover', 'popover-foreground', 'secondary', 'secondary-foreground'],
    count: 14,
    owner: 'cal replica skin',
    reason: 'documented dark token flip (cal-replica.css §1b, arm11 R4) unpins the light isolation for the in-page calendar',
  },
  {
    file: 'complex-pages/deepseek-replica.css',
    selector: '.dsh-root',
    tokens: ['destructive', 'warning'],
    count: 2,
    owner: 'deepseek harness replica skin',
    reason: 'page-scope semantic remap (D-P3) of destructive/warning; packages untouched',
  },
  {
    file: 'linear-replica/linear-replica.css',
    selector: '.ln-root',
    tokens: ['table-header-bg', 'table-hover-bg', 'table-striped-bg'],
    count: 3,
    owner: 'linear replica skin',
    reason: 'dark-only replica retunes the shared table tokens for contrast inside its dark surface',
  },
  {
    file: 'pih-replica/pih-replica.css',
    selector: '.pih-root',
    tokens: ['accent', 'accent-foreground', 'background', 'border', 'card', 'card-foreground', 'destructive', 'destructive-foreground', 'foreground', 'info', 'input', 'muted', 'muted-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground', 'radius', 'ring', 'secondary', 'secondary-foreground', 'success', 'warning'],
    count: 23,
    owner: 'pih replica skin',
    reason: ISOLATION_REASON,
  },
  {
    file: 'stripe-replica/stripe-replica.css',
    selector: '.st-root',
    tokens: ['accent', 'accent-foreground', 'background', 'border', 'card', 'card-foreground', 'foreground', 'input', 'muted', 'muted-foreground', 'popover', 'popover-foreground', 'secondary', 'secondary-foreground', 'table-header-bg', 'table-striped-bg'],
    count: 16,
    owner: 'stripe replica skin',
    reason: ISOLATION_REASON,
  },
];

export const SHARED_TOKEN_SCOPE_TOTAL = 89;

interface ImportantEntry {
  file: string;
  selector: string;
  property: string;
  value: string;
  owner: string;
  reason: string;
}

// owner: app shell · reason: unlayered xyflow vendor CSS wins over normal
// declarations in @layer utilities, so the flag is the only way to keep the
// controls pinned; computed winner proof recorded in the WI15 audit.
// owner: complex-pages shared skin · M2-WI21 counterfactual adjudication
// (fresh dev server per flag, runIds wi21-cf1..cf7): #1/#3/#6/#7 winners are
// renderer inline styles (nop-floating-panel inline bottom; the flex renderer
// writes inline `gap` from the schema), so the flags stay; #2 (progress
// indicator) lost its WI15-era flag because at the keep-unlayered position the
// normal declaration already beats the bg-primary @layer utilities competitor
// (Base UI never inlines background — WI15 reason text corrected); #4/#5
// (level-hot) flags were removed inside @layer skin via doubled-class
// specificity compensation (same-file competition, branch (b) does not
// apply). Evidence: docs/audits/style-system-refactor/
// wi21-sundial-replication-skin-migration.md §3.
export const IMPORTANT_REGISTRY: ImportantEntry[] = [
  { file: 'styles-theme-utilities.css', selector: '.react-flow__controls', property: 'bottom', value: 'auto', owner: 'app shell', reason: 'unlayered xyflow vendor CSS beats normal @layer utilities declarations' },
  { file: 'styles-theme-utilities.css', selector: '.react-flow__controls', property: 'top', value: '12px', owner: 'app shell', reason: 'unlayered xyflow vendor CSS beats normal @layer utilities declarations' },
  { file: 'complex-pages/shared/replication.css', selector: '.repl-mall-panel-lift', property: 'bottom', value: '64px', owner: 'mall sku-picker page skin', reason: 'beats the nop-floating-panel renderer inline bottom: 0 (WI21 counterfactual wi21-cf1: flag removed -> bottom 64px -> 0px)' },
  { file: 'complex-pages/shared/replication.css', selector: '.repl-andon-card', property: 'gap', value: '6px', owner: 'mes andon page skin', reason: 'beats the flex renderer inline gap from the schema (inline 4px; WI21 counterfactual wi21-cf3: flag removed -> gap 6px -> 4px); WI15 stylesheet-competitor reason corrected' },
  { file: 'complex-pages/shared/replication.css', selector: '.repl-andon-stat', property: 'gap', value: '1px', owner: 'mes andon page skin', reason: 'beats the flex renderer inline gap from the schema (inline 2px; WI21 counterfactual wi21-cf6: flag removed -> gap 1px -> 2px); WI15 stylesheet-competitor reason corrected' },
  { file: 'complex-pages/shared/replication.css', selector: '.repl-wms-record', property: 'gap', value: '6px', owner: 'wms pda page skin', reason: 'beats the flex renderer inline gap from the schema (inline 8px; WI21 counterfactual wi21-cf7: flag removed -> gap 6px -> 8px); WI15 stylesheet-competitor reason corrected' },
];

export const IMPORTANT_TOTAL = 6; // 2 xyflow app shell + 4 replication inline-winners (M2-WI21)

interface GlobalRootTokenEntry {
  name: string;
  declarations: number;
  selectors: string[];
  owner: string;
  reason: string;
}

const REPL_OWNER = 'business-replication page family';
const REPL_REASON =
  'consumed by the mobile canvas and desktop mall pages (and the OCR workbench); localizing would duplicate the set into >=2 page scopes with no computed gain; dark block is the variant of the same tokens';

export const GLOBAL_ROOT_TOKEN_REGISTRY: GlobalRootTokenEntry[] = [
  { name: '--repl-mall-price', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-mall-gradient', declarations: 1, selectors: [':root'], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-mall-cart-gradient', declarations: 1, selectors: [':root'], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-mall-seckill-bg', declarations: 1, selectors: [':root'], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-mall-gold', declarations: 1, selectors: [':root'], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-mall-text-inverse', declarations: 1, selectors: [':root'], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-low-confidence-bg', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-low-confidence-fg', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-conf-high-fg', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-conf-mid-fg', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
  { name: '--repl-conf-low-fg', declarations: 2, selectors: [':root', ":root[data-mode='dark']"], owner: REPL_OWNER, reason: REPL_REASON },
];

export const GLOBAL_ROOT_TOKEN_TOTAL = 17;

interface OverlayOverrideEntry {
  file: string;
  selector: string;
  owner: string;
  reason: string;
}

export const OVERLAY_OVERRIDE_REGISTRY: OverlayOverrideEntry[] = [
  {
    file: 'styles.css',
    selector: "[data-slot='dialog-overlay']",
    owner: 'WI16 (visual acceptance) / WI17 (vocabulary)',
    reason: 'deliberate 0.7 black overlay over the @layer components carrier default (--surface-overlay = rgba(15,23,42,0.4)); deleting changes computed values',
  },
  {
    file: 'styles.css',
    selector: "[data-slot='drawer-overlay']",
    owner: 'WI16 (visual acceptance) / WI17 (vocabulary)',
    reason: 'deliberate 0.6 black overlay over the carrier default; deleting changes computed values',
  },
];

interface UtilityVocabularyEntry {
  name: string;
  consumers: number;
}

// owner: app shell utility vocabulary · reason: schema/TSX vocabulary consumed
// by page schemas; `consumers` is the recorded 2026-12-19 inventory count over
// apps/playground/src + packages (0 = zero-consumer, kept as vocabulary debt).
  // M2-WI24: the local `shadow-none` mention lived only inside the deleted
  // `.theme-card:not(.shadow-none):hover` compound selector; the 5 schema
  // consumers are covered by Tailwind core's `shadow-none` utility.
export const UTILITY_VOCABULARY_REGISTRY: UtilityVocabularyEntry[] = [
  { name: 'nop-gradient-start', consumers: 2 },
  { name: 'nop-gradient-end', consumers: 2 },
  { name: 'nop-gradient-task', consumers: 2 },
  { name: 'nop-gradient-condition', consumers: 2 },
  { name: 'nop-gradient-parallel', consumers: 2 },
  { name: 'nop-gradient-loop', consumers: 2 },
  { name: 'nop-glass-card', consumers: 2 },
  { name: 'nop-designer-node', consumers: 1 },
  { name: 'data-slot:designer-node-body', consumers: 1 },
  { name: 'react-flow__controls', consumers: 0 },
  { name: 'stack', consumers: 77 },
  { name: 'stack-xs', consumers: 2 },
  { name: 'stack-sm', consumers: 5 },
  { name: 'stack-md', consumers: 0 },
  { name: 'stack-lg', consumers: 1 },
  { name: 'hstack', consumers: 0 },
  { name: 'hstack-xs', consumers: 0 },
  { name: 'hstack-sm', consumers: 2 },
  { name: 'hstack-md', consumers: 0 },
  { name: 'hstack-lg', consumers: 0 },
  { name: 'col-span-2', consumers: 7 },
  { name: 'col-span-3', consumers: 0 },
  { name: 'data-slot:dt-node', consumers: 1 },
  { name: 'data-slot:dt-node-header', consumers: 1 },
  { name: 'data-slot:dt-node-title', consumers: 1 },
  { name: 'data-slot:dt-node-badge', consumers: 0 },
  { name: 'data-slot:dt-node-description', consumers: 1 },
  { name: 'data-slot:dt-node-icon', consumers: 1 },
  { name: 'data-slot:dt-node-subtitle', consumers: 1 },
  { name: 'data-slot:af-node', consumers: 1 },
  { name: 'data-slot:af-node-header', consumers: 1 },
  { name: 'data-slot:af-node-icon', consumers: 1 },
  { name: 'data-slot:af-node-title', consumers: 1 },
  { name: 'data-slot:af-node-subtitle', consumers: 1 },
  { name: 'data-slot:af-node-body', consumers: 1 },
  { name: 'data-slot:af-node-meta', consumers: 1 },
  { name: 'data-slot:tf-node', consumers: 1 },
  { name: 'data-slot:tf-node-header', consumers: 1 },
  { name: 'data-slot:tf-node-icon', consumers: 1 },
  { name: 'data-slot:tf-node-title', consumers: 1 },
  { name: 'data-slot:tf-node-subtitle', consumers: 1 },
];

interface ControlSkinBudgetEntry {
  count: number;
  selectorsHash: string;
  owner: string;
  reason: string;
}

const CONTROL_SKIN_REASON = 'brand anatomy over a shared control slot; budget may only shrink';

export const CONTROL_SKIN_BUDGET: Record<RemainingPageId, ControlSkinBudgetEntry> = {
  antdpro: { count: 0, selectorsHash: 'e3b0c44298fc1c14', owner: 'antdpro replica skin', reason: CONTROL_SKIN_REASON },
  bisheng: { count: 9, selectorsHash: 'b1c1112856291db7', owner: 'bisheng replica skin', reason: CONTROL_SKIN_REASON },
  cal: { count: 9, selectorsHash: 'ae412934b7eea7a6', owner: 'cal replica skin', reason: CONTROL_SKIN_REASON },
  deepseek: { count: 43, selectorsHash: '7c20bd464c311289', owner: 'deepseek harness replica skin', reason: CONTROL_SKIN_REASON },
  landing: { count: 0, selectorsHash: 'e3b0c44298fc1c14', owner: 'landing replica skin', reason: CONTROL_SKIN_REASON },
  linear: { count: 46, selectorsHash: '38a075c9eafb802c', owner: 'linear replica skin', reason: CONTROL_SKIN_REASON },
  pih: { count: 59, selectorsHash: 'ed13e390d407e1f9', owner: 'pih replica skin', reason: CONTROL_SKIN_REASON },
  stripe: { count: 0, selectorsHash: 'e3b0c44298fc1c14', owner: 'stripe replica skin', reason: CONTROL_SKIN_REASON },
};

// Zero-consumer shell rules deleted under coordinator approval (2026-12-19):
// exact selector list, zero probe subjects and zero exact-token consumers.
export const REMOVED_SHELL_RULES: string[] = [
  "[data-slot='report-demo-body']",
  "[data-slot='report-demo-field-panel-shell']",
  "[data-slot='report-demo-field-panel-shell'][data-collapsed]",
  "[data-slot='report-demo-panel-toolbar']",
  "[data-slot='report-demo-panel-toggle']",
  "[data-slot='report-demo-field-panel']",
  "[data-slot='report-demo-canvas']",
  "[data-slot='report-demo-inspector']",
  "[data-slot='report-demo-log']",
  "[data-slot='field-source-label']",
  "[data-slot='field-group-items']",
  "[data-slot='field-item-type']",
  "[data-slot='field-item-label']",
  '.field-item',
  '.field-item:hover',
  '.comment-indicator',
  '.frozen-indicator',
  '.color-preview',
  '.inspector-content',
  '.inspector-section',
  '.inspector-section:last-child',
  '.log-content',
  '.log-entry',
  '.log-empty',
  '.shortcuts-help',
  '.shortcuts-grid',
  '.shortcuts-grid button',
  '.shortcuts-grid button:hover',
  '.field-source',
  '.field-group',
  '.inspector-field',
  '.inspector-field label',
  '.inspector-field input',
  '.inspector-field input:focus',
  '.inspector-empty',
];

// M2-WI19: the former WI16 zero-subject kept list is empty — the 7 shell
// vocabulary rules were deleted (full-repo grep found zero live class
// consumers; entries moved to REMOVED_SHELL_RULES). Kept only-shrink.
export const ZERO_SUBJECT_KEPT_SHELL_RULES: string[] = [];
