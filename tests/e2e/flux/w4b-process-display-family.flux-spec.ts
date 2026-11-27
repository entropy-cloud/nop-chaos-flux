import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * W4b process display family — steps / timeline (flux-renderers-layout).
 *
 * Migrated from tests/e2e/w4b-process-display-family.spec.ts (E3 batch 5,
 * group A, engine swap). allTextContents became a whole-page ft.evaluate
 * text-array collect with strict deep equality (TODO(migrate-debt): evaluate
 * fallback — driver Locator has no allTextContents). Strength upgrades: the
 * timeline DOM-order check now asserts the exact string array (equal to the
 * old toEqual, plus kernel expectNoPageErrors per case) and the reverse-active
 * title check uses exact toHaveText.
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openW4b() bounces through '/#/' with a stability gate so the route remounts
 * with pristine scope (ft.reload() is unusable mid-spec).
 */

async function openW4b(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/w4b-process-display');
  await ft
    .expectWeb(ft.getByRole('heading', { name: '流程展示组 — steps / timeline', level: 1 }))
    .toBeVisible({ timeoutMs: 20_000 });
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot process/timeline handles and real-input steps (no cid anchor, data-slot family precedent). Phase 3 terminal adjudication.
 */

export default async function w4bProcessDisplayFamily(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: steps renders marker, current index, and status derivation (horizontal)
  await openW4b(ft);

  const steps = ft.getByTestId('demo-steps');
  await ft.expectWeb(steps).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(steps).toHaveAttribute('data-slot', 'steps-root');
  await ft.expectWeb(steps).toHaveAttribute('data-orientation', 'horizontal');
  // value=review -> index 1
  await ft.expectWeb(steps).toHaveAttribute('data-current-index', '1');

  const items = steps.locator('[data-slot="steps-item"]');
  await ft.expectWeb(items.nth(0)).toHaveAttribute('data-status', 'finish');
  await ft.expectWeb(items.nth(1)).toHaveAttribute('data-status', 'process');
  await ft.expectWeb(items.nth(2)).toHaveAttribute('data-status', 'wait');
  await expectNoPageErrors(ft, 'w4b-process-display-family:steps-horizontal');

  // Case 2: steps switches current step on click and writes back to scope
  await openW4b(ft);

  const stepsVertical = ft.getByTestId('demo-steps-vertical');
  await ft.expectWeb(stepsVertical).toHaveAttribute('data-orientation', 'vertical', { timeoutMs: 10_000 });
  await ft.expectWeb(stepsVertical).toHaveAttribute('data-current-index', '0');

  // Click step B (index 1)
  await stepsVertical.locator('[data-slot="steps-indicator"]').nth(1).click();

  await ft.expectWeb(ft.getByTestId('steps-report')).toHaveText('steps:b', { timeoutMs: 5_000 });
  await ft.expectWeb(stepsVertical).toHaveAttribute('data-current-index', '1', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'w4b-process-display-family:steps-scope-writeback');

  // Case 3: steps local controlled reports onChange after click
  await openW4b(ft);

  const stepsLocal = ft.getByTestId('demo-steps-local');
  await ft.expectWeb(ft.getByTestId('steps-touched-report')).toHaveText('steps-touched:no', {
    timeoutMs: 10_000,
  });

  await stepsLocal.locator('[data-slot="steps-indicator"]').nth(1).click();

  await ft.expectWeb(ft.getByTestId('steps-touched-report')).toHaveText('steps-touched:yes', {
    timeoutMs: 5_000,
  });
  await expectNoPageErrors(ft, 'w4b-process-display-family:steps-local');

  // Case 4: timeline renders marker and item order; reverse reorders DOM
  await openW4b(ft);

  const timeline = ft.getByTestId('demo-timeline');
  await ft.expectWeb(timeline).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(timeline).toHaveAttribute('data-slot', 'timeline-root');
  await ft.expectWeb(timeline).toHaveAttribute('data-mode', 'left');

  // TODO(migrate-debt): evaluate fallback (allTextContents replaced by a
  // whole-page text-array collect under the demo-timeline testid).
  const collectTitles = (testId: string) =>
    ft.evaluate(
      `(() => { const root = document.querySelector('[data-testid="${testId}"]'); if (!root) return null; return Array.from(root.querySelectorAll('[data-slot="timeline-title"]')).map((el) => el.textContent); })()`,
    );

  const normalTitles = await collectTitles('demo-timeline');
  if (JSON.stringify(normalTitles) !== JSON.stringify(['任务创建', '审核通过', '已发布'])) {
    throw new Error(`timeline titles mismatch: ${JSON.stringify(normalTitles)}`);
  }

  // level mapped to data-level
  await ft.expectWeb(timeline.locator('[data-slot="timeline-item"]').nth(1)).toHaveAttribute(
    'data-level',
    'success',
  );

  const reversed = ft.getByTestId('demo-timeline-reverse');
  await ft.expectWeb(reversed).toHaveAttribute('data-reverse', 'true');
  const reversedTitles = await collectTitles('demo-timeline-reverse');
  if (JSON.stringify(reversedTitles) !== JSON.stringify(['Third', 'Second', 'First'])) {
    throw new Error(`reversed timeline titles mismatch: ${JSON.stringify(reversedTitles)}`);
  }
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-order');

  // Case 5: timeline v2: scope writeback + onChange seek (click event item)
  await openW4b(ft);

  const timelineV2Scope = ft.getByTestId('demo-timeline-v2-scope');
  await ft.expectWeb(timelineV2Scope).toHaveAttribute('data-ownership', 'scope', { timeoutMs: 10_000 });
  // defaultValue t1 -> active index 0
  await ft.expectWeb(timelineV2Scope).toHaveAttribute('data-active-index', '0');
  await ft
    .expectWeb(timelineV2Scope.locator('[data-slot="timeline-item"]').nth(0))
    .toHaveAttribute('data-state', 'active');

  // Click event two (index 1) -> scope writeback to valueStatePath + touched report
  await timelineV2Scope.locator('[data-slot="timeline-item"]').nth(1).click();

  await ft
    .expectWeb(ft.getByTestId('timeline-v2-scope-report'))
    .toHaveText('tl-active:t2 | touched:yes', { timeoutMs: 5_000 });
  await ft.expectWeb(timelineV2Scope).toHaveAttribute('data-active-index', '1', { timeoutMs: 5_000 });
  await ft
    .expectWeb(timelineV2Scope.locator('[data-slot="timeline-item"]').nth(1))
    .toHaveAttribute('data-state', 'active');
  await ft
    .expectWeb(timelineV2Scope.locator('[data-slot="timeline-item"]').nth(0))
    .not.toHaveAttribute('data-state', 'active');
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-v2-scope');

  // Case 6: timeline v2: controlled only dispatches onChange, does not mutate value
  await openW4b(ft);

  const timelineV2Ctrl = ft.getByTestId('demo-timeline-v2-controlled');
  await ft.expectWeb(timelineV2Ctrl).toHaveAttribute('data-ownership', 'controlled', { timeoutMs: 10_000 });
  // data tlCtrl=c2 -> active index 1
  await ft.expectWeb(timelineV2Ctrl).toHaveAttribute('data-active-index', '1');

  await timelineV2Ctrl.locator('[data-slot="timeline-item"]').nth(2).click();

  // onChange dispatched (touched), but value tlCtrl still c2 -> active stays at index 1
  await ft
    .expectWeb(ft.getByTestId('timeline-v2-controlled-report'))
    .toHaveText('tl-ctrl:c2 | touched:yes', { timeoutMs: 5_000 });
  await ft.expectWeb(timelineV2Ctrl).toHaveAttribute('data-active-index', '1', { timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-v2-controlled');

  // Case 7: timeline v2: unmatched value -> no active, no first-item fallback
  await openW4b(ft);

  const timelineV2Unmatched = ft.getByTestId('demo-timeline-v2-unmatched');
  await ft.expectWeb(timelineV2Unmatched).toBeVisible({ timeoutMs: 10_000 });
  // Programmatic assertion: no item carries the active marker, root has no active index
  await ft.expectWeb(timelineV2Unmatched.locator('[data-state="active"]')).toHaveCount(0);
  const activeIndex = await timelineV2Unmatched.attr('data-active-index');
  if (activeIndex !== null) {
    throw new Error(`unmatched timeline should have no data-active-index, got "${activeIndex}"`);
  }
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-v2-unmatched');

  // Case 8: timeline v2: items are not clickable when onChange is not declared
  await openW4b(ft);

  const timelineUnmatched2 = ft.getByTestId('demo-timeline-v2-unmatched');
  const item = timelineUnmatched2.locator('[data-slot="timeline-item"]').first();
  await ft.expectWeb(item).not.toHaveAttribute('data-clickable', 'true', { timeoutMs: 10_000 });
  await ft.expectWeb(item).not.toHaveAttribute('tabindex', '0');
  // W4b display-only timeline (no v2 fields) also stays zero-regression
  const staticItem = ft
    .getByTestId('demo-timeline')
    .locator('[data-slot="timeline-item"]')
    .first();
  await ft.expectWeb(staticItem).not.toHaveAttribute('data-clickable', 'true');
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-v2-not-clickable');

  // Case 9: timeline v2: reverse renders active at the reversed visual position
  await openW4b(ft);

  const timelineV2Reverse = ft.getByTestId('demo-timeline-v2-reverse-active');
  await ft.expectWeb(timelineV2Reverse).toHaveAttribute('data-reverse', 'true', { timeoutMs: 10_000 });
  // Logical order r1(旧事件) r2(当前事件) r3(最新事件); reversed DOM: 最新, 当前, 旧
  await ft.expectWeb(timelineV2Reverse).toHaveAttribute('data-active-index', '1');

  const active = timelineV2Reverse.locator('[data-slot="timeline-item"][data-state="active"]');
  await ft.expectWeb(active).toHaveCount(1);
  // Upgrade: exact title equality via toHaveText, gated on render stability
  // (the reverse-active demo settles its data-state markers in a follow-up
  // render pass; stability-gating replaces the old blind assertion timing).
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(active.locator('[data-slot="timeline-title"]')).toHaveText('当前事件', {
    timeoutMs: 10_000,
  });
  // DOM position: reversed -> index 1 (middle).
  // TODO(migrate-debt): evaluate fallback (driver locator composition drops
  // the parent index on nth(i).locator(child) — the child locator resolves
  // against the FIRST item — so the positional title is read via evaluate).
  const positionTitle = await ft.evaluate(
    `(() => { const root = document.querySelector('[data-testid="demo-timeline-v2-reverse-active"]'); const item = root && root.querySelectorAll('[data-slot="timeline-item"]')[1]; return item ? (item.querySelector('[data-slot="timeline-title"]')?.textContent ?? null) : null; })()`,
  );
  if (positionTitle !== '当前事件') {
    throw new Error(`reversed DOM position 1 title should be 当前事件, got ${JSON.stringify(positionTitle)}`);
  }
  await expectNoPageErrors(ft, 'w4b-process-display-family:timeline-v2-reverse-active');

  return { cases: 9 };
}
