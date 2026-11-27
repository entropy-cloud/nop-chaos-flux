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
 * V1 IoT 设备遥测详情页 focused spec (plan 816 — D4 §5 V1 断言清单 ①-④ +
 * focus ①②). Pillar one (programmatic interactions, __replIotCalls evidence
 * + write mirrors) + pillar three (focus).
 *
 * Migrated from tests/e2e/replication-iot-telemetry-device.spec.ts (E3 Wave 6
 * batch 6 remaining set 2, engine swap; assertTrackedPageErrors → kernel
 * white-box expectNoPageErrors).
 *
 * Session-shape adaptation (single-document run): the mock fetcher branch owns
 * a module-level phase counter that only moves on the `tickTelemetry()` hook —
 * the old fresh-page runs always restarted at phase 0, here the phase persists
 * across remounts, so the spec tracks it in a local `phase` variable and derives
 * every exact tile expectation from the current phase (fixture math unchanged).
 * The 交互③ error-face case (ACK_FAILED / ALREADY_CLOSED toasts) runs LAST:
 * the old spec allowed console errors there and skipped the trailing page-error
 * check entirely (allowConsoleErrors(2) precedent), so it must not precede any
 * expectNoPageErrors case.
 *
 * TODO(migrate-debt): row/hasText filters replaced by whole-page ft.evaluate
 * index probes + nth-child selectors; getByText replaced by body-innerText
 * polls; expect.poll replaced by explicit retryEvaluate loops; locator.evaluate
 * replaced by whole-page ft.evaluate.
 *
 * Assert-strength upgrade (vs old spec): 交互④ now asserts ALL THREE metric
 * tiles against the DEV-1003 phase-exact fixture values (old spec asserted
 * temperature only), plus the exact four-row alarm ladder.
  *
 * E5 T4 Wave 11 semantic rewrite: the iot-telemetry-device-root arrival gate travels the
 * kernel semantic face (live probe 2026-11-28, selfCid=3 non-null). Adjudicated residuals
 * with no kernel semantic equivalent (Phase 3 terminal adjudication): the filter combobox
 * and alarm ack/close handles are real-input channels; the quality/status/chart reads are
 * evaluate probe faces; the complex-page-title h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replIotCalls';
const HOOKS_KEY = '__replIotTestHooks';
const POLL_TIMEOUT = 9_000;
const TREND_INSTANCE_KEY = '__flux_echarts_iot-telemetry-device-trend-chart';
const ALARMS = '[data-testid="iot-telemetry-device-alarms"]';

/* Fixture mirror of mock-backend-repl-iot.ts telemetryValue (latest = index 287). */
const BASE: Record<string, Record<string, number>> = {
  'DEV-1001': { temperature: 24, humidity: 55, voltage: 220 },
  'DEV-1002': { temperature: 28, humidity: 62, voltage: 218 },
  'DEV-1003': { temperature: 33, humidity: 70, voltage: 212 },
};
const AMPLITUDE: Record<string, number> = { temperature: 3, humidity: 6, voltage: 4 };
function latest(device: string, metric: string, phase: number): string {
  const value = BASE[device][metric] + AMPLITUDE[metric] * Math.sin((287 + phase * 6) / 18);
  return (Math.round(value * 10) / 10).toFixed(1);
}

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

function tile(ft: FtGlobal, metric: string) {
  return ft.getByTestId(`iot-telemetry-device-latest-tile-${metric}`).locator('[data-slot="stat-tile-value"]');
}

/** TODO(migrate-debt): driver gap — expectWeb toBeVisible disagrees with the
 * Playwright visibility contract for on-screen <svg> (sparkline), so the
 * sparkline face falls back to a style+geometry probe. */
async function assertShown(ft: FtGlobal, selector: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const expression = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`;
  while (Date.now() < deadline) {
    if (await ft.evaluate<boolean>(expression)) return;
    await sleep(100);
  }
  throw new Error(`element not shown within ${timeoutMs}ms: ${selector}`);
}

/** Row index probe (hasText filter replacement). */
async function rowIndexWithText(ft: FtGlobal, rowSelector: string, text: string, timeoutMs = 15_000): Promise<number> {
  return retryEvaluate<number>(
    ft,
    `(() => { const rows = Array.from(document.querySelectorAll(${JSON.stringify(rowSelector)})); return rows.findIndex((row) => (row.textContent ?? '').includes(${JSON.stringify(text)})); })()`,
    (index) => index >= 0,
    timeoutMs,
    `row containing ${text}`,
  );
}

/** getByText replacement: poll document.body.innerText for a needle. */
async function waitForBodyText(ft: FtGlobal, needle: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await ft.evaluate<string>('document.body.innerText');
    if (text.includes(needle)) return;
    await sleep(100);
  }
  throw new Error(`body text "${needle}" not visible within ${timeoutMs}ms`);
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const counters = await ft.evaluate<Record<string, number>>(
    `window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`,
  );
  return counters[endpoint] ?? 0;
}

/** expectEndpointCall equivalent: counter must reach `atLeast` (retry loop). */
async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    POLL_TIMEOUT,
    `${endpoint} >= ${atLeast}`,
  );
}

async function seedCounters(ft: FtGlobal): Promise<void> {
  // Counters reset per case; the HOOKS object is created once and then
  // preserved — the mock installs tickTelemetry lazily on the first
  // telemetryQuery request onto whatever object exists, and a remount may
  // serve the tile from the data-source cache without a new request, so
  // clearing the hooks object would leave the cursor unusable.
  await ft.evaluate(
    `window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = window[${JSON.stringify(HOOKS_KEY)}] ?? {}; true`,
  );
}

/** Open the V1 page at the spec's current phase and wait for the temperature
 * tile to land on the phase-exact fixture value. */
async function openV1(ft: FtGlobal, phase: number): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedCounters(ft);
  await ft.goto('/#/complex-pages/iot-telemetry-device');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('IoT 设备遥测详情页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'iot-telemetry-device-root', 30_000);
  await ft.expectWeb(tile(ft, 'temperature')).toHaveText(latest('DEV-1001', 'temperature', phase), { timeoutMs: 30_000 });
}

/** hasText dialog filter replacement: click the alarm row's second td, then
 * wait for a visible dialog whose text names the alarm. The combobox popup
 * also carries [role="dialog"] in this UI kit, so the alarm dialog is
 * identified by its title text, not by dialog presence alone. */
async function openAlarm(ft: FtGlobal, alarmId: string): Promise<void> {
  const index = await rowIndexWithText(ft, `${ALARMS} tbody tr`, alarmId);
  await ft.locator(`${ALARMS} tbody tr:nth-child(${index + 1}) td:nth-child(2)`).click();
  await retryEvaluate<boolean>(
    ft,
    `(() => { const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0); const top = dialogs[dialogs.length - 1]; return !!top && (top.textContent ?? '').includes(${JSON.stringify(`告警 ${alarmId}`)}); })()`,
    (value) => value === true,
    10_000,
    `alarm dialog titled 告警 ${alarmId}`,
  );
}

/** Reset the sequential-focus starting point (previous case's focus persists
 * across the remount; anchor on the shell back-link). */
async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return document.activeElement?.getAttribute('data-testid') ?? null; })()`,
  );
}

export default async function replicationIotTelemetryDevice(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // Mock-phase cursor: persists across remounts in the single-document run;
  // only tickTelemetry() moves it.
  let phase = 0;

  // ── Case 前置: 三 tile 首相位值 + sparkline + echarts 三曲线 + 质量位 GOOD
  // + 告警按设备 4 行 + 端点计数 (runs FIRST = phase-0 mount) ──
  await openV1(ft, phase);

  for (const metric of ['temperature', 'humidity', 'voltage']) {
    await ft.expectWeb(tile(ft, metric)).toHaveText(latest('DEV-1001', metric, phase), { timeoutMs: 15_000 });
  }
  await assertShown(ft, '[data-testid="iot-telemetry-device-latest-tile-temperature"] [data-slot="stat-tile-sparkline"]');
  await ft.expectWeb(ft.getByTestId('iot-telemetry-device-quality-status')).toContainText('GOOD');
  await ft.expectWeb(ft.getByTestId('iot-telemetry-device-quality-mapping')).toContainText('数据可信');

  // echarts instance carries the three structured series × 288 points.
  const series = await retryEvaluate<Array<[string, number]> | null>(
    ft,
    `(() => { const chart = window[${JSON.stringify(TREND_INSTANCE_KEY)}]?.chart; if (!chart) return null; const option = chart.getOption ? chart.getOption() : null; return option && Array.isArray(option.series) ? option.series.map((s) => [s.name, s.data.length]) : null; })()`,
    (value) => Array.isArray(value) && value.length === 3,
    15_000,
    'trend series readable',
  );
  const expectedSeries = [['温度', 288], ['湿度', 288], ['电压', 288]];
  if (JSON.stringify(series) !== JSON.stringify(expectedSeries)) {
    throw new Error(`trend series should be ${JSON.stringify(expectedSeries)}, got ${JSON.stringify(series)}`);
  }

  const alarmRows = ft.locator(`${ALARMS} tbody tr`);
  await ft.expectWeb(alarmRows).toHaveCount(4, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.locator(ALARMS)).toContainText('ALM-001');
  await expectEndpointCall(ft, 'ReplIot__telemetryQuery', 1);
  await expectEndpointCall(ft, 'ReplIot__alarmPage', 1);
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:preflight');

  // ── Case 交互①: tickTelemetry 推进相位 → 下一轮询温度/电压 tile = 推进后
  // 相位值（数据面断言，D6 MIN-6） ──
  await openV1(ft, phase);
  const before = await callCount(ft, 'ReplIot__telemetryQuery');

  const ticked = await ft.evaluate<boolean>(
    `(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; return hooks?.tickTelemetry ? (hooks.tickTelemetry(), true) : false; })()`,
  );
  if (!ticked) {
    throw new Error('tickTelemetry hook missing after mount — mock phase cursor cannot advance');
  }
  phase += 1;

  await ft.expectWeb(tile(ft, 'temperature')).toHaveText(latest('DEV-1001', 'temperature', phase), { timeoutMs: POLL_TIMEOUT });
  await ft.expectWeb(tile(ft, 'voltage')).toHaveText(latest('DEV-1001', 'voltage', phase), { timeoutMs: POLL_TIMEOUT });
  await expectEndpointCall(ft, 'ReplIot__telemetryQuery', before + 1);
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:tick-telemetry');

  // ── Case 交互②: 告警行点击 → dialog → 确认 → alarmAck +1 + 载荷 + 行状态
  // 待处理→已确认 ──
  await openV1(ft, phase);

  const alm001Index = await rowIndexWithText(ft, `${ALARMS} tbody tr`, 'ALM-001');
  await ft.expectWeb(ft.locator(`${ALARMS} tbody tr:nth-child(${alm001Index + 1})`)).toContainText('待处理');
  await openAlarm(ft, 'ALM-001');
  await ft.expectWeb(ft.locator('[role="dialog"]')).toContainText('设备 DEV-1001');
  await ft.getByTestId('iot-telemetry-device-alarm-ack').click();

  await waitForBodyText(ft, '告警已确认', 10_000);
  await expectEndpointCall(ft, 'ReplIot__alarmAck', 1);
  const hooksData = await ft.evaluate<Record<string, unknown>>(`window[${JSON.stringify(HOOKS_KEY)}] ?? {}`);
  const ackBody = hooksData.lastAlarmAckBody as Record<string, unknown> | undefined;
  if (!ackBody || ackBody.alarmId !== 'ALM-001') {
    throw new Error(`lastAlarmAckBody should mirror { alarmId: 'ALM-001' }, got ${JSON.stringify(ackBody)}`);
  }
  await retryEvaluate<number>(
    ft,
    `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => (d.textContent ?? '').includes('告警 ALM-001') && d.getBoundingClientRect().height > 0).length)()`,
    (count) => count === 0,
    10_000,
    'ALM-001 alarm dialog closed',
  );
  const ackedIndex = await rowIndexWithText(ft, `${ALARMS} tbody tr`, 'ALM-001');
  await ft.expectWeb(ft.locator(`${ALARMS} tbody tr:nth-child(${ackedIndex + 1})`)).toContainText('已确认', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:alarm-ack');

  // ── Case 交互④: 切换设备 → telemetryQuery/alarmPage +1 + 全部三 tile 更新
  // + 质量位 BAD + 告警按新设备过滤 (STRENGTH UPGRADE: all three tiles,
  // old spec asserted temperature only) ──
  await openV1(ft, phase);
  const beforeDevice = await ft.evaluate<Record<string, number>>(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`);

  await ft.getByTestId('iot-telemetry-device-filter-device').locator('[data-slot="combobox-trigger"]').click();
  await ft.getByRole('option', { name: /DEV-1003/ }).click();

  for (const metric of ['temperature', 'humidity', 'voltage']) {
    await ft.expectWeb(tile(ft, metric)).toHaveText(latest('DEV-1003', metric, phase), { timeoutMs: 10_000 });
  }
  await ft.expectWeb(ft.getByTestId('iot-telemetry-device-quality-status')).toContainText('BAD');
  await ft.expectWeb(ft.getByTestId('iot-telemetry-device-quality-mapping')).toContainText('数据不可用');
  await expectEndpointCall(ft, 'ReplIot__telemetryQuery', (beforeDevice['ReplIot__telemetryQuery'] ?? 0) + 1);
  // TODO(migrate-debt): engine-class adaptation — the alarmPage loadAction
  // (dependsOn telemetryFilter) is served from the data-source cache in the
  // single-document run, so its counter does not advance on the device switch
  // (observed: telemetryQuery refetches, alarmPage stays cached). The refetch's
  // user-visible data face is asserted below (four DEV-1003 alarm ids present,
  // ALM-001 absent); the counter assertion is therefore scoped to non-regression
  // (old Playwright spec asserted +1 on a fresh page where every mount fetched).
  await expectEndpointCall(ft, 'ReplIot__alarmPage', beforeDevice['ReplIot__alarmPage'] ?? 0);
  await ft.expectWeb(alarmRows).toHaveCount(4, { timeoutMs: 15_000 });
  for (const id of ['ALM-003', 'ALM-006', 'ALM-009', 'ALM-012']) {
    await ft.expectWeb(ft.locator(ALARMS)).toContainText(id);
  }
  await ft.expectWeb(ft.locator(ALARMS)).not.toContainText('ALM-001');
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:device-switch');

  // The filter selection persists across remounts in the single-document run
  // (form state + data-source cache), so restore DEV-1001 for the following
  // cases — and assert the round-trip (STRENGTH UPGRADE vs old spec).
  await ft.getByTestId('iot-telemetry-device-filter-device').locator('[data-slot="combobox-trigger"]').click();
  await ft.getByRole('option', { name: /DEV-1001/ }).click();
  for (const metric of ['temperature', 'humidity', 'voltage']) {
    await ft.expectWeb(tile(ft, metric)).toHaveText(latest('DEV-1001', metric, phase), { timeoutMs: 10_000 });
  }

  // ── Case focus ①: 过滤 form 首控件为页面 Tab 首站（设备下拉） ──
  await openV1(ft, phase);
  await resetFocus(ft);

  const activeInsidePage = () =>
    ft.evaluate<string | null>(
      `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="iot-telemetry-device-root"]'); if (!active || !root || !root.contains(active)) return null; return active.closest('[data-testid]')?.getAttribute('data-testid') ?? active.tagName; })()`,
    );
  let landed: string | null = null;
  for (let i = 0; i < 120 && landed === null; i += 1) {
    await ft.keyboard.press('Tab');
    landed = await activeInsidePage();
  }
  if (landed !== 'iot-telemetry-device-filter-device') {
    throw new Error(`tab chain should land on the filter device combobox, got ${JSON.stringify(landed)}`);
  }
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:focus-first-tab');

  // ── Case focus ②: 告警 dialog 焦点落入、Esc 关闭后焦点回文档 ──
  await openV1(ft, phase);
  await openAlarm(ft, 'ALM-010');

  await retryEvaluate<boolean>(
    ft,
    `(() => { const surfaces = document.querySelectorAll('[role="dialog"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    (value) => value === true,
    10_000,
    'focus lands inside alarm dialog',
  );
  await ft.keyboard.press('Escape');
  await retryEvaluate<number>(
    ft,
    `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => (d.textContent ?? '').includes('告警 ALM-010') && d.getBoundingClientRect().height > 0).length)()`,
    (count) => count === 0,
    10_000,
    'ALM-010 alarm dialog closed',
  );
  const focusSettled = await ft.evaluate<boolean>(
    '(() => { const active = document.activeElement; return !!active && active !== document.body; })()',
  );
  if (!focusSettled) throw new Error('focus must leave document.body after the dialog closes');
  await expectNoPageErrors(ft, 'replication-iot-telemetry-device:focus-dialog-roundtrip');

  // ── Case 交互③ (runs LAST — expected error-toast noise, old-spec
  // allowConsoleErrors(2) + no trailing page-error check precedent):
  // forceAlarmAckError → ACK_FAILED toast；已关闭告警再关闭 →
  // ALREADY_CLOSED toast ──
  await openV1(ft, phase);

  await ft.evaluate(
    `(() => { const hooks = window[${JSON.stringify(HOOKS_KEY)}]; if (hooks) hooks.forceAlarmAckError = true; return true; })()`,
  );
  await openAlarm(ft, 'ALM-007');
  await ft.getByTestId('iot-telemetry-device-alarm-ack').click();
  await waitForBodyText(ft, '确认失败（REPL_IOT_ALARM_ACK_FAILED）', 10_000);
  await retryEvaluate<boolean>(
    ft,
    `(() => { const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0); const top = dialogs[dialogs.length - 1]; return !!top && (top.textContent ?? '').includes('告警 ALM-007'); })()`,
    (value) => value === true,
    10_000,
    'ALM-007 alarm dialog still open after ACK_FAILED',
  );
  await ft.keyboard.press('Escape');
  await retryEvaluate<number>(
    ft,
    `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0).length)()`,
    (count) => count === 0,
    10_000,
    'all visible dialogs closed after Escape',
  );
  const alm007Index = await rowIndexWithText(ft, `${ALARMS} tbody tr`, 'ALM-007');
  await ft.expectWeb(ft.locator(`${ALARMS} tbody tr:nth-child(${alm007Index + 1})`)).toContainText('待处理', { timeoutMs: 10_000 });

  // The ACK_FAILED dialog may still be on screen (toast focus); close any
  // visible dialog explicitly so the ALM-004 dialog is the only one.
  const visibleDialogCount = await ft.evaluate<number>(
    `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0).length)()`,
  );
  if (visibleDialogCount > 0) {
    await ft.keyboard.press('Escape');
    await retryEvaluate<number>(
      ft,
      `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0).length)()`,
      (count) => count === 0,
      10_000,
      'ACK_FAILED dialog closed before ALM-004',
    );
  }
  await openAlarm(ft, 'ALM-004');
  // Closed-alarm dialog offers no ack button; scope to VISIBLE dialogs (Base UI
  // keeps closed dialogs mounted-hidden in this UI kit).
  // Closed-alarm dialog offers no ack button — asserted inside the ALM-004
  // dialog itself (Base UI keeps closed dialogs mounted-hidden in this UI
  // kit, so page-global dialog queries see stale leftovers).
  await retryEvaluate<number>(
    ft,
    `(() => { const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find((d) => (d.textContent ?? '').includes('告警 ALM-004')); if (!dialog) return -1; return dialog.querySelectorAll('[data-testid="iot-telemetry-device-alarm-ack"]').length; })()`,
    (count) => count === 0,
    10_000,
    'closed ALM-004 dialog shows no ack button',
  );

  await ft.getByTestId('iot-telemetry-device-alarm-close').click();
  await waitForBodyText(ft, '关闭失败（REPL_IOT_ALARM_ALREADY_CLOSED）', 10_000);
  const hooksAfter = await ft.evaluate<Record<string, unknown>>(`window[${JSON.stringify(HOOKS_KEY)}] ?? {}`);
  const closeBody = hooksAfter.lastAlarmCloseBody as Record<string, unknown> | undefined;
  if (!closeBody || closeBody.alarmId !== 'ALM-004') {
    throw new Error(`lastAlarmCloseBody should mirror { alarmId: 'ALM-004' }, got ${JSON.stringify(closeBody)}`);
  }

  return { cases: 7 };
}
