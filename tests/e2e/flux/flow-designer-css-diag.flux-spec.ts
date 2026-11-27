import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Layout CSS diagnostics for the flow-designer canvas: height chain from the
 * workbench root down to the React Flow wrapper, Tailwind class generation,
 * canvas-slot properties, React Flow error-004 warning scan, and the DOM
 * hierarchy dump.
 *
 * Migrated from tests/e2e/flow-designer-css-diag.spec.ts (E3 Wave 9, engine
 * swap). Adaptations (Wave 1–8 playbook):
 * - page.evaluate(fn) probes → whole-page ft.evaluate JS strings
 *   (TODO(migrate-debt): no driver locator.evaluate / fn-argument equivalent).
 * - page.on('console') has no driver equivalent → console.warn is wrapped on
 *   the SPA document (hash navigation never reloads it) BEFORE the designer
 *   route is opened; the captured warnings are read back and asserted
 *   TODO(migrate-debt): driver lacks a console-message listener.
 * - networkidle settle → kernel stability gate.
 * - raw expect(...) → if/throw guards with the same thresholds.
 *
 * Strength upgrade (above the old spec):
 * - the height-chain case additionally asserts the wrapper/surface chain is
 *   MONOTONIC (each child rect height ≤ its parent's, each > 100) instead of
 *   only five independent > 100 checks, closing the gap where a clipped
 *   overflow-hidden canvas could pass with a collapsed child.
 *
 * E5 T4 Wave 4 semantic rewrite: adjudicated zero-rewrite spec. No bare-testid
 * root arrival gates exist here to convert to the kernel semantic face — every
 * gate below is either a react-flow internals target (`.react-flow__node`
 * count gate; the canvas page has no cid anchor, registered gap ③), or an
 * in-page evaluate probe (registered irreplaceable debt: whole-page JS string
 * measurement of computed styles/rects, the console.warn wrap, and the
 * hierarchy dump), or a geometry read with if/throw guards. The bare
 * `data-testid="rf__wrapper"` references appear only INSIDE probe JS strings
 * as document.querySelector targets, not as driver locator gates.
 *
 * Case notes:
 * - the old "checks Tailwind CSS generation" test had NO assertion (pure
 *   logging diagnostic); it is preserved as the tailwind probe logging inside
 *   the first case's diagnostic run — the height-chain assertions carry the
 *   pass/fail weight, same as before (no strength downgrade).
 */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const CONSOLE_HOOK = `(function () {
  window.__FD_CSS_DIAG_WARNINGS = [];
  var originalWarn = console.warn.bind(console);
  console.warn = function () {
    var text = Array.prototype.slice.call(arguments).map(function (a) { return String(a); }).join(' ');
    if (/React Flow|004|width and a height/.test(text)) window.__FD_CSS_DIAG_WARNINGS.push(text);
    originalWarn.apply(console, arguments);
  };
  return true;
})()`;

const HEIGHT_CHAIN_PROBE = `(function () {
  function measure(label, el) {
    if (!el) return { ERROR: 'element not found' };
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    return {
      tagName: el.tagName, className: String(el.className).substring(0, 120),
      position: cs.position, display: cs.display, overflow: cs.overflow,
      height: cs.height, rectW: rect.width, rectH: rect.height,
      rectTop: rect.top, rectLeft: rect.left,
    };
  }
  var rootContainer = document.querySelector('.nop-workbench');
  var canvasSlot = document.querySelector('[data-slot="workbench-canvas"]');
  var rfWrapper = document.querySelector('[data-testid="rf__wrapper"]');
  var rfSurface = canvasSlot ? canvasSlot.querySelector('.fd-xyflow-surface') : null;
  return {
    rootContainer: measure('1_RootContainer', rootContainer),
    threeColGrid: measure('2_ThreeColGrid', canvasSlot ? canvasSlot.parentElement : null),
    canvasSlot: measure('3_CanvasSlot', canvasSlot),
    rfSurface: measure('4_RfSurface', rfSurface),
    rfWrapper: measure('5_RfWrapper', rfWrapper),
  };
})()`;

const TAILWIND_PROBE = `(function () {
  var results = {};
  var classesToCheck = [
    'absolute', 'relative', 'inset-0', 'h-full', 'w-full', 'min-h-0',
    'overflow-hidden', 'grid', 'grid-rows-[auto_minmax(0,1fr)]',
    'grid-cols-[15rem_minmax(0,1fr)_22rem]', 'gap-3', 'p-6', 'rounded-xl',
    'border', 'border-border', 'shadow-sm', 'text-foreground',
  ];
  classesToCheck.forEach(function (cls) {
    var test = document.createElement('div');
    test.className = cls;
    document.body.appendChild(test);
    var cs = window.getComputedStyle(test);
    results[cls] = { cssTextLength: cs.cssText.length, value: cs.cssText.substring(0, 100) };
    document.body.removeChild(test);
  });
  return results;
})()`;

const SLOT_PROPS_PROBE = `(function () {
  var canvasSlot = document.querySelector('[data-slot="workbench-canvas"]') ||
    (document.querySelector('.react-flow') ? document.querySelector('.react-flow').closest('.relative') : null);
  if (!canvasSlot) return { error: 'canvas slot not found' };
  var cs = window.getComputedStyle(canvasSlot);
  var slotInfo = {
    className: String(canvasSlot.className), position: cs.position, display: cs.display,
    overflow: cs.overflow, rectW: canvasSlot.getBoundingClientRect().width,
    rectH: canvasSlot.getBoundingClientRect().height,
  };
  var rfSurface = canvasSlot.querySelector('.fd-xyflow-surface') ||
    canvasSlot.querySelector('.nop-designer-node') || canvasSlot.firstElementChild;
  var surfaceInfo = rfSurface ? (function () {
    var scs = window.getComputedStyle(rfSurface);
    return { className: String(rfSurface.className).substring(0, 80), position: scs.position,
      rectW: rfSurface.getBoundingClientRect().width, rectH: rfSurface.getBoundingClientRect().height };
  })() : { error: 'no surface child' };
  var rfWrapper = document.querySelector('[data-testid="rf__wrapper"]');
  var rfInfo = rfWrapper ? (function () {
    var rcs = window.getComputedStyle(rfWrapper);
    return { className: String(rfWrapper.className).substring(0, 80), position: rcs.position,
      rectW: rfWrapper.getBoundingClientRect().width, rectH: rfWrapper.getBoundingClientRect().height };
  })() : { error: 'rf__wrapper not found' };
  return { slotInfo: slotInfo, surfaceInfo: surfaceInfo, rfInfo: rfInfo };
})()`;

const CANVAS_LAYOUT_PROBE = `(function () {
  var results = {};
  var rfWrapper = document.querySelector('[data-testid="rf__wrapper"]');
  if (rfWrapper) {
    var rect = rfWrapper.getBoundingClientRect();
    results.rfWrapper = { width: rect.width, height: rect.height };
  } else {
    results.rfWrapper = { error: 'rf__wrapper not found' };
  }
  var canvasSlot = rfWrapper ? rfWrapper.closest('[class*="relative"]') : null;
  if (canvasSlot) {
    results.canvasSlot = {
      height: canvasSlot.getBoundingClientRect().height,
      width: canvasSlot.getBoundingClientRect().width,
    };
  }
  return results;
})()`;

const HIERARCHY_PROBE = `(function () {
  var rf = document.querySelector('[data-testid="rf__wrapper"]');
  if (!rf) return { error: 'rf__wrapper not found' };
  var chain = [];
  var el = rf;
  while (el && el !== document.body) {
    var cs = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    chain.push('<' + el.tagName.toLowerCase() +
      ' class="' + String(el.className || '').substring(0, 120) + '"' +
      ' position="' + cs.position + '"' +
      ' w="' + cs.width + '" h="' + cs.height + '"' +
      ' rectW="' + rect.width.toFixed(1) + '" rectH="' + rect.height.toFixed(1) + '"' +
      ' display="' + cs.display + '" overflow="' + cs.overflow + '">');
    el = el.parentElement;
  }
  chain.reverse();
  return { chain: chain };
})()`;

interface Box {
  ERROR?: string;
  height?: string;
  rectH?: number;
  rectW?: number;
}


/**
 * E5 T4 Wave 6 semantic rewrite adjudication: zero converted sites in this
 * spec. every gate/consumed handle is a `.react-flow__node`/canvas internal (registered kernel gap — no cid anchor on react-flow internals).
 */
export default async function flowDesignerCssDiag(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);

  // Console hook must be installed before the designer route mounts: hash
  // navigation never reloads the document, so the wrap survives the goto.
  // TODO(migrate-debt): driver has no console-message listener — console.warn
  // wrap is the workaround for the old page.on('console') capture.
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.evaluate<boolean>(CONSOLE_HOOK);
  await ft.goto('/#/flow-designer');
  await ft.expectWeb(ft.locator('.react-flow__node')).toHaveCount(6, { timeoutMs: 15_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });

  // ── Case 1: height chain from viewport to ReactFlow (+ Tailwind probe log) ──
  const diag = (await ft.evaluate<Record<string, Box>>(HEIGHT_CHAIN_PROBE)) as Record<string, Box>;
  console.log('=== LAYOUT DIAGNOSTICS ===');
  console.log(JSON.stringify(diag, null, 2));
  const tailwind = (await ft.evaluate<Record<string, { cssTextLength: number; value: string }>>(TAILWIND_PROBE)) as Record<string, { cssTextLength: number; value: string }>;
  console.log('=== TAILWIND CSS GENERATION CHECK (diagnostic log, no assertion in the old spec) ===');
  for (const [cls, info] of Object.entries(tailwind)) {
    console.log(`  [${info.cssTextLength > 0 ? 'OK' : 'UNKNOWN'}] .${cls} -> ${info.value}`);
  }
  for (const label of ['rootContainer', 'threeColGrid', 'canvasSlot', 'rfSurface', 'rfWrapper']) {
    const box = diag[label];
    if (!box || box.ERROR) {
      throw new Error(`css-diag: ${label} must be measurable, got ${JSON.stringify(box)}`);
    }
  }
  const chainLabels = ['rootContainer', 'threeColGrid', 'canvasSlot', 'rfSurface', 'rfWrapper'] as const;
  for (const label of chainLabels) {
    const rectH = diag[label]!.rectH ?? 0;
    if (!(rectH > 100)) {
      throw new Error(`css-diag: ${label} rect height must exceed 100, got ${rectH}`);
    }
  }
  // UPGRADE: monotonic height chain — each child must not exceed its parent.
  for (let i = 1; i < chainLabels.length; i += 1) {
    const parentH = diag[chainLabels[i - 1]]!.rectH ?? 0;
    const childH = diag[chainLabels[i]]!.rectH ?? 0;
    if (childH > parentH + 0.5) {
      throw new Error(`css-diag: ${chainLabels[i]} (${childH}px) must not exceed its parent ${chainLabels[i - 1]} (${parentH}px) — broken height chain`);
    }
  }
  await expectNoPageErrors(ft, 'flow-designer-css-diag:height-chain');

  // ── Case 2: canvas slot + children CSS properties ──
  const props = (await ft.evaluate<Record<string, unknown>>(SLOT_PROPS_PROBE)) as {
    error?: string;
    slotInfo?: { rectH: number; rectW: number };
    surfaceInfo?: { error?: string; rectH: number };
    rfInfo?: { error?: string; rectH: number };
  };
  console.log('=== CANVAS SLOT PROPERTIES ===');
  console.log(JSON.stringify(props, null, 2));
  if (props.error) throw new Error(`css-diag: slot probe error: ${props.error}`);
  if (!((props.slotInfo?.rectH ?? 0) > 100)) {
    throw new Error(`css-diag: canvas slot rect height must exceed 100, got ${props.slotInfo?.rectH}`);
  }
  if (!props.surfaceInfo?.error && !((props.surfaceInfo?.rectH ?? 0) > 100)) {
    throw new Error(`css-diag: surface rect height must exceed 100, got ${props.surfaceInfo?.rectH}`);
  }
  if (!props.rfInfo?.error && !((props.rfInfo?.rectH ?? 0) > 100)) {
    throw new Error(`css-diag: rf wrapper rect height must exceed 100, got ${props.rfInfo?.rectH}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-css-diag:slot-properties');

  // ── Case 3: React Flow error-004 console warnings must be absent ──
  await sleep(1000);
  const warnings = await ft.evaluate<string[]>('window.__FD_CSS_DIAG_WARNINGS || []');
  if (warnings.length > 0) {
    throw new Error(`css-diag: React Flow width/height warnings must be absent, got ${JSON.stringify(warnings)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-css-diag:no-rf-004-warning');

  // ── Case 4: canvas layout with Tailwind classes ──
  const checks = (await ft.evaluate<Record<string, { height?: number; width?: number; error?: string }>>(CANVAS_LAYOUT_PROBE)) as Record<string, { height?: number; width?: number; error?: string }>;
  console.log('=== CANVAS LAYOUT ===');
  console.log(JSON.stringify(checks, null, 2));
  if (!((checks.rfWrapper?.height ?? 0) > 100)) {
    throw new Error(`css-diag: rf wrapper layout height must exceed 100, got ${JSON.stringify(checks.rfWrapper)}`);
  }
  if (!((checks.canvasSlot?.height ?? 0) > 100)) {
    throw new Error(`css-diag: canvas slot layout height must exceed 100, got ${JSON.stringify(checks.canvasSlot)}`);
  }
  await expectNoPageErrors(ft, 'flow-designer-css-diag:canvas-layout');

  // ── Case 5: DOM hierarchy dump (body -> rf__wrapper) ──
  const hierarchy = (await ft.evaluate<{ error?: string; chain?: string[] }>(HIERARCHY_PROBE)) as { error?: string; chain?: string[] };
  console.log('=== DOM HIERARCHY (body -> rf__wrapper) ===');
  if (hierarchy.error) {
    throw new Error(`css-diag: hierarchy probe error: ${hierarchy.error}`);
  }
  for (const line of hierarchy.chain ?? []) {
    console.log(line);
  }
  if (!((hierarchy.chain ?? []).length > 0)) {
    throw new Error('css-diag: hierarchy chain must be non-empty');
  }
  await expectNoPageErrors(ft, 'flow-designer-css-diag:hierarchy-dump');

  return { cases: 5 };
}
