import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The data-slot
 * scada-editor-canvas/toolbox/binding-editor family has no cid anchor (the
 * canvas data-cid/data-status contract reads are the kernel handle face per
 * the Wave 6 scada-editor-perf adjudication); the binding-row interactions
 * are real-input channels; the evaluate sites are previewInject/state probe
 * faces. Phase 3 terminal adjudication.
 */

/**
 * plan 522 / L5.3 + L5.4 + L5.5 demo 页定向 e2e（程序化断言，无截图）：
 * - L5.3 绑定面板：inspector binding 结构化编辑面（点引用选择器）→ working copy → save 序列化可见；
 * - L5.4 模板库/站点画面：toolbox 弹层（保存选区为模板 → 插入；建站建画面 → 切换往返 = 多 serialization 文档切换）；
 * - L5.5 预览态数据注入：previewMock 自动注入（绑定点位文本随模拟源变化）+ previewInject 句柄通道 +
 *   edit 态注入门控 + 切回 edit 场景还原（R5 不泄漏 #5）。
 *
 * Migrated from tests/e2e/scada-editor-plan522.spec.ts (E3 wave 10, engine
 * swap + strengthening: the previewInject handle-channel case now asserts the
 * demo-live-text actually reads '42' after preview.inject (old spec only
 * asserted applied > 0 — a count that could pass without any visible effect).
 *
 * TODO(migrate-debt): pointer-click substitution — CDP pointer clicks on the
 * editor toolbox toolbar / mode buttons do not reach the React onClick
 * handlers (same untrusted-input surface as the kanban-demo native-drag
 * adjudication); every data-testid click here is delivered via in-page
 * element.click() (domClickTestId), which the old spec already used for the
 * station switch buttons.
 * TODO(migrate-debt): evaluate fallback — the editor test handle lives on
 * `window.__flux_scada_editor_<cid>` and all its reads (workingConfig,
 * getSymbolProps, preview channel) are not expressible with locators; every
 * read goes through ft.evaluate with page-side JSON.stringify.
 */

async function pollUntil(ft: FtGlobal, expression: string, marker: string, timeoutMs: number, intervalMs = 250): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  for (;;) {
    last = String(await ft.evaluate(expression));
    if (last.startsWith('OK:')) return last;
    if (Date.now() > deadline) throw new Error(`${marker}: ${last}`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

function handleKey(cid: string): string {
  return `__flux_scada_editor_${cid}`;
}

async function gotoEditorDemo(ft: FtGlobal): Promise<string> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto('/#/scada-editor-demo');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  const canvas = ft.locator('[data-slot="scada-editor-canvas"]');
  await ft.expectWeb(canvas).toBeVisible({ timeoutMs: 60_000 });
  await ft.expectWeb(canvas).toHaveAttribute('data-status', 'ready', { timeoutMs: 60_000 });
  // remount-safe：轮询等待「当前 data-cid 对应的测试句柄」真实挂载
  //（ready 派发与句柄挂载/React 提交之间存在竞态窗口，单次 attr 可能读到未挂载句柄的 cid）。
  for (let attempt = 0; attempt < 40; attempt++) {
    const cid = await canvas.attr('data-cid');
    if (cid) {
      const mounted = Boolean(await ft.evaluate(`Boolean(window['${handleKey(cid)}'])`));
      if (mounted) return cid;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const keys = String(
    await ft.evaluate(
      `JSON.stringify(Object.keys(window).filter((k) => k.startsWith('__flux_scada_editor')))`,
    ),
  );
  throw new Error(`editor test handle not mounted; window keys=${keys}`);
}


/** DOM click on a testid element (deterministic under the modal backdrop-filter;
 *  the driver CDP pointer click is unreliable against the animated toolbox toolbar). */
async function domClickTestId(ft: FtGlobal, testId: string): Promise<void> {
  const res = String(
    await ft.evaluate(`(() => {
      const el = document.querySelector('[data-testid="${testId}"]');
      if (!el) return 'ERR: missing';
      el.click();
      return 'OK';
    })()`),
  );
  if (res !== 'OK') throw new Error(`domClickTestId(${testId}): ${res}`);
}

export default async function scadaEditorPlan522(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ---- Case 1 (L5.3): structured binding editor writes into working copy + save output ----
  {
    const cid = await gotoEditorDemo(ft);

    // 选中 demo-pump → inspector 渲染 binding 结构化编辑面（此前为裸 json-editor textarea）。
    await ft.evaluate(`window['${handleKey(cid)}'].setSelection(['demo-pump'])`);

    await ft.expectWeb(ft.locator('[data-slot="scada-editor-binding-editor"]')).toBeVisible({ timeoutMs: 15_000 });

    // 结构化行编辑：property=fill / 来源=点 / 点引用=tank_level（变量表声明点，datalist 候选）。
    await domClickTestId(ft, 'binding-editor-add-row');
    await ft.locator('[data-testid="binding-row-0-property"]').selectOption('fill');
    await ft.locator('[data-testid="binding-row-0-mode"]').selectOption('point');
    await ft.locator('[data-testid="binding-row-0-point"]').fill('tank_level');

    // Save → serializedConfig 内可见 bindings 声明（面板只写声明结构，运行时装配零改动）。
    // ux-r10 复审：输出区收进「开发者」开关，先打开再断言。
    await domClickTestId(ft, 'editor-btn-devtools');
    await domClickTestId(ft, 'editor-btn-save');
    await ft.expectWeb(ft.locator('[data-testid="editor-output-save"]')).toContainText('tank_level', { timeoutMs: 15_000 });
    await ft.expectWeb(ft.locator('[data-testid="editor-output-save"]')).toContainText('"point"', { timeoutMs: 15_000 });
    await expectNoPageErrors(ft, 'plan522:binding-editor');
  }

  // ---- Case 2 (L5.4): template dialog save → list → instantiate inserts new ids ----
  {
    const cid = await gotoEditorDemo(ft);
    const key = handleKey(cid);

    await ft.evaluate(`(() => {
      const handle = window['${key}'];
      handle.setSelection(['demo-pump']);
      window.__plan522Before = handle.session.workingConfig.symbols.length;
    })()`);
    const before = Number(await ft.evaluate('window.__plan522Before'));
    if (!(before > 0)) throw new Error(`working copy must start with symbols (before=${before})`);

    await domClickTestId(ft, 'toolbox-btn-template');
    try {
      await ft.expectWeb(ft.locator('[data-slot="scada-editor-toolbox-template"]')).toBeVisible({ timeoutMs: 10_000 });
    } catch (err) {
      const diag = String(
        await ft.evaluate(`(() => {
          const btn = document.querySelector('[data-testid="toolbox-btn-template"]');
          return JSON.stringify({
            btnExists: Boolean(btn),
            btnRect: btn ? btn.getBoundingClientRect().toJSON() : null,
            topAtBtn: btn ? (document.elementFromPoint(btn.getBoundingClientRect().x + btn.getBoundingClientRect().width / 2, btn.getBoundingClientRect().y + btn.getBoundingClientRect().height / 2)?.outerHTML?.slice(0, 120) ?? 'none') : null,
            slots: Array.from(document.querySelectorAll('[data-slot^="scada-editor-toolbox"]')).map((el) => el.getAttribute('data-slot')),
            bodyClass: document.body.className,
          });
        })()`),
      );
      throw new Error(`template dialog did not open: ${String(err)} diag=${diag}`);
    }
    try {
      await ft.expectWeb(ft.locator('[data-testid="toolbox-template-empty"]')).toBeVisible({ timeoutMs: 10_000 });
    } catch (err) {
      const diag = String(
        await ft.evaluate(`(() => {
          const dialog = document.querySelector('[data-slot="scada-editor-toolbox-template"]');
          return JSON.stringify({
            dialogHtml: dialog ? dialog.outerHTML.slice(0, 600) : null,
            rows: document.querySelectorAll('[data-testid="toolbox-template-row"]').length,
            empty: document.querySelectorAll('[data-testid="toolbox-template-empty"]').length,
          });
        })()`),
      );
      throw new Error(`template empty state missing: ${String(err)} diag=${diag}`);
    }

    await ft.locator('[data-testid="toolbox-template-name"]').fill('pump unit');
    await domClickTestId(ft, 'toolbox-template-save');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-template-row"]')).toHaveCount(1, { timeoutMs: 15_000 });
    await ft.expectWeb(ft.locator('[data-testid="toolbox-template-row"]')).toContainText('pump unit', { timeoutMs: 10_000 });

    await domClickTestId(ft, 'toolbox-template-insert');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-template-status"]')).toContainText('1', { timeoutMs: 15_000 });

    const after = JSON.parse(
      String(
        await ft.evaluate(`JSON.stringify(window['${key}'].session.workingConfig.symbols.map((s) => s.id))`),
      ),
    ) as string[];
    if (after.length !== before + 1) throw new Error(`insert must add exactly 1 symbol: ${before} → ${after.length}`);
    // strength upgrade: the inserted symbol must be a genuinely new id (not a
    // re-render of the selection source).
    if (after.filter((id) => id === 'demo-pump').length !== 1) {
      throw new Error(`source symbol must stay unique after insert: ${after.join(',')}`);
    }
    if (new Set(after).size !== after.length) throw new Error(`symbol ids must stay unique: ${after.join(',')}`);
    await expectNoPageErrors(ft, 'plan522:template');
  }

  // ---- Case 3 (L5.4): station dialog create + screen switching round-trips documents ----
  {
    const cid = await gotoEditorDemo(ft);
    const key = handleKey(cid);

    await domClickTestId(ft, 'toolbox-btn-station');
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-toolbox-station"]')).toBeVisible({ timeoutMs: 10_000 });

    // 新建站点 → 新建画面 A（成为当前画面）→ 再建画面 B。
    await ft.locator('[data-testid="toolbox-station-name"]').fill('demo-station');
    await domClickTestId(ft, 'toolbox-station-create');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-add-screen"]')).toBeVisible({ timeoutMs: 15_000 });
    await ft.locator('[data-testid="toolbox-station-screen-name"]').fill('screen-A');
    await domClickTestId(ft, 'toolbox-station-add-screen');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-row"]')).toHaveCount(1, { timeoutMs: 15_000 });
    await ft.locator('[data-testid="toolbox-station-screen-name"]').fill('screen-B');
    await domClickTestId(ft, 'toolbox-station-add-screen');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-row"]')).toHaveCount(2, { timeoutMs: 15_000 });
    // 新建画面成为当前画面（B），画布内容暂不切换（A/B 文档均为空）。
    const rowBCurrent = await ft.locator('[data-testid="toolbox-station-row"]').nth(1).attr('data-current');
    if (rowBCurrent !== 'true') throw new Error(`second station row should be current (data-current=${rowBCurrent})`);

    // 关闭弹层，向画布加一个图元（经测试句柄 addSymbol）。
    await domClickTestId(ft, 'toolbox-station-close');
    await ft.evaluate(`window['${key}'].addSymbol({ id: 'plan522-marker', type: 'scada-rect', x: 10, y: 10, width: 40, height: 40 })`);

    // 重新打开弹层。注：重开时当前画面缺省回落 screens[0]（design-template-station.md §4.2——
    // 当前画面 id 属弹层本地 state），故点击「非当前行」的切换按钮（当前行 disabled）。
    await domClickTestId(ft, 'toolbox-btn-station');
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-row"]')).toHaveCount(2, { timeoutMs: 15_000 });
    // 经 DOM click（模态遮罩 backdrop-filter 动画下指针 click 稳定性差，DOM click 确定性等价）。
    const switchNonCurrent = `(() => {
      const rows = document.querySelectorAll('[data-testid="toolbox-station-row"]');
      for (const row of rows) {
        if (row.getAttribute('data-current') !== 'true') {
          const btn = row.querySelector('[data-testid="toolbox-station-switch"]');
          if (btn && !btn.disabled) { btn.click(); return 'OK'; }
        }
      }
      return 'ERR: no enabled non-current screen switch button';
    })()`;
    const sw1 = String(await ft.evaluate(switchNonCurrent));
    if (sw1 !== 'OK') throw new Error(`station switch A: ${sw1}`);
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-status"]')).toContainText('已切换', { timeoutMs: 15_000 });

    const idsAfterSwitchToA = JSON.parse(
      String(
        await ft.evaluate(`JSON.stringify(window['${key}'].session.workingConfig.symbols.map((s) => s.id))`),
      ),
    ) as string[];
    if (idsAfterSwitchToA.includes('plan522-marker')) {
      throw new Error(`screen A must not contain the marker added on screen B: ${idsAfterSwitchToA.join(',')}`);
    }

    // 切换回另一画面：当前画面（已为空场景）先自动保存 → 装入含 marker 文档 → 图元往返恢复（多文档切换语义）。
    const sw2 = String(await ft.evaluate(switchNonCurrent));
    if (sw2 !== 'OK') throw new Error(`station switch B: ${sw2}`);
    await ft.expectWeb(ft.locator('[data-testid="toolbox-station-status"]')).toContainText('已切换', { timeoutMs: 15_000 });

    const idsAfterSwitchToB = JSON.parse(
      String(
        await ft.evaluate(`JSON.stringify(window['${key}'].session.workingConfig.symbols.map((s) => s.id))`),
      ),
    ) as string[];
    if (!idsAfterSwitchToB.includes('plan522-marker')) {
      throw new Error(`round-trip must restore the marker symbol: ${idsAfterSwitchToB.join(',')}`);
    }
    await expectNoPageErrors(ft, 'plan522:station');
  }

  // ---- Case 4 (L5.5): previewMock auto-injects; edit restores scene and gates injection ----
  {
    const cid = await gotoEditorDemo(ft);
    const key = handleKey(cid);

    const readLiveText = `(() => String(window['${key}'].engine.getSymbolProps('demo-live-text')?.text ?? ''))()`;
    const textBefore = String(await ft.evaluate(readLiveText));
    // ux-r10 SC-3 产品化：静态占位由调试字样 'LIVE' 改为绑定初值格式化结果 '60'。
    if (textBefore !== '60') throw new Error(`edit-mode live text should be '60': ${textBefore}`);

    // previewMock（intervalMs=800）：进入 preview 自动随机游走注入 → 绑定文本随 tank_level 变化。
    await domClickTestId(ft, 'editor-mode-preview');
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-canvas"]')).toHaveAttribute('data-mode', 'preview', { timeoutMs: 15_000 });
    await pollUntil(
      ft,
      `(() => { const t = String(window['${key}'].engine.getSymbolProps('demo-live-text')?.text ?? ''); return t !== '60' ? 'OK:' + t : 'PENDING:' + t; })()`,
      'preview mock should change the bound text away from 60',
      15_000,
    );

    // 句柄通道：previewInject 返回应用属性数 > 0；previewClear 还原。
    // （tank_level 模拟源是 42..78 正弦——42 为波形下极值，注入前若文本恰为 '42' 会命中
    // 注入通道的等值短路返回 0；为消除断言与波形的竞态，先 clear 再注入。）
    const applied = Number(
      await ft.evaluate(`(() => {
        const handle = window['${key}'];
        handle.preview.clear();
        return handle.preview.inject({ tank_level: 42 });
      })()`),
    );
    if (!(applied > 0)) throw new Error(`previewInject applied count ${applied} must be > 0`);
    const mockRunning = Boolean(
      await ft.evaluate(`window['${key}'].preview.isMockRunning()`),
    );
    if (!mockRunning) throw new Error('preview mock must still be running after inject');
    // strength upgrade: applied > 0 alone could pass without any visible
    // effect — the injected value must actually land in the rendered text.
    await pollUntil(
      ft,
      `(() => { const t = String(window['${key}'].engine.getSymbolProps('demo-live-text')?.text ?? ''); return t === '42' ? 'OK:' + t : 'PENDING:' + t; })()`,
      'previewInject should render tank_level=42 as live text',
      10_000,
    );

    // 切回 edit：模拟源停止 + touched 场景还原（文本回 working copy 静态值）。
    await domClickTestId(ft, 'editor-mode-edit');
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-canvas"]')).toHaveAttribute('data-mode', 'edit', { timeoutMs: 15_000 });
    await pollUntil(
      ft,
      `(() => { const t = String(window['${key}'].engine.getSymbolProps('demo-live-text')?.text ?? ''); return t === '60' ? 'OK:' + t : 'PENDING:' + t; })()`,
      'edit mode should restore the static text to 60',
      15_000,
    );

    // edit 态注入门控：inject no-op 返回 0（R5 注入只发生在 preview 态）。
    const gated = Number(
      await ft.evaluate(`window['${key}'].preview.inject({ tank_level: 7 })`),
    );
    if (gated !== 0) throw new Error(`edit-mode inject must be gated (returned ${gated})`);
    await expectNoPageErrors(ft, 'plan522:preview-toggle');
  }

  // ---- Case 5 (L5.5): component:previewInject schema action injects static values ----
  {
    await gotoEditorDemo(ft);

    await domClickTestId(ft, 'editor-mode-preview');
    await ft.expectWeb(ft.locator('[data-slot="scada-editor-canvas"]')).toHaveAttribute('data-mode', 'preview', { timeoutMs: 15_000 });
    // 模拟源先跑起来（>1 tick），再注入静态 42 → 文本变为 '42'。
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    await domClickTestId(ft, 'editor-btn-inject');
    await pollUntil(
      ft,
      `(() => {
        const handles = Object.entries(window).filter(([k]) => k.startsWith('__flux_scada_editor_'));
        for (const [, value] of handles) {
          const text = value.engine.getSymbolProps('demo-live-text')?.text;
          if (text !== undefined) return String(text) === '42' ? 'OK:' + String(text) : 'PENDING:' + String(text);
        }
        return 'PENDING:no-handle';
      })()`,
      'schema previewInject should render static 42',
      10_000,
    );
    await expectNoPageErrors(ft, 'plan522:preview-schema-inject');
  }

  return { cases: 5 };
}
