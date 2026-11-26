import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Admin code meta one-off diagnostic specimen — migrated from
 * tests/e2e/debugger-meta-diagnostic.spec.ts (E3 Wave 8, engine swap).
 *
 * Adjudication of the original `test.skip` (plan 623 reason: 一次性诊断标本,
 * diagnostic question already closed, kept for manual reproduction, not a CI
 * gate): the flux-test engine has no skip mechanism, and the assertions are
 * cheap once the page is seeded, so the case is migrated runnable. The
 * original's status is preserved by this note; whether it joins the default
 * directory-run gate is a runner-registration decision outside this spec.
 *
 * Migration notes: expect.poll over the Admin Code field cid → explicit
 * ft.evaluate poll loop; page.evaluate body → single ft.evaluate expression.
 * No strength downgrade; upgrade: the cid poll now also fails fast with the
 * last observed value.
 *
 * E5 T4 Wave 3 semantic rewrite: ZERO conversions — adjudicated in full
 * (Phase 3 terminal adjudication). Every arrival gate here is anchored on an
 * aria-label / ARIA-role face (`aria-label="Username"`, `aria-label="Search
 * Users"`, the Role combobox, the Admin option) — none targets a bare
 * `[data-testid]` root, so there is no kernel cid anchor to convert to; the
 * Admin Code cid resolution poll and the debugger-API inspect/explainNodeMeta
 * read are white-box in-page evaluate probes that ARE the feature under test
 * (not arrival gates); the fill/click chains are real-input interactions
 * (never convertible); the toHaveAttribute aria-expanded check stays
 * attribute-family.
 */

async function sleepInPage(ft: FtGlobal, ms: number): Promise<void> {
  await ft.evaluate(`new Promise((resolve) => setTimeout(resolve, ${ms}))`);
}

export default async function debuggerMetaDiagnostic(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  await ft.goto('/#/flux-basic');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Renderer Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await expectNoPageErrors(ft, 'meta-diagnostic:load');

  await ft.locator('[aria-label="Username"]').fill('alice');
  await ft.evaluate('document.activeElement instanceof HTMLElement && document.activeElement.blur()');
  await ft.locator('[aria-label="Search Users"]').fill('alice');
  const trigger = ft.getByRole('combobox', { name: 'Role' });
  await ft.expectWeb(trigger).toBeVisible({ timeoutMs: 10_000 });
  await trigger.click();
  const option = ft.getByRole('option', { name: 'Admin' }).last();
  await ft.expectWeb(option).toBeVisible({ timeoutMs: 10_000 });
  await option.click();
  await ft.expectWeb(trigger).toHaveAttribute('aria-expanded', 'false', { timeoutMs: 10_000 });

  // poll until the conditional Admin Code field carries a cid (visible mount)
  const deadline = Date.now() + 10_000;
  let fieldCid = 0;
  while (Date.now() < deadline) {
    fieldCid = await ft.evaluate(`Number(document.querySelector('[aria-label="Admin Code"]')?.closest('.nop-field')?.getAttribute('data-cid')) || 0`);
    if (fieldCid > 0) break;
    await sleepInPage(ft, 200);
  }
  if (!(fieldCid > 0)) throw new Error(`Admin Code field cid never resolved (last=${fieldCid})`);

  const result = await ft.evaluate(`(() => {
    const api = window.__NOP_DEBUGGER_API__;
    const input = document.querySelector('[aria-label="Admin Code"]');
    const field = input?.closest('.nop-field');
    const cid = Number(field?.getAttribute('data-cid'));
    return {
      fieldCid: cid,
      inspect: api?.inspectByCid(cid),
      meta: api?.explainNodeMeta({ cid, field: 'visible' }),
    };
  })()`);

  const typed = result as {
    fieldCid: number;
    inspect: { cid: number; metaSummary: { visible: boolean } } | undefined;
    meta: {
      kind: string;
      confidence: string;
      truncated: boolean;
      subject: { cid: number; field: string };
      data: { field: string; source: string; value: boolean; dependencyPaths: string[] };
      answer: string;
      limitations: string[];
      evidenceRefs: unknown[];
    } | undefined;
  };

  if (typed.fieldCid !== fieldCid) throw new Error(`fieldCid mismatch: ${typed.fieldCid} vs ${fieldCid}`);
  if (typed.inspect?.cid !== fieldCid || typed.inspect?.metaSummary?.visible !== true) {
    throw new Error(`inspect mismatch: ${JSON.stringify(typed.inspect).slice(0, 200)}`);
  }
  const meta = typed.meta;
  if (!meta) throw new Error('explainNodeMeta returned nothing');
  const checks: Array<[boolean, string]> = [
    [meta.kind === 'meta', `kind=${meta.kind}`],
    [meta.confidence === 'high', `confidence=${meta.confidence}`],
    [meta.truncated === false, `truncated=${meta.truncated}`],
    [meta.subject?.cid === fieldCid && meta.subject?.field === 'visible', `subject=${JSON.stringify(meta.subject)}`],
    [meta.data?.field === 'visible', `data.field=${meta.data?.field}`],
    [meta.data?.source === 'resolved-meta', `data.source=${meta.data?.source}`],
    [meta.data?.value === true, `data.value=${meta.data?.value}`],
    [JSON.stringify(meta.data?.dependencyPaths) === JSON.stringify(['role']), `dependencyPaths=${JSON.stringify(meta.data?.dependencyPaths)}`],
    [typeof meta.answer === 'string' && meta.answer.includes('${role === "admin"}'), `answer=${meta.answer}`],
    [JSON.stringify(meta.limitations) === '[]', `limitations=${JSON.stringify(meta.limitations)}`],
    [Array.isArray(meta.evidenceRefs) && meta.evidenceRefs.length > 0, `evidenceRefs=${JSON.stringify(meta.evidenceRefs).slice(0, 100)}`],
  ];
  const failed = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  if (failed.length > 0) throw new Error(`explainNodeMeta contract violations: ${failed.join('; ')}`);

  await expectNoPageErrors(ft, 'meta-diagnostic:done');
  return { cases: 1 };
}
