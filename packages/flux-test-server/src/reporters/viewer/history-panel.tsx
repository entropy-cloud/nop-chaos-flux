import React from 'react';
import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { FLAKE_BADGE_VARIANT, TREND_BADGE_VARIANT } from '../../flake-stats.js';
import type { ViewerHistoryData } from './types.js';

export function HistoryPanel({ history }: { history: ViewerHistoryData }) {
  const trend = history.trend;
  const flakes = history.flakes ?? [];
  const maxDuration = trend && trend.maxDurationMs > 0 ? trend.maxDurationMs : 1;
  return (
    <div className="space-y-6" data-testid="history-panel">
      {trend ? (
        <section className="space-y-3" data-testid="trend-summary">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">时长趋势（近 {trend.runsAnalyzed} 次 / 窗口 {trend.window}）</h2>
            <Badge variant={TREND_BADGE_VARIANT[trend.direction]} data-testid="trend-direction">
              {trend.direction} ({trend.deltaRatio >= 0 ? '+' : ''}{Math.round(trend.deltaRatio * 100)}%)
            </Badge>
            <span className="text-xs text-muted-foreground">
              avg {trend.avgDurationMs}ms · min {trend.minDurationMs}ms · max {trend.maxDurationMs}ms
            </span>
          </div>
          {trend.series.length === 0 ? (
            <p className="text-xs text-muted-foreground">暂无历史运行记录</p>
          ) : (
            <div className="space-y-1.5 rounded border p-3" data-testid="trend-series">
              {trend.series.map((point) => {
                const widthPct = Math.max(4, Math.round((point.durationMs / maxDuration) * 100));
                return (
                  <div key={point.runId} className="flex items-center gap-2 text-xs">
                    <span className="w-44 truncate font-mono text-muted-foreground" title={point.runId}>{point.runId}</span>
                    <div className="h-2.5 flex-1 rounded bg-muted overflow-hidden">
                      <div
                        className={cn('h-full rounded flux-panel-transition', point.failed > 0 ? 'bg-destructive' : 'bg-primary')}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono">{point.durationMs}ms</span>
                    <Badge variant={point.failed > 0 ? 'destructive' : 'secondary'}>
                      {point.passed}/{point.total}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {trend ? (
        <section className="space-y-2" data-testid="failure-top-section">
          <h2 className="text-sm font-semibold">失败 Top 列表</h2>
          {trend.failureTop.length === 0 ? (
            <p className="text-xs text-muted-foreground">窗口内无失败 spec</p>
          ) : (
            <Table data-testid="failure-top-table">
              <TableHeader>
                <TableRow>
                  <TableHead>spec</TableHead>
                  <TableHead>失败次数</TableHead>
                  <TableHead>运行次数</TableHead>
                  <TableHead>失败率</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trend.failureTop.map((item) => (
                  <TableRow key={item.spec}>
                    <TableCell className="font-mono text-xs">{item.spec}</TableCell>
                    <TableCell className="text-xs">{item.failures}</TableCell>
                    <TableCell className="text-xs">{item.runs}</TableCell>
                    <TableCell className="text-xs">{Math.round(item.failRate * 100)}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      ) : null}

      {flakes.length > 0 ? (
        <section className="space-y-2" data-testid="flake-stats-section">
          <h2 className="text-sm font-semibold">Flake 分类统计（窗口 {history.window}）</h2>
          <Table data-testid="flake-stats-table">
            <TableHeader>
              <TableRow>
                <TableHead>spec</TableHead>
                <TableHead>分类</TableHead>
                <TableHead>flake 率</TableHead>
                <TableHead>失败/总计</TableHead>
                <TableHead>切换次数</TableHead>
                <TableHead>序列</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flakes.map((stat) => (
                <TableRow key={stat.spec}>
                  <TableCell className="font-mono text-xs">{stat.spec}</TableCell>
                  <TableCell>
                    <Badge variant={FLAKE_BADGE_VARIANT[stat.classification]}>{stat.classification}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">{Math.round(stat.flakeRate * 100)}%</TableCell>
                  <TableCell className="text-xs">{stat.failed}/{stat.runs}</TableCell>
                  <TableCell className="text-xs">{stat.transitions}</TableCell>
                  <TableCell className="font-mono text-xs">{stat.history.map((h) => (h === 'pass' ? 'P' : 'F')).join('')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}
