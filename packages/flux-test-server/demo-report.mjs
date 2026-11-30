import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createHtmlReporter } from './dist/reporters/html.js';
import { computeFlakeStats, computeTrend } from './dist/flake-stats.js';

/**
 * Full-feature demo report generator: builds a static viewer report into
 * `_tmp/flux-demo-report/` covering every viewer panel — error block with
 * Expected/Received facts + code frame, semantic assertion cards, command
 * tree, replay divergences, console/network lanes (WT11: post body + sanitized
 * headers with masked markers), failure screenshot, trace timeline
 * (anchors/checkpoints/inputs/frames + revision-level scope diff readings),
 * DOM snapshot replay (MHTML + AXTree dual artifacts), timeout/expected-failure
 * badges, history trend/flake stats, and the WT11 forensics faces: action
 * payload/result command forensics with kernelEventId trace jump, probe
 * snapshot panel, network body/headers. Run: `node demo-report.mjs [outDir]`.
 */

const pkgDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? path.join(pkgDir, '..', '..', '_tmp', 'flux-demo-report');
const reportDir = path.join(outDir, 'report');
const runsDir = path.join(outDir, 'runs');
const artifactsDir = path.join(runsDir, 'demo-run');
const specsDir = path.join(outDir, 'specs');
for (const dir of [reportDir, artifactsDir, specsDir]) mkdirSync(dir, { recursive: true });

const ORIGIN = 1_765_000_000_000;

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (const byte of buf) crc = (crc >>> 8) ^ table[(crc ^ byte) & 0xff];
  return (crc ^ -1) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Small real PNG (RGB) with horizontal color bands — enough for <img> decode + visual review. */
function makePng(width, height, rgbTop, rgbBottom) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    const rgb = y < height / 2 ? rgbTop : rgbBottom;
    for (let x = 0; x < width; x++) {
      const shade = ((x * 2) % 32) - 16;
      row[1 + x * 3] = Math.max(0, Math.min(255, rgb[0] + shade));
      row[2 + x * 3] = Math.max(0, Math.min(255, rgb[1] + shade));
      row[3 + x * 3] = Math.max(0, Math.min(255, rgb[2] + shade));
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Minimal Blink-shaped MHTML (multipart/related, quoted-printable html part). */
function makeMhtml(pageTitle, bodyHtml) {
  const boundary = '----=_flux-demo-part';
  const qp = bodyHtml.replace(/([^\x20-\x7e])/g, (_, ch) => '=' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  return [
    'From: <flux-demo>',
    'MIME-Version: 1.0',
    `Content-Type: multipart/related; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html',
    'Content-Transfer-Encoding: quoted-printable',
    'Content-Location: http://127.0.0.1:4651/index.html',
    '',
    `<!doctype html><html><head><meta charset="utf-8"><title>${pageTitle}</title>`,
    '<style>body{font:14px system-ui;margin:16px}.panel{border:1px solid #ccc;padding:8px;border-radius:6px}</style></head>',
    qp,
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

// ---------------------------------------------------------------------------
// Scenario: demo-checkout (failed) — the "all panels lit" spec.
// ---------------------------------------------------------------------------

// WT11: anchor kernelEventId aligns with the command-tree seq space (1..6) so
// the command→trace jump linkage is demoable.
const checkoutAnchors = [
  { seq: 1, at: 120, kind: 'action', summary: 'click 提交订单', kernelEventId: 1, nodeId: 'btn-submit', actionType: 'click', rendererType: 'button', path: 'page.cart' },
  { seq: 2, at: 240, kind: 'render', summary: 'order-form 重渲染', kernelEventId: 2, parentEventId: 1, nodeId: 'order-form', rendererType: 'form', path: 'page.order' },
  { seq: 3, at: 360, kind: 'action', summary: 'fill 收货地址', kernelEventId: 3, parentEventId: 2, nodeId: 'input-address', actionType: 'input', rendererType: 'input', path: 'page.order.address' },
  { seq: 4, at: 480, kind: 'data', summary: 'fetch /api/submit resolves', kernelEventId: 4, parentEventId: 3, path: 'page.order' },
  { seq: 5, at: 600, kind: 'render', summary: 'result-panel 重渲染（visible=false）', kernelEventId: 5, parentEventId: 4, nodeId: 'result-panel', rendererType: 'panel', path: 'page.result' },
  { seq: 6, at: 720, kind: 'assert', summary: 'expect visible result-panel — failed', kernelEventId: 6, parentEventId: 5, nodeId: 'result-panel', rendererType: 'panel', path: 'page.result' },
];

const checkoutSession = {
  version: 1,
  redaction: 'redacted in-page by nop-debugger redactData before session handoff; Node side performs no second-pass redaction',
  session: {
    version: 1,
    meta: { startedAt: ORIGIN, endedAt: ORIGIN + 900 },
    clock: { origin: ORIGIN },
    anchors: checkoutAnchors,
    checkpoints: [
      { step: 1, epoch: 1, pathHashes: { 'page.cart': 'h_cart_1', 'page.order': 'h_order_1' }, revisions: { 'page.cart': 1, 'page.order': 3 } },
      { step: 5, epoch: 1, pathHashes: { 'page.cart': 'h_cart_1', 'page.order': 'h_order_2', 'page.result': 'h_result_1' }, revisions: { 'page.cart': 1, 'page.order': 4, 'page.result': 1 } },
    ],
    inputs: [
      { seq: 1, at: 120, type: 'click' },
      { seq: 2, at: 300, type: 'input' },
      { seq: 3, at: 360, type: 'input' },
      { seq: 4, at: 720, type: 'assert' },
    ],
    envFrames: [],
    logs: [{ at: 480, level: 'warn', text: '/api/submit responded 500 (demo divergence trigger)' }],
    truncated: false,
  },
  frames: [
    { file: 'checkout-frame-480.png', at: ORIGIN + 480, kind: 'screencast' },
    { file: 'checkout-frame-720.png', at: ORIGIN + 720, kind: 'failure-boundary' },
  ],
  frameStrategy: 'mutation',
  domSnapshots: [
    { seq: 2, at: 240, html: 'checkout-dom-240.mhtml', ax: 'checkout-ax-240.json', bytes: 2048 },
    { seq: 5, at: 600, html: 'checkout-dom-600.mhtml', ax: 'checkout-ax-600.json', bytes: 2560 },
    { seq: 6, at: 720, html: 'checkout-dom-720.mhtml', ax: 'checkout-ax-720.json', bytes: 2560 },
  ],
  domTruncated: false,
};

const checkoutConsole = {
  entries: [
    { type: 'log', text: 'kernel attach ok (gateway connected)' },
    { type: 'log', text: 'driver injected: ft.click(btn-submit)' },
    { type: 'warn', text: 'POST /api/submit responded 500 — retrying once' },
    { type: 'warn', text: 'POST /api/submit responded 500 — retrying once' },
    { type: 'log', text: 'result-panel rendered visible=false (demo divergence)' },
    { type: 'error', text: 'expect(visible) failed at node result-panel' },
  ],
};
// WT11: network forensics sample — POST entry carries postData + sanitized
// headers with masked Authorization/Set-Cookie markers (runner-side redaction).
const checkoutNetwork = {
  entries: [
    { method: 'GET', status: 200, url: 'http://127.0.0.1:4651/index.html', mime: 'text/html' },
    { method: 'GET', status: 200, url: 'http://127.0.0.1:4651/app.js', mime: 'text/javascript' },
    { method: 'GET', status: 404, url: 'http://127.0.0.1:4651/missing-banner.png', mime: 'image/png' },
    {
      method: 'POST',
      status: 500,
      url: 'http://127.0.0.1:4651/api/submit',
      mime: 'application/json',
      postData: JSON.stringify({ orderId: 'A-1024', amount: 12900, payChannel: 'wallet' }),
      requestHeaders: { Authorization: '<masked:23>', 'Content-Type': 'application/json', 'X-Trace-Id': 'trace-demo-1' },
      responseHeaders: { 'content-type': 'application/json', 'set-cookie': '<masked:7>' },
      maskedHeaders: ['Authorization', 'set-cookie'],
    },
  ],
};

// WT11: probe snapshot sample — read-only answers collected at spec settle
// (reactions 恒采；why/dependencyImpact 取失败断言 cid/scopePath 种子).
const checkoutProbe = {
  at: ORIGIN + 760,
  entries: [
    {
      method: 'reactions',
      state: 'ok',
      result: {
        probe: 'reactions',
        result: {
          reactions: [
            { id: 'react-order-1', scopeId: 'page.order', when: 'order.payStatus', dependencies: ['order.payStatus', 'order.message'], fireCount: 4, disposed: false },
            { id: 'react-result-1', scopeId: 'page.result', when: 'order.payStatus === "ok"', dependencies: ['order.payStatus'], fireCount: 2, disposed: false },
          ],
        },
      },
    },
    {
      method: 'why',
      params: { cid: 42 },
      state: 'ok',
      result: {
        probe: 'why',
        cid: 42,
        result: {
          verdict: 'mismatch',
          confidence: 'high',
          parts: [
            { category: 'visibility', verdict: 'visible=false（schema visible 表达式求值为 false）' },
            { category: 'network', verdict: '/api/submit 500 → order.payStatus=failed' },
          ],
          evidence: [{ type: 'network', target: 'POST /api/submit', label: 'HTTP 500 (2 attempts)' }],
        },
      },
    },
    {
      method: 'dependencyImpact',
      params: { path: 'page.result' },
      state: 'ok',
      result: { probe: 'dependencyImpact', path: 'page.result', result: { impacted: ['page.result.visible', 'result-panel.render'], depth: 2 } },
    },
  ],
};

const checkoutAxNodes = (focusedName, extraRows) => [
  { nodeId: '1', role: { type: 'role', value: 'RootWebArea' }, name: { type: 'string', value: '结算页' } },
  { nodeId: '2', role: { type: 'role', value: 'button' }, name: { type: 'string', value: '提交订单' } },
  { nodeId: '3', role: { type: 'role', value: 'form' }, name: { type: 'string', value: 'order-form' } },
  ...extraRows,
  { nodeId: '9', role: { type: 'role', value: 'region' }, name: { type: 'string', value: focusedName }, focused: true },
];

const checkoutSpecSource = `import { ft } from '@nop-chaos/flux-test-driver';

test('checkout submits order and shows result panel', async ({ page }) => {
  await ft.click('btn-submit');
  await ft.fill('input-address', '上海市静安区');
  await ft.expectVisible('result-panel');   // <- line 6: assertion under test
});
`;

writeFileSync(path.join(artifactsDir, 'checkout-session.json'), JSON.stringify(checkoutSession));
writeFileSync(path.join(artifactsDir, 'checkout-console.json'), JSON.stringify(checkoutConsole));
writeFileSync(path.join(artifactsDir, 'checkout-network.json'), JSON.stringify(checkoutNetwork));
writeFileSync(path.join(artifactsDir, 'checkout-probe.json'), JSON.stringify(checkoutProbe, null, 2));
writeFileSync(path.join(artifactsDir, 'checkout-failure.png'), makePng(320, 180, [252, 165, 165], [127, 29, 29]));
writeFileSync(path.join(artifactsDir, 'checkout-frame-480.png'), makePng(320, 180, [147, 197, 253], [30, 64, 175]));
writeFileSync(path.join(artifactsDir, 'checkout-frame-720.png'), makePng(320, 180, [253, 224, 71], [180, 83, 9]));
// MHTML bodies stay ASCII-only: the viewer's quoted-printable decoder is
// byte-wise latin1, so non-ASCII text would render as mojibake in the replay iframe.
writeFileSync(
  path.join(artifactsDir, 'checkout-dom-240.mhtml'),
  makeMhtml('Checkout - before', '<body><h1>Checkout</h1><div class="panel" id="cart">Cart: 2 items</div><button id="btn-submit">Submit order</button></body>'),
);
writeFileSync(
  path.join(artifactsDir, 'checkout-dom-600.mhtml'),
  makeMhtml('Checkout - after', '<body><h1>Checkout</h1><div class="panel" id="cart">Cart: 2 items</div><div class="panel" id="order">Order created, awaiting payment callback...</div><button id="btn-submit">Submit order</button></body>'),
);
writeFileSync(
  path.join(artifactsDir, 'checkout-dom-720.mhtml'),
  makeMhtml('Checkout - failed', '<body><h1>Checkout</h1><div class="panel" id="order">Order created, awaiting payment callback...</div><div class="panel" id="result" hidden>Payment result: failed (HTTP 500)</div><button id="btn-submit">Submit order</button></body>'),
);
writeFileSync(path.join(artifactsDir, 'checkout-ax-240.json'), JSON.stringify(checkoutAxNodes('购物车', [{ nodeId: '4', role: { type: 'role', value: 'heading' }, name: { type: 'string', value: '结算页' } }])));
writeFileSync(path.join(artifactsDir, 'checkout-ax-600.json'), JSON.stringify(checkoutAxNodes('订单状态', [{ nodeId: '5', role: { type: 'role', value: 'text' }, name: { type: 'string', value: '订单已创建' } }])));
writeFileSync(path.join(artifactsDir, 'checkout-ax-720.json'), JSON.stringify(checkoutAxNodes('支付结果', [{ nodeId: '6', role: { type: 'role', value: 'text' }, name: { type: 'string', value: '支付结果：失败' } }])));
writeFileSync(path.join(specsDir, 'demo-checkout.flux-spec.ts'), checkoutSpecSource);

// ---------------------------------------------------------------------------
// Other scenarios: passed / timeout / expected-failure.
// ---------------------------------------------------------------------------

const loginConsole = { entries: [{ type: 'log', text: 'kernel attach ok (gateway connected)' }, { type: 'log', text: 'login form submitted ok' }] };
const loginNetwork = { entries: [{ method: 'GET', status: 200, url: 'http://127.0.0.1:4651/index.html', mime: 'text/html' }, { method: 'POST', status: 200, url: 'http://127.0.0.1:4651/api/login', mime: 'application/json', postData: '{"user":"demo","remember":true}', requestHeaders: { 'Content-Type': 'application/json', Cookie: '<masked:12>' }, maskedHeaders: ['Cookie'] }] };
writeFileSync(path.join(artifactsDir, 'login-console.json'), JSON.stringify(loginConsole));
writeFileSync(path.join(artifactsDir, 'login-network.json'), JSON.stringify(loginNetwork));

const searchConsole = { entries: [{ type: 'log', text: 'kernel attach ok (gateway connected)' }, { type: 'error', text: 'spec timeout after 3000ms — waiting on /api/search slow lane' }] };
const searchNetwork = { entries: [{ method: 'GET', status: 200, url: 'http://127.0.0.1:4651/index.html', mime: 'text/html' }, { method: 'GET', status: 200, url: 'http://127.0.0.1:4651/api/search?slow=1', mime: 'application/json' }] };
writeFileSync(path.join(artifactsDir, 'search-console.json'), JSON.stringify(searchConsole));
writeFileSync(path.join(artifactsDir, 'search-network.json'), JSON.stringify(searchNetwork));

const exportConsole = { entries: [{ type: 'log', text: 'expected failure: export panel intentionally absent' }] };
writeFileSync(path.join(artifactsDir, 'export-console.json'), JSON.stringify(exportConsole));

// ---------------------------------------------------------------------------
// History: 10 runs driving trend series + flake stats (checkout = flaky).
// ---------------------------------------------------------------------------

const historyRecords = [];
const historyLoad = [];
const outcomes = ['passed', 'passed', 'failed', 'passed', 'failed', 'passed', 'passed', 'failed', 'passed', 'failed'];
outcomes.forEach((status, index) => {
  const startedAt = new Date(ORIGIN + index * 3600_000).toISOString();
  const durationMs = 900 + index * 60 + (index % 3) * 120;
  historyLoad.push({
    runId: `demo-run-${index + 1}`,
    startedAt,
    durationMs,
    passed: status === 'passed' ? 1 : 0,
    failed: status === 'passed' ? 0 : 1,
    total: 1,
    results: [{ spec: 'demo-checkout.flux-spec.ts', status }],
  });
});
for (const [spec, status] of [['demo-login.flux-spec.ts', 'passed'], ['demo-search.flux-spec.ts', 'passed'], ['demo-login.flux-spec.ts', 'passed'], ['demo-export.flux-spec.ts', 'expected-failure']]) {
  historyLoad.push({ runId: `demo-run-${historyLoad.length + 1}`, startedAt: new Date(ORIGIN + 400_000).toISOString(), durationMs: 120, passed: status === 'passed' ? 1 : 0, failed: status === 'passed' ? 0 : 1, total: 1, results: [{ spec, status }] });
}
const flakeStats = computeFlakeStats(historyLoad, 20);
const trend = computeTrend(historyLoad, 20);

// ---------------------------------------------------------------------------
// RunSummary → html reporter.
// ---------------------------------------------------------------------------

const reporter = createHtmlReporter({ dir: reportDir, specsDir, flakeStats, trend, historyWindow: 20 });
reporter.report({
  results: [
    {
      spec: 'demo-checkout.flux-spec.ts',
      status: 'failed',
      durationMs: 1560,
      runsDir: artifactsDir,
      assertions: { passed: 3, failed: 1 },
      kernelAttach: { attached: true, gatewayConnected: true, dropped: 2 },
      error: {
        message: 'expect(visible) failed: locator "panel result-panel" expected visible=true, received visible=false',
        stack: 'FluxTestError: expect(visible) failed\n    at demo-checkout.flux-spec.ts:6:5',
      },
      artifacts: {
        console: 'checkout-console.json',
        network: 'checkout-network.json',
        session: 'checkout-session.json',
        screenshot: 'checkout-failure.png',
        frames: ['checkout-frame-480.png', 'checkout-frame-720.png'],
        domSnapshots: ['checkout-dom-240.mhtml', 'checkout-dom-600.mhtml', 'checkout-dom-720.mhtml'],
        axTrees: ['checkout-ax-240.json', 'checkout-ax-600.json', 'checkout-ax-720.json'],
        probe: 'checkout-probe.json',
      },
      diagnostics: {
        sessionId: 'sess-demo-checkout',
        replayUrl: 'http://127.0.0.1:62885/__flux_test__#/runs/demo-run-10',
        replay: {
          steps: 4,
          divergences: [
            { step: 3, path: 'page.order.submit', expected: 'HTTP 200', actual: 'HTTP 500' },
            { step: 4, path: 'page.result.visible', expected: 'true', actual: 'false' },
          ],
          bundle: { keyframes: 12, cdpFrames: 9, degraded: 1 },
        },
      },
      tests: [
        {
          title: 'checkout submits order and shows result panel',
          status: 'failed',
          durationMs: 1240,
          error: { message: 'expect(visible) failed', stack: 'FluxTestError: expect(visible) failed\n    at demo-checkout.flux-spec.ts:6:5' },
          assertions: [
            { channel: 'expect', assertion: 'visible(btn-submit)', passed: true, expected: 'true', actual: 'true', durationMs: 12, commandSeq: 1 },
            { channel: 'expect', assertion: 'value(input-address)', passed: true, expected: '上海市静安区', actual: '上海市静安区', durationMs: 9, commandSeq: 3 },
            {
              channel: 'expect',
              assertion: 'visible(result-panel)',
              passed: false,
              expected: 'visible=true',
              actual: 'visible=false',
              durationMs: 510,
              message: 'element hidden after 500ms wait — /api/submit returned 500',
              commandSeq: 6,
              semantic: {
                cid: 42,
                scopePath: 'page.result',
                schemaFrame: {
                  cid: 42,
                  nodeId: 'result-panel',
                  rendererType: 'panel',
                  regionPath: 'page.result.body',
                  schemaFragment: '{"type":"panel","id":"result-panel","visible":"${order.payStatus === \\"ok\\"}","body":[{"type":"tpl","tpl":"支付结果：${order.message}"}]}',
                  bindings: ['visible: ${order.payStatus === "ok"}', 'body[0].tpl: 支付结果：${order.message}'],
                },
                why: {
                  verdict: 'mismatch',
                  confidence: 'high',
                  parts: [
                    { category: 'visibility', verdict: 'visible=false（schema visible 表达式求值为 false）' },
                    { category: 'locator', verdict: 'node result-panel 命中（cid 42）' },
                    { category: 'network', verdict: '/api/submit 500 → order.payStatus=failed' },
                  ],
                  evidence: [
                    { type: 'scope', target: 'page.result', label: 'order.payStatus = "failed"' },
                    { type: 'network', target: 'POST /api/submit', label: 'HTTP 500 (2 attempts)' },
                    { type: 'schema', target: 'result-panel.visible', label: '表达式依赖 order.payStatus === "ok"' },
                  ],
                  screenshotTag: 'failure-boundary@720ms',
                },
              },
            },
          ],
          commands: [
            { id: 1, kind: 'action', summary: 'click 提交订单', durationMs: 45, nodeId: 'btn-submit', actionType: 'click', rendererType: 'button', path: 'page.cart', status: 'pass', detail: 'nodeId=btn-submit | path=page.cart | trigger=ft.click', children: [] },
            {
              id: 2,
              kind: 'container',
              summary: 'order-form 提交链路',
              durationMs: 900,
              nodeId: 'order-form',
              rendererType: 'form',
              path: 'page.order',
              children: [
                { id: 3, kind: 'action', summary: 'fill 收货地址', durationMs: 30, nodeId: 'input-address', actionType: 'input', rendererType: 'input', path: 'page.order.address', status: 'pass', detail: 'value=上海市静安区（in-page 已脱敏）', children: [] },
                {
                  id: 4,
                  kind: 'action',
                  summary: 'submit order-form',
                  durationMs: 470,
                  nodeId: 'order-form',
                  actionType: 'submit',
                  rendererType: 'form',
                  path: 'page.order',
                  status: 'fail',
                  detail: 'nodeId=order-form | path=page.order | action=submit',
                  result: '{"error":"HTTP 500 from /api/submit","phase":"submit","requestId":"req-demo-1"}',
                  resultTruncated: true,
                  children: [{ id: 5, kind: 'api', summary: 'POST /api/submit → 500', durationMs: 460, path: 'page.order.submit', status: 'fail', result: '{"status":500,"body":{"message":"wallet callback timeout"}}', children: [] }],
                },
              ],
            },
            { id: 6, kind: 'assert', summary: 'expect visible result-panel', durationMs: 510, nodeId: 'result-panel', rendererType: 'panel', path: 'page.result', status: 'fail', children: [] },
          ],
        },
      ],
      tags: ['flaky'],
    },
    {
      spec: 'demo-login.flux-spec.ts',
      status: 'passed',
      durationMs: 240,
      runsDir: artifactsDir,
      assertions: { passed: 2, failed: 0 },
      kernelAttach: { attached: true, gatewayConnected: true, dropped: 0 },
      artifacts: { console: 'login-console.json', network: 'login-network.json' },
      tests: [
        {
          title: 'login with valid credentials lands on home',
          status: 'passed',
          durationMs: 210,
          assertions: [
            { channel: 'expect', assertion: 'visible(login-form)', passed: true, expected: 'true', actual: 'true', durationMs: 8, commandSeq: 1 },
            { channel: 'expectWeb', assertion: 'url(#/home)', passed: true, expected: '#/home', actual: '#/home', durationMs: 14, commandSeq: 2 },
          ],
          commands: [
            { id: 1, kind: 'action', summary: 'fill 用户名/密码', durationMs: 22, nodeId: 'login-form', actionType: 'input', rendererType: 'form', path: 'page.login', status: 'pass', children: [] },
            { id: 2, kind: 'action', summary: 'click 登录', durationMs: 180, nodeId: 'btn-login', actionType: 'click', rendererType: 'button', path: 'page.login', status: 'pass', children: [] },
          ],
        },
      ],
      tags: [],
    },
    {
      spec: 'demo-search.flux-spec.ts',
      status: 'timeout',
      durationMs: 3000,
      runsDir: artifactsDir,
      kernelAttach: { attached: true, gatewayConnected: true, dropped: 7 },
      error: { message: 'spec timeout after 3000ms: /api/search slow lane did not resolve in time' },
      artifacts: { console: 'search-console.json', network: 'search-network.json' },
      tests: [
        {
          title: 'search returns results within timeout',
          status: 'timeout',
          durationMs: 3000,
          assertions: [{ channel: 'expect', assertion: 'visible(result-list)', passed: false, expected: 'visible=true', actual: 'timeout', durationMs: 3000, message: 'timeout: 3000ms' }],
          commands: [{ id: 1, kind: 'action', summary: 'fill 关键字', durationMs: 25, nodeId: 'search-input', actionType: 'input', rendererType: 'input', path: 'page.search', status: 'pass', children: [] }],
        },
      ],
      tags: [],
    },
    {
      spec: 'demo-export.flux-spec.ts',
      status: 'expected-failure',
      durationMs: 180,
      runsDir: artifactsDir,
      assertions: { passed: 0, failed: 1 },
      artifacts: { console: 'export-console.json' },
      tests: [
        {
          title: 'export panel intentionally absent (known gap)',
          status: 'failed',
          durationMs: 160,
          assertions: [{ channel: 'expect', assertion: 'visible(export-panel)', passed: false, expected: 'true', actual: 'false', message: 'known gap — tracked in backlog' }],
          commands: [],
        },
      ],
      tags: [],
    },
  ],
  passed: 1,
  failed: 2,
  exitCode: 1,
  unattributedExceptions: [{ message: 'Uncaught TypeError: Cannot read properties of undefined (reading "payStatus")', stackDigest: 'digest-demo-1', at: ORIGIN + 700 }],
  runsDir: artifactsDir,
  runId: 'demo-run-10',
});

writeFileSync(path.join(reportDir, '..', 'history-note.txt'), `history window: 20 runs, ${historyLoad.length} analyzed\n`);
console.log(`demo report generated at ${path.resolve(reportDir)}/index.html`);
