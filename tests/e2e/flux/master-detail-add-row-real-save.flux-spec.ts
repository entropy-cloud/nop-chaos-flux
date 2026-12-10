import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * P1-MA3.3b-002 regression spec: master-detail 子表新增行保存必须真实落表。
 *
 * Reproduction of the arm7 MA3.3b audit finding: click 新增 in the order
 * detail tab, fill the dialog form, click 保存 — the success feedback is shown
 * but the new row never appears in the sub-table. The spec asserts the
 * user-visible contract: after the save round-trip the row is present in
 * [data-testid="md-items-table"].
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openComplexPage(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(route);
  await sleep(2_500);
}

async function clickFirstText(ft: FtGlobal, text: string): Promise<boolean> {
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const target = ${JSON.stringify(text)};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if ((node.textContent || '').includes(target)) {
        const el = node.parentElement;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      }
    }
    return null;
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

async function clickTestidButton(ft: FtGlobal, testid: string): Promise<boolean> {
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const el = document.querySelector('[data-testid="${testid}"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

/** Fill the Nth visible input inside the dialog with real input+change events. */
async function fillDialogInputs(ft: FtGlobal, values: string[]): Promise<number> {
  return ft.evaluate<number>(`(function () {
    const dialog = document.querySelector('[data-testid="add-item-dialog"]');
    if (!dialog) return -1;
    const inputs = Array.from(dialog.querySelectorAll('input')).filter(function (i) {
      const r = i.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const values = ${JSON.stringify(values)};
    var filled = 0;
    for (var k = 0; k < inputs.length && k < values.length; k++) {
      var proto = inputs[k].type === 'number' ? window.HTMLInputElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(inputs[k], values[k]);
      inputs[k].dispatchEvent(new Event('input', { bubbles: true }));
      inputs[k].dispatchEvent(new Event('change', { bubbles: true }));
      filled++;
    }
    return filled;
  })()`);
}

async function clickDialogButtonByText(ft: FtGlobal, text: string): Promise<boolean> {
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const dialog = document.querySelector('[data-testid="add-item-dialog"]');
    if (!dialog) return null;
    const target = ${JSON.stringify(text)};
    const buttons = Array.from(dialog.querySelectorAll('button'));
    const btn = buttons.find(function (b) { return (b.textContent || '').trim() === target; });
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (hit === null) return false;
  await ft.mouse.click(hit.x, hit.y);
  return true;
}

export default async function masterDetailAddRowRealSave(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  await openComplexPage(ft, '/#/complex-pages/master-detail');
  const table = ft.locator('[data-testid="md-items-table"]');
  await ft.expectWeb(table).toBeVisible({ timeoutMs: 20_000 });

  if (!(await clickFirstText(ft, 'NO-20240702'))) throw new Error('order NO-20240702 must be listed');
  await sleep(1_500);

  if (!(await clickTestidButton(ft, 'btn-add-item'))) throw new Error('新增 button must be enabled after order selection');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 5_000 });
  await sleep(800);

  const dialogVisible = await ft.evaluate<boolean>(
    `Boolean(document.querySelector('[data-testid="add-item-dialog"]'))`,
  );
  if (!dialogVisible) throw new Error('add-item dialog must open');

  const filled = await fillDialogInputs(ft, ['SKU-X9', '回归测试商品', '3', '9.9']);
  if (filled < 4) throw new Error(`dialog must expose 4 fillable inputs, filled ${filled}`);
  await sleep(300);

  if (!(await clickDialogButtonByText(ft, '保存'))) throw new Error('dialog 保存 button must exist');
  await sleep(2_000);

  await ft.expectWeb(table).toContainText('SKU-X9', { timeoutMs: 8_000 });

  return { cases: 1 };
}
