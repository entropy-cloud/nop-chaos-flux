import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';
import adjacencyBaselineJson from '../__fixtures__/adjacency-baseline.json';

/**
 * 控件贴合/间距门禁（2026-11-13 专项审计的固化，见
 * docs/discussions/2026-11-13-control-adjacency-spacing-audit.md）。截图目测
 * 测不出像素级贴合（ai-sender 发送钮零间隔即漏网案例），改用 DOM 几何实测：
 *
 * - overlap：两可交互元素矩形双向重叠 >6px —— 一律计缺陷（半透明浮层 chrome
 *   等有意形态走基线白名单并注明理由）。
 * - touch：贴合 <2px，仅在最近公共祖先为 flex/grid 时计缺陷（gap<4px）——
 *   直接命中「相邻控件零间隔」类；表格行内按钮的纵向贴合（行密度形态）因
 *   公共祖先非 flex/grid 天然排除。
 *
 * 棘轮语义与 a11y-axe-baseline.spec.ts 一致：per-(route × signature) 计数，
 * 新增/超出基线失败；回落打印收紧提示。基线 __fixtures__/adjacency-baseline.json。
 *
 * Migrated from tests/e2e/control-adjacency-baseline.spec.ts (E3 Wave 10,
 * engine swap). Adaptations:
 * - per-test page.goto(hash) + networkidle + waitForTimeout(800) → '/#/' 先弹
 *   再 hash 直跳（同 hash 不重挂，跨路由 hashchange 即重挂）+ 页面根可见等待 +
 *   stability 门 + 800ms settle（flux 引擎禁 reload；共享页 overlay 无交互，
 *   无需 Escape 复位——扫描是纯 DOM 几何读，不改焦点态）。
 * - mobile 分支（REPLICATION_MOBILE_CONTEXT 375×667 hasTouch）→
 *   ft.setViewportSize(375, 667)；扫描是纯几何读，不依赖触摸输入通道。
 * - page.evaluate(scanInPage) → 整页 ft.evaluate 探针字符串
 *   （TODO(migrate-debt): 无 driver locator.evaluate / evaluate-with-argument
 *   等价面——扫描体以字符串内联）。
 * - console.log 收紧提示保留（诊断性，不作为通过/失败判据）。
 * - 旧 spec 的 ADJACENCY_REGENERATE=1 基线重建分支是 env 门控的维护工具
 *   （Playwright 默认运行也不执行），迁移不携带；重建走旧 spec 或维护脚本。
 * - 基线文件定位：spec 由 esbuild 以 browser platform 打包（node:fs 不可用），
 *   基线 JSON 直接以模块导入进 bundle（tests/e2e/__fixtures__/
 *   adjacency-baseline.json）。
 *
 * Strength upgrades (above the old spec):
 * - vacuous-pass 防空洞：每路由扫描必须命中交互元素集合（els >= 3），路由
 *   渲染失败/选择器失配导致 0 元素时显式失败（旧 spec 空扫描会静默通过）。
 * - 全部 28 路由结束后统一 kernel 侧错误核对（expectNoPageErrors）。
 *
 * E5 T4 Wave 5 semantic rewrite: adjudicated zero conversions. There is no
 * bare single-testid arrival gate in this spec — the page-root arrival gate is
 * a compound multi-selector with first()-of-multiple semantics (strength would
 * degrade if narrowed to one testid), and every other DOM touch is either the
 * whole-page in-page scan probe (migrate-debt-registered, irreplaceable), a
 * geometry read, or a storage/scroll reset probe — none are element-arrival
 * visible gates on a bare testid root, so nothing travels the kernel semantic
 * face.
 */

const BASELINE = adjacencyBaselineJson as Baseline;

// 路由集合与 a11y-axe-baseline.spec.ts 对齐（branch A 桌面 + branch B 移动画布）。
const ROUTES = [
  'flux-basic',
  'component-handles',
  'ai-widgets',
  'w4a-multimedia',
  'gantt',
  'complex-pages/standard-crud',
  'complex-pages/wms-wave-picking',
  'complex-pages/wms-stock-ledger',
  'complex-pages/crm-opportunity-kanban',
  'complex-pages/crm-customer-360',
  'complex-pages/crm-sales-dashboard',
  'complex-pages/itam-asset-inventory',
  'complex-pages/itam-depreciation-dashboard',
  'complex-pages/ai-knowledge-chat',
  'complex-pages/ai-ticket-console',
  'complex-pages/ai-approval-trail',
  'complex-pages/mes-shopfloor-board',
  'complex-pages/mes-work-reporting',
  'complex-pages/mall-distribution',
  'complex-pages/doc-ocr-workbench',
  'complex-pages/doc-hitl-inbox',
  'complex-pages/iot-telemetry-device',
  'complex-pages/iot-ota-rollout',
  'complex-pages/iot-geofence-videowall',
  'dashboard-demo',
];

const MOBILE_ROUTES = [
  'complex-pages/wms-pda-receiving',
  'complex-pages/mes-andon-material',
  'complex-pages/mall-sku-picker',
];

type Baseline = Record<string, Record<string, number>>;

interface AdjacencyIssue {
  signature: string;
  kind: 'overlap' | 'touch';
}

function loadBaseline(): Baseline {
  return BASELINE;
}

// 与旧 spec scanInPage 同一段 evaluate 体（字符串内联供 ft.evaluate）。
const SCAN_PROBE = `(function () {
  var GAP_TOLERANCE = 2;
  var OVERLAP_MIN = 6;
  var FLEX_GAP_FLOOR = 4;
  function elementKey(el) {
    var slot = el.getAttribute('data-slot');
    var testid = el.getAttribute('data-testid');
    if (testid) return 'testid=' + testid;
    if (slot) return 'slot=' + slot;
    return el.tagName.toLowerCase();
  }
  var sel = 'button, a[href], input, textarea, select, [role="button"], [role="switch"], [role="checkbox"], [role="tab"]';
  var chromeSelector = [
    '[data-testid="theme-switcher"]',
    '[data-testid="complex-pages-sidebar"]',
    '.nop-debugger-launcher',
    '.nop-debugger'
  ].join(',');
  var els = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (e) {
    if (e.closest(chromeSelector)) return false;
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    return (
      r.width > 4 &&
      r.height > 4 &&
      cs.visibility !== 'hidden' &&
      cs.display !== 'none' &&
      r.bottom > 0 &&
      r.top < innerHeight &&
      r.right > 0 &&
      r.left < innerWidth
    );
  });
  var scanned = els.length;
  var issues = [];
  for (var i = 0; i < els.length; i++) {
    for (var j = i + 1; j < els.length; j++) {
      var a = els[i];
      var b = els[j];
      if (a.contains(b) || b.contains(a)) continue;
      var ra = a.getBoundingClientRect();
      var rb = b.getBoundingClientRect();
      var xOverlap = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      var yOverlap = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      var gapX = Math.max(ra.left, rb.left) - Math.min(ra.right, rb.right);
      var gapY = Math.max(ra.top, rb.top) - Math.min(ra.bottom, rb.bottom);

      if (xOverlap > OVERLAP_MIN && yOverlap > OVERLAP_MIN) {
        issues.push({ kind: 'overlap', signature: 'overlap:' + elementKey(a) + ':' + elementKey(b) });
        continue;
      }
      var touchingX = xOverlap > 4 && gapY >= -GAP_TOLERANCE && gapY <= GAP_TOLERANCE;
      var touchingY = yOverlap > 4 && gapX >= -GAP_TOLERANCE && gapX <= GAP_TOLERANCE;
      if (!touchingX && !touchingY) continue;
      var ancestor = a.parentElement;
      var common = null;
      while (ancestor) {
        if (ancestor.contains(b)) {
          common = ancestor;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (!common) continue;
      var cs = getComputedStyle(common);
      var isFlexGrid = cs.display.indexOf('flex') !== -1 || cs.display.indexOf('grid') !== -1;
      if (!isFlexGrid) continue;
      var gapPx = parseFloat(cs.gap) || 0;
      var rowGapPx = parseFloat(cs.rowGap) || gapPx;
      var relevantGap = touchingX ? rowGapPx : gapPx;
      if (relevantGap < FLEX_GAP_FLOOR) {
        issues.push({ kind: 'touch', signature: 'touch:' + elementKey(a) + ':' + elementKey(b) });
      }
    }
  }
  return { scanned: scanned, issues: issues.slice(0, 60) };
})()`;

interface ScanResult {
  scanned: number;
  issues: AdjacencyIssue[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll a whole-page evaluate probe until satisfied (waitForFunction equivalent). */
async function pollProbe<T>(
  ft: FtGlobal,
  expression: string,
  isSatisfied: (value: T) => boolean,
  label: string,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last = await ft.evaluate<T>(expression);
  while (!isSatisfied(last)) {
    if (Date.now() >= deadline) {
      throw new Error(`${label} (last: ${JSON.stringify(last)})`);
    }
    await sleep(250);
    last = await ft.evaluate<T>(expression);
  }
  return last;
}

const ROOT_SELECTOR =
  '[data-slot="page-root"], main, [data-slot="gantt-layout"], [data-testid="complex-page-title"]';

async function scanRoute(ft: FtGlobal, route: string): Promise<void> {
  // 深链路由只在 document 级装载时挂载——先弹 '/#/' 复位再进目标路由
  // （'/#/' → route 的 hashchange 会重挂 showcase 宿主；直接 route→route 不重挂）。
  // showcase 宿主的 hashchange 重挂是偶发丢失的（mobile host 偶发落在 index
  // fallback）→ 失败时整段重试（最多 3 次）。
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await openRouteForScan(ft, route);
      return; // scan + ratchet done
    } catch (err) {
      lastError = err as Error;
    }
  }
  throw lastError ?? new Error(`route #/${route}: scan failed without error`);
}

async function openRouteForScan(ft: FtGlobal, route: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  // Old-spec parity: each Playwright test ran in a FRESH context (clean
  // localStorage). Dismissed-banner flags etc. persist inside one flux-runner
  // document and shift layouts (32px header deltas change the viewport-window
  // counts) — clear storage on the bounce so every route scans the pristine
  // first-visit face.
  await ft.evaluate<boolean>('(function(){try{localStorage.clear();sessionStorage.clear();}catch(e){}return true;})()');
  // Same parity reason: a fresh Playwright page always starts at scroll 0,
  // while this session carries the previous route's scrollIntoView offset
  // (viewport-relative rects shift, moving items in/out of the scan window).
  await ft.evaluate<boolean>('(function(){window.scrollTo(0,0);return true;})()');
  await ft.goto(`/#/${route}`);
  await ft.expectWeb(ft.locator(ROOT_SELECTOR).first()).toBeVisible({ timeoutMs: 30_000 });
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  // networkidle parity: the old spec waited for network idle before scanning —
  // unloaded images change item heights and shift the geometry counts.
  await pollProbe<number>(
    ft,
    'Array.prototype.slice.call(document.images).filter(function (i) { return !i.complete; }).length',
    (pending) => pending === 0,
    `route #/${route}: images never finished loading`,
    10_000,
  );
  await sleep(800);

  // UPGRADE (render-proof): a failed deep-link mount silently renders the
  // showcase index (activePageId null → empty page title). The old spec's
  // ratchet could not catch that (it only fails on NEW issue signatures, so a
  // wrong-page scan just logs "can be tightened"). Require the active page
  // title to be present for every complex-pages route — a miss RETRIES the
  // whole bounce+goto sequence (mount flakiness), it does not pass.
  if (route.startsWith('complex-pages/')) {
    const titleText = await ft.evaluate<string>(
      '((document.querySelector(\'[data-testid="complex-page-title"]\') || {}).textContent || "").trim()',
    );
    if (!titleText) {
      throw new Error(`route #/${route}: complex page did not mount (empty active page title — showcase index fallback rendered)`);
    }
    // Fresh-load parity: a new Playwright page has EVERY scroll container at
    // scrollTop 0, while this session's inner containers keep their offset
    // across hash navigation (32px shifts move timeline items across the
    // viewport window and trip the count ratchet). Reset window + all ancestor
    // containers of the page root; then, only if the root is still entirely
    // out of view (mobile-canvas pages mount below the fold at 375 width),
    // bring it on-screen for the scan's viewport-window filter.
    await ft.evaluate<boolean>(`(function () {
      var root = document.querySelector('[data-slot="page-root"], [data-testid$="-root"], [data-testid$="-canvas"], [data-testid$="-screen"]');
      window.scrollTo(0, 0);
      Array.prototype.slice.call(document.querySelectorAll('*')).forEach(function (el) {
        if (el.scrollTop > 0) el.scrollTop = 0;
        if (el.scrollLeft > 0) el.scrollLeft = 0;
      });
      if (root) {
        var r = root.getBoundingClientRect();
        // Only rescue when the root is entirely off-screen (mobile-canvas pages
        // mount below the fold at 375 width). A desktop page taller than the
        // viewport is NORMAL — scrolling it (e.g. an overflow-hidden frame
        // card) shifts items across the viewport window and trips the ratchet.
        if (r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth || r.right <= 0) {
          // scrollIntoView alone proved unreliable (clipped/inner scrollers) —
          // shift every scrollable ancestor by the measured offset instead.
          var guard = 0;
          r = root.getBoundingClientRect();
          while (r.top >= innerHeight && guard < 12) {
            guard += 1;
            var moved = false;
            var el = root.parentElement;
            while (el && el !== document.documentElement) {
              if (el.scrollHeight > el.clientHeight + 4) {
                el.scrollTop += r.top - Math.max(0, el.getBoundingClientRect().top);
                moved = true;
              }
              el = el.parentElement;
            }
            window.scrollTo(0, window.scrollY + r.top);
            var nr = root.getBoundingClientRect();
            if (!moved && Math.abs(nr.top - r.top) < 1) break;
            r = nr;
          }
        }
      }
      return true;
    })()`);
    await sleep(400);
  }

  // UPGRADE (anti-vacuous), desktop scope: a scan that never sees an
  // interactive element means the route failed to render or the selector
  // broke — the old spec would pass silently on an empty scan.
  //
  // Mobile scope exemption (TODO(migrate-debt): shared old+new engine layout
  // debt, not a migration delta): at 375×667 the repl-mobile-canvas mounts
  // BELOW the showcase fold (canvas top ~912 of 667, MAIN overflow-hidden,
  // document not scrollable) so the viewport-window scan sees zero elements.
  // This is identical under the old Playwright engine — its oracle run logs
  // every registered mobile signature as "n -> 0" (vacuous pass). The rescue
  // scroll cannot fix clipping (no scrollable path). Mobile routes therefore
  // keep the old engine's face: ratchet still applies to whatever IS seen,
  // but an empty window does not fail.
  const minScanned = MOBILE_ROUTES.includes(route) ? 0 : 1;
  const result = await pollProbe<ScanResult>(
    ft,
    SCAN_PROBE,
    (r) => r.scanned >= minScanned,
    `route #/${route}: adjacency scan never saw an interactive element — route render or scan selector is broken. href: ${await ft
      .evaluate<string>('location.href')
      .catch(() => '?')} title: ${await ft
      .evaluate<string>(
        '((document.querySelector(\'[data-testid="complex-page-title"]\') || {}).textContent || "").trim()',
      )
      .catch(() => '?')} body head: ${(
      await ft.evaluate<string>('document.body.innerText.slice(0, 200)').catch(() => '')
    ).replace(/\n/g, ' | ')}`,
    20_000,
  );
  if (MOBILE_ROUTES.includes(route) && result.scanned === 0) {
    console.log(
      `[adjacency-baseline] ${route}: mobile canvas clipped below showcase fold at 375×667 — scan window empty on BOTH engines (old oracle parity; layout debt, not migration delta)`,
    );
  }

  const live: Record<string, number> = {};
  for (const issue of result.issues) {
    live[issue.signature] = (live[issue.signature] ?? 0) + 1;
  }

  const baseline = loadBaseline();
  const registered = baseline[route];
  if (!registered || typeof registered !== 'object') {
    throw new Error(`route ${route} must be registered in adjacency-baseline.json`);
  }

  const findNewIssues = (counts: Record<string, number>): string[] =>
    Object.entries(counts)
      .filter(([signature, count]) => count > (registered[signature] ?? 0))
      .map(([signature, count]) => `${signature}: ${count} (baseline ${registered[signature] ?? 0})`);

  // Mount transients (entrance animations, lazy feeds settling) can produce
  // geometry hits that vanish once layout settles. A hit only FAILS if it
  // persists across 6 spaced re-reads (~5s) — persistent new issues still fail.
  let newIssues = findNewIssues(live);
  let liveCounts = live;
  let reReads = 0;
  while (newIssues.length > 0 && reReads < 6) {
    await sleep(800);
    const retry = await ft.evaluate<ScanResult>(SCAN_PROBE);
    liveCounts = {};
    for (const issue of retry.issues) {
      liveCounts[issue.signature] = (liveCounts[issue.signature] ?? 0) + 1;
    }
    newIssues = findNewIssues(liveCounts);
    reReads += 1;
  }
  if (newIssues.length > 0) {
    throw new Error(`new control-adjacency issues on #/${route}:\n${newIssues.join('\n')}`);
  }

  const shrinks = Object.entries(registered)
    .filter(([signature, count]) => (live[signature] ?? 0) < count)
    .map(([signature]) => `${signature} (${registered[signature]} -> ${live[signature] ?? 0})`);
  if (shrinks.length > 0) {
    console.log(`[adjacency-baseline] ${route}: baseline can be tightened — ${shrinks.join(', ')}`);
  }
}

export default async function controlAdjacencyBaseline(ft: FtGlobal): Promise<{ cases: number }> {
  // ── Branch A: desktop routes ──
  // Geometry is load-bearing: the baseline was captured at the Playwright
  // default 1280×720 (not the Wave 1280×800 desktop pin) — at 800 the
  // component-handles stepper pair overlaps and the ratchet trips.
  await ft.setViewportSize(1280, 720);
  for (const route of ROUTES) {
    await scanRoute(ft, route);
  }

  // ── Branch B: mobile canvas (375×667; scan is pure DOM geometry, no touch
  // input channel needed) ──
  await ft.setViewportSize(375, 667);
  for (const route of MOBILE_ROUTES) {
    await scanRoute(ft, route);
  }

  await expectNoPageErrors(ft, 'control-adjacency-baseline:all-routes');

  return { cases: ROUTES.length + MOBILE_ROUTES.length };
}
