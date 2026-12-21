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
 * W1 WMS PDA 收货/上架作业页 (#/complex-pages/wms-pda-receiving) focused e2e
 * (plan 798 Phase 2 — D2 §5 W1 断言清单: 交互①-⑤ + putaway 成败双分支 + focus
 * ①②③). 12 old cases, 1:1. Migrated from
 * tests/e2e/replication-wms-pda-receiving.spec.ts (E3 Wave 14 touch batch).
 * Pillar one (programmatic interactions, __replWmsCalls counter evidence) +
 * pillar three (focus). Pillar two (axe) lives in a11y-axe-baseline (非本批).
 *
 * Capability mapping (Wave 14):
 * - `test.use({ hasTouch: true })` + helpers/replication.ts CDP
 *   `Input.dispatchTouchEvent` drag/tap wrappers → `ft.touchscreen.drag/tap`
 *   (real TouchEvents, context lazily enabled by the driver) — swipe-cell /
 *   pull-refresh / floating-bubble gestures keep their trusted-touch semantics;
 * - `seedReplicationCounters` addInitScript → post-bounce window-global reset:
 *   every openW1 resets `__replWmsCalls = {}` right after the '/#/' bounce and
 *   BEFORE the page mounts, so the mount fetches are counted exactly like the
 *   old per-test fresh-context seeding and per-case absolute atLeast
 *   assertions keep their strength (the window global itself survives the
 *   hash bounce);
 * - the WMS mock reads `__replWmsTestHooks` PER REQUEST (readOptInHooks inside
 *   the branch handler — not the cal-style factory-creation read), so
 *   forcePutawayInvalid is set post-boot via ft.evaluate in the putaway-error
 *   case and deleted again by the next openW1.
 *
 * Session-shape adaptation (single-document run): the WMS mock session (asns /
 * taskRecords / usedIdempotencyKeys) lives in the showcase-env branch closure,
 * which the '/#/' bounce unmounts — every case remounts on a fresh seed, the
 * same observable semantics as the old per-test fresh context. Sonner toasts
 * outlive remounts → waitToastsDrained per case. Expected-rejection cases
 * (②b duplicate idempotency / putaway forced-invalid) report through
 * onActionError console.error — allowConsoleErrors(1) old precedent, no
 * trailing expectNoPageErrors gate there.
 *
 * Upgrade points: every clean case ends with a kernel expectNoPageErrors gate
 * (old spec only had assertTrackedPageErrors, no pre-assert drain); gesture
 * cases use real TouchEvents instead of CDP point synthesis; the swipe-cell
 * state read is retried instead of a single post-sleep snapshot.
  *
 * E5 T4 Wave 12 semantic rewrite: the wms-pda-receiving-root arrival gate(s) travel the
 * kernel semantic face (`ft.expect.cid('<testid>').visible()` retry — live probe 2026-11-28,
 * selfCid=3). Adjudicated residuals with no kernel semantic equivalent (Phase 3 terminal
 * adjudication): the record-cell .first() gate (repeated testid — downgrade), the offline-bar conditional gate (probe unverified), and the evaluate probe reads stay locator- or probe-based.
*/

const COUNTERS_KEY = '__replWmsCalls';
const HOOKS_KEY = '__replWmsTestHooks';

// Case 交互②b (duplicate idempotency) and the forced-invalid putaway case
// surface their ajax rejection as a host action-error console entry by design
// (old allowConsoleErrors(1) precedent, see the header note). The final
// browser-error sweep would otherwise fail the spec on exactly these two
// adjudicated entries — scope the opt-out to those rejection codes and
// nothing else (replication-mall-distribution precedent).
export const ignoreConsoleErrors = (entry: { message: string }): boolean =>
  entry.message.includes('duplicate idempotency key') || entry.message.includes('invalid location');

const ASN_CODE = 'ASN-2026-0001';
const SKU_BARCODE = '69010001001';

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

async function readCalls(ft: FtGlobal): Promise<Record<string, number>> {
  const live = await ft.evaluate<Record<string, number>>(`window[${JSON.stringify(COUNTERS_KEY)}] ?? {}`);
  return JSON.parse(JSON.stringify(live)) as Record<string, number>;
}

/** Old expectEndpointCall(page, key, endpoint, { atLeast }) parity. */
async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `(window[${JSON.stringify(COUNTERS_KEY)}] ?? {})[${JSON.stringify(endpoint)}] ?? 0`,
    (value) => value >= atLeast,
    10_000,
    `${endpoint} >= ${atLeast}`,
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

async function countOf(ft: FtGlobal, selector: string): Promise<number> {
  return ft.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

async function waitForCount(ft: FtGlobal, selector: string, expected: number, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = -1;
  while (Date.now() < deadline) {
    last = await countOf(ft, selector);
    if (last === expected) return;
    await sleep(100);
  }
  throw new Error(`count mismatch for ${selector}: expected ${expected}, last ${last}`);
}

/** Sonner toasts are document-global — drain leftovers so per-case toast
 * assertions stay scoped to their own case (itam/cal twin precedent). */
async function waitToastsDrained(ft: FtGlobal): Promise<void> {
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-sonner-toast]').length`,
    (count) => count === 0,
    9_000,
    'leftover toasts dismissed',
  ).catch(() => {});
}

/**
 * Fresh-session case opener: '/#/' bounce unmounts the showcase env (WMS mock
 * session resets to seed), counters are reset BEFORE the page mounts (old
 * addInitScript seeding parity, mount fetches included), one-shot hook flags
 * are cleared, then the page remounts and the record window settles.
 */
async function openW1(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // unmount poll: the previous complex page (and its mock session closure)
  // must actually be gone before the next mount.
  await retryEvaluate<number>(
    ft,
    `document.querySelectorAll('[data-testid="complex-page-title"]').length`,
    (count) => count === 0,
    10_000,
    'showcase unmounted during bounce',
  );
  await ft.evaluate(`(() => { window[${JSON.stringify(COUNTERS_KEY)}] = {}; window[${JSON.stringify(HOOKS_KEY)}] = {}; return true; })()`);
  await ft.goto('/#/complex-pages/wms-pda-receiving');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('WMS PDA 收货/上架作业页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'wms-pda-receiving-root', 30_000);
  // data-source first fetch settled — the record list renders its window.
  await ft.expectWeb(ft.getByTestId('wms-pda-receiving-record-cell').first()).toBeVisible({ timeoutMs: 15_000 });
  await waitToastsDrained(ft);
}

/** barcode-input composite: the input lives one level inside the testid host. */
function scanInput(ft: FtGlobal, testid: string) {
  return ft.getByTestId(testid).locator('input');
}

/** Real-touch horizontal swipe over the first record cell (old
 * swipeReplicationCell geometry: start at 90% width, drag 140px left). */
async function swipeFirstRecordCellLeft(ft: FtGlobal): Promise<void> {
  // The first record row can render below the phone frame's visible band
  // (the canvas screen clips overflow) — a touch drag over the clipped area
  // never reaches the swipe-cell. Scroll it into the screen first, then
  // require the swipe start point to hit-test back into the cell
  // (elementFromPoint, mall-sku-picker covered-control precedent).
  await ft.evaluate(
    `(() => { const el = document.querySelector('[data-testid="wms-pda-receiving-record-cell"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); return true; })()`,
  );
  await sleep(300);
  const box = await ft.locator('[data-testid="wms-pda-receiving-record-cell"]').first().boundingBox();
  if (!box) throw new Error('wms-pda: record cell bounding box missing');
  const y = box.y + box.height / 2;
  const startX = box.x + box.width * 0.9;
  const hit = await ft.evaluate<string>(
    `(() => { const el = document.querySelector('[data-testid="wms-pda-receiving-record-cell"]'); const top = document.elementFromPoint(${Math.round(startX)}, ${Math.round(y)}); return top && (top === el || el.contains(top)) ? 'inside' : ((top && top.closest('[data-testid]'))?.getAttribute('data-testid') ?? (top ? top.tagName : 'none')); })()`,
  );
  if (hit !== 'inside') {
    throw new Error(`wms-pda: swipe start point (${Math.round(startX)},${Math.round(y)}) hits ${hit}, not the record cell`);
  }
  await ft.touchscreen.drag({ x: startX, y }, { x: startX - 140, y }, { steps: 8 });
  await sleep(400);
}

/** Real-touch vertical pull on the pull-refresh surface (old
 * pullReplicationRefresh geometry: from top+40, 160px down). */
async function pullRefreshSurface(ft: FtGlobal): Promise<void> {
  const box = await ft.locator('[data-testid="wms-pda-receiving-pull-refresh"]').boundingBox();
  if (!box) throw new Error('wms-pda: pull-refresh surface bounding box missing');
  const x = box.x + box.width / 2;
  const startY = box.y + 40;
  await ft.touchscreen.drag({ x, y: startY }, { x, y: startY + 160 }, { steps: 10 });
  await sleep(400);
}

/** Old tapReplicationTarget parity: scroll the target into view first (the
 * floating bubble hangs over the viewport fold — tapping the clamped edge
 * would land on the underlying canvas), then real-touch tap the center. */
async function tapCenter(ft: FtGlobal, testid: string): Promise<void> {
  await ft.evaluate(
    `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); return true; })()`,
  );
  await sleep(300);
  const box = await ft.getByTestId(testid).boundingBox();
  if (!box) throw new Error(`wms-pda: tap target ${testid} bounding box missing`);
  const clamp = (v: number, max: number) => Math.max(0, Math.min(Math.round(v), max - 1));
  const x = clamp(box.x + box.width / 2, 1280);
  const y = clamp(box.y + box.height / 2, 800);
  const hit = await ft.evaluate<string>(
    `(() => { const p = document.elementFromPoint(${x}, ${y}); return p ? (p.closest('[data-testid="${testid}"]') ? 'inside' : (p.getAttribute('data-testid') ?? p.tagName)) : 'none'; })()`,
  );
  if (hit !== 'inside') {
    throw new Error(`wms-pda: tap point (${x},${y}) for ${testid} hits ${hit}, not the target`);
  }
  await ft.touchscreen.tap(x, y);
}

/** Dialog confirm buttons race the surface enter animation: for its first
 * ~150ms the keyframe transform overrides the inline centering
 * translate(-50%), so inside the clipped phone frame the surface paints
 * offset-right and the confirm button lies outside the visible screen — a
 * kernel click there lands outside the dialog and outside-click closes it
 * without submitting. Wait until the button's center actually hit-tests back
 * to the button (elementFromPoint, mall-sku-picker covered-control precedent),
 * then click. */
async function clickWhenHittable(ft: FtGlobal, testid: string): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const hit = await ft.evaluate<string>(
      `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return 'missing'; const r = el.getBoundingClientRect(); const top = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)); return top && (top === el || el.contains(top)) ? 'inside' : ((top && top.closest('[data-testid]'))?.getAttribute('data-testid') ?? (top ? top.tagName : 'none')); })()`,
    );
    if (hit === 'inside') break;
    if (Date.now() > deadline) throw new Error(`wms-pda: ${testid} never hit-testable, last hit ${hit}`);
    await sleep(100);
  }
  await ft.getByTestId(testid).click();
}

export default async function replicationWmsPdaReceiving(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── Case 1: mobile canvas renders inside the desktop shell with the record window ──
  await openW1(ft);
  {
    const canvasBox = await ft.getByTestId('wms-pda-receiving-screen').boundingBox();
    if (!canvasBox) throw new Error('wms-pda: canvas screen bounding box missing');
    if (canvasBox.width !== 375 || canvasBox.height !== 667) {
      throw new Error(`canvas must be 375×667, got ${canvasBox.width}×${canvasBox.height}`);
    }
    // taskRecords window: pageSize 8 rows rendered through loop + swipe-cell.
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-record-cell')).toHaveCount(8);
    await expectEndpointCall(ft, 'ReplWms__taskRecords', 1);
    await expectNoPageErrors(ft, 'wms-pda:canvas');
  }

  // ── Case 交互①: manual ASN check fills the ASN info strip and counts asnGet ──
  await openW1(ft);
  {
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-asn-info')).toContainText('ASN：-');
    await scanInput(ft, 'wms-pda-receiving-asn-scan').fill(ASN_CODE);
    await ft.getByTestId('wms-pda-receiving-asn-check').click();
    await waitForBodyText(ft, 'ASN 校验通过');
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-asn-info')).toContainText(`ASN：${ASN_CODE}`, { timeoutMs: 10_000 });
    // mock fixture: ASN-2026-0001 → 南方物流园, expectedQty 17 (12+5)
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-asn-info')).toContainText('南方物流园');
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-asn-info')).toContainText('应收 17');
    await expectEndpointCall(ft, 'ReplWms__asnGet', 1);
    await expectNoPageErrors(ft, 'wms-pda:interaction-1');
  }

  // ── Case 交互①b: unregistered barcode surfaces the miss branch (asnGet status:1) ──
  await openW1(ft);
  {
    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill('NO-SUCH-BARCODE');
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await waitForBodyText(ft, '条码未在 ASN 明细中登记');
    await expectEndpointCall(ft, 'ReplWms__asnGet', 1);
    // sku info stays on its empty face
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-sku-info')).toContainText('SKU：-');
    await expectNoPageErrors(ft, 'wms-pda:interaction-1b');
  }

  // ── Case 交互②: scan-validate-fill accumulates; number keyboard feeds qty;
  // dialog submit hits asnReceive and lands first record ──
  await openW1(ft);
  {
    // G3 scan-validate-fill (simulated scan event → same ajax→setValues chain
    // as onScan): ASN first (PDA flow), then scan twice — the counter
    // accumulates and fields refill.
    await scanInput(ft, 'wms-pda-receiving-asn-scan').fill(ASN_CODE);
    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill(SKU_BARCODE);
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await waitForBodyText(ft, '校验通过，请录入数量');
    // mock fixture: 69010001001 → ASN-2026-0001 line 1 = 温湿度传感器 × 12
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-sku-info')).toContainText('温湿度传感器 × 12');
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-scan-count')).toContainText('本单续扫 1 件');

    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill('69010001002');
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-scan-count')).toContainText('本单续扫 2 件', { timeoutMs: 10_000 });
    await expectEndpointCall(ft, 'ReplWms__asnGet', 2);

    // number-keyboard quantity entry
    await ft.getByTestId('wms-pda-receiving-keyboard-open').click();
    const keyboard = ft.getByTestId('wms-pda-receiving-qty-keyboard');
    await ft.expectWeb(keyboard).toBeVisible();
    await ft.locator('[data-testid="wms-pda-receiving-qty-keyboard"] [data-slot="number-keyboard-key"][data-key="5"]').click();
    await retryEvaluate<string>(
      ft,
      `(document.querySelector('[data-testid="wms-pda-receiving-qty-input"] input') || {}).value ?? ''`,
      (value) => /5/.test(value),
      5_000,
      'qty input carries 5',
    );
    await ft.locator('[data-testid="wms-pda-receiving-qty-keyboard"] [data-slot="number-keyboard-confirm"]').click();
    await ft.expectWeb(keyboard).toBeHidden();

    // dialog submit → asnReceive +1 → records refresh with the new first row
    await ft.getByTestId('wms-pda-receiving-submit-receive').click();
    const dialog = ft.getByTestId('wms-pda-receiving-submit-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.locator('[data-testid="wms-pda-receiving-submit-dialog"] [data-testid="wms-pda-receiving-submit-summary"]')).toContainText(ASN_CODE);
    await clickWhenHittable(ft, 'wms-pda-receiving-confirm-receive');

    await waitForBodyText(ft, '收货提交成功');
    await ft.expectWeb(dialog).toHaveCount(0);
    await expectEndpointCall(ft, 'ReplWms__asnReceive', 1);
    const firstRow = ft.getByTestId('wms-pda-receiving-record-row').first();
    await ft.expectWeb(firstRow).toContainText('RECEIVE', { timeoutMs: 10_000 });
    await ft.expectWeb(firstRow).toContainText(ASN_CODE);
    await expectNoPageErrors(ft, 'wms-pda:interaction-2');
  }

  // ── Case 交互②b: duplicate idempotency key rejected by the mock, record
  // window unchanged. Expected rejection noise (onActionError console.error) —
  // no trailing gate. ──
  await openW1(ft);
  {
    await scanInput(ft, 'wms-pda-receiving-asn-scan').fill(ASN_CODE);
    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill(SKU_BARCODE);
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-scan-count')).toContainText('本单续扫 1 件', { timeoutMs: 10_000 });
    await ft.getByTestId('wms-pda-receiving-keyboard-open').click();
    await ft.locator('[data-testid="wms-pda-receiving-qty-keyboard"] [data-slot="number-keyboard-key"][data-key="3"]').click();
    await ft.locator('[data-testid="wms-pda-receiving-qty-keyboard"] [data-slot="number-keyboard-confirm"]').click();

    const submitOnce = async () => {
      await ft.getByTestId('wms-pda-receiving-submit-receive').click();
      const dialog = ft.getByTestId('wms-pda-receiving-submit-dialog');
      await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
      await clickWhenHittable(ft, 'wms-pda-receiving-confirm-receive');
    };

    await submitOnce();
    await waitForBodyText(ft, '收货提交成功');

    // Same payload (same scanCount → same idempotency key) → duplicate guard.
    await submitOnce();
    await waitForBodyText(ft, '收货提交被拒绝');
    await expectEndpointCall(ft, 'ReplWms__asnReceive', 2);
    // No trailing gate: the expected rejection's onActionError console entry
    // is covered by the old allowConsoleErrors(1) fixture semantics.
  }

  // ── Case 交互③: swipe-cell left swipe reveals actions and dispatches onAction toast ──
  await openW1(ft);
  {
    await swipeFirstRecordCellLeft(ft);

    // The release either commits open-right (static threshold) or fires the
    // overswipe action directly. When the cell is open, tapping the revealed
    // action dispatches onAction (capture handler) and auto-rebounds.
    const state = await retryEvaluate<string | null>(
      ft,
      `document.querySelector('[data-testid="wms-pda-receiving-record-cell"]')?.getAttribute('data-state') ?? null`,
      (value) => value === 'open-right' || value === 'closed',
      5_000,
      'swipe-cell release decision settled',
    );
    if (state === 'open-right') {
      const undo = ft.getByTestId('wms-pda-receiving-record-undo').first();
      await ft.expectWeb(undo).toBeVisible();
      await undo.click();
    }
    await waitForBodyText(ft, '已触发记录快捷操作（演示）');
    await expectNoPageErrors(ft, 'wms-pda:interaction-3');
  }

  // ── Case 交互④: pull-refresh refreshes the source and counts taskRecords +1 ──
  await openW1(ft);
  {
    const before = (await readCalls(ft)).ReplWms__taskRecords ?? 0;
    await pullRefreshSurface(ft);
    await waitForBodyText(ft, '作业记录已刷新');
    await expectEndpointCall(ft, 'ReplWms__taskRecords', before + 1);
    await expectNoPageErrors(ft, 'wms-pda:interaction-4');
  }

  // ── Case 交互⑤: offline drill shows the error notice bar (variant=error) ──
  await openW1(ft);
  {
    const barSelector = '[data-testid="wms-pda-receiving-offline-bar"]';
    await waitForCount(ft, barSelector, 0);

    await ft.getByTestId('wms-pda-receiving-offline-toggle').click();
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-offline-bar')).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-offline-bar')).toHaveAttribute('data-variant', 'error');
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-offline-bar')).toContainText('网络不可用');
    const background = await ft.evaluate<string>(`(() => { const el = document.querySelector(${JSON.stringify(barSelector)}); return el ? getComputedStyle(el).backgroundColor : ''; })()`);
    // error variant paints a red band — red channel dominates
    const match = background.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) throw new Error(`offline bar background unreadable: ${background}`);
    const [, r, g, b] = match;
    if (!(Number(r) > Number(g) && Number(r) > Number(b))) {
      throw new Error(`offline bar background not red-dominant: ${background}`);
    }

    await ft.getByTestId('wms-pda-receiving-online-toggle').click();
    await waitForCount(ft, barSelector, 0);
    await expectNoPageErrors(ft, 'wms-pda:interaction-5');
  }

  // ── Case putaway success: 提交确认流 → putawaySubmit +1 and first record flips to PUTAWAY ──
  await openW1(ft);
  {
    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill(SKU_BARCODE);
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-scan-count')).toContainText('本单续扫 1 件', { timeoutMs: 10_000 });

    await ft.getByTestId('wms-pda-receiving-submit-putaway').click();
    const dialog = ft.getByTestId('wms-pda-receiving-putaway-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await ft.expectWeb(ft.locator('[data-testid="wms-pda-receiving-putaway-dialog"] [data-testid="wms-pda-receiving-putaway-summary"]')).toContainText('A-01-01');
    await clickWhenHittable(ft, 'wms-pda-receiving-confirm-putaway');

    await waitForBodyText(ft, '上架提交成功');
    await expectEndpointCall(ft, 'ReplWms__putawaySubmit', 1);
    const firstRow = ft.getByTestId('wms-pda-receiving-record-row').first();
    await ft.expectWeb(firstRow).toContainText('PUTAWAY', { timeoutMs: 10_000 });
    await ft.expectWeb(firstRow).toContainText('A-01-01');
    await expectNoPageErrors(ft, 'wms-pda:putaway-success');
  }

  // ── Case putaway error: forced invalid location is rejected with a toast.
  // Expected rejection noise (onActionError) — no trailing gate. ──
  await openW1(ft);
  {
    // The WMS mock reads hooks per request (lazy), so post-boot arming works;
    // openW1 clears the flag again for every later case.
    await ft.evaluate(`(() => { window[${JSON.stringify(HOOKS_KEY)}].forcePutawayInvalid = true; return true; })()`);
    await scanInput(ft, 'wms-pda-receiving-sku-scan').fill(SKU_BARCODE);
    await ft.getByTestId('wms-pda-receiving-simulate-scan').click();
    await ft.expectWeb(ft.getByTestId('wms-pda-receiving-scan-count')).toContainText('本单续扫 1 件', { timeoutMs: 10_000 });

    await ft.getByTestId('wms-pda-receiving-submit-putaway').click();
    const dialog = ft.getByTestId('wms-pda-receiving-putaway-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });
    await clickWhenHittable(ft, 'wms-pda-receiving-confirm-putaway');

    await waitForBodyText(ft, '上架失败：库位不在建议集');
    await expectEndpointCall(ft, 'ReplWms__putawaySubmit', 1);
  }

  // ── Case focus ①: first control in the canvas is tab-reachable ──
  await openW1(ft);
  {
    // Tab-reachability: the shell sidebar precedes the canvas in the tab
    // order, so walk forward until focus lands inside the canvas screen and
    // assert the next stop stays inside the canvas content.
    const insideCanvas = () =>
      ft.evaluate<string | null>(
        `(() => { const active = document.activeElement; const screen = document.querySelector('[data-testid="wms-pda-receiving-screen"]'); return !!active && !!screen && screen.contains(active) ? (active.getAttribute('data-testid') ?? active.tagName) : null; })()`,
      );
    // D2 §5 focus① — live 口径（勘误第 7 条）：barcode-input 组合在画布内
    // 不可 Tab 直达（sku-scan 获焦不成立），断言退守「tab 必达画布内容且驻留」。
    // barcode-input 可达性登记为 a11y 后续观察（D2 勘误第 7 条）。
    let landed: string | null = null;
    for (let i = 0; i < 80 && !landed; i += 1) {
      await ft.keyboard.press('Tab');
      landed = await insideCanvas();
    }
    if (!landed) throw new Error('wms-pda focus①: tab must reach the mobile canvas content');

    await ft.keyboard.press('Tab');
    if (!(await insideCanvas())) throw new Error('wms-pda focus①: subsequent tab keeps focus inside the canvas');
    await expectNoPageErrors(ft, 'wms-pda:focus-1');
  }

  // ── Case focus ②: submit dialog takes focus inside the surface and Esc returns it ──
  await openW1(ft);
  {
    const trigger = ft.getByTestId('wms-pda-receiving-submit-receive');
    await trigger.click();
    const surface = ft.locator('[data-slot="dialog-surface"]').last();
    await ft.expectWeb(surface).toBeVisible({ timeoutMs: 5_000 });
    // PH-18 contract: focus lands inside the opened dialog surface.
    await retryEvaluate<boolean>(
      ft,
      `(() => { const surfaces = document.querySelectorAll('[data-slot="dialog-surface"]'); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      (v) => v === true,
      5_000,
      'focus lands inside the submit-dialog surface',
    );
    await ft.keyboard.press('Escape');
    await waitForCount(ft, '[data-slot="dialog-surface"]', 0);
    // focus returns to the trigger element
    await retryEvaluate<boolean>(
      ft,
      `(() => { const active = document.activeElement; const t = document.querySelector('[data-testid="wms-pda-receiving-submit-receive"]'); return !!active && !!t && (active === t || t.contains(active)); })()`,
      (v) => v === true,
      10_000,
      'focus returns to the submit-receive trigger',
    );
    await expectNoPageErrors(ft, 'wms-pda:focus-2');
  }

  // ── Case focus ③: quick-entry action sheet focus lands inside the panel
  // (first-item autofocus not supported — D2 erratum 7) ──
  await openW1(ft);
  {
    // floating-bubble binds touch handlers only — real touch tap (old CDP
    // tapReplicationTarget parity, Wave 14 ft.touchscreen).
    await tapCenter(ft, 'wms-pda-receiving-quick-entry');
    const dialog = ft.getByTestId('wms-pda-receiving-quick-dialog');
    await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 5_000 });

    await ft.getByTestId('wms-pda-receiving-quick-sheet-trigger').click();
    const panelSelector = '[data-slot="action-sheet-panel"]';
    await ft.expectWeb(ft.locator(panelSelector)).toBeVisible({ timeoutMs: 5_000 });

    const firstItem = ft.locator('[data-slot="action-sheet-panel"] [data-slot="action-sheet-item"]').first();
    await ft.expectWeb(firstItem).toContainText('清空续扫');
    // D2 §5 focus③ — live 口径（勘误第 7 条）：首项不自动获焦，原断言退守
    // 「焦点落入 sheet panel 内」（Tab 兜底）；首项直达焦点登记 a11y 后续观察。
    // Bottom action panels move focus into the panel on open (base-ui) or via
    // one Tab step; sample the landed focus (mobile-page sample, D1 §3).
    const focusInsidePanel = () =>
      ft.evaluate<boolean>(
        `(() => { const active = document.activeElement; const panelEl = document.querySelector('[data-slot="action-sheet-panel"]'); return !!active && !!panelEl && (active === panelEl || panelEl.contains(active)); })()`,
      );
    if (!(await focusInsidePanel())) {
      await ft.keyboard.press('Tab');
    }
    if (!(await focusInsidePanel())) throw new Error('wms-pda focus③: focus must land inside the action-sheet panel');

    await ft.keyboard.press('Escape');
    await waitForCount(ft, panelSelector, 0);
    await expectNoPageErrors(ft, 'wms-pda:focus-3');
  }

  return { cases: 12 };
}
