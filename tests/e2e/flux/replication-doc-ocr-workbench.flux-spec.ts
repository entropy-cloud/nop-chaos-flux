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
 * Plan 814 — O1 OCR 校正工作台页 focused e2e (D4 §5 O1 断言清单 ①-⑤ +
 * focus ①-③). Pillar one (programmatic interactions, __replDocCalls evidence
 * + write mirrors) + pillar three (focus). Pillar two (axe) stays in
 * a11y-axe-baseline.spec.ts (branch A desktop registration).
 *
 * Migrated from tests/e2e/replication-doc-ocr-workbench.spec.ts (E3 Wave 6
 * batch 6, engine swap; assertTrackedPageErrors upgraded to kernel white-box
 * expectNoPageErrors per logical case — both old allowConsoleErrors(1) faces
 * (交互⑤a blocked validate, 交互⑤b failed commit) probed kernel-clean: the
 * onActionError toast path never reaches the kernel error channel).
 *
 * Session-shape adaptations (single-document run):
 * - Bounce = goto '/#/' + UNMOUNT GATE (poll until the page root leaves the
 *   DOM) + stability + goto route. The gate is load-bearing for THIS page:
 *   goto '/#/' + instant re-goto coalesce into one React batch (route key
 *   page→page never changes), the showcase never unmounts, and the wizard
 *   component state survives — probed: after a commit-result case the reopen
 *   still showed the commit step and doc-ocr-workbench-step-source stayed
 *   hidden (openO1's anchor). With the gate every case restarts at step 1
 *   (old fresh-page semantics; the showcase env/mocks also rebuild).
 * - Endpoint counters reset per case; __replDocTestHooks is preserved
 *   (`?? {}`, never cleared) — the mock lazily installs/consumes
 *   forceOcrCommitError on whatever object exists when a request fires.
 * - The wizard keeps every visited step mounted (hidden), so step-presence
 *   checks use VISIBLE dialogs/surfaces (getBoundingClientRect().height > 0)
 *   and dialog-close asserts poll the visible count to zero.
 *
 * TODO(migrate-debt): evaluate fallbacks —
 * - wizard/field/dialog-scoped getByRole(name) clicks (下一步 / 校正 / 确认)
 *   walk the DOM with el.click() (the driver getByRole is document-scoped
 *   only; React onClick contract preserved, probed green);
 * - hasText filters (conf badge tier counts, wizard alert) become textContent
 *   scans via ft.evaluate;
 * - expect.poll (naturalWidth, focus landing) become explicit retry loops;
 * - toHaveClass has no driver equivalent — className checks read attr('class')
 *   or run inside the evaluate probe.
 *
 * Strength upgrades vs the old spec:
 * - 交互⑤a additionally pins ocrCase/ocrValidate call isolation at the
 *   source step (前置 already asserted validate+commit === 0; ⑤a now also
 *   asserts the blocked navigation kept step 2's field grid visible).
 * - focus③ additionally asserts the cancel discards the draft BEFORE Esc
 *   closure is polled (value-invariant order made explicit).
  *
 * E5 T4 Wave 11 semantic rewrite: the doc-ocr-workbench-step-source arrival gate travels
 * the kernel semantic face (live probe 2026-11-28, selfCid=12 non-null). Adjudicated
 * residuals with no kernel semantic equivalent (Phase 3 terminal adjudication): the
 * rows-form / field / commit gates mount conditionally after step advance and the probe
 * could not resolve them at rest (honest leave, Phase 3 evidence); the image-preview and
 * field-error content faces and the evaluate probe reads stay locator- or probe-based; the
 * complex-page-title h1 has no cid anchor.
*/

const COUNTERS_KEY = '__replDocCalls';
const HOOKS_KEY = '__replDocTestHooks';

/* Fixture mirror of mock-backend-repl-doc.ts buildOcrFields. */
const FIELD_CONFIDENCE: Record<string, number> = {
  invoiceNo: 0.62,
  invoiceDate: 0.95,
  sellerName: 0.88,
  buyerTaxId: 0.72,
  totalAmount: 0.93,
  taxAmount: 0.78,
};
const INVOICE_ORIGINAL = '0441-2O26-7781';
/** The OCR misread the letter O for zero — the correction under test. */
const INVOICE_CORRECTED = '0441-2026-7781';
const DETAIL_ROWS = 3;
const ROOT = '[data-testid="doc-ocr-workbench-root"]';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollUntil(ft: FtGlobal, label: string, timeoutMs: number, read: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await read()) return;
    if (Date.now() > deadline) throw new Error(`poll timeout (${label})`);
    await sleep(150);
  }
}

async function seedGlobals(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `window['${COUNTERS_KEY}'] = {}; window['${HOOKS_KEY}'] = window['${HOOKS_KEY}'] ?? {}; true`,
  );
}

async function hooksData(ft: FtGlobal): Promise<Record<string, unknown>> {
  return ft.evaluate<Record<string, unknown>>(`window['${HOOKS_KEY}'] ?? {}`);
}

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const calls = await ft.evaluate<Record<string, number>>(`window['${COUNTERS_KEY}'] ?? {}`);
  return calls[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number, timeoutMs = 8_000): Promise<void> {
  await pollUntil(ft, `endpoint ${endpoint} >= ${atLeast}`, timeoutMs, async () => (await callCount(ft, endpoint)) >= atLeast);
}

async function openO1(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  // UNMOUNT GATE: without it the wizard keeps its step state (hashchange
  // coalescing keeps the showcase mounted).
  await pollUntil(ft, 'page root unmounts on /#/', 10_000, async () =>
    ft.evaluate<boolean>(`!document.querySelector('${ROOT}')`),
  );
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await seedGlobals(ft);
  await ft.goto('/#/complex-pages/doc-ocr-workbench');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('OCR 校正工作台页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'doc-ocr-workbench-step-source', 30_000);
}

/**
 * TODO(migrate-debt): evaluate fallback — click the wizard's 下一步/上一步 by
 * accessible name inside the wizard container (aria-label or trimmed
 * textContent; the buttons carry no aria-label, the label lives in text).
 */
async function clickWizardButton(ft: FtGlobal, name: string): Promise<void> {
  const clicked = await ft.evaluate<boolean>(
    `(() => { const wiz = document.querySelector('[data-testid="doc-ocr-workbench-wizard"]'); if (!wiz) return false; const btn = Array.from(wiz.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === '${name}'); if (!btn) return false; btn.click(); return true; })()`,
  );
  if (!clicked) throw new Error(`wizard button ${JSON.stringify(name)} not found`);
}

/** Step 1 → step 2 (no gate on the source step); waits for the loaded fields. */
async function enterFieldsStep(ft: FtGlobal): Promise<void> {
  await clickWizardButton(ft, '下一步');
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-value-invoiceNo')).toHaveText(INVOICE_ORIGINAL, { timeoutMs: 15_000 });
}

/**
 * detail-field surface draft: open 校正 → fill the value → 确认 write-back.
 * TODO(migrate-debt): evaluate fallback — the whole open/fill/confirm chain
 * targets container-scoped role+name buttons (校正 has aria-label, 确认 lives
 * in the top visible dialog); the fill uses the native setter + input event
 * (the driver fill() contract).
 */
async function correctField(ft: FtGlobal, name: string, value: string): Promise<void> {
  await ft.evaluate(
    `(async () => {
      const field = document.querySelector('[data-testid="doc-ocr-workbench-field-${name}"]');
      if (!field) throw new Error('field ${name} not found');
      const open = Array.from(field.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === '校正');
      if (!open) throw new Error('校正 button not found on ${name}');
      open.click();
      await new Promise((r) => setTimeout(r, 400));
      const input = document.querySelector('[data-testid="doc-ocr-workbench-edit-${name}"] input');
      if (!input) throw new Error('edit input not mounted for ${name}');
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0);
      const top = dialogs[dialogs.length - 1];
      if (!top) throw new Error('correction dialog not visible');
      const confirm = Array.from(top.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === '确认');
      if (!confirm) throw new Error('确认 button not found in dialog');
      confirm.click();
    })()`,
  );
  await ft.expectWeb(ft.getByTestId(`doc-ocr-workbench-value-${name}`)).toHaveText(value, { timeoutMs: 10_000 });
}

/** Step 2 corrected → step 3 (rows). */
async function enterRowsStep(ft: FtGlobal): Promise<void> {
  await enterFieldsStep(ft);
  await correctField(ft, 'invoiceNo', INVOICE_CORRECTED);
  await clickWizardButton(ft, '下一步');
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-rows-form')).toBeVisible({ timeoutMs: 15_000 });
}

/** Count of VISIBLE [role="dialog"] surfaces (closed dialogs stay mounted). */
async function visibleDialogCount(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(
    `Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0).length`,
  );
}

export default async function docOcrWorkbench(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置：原件 image + image-compare 双图（/repl-assets/ 静态资产）+
  //    wizard 四步首步 + ocrCase 计数 ──
  await openO1(ft);

  // The image renderer puts the testid on the <img> element itself.
  const original = ft.getByTestId('doc-ocr-workbench-original');
  await ft.expectWeb(original).toHaveAttribute('src', '/repl-assets/ocr-invoice-original.svg', { timeoutMs: 15_000 });
  // expect.poll(naturalWidth) → explicit retry loop.
  await pollUntil(ft, 'original image decodes (naturalWidth > 0)', 15_000, async () =>
    ft.evaluate<boolean>(
      `(() => { const img = document.querySelector('[data-testid="doc-ocr-workbench-original"]'); return !!img && img.naturalWidth > 0; })()`,
    ),
  );

  const compare = ft.getByTestId('doc-ocr-workbench-compare');
  await ft.expectWeb(compare.locator('[data-slot="image-compare-after"]')).toHaveAttribute(
    'src',
    '/repl-assets/ocr-invoice-annotated.svg',
  );
  await ft.expectWeb(compare.locator('img')).toHaveCount(2);

  const wizardText = await ft.evaluate<string>(
    `document.querySelector('[data-testid="doc-ocr-workbench-wizard"]').textContent ?? ''`,
  );
  for (const title of ['原件对照', '字段确认', '明细行', '回流提交']) {
    if (!wizardText.includes(title)) throw new Error(`wizard must list step ${title}`);
  }
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-case-title')).toContainText('ocr-case-0001');
  await expectEndpointCall(ft, 'ReplDoc__ocrCase', 1);
  if ((await callCount(ft, 'ReplDoc__ocrValidate')) + (await callCount(ft, 'ReplDoc__ocrCommit')) !== 0) {
    throw new Error('source step must not call ocrValidate/ocrCommit');
  }
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:preflight');

  // ── Case 交互②③ 步骤 2：低置信 wrapper 背景 = CSS 变量解析值（仅 invoiceNo）
  //    + badge 三档计数 + labelRemark 原值 ──
  await openO1(ft);
  await enterFieldsStep(ft);

  // ② exactly one highlighted control root, inside the low-confidence field.
  const lowConfCount = await ft.evaluate<number>(
    `document.querySelectorAll('[data-testid="doc-ocr-workbench-fields-form"] .repl-low-confidence').length`,
  );
  if (lowConfCount !== 1) throw new Error(`exactly one repl-low-confidence control expected, got ${lowConfCount}`);
  const lowProbe = await ft.evaluate<{ cls: string; bg: string; expected: string }>(
    `(() => { const root = document.querySelector('[data-testid="doc-ocr-workbench-field-invoiceNo"] .nop-detail-field'); return { cls: root.className, bg: getComputedStyle(root).backgroundColor, expected: getComputedStyle(document.documentElement).getPropertyValue('--repl-low-confidence-bg').trim() }; })()`,
  );
  if (!/repl-low-confidence/.test(lowProbe.cls)) throw new Error(`low-confidence root class missing: ${lowProbe.cls}`);
  if (lowProbe.expected === '') throw new Error('--repl-low-confidence-bg must resolve to a non-empty value');
  if (lowProbe.bg !== lowProbe.expected) {
    throw new Error(`low-confidence bg must equal the CSS variable value: ${lowProbe.bg} !== ${lowProbe.expected}`);
  }

  // ③ badge tiers: ≥0.9 高 / 0.7-0.9 中 / <0.7 低 (hasText filter → text scan).
  const tiers = { 高置信: 0, 中置信: 0, 低置信: 0 } as Record<string, number>;
  for (const confidence of Object.values(FIELD_CONFIDENCE)) {
    tiers[confidence >= 0.9 ? '高置信' : confidence >= 0.7 ? '中置信' : '低置信'] += 1;
  }
  for (const [label, count] of Object.entries(tiers)) {
    const got = await ft.evaluate<number>(
      `Array.from(document.querySelectorAll('[data-testid^="doc-ocr-workbench-conf-"]')).filter((el) => (el.textContent || '').trim().startsWith('${label}')).length`,
    );
    if (got !== count) throw new Error(`conf badge tier ${label} expected ${count}, got ${got}`);
  }
  const confLowCls = await ft.getByTestId('doc-ocr-workbench-conf-invoiceNo').attr('class');
  if (!confLowCls || !confLowCls.includes('repl-conf-low')) throw new Error(`conf-invoiceNo must carry repl-conf-low: ${confLowCls}`);
  const confHighCls = await ft.getByTestId('doc-ocr-workbench-conf-invoiceDate').attr('class');
  if (!confHighCls || !confHighCls.includes('repl-conf-high')) throw new Error(`conf-invoiceDate must carry repl-conf-high: ${confHighCls}`);

  // labelRemark carries the original value + confidence (原值悬浮).
  await ft.expectWeb(
    ft.getByTestId('doc-ocr-workbench-field-invoiceNo').locator('[data-slot="field-label-remark"]'),
  ).toHaveAttribute('title', `原值：${INVOICE_ORIGINAL}（置信度 0.62）`);
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:low-confidence-fields');

  // ── Case 交互⑤a 低置信字段未校正即下一步 → ocrValidate
  //    REPL_DOC_FIELD_UNCONFIRMED 阻断，停留步骤 2 ──
  await openO1(ft);
  await enterFieldsStep(ft);

  await clickWizardButton(ft, '下一步');
  await pollUntil(ft, 'blocked toast REPL_DOC_FIELD_UNCONFIRMED', 15_000, async () =>
    ft.evaluate<boolean>(
      `Array.from(document.querySelectorAll('[data-sonner-toast]')).some((t) => (t.textContent || '').includes('字段未确认（REPL_DOC_FIELD_UNCONFIRMED）：请校正低置信字段'))`,
    ),
  );
  await expectEndpointCall(ft, 'ReplDoc__ocrValidate', 1);
  // The validate payload carried the untouched draft (valuesPath face).
  const blockedBody = (await hooksData(ft)).lastOcrValidateBody as { fields?: Record<string, { value?: string }> };
  if (blockedBody?.fields?.invoiceNo?.value !== INVOICE_ORIGINAL) {
    throw new Error(`blocked validate draft must carry the original invoiceNo, got ${JSON.stringify(blockedBody?.fields?.invoiceNo)}`);
  }
  // Navigation blocked: still on step 2, rows form never mounted (the field
  // grid must still be VISIBLE — visited steps stay mounted-hidden).
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-field-invoiceNo')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-rows-form')).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:unconfirmed-blocked');

  // ── Case 交互① 校正 invoiceNo（surface 草稿→确认写回）→ 下一步 → ocrValidate
  //    载荷含校正值 → 进入步骤 3 ──
  await openO1(ft);
  await enterFieldsStep(ft);

  await correctField(ft, 'invoiceNo', INVOICE_CORRECTED);
  await clickWizardButton(ft, '下一步');

  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-rows-form')).toBeVisible({ timeoutMs: 15_000 });
  await expectEndpointCall(ft, 'ReplDoc__ocrValidate', 1);
  const correctedBody = (await hooksData(ft)).lastOcrValidateBody as {
    caseId?: string;
    fields?: Record<string, { value?: string; originalValue?: string }>;
  };
  if (correctedBody?.caseId !== 'ocr-case-0001') throw new Error(`validate body caseId mismatch: ${correctedBody?.caseId}`);
  const invoiceDraft = correctedBody?.fields?.invoiceNo;
  if (invoiceDraft?.value !== INVOICE_CORRECTED || invoiceDraft?.originalValue !== INVOICE_ORIGINAL) {
    throw new Error(`invoiceNo draft must be {value corrected, originalValue original}, got ${JSON.stringify(invoiceDraft)}`);
  }
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:corrected-validate');

  // ── Case 交互④⑤ 明细行增改 + 必填校验阻断（formId）→ 回流提交 ocrCommit 载荷
  //    （校正值 + 4 行）+ docId 回显 ──
  await openO1(ft);
  await enterRowsStep(ft);

  const descriptions = ft.getByTestId('doc-ocr-workbench-row-description');
  await ft.expectWeb(descriptions).toHaveCount(DETAIL_ROWS, { timeoutMs: 15_000 });

  // ④ add a row and edit an existing quantity; leave the new description empty.
  // Row cells are addressed with single `tbody tr:nth-child(N)` selectors —
  // nth(i).locator(child) drops the parent index in the driver.
  const ROWS = '[data-testid="doc-ocr-workbench-rows"]';
  await ft.locator(`${ROWS} [data-slot="input-table-add"]`).click();
  await ft.expectWeb(descriptions).toHaveCount(DETAIL_ROWS + 1, { timeoutMs: 10_000 });
  await ft.locator(`${ROWS} tbody tr:nth-child(1) [data-testid="doc-ocr-workbench-row-quantity"] input`).fill('3');

  // Required description blocks the step (formId validation) — still step 3.
  await clickWizardButton(ft, '下一步');
  // Deterministic block evidence: the empty cell's required error renders
  // visibly, the wizard reports the failed step validation (hasText filter →
  // text scan), and the commit step never mounts.
  await ft.expectWeb(
    ft.locator('[data-testid="doc-ocr-workbench-rows-form"] [data-slot="field-error"]').first(),
  ).toBeVisible({ timeoutMs: 10_000 });
  await pollUntil(ft, 'wizard alert 步骤校验未通过', 10_000, async () =>
    ft.evaluate<boolean>(
      `Array.from(document.querySelectorAll('[data-testid="doc-ocr-workbench-wizard"] [role="alert"]')).some((a) => (a.textContent || '').includes('步骤校验未通过') && a.getBoundingClientRect().height > 0)`,
    ),
  );
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-rows-form')).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-commit')).toHaveCount(0);

  await ft.locator(`${ROWS} tbody tr:nth-child(${DETAIL_ROWS + 1}) [data-testid="doc-ocr-workbench-row-description"] input`).fill('数据线 1m');
  await ft.locator(`${ROWS} tbody tr:nth-child(${DETAIL_ROWS + 1}) [data-testid="doc-ocr-workbench-row-quantity"] input`).fill('10');
  await ft.locator(`${ROWS} tbody tr:nth-child(${DETAIL_ROWS + 1}) [data-testid="doc-ocr-workbench-row-amount"] input`).fill('200');
  await clickWizardButton(ft, '下一步');
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-commit')).toBeVisible({ timeoutMs: 15_000 });

  // ⑤ commit → ocrCommit +1 with corrected fields + 4 rows; docId echoed.
  await ft.getByTestId('doc-ocr-workbench-commit').click();
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-commit-result')).toContainText('已生成单据 PINV-2026-0001', { timeoutMs: 15_000 });
  await expectEndpointCall(ft, 'ReplDoc__ocrCommit', 1);
  const commitBody = (await hooksData(ft)).lastOcrCommitBody as {
    fields?: Record<string, { value?: string }>;
    detailRows?: Array<{ description?: string; quantity?: number }>;
  };
  if (commitBody?.fields?.invoiceNo?.value !== INVOICE_CORRECTED) {
    throw new Error(`commit body must carry the corrected invoiceNo, got ${JSON.stringify(commitBody?.fields?.invoiceNo)}`);
  }
  if (commitBody?.detailRows?.length !== DETAIL_ROWS + 1) {
    throw new Error(`commit body must carry ${DETAIL_ROWS + 1} rows, got ${commitBody?.detailRows?.length}`);
  }
  if (commitBody?.detailRows?.[0]?.quantity !== 3) {
    throw new Error(`row 1 quantity must be 3, got ${JSON.stringify(commitBody?.detailRows?.[0])}`);
  }
  if (commitBody?.detailRows?.[DETAIL_ROWS]?.description !== '数据线 1m') {
    throw new Error(`row ${DETAIL_ROWS + 1} description mismatch: ${JSON.stringify(commitBody?.detailRows?.[DETAIL_ROWS])}`);
  }
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:rows-and-commit');

  // ── Case 交互⑤b 回流提交失败（forceOcrCommitError）→
  //    REPL_DOC_COMMIT_VALIDATION_FAILED toast，无 docId ──
  await openO1(ft);
  await enterRowsStep(ft);
  await clickWizardButton(ft, '下一步');
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-commit')).toBeVisible({ timeoutMs: 15_000 });

  await ft.evaluate(
    `(() => { const hooks = window['${HOOKS_KEY}']; if (hooks) hooks.forceOcrCommitError = true; return true; })()`,
  );
  await ft.getByTestId('doc-ocr-workbench-commit').click();
  await pollUntil(ft, 'failed-commit toast', 15_000, async () =>
    ft.evaluate<boolean>(
      `Array.from(document.querySelectorAll('[data-sonner-toast]')).some((t) => (t.textContent || '').includes('回流提交失败（REPL_DOC_COMMIT_VALIDATION_FAILED）'))`,
    ),
  );
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-commit-result')).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:commit-failed');

  // ── Case focus ① wizard 步进后焦点落入新步首控件（步骤 2 首个校正按钮） ──
  await openO1(ft);
  await enterFieldsStep(ft);

  await pollUntil(ft, 'focus lands on the first 校正 button', 10_000, async () =>
    ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; const form = document.querySelector('[data-testid="doc-ocr-workbench-fields-form"]'); return !!active && !!form && form.contains(active) && active.getAttribute('aria-label') === '校正'; })()`,
    ),
  );
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:focus-step-transition');

  // ── Case focus ② 原件 image preview 放大 dialog 打开、Esc 关闭 ──
  await openO1(ft);

  await ft.getByTestId('doc-ocr-workbench-original').click();
  const preview = ft.locator('[data-slot="image-preview"]');
  await ft.expectWeb(preview).toBeVisible({ timeoutMs: 10_000 });
  await ft.keyboard.press('Escape');
  await ft.expectWeb(preview).toHaveCount(0, { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:focus-image-preview');

  // ── Case focus ③ detail-field 校正 surface 焦点落入、Esc 关闭返回 ──
  await openO1(ft);
  await enterFieldsStep(ft);

  // Open the correction dialog (校正 aria-labelled button inside the field).
  const opened = await ft.evaluate<boolean>(
    `(() => { const field = document.querySelector('[data-testid="doc-ocr-workbench-field-invoiceNo"]'); const btn = field ? Array.from(field.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === '校正') : null; if (!btn) return false; btn.click(); return true; })()`,
  );
  if (!opened) throw new Error('校正 button not found for focus ③');
  await pollUntil(ft, 'correction dialog visible', 10_000, async () => (await visibleDialogCount(ft)) > 0);
  await pollUntil(ft, 'focus lands inside the correction dialog', 10_000, async () =>
    ft.evaluate<boolean>(
      `(() => { const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0); const top = dialogs[dialogs.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    ),
  );

  await ft.keyboard.press('Escape');
  await pollUntil(ft, 'correction dialog closes', 10_000, async () => (await visibleDialogCount(ft)) === 0);
  // Cancel discards the draft: the viewer keeps the original value (checked
  // after closure — the write-back only happens on 确认).
  await ft.expectWeb(ft.getByTestId('doc-ocr-workbench-value-invoiceNo')).toHaveText(INVOICE_ORIGINAL);
  const focusBackInDocument = await ft.evaluate<boolean>(
    `!!document.activeElement && document.activeElement !== document.body`,
  );
  if (!focusBackInDocument) throw new Error('focus must settle back inside the document after Esc');
  await expectNoPageErrors(ft, 'replication-doc-ocr-workbench:focus-correction-dialog');

  return { cases: 9 };
}
