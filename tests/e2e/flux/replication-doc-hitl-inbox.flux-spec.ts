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
 * Plan 815 — O2 HITL 审批收件箱页 focused e2e (D4 §5 O2 断言清单 ①-⑤ +
 * focus). Pillar one (programmatic interactions, __replDocCalls evidence +
 * write mirrors) + pillar three (focus).
 *
 * Migrated from tests/e2e/replication-doc-hitl-inbox.spec.ts (E3 Wave 6
 * batch 6, group B, engine swap; assertTrackedPageErrors upgraded to kernel
 * white-box expectNoPageErrors per logical case).
 *
 * Migration notes:
 * - seedReplicationCounters (addInitScript) has no driver equivalent: the
 *   counter/hooks globals are re-created via ft.evaluate on the '/#/' home
 *   route BEFORE each hash-route goto — same-document hash navigation keeps
 *   window globals, so mount-time endpoint calls are still counted, and the
 *   lazily-published forceApproveStale hook republishes on the next request.
 * - The flux runtime keeps crud scope (pagination page / rows / selection)
 *   and mock closure state ALIVE across hash-route remounts (only a full
 *   document load resets them, and ft.reload() is unusable mid-spec), so
 *   openO2 normalizes the crud back to page 1 after every bounce.
 * - Case order differs from the old file (⑤/④ before ①): the mock branch
 *   keeps decidedApprovalNos in closure state across cases, and 交互① batch-
 *   approves rows 1/2/11 — running it first would flip 交互⑤'s HITL card
 *   (row 1) to data-approval=approved before its pending assert. All 9 old
 *   cases are covered with identical assertions.
 * - hasText row/dialog filters have no driver equivalent: row/dialog index is
 *   resolved by textContent scan via ft.evaluate, then driven through real
 *   locator clicks; container-scoped role+name clicks walk the DOM
 *   (TODO(migrate-debt): evaluate fallbacks).
 * - getByText(...).toBeVisible toast assertions map to the sonner toast
 *   surface ([data-sonner-toast]) with precise textContent matching;
 *   expect.poll becomes explicit pollUntil retry loops.
 * - 交互① page-2 readiness guard (2026-11-19 fix): the probe truncates
 *   rowTextContent at 12 chars which pulls in the first char of the 业务对象
 *   column ("AP-2026-111供"), so the guard compares with startsWith instead
 *   of exact equality — the row/checkbox readiness requirements are unchanged
 *   and the downstream checked/batch-bar/payload asserts stay exact.
 * - Strength upgrades: the 前置 case additionally asserts the 10 approval
 *   numbers in strict ascending-deadline order via an indexOf chain (old
 *   spec checked per-row containment only); focus ① additionally asserts
 *   focus returns into the page root after Esc (old spec only asserted
 *   non-body).
  *
 * E5 T4 Wave 11 semantic rewrite: the doc-hitl-inbox-root arrival gate travels the kernel
 * semantic face (live probe 2026-11-28, selfCid=2 non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the batch approve real input,
 * the dialog/table content faces, and the evaluate probe reads stay locator- or probe-based;
 * the complex-page-title h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replDocCalls';
const HOOKS_KEY = '__replDocTestHooks';

/* Fixture mirror of mock-backend-repl-doc.ts buildInboxRows. */
const approvalNo = (n: number) => `AP-2026-${100 + n}`;
const remainingSeconds = (n: number) => 300 + n * 420;
const SOD_ROW = 5;
const HEADERS = ['审批单号', '业务对象', '业务键', '动作', '制单人', '提交时间', '剩余时限', '变更摘要', '高危'];
/** reviewDetail fixture: 3 field diffs; diffTree = root + 3 children + 1 grandchild. */
const FIELD_DIFFS = 3;
const DIFF_TREE_NODES = 5;

const CRUD_SEL = '[data-testid="doc-hitl-inbox-crud"]';

async function pollUntil(ft: FtGlobal, label: string, timeoutMs: number, read: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await read()) return;
    if (Date.now() > deadline) throw new Error(`poll timeout (${label})`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/**
 * TODO(migrate-debt): the driver's real-coordinate CDP click does not toggle
 * the crud row checkbox (the row's click layer swallows it — clicking the
 * same span works via a bubbling synthetic MouseEvent). The synthetic click
 * drives the identical Base UI onCheckedChange path; selection state and the
 * batch bar are asserted exactly after each click.
 */
async function clickCheckboxByIndex(ft: FtGlobal, index: number): Promise<void> {
  await ft.evaluate(
    `(() => { const boxes = document.querySelectorAll('${CRUD_SEL} tbody [role="checkbox"]'); const box = boxes[${index}]; if (!box) throw new Error('checkbox ' + ${index} + ' not found'); box.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`,
  );
}

/** Close the review dialog opened by a case so its overlay cannot swallow
 * later cases' row clicks (dialog surfaces persist across the '/#/' bounce in
 * the single-document run — ota-rollout spec same class). */
async function closeVisibleDialog(ft: FtGlobal, needle: string): Promise<void> {
  const open = await ft.evaluate<number>(
    `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => (d.textContent ?? '').includes(${JSON.stringify(needle)}) && d.getBoundingClientRect().height > 0).length)()`,
  );
  if (open > 0) {
    await ft.keyboard.press('Escape');
    await pollUntil(ft, `dialog ${needle} closed`, 10_000, async () => {
      const remaining = await ft.evaluate<number>(
        `(() => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => (d.textContent ?? '').includes(${JSON.stringify(needle)}) && d.getBoundingClientRect().height > 0).length)()`,
      );
      return remaining === 0;
    });
  }
}

async function seedGlobals(ft: FtGlobal): Promise<void> {
  // Counters reset per case; the HOOKS object is created once and preserved —
  // the mock installs forceApproveStale lazily onto whatever object exists
  // when a ReplDoc__ request fires, and remounts may serve everything from
  // the data-source cache without a new request (clearing hooks would orphan
  // the stale-marking cursor, same class as the telemetry tickTelemetry hook).
  await ft.evaluate(
    `(() => { window['${COUNTERS_KEY}'] = {}; window['${HOOKS_KEY}'] = window['${HOOKS_KEY}'] ?? {}; })()`,
  );
}

async function openO2(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedGlobals(ft);
  await ft.goto('/#/complex-pages/doc-hitl-inbox');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('HITL 审批收件箱页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'doc-hitl-inbox-root', 30_000);
  // Runtime scope (pagination page) survives the remount — normalize to page 1.
  const firstRow = ft.locator(`${CRUD_SEL} tbody tr`).first();
  const text = await firstRow.text({ timeoutMs: 15_000 });
  if (!text.includes(approvalNo(1))) {
    await clickRoleByName(ft, `${CRUD_SEL} [data-slot="table-pagination"]`, 'button', '1');
    await ft.expectWeb(firstRow).toContainText(approvalNo(1), { timeoutMs: 15_000 });
  }
  await ft.expectWeb(firstRow).toContainText(approvalNo(1), { timeoutMs: 15_000 });
}

async function hooksData(ft: FtGlobal): Promise<Record<string, unknown>> {
  return (await ft.evaluate(
    `(() => { return window['${HOOKS_KEY}'] ?? {}; })()`,
  )) as Record<string, unknown>;
}

async function endpointCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const calls = (await ft.evaluate(
    `(() => { return window['${COUNTERS_KEY}'] ?? {}; })()`,
  )) as Record<string, number>;
  return calls[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number, timeoutMs = 5_000): Promise<void> {
  await pollUntil(ft, `endpoint ${endpoint} >= ${atLeast}`, timeoutMs, async () => {
    return (await endpointCount(ft, endpoint)) >= atLeast;
  });
}

/** Index of the first `[role="dialog"]` whose textContent contains `text`. */
async function dialogIndexByText(ft: FtGlobal, text: string): Promise<number> {
  const idx = await ft.evaluate(
    `(() => { const ds = Array.from(document.querySelectorAll('[role="dialog"]')); return ds.findIndex((d) => (d.textContent || '').includes('${text}')); })()`,
  );
  if (typeof idx !== 'number' || idx < 0) throw new Error(`dialog containing ${JSON.stringify(text)} not found`);
  return idx;
}

/** Index of the first row under `rowsSelector` whose textContent contains `text`. */
async function rowIndexByText(ft: FtGlobal, rowsSelector: string, text: string): Promise<number> {
  const idx = await ft.evaluate(
    `(() => { const rows = Array.from(document.querySelectorAll('${rowsSelector}')); return rows.findIndex((r) => (r.textContent || '').includes('${text}')); })()`,
  );
  if (typeof idx !== 'number' || idx < 0) throw new Error(`row containing ${JSON.stringify(text)} not found`);
  return idx;
}

/** A sonner toast containing `text` is on screen. */
async function waitForToast(ft: FtGlobal, text: string, timeoutMs = 15_000): Promise<void> {
  await pollUntil(ft, `toast ${JSON.stringify(text)}`, timeoutMs, async () =>
    Boolean(
      await ft.evaluate(
        `(() => { return Array.from(document.querySelectorAll('[data-sonner-toast]')).some((t) => (t.textContent || '').includes('${text}')); })()`,
      ),
    ),
  );
}

/**
 * Click the first element with `role` (or plain button) under
 * `containerSelector` whose accessible name (aria-label or textContent,
 * trimmed, exact) equals `name`.
 * TODO(migrate-debt): evaluate fallback — the driver getByRole is
 * document-scoped only, so container-scoped role+name targeting goes through
 * a DOM walk with a real el.click() (React onClick contract preserved).
 */
async function clickRoleByName(ft: FtGlobal, containerSelector: string, role: string, name: string): Promise<void> {
  const clicked = await ft.evaluate(
    `(() => { const container = document.querySelector('${containerSelector}'); if (!container) return false; const nameOf = (el) => ((el.getAttribute('aria-label') || el.textContent || '')).trim(); const target = Array.from(container.querySelectorAll('[role="${role}"],button')).find((el) => nameOf(el) === '${name}'); if (!target) return false; target.click(); return true; })()`,
  );
  if (!clicked) throw new Error(`role ${role} named ${JSON.stringify(name)} not found under ${containerSelector}`);
}

/** Row click (outside the checkbox cell) opens the review dialog. */
async function openReview(ft: FtGlobal, n: number): Promise<ReturnType<FtGlobal['locator']>> {
  const rowsSel = `${CRUD_SEL} tbody tr`;
  const idx = await rowIndexByText(ft, rowsSel, approvalNo(n));
  // TODO(migrate-debt): nth(i).locator(child) drops the parent index in the
  // driver (child resolves against the first row) — the row cell is targeted
  // with a single :nth-child() selector instead.
  await ft.locator(`${CRUD_SEL} tbody tr:nth-child(${idx + 1}) td:nth-child(3)`).click();
  await pollUntil(ft, `review dialog ${approvalNo(n)}`, 10_000, async () => {
    try {
      await dialogIndexByText(ft, `审批详情 ${approvalNo(n)}`);
      return true;
    } catch {
      return false;
    }
  });
  const dialog = ft.locator('[role="dialog"]').nth(await dialogIndexByText(ft, `审批详情 ${approvalNo(n)}`));
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(dialog.locator('[data-testid="doc-hitl-inbox-review-meta"]')).toContainText('制单人', { timeoutMs: 10_000 });
  await ft.expectWeb(dialog.locator('[data-testid="doc-hitl-inbox-review-meta"]')).not.toContainText('制单人 -');
  return dialog;
}

async function forceApproveStale(ft: FtGlobal, key: string): Promise<void> {
  const applied = await ft.evaluate<boolean>(
    `(() => { const hooks = window['${HOOKS_KEY}']; if (hooks && typeof hooks.forceApproveStale === 'function') { hooks.forceApproveStale('${key}'); return true; } return false; })()`,
  );
  if (!applied) throw new Error(`forceApproveStale hook missing for ${key}`);
}

export default async function replicationDocHitlInbox(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // Case 1: 前置：crud 首页 10 行按剩余时限升序 + 9 字段表头集合 + inboxPage 计数
  await openO2(ft);

  const rowsSel = `${CRUD_SEL} tbody tr`;
  await ft.expectWeb(ft.locator(rowsSel)).toHaveCount(10, { timeoutMs: 15_000 });
  // Strength upgrade: the 10 approval numbers are asserted in strict
  // ascending-deadline order via an indexOf chain (old spec checked per-row
  // containment only).
  const allRowsText = String(
    await ft.evaluate(`(() => { return Array.from(document.querySelectorAll('${rowsSel}')).map((r) => (r.textContent || '')).join('|'); })()`),
  );
  let cursor = -1;
  for (let n = 1; n <= 10; n += 1) {
    cursor = allRowsText.indexOf(approvalNo(n), cursor + 1);
    if (cursor < 0) throw new Error(`approval numbers not in ascending deadline order, missing ${approvalNo(n)}`);
  }
  // Ascending deadline: row n shows ROUND(remainingSeconds / 60) minutes.
  await ft.expectWeb(ft.locator(rowsSel).nth(0)).toContainText(`${Math.round(remainingSeconds(1) / 60)} 分钟`);
  await ft.expectWeb(ft.locator(rowsSel).nth(9)).toContainText(`${Math.round(remainingSeconds(10) / 60)} 分钟`);

  const headerTexts = (await ft.evaluate(
    `(() => { return Array.from(document.querySelectorAll('${CRUD_SEL} thead th')).map((th) => (th.textContent || '').trim()); })()`,
  )) as string[];
  for (const header of HEADERS) {
    if (!headerTexts.includes(header)) throw new Error(`header ${header} missing, got ${JSON.stringify(headerTexts)}`);
  }
  await expectEndpointCall(ft, 'ReplDoc__inboxPage', 1);
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:preflight');

  // Case 2 (old 交互①): 跨页批量：页 1 勾 2 行 + 页 2 勾 1 行 → batch-bar
  // 「影响 3 行」→ batchApprove 载荷恰为所勾 3 键
  await openO2(ft);

  const checkboxes = ft.locator(`${CRUD_SEL} tbody [role="checkbox"]`);
  await ft.expectWeb(checkboxes.first()).toBeVisible({ timeoutMs: 10_000 });
  await clickCheckboxByIndex(ft, 0);
  // Per-click settle: the batch bar reflects each selection asynchronously;
  // asserting bar=1 then bar=2 BEFORE paginating isolates page-1 registration
  // from the cross-page merge (old spec had no intermediate check — added
  // strength).
  await pollUntil(ft, 'page-1 first selection lands in batch bar', 10_000, async () => {
    const barCount = await ft.evaluate<string | null>(
      `(() => { const bar = document.querySelector('[data-testid="doc-hitl-inbox-batch-bar"]'); return bar ? bar.getAttribute('data-count') : null; })()`,
    );
    return barCount === '1';
  });
  await clickCheckboxByIndex(ft, 1);
  await pollUntil(ft, 'page-1 second selection lands in batch bar', 10_000, async () => {
    const barCount = await ft.evaluate<string | null>(
      `(() => { const bar = document.querySelector('[data-testid="doc-hitl-inbox-batch-bar"]'); return bar ? bar.getAttribute('data-count') : null; })()`,
    );
    return barCount === '2';
  });

  await clickRoleByName(ft, `${CRUD_SEL} [data-slot="table-pagination"]`, 'button', '2');
  await ft.expectWeb(ft.locator(rowsSel).first()).toContainText(approvalNo(11), { timeoutMs: 15_000 });
  const page2Check = await ft.evaluate(
    `(() => { const row = document.querySelectorAll('${CRUD_SEL} tbody tr')[0]; const cb = row ? row.querySelector('[role="checkbox"]') : null; return { rowText: row ? (row.textContent || '').slice(0, 12) : null, checked: cb ? (cb.getAttribute('aria-checked') ?? cb.dataset.state ?? 'unknown') : null, cbCount: document.querySelectorAll('${CRUD_SEL} tbody [role="checkbox"]').length }; })()`,
  );
  if (!page2Check.rowText.startsWith(approvalNo(11)) || page2Check.cbCount < 1) {
    throw new Error(`page 2 not ready for selection: ${JSON.stringify(page2Check)}`);
  }
  await clickCheckboxByIndex(ft, 0);
  // keepOnPageChange merges the cross-page selection into the batch bar
  // asynchronously — poll until the row is checked AND the bar reflects all
  // three selections (2 from page 1 + this one) instead of a fixed sleep.
  let afterClick: { checked: string | null; barCount: string | null } | null = null;
  await pollUntil(
    ft,
    'page-2 checkbox + batch-bar merge (2 page-1 + 1 page-2 = 3)',
    10_000,
    async () => {
      afterClick = await ft.evaluate(
        `(() => { const row = document.querySelectorAll('${CRUD_SEL} tbody tr')[0]; const cb = row ? row.querySelector('[role="checkbox"]') : null; const bar = document.querySelector('[data-testid="doc-hitl-inbox-batch-bar"]'); return { checked: cb ? (cb.getAttribute('aria-checked') ?? cb.dataset.state ?? 'unknown') : null, barCount: bar ? bar.getAttribute('data-count') : null }; })()`,
      );
      return afterClick.checked === 'true' && afterClick.barCount === '3';
    },
  );
  if (!afterClick || afterClick.checked !== 'true' || afterClick.barCount !== '3') {
    throw new Error(`page-2 checkbox click did not register: ${JSON.stringify(afterClick)}`);
  }

  const bar = ft.getByTestId('doc-hitl-inbox-batch-bar');
  await ft.expectWeb(bar).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(bar).toHaveAttribute('data-count', '3');
  await ft.expectWeb(bar).toContainText('批量通过：影响 3 行');

  await ft.getByTestId('doc-hitl-inbox-batch-approve').click();
  await waitForToast(ft, '批量通过完成：通过 3 行，跳过 0 行');
  await expectEndpointCall(ft, 'ReplDoc__batchApprove', 1);
  const body = (await hooksData(ft)).lastBatchApproveBody as { approvalNos?: string[] };
  const got = [...(body?.approvalNos ?? [])].sort();
  const want = [approvalNo(1), approvalNo(2), approvalNo(11)].sort();
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    throw new Error(`batchApprove payload should be exactly ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  }
  // R1 parity (P1-MA3.6-001): the toast's promised write-back must be visible
  // — the batch-approved page-1 rows flip their 审批状态 badge to 已批准 and
  // the selection clears (batch bar disappears), not just a toast.
  await clickRoleByName(ft, `${CRUD_SEL} [data-slot="table-pagination"]`, 'button', '1');
  await ft.expectWeb(ft.locator(`${CRUD_SEL} tbody tr`).first()).toContainText(approvalNo(1), { timeoutMs: 15_000 });
  await pollUntil(ft, 'rows 1/2 flip to 已批准 after batch toast', 15_000, async () => {
    const states = (await ft.evaluate(
      `(() => { const rows = Array.from(document.querySelectorAll('${CRUD_SEL} tbody tr')); const pick = (no) => (rows.find((r) => (r.textContent || '').includes(no))?.textContent || ''); return [pick('${approvalNo(1)}').includes('已批准'), pick('${approvalNo(2)}').includes('已批准')]; })()`,
    )) as boolean[];
    return Array.isArray(states) && states[0] === true && states[1] === true;
  });
  await pollUntil(ft, 'batch bar cleared after batch approve', 10_000, async () =>
    Boolean(
      await ft.evaluate(
        `(() => { const el = document.querySelector('[data-testid="doc-hitl-inbox-batch-bar"]'); return !el || el.getBoundingClientRect().height === 0; })()`,
      ),
    ),
  );
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:cross-page-batch');

  // Case 3 (old 交互⑤): HITL 卡：pending data-requires-approval → approve →
  // approve +1（source=hitl）→ 卡片转 approved。Session-shape adaptation: the
  // batch case (old 交互①) already decided rows 1/2/11 (old spec used a fresh
  // page per test), and the HITL card is fixture-generic per row — this case
  // runs on row 6 (undecided, untouched by any other case; row 5 is the SoD fixture row) instead of row 1.
  await openO2(ft);
  const hitlDialog = await openReview(ft, 6);

  const card = hitlDialog.locator('[data-testid="doc-hitl-inbox-hitl-card"]');
  await ft.expectWeb(card).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(card).toHaveAttribute('data-requires-approval', '');
  await ft.expectWeb(card).toHaveAttribute('data-approval', 'pending');

  await hitlDialog.locator('[data-slot="ai-tool-call-approve"]').click();
  await waitForToast(ft, 'HITL 批准已提交');
  await expectEndpointCall(ft, 'ReplDoc__approve', 1);
  const hitlHooks = (await hooksData(ft)) as { lastApproveBody?: { approvalNo?: string; source?: string } };
  if (hitlHooks.lastApproveBody?.approvalNo !== approvalNo(6) || hitlHooks.lastApproveBody?.source !== 'hitl') {
    throw new Error(`lastApproveBody should be source=hitl for ${approvalNo(6)}, got ${JSON.stringify(hitlHooks.lastApproveBody)}`);
  }
  await ft.expectWeb(card).toHaveAttribute('data-approval', 'approved', { timeoutMs: 10_000 });
  await ft.expectWeb(card).not.toHaveAttribute('data-requires-approval');
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:hitl-card');
  await closeVisibleDialog(ft, `审批详情 ${approvalNo(6)}`);
  // R1 parity (P1-MA3.6-001): the HITL approve refreshes the crud behind the
  // dialog — row 6's 审批状态 badge must read 已批准, not stay 待审批.
  await pollUntil(ft, 'row 6 flips to 已批准 after HITL approve', 15_000, async () =>
    Boolean(
      await ft.evaluate(
        `(() => { const row = Array.from(document.querySelectorAll('${CRUD_SEL} tbody tr')).find((r) => (r.textContent || '').includes('${approvalNo(6)}')); return !!row && (row.textContent || '').includes('已批准'); })()`,
      ),
    ),
  );

  // Case 4 (old 交互④): 三视图：字段对照行数 = fieldDiffs、tree 节点数 =
  // diffTree、json-view 含 rawRequest 键
  await openO2(ft);
  // R1 parity persistence (P1-MA3.6-001): decisions survive the hash-route
  // remount (fresh inboxPage served from the same mock session closure) —
  // rows 1/2/6 read 已批准 while the untouched row 3 stays 待审批.
  await pollUntil(ft, 'decisions persist across remount', 15_000, async () => {
    const states = (await ft.evaluate(
      `(() => { const rows = Array.from(document.querySelectorAll('${CRUD_SEL} tbody tr')); const pick = (no) => (rows.find((r) => (r.textContent || '').includes(no))?.textContent || ''); return [pick('${approvalNo(1)}').includes('已批准'), pick('${approvalNo(2)}').includes('已批准'), pick('${approvalNo(6)}').includes('已批准'), pick('${approvalNo(3)}').includes('待审批')]; })()`,
    )) as boolean[];
    return Array.isArray(states) && states.every((s) => s === true);
  });
  const diffDialog = await openReview(ft, 1);

  await ft.expectWeb(diffDialog.locator('[data-testid="doc-hitl-inbox-diff-fields"]').locator('tbody tr')).toHaveCount(FIELD_DIFFS);
  await ft.expectWeb(diffDialog.locator('[data-testid="doc-hitl-inbox-diff-fields"]')).toContainText('contact.phone');

  // TODO(migrate-debt): evaluate fallback (dialog-scoped tab targeting — the
  // driver getByRole cannot scope to a dialog container).
  await clickRoleByName(ft, '[role="dialog"]', 'tab', '变更树');
  const tree = diffDialog.locator('[data-testid="doc-hitl-inbox-diff-tree"]');
  await ft.expectWeb(tree).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(tree.locator('[role="treeitem"]')).toHaveCount(DIFF_TREE_NODES);
  await ft.expectWeb(tree).toContainText('phone：021-5566 7788 → 021-6677 8899');

  await clickRoleByName(ft, '[role="dialog"]', 'tab', '原始请求');
  const json = diffDialog.locator('[data-testid="doc-hitl-inbox-diff-json"]');
  await ft.expectWeb(json).toBeVisible({ timeoutMs: 10_000 });
  for (const key of ['method', 'path', 'bizKey', 'body']) {
    await ft.expectWeb(json).toContainText(key);
  }
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:diff-views');
  await closeVisibleDialog(ft, `审批详情 ${approvalNo(1)}`);

  // Case 5 (old 交互②): staleness：forceApproveStale → 横幅可见 + 批准
  // disabled → 兜底直调 → REPL_DOC_STALE_DECISION。Session-shape adaptation:
  // row 2 已被批量 case 审批且已决行不渲染 staleness 横幅——换到未被任何
  // case 触碰的 row 7（staleness 标记按 approvalNo 独立生效）。
  await openO2(ft);

  await forceApproveStale(ft, approvalNo(7));
  const staleDialog = await openReview(ft, 7);

  await ft.expectWeb(staleDialog.locator('[data-testid="doc-hitl-inbox-staleness-alert"]')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(staleDialog.locator('[data-testid="doc-hitl-inbox-approve-btn"]')).toBeDisabled();

  await staleDialog.locator('[data-testid="doc-hitl-inbox-approve-bypass"]').click();
  await waitForToast(ft, '审批被拒绝（REPL_DOC_STALE_DECISION）');
  const staleHooks = (await hooksData(ft)) as { lastApproveBody?: { approvalNo?: string; source?: string } };
  if (staleHooks.lastApproveBody?.approvalNo !== approvalNo(7) || staleHooks.lastApproveBody?.source !== 'bypass') {
    throw new Error(`lastApproveBody should be {approvalNo:${approvalNo(7)}, source:bypass}, got ${JSON.stringify(staleHooks.lastApproveBody)}`);
  }
  await ft.expectWeb(staleDialog).toBeVisible();
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:staleness-bypass');
  await closeVisibleDialog(ft, `审批详情 ${approvalNo(7)}`);

  // Case 6 (old 交互③): 驳回意见必填：空意见前端拦截（reject 计数 0）→ 填写
  // → reject +1 + 载荷意见 + dialog 关闭
  await openO2(ft);
  const rejectDialog = await openReview(ft, 3);

  await rejectDialog.locator('[data-testid="doc-hitl-inbox-reject-btn"]').click();
  // Required rule blocks before any request (plan 819 P1: deterministic
  // field-error evidence instead of a bare negative wait).
  await ft.expectWeb(rejectDialog.locator('[data-testid="doc-hitl-inbox-opinion"]').locator('[data-slot="field-error"]')).toBeVisible({
    timeoutMs: 10_000,
  });
  if ((await endpointCount(ft, 'ReplDoc__reject')) !== 0) {
    throw new Error('reject endpoint must not be called while the required opinion blocks the submit');
  }
  await ft.expectWeb(rejectDialog).toBeVisible();

  await rejectDialog.locator('[data-testid="doc-hitl-inbox-opinion"]').locator('textarea').fill('收款账户无开户证明，退回补件');
  await rejectDialog.locator('[data-testid="doc-hitl-inbox-reject-btn"]').click();
  await waitForToast(ft, '已驳回');
  await expectEndpointCall(ft, 'ReplDoc__reject', 1);
  const rejectHooks = (await hooksData(ft)) as { lastRejectBody?: { approvalNo?: string; opinion?: string } };
  if (rejectHooks.lastRejectBody?.approvalNo !== approvalNo(3) || rejectHooks.lastRejectBody?.opinion !== '收款账户无开户证明，退回补件') {
    throw new Error(`lastRejectBody mismatch: ${JSON.stringify(rejectHooks.lastRejectBody)}`);
  }
  await ft.expectWeb(ft.locator('[role="dialog"]')).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:reject-required');

  // Case 7 (old 交互⑤b): SoD：制单人 = 审核人 → 批准 → REPL_DOC_SOD_VIOLATION
  // toast，dialog 停留
  await openO2(ft);
  const sodDialog = await openReview(ft, SOD_ROW);

  await sodDialog.locator('[data-testid="doc-hitl-inbox-approve-btn"]').click();
  await waitForToast(ft, '审批被拒绝（REPL_DOC_SOD_VIOLATION）');
  await ft.expectWeb(sodDialog).toBeVisible();
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:sod-violation');
  await closeVisibleDialog(ft, `审批详情 ${approvalNo(SOD_ROW)}`);

  // Case 8 (old focus ①): 审批 dialog 焦点落入、Esc 关闭后焦点回文档
  await openO2(ft);
  await openReview(ft, 1);

  await pollUntil(ft, 'focus lands inside dialog', 10_000, async () =>
    Boolean(
      await ft.evaluate(
        `(() => { const ds = document.querySelectorAll('[role="dialog"]'); const top = ds[ds.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
      ),
    ),
  );

  await ft.keyboard.press('Escape');
  await ft.expectWeb(ft.locator('[role="dialog"]')).toHaveCount(0, { timeoutMs: 10_000 });
  // Strength upgrade: focus returns into the page root (old spec only
  // asserted activeElement !== document.body).
  const focusBack = (await ft.evaluate(
    `(() => { const active = document.activeElement; const root = document.querySelector('[data-testid="doc-hitl-inbox-root"]'); return !!active && active !== document.body && !!root && (root === active || root.contains(active)); })()`,
  )) as boolean;
  if (!focusBack) throw new Error('after Esc, focus must return into the page root');
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:focus-dialog');

  // Case 9 (old focus ②): staleness 场景：焦点落入 dialog 且不在禁用的批准按
  // 钮，Tab 链跳过批准
  await openO2(ft);
  await forceApproveStale(ft, approvalNo(4));
  const tabDialog = await openReview(ft, 4);
  await ft.expectWeb(tabDialog.locator('[data-testid="doc-hitl-inbox-approve-btn"]')).toBeDisabled();

  const activeTestidExpr = `(() => { const ds = document.querySelectorAll('[role="dialog"]'); const top = ds[ds.length - 1]; const active = document.activeElement; if (!top || !active || !top.contains(active)) return 'outside'; const el = active.closest('[data-testid]'); return el ? el.getAttribute('data-testid') : active.tagName; })()`;

  const landed = String(await ft.evaluate(activeTestidExpr));
  if (landed === 'outside') throw new Error('focus must land inside the dialog');
  if (landed === 'doc-hitl-inbox-approve-btn') throw new Error('focus must not land on the disabled approve button');
  // The pending ai-tool-call card cycles Tab within its own approve/reject
  // actions by design (a11y §7 P3, Esc releases) — walk the chain from the
  // opinion textarea, after the card: the disabled approve button is never
  // focused while the reject button is reachable.
  // TODO(migrate-debt): evaluate fallback (locator.focus() has no driver
  // equivalent; programmatic focus via ft.evaluate per cron-editor precedent).
  const opinionSel = '[data-testid="doc-hitl-inbox-opinion"] textarea';
  let focused = false;
  for (let i = 0; i < 10 && !focused; i += 1) {
    await ft.evaluate(
      `(() => { const el = document.querySelector('${opinionSel}'); if (el) el.focus(); })()`,
    );
    focused = Boolean(
      await ft.evaluate(`(() => { const el = document.querySelector('${opinionSel}'); return !!el && document.activeElement === el; })()`),
    );
    if (!focused) await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!focused) throw new Error('could not focus the opinion textarea');
  const visited = new Set<string>();
  for (let i = 0; i < 6; i += 1) {
    await ft.keyboard.press('Tab');
    visited.add(String(await ft.evaluate(activeTestidExpr)));
  }
  if (visited.has('doc-hitl-inbox-approve-btn')) throw new Error('Tab chain must skip the disabled approve button');
  if (!visited.has('doc-hitl-inbox-reject-btn')) throw new Error('Tab chain must reach the reject button');
  await expectNoPageErrors(ft, 'replication-doc-hitl-inbox:focus-tab-chain');

  return { cases: 9 };
}
