import React, { useState } from 'react';
import { Badge, Button, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import type { ViewerAssertion, ViewerCommand } from './types.js';

// WT10 Phase 2 extraction (pre-registered in the plan: spec-panels.tsx was
// 442 lines, near the 500-line door): CommandTree/AssertionRow live here so
// the error-block depth rework and the proportional duration bars have a
// dedicated module. Styling contract: ✓✕ verdict marks live inside Badge
// (never bare clickable spans); all classes are prerender-derivable from
// props (hydration zero-mismatch invariant).

/** Wrap `locator(...)` occurrences in the failure hue (pure function of the
 * message string, so prerender and hydrate produce identical markup). */
export function withLocatorSpans(message: string): Array<{ text: string; locator?: boolean }> {
  const parts: Array<{ text: string; locator?: boolean }> = [];
  const pattern = /locator\((?:"[^"]*"|'[^']*'|`[^`]*`)\)/g;
  let cursor = 0;
  for (const match of message.matchAll(pattern)) {
    if (match.index === undefined) continue;
    if (match.index > cursor) parts.push({ text: message.slice(cursor, match.index) });
    parts.push({ text: match[0], locator: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < message.length) parts.push({ text: message.slice(cursor) });
  return parts;
}

export function AssertionRow({ assertion, semanticSlot }: { assertion: ViewerAssertion; semanticSlot?: React.ReactNode }) {
  return (
    <div className={cn('rounded border p-2 flux-panel-transition', assertion.passed ? '' : 'border-destructive')} data-testid="assertion-row" data-passed={String(assertion.passed)}>
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <Badge variant={assertion.passed ? 'secondary' : 'destructive'}>{assertion.passed ? 'pass' : 'fail'}</Badge>
        <Badge variant="outline">{assertion.channel}</Badge>
        {assertion.commandSeq === undefined ? <Badge variant="outline" data-testid="spec-level-assertion">spec 级</Badge> : null}
        {assertion.semantic ? (
          <Badge variant="outline" className="border-none bg-muted/60" data-testid="render-tree-assertion">
            渲染树断言
          </Badge>
        ) : null}
        <span className="font-mono">
          <span data-testid="assertion-locator" className={assertion.passed ? undefined : 'text-fail'}>
            {assertion.assertion}
          </span>
        </span>
        {assertion.durationMs !== undefined ? <span className="text-muted-foreground">{assertion.durationMs}ms</span> : null}
        {assertion.expected !== undefined ? (
          <span className="text-muted-foreground">
            expected: <span className="font-mono text-pass" data-testid="assertion-expected">{assertion.expected}</span>
          </span>
        ) : null}
        {assertion.actual !== undefined ? (
          <span className="text-muted-foreground">
            received: <span className="font-mono text-fail" data-testid="assertion-received">{assertion.actual}</span>
          </span>
        ) : null}
        {assertion.message ? (
          <span className="text-muted-foreground">
            {withLocatorSpans(assertion.message).map((part) =>
              part.locator ? (
                <span key={`loc-${part.text}`} className="font-mono text-fail" data-testid="assertion-message-locator">
                  {part.text}
                </span>
              ) : (
                <React.Fragment key={part.text}>{part.text}</React.Fragment>
              ),
            )}
          </span>
        ) : null}
      </div>
      {semanticSlot}
    </div>
  );
}

// The semantic card stays owned by spec-panels (single clone owner with the
// trace why sidebar); a late import would create a module cycle, so the row
// accepts the prebuilt card as a `semanticSlot` child from spec-panels.

function collectMaxDuration(nodes: ViewerCommand[], acc = { max: 0 }): { max: number } {
  for (const node of nodes) {
    if (node.durationMs !== undefined && node.durationMs > acc.max) acc.max = node.durationMs;
    collectMaxDuration(node.children, acc);
  }
  return acc;
}

function durationRamp(ratio: number): 'short' | 'mid' | 'long' {
  if (ratio >= 0.6) return 'long';
  if (ratio >= 0.25) return 'mid';
  return 'short';
}

function CommandTreeNode({
  node,
  depth,
  assertions,
  maxDuration,
  traceKernelEventIds,
  onJumpToTrace,
}: {
  node: ViewerCommand;
  depth: number;
  assertions: ViewerAssertion[];
  maxDuration: number;
  traceKernelEventIds?: Set<number>;
  onJumpToTrace?: (seq: number) => void;
}) {
  const [open, setOpen] = useState(depth < 2);
  const [detailOpen, setDetailOpen] = useState(false);
  const [forensicsOpen, setForensicsOpen] = useState(false);
  const bound = assertions.filter((assertion) => assertion.commandSeq === node.id);
  const failedBound = bound.filter((assertion) => !assertion.passed);
  const hasForensics = node.detail !== undefined || node.result !== undefined;
  const inTrace = traceKernelEventIds?.has(node.id) ?? false;
  const ratio = maxDuration > 0 && node.durationMs !== undefined ? node.durationMs / maxDuration : 0;
  const widthPct = node.durationMs !== undefined ? Math.max(6, Math.round(ratio * 100)) : undefined;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="pl-3">
      <div className="flex items-center gap-1.5 flex-wrap" data-testid="command-node" data-node-id={node.id} data-status={node.status ?? 'neutral'}>
        <CollapsibleTrigger className="text-left text-xs font-mono hover:underline">
          {node.children.length > 0 ? (open ? '▾' : '▸') : '·'} {node.kind}: {node.summary}
        </CollapsibleTrigger>
        {node.status === 'fail' ? (
          <Badge variant="destructive" className="flux-status-badge text-[13px]" data-status="fail" data-testid="command-status">
            fail
          </Badge>
        ) : null}
        {node.status === 'pass' ? (
          <Badge className="flux-status-badge text-[13px]" data-status="pass" data-testid="command-status">
            pass
          </Badge>
        ) : null}
        {node.durationMs !== undefined ? (
          <>
            <div className="h-1 w-20 overflow-hidden rounded bg-muted" data-testid="command-duration-track">
              <div className="flux-duration-bar" data-ramp={durationRamp(ratio)} style={{ width: `${widthPct}%` }} data-testid="command-duration-bar" />
            </div>
            <span className="font-mono text-xs text-muted-foreground tabular-nums" data-testid="command-duration-text">
              {node.durationMs}ms
            </span>
          </>
        ) : null}
        {node.actionType !== undefined ? <Badge variant="outline">{node.actionType}</Badge> : null}
        {node.nodeId !== undefined ? <Badge variant="outline">node {node.nodeId}</Badge> : null}
        {node.path !== undefined ? <span className="text-xs text-muted-foreground font-mono">{node.path}</span> : null}
        {hasForensics ? (
          <Button size="sm" variant="outline" className="h-5 px-1.5 text-[10px]" onClick={() => setForensicsOpen(!forensicsOpen)} data-testid="command-forensics-toggle" aria-expanded={forensicsOpen}>
            {forensicsOpen ? '收起取证' : '取证'}
          </Button>
        ) : null}
        {inTrace && onJumpToTrace ? (
          <Button size="sm" variant="ghost" className="h-5 px-1.5 text-[10px]" onClick={() => onJumpToTrace(node.id)} data-testid="command-trace-jump" title="在 trace 时间轴定位该时刻（kernelEventId 联动）">
            trace ↗
          </Button>
        ) : null}
        {bound.length > 0 ? (
          <>
            <Badge variant={failedBound.length > 0 ? 'destructive' : 'secondary'} data-testid="command-assertion-count">
              断言 {bound.length}
            </Badge>
            <Button size="sm" variant="ghost" className="h-5 px-1 text-xs" onClick={() => setDetailOpen(!detailOpen)} data-testid="command-detail-toggle">
              {detailOpen ? '收起' : '详情'}
            </Button>
          </>
        ) : null}
      </div>
      <CollapsibleContent className="flux-expand-transition">
        {forensicsOpen && hasForensics ? (
          <div className="mt-1 space-y-1 rounded border border-border-subtle bg-muted/30 p-2 text-xs" data-testid="command-forensics">
            {node.detail !== undefined ? (
              <div data-testid="command-forensics-input">
                <p className="m-0 text-[11px] font-medium text-muted-foreground">入参 payload（kernel detail）</p>
                <pre className="m-0 whitespace-pre-wrap rounded bg-muted/60 p-1.5 font-mono" data-testid="command-forensics-detail">{node.detail}</pre>
              </div>
            ) : null}
            {node.result !== undefined ? (
              <div data-testid="command-forensics-result">
                <p className="m-0 text-[11px] font-medium text-muted-foreground">
                  执行结果 / 抛错对象（in-page 已脱敏 exportedData）
                  {node.resultTruncated ? <Badge variant="outline" className="ml-1.5" data-testid="command-forensics-truncated">已截断（4KB）</Badge> : null}
                </p>
                <pre className="m-0 max-h-40 overflow-auto overscroll-contain whitespace-pre-wrap rounded bg-muted/60 p-1.5 font-mono" data-testid="command-forensics-result-body">{node.result}</pre>
              </div>
            ) : null}
          </div>
        ) : null}
        {detailOpen && bound.length > 0 ? (
          <div className="mt-1 space-y-1" data-testid="command-detail">
            {bound.map((assertion) => (
              <AssertionRow
                key={`${assertion.channel}-${assertion.assertion}-${assertion.passed}-${assertion.expected ?? ''}-${assertion.actual ?? ''}`}
                assertion={assertion}
              />
            ))}
          </div>
        ) : null}
        {node.children.map((child) => (
          <CommandTreeNode key={child.id} node={child} depth={depth + 1} assertions={assertions} maxDuration={maxDuration} traceKernelEventIds={traceKernelEventIds} onJumpToTrace={onJumpToTrace} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function CommandTree({
  nodes,
  assertions = [],
  traceKernelEventIds,
  onJumpToTrace,
}: {
  nodes: ViewerCommand[];
  assertions?: ViewerAssertion[];
  /** WT11 kernelEventId 联动：anchor.kernelEventId 集合（命令 seq 与 kernel 事件 id 同空间）。 */
  traceKernelEventIds?: Set<number>;
  onJumpToTrace?: (seq: number) => void;
}) {
  if (nodes.length === 0) return <p className="text-xs text-muted-foreground">无命令记录</p>;
  const maxDuration = collectMaxDuration(nodes).max;
  return (
    <div data-testid="command-tree">
      {nodes.map((node) => (
        <CommandTreeNode key={node.id} node={node} depth={0} assertions={assertions} maxDuration={maxDuration} traceKernelEventIds={traceKernelEventIds} onJumpToTrace={onJumpToTrace} />
      ))}
    </div>
  );
}
