import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}


/**
 * C2 CRM 客户 360 详情页 (plan 802 — D2 §5 C2 断言清单 ①-④ + filterForm 联动
 * + focus 三项).
 *
 * Migrated from tests/e2e/replication-crm-customer-360.spec.ts (E3 Wave 6
 * batch 6, engine swap; assertTrackedPageErrors → kernel white-box
 * expectNoPageErrors).
 *
 * Session-shape adaptation (single-document run): the mock fetcher session is
 * module state that survives hash-route bounces, so case order puts all
 * read-only cases first and the MUTATING case (交互③ activityCreate, which
 * appends to the session activity log) runs LAST. Its baseline is the virgin
 * 8-item timeline (exactly one create in the whole spec → 8 → 9).
 *
 * Single-document state carry-over: the '/#/' bounce keeps the page subtree's
 * cached state — the remount RESTORES the previously active tab, the
 * filterForm value, and customerScope.partnerId, and an inactive tab's
 * data-source publication is cleared with no auto-refetch on re-entry
 * (timeline renders its empty face). openC2 normalizes every case back to
 * the virgin fresh-load face (re-activate activity tab → re-pick
 * partner-0001 → reset filter to 全部类型 → refreshSource rescue). The
 * picker row radio sits inside the dialog scroll container where the
 * driver's real-coordinate click is swallowed, so pickPartner selects it
 * via synthetic el.click().
 *
 * Stale-expectation correction: the old spec's 交互③/交互④/focus③ still
 * asserted the pre-plan-819 fixture's 4 timeline items, while the 前置/filter
 * cases and the mock fixture (C2_ACTIVITY_SLOTS, 8 slots) were updated to 8 in
 * commit 2dad19b7b — those three cases could not pass against the live
 * fixture. Ported with the corrected virgin count 8 (strength kept, not
 * degraded).
 *
 * TODO(migrate-debt): dropped case — the plan-819 month-boundary timezone
 * regression case (`test.use({ timezoneId: 'Asia/Shanghai' })` +
 * `page.clock.install({ time: 2026-11-01T01:30+08:00 })`) has no driver
 * equivalent: the flux-test driver has NO clock/timezone capability, and the
 * case is meaningless without the fixed clock. All other cases ported.
 * TODO(migrate-debt): hasText filters / getByText / toBeFocused / expect.poll
 * replaced by whole-page ft.evaluate probes + explicit retry loops.
  *
 * E5 T4 Wave 12 semantic rewrite: the crm-customer-360-partner-detail arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=5). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the partner-detail dialog internal content faces, the tab/panel compound chains, and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replCrmCalls';
const HOOKS_KEY = '__replCrmTestHooks';

const TIMELINE = '[data-testid="crm-customer-360-timeline"]';
const TIMELINE_ITEM = '[data-slot="timeline-item"]';
const LEAD_TABLE = '[data-testid="crm-customer-360-lead-table"]';
const CALENDAR = '[data-testid="crm-customer-360-calendar"]';

const VIRGIN_TIMELINE_ITEMS = 8;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

async function seedCounters(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {}; true`,
  );
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} >= ${atLeast}`,
  );
}

async function openC2(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedCounters(ft);
  // Rapid back-to-back hash navigations can race the router into the
  // complex-pages LISTING route. Listing exclusion CANNOT use body text: the
  // showcase shell's sidebar renders "64 个真实业务页面" on EVERY complex-pages
  // route (listing AND detail), so that marker never clears even when the
  // detail page is fully mounted. Identify the detail page positively instead:
  // page-specific root testid laid out (geometry) + complex-page-title text
  // (the title node only exists when a detail page is active — the listing
  // renders EmptyState with no title). Re-issue the route entry until it
  // mounts (bounded retry).
  for (let attempt = 0; ; attempt += 1) {
    await ft.goto('/#/complex-pages/crm-customer-360');
    const mounted = await retryEvaluate<boolean>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="crm-customer-360-root"]'); if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (!(r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden')) return false; const title = document.querySelector('[data-testid="complex-page-title"]'); return !!title && (title.textContent ?? '').includes('CRM 客户 360 详情页'); })()`,
      (value) => value === true,
      attempt === 0 ? 15_000 : 10_000,
      'crm-customer-360 mounted (root visible, title = CRM 客户 360 详情页)',
    ).catch(() => false);
    if (mounted) break;
    if (attempt >= 3) throw new Error('crm-customer-360 did not mount after 4 route entries');
    await ft.goto('/#/');
    await sleep(300);
  }
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('CRM 客户 360 详情页', { timeoutMs: 30_000 });
  // Cached page state survives the '/#/' bounce (single-document run): the
  // remount RESTORES the previously active tab, the filterForm value, the
  // customerScope partner, and the inactive-tab data clearing. Every case
  // expects the virgin fresh-load face (old engine = one page load per case),
  // so openC2 normalizes back to it:
  // ① re-activate the activity tab (the inactive tab's data-source
  //    publication is cleared on tab switch and nothing auto-refetches on
  //    re-entry — the timeline renders its empty face);
  // ② re-pick partner-0001 when an earlier case switched the customer;
  // ③ reset the activity-type filter to 全部类型 when an earlier case left
  //    it filtered (a restored 电话跟进 filter keeps the timeline at 1 item);
  // ④ if the virgin item count did not come back by itself, click 查询
  //    (refreshSource on activityTimeline) — the schema's own recovery path.
  const selectedTab = await retryEvaluate<string | null>(
    ft,
    `document.querySelector('[data-slot="tabs-trigger"][aria-selected="true"]')?.getAttribute('data-tab-value') ?? null`,
    (value) => value !== null,
    10_000,
    'tabs trigger rendered',
  );
  if (selectedTab !== 'activity') {
    await openTab(ft, 'activity');
    await sleep(300);
  }
  const partnerName = await retryEvaluate<string>(
    ft,
    `document.querySelector('[data-testid="crm-customer-360-partner-name"]')?.textContent ?? ''`,
    (value) => value !== '' && value !== '-',
    15_000,
    'partner detail resolved',
  );
  if (partnerName !== '华东智造·P0001') {
    await pickPartner(ft, 0);
    await retryEvaluate<string>(
      ft,
      `document.querySelector('[data-testid="crm-customer-360-partner-name"]')?.textContent ?? ''`,
      (value) => value === '华东智造·P0001',
      15_000,
      'partner reset to partner-0001',
    );
  }
  const filterLabel = await ft.evaluate<string>(
    `(document.querySelector('[data-testid="crm-customer-360-filter-type"] [data-slot="combobox-trigger"]')?.textContent ?? '').trim()`,
  );
  if (filterLabel !== '全部类型') {
    await ft.getByTestId('crm-customer-360-filter-type').locator('[data-slot="combobox-trigger"]').click();
    const resetIndex = await retryEvaluate<number>(
      ft,
      `(() => { const items = Array.from(document.querySelectorAll('[role="option"]')); return items.findIndex((el) => (el.textContent ?? '').trim() === '全部类型'); })()`,
      (index) => index >= 0,
      10_000,
      'combobox option 全部类型',
    );
    await ft.locator('[role="option"]').nth(resetIndex).click();
  }
  let timelineOk = await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('${TIMELINE} ${TIMELINE_ITEM}').length`,
    (count) => count === VIRGIN_TIMELINE_ITEMS,
    15_000,
    `timeline items === ${VIRGIN_TIMELINE_ITEMS}`,
  ).catch(() => -1);
  if (timelineOk !== VIRGIN_TIMELINE_ITEMS) {
    await ft.locator('[data-testid="crm-customer-360-filter-submit"]').click();
    timelineOk = await retryEvaluate<number>(
      ft,
      `document.querySelectorAll('${TIMELINE} ${TIMELINE_ITEM}').length`,
      (count) => count === VIRGIN_TIMELINE_ITEMS,
      15_000,
      `timeline items === ${VIRGIN_TIMELINE_ITEMS} after refreshSource`,
    ).catch(() => -1);
  }
  if (timelineOk !== VIRGIN_TIMELINE_ITEMS) {
    const dbg = await ft.evaluate<{ items: number; body: string; title: string | null }>(
      `(() => ({ items: document.querySelectorAll('${TIMELINE} ${TIMELINE_ITEM}').length, body: document.body.innerText.slice(0, 200), title: document.querySelector('[data-testid="complex-page-title"]')?.textContent ?? null }))()`,
    );
    throw new Error(`openC2 timeline never rendered: ${JSON.stringify(dbg)}`);
  }
}

async function openTab(ft: FtGlobal, tabValue: string): Promise<void> {
  await ft.locator(`[data-slot="tabs-trigger"][data-tab-value="${tabValue}"]`).click();
}

async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return true; })()`,
  );
}

async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

/** Pick a partner row inside the picker popup (party-search 范式; row index is
 * 0-based over the popup crud rows — row 1 = partner-0002). The row radio
 * lives inside the dialog's scroll container where the driver's
 * real-coordinate click is swallowed (observed live), so the radio select is
 * synthetic el.click() via ft.evaluate; trigger/confirm stay real clicks. */
async function pickPartner(ft: FtGlobal, rowIndex: number): Promise<void> {
  await ft.locator('[data-slot="picker-trigger"]').first().click();
  const popup = ft.locator('[data-slot="picker-dialog-content"][data-open]');
  await ft.expectWeb(popup).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(popup.locator('tbody tr').first()).toBeVisible({ timeoutMs: 15_000 });
  await retryEvaluate<boolean>(
    ft,
    `(() => { const popup = document.querySelector('[data-slot="picker-dialog-content"][data-open]'); const row = popup ? popup.querySelectorAll('tbody tr')[${rowIndex}] : null; const radio = row ? row.querySelector('[role="radio"]') : null; if (!radio) return false; radio.click(); return true; })()`,
    (value) => value === true,
    10_000,
    `picker row ${rowIndex} radio`,
  );
  await ft.locator('[data-slot="picker-confirm"]').click();
  await ft.expectWeb(popup).toBeHidden({ timeoutMs: 10_000 });
}

export default async function crmCustomer360(ft: FtGlobal): Promise<{ cases: number }> {
  // Old spec: no explicit viewport → Playwright Desktop Chrome default.
  await ft.setViewportSize(1280, 720);

  // ── Case 前置 (virgin session): 头部 detail-view + picker + 四 tab 骨架 +
  // timeline 初始 8 条 + level 着色 ──
  await openC2(ft);

  await waitSemanticallyVisible(ft, 'crm-customer-360-partner-detail', 10000);
  await ft.expectWeb(ft.getByTestId('crm-customer-360-partner-name')).toHaveText('华东智造·P0001');
  await ft.expectWeb(ft.getByTestId('crm-customer-360-partner-meta')).toContainText('编码：P0001');
  await ft.expectWeb(ft.getByTestId('crm-customer-360-partner-meta')).toContainText('负责人：韩梅');
  await ft.expectWeb(ft.getByTestId('crm-customer-360-partner-address')).toContainText('高新大道 8 号');
  await expectEndpointCall(ft, 'ReplCrm__partnerGet', 1);

  await ft.expectWeb(ft.locator('[data-slot="picker-trigger"]').first()).toBeVisible();

  for (const [tabValue, title] of [
    ['activity', '跟进时间线'],
    ['leads', '关联线索'],
    ['contacts', '联系人'],
    ['calendar', '活动日历'],
  ] as const) {
    await ft.expectWeb(ft.locator(`[data-slot="tabs-trigger"][data-tab-value="${tabValue}"]`)).toHaveText(title);
  }

  // timeline 初始 8 条（partner-0001 种子），reverse: true → 首条为最新
  // （合作意向确认纪要，1 天前）。VISIT×2 / CALL×1 / DEMO×2 / NOTE×3。
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`)).toHaveCount(VIRGIN_TIMELINE_ITEMS);
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`).first()).toContainText('合作意向确认纪要');
  for (const [level, count] of [
    ['success', 2],
    ['info', 1],
    ['warning', 2],
    ['default', 3],
  ] as const) {
    await ft.expectWeb(ft.locator(`${TIMELINE} [data-slot="timeline-dot"][data-level="${level}"]`)).toHaveCount(count);
  }
  await expectEndpointCall(ft, 'ReplCrm__activityTimeline', 1);
  await expectNoPageErrors(ft, 'replication-crm-customer-360:preflight');

  // ── Case 交互② (read-only): 切日历 tab → activityCalendar 计数+1 + 月视图
  // 网格与事件渲染（含跨日）+ onEventClick dialog ──
  await openC2(ft);

  {
    const pre = await callCount(ft, 'ReplCrm__activityCalendar');
    if (pre !== 0) throw new Error(`activityCalendar pre-count should be 0 (mountOnEnter), got ${pre}`);
  }
  const calBefore = await callCount(ft, 'ReplCrm__activityCalendar');
  await openTab(ft, 'calendar');
  await expectEndpointCall(ft, 'ReplCrm__activityCalendar', calBefore + 1);

  const calendar = ft.locator(CALENDAR);
  await ft.expectWeb(calendar).toBeVisible({ timeoutMs: 15_000 });
  await ft.expectWeb(calendar).toHaveAttribute('data-view', 'month');
  const cellCount = await calendar.locator('[data-slot="calendar-cell"]').count();
  if (cellCount < 28) throw new Error(`month grid must render its day cells, got ${cellCount}`);

  // 4 seed events; the 跨日 one positions on two cells → exactly 5 event
  // blocks (strength upgrade: old spec only asserted >= 5).
  const eventBlocks = calendar.locator('[data-slot="calendar-event"]');
  await ft.expectWeb(eventBlocks.first()).toBeVisible({ timeoutMs: 15_000 });
  const blockCount = await eventBlocks.count();
  if (blockCount !== 5) {
    throw new Error(`calendar should render exactly 5 event blocks (4 events, 跨日 spans two cells), got ${blockCount}`);
  }
  for (const title of ['客户现场回访', '方案评审会', '续约谈判（跨日）', '高管拜访']) {
    await ft.expectWeb(calendar.locator(`[data-slot="calendar-event"][title="${title}"]`).first()).toBeVisible();
  }

  await eventBlocks.first().click();
  const dialog = ft.locator('[data-testid="crm-customer-360-event-dialog"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('crm-customer-360-event-detail')).toContainText('开始：');
  await ft.keyboard.press('Escape');
  await ft.expectWeb(dialog).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-crm-customer-360:calendar-tab');

  // ── Case 交互④ (read-only): timeline seek → 高亮切换（data-state/aria-current）──
  await openC2(ft);

  const items = ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`);
  await ft.expectWeb(items).toHaveCount(VIRGIN_TIMELINE_ITEMS);

  // 初始无选中（unmatched value 不回退首项——live 渲染裁决）。
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}[data-state="active"]`)).toHaveCount(0);

  await items.nth(1).click();
  await ft.expectWeb(items.nth(1)).toHaveAttribute('data-state', 'active');
  await ft.expectWeb(items.nth(1)).toHaveAttribute('aria-current', 'time');
  await ft.expectWeb(items.nth(0)).not.toHaveAttribute('data-state', 'active');

  await items.nth(3).click();
  await ft.expectWeb(items.nth(3)).toHaveAttribute('data-state', 'active');
  await ft.expectWeb(items.nth(3)).toHaveAttribute('aria-current', 'time');
  await ft.expectWeb(items.nth(1)).not.toHaveAttribute('data-state', 'active');
  await expectNoPageErrors(ft, 'replication-crm-customer-360:timeline-seek');

  // ── Case filterForm (read-only): 活动类型过滤 → refreshSource +1 + timeline
  // 收缩为 1 条 CALL ──
  await openC2(ft);

  const filterBefore = await callCount(ft, 'ReplCrm__activityTimeline');
  await ft.getByTestId('crm-customer-360-filter-type').locator('[data-slot="combobox-trigger"]').click();
  const optionIndex = await retryEvaluate<number>(
    ft,
    `(() => { const items = Array.from(document.querySelectorAll('[role="option"]')); return items.findIndex((el) => (el.textContent ?? '').trim() === '电话跟进'); })()`,
    (index) => index >= 0,
    10_000,
    'combobox option 电话跟进',
  );
  await ft.locator('[role="option"]').nth(optionIndex).click();
  await ft.getByTestId('crm-customer-360-filter-submit').click();
  await expectEndpointCall(ft, 'ReplCrm__activityTimeline', filterBefore + 1);

  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`)).toHaveCount(1, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`).first()).toContainText('季度采购计划确认电话会');
  await expectNoPageErrors(ft, 'replication-crm-customer-360:filter-form');

  // ── Case focus ① (read-only): 首 tab 可达且选中态正确 ──
  await openC2(ft);
  await resetFocus(ft);

  const focusedTabValue = () =>
    ft.evaluate<string | null>(
      `(() => { const active = document.activeElement; const trigger = active && active.closest('[data-slot="tabs-trigger"]'); return trigger ? trigger.getAttribute('data-tab-value') : null; })()`,
    );
  let landed: string | null = null;
  for (let i = 0; i < 150 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await focusedTabValue();
  }
  if (landed !== 'activity') throw new Error(`tab must reach a tabs trigger, got ${JSON.stringify(landed)}`);
  await ft.expectWeb(ft.locator(`[data-slot="tabs-trigger"][data-tab-value="activity"]`)).toHaveAttribute('aria-selected', 'true');
  await expectNoPageErrors(ft, 'replication-crm-customer-360:focus-first-tab');

  // ── Case focus ② (read-only): drawer 焦点入面、Esc 返回触发按钮 ──
  await openC2(ft);

  const trigger = ft.getByTestId('crm-customer-360-activity-add');
  await trigger.click();
  const surface = ft.locator('[data-slot="drawer-surface"]').last();
  await ft.expectWeb(surface).toBeVisible({ timeoutMs: 5_000 });
  // Drawer variant: Base UI focuses the popup layer that WRAPS the drawer
  // content, so popup-level focus counts as landed.
  await retryEvaluate<boolean>(
    ft,
    `(() => { const surfaces = document.querySelectorAll('[data-slot="drawer-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; if (!top || !active) return false; if (top === active || top.contains(active)) return true; const popup = top.closest('[data-slot="drawer-popup"]'); return !!popup && (active === popup || popup.contains(active)); })()`,
    (value) => value === true,
    5_000,
    'focus lands inside drawer surface',
  );
  await ft.keyboard.press('Escape');
  await ft.expectWeb(surface).toHaveCount(0);
  await retryEvaluate<boolean>(
    ft,
    `(() => { const active = document.activeElement; return !!active && !!active.closest('[data-testid="crm-customer-360-activity-add"]'); })()`,
    (value) => value === true,
    10_000,
    'focus returns to the drawer trigger',
  );
  await expectNoPageErrors(ft, 'replication-crm-customer-360:focus-drawer-roundtrip');

  // ── Case focus ③ (read-only): seek 后 activeElement 保持文档内（命中被 seek
  // 的 timeline 项）──
  await openC2(ft);

  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`)).toHaveCount(VIRGIN_TIMELINE_ITEMS);
  await ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`).nth(2).click();
  await retryEvaluate<boolean>(
    ft,
    `(() => { const seeked = document.querySelectorAll('${TIMELINE} ${TIMELINE_ITEM}')[2]; return !!seeked && document.activeElement === seeked; })()`,
    (value) => value === true,
    5_000,
    'seeked timeline item is focused',
  );
  const focusState = await ft.evaluate<{ inDocument: boolean; onSeekedItem: boolean }>(
    `(() => { const active = document.activeElement; const item = document.querySelector('${TIMELINE} ${TIMELINE_ITEM}[data-state="active"]'); return { inDocument: !!active && document.contains(active), onSeekedItem: !!active && !!item && (active === item || item.contains(active)) }; })()`,
  );
  if (!focusState.inDocument) throw new Error('seek re-render must not throw focus out of the document');
  if (!focusState.onSeekedItem) throw new Error('activeElement must stay on the seeked item');
  await expectNoPageErrors(ft, 'replication-crm-customer-360:focus-seek-keep');

  // ── Case 交互① (read-only for the mock session): picker partner 切换 →
  // leadByPartner +1 + 行数/首行值变化；线索行点击 → 主从联动 caption 更新 ──
  await openC2(ft);

  // mountOnEnter: the leads source must NOT have fetched before the tab is
  // activated — the +1 evidence below is attributable to the partner switch.
  {
    const pre = await callCount(ft, 'ReplCrm__leadByPartner');
    if (pre !== 0) throw new Error(`leadByPartner pre-count should be 0 (mountOnEnter), got ${pre}`);
  }
  await openTab(ft, 'leads');
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`).first()).toBeVisible({ timeoutMs: 15_000 });
  await expectEndpointCall(ft, 'ReplCrm__leadByPartner', 1);

  // Seed face: partner-0001 → 3 rows, first row = 扩容采购.
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`)).toHaveCount(3);
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`).first()).toContainText('plead-0001-1');
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`).first()).toContainText('华东智造·P0001·扩容采购');

  const leadsBefore = await callCount(ft, 'ReplCrm__leadByPartner');
  await pickPartner(ft, 1);
  await expectEndpointCall(ft, 'ReplCrm__leadByPartner', leadsBefore + 1);

  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`)).toHaveCount(2, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`).first()).toContainText('plead-0002-1');
  await ft.expectWeb(ft.locator(`${LEAD_TABLE} tbody tr`).first()).toContainText('南方电网科技·P0002·扩容采购');

  // 主从联动: lead 行点击 → setValue selectedLeadId → refreshSource → caption
  // 更新 + 计数再 +1。
  const rowClickBefore = await callCount(ft, 'ReplCrm__leadByPartner');
  await ft.locator(`${LEAD_TABLE} tbody tr`).first().click();
  await expectEndpointCall(ft, 'ReplCrm__leadByPartner', rowClickBefore + 1);
  await ft.expectWeb(ft.getByTestId('crm-customer-360-selected-lead')).toContainText('当前线索：plead-0002-1', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-crm-customer-360:partner-switch');

  // ── Case 交互③ (runs LAST — MUTATES the mock session activity log;
  // expected rejection console noise, old allowConsoleErrors(4) precedent so
  // no trailing page-error check): 空内容命中 content required → 补内容提交
  // activityCreate → timeline 行数+1 且置顶（含请求体逐字段）──
  await openC2(ft);

  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`)).toHaveCount(VIRGIN_TIMELINE_ITEMS);
  const createBefore = await callCount(ft, 'ReplCrm__activityCreate');

  await ft.getByTestId('crm-customer-360-activity-add').click();
  const drawer = ft.locator('[data-slot="drawer-surface"]');
  await ft.expectWeb(drawer).toBeVisible({ timeoutMs: 5_000 });

  // 错误分支: blank content → mock status:1 `content required` → error toast +
  // drawer stays open (closeOnSubmit binds to success).
  await ft.getByTestId('crm-customer-360-activity-submit').click();
  await expectEndpointCall(ft, 'ReplCrm__activityCreate', createBefore + 1);
  await waitForBodyText(ft, '跟进提交被拒绝：内容缺失（content required）', 10_000);
  await ft.expectWeb(drawer).toBeVisible();

  // 成功提交 → activityCreate 再 +1 → onSubmitSuccess refreshSource →
  // timeline 8 → 9 且新条目置顶（reverse: true）。
  await ft.getByTestId('crm-customer-360-activity-title').locator('input').fill('突袭回访');
  await ft.getByTestId('crm-customer-360-activity-content').locator('textarea').fill('客户临时到访，现场演示新版本并确认续约意向');
  await ft.getByTestId('crm-customer-360-activity-submit').click();

  await expectEndpointCall(ft, 'ReplCrm__activityCreate', createBefore + 2);
  const body = await ft.evaluate<Record<string, unknown>>(
    `(window[${JSON.stringify(HOOKS_KEY)}] ?? {}).lastActivityCreateBody ?? {}`,
  );
  const bodyKeys = Object.keys(body).sort().join(',');
  if (bodyKeys !== 'activityType,content,partnerId,title') {
    throw new Error(`activityCreate body keys should be exactly partnerId,activityType,title,content, got ${bodyKeys}`);
  }
  if (body.partnerId !== 'partner-0001' || body.activityType !== 'VISIT' || body.title !== '突袭回访' || body.content !== '客户临时到访，现场演示新版本并确认续约意向') {
    throw new Error(`activityCreate body field mismatch: ${JSON.stringify(body)}`);
  }

  await waitForBodyText(ft, '跟进已登记', 10_000);
  await ft.expectWeb(drawer).toHaveCount(0, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`)).toHaveCount(VIRGIN_TIMELINE_ITEMS + 1, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(`${TIMELINE} ${TIMELINE_ITEM}`).first()).toContainText('突袭回访', { timeoutMs: 15_000 });

  return { cases: 9 };
}
