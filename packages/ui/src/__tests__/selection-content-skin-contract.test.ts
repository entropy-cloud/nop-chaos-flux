import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classStrings,
  classTokens,
  dataSlotOnlyMenuSelectors,
  disallowedUtilities,
  familyHas,
  findRule,
  hasImportant,
  ruleBodiesFor,
  selectorGroupContaining,
  stripComments,
  tokenConsumed,
} from './selection-content-skin-contract-helpers.js';

/**
 * M1-WI8 — selection/content/menu default-skin migration contract.
 *
 * Pins the carrier (packages/ui/src/styles/components.css) and the migrated
 * TSX surfaces so the pre-WI8 class-table defaults cannot silently return:
 * - TSX keeps `nop-ui-*` markers, data attributes and behavior only;
 * - the carrier stays a single @layer components block without !important;
 * - the UI-only marker namespace never collides with renderer markers;
 * - WI5 tokens are consumed with the documented geometry literals kept;
 * - the menu family shares grouped selectors instead of cloned rule copies;
 * - CommandInput stays isolated from the WI7 Input skin.
 */
const ROOT = join(import.meta.dirname, '../../../..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const css = read('packages/ui/src/styles/components.css');

const MIGRATED_FILES = [
  'checkbox.tsx',
  'radio-group.tsx',
  'switch.tsx',
  'tabs.tsx',
  'badge.tsx',
  'card.tsx',
  'dropdown-menu.tsx',
  'context-menu.tsx',
  'menubar.tsx',
  'command.tsx',
].map((name) => `packages/ui/src/components/ui/${name}`);

const sourceOf = (name: string): string =>
  read(`packages/ui/src/components/ui/${name}`);

/**
 * Explicit TSX allowlist. Every entry is a documented exception:
 * - `default`/`line`: cva `defaultVariants` values (not classes).
 * - `@container/card-header`: container-query marker, not skin.
 * - `font-heading`: inert app utility, kept in TSX per plan.
 * - command overrides: cross-component consumer overrides kept in TSX and
 *   registered in the WI8 audit (CommandDialog→DialogContent,
 *   CommandInput→InputGroup, CommandItem→dialog content). WI9 dropped the two
 *   `!` modifiers on the DialogContent-targeted overrides (utilities layer
 *   already wins over the components carrier).
 * - `no-scrollbar`: inert app utility.
 * - `sr-only`: DialogHeader a11y class owned by WI9.
 */
const ALLOWED_TSX: Record<string, string[]> = {
  'badge.tsx': ['default'],
  'tabs.tsx': ['default', 'line'],
  'card.tsx': ['@container/card-header', 'font-heading'],
  'command.tsx': [
    'h-8!',
    'rounded-lg!',
    'border-input/30',
    'bg-input/30',
    'shadow-none!',
    '*:data-[slot=input-group-addon]:pl-2!',
    'in-data-[slot=dialog-content]:rounded-lg',
    'top-1/3',
    'translate-y-0',
    'overflow-hidden',
    'rounded-xl',
    'p-0',
    'no-scrollbar',
    'sr-only',
  ],
};

const MARKERS: Record<string, string[]> = {
  'checkbox.tsx': ['nop-ui-checkbox', 'nop-ui-checkbox-indicator', 'nop-ui-checkbox-dot'],
  'radio-group.tsx': [
    'nop-ui-radio-group',
    'nop-ui-radio-group-item',
    'nop-ui-radio-group-indicator',
    'nop-ui-radio-group-dot',
  ],
  'switch.tsx': ['nop-ui-switch', 'nop-ui-switch-thumb'],
  'tabs.tsx': [
    'nop-ui-tabs',
    'nop-ui-tabs-list',
    'nop-ui-tabs-trigger',
    'nop-ui-tabs-content',
    'nop-ui-tabs-list-variant-default',
    'nop-ui-tabs-list-variant-line',
  ],
  'badge.tsx': [
    'nop-ui-badge',
    'nop-ui-badge-variant-default',
    'nop-ui-badge-variant-secondary',
    'nop-ui-badge-variant-destructive',
    'nop-ui-badge-variant-outline',
    'nop-ui-badge-variant-ghost',
    'nop-ui-badge-variant-link',
    'nop-ui-badge-variant-success',
    'nop-ui-badge-variant-warning',
  ],
  'card.tsx': [
    'nop-ui-card',
    'nop-ui-card-header',
    'nop-ui-card-title',
    'nop-ui-card-description',
    'nop-ui-card-action',
    'nop-ui-card-content',
    'nop-ui-card-footer',
  ],
  'dropdown-menu.tsx': [
    'nop-ui-dropdown-menu-positioner',
    'nop-ui-dropdown-menu-popup',
    'nop-ui-dropdown-menu-content',
    'nop-ui-dropdown-menu-label',
    'nop-ui-dropdown-menu-item',
    'nop-ui-dropdown-menu-sub-trigger',
    'nop-ui-dropdown-menu-sub-content',
    'nop-ui-dropdown-menu-checkbox-item',
    'nop-ui-dropdown-menu-checkbox-item-indicator',
    'nop-ui-dropdown-menu-radio-item',
    'nop-ui-dropdown-menu-radio-item-indicator',
    'nop-ui-dropdown-menu-separator',
    'nop-ui-dropdown-menu-shortcut',
  ],
  'context-menu.tsx': [
    'nop-ui-context-menu-trigger',
    'nop-ui-context-menu-content',
    'nop-ui-context-menu-label',
    'nop-ui-context-menu-item',
    'nop-ui-context-menu-sub-trigger',
    'nop-ui-context-menu-sub-content',
    'nop-ui-context-menu-checkbox-item',
    'nop-ui-context-menu-checkbox-item-indicator',
    'nop-ui-context-menu-radio-item',
    'nop-ui-context-menu-radio-item-indicator',
    'nop-ui-context-menu-separator',
    'nop-ui-context-menu-shortcut',
  ],
  'menubar.tsx': [
    'nop-ui-menubar',
    'nop-ui-menubar-trigger',
    'nop-ui-menubar-content',
    'nop-ui-menubar-item',
    'nop-ui-menubar-checkbox-item',
    'nop-ui-menubar-checkbox-item-indicator',
    'nop-ui-menubar-radio-item',
    'nop-ui-menubar-radio-item-indicator',
    'nop-ui-menubar-label',
    'nop-ui-menubar-separator',
    'nop-ui-menubar-shortcut',
    'nop-ui-menubar-sub-trigger',
    'nop-ui-menubar-sub-content',
  ],
  'command.tsx': [
    'nop-ui-command',
    'nop-ui-command-input-wrapper',
    'nop-ui-command-input',
    'nop-ui-command-list',
    'nop-ui-command-empty',
    'nop-ui-command-group',
    'nop-ui-command-separator',
    'nop-ui-command-item',
    'nop-ui-command-item-indicator',
    'nop-ui-command-shortcut',
    'nop-ui-command-search-icon',
  ],
};

const CONTENT_MARKERS = [
  '.nop-ui-dropdown-menu-content',
  '.nop-ui-context-menu-content',
  '.nop-ui-menubar-content',
  '.nop-ui-dropdown-menu-sub-content',
];
const ITEM_MARKERS = [
  '.nop-ui-dropdown-menu-item',
  '.nop-ui-context-menu-item',
  '.nop-ui-menubar-item',
  '.nop-ui-dropdown-menu-checkbox-item',
  '.nop-ui-context-menu-checkbox-item',
  '.nop-ui-menubar-checkbox-item',
  '.nop-ui-dropdown-menu-radio-item',
  '.nop-ui-context-menu-radio-item',
  '.nop-ui-menubar-radio-item',
];

describe('M1-WI8 carrier contract', () => {
  it('keeps the carrier a single @layer components block with v4 headers and no important/plugin', () => {
    expect(css.startsWith('@reference "tailwindcss";')).toBe(true);
    expect(css).toContain('@reference "../../../theme-tokens/src/styles.css";');
    expect(css).toContain('@custom-variant dark');
    const noComments = stripComments(css);
    expect(noComments).not.toContain('@plugin');
    expect(noComments.match(/@layer/g)?.length).toBe(1);
    expect(hasImportant(css)).toBe(false);
  });

  it('migrated TSX files keep markers/data attributes and no unregistered utilities', () => {
    for (const path of MIGRATED_FILES) {
      const name = path.split('/').pop()!;
      expect(disallowedUtilities(sourceOf(name), ALLOWED_TSX[name] ?? []), name).toEqual([]);
      for (const marker of MARKERS[name] ?? []) {
        expect(sourceOf(name), `${name} marker ${marker}`).toContain(marker);
      }
    }
  });

  it('keeps the renderer marker namespace untouched (UI markers are nop-ui-*)', () => {
    const checkbox = sourceOf('checkbox.tsx');
    expect(checkbox).toContain("'nop-checkbox nop-ui-checkbox peer'");
    expect(checkbox).toMatch(/\bnop-checkbox(?!-)\b/);
    const tabs = sourceOf('tabs.tsx');
    expect(tabs).toContain('nop-ui-tabs');
    expect(tabs).not.toMatch(/'nop-tabs[\s']/);
    const card = sourceOf('card.tsx');
    expect(card).toContain('nop-ui-card');
    expect(card).toMatch(/\bnop-card(?!-)\b/);
  });

  it('pins selection-control markers and data attributes', () => {
    expect(sourceOf('checkbox.tsx')).toContain('data-shape={shape}');
    expect(sourceOf('radio-group.tsx')).toContain("data-layout={props.render ? undefined : 'default'}");
    expect(sourceOf('switch.tsx')).toContain('data-size={size}');
    expect(sourceOf('tabs.tsx')).toContain('data-variant={variant}');
    expect(sourceOf('card.tsx')).toContain('data-interactive={isInteractive ?');
    const badge = sourceOf('badge.tsx');
    expect(badge).toContain("slot: 'badge'");
    expect(badge).toContain('variant,');
  });

  it('pins the selection/switch rules and WI5 token consumption', () => {
    expect(findRule(css, '.nop-ui-checkbox')).toContain('focus-visible:ring-[length:var(--control-ring-width)]');
    expect(findRule(css, ".nop-ui-checkbox[data-shape='circle']")).toContain('rounded-full');
    expect(findRule(css, ".nop-ui-checkbox[data-shape='square']")).toContain(
      'rounded-[var(--selection-control-radius)]',
    );
    expect(findRule(css, '.nop-ui-radio-group[data-layout=\'default\']')).toContain('grid');
    expect(findRule(css, '.nop-ui-radio-group-dot')).toContain('size-(--radio-indicator-size)');
    expect(findRule(css, ".nop-ui-switch[data-size='default']")).toContain('w-(--switch-width-md)');
    expect(findRule(css, ".nop-ui-switch[data-size='sm']")).toContain('h-(--switch-height-sm)');
    expect(findRule(css, ".nop-ui-switch[data-size='default'] .nop-ui-switch-thumb")).toContain(
      'size-(--switch-thumb-size-md)',
    );
    for (const token of [
      '--selection-control-size',
      '--selection-control-radius',
      '--selection-control-indicator-size',
      '--radio-indicator-size',
      '--switch-width-md',
      '--switch-height-md',
      '--switch-width-sm',
      '--switch-height-sm',
      '--switch-thumb-size-md',
      '--switch-thumb-size-sm',
      '--control-ring-width',
      '--control-disabled-opacity',
      '--control-border-width',
    ]) {
      expect(tokenConsumed(css, token), token).toBe(true);
    }
  });

  it('pins Tabs/Badge/Card rules with explicit preset-resolved radii', () => {
    const trigger = findRule(css, '.nop-ui-tabs-trigger')!;
    expect(trigger).toContain('rounded-[calc(var(--radius)-2px)]');
    expect(trigger).not.toContain('rounded-md');
    expect(trigger).toContain('group-data-[orientation=vertical]/tabs:justify-start');
    expect(findRule(css, '.nop-ui-tabs-list')).toContain('rounded-(--control-radius)');
    expect(findRule(css, '.nop-ui-tabs-content')).toContain('text-sm');
    expect(css).toMatch(
      /\.nop-ui-tabs-list\[data-variant='line'\] \.nop-ui-tabs-trigger\[data-active\]::after \{[^}]*@apply opacity-100/,
    );
    const badge = findRule(css, '.nop-ui-badge')!;
    for (const literal of ['h-5', 'rounded-4xl', 'px-2', 'py-0.5', 'text-xs', 'gap-1', '[&>svg]:size-3']) {
      expect(badge, literal).toContain(literal);
    }
    expect(badge).not.toContain('size-3!');
    expect(badge).not.toContain('--control-icon-size-md');
    const card = findRule(css, '.nop-ui-card')!;
    expect(card).toContain('rounded-[calc(var(--radius)+4px)]');
    expect(card).not.toMatch(/rounded-xl\b/);
    expect(findRule(css, '.nop-ui-card[data-interactive]')).toContain('focus-visible:ring-2');
    expect(findRule(css, ".nop-ui-card[data-size='sm'] .nop-ui-card-header")).toContain('px-3');
  });

  it('shares menu skin through grouped marker selectors instead of cloned copies', () => {
    expect(selectorGroupContaining(css, CONTENT_MARKERS)).toBeTruthy();
    expect(selectorGroupContaining(css, ITEM_MARKERS)).toBeTruthy();
    expect(familyHas(css, '.nop-ui-context-menu-content', 'bg-popover')).toBe(true);
    expect(familyHas(css, '.nop-ui-menubar-content', 'bg-popover')).toBe(true);
    expect(familyHas(css, '.nop-ui-dropdown-menu-content', '--tw-enter-opacity: 0')).toBe(true);
    expect(familyHas(css, '.nop-ui-dropdown-menu-sub-content', '--tw-exit-opacity: 0')).toBe(true);
    expect(familyHas(css, '.nop-ui-menubar-content', '--tw-exit-opacity: 0')).toBe(false);
    expect(familyHas(css, '.nop-ui-dropdown-menu-item', 'data-inset:pl-7')).toBe(true);
    expect(familyHas(css, '.nop-ui-menubar-trigger', 'focus-visible:outline-1')).toBe(true);
    expect(dataSlotOnlyMenuSelectors(css)).toEqual([]);
  });

  it('pins command rules and keeps CommandInput isolated from the Input skin', () => {
    expect(findRule(css, '.nop-ui-command')).toContain('rounded-[calc(var(--radius)+4px)]');
    expect(findRule(css, '.nop-ui-command-item')).toContain('data-selected:bg-accent');
    expect(findRule(css, '.nop-ui-command-input')).toContain('outline-hidden');
    expect(findRule(css, '.nop-ui-command-input')).not.toContain('border-input');
    const command = sourceOf('command.tsx');
    expect(command).toContain('data-slot="input-group-control"');
    expect(
      classStrings(command).some((classes) => classes.split(/\s+/).includes('nop-input')),
    ).toBe(false);
    // the InputGroup focus ring contract still keys off the retained slot
    expect(findRule(css, '.nop-input-group')).toContain(
      'has-[[data-slot=input-group-control]:focus-visible]:border-ring',
    );
    expect(css).toMatch(/\.nop-input\[data-slot='input-group-control'\]/);
  });

  it('documents the contract in the owner docs and audit snapshot', () => {
    const styling = read('docs/architecture/styling-system.md');
    expect(styling).toContain('Selection And Content Chrome Migration (M1-WI8)');
    const markers = read('docs/architecture/renderer-markers-and-selectors.md');
    expect(markers).toContain('nop-ui-');
    const audit = read('docs/audits/style-system-refactor/wi8-selection-content-chrome.md');
    expect(audit).toContain('# M1-WI8');
  });

  it('negative fixtures: the detectors catch each regression class', () => {
    const fixture = "@layer components { .nop-ui-badge { color: red; } }";
    expect(findRule(fixture, '.nop-ui-badge-variant-missing')).toBeUndefined();
    expect(findRule(fixture, '.nop-ui-badge')).toContain('color: red');
    // utility default flowing back into TSX
    expect(disallowedUtilities("className='bg-primary h-8 rounded-lg px-2.5'", [])).toEqual(
      expect.arrayContaining(['bg-primary', 'h-8', 'rounded-lg', 'px-2.5']),
    );
    expect(disallowedUtilities("className='nop-ui-badge group/badge peer'", [])).toEqual([]);
    expect(classTokens("const x = 'not-a-class';")).toEqual([]);
    // missing token consumption
    expect(tokenConsumed(fixture, '--selection-control-size')).toBe(false);
    expect(tokenConsumed('.x { height: var(--selection-control-size); }', '--selection-control-size')).toBe(true);
    // important marker
    expect(hasImportant('.x { color: red !important; }')).toBe(true);
    expect(hasImportant(fixture)).toBe(false);
    expect(hasImportant('.nop-ui-badge { [&>svg]:size-3!; }')).toBe(true);
    // data-slot-only menu selector is caller-overridable
    expect(dataSlotOnlyMenuSelectors('[data-slot=dropdown-menu-content] { padding: 0; }')).toHaveLength(1);
    expect(dataSlotOnlyMenuSelectors('.nop-ui-dropdown-menu-content { padding: 0; }')).toEqual([]);
    // 12px / rounded-md exceptions must not be mis-mapped to compact tokens
    expect(findRule(css, '.nop-ui-tabs-trigger')).not.toContain('--control-radius-compact');
    expect(ruleBodiesFor(css, '.nop-ui-badge').join('')).not.toContain('--control-height-md');
  });
});
