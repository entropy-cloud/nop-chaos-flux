import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Word Editor Recovery (we-7 import + we-3 selection + we-4 confirmations).
 *
 * Migrated from tests/e2e/word-editor-recovery.spec.ts (E3 Wave 11, engine swap).
 * - The old spec's `page.goto + evaluate(seed) + page.reload` seeding pattern
 *   becomes: goto → seed localStorage via evaluate → remount bounce → goto
 *   (ft.reload() banned mid-spec; the bounce polls until the editor page
 *   actually unmounts so the seeded storage is picked up by the fresh mount).
 * - getByText probes become whole-page innerText probes (driver has no
 *   text-matching locator — TODO(migrate-debt) family); count(0) probes
 *   become pollTextGone.
 * - keyboard.type over the canvas is swallowed by the React value tracker —
 *   real per-character key channel (single-insert since the batch-5 fix).
 * Strength upgrades: kernel expectNoPageErrors per session (recovery cases
 * double as no-crash proofs).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pageText(ft: FtGlobal): Promise<string> {
  return String(await ft.evaluate('document.body.innerText'));
}

async function pollTextVisible(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = await pageText(ft);
    if (last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`word-editor-recovery: text never visible: "${text}" (body head=${last.slice(0,200).replace(/\n/g," ")})`);
    await sleep(300);
  }
}

async function pollTextGone(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = await pageText(ft);
    if (!last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`word-editor-recovery: text still present: "${text}"`);
    await sleep(300);
  }
}

async function clearEditorStorage(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { localStorage.removeItem('nop-word-editor-document'); localStorage.removeItem('nop-word-editor-datasets'); })()`,
  );
}

async function seedEditorStorage(ft: FtGlobal, key: 'document' | 'datasets', value: unknown): Promise<void> {
  const map = { document: 'nop-word-editor-document', datasets: 'nop-word-editor-datasets' } as const;
  await ft.evaluate(
    `(() => { localStorage.setItem(${JSON.stringify(map[key])}, ${JSON.stringify(JSON.stringify(value))}); })()`,
  );
}

async function bounceHome(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  for (let i = 0; i < 40; i++) {
    const gone = await ft.evaluate(`(() => document.querySelector('.nop-word-editor-page') === null)()`);
    if (gone) break;
    await sleep(250);
  }
}

async function openWordEditor(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/word-editor');
  await ft.expectWeb(ft.locator('.nop-word-editor-page')).toBeVisible({ timeoutMs: 90_000 });
  await ft.expectWeb(ft.getByRole('button', { name: '保存' })).toBeVisible({ timeoutMs: 90_000 });
}

async function pollPreviewContains(ft: FtGlobal, text: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = await ft.getByTestId('word-editor-saved-preview').text();
    if (last.includes(text)) return;
    if (Date.now() > deadline) throw new Error(`word-editor-recovery: saved preview never contained "${text}" (last=${last.slice(0, 120)})`);
    await sleep(300);
  }
}

const SEEDED_DOC = {
  data: {
    header: [],
    main: [{ value: 'Seeded Import Marker' }, { value: ' Second Part' }],
    footer: [],
    charts: [],
    codes: [],
  },
  paperSettings: { width: 595, height: 842, direction: 'vertical', margins: [100, 120, 100, 120] },
  savedAt: new Date().toISOString(),
};

// ---- Test 1: seeded valid persisted document hydrates on open (import path) ----
async function testSeededImport(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await seedEditorStorage(ft, 'document', SEEDED_DOC);
  await bounceHome(ft);
  await openWordEditor(ft);
  await pollPreviewContains(ft, 'Seeded Import Marker Second Part', 15_000);
  await expectNoPageErrors(ft, 'word-editor-recovery:import');
}

// ---- Tests 2+3: corrupt persisted JSON does not crash (fail-closed) ----
async function testCorruptRoot(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await seedEditorStorage(ft, 'document', 'null');
  await bounceHome(ft);
  await openWordEditor(ft);
  await pollPreviewContains(ft, '产品发布计划（2026 Q4）', 15_000);
  await expectNoPageErrors(ft, 'word-editor-recovery:corrupt-root');
}

async function testCorruptSyntax(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await seedEditorStorage(ft, 'document', '{bad json');
  await bounceHome(ft);
  await openWordEditor(ft);
  await pollPreviewContains(ft, '产品发布计划（2026 Q4）', 15_000);
  await expectNoPageErrors(ft, 'word-editor-recovery:corrupt-syntax');
}

// ---- Test 4: selection echo — toolbar reflects live selection state ----
async function testSelectionEcho(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await bounceHome(ft);
  await openWordEditor(ft);

  const canvasElement = ft.locator('canvas').first();
  await ft.expectWeb(canvasElement).toBeVisible({ timeoutMs: 15_000 });
  {
    const canvasBox = await canvasElement.boundingBox();
    if (!canvasBox) throw new Error('word-editor-recovery: editor canvas bounding box missing');
    let caretPlaced = false;
    for (const offsetY of [90, 120, 150, 180, 210]) {
      await ft.mouse.click(canvasBox.x + 150, canvasBox.y + offsetY);
      await sleep(300);
      await ft.keyboard.press('X');
      await sleep(500);
      const count = String(await ft.evaluate(`(() => { const el = document.querySelector('[class*="tabular-nums"]'); const m = ((el && el.textContent) || '').match(/(\\d+)/); return m ? m[1] : '0'; })()`));
      if (Number.parseInt(count, 10) > 0) {
        caretPlaced = true;
        await ft.keyboard.press('Backspace');
        break;
      }
    }
    if (!caretPlaced) throw new Error('word-editor-recovery: canvas caret placement failed');
  }
  await typeReal(ft, `Selection marker ${Date.now()}`);

  const boldButton = ft.getByTestId('toolbar-bold');
  await ft.expectWeb(boldButton).toBeVisible({ timeoutMs: 15_000 });
  if ((await boldButton.attr('aria-pressed')) !== 'false') throw new Error('word-editor-recovery: bold not unpressed before click');
  await boldButton.click();
  {
    const deadline = Date.now() + 10_000;
    let pressed = '';
    for (;;) {
      pressed = (await boldButton.attr('aria-pressed')) ?? '';
      if (pressed === 'true') break;
      if (Date.now() > deadline) throw new Error(`word-editor-recovery: bold never pressed (last=${pressed})`);
      await sleep(300);
    }
  }
  await expectNoPageErrors(ft, 'word-editor-recovery:selection');
}

function typeReal(ft: FtGlobal, text: string): Promise<void> {
  const seq = Promise.resolve();
  return text.split('').reduce((p, char) => p.then(() => ft.keyboard.press(char === ' ' ? 'Space' : char)), seq);
}

// ---- Test 5: selecting a dataset makes its fields reachable (P1-1) ----
async function testDatasetFieldReach(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await bounceHome(ft);
  await openWordEditor(ft);

  await pollTextVisible(ft, '添加数据集', 15_000);
  const addDatasetButton = ft.getByRole('button', { name: '添加数据集' }).first();
  await addDatasetButton.click();
  await pollTextVisible(ft, '创建数据集', 10_000);

  await ft.locator('[placeholder="输入数据集名称"]').fill('FieldSource');
  await ft.getByRole('button', { name: '添加列' }).click();
  await ft.locator('[placeholder="列名"]').fill('amount');
  await ft.locator('[placeholder="列标签"]').fill('Amount');
  // driver has no locator-level getByRole: scoped dialog save via CSS + name probe
  await ft.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const btn = dialog && Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '保存');
    if (btn) btn.click();
  })()`);
  await sleep(400);

  await pollTextVisible(ft, 'FieldSource', 10_000);
  // text-based click: the driver has no getByText locator — click the dataset
  // row by probing which element contains the name.
  await ft.evaluate(`(() => {
    const nodes = Array.from(document.querySelectorAll('div,span,li'));
    const hit = nodes.find((n) => (n.textContent || '').trim() === 'FieldSource' && n.children.length <= 2);
    if (hit) { const ev = new MouseEvent('click', { bubbles: true }); hit.dispatchEvent(ev); }
  })()`);
  await sleep(500);
  await pollTextVisible(ft, '编辑数据集', 10_000);
  await ft.getByRole('button', { name: '取消' }).click();

  await ft.getByRole('tab', { name: '字段' }).click();
  await pollTextVisible(ft, 'Amount', 10_000);
  await pollTextGone(ft, '未选择数据集', 10_000);
  await expectNoPageErrors(ft, 'word-editor-recovery:dataset-fields');
}

// ---- Test 6: dataset deletion through row menu with confirmation (P1-2) ----
async function testDatasetDelete(ft: FtGlobal): Promise<void> {
  await clearEditorStorage(ft);
  await seedEditorStorage(ft, 'datasets', [
    { id: 'ds-e2e-delete', name: 'DoomedDataset', description: '', type: 'static', columns: [] },
  ]);
  await bounceHome(ft);
  await openWordEditor(ft);
  await pollTextVisible(ft, 'DoomedDataset', 15_000);

  await ft.locator('[aria-label="数据集选项"]').click();
  await ft.evaluate(`(() => {
    const nodes = Array.from(document.querySelectorAll('div,span,li,[role="menuitem"]'));
    const hit = nodes.find((n) => (n.textContent || '').trim() === '删除数据集');
    if (hit) { hit.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  })()`);
  await pollTextVisible(ft, '删除数据集', 10_000);
  // driver has no locator-level getByRole: scoped dialog confirm via CSS + name probe
  await ft.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const btn = dialog && Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '删除数据集');
    if (btn) btn.click();
  })()`);
  await sleep(400);

  await pollTextGone(ft, 'DoomedDataset', 15_000);
  await pollTextVisible(ft, '未找到数据集', 10_000);
  await expectNoPageErrors(ft, 'word-editor-recovery:dataset-delete');
}


/**
 * E5 T4 Wave 8 semantic rewrite adjudication: zero converted sites in this
 * spec. gates are .nop-word-editor-page app-chrome handles; word-editor-saved-preview/toolbar-bold roots resolve only to an ancestor cid (probe: ancestorCid 1, no self data-cid — downgrade) and are consumed as content reads / real-input clicks. Phase 3 terminal adjudication.
 */

export default async function wordEditorRecovery(ft: FtGlobal): Promise<{ cases: number }> {
  // WorkbenchShell 1024px wide-viewport breakpoint: the flux runner launches the
  // page at Chrome's default (narrow) window — panels collapse to zero-width.
  await ft.setViewportSize(1280, 800);
  await testSeededImport(ft);
  await testCorruptRoot(ft);
  await testCorruptSyntax(ft);
  await testSelectionEcho(ft);
  await testDatasetFieldReach(ft);
  await testDatasetDelete(ft);
  await expectNoPageErrors(ft, 'word-editor-recovery');
  return { cases: 6 };
}
