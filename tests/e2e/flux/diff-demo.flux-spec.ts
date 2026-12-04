import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Diff View Demo (#/diff-view): split-view line types, unified toggle, hunk
 * header structure, cross-file mode list + navigation.
 *
 * Migrated from tests/e2e/diff-demo.spec.ts (E3 Wave 7).
 *
 * Migration notes:
 * - h1 hasText filter → plain h1 locator + toContainText (heading text is the
 *   unique discriminator on this page).
 * - waitForTimeout(300/500) state flips → explicit inline poll loops on the
 *   target attribute (strength upgrade: polls instead of blind sleeps, and
 *   asserts BOTH directions of the unified/split toggle).
 * - page.evaluate reads → ft.evaluate whole-page reads (same expressions).
 * - Cross-file cases: the old spec loaded /?mode=cross-file#/diff-view, but a
 *   query-param change is a full document navigation and ft.goto is evaluated
 *   inside the live page — the navigation destroys the driver's CDP context
 *   mid-spec ("Inspected target navigated or closed").
 *   TODO(migrate-debt): driver cannot navigate to a different document after
 *   spec start. Workaround: the demo page exposes a mode <select>; cross-file
 *   mode is entered through that control (same product surface, native select
 *   change → React state).
 * - Strength upgrade: after switching to cross-file mode the h1+list gating is
 *   polled, and the mode select's value itself is asserted (the old spec never
 *   verified the mode actually engaged beyond the resulting DOM).
 * - Isolation: each case opens its route from a /#/ bounce; diff state is
 *   component-local and remounts fresh.
 */

const DIFF_VIEW = '.nop-diff-view';
// Mode select: first <select> in the demo header (options: single /
// three-column / cross-file).
const MODE_SELECT = "select";

async function gotoDiffView(ft: FtGlobal, url: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(url);
  await ft.expectWeb(ft.locator('h1')).toContainText('Diff View Demo', { timeoutMs: 15_000 });
}

async function readViewType(ft: FtGlobal): Promise<string | null> {
  const v = await ft.evaluate(
    `(() => { const el = document.querySelector('${DIFF_VIEW}'); return el ? el.getAttribute('data-view') : null; })()`,
  );
  return (v as string | null) ?? null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollUntil(
  fn: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await sleep(200);
  }
  throw new Error(`${message} (timeout after ${timeoutMs}ms)`);
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. the diff face is in-page DOM probes and content reads (no bare-testid gates). Phase 3 terminal adjudication.
 */

export default async function diffDemo(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // -----------------------------------------------------------------------
  // Case 1: split view renders with correct line types
  // -----------------------------------------------------------------------
  await gotoDiffView(ft, '/#/diff-view');

  if ((await readViewType(ft)) !== 'split') {
    throw new Error(`diff view should default to split, got data-view=${await readViewType(ft)}`);
  }

  const addLines = ft.locator('[data-diff-type="add"]');
  const deleteLines = ft.locator('[data-diff-type="delete"]');
  const contextLines = ft.locator('[data-diff-type="context"]');

  await ft.expectWeb(addLines.first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(deleteLines.first()).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(contextLines.first()).toBeVisible({ timeoutMs: 10_000 });

  const addCount = await addLines.count();
  const deleteCount = await deleteLines.count();
  const contextCount = await contextLines.count();
  if (addCount <= 0) throw new Error('add line count should be > 0');
  if (deleteCount <= 0) throw new Error('delete line count should be > 0');
  if (contextCount <= 0) throw new Error('context line count should be > 0');

  const totalLines = addCount + deleteCount + contextCount;
  if (totalLines <= 5) {
    throw new Error(`total diff lines should exceed 5, got ${totalLines}`);
  }
  await expectNoPageErrors(ft, 'diff-demo:split-line-types');

  // -----------------------------------------------------------------------
  // Case 2: unified view toggle works via internal button
  // -----------------------------------------------------------------------
  await gotoDiffView(ft, '/#/diff-view');

  if ((await readViewType(ft)) !== 'split') {
    throw new Error('diff view should start in split mode');
  }

  await ft.locator('.nop-diff-view-toggle').click();
  await pollUntil(
    async () => (await readViewType(ft)) === 'unified',
    5_000,
    'toggle should switch the diff view to unified',
  );

  await ft.locator('.nop-diff-view-toggle').click();
  await pollUntil(
    async () => (await readViewType(ft)) === 'split',
    5_000,
    'second toggle should switch the diff view back to split',
  );
  await expectNoPageErrors(ft, 'diff-demo:unified-toggle');

  // -----------------------------------------------------------------------
  // Case 3: hunk structure renders with header text and buttons
  // -----------------------------------------------------------------------
  await gotoDiffView(ft, '/#/diff-view');

  const hunkHeaders = ft.locator('[data-slot="diff-hunk-header"]');
  await ft.expectWeb(hunkHeaders.first()).toBeVisible({ timeoutMs: 10_000 });

  const hunkHeaderText = await hunkHeaders.first().text();
  if (!hunkHeaderText.includes('@@')) {
    throw new Error(`first hunk header should contain @@, got: ${hunkHeaderText}`);
  }

  const expandBtns = ft.locator('.nop-diff-hunk-expand-btn');
  const collapseBtns = ft.locator('.nop-diff-hunk-collapse-btn');
  const hasExpand = await expandBtns.count();
  const hasCollapse = await collapseBtns.count();

  if (hasCollapse > 0) {
    await collapseBtns.first().click();
    await pollUntil(
      async () =>
        (await ft.evaluate(
          `Array.from(document.querySelectorAll('[data-slot="diff-hunk-header"]')).some((h) => h.getAttribute('data-expanded') === 'false')`,
        )) === true,
      5_000,
      'collapse click should flip a hunk header to data-expanded=false',
    );
  } else if (hasExpand > 0) {
    await expandBtns.first().click();
    await pollUntil(
      async () =>
        (await ft.evaluate(
          `Array.from(document.querySelectorAll('[data-slot="diff-hunk-header"]')).some((h) => h.getAttribute('data-expanded') === 'true')`,
        )) === true,
      5_000,
      'expand click should flip a hunk header to data-expanded=true',
    );
  }
  await expectNoPageErrors(ft, 'diff-demo:hunk-structure');

  // -----------------------------------------------------------------------
  // Case 4: cross-file mode renders file list and diff content
  // -----------------------------------------------------------------------
  await gotoDiffView(ft, '/#/diff-view');
  const modeSelect = ft.locator(MODE_SELECT).first();
  await modeSelect.selectOption('cross-file');
  await pollUntil(
    async () => (await ft.evaluate(
      `(() => { const s = document.querySelectorAll('select')[0]; return s ? s.value : null; })()`,
    )) === 'cross-file',
    5_000,
    'mode select should engage cross-file',
  );

  await ft.expectWeb(ft.locator('[data-slot="diff-file-list"]')).toBeVisible({ timeoutMs: 10_000 });

  const fileItemCount = await ft.locator('[data-slot="diff-file-list"] [role="button"]').count();
  if (fileItemCount !== 5) {
    throw new Error(`cross-file list should show 5 file items, got ${fileItemCount}`);
  }

  const hasDiffLines = await ft.evaluate(
    `document.querySelectorAll('[data-diff-type="add"]').length > 0`,
  );
  if (hasDiffLines !== true) {
    throw new Error('cross-file mode should render add diff lines');
  }
  await expectNoPageErrors(ft, 'diff-demo:cross-file-list');

  // -----------------------------------------------------------------------
  // Case 5: cross-file navigation renders and file switching works
  // -----------------------------------------------------------------------
  await gotoDiffView(ft, '/#/diff-view');
  await ft.locator(MODE_SELECT).first().selectOption('cross-file');
  await ft.expectWeb(ft.locator('[data-slot="diff-file-list"]')).toBeVisible({ timeoutMs: 10_000 });

  const fileItems = ft.locator('[data-slot="diff-file-list"] [role="button"]');
  await ft.expectWeb(fileItems.first()).toBeVisible({ timeoutMs: 10_000 });

  const readFileName = async (): Promise<string | null> => {
    const v = await ft.evaluate(
      `(() => { const el = document.querySelector('.nop-diff-file-name'); return el ? el.textContent : null; })()`,
    );
    return (v as string | null) ?? null;
  };

  const initialFileName = await readFileName();
  if (!initialFileName) {
    throw new Error('initial cross-file diff should carry a file name');
  }

  await fileItems.nth(1).click();
  // Strength upgrade: poll the file swap instead of a blind 300ms sleep.
  await pollUntil(
    async () => (await readFileName()) !== initialFileName,
    5_000,
    'clicking file #2 should switch the displayed file name',
  );
  await expectNoPageErrors(ft, 'diff-demo:cross-file-navigation');

  return { cases: 5 };
}
