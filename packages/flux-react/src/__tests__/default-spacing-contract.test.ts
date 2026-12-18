import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = readFileSync('src/default-spacing.css', 'utf8');

describe('default-spacing.css contract', () => {
  it('scopes tabs and field slot defaults to Flux-owned roots instead of bare shared slots', () => {
    expect(styles).toContain(".nop-flux-root [data-slot='tabs-content']");
    expect(styles).toContain(".nop-page [data-slot='tabs-content']");
    expect(styles).toContain(".nop-form [data-slot='tabs-content']");
    expect(styles).toContain(".nop-container [data-slot='tabs-content']");

    expect(styles).toContain(".nop-field [data-slot='field-label']");
    expect(styles).toContain(".nop-field [data-slot='field-required']");
    expect(styles).toContain(".nop-field [data-slot='field-error']");
    expect(styles).toContain(".nop-field [data-slot='field-hint']");
    expect(styles).toContain(".nop-field [data-slot='field-description']");

    expect(styles).not.toContain("\n  [data-slot='tabs-content'] {");
    expect(styles).not.toContain("\n  [data-slot='field-label'] {");
    expect(styles).not.toContain("\n  [data-slot='field-required'] {");
    expect(styles).not.toContain("\n  [data-slot='field-error'] {");
    expect(styles).not.toContain("\n  [data-slot='field-hint'] {");
    expect(styles).not.toContain("\n  [data-slot='field-description'] {");
  });

  it('carries the bare-container baseline on the no-wrapper root via data-container-bare (plan 641 UR-14)', () => {
    expect(styles).toContain(
      ".nop-container[data-container-bare] {\n    display: flex;\n    flex-direction: column;\n    gap: var(--space-form-item-gap);\n  }",
    );
  });

  it('drives horizontal field label width through --field-label-width with an auto fallback', () => {
    expect(styles).toContain(
      ".nop-field[data-label-align='left'] [data-slot='field-label']",
    );
    expect(styles).toContain(
      ".nop-field[data-label-align='right'] [data-slot='field-label']",
    );
    expect(styles).toContain('width: var(--field-label-width, auto);');
    expect(styles).toContain('overflow-wrap: break-word;');
    expect(styles).not.toContain('width: var(--field-label-width);');
    expect(styles).not.toContain('width: var(--field-label-width, 96px)');
  });
});

describe('form-actions alignment contract (plan 499, R2-3b)', () => {
  it('stacks actions confirm-first on narrow viewports and right-aligns them from sm (40rem)', () => {
    expect(styles).toContain(
      ".nop-form > [data-slot='form-actions'] {\n    display: flex;\n    flex-direction: column-reverse;",
    );
    expect(styles).toContain('@media (min-width: 40rem)');
    expect(styles).toContain(
      ".nop-form > [data-slot='form-actions'] {\n      flex-direction: row;\n      justify-content: flex-end;\n    }",
    );
    expect(styles).toContain(
      '.nop-form > [data-slot=\'form-actions\'] button {\n      min-width: var(--overlay-anatomy-footer-button-min-width);\n    }',
    );
  });

  it('keeps the form-actions gap on its own token (footer channel keeps --overlay-anatomy-footer-gap)', () => {
    expect(styles).toContain('gap: var(--space-form-actions-gap);');
    expect(styles).not.toContain(
      ".nop-form > [data-slot='form-actions'] {\n      gap: var(--overlay-anatomy-footer-gap);",
    );
  });
});

describe('field typography token contract (M1-WI10)', () => {
  const occurrences = (needle: string) => styles.split(needle).length - 1;

  it('consumes the WI5 field typography tokens for label, message, remark and legend', () => {
    expect(styles).toContain('font-size: var(--field-label-font-size);');
    expect(styles).toContain('font-weight: var(--field-label-font-weight);');
    expect(styles).toContain('line-height: var(--field-label-line-height);');
    expect(styles).toContain('padding-top: var(--field-label-padding-top);');
    expect(styles).toContain('font-size: var(--field-remark-font-size);');
    expect(styles).toContain('font-size: var(--fieldset-legend-font-size);');
    expect(styles).toContain('font-weight: var(--fieldset-legend-font-weight);');

    // error rule + the combined hint/description rule share the message token family.
    expect(occurrences('font-size: var(--field-message-font-size);')).toBe(2);
    expect(occurrences('line-height: var(--field-message-line-height);')).toBe(2);
  });

  it('leaves no migrated field typography literal behind', () => {
    for (const literal of [
      'font-size: 13px;',
      'font-size: 12px;',
      'font-size: 11px;',
      'font-size: 0.875rem;',
      'line-height: 1.4;',
      'padding-top: 6px;',
      'font-weight: 500;',
    ]) {
      expect(styles, `residual migrated literal: ${literal}`).not.toContain(literal);
    }
  });

  it('keeps the registered residuals and remark line-height inheritance', () => {
    // Registered, not migrated: layout literal + required marker + node error family.
    expect(styles).toContain('padding: 4px var(--space-field-label-gap);');
    expect(styles).toContain('margin-left: 2px;');
    expect(styles).toContain('font-size: 0.75rem;');
    expect(styles).toContain('font-size: 0.6875rem;');

    const remarkRule = styles.slice(
      styles.indexOf("[data-slot='field-remark']"),
      styles.indexOf('.nop-schema-root-fallback'),
    );
    expect(remarkRule).toContain('font-size: var(--field-remark-font-size);');
    expect(remarkRule).not.toMatch(/line-height\s*:/);
  });
});
