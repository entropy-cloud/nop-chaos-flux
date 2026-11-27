import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * Plan 818 — V3 IoT 围栏地图与视频墙页 focused e2e (D4 §5 V3 断言清单 ①-④ +
 * focus ①-③). Pillar one (programmatic interactions, __replIotCalls evidence
 * + write mirror) + pillar three (focus). Pillar two (axe) follows the D4
 * §3.4 branch-C decision recorded in a11y-axe-baseline.spec.ts.
 *
 * Migrated from tests/e2e/replication-iot-geofence-videowall.spec.ts (E3
 * Wave 6 batch 6, engine swap; assertTrackedPageErrors upgraded to kernel
 * white-box expectNoPageErrors per logical case — the old spec had no error
 * allowances at all, and the live faces probed kernel-clean).
 *
 * Session-shape adaptations (single-document run):
 * - Bounce = goto '/#/' + UNMOUNT GATE (poll until the page root leaves the
 *   DOM) + stability + goto route. The gate matters for this app: a fast
 *   bounce lets both hashchange events coalesce into one React batch and the
 *   showcase (with its showcase-env mock closures) never unmounts. With the
 *   gate every case starts from the seed state (old fresh-page semantics).
 * - __replIotTestHooks is RESET ({} fresh) per case — the deliberate
 *   exception to the preserve-hooks rule: appendFenceEvent closes over the
 *   showcase-env-owned events array, and the gated bounce rebuilds the env,
 *   so a preserved hook would append into the dead surface's array and the
 *   polling data source would never grow. A fresh object makes the first
 *   ReplIot__ request of the new mount install the CURRENT closure's hook
 *   (the spec waits for the hook to reappear before calling it).
 * - Endpoint counters reset per case (window globals survive the bounce).
 *
 * Pin clicks keep the old mechanics: the exposed `__flux_map_<schema id>`
 * instance resolves the feature coordinate → map pixel → viewport-absolute
 * point, then a REAL CDP mouse click (ft.mouse.click) — identical to the old
 * page.mouse.click path. TODO(migrate-debt): the OpenLayers view can report
 * features before getPixelFromCoordinate resolves (probed: null pixel right
 * after the feature count reached 6), so clickPin polls until the pixel is
 * non-null instead of the old bare expect.poll on the feature count.
 *
 * Other evaluate fallbacks (TODO(migrate-debt), no driver equivalent):
 * expect.poll → explicit retry loops; dialog hasText filter → visible-surface
 * text scan (Base UI keeps closed dialogs mounted-hidden — drawer-close
 * asserts poll the getBoundingClientRect().height > 0 count to zero);
 * locator.evaluate / xpath descendant-or-self::video / toBeFocused →
 * whole-page ft.evaluate probes.
 *
 * Strength upgrades vs the old spec:
 * - openV3 gates on a RESOLVABLE DEV-1001 pixel (view + projection ready),
 *   not just the feature count — the click target is proven clickable before
 *   any case starts.
 * - focus③ asserts the drawer tree text BEFORE the focus walk and requires
 *   the tree item to be reached within the same 10-tab budget as the old
 *   spec while the dialog-close poll now also proves zero VISIBLE dialog
 *   surfaces (mounted-hidden leftovers cannot satisfy it).
 *
 * E5 T4 Wave 10 semantic rewrite: the iot-geofence-videowall-root arrival
 * gate travels the kernel semantic face (`ft.expect.cid('iot-geofence-videowall-root').visible()` retry
 * — live probe 2026-11-28, selfCid=6 non-null). Adjudicated residuals with no
 * kernel semantic equivalent (Phase 3 terminal adjudication): the
 * complex-page-title h1 has no cid anchor (probe closestCid null) and its
 * toContainText content face would be a strength downgrade bare-cid'd; the
 * pin/fence-map OpenLayers internals, the events/timeline table content
 * faces, the real mouse clicks (real-input channel), and the whole-page
 * evaluate probe reads stay locator- or probe-based.
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

const COUNTERS_KEY = '__replIotCalls';
const HOOKS_KEY = '__replIotTestHooks';
const PIN_MAP = 'iot-geofence-videowall-map';
const FENCE_MAP = 'iot-geofence-videowall-fence-map';
const POLL_TIMEOUT = 9_000;
/** Seed fence events (mock seedFenceEvents): 5 rows, DEV-1001 owns 2. */
const SEED_EVENTS = 5;
const ROOT = '[data-testid="iot-geofence-videowall-root"]';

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

async function callCount(ft: FtGlobal, endpoint: string): Promise<number> {
  const calls = await ft.evaluate<Record<string, number>>(`window['${COUNTERS_KEY}'] ?? {}`);
  return calls[endpoint] ?? 0;
}

async function expectEndpointCall(ft: FtGlobal, endpoint: string, atLeast: number, timeoutMs = 8_000): Promise<void> {
  await pollUntil(ft, `endpoint ${endpoint} >= ${atLeast}`, timeoutMs, async () => (await callCount(ft, endpoint)) >= atLeast);
}

async function hooksData(ft: FtGlobal): Promise<Record<string, unknown>> {
  return ft.evaluate<Record<string, unknown>>(`window['${HOOKS_KEY}'] ?? {}`);
}

/** Feature count of a map's vector data layer (map-demo probe shape). */
async function vectorFeatureCount(ft: FtGlobal, mapId: string): Promise<number> {
  return ft.evaluate<number>(
    `(() => { const exposed = window['__flux_map_${mapId}']; const layer = exposed?.map?.getLayers?.().getArray().find((item) => item.constructor.name === 'VectorLayer'); return layer ? layer.getSource().getFeatures().length : -1; })()`,
  );
}

async function openV3(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  // UNMOUNT GATE (see header): the showcase env must rebuild for a fresh
  // mock session.
  await pollUntil(ft, 'page root unmounts on /#/', 10_000, async () =>
    ft.evaluate<boolean>(`!document.querySelector('${ROOT}')`),
  );
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.evaluate(`window['${COUNTERS_KEY}'] = {}; window['${HOOKS_KEY}'] = {}; true`);
  await ft.goto('/#/complex-pages/iot-geofence-videowall');
  await ft.expectWeb(ft.getByTestId('complex-page-title')).toContainText('IoT 围栏地图与视频墙页', { timeoutMs: 30_000 });
  await waitSemanticallyVisible(ft, 'iot-geofence-videowall-root', 30_000);
  // Readiness gate: 6 pin features AND a resolvable DEV-1001 pixel (the
  // OpenLayers view reports features before pixel projection is ready).
  await pollUntil(ft, 'pin map exposes 6 features', 30_000, async () => (await vectorFeatureCount(ft, PIN_MAP)) === 6);
  await pollUntil(ft, 'DEV-1001 pin pixel resolves', 30_000, async () =>
    (await pinViewportPoint(ft, 'DEV-1001')) !== null,
  );
}

/** Viewport-absolute click point of the pin feature named `deviceId`
 * (null while the map view cannot project it yet). */
async function pinViewportPoint(ft: FtGlobal, deviceId: string): Promise<{ x: number; y: number } | null> {
  return ft.evaluate<{ x: number; y: number } | null>(
    `(() => {
      const exposed = window['__flux_map_${PIN_MAP}'];
      const map = exposed?.map;
      if (!map) return null;
      const layer = map.getLayers().getArray().find((item) => item.constructor.name === 'VectorLayer');
      if (!layer) return null;
      const feature = layer.getSource().getFeatures().find((f) => f.get('name') === '${deviceId}');
      if (!feature) return null;
      const pixel = map.getPixelFromCoordinate(feature.getGeometry().getCoordinates());
      if (!pixel) return null;
      const box = map.getViewport().getBoundingClientRect();
      return { x: box.left + pixel[0], y: box.top + pixel[1] };
    })()`,
  );
}

/** Real mouse click on the pin feature named `deviceId` (old-spec mechanics). */
async function clickPin(ft: FtGlobal, deviceId: string): Promise<void> {
  let point: { x: number; y: number } | null = null;
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    point = await pinViewportPoint(ft, deviceId);
    if (point) break;
    await sleep(150);
  }
  if (!point) throw new Error(`pin feature for ${deviceId} must exist with a resolvable pixel`);
  await ft.mouse.click(point.x, point.y);
}

/** Count of VISIBLE [role="dialog"] surfaces (closed ones stay mounted). */
async function visibleDialogCount(ft: FtGlobal): Promise<number> {
  return ft.evaluate<number>(
    `Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0).length`,
  );
}

/** Reset the sequential-focus anchor before a Tab walk. */
async function resetFocus(ft: FtGlobal): Promise<void> {
  await ft.evaluate(
    `(() => { const anchor = document.querySelector('[data-testid="complex-pages-back"]') ?? document.querySelector('a[href], button'); if (anchor instanceof HTMLElement) anchor.focus(); return true; })()`,
  );
}

export default async function iotGeofenceVideowall(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1440, 900);

  // ── Case 前置 + 交互④：两张地图实例在位 + pin 要素 6 + 围栏回显要素 =
  //    fenceGeojson features 3 + 事件 5 行 + 端点计数 ──
  await openV3(ft);

  if ((await vectorFeatureCount(ft, PIN_MAP)) !== 6) throw new Error('pin map must hold 6 features');
  await pollUntil(ft, 'fence map holds 3 geojson features', 15_000, async () => (await vectorFeatureCount(ft, FENCE_MAP)) === 3);
  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-events').locator('tbody tr')).toHaveCount(SEED_EVENTS, { timeoutMs: 15_000 });
  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-timeline')).toContainText('离开围栏');

  await expectEndpointCall(ft, 'ReplIot__devicePins', 1);
  await expectEndpointCall(ft, 'ReplIot__fenceList', 2);
  await expectEndpointCall(ft, 'ReplIot__fenceEvents', 1);
  await expectEndpointCall(ft, 'ReplIot__videoChannels', 1);
  if ((await callCount(ft, 'ReplIot__checkFence')) !== 0) {
    throw new Error('checkFence must not be called before a pin click');
  }
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:preflight');

  // ── Case 交互① pin 点击 → checkFence +1 + 载荷 deviceId + 判定文本 + 事件列表按设备过滤 ──
  await openV3(ft);

  await clickPin(ft, 'DEV-1001');
  const fenceCheck = ft.getByTestId('iot-geofence-videowall-fence-check');
  await ft.expectWeb(fenceCheck).toContainText('设备 DEV-1001', { timeoutMs: 10_000 });
  await ft.expectWeb(fenceCheck).toContainText('张江园区 · 围栏内');
  await expectEndpointCall(ft, 'ReplIot__checkFence', 1);
  const checkBody = (await hooksData(ft)).lastCheckFenceBody as { deviceId?: string };
  if (checkBody?.deviceId !== 'DEV-1001') {
    throw new Error(`lastCheckFenceBody must be {deviceId: DEV-1001}, got ${JSON.stringify(checkBody)}`);
  }

  const rows = ft.getByTestId('iot-geofence-videowall-events').locator('tbody tr');
  await ft.expectWeb(rows).toHaveCount(2, { timeoutMs: 10_000 });
  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-events')).not.toContainText('DEV-1002');
  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-event-filter')).toContainText('已按 DEV-1001 过滤');

  // Out-of-fence device: DEV-1002 sits ~6.2 km from the 2000 m fence centre
  // (U5 F-V3-1 geometry re-scale).
  await clickPin(ft, 'DEV-1002');
  await ft.expectWeb(fenceCheck).toContainText('DEV-1002 · 张江园区 · 围栏外', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:pin-check-fence');

  // ── Case 交互② 视频墙：video 计数 = 4 + src 含 /repl-assets/sample-clip- + 页内无 iframe ──
  await openV3(ft);

  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-video-grid').locator('video')).toHaveCount(4, { timeoutMs: 15_000 });
  // TODO(migrate-debt): toHaveAttribute has no regex mode — the per-video src
  // suffix check runs as one whole-page probe.
  const srcs = await ft.evaluate<Array<string | null>>(
    `Array.from(document.querySelectorAll('[data-testid="iot-geofence-videowall-video-grid"] video')).map((v) => v.getAttribute('src'))`,
  );
  if (srcs.length !== 4 || srcs.some((src, i) => !src || !src.endsWith(`/repl-assets/sample-clip-${i + 1}.mp4`))) {
    throw new Error(`4 videos must stream /repl-assets/sample-clip-N.mp4 in order, got ${JSON.stringify(srcs)}`);
  }
  await ft.expectWeb(ft.locator('iframe')).toHaveCount(0);
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:video-wall');

  // ── Case 交互③ appendFenceEvent → 下一轮询 fenceEvents 计数增长 + 事件行 +1 + timeline 增长 ──
  await openV3(ft);
  const before = await callCount(ft, 'ReplIot__fenceEvents');
  const timelineItems = ft.getByTestId('iot-geofence-videowall-timeline').locator('[data-slot="timeline-item"]');
  await ft.expectWeb(timelineItems).toHaveCount(SEED_EVENTS, { timeoutMs: 15_000 });

  // The hook installs lazily on the first ReplIot__ request of THIS mount
  // (fresh hooks object per case — see header); wait for it, then append.
  await pollUntil(ft, 'appendFenceEvent hook installed on the current surface', 15_000, async () =>
    ft.evaluate<boolean>(`typeof (window['${HOOKS_KEY}'] ?? {}).appendFenceEvent === 'function'`),
  );
  await ft.evaluate(
    `(() => { const hooks = window['${HOOKS_KEY}']; hooks.appendFenceEvent({ deviceId: 'DEV-1005', eventType: 'exit', distanceMeters: 1620 }); return true; })()`,
  );

  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-events').locator('tbody tr')).toHaveCount(SEED_EVENTS + 1, { timeoutMs: POLL_TIMEOUT + 6_000 });
  await ft.expectWeb(ft.getByTestId('iot-geofence-videowall-events')).toContainText('DEV-1005');
  await ft.expectWeb(timelineItems).toHaveCount(SEED_EVENTS + 1, { timeoutMs: POLL_TIMEOUT + 6_000 });
  await expectEndpointCall(ft, 'ReplIot__fenceEvents', before + 1, 12_000);
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:append-fence-event');

  // ── Case focus ① 地图画布容器 Tab 可达（抽样） ──
  await openV3(ft);
  await resetFocus(ft);

  let landedInMap = false;
  for (let i = 0; i < 80 && !landedInMap; i += 1) {
    await ft.keyboard.press('Tab');
    landedInMap = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; const map = document.querySelector('[data-testid="${PIN_MAP}"]'); return !!active && !!map && map.contains(active); })()`,
    );
  }
  if (!landedInMap) throw new Error('tab chain must reach the map canvas container');
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:focus-map');

  // ── Case focus ② video controls 可聚焦（第 1 路） ──
  await openV3(ft);

  // TODO(migrate-debt): locator.evaluate + toBeFocused have no driver
  // equivalents — the video controls flag and focus state run as one
  // whole-page probe (xpath descendant-or-self → CSS descendant).
  const videoFocus = await ft.evaluate<{ controls: boolean; focused: boolean }>(
    `(() => { const host = document.querySelector('[data-testid="iot-geofence-videowall-video-1"]'); const video = host ? host.querySelector('video') : null; if (!video) return { controls: false, focused: false }; video.focus(); return { controls: video.controls, focused: document.activeElement === video }; })()`,
  );
  if (!videoFocus.controls) throw new Error('video 1 must render native controls');
  if (!videoFocus.focused) throw new Error('video 1 must hold focus after el.focus()');
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:focus-video');

  // ── Case focus ③ 通道 drawer 焦点落入、tree 首项可达、Esc 关闭 ──
  await openV3(ft);

  await ft.getByTestId('iot-geofence-videowall-channels-open').click();
  // TODO(migrate-debt): locator hasText filter → visible-surface text scan
  // (the drawer is the single visible [role="dialog"] carrying 视频通道).
  await pollUntil(ft, 'channel drawer visible', 10_000, async () =>
    ft.evaluate<boolean>(
      `Array.from(document.querySelectorAll('[role="dialog"]')).some((d) => (d.textContent || '').includes('视频通道') && d.getBoundingClientRect().height > 0)`,
    ),
  );
  const tree = ft.getByTestId('iot-geofence-videowall-channel-tree');
  await ft.expectWeb(tree).toContainText('全部通道（4 路在线）', { timeoutMs: 10_000 });
  await ft.expectWeb(tree).toContainText('张江园区北门（CH-01）');

  await pollUntil(ft, 'focus lands inside the channel drawer', 10_000, async () =>
    ft.evaluate<boolean>(
      `(() => { const surfaces = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getBoundingClientRect().height > 0); const top = surfaces[surfaces.length - 1]; const active = document.activeElement; return !!top && !!active && (active === top || top.contains(active)); })()`,
    ),
  );
  // Keyboard walk reaches the tree's first item inside the drawer.
  let onTree = false;
  for (let i = 0; i < 10 && !onTree; i += 1) {
    onTree = await ft.evaluate<boolean>(
      `(() => { const active = document.activeElement; return !!active && !!active.closest('[data-testid="iot-geofence-videowall-channel-tree"]'); })()`,
    );
    if (!onTree) await ft.keyboard.press('Tab');
  }
  if (!onTree) throw new Error('tab chain must reach the channel tree inside the drawer');

  await ft.keyboard.press('Escape');
  await pollUntil(ft, 'channel drawer closes', 10_000, async () => (await visibleDialogCount(ft)) === 0);
  const focusBack = await ft.evaluate<boolean>(`!!document.activeElement && document.activeElement !== document.body`);
  if (!focusBack) throw new Error('focus must settle back inside the document after Esc');
  await expectNoPageErrors(ft, 'replication-iot-geofence-videowall:focus-drawer');

  return { cases: 7 };
}
