import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IMPORTANT_ALLOWED_FILES } from './cascade-layer-contract-helpers.js';
import {
  DESIGNER_EDITOR_HEADER,
  EXPECTED_DESIGNER_EDITOR_CSS_FILES,
  REGISTERED_EXCEPTION_FILES,
  REGISTERED_EXCEPTIONS,
  WRAPPED_DESIGNER_EDITOR_CSS_FILES,
  countImportantDeclarations,
  discoverDesignerEditorCssFiles,
  discoveryIssues,
  importantIdentityIssues,
  layerOwnershipIssues,
  normalizeSelector,
  scanLayerAtRules,
  unlayeredStyleRules,
  wrappedFileIssues,
} from './designer-editor-css-layering-contract-helpers.js';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

function readWorkspace(relPath: string): string {
  return readFileSync(join(workspaceRoot, relPath), 'utf8');
}

const cssByFile = new Map(
  EXPECTED_DESIGNER_EDITOR_CSS_FILES.map((relPath) => [relPath, readWorkspace(relPath)]),
);

function exceptionsFor(relPath: string) {
  return REGISTERED_EXCEPTIONS.filter((entry) => entry.file === relPath);
}

describe('M1-WI13 designer/editor CSS layering contract', () => {
  it('discovers exactly the hardcoded 8-file designer/editor CSS set', () => {
    const discovered = discoverDesignerEditorCssFiles(workspaceRoot);
    expect(discoveryIssues(discovered, EXPECTED_DESIGNER_EDITOR_CSS_FILES)).toEqual([]);
    expect(discovered).toEqual(EXPECTED_DESIGNER_EDITOR_CSS_FILES);
    expect(EXPECTED_DESIGNER_EDITOR_CSS_FILES).toHaveLength(8);
    expect(WRAPPED_DESIGNER_EDITOR_CSS_FILES).toHaveLength(8);
    expect(new Set(EXPECTED_DESIGNER_EDITOR_CSS_FILES).size).toBe(8);
  });

  it('wraps each of the 8 files in exactly one @layer base block with only registered unlayered rules', () => {
    for (const relPath of WRAPPED_DESIGNER_EDITOR_CSS_FILES) {
      expect(
        wrappedFileIssues(cssByFile.get(relPath) as string, exceptionsFor(relPath)),
        relPath,
      ).toEqual([]);
    }
    // No whole-file exceptions: every in-scope file has a base block.
    const filesWithBase = WRAPPED_DESIGNER_EDITOR_CSS_FILES.filter((relPath) =>
      scanLayerAtRules(cssByFile.get(relPath) as string).some(
        (event) => event.kind === 'block' && event.names.join(',') === 'base',
      ),
    );
    expect(filesWithBase).toEqual(WRAPPED_DESIGNER_EDITOR_CSS_FILES);
  });

  it('keeps the registered exception allowlist exact and fully attributed', () => {
    // M2-WI18: 15 -> 13. The designer minimap rule and the code-editor focus-within
    // outline rule were re-probed and moved into their file's @layer base (the wi18
    // computed probe found no unlayered competitor for either); the remaining 13
    // entries are residual-baseline normative-approved branch (b) rows.
    expect(REGISTERED_EXCEPTIONS).toHaveLength(13);
    expect(REGISTERED_EXCEPTION_FILES.sort()).toEqual(
      [
        'packages/flow-designer-renderers/src/designer-theme.css',
        'packages/flux-code-editor/src/code-editor-styles.css',
        'packages/flux-xlang-debug/src/xlang-debug.css',
        'packages/spreadsheet-renderers/src/canvas-styles.css',
      ].sort(),
    );
    for (const entry of REGISTERED_EXCEPTIONS) {
      expect(EXPECTED_DESIGNER_EDITOR_CSS_FILES, entry.selector).toContain(entry.file);
      expect(entry.owner.trim(), entry.selector).not.toBe('');
      expect(entry.reason.trim(), entry.selector).not.toBe('');
      expect(entry.count, entry.selector).toBeGreaterThan(0);
    }
    // Multiset identity: every live unlayered rule is registered once and
    // every registration is live (wrappedFileIssues already checks per file,
    // this pins the global total).
    const liveUnlayered = WRAPPED_DESIGNER_EDITOR_CSS_FILES.flatMap((relPath) =>
      unlayeredStyleRules(cssByFile.get(relPath) as string).map(
        (rule) => `${relPath}\0${normalizeSelector(rule.selector)}`,
      ),
    );
    const registered = REGISTERED_EXCEPTIONS.flatMap((entry) =>
      Array.from(
        { length: entry.count },
        () => `${entry.file}\0${normalizeSelector(entry.selector)}`,
      ),
    );
    expect(liveUnlayered.sort()).toEqual(registered.sort());
  });

  it('has no multi-name @layer statement or overreaching layer owner', () => {
    let blocks = 0;
    for (const relPath of EXPECTED_DESIGNER_EDITOR_CSS_FILES) {
      const css = cssByFile.get(relPath) as string;
      expect(layerOwnershipIssues(relPath, css), relPath).toEqual([]);
      for (const event of scanLayerAtRules(css)) {
        expect(event.kind, relPath).not.toBe('statement');
        expect(event.kind, relPath).not.toBe('malformed');
        if (event.kind === 'block') {
          blocks += 1;
          expect(event.names, relPath).toHaveLength(1);
        }
      }
    }
    expect(blocks).toBe(8);
  });

  it('keeps the !important identity unchanged (6 declarations in 2 allowlisted files)', () => {
    const designerTheme = 'packages/flow-designer-renderers/src/designer-theme.css';
    const canvas = 'packages/spreadsheet-renderers/src/canvas-styles.css';
    expect(countImportantDeclarations(cssByFile.get(designerTheme) as string)).toBe(4);
    expect(countImportantDeclarations(cssByFile.get(canvas) as string)).toBe(2);
    for (const relPath of EXPECTED_DESIGNER_EDITOR_CSS_FILES) {
      expect(
        importantIdentityIssues(cssByFile.get(relPath) as string, exceptionsFor(relPath)),
        relPath,
      ).toEqual([]);
    }
    expect(REGISTERED_EXCEPTIONS.reduce((total, entry) => total + entry.important, 0)).toBe(6);
    // M1-WI17 allowlist after M1-WI17 retirement + post-terminal C1 (6 files:
    // replication.css retired its 4 inline-winner importants via C1 token化).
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
  });

  it('rejects unlayered and media-nested unlayered fixtures (negative)', () => {
    expect(wrappedFileIssues('@layer base { .x { color: red; } }', [])).toContainEqual(
      expect.stringContaining('missing M1-WI13 header'),
    );
    expect(
      wrappedFileIssues(`/* ${DESIGNER_EDITOR_HEADER} */\n@layer base { .x { color: red; } }`, []),
    ).toEqual([]);
    expect(
      wrappedFileIssues(
        `/* ${DESIGNER_EDITOR_HEADER} */\n@layer base { .x { color: red; } }\n.y { color: blue; }`,
        [],
      ),
    ).toContainEqual(expect.stringContaining('unregistered unlayered rule: .y'));
    expect(
      wrappedFileIssues(
        `/* ${DESIGNER_EDITOR_HEADER} */\n@layer base { .x { color: red; } }\n@media screen { .y { color: blue; } }`,
        [],
      ),
    ).toContainEqual(
      expect.stringContaining('unregistered unlayered rule under @media screen: .y'),
    );
    expect(
      wrappedFileIssues(
        `/* ${DESIGNER_EDITOR_HEADER} */\n@layer base { .x { color: red; } }\n@layer base { .y { color: blue; } }`,
        [],
      ),
    ).toContainEqual(expect.stringContaining('expected exactly one @layer block'));
    // A registered exception that is not live is stale.
    expect(
      wrappedFileIssues(`/* ${DESIGNER_EDITOR_HEADER} */\n@layer base { .x { color: red; } }`, [
        {
          file: 'packages/x/src/a.css',
          selector: '.gone',
          owner: 'owner',
          reason: 'reason',
          count: 1,
          important: 0,
        },
      ]),
    ).toContainEqual(expect.stringContaining('registered exception .gone: expected 1, got 0'));
  });

  it('rejects overreaching layer ownership and multi-name statements (negative)', () => {
    expect(layerOwnershipIssues('packages/x/src/a.css', '@layer skin { .x {} }')).not.toEqual([]);
    expect(layerOwnershipIssues('packages/x/src/a.css', '@layer components { .x {} }')).not.toEqual(
      [],
    );
    expect(layerOwnershipIssues('packages/x/src/a.css', '@layer base { .x {} }')).toEqual([]);
    const statement = scanLayerAtRules('@layer base, components;');
    expect(statement).toHaveLength(1);
    expect(statement[0].kind).toBe('statement');
    expect(statement[0].names.length).toBeGreaterThan(1);
  });

  it('rejects an !important increment (negative)', () => {
    const designerTheme = 'packages/flow-designer-renderers/src/designer-theme.css';
    const css = cssByFile.get(designerTheme) as string;
    expect(
      importantIdentityIssues(
        `${css}\n.x { color: red !important; }`,
        exceptionsFor(designerTheme),
      ),
    ).toContainEqual(expect.stringContaining('expected 4 !important, got 5'));
    expect(
      importantIdentityIssues(`.x { color: red !important; }`, exceptionsFor(designerTheme)),
    ).toContainEqual(expect.stringContaining('unregistered !important'));
  });

  it('rejects discovery drift (negative)', () => {
    expect(
      discoveryIssues(
        [...EXPECTED_DESIGNER_EDITOR_CSS_FILES, 'packages/spreadsheet-core/src/extra.css'],
        EXPECTED_DESIGNER_EDITOR_CSS_FILES,
      ),
    ).toContainEqual(expect.stringContaining('unexpected css file'));
    expect(
      discoveryIssues(
        EXPECTED_DESIGNER_EDITOR_CSS_FILES.slice(1),
        EXPECTED_DESIGNER_EDITOR_CSS_FILES,
      ),
    ).toContainEqual(expect.stringContaining('missing css file'));
  });

  it('owner docs mirror the WI13 contract and audit snapshot', () => {
    const doc = readWorkspace('docs/architecture/styling-system.md');
    const heading = '## Designer And Editor CSS Normalization (M1-WI13)';
    const start = doc.indexOf(heading);
    expect(start).toBeGreaterThanOrEqual(0);
    const next = doc.indexOf('\n## ', start + heading.length);
    const section = doc.slice(start, next === -1 ? undefined : next);
    for (const keyword of [
      '@layer base',
      'keep-unlayered-registered',
      'xyflow',
      'CodeMirror',
      '!important',
      'computed-only',
      'WI14',
      'WI15',
      'WI16',
    ]) {
      expect(section, keyword).toContain(keyword);
    }

    const flowDesigner = readWorkspace('docs/architecture/flow-designer/design.md');
    expect(flowDesigner).toContain('designer-theme.css');
    expect(flowDesigner).toContain('M1-WI13');
    const reportDesigner = readWorkspace('docs/architecture/report-designer/design.md');
    expect(reportDesigner).toContain('report-field-panel.css');
    expect(reportDesigner).toContain('M1-WI13');

    expect(
      existsSync(
        join(workspaceRoot, 'docs/audits/style-system-refactor/wi13-designer-editor-css.md'),
      ),
    ).toBe(true);
  });
});
