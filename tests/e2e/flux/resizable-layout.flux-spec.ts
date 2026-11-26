import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * L4.6 resizable layout (plan 514 Phase 3): schema-driven split panes —
 * dragging/keyboard-resizing the handle changes panel geometry; the wrapper
 * map persists sizes to the declared scope path.
 *
 * Migrated from tests/e2e/resizable-layout.spec.ts (E3 batch 5, group A,
 * engine swap). handle.focus() became a real CDP click (driver Locator has no
 * focus(); clicking the separator is a no-op for react-resizable-panels and
 * focuses the handle). Strength upgrades: the blind waitForTimeout(500/300)
 * sleeps became a stability gate + explicit settle/resize retry loops that
 * carry the last actual width into the failure, plus kernel
 * expectNoPageErrors. Single-case spec: one old test() case.
 *
 * E5 T4 Wave 1 semantic rewrite: the group arrival gate travels the kernel
 * semantic face (`ft.expect.cid('demo-resizable').visible()` retry). The
 * group locator stays for the panel geometry reads (bounding-box settle and
 * shrink checks — geometry has no kernel semantic equivalent) and the
 * separator real-input click (Phase 3 terminal adjudication).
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

export default async function resizableLayout(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: keyboard resize on the handle changes panel widths (L4.6, plan 514
  // Phase 3): schema-driven split panes — keyboard resize on the focused
  // separator is deterministic (native react-resizable-panels behavior).
  await ft.goto('/#/lab/resizable');
  await waitSemanticallyVisible(ft, 'demo-resizable', 15_000);
  const group = ft.getByTestId('demo-resizable');

  const left = group.locator('[data-panel-key="left"]');
  const handle = group.locator('[data-slot="resizable-panel-handle"]').first();

  // Upgrade: the old spec's blind waitForTimeout(500) layout settle became a
  // stability-gated waitFor plus a bounding-box settle retry.
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  const settleWidth = async (timeoutMs: number): Promise<number> => {
    const deadline = Date.now() + timeoutMs;
    let last = -1;
    for (;;) {
      const box = await left.boundingBox();
      if (!box) throw new Error('left panel bounding box missing');
      if (box.width === last) return box.width;
      last = box.width;
      if (Date.now() > deadline) return box.width;
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  };
  const before = await settleWidth(3_000);
  if (before <= 0) throw new Error(`left panel width must be positive, got ${before}`);

  // Focus via real CDP click (driver Locator has no focus(); clicking the
  // separator is a no-op for react-resizable-panels and focuses the handle).
  await handle.click();
  for (let i = 0; i < 6; i++) {
    await ft.keyboard.press('ArrowLeft');
  }

  // Upgrade: the old blind waitForTimeout(300) became an explicit retry loop
  // carrying the last actual width into the failure.
  const deadline = Date.now() + 5_000;
  let after = -1;
  for (;;) {
    const box = await left.boundingBox();
    if (!box) throw new Error('left panel bounding box missing after resize');
    after = box.width;
    if (after < before - 20) break;
    if (Date.now() > deadline) {
      throw new Error(`left panel should shrink by >20px after 6x ArrowLeft: before=${before}, after=${after}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }

  await expectNoPageErrors(ft, 'resizable-layout:keyboard-resize');

  return { cases: 1 };
}
