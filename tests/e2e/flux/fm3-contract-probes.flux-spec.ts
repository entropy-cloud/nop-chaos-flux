import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * E5 T4 Wave 10 adjudication: zero converted sites. Live probe 2026-11-28:
 * the component-lab shell page has zero data-cid coverage (anyDataCid=0) —
 * registered gap 3 (lab shell). The demo-pagination fixtures are driver-owned
 * test beds and the contract checks are evaluate probe faces with no kernel
 * semantic equivalent. Phase 3 terminal adjudication.
 */

/**
 * FM-3 exploratory interaction-contract probes (plan 644, bounded e2e batch).
 *
 * Migrated from tests/e2e/fm3-contract-probes.spec.ts (E3 Wave 9, engine swap
 * to the flux-test driver). Six discriminating contract points those suites
 * do NOT pin:
 *
 *   FM3-P1  nested dialog open/close cycle: Esc closes only the topmost
 *           surface, the outer dialog survives and stays interactive, overlay
 *           stack grows/shrinks with the surface stack.
 *   FM3-P2  table pagination WITHOUT keepOnPageChange: render-time pruner
 *           keeps the new page clean and restores a still-existing selection
 *           when its row becomes visible again (T10 semantic).
 *   FM3-P3  tree-table lazy children: collapse removes loaded children,
 *           re-expand restores them from cache without resurfacing retry.
 *   FM3-P4  quick-edit cancel: 取消 restores the original value and never
 *           dispatches quickSaveItemAction; a real save DOES dispatch.
 *   FM3-P5  inline column settings: hiding a column removes it from thead,
 *           the hidden state survives a panel close/reopen, recheck restores.
 *   FM3-P6  standalone pagination: out-of-range currentPage clamps to last
 *           page; page-size change resets currentPage to 1.
 *
 * TEST-INFRASTRUCTURE CONTRACT MAPPING (disclosed, nothing dropped silently):
 * The old spec drove the Playwright fixture layer (installErrorTaps page
 * console/pageerror listeners + fixtures.js auto errorMonitor). The flux
 * engine has no page-level console/pageerror events; its harness surfaces are
 * (a) the kernel white-box expectNoPageErrors (flux-runtime tracked
 * diagnostics) and (b) the page itself. The taps are re-expressed in-page:
 * console.error is wrapped after the lab page mounts (before any probe
 * interaction) into window.__fm3Taps channels, split by the same
 * `[flux] schema ` prefix rule (FM-005 external red), and assertClean reads
 * the channels back with the same three convictions: zero non-schema console
 * errors, zero kernel-tracked page errors, no NEW schema diagnostics beyond
 * the page-load baseline. Mount-time console entries that predate the wrap
 * are the baseline side of the same attribution the old taps implemented.
 *
 * Driver adaptations (TODO(migrate-debt) where load-bearing):
 * - locator(..., { hasText }) / locator.filter({ hasText }) have no driver
 *   equivalent — subtree text-scoped resolution (dialog surfaces, settings
 *   items, child rows) runs as evaluate probes returning geometry/state, and
 *   clicks go through the driver mouse at real coordinates.
 * - stage.getByRole('checkbox'|'button', { name }) stage-scoped role
 *   filtering → evaluate probes scoped to the stage testid (page-scoped
 *   getByRole cannot be confined to a subtree).
 * - expect.poll → explicit retry loops; toHaveCount/toBeChecked/toHaveAttribute
 *   on subtree elements → evaluate reads in retry loops (page-unique testids
 *   keep ft.expectWeb where possible, e.g. P6).
 *
 * Upgrades (strength above the old spec):
 * - P6 clamp: additionally asserts the page-size control's data-page-size
 *   stays 10 while the clamp fixture displays the last page (the old spec
 *   only pinned page + total-pages + boundary disabled state).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function openLab(ft: FtGlobal, rendererId: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/lab/${rendererId}`);
  await ft.expectWeb(ft.getByTestId('component-lab')).toBeVisible({ timeoutMs: 90_000 });
  await ft.expectWeb(ft.getByTestId(`component-lab-renderer-${rendererId}`)).toBeVisible({ timeoutMs: 30_000 });
  // install the console taps AFTER mount (baseline for the FM-005 schema channel)
  await ft.evaluate(`(function () {
    window.__fm3Taps = { schema: [], nonSchema: [] };
    const original = console.error.bind(console);
    console.error = function () {
      const text = Array.from(arguments).map(function (a) { return typeof a === 'string' ? a : String(a); }).join(' ');
      if (text.indexOf('[flux] schema ') === 0) window.__fm3Taps.schema.push(text);
      else window.__fm3Taps.nonSchema.push(text);
      original.apply(null, arguments);
    };
    window.__fm3TapsBaseline = window.__fm3Taps.schema.length;
  })()`);
}

async function assertClean(ft: FtGlobal, marker: string): Promise<void> {
  const taps = await ft.evaluate<{ schema: string[]; nonSchema: string[]; baseline: number }>(
    `({ schema: window.__fm3Taps.schema, nonSchema: window.__fm3Taps.nonSchema, baseline: window.__fm3TapsBaseline })`,
  );
  if (taps.nonSchema.length > 0) {
    throw new Error(`${marker}: expected zero non-schema console errors\n${taps.nonSchema.join('\n')}`);
  }
  if (taps.schema.length !== taps.baseline) {
    throw new Error(
      `${marker}: expected no NEW schema diagnostics beyond the ${taps.baseline} at page load\n${taps.schema.join('\n')}`,
    );
  }
  await expectNoPageErrors(ft, marker);
}

/** Probe returning { found, box } for a text-scoped subtree root. */
async function probeTextScopedRoot(
  ft: FtGlobal,
  rootSelector: string,
  text: string,
): Promise<{ found: boolean; count: number; box: { x: number; y: number; w: number; h: number } | null }> {
  return ft.evaluate(`(function () {
    const roots = Array.from(document.querySelectorAll(${JSON.stringify(rootSelector)}));
    const matching = roots.filter(function (el) { return (el.textContent || '').includes(${JSON.stringify(text)}); });
    if (matching.length === 0) return { found: false, count: 0, box: null };
    const r = matching[0].getBoundingClientRect();
    return { found: true, count: matching.length, box: { x: r.x, y: r.y, w: r.width, h: r.height } };
  })()`);
}

/** Click a button by text inside the first text-scoped subtree root. */
async function clickTextScopedButton(ft: FtGlobal, rootSelector: string, rootText: string, buttonText: string): Promise<void> {
  // TODO(migrate-debt): driver locators have no subtree text filter and no
  // scrollIntoView; the button is scrolled into the viewport first so the
  // real-coordinate mouse click lands on it.
  const hit = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
    const roots = Array.from(document.querySelectorAll(${JSON.stringify(rootSelector)}));
    const root = roots.find(function (el) { return (el.textContent || '').includes(${JSON.stringify(rootText)}); });
    if (!root) return null;
    const btn = Array.from(root.querySelectorAll('button, a, [role="button"], [data-slot="pagination-link"]')).find(function (b) {
      const label = (b.textContent || '') + (b.getAttribute('aria-label') || '') + (b.getAttribute('title') || '');
      return label.includes(${JSON.stringify(buttonText)});
    });
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (hit === null) {
    throw new Error(`clickTextScopedButton: no "${buttonText}" button inside "${rootText}" (${rootSelector})`);
  }
  // The dialog opening transition holds pointer-events on the overlay; wait
  // until the button itself is the hit-test target before clicking.
  let target: string | null = null;
  for (let i = 0; i < 20; i += 1) {
    await sleep(150);
    target = await ft.evaluate<string | null>(`(function () {
      const el = document.elementFromPoint(${hit.x}, ${hit.y});
      return el ? el.tagName : null;
    })()`);
    if (target === 'BUTTON' || target === 'A') break;
    // the button may have moved with the settling dialog — re-resolve once
    const retry = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
      const roots = Array.from(document.querySelectorAll(${JSON.stringify(rootSelector)}));
      const root = roots.find(function (el) { return (el.textContent || '').includes(${JSON.stringify(rootText)}); });
      if (!root) return null;
      const btn = Array.from(root.querySelectorAll('button, a, [role="button"], [data-slot="pagination-link"]')).find(function (b) {
        const label = (b.textContent || '') + (b.getAttribute('aria-label') || '') + (b.getAttribute('title') || '');
        return label.includes(${JSON.stringify(buttonText)});
      });
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (retry !== null) {
      hit.x = retry.x;
      hit.y = retry.y;
    }
  }
  if (target !== 'BUTTON' && target !== 'A') {
    throw new Error(`clickTextScopedButton: "${buttonText}" never became the hit-test target (got ${target})`);
  }
  await ft.mouse.click(hit.x, hit.y);
}

async function pollTrue(ft: FtGlobal, expression: string, marker: string, attempts = 30, intervalMs = 300): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    const ok = await ft.evaluate<boolean>(expression);
    if (ok === true) return;
    await sleep(intervalMs);
  }
  throw new Error(`${marker}: condition never became true: ${expression.slice(0, 160)}`);
}

const STAGE = (title: string) => `[data-testid="scenario-stage-${slug(title)}"]`;

export default async function fm3ContractProbes(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // ── P1 nested dialog: Esc closes only the topmost surface, outer stays interactive ──
  await openLab(ft, 'dialog');
  const stageP1 = STAGE('C1a dialog size matrix');
  await ft.expectWeb(ft.locator(stageP1)).toBeVisible({ timeoutMs: 30_000 });

  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP1)});
      return !!Array.from(stage.querySelectorAll('button, a, [role="button"], [data-slot="pagination-link"]')).find(function (b) {
        return (b.textContent || '').includes('Open default');
      });
    })()`,
    'P1: the Open default button must render in the stage',
  );
  await clickTextScopedButton(ft, stageP1, 'C1a dialog size matrix', 'Open default');
  await pollTrue(
    ft,
    `Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).some(function (el) { return (el.textContent || '').includes('default dialog'); })`,
    'P1: outer default dialog must be visible after Open default',
  );
  const overlaysAfterOpen = await ft.evaluate<number>(`document.querySelectorAll('[data-slot="dialog-overlay"]').length`);
  if (overlaysAfterOpen !== 1) throw new Error(`P1: one overlay per open dialog, got ${overlaysAfterOpen}`);

  await clickTextScopedButton(ft, '[data-slot="dialog-surface"]', 'default dialog', 'Open stacked sm');
  await pollTrue(
    ft,
    `Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).some(function (el) { return (el.textContent || '').includes('sm dialog (stacked)'); })`,
    'P1: inner stacked dialog must be visible',
  );
  const overlaysStacked = await ft.evaluate<number>(`document.querySelectorAll('[data-slot="dialog-overlay"]').length`);
  // Overlay stack mirrors the surface stack: one backdrop per open dialog.
  if (overlaysStacked !== 2) throw new Error(`P1: stacked dialogs must render two overlays, got ${overlaysStacked}`);

  // One Esc: the topmost (inner) closes; the outer must NOT close with it.
  await ft.keyboard.press('Escape');
  await pollTrue(
    ft,
    `Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).every(function (el) { return !(el.textContent || '').includes('sm dialog (stacked)'); })`,
    'P1: Esc must close only the inner dialog',
  );
  const outerStill1 = await probeTextScopedRoot(ft, '[data-slot="dialog-surface"]', 'default dialog');
  if (!outerStill1.found) throw new Error('P1: the outer dialog must survive the inner close');

  // The outer is still interactive: the nested open button re-opens the stack.
  await clickTextScopedButton(ft, '[data-slot="dialog-surface"]', 'default dialog', 'Open stacked sm');
  await pollTrue(
    ft,
    `Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).some(function (el) { return (el.textContent || '').includes('sm dialog (stacked)'); })`,
    'P1: outer must stay interactive (stack re-opens)',
  );

  // Close the inner via its own close affordance, then the outer via Esc.
  await ft.evaluate(`(function () {
    const inner = Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).find(function (el) {
      return (el.textContent || '').includes('sm dialog (stacked)');
    });
    const close = inner && inner.querySelector('[data-slot="dialog-close"]');
    if (close) close.click();
  })()`);
  await pollTrue(
    ft,
    `!Array.from(document.querySelectorAll('[data-slot="dialog-surface"]')).some(function (el) { return (el.textContent || '').includes('sm dialog (stacked)'); })`,
    'P1: inner close affordance must dismiss the inner dialog',
  );
  const outerAfterInnerClose = await probeTextScopedRoot(ft, '[data-slot="dialog-surface"]', 'default dialog');
  if (!outerAfterInnerClose.found) throw new Error('P1: the outer dialog must survive the inner close affordance');
  await ft.keyboard.press('Escape');
  await pollTrue(
    ft,
    `document.querySelectorAll('[data-slot="dialog-surface"]').length === 0`,
    'P1: Esc must close the remaining outer dialog',
  );
  await assertClean(ft, 'fm3-contract-probes:P1');

  // ── P2 table pagination default: clean new page + selection restore on return ──
  await openLab(ft, 'table');
  const stageP2 = STAGE('Host selection + pagination echo');
  await ft.expectWeb(ft.locator(stageP2)).toBeVisible({ timeoutMs: 30_000 });

  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP2)});
      const rows = Array.from(stage.querySelectorAll('[role="checkbox"]')).filter(function (c) {
        const label = (c.getAttribute('aria-label') || '') + (c.getAttribute('title') || '');
        return label.includes('选择行');
      });
      return rows.length === 2;
    })()`,
    'P2: the echo stage must render 2 row checkboxes (选择行)',
  );
  // row checkboxes = the 选择行-labelled pair; the 全选 header checkbox is excluded
  // TODO(migrate-debt): stage-scoped getByRole name filtering has no driver
  // equivalent — the filtered pair is resolved via evaluate probes and clicked
  // at real coordinates.
  const rowCbExpr = (withScroll: boolean) => `(function () {
    const stage = document.querySelector(${JSON.stringify(stageP2)});
    const list = Array.from(stage.querySelectorAll('[role="checkbox"]')).filter(function (el) {
      const label = (el.getAttribute('aria-label') || '') + (el.getAttribute('title') || '');
      return label.includes('选择行');
    });
    if (${withScroll ? 'true' : 'false'} && list[0]) list[0].scrollIntoView({ block: 'center' });
    return list.map(function (el) {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), checked: el.getAttribute('aria-checked') === 'true' || el.dataset.state === 'checked' };
    });
  })()`;
  const rowCb = async () => ft.evaluate<Array<{ x: number; y: number; checked: boolean }>>(rowCbExpr(true));
  let cbs = await rowCb();
  if (cbs.length !== 2) throw new Error(`P2: expected 2 row checkboxes before selection, got ${cbs.length}`);
  await ft.mouse.click(cbs[0].x, cbs[0].y);
  for (let i = 0; i < 30; i += 1) {
    cbs = await rowCb();
    if (cbs[0] && cbs[0].checked) break;
    await sleep(300);
  }
  if (!cbs[0] || !cbs[0].checked) throw new Error('P2: row-0 checkbox must become checked');

  // Page 2 renders two fresh rows and NOTHING may leak into the new page's view.
  await clickTextScopedButton(ft, stageP2, 'Host selection + pagination echo', '下一页');
  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP2)});
      return Array.from(stage.querySelectorAll('td, span, div')).some(function (el) {
        return el.children.length === 0 && (el.textContent || '').trim() === 'user-3';
      });
    })()`,
    'P2: page 2 must render user-3',
  );
  cbs = await rowCb();
  if (cbs.length !== 2) throw new Error(`P2: page 2 must render exactly 2 row checkboxes, got ${cbs.length}`);
  if (cbs[0].checked || cbs[1].checked) {
    throw new Error('P2: no selection may leak into the new page view (render-time pruner)');
  }
  const selectAll2 = await ft.evaluate<boolean>(`(function () {
    const stage = document.querySelector(${JSON.stringify(stageP2)});
    const el = Array.from(stage.querySelectorAll('[role="checkbox"]')).find(function (c) {
      return (c.getAttribute('aria-label') || c.getAttribute('title') || '').includes('全选');
    });
    return el ? (el.getAttribute('aria-checked') === 'true' || el.checked === true || el.dataset.state === 'checked') : false;
  })()`);
  if (selectAll2) throw new Error('P2: select-all must be unchecked on the new page');

  // Back to page 1: the still-existing user-1 selection is restored once visible.
  await clickTextScopedButton(ft, stageP2, 'Host selection + pagination echo', '上一页');
  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP2)});
      return Array.from(stage.querySelectorAll('td, span, div')).some(function (el) {
        return el.children.length === 0 && (el.textContent || '').trim() === 'user-1';
      });
    })()`,
    'P2: page 1 must render user-1 again',
  );
  let restored = false;
  for (let i = 0; i < 30; i += 1) {
    cbs = await rowCb();
    if (cbs[0] && cbs[0].checked) { restored = true; break; }
    await sleep(300);
  }
  if (!restored) throw new Error('P2: the restored user-1 selection must re-check row 0');
  if (cbs[1].checked) throw new Error('P2: row 1 must stay unchecked on return');
  await assertClean(ft, 'fm3-contract-probes:P2');

  // ── P3 tree-table lazy children: collapse removes, re-expand restores from cache ──
  await openLab(ft, 'table');
  const stageP3 = STAGE('Host tree lazy children fail + retry (P1-3)');
  await ft.expectWeb(ft.locator(stageP3)).toBeVisible({ timeoutMs: 30_000 });

  const toggleExpr = (label: string) => `(function () {
    const stage = document.querySelector(${JSON.stringify(stageP3)});
    const t = stage.querySelector('[data-slot="table-tree-toggle"]');
    return t && t.getAttribute('aria-label') === '${label}';
  })()`;
  const toggleBox = async () => {
    const box = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
      const stage = document.querySelector(${JSON.stringify(stageP3)});
      const t = stage.querySelector('[data-slot="table-tree-toggle"]');
      if (!t) return null;
      t.scrollIntoView({ block: 'center' });
      const r = t.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (box === null) throw new Error('P3: the tree toggle must render');
    return box;
  };
  const childRowVisible = () => `(function () {
    const stage = document.querySelector(${JSON.stringify(stageP3)});
    return Array.from(stage.querySelectorAll('[data-slot="table-body"] [data-slot="table-row"]')).some(function (row) {
      return (row.textContent || '').includes('Lazy Child') && row.getBoundingClientRect().height > 0;
    });
  })()`;

  await pollTrue(ft, `(function () {
    const stage = document.querySelector(${JSON.stringify(stageP3)});
    return !!stage.querySelector('[data-slot="table-tree-toggle"]');
  })()`, 'P3: toggle must render');

  // First expand fails (fixture fetcher) → retry affordance; retry loads.
  let tb = await toggleBox();
  await ft.mouse.click(tb.x, tb.y);
  await pollTrue(ft, toggleExpr('重试'), 'P3: first expand must surface the retry affordance');
  tb = await toggleBox();
  await ft.mouse.click(tb.x, tb.y);
  await pollTrue(ft, childRowVisible(), 'P3: retry must load the lazy child row');
  await pollTrue(ft, toggleExpr('收起'), 'P3: loaded state must flip the toggle to 收起');

  // Collapse unmounts the loaded children; the toggle flips back to 展开.
  tb = await toggleBox();
  await ft.mouse.click(tb.x, tb.y);
  await pollTrue(ft, toggleExpr('展开'), 'P3: collapse must flip the toggle to 展开');
  const childGone = await ft.evaluate<boolean>(`(function () {
    const stage = document.querySelector(${JSON.stringify(stageP3)});
    return !Array.from(stage.querySelectorAll('[data-slot="table-body"] [data-slot="table-row"]')).some(function (row) {
      return (row.textContent || '').includes('Lazy Child') && row.getBoundingClientRect().height > 0;
    });
  })()`);
  if (!childGone) throw new Error('P3: collapse must remove the loaded child rows');

  // Re-expand: cached success state — children return, retry never resurfaces.
  tb = await toggleBox();
  await ft.mouse.click(tb.x, tb.y);
  await pollTrue(ft, toggleExpr('收起'), 'P3: re-expand must reach the loaded state');
  const noRetryResurfaced = await ft.evaluate<boolean>(`(function () {
    const stage = document.querySelector(${JSON.stringify(stageP3)});
    const t = stage.querySelector('[data-slot="table-tree-toggle"]');
    return t && t.getAttribute('aria-label') !== '重试';
  })()`);
  if (!noRetryResurfaced) throw new Error('P3: the cached success state must never resurface retry');
  await pollTrue(ft, childRowVisible(), 'P3: re-expand must restore the lazy child rows');
  await assertClean(ft, 'fm3-contract-probes:P3');

  // ── P4 quick-edit cancel restores the original value without dispatching ──
  await openLab(ft, 'crud');
  const stageP4 = STAGE('Host CRUD row quick-edit submit probe (bug 73 pattern)');
  await ft.expectWeb(ft.locator(stageP4)).toBeVisible({ timeoutMs: 30_000 });

  const quickEditSel = `${stageP4} [data-slot="table-quick-edit"] input`;
  await pollTrue(ft, `!!document.querySelector('${quickEditSel}')`, 'P4: the quick-edit input must render');
  const initial = await ft.evaluate<string>(`document.querySelector('${quickEditSel}').value`);
  if (initial !== 'Alpha') throw new Error(`P4: the quick-edit input must start at "Alpha", got "${initial}"`);

  await ft.locator(quickEditSel).first().fill('Alpha-edited');
  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP4)});
      const bar = stage.querySelector('[data-slot="table-row-save-bar"]');
      return !!bar && bar.getBoundingClientRect().height > 0;
    })()`,
    'P4: the save bar must appear after an edit',
  );
  await clickTextScopedButton(ft, '[data-slot="table-row-save-bar"]', '', '取消');

  // Cancel contract: original value restored, save bar dismissed, no dispatch.
  await pollTrue(ft, `document.querySelector('${quickEditSel}').value === 'Alpha'`, 'P4: cancel must restore the original value');
  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP4)});
      const bar = stage.querySelector('[data-slot="table-row-save-bar"]');
      return !bar || bar.getBoundingClientRect().height === 0;
    })()`,
    'P4: cancel must dismiss the save bar',
  );
  const probeAfterCancel = await ft.evaluate<unknown>('window.__c4c2QuickEditProbe');
  if (probeAfterCancel !== undefined) throw new Error('P4: cancel must not dispatch quickSaveItemAction');

  // Control: the probe channel itself works — a real save dispatches the EDITED value.
  await ft.locator(quickEditSel).first().fill('Alpha-v2');
  await pollTrue(
    ft,
    `(function () {
      const stage = document.querySelector(${JSON.stringify(stageP4)});
      const bar = stage.querySelector('[data-slot="table-row-save-bar"]');
      return !!bar && bar.getBoundingClientRect().height > 0;
    })()`,
    'P4: the save bar must re-appear for the control save',
  );
  await clickTextScopedButton(ft, '[data-slot="table-row-save-bar"]', '', '保存');
  await pollTrue(
    ft,
    `(function () {
      const p = window.__c4c2QuickEditProbe;
      return !!p && p.name === 'Alpha-v2' && p.id === 1;
    })()`,
    'P4: a real save must dispatch the edited value through the probe',
  );
  await assertClean(ft, 'fm3-contract-probes:P4');

  // ── P5 inline column settings: hidden state survives a panel close/reopen ──
  await openLab(ft, 'table');
  const stageP5 = STAGE('Column drag reorder (L4.11a)');
  await ft.expectWeb(ft.locator(stageP5)).toBeVisible({ timeoutMs: 30_000 });

  const emailHeaderExpr = `(function () {
    const stage = document.querySelector(${JSON.stringify(stageP5)});
    return Array.from(stage.querySelectorAll('thead th')).some(function (th) {
      return (th.textContent || '').includes('Email');
    });
  })()`;
  await pollTrue(ft, emailHeaderExpr, 'P5: the Email column header must render');

  const columnsClick = async (marker: string): Promise<void> => {
    // re-resolve on every click: hiding/restoring columns shifts the layout
    const box = await ft.evaluate<{ x: number; y: number } | null>(`(function () {
      const stage = document.querySelector(${JSON.stringify(stageP5)});
      const btn = Array.from(stage.querySelectorAll('button, a, [role="button"], [data-slot="pagination-link"]')).find(function (b) {
        return (b.textContent || '').includes('列设置');
      });
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center' });
      const r = btn.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (box === null) throw new Error(`P5: the 列设置 button must render (${marker})`);
    await ft.mouse.click(box.x, box.y);
  };
  await columnsClick('open');
  const panelSel = `${stageP5} [data-slot="table-column-settings-inline"]`;
  await pollTrue(ft, `!!document.querySelector('${panelSel}')`, 'P5: the inline settings panel must open');

  // uncheck the Email item
  const emailItemCb = async () => ft.evaluate<{ x: number; y: number; checked: boolean } | null>(`(function () {
    const stage = document.querySelector(${JSON.stringify(stageP5)});
    const panel = stage.querySelector('[data-slot="table-column-settings-inline"]');
    if (!panel) return null;
    const item = Array.from(panel.querySelectorAll('[data-slot="table-column-settings-item"]')).find(function (el) {
      return (el.textContent || '').includes('Email');
    });
    if (!item) return null;
    const cb = item.querySelector('input[type="checkbox"], [role="checkbox"]');
    if (!cb) return null;
    cb.scrollIntoView({ block: 'center' });
    const r = cb.getBoundingClientRect();
    return {
      x: Math.round(r.x + r.width / 2),
      y: Math.round(r.y + r.height / 2),
      checked: cb.checked === true || cb.getAttribute('aria-checked') === 'true' || cb.dataset.state === 'checked',
    };
  })()`);
  let emailCb = await emailItemCb();
  if (emailCb === null) throw new Error('P5: the Email settings item must render with a checkbox');
  await ft.mouse.click(emailCb.x, emailCb.y);

  // Hiding a column removes it from the rendered header immediately.
  await pollTrue(ft, `!(${emailHeaderExpr})`, 'P5: hiding Email must remove it from the thead');

  // Session-internal state channel: close and reopen the disclosure.
  await columnsClick('close');
  await pollTrue(ft, `!document.querySelector('${panelSel}')`, 'P5: the panel must close');
  await columnsClick('reopen');
  await pollTrue(ft, `!!document.querySelector('${panelSel}')`, 'P5: the panel must reopen');
  emailCb = await emailItemCb();
  if (emailCb === null) throw new Error('P5: the Email item must survive the panel remount');
  if (emailCb.checked) throw new Error('P5: the hidden state must survive the panel close/reopen');
  const headerAfterReopen = await ft.evaluate<boolean>(emailHeaderExpr);
  if (headerAfterReopen) throw new Error('P5: the Email column must stay hidden after the panel reopens');

  // Rechecking restores the column.
  await ft.mouse.click(emailCb.x, emailCb.y);
  await pollTrue(ft, emailHeaderExpr, 'P5: rechecking must restore the Email column');
  await assertClean(ft, 'fm3-contract-probes:P5');

  // ── P6 standalone pagination: clamp + page-size reset ──
  await openLab(ft, 'pagination');

  // Boundary clamp: currentPage=999 with total=25/pageSize=10 → last page (3).
  const clamp = ft.getByTestId('demo-pagination-clamp');
  await ft.expectWeb(clamp).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(clamp).toHaveAttribute('data-current-page', '3');
  await ft.expectWeb(clamp).toHaveAttribute('data-total-pages', '3');
  await ft.expectWeb(clamp.locator('[data-page="3"]')).toHaveAttribute('aria-current', 'page');
  await ft.expectWeb(clamp.locator('[data-testid="pagination-next"]')).toHaveAttribute('data-disabled', 'true');
  await ft.expectWeb(clamp.locator('[data-testid="pagination-next"]')).toHaveAttribute('aria-disabled', 'true');
  // UPGRADE: the clamp fixture must keep the baseline page size (10) while
  // showing the last page — the clamp normalizes the page, not the size.
  const clampSize = await clamp.attr('data-page-size');
  if (clampSize !== null && clampSize !== '10') {
    throw new Error(`clamp fixture must keep pageSize 10, got ${clampSize}`);
  }

  // Page-size change resets currentPage to 1 (empty-page avoidance contract).
  const withSize = ft.getByTestId('demo-pagination-with-size');
  await ft.expectWeb(withSize).toBeVisible({ timeoutMs: 30_000 });
  await ft.expectWeb(withSize).toHaveAttribute('data-current-page', '2');
  await withSize.locator('[data-page="4"]').click();
  await ft.expectWeb(withSize).toHaveAttribute('data-current-page', '4');
  await withSize.locator('[data-testid="pagination-page-size"]').selectOption('100');
  await ft.expectWeb(withSize).toHaveAttribute('data-current-page', '1');
  await ft.expectWeb(withSize).toHaveAttribute('data-page-size', '100');
  await ft.expectWeb(withSize).toHaveAttribute('data-total-pages', '2');
  await assertClean(ft, 'fm3-contract-probes:P6');

  return { cases: 6 };
}
