import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * plan 558 Phase 2b (G 类/V7 反馈通道卫生): passive visit + minimal neutral
 * interaction on each designer-family form, collecting EVERY sonner toast via
 * a monotonic recorder. Any toast that cannot be mapped to a user action or a
 * legitimate async business event is feedback-channel pollution (G 类).
 * Migrated from tests/e2e/designer-toast-hygiene.spec.ts (E3 Wave 12,
 * initScript bridge).
 *
 * initScript post-boot adjudication (wave 12, verified): the old spec's
 * INSTALL_RECORDER is fully self-contained — it seeds `window.__toastLog`,
 * runs a 250ms interval + MutationObserver over `[data-sonner-toast]`, and is
 * consulted only by the spec itself at read time. Nothing in the app captures
 * it at module init, so post-boot injection (ft.addInitScript registers
 * runner-side AND evaluates immediately) satisfies the old pre-boot guarantee.
 *
 * Engine adaptations: per-form fresh pages → hash navigation between routes in
 * one document (recorder installed once; `__toastLog` reset per form);
 * `waitForTimeout(settle)` → stability gate + explicit 3s toast observation
 * window (the tripwire must wait out late toasts — a fixed observation window
 * is load-bearing, not a sleep workaround); `waitForTimeout(1000)` after the
 * neutral click → stability gate + short settle; force-click failure tolerance
 * preserved with try/catch.
 * TODO(migrate-debt): the force-click substitution uses locator.click with
 * try/catch tolerance; toast reads are whole-page ft.evaluate probes.
 *
 * E5 T4 Wave 2 semantic rewrite: nothing convertible — the spec has no
 * `[data-testid]` visible gates. The `.react-flow__node` count/click stays a
 * locator chain (real-input interaction, no kernel cid anchor); the
 * initScript recorder, `__toastLog` reset, and toast reads are whole-page
 * evaluate-style probes over window globals — registered irreplaceable debt
 * (Phase 3 terminal adjudication).
 */

const INSTALL_RECORDER = `
  window.__toastLog = window.__toastLog || [];
  if (!window.__toastRecorderInstalled) {
    window.__toastRecorderInstalled = true;
    const record = () => {
      for (const el of document.querySelectorAll('[data-sonner-toast]')) {
        const text = (el.textContent ?? '').trim();
        if (text && !window.__toastLog.includes(text)) window.__toastLog.push(text);
      }
    };
    setInterval(record, 250);
    const attach = () => {
      if (document.body) new MutationObserver(record).observe(document.body, { childList: true, subtree: true });
      else setTimeout(attach, 100);
    };
    attach();
  }
`;

const FORMS: Array<{ name: string; route: string }> = [
  { name: 'flow-designer', route: '#/flow-designer' },
  { name: 'report-designer', route: '#/report-designer' },
  { name: 'report-designer-host', route: '#/report-designer-host' },
  { name: 'spreadsheet', route: '#/spreadsheet' },
  { name: 'word-editor', route: '#/word-editor' },
  { name: 'scada-editor-demo', route: '#/scada-editor-demo' },
  { name: 'dashboard-demo', route: '#/dashboard-demo' },
  { name: 'debugger-lab', route: '#/debugger-lab' },
  { name: 'print-designer', route: '#/print-designer' },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isKnownMappedToast(_text: string): boolean {
  // None of the nine forms promises passive-visit toasts; every current toast
  // would be unmapped. Extend this allowlist only with mapped justifications.
  return false;
}

export default async function designerToastHygiene(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await ft.addInitScript(INSTALL_RECORDER);

  for (const form of FORMS) {
    // Reset the monotonic log for this form's observation window.
    await ft.evaluate('window.__toastLog = []; true');

    await ft.goto(`/${form.route}`);
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
    // Toast observation window (replaces the old settle sleep): late async
    // toasts must land inside this window to be caught by the tripwire.
    await sleep(3000);

    // Minimal neutral interaction: click the first canvas node if present
    // (selection only — must not produce toasts by itself).
    const nodeCount = await ft.locator('.react-flow__node').count();
    if (nodeCount > 0) {
      try {
        await ft.locator('.react-flow__node').first().click({ timeoutMs: 5_000 });
        await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 }).catch(() => undefined);
        await sleep(1000);
      } catch {
        // force-click tolerance (old .catch(() => {}) precedent)
      }
    }

    const toasts = await ft.evaluate<string[]>('window.__toastLog ?? []');
    const unmapped = toasts.filter((text) => !isKnownMappedToast(text));
    if (unmapped.length > 0) {
      throw new Error(`unmapped toasts on ${form.name}: ${JSON.stringify(toasts)}`);
    }
    await expectNoPageErrors(ft, `designer-toast-hygiene-${form.name}`);
  }

  return { cases: FORMS.length };
}
