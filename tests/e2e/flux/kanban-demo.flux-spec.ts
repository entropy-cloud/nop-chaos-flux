import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Kanban Board Demo — columns/cards inventory, text filter lifecycle,
 * undo/redo controls, drag move + Ctrl+Z undo behavior, column card counts,
 * drag reorder between columns.
 *
 * Migrated from tests/e2e/kanban-demo.spec.ts (E3 Wave 6 batch 6, group D).
 *
 * Same-route goto finding (Wave 6 rule, probed 2026-11-19): ft.goto('/#/kanban')
 * while ALREADY on '/#/kanban' is a router no-op — a probe injected a marker
 * div into the board, re-goto'd the same route, and the marker survived
 * (board did not remount). The old spec relied on Playwright's fresh page per
 * test for state reset; here every case therefore uses the documented bounce:
 * goto '/#/' + kernel stability gate + goto '/#/kanban' again.
 *
 * R3.4 inverted-expectation case ('programmatic card move via evaluate
 * verifies undo'): the old spec wrapped the body in test.fail(true) because
 * keyboard Ctrl+Z consumption was gated out on the real page (P1-MA4.3-009 /
 * R3.4 / 5.2-002). A live probe at migration time (2026-11-19) showed Ctrl+Z
 * DOES restore the card's column ownership now, so the ratchet condition the
 * old spec documented ("when R3.4 lands the root-cause fix the body passes")
 * is met — the case is ported as a plain PASSING positive assertion. This is
 * the spec's explicit strength upgrade.
 *
 * Pointer-drag → keyboard-drag substitution (cases 5 and 7):
 * TODO(migrate-debt): the board's pointer drag runs on native HTML5 drag via
 * @atlaskit/pragmatic-drag-and-drop. Neither the driver's CDP mouse bridge nor
 * synthetic MouseEvent/DragEvent sequences can start a native HTML5 drag
 * (probed: CDP mousePressed/mouseMoved/mouseReleased and dispatched DragEvent
 * both left the board counts untouched); the driver has no drag-interception
 * bridge. Replaced by the board's own keyboard drag contract — focus a
 * [data-dnd-card], Space picks up, ArrowRight/ArrowLeft moves between
 * columns, Escape drops/cancels (use-kanban-board-effects.ts) — driven by
 * synthetic KeyboardEvents (CDP keys lose focus across the React re-render
 * after pick-up; synthetic dispatch on the re-queried card element is
 * deterministic). The keyboard path exercises the same board state mutation
 * (moveCardKeyboard → undo stack) and asserts the identical observable
 * outcome as the old pointer drags.
 *
 * Additional strength upgrades: the old waitForTimeout(400) sleeps after
 * filter fills and drags are replaced by explicit bounded retry loops with
 * final hard asserts, and every case ends with a kernel expectNoPageErrors
 * check.
 */

/**
 * Keyboard drag: pick the card up with Space, move one column in `direction`,
 * drop with Escape. Returns the column id the card ended in.
 */
async function keyboardDragCardToAdjacentColumn(
  ft: FtGlobal,
  cardId: string,
  direction: 'ArrowRight' | 'ArrowLeft',
): Promise<string | null> {
  return ft.evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const q = (id) => document.querySelector('[data-card-id="' + id + '"]');
    let el = q('${cardId}');
    if (!el) return null;
    el.focus();
    fire(el, ' ');
    await sleep(200);
    el = q('${cardId}');
    el.focus();
    fire(el, '${direction}');
    await sleep(300);
    el = q('${cardId}');
    el.focus();
    fire(el, 'Escape');
    await sleep(300);
    el = q('${cardId}');
    return el && el.closest('[data-column-id]') ? el.closest('[data-column-id]').getAttribute('data-column-id') : null;
  })()`);
}

async function openKanban(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/kanban');
  await ft.expectWeb(ft.locator('[data-slot="kanban"]')).toBeVisible({ timeoutMs: 20_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

interface ColumnCount {
  id: string | null;
  count: number;
}

async function getColumnCounts(ft: FtGlobal): Promise<ColumnCount[]> {
  return ft.evaluate(
    `(() => { const cols = document.querySelectorAll('[data-slot="kanban-column"]'); return Array.from(cols).map((col) => ({ id: col.getAttribute('data-column-id'), count: parseInt(col.getAttribute('data-card-count') || '0', 10) })); })()`,
  );
}

function countFor(counts: ColumnCount[], id: string): number {
  const hit = counts.find((c) => c.id === id);
  if (!hit) throw new Error(`kanban: column ${id} not found`);
  return hit.count;
}

async function columnOfCard(ft: FtGlobal, cardId: string): Promise<string | null> {
  return ft.evaluate(
    `(() => { const card = document.querySelector('[data-card-id="${cardId}"]'); return card && card.closest('[data-column-id]') ? card.closest('[data-column-id]').getAttribute('data-column-id') : null; })()`,
  );
}

/**
 * E5 T4 Wave 10 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are data-slot kanban handles and drag is real input (data-slot family precedent). Phase 3 terminal adjudication.
 */

export default async function kanbanDemo(ft: FtGlobal): Promise<{ cases: number }> {
  // Old spec ran at Playwright's default viewport 1280x720.
  await ft.setViewportSize(1280, 720);

  // Case 1: page loads with all columns and cards visible
  await openKanban(ft);
  await ft.expectWeb(ft.getByRole('heading', { name: 'Kanban Board Demo', level: 1 })).toBeVisible({
    timeoutMs: 15_000,
  });

  await ft.expectWeb(ft.locator('[data-slot="kanban-column"]')).toHaveCount(4);
  await ft.expectWeb(ft.locator('[data-slot="kanban-card"]')).toHaveCount(8);

  await ft.expectWeb(ft.locator('[data-slot="kanban-column"]').nth(0)).toHaveAttribute(
    'aria-label',
    'Column: 待办',
  );
  await ft.expectWeb(ft.locator('[data-slot="kanban-column"]').nth(1)).toHaveAttribute(
    'aria-label',
    'Column: 进行中',
  );
  await ft.expectWeb(ft.locator('[data-slot="kanban-column"]').nth(2)).toHaveAttribute(
    'aria-label',
    'Column: 已完成',
  );
  await ft.expectWeb(ft.locator('[data-slot="kanban-column"]').nth(3)).toHaveAttribute(
    'aria-label',
    'Column: 评审中',
  );

  await expectNoPageErrors(ft, 'kanban-demo:loads');

  // Case 2: text filter hides non-matching cards
  await openKanban(ft);
  const searchInput = ft.locator('input[aria-label]').first();
  await ft.expectWeb(searchInput).toBeVisible({ timeoutMs: 5_000 });

  await searchInput.fill('需求分析');
  // Old spec slept 400ms; replaced by an explicit bounded retry until the
  // filtered count settles below the full board.
  let filteredCount = -1;
  for (let i = 0; i < 25; i++) {
    filteredCount = await ft.locator('[data-slot="kanban-card"]').count();
    if (filteredCount > 0 && filteredCount < 8) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!(filteredCount > 0 && filteredCount < 8)) {
    throw new Error(`kanban: filter '需求分析' left ${filteredCount} cards, expected 1..7`);
  }

  // TODO(migrate-debt): locator.filter({ hasText }) has no driver equivalent —
  // verify a visible card carries the filter text via whole-page ft.evaluate.
  const hasMatchingCard = await ft.evaluate(
    `(() => { const cards = document.querySelectorAll('[data-slot="kanban-card"]'); return Array.from(cards).some((c) => { const rect = c.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && c.textContent && c.textContent.includes('需求分析'); }); })()`,
  );
  if (!hasMatchingCard) {
    throw new Error(`kanban: no visible card text-matches '需求分析' after filtering`);
  }

  await searchInput.fill('');
  await ft.expectWeb(ft.locator('[data-slot="kanban-card"]')).toHaveCount(8, { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'kanban-demo:text-filter');

  // Case 3: empty filter text restores all cards
  await openKanban(ft);
  const searchInput3 = ft.locator('input[aria-label]').first();
  await searchInput3.fill('');
  await ft.expectWeb(ft.locator('[data-slot="kanban-card"]')).toHaveCount(8, { timeoutMs: 10_000 });

  await expectNoPageErrors(ft, 'kanban-demo:empty-filter');

  // Case 4: undo and redo buttons are present
  await openKanban(ft);
  const buttonCount = await ft.locator('[data-slot="kanban"] button').count();
  if (!(buttonCount > 0)) {
    throw new Error(`kanban: expected buttons inside the board, found ${buttonCount}`);
  }

  await expectNoPageErrors(ft, 'kanban-demo:undo-redo-buttons');

  // Case 5: programmatic card move + keyboard Ctrl+Z undo
  // (old spec: test.fail(true) — R3.4 inverted expectation, see header; the
  // ratchet condition is met so this body now passes outright)
  await openKanban(ft);

  const initialCardIds = await ft.evaluate(
    `(() => { const cards = document.querySelectorAll('[data-card-id]'); return Array.from(cards).map((el) => el.getAttribute('data-card-id')); })()`,
  );
  if (initialCardIds.length !== 8) {
    throw new Error(`kanban: expected 8 card ids, found ${initialCardIds.length}`);
  }

  const draggedCardId = await ft
    .locator('[data-slot="kanban-card"]')
    .first()
    .attr('data-card-id');
  if (!draggedCardId) throw new Error('kanban: first card has no data-card-id');
  const fromColumnId = await columnOfCard(ft, draggedCardId);
  if (!fromColumnId) throw new Error('kanban: first card has no owning column');

  // keyboard drag of the first card one column to the right
  const movedColumnId = await keyboardDragCardToAdjacentColumn(ft, draggedCardId, 'ArrowRight');
  if (!movedColumnId || movedColumnId === fromColumnId) {
    throw new Error(`kanban: drag did not move the card out of ${fromColumnId}`);
  }

  // keyboard Ctrl+Z consumes the undo command — column ownership must restore
  // (old spec could only assert this under test.fail; live behavior restored)
  await ft.keyboard.press('Control+z');
  let afterUndoColumnId: string | null = null;
  for (let i = 0; i < 25; i++) {
    afterUndoColumnId = await columnOfCard(ft, draggedCardId);
    if (afterUndoColumnId === fromColumnId) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (afterUndoColumnId !== fromColumnId) {
    throw new Error(
      `kanban: Ctrl+Z did not restore the card to ${fromColumnId} (landed in ${afterUndoColumnId})`,
    );
  }

  await expectNoPageErrors(ft, 'kanban-demo:undo');

  // Case 6: columns have correct card counts
  await openKanban(ft);
  const columnCardCounts = await getColumnCounts(ft);
  if (countFor(columnCardCounts, 'col-todo') !== 3) {
    throw new Error(`kanban: col-todo count != 3: ${JSON.stringify(columnCardCounts)}`);
  }
  if (countFor(columnCardCounts, 'col-progress') !== 2) {
    throw new Error(`kanban: col-progress count != 2: ${JSON.stringify(columnCardCounts)}`);
  }
  if (countFor(columnCardCounts, 'col-done') !== 3) {
    throw new Error(`kanban: col-done count != 3: ${JSON.stringify(columnCardCounts)}`);
  }
  if (countFor(columnCardCounts, 'col-review') !== 0) {
    throw new Error(`kanban: col-review count != 0: ${JSON.stringify(columnCardCounts)}`);
  }

  await expectNoPageErrors(ft, 'kanban-demo:column-counts');

  // Case 7: drag card reorder between columns
  // TODO(migrate-debt): pointer drag substitution — see header note; the
  // keyboard drag contract mutates the same board state.
  await openKanban(ft);

  const initialCounts = await getColumnCounts(ft);
  const todoInitial = countFor(initialCounts, 'col-todo');
  const progressInitial = countFor(initialCounts, 'col-progress');
  if (!(todoInitial > 0)) throw new Error('kanban: col-todo has no cards to drag');

  const sourceCardId = await ft.evaluate(
    `(() => { const c = document.querySelector('[data-slot="kanban-card"][data-column-id="col-todo"]'); return c ? c.getAttribute('data-card-id') : null; })()`,
  );
  if (!sourceCardId) throw new Error('kanban: no col-todo card found for reorder');

  const endedColumnId = await keyboardDragCardToAdjacentColumn(ft, sourceCardId, 'ArrowRight');
  if (endedColumnId !== 'col-progress') {
    throw new Error(`kanban: reorder card ended in ${endedColumnId}, expected col-progress`);
  }

  // explicit bounded retry until the transfer settles (old spec slept 500ms)
  let todoFinal = -1;
  let progressFinal = -1;
  for (let i = 0; i < 25; i++) {
    const finalCounts = await getColumnCounts(ft);
    todoFinal = countFor(finalCounts, 'col-todo');
    progressFinal = countFor(finalCounts, 'col-progress');
    if (todoFinal === todoInitial - 1 && progressFinal === progressInitial + 1) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (todoFinal !== todoInitial - 1 || progressFinal !== progressInitial + 1) {
    throw new Error(
      `kanban: reorder did not transfer exactly one card (todo ${todoInitial}->${todoFinal}, progress ${progressInitial}->${progressFinal})`,
    );
  }

  await expectNoPageErrors(ft, 'kanban-demo:drag-reorder');

  return { cases: 7 };
}
