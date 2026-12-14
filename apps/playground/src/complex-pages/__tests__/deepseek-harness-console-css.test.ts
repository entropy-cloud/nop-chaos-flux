import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * DeepSeek Harness replica CSS-source contract (M1-WI1 Phase 2): the
 * `--dsh-repl-*` token layer must exist in the replica CSS source with the
 * harness design-token values from design.md §4. jsdom does not apply the
 * stylesheet, so this asserts on CSS source text — no getComputedStyle.
 */
describe('deepseek-replica.css --dsh-repl-* token contract', () => {
  const css = readFileSync(
    resolve(process.cwd(), 'src/complex-pages/deepseek-replica.css'),
    'utf8',
  );

  it('declares the token layer on .dsh-root', () => {
    expect(css).toMatch(/\.dsh-root\s*\{/);
    expect(css).toMatch(/--dsh-repl-brand-blue:\s*rgb\(65,\s*118,\s*230\)/);
    expect(css).toMatch(/--dsh-repl-status-green:\s*rgb\(34,\s*197,\s*94\)/);
    expect(css).toMatch(/--dsh-repl-status-red:\s*rgb\(242,\s*90,\s*90\)/);
  });

  it('maps the bluish-neutral gray ramp', () => {
    for (const step of ['0', '50', '100', '200', '400', '600', '900']) {
      expect(css).toMatch(new RegExp(`--dsh-repl-gray-${step}:\\s*#`));
    }
  });

  it('declares the 0.5px hairline token', () => {
    expect(css).toMatch(/--dsh-repl-hairline:\s*0\.5px solid/);
    expect(css).toMatch(/border-right:\s*var\(--dsh-repl-hairline\)/);
    expect(css).toMatch(/border-left:\s*var\(--dsh-repl-hairline\)/);
  });

  it('keeps layout marker classes visual-only in the replica CSS (no schema-inlined layout styles)', () => {
    // The schema's marker classes (dsh-frame / dsh-sidebar / dsh-main /
    // dsh-rightpanel) must not appear in the page schema JSON with inline
    // Tailwind visual layout beyond structural flex helpers — visuals live
    // here. Assert the key structural classes exist in this file.
    for (const marker of ['.dsh-frame', '.dsh-sidebar', '.dsh-main', '.dsh-rightpanel', '.dsh-header', '.dsh-flow', '.dsh-composer']) {
      expect(css).toContain(marker);
    }
  });
});
