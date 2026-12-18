import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buttonVariants } from '../components/ui/button.js';

/**
 * V12e 族2 (G1-R2-视角3-02, plan 487, proof-first): the flux button renderer
 * emits `aria-pressed` / `data-active` (plan 485 emission side) and the button
 * skin must consume both tokens with a subtle pressed treatment consistent
 * with the existing variant hovers (aria-expanded trio precedent).
 *
 * M1-WI7: the variant table moved into the components layer, so the pressed
 * branches are pinned against packages/ui/src/styles/components.css while the
 * className contract carries the stable `nop-button-variant-*` markers.
 */
describe('ui button — pressed-state visual branches (G1-R2-视角3-02)', () => {
  const variants = ['default', 'primary', 'outline', 'secondary', 'ghost'] as const;
  const css = readFileSync('src/styles/components.css', 'utf8');

  const variantRule = (variant: string): string => {
    const rule = css.match(new RegExp(`\\.nop-button-variant-${variant} \\{[^}]*\\}`));
    expect(rule, `components.css rule for variant ${variant}`).toBeTruthy();
    return rule![0];
  };

  it('className carries the stable variant markers', () => {
    for (const variant of variants) {
      expect(buttonVariants({ variant })).toContain(`nop-button-variant-${variant}`);
    }
  });

  it('every common variant consumes aria-pressed', () => {
    for (const variant of variants) {
      expect(variantRule(variant)).toMatch(/aria-pressed:/);
    }
  });

  it('every common variant consumes data-active', () => {
    for (const variant of variants) {
      expect(variantRule(variant)).toMatch(/data-active:/);
    }
  });

  it('pressed treatment is consistent with the variant hover weight (muted overlay trio)', () => {
    for (const variant of ['outline', 'ghost'] as const) {
      const rule = variantRule(variant);
      expect(rule).toContain('aria-pressed:bg-muted');
      expect(rule).toContain('data-active:bg-muted');
    }
    const secondary = variantRule('secondary');
    expect(secondary).toContain('aria-pressed:bg-secondary/80');
    expect(secondary).toContain('data-active:bg-secondary/80');
    for (const variant of ['default', 'primary'] as const) {
      const rule = variantRule(variant);
      expect(rule).toContain('aria-pressed:bg-primary/85');
      expect(rule).toContain('data-active:bg-primary/85');
    }
  });
});
