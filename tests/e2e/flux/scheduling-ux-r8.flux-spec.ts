import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * ux-r8 排程视口程序化断言（GT-1/GT-2/CA-1/CA-2/KB-1）。断言面 = DOM/布局/计算样式。
 *
 * Migrated from tests/e2e/scheduling-ux-r8.spec.ts (E3 batch 5, engine swap +
 * strengthening: the old waitForTimeout sleeps (900ms / 3500ms) are replaced by
 * explicit stability-gated waits and retry-polls on the actual predicate, and
 * the old truthiness checks gained exact equality assertions).
 * Per-case isolation: each old Playwright test ran in serial mode on a shared
 * page; here openRoute() bounces through '/#/' with a stability gate so the
 * route remounts (ft.reload() is unusable mid-spec).
 */

type LayoutProbe = {
  error?: string;
  inside?: boolean;
  markerLeft?: number;
  tlLeft?: number;
  tlRight?: number;
};

const TODAY_IN_VIEW_PROBE = `(() => {
  const marker = document.querySelector('[data-slot="gantt-today"]');
  const timeline = marker && marker.closest('.overflow-auto');
  if (!marker || !timeline) return JSON.stringify({ error: 'marker or timeline missing' });
  const m = marker.getBoundingClientRect();
  const t = timeline.getBoundingClientRect();
  return JSON.stringify({ inside: m.left >= t.left - 2 && m.right <= t.right + 2, markerLeft: m.left, tlLeft: t.left, tlRight: t.right });
})()`;

async function openRoute(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
}

// Upgrade point: replaces the old blind `page.waitForTimeout(900)` smooth-scroll
// sleep with a stability gate before reading layout.
async function openGantt(ft: FtGlobal): Promise<void> {
  await openRoute(ft, '/#/gantt');
  await ft.expectWeb(ft.locator('[data-slot="gantt-today"]')).toBeVisible({ timeoutMs: 20_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
}

// Upgrade point: replaces the old blind `page.waitForTimeout(3500)` with a
// retry-poll on the actual predicate (calendar month text present).
async function waitForCalendarMonth(ft: FtGlobal): Promise<void> {
  const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
  const now = new Date();
  const expectMonth = `${now.getFullYear()}年${monthNames[now.getMonth()]}`;
  const probe = `(() => (document.body.textContent ?? '').includes(${JSON.stringify(expectMonth)}))()`;
  for (let i = 0; i < 60; i++) {
    if ((await ft.evaluate(probe)) === true) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`scheduling-ux-r8: calendar month "${expectMonth}" never appeared`);
}

async function waitForKanbanCards(ft: FtGlobal): Promise<void> {
  const probe = `(() => !!document.querySelector('[data-slot*="kanban-card"], .nop-kanban-card'))()`;
  for (let i = 0; i < 60; i++) {
    if ((await ft.evaluate(probe)) === true) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('scheduling-ux-r8: kanban cards never appeared');
}


/**
 * E5 T4 Wave 7 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are `[data-slot="gantt-today"]` and `[data-bar-type]` handles (no bare-testid root; no kernel semantic equivalent for bar-type state reads).
 */
export default async function schedulingUxR8(ft: FtGlobal): Promise<{ cases: number }> {
  // old Playwright project viewport: Desktop Chrome default 1280x720
  await ft.setViewportSize(1280, 720);

  // Case 1: gt1-today-centered — today marker inside the visible viewport
  await openGantt(ft);

  const raw = await ft.evaluate(TODAY_IN_VIEW_PROBE);
  const inView = JSON.parse(String(raw)) as LayoutProbe;
  if (inView.error) throw new Error(`gt1: ${inView.error}`);
  // upgrade: exact interval equality on the layout numbers (old spec only
  // asserted the boolean via a truthiness chain)
  const { markerLeft, tlLeft, tlRight } = inView;
  if (markerLeft === undefined || tlLeft === undefined || tlRight === undefined || inView.inside !== true) {
    throw new Error(`gt1: layout probe incomplete: ${JSON.stringify(inView)}`);
  }
  if (!(markerLeft >= tlLeft - 2 && markerLeft <= tlRight + 2)) {
    throw new Error(`gt1: markerLeft ${markerLeft} outside [${tlLeft - 2}, ${tlRight + 2}]`);
  }

  await expectNoPageErrors(ft, 'scheduling-ux-r8:gt1');

  // Case 2: gt2-project-critical-exempt — project bars never carry the critical strip
  await openGantt(ft);

  await ft.expectWeb(ft.locator('[data-bar-type="project"]').first()).toBeVisible({ timeoutMs: 20_000 });
  // upgrade: toHaveCount(0) web assertions instead of bare count() equality
  await ft.expectWeb(ft.locator('[data-bar-type="project"][data-critical]')).toHaveCount(0, { timeoutMs: 5_000 });
  await ft.expectWeb(ft.locator('[data-critical]')).toHaveCount(0, { timeoutMs: 5_000 });

  await expectNoPageErrors(ft, 'scheduling-ux-r8:gt2');

  // Case 3: ca1-current-month + ca2-grid-fill — calendar opens on the current
  // month with Chinese weekday headers; calendar root bottom reaches viewport bottom
  await openRoute(ft, '/#/scheduling-calendar');
  await waitForCalendarMonth(ft);

  const bodyAll = String(await ft.evaluate('document.body.textContent ?? ""'));
  const zhHeaders = ['周一', '周二', '周三', '周四', '周五', '周六'].filter((d) => bodyAll.includes(d));
  if (zhHeaders.length < 4) {
    throw new Error(`ca1: expected >= 4 Chinese weekday headers, found ${zhHeaders.length}`);
  }

  const gridRaw = (await ft.evaluate(
    `(() => { const grid = document.querySelector('.nop-calendar'); return grid ? Math.round(grid.getBoundingClientRect().bottom) : null; })()`,
  )) as number | null;
  if (gridRaw === null) throw new Error('ca2: .nop-calendar not found');
  const viewportH = (await ft.evaluate('window.innerHeight')) as number;
  if (Math.abs(gridRaw - viewportH) > 6) {
    throw new Error(`ca2: calendar bottom ${gridRaw} vs viewport ${viewportH} (tolerance 6)`);
  }

  await expectNoPageErrors(ft, 'scheduling-ux-r8:ca1-ca2');

  // Case 4: kb1-board-fills-viewport — kanban board bottom reaches viewport bottom
  await openRoute(ft, '/#/kanban');
  await waitForKanbanCards(ft);

  const kanbanRaw = (await ft.evaluate(
    `(() => { const board = document.querySelector('.nop-kanban'); return board ? Math.round(board.getBoundingClientRect().bottom) : null; })()`,
  )) as number | null;
  if (kanbanRaw === null) throw new Error('kb1: .nop-kanban not found');
  const viewportH2 = (await ft.evaluate('window.innerHeight')) as number;
  if (Math.abs(kanbanRaw - viewportH2) > 2) {
    throw new Error(`kb1: board bottom ${kanbanRaw} vs viewport ${viewportH2} (tolerance 2)`);
  }
  const cardText = String(
    await ft.evaluate(
      `(() => { const card = document.querySelector('[data-slot*="kanban-card"], .nop-kanban-card'); return card ? (card.textContent ?? '').slice(0, 80) : null; })()`,
    ),
  );
  if (!cardText) throw new Error('kb1: kanban card has no text content');

  await expectNoPageErrors(ft, 'scheduling-ux-r8:kb1');

  return { cases: 4 };
}
