import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * M1-WI1 pre-refactor style-surface visual baseline
 * (docs/plans/style-system-refactor/m1-wi1-style-surface-baseline-plan.md).
 *
 * 33 routes under one fixed viewport/clock; real Chrome pixels via
 * ft.expectVisualSnapshot (maxDiffRatio 0.0001). The single fixed-time driver
 * call freezes new Date()/Date.now() driven pages (gantt / lab calendar / scada).
 * Baselines: tests/e2e/__snapshots__/visual/style-system-baseline/<tag>.png.
 * Runbook: docs/references/e2e-test-diagnostic-guide.md §Style-system baseline suite (M1-WI1).
 */

interface BaselineCase {
  tag: string;
  route: string;
  kind: 'lab' | 'complex' | 'domain';
  labId?: string;
}

const CASES: BaselineCase[] = [
  { tag: 'ui-button', route: 'lab/button', kind: 'lab', labId: 'button' },
  { tag: 'ui-input-text', route: 'lab/input-text', kind: 'lab', labId: 'input-text' },
  { tag: 'ui-select', route: 'lab/select', kind: 'lab', labId: 'select' },
  { tag: 'ui-checkbox', route: 'lab/checkbox', kind: 'lab', labId: 'checkbox' },
  { tag: 'ui-tabs', route: 'lab/tabs', kind: 'lab', labId: 'tabs' },
  { tag: 'content-card', route: 'lab/card', kind: 'lab', labId: 'card' },
  { tag: 'ui-badge', route: 'lab/badge', kind: 'lab', labId: 'badge' },
  { tag: 'data-table', route: 'lab/table', kind: 'lab', labId: 'table' },
  { tag: 'form-default', route: 'lab/form', kind: 'lab', labId: 'form' },
  { tag: 'ai-bubble', route: 'lab/ai-bubble', kind: 'lab', labId: 'ai-bubble' },
  { tag: 'complex-standard-crud', route: 'complex-pages/standard-crud', kind: 'complex' },
  { tag: 'mobile-pda', route: 'complex-pages/wms-pda-receiving', kind: 'complex' },
  { tag: 'scheduling-gantt', route: 'gantt', kind: 'domain' },
  { tag: 'designer-flow', route: 'flow-designer', kind: 'domain' },
  { tag: 'form-advanced-array-editor', route: 'lab/array-editor', kind: 'lab', labId: 'array-editor' },
  { tag: 'form-advanced-tag-list', route: 'lab/tag-list', kind: 'lab', labId: 'tag-list' },
  { tag: 'scheduling-kanban', route: 'lab/kanban', kind: 'lab', labId: 'kanban' },
  { tag: 'scheduling-calendar', route: 'lab/calendar', kind: 'lab', labId: 'calendar' },
  { tag: 'dashboard-demo', route: 'dashboard-demo', kind: 'domain' },
  { tag: 'map-demo', route: 'map-demo', kind: 'domain' },
  { tag: 'graph-demo', route: 'graph-demo', kind: 'domain' },
  { tag: 'pivot-table-demo', route: 'pivot-table-demo', kind: 'domain' },
  { tag: 'scada-demo', route: 'scada-demo', kind: 'domain' },
  { tag: 'designer-page', route: 'page-designer', kind: 'domain' },
  { tag: 'designer-report', route: 'report-designer', kind: 'domain' },
  { tag: 'spreadsheet', route: 'spreadsheet', kind: 'domain' },
  { tag: 'word-editor', route: 'word-editor', kind: 'domain' },
  { tag: 'replica-notion', route: 'complex-pages/notion-database', kind: 'complex' },
  { tag: 'replica-sundial', route: 'complex-pages/sundial-workbench', kind: 'complex' },
  { tag: 'replica-linear', route: 'complex-pages/linear-issues', kind: 'complex' },
  { tag: 'replica-antdpro', route: 'complex-pages/antdpro-list', kind: 'complex' },
  { tag: 'replica-cal', route: 'complex-pages/cal-booking', kind: 'complex' },
  { tag: 'replica-deepseek', route: 'complex-pages/deepseek-harness-console', kind: 'complex' },
];

export const ignoreConsoleErrors = (entry: { message: string }): boolean =>
  entry.message.includes('[flux] schema error') && entry.message.includes('playground://component-lab/');

const ROOT_SELECTOR = 'main, .nop-designer, .nop-graph, .nop-map, .nop-pivot, .nop-word-editor-page, [data-slot="gantt-layout"]';
const FIXED_TIME = Date.parse('2026-06-30T00:00:00Z');

function sleep(ms: number): Promise<void> { return new Promise((resolve) => setTimeout(resolve, ms)); }

export default async function baseline(ft: FtGlobal): Promise<{ cases: number }> {
  const failures: string[] = [];
  await ft.setViewportSize(1440, 900);
  await ft.goto('/#/');
  await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
  await ft.clock.setFixedTime(FIXED_TIME);
  for (const entry of CASES) {
    await ft.goto('/#/');
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 }).catch(() => undefined);
    await ft.goto(`/#/${entry.route}`);
    if (entry.kind === 'lab') {
      await ft.expectWeb(ft.getByTestId('component-lab-renderer-id')).toContainText(entry.labId as string, { timeoutMs: 15_000 });
    } else if (entry.kind === 'complex') {
      await ft.expectWeb(ft.getByTestId('complex-page-title')).toBeVisible({ timeoutMs: 15_000 });
    }
    await ft.expectWeb(ft.locator(ROOT_SELECTOR).first()).toBeVisible({ timeoutMs: 15_000 });
    await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 }).catch(() => undefined);
    await sleep(900);
    try {
      await ft.expectVisualSnapshot(entry.tag, { maxDiffRatio: 0.0001 });
    } catch (error) {
      failures.push(entry.tag + '=' + String((error as Error).message).match(/diffRatio=[0-9.]+/)?.[0]);
    }
  }
  throw new Error('FAILURE_MAP ' + JSON.stringify({ failures, total: CASES.length }));
}
