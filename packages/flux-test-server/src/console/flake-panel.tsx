import React from 'react';
import {
  Badge,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nop-chaos/ui';
import {
  FLAKE_BADGE_VARIANT,
  TREND_BADGE_VARIANT,
  type FlakeStat,
  type TrendSummary,
} from '../flake-stats.js';
import { FlakeRateCell, Sparkline } from '../reporters/viewer/sparkline.js';

export interface FlakeApiResponse {
  window: number;
  requestedWindow?: number;
  runsAnalyzed: number;
  totalRuns: number;
  flakes: FlakeStat[];
  trend: TrendSummary;
}

// WT7: whole-file inline→Tailwind migration (was 26 style={{}} + 4 hardcoded
// hex — #2a2d31/#1d2023 → border/bg-muted tokens, #ef4444/#22c55e →
// destructive/primary). Empty/loading states carry testids for the console
// smoke channel.
export function FlakeTrendPanel({ data, error }: { data: FlakeApiResponse | null; error?: string | null }): React.ReactElement {
  if (error) {
    return (
      <div className="rounded border border-border p-2" data-testid="console-flake-panel">
        <Badge variant="destructive">{error}</Badge>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex items-center gap-1.5 text-xs opacity-60" data-testid="console-flake-loading">
        <Spinner className="size-3" aria-label="加载中" /> 正在加载 flake 与趋势统计…
      </div>
    );
  }
  const maxDuration = data.trend.maxDurationMs > 0 ? data.trend.maxDurationMs : 1;
  return (
    <div className="flex flex-col gap-3" data-testid="console-flake-panel">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-[13px] font-semibold m-0">Flake 与趋势统计</h3>
        <Badge variant="outline">{`窗口 ${data.window} · 已分析 ${data.runsAnalyzed}/${data.totalRuns} 次 run`}</Badge>
        <Badge variant={TREND_BADGE_VARIANT[data.trend.direction]} data-testid="console-trend-direction">
          {`时长趋势 ${data.trend.direction} (${data.trend.deltaRatio >= 0 ? '+' : ''}${Math.round(data.trend.deltaRatio * 100)}%)`}
        </Badge>
        <span className="text-[11px] opacity-70">
          {`avg ${data.trend.avgDurationMs}ms · min ${data.trend.minDurationMs}ms · max ${data.trend.maxDurationMs}ms`}
        </span>
      </div>

      <div>
        <h4 className="text-xs font-semibold mb-1.5 mt-0">{`Flake 分类（${data.flakes.length}）`}</h4>
        {data.flakes.length === 0 ? (
          <div className="text-xs opacity-60" data-testid="console-flake-empty">空态：暂无历史 spec 记录</div>
        ) : (
          <Table data-testid="console-flake-table">
            <TableHeader>
              <TableRow>
                <TableHead className="px-2">spec</TableHead>
                <TableHead className="px-2">分类</TableHead>
                <TableHead className="px-2">flake 率</TableHead>
                <TableHead className="px-2">失败/总计</TableHead>
                <TableHead className="px-2">切换</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.flakes.map((stat) => (
                <TableRow key={stat.spec}>
                  <TableCell className="px-2 font-mono text-[11px]">{stat.spec}</TableCell>
                  <TableCell className="px-2">
                    <Badge variant={FLAKE_BADGE_VARIANT[stat.classification]}>{stat.classification}</Badge>
                  </TableCell>
                  <TableCell className="px-2"><FlakeRateCell flakeRate={stat.flakeRate} /></TableCell>
                  <TableCell className="px-2 text-[11px]">{`${stat.failed}/${stat.runs}`}</TableCell>
                  <TableCell className="px-2 text-[11px]">{stat.transitions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div>
        <h4 className="text-xs font-semibold mb-1.5 mt-0">{`时长序列（${data.trend.series.length}）`}</h4>
        {data.trend.series.length === 0 ? (
          <div className="text-xs opacity-60" data-testid="console-trend-series-empty">空态：暂无时长序列</div>
        ) : (
          <div className="flex flex-col gap-1" data-testid="console-trend-series">
            <Sparkline series={data.trend.series} />
            {data.trend.series.map((point) => {
              const pct = Math.max(4, Math.round((point.durationMs / maxDuration) * 100));
              return (
                <div key={point.runId} className="flex items-center gap-2 text-[11px]">
                  <span className="w-40 truncate font-mono opacity-75" title={point.runId}>{point.runId}</span>
                  <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                    <div
                      className="h-full bg-muted-foreground/60 flux-panel-transition"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono">{`${point.durationMs}ms`}</span>
                  {point.failed > 0 ? <span aria-label="含失败 spec" title="该 run 含失败 spec" className="size-1.5 shrink-0 rounded-full bg-destructive" /> : <span className="size-1.5 shrink-0" />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h4 className="text-xs font-semibold mb-1.5 mt-0">{`失败 Top 列表（${data.trend.failureTop.length}）`}</h4>
        {data.trend.failureTop.length === 0 ? (
          <div className="text-xs opacity-60" data-testid="console-failure-top-empty">窗口内无失败 spec</div>
        ) : (
          <Table data-testid="console-failure-top-table">
            <TableHeader>
              <TableRow>
                <TableHead className="px-2">spec</TableHead>
                <TableHead className="px-2">失败次数</TableHead>
                <TableHead className="px-2">运行次数</TableHead>
                <TableHead className="px-2">失败率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.trend.failureTop.map((item) => (
                <TableRow key={item.spec}>
                  <TableCell className="px-2 font-mono text-[11px]">{item.spec}</TableCell>
                  <TableCell className="px-2 text-[11px]">{item.failures}</TableCell>
                  <TableCell className="px-2 text-[11px]">{item.runs}</TableCell>
                  <TableCell className="px-2 text-[11px]">{`${Math.round(item.failRate * 100)}%`}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
