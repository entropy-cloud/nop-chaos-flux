import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * report-toolbar-preview is ancestor-only (closestCid=2, selfCid null) — per
 * the Wave 8 rule ancestor-only conversion to mounted semantics is a strength
 * downgrade and stays unconverted; the data-slot report-designer-host/header
 * wrappers have no cid anchor; the toolbar click is the real-input channel;
 * the remaining sites are content/evaluate probe faces. Phase 3 terminal
 * adjudication.
 */

/**
 * Host-page spec for the real report-designer-page renderer: toolbar action
 * dispatch (undo/redo/save/preview), canvas sync, inspector shell, dirty
 * lifecycle, and empty-template fallback. Shares one cold-started host, serial.
 * 5 cases.
 *
 * Migrated from tests/e2e/report-designer-host.spec.ts (E3 wave 10).
 *
 * Adaptations (wave 1–10 playbook):
 * - deep-route '/#/' bounce + unmount-poll isolation per open (the designer
 *   host keeps module-lifetime state across hash-nav remounts).
 * - page.evaluate host probes (__REPORT_DESIGNER_HOST__) → whole-page
 *   ft.evaluate strings (TODO(migrate-debt): no evaluate-with-argument).
 * - sonner toast `filter({ hasText })` → in-page toast-text poll (driver has
 *   no locator filter).
 * - raw expect() → if/throw guards with the same thresholds.
 *
 * Strength upgrades (above the old spec):
 * - case 4 (preview) additionally asserts the preview round-trip is
 *   re-armable: after the stop control hides, a second preview click makes it
 *   visible again and the call count strictly increases (the old spec only
 *   ran preview once and checked the stop control disappears).
 * - per-case kernel expectNoPageErrors markers.
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUnmounted(ft: FtGlobal, marker: string, selector: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const stillThere = await ft.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
    if (!stillThere) break;
    if (Date.now() > deadline) {
      throw new Error(`report-designer-host:${marker}: ${selector} never unmounted after '/#/' bounce`);
    }
    await sleep(200);
  }
}

async function openHostDemo(ft: FtGlobal, marker: string): Promise<void> {
  await ft.goto('/#/');
  await waitUnmounted(ft, marker, '[data-slot="report-designer-host"]');
  await ft.goto('/#/report-designer-host');
  await ft.expectWeb(ft.getByRole('heading', { name: 'Report Designer Host Playground', level: 1 })).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-designer-host"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-designer-toolbar"]')).toBeVisible({ timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
}

async function editCellA1(ft: FtGlobal, value: string): Promise<void> {
  const cellA1 = ft.locator('td.ss-cell[data-row="0"][data-col="0"]');
  await ft.expectWeb(cellA1).toBeVisible({ timeoutMs: 15_000 });
  await cellA1.dblclick();
  const editor = ft.locator('[data-slot="spreadsheet-cell-editor-input"]');
  await ft.expectWeb(editor).toBeVisible({ timeoutMs: 10_000 });
  await editor.fill(value);
  await editor.press('Enter');
}

export default async function reportDesignerHost(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: renders the report-designer host page surfaces
  await openHostDemo(ft, 'case1-open');
  const surfaceSelectors = [
    '[data-slot="report-designer-header"]',
    '[data-slot="workbench-left-panel"]',
    '[data-slot="report-field-panel-shell"]',
    '[data-slot="workbench-canvas"]',
    '[data-slot="report-designer-spreadsheet-canvas"]',
    '[data-slot="spreadsheet-grid"]',
    '[data-slot="workbench-right-panel"]',
    '[data-slot="report-designer-inspector-shell"]',
  ];
  for (const selector of surfaceSelectors) {
    await ft.expectWeb(ft.locator(selector).first()).toBeVisible({ timeoutMs: 10_000 });
  }
  await ft.expectWeb(ft.locator('[data-slot="report-designer-status"]')).toContainText('字段', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-field-panel-item"]')).toHaveCount(4, { timeoutMs: 10_000 });

  const undoButton = ft.getByTestId('report-toolbar-undo');
  const redoButton = ft.getByTestId('report-toolbar-redo');
  await ft.expectWeb(undoButton).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(undoButton).toBeDisabled({ timeoutMs: 10_000 });
  await ft.expectWeb(redoButton).toBeDisabled({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('report-toolbar-preview')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('report-toolbar-save')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-host:case1');

  // Case 2: undo/redo round-trip propagates to the spreadsheet canvas (P1-111)
  await openHostDemo(ft, 'case2-open');
  const cellA1 = ft.locator('td.ss-cell[data-row="0"][data-col="0"]');
  await ft.expectWeb(cellA1).toContainText('Alpha', { timeoutMs: 15_000 });

  await editCellA1(ft, 'v1');

  await ft.expectWeb(cellA1).toContainText('v1', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-testid="host-dirty-probe"]')).toHaveAttribute('data-dirty', 'true', { timeoutMs: 10_000 });

  const undoButton2 = ft.getByTestId('report-toolbar-undo');
  await ft.expectWeb(undoButton2).toBeEnabled({ timeoutMs: 10_000 });
  await undoButton2.click();
  await ft.expectWeb(cellA1).toContainText('Alpha', { timeoutMs: 10_000 });

  const redoButton2 = ft.getByTestId('report-toolbar-redo');
  await ft.expectWeb(redoButton2).toBeEnabled({ timeoutMs: 10_000 });
  await redoButton2.click();
  await ft.expectWeb(cellA1).toContainText('v1', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-host:case2');

  // Case 3: save clears the aggregated dirty state
  await openHostDemo(ft, 'case3-open');
  const dirtyProbe = ft.locator('[data-testid="host-dirty-probe"]');
  await ft.expectWeb(dirtyProbe).toHaveAttribute('data-dirty', 'false', { timeoutMs: 15_000 });

  await editCellA1(ft, 'v2');
  await ft.expectWeb(dirtyProbe).toHaveAttribute('data-dirty', 'true', { timeoutMs: 10_000 });

  await ft.getByTestId('report-toolbar-save').click();
  await ft.expectWeb(dirtyProbe).toHaveAttribute('data-dirty', 'false', { timeoutMs: 10_000 });

  // plan 633 UR-5: default save item then chain surfaces a success toast.
  const toastDeadline = Date.now() + 10_000;
  let toastSeen = false;
  for (;;) {
    toastSeen = await ft.evaluate(
      `Array.from(document.querySelectorAll('[data-sonner-toast]')).some((t) => (t.textContent ?? '').includes('已保存'))`,
    );
    if (toastSeen) break;
    if (Date.now() > toastDeadline) throw new Error('case3: success toast with 已保存 never appeared');
    await sleep(250);
  }
  await expectNoPageErrors(ft, 'report-designer-host:case3');

  // Case 4: preview runs the host preview adapter and exposes the stop control
  await openHostDemo(ft, 'case4-open');
  await ft.evaluate(`(() => {
    const host = window.__REPORT_DESIGNER_HOST__;
    if (host) host.getPreviewCalls().length = 0;
  })()`);

  await ft.getByTestId('report-toolbar-preview').click();
  await ft.expectWeb(ft.getByTestId('report-toolbar-stopPreview')).toBeVisible({ timeoutMs: 5_000 });

  const previewCalls1 = (await ft.evaluate(
    `window.__REPORT_DESIGNER_HOST__?.getPreviewCalls() ?? []`,
  )) as unknown[];
  if (previewCalls1.length < 1) throw new Error(`case4: preview adapter must be called at least once, got ${previewCalls1.length}`);
  const firstCall = previewCalls1[0] as Record<string, unknown> | null;
  if (!firstCall || firstCall.mode !== 'inline') {
    throw new Error(`case4: first preview call must match { mode: 'inline' }, got ${JSON.stringify(firstCall)}`);
  }

  await ft.expectWeb(ft.getByTestId('report-toolbar-stopPreview')).toBeHidden({ timeoutMs: 5_000 });

  // strength upgrade: the preview round-trip is re-armable — a second preview
  // click re-shows the stop control and strictly increments the call count.
  await ft.getByTestId('report-toolbar-preview').click();
  await ft.expectWeb(ft.getByTestId('report-toolbar-stopPreview')).toBeVisible({ timeoutMs: 5_000 });
  const previewCalls2 = (await ft.evaluate(
    `window.__REPORT_DESIGNER_HOST__?.getPreviewCalls() ?? []`,
  )) as unknown[];
  if (!(previewCalls2.length > previewCalls1.length)) {
    throw new Error(`case4: second preview must increment the call count (${previewCalls1.length} → ${previewCalls2.length})`);
  }
  await ft.expectWeb(ft.getByTestId('report-toolbar-stopPreview')).toBeHidden({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'report-designer-host:case4');

  // Case 5: empty template fallback renders without crashing
  await openHostDemo(ft, 'case5-open');
  await ft.getByTestId('toggle-invalid-document').click();
  await ft.expectWeb(ft.locator('[data-slot="report-designer-header"] h2')).toContainText('未命名报表', { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator('[data-slot="report-designer-spreadsheet-canvas"]')).toBeVisible({ timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'report-designer-host:case5');

  return { cases: 5 };
}
