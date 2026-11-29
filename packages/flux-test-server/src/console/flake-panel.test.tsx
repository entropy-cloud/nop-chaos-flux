import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { FlakeTrendPanel, type FlakeApiResponse } from './flake-panel.js';

describe('FlakeTrendPanel (TR5 console diagnostics panel)', () => {
  it('renders flake classification badges, flake rate, duration series and failure top list', () => {
    const data: FlakeApiResponse = {
      window: 20,
      runsAnalyzed: 5,
      totalRuns: 5,
      flakes: [
        {
          spec: 'flaky.flux-spec.ts',
          runs: 5,
          passed: 3,
          failed: 2,
          transitions: 4,
          flakeRate: 1,
          classification: 'flake',
          history: ['pass', 'fail', 'pass', 'fail', 'pass'],
        },
        {
          spec: 'red.flux-spec.ts',
          runs: 5,
          passed: 0,
          failed: 5,
          transitions: 0,
          flakeRate: 0,
          classification: 'persistent-red',
          history: ['fail', 'fail', 'fail', 'fail', 'fail'],
        },
      ],
      trend: {
        window: 20,
        runsAnalyzed: 5,
        direction: 'up',
        deltaRatio: 0.4,
        avgDurationMs: 180,
        minDurationMs: 100,
        maxDurationMs: 260,
        series: [
          { runId: 'run-1', startedAt: '2026-11-28T01:00:00Z', durationMs: 100, passed: 1, failed: 1, total: 2 },
          { runId: 'run-2', startedAt: '2026-11-28T02:00:00Z', durationMs: 260, passed: 1, failed: 1, total: 2 },
        ],
        failureTop: [
          { spec: 'red.flux-spec.ts', failures: 5, runs: 5, failRate: 1 },
          { spec: 'flaky.flux-spec.ts', failures: 2, runs: 5, failRate: 0.4 },
        ],
      },
    };
    const html = renderToString(<FlakeTrendPanel data={data} />);
    expect(html).toContain('console-flake-panel');
    expect(html).toContain('flaky.flux-spec.ts');
    expect(html).toContain('persistent-red');
    expect(html).toContain('100%');
    expect(html).toContain('console-trend-direction');
    expect(html).toContain('up (+40%)');
    expect(html).toContain('console-trend-series');
    expect(html).toContain('run-1');
    expect(html).toContain('console-failure-top-table');
    expect(html).toContain('red.flux-spec.ts');
  });

  it('renders empty, loading, and error states without crashing', () => {
    const loadingHtml = renderToString(<FlakeTrendPanel data={null} />);
    expect(loadingHtml).toContain('正在加载');
    // WT7: loading state carries a stable testid for the console smoke channel
    expect(loadingHtml).toContain('console-flake-loading');
    // WT7: whole-file inline→Tailwind migration — zero style attributes remain
    expect(loadingHtml).not.toContain('style=');
    expect(renderToString(<FlakeTrendPanel data={null} error="flake 统计读取失败" />)).toContain('flake 统计读取失败');
    const empty: FlakeApiResponse = {
      window: 20,
      runsAnalyzed: 0,
      totalRuns: 0,
      flakes: [],
      trend: {
        window: 20,
        runsAnalyzed: 0,
        direction: 'flat',
        deltaRatio: 0,
        avgDurationMs: 0,
        minDurationMs: 0,
        maxDurationMs: 0,
        series: [],
        failureTop: [],
      },
    };
    const emptyHtml = renderToString(<FlakeTrendPanel data={empty} />);
    expect(emptyHtml).toContain('空态：暂无历史 spec 记录');
    expect(emptyHtml).toContain('窗口内无失败 spec');
    // WT7: empty states carry stable testids
    expect(emptyHtml).toContain('console-flake-empty');
    expect(emptyHtml).toContain('console-trend-series-empty');
    expect(emptyHtml).toContain('console-failure-top-empty');
  });
});
