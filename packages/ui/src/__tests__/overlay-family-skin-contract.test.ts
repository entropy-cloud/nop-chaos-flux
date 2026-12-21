import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classStrings,
  classTokens,
  dataSlotOnlyOverlaySelectors,
  disallowedUtilities,
  familyHas,
  groupedSelectorMembers,
  findRule,
  hasImportant,
  importantTokens,
  presetDependentUtilityTokens,
  ruleBodiesFor,
  selectorGroupContaining,
  stripComments,
  stripSourceComments,
  tokenConsumed,
  uiMarkers,
} from './overlay-family-skin-contract-helpers.js';

/**
 * M1-WI9 — overlay family default-skin migration contract.
 *
 * Pins the carrier (packages/ui/src/styles/components.css) and the migrated
 * TSX surfaces so the pre-WI9 class-table defaults cannot silently return:
 * - TSX keeps `nop-ui-*` markers, data attributes, behavior and registered
 *   exceptions only; the carrier stays a single @layer components block with
 *   no !important and no @plugin;
 * - the UI-only marker namespace never repurposes a renderer/app marker;
 * - the drawer skin targets the Popup, never the inner Content wrapper;
 * - preset-overridden utilities are written as explicit resolved values;
 * - anatomy/size tokens are consumed and shared selectors only carry
 *   properties whose computed value is identical across the grouped families;
 * - animation compositions, inert utilities and retained `!` are explicit.
 */
const ROOT = join(import.meta.dirname, '../../../..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const css = read('packages/ui/src/styles/components.css');

const OVERLAY_FILES = [
  'dialog.tsx',
  'sheet.tsx',
  'drawer.tsx',
  'alert-dialog.tsx',
  'popover.tsx',
  'hover-card.tsx',
  'tooltip.tsx',
  'navigation-menu.tsx',
];
const sourceOf = (name: string): string => read(`packages/ui/src/components/ui/${name}`);
const allOverlaySources = OVERLAY_FILES.map(sourceOf).join('\n');

/** Explicit TSX allowlist; every entry is a documented exception. */
const ALLOWED_TSX: Record<string, string[]> = {
  // inert app utility (no carrier rule can compile it) kept on titles
  'dialog.tsx': ['font-heading', 'sr-only'],
  'sheet.tsx': ['font-heading', 'sr-only'],
  'drawer.tsx': [
    'font-heading',
    'sr-only',
    // structural wrappers (explicit allowlist): contained root + flex content
    'block',
    'flex',
    'flex-col',
    'h-full',
    'relative',
    'size-full',
  ],
  'alert-dialog.tsx': ['font-heading'],
  'popover.tsx': ['font-heading'],
  'hover-card.tsx': [],
  'tooltip.tsx': [],
  // Tailwind's DEFAULT `shadow` has no project token; writing it explicitly in
  // the carrier would add literal colors (ratchet) and `shadow-sm` would be a
  // preset-dependent name. Registered exception, computed value preserved.
  'navigation-menu.tsx': ['shadow'],
};

/** Complete per-family marker table (Goals contract + positioner markers). */
const MARKERS: Record<string, string[]> = {
  'dialog.tsx': [
    'nop-ui-dialog-overlay',
    'nop-ui-dialog-content',
    'nop-ui-dialog-header',
    'nop-ui-dialog-body',
    'nop-ui-dialog-footer',
    'nop-ui-dialog-title',
    'nop-ui-dialog-description',
    'nop-ui-dialog-close',
  ],
  'sheet.tsx': [
    'nop-ui-sheet-overlay',
    'nop-ui-sheet-content',
    'nop-ui-sheet-header',
    'nop-ui-sheet-footer',
    'nop-ui-sheet-title',
    'nop-ui-sheet-description',
    'nop-ui-sheet-close',
  ],
  'drawer.tsx': [
    'nop-ui-drawer-overlay',
    'nop-ui-drawer-viewport',
    'nop-ui-drawer-popup',
    'nop-ui-drawer-handle',
    'nop-ui-drawer-header',
    'nop-ui-drawer-body',
    'nop-ui-drawer-footer',
    'nop-ui-drawer-title',
    'nop-ui-drawer-description',
    'nop-ui-drawer-close',
    'nop-ui-drawer-resize-handle',
  ],
  'alert-dialog.tsx': [
    'nop-ui-alert-dialog-overlay',
    'nop-ui-alert-dialog-content',
    'nop-ui-alert-dialog-header',
    'nop-ui-alert-dialog-footer',
    'nop-ui-alert-dialog-media',
    'nop-ui-alert-dialog-title',
    'nop-ui-alert-dialog-description',
  ],
  'popover.tsx': [
    'nop-ui-popover-positioner',
    'nop-ui-popover-content',
    'nop-ui-popover-header',
    'nop-ui-popover-title',
    'nop-ui-popover-description',
  ],
  'hover-card.tsx': ['nop-ui-hover-card-positioner', 'nop-ui-hover-card-content'],
  'tooltip.tsx': ['nop-ui-tooltip-positioner', 'nop-ui-tooltip-content', 'nop-ui-tooltip-arrow'],
  'navigation-menu.tsx': [
    'nop-ui-navigation-menu-root',
    'nop-ui-navigation-menu-list',
    'nop-ui-navigation-menu-item',
    'nop-ui-navigation-menu-trigger',
    'nop-ui-navigation-menu-positioner',
    'nop-ui-navigation-menu-popup',
    'nop-ui-navigation-menu-content',
    'nop-ui-navigation-menu-viewport',
    'nop-ui-navigation-menu-link',
    'nop-ui-navigation-menu-indicator',
    'nop-ui-navigation-menu-arrow',
  ],
};

/** Family base rules that must stay in the carrier (marker → declaration). */
const FAMILY_RULES: Array<{ marker: string; declarations: string[] }> = [
  { marker: '.nop-ui-dialog-overlay', declarations: ['duration-100'] },
  { marker: '.nop-ui-dialog-content', declarations: ['flex', 'w-full', 'flex-col', 'ring-1'] },
  { marker: '.nop-ui-dialog-header', declarations: ['relative', 'p-4', 'pb-0'] },
  { marker: '.nop-ui-dialog-header[data-draggable]', declarations: ['cursor-grab'] },
  { marker: '.nop-ui-dialog-body', declarations: ['overflow-y-auto'] },
  { marker: '.nop-ui-dialog-body [data-slot=', declarations: ['sticky'] },
  { marker: '.nop-ui-dialog-footer', declarations: ['sm:justify-end'] },
  { marker: '.nop-ui-dialog-close', declarations: ['top-2', 'right-2'] },
  { marker: '.nop-ui-sheet-overlay', declarations: ['fixed', 'transition-opacity'] },
  { marker: '.nop-ui-sheet-content', declarations: ['fixed', 'flex', 'flex-col', 'transition'] },
  { marker: ".nop-ui-sheet-content[data-side='right']", declarations: ['border-l', 'w-3/4'] },
  { marker: '.nop-ui-sheet-close', declarations: ['top-2'] },
  { marker: '.nop-ui-drawer-popup', declarations: ['pointer-events-auto', 'duration-300'] },
  { marker: ".nop-ui-drawer-popup[data-swipe-direction='down']", declarations: ['bottom-0', 'border-t'] },
  { marker: '.nop-ui-drawer-viewport', declarations: ['pointer-events-none', 'inset-0'] },
  { marker: '.nop-ui-drawer-handle', declarations: ['mx-auto', 'h-1'] },
  { marker: '.nop-ui-drawer-resize-handle', declarations: ['cursor-ew-resize'] },
  { marker: '.nop-ui-drawer-close', declarations: ['z-30'] },
  { marker: '.nop-ui-alert-dialog-overlay', declarations: ['fixed'] },
  { marker: '.nop-ui-alert-dialog-content', declarations: ['fixed', 'grid', 'w-full'] },
  { marker: '.nop-ui-alert-dialog-header', declarations: ['grid', 'text-center'] },
  { marker: '.nop-ui-alert-dialog-footer', declarations: ['border-t', 'bg-muted/50'] },
  { marker: '.nop-ui-alert-dialog-media', declarations: ['size-10', 'bg-muted'] },
  { marker: '.nop-ui-popover-content', declarations: ['flex', 'w-72', 'p-2.5'] },
  { marker: '.nop-ui-hover-card-content', declarations: ['w-64'] },
  { marker: '.nop-ui-tooltip-content', declarations: ['inline-flex', 'w-fit', 'bg-foreground'] },
  { marker: '.nop-ui-tooltip-arrow', declarations: ['rotate-45', 'bg-foreground'] },
  { marker: '.nop-ui-navigation-menu-root', declarations: ['relative', 'flex'] },
  { marker: '.nop-ui-navigation-menu-trigger', declarations: ['h-9', 'px-2.5'] },
  { marker: '.nop-ui-navigation-menu-trigger[data-popup-open] > svg', declarations: ['rotate-180'] },
  { marker: '.nop-ui-navigation-menu-positioner', declarations: ['isolate', 'transition-[top,left,right,bottom]'] },
  { marker: '.nop-ui-navigation-menu-popup', declarations: ['relative', 'outline-none'] },
  { marker: '.nop-ui-navigation-menu-content', declarations: ['h-full', 'w-auto', 'p-1'] },
  { marker: '.nop-ui-navigation-menu-viewport', declarations: ['relative', 'overflow-hidden'] },
  { marker: '.nop-ui-navigation-menu-link', declarations: ['flex', 'items-center', 'p-2'] },
  { marker: '.nop-ui-navigation-menu-indicator', declarations: ['top-full', 'flex'] },
  { marker: '.nop-ui-navigation-menu-arrow', declarations: ['rotate-45', 'bg-border'] },
];

/** Old animation utility composition → explicit carrier rule set. */
const ANIMATION_MATRIX: Array<{ fragment: string; declarations: string[] }> = [
  { fragment: '.nop-ui-dialog-overlay[data-open]', declarations: ['--tw-enter-opacity: 0', 'animation-name: enter', 'animation-duration: 0.15s'] },
  { fragment: '.nop-ui-dialog-overlay[data-closed]', declarations: ['--tw-exit-opacity: 0', 'animation-name: exit'] },
  { fragment: '.nop-ui-dialog-content[data-open]', declarations: ['--tw-enter-opacity: 0', 'animation-name: enter'] },
  { fragment: '.nop-ui-dialog-content:not([data-draggable]):not([data-no-center])[data-open]', declarations: ['--tw-enter-scale: .95'] },
  { fragment: '.nop-ui-dialog-content:not([data-draggable]):not([data-no-center])[data-closed]', declarations: ['--tw-exit-scale: .95'] },
  { fragment: '.nop-ui-sheet-overlay[data-starting-style]', declarations: ['opacity-0'] },
  { fragment: ".nop-ui-sheet-content[data-side='right']", declarations: ['translate-x-[2.5rem]'] },
  { fragment: ".nop-ui-sheet-content[data-side='top']", declarations: ['translate-y-[-2.5rem]'] },
  { fragment: '.nop-ui-drawer-overlay[data-open]', declarations: ['--tw-enter-opacity: 0'] },
  { fragment: ".nop-ui-drawer-popup[data-swipe-direction='down']", declarations: ['translate-y-[calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px))]'] },
  { fragment: ".nop-ui-drawer-popup[data-swipe-direction='left']:is([data-starting-style]", declarations: ['translate-x-full'] },
  { fragment: '.nop-ui-alert-dialog-content[data-open]', declarations: ['--tw-enter-opacity: 0', '--tw-enter-scale: .95'] },
  { fragment: '.nop-ui-alert-dialog-overlay[data-closed]', declarations: ['pointer-events-none'] },
  { fragment: '.nop-ui-popover-content[data-open]', declarations: ['--tw-enter-opacity: 0', '--tw-enter-scale: .95'] },
  { fragment: '.nop-ui-hover-card-content[data-closed]', declarations: ['--tw-exit-scale: .95'] },
  { fragment: ")[data-side='left']", declarations: ['--tw-enter-translate-x: 0.5rem'] },
  { fragment: ")[data-side='top']", declarations: ['--tw-enter-translate-y: 0.5rem'] },
  { fragment: '.nop-ui-navigation-menu-popup', declarations: ['data-starting-style:scale-90', 'data-ending-style:opacity-0'] },
  { fragment: ".nop-ui-navigation-menu-content[data-starting-style][data-activation-direction='left']", declarations: ['translate-x-[-50%]'] },
];

const EXPECTED_IMPORTANT = [
  'data-[side=inline-end]:top-1/2!',
  'data-[side=inline-start]:top-1/2!',
  'data-[side=left]:top-1/2!',
  'data-[side=right]:top-1/2!',
];

describe('M1-WI9 carrier contract', () => {
  it('keeps the carrier header exactly two @reference lines + dark variant, single layer, no important/plugin', () => {
    const header = css.split('@layer components')[0]!;
    expect(header.match(/@reference/g)).toHaveLength(2);
    expect(header).toContain('@reference "tailwindcss";');
    expect(header).toContain('@reference "../../../theme-tokens/src/styles.css";');
    expect(header).toContain("@custom-variant dark (&:where([data-mode='dark'], [data-mode='dark'] *));");
    expect(stripComments(css)).not.toContain('@plugin');
    expect(stripComments(css).match(/@layer/g)).toHaveLength(1);
    expect(hasImportant(css)).toBe(false);
  });

  it('migrated TSX files keep their markers and no unregistered utilities', () => {
    for (const name of OVERLAY_FILES) {
      expect(disallowedUtilities(sourceOf(name), ALLOWED_TSX[name] ?? []), name).toEqual([]);
      for (const marker of MARKERS[name] ?? []) {
        expect(sourceOf(name), `${name} marker ${marker}`).toContain(marker);
      }
    }
  });

  it('never repurposes existing renderer/app markers', () => {
    expect(sourceOf('dialog.tsx')).toContain('nop-dialog');
    expect(sourceOf('hover-card.tsx')).toContain('nop-hover-card');
    expect(sourceOf('tooltip.tsx')).toContain('nop-tooltip');
    expect(sourceOf('navigation-menu.tsx')).toContain('nop-navigation-menu');
    expect(sourceOf('sonner.tsx')).toContain('nop-toaster');
    expect(read('packages/flux-react/src/dialog-host.tsx')).toMatch(/\bnop-dialog\b/);
    expect(read('packages/flux-react/src/dialog-host.tsx')).toMatch(/\bnop-drawer\b/);
    const noComments = stripComments(css);
    for (const rendererMarker of [
      'nop-dialog',
      'nop-drawer',
      'nop-hover-card',
      'nop-tooltip',
      'nop-navigation-menu',
      'nop-toaster',
    ]) {
      expect(noComments, rendererMarker).not.toMatch(new RegExp(`\\.${rendererMarker}(?![a-z0-9-])`));
    }
  });

  it('targets the drawer Popup for the visual skin, not the inner Content wrapper', () => {
    expect(css).toContain('.nop-ui-drawer-popup');
    expect(css).not.toContain('.nop-ui-drawer-content');
    expect(sourceOf('drawer.tsx')).toContain('data-slot="drawer-content"');
    expect(sourceOf('drawer.tsx')).toContain('group/drawer-content');
    expect(sourceOf('drawer.tsx')).toContain('data-slot="drawer-popup"');
    expect(familyHas(css, '.nop-ui-drawer-popup', 'bg-popover')).toBe(true);
  });

  it('pins the conditional-geometry data attribute contract', () => {
    const dialog = sourceOf('dialog.tsx');
    for (const attribute of [
      'data-contained',
      'data-top-anchored',
      'data-no-center',
      'data-draggable',
      'data-full',
    ]) {
      expect(dialog, attribute).toContain(attribute);
    }
    expect(sourceOf('drawer.tsx')).toContain('data-resizable');
    expect(sourceOf('drawer.tsx')).toContain('data-contained');
    expect(sourceOf('drawer.tsx')).toContain('data-slot="drawer-resize-handle"');
    expect(sourceOf('dialog.tsx')).toContain('data-size={size}');
    expect(sourceOf('sheet.tsx')).toContain('data-side={side}');
    expect(sourceOf('sheet.tsx')).toContain('data-size={size}');
  });

  it('keeps group markers in TSX', () => {
    expect(sourceOf('alert-dialog.tsx')).toContain('group/alert-dialog-content');
    expect(sourceOf('drawer.tsx')).toContain('group/drawer-content');
    expect(sourceOf('navigation-menu.tsx')).toContain('group/navigation-menu');
    expect(sourceOf('navigation-menu.tsx')).toContain('group/navigation-menu-trigger');
  });

  it('carries every family base rule in the components layer', () => {
    for (const entry of FAMILY_RULES) {
      expect(familyHas(css, entry.marker, entry.declarations[0]!), entry.marker).toBe(true);
      for (const declaration of entry.declarations.slice(1)) {
        expect(familyHas(css, entry.marker, declaration), `${entry.marker} ${declaration}`).toBe(true);
      }
    }
  });

  it('consumes the overlay size ladder and the anatomy tokens', () => {
    for (const tier of ['xs', 'sm', 'base', 'md', 'lg', 'xl']) {
      expect(familyHas(css, `.nop-ui-sheet-content[data-size='${tier}']`, `sm:max-w-[var(--overlay-size-${tier})]`)).toBe(true);
      expect(familyHas(css, `.nop-ui-drawer-popup[data-size='${tier}']`, `sm:max-w-[var(--overlay-size-${tier})]`)).toBe(true);
    }
    expect(familyHas(css, ".nop-ui-alert-dialog-content[data-size='sm']", 'max-width: var(--overlay-size-sm)')).toBe(true);
    for (const token of [
      '--overlay-size-xs',
      '--overlay-size-sm',
      '--overlay-size-base',
      '--overlay-size-md',
      '--overlay-size-lg',
      '--overlay-size-xl',
    ]) {
      expect(sourceOf('dialog.tsx'), token).toContain(token);
    }
    for (const token of [
      '--overlay-anatomy-body-padding-x',
      '--overlay-anatomy-footer-gap',
      '--overlay-anatomy-footer-button-min-width',
      '--overlay-anatomy-title-font-size',
      '--overlay-anatomy-content-border-radius',
    ]) {
      expect(tokenConsumed(css, token), token).toBe(true);
    }
  });

  it('shares only cross-family identical properties through grouped selectors', () => {
    const backdropGroup = groupedSelectorMembers(css, '.nop-ui-dialog-overlay');
    expect(backdropGroup).toEqual(
      expect.arrayContaining([
        '.nop-ui-dialog-overlay',
        '.nop-ui-sheet-overlay',
        '.nop-ui-drawer-overlay',
        '.nop-ui-alert-dialog-overlay',
      ]),
    );
    expect(backdropGroup).not.toContain('.nop-ui-tooltip-content');
    // tooltip inversion / no ring / no shadow stays family-specific
    expect(familyHas(css, '.nop-ui-tooltip-content', 'bg-foreground')).toBe(true);
    expect(familyHas(css, '.nop-ui-tooltip-content', 'ring-1')).toBe(false);
    expect(familyHas(css, '.nop-ui-tooltip-content', 'shadow-')).toBe(false);
    // popover surface group excludes the inverted tooltip
    const surfaceGroup = groupedSelectorMembers(css, '.nop-ui-popover-content');
    expect(surfaceGroup).toEqual(expect.arrayContaining(['.nop-ui-popover-content', '.nop-ui-dialog-content']));
    expect(surfaceGroup).not.toContain('.nop-ui-tooltip-content');
    expect(dataSlotOnlyOverlaySelectors(css)).toEqual([]);
  });

  it('reimplements every old animation composition explicitly', () => {
    for (const entry of ANIMATION_MATRIX) {
      for (const declaration of entry.declarations) {
        expect(familyHas(css, entry.fragment, declaration), `${entry.fragment} → ${declaration}`).toBe(true);
      }
    }
  });

  it('retains exactly the registered !important occurrences and none in the carrier', () => {
    expect(importantTokens(allOverlaySources)).toEqual(EXPECTED_IMPORTANT);
    expect(hasImportant(css)).toBe(false);
  });

  it('deletes or registers inert and dead utilities', () => {
    expect(css).not.toContain('font-heading');
    const navigation = sourceOf('navigation-menu.tsx');
    const tooltip = sourceOf('tooltip.tsx');
    expect(navigation).not.toContain('xs:w-(--popup-width)');
    expect(navigation).not.toContain('easing-[ease]');
    expect(navigation).not.toContain('data-[motion^=from-]');
    expect(navigation).not.toContain('group-data-[viewport=false]');
    expect(navigation).not.toContain('data-[state=hidden]');
    expect(tooltip).not.toContain('data-[state=delayed-open]');
  });

  it('writes preset-overridden utilities as explicit resolved values', () => {
    expect(presetDependentUtilityTokens(css)).toEqual([]);
    expect(css).toContain('border-radius: var(--radius);');
    expect(css).toContain('border-radius: calc(var(--radius) - 2px);');
    expect(css).toContain('border-radius: calc(var(--radius) - 4px);');
    expect(css).toContain('border-top-left-radius: calc(var(--radius) + 4px);');
    expect(css).toContain('shadow-[var(--shadow-md)]');
    expect(css).toContain('shadow-[var(--shadow-lg)]');
    expect(allOverlaySources).not.toContain('bg-surface-overlay');
    expect(allOverlaySources).not.toContain('rounded-lg');
    expect(allOverlaySources).not.toContain('shadow-md');
  });

  it('documents the Toaster boundary instead of migrating sonner internals', () => {
    const sonner = sourceOf('sonner.tsx');
    expect(sonner).toContain('containerAriaLabel');
    expect(sonner).toContain('nop-toaster');
    // no sonner skin was migrated into the carrier
    expect(css).not.toContain('.nop-ui-toaster');
  });

  it('keeps owner docs and the audit snapshot in sync', () => {
    expect(read('docs/architecture/styling-system.md')).toContain('Overlay Family Convergence (M1-WI9)');
    expect(read('docs/architecture/renderer-markers-and-selectors.md')).toContain('nop-ui-navigation-menu');
    expect(read('docs/audits/style-system-refactor/wi9-overlay-family-convergence.md')).toContain('# M1-WI9');
  });

  it('uses the real detectors on the live carrier (no decorative helper)', () => {
    expect(findRule(css, '.nop-ui-dialog-close')).toContain('top-2');
    expect(selectorGroupContaining(css, ['.nop-ui-dialog-overlay', '.nop-ui-sheet-overlay'])).toBeTruthy();
    expect(ruleBodiesFor(css, '.nop-ui-tooltip-content').join(' ')).not.toMatch(/ring-1|shadow-/);
    const navigationClasses = classStrings(sourceOf('navigation-menu.tsx')).join(' ');
    expect(navigationClasses).not.toMatch(/rounded-lg|shadow-md/);
    expect(classTokens(sourceOf('dialog.tsx'))).not.toContain('p-4');
    const markers = uiMarkers(allOverlaySources);
    expect(new Set(markers).size).toBe(markers.length);
    expect(markers.every((marker) => marker.startsWith('nop-ui-'))).toBe(true);
    expect(stripSourceComments('// bg-white\nconst x = 1;')).not.toContain('bg-white');
  });

  it('negative fixtures: the detectors catch each regression class', () => {
    const fixture = '@layer components { .nop-ui-dialog-content { display: flex; } }';
    // missing marker rule
    expect(familyHas(fixture, '.nop-ui-dialog-overlay', 'position')).toBe(false);
    expect(familyHas(fixture, '.nop-ui-dialog-content', 'display: flex')).toBe(true);
    // utility default flowing back into TSX
    expect(disallowedUtilities("className='bg-popover p-4 rounded-lg shadow-md'", [])).toEqual(
      expect.arrayContaining(['bg-popover', 'p-4', 'rounded-lg', 'shadow-md']),
    );
    expect(disallowedUtilities("className='nop-ui-dialog-content font-heading'", ['font-heading'])).toEqual([]);
    // preset-dependent utility hidden in an @apply list
    expect(presetDependentUtilityTokens('.x { @apply rounded-lg shadow-md; }')).toEqual([
      'rounded-lg',
      'shadow-md',
    ]);
    expect(presetDependentUtilityTokens('.x { @apply rounded-[var(--radius)] shadow-[var(--shadow-md)]; }')).toEqual([]);
    // important marker
    expect(hasImportant('.x { top: 50% !important; }')).toBe(true);
    expect(hasImportant('.x { [&>svg]:size-3!; }')).toBe(true);
    // data-slot-only overlay selector is caller-overridable
    expect(dataSlotOnlyOverlaySelectors('[data-slot=dialog-content] { padding: 0; }')).toHaveLength(1);
    expect(dataSlotOnlyOverlaySelectors('.nop-ui-dialog-content { padding: 0; }')).toEqual([]);
    // a family wrongly added to a shared group is detected
    expect(
      groupedSelectorMembers(':is(.nop-ui-dialog-overlay, .nop-ui-tooltip-content) { color: red; }', '.nop-ui-dialog-overlay'),
    ).toContain('.nop-ui-tooltip-content');
    // missing animation declaration
    expect(familyHas('.x[data-open] { animation-name: enter; }', '.x[data-open]', '--tw-enter-opacity: 0')).toBe(false);
  });
});
