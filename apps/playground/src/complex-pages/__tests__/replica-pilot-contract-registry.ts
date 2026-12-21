/**
 * M1-WI14 replica-pilot contract registry (see
 * docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md).
 *
 * Registered exceptions for the three pilot replicas. Counts are frozen totals:
 * registries may shrink with a conscious update, never grow.
 */

export type PilotId = 'airtable' | 'notion' | 'sundial';
export type RegistryTuple = [selector: string, count: number, reason?: string];

// Shared base token names owned by theme-tokens: a pilot scope may only pin
// them as a registered light-isolation set.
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
];

export interface LightIsolationEntry {
  selector: string;
  count: number;
  owner: string;
  reason: string;
  tokens: string[];
}

export const LIGHT_ISOLATION_TOKENS = [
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
  'table-header-bg',
  'table-striped-bg',
];

export const LIGHT_ISOLATION: Partial<Record<PilotId, LightIsolationEntry>> = {
  airtable: {
    selector: '.at-root',
    count: 16,
    owner: 'airtable replica page skin',
    reason: 'light-only replica pins shadcn/table tokens so global dark cannot repaint it',
    tokens: LIGHT_ISOLATION_TOKENS,
  },
  notion: {
    selector: '.nt-root',
    count: 16,
    owner: 'notion replica page skin',
    reason: 'light-only replica pins shadcn/table tokens so global dark cannot repaint it',
    tokens: LIGHT_ISOLATION_TOKENS,
  },
};

// [selector, count, reason] · owner: replica pilot skin
// Empty since M1-WI14 converted the sundial overrides to normal declarations
// after the computed probe proved the !important flag never changed a value.
export const IMPORTANT_REGISTRY: Record<PilotId, [string, number, string][]> = {
  airtable: [],
  notion: [],
  sundial: [],
};

// owner: replica pilot skin · reason: brand anatomy over a shared control slot
const CONTROL_SKIN_REASON = 'brand anatomy over a shared control slot';
const controlSkinRaw: Record<PilotId, [string, number][]> = {
  airtable: [
    [".at-density-live-extra .at-grid [data-slot='table-row']", 1],
    [".at-density-live-medium .at-grid [data-slot='table-row']", 1],
    [".at-density-live-short .at-grid [data-slot='table-row']", 1],
    [".at-density-live-tall .at-grid [data-slot='table-row']", 1],
    [".at-grid [data-slot='table-head']", 1],
    [".at-grid [data-slot='table-row'] td", 1],
    [".at-grid [data-slot='table-row']", 1],
    [".at-grid [data-slot='table-row']:hover .at-row-tools", 1],
    [".at-grid [data-slot='table-row']:hover td", 1],
    [".at-menu-form [data-slot='form-actions']", 1],
  ],
  notion: [
    [".nt-board [data-slot='kanban-column-header']", 1],
    [".nt-table [data-slot='table-head']", 1],
    [".nt-table [data-slot='table-row'] td", 2],
    [".nt-table [data-slot='table-row']", 1],
    [".nt-table [data-slot='table-row']:hover .nt-row-tools", 1],
    [".nt-table [data-slot='table-row']:hover td", 1],
    [".nt-tabs [data-slot='tabs-list']", 1],
    [".nt-tabs [data-slot='tabs-trigger']", 1],
    [".nt-tabs [data-slot='tabs-trigger']:hover", 1],
    [".nt-tabs [data-slot='tabs-trigger'][data-active]", 1],
    [".nt-tabs [data-slot='tabs-trigger'][data-state='active']", 1],
  ],
  sundial: [
    [".sd-btn-danger[data-slot='button']", 1],
    [".sd-btn-danger[data-slot='button']:hover:not(:disabled)", 1],
    [".sd-btn-default[data-slot='button']", 1],
    [".sd-btn-default[data-slot='button']:disabled", 1],
    [".sd-btn-default[data-slot='button']:hover:not(:disabled)", 1],
    [".sd-btn-ghost[data-slot='button']", 1],
    [".sd-btn-ghost[data-slot='button']:hover:not(:disabled)", 1],
    [".sd-btn[data-slot='button']", 1],
    [".sd-checkbox [data-slot='checkbox']", 1],
    [".sd-checkbox [data-slot='checkbox']:hover", 1],
    [".sd-checkbox [data-slot='checkbox'][data-checked]", 1],
    [".sd-checkbox [data-slot='checkbox'][data-checked]::after", 1],
    [".sd-checkbox [data-slot='checkbox-indicator']", 1],
    [".sd-choice-list [data-slot='radio-group-item']", 1],
    [".sd-choice-list [data-slot='radio-group-item']:has([aria-checked='true'])", 1],
    [".sd-choice-list [data-slot='radio-group-item']:hover", 1],
    [".sd-choice-list [data-slot='radio-group-item-label']", 1],
    [".sd-choice-list[data-slot='radio-group-wrapper'] [data-slot='radio-group-options']", 1],
    [".sd-dialog [data-slot='dialog-body']", 1],
    [".sd-dialog [data-slot='dialog-footer']", 1],
    [".sd-dialog [data-slot='dialog-header']", 1],
    ['.sd-dialog input:not([type])', 1],
    [".sd-dialog input[type='text']", 1],
    ['.sd-dialog textarea', 1],
    [".sd-dialog[data-slot='dialog-surface']", 1],
    ['.sd-input input', 1],
    ['.sd-input input:focus', 1],
    ['.sd-input-bare input', 1],
    [".sd-section .nop-collapse[data-slot='collapse-root']", 1],
    [".sd-section [data-slot='collapse-content']>div", 1],
    [".sd-section [data-slot='collapse-count']", 1],
    [".sd-section [data-slot='collapse-item']", 1],
    [
      ".sd-section [data-slot='collapse-item']:not([data-open]) [data-slot='collapse-trigger-icon']",
      1,
    ],
    [".sd-section [data-slot='collapse-item'][data-open] [data-slot='collapse-trigger-icon']", 1],
    [".sd-section [data-slot='collapse-tone-bar']", 1],
    [".sd-section [data-slot='collapse-trigger']", 1],
    [".sd-section [data-slot='collapse-trigger']:hover", 1],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='brand'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='brand'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='danger'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='danger'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='info'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='info'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='neutral'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='neutral'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='success'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='success'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='warning'] [data-slot='collapse-tone-bar']",
      1,
    ],
    [
      ".sd-section [data-slot='collapse-trigger'][data-tone='warning'] [data-slot='collapse-trigger-label']",
      1,
    ],
    [".sd-section [data-slot='collapse-trigger-icon']", 1],
    [".sd-section [data-slot='collapse-trigger-label']", 1],
    ["button[data-slot='button'][data-testid='sundial-detail-clear-date']", 1],
    ["button[data-slot='button'][data-testid='sundial-detail-clear-date']:hover:not(:disabled)", 1],
    ["button[data-slot='button'][data-testid='sundial-settings-save']", 1],
    ["html[data-mode='dark'] .sd-dialog[data-slot='dialog-surface']", 1],
  ],
};

export const CONTROL_SKIN_REGISTRY: Record<PilotId, RegistryTuple[]> = Object.fromEntries(
  Object.entries(controlSkinRaw).map(([id, entries]) => [
    id,
    entries.map(([selector, count]) => [selector, count, CONTROL_SKIN_REASON] as RegistryTuple),
  ]),
) as Record<PilotId, RegistryTuple[]>;

// Frozen totals: registries may shrink with a conscious update, never grow.
export const FROZEN_TOTALS = {
  important: { airtable: 0, notion: 0, sundial: 0 },
  controlSkin: { airtable: 10, notion: 12, sundial: 76 },
  lightIsolation: { airtable: 16, notion: 16, sundial: 0 },
};
