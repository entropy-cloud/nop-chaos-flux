import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readDiagnosticsProbe } from './runtime.js';

const HOOK_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/pages/performance-table/use-locality-diagnostics.ts'),
  'utf8');
const PAGE_SOURCE = readFileSync(resolve(process.cwd(), 'src/pages/performance-table-page.tsx'), 'utf8');

describe('readDiagnosticsProbe single source (WA-pages-009①)', () => {
  it('runtime exports the probe reader; the locality diagnostics hook imports it and no consumer keeps a local copy', () => {
    expect(HOOK_SOURCE).toContain("readDiagnosticsProbe,\n");
    expect(HOOK_SOURCE).not.toContain('function readDiagnosticsProbe(');
    expect(PAGE_SOURCE).not.toContain('function readDiagnosticsProbe(');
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
