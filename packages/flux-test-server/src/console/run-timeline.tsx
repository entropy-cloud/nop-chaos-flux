import React, { useState } from 'react';
import { Badge, Button, ScrollArea } from '@nop-chaos/ui';
import type { StepTree } from './step-tree.js';

/**
 * WT13 P2 run-progress timeline: the Cypress command-timeline read, built on
 * data the console already holds. The live step tree carries each kernel
 * entry's `seq` and `durationMs`; this view draws them as proportional
 * segments of one bar (root entries in arrival order, duration-less entries
 * as zero-width ticks — they are markers, not work) plus a per-step legend
 * so a long spec shows where the wall time went while it runs.
 *
 * Retained after finish (collapsed by default once the run ends) so the
 * shape of a finished run stays inspectable; it is a read of the step tree,
 * not a second capture channel.
 */

export interface TimelineSegment {
  seq: number;
  kind: string;
  summary: string;
  durationMs: number;
  /** Width share of the slowest step (0 for duration-less entries). */
  widthPct: number;
  status?: 'pass' | 'fail';
}

export function timelineSegments(tree: StepTree): TimelineSegment[] {
  const segments = tree.roots.map((node) => ({
    seq: node.id,
    kind: node.kind,
    summary: node.summary,
    durationMs: node.durationMs ?? 0,
    widthPct: 0,
    ...(node.status !== undefined ? { status: node.status } : {}),
  }));
  const max = segments.reduce((acc, segment) => (segment.durationMs > acc ? segment.durationMs : acc), 0);
  if (max <= 0) return segments;
  for (const segment of segments) segment.widthPct = Math.round((segment.durationMs / max) * 100);
  return segments;
}

export function RunTimeline({ tree, running }: { tree: StepTree; running: boolean }): React.ReactElement | null {
  const segments = timelineSegments(tree);
  // Running: always expanded. Finished: collapsed by default (kept as read).
  const [expandedFinished, setExpandedFinished] = useState(false);
  if (segments.length === 0) return null;
  const totalMs = segments.reduce((acc, segment) => acc + segment.durationMs, 0);
  const slowest = segments.reduce<TimelineSegment | null>((acc, segment) => (acc === null || segment.durationMs > acc.durationMs ? segment : acc), null);
  const expanded = running || expandedFinished;
  return (
    <section className="mb-2 rounded border border-border-subtle px-2 py-1.5" data-testid="run-timeline" data-collapsed={expanded ? 'false' : 'true'}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium">运行时间轴</span>
        <Badge variant={running ? 'default' : 'secondary'} data-testid="run-timeline-phase">{running ? '运行中' : '已完成'}</Badge>
        <span className="text-[11px] text-muted-foreground" data-testid="run-timeline-steps">{segments.length} 步</span>
        {totalMs > 0 ? <span className="text-[11px] text-muted-foreground" data-testid="run-timeline-total">Σ {totalMs}ms</span> : null}
        {slowest && slowest.durationMs > 0 ? (
          <span className="truncate text-[11px] text-muted-foreground" data-testid="run-timeline-slowest">最慢 {slowest.durationMs}ms · {slowest.summary}</span>
        ) : null}
        {!running ? (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-5 px-1.5 text-[11px]"
            data-testid="run-timeline-toggle"
            aria-expanded={expanded}
            onClick={() => setExpandedFinished((prev) => !prev)}
          >
            {expanded ? '收起步骤' : '展开步骤'}
          </Button>
        ) : null}
      </div>
      <div className="mt-1 flex h-2 w-full gap-px overflow-hidden rounded bg-muted" data-testid="run-timeline-track" role="img" aria-label={`运行时间轴：${segments.length} 步`}>
        {segments.map((segment) => (
          <div
            key={segment.seq}
            data-testid="run-timeline-segment"
            data-seq={segment.seq}
            data-width={segment.widthPct}
            data-status={segment.status ?? 'unbound'}
            title={`#${segment.seq} [${segment.kind}] ${segment.summary}${segment.durationMs > 0 ? ` · ${segment.durationMs}ms` : ''}`}
            className={segment.widthPct === 0 ? 'h-full w-px shrink-0 bg-muted-foreground/50' : segment.status === 'fail' ? 'flux-timeline-segment h-full min-w-[2px] bg-destructive/70' : 'flux-timeline-segment h-full min-w-[2px] bg-primary/60'}
            style={segment.widthPct > 0 ? { flexGrow: segment.widthPct } : { flexGrow: 0 }}
          />
        ))}
      </div>
      {expanded ? (
        <ScrollArea className="mt-1.5 max-h-48" data-testid="run-timeline-scroll">
          <ol className="space-y-0.5 pr-3" data-testid="run-timeline-steps-list">
            {segments.map((segment) => (
              <li key={segment.seq} className="flex items-center gap-2 text-[11px]" data-testid="run-timeline-step">
                <span className="w-8 shrink-0 text-right font-mono text-muted-foreground" data-testid="run-timeline-step-seq">#{segment.seq}</span>
                <span className="w-24 shrink-0 truncate font-mono opacity-70">[{segment.kind}]</span>
                <span className="min-w-0 flex-1 truncate" title={segment.summary}>{segment.summary}</span>
                <span className="h-1 w-20 shrink-0 overflow-hidden rounded bg-muted" data-testid="run-timeline-step-track">
                  <span
                    className={segment.status === 'fail' ? 'flux-duration-bar block h-full bg-destructive' : 'flux-duration-bar block h-full'}
                    data-testid="run-timeline-step-bar"
                    data-width={segment.widthPct}
                    style={{ width: `${segment.widthPct === 0 ? 0 : Math.max(6, segment.widthPct)}%` }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right tabular-nums text-muted-foreground" data-testid="run-timeline-step-duration">
                  {segment.durationMs > 0 ? `${segment.durationMs}ms` : '—'}
                </span>
              </li>
            ))}
          </ol>
        </ScrollArea>
      ) : null}
    </section>
  );
}
