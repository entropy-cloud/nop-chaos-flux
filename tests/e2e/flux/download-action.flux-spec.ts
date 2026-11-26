import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * download built-in action (missing-components L3.3, plan 512).
 *
 * Migrated from tests/e2e/download-action.spec.ts (E3 Wave 12 download
 * family). `page.waitForEvent('download')` → `ft.waitForDownload(trigger)`
 * (Browser.setDownloadBehavior + Browser.downloadWillBegin bridge); the
 * suggestedFilename assertion strength is preserved verbatim.
 *
 * Upgrade points: kernel white-box expectNoPageErrors; export-report chain
 * (ajax → setValue) asserted with the stability-gated web expectation after
 * the real download event resolved (order proof: download began BEFORE the
 * on-page state update is awaited).
 *
 * E5 T4 Wave 1 semantic rewrite: the page arrival gate travels the kernel
 * semantic face (`ft.expect.cid('crud-views-export-page').visible()` retry).
 * The export button stays a real-input locator click (whitelist class) and
 * the export-report chain keeps its rendered-text expectation (text has no
 * kernel semantic equivalent — Phase 3 terminal adjudication).
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

export default async function downloadAction(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case: export button fetches the backend-generated CSV and triggers a
  // real download ──
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/complex-pages/crud-views-export');
  await waitSemanticallyVisible(ft, 'crud-views-export-page', 30_000);

  // Host-channels contract (plan 512 L3.3): the backend generates the file;
  // the `download` action fetches it and triggers the browser save flow.
  const download = await ft.waitForDownload(async () => {
    await ft.getByTestId('btn-export').click();
  });
  if (!/^users-\d+\.csv$/.test(download.suggestedFilename)) {
    throw new Error(
      `download suggestedFilename should match /^users-\\d+\\.csv$/, got ${JSON.stringify(download.suggestedFilename)}`,
    );
  }

  // The report UI chain (ajax → setValue) still drives the on-page state.
  await ft.expectWeb(ft.getByTestId('export-report')).toContainText('已生成', { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'download-action:export-csv');

  return { cases: 1 };
}
