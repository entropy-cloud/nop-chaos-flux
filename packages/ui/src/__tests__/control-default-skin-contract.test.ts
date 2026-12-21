import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  findRule,
  hasDefaultUtility,
  hasImportant,
  tokenConsumed,
} from './control-default-skin-contract-helpers.js';

/**
 * M1-WI7 — control default-skin migration contract.
 *
 * Pins the carrier (packages/ui/src/styles/components.css) and the migrated
 * TSX surfaces so the pre-WI7 class-table defaults cannot silently return:
 * - TSX files keep behavior/markers/data attributes but no default utilities;
 * - the carrier stays a single @layer components block without !important;
 * - WI5-mapped tokens are consumed with the documented exceptions kept literal;
 * - helpers (`buttonVariants`/`toggleVariants`/`buttonGroupVariants`) return
 *   stable nop-* markers instead of utility strings.
 */
// repo root: packages/ui/src/__tests__ -> four levels up
const ROOT = join(import.meta.dirname, '../../../..');
const CSS_PATH = 'packages/ui/src/styles/components.css';

import { join } from 'node:path';

const MIGRATED_FILES = [
  'packages/ui/src/components/ui/button.tsx',
  'packages/ui/src/components/ui/button-group.tsx',
  'packages/ui/src/components/ui/input.tsx',
  'packages/ui/src/components/ui/textarea.tsx',
  'packages/ui/src/components/ui/input-group.tsx',
  'packages/ui/src/components/ui/select.tsx',
  'packages/ui/src/components/ui/native-select.tsx',
  'packages/ui/src/components/ui/toggle.tsx',
  'packages/ui/src/components/ui/toggle-group.tsx',
] as const;

const css = readFileSync(join(ROOT, CSS_PATH), 'utf8');

function sourceOf(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped} \\{[^}]*\\}`));
  expect(match, `components.css rule for ${selector}`).toBeTruthy();
  return match![0];
}

describe('M1-WI7 carrier contract', () => {
  it('keeps the carrier a single @layer components block with v4 headers', () => {
    expect(css.startsWith('@reference "tailwindcss";')).toBe(true);
    expect(css).toContain('@reference "../../../theme-tokens/src/styles.css";');
    expect(css).toContain('@custom-variant dark');
    // The only @plugin mention is the historical comment; comments are masked
    // before the negative scan.
    const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
    expect(cssNoComments).not.toContain('@plugin');
    expect(cssNoComments.match(/@layer/g)?.length).toBe(1);
    expect(cssNoComments).not.toMatch(/!\s*important/);
  });

  it('migrated TSX files carry markers and data attributes without default utilities', () => {
    for (const path of MIGRATED_FILES) {
      const source = sourceOf(path);
      expect(source, path).not.toMatch(/\bcva\(/);
      expect(source, path).not.toMatch(/'(?:bg|text|h-\d|px|py|rounded|gap)-[\w.\-[][^']*'/);
    }
    const button = sourceOf(MIGRATED_FILES[0]);
    expect(button).toContain('data-variant={resolvedVariant}');
    expect(button).toContain('data-size={resolvedSize}');
    expect(button).toContain('nop-button-variant-');
  });

  it('keeps helper exports on stable nop-* markers instead of utilities', () => {
    const variants = sourceOf(MIGRATED_FILES[0]);
    expect(variants).toContain('nop-button-variant-${');
    expect(variants).toContain('nop-button-size-${');
    const toggle = sourceOf('packages/ui/src/components/ui/toggle.tsx');
    expect(toggle).toContain('nop-toggle-variant-${');
    const group = sourceOf('packages/ui/src/components/ui/button-group.tsx');
    expect(group).toContain('nop-button-group-orientation-${');
  });

  it('pins the button base shape/focus ring and variant fills', () => {
    const base = rule('.nop-button');
    expect(base).toContain('focus-visible:ring-[length:var(--control-ring-width)]');
    expect(base).toContain('focus-visible:ring-ring/50');
    expect(base).toContain('rounded-(--control-radius)');
    expect(base).toContain('border border-transparent');
    expect(base).toContain(
      'line-height: calc(var(--control-line-height-sm) * var(--control-font-size-sm))',
    );
    expect(rule('.nop-button-variant-default')).toContain('bg-primary');
    expect(rule('.nop-button-variant-default')).toContain('text-primary-foreground');
    expect(rule('.nop-button-variant-outline')).toContain('border-border');
    // compact sm keeps the documented literal 12px and inherits line-height.
    expect(rule('.nop-button-size-sm')).toContain('line-height: inherit');
  });

  it('pins the pressed-state weights and status colors in the carrier', () => {
    expect(rule('.nop-button-variant-outline')).toContain('aria-pressed:bg-muted');
    expect(rule('.nop-button-variant-ghost')).toContain('data-active:bg-muted');
    expect(rule('.nop-button-variant-secondary')).toContain('aria-pressed:bg-secondary/80');
    expect(rule('.nop-button-variant-default')).toContain('aria-pressed:bg-primary/85');
    for (const [variant, bg, fg] of [
      ['info', 'bg-info', 'text-info-foreground'],
      ['success', 'bg-success', 'text-success-foreground'],
      ['warning', 'bg-warning', 'text-warning-foreground'],
      ['danger', 'bg-danger', 'text-danger-foreground'],
    ] as const) {
      const selector = `.nop-button-variant-${variant}`;
      expect(css).toContain(`${selector} {`);
      expect(css).toContain(bg);
      expect(css).toContain(fg);
    }
  });

  it('pins geometry tracks and documented radius exceptions', () => {
    expect(rule(".nop-input[data-size='default']")).toContain('--control-height-md');
    expect(rule(".nop-input[data-size='sm']")).toContain('--control-height-sm');
    expect(rule(".nop-select-trigger[data-size='xs']")).toContain('--control-height-sm');
    expect(rule(".nop-native-select-control[data-size='xs']")).toContain(
      'rounded-[calc(var(--radius)-2px)]',
    );
    expect(rule('.nop-button-size-xs')).toContain('--control-radius-compact');
    expect(rule('.nop-button-size-sm')).toContain('min(var(--radius-md),12px)');
    expect(rule('.nop-toggle-size-sm')).toContain('min(var(--radius-md),12px)');
    expect(rule('.nop-textarea')).toContain('--field-textarea-min-height');
    // compact typography: font token only — line-height stays inherited.
    expect(rule('.nop-button-size-sm')).toContain('--control-font-size-compact');
    expect(rule('.nop-button-size-sm')).not.toContain('--control-line-height');
    expect(rule('.nop-toggle-size-sm')).toContain('--control-font-size-compact');
  });

  it('keeps the WI5 token family consumed across the migrated rules', () => {
    for (const token of [
      '--control-height-xs',
      '--control-height-sm',
      '--control-height-md',
      '--control-height-lg',
      '--control-padding-x',
      '--control-padding-x-compact',
      '--field-padding-x',
      '--control-icon-size-xs',
      '--control-icon-size-sm',
      '--control-icon-size-md',
      '--control-gap-xs',
      '--control-gap-md',
      '--control-font-size-xs',
      '--control-font-size-sm',
      '--control-font-size-base',
      '--control-font-size-compact',
      '--control-font-weight',
      '--control-radius',
      '--control-radius-compact',
      '--control-ring-width',
      '--control-disabled-opacity',
      '--control-border-width',
      '--field-textarea-min-height',
      // NOTE: --field-label-padding-top is consumed by the Flux renderer field
      // typography in packages/flux-react/src/default-spacing.css (WI10), not
      // by the UI carrier migrated in WI7.
    ]) {
      // Tokens are consumed either explicitly (var(--token)) or through the
      // @apply shorthand `utility-(--token)`.
      expect(css.includes(`var(${token})`) || new RegExp(`\\(${token}\\)`).test(css), token).toBe(
        true,
      );
    }
  });

  it('keeps the InputGroup override scoped away from raw slot visitors', () => {
    // CommandInput renders a bare [data-slot=input-group-control] input that
    // must not inherit the Input skin — the override requires the nop-input
    // marker too.
    expect(css).toContain(".nop-input[data-slot='input-group-control']");
    expect(css).not.toMatch(/^\s*\[data-slot='input-group-control'\]/m);
  });

  it('documents the contract in the owner docs and audit snapshot', () => {
    const styling = readFileSync(join(ROOT, 'docs/architecture/styling-system.md'), 'utf8');
    expect(styling).toContain('Control Default Skin Migration (M1-WI7)');
    const compat = readFileSync(join(ROOT, 'docs/architecture/theme-compatibility.md'), 'utf8');
    expect(compat).toContain('@reference');
    const markers = readFileSync(
      join(ROOT, 'docs/architecture/renderer-markers-and-selectors.md'),
      'utf8',
    );
    expect(markers).toContain('nop-button-variant-');
    const audit = readFileSync(
      join(ROOT, 'docs/audits/style-system-refactor/wi7-control-skin-migration.md'),
      'utf8',
    );
    expect(audit).toContain('M1-WI7');
  });

  it('negative fixtures: the detectors catch each regression class', () => {
    const fixture =
      '@layer components { .nop-button { color: red; } .nop-button-variant-x { background: blue; } }';
    // missing marker selector
    expect(findRule(fixture, '.nop-button-variant-missing')).toBeUndefined();
    expect(findRule(fixture, '.nop-button-variant-x')).toContain('background: blue');
    // utility default flowing back into TSX
    expect(hasDefaultUtility("className = 'bg-primary h-8 rounded-lg px-2.5'")).toBe(true);
    expect(hasDefaultUtility("className = 'nop-button nop-button-variant-default'")).toBe(false);
    // missing token consumption
    expect(tokenConsumed(fixture, '--control-height-sm')).toBe(false);
    expect(tokenConsumed('.x { height: var(--control-height-sm); }', '--control-height-sm')).toBe(
      true,
    );
    expect(tokenConsumed('.x { height: h-(--control-height-sm); }', '--control-height-sm')).toBe(
      true,
    );
    // important marker
    expect(hasImportant('.x { color: red !important; }')).toBe(true);
    expect(hasImportant(fixture)).toBe(false);
    // 12px / rounded-md exceptions must not be mapped to the compact token
    expect(rule('.nop-button-size-sm')).not.toContain('--control-radius-compact');
    expect(rule(".nop-native-select-control[data-size='xs']")).not.toContain(
      '--control-radius-compact',
    );
    expect(rule(".nop-native-select-control[data-size='xs']")).toContain(
      'rounded-[calc(var(--radius)-2px)]',
    );
    // InputGroupButton must not overwrite the Button data-size semantics
    const inputGroup = sourceOf('packages/ui/src/components/ui/input-group.tsx');
    expect(inputGroup).toContain('data-input-group-size=');
    expect(inputGroup).not.toMatch(/<Button[^>]*\sdata-size=\{size\}/);
  });
});
