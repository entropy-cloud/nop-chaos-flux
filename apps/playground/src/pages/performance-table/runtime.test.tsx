import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readDiagnosticsProbe } from './runtime.js';

const HELPERS_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/pages/performance-table/locality-probe-helpers.ts'),
  'utf8');
const HOOK_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/pages/performance-table/use-locality-diagnostics.ts'),
  'utf8');
const STRUCTURAL_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/pages/performance-table/use-structural-locality-diagnostics.ts'),
  'utf8');
const PAGE_SOURCE = readFileSync(resolve(process.cwd(), 'src/pages/performance-table-page.tsx'), 'utf8');

describe('readDiagnosticsProbe single source (WA-pages-009①)', () => {
  it('runtime exports the probe reader; the shared probe-helpers module imports it and no consumer keeps a local copy', () => {
    // The single readDiagnosticsProbe consumer is the shared
    // locality-probe-helpers module (2026-12-07 runner split); every other
    // consumer must import through it rather than keeping a local copy.
    expect(HELPERS_SOURCE).toContain("readDiagnosticsProbe } from './runtime.js';");
    for (const source of [HOOK_SOURCE, STRUCTURAL_SOURCE, HELPERS_SOURCE, PAGE_SOURCE]) {
      expect(source).not.toContain('function readDiagnosticsProbe(');
    }
  });

  it('reads diagnostics probe elements from the document', () => {
    expect(readDiagnosticsProbe('[data-testid="perf-probe-absent"]')).toBeNull();

    const element = document.createElement('span');
    element.setAttribute('data-testid', 'perf-probe-present');
    document.body.appendChild(element);
    try {
      expect(readDiagnosticsProbe('[data-testid="perf-probe-present"]')).toBe(element);
    } finally {
      element.remove();
    }
  });
});
