import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Tailwind v4 monorepo content-scan gate (see docs/bugs/14-*-tailwind-v4-
 * monorepo-content-scan-canvas-invisible-fix.md): verifies that the playground
 * stylesheet actually generates the utility classes used across workspace
 * packages (the @source scan surface), plus a stylesheet-wide rule search.
 *
 * Migrated from tests/e2e/tailwind-css-scan.spec.ts (E3 Wave 10, engine swap).
 * Adaptations:
 * - gotoFlowDesigner: page.goto('/') + hasText button click → '/#/' bounce +
 *   Sign-in handshake + role locator with partial name (Wave 1–8 idiom).
 * - page.evaluate(fn, args) probes → whole-page ft.evaluate JS strings with
 *   arguments inlined via JSON.stringify (TODO(migrate-debt): no driver
 *   evaluate-with-argument equivalent).
 * - console.log inventories kept (diagnostic only, never pass/fail).
 * - expect(...).toHaveLength on evaluate reads → if/throw.
 *
 * Strength upgrades (above the old spec):
 * - the stylesheet rule-search case previously only logged the per-term match
 *   counts and asserted an aggregate totalRules > 100; it now FAILS if any
 *   search term matches zero rules (each of grid-rows-1 / grid-cols- / inset-0
 *   / h-full / absolute / min-h-0 / overflow-hidden must exist as a real CSS
 *   rule), closing a vacuous-pass gap. To make this assertion truthful the
 *   collection probe now RECURSES into nested rule containers (@layer
 *   utilities / @media / @supports) — the old flat top-level cssRules scan
 *   never saw any of these terms (they all printed NONE in the old logs).
 * - every case ends with kernel-tracked expectNoPageErrors.
 *
 * E5 T4 Wave 2 semantic rewrite: no gates converted. The spec has no
 * `[data-testid]`-root arrival gates at all — its assertions are computed-style
 * probes, stylesheet rule collection, and count assertions (toHaveCount for
 * react-flow nodes and the Sign-in button dismissal), all registered
 * irreplaceable evaluate/count categories; role-based interaction chains
 * (Sign-in handshake, Visual Workflow click) stay as real-input interactions
 * (Phase 3 terminal adjudication).
 */

async function openFlowDesigner(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  const signInButton = ft.getByRole('button', { name: 'Sign in' });
  const signInVisible = async () => {
    try {
      return await signInButton.isVisible({ timeoutMs: 300 });
    } catch {
      return false;
    }
  };
  if (await signInVisible()) {
    await signInButton.click();
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('admin');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123456');
      await signInButton.click();
    }
    if (await signInVisible()) {
      await ft.getByRole('textbox', { name: 'Username' }).fill('nop');
      await ft.getByRole('textbox', { name: 'Password' }).fill('123');
      await signInButton.click();
    }
  }
  await ft.expectWeb(signInButton).toHaveCount(0, { timeoutMs: 10_000 });

  await ft.getByRole('button', { name: /Visual Workflow/ }).click();
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

interface ClassCheck {
  found: boolean;
  value: string;
}

function classHasCssProbe(cls: string, prop: string): string {
  return `(function () {
    var el = document.createElement('div');
    el.className = ${JSON.stringify(cls)};
    el.style.position = 'fixed';
    el.style.top = '-9999px';
    document.body.appendChild(el);
    var value = window.getComputedStyle(el)[${JSON.stringify(prop)}];
    document.body.removeChild(el);

    var defaultEl = document.createElement('div');
    defaultEl.style.position = 'fixed';
    defaultEl.style.top = '-9999px';
    document.body.appendChild(defaultEl);
    var defaultValue = window.getComputedStyle(defaultEl)[${JSON.stringify(prop)}];
    document.body.removeChild(defaultEl);

    var trivialDefaults = ['none', 'auto', 'normal', '0s', 'static', 'visible', 'transparent', 'rgba(0, 0, 0, 0)', ''];
    var isTrivial = trivialDefaults.indexOf(value) !== -1;
    var matchesDefault = value === defaultValue && isTrivial;
    return { found: !matchesDefault, value: value };
  })()`;
}

async function checkUtilityClasses(
  ft: FtGlobal,
  cases: Array<[string, string]>,
  label: string,
): Promise<void> {
  const missing: string[] = [];
  for (const [cls, prop] of cases) {
    const result = await ft.evaluate<ClassCheck>(classHasCssProbe(cls, prop));
    const status = result.found ? 'OK' : 'MISSING';
    console.log(`  [${status}] .${cls} -> ${prop}=${result.value}`);
    if (!result.found) missing.push(cls);
  }
  if (missing.length > 0) {
    throw new Error(`${label}: these Tailwind utilities have no CSS: ${missing.join(', ')}`);
  }
}

const COLLECT_CSS_PROBE = `(function () {
  var selectors = [];
  function walk(rules) {
    Array.prototype.slice.call(rules).forEach(function (rule) {
      if (rule instanceof CSSStyleRule) {
        if (selectors.indexOf(rule.selectorText) === -1) selectors.push(rule.selectorText);
      } else if (rule.cssRules) {
        walk(rule.cssRules);
      }
    });
  }
  Array.prototype.slice.call(document.styleSheets).forEach(function (sheet) {
    try {
      walk(sheet.cssRules);
    } catch (e) {
      /* cross-origin stylesheets throw */
    }
  });
  return selectors;
})()`;

export default async function tailwindCssScan(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Case 1: basic utilities ──
  await openFlowDesigner(ft);
  console.log('\n=== BASIC UTILITY CHECK ===');
  await checkUtilityClasses(
    ft,
    [
      ['flex', 'display'],
      ['grid', 'display'],
      ['relative', 'position'],
      ['absolute', 'position'],
      ['rounded-xl', 'borderRadius'],
      ['gap-3', 'gap'],
      ['p-6', 'padding'],
      ['overflow-hidden', 'overflow'],
      ['border', 'borderWidth'],
      ['shadow-sm', 'boxShadow'],
      ['text-sm', 'fontSize'],
      ['font-semibold', 'fontWeight'],
      ['items-center', 'alignItems'],
      ['h-full', 'height'],
      ['w-full', 'width'],
      ['inset-0', 'top'],
      ['min-h-0', 'minHeight'],
      ['text-foreground', 'color'],
      ['border-border', 'borderColor'],
    ],
    'basic utilities',
  );
  await expectNoPageErrors(ft, 'tailwind-css-scan:basic-utilities');

  // ── Case 2: grid-template-rows utilities ──
  await openFlowDesigner(ft);
  console.log('\n=== GRID-ROWS UTILITY CHECK ===');
  await checkUtilityClasses(
    ft,
    [
      ['grid-rows-1', 'gridTemplateRows'],
      ['grid-rows-[auto_minmax(0,1fr)]', 'gridTemplateRows'],
    ],
    'grid-rows utilities',
  );
  await expectNoPageErrors(ft, 'tailwind-css-scan:grid-rows-utilities');

  // ── Case 3: grid-template-columns utilities ──
  await openFlowDesigner(ft);
  console.log('\n=== GRID-COLS UTILITY CHECK ===');
  await checkUtilityClasses(
    ft,
    [
      ['grid-cols-[15rem_minmax(0,1fr)_22rem]', 'gridTemplateColumns'],
      ['grid-cols-1', 'gridTemplateColumns'],
    ],
    'grid-cols utilities',
  );
  await expectNoPageErrors(ft, 'tailwind-css-scan:grid-cols-utilities');

  // ── Case 4: stylesheet rule search ──
  await openFlowDesigner(ft);
  const selectorList = await ft.evaluate<string[]>(COLLECT_CSS_PROBE);

  const searchTerms = [
    'grid-rows-1',
    'grid-cols-',
    'inset-0',
    'h-full',
    'absolute',
    'min-h-0',
    'overflow-hidden',
  ];

  console.log('\n=== STYLESHEET RULE SEARCH ===');
  const emptyTerms: string[] = [];
  for (const term of searchTerms) {
    const matching = selectorList.filter((s) => s.includes(term));
    console.log(`  "${term}": ${matching.length} rules -> ${matching.slice(0, 3).join(', ') || 'NONE'}`);
    // UPGRADE: the old spec only logged match counts here; each search term
    // must now actually match at least one rule.
    if (matching.length === 0) emptyTerms.push(term);
  }
  if (emptyTerms.length > 0) {
    throw new Error(
      `stylesheet rule search: these terms match zero CSS rules: ${emptyTerms.join(', ')} (total ${selectorList.length} selectors collected)`,
    );
  }

  const totalRules = selectorList.length;
  console.log(`\n  Total CSS selectors found: ${totalRules}`);
  if (totalRules <= 100) {
    throw new Error(`stylesheet must expose >100 selectors, got ${totalRules}`);
  }
  await expectNoPageErrors(ft, 'tailwind-css-scan:rule-search');

  return { cases: 4 };
}
