import React from 'react';
import {
  Badge,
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

export interface FlakeApiResponse {
  window: number;
  requestedWindow?: number;
  runsAnalyzed: number;
  totalRuns: number;
  flakes: FlakeStat[];
  trend: TrendSummary;
}

export function FlakeTrendPanel({ data, error }: { data: FlakeApiResponse | null; error?: string | null }): React.ReactElement {
  if (error) {
    return (
      <div style={{ padding: 8, border: '1px solid #2a2d31', borderRadius: 4 }} data-testid="console-flake-panel">
        <Badge variant="destructive">{error}</Badge>
      </div>
    );
  }
  if (!data) {
    return (
      <div style={{ fontSize: 12, opacity: 0.6 }} data-testid="console-flake-panel">
        正在加载 flake 与趋势统计…
      </div>
    );
  }
  const maxDuration = data.trend.maxDurationMs > 0 ? data.trend.maxDurationMs : 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="console-flake-panel">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ fontSize: 13, margin: 0 }}>Flake 与趋势统计</h3>
        <Badge variant="outline">{`窗口 ${data.window} · 已分析 ${data.runsAnalyzed}/${data.totalRuns} 次 run`}</Badge>
        <Badge variant={TREND_BADGE_VARIANT[data.trend.direction]} data-testid="console-trend-direction">
          {`时长趋势 ${data.trend.direction} (${data.trend.deltaRatio >= 0 ? '+' : ''}${Math.round(data.trend.deltaRatio * 100)}%)`}
        </Badge>
        <span style={{ fontSize: 11, opacity: 0.7 }}>
          {`avg ${data.trend.avgDurationMs}ms · min ${data.trend.minDurationMs}ms · max ${data.trend.maxDurationMs}ms`}
        </span>
      </div>

      <div>
        <h4 style={{ fontSize: 12, margin: '0 0 6px 0' }}>{`Flake 分类（${data.flakes.length}）`}</h4>
        {data.flakes.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.6 }}>空态：暂无历史 spec 记录</div>
        ) : (
          <Table data-testid="console-flake-table">
            <TableHeader>
              <TableRow>
                <TableHead>spec</TableHead>
                <TableHead>分类</TableHead>
                <TableHead>flake 率</TableHead>
                <TableHead>失败/总计</TableHead>
                <TableHead>切换</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.flakes.map((stat) => (
                <TableRow key={stat.spec}>
                  <TableCell style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{stat.spec}</TableCell>
                  <TableCell>
                    <Badge variant={FLAKE_BADGE_VARIANT[stat.classification]}>{stat.classification}</Badge>
                  </TableCell>
                  <TableCell style={{ fontSize: 11 }}>{`${Math.round(stat.flakeRate * 100)}%`}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>{`${stat.failed}/${stat.runs}`}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>{stat.transitions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div>
        <h4 style={{ fontSize: 12, margin: '0 0 6px 0' }}>{`时长序列（${data.trend.series.length}）`}</h4>
        {data.trend.series.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.6 }}>空态：暂无时长序列</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }} data-testid="console-trend-series">
            {data.trend.series.map((point) => {
              const pct = Math.max(4, Math.round((point.durationMs / maxDuration) * 100));
              return (
                <div key={point.runId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                  <span style={{ width: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'ui-monospace, monospace', opacity: 0.75 }}>{point.runId}</span>
                  <div style={{ flex: 1, height: 8, background: '#1d2023', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: point.failed > 0 ? '#ef4444' : '#22c55e' }} />
                  </div>
                  <span style={{ width: 64, textAlign: 'right', fontFamily: 'ui-monospace, monospace' }}>{`${point.durationMs}ms`}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h4 style={{ fontSize: 12, margin: '0 0 6px 0' }}>{`失败 Top 列表（${data.trend.failureTop.length}）`}</h4>
        {data.trend.failureTop.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.6 }}>窗口内无失败 spec</div>
        ) : (
          <Table data-testid="console-failure-top-table">
            <TableHeader>
              <TableRow>
                <TableHead>spec</TableHead>
                <TableHead>失败次数</TableHead>
                <TableHead>运行次数</TableHead>
                <TableHead>失败率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.trend.failureTop.map((item) => (
                <TableRow key={item.spec}>
                  <TableCell style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{item.spec}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>{item.failures}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>{item.runs}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>{`${Math.round(item.failRate * 100)}%`}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
