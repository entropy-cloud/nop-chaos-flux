import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';
import type { Locator } from '@nop-chaos/flux-test-driver';
import { DOMAIN_RENDERER_ROUTES } from '../../../apps/playground/src/route-model';

/**
 * E5 T4 Wave 12 adjudication: zero converted sites. No bare-testid arrival
 * toBeVisible gates exist in this spec; its handles are app-chrome/menu
 * surfaces outside the flux kernel page surface and evaluate probe reads.
 * Phase 3 terminal adjudication.
 */

/**
 * Playground entry page smoke coverage: route-inventory parity + one smoke
 * case per DOMAIN_RENDERER_ROUTES entry (heading/skeleton assertions).
 *
 * Migrated from tests/e2e/playground-entry-pages.spec.ts (E3 Wave 6 batch 6,
 * group D). Per-case isolation: each old Playwright test ran on a fresh page;
 * here openRoute() bounces through '/#/' with a kernel stability gate so each
 * route remounts (ft.reload() is unusable mid-spec).
 *
 * Strength upgrades over the old spec:
 * 1. The old loop called ROUTE_ASSERTIONS[route.id]?.() — a missing entry
 *    silently no-op'd (the 2026-08 DV incident: 5 routes had no assertion and
 *    their smokes were vacuous). The parity case now hard-fails on a missing
 *    assertion entry, and the smoke loop throws instead of skipping.
 * 2. Kernel-white-box expectNoPageErrors runs per route smoke (the old spec
 *    used console-error tracking with an allow-list).
 *
 * TODO(migrate-debt): the old spec allowed console errors (allowConsoleErrors
 * fixture) for ROUTES_WITH_KNOWN_ERRORS and skipped assertTrackedPageErrors
 * for them. The driver has no allow-console-errors knob; expectNoPageErrors is
 * the kernel-tracked (stricter, runtime-level) channel. All routes are checked
 * through it — if a known-noisy route ever surfaces kernel-tracked errors,
 * add it to SKIP_PAGE_ERROR_ROUTES with evidence.
 */

type RouteAssertion = (ft: FtGlobal) => Promise<void>;

// 30s default: dev-server on-demand transform of a cold route can exceed the
// old spec's 15s budget when the whole route inventory runs back-to-back.
async function visible(ft: FtGlobal, locator: Locator, timeoutMs = 30_000): Promise<void> {
  await ft.expectWeb(locator).toBeVisible({ timeoutMs });
}

const ROUTE_ASSERTIONS: Record<string, RouteAssertion> = {
  'flux-basic': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Renderer Playground', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'flow-designer': async (ft) => {
    await visible(ft, ft.getByRole('tab', { name: '工作流' }), 30_000);
    await visible(ft, ft.locator('.react-flow'), 30_000);
  },
  'taskflow-designer': async (ft) => {
    await visible(ft, ft.getByRole('tab', { name: 'TaskFlow (Graph)' }), 30_000);
    await visible(ft, ft.locator('.react-flow'), 30_000);
  },
  'report-designer': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Report Designer Playground', level: 1 }), 30_000);
    await visible(ft, ft.locator('.report-designer-demo'));
  },
  'report-designer-host': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Report Designer Host Playground', level: 1 }), 30_000);
    await visible(ft, ft.locator('[data-slot="report-designer-toolbar"]'));
  },
  'debugger-lab': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Debugger Lab', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Fire Render' }));
  },
  'condition-builder': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '条件构建器测试', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'condition-builder-formula': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '条件构建器 Formula 集成', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'code-editor': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Code Editor Playground', level: 1 }));
    // TODO(migrate-debt): locator('.nop-field').filter({ hasText }) has no
    // driver equivalent — visible-field text probe via whole-page ft.evaluate.
    const found = await ft.evaluate(
      `(() => { const fields = document.querySelectorAll('.nop-field'); return Array.from(fields).some((f) => { const r = f.getBoundingClientRect(); return r.width > 0 && r.height > 0 && f.textContent && f.textContent.includes('Expression Editor (with completion)'); }); })()`,
    );
    if (!found) throw new Error('code-editor: visible .nop-field with completion editor not found');
  },
  'word-editor': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Word Editor' }), 30_000);
    await visible(ft, ft.getByRole('button', { name: '保存' }));
  },
  'performance-table': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Table Performance Playground', level: 1 }), 30_000);
    await visible(ft, ft.getByRole('button', { name: 'Run 20 Host Mutations' }));
  },
  'component-handles': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'component:* Capability Handles Playground', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByRole('button', { name: 'Open Dialog (component:open)' }));
  },
  'event-prevention': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'X2 Schema-Driven preventDefault / stopPropagation', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('native-submit-button'));
    await visible(ft, ft.getByTestId('native-link'));
    await visible(ft, ft.getByTestId('native-keydown-input'));
  },
  'boolean-control-value-contract': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '布尔控件值契约 — trueValue / falseValue', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('boolean-contract-value-enabled'));
    await visible(ft, ft.getByTestId('boolean-contract-value-notify'));
  },
  'text-icon-visual-fields': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'text copyable/maxLine + icon size/color', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'layout-family-enhancements': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'flex / page / tabs 布局族能力补齐', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'form-input-enhancements': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '表单输入控件增强 — 长按步进 + min/max + 重排', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'input-suggest': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Input Autocomplete — Data-Source Async Suggestions', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'tree-display-ux': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'tree 搜索/图标/引导线', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'table-popover': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'table popOver 单元格（详情弹层）', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.locator('[data-slot="table-cell-popover-trigger"]').first());
  },
  'table-column-width': async (ft) => {
    // h1 carries a live suffix（列宽合计 = 容器宽 / 控制列 40px）; the old spec's
    // Playwright getByRole matched by substring, the driver matches full-name —
    // anchor with a prefix regex instead.
    await visible(ft, ft.getByRole('heading', { name: /Table 列宽策略宿主 fixture/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    const tableProbe = async (testId: string): Promise<string> => {
      try {
        await visible(ft, ft.getByTestId(testId).locator('table[data-slot="table"]'));
        return 'ok';
      } catch (err) {
        const diag = await ft.evaluate(
          `(() => { const w = document.querySelector('[data-testid="${testId}"]'); return JSON.stringify({ wrapFound: !!w, tables: w ? w.querySelectorAll('table').length : 0, firstTableSlot: w && w.querySelector('table') ? w.querySelector('table').getAttribute('data-slot') : null }); })()`,
        );
        throw new Error(`table-column-width: ${testId} table not visible: ${diag} (orig: ${String(err)})`);
      }
    };
    await tableProbe('width-default-auto');
    await tableProbe('width-selection-pinned');
  },
  'mobile-infrastructure': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '移动端基础设施 — safe-area / hairline / haptics / z-index', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('safe-area-preview'));
    await visible(ft, ft.getByTestId('hairline-preview'));
    await visible(ft, ft.getByTestId('haptic-preview'));
  },
  'mobile-components': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: '移动端原生组件 — pull-refresh / infinite-scroll / swipe-cell / countdown / notice-bar', level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('mobile-renderer-host'));
    await visible(ft, ft.getByTestId('demo-pull-refresh'));
    await visible(ft, ft.getByTestId('demo-infinite-scroll'));
    await visible(ft, ft.getByTestId('demo-swipe-cell'));
    await visible(ft, ft.getByTestId('demo-countdown'));
    await visible(ft, ft.getByTestId('demo-notice-bar'));
  },
  'm1-responsive': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /M1 高频交互控件响应式/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'm2-touch': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /M2 表单控件触摸适配/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'm3-layout': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /M3a 移动端页面骨架模式/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'm4-data': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /M4 数据展示响应式/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('m4-crud-root'));
    await visible(ft, ft.getByTestId('m4-chart-root'));
  },
  'w1b-content': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /容器与反馈组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('w1b-renderer-host'));
  },
  'w1a-content': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /内容展示组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('w1a-renderer-host'));
  },
  'w2a-data-composition': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /数据组合组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'w2b-date-family': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /日期族/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('w2b-renderer-host'));
  },
  'w3a-w3b-layout-action-family': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /布局与动作分组族/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('demo-grid'));
    await visible(ft, ft.getByTestId('demo-collapse'));
    await visible(ft, ft.getByTestId('demo-button-group'));
    await visible(ft, ft.getByTestId('demo-dropdown-button'));
  },
  'w3c-value-mapping': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /值映射组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('mapping-hit'));
    await visible(ft, ft.getByTestId('status-success'));
  },
  'w3d-advanced-input-family': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /高级输入族/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('w3d-renderer-host'));
  },
  'w4a-multimedia': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /多媒体组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('demo-audio'));
    await visible(ft, ft.getByTestId('demo-video'));
    await visible(ft, ft.getByTestId('demo-carousel'));
    await visible(ft, ft.getByTestId('demo-qrcode'));
  },
  'w4b-process-display': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /流程展示组/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
    await visible(ft, ft.getByTestId('w4b-renderer-host'));
  },
  'w4c-composite-form-family': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /复合表单族/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back to Home' }));
  },
  'm5-showcase': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /M1–M5 移动端组件全景/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: /Back/ }));
  },
  'barcode-input': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Barcode Scanner|扫码/i, level: 1 }), 30_000);
  },
  gantt: async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Gantt|甘特/i, level: 1 }), 30_000);
  },
  kanban: async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Kanban|看板/i, level: 1 }), 30_000);
  },
  'scheduling-calendar': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Calendar|日历|Scheduling/i, level: 1 }), 30_000);
  },
  'diff-view': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Diff View Demo/i, level: 1 }));
    await visible(ft, ft.locator('.nop-diff-view'));
  },
  'calendar-perf-scale': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Calendar Performance Scale/i, level: 1 }));
  },
  'kanban-perf-scale': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Kanban Performance Scale/i, level: 1 }));
  },
  'data-verify': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Data-Source Mechanism Verify/, level: 1 }));
    await visible(ft, ft.getByRole('button', { name: 'Back' }));
    await visible(ft, ft.getByTestId('verify-root'));
  },
  'diff-perf-scale': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Diff View Performance Scale/i, level: 1 }));
  },
  'gantt-perf-scale': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /Gantt Performance Scale/i, level: 1 }));
  },
  'scada-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /scada-demo 工艺流程组态演示页/i, level: 1 }));
  },
  'scada-pressure-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /scada-pressure-demo 大屏\/复杂组态示例页/i, level: 1 }));
  },
  'scada-edge-cases': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /scada 边界用例测试页/i, level: 1 }));
  },
  'scada-perf-scale': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /scada-perf-scale 性能基准测量页/i, level: 1 }), 30_000);
  },
  'env-stream': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: /env\.stream/i }));
  },
  'ai-chat': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-conversations': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-tools': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-attachments': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-component-handle': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-virtual-scroll': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'ai-persistence': async (ft) => {
    await visible(ft, ft.getByTestId('ai-persistence-panel'));
  },
  'ai-citations': async (ft) => {
    await visible(ft, ft.getByTestId('ai-citations-widget'));
  },
  'ai-hitl': async (ft) => {
    await visible(ft, ft.getByTestId('hitl-reset'));
  },
  'ai-p4': async (ft) => {
    await visible(ft, ft.getByTestId('p4-voice'));
    await visible(ft, ft.getByTestId('p4-token'));
    await visible(ft, ft.getByTestId('p4-suggestions'));
  },
  'ai-linkage': async (ft) => {
    await visible(ft, ft.getByTestId('p4-branches'));
    await visible(ft, ft.getByTestId('p4-linkage'));
  },
  'ai-rich-text': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
    await visible(ft, ft.locator('[data-slot="ai-sender"]'));
  },
  'ai-widgets': async (ft) => {
    await visible(ft, ft.locator('[data-slot="ai-chat-root"]'));
  },
  'graph-demo': async (ft) => {
    await visible(ft, ft.locator('[data-slot="graph"]').first());
    await visible(ft, ft.locator('[data-slot="graph-node"]').first());
  },
  'map-demo': async (ft) => {
    // region 模式：OL 懒加载（renderer chunk + ol 模块动态导入）后渲染 canvas 视口
    await visible(ft, ft.locator('[data-slot="map"]').first(), 30_000);
    await visible(ft, ft.locator('[data-slot="map"] [data-slot="map-viewport"] .ol-viewport').first(), 30_000);
    // 空态卡渲染 empty slot（不创建地图）
    await visible(ft, ft.locator('[data-slot="map"][data-state="empty"]').first(), 30_000);
  },
  'pivot-table-demo': async (ft) => {
    // VTable Canvas 渲染：非空卡挂 canvas，空卡渲染 empty slot
    const canvasAttached = await ft.evaluate(
      `(() => new Promise((resolve) => { const deadline = Date.now() + 30000; const tick = () => { const c = document.querySelector('[data-slot="pivot-canvas"] canvas'); if (c) { resolve(true); } else if (Date.now() > deadline) { resolve(false); } else { setTimeout(tick, 300); } }; tick(); }))()`,
      );
    if (!canvasAttached) throw new Error('pivot-table-demo: pivot canvas never attached');
    await visible(ft, ft.locator('[data-slot="pivot-empty"]').first(), 30_000);
  },
  spreadsheet: async (ft) => {
    await visible(ft, ft.locator('[data-slot="spreadsheet-grid"]'));
    await visible(ft, ft.locator('[data-slot="spreadsheet-toolbar"]'));
  },
  'leafer-examples': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'LeaferJS 官方示例对照页', level: 1 }));
    await ft.expectWeb(ft.getByTestId('leafer-example-canvas')).toHaveCount(4, { timeoutMs: 10_000 });
  },
  'print-designer': async (ft) => {
    await visible(ft, ft.getByTestId('print-designer-demo'));
  },
  // DV (plan 2026-08-25-0215-1 Phase 2): previously registered without
  // assertions (loop-generated smokes were no-ops).
  'gantt-states': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'Gantt States — empty / loading / baselines / regions', level: 1 }));
  },
  'dingtalk-flow-demo': async (ft) => {
    // 刻意保留 metadata 但无页面实现（domain-route-pages.ts 头注）——实况契约是
    // domain-not-found 屏（R3-U32）。冷启动 vite 按需 transform 可达 10-20s，超时放宽。
    await visible(ft, ft.getByTestId('domain-not-found'), 45_000);
  },
  'ai-coverage': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'AI Coverage — states, widgets & edge cases', level: 1 }));
  },
  'page-designer': async (ft) => {
    await visible(ft, ft.getByTestId('page-designer-root'));
  },
  'scada-editor-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'scada-editor-demo 编辑器演示页', level: 1 }));
  },
  'dashboard-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'dashboard-editor 演示页', level: 1 }));
  },
  // plan 469：three-canvas 演示页冒烟断言（懒加载 chunk 到位 + 页面骨架渲染）。
  'three-canvas-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'three-canvas 数据驱动 3D 场景演示页', level: 1 }));
  },
  // plan 836：plan 785 / 664 / 668 / 621、首页 IA 重组、559 3D/SCADA 画廊、
  // plan 534 three-industrial 落地的新页面骨架断言。
  'input-table-erp': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'input-table ERP 行内编辑增强 — 合计行 / 从表联动 / 金额大写', level: 1 }));
  },
  'm11-number-keyboard': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M11 安全输入 — number-keyboard', level: 1 }));
  },
  'm10-list-navigation': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M10 列表导航 — index-bar / scroll-mask', level: 1 }));
  },
  'm9-image-signature': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M9 图像与手写 — image-viewer / input-signature 增强', level: 1 }));
  },
  'm8-bottom-panels': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M8 底部面板组 — floating-panel / bubble / action-sheet / Sheet 手势关闭', level: 1 }));
  },
  'm7-wheel-pickers': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M7 滚轮家族 — picker-view / wheel-picker / date / time / cascader', level: 1 }));
  },
  'm6-gesture-lab': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'M6 手势基建 — velocity / rubberband / useLockScroll', level: 1 }));
  },
  'three-gallery': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'three-gallery 示例画廊（图元材质 / 灯光 / 原生 JSON / GLB / 关键帧 / 数字孪生）', level: 1 }), 20_000);
  },
  'three-industrial-demo': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'three-industrial 数据源演示页（plan 534 D2）', level: 1 }), 20_000);
  },
  'scada-gallery': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'scada-gallery 场景画廊（水处理 / 配电 / 产线）', level: 1 }), 20_000);
  },
  'xlang-debug': async (ft) => {
    await visible(ft, ft.getByRole('heading', { name: 'XLang 在线调试（演示）' }), 20_000);
  },
};

async function openRoute(ft: FtGlobal, routeId: string): Promise<void> {
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
  await ft.goto(`/#/${routeId}`);
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
}

export default async function playgroundEntryPages(ft: FtGlobal): Promise<{ cases: number }> {
  // Old spec ran at Playwright's default viewport 1280x720.
  await ft.setViewportSize(1280, 720);

  // Case 1: domain route coverage matches playground route inventory —
  // upgraded: a route without a ROUTE_ASSERTIONS entry hard-fails here (the
  // old spec silently no-op'd those smokes via `?.()`).
  const routeIds = DOMAIN_RENDERER_ROUTES.map((route) => route.id);
  const duplicateIds = routeIds.filter((id, i) => routeIds.indexOf(id) !== i);
  if (duplicateIds.length > 0) {
    throw new Error(`entry-pages: duplicate route ids in DOMAIN_RENDERER_ROUTES: ${duplicateIds.join(', ')}`);
  }
  const missingAssertions = routeIds.filter((id) => typeof ROUTE_ASSERTIONS[id] !== 'function');
  if (missingAssertions.length > 0) {
    throw new Error(`entry-pages: routes without ROUTE_ASSERTIONS entries: ${missingAssertions.join(', ')}`);
  }
  const orphanAssertions = Object.keys(ROUTE_ASSERTIONS).filter((id) => !routeIds.includes(id));
  if (orphanAssertions.length > 0) {
    throw new Error(`entry-pages: ROUTE_ASSERTIONS entries without routes: ${orphanAssertions.join(', ')}`);
  }

  // Cases 2..N+1: one smoke per route (old loop-generated Playwright tests)
  for (const route of DOMAIN_RENDERER_ROUTES) {
    await openRoute(ft, route.id);
    const assertion = ROUTE_ASSERTIONS[route.id];
    if (!assertion) throw new Error(`entry-pages: no assertion for ${route.id}`);
    try {
      await assertion(ft);
    } catch (err) {
      throw new Error(`entry-pages: route ${route.id} smoke failed — ${String(err)}`);
    }
    await expectNoPageErrors(ft, `playground-entry-pages:${route.id}`);
  }

  return { cases: 1 + DOMAIN_RENDERER_ROUTES.length };
}
