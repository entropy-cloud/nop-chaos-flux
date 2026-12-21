import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  countBy,
  findControlSkinSelectors,
  findDuplicateDialogTokenBlocks,
  findGlobalRootBrandTokens,
  findImportantDeclarations,
  findOverlayOverrides,
  findSharedTokenDeclarations,
  findUtilityVocabulary,
  parseCss,
  readCss,
  SRC,
} from './replica-remaining-contract-helpers';
import {
  CONTROL_SKIN_BUDGET,
  GLOBAL_ROOT_TOKEN_REGISTRY,
  GLOBAL_ROOT_TOKEN_TOTAL,
  IMPORTANT_REGISTRY,
  IMPORTANT_TOTAL,
  OVERLAY_OVERRIDE_REGISTRY,
  PANEL_LIFT_VARIABLE,
  REMOVED_SHELL_RULES,
  REMAINING_PAGE_SKINS,
  SHELL_FILES,
  SHARED_BASE_TOKENS,
  SHARED_TOKEN_SCOPE_REGISTRY,
  SHARED_TOKEN_SCOPE_TOTAL,
  UTILITY_VOCABULARY_REGISTRY,
  ZERO_SUBJECT_KEPT_SHELL_RULES,
  type RemainingPageId,
} from './replica-remaining-contract-registry';

const PAGE_IDS = Object.keys(REMAINING_PAGE_SKINS) as RemainingPageId[];

const pageFiles = () =>
  PAGE_IDS.map((id) => ({
    id,
    rel: REMAINING_PAGE_SKINS[id].css,
    rules: readCss(REMAINING_PAGE_SKINS[id].css),
  }));

const shellFiles = () => SHELL_FILES.map((rel) => ({ rel, rules: readCss(rel) }));

describe('M1-WI15 remaining pages and app shell contract', () => {
  it('every remaining page CSS exists and declares its registered root class', () => {
    for (const { id, rel, rules } of pageFiles()) {
      const text = rules.map((rule) => rule.selectorText).join(' ');
      expect(text, `${id} (${rel}) root scope`).toContain(`.${REMAINING_PAGE_SKINS[id].rootClass}`);
    }
  });

  it('no .xx-dialog token block duplicates the .xx-root token block', () => {
    for (const { id, rules } of pageFiles()) {
      const skin = REMAINING_PAGE_SKINS[id];
      if (!skin.dialogClass) continue;
      expect(findDuplicateDialogTokenBlocks(rules, skin.dialogClass, skin.rootClass), id).toEqual(
        [],
      );
    }
  });

  it('shared base token declarations are exactly the registered scope registry', () => {
    const live = findSharedTokenDeclarations(pageFiles(), SHARED_BASE_TOKENS).map(
      (entry) => `${entry.rel}|${entry.selector}|${entry.token}`,
    );
    const registered = SHARED_TOKEN_SCOPE_REGISTRY.flatMap((entry) =>
      entry.tokens.map((token) => `${entry.file}|${entry.selector}|${token}`),
    );
    expect(live.sort()).toEqual(registered.sort());
  });

  it('shared token scope total is frozen at the registered count', () => {
    expect(SHARED_TOKEN_SCOPE_REGISTRY.reduce((n, entry) => n + entry.count, 0)).toBe(
      SHARED_TOKEN_SCOPE_TOTAL,
    );
    expect(SHARED_TOKEN_SCOPE_REGISTRY.every((entry) => entry.count === entry.tokens.length)).toBe(
      true,
    );
  });

  it('!important declarations only match the registered allowlist (only-decrease)', () => {
    const live = [...pageFiles(), ...shellFiles()].flatMap(({ rules }) =>
      findImportantDeclarations(rules),
    );
    const registered = IMPORTANT_REGISTRY.map(
      (entry) => `${entry.selector}|${entry.property}|${entry.value}`,
    ).sort();
    expect(countBy(live)).toEqual(countBy(registered));
    expect(live.length).toBeLessThanOrEqual(IMPORTANT_TOTAL);
  });

  it('mall panel lift keeps its placement through the floating-panel token (audit C1)', () => {
    const css = readFileSync(path.join(SRC, 'complex-pages/shared/replication.css'), 'utf8');
    // The retired `bottom: 64px !important` inline-winner must stay retired:
    // placement is declared as the panel's own override token now.
    expect(css).not.toMatch(/bottom:\s*64px\s*!important/);
    const liftBlock = css.slice(css.indexOf('.repl-mall-panel-lift {'));
    expect(liftBlock).toMatch(
      new RegExp(`\\.repl-mall-panel-lift \\{[^}]*${PANEL_LIFT_VARIABLE.property}: ${PANEL_LIFT_VARIABLE.value}`),
    );
    // The renderer consumes the same token inline (fallback equals its own
    // default placement) — schema/renderer side is frozen by the mobile
    // package; here we pin the skin-side half of the contract.
    expect(liftBlock).toMatch(/border-radius:\s*16px 16px 0 0/);
    expect(liftBlock).toMatch(/box-shadow:/);
  });

  it('global :root brand tokens in replication.css are exactly the registered set', () => {
    const live = findGlobalRootBrandTokens(readCss('complex-pages/shared/replication.css')).map(
      (entry) => entry.split(' on ')[0],
    );
    const registered = GLOBAL_ROOT_TOKEN_REGISTRY.flatMap((entry) =>
      Array.from({ length: entry.declarations }, () => entry.name),
    );
    expect(live.sort()).toEqual(registered.sort());
    expect(registered.length).toBe(GLOBAL_ROOT_TOKEN_TOTAL);
  });

  it('app-shell overlay overrides are exactly the registered entries', () => {
    const live = findOverlayOverrides(readCss('styles.css'));
    expect(live).toEqual(OVERLAY_OVERRIDE_REGISTRY.map((entry) => entry.selector).sort());
  });

  it('@layer utilities vocabulary is exactly the registered inventory', () => {
    const live = [
      ...findUtilityVocabulary(readCss('styles-theme-utilities.css')),
      ...findUtilityVocabulary(readCss('flow-designer-nodes.css')),
    ].sort();
    expect(live).toEqual(UTILITY_VOCABULARY_REGISTRY.map((entry) => entry.name).sort());
  });

  it('recreated control-skin selectors stay within the per-page registered budget', () => {
    for (const { id, rules } of pageFiles()) {
      const selectors = findControlSkinSelectors(rules);
      const budget = CONTROL_SKIN_BUDGET[id];
      expect(selectors.length, `${id} count`).toBeLessThanOrEqual(budget.count);
      if (selectors.length === budget.count) {
        const hash = createHash('sha256').update(selectors.join('\n')).digest('hex').slice(0, 16);
        expect(hash, `${id} multiset hash`).toBe(budget.selectorsHash);
      }
    }
  });

  it('approved dead shell rules stay removed and registered zero-subject rules stay present', () => {
    const selectors = readCss('styles.css').map((rule) => rule.selectorText);
    for (const selector of REMOVED_SHELL_RULES) expect(selectors).not.toContain(selector);
    for (const selector of ZERO_SUBJECT_KEPT_SHELL_RULES) expect(selectors).toContain(selector);
  });

  it('detectors flag real regressions (negative fixtures)', () => {
    const duplicate = parseCss(
      '.x-root { --background: 1 2% 3%; } .x-dialog { --background: 1 2% 3%; }',
    );
    expect(findDuplicateDialogTokenBlocks(duplicate, 'x-dialog', 'x-root')).toHaveLength(1);

    const unregistered = parseCss('.x-root { --background: 1 2% 3%; --brand: red; }');
    expect(
      findSharedTokenDeclarations([{ rel: 'x.css', rules: unregistered }], SHARED_BASE_TOKENS),
    ).toHaveLength(1);

    const important = parseCss('.x { gap: 1px !important; }');
    expect(findImportantDeclarations(important)).toHaveLength(1);

    const globalBrand = parseCss(':root { --repl-new-brand: red; }');
    expect(findGlobalRootBrandTokens(globalBrand)).toHaveLength(1);

    const overlay = parseCss("[data-slot='dialog-overlay'] { background-color: red; }");
    expect(findOverlayOverrides(overlay)).toHaveLength(1);

    const vocabulary = parseCss(
      '@layer utilities { .new-utility { display: block; } .stack { display: flex; } }',
    );
    expect(findUtilityVocabulary(vocabulary)).toEqual(['new-utility', 'stack']);
  });

  it('registry declares no module-level mutable state', () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        'src/complex-pages/__tests__/replica-remaining-contract-registry.ts',
      ),
      'utf8',
    );
    expect(source).not.toMatch(/^\s*(let|var)\s/m);
    expect(source).not.toMatch(/new (Set|Map|WeakMap|WeakSet)\(/);
    expect(source).not.toMatch(/\.push\(/);
  });
});
