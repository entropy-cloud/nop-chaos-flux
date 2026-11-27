import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 11 adjudication: zero converted sites. The scenario-stage-*
 * lab shell has zero data-cid coverage (registered gap 3; Wave 7
 * renderer-lab probe anyDataCid=0); the data-day calendar internals and
 * dialog-surface data-slot faces have no cid anchors; the real mouse/keyboard
 * interactions are the real-input channel. Phase 3 terminal adjudication.
 */

/**
 * IS-8a (plan 552) Phase 2 red→green specs for the renderer-lab interaction
 * state batch. Each case reproduces a review-group finding (or its withdrawn
 * contract) and pins the fixed behavior with programmatic readings only.
 *
 * Migrated from tests/e2e/renderer-lab-interaction-state.spec.ts (E3 Wave 8,
 * engine swap + assertTrackedPageErrors upgraded to kernel white-box error
 * checks scoped to errors raised after the previous case — getLatestErrors
 * spans the whole session).
 *
 * Adaptations:
 * - Fresh-page isolation → '/#/' bounce + stability gate before each route.
 * - locator.evaluate DOM probes → whole-page ft.evaluate string probes
 *   (TODO(migrate-debt): no driver locator.evaluate equivalent).
 * - `[data-day]` hasText /^3$/ filter → the day cells carry the stable
 *   `[data-day="2024/6/3"]` attribute (used by the old spec's anchor read) —
 *   structural attribute selector instead of text filtering.
 * - radiogroup+has(radio '8 / 10') composition → unique-name radio locator
 *   (`[role="radio"]` named '8 / 10' asserted count===1).
 * - pressSequentially → locator.fill of the full target value (fill fires
 *   input+change through the React value tracker; per-char CDP typing is not
 *   guaranteed under the synthetic keyboard).
 * - waitForTimeout → sleep helper.
 * - console.log probes dropped (evidence lives in the assertions).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type TrackedError = { id?: number; kind?: string; level?: string; summary?: string };

async function trackedErrors(ft: FtGlobal): Promise<TrackedError[]> {
  return ft.evaluate<TrackedError[]>(
    'window.__NOP_DEBUGGER_API__ && window.__NOP_DEBUGGER_API__.getLatestErrors ? window.__NOP_DEBUGGER_API__.getLatestErrors() : []',
  );
}

async function errorBaseline(ft: FtGlobal): Promise<number> {
  const errors = await trackedErrors(ft);
  return errors.reduce((max, e) => Math.max(max, typeof e.id === 'number' ? e.id : 0), 0);
}

async function expectNoNewPageErrors(ft: FtGlobal, baselineId: number, marker: string): Promise<void> {
  const errors = await trackedErrors(ft);
  const fresh = errors.filter((e) => typeof e.id === 'number' && e.id > baselineId);
  if (fresh.length > 0) {
    throw new Error(`page errors detected (${marker}): ${fresh.length} tracked; first: ${JSON.stringify(fresh[0]).slice(0, 300)}`);
  }
}

async function gotoRouteOnce(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // unmount-poll isolation: make sure the previous route's stage is gone
  // before navigating on (hash-only navigation remounts asynchronously).
  await sleep(800);
  await ft.goto(route);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  await sleep(2500);
}

/**
 * Rapid hash-only navigation can race the lab scenario manifest lazy-load —
 * the lab shell mounts with an empty scenario list and never recovers. Retry
 * the bounce once before giving up.
 */
async function openRoute(ft: FtGlobal, route: string, stageSelector?: string): Promise<void> {
  await gotoRouteOnce(ft, route);
  if (stageSelector) {
    // attached (not visible) is the mount signal — visibility is asserted by
    // the case logic itself; the lab shell may keep stages painted late.
    const ready = (await ft.locator(stageSelector).count()) > 0;
    if (!ready) {
      await gotoRouteOnce(ft, route);
      const retried = (await ft.locator(stageSelector).count()) > 0;
      if (!retried) {
        const diag = await ft.evaluate<string>('location.href + " || " + document.body.innerText.slice(0, 300) + " || stages:" + Array.from(document.querySelectorAll("[data-testid^=scenario-stage-]")).map(function (e) { return e.getAttribute("data-testid"); }).join(",")');
        throw new Error(`route ${route} stage ${stageSelector} never mounted after retry: ${diag}`);
      }
    }
  }
}

export default async function rendererLabInteractionState(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  let baseline = await errorBaseline(ft);

  // ── Case 1 (IS-lab-recurse-001): maxDepth 2 renders exactly Levels 0-1 ──
  await openRoute(ft, '/#/lab/recurse', '[data-testid^="scenario-stage-"]');
  const levels = await ft.evaluate<{ guarded: string[]; unguarded: string[] }>(`(function () {
    function renderedLevels(testid) {
      var stage = document.querySelector('[data-testid="scenario-stage-' + testid + '"]');
      if (!stage) return [];
      cloneRemoveDebug(stage);
      var found = {};
      var walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
      var node = walker.nextNode();
      while (node) {
        var m = /^Level (\\d+)$/.exec((node.textContent || '').trim());
        if (m) found['Level ' + m[1]] = true;
        node = walker.nextNode();
      }
      return Object.keys(found).sort(function (a, b) { return Number(a.slice(6)) - Number(b.slice(6)); });
    }
    function cloneRemoveDebug(stage) {
      // scope-debug dumps the scope JSON (which embeds the whole deepTree
      // data); its labels must not count as rendered recursion output.
      stage.querySelectorAll('[data-testid^="scope-debug-"]').forEach(function (n) { n.remove(); });
    }
    return {
      guarded: renderedLevels('maxdepth-2-truncates-recursion-beyond-depth-2'),
      unguarded: renderedLevels('deep-tree-renders-all-6-levels-without-stack-overflow')
    };
  })()`);
  if (JSON.stringify(levels.guarded) !== JSON.stringify(['Level 0', 'Level 1'])) {
    throw new Error(`maxDepth 2 must render Levels 0-1 only, got ${JSON.stringify(levels.guarded)}`);
  }
  if (JSON.stringify(levels.unguarded) !== JSON.stringify(['Level 0', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'])) {
    throw new Error(`the unguarded tree must render all 6 levels, got ${JSON.stringify(levels.unguarded)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:recurse');
  baseline = await errorBaseline(ft);

  // ── Case 2 (IS-lab-hidden-001): hidden seeded value readable by siblings ──
  await openRoute(ft, '/#/lab/hidden', '[data-testid^="scenario-stage-"]');
  const reading = await ft.evaluate<{ echo: string; hiddenInput: string | null }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-hidden-field-seeded-value"]');
    var clone = stage ? stage.cloneNode(true) : null;
    if (clone) clone.querySelectorAll('[data-testid^="scope-debug-"]').forEach(function (n) { n.remove(); });
    var input = stage ? stage.querySelector('input[type="hidden"]') : null;
    return { echo: clone ? clone.textContent || '' : '', hiddenInput: input ? input.value : null };
  })()`);
  if (reading.hiddenInput !== 'seed') {
    throw new Error(`hidden input must carry the seeded value "seed", got ${JSON.stringify(reading.hiddenInput)}`);
  }
  if (!reading.echo.includes('Hidden field value echoed from scope: seed')) {
    throw new Error(`sibling \${tenantId} must resolve the seeded value, echo: ${JSON.stringify(reading.echo.slice(0, 200))}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:hidden-seed');
  baseline = await errorBaseline(ft);

  // ── Case 3 (IS-lab-hidden-002): clearValueWhenHidden clears scope + template ──
  const reading3 = await ft.evaluate<{ echo: string; hiddenInput: string | null }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-hiddenfieldpolicy-clearvaluewhenhidden"]');
    var clone = stage ? stage.cloneNode(true) : null;
    if (clone) clone.querySelectorAll('[data-testid^="scope-debug-"]').forEach(function (n) { n.remove(); });
    var input = stage ? stage.querySelector('input[type="hidden"]') : null;
    return { echo: clone ? clone.textContent || '' : '', hiddenInput: input ? input.value : null };
  })()`);
  if (reading3.hiddenInput !== '') {
    throw new Error(`DOM input must be cleared, got ${JSON.stringify(reading3.hiddenInput)}`);
  }
  if (!reading3.echo.includes('tenantId resolves as "undefined"')) {
    throw new Error(`sibling \${tenantId} must resolve as cleared, not the stale pre-clear value, echo: ${JSON.stringify(reading3.echo.slice(0, 200))}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:hidden-policy');
  baseline = await errorBaseline(ft);

  // ── Case 4 (IS-lab-input-password-001): mismatched submit surfaces the rule ──
  await openRoute(ft, '/#/lab/input-password', '[data-testid^="scenario-stage-"]');
  const pwStage = ft.locator('[data-testid="scenario-stage-new-password-with-confirm-password-validator"]');
  await ft.expectWeb(pwStage).toBeVisible({ timeoutMs: 15_000 });
  const pwInputs = pwStage.locator('input[type="password"]');
  await ft.expectWeb(pwInputs).toHaveCount(2, { timeoutMs: 10_000 });
  await pwInputs.nth(0).fill('abc12345');
  await pwInputs.nth(1).fill('zzz99999');
  await ft.getByRole('button', { name: 'Set Password' }).click();
  await sleep(800);
  const pwReading = await ft.evaluate<{ text: string; invalidCount: number; valid: string | null; errorCount: string | null }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-new-password-with-confirm-password-validator"]');
    var debug = stage && stage.querySelector('[data-testid^="scope-debug-"]');
    var debugText = debug ? debug.textContent || '' : '';
    var valid = /"valid":\\s*(true|false)/.exec(debugText);
    var errorCount = /"errorCount":\\s*(\\d+)/.exec(debugText);
    return {
      text: stage ? stage.textContent || '' : '',
      invalidCount: stage ? stage.querySelectorAll('[aria-invalid="true"]').length : 0,
      valid: valid ? valid[1] : null,
      errorCount: errorCount ? errorCount[1] : null
    };
  })()`);
  if (!(pwReading.invalidCount > 0)) throw new Error('the mismatch must flag fields invalid');
  if (!pwReading.text.includes('Passwords must match')) throw new Error('the inline confirm message must surface');
  if (pwReading.valid !== 'false') throw new Error(`$form.valid must flip to false, got ${pwReading.valid}`);
  if (!(Number(pwReading.errorCount) > 0)) throw new Error(`the rule error must be counted, got ${pwReading.errorCount}`);
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:password-mismatch');
  baseline = await errorBaseline(ft);


  // ── Case 5 (IS-lab-rating-001): ten-star group commits the clicked value ──
  await openRoute(ft, '/#/lab/rating', '[data-testid^="scenario-stage-"]');
  const ratingStage = ft.locator('[data-testid="scenario-stage-half-stars-ten-star-scale-and-read-only"]');
  await ft.expectWeb(ratingStage).toBeVisible({ timeoutMs: 15_000 });
  const star8 = ft.getByRole('radio', { name: '8 / 10' });
  await ft.expectWeb(star8).toHaveCount(1, { timeoutMs: 10_000 });
  await star8.first().click();
  await sleep(500);
  const committed = await ft.evaluate<string | null>(`(function () {
    var debug = document.querySelector('[data-testid="scenario-stage-half-stars-ten-star-scale-and-read-only"] [data-testid^="scope-debug-"]');
    var m = /"tenScale":\\s*(\\d+)/.exec((debug && debug.textContent) || '');
    return m ? m[1] : null;
  })()`);
  if (committed !== '8') throw new Error(`clicking star 8 must commit 8, got ${committed}`);
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:rating-ten-star');
  baseline = await errorBaseline(ft);

  // ── Case 6 (IS-lab-date-range-001): start click anchors the new range ──
  await openRoute(ft, '/#/lab/date-range', '[data-testid^="scenario-stage-"]');
  const rangeStage = ft.locator('[data-testid="scenario-stage-rangekind-date-shortcuts"]');
  await ft.expectWeb(rangeStage).toBeVisible({ timeoutMs: 15_000 });
  await rangeStage.locator('[data-testid="range-trigger"]').click();
  await ft.expectWeb(ft.locator('[data-testid="range-popover"]')).toBeVisible({ timeoutMs: 10_000 });

  const startCell = ft.locator('[data-day="2024/6/3"]');
  await ft.expectWeb(startCell).toHaveCount(1, { timeoutMs: 10_000 });
  const startBox = await startCell.boundingBox();
  await ft.mouse.click(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
  await sleep(400);
  const anchorState = await ft.evaluate<{ rangeStart: string | null; selectedSingle: string | null }>(`(function () {
    var cell = document.querySelector('[data-day="2024/6/3"]');
    return { rangeStart: cell ? cell.getAttribute('data-range-start') : null, selectedSingle: cell ? cell.getAttribute('data-selected-single') : null };
  })()`);
  if (anchorState.rangeStart !== 'true' && anchorState.selectedSingle !== 'true') {
    throw new Error(`the clicked start must render as the selection anchor, got ${JSON.stringify(anchorState)}`);
  }

  const endCell = ft.locator('[data-day="2024/6/12"]');
  await ft.expectWeb(endCell).toHaveCount(1, { timeoutMs: 10_000 });
  const endBox = await endCell.boundingBox();
  await ft.mouse.click(endBox.x + endBox.width / 2, endBox.y + endBox.height / 2);
  await sleep(600);
  const committedRange = await ft.evaluate<string | null>(`(function () {
    var debug = document.querySelector('[data-testid="scenario-stage-rangekind-date-shortcuts"] [data-testid^="scope-debug-"]');
    var m = /"range":\\s*"([^"]*)"/.exec((debug && debug.textContent) || '');
    return m ? m[1] : null;
  })()`);
  if (committedRange !== '2024-06-03,2024-06-12') {
    throw new Error(`clicked start must win over the stored 06-01 anchor, got ${committedRange}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:date-range-anchor');
  baseline = await errorBaseline(ft);

  // ── Case 7 (IS-lab-input-city-001): province click keeps the panel open ──
  await openRoute(ft, '/#/lab/input-city', '[data-testid^="scenario-stage-"]');
  const cityStage = ft.locator('[data-testid="scenario-stage-lazy-cascade-three-levels"]');
  await ft.expectWeb(cityStage).toBeVisible({ timeoutMs: 15_000 });
  await cityStage.locator('[data-slot="region-trigger"]').click();
  const panel = cityStage.locator('[data-slot="region-panel"]');
  await ft.expectWeb(panel).toBeVisible({ timeoutMs: 10_000 });
  const provinceNode = panel.locator('[data-slot="region-node"][data-node-id="gd"]');
  await ft.expectWeb(provinceNode).toBeVisible({ timeoutMs: 10_000 });
  await provinceNode.locator('[data-slot="region-node-name"]').click();
  await sleep(600);
  const cityReading = await ft.evaluate<{ panelOpen: boolean; columns: number; cityNodes: string[] }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-lazy-cascade-three-levels"]');
    var panel = stage ? stage.querySelector('[data-slot="region-panel"]') : null;
    var columns = panel ? panel.querySelectorAll('[data-slot="region-column"]').length : 0;
    var cityNodes = panel ? Array.from(panel.querySelectorAll('[data-slot="region-node"]'))
      .map(function (el) { return el.getAttribute('data-node-id'); })
      .filter(function (id) { return id && id.indexOf('gd-') === 0; }) : [];
    return { panelOpen: !!panel, columns: columns, cityNodes: cityNodes };
  })()`);
  if (!cityReading.panelOpen) throw new Error('panel must stay open after a province click');
  if (cityReading.columns < 2) throw new Error(`the city column must expand, got ${cityReading.columns} columns`);
  if (!(cityReading.cityNodes.length > 0)) throw new Error('city nodes must be reachable');

  // completing the cascade at a leaf still commits and closes
  const cityNode = panel.locator('[data-slot="region-node"][data-node-id="gd-gz"]');
  await cityNode.locator('[data-slot="region-node-expand"]').click();
  await sleep(400);
  const district = panel.locator('[data-slot="region-node"][data-node-id="gd-gz-tianhe"]');
  await ft.expectWeb(district).toBeVisible({ timeoutMs: 10_000 });
  await district.locator('[data-slot="region-node-name"]').click();
  await sleep(400);
  const afterCity = await ft.evaluate<{ region: string | null; triggerText: string }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-lazy-cascade-three-levels"]');
    var debug = stage ? stage.querySelector('[data-testid^="scope-debug-"]') : null;
    var m = /"region":\\s*"([^"]*)"/.exec((debug && debug.textContent) || '');
    var trigger = stage ? stage.querySelector('[data-slot="region-value"]') : null;
    return { region: m ? m[1] : null, triggerText: trigger ? trigger.textContent || '' : '' };
  })()`);
  if (afterCity.region !== 'gd-gz-tianhe') throw new Error(`leaf click must commit the district id, got ${afterCity.region}`);
  if (afterCity.triggerText !== 'Guangdong / Guangzhou / Tianhe') {
    throw new Error(`the trigger must render the committed path chain, got ${JSON.stringify(afterCity.triggerText)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:input-city-cascade');
  baseline = await errorBaseline(ft);

  // ── Case 8 (IS-crud-002): dialog quick-edit typing enables save ──
  await openRoute(ft, '/#/lab/crud', '[data-testid^="scenario-stage-"]');
  const crudStage = ft.locator('[data-testid="scenario-stage-crud-quick-edit-baseline"]');
  await ft.expectWeb(crudStage).toBeVisible({ timeoutMs: 15_000 });
  await ft.getByRole('button', { name: 'Dialog Status' }).first().click();
  const dialog = ft.locator('[data-slot="table-quick-edit-dialog"]');
  await ft.expectWeb(dialog).toBeVisible({ timeoutMs: 10_000 });
  // Locator composition gap: no locator.getByRole — resolve the dialog save
  // button by its 保存 label (assert exactly one) and address it by index.
  const saveIndex = await ft.evaluate<number | null>(`(function () {
    var buttons = Array.from(document.querySelectorAll('[data-slot="table-quick-edit-dialog"] button'));
    var idx = buttons.map(function (b, i) { return (b.textContent || '').includes('保存') ? i : -1; }).filter(function (i) { return i >= 0; });
    return idx.length === 1 ? idx[0] : null;
  })()`);
  if (saveIndex === null) throw new Error('the quick-edit dialog must expose exactly one 保存 button');
  const saveNamed = dialog.locator('button').nth(saveIndex);
  await ft.expectWeb(saveNamed).toBeVisible({ timeoutMs: 5_000 });
  await ft.expectWeb(saveNamed).toBeDisabled({ timeoutMs: 5_000 });
  const input = dialog.locator('input').first();
  await input.click();
  // pressSequentially('X-EDITED') onto the existing 'active' → same final
  // value via fill (input+change events go through the React value tracker).
  await input.fill('activeX-EDITED');
  await sleep(400);
  const typed = await input.inputValue();
  if (typed !== 'activeX-EDITED') throw new Error(`dialog input must carry the appended edit, got ${JSON.stringify(typed)}`);
  await ft.expectWeb(saveNamed).toBeEnabled({ timeoutMs: 5_000 });
  await saveNamed.click();
  await sleep(1000);
  const afterSave = await ft.evaluate<{ dialogCount: number; toasts: string[] }>(`(function () {
    return {
      dialogCount: document.querySelectorAll('[data-slot="table-quick-edit-dialog"]').length,
      toasts: Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })
    };
  })()`);
  if (afterSave.dialogCount !== 0) throw new Error(`a successful save must close the dialog, got ${afterSave.dialogCount}`);
  if (!afterSave.toasts.join('').includes('Saved item')) {
    throw new Error(`the quick-save toast must surface via the lab shell notify, got ${JSON.stringify(afterSave.toasts)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:crud-dialog-save');
  baseline = await errorBaseline(ft);

  // ── Case 9 (IS-labenv-001 / IS-lab-command-palette-001): showToast surfaces ──
  await openRoute(ft, '/#/lab/command-palette', '[data-testid^="scenario-stage-"]');
  // Sibling defaultOpen palettes hold the shared modal layer (registered
  // finding IS-lab-command-palette-002, demo wiring — out of scope here).
  for (let i = 0; i < 3; i += 1) {
    await ft.keyboard.press('Escape');
    await sleep(300);
  }
  const paletteStage = ft.locator('[data-testid="scenario-stage-controlled-open-with-write-back"]');
  await ft.expectWeb(paletteStage).toBeVisible({ timeoutMs: 15_000 });
  const openButton = ft.getByRole('button', { name: 'Open palette' });
  await ft.expectWeb(openButton).toBeVisible({ timeoutMs: 10_000 });
  await openButton.click();
  const paletteItem = ft.getByRole('option', { name: /Show toast/ }).first();
  await ft.expectWeb(paletteItem).toBeVisible({ timeoutMs: 10_000 });
  await paletteItem.click();
  await sleep(800);
  const paletteToasts = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
  if (!paletteToasts.join('').includes('Executed from palette')) {
    throw new Error(`the palette command toast must surface, got ${JSON.stringify(paletteToasts)}`);
  }

  // shared-page overlay survival: dismiss any palette/dialog layer and reset
  // focus before leaving the command-palette page (cmdk dialogs swallow the
  // next page's pointers).
  for (let i = 0; i < 3; i += 1) {
    await ft.keyboard.press('Escape');
    await sleep(300);
  }
  await ft.evaluate<boolean>(`(document.activeElement instanceof HTMLElement) && document.activeElement.blur(), true`);

  await openRoute(ft, '/#/lab/crud', '[data-testid^="scenario-stage-"]');
  const crudStage2 = ft.locator('[data-testid="scenario-stage-crud-quick-edit-baseline"]');
  const stageCount2 = await crudStage2.count();
  if (stageCount2 === 0) {
    const diag = await ft.evaluate<string>('location.href + " || " + document.body.innerText.slice(0, 600)');
    throw new Error(`DIAG crud stage missing after route: ${diag}`);
  }
  {
    const diag2 = await ft.evaluate<string>(`(function () {
      var el = document.querySelector('[data-testid="scenario-stage-crud-quick-edit-baseline"]');
      if (!el) return 'gone';
      var chain = [];
      var cur = el;
      while (cur && cur !== document.documentElement) {
        var st = getComputedStyle(cur);
        chain.push(cur.tagName + '#' + (cur.getAttribute('data-testid') || cur.getAttribute('data-slot') || cur.className.toString().slice(0, 40)) + ' d=' + st.display + ' v=' + st.visibility + ' o=' + st.opacity + ' ariaH=' + cur.getAttribute('aria-hidden'));
        cur = cur.parentElement;
      }
      return chain.join(' | ');
    })()`);
    const visibleNow = await crudStage2.isVisible({ timeoutMs: 1_000 });
    if (!visibleNow) throw new Error(`DIAG2 stage present but hidden: ${diag2}`);
  }
  await ft.expectWeb(crudStage2).toBeVisible({ timeoutMs: 15_000 });
  const inlineInput = crudStage2.locator('input').first();
  await inlineInput.fill('Commit-Check');
  await sleep(300);
  const rowSaveIndex = await ft.evaluate<number | null>(`(function () {
    var buttons = Array.from(document.querySelectorAll('[data-testid="scenario-stage-crud-quick-edit-baseline"] button'));
    var idx = buttons.map(function (b, i) { return (b.textContent || '').includes('保存') ? i : -1; }).filter(function (i) { return i >= 0; });
    return idx.length >= 1 ? idx[0] : null;
  })()`);
  if (rowSaveIndex === null) throw new Error('the crud stage must expose a 保存 button');
  const rowSave = crudStage2.locator('button').nth(rowSaveIndex);
  {
    const rsVisible = await rowSave.isVisible({ timeoutMs: 10_000 });
    if (!rsVisible) {
      const rsDiag = await ft.evaluate<string>(`(function () {
        var buttons = Array.from(document.querySelectorAll('[data-testid="scenario-stage-crud-quick-edit-baseline"] button'));
        return buttons.map(function (b) { return JSON.stringify((b.textContent || '').slice(0, 20)) + (b.disabled ? '[disabled]' : ''); }).join(', ');
      })()`);
      throw new Error(`row save button not visible (index ${rowSaveIndex}); stage buttons: ${rsDiag}`);
    }
  }
  await rowSave.click();
  await sleep(1000);
  const crudToasts = await ft.evaluate<string[]>(
    `Array.from(document.querySelectorAll('[data-sonner-toast]')).map(function (el) { return el.textContent || ''; })`,
  );
  if (!crudToasts.join('').includes('Saved item')) {
    throw new Error(`the quick-save toast must surface on the inline row path too, got ${JSON.stringify(crudToasts)}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:labenv-toast');
  baseline = await errorBaseline(ft);

  // ── Case 11 (arc-component-gap G1I): strength meter tracks weak→strong ──
  await openRoute(ft, '/#/lab/input-password', '[data-testid="scenario-stage-password-strength-meter"]');
  const meterStage = ft.locator('[data-testid="scenario-stage-password-strength-meter"]');
  // Empty value: no strength row.
  const emptyMeterCount = await meterStage.locator('[data-slot="input-password-strength"]').count();
  if (emptyMeterCount !== 0) throw new Error(`empty value must render no strength row, got ${emptyMeterCount}`);
  const meterInput = meterStage.locator('input[type="password"]');
  await meterInput.fill('abc');
  await sleep(1200);
  const weak = await ft.evaluate<string | null>(`(function () {
    var el = document.querySelector('[data-testid="scenario-stage-password-strength-meter"] [data-slot="input-password-strength"]');
    return el ? el.getAttribute('aria-valuenow') : null;
  })()`);
  // Current contract (input-password-strength.tsx): sub-minimum-length values
  // get the new "太短" tier — level 0 (the old spec predated that tier).
  if (weak !== '0') throw new Error(`too-short value must read strength level 0, got ${weak}`);
  await meterInput.fill('Abcd1234!@#$');
  await sleep(1200);
  const strong = await ft.evaluate<{ now: string | null; active: number }>(`(function () {
    var stage = document.querySelector('[data-testid="scenario-stage-password-strength-meter"]');
    var meter = stage ? stage.querySelector('[data-slot="input-password-strength"]') : null;
    var segs = stage ? Array.from(stage.querySelectorAll('[data-slot="input-password-strength-segment"]')) : [];
    var filled = segs.filter(function (s) { return !/(^| )bg-muted( |$)/.test(s.className); }).length;
    return { now: meter ? meter.getAttribute('aria-valuenow') : null, active: filled };
  })()`);
  if (strong.now !== '4') throw new Error(`strong value must read strength 4, got ${strong.now}`);
  // Current segment contract (input-password-strength.tsx): segments carry a
  // fill class when index < filled; the old data-active attribute is gone.
  if (strong.active !== 4) {
    throw new Error(`all four segments must carry the strong fill class, got ${strong.active}`);
  }
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:strength-meter');

  // ── Case 10 (IS-lab-dialog-001): size full spans the viewport width ──
  await openRoute(ft, '/#/lab/dialog', '[data-testid^="scenario-stage-"]');
  const dialogStage = ft.locator('[data-testid="scenario-stage-c1a-dialog-size-matrix"]');
  {
    const dsVisible = await dialogStage.isVisible({ timeoutMs: 30_000 });
    if (!dsVisible) {
      const dsDiag = await ft.evaluate<string>('location.href + " || " + document.body.innerText.slice(0, 400)');
      throw new Error(`dialog size-matrix stage not visible after route open: ${dsDiag}`);
    }
  }
  await ft.getByRole('button', { name: 'Open full' }).click();
  const surface = ft.locator('[data-slot="dialog-surface"][data-size="full"]').first();
  await ft.expectWeb(surface).toBeVisible({ timeoutMs: 10_000 });
  const fullReading = await ft.evaluate<{ width: number; innerWidth: number }>(`(function () {
    var surface = document.querySelector('[data-slot="dialog-surface"][data-size="full"]');
    var rect = surface ? surface.getBoundingClientRect() : null;
    return { width: rect ? rect.width : 0, innerWidth: window.innerWidth };
  })()`);
  if (fullReading.width !== fullReading.innerWidth) {
    throw new Error(`full dialog must span the viewport width, got ${fullReading.width} vs ${fullReading.innerWidth}`);
  }
  // shared-page overlay survival: close the full dialog and reset focus before
  // leaving the page (the modal overlay aria-hides every later route's content).
  for (let i = 0; i < 3; i += 1) {
    await ft.keyboard.press('Escape');
    await sleep(300);
  }
  const surfaceGone = await ft.locator('[data-slot="dialog-surface"][data-size="full"]').isVisible({ timeoutMs: 5_000 });
  if (surfaceGone) throw new Error('the full dialog must close on Escape before leaving the page');
  await ft.evaluate<boolean>(`(document.activeElement instanceof HTMLElement) && document.activeElement.blur(), true`);
  await expectNoNewPageErrors(ft, baseline, 'renderer-lab-interaction-state:dialog-full');
  baseline = await errorBaseline(ft);

  return { cases: 11 };
}
