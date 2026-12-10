import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SYS-C2-002 (arm7 R4): the mobile-canvas wrapper must reserve at least the
 * phone-frame height + its own vertical padding, or the desktop shell's
 * fixed-height main area clips the bottom of the 375×667 / 375×780 screen.
 */
describe('replication.css mobile canvas height contract', () => {
  const css = readFileSync(
    resolve(process.cwd(), 'src/complex-pages/shared/replication.css'),
    'utf8',
  );

  it('keeps .repl-mobile-canvas min-height ≥ 667 screen + 2×16 padding', () => {
    expect(css).toMatch(/\.repl-mobile-canvas\s*\{[^}]*min-height:\s*699px/);
  });

  it('keeps the tall (375×780) canvas variant ≥ 780 screen + 2×16 padding', () => {
    expect(css).toMatch(/\.repl-mobile-canvas\[data-canvas='tall'\]\s*\{[^}]*min-height:\s*812px/);
  });
});
