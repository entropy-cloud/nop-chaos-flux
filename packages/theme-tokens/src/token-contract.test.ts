/// <reference types="node" />

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  BARE_HSL_CHANNEL,
  EXPECTED_COLOR_KEYS,
  SHARED_GEOMETRY,
  THEME_SELECTORS,
  colorMapping,
  isGlobalRootSelector,
  isThemeBlock,
  parseTokenDeclarations,
  resolveTokenValue,
  scanCssBlocks,
  validateHostExtension,
  validatePageSkinDeclaration,
} from './__tests__/token-contract-helpers';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const STYLES = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const THEME_TOKENS_STYLES = 'packages/theme-tokens/src/styles.css';

function themeState(selector: string, bare: Map<string, string>): Map<string, string> {
  const block = scanCssBlocks(STYLES).find((candidate) => candidate.prelude === selector);
  expect(block, `missing theme block ${selector}`).toBeTruthy();
  return new Map([...bare, ...parseTokenDeclarations(block!.maskedBody)]);
}

const allBlocks = scanCssBlocks(STYLES);
const themeBlocks = allBlocks.filter((block) => isThemeBlock(block.maskedPrelude));
const rootBlock = allBlocks.find((block) => block.maskedPrelude.trim() === ':root');
const bareState = parseTokenDeclarations(rootBlock?.maskedBody ?? '');
const canonicalTheme = themeBlocks.find((block) => block.maskedPrelude.includes('inline'));
const canonicalMapping = colorMapping(canonicalTheme?.maskedBody ?? '');

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  'coverage',
  'temp',
  'test-results',
  '.git',
]);
const TEST_PATH = /(?:\.test\.|\.spec\.|__tests__|test-support)/;

function listSourceCssFiles(): string[] {
  const files: string[] = [];
  const walk = (relDir: string): void => {
    let entries;
    try {
      entries = readdirSync(join(ROOT, relDir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const relPath = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(relPath);
      } else if (entry.isFile() && entry.name.endsWith('.css')) {
        files.push(relPath);
      }
    }
  };
  walk('packages');
  walk('apps');
  return files.sort();
}

function getOwnedTokenNames(): Set<string> {
  const names = new Set<string>();
  for (const block of allBlocks) {
    if (
      block.maskedPrelude.trim() === ':root' ||
      isGlobalRootSelector(block.maskedPrelude) ||
      isThemeBlock(block.maskedPrelude)
    ) {
      for (const name of parseTokenDeclarations(block.maskedBody).keys()) names.add(name);
    }
  }
  return names;
}

interface GlobalTokenDeclaration {
  file: string;
  prelude: string;
  name: string;
}

function scanGlobalTokenDeclarations(
  predicate: (name: string) => boolean,
  skipFiles: ReadonlySet<string> = new Set(),
): GlobalTokenDeclaration[] {
  const violations: GlobalTokenDeclaration[] = [];
  for (const relPath of listSourceCssFiles()) {
    if (
      relPath === THEME_TOKENS_STYLES ||
      relPath.includes('flux-test-server/') ||
      TEST_PATH.test(relPath) ||
      skipFiles.has(relPath)
    ) {
      continue;
    }
    const blocks = scanCssBlocks(readFileSync(join(ROOT, relPath), 'utf8'));
    for (const block of blocks) {
      if (!isGlobalRootSelector(block.maskedPrelude) && !isThemeBlock(block.maskedPrelude))
        continue;
      for (const name of parseTokenDeclarations(block.maskedBody).keys()) {
        if (predicate(name)) {
          violations.push({ file: relPath, prelude: block.prelude.slice(0, 80), name });
        }
      }
    }
  }
  return violations;
}

function readReservedColorKeys(): string[] {
  const source = readFileSync(join(ROOT, 'packages/tailwind-preset/src/index.ts'), 'utf8');
  const sourceFile = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, true);
  let keys: string[] | null = null;
  const visit = (node: ts.Node): void => {
    if (
      keys === null &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'RESERVED_SEMANTIC_COLOR_KEYS' &&
      node.initializer
    ) {
      const expression = ts.isAsExpression(node.initializer)
        ? node.initializer.expression
        : node.initializer;
      if (ts.isArrayLiteralExpression(expression)) {
        keys = expression.elements.map((element) =>
          ts.isStringLiteral(element) ? element.text : `<non-string:${element.getText()}>`,
        );
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return keys ?? [];
}

describe('@nop-chaos/theme-tokens canonical color mapping (M1-WI4)', () => {
  it('declares the 39-key @theme mapping as direct hsl(var(--token)) references without fallbacks', () => {
    expect(themeBlocks).toHaveLength(1);
    expect(canonicalTheme?.maskedPrelude).toMatch(/^@theme\s+(?:static\s+)?inline\b/);
    expect(canonicalMapping.size).toBe(39);
    expect([...canonicalMapping.keys()].sort()).toEqual([...EXPECTED_COLOR_KEYS].sort());
    for (const key of EXPECTED_COLOR_KEYS) {
      expect(canonicalMapping.get(key), `missing --color-${key}`).toBe(`hsl(var(--${key}))`);
    }
    expect(canonicalMapping.get('danger-foreground')).toBe('hsl(var(--danger-foreground))');
    expect(canonicalMapping.get('secondary')).toBe('hsl(var(--secondary))');
    expect(canonicalMapping.get('sidebar')).toBe('hsl(var(--sidebar))');
    expect(canonicalMapping.get('sidebar-foreground')).toBe('hsl(var(--sidebar-foreground))');
    expect(canonicalTheme?.maskedBody).not.toMatch(/--radius/);
    expect(canonicalTheme?.maskedBody).not.toMatch(/var\(--[a-z0-9-]+\s*,/);
  });

  it('resolves every mapping token to a bare HSL channel triplet in bare and every merged theme state', () => {
    const states = [
      { name: 'bare :root', state: bareState, allowMissingSecondary: true },
      ...THEME_SELECTORS.map((selector) => ({
        name: selector,
        state: themeState(selector, bareState),
        allowMissingSecondary: false,
      })),
    ];

    for (const { name, state, allowMissingSecondary } of states) {
      for (const key of EXPECTED_COLOR_KEYS) {
        if (allowMissingSecondary && key.startsWith('secondary')) continue;
        const resolved = resolveTokenValue(state, `--${key}`);
        expect(resolved, `${name}: --${key} did not resolve`).not.toBeNull();
        expect(BARE_HSL_CHANNEL.test(resolved!), `${name}: --${key} = ${resolved}`).toBe(true);
      }
    }

    for (const selector of [
      ":root[data-theme='classic'][data-mode='light']",
      ":root[data-theme='glass'][data-mode='light']",
    ]) {
      const state = themeState(selector, bareState);
      expect(state.get('--popover')).toBe('30 20% 98%');
      expect(state.get('--popover-foreground')).toBe('25 15% 35%');
    }
    expect(STYLES).not.toContain('--info-bg');
    const playground = readFileSync(join(ROOT, 'apps/playground/src/styles.css'), 'utf8');
    expect(playground).not.toContain('--info-bg');
  });

  it('keeps dark popover on the explicit card override', () => {
    for (const selector of [
      ":root[data-theme='classic'][data-mode='dark']",
      ":root[data-theme='glass'][data-mode='dark']",
    ]) {
      const state = themeState(selector, bareState);
      expect(state.get('--popover')).toBe('var(--card)');
      expect(state.get('--popover-foreground')).toBe('var(--card-foreground)');
    }
  });
});

describe('@nop-chaos/theme-tokens naming and single-source contract', () => {
  it('defines theme-tokens-owned names only in theme-tokens global :root/@theme blocks', () => {
    const ownedTokenNames = getOwnedTokenNames();
    const violations = scanGlobalTokenDeclarations((name) => ownedTokenNames.has(name));
    expect(
      violations,
      violations.map((item) => `${item.file}: ${item.prelude} defines ${item.name}`).join('\n'),
    ).toEqual([]);
  });

  it('leaves no app-level @theme block and no shared root token definition in playground styles', () => {
    const blocks = scanCssBlocks(
      readFileSync(join(ROOT, 'apps/playground/src/styles.css'), 'utf8'),
    );
    expect(blocks.filter((block) => isThemeBlock(block.maskedPrelude))).toEqual([]);
    const rootTokens = blocks
      .filter((block) => isGlobalRootSelector(block.maskedPrelude))
      .flatMap((block) => [...parseTokenDeclarations(block.maskedBody).keys()]);
    expect(rootTokens).toEqual([]);
  });

  it('removes :root/.dark token blocks from styles-theme-utilities.css while keeping legacy page scopes untouched', () => {
    const utilities = scanCssBlocks(
      readFileSync(join(ROOT, 'apps/playground/src/styles-theme-utilities.css'), 'utf8'),
    );
    const disallowed = utilities.filter((block) => {
      if (parseTokenDeclarations(block.maskedBody).size === 0) return false;
      return (
        isGlobalRootSelector(block.maskedPrelude) ||
        block.maskedPrelude
          .split(',')
          .some((selector) => /(?:^|[\s>+~])\.dark(?:$|[\s,])/.test(selector.trim()))
      );
    });
    expect(disallowed).toEqual([]);

    const replication = readFileSync(
      join(ROOT, 'apps/playground/src/complex-pages/shared/replication.css'),
      'utf8',
    );
    expect(replication).toMatch(/:root\s*\{[^}]*--repl-/);
    const ownedTokenNames = getOwnedTokenNames();
    expect(ownedTokenNames.has('--repl-mall-price')).toBe(false);
    const legacyReplTokens = scanGlobalTokenDeclarations((name) => name.startsWith('--repl-'));
    expect(legacyReplTokens.length).toBeGreaterThan(0);
    expect(legacyReplTokens.every((item) => !ownedTokenNames.has(item.name))).toBe(true);
  });

  it('keeps RESERVED_SEMANTIC_COLOR_KEYS in exact parity with the CSS color mapping keys', () => {
    const reserved = readReservedColorKeys();
    expect(reserved).toHaveLength(39);
    expect([...reserved].sort()).toEqual([...canonicalMapping.keys()].sort());
    expect([...reserved].sort()).toEqual([...EXPECTED_COLOR_KEYS].sort());
  });
});

describe('@nop-chaos/theme-tokens geometry single-source contract', () => {
  it('defines radius and shared geometry tokens only in theme-tokens global blocks', () => {
    for (const token of ['--radius', '--radius-sm', '--radius-md', '--radius-lg', '--radius-xl']) {
      expect(STYLES).toContain(`${token}:`);
    }
    const violations = scanGlobalTokenDeclarations((name) => SHARED_GEOMETRY.test(name));
    expect(
      violations,
      violations.map((item) => `${item.file}: ${item.prelude} defines ${item.name}`).join('\n'),
    ).toEqual([]);
  });

  it('maps tailwind borderRadius utilities through calc(var(--radius) +/- ...) without duplicating radius tokens', () => {
    const preset = readFileSync(join(ROOT, 'packages/tailwind-preset/src/index.ts'), 'utf8');
    const block = /borderRadius:\s*\{([\s\S]*?)\}/.exec(preset)?.[1] ?? '';
    expect(block).toContain("sm: 'calc(var(--radius) - 4px)'");
    expect(block).toContain("md: 'calc(var(--radius) - 2px)'");
    expect(block).toContain("lg: 'var(--radius)'");
    expect(block).toContain("xl: 'calc(var(--radius) + 4px)'");
    expect(block).not.toMatch(/var\(--radius-(?:sm|md|lg|xl)\)/);
  });
});

describe('@nop-chaos/theme-tokens host/page skin naming contract (synthetic fixtures)', () => {
  it('accepts --host-* tokens with explicit full-color or channel mappings', () => {
    const fullColor = validateHostExtension({
      tokens: { hostAccent: '--host-accent' },
      colorMappings: { accent: 'var(--host-accent)' },
    });
    const channel = validateHostExtension({
      tokens: { hostAccent: '--host-accent' },
      colorMappings: { accent: 'hsl(var(--host-accent))' },
    });
    expect(fullColor).toEqual([]);
    expect(channel).toEqual([]);
  });

  it('rejects un-namespaced, fallback and undeclared host extension mappings', () => {
    expect(
      validateHostExtension({
        tokens: { primary: '--primary' },
        colorMappings: { primary: 'hsl(var(--primary))' },
      }).join('\n'),
    ).toMatch(/--host-\*/);
    expect(
      validateHostExtension({
        tokens: { hostAccent: '--host-accent' },
        colorMappings: { accent: 'hsl(var(--host-accent, var(--primary)))' },
      }).join('\n'),
    ).toMatch(/explicit format/);
    expect(
      validateHostExtension({
        tokens: { hostAccent: '--host-accent' },
        colorMappings: { accent: 'var(--host-other)' },
      }).join('\n'),
    ).toMatch(/undeclared token/);
  });

  it('allows page-prefixed tokens in a scope and rejects shared or global brand declarations', () => {
    expect(validatePageSkinDeclaration('.at-root', { '--at-brand': 'var(--primary)' })).toEqual([]);
    expect(
      validatePageSkinDeclaration('.host-root', { '--host-accent': 'var(--primary)' }),
    ).toEqual([]);

    for (const sharedName of [
      '--background',
      '--primary',
      '--radius',
      '--sidebar',
      '--sidebar-foreground',
    ]) {
      expect(
        validatePageSkinDeclaration('.at-root', { [sharedName]: '0 0% 50%' }).join('\n'),
      ).toMatch(/shared theme-tokens-owned token/);
    }
    expect(
      validatePageSkinDeclaration(':root', { '--at-brand': 'var(--primary)' }).join('\n'),
    ).toMatch(/must be declared inside a page scope/);
    expect(
      validatePageSkinDeclaration('.at-root', { '--brand-accent': 'var(--primary)' }).join('\n'),
    ).toMatch(/must use a page namespace prefix/);
  });

  it('allows sanctioned control-token scope overrides but rejects global :root and shared names', () => {
    for (const name of [
      '--control-height-md',
      '--field-label-font-size',
      '--fieldset-legend-font-size',
      '--selection-control-size',
      '--switch-width-md',
    ]) {
      expect(validatePageSkinDeclaration('.at-root', { [name]: '1rem' }), name).toEqual([]);
      expect(validatePageSkinDeclaration(`.nop-theme-root`, { [name]: '1rem' }), name).toEqual([]);
    }
    expect(
      validatePageSkinDeclaration(':root', { '--control-height-md': '1.75rem' }).join('\n'),
    ).toMatch(/must be scoped to a non-global host\/page container/);
    expect(
      validatePageSkinDeclaration(':root', { '--field-label-font-size': '12px' }).join('\n'),
    ).toMatch(/must be scoped to a non-global host\/page container/);
    expect(validatePageSkinDeclaration('.at-root', { '--control-height-md': '1.75rem' })).toEqual(
      [],
    );
    for (const sharedName of ['--background', '--radius']) {
      expect(
        validatePageSkinDeclaration('.at-root', { [sharedName]: '0 0% 50%' }).join('\n'),
      ).toMatch(/shared theme-tokens-owned token/);
    }
    expect(validatePageSkinDeclaration('.at-root', { '--host-accent': 'var(--primary)' })).toEqual(
      [],
    );
  });

  it('does not flag existing legacy page-scope shared-token overrides in the live scan', () => {
    const airtable = readFileSync(
      join(ROOT, 'apps/playground/src/airtable-replica/airtable-replica.css'),
      'utf8',
    );
    const scopedOverride = scanCssBlocks(airtable).find(
      (block) =>
        block.prelude.includes('.at-root') &&
        parseTokenDeclarations(block.maskedBody).has('--background'),
    );
    expect(
      scopedOverride,
      'airtable legacy .at-root --background override should remain',
    ).toBeTruthy();
    const ownedTokenNames = getOwnedTokenNames();
    expect(scanGlobalTokenDeclarations((name) => ownedTokenNames.has(name))).toEqual([]);
  });
});

describe('@nop-chaos/theme-tokens owner doc sync (M1-WI4)', () => {
  const themeCompatibility = readFileSync(
    join(ROOT, 'docs/architecture/theme-compatibility.md'),
    'utf8',
  );
  const stylingSystem = readFileSync(join(ROOT, 'docs/architecture/styling-system.md'), 'utf8');

  it('documents token classification, naming, single source and preset merge contract', () => {
    expect(themeCompatibility).toContain(
      '## Theme Token Single Source And Extension Contract (M1-WI4)',
    );
    expect(themeCompatibility).toContain('hsl(var(--token))');
    expect(themeCompatibility).toContain('--host-');
    expect(themeCompatibility).toContain('RESERVED_SEMANTIC_COLOR_KEYS');
    expect(themeCompatibility).toMatch(/deep additive/i);
    expect(themeCompatibility).toContain('@nop-chaos/theme-tokens/styles.css');
    expect(themeCompatibility).not.toContain(
      '`@nop-chaos/tailwind-preset` maps sidebar utilities back through `hsl(var(--sidebar...))`',
    );
    expect(themeCompatibility).toContain('canonical 39-key `@theme static inline` mapping');
  });

  it('updates stale preset-ownership wording and links the contract section', () => {
    expect(stylingSystem).toContain('## Theme Token Ownership And Extension Contract (M1-WI4)');
    expect(stylingSystem).toContain(
      'theme-compatibility.md#theme-token-single-source-and-extension-contract-m1-wi4',
    );
    expect(stylingSystem).not.toContain(
      'utility mappings in `@nop-chaos/tailwind-preset` are responsible for wrapping them',
    );
    expect(stylingSystem).toContain('RESERVED_SEMANTIC_COLOR_KEYS');
  });
});
