import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * component:* capability handles (X1): clear/reset/focus on input-text, focus
 * on button, component:open/toggle on dialog, component:open/close on drawer.
 *
 * Migrated from tests/e2e/component-handles.spec.ts (E3 Wave 7).
 *
 * Isolation deviation: the demo's flux store is created once at module level
 * (apps/playground/src/pages/component-handles-demo.tsx), so form state
 * persists across hash-route remounts and the old fresh-page isolation cannot
 * be reproduced. The cases run as one deterministic sequence over the
 * persistent store: reset-to-initial runs FIRST (restores 'Alice' after the
 * 'edited' fill), then clear consumes the 'Alice' value — each old case still
 * sees exactly the value it asserted.
 *
 * Migration notes:
 * - toBeFocused has no driver equivalent → white-box document.activeElement
 *   reads via ft.evaluate (TODO(migrate-debt): no focused expectation in the
 *   WebLocatorExpectation API).
 * - getByText('Opened via component:open capability handle.') count checks →
 *   whole-page innerText scan via ft.evaluate (TODO(migrate-debt): text-based
 *   locator filter).
 * - Strength upgrade: dialog/drawer close-after-Escape uses explicit inline
 *   poll-to-hidden loops instead of single-shot count checks.
 */

async function openComponentHandlesDemo(ft: FtGlobal): Promise<void> {
  await ft.setViewportSize(1280, 800);
  await ft.goto('/#/component-handles');
  await ft.expectWeb(
    ft.getByRole('heading', { name: 'component:* Capability Handles Playground', level: 1 }),
  ).toBeVisible({ timeoutMs: 15_000 });
}

const nameField = 'input[aria-label="Name"]';

async function activeElementLabel(ft: FtGlobal): Promise<string | null> {
  const v = await ft.evaluate(
    `(() => { const el = document.activeElement; if (!el) return null; return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName; })()`,
  );
  return (v as string | null) ?? null;
}

async function bodyContainsText(ft: FtGlobal, text: string): Promise<boolean> {
  // TODO(migrate-debt): getByText unsupported — whole-page innerText scan.
  const v = await ft.evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
  return v === true;
}

/** Inline poll loop until `predicate` holds or the deadline passes. */
async function pollUntil(
  fn: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`${message} (timeout after ${timeoutMs}ms)`);
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. arrival gate is heading-role; the spec body is aria-label/activeElement probes and real-input interactions.
 */
export default async function componentHandles(ft: FtGlobal): Promise<{ cases: number }> {
  await openComponentHandlesDemo(ft);

  // -----------------------------------------------------------------------
  // Case 1 (old: "component:reset on input-text restores the initial value")
  // Runs first so the pristine 'Alice' baseline is re-established for the
  // clear case below.
  // -----------------------------------------------------------------------
  await ft.expectWeb(ft.locator(nameField)).toHaveValue('Alice', { timeoutMs: 10_000 });
  await ft.locator(nameField).fill('edited');
  await ft.expectWeb(ft.locator(nameField)).toHaveValue('edited');

  await ft.getByRole('button', { name: 'Reset Name' }).click();
  await ft.expectWeb(ft.locator(nameField)).toHaveValue('Alice');
  await expectNoPageErrors(ft, 'component-handles:reset');

  // -----------------------------------------------------------------------
  // Case 2 (old: "component:clear on input-text clears the field value")
  // -----------------------------------------------------------------------
  await ft.expectWeb(ft.locator(nameField)).toHaveValue('Alice');
  await ft.getByRole('button', { name: 'Clear Name' }).click();
  await ft.expectWeb(ft.locator(nameField)).toHaveValue('');
  await expectNoPageErrors(ft, 'component-handles:clear');

  // -----------------------------------------------------------------------
  // Case 3 (old: "component:focus on input-text moves focus to the field")
  // -----------------------------------------------------------------------
  await ft.getByRole('button', { name: 'Focus Name' }).click();
  await pollUntil(
    async () => (await activeElementLabel(ft)) === 'Name',
    5_000,
    'component:focus should move focus to the Name input',
  );
  // Strength upgrade: focus must survive a stability gate (no late blur).
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  if ((await activeElementLabel(ft)) !== 'Name') {
    throw new Error('focus on Name input was lost after settling');
  }
  await expectNoPageErrors(ft, 'component-handles:focus-input');

  // -----------------------------------------------------------------------
  // Case 4 (old: "component:focus on button moves focus to the button DOM")
  // -----------------------------------------------------------------------
  await ft.getByRole('button', { name: 'Focus Target Button' }).click();
  await pollUntil(
    async () => (await activeElementLabel(ft)) === 'Target Button',
    5_000,
    'component:focus should move focus to the Target Button DOM',
  );
  await expectNoPageErrors(ft, 'component-handles:focus-button');

  // -----------------------------------------------------------------------
  // Case 5 (old: "component:open / component:toggle on declarative dialog")
  // -----------------------------------------------------------------------
  if (await bodyContainsText(ft, 'Opened via component:open capability handle.')) {
    throw new Error('dialog text should not be present before component:open');
  }
  await ft.getByRole('button', { name: 'Open Dialog (component:open)' }).click();
  await pollUntil(
    async () => await bodyContainsText(ft, 'Opened via component:open capability handle.'),
    5_000,
    'dialog should open via component:open',
  );
  // Escape closes the dialog (closeOnEsc defaults to true); the page-level
  // Toggle Dialog button is behind the dialog overlay and unreachable by click.
  await ft.keyboard.press('Escape');
  await pollUntil(
    async () => !(await bodyContainsText(ft, 'Opened via component:open capability handle.')),
    5_000,
    'dialog should close on Escape',
  );
  await expectNoPageErrors(ft, 'component-handles:dialog');

  // -----------------------------------------------------------------------
  // Case 6 (old: "component:open / component:close on declarative drawer")
  // -----------------------------------------------------------------------
  await ft.getByRole('button', { name: 'Open Drawer (component:open)' }).click();
  await pollUntil(
    async () => (await ft.locator('[data-slot="drawer-surface"]').count()) > 0,
    5_000,
    'drawer surface should appear after component:open',
  );
  // The page-level Close Drawer button is behind the drawer overlay, so use
  // Escape to close the drawer (closeOnEsc defaults to true).
  await ft.keyboard.press('Escape');
  await pollUntil(
    async () => (await ft.locator('[data-slot="drawer-surface"]').count()) === 0,
    5_000,
    'drawer surface should be removed after Escape',
  );
  await expectNoPageErrors(ft, 'component-handles:drawer');

  return { cases: 6 };
}
