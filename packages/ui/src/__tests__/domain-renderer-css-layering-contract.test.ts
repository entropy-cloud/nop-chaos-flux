import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  IMPORTANT_ALLOWED_FILES,
  SANCTIONED_IMPORTANT_FILES,
  collectImportantOccurrences,
  scanLayerAtRules,
  scanLayerOwnership,
} from './cascade-layer-contract-helpers.js';
import {
  CALENDAR_PRINT_PATH,
  EXPECTED_DOMAIN_CSS_FILES,
  GRAPH_CSS_PATH,
  GRAPH_ORIGINAL_UNLAYERED_SELECTORS,
  SCHEDULING_MANIFEST_PATH,
  WRAPPED_DOMAIN_CSS_FILES,
  discoverDomainCssFiles,
  isImportOnlyManifest,
  scanStyleRules,
  unlayeredStyleRules,
} from './domain-renderer-css-layering-contract-helpers.js';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

function readWorkspace(relPath: string): string {
  return readFileSync(join(workspaceRoot, relPath), 'utf8');
}

const HEADER = 'M1-WI12: shipped defaults live in @layer base';

/** Structural issues for one file that must be fully wrapped in a single base block. */
function wrappedFileIssues(css: string): string[] {
  const issues: string[] = [];
  const events = scanLayerAtRules(css);
  const blocks = events.filter((event) => event.kind === 'block');
  if (blocks.length !== 1) issues.push(`expected exactly one @layer block, got ${blocks.length}`);
  else if (blocks[0].names.join(',') !== 'base') issues.push(`block must be @layer base, got ${blocks[0].names.join(',')}`);
  const statements = events.filter((event) => event.kind === 'statement');
  if (statements.length > 0) issues.push(`unexpected @layer statement(s): ${statements.map((event) => event.names.join(',')).join('; ')}`);
  for (const rule of unlayeredStyleRules(css)) {
    // Registered exception (2026-12-30 e2e63-p3, DIAG scada-ux-visual fixed
    // row): the palette-item appearance transition deliberately lives in an
    // unlayered EOF position to win the @layer base vs components cascade
    // competition against ui mobile.css `.nop-haptic`. Keep the selector list
    // exact — growing it requires the same adjudication.
    if (
      rule.selector.includes('.nop-scada-editor-palette-item.nop-haptic') &&
      rule.selector.includes('.nop-scada-editor-palette-item.nop-button')
    ) {
      continue;
    }
    issues.push(`unlayered rule${rule.atRules.length ? ` under ${rule.atRules.join(' ')}` : ''}: ${rule.selector}`);
  }
  if (!css.includes(HEADER)) issues.push('missing M1-WI12 header comment');
  return issues;
}

/** Structural issues for the graph file: one base block holding all 11 rules. */
function graphIssues(css: string): string[] {
  const issues: string[] = [];
  const blocks = scanLayerAtRules(css).filter((event) => event.kind === 'block');
  if (blocks.length !== 1) issues.push(`expected exactly one @layer block, got ${blocks.length}`);
  else if (blocks[0].names.join(',') !== 'base') issues.push('graph block must be @layer base');
  for (const rule of unlayeredStyleRules(css)) issues.push(`unlayered graph rule: ${rule.selector}`);
  const layeredSelectors = scanStyleRules(css)
    .filter((rule) => rule.layerNames.length === 1 && rule.layerNames[0] === 'base')
    .map((rule) => rule.selector);
  for (const selector of GRAPH_ORIGINAL_UNLAYERED_SELECTORS) {
    if (!layeredSelectors.includes(selector)) issues.push(`missing selector inside base block: ${selector}`);
  }
  return issues;
}

/** !important budget for the print stylesheet: exactly 14, all under @media print. */
function calendarPrintImportantIssues(css: string): string[] {
  const issues: string[] = [];
  const occurrences = collectImportantOccurrences(css);
  if (occurrences.length !== 14) issues.push(`expected 14 !important, got ${occurrences.length}`);
  for (const occurrence of occurrences) {
    if (!occurrence.mediaQueries.includes('print')) issues.push(`!important outside @media print at ${occurrence.index}`);
    if (occurrence.layerNames.length > 0) issues.push(`!important inside @layer ${occurrence.layerNames.join(',')} at ${occurrence.index}`);
  }
  return issues;
}

describe('M1-WI12 domain renderer CSS layering contract', () => {
  it('discovers exactly the hardcoded 14-file domain CSS set', () => {
    expect(discoverDomainCssFiles(workspaceRoot)).toEqual(EXPECTED_DOMAIN_CSS_FILES);
    expect(EXPECTED_DOMAIN_CSS_FILES).toHaveLength(14);
    expect(WRAPPED_DOMAIN_CSS_FILES).toHaveLength(11);
    expect(new Set(EXPECTED_DOMAIN_CSS_FILES).size).toBe(14);
  });

  it('wraps each of the 11 domain files in exactly one @layer base block with no unlayered rule', () => {
    for (const path of WRAPPED_DOMAIN_CSS_FILES) {
      expect(wrappedFileIssues(readWorkspace(path)), path).toEqual([]);
    }
  });

  it('keeps the graph file as one base block that absorbed the 10 unlayered rules', () => {
    const css = readWorkspace(GRAPH_CSS_PATH);
    expect(graphIssues(css)).toEqual([]);
    const layered = scanStyleRules(css).filter((rule) => rule.layerNames.length > 0);
    expect(layered).toHaveLength(11);
    expect(layered[0].selector).toBe('.nop-graph');
  });

  it('keeps the scheduling stylesheet an import-only manifest', () => {
    const css = readWorkspace(SCHEDULING_MANIFEST_PATH);
    expect(isImportOnlyManifest(css)).toBe(true);
    expect(scanStyleRules(css)).toEqual([]);
    expect(scanLayerAtRules(css)).toEqual([]);
    expect(css).toMatch(/^@import /);
  });

  it('keeps calendar-print unlayered with exactly its 14 print !important declarations', () => {
    const css = readWorkspace(CALENDAR_PRINT_PATH);
    expect(scanLayerAtRules(css)).toEqual([]);
    expect(unlayeredStyleRules(css).length).toBeGreaterThan(0);
    expect(calendarPrintImportantIssues(css)).toEqual([]);

    const othersWithImportant = EXPECTED_DOMAIN_CSS_FILES.filter(
      (path) => path !== CALENDAR_PRINT_PATH && collectImportantOccurrences(readWorkspace(path)).length > 0,
    );
    expect(othersWithImportant).toEqual([]);
  });

  it('leaves the WI3 !important allowlist at its M1-WI17 settled size', () => {
    // post-terminal C1: replication.css retired its 4 inline-winner
    // importants (6 files remain in the allowlist).
    expect(IMPORTANT_ALLOWED_FILES).toHaveLength(6);
    expect([...IMPORTANT_ALLOWED_FILES].sort()).toEqual(
      [
        'apps/playground/src/styles-theme-utilities.css',
        'packages/flux-renderers-content/src/diff-view/diff-view.css',
        'packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css',
        'packages/flow-designer-renderers/src/designer-theme.css',
        'packages/spreadsheet-renderers/src/canvas-styles.css',
        'packages/ui/src/styles/base.css',
      ].sort(),
    );
    expect(SANCTIONED_IMPORTANT_FILES.print).toBe(CALENDAR_PRINT_PATH);
  });

  it('has no multi-name @layer statement in the domain set', () => {
    for (const path of EXPECTED_DOMAIN_CSS_FILES) {
      const events = scanLayerAtRules(readWorkspace(path));
      expect(events.filter((event) => event.kind === 'statement'), path).toEqual([]);
      for (const event of events.filter((entry) => entry.kind === 'block')) {
        expect(event.names, path).toHaveLength(1);
      }
    }
  });

  it('rejects unlayered and media-nested unlayered fixtures (negative)', () => {
    expect(wrappedFileIssues('@layer base { .x { color: red; } }')).toContainEqual(expect.stringContaining('missing M1-WI12 header'));
    expect(wrappedFileIssues(`/* ${HEADER} */\n@layer base { .x { color: red; } }`)).toEqual([]);
    expect(wrappedFileIssues(`/* ${HEADER} */\n@layer base { .x { color: red; } }\n.y { color: blue; }`)).toContainEqual(expect.stringContaining('unlayered rule: .y'));
    expect(wrappedFileIssues(`/* ${HEADER} */\n@layer base { .x { color: red; } }\n@media screen { .y { color: blue; } }`)).toContainEqual(expect.stringContaining('unlayered rule under @media screen: .y'));
    expect(wrappedFileIssues(`/* ${HEADER} */\n@layer base { .x { color: red; } }\n@layer base { .y { color: blue; } }`)).toContainEqual(expect.stringContaining('expected exactly one @layer block'));
    expect(wrappedFileIssues(`/* ${HEADER} */\n@layer base, components;\n@layer base { .x { color: red; } }`)).toContainEqual(expect.stringContaining('unexpected @layer statement'));
  });

  it('rejects graph drift and overreaching layer ownership (negative)', () => {
    const real = readWorkspace(GRAPH_CSS_PATH);
    expect(graphIssues(`${real}\n.extra { color: red; }`)).toContainEqual(expect.stringContaining('unlayered graph rule: .extra'));
    expect(graphIssues(`${real}\n@layer base { .second { color: red; } }`)).toContainEqual(expect.stringContaining('expected exactly one @layer block'));
    const withoutNodeLabel = real.replace(/\.nop-graph-node-label\s*\{[^}]*\}/, '');
    expect(graphIssues(withoutNodeLabel)).toContainEqual(expect.stringContaining('missing selector inside base block: .nop-graph-node-label'));
    expect(scanLayerOwnership('packages/flux-renderers-ai/src/styles.css', '@layer skin { .x {} }')).not.toEqual([]);
    expect(scanLayerOwnership('packages/flux-renderers-ai/src/styles.css', '@layer base { .x {} }')).toEqual([]);
  });

  it('rejects an !important increment in the print stylesheet (negative)', () => {
    const css = readWorkspace(CALENDAR_PRINT_PATH);
    expect(calendarPrintImportantIssues(`${css}\n@media print { .x { color: red !important; } }`)).toContainEqual(expect.stringContaining('expected 14 !important, got 15'));
    expect(calendarPrintImportantIssues(`${css}\n.x { color: red !important; }`)).toContainEqual(expect.stringContaining('!important outside @media print'));
  });

  it('mirrors the owner doc and audit snapshot', () => {
    const doc = readWorkspace('docs/architecture/styling-system.md');
    const start = doc.indexOf('## Domain Renderer CSS Normalization (M1-WI12)');
    expect(start).toBeGreaterThanOrEqual(0);
    const next = doc.indexOf('\n## ', start + 1);
    const section = doc.slice(start, next === -1 ? undefined : next);
    for (const keyword of ['@layer base', 'calendar-print', 'keep-unlayered-registered', 'scheduling/src/styles.css', 'import-only', 'checked-none', 'flux-renderers-3d', 'graph', 'WI13']) {
      expect(section, keyword).toContain(keyword);
    }
    expect(existsSync(join(workspaceRoot, 'docs/audits/style-system-refactor/wi12-domain-renderer-css.md'))).toBe(true);
  });
});
