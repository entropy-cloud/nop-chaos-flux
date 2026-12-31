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
 * Cal.com 复刻页交互接线测试（plan 2026-08-29-1819-1 P3b）。
 * Migrated from tests/e2e/cal-replica-interactions.spec.ts (E3 Wave 14,
 * timezone + fake-clock capability batch). All 16 old cases ported 1:1
 * (assertion strength kept).
 *
 * Capability mapping (Wave 14):
 * - `test.use({ timezoneId: 'Asia/Shanghai' })` → `ft.setTimezone('Asia/Shanghai')`
 *   at spec start (per-page Emulation.setTimezoneOverride);
 * - `page.clock.setFixedTime(E1_CLOCK)` (cases 01/02 Today-restore path) →
 *   `ft.clock.setFixedTime(...)` mid-case + `ft.clock.restore()` at case end —
 *   the frozen clock must NOT leak into the next case's fresh mount.
 *
 * Session-shape adaptation (single-document run): the old spec got a fresh
 * context per test; the flux run shares one document, so every case starts
 * with a '/#/' bounce, which unmounts the showcase env and RESETS the mock
 * session (booking DB / guest pool / duration state back to seed — probe
 * evidence and itam-twin precedent 2026-11-24), while window-level globals
 * (__calEndpointCalls) survive the hash bounce. Cases therefore keep the old
 * order verbatim. Sonner toasts outlive remounts — each case waits for
 * leftover toasts to dismiss before its own toast assertions.
 * Expected-rejection noise cases (08 empty-submit / 10 forced-expired / 16
 * cancel-miss) skip the trailing kernel gate (allowConsoleErrors(1) old
 * precedent → no expectNoPageErrors there).
 *
 * Engine adaptations: networkidle+800ms → stability gate + settle sleep;
 * waitForTimeout → stability gates / settle sleeps; getByText → body-text
 * probes; hasText filter clicks → evaluate probe (index by text) + rect-center
 * mouse click; locator.evaluate → whole-page probes; expect.poll → retry
 * loops. Screenshots (visual evidence only in the old spec) dropped.
 * TODO(migrate-debt): hasText-filter click via evaluate probe + rect-center
 * mouse click (2 sites); locator.evaluate replaced by whole-page probes.
  *
 * E5 T4 Wave 12 semantic rewrite: the cal-booking-right arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=35). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the cal-booking-slot .first() gate (repeated testid — downgrade), the booking-form internals, and the evaluate probe reads stay locator- or probe-based.
*/

const E1_CLOCK = new Date('2026-11-01T02:00:00+08:00');
const E1_TODAY_LOCAL_DATE = '2026-11-01';
const E1_TODAY_MONTH_LABEL = 'November 2026';
const E1_TODAY_MONTH_LABEL_ZH = '2026年11月';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Frozen-clock-safe deadline source: the fake-clock shim freezes Date, so
 * retry deadlines must read the monotonic clock instead. */
async function pageNow(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(`performance.timeOrigin + performance.now()`);
}

async function retryEvaluate<T>(ft: FtGlobal, expression: string, check: (value: T) => boolean, timeoutMs: number, label: string): Promise<T> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  let last: T | undefined;
  while ((await pageNow(ft)) < deadline) {
    last = await ft.evaluate<T>(expression);
    if (check(last)) return last as T;
    await sleep(100);
  }
  throw new Error(`retry timeout (${label}): last ${JSON.stringify(last)}`);
}

/** waitForTimeout/leftover-toast precedent (itam twin): sonner toasts are
 * document-global — wait until the queue drains so per-case toast assertions
 * stay scoped to their own case. */
async function waitToastsDrained(ft: FtGlobal): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts dismissed',
  ).catch(() => {});
}

/** Fresh-session case opener: '/#/' bounce resets the showcase mock session
 * (booking DB / guest pool), window globals survive, clock unfrozen. */
async function openPage(ft: FtGlobal, pageId: string, label: string): Promise<void> {
  await ft.clock.restore().catch(() => {});
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  // unmount-poll isolation (rulebook): the bounce must actually unmount the
  // showcase env before the next mount, or the mock session (pointer/scope)
  // leaks across cases.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="complex-page-title"]').length`,
    (count) => count === 0,
    10_000,
    'showcase unmounted during bounce',
  );
  await ft.goto(`/#/complex-pages/${pageId}`);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText(label, { timeoutMs: 30_000 });
  await sleep(800);
  await waitToastsDrained(ft);
  // opt-in endpoint counter (post-boot ensure, addInitScript parity)
  await ft.evaluate(`if (!window.__calEndpointCalls) window.__calEndpointCalls = {};`);
}

async function readEndpointCalls(ft: FtGlobal): Promise<Record<string, number>> {
  const live = await ft.evaluate<Record<string, number>>(`window.__calEndpointCalls ?? {}`);
  return JSON.parse(JSON.stringify(live)) as Record<string, number>;
}

async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  while ((await pageNow(ft)) < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return ft.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

async function waitForCount(ft: FtGlobal, selector: string, expected: number, timeoutMs = 10_000): Promise<void> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  let last = -1;
  while ((await pageNow(ft)) < deadline) {
    last = await countOf(ft, selector);
    if (last === expected) return;
    await sleep(100);
  }
  throw new Error(`count mismatch for ${selector}: expected ${expected}, last ${last}`);
}

async function clickByText(ft: FtGlobal, containerSelector: string, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = (await pageNow(ft)) + timeoutMs;
  while (true) {
    const rect = await ft.evaluate<{ x: number; y: number } | null>(`(() => {
      // Candidate pool = every element matching the selector PLUS its subtree;
      // click the smallest visible element whose text carries the needle (real
      // mouse events bubble to the handler owner). The pool form handles both
      // wrapper containers (duration tabs) and item-selectors (combobox-item
      // siblings — querySelector would otherwise only see the first item).
      let best = null;
      const pools = document.querySelectorAll(${JSON.stringify(containerSelector)});
      for (const pool of pools) {
        const walker = document.createTreeWalker(pool, NodeFilter.SHOW_ELEMENT);
        let node = pool;
        while (node) {
          if ((node.textContent ?? '').includes(${JSON.stringify(needle)})) {
            const r = node.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && (!best || r.width * r.height < best.area)) {
              best = { x: r.x + r.width / 2, y: r.y + r.height / 2, area: r.width * r.height };
            }
          }
          node = walker.nextNode();
        }
      }
      return best ? { x: best.x, y: best.y } : null;
    })()`);
    if (rect) {
      await ft.mouse.click(rect.x, rect.y);
      return;
    }
    if ((await pageNow(ft)) >= deadline) throw new Error(`clickByText: no visible element matching "${needle}" inside ${containerSelector}`);
    await sleep(100);
  }
}

/** Month header carries a localized label (page renders 2026年9月) — accept
 * the en fallback too (renderer locale-dependent). Single retry loop over both
 * spellings so a slow transition cannot exhaust one budget against the other. */
async function expectMonthHeader(ft: FtGlobal, monthHeader: ReturnType<FtGlobal['locator']>, zh: string, en: string, options?: { timeoutMs?: number }): Promise<void> {
  const timeoutMs = options?.timeoutMs ?? 10_000;
  const deadline = (await pageNow(ft)) + timeoutMs;
  while ((await pageNow(ft)) < deadline) {
    const text = await monthHeader.text().catch(() => '');
    if (text.includes(zh) || text.includes(en)) return;
    await sleep(100);
  }
  throw new Error(`month header never showed ${zh}/${en} within ${timeoutMs}ms`);
}

/** Mirrors calendar-date-utils addMonths (UTC-based, day-of-month clamped). */
function addMonthsUtc(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + months);
  if (result.getUTCDate() !== day) result.setUTCDate(0);
  return result;
}

function toUtcDateText(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const [year, month, day] = date.split('-');
  return `${year}年${Number(month)}月${Number(day)}日 ${weekdays[parsed.getUTCDay()]}`;
}

function calDateHash(date: string): number {
  let hash = 0;
  for (let i = 0; i < date.length; i += 1) hash = (hash * 31 + date.charCodeAt(i)) % 997;
  return hash;
}

async function hashNavigate(ft: FtGlobal, pageId: string): Promise<void> {
  await ft.evaluate(`window.location.hash = '#/complex-pages/${pageId}';`);
}

/** Picks the 45min tier and the first morning slot (09:00), landing on confirm. */
async function pickSlotOnBooking(ft: FtGlobal): Promise<void> {
  await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
  await clickByText(ft, '[data-testid="cal-booking-duration"]', '45 分钟');
  await retryEvaluate<boolean>(
    ft,
    `(() => { const el = document.querySelector('[data-testid="cal-booking-duration"] [role="tab"][data-active]'); return !!el && el.textContent.includes('45 分钟'); })()`,
    (v) => v,
    10_000,
    '45min tab active',
  );
  await retryEvaluate<string>(
    ft,
    `(() => { const el = document.querySelector('[data-testid="cal-booking-slot"]'); return el ? el.textContent : ''; })()`,
    (text) => text.includes('09:00'),
    10_000,
    'first slot 09:00',
  );
  await ft.locator('[data-testid="cal-booking-slot"]').first().click();
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 确认信息', { timeoutMs: 10_000 });
}

/** Fills the required booking fields (name/email + select/radio questions).
 * e2e23-p3: the popup-item / radio clicks here used clickByText raw
 * coordinate clicks — measured rect → layout shift (popup close refocus
 * re-layout) between measure and dispatch → the click landed on the page
 * container (`elementFromPoint` = complex-page-cal-confirm, forensic dump
 * `_tmp/e2e23-p3/probe5*.log`), the radio stayed unanswered and the submit
 * produced the required-field error toast instead of the success toast.
 * Trusted locator clicks (cover-aware, dispatch-time re-resolve) pin the
 * same semantic targets. */
async function fillRequiredBookingFields(ft: FtGlobal): Promise<void> {
  await ft.locator('[data-testid="cal-confirm-name"] input').fill('沈书临');
  await ft.locator('[data-testid="cal-confirm-email"] input').fill('shu.shen@flux.demo');
  await ft.locator('[data-testid="cal-confirm-q-select"] [data-slot="combobox-trigger"]').first().click();
  await ft.getByRole('option', { name: '11-50 人' }).click();
  await ft.locator('[data-testid="cal-confirm-q-radio"] [role="radio"]').nth(0).click();
}

export default async function calReplicaInteractions(ft: FtGlobal): Promise<void> {
  await ft.setTimezone('Asia/Shanghai');

  // ── 01 I2 month navigation rewrites the scope date and refetches slots ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await ft.expectWeb(ft.getByTestId('cal-booking-selected-date')).toContainText('2026年9月3日 周四');
    const headerButtons = ft.getByTestId('cal-booking-calendar').locator('[data-slot="calendar-header"] button');
    const monthHeader = ft.getByTestId('cal-booking-calendar').locator('[data-slot="calendar-header"] h2');
    const nextAnchor = addMonthsUtc(new Date('2026-09-03T00:00:00Z'), 1).toISOString().slice(0, 10);
    const anchorText = toUtcDateText(nextAnchor);
    const anchorEmpty = calDateHash(nextAnchor) % 7 === 3;
    await headerButtons.nth(2).click();
    await expectMonthHeader(ft, monthHeader, '2026年10月', 'October 2026');
    await ft.expectWeb(ft.getByTestId('cal-booking-selected-date')).toContainText(anchorText, { timeoutMs: 10_000 });
    if (anchorEmpty) {
      await retryEvaluate<boolean>(
        ft,
        `(() => { const el = document.querySelector('[data-testid="cal-booking-group-empty"]'); return !!el && el.textContent.includes('该时段暂无可用预约'); })()`,
        (v) => v,
        10_000,
        'anchor empty face',
      );
    } else {
      await ft.expectWeb(ft.getByTestId('cal-booking-slot').first()).toBeVisible({ timeoutMs: 10_000 });
    }
    // Today 回当月并携带当日日期（固定钟放在页面加载之后）。
    await ft.clock.setFixedTime(E1_CLOCK.getTime());
    await headerButtons.nth(1).click();
    await expectMonthHeader(ft, monthHeader, E1_TODAY_MONTH_LABEL_ZH, E1_TODAY_MONTH_LABEL);
    await ft.expectWeb(ft.getByTestId('cal-booking-selected-date')).toContainText(toUtcDateText(E1_TODAY_LOCAL_DATE), { timeoutMs: 10_000 });
    await ft.clock.restore();
    await expectNoPageErrors(ft);
  }

  // ── 02 I4 built-in month navigation and Today restore ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    const calendar = ft.getByTestId('cal-booking-calendar');
    const headerButtons = calendar.locator('[data-slot="calendar-header"] button');
    const monthHeader = calendar.locator('[data-slot="calendar-header"] h2');
    const currentMonthZh = E1_TODAY_MONTH_LABEL_ZH;
    const currentMonthEn = E1_TODAY_MONTH_LABEL;
    // 初屏月份跟随种子 scope date（2026-09-03），不是"今天"所在月
    await expectMonthHeader(ft, monthHeader, '2026年9月', 'September 2026');
    await headerButtons.nth(0).click();
    await expectMonthHeader(ft, monthHeader, '2026年8月', 'August 2026');
    await headerButtons.nth(2).click();
    await expectMonthHeader(ft, monthHeader, '2026年9月', 'September 2026');
    await ft.clock.setFixedTime(E1_CLOCK.getTime());
    await headerButtons.nth(1).click();
    await expectMonthHeader(ft, monthHeader, currentMonthZh, currentMonthEn);
    await waitForCount(ft, '[data-testid="cal-booking-calendar"] [data-slot="calendar-grid-cell"][data-today="true"]', 1);
    await ft.clock.restore();
    await expectNoPageErrors(ft);
  }

  // ── 03 I1 duration tab refetches slots for the new tier ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    const duration = ft.getByTestId('cal-booking-duration');
    const durationLabel = ft.getByTestId('cal-booking-slot-duration');
    await ft.expectWeb(duration.locator('[role="tab"][data-active]')).toContainText('30 分钟');
    await ft.expectWeb(durationLabel).toContainText('30 分钟');
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 1);
    await clickByText(ft, '[data-testid="cal-booking-duration"]', '45 分钟');
    await ft.expectWeb(duration.locator('[role="tab"][data-active]')).toContainText('45 分钟');
    await ft.expectWeb(durationLabel).toContainText('45 分钟', { timeoutMs: 10_000 });
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 0);
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-expired')).toContainText('10:00');
    await clickByText(ft, '[data-testid="cal-booking-duration"]', '30 分钟');
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 1);
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-selected')).toContainText('10:00');
    await expectNoPageErrors(ft);
  }

  // ── 04 I3 timezone switch refetches slots with the new zone label; 12h/24h toggles slot time format ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    const timezone = ft.getByTestId('cal-booking-timezone').first();
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-timezone')).toContainText('上海');
    await timezone.locator('input').first().click();
    await clickByText(ft, '[data-slot="combobox-item"]', '东京 (GMT+9)');
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-timezone')).toContainText('东京', { timeoutMs: 10_000 });
    // 12h/24h：默认 24 小时制，切换后槽位时间带上午/下午前缀
    const slotTime = await retryEvaluate<string>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="cal-booking-slot"]'); return el ? el.textContent : ''; })()`,
      (text) => /\d{2}:\d{2}/.test(text),
      10_000,
      '24h slot time',
    );
    void slotTime;
    await ft.locator('[data-testid="cal-booking-clock-format"] [role="switch"]').click();
    await retryEvaluate<boolean>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="cal-booking-slot"]'); return !!el && /上午|下午/.test(el.textContent ?? ''); })()`,
      (v) => v,
      10_000,
      '12h slot time',
    );
    await ft.locator('[data-testid="cal-booking-clock-format"] [role="switch"]').click();
    await retryEvaluate<boolean>(
      ft,
      `(() => { const el = document.querySelector('[data-testid="cal-booking-slot"]'); return !!el && /[0-9]{2}:[0-9]{2}/.test(el.textContent ?? ''); })()`,
      (v) => v,
      10_000,
      '24h slot time restored',
    );
    await expectNoPageErrors(ft);
  }

  // ── 05 I5 clicking an available slot records the pointer and lands on confirm ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    const firstSlot = ft.getByTestId('cal-booking-slot').first();
    await ft.expectWeb(firstSlot).toContainText('09:00');
    await firstSlot.click();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 确认信息', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-time')).toContainText('2026年9月3日 周四', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-time')).toContainText('09:00 – 09:30');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-duration')).toContainText('30 分钟');
    await expectNoPageErrors(ft);
  }

  // ── 06 I14 narrow viewport opens the bottom day sheet with single-column slots; desktop keeps the panel ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await waitSemanticallyVisible(ft, 'cal-booking-right', 10000);
    await waitForCount(ft, '[data-testid="cal-booking-day-sheet-trigger"]', 0);
    await ft.setViewportSize(375, 720);
    await sleep(400);
    const trigger = ft.getByTestId('cal-booking-day-sheet-trigger');
    await ft.expectWeb(trigger).toBeVisible();
    await ft.expectWeb(trigger).toContainText('9月3日');
    await trigger.click();
    const sheet = ft.getByTestId('cal-booking-day-sheet');
    await ft.expectWeb(sheet).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(sheet).toContainText('上午');
    await ft.expectWeb(sheet).toContainText('下午');
    await ft.expectWeb(sheet).toContainText('晚上');
    const sheetSlotSelector = '[data-testid="cal-booking-day-sheet"] [data-testid="cal-booking-sheet-slot"]';
    const sheetCount = await retryEvaluate<number>(
      ft,
      `document.querySelectorAll(${JSON.stringify(sheetSlotSelector)}).length`,
      (count) => count >= 3,
      10_000,
      'sheet slots >= 3',
    );
    void sheetCount;
    // 单列形态：sheet 内槽位按钮首个与第二个不共享同一行
    const firstBox = await ft.locator(sheetSlotSelector).nth(0).boundingBox();
    const secondBox = await ft.locator(sheetSlotSelector).nth(1).boundingBox();
    if (!firstBox || !secondBox) throw new Error('day sheet slot boxes missing');
    if (!(secondBox.y > firstBox.y + firstBox.height / 2)) throw new Error('day sheet slots are not single-column');
    await ft.keyboard.press('Escape');
    await ft.expectWeb(sheet).toBeHidden({ timeoutMs: 5_000 });
    // 回桌面：day sheet 触发器消失，右栏面板零回归
    await ft.setViewportSize(1440, 900);
    await sleep(400);
    await waitForCount(ft, '[data-testid="cal-booking-day-sheet-trigger"]', 0);
    await waitSemanticallyVisible(ft, 'cal-booking-right', 10000);
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 1);
    await expectNoPageErrors(ft);
  }

  // ── 07 I6 guest add appends a pool row and remove deletes rows (session list) ──
  {
    await openPage(ft, 'cal-confirm', 'Cal 预约 · 确认信息');
    const chipOf = (row: number) => ft.locator('[data-testid="cal-confirm-guest-row"] [data-testid="cal-confirm-guest-chip"]').nth(row);
    const removeOf = (row: number) => ft.locator('[data-testid="cal-confirm-guest-row"] [data-testid="cal-confirm-guest-remove"]').nth(row);
    await waitForCount(ft, '[data-testid="cal-confirm-guest-row"]', 1);
    await ft.expectWeb(chipOf(0)).toContainText('lin.zhiqing@flux.demo');
    await ft.getByTestId('cal-confirm-guest-add').click();
    await waitForCount(ft, '[data-testid="cal-confirm-guest-row"]', 2);
    await ft.expectWeb(chipOf(1)).toContainText('zhou.yutong@flux.demo');
    await removeOf(1).click();
    await waitForCount(ft, '[data-testid="cal-confirm-guest-row"]', 1);
    await ft.expectWeb(ft.getByTestId('cal-confirm-guest-chip')).toContainText('lin.zhiqing@flux.demo');
    await removeOf(0).click();
    await waitForCount(ft, '[data-testid="cal-confirm-guest-row"]', 0);
    // 空列表后再添加：确定性池从队首补位
    await ft.getByTestId('cal-confirm-guest-add').click();
    await waitForCount(ft, '[data-testid="cal-confirm-guest-row"]', 1);
    await ft.expectWeb(ft.getByTestId('cal-confirm-guest-chip')).toContainText('zhou.yutong@flux.demo');
    await expectNoPageErrors(ft);
  }

  // ── 08 I7 empty required submit shows field errors, stays on page, sends no write (expected noise: no kernel gate) ──
  {
    await openPage(ft, 'cal-confirm', 'Cal 预约 · 确认信息');
    await ft.getByTestId('cal-confirm-submit').click();
    const nameField = ft.getByTestId('cal-confirm-name');
    const emailField = ft.getByTestId('cal-confirm-email');
    await ft.expectWeb(nameField).toHaveAttribute('data-field-invalid', '');
    await ft.expectWeb(emailField).toHaveAttribute('data-field-invalid', '');
    await ft.expectWeb(nameField.locator('[data-slot="field-error"]')).toBeVisible();
    await ft.expectWeb(nameField.locator('[data-slot="field-error"]')).toContainText('您的姓名');
    await ft.expectWeb(emailField.locator('[data-slot="field-error"]')).toContainText('邮箱');
    await sleep(400);
    const border = await ft.evaluate(`getComputedStyle(document.querySelector('[data-testid="cal-confirm-name"] input')).borderColor`);
    if (!/197, 17, 17/.test(String(border))) throw new Error(`invalid input border: ${border}`);
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 确认信息');
    const calls = await readEndpointCalls(ft);
    const bookCalls = await retryEvaluate<number>(
      ft,
      `(window.__calEndpointCalls ?? {}).Cal__book ?? 0`,
      (value) => value === (calls.Cal__book ?? 0),
      2_000,
      'no Cal__book write',
    ).catch(() => -1);
    if (bookCalls !== (calls.Cal__book ?? 0)) throw new Error('empty submit wrote Cal__book');
  }

  // ── 09 I8 valid submit posts Cal__book once and lands on success with the booked data ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await pickSlotOnBooking(ft);
    await fillRequiredBookingFields(ft);
    await ft.getByTestId('cal-confirm-submit').click();
    await waitForBodyText(ft, '预约提交成功');
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 预约成功', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-success-summary-time')).toContainText('09:00 – 09:45', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-success-summary-duration')).toContainText('45 分钟');
    await ft.expectWeb(ft.getByTestId('cal-success-summary-time')).toContainText('2026年9月3日 周四');
    await ft.expectWeb(ft.getByTestId('cal-success-pending-badge')).toBeHidden({ timeoutMs: 10_000 });
    const calls = await readEndpointCalls(ft);
    if ((calls.Cal__book ?? 0) !== 1) throw new Error(`Cal__book expected 1, got ${calls.Cal__book ?? 0}`);
    await expectNoPageErrors(ft);
  }

  // ── 10 I9 forced-expired slot booking fails with a recovery toast and returns to the slot view (expected noise: no kernel gate) ──
  {
    // mock 强制失效路径：经端点同路径选中默认日的 expired 样本（10:30 上午槽）。
    // withOptInHooks 在 mock branch factory 创建时读取一次 hooks 对象（与
    // airtable 的 per-request 惰性读取不同），所以必须先 seed 空 hooks、随
    // openPage 的 '/#/' bounce 重挂载让 factory 挂上 selectSlot，再调用。
    await ft.evaluate(`(() => { window.__calTestHooks = {}; return true; })()`);
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await ft.evaluate(`(() => {
      window.__calTestHooks.selectSlot('2026-09-03_30_10:30');
      return true;
    })()`);
    await hashNavigate(ft, 'cal-confirm');
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 确认信息', { timeoutMs: 10_000 });
    await fillRequiredBookingFields(ft);
    const bookBefore = (await readEndpointCalls(ft)).Cal__book ?? 0;
    await ft.getByTestId('cal-confirm-submit').click();
    await waitForBodyText(ft, '该时段已失效，请选择其他时段');
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 选时段', { timeoutMs: 10_000 });
    const expired = ft.getByTestId('cal-booking-slot-expired');
    await ft.expectWeb(expired).toBeVisible();
    await ft.expectWeb(expired).toBeDisabled();
    await ft.expectWeb(expired).toContainText('10:30');
    // 计数器跨 case 累积（case 09 已 book 1 次）→ 用增量断言保持同强度
    const calls = await readEndpointCalls(ft);
    if (((calls.Cal__book ?? 0) - bookBefore) !== 1) throw new Error(`forced-expired Cal__book expected delta 1, got ${calls.Cal__book ?? 0} - ${bookBefore}`);
  }

  // ── 11 I13 back returns to the booking view with picked duration/date/slot preserved ──
  {
    await pickSlotOnBooking(ft);
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-duration')).toContainText('45 分钟');
    await ft.expectWeb(ft.getByTestId('cal-confirm-summary-time')).toContainText('09:00 – 09:45');
    await ft.getByTestId('cal-confirm-back').click();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 选时段', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-booking-duration').locator('[role="tab"][data-active]')).toContainText('45 分钟', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-duration')).toContainText('45 分钟');
    await ft.expectWeb(ft.getByTestId('cal-booking-selected-date')).toContainText('2026年9月3日 周四');
    await waitForCount(ft, '[data-testid="cal-booking-slot-selected"]', 1);
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-selected')).toContainText('09:00');
    await expectNoPageErrors(ft);
  }

  // ── 12 I10 four calendar links keep placeholder hrefs and stay clickable ──
  {
    await openPage(ft, 'cal-success', 'Cal 预约 · 预约成功');
    for (const id of ['cal-success-link-google', 'cal-success-link-outlook', 'cal-success-link-office365', 'cal-success-link-ics']) {
      const link = ft.getByTestId(id);
      await ft.expectWeb(link).toBeVisible();
      await ft.expectWeb(link).toHaveAttribute('href', '#/complex-pages/cal-success');
      await ft.expectWeb(link).toBeEnabled();
    }
    await expectNoPageErrors(ft);
  }

  // ── 13 I11 copy link fires the share-link endpoint with copied feedback (real clipboard write) ──
  {
    await ft.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openPage(ft, 'cal-success', 'Cal 预约 · 预约成功');
    await ft.getByTestId('cal-success-copy-link').click();
    await waitForBodyText(ft, '链接已复制');
    const calls = await readEndpointCalls(ft);
    if ((calls.Cal__shareLink ?? 0) !== 1) throw new Error(`Cal__shareLink expected 1, got ${calls.Cal__shareLink ?? 0}`);
    const clip = await ft.evaluate<string>(`navigator.clipboard.readText()`);
    if (clip !== '#/complex-pages/cal-booking') throw new Error(`clipboard content: ${clip}`);
    await expectNoPageErrors(ft);
  }

  // ── 14 I12 reschedule returns to the booking view prefilled with the booked slot ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await pickSlotOnBooking(ft);
    await fillRequiredBookingFields(ft);
    await ft.getByTestId('cal-confirm-submit').click();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 预约成功', { timeoutMs: 10_000 });
    await ft.getByTestId('cal-success-reschedule').click();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 选时段', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-booking-duration').locator('[role="tab"][data-active]')).toContainText('45 分钟', { timeoutMs: 10_000 });
    await ft.expectWeb(ft.getByTestId('cal-booking-slot-selected')).toContainText('09:00', { timeoutMs: 10_000 });
    const calls = await readEndpointCalls(ft);
    if ((calls.Cal__book ?? 0) < 1) throw new Error('reschedule path recorded no Cal__book');
    await expectNoPageErrors(ft);
  }

  // ── 15 I12 cancel dialog keeps on dismiss, then flips the booking to cancelled db-observably ──
  {
    await openPage(ft, 'cal-booking', 'Cal 预约 · 选时段');
    await pickSlotOnBooking(ft);
    await fillRequiredBookingFields(ft);
    await ft.getByTestId('cal-confirm-submit').click();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 预约成功', { timeoutMs: 10_000 });
    await ft.getByTestId('cal-success-cancel').click();
    const dialog = ft.getByTestId('cal-cancel-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(dialog).toContainText('取消预约');
    // 保留预约：关闭弹窗，状态不翻转
    await ft.getByTestId('cal-cancel-dialog-cancel').click();
    await ft.expectWeb(dialog).toBeHidden({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('cal-success-pending-badge')).toBeHidden();
    await ft.getByTestId('cal-success-cancel').click();
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.locator('[data-testid="cal-cancel-reason"] textarea').fill('行程冲突，换个时间');
    await ft.getByTestId('cal-cancel-dialog-confirm').click();
    await waitForBodyText(ft, '预约已取消');
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 选时段', { timeoutMs: 10_000 });
    // 状态翻转会话内可观察：回到成功页徽章显示已取消
    await hashNavigate(ft, 'cal-success');
    await ft.expectWeb(ft.getByTestId('cal-success-pending-badge')).toContainText('已取消', { timeoutMs: 10_000 });
    await expectNoPageErrors(ft);
  }

  // ── 16 cal-cancel-miss: cancelling with no booking in session fails without navigation (expected noise: no kernel gate) ──
  {
    await openPage(ft, 'cal-success', 'Cal 预约 · 预约成功');
    await ft.getByTestId('cal-success-cancel').click();
    const dialog = ft.getByTestId('cal-cancel-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.locator('[data-testid="cal-cancel-reason"] textarea').fill('误点');
    await ft.getByTestId('cal-cancel-dialog-confirm').click();
    await waitForBodyText(ft, '没有可取消的预约');
    await ft.expectWeb(dialog).toBeVisible();
    await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('Cal 预约 · 预约成功');
  }
}
