import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Post-terminal CSS audit A1 (docs/audits/2026-12-20-1857-deep-audit-css-system.md):
// HSL-channel tokens (`214 32% 91%` triplets owned by theme-tokens) must only be
// consumed as `hsl(var(--token))` — a bare `var(--border)` inside a border
// shorthand is invalid at computed-value time and silently drops the whole
// declaration (the `[data-bordered]` table borders stopped rendering when
// M1-WI11 introduced this). Format rule: styling-system.md §Theme Token
// Ownership And Extension Contract (M1-WI4).

const CHANNEL_TOKENS = [
  'accent',
  'accent-foreground',
  'background',
  'border',
  'card',
  'card-foreground',
  'danger',
  'danger-foreground',
  'destructive',
  'destructive-foreground',
  'foreground',
  'info',
  'info-foreground',
  'input',
  'muted',
  'muted-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'ring',
  'secondary',
  'secondary-foreground',
  'secondary-surface',
  'secondary-surface-hover',
  'sidebar',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-ring',
  'success',
  'success-bg',
  'success-foreground',
  'warning',
  'warning-bg',
  'warning-foreground',
] as const;

const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', 'coverage']);

function collectPackageCssFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectPackageCssFiles(full, out);
    } else if (entry.endsWith('.css')) {
      out.push(full);
    }
  }
  return out;
}

/** True when `varIndex` (position of the `v` in `var(--token)`) sits inside
 * the open paren of an `hsl(` on the same line. Accepts `hsl(var(--border))`,
 * `hsl(var(--border) / 0.6)` and nested fallback chains like
 * `hsl(var(--primary-dark, var(--primary, 221 83% 45%)))`. A `(` pairs with a
 * `)` already seen only when that group lies entirely left of the needle. */
function isWrappedInHsl(line: string, varIndex: number): boolean {
  let pendingCloses = 0;
  for (let i = varIndex - 1; i >= 0; i--) {
    const ch = line[i];
    if (ch === ')') {
      pendingCloses++;
    } else if (ch === '(') {
      if (pendingCloses > 0) {
        pendingCloses--;
      } else if (line.startsWith('hsl', Math.max(0, i - 3))) {
        return true;
      }
    }
  }
  return false;
}

/** Consumption = a non-custom-property declaration line that reads a channel
 * token outside any `hsl(…)` wrap. Declaration-position var composition
 * (`--sidebar-border: var(--border)`) is a legal channel→channel derivation
 * and is exempt. */
function findUnwrappedChannelConsumptions(css: string): string[] {
  const offenders: string[] = [];
  const lines = css.split('\n');
  for (const token of CHANNEL_TOKENS) {
    const needle = `var(--${token}`;
    lines.forEach((line, lineNo) => {
      if (line.trimStart().startsWith('--')) return;
      let from = 0;
      for (;;) {
        const index = line.indexOf(needle, from);
        if (index < 0) break;
        from = index + needle.length;
        const nextChar = line[index + needle.length];
        // Skip longer names that merely share a prefix (e.g. --border-surface).
        if (nextChar && /[a-z0-9-]/.test(nextChar)) continue;
        if (!isWrappedInHsl(line, index)) {
          offenders.push(`--${token} (line ${lineNo + 1})`);
        }
      }
    });
  }
  return offenders;
}

describe('channel-token consumption format (post-terminal audit A1)', () => {
  const tableCss = readFileSync('src/styles/table.css', 'utf8');

  it('keeps the A1 regression fixed: bordered-table borders consume hsl(var(--border))', () => {
    expect(tableCss).toContain('border: 1px solid hsl(var(--border));');
    expect(tableCss).toContain('border-left: 1px solid hsl(var(--border));');
    expect(tableCss).not.toContain('solid var(--border)');
  });

  it('finds no unwrapped HSL-channel token consumption in any package CSS file', () => {
    const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
    const cssFiles = collectPackageCssFiles(join(repoRoot, 'packages'));
    expect(cssFiles.length).toBeGreaterThan(10);
    const offenders = cssFiles.flatMap((file) => {
      const found = findUnwrappedChannelConsumptions(readFileSync(file, 'utf8'));
      return found.map((entry) => `${file}: ${entry}`);
    });
    expect(offenders).toEqual([]);
  });
});
