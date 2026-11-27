import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * W2b date family — input-date / input-datetime / input-time / date-range.
 *
 * Migrated from tests/e2e/w2b-date-family.spec.ts (E3 batch 5, group A,
 * engine swap). The old dispatchEvent('click') day-button click (Playwright
 * full pointer sequence races react-day-picker re-render) became a
 * TODO(migrate-debt): evaluate fallback — exact-text programmatic el.click()
 * fires the same real onSelect path; the ^5$ /^15$/ hasText day-button filters
 * became accessible-name role lookups (full-match) inside the open popover.
 * Strength upgrades: initial report asserts exact toHaveText instead of
 * toContainText; popover visibility waits are driver retry assertions and
 * kernel-tracked expectNoPageErrors runs per case.
 * Per-case isolation: each old Playwright test ran on a fresh page; here
 * openW2b() bounces through '/#/' with a stability gate so the route remounts
 * with pristine scope (ft.reload() is unusable mid-spec).
 */

async function openW2b(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/w2b-date-family');
  await ft
    .expectWeb(
      ft.getByRole('heading', {
        name: '日期族 — input-date / input-datetime / input-time / date-range',
        level: 1,
      }),
    )
    .toBeVisible({ timeoutMs: 20_000 });
}

async function openInputDatePopover(ft: FtGlobal, fieldTestId: string): Promise<void> {
  const field = ft.getByTestId(fieldTestId);
  await field.locator('[data-testid="date-trigger"]').click();
  await ft.expectWeb(ft.locator('[data-testid="date-popover"]')).toBeVisible({ timeoutMs: 10_000 });
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. all report roots are consumed by toHaveText/toContainText content assertions (no semantic equivalent) and field handles drive real-input clicks; the arrival gate is a heading-role lookup.
 */
export default async function w2bDateFamily(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Case 1: input-date writes the selected value back to scope
  await openW2b(ft);

  const report = ft.getByTestId('date-report');
  // Upgrade: exact equality instead of the old toContainText substring check.
  await ft.expectWeb(report).toHaveText('date:2024-06-09', { timeoutMs: 10_000 });

  await openInputDatePopover(ft, 'demo-input-date');
  // Day buttons re-render on focus/hover; click the event directly (same path
  // as the old dispatchEvent('click') — fires react-day-picker's real onSelect).
  // TODO(migrate-debt): evaluate fallback (hasText day-button filter has no
  // driver equivalent; programmatic click is the re-render-safe equivalent).
  await ft.evaluate(
    `(() => { const pop = document.querySelector('[data-testid="date-popover"]'); if (!pop) throw new Error('date-popover missing'); const btn = Array.from(pop.querySelectorAll('button')).find((b) => b.textContent.trim() === '12'); if (!btn) throw new Error('day-12 button not found'); btn.click(); })()`,
  );

  await ft.expectWeb(report).toHaveText('date:2024-06-12', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w2b-date-family:input-date-writeback');

  // Case 2: input-date disables days outside minDate/maxDate
  await openW2b(ft);

  await openInputDatePopover(ft, 'demo-input-date-bounded');
  // Day 5 (before min) disabled; day 15 (inside) enabled. Bounded field
  // constrains June 2024; day buttons carry full-date aria-labels
  // ("2024年6月15日 星期六…"), so the role lookup uses anchored RegExp names.
  await ft
    .expectWeb(ft.getByRole('button', { name: /2024年6月5日/ }))
    .toBeDisabled({ timeoutMs: 5_000 });
  await ft
    .expectWeb(ft.getByRole('button', { name: /2024年6月15日/ }))
    .toBeEnabled({ timeoutMs: 5_000 });
  await expectNoPageErrors(ft, 'w2b-date-family:min-max-clamp');

  // Case 3: date-range converges to one canonical type with rangeKind=date
  await openW2b(ft);

  const rangeField = ft.getByTestId('demo-date-range');
  await ft.expectWeb(rangeField.locator('[data-range-kind]')).toHaveAttribute('data-range-kind', 'date', {
    timeoutMs: 10_000,
  });
  await ft.expectWeb(ft.getByTestId('range-report')).toContainText('range:2024-06-01,2024-06-10');
  await expectNoPageErrors(ft, 'w2b-date-family:range-canonical');

  // Case 4: date-range shortcut writes a normalized range back to scope
  await openW2b(ft);

  const rangeField2 = ft.getByTestId('demo-date-range');
  await rangeField2.locator('[data-testid="range-trigger"]').click();
  await ft.expectWeb(ft.locator('[data-testid="range-popover"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.getByRole('button', { name: 'Last 7 days' }).click();

  await ft
    .expectWeb(ft.getByTestId('range-report'))
    .toContainText('range:2024-06-03,2024-06-10', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w2b-date-family:range-shortcut');

  // Case 5: input-time reports the initial scope value via the report node
  await openW2b(ft);
  // Upgrade: exact equality (old was also toHaveText — kept exact + kernel
  // error gate added per case).
  await ft.expectWeb(ft.getByTestId('time-report')).toHaveText('time:08:30', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w2b-date-family:input-time');

  // Case 6: input-datetime reports the initial scope value via the report node
  await openW2b(ft);
  await ft
    .expectWeb(ft.getByTestId('datetime-report'))
    .toHaveText('datetime:2024-06-09 14:30', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w2b-date-family:input-datetime');

  return { cases: 6 };
}
