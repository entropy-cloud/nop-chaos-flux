import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_LAYER_ORDER,
  COMPONENTS_CSS_PATH,
  HISTORICAL_IMPORTANT_FILES,
  IMPORTANT_ALLOWED_FILES,
  LAYERS_CSS_PATH,
  SANCTIONED_IMPORTANT_FILES,
  collectImportantOccurrences,
  evaluateImportantPolicy,
  isAllowedLayerBlock,
  listSourceCssFiles,
  scanLayerAtRules,
  scanLayerOwnership,
  validateCanonicalLayerOrderCss,
  type CascadeLayerName,
  type LayerAtRule,
} from './cascade-layer-contract-helpers.js';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

function readWorkspace(relPath: string): string {
  return readFileSync(join(workspaceRoot, relPath), 'utf8');
}

function readJson<T>(relPath: string): T {
  return JSON.parse(readWorkspace(relPath)) as T;
}

function readMarkdownSection(markdown: string, title: string): string {
  const heading = `## ${title}`;
  const start = markdown.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const next = markdown.indexOf('\n## ', bodyStart);
  return markdown.slice(bodyStart, next === -1 ? undefined : next);
}

const sourceCssFiles = listSourceCssFiles(workspaceRoot);
const sourceCss = new Map(sourceCssFiles.map((relPath) => [relPath, readWorkspace(relPath)]));

function cssAt(relPath: string): string {
  return sourceCss.get(relPath) ?? readWorkspace(relPath);
}

describe('canonical cascade layer order is single-sourced', () => {
  it('layers.css contains only the six-name order statement with properties first', () => {
    const css = cssAt(LAYERS_CSS_PATH);
    expect(validateCanonicalLayerOrderCss(css)).toEqual([]);

    const events: LayerAtRule[] = scanLayerAtRules(css);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('statement');
    expect(events[0].names).toEqual([...CANONICAL_LAYER_ORDER]);
    expect(events[0].names).toHaveLength(6);
    expect(new Set(events[0].names).size).toBe(6);
    expect(
      events[0].names.map((name) => CANONICAL_LAYER_ORDER.indexOf(name as CascadeLayerName)),
    ).toEqual([0, 1, 2, 3, 4, 5]);
    expect(events[0].names[0]).toBe('properties');
    expect(events[0].names.at(-1)).toBe('utilities');
    expect(events[0].names.indexOf('skin')).toBeGreaterThan(events[0].names.indexOf('components'));
    expect(events[0].names.indexOf('skin')).toBeLessThan(events[0].names.indexOf('utilities'));
  });

  it('rejects a non-canonical or extra statement in layers.css and accepts comments only', () => {
    expect(
      validateCanonicalLayerOrderCss(
        '/* canonical */\n@layer properties, theme, base, components, skin, utilities;',
      ),
    ).toEqual([]);
    expect(
      validateCanonicalLayerOrderCss('@layer theme, base, components, skin, utilities;'),
    ).not.toEqual([]);
    expect(
      validateCanonicalLayerOrderCss(
        '@layer properties, theme, base, components, skin, utilities;\n@layer skin;',
      ),
    ).not.toEqual([]);
    expect(
      validateCanonicalLayerOrderCss(
        '@layer properties, theme, base, components, skin, utilities; .x{}',
      ),
    ).not.toEqual([]);
  });

  it('forbids every @layer statement outside layers.css and ignores comments and strings', () => {
    const statementViolations: string[] = [];
    for (const relPath of sourceCssFiles) {
      if (relPath === LAYERS_CSS_PATH) continue;
      for (const event of scanLayerAtRules(cssAt(relPath))) {
        if (event.kind === 'statement') {
          statementViolations.push(`${relPath}: ${event.names.join(',')}`);
        }
      }
    }
    expect(statementViolations).toEqual([]);

    expect(scanLayerAtRules("/* @layer skin; */ .x { content: '@layer skin;'; }")).toEqual([]);
    expect(scanLayerAtRules('@layer base { .x {} }')).toHaveLength(1);
    expect(scanLayerOwnership('packages/x/src/extra.css', '@layer skin;')).toHaveLength(1);
    expect(
      scanLayerOwnership(
        'packages/x/src/extra.css',
        '@layer theme, base, components, skin, utilities;',
      ),
    ).toHaveLength(1);
    expect(
      scanLayerOwnership(
        'packages/x/src/extra.css',
        '@layer properties, theme, base, components, skin, utilities;',
      ),
    ).toHaveLength(1);
  });

  it('exposes layers.css through theme-tokens exports/build and the workspace alias', () => {
    const pkg = readJson<{
      exports?: Record<string, { default?: string }>;
      scripts?: Record<string, string>;
    }>('packages/theme-tokens/package.json');
    expect(pkg.exports?.['./layers.css']).toEqual({ default: './dist/layers.css' });
    expect(pkg.scripts?.build).toContain('src/styles.css dist/styles.css');
    expect(pkg.scripts?.build).toContain('src/layers.css dist/layers.css');

    const alias = readWorkspace('vite.workspace-alias.ts');
    expect(alias).toMatch(
      /['"]@nop-chaos\/theme-tokens\/layers\.css['"]\s*:\s*fileURLToPath\(\s*new URL\(\s*['"]\.\/packages\/theme-tokens\/src\/layers\.css['"]\s*,\s*import\.meta\.url\s*\)\s*,?\s*\)/,
    );
  });

  it('imports layers.css as main.tsx first import before React, App and stylesheets', () => {
    const source = readWorkspace('apps/playground/src/main.tsx');
    const file = ts.createSourceFile(
      'main.tsx',
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const importSpecifiers = file.statements
      .filter(ts.isImportDeclaration)
      .map((statement) => (statement.moduleSpecifier as ts.StringLiteral).text);

    expect(importSpecifiers[0]).toBe('@nop-chaos/theme-tokens/layers.css');
    for (const required of [
      'react',
      'react-dom/client',
      './App',
      '@nop-chaos/ui/styles.css',
      './styles.css',
    ]) {
      expect(importSpecifiers.indexOf(required)).toBeGreaterThan(0);
    }
  });

  it('makes flux-bundle style.css and its manifest layer-ready', () => {
    const style = readWorkspace('packages/flux-bundle/src/style.css');
    const withoutLeadingComments = style.replace(/^\s*(?:\/\*[\s\S]*?\*\/\s*)*/, '');
    expect(withoutLeadingComments).toMatch(
      /^@import\s+['"]@nop-chaos\/theme-tokens\/layers\.css['"]\s*;/,
    );

    const pkg = readJson<{
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    }>('packages/flux-bundle/package.json');
    expect(pkg.devDependencies?.['@nop-chaos/theme-tokens']).toBe('workspace:*');
    expect(pkg.peerDependencies?.['@nop-chaos/theme-tokens']).toBeUndefined();
  });
});

// Shared with the M1-WI7 carrier contract below.
const slashCommentRe = /\/\*[\s\S]*?\*\//g;

describe('layer ownership and carrier contract', () => {
  it('ships the single @layer components carrier imported by the UI styles index (M1-WI7)', () => {
    const css = cssAt(COMPONENTS_CSS_PATH);
    const events = scanLayerAtRules(css);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('block');
    expect(events[0].names).toEqual(['components']);
    // M1-WI7: the carrier hosts the migrated control default skins, so the
    // stripped body must be non-empty while staying the only @layer block.
    const stripped = css
      .replace(slashCommentRe, '')
      .replace(/\s+/g, ' ')
      .trim();
    // The file opens with the Tailwind v4 @reference/@custom-variant headers
    // before the single @layer components block.
    expect(stripped.startsWith('@reference "tailwindcss";')).toBe(true);
    expect(stripped).toContain('@layer components {');
    expect(stripped).toContain('.nop-button {');
    expect(stripped.length).toBeGreaterThan('@layer components {}'.length * 20);
    expect(css).not.toMatch(/!\s*important/);
    expect(css).toContain('@reference "tailwindcss"');
    expect(css).toContain('@reference "../../../theme-tokens/src/styles.css"');
    expect(css).toContain('@custom-variant dark');

    const index = readWorkspace('packages/ui/src/styles/index.css');
    expect(index).toContain("@import './components.css';");
    expect(index.indexOf("@import './base.css';")).toBeLessThan(
      index.indexOf("@import './components.css';"),
    );
  });

  it('keeps every live @layer block on an approved owner', () => {
    const violations = sourceCssFiles.flatMap((relPath) =>
      scanLayerOwnership(relPath, cssAt(relPath)),
    );
    expect(violations).toEqual([]);

    const liveBlocks = sourceCssFiles
      .flatMap((relPath) =>
        scanLayerAtRules(cssAt(relPath))
          .filter((event) => event.kind === 'block')
          .map((event) => `${relPath}:${event.names.join(',')}`),
      )
      .sort();
    expect(liveBlocks).toEqual(
      [
        'apps/playground/src/flow-designer-nodes.css:utilities',
        'apps/playground/src/flow-designer-nodes.css:utilities',
        // M2-WI18 cleared the styles-theme-utilities designer-rules utilities
        // block; only the base + one utilities (legacy vocabulary) block live.
        'apps/playground/src/styles-theme-utilities.css:base',
        'apps/playground/src/styles-theme-utilities.css:utilities',
        // M2-WI19..WI23 + post-terminal remediation: the page-skin migrations
        // and the WI19 shell-skin move landed one @layer skin block per page
        // file; this multiset was last updated at M2-WI18 and had drifted red.
        'apps/playground/src/airtable-replica/airtable-replica.css:skin',
        'apps/playground/src/antdpro-replica/antdpro-replica.css:skin',
        'apps/playground/src/bisheng-replica/bisheng-replica.css:skin',
        'apps/playground/src/cal-replica/cal-replica.css:skin',
        'apps/playground/src/complex-pages/deepseek-replica.css:skin',
        'apps/playground/src/complex-pages/shared/replication.css:skin',
        'apps/playground/src/landing-replica/landing-replica.css:skin',
        'apps/playground/src/linear-replica/linear-replica.css:skin',
        'apps/playground/src/notion-replica/notion-replica.css:skin',
        'apps/playground/src/pih-replica/pih-replica.css:skin',
        'apps/playground/src/stripe-replica/stripe-replica.css:skin',
        'apps/playground/src/styles.css:skin',
        'apps/playground/src/sundial-replica/sundial-replica.css:skin',
        // M2-WI18: theme-tokens :root blocks + flux-bundle compat rules in base;
        // viewer/console tokens.css in the utilities layer (dual pipeline).
        'packages/flux-bundle/src/style.css:base',
        'packages/flux-test-server/src/theme/tokens.css:utilities',
        'packages/theme-tokens/src/styles.css:base',
        'packages/flux-react/src/default-spacing.css:base',
        'packages/flux-renderers-basic/src/styles.css:base',
        'packages/flux-renderers-graph/src/styles.css:base',
        'packages/ui/src/styles/base.css:base',
        'packages/ui/src/styles/components.css:components',
        'packages/ui/src/styles/mobile.css:components',
        'packages/ui/src/styles/table.css:components',
        'packages/flux-renderers-content/src/diff-view/diff-view.css:base',
        'packages/flux-renderers-content/src/styles.css:base',
        'packages/flux-renderers-form-advanced/src/styles.css:base',
        'packages/flux-renderers-form/src/styles.css:base',
        'packages/flux-renderers-layout/src/styles.css:base',
        // M1-WI12: domain renderer shipped defaults (11 wrapped files; the
        // graph block already existed and only absorbed its 10 unlayered rules).
        'packages/flux-renderers-ai/src/styles.css:base',
        'packages/flux-renderers-dashboard/src/styles.css:base',
        'packages/flux-renderers-industrial/src/editor/styles.css:base',
        'packages/flux-renderers-industrial/src/styles.css:base',
        'packages/flux-renderers-map/src/styles.css:base',
        'packages/flux-renderers-mobile/src/styles.css:base',
        'packages/flux-renderers-pivot/src/styles.css:base',
        'packages/flux-renderers-scheduling/src/barcode-input/barcode-input.css:base',
        'packages/flux-renderers-scheduling/src/calendar/calendar.css:base',
        'packages/flux-renderers-scheduling/src/gantt/gantt.css:base',
        'packages/flux-renderers-scheduling/src/kanban/kanban.css:base',
        // M1-WI13: designer/editor shipped defaults (8 files, one base block
        // each; registered rule-level exceptions stay unlayered).
        'packages/flow-designer-renderers/src/designer-theme.css:base',
        'packages/page-designer-renderers/src/page-designer-tokens.css:base',
        'packages/report-designer-renderers/src/report-field-panel.css:base',
        'packages/spreadsheet-renderers/src/canvas-styles.css:base',
        'packages/word-editor-renderers/src/styles.css:base',
        'packages/flux-code-editor/src/code-editor-styles.css:base',
        'packages/flux-print-renderers/src/print-designer.css:base',
        'packages/flux-xlang-debug/src/xlang-debug.css:base',
      ].sort(),
    );
  });

  it('accepts package base, components carrier, apps skin and legacy utilities fixtures', () => {
    expect(isAllowedLayerBlock('apps/x/skin.css', 'skin')).toBe(true);
    expect(isAllowedLayerBlock('apps/x/skin.css', 'properties')).toBe(false);
    expect(isAllowedLayerBlock('apps/x/skin.css', 'theme')).toBe(false);
    expect(isAllowedLayerBlock('packages/ui/src/styles/components.css', 'components')).toBe(true);
    expect(isAllowedLayerBlock('packages/flux-renderers-ai/src/styles.css', 'base')).toBe(true);
    expect(isAllowedLayerBlock('packages/flow-designer-renderers/src/theme.css', 'base')).toBe(
      true,
    );

    expect(scanLayerOwnership('apps/x/skin.css', '@layer skin { .host { color: red; } }')).toEqual(
      [],
    );
    expect(
      scanLayerOwnership(
        'packages/ui/src/styles/components.css',
        '@layer components { .x { color: red; } }',
      ),
    ).toEqual([]);
    expect(
      scanLayerOwnership('packages/flux-renderers-ai/src/styles.css', '@layer base { .x {} }'),
    ).toEqual([]);
    expect(
      scanLayerOwnership('packages/flow-designer-renderers/src/theme.css', '@layer base { .x {} }'),
    ).toEqual([]);
    expect(
      scanLayerOwnership('apps/playground/src/styles-theme-utilities.css', '@layer base { .x {} }'),
    ).toEqual([]);
    expect(
      scanLayerOwnership(
        'apps/playground/src/flow-designer-nodes.css',
        '@layer utilities { .x {} }',
      ),
    ).toEqual([]);
  });

  it('rejects overreaching owners, unknown or reserved layers and uncanonical statements', () => {
    const rejected: [string, string, RegExp][] = [
      ['packages/x/src/styles.css', '@layer skin { .x {} }', /skin/],
      ['apps/x/styles.css', '@layer components { .x {} }', /components/],
      ['apps/playground/src/page.css', '@layer base { .x {} }', /base/],
      ['packages/x/src/styles.css', '@layer utilities { .x {} }', /utilities/],
      ['packages/x/src/styles.css', '@layer properties { .x {} }', /properties/],
      ['packages/x/src/styles.css', '@layer theme { .x {} }', /theme/],
      ['packages/x/src/extra.css', '@layer theme, base, components, skin, utilities;', /statement/],
      ['packages/x/src/extra.css', '@layer skin;', /statement/],
      ['packages/x/src/styles.css', '@layer unknown { .x {} }', /unknown/],
    ];

    for (const [relPath, css, expected] of rejected) {
      expect(scanLayerOwnership(relPath, css).join('\n')).toMatch(expected);
    }
  });
});

describe('!important policy', () => {
  it('allows only the sanctioned media contexts and five registered historical files', () => {
    // M1-WI17: the three zero-hit entries were retired (10 -> 7 files, 8 -> 5
    // historical). Post-terminal remediation audit C1 retired replication.css
    // (7 -> 6 files, 5 -> 4 historical) — the allowlist only shrinks.
    expect(IMPORTANT_ALLOWED_FILES).toHaveLength(6);
    expect(HISTORICAL_IMPORTANT_FILES).toHaveLength(4);
    for (const retired of [
      'apps/playground/src/sundial-replica/sundial-replica.css',
      'apps/playground/src/styles.css',
      'apps/playground/src/airtable-replica/airtable-replica.css',
    ]) {
      expect(IMPORTANT_ALLOWED_FILES).not.toContain(retired);
    }
    for (const relPath of HISTORICAL_IMPORTANT_FILES) {
      expect(collectImportantOccurrences(cssAt(relPath)).length, relPath).toBeGreaterThan(0);
    }

    const filesWithImportant = sourceCssFiles.filter(
      (relPath) => collectImportantOccurrences(cssAt(relPath)).length > 0,
    );
    expect(
      filesWithImportant.filter(
        (relPath) => !(IMPORTANT_ALLOWED_FILES as readonly string[]).includes(relPath),
      ),
    ).toEqual([]);

    const violations = sourceCssFiles.flatMap((relPath) =>
      evaluateImportantPolicy(relPath, cssAt(relPath)),
    );
    expect(violations).toEqual([]);

    const baseImportant = collectImportantOccurrences(
      cssAt(SANCTIONED_IMPORTANT_FILES.reducedMotion),
    );
    expect(baseImportant).toHaveLength(4);
    expect(
      baseImportant.every((occurrence) =>
        occurrence.mediaQueries.includes('(prefers-reduced-motion: reduce)'),
      ),
    ).toBe(true);

    const printImportant = collectImportantOccurrences(cssAt(SANCTIONED_IMPORTANT_FILES.print));
    expect(printImportant).toHaveLength(14);
    expect(printImportant.every((occurrence) => occurrence.mediaQueries.includes('print'))).toBe(
      true,
    );

    const inComponentsOrSkin = sourceCssFiles.flatMap((relPath) =>
      collectImportantOccurrences(cssAt(relPath))
        .filter((occurrence) =>
          occurrence.layerNames.some((layer) => layer === 'components' || layer === 'skin'),
        )
        .map((occurrence) => `${relPath}:${occurrence.index}`),
    );
    expect(inComponentsOrSkin).toEqual([]);
  });

  it('rejects disallowed files and components/skin usage, accepts sanctioned media fixtures', () => {
    expect(
      evaluateImportantPolicy(
        'packages/ui/src/styles/base.css',
        '@layer components { .x { color: red !important; } }',
      ),
    ).toContainEqual(expect.stringContaining('@layer components'));
    expect(
      evaluateImportantPolicy(
        COMPONENTS_CSS_PATH,
        '@layer components { .x { color: red !important; } }',
      ).join('\n'),
    ).toMatch(/@layer components/);
    expect(
      evaluateImportantPolicy(
        'apps/playground/src/styles.css',
        '@layer skin { .host { color: red !important; } }',
      ),
    ).toContainEqual(expect.stringContaining('@layer skin'));
    expect(
      evaluateImportantPolicy(
        'packages/flux-renderers-ai/src/styles.css',
        '.x { color: red !important; }',
      ),
    ).toContainEqual(expect.stringContaining('allowlist'));
    expect(
      evaluateImportantPolicy('apps/playground/src/page.css', '.x { color: red !important; }'),
    ).toContainEqual(expect.stringContaining('allowlist'));
    expect(
      evaluateImportantPolicy('packages/ui/src/styles/base.css', '.x { color: red !important; }'),
    ).not.toEqual([]);

    expect(
      evaluateImportantPolicy(
        SANCTIONED_IMPORTANT_FILES.reducedMotion,
        '@media (prefers-reduced-motion: reduce) { * { transition-duration: 0.01ms !important; } }',
      ),
    ).toEqual([]);
    expect(
      evaluateImportantPolicy(
        SANCTIONED_IMPORTANT_FILES.print,
        '@media print { .x { display: none !important; } }',
      ),
    ).toEqual([]);
    expect(
      evaluateImportantPolicy(
        'apps/playground/src/styles.css',
        '/* !important */ .x { content: "!important"; }',
      ),
    ).toEqual([]);
  });
});

describe('owner docs mirror the cascade contract', () => {
  it('styling-system.md carries the title, order, carrier and policy keywords', () => {
    const doc = readWorkspace('docs/architecture/styling-system.md');
    const section = readMarkdownSection(doc, 'Cascade Layer Contract (M1-WI3)');

    for (const layer of CANONICAL_LAYER_ORDER) {
      expect(section).toContain(layer);
    }
    expect(section).toContain('properties < theme < base < components < skin < utilities');
    expect(section).toContain('packages/ui/src/styles/components.css');
    expect(section).toContain('@layer components');
    expect(section).toContain('@layer skin');
    expect(section).toContain('!important');
    expect(section).toContain('prefers-reduced-motion');
    expect(section).toContain('print');
    expect(section).toContain('unlayered');
    expect(section).toContain('WI7');
    expect(section).toContain('WI17');
    expect(section).toContain('docs/audits/style-system-refactor/wi3-cascade-layer-contract.md');
  });

  it('renderer-markers links the contract and states layer selection rules', () => {
    const doc = readWorkspace('docs/architecture/renderer-markers-and-selectors.md');
    const section = readMarkdownSection(doc, 'Cascade Layers And Marker Selectors (M1-WI3)');

    expect(section).toContain('./styling-system.md#cascade-layer-contract-m1-wi3');
    expect(section).toContain('@layer components');
    expect(section).toContain('@layer skin');
    expect(section).toContain('@layer base');
    expect(section).toContain('data-slot');
    expect(section).toContain('classAliases');
    expect(section).toContain('unlayered');
  });
});
