import { describe, expect, it } from 'vitest';
import {
  findControlSkinSelectors,
  findDuplicateDialogTokenBlocks,
  findGlobalBrandTokenDeclarations,
  findImportantDeclarations,
  findSharedBaseTokenDeclarations,
  multiset,
  parseCss,
  PILOT_FILES,
  readPilotCss,
  sum,
} from './replica-pilot-contract-helpers';
import {
  CONTROL_SKIN_REGISTRY,
  FROZEN_TOTALS,
  IMPORTANT_REGISTRY,
  LIGHT_ISOLATION,
  type PilotId,
} from './replica-pilot-contract-registry';

/**
 * M1-WI14 replica-pilot contract (fixed path, plan
 * docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md).
 *
 * Live assertions over the three pilot replicas (airtable / notion / sundial)
 * plus negative fixtures proving every detector fires on a violation. The
 * registries and detectors live in replica-pilot-contract-helpers.ts.
 */

// ── Live assertions ─────────────────────────────────────────────────────────

describe('M1-WI14 replica pilot contract', () => {
  for (const id of Object.keys(PILOT_FILES) as PilotId[]) {
    const { rootClass, dialogClass } = PILOT_FILES[id];

    it(`${id}: no duplicate .${dialogClass} token block`, () => {
      expect(findDuplicateDialogTokenBlocks(readPilotCss(id), dialogClass, rootClass)).toEqual([]);
    });

    it(`${id}: shared base tokens are exactly the registered light-isolation set`, () => {
      const live = findSharedBaseTokenDeclarations(readPilotCss(id));
      const registered = LIGHT_ISOLATION[id];
      if (!registered) {
        expect(live).toEqual([]);
        return;
      }
      const { selector, count, tokens } = registered;
      expect([...new Set(live.map((entry) => entry.selector))]).toEqual([selector]);
      expect(live.map((entry) => entry.token).sort()).toEqual([...tokens].sort());
      expect(live.length).toBe(count);
      expect(count).toBeLessThanOrEqual(FROZEN_TOTALS.lightIsolation[id]);
    });

    it(`${id}: !important declarations only decrease`, () => {
      const live = findImportantDeclarations(readPilotCss(id)).sort();
      const registered = IMPORTANT_REGISTRY[id];
      expect(live).toEqual(
        multiset(registered.map(([selector, count]) => [selector, count] as [string, number])),
      );
      expect(sum(registered)).toBeLessThanOrEqual(FROZEN_TOTALS.important[id]);
      expect(registered.every(([, count, reason]) => count > 0 && reason.length > 0)).toBe(true);
    });

    it(`${id}: recreated shared-control selectors are all registered`, () => {
      const live = findControlSkinSelectors(readPilotCss(id)).sort();
      expect(live).toEqual(multiset(CONTROL_SKIN_REGISTRY[id]));
      expect(sum(CONTROL_SKIN_REGISTRY[id])).toBeLessThanOrEqual(FROZEN_TOTALS.controlSkin[id]);
      expect(
        CONTROL_SKIN_REGISTRY[id].every(
          ([, count, reason]) => count > 0 && (reason ?? '').length > 0,
        ),
      ).toBe(true);
    });

    it(`${id}: no global :root brand tokens`, () => {
      expect(findGlobalBrandTokenDeclarations(readPilotCss(id))).toEqual([]);
    });
  }
});

// ── Negative fixtures: each detector must actually fire on a violation ─────

describe('detectors reject violations (negative fixtures)', () => {
  it('duplicate dialog token block', () => {
    const rules = parseCss(
      `.zz-root { --brand: red; --bg: white; } .zz-dialog { --brand: red; --bg: white; }`,
    );
    expect(findDuplicateDialogTokenBlocks(rules, 'zz-dialog', 'zz-root')).toHaveLength(1);
  });

  it('duplicate dialog token block combined with the root selector', () => {
    // Regression: the migrated pattern was `.zz-root, .zz-dialog { … }`; a
    // detector that requires EVERY alternative to name the dialog misses it.
    const rules = parseCss(
      `.zz-root { --brand: red; --bg: white; } .zz-root, .zz-dialog { --brand: red; --bg: white; }`,
    );
    expect(findDuplicateDialogTokenBlocks(rules, 'zz-dialog', 'zz-root')).toHaveLength(1);
  });

  it('unregistered shared base token', () => {
    const rules = parseCss(`.zz-root { --background: 0 0% 100%; --brand: red; }`);
    expect(findSharedBaseTokenDeclarations(rules).map((entry) => entry.token)).toEqual([
      'background',
    ]);
  });

  it('unregistered control-skin selector', () => {
    const rules = parseCss(
      `.zz-root [data-slot='button'] { height: 1px; } .zz-root input { color: red; }`,
    );
    expect(findControlSkinSelectors(rules)).toEqual([
      ".zz-root [data-slot='button']",
      '.zz-root input',
    ]);
  });

  it('!important declaration', () => {
    const rules = parseCss(`.zz-root { color: red !important; }`);
    expect(findImportantDeclarations(rules)).toEqual(['.zz-root']);
  });

  it('global brand token', () => {
    const rules = parseCss(`:root { --at-bg: red; } .at-root { --at-bg: white; }`);
    expect(findGlobalBrandTokenDeclarations(rules)).toEqual(['--at-bg on :root']);
  });
});
