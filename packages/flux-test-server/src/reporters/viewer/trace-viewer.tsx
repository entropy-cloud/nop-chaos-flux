import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, ScrollArea } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { alignFramesToAnchors, diffAdjacentCheckpoints, nearestAnchorSeq, type CheckpointTransition } from '../../trace.js';
import type { WhySemanticView } from '../../semantic.js';
import type {
  ViewerExecutionProvenance,
  ViewerSpec,
  ViewerTest,
  ViewerTrace,
  ViewerTraceAnchor,
  ViewerTraceCheckpoint,
  ViewerTraceInput,
} from './types.js';
import { EmptyState } from './empty-state.js';

/** Shared why-evidence list (WT3 dedup with SemanticCard — single clone owner). */
export function WhyEvidenceList({ evidence, testid, className }: { evidence: WhySemanticView['evidence']; testid: string; className?: string }) {
  return (
    <ul className={cn('space-y-0.5', className)} data-testid={testid}>
      {evidence.map((entry) => (
        <li key={`${entry.type}-${entry.target}-${entry.label}`} className="font-mono text-muted-foreground">
          [{entry.type}] {entry.target} — {entry.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * WT3 trace viewer panel (new module — app.tsx gains wiring only): kernel
 * event anchor timeline + step scrubbing, frame lane (screencast + failure
 * boundary), adjacent-checkpoint scope diff, why sidebar, divergence
 * highlighting, and the capability-boundary disclosure block.
 */

interface WhyLink {
  cid: string | number;
  why: WhySemanticView;
}

function collectNodes(nodes: ViewerTest['commands'], into: Map<number, string>): void {
  for (const node of nodes ?? []) {
    if (node.nodeId !== undefined) into.set(node.id, node.nodeId);
    collectNodes(node.children, into);
  }
}

/** WT3 锚→why 关联 Decision: assertion `semantic.why` + `commandSeq` → WT1
 * command node `nodeId` → anchor `nodeId` match. Anchors carry no cid; when no
 * assertion bridges the nodeId the panel degrades honestly. */
export function buildNodeIdWhyIndex(tests: ViewerTest[]): Map<string, WhyLink> {
  const nodeIdsBySeq = new Map<number, string>();
  for (const test of tests) collectNodes(test.commands, nodeIdsBySeq);
  const index = new Map<string, WhyLink>();
  for (const test of tests) {
    for (const assertion of test.assertions ?? []) {
      const semantic = assertion.semantic;
      if (assertion.commandSeq === undefined || !semantic?.why || semantic.cid === undefined) continue;
      const nodeId = nodeIdsBySeq.get(assertion.commandSeq);
      if (nodeId !== undefined) index.set(nodeId, { cid: semantic.cid, why: semantic.why });
    }
  }
  return index;
}

/** Divergence step → input seq time → nearest anchor (honest empty set when
 * no inputs recorded — no fabricated highlight). */
export function computeDivergentAnchorSeqs(
  divergences: ReadonlyArray<{ step: number }>,
  inputs: ReadonlyArray<ViewerTraceInput>,
  anchors: ReadonlyArray<ViewerTraceAnchor>,
): Set<number> {
  const seqs = new Set<number>();
  const bySeq = new Map(inputs.map((input) => [input.seq, input.at]));
  for (const divergence of divergences) {
    const at = bySeq.get(divergence.step);
    if (at === undefined) continue;
    const seq = nearestAnchorSeq(anchors, at);
    if (seq !== null) seqs.add(seq);
  }
  return seqs;
}

/** WT11 scope diff 读数升级：相邻 checkpoint 的 revisions（路径→修订号）数值
 * 前后对照。revisions 缺席（老 session/内核未记录）→ 如实空数组。 */
export function revisionChanges(
  checkpoints: ReadonlyArray<ViewerTraceCheckpoint>,
  fromStep: number,
  toStep: number,
): Array<{ path: string; from: number; to: number }> {
  const prev = checkpoints.find((checkpoint) => checkpoint.step === fromStep)?.revisions;
  const next = checkpoints.find((checkpoint) => checkpoint.step === toStep)?.revisions;
  if (!prev || !next) return [];
  const changes: Array<{ path: string; from: number; to: number }> = [];
  for (const path of Object.keys(next)) {
    const before = prev[path];
    const after = next[path]!;
    if (before !== undefined && before !== after) changes.push({ path, from: before, to: after });
    else if (before === undefined) changes.push({ path, from: 0, to: after });
  }
  return changes;
}

interface TraceTreeNode {
  anchor: ViewerTraceAnchor;
  children: TraceTreeNode[];
}

function buildAnchorTree(anchors: ReadonlyArray<ViewerTraceAnchor>): TraceTreeNode[] {
  const nodes = new Map<number, TraceTreeNode>(anchors.map((anchor) => [anchor.seq, { anchor, children: [] }]));
  const roots: TraceTreeNode[] = [];
  for (const anchor of anchors) {
    const parent = anchor.parentEventId !== undefined ? [...nodes.values()].find((node) => node.anchor.kernelEventId === anchor.parentEventId) : undefined;
    if (parent) parent.children.push(nodes.get(anchor.seq)!);
    else roots.push(nodes.get(anchor.seq)!);
  }
  return roots;
}

function AnchorRow({
  node,
  activeSeq,
  divergent,
  onSelect,
}: {
  node: TraceTreeNode;
  activeSeq: number;
  divergent: Set<number>;
  onSelect: (seq: number) => void;
}) {
  const anchor = node.anchor;
  const isActive = anchor.seq === activeSeq;
  const isDivergent = divergent.has(anchor.seq);
  return (
    <div>
      <div
        data-testid="trace-anchor"
        data-seq={anchor.seq}
        data-divergent={isDivergent ? 'true' : undefined}
        role="button"
        tabIndex={0}
        className={cn(
          'flex items-center gap-1.5 flex-wrap rounded px-1 py-0.5 cursor-pointer text-xs',
          isActive ? 'bg-primary/10 font-medium' : 'hover:bg-muted/50',
          isDivergent ? 'border border-destructive bg-destructive/5 text-destructive' : '',
        )}
        onClick={() => onSelect(anchor.seq)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') onSelect(anchor.seq);
        }}
      >
        <span className="font-mono">#{anchor.seq}</span>
        <span className="font-mono flux-anchor-kind" data-kind={anchor.kind}>{anchor.kind}</span>
        <span className="truncate max-w-80">{anchor.summary}</span>
        {anchor.nodeId !== undefined ? <Badge variant="outline">node {anchor.nodeId}</Badge> : null}
        {isDivergent ? <Badge variant="destructive" data-testid="trace-anchor-divergent">分歧</Badge> : null}
      </div>
      {node.children.length > 0 ? (
        <div className="pl-4 border-l ml-3">
          {node.children.map((child) => (
            <AnchorRow key={child.anchor.seq} node={child} activeSeq={activeSeq} divergent={divergent} onSelect={onSelect} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const DISCLOSURE_PIXEL = '像素级任意检视已放弃：trace 帧为 screencast 抽稀关键帧（每 4 帧取 1），失败边界仅单帧补帧';
const DISCLOSURE_COFRAME = '稀疏帧共帧：一帧可能覆盖多个内核事件，共帧时呈现覆盖事件数与区间，不虚构逐事件帧';
const DISCLOSURE_SEMANTIC = '语义补偿：帧缺失或锚无 cid 关联时以如实空态与降级文案呈现，不虚构数据';
const DISCLOSURE_SCOPE_DIFF = 'scope diff 密度：checkpoint 为每 5 个自动化步捕获（仅自动化分发驱动），无 checkpoint 步如实空态';

export function TracePanel({ spec, focusKernelEventId }: { spec: ViewerSpec; focusKernelEventId?: number | null }) {
  const trace: ViewerTrace | undefined = spec.trace;
  const [cursor, setCursor] = useState(0);
  const [lastFocus, setLastFocus] = useState<number | null | undefined>(undefined);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  // WT11 kernelEventId 联动（命令树 → trace 时刻锚点）：锚 seq 由 kernelEventId
  // 反查，定位后滚动入视；反查不中（锚被截断/事件无锚）时如实维持现状。
  // cursor follows the focus prop via render-phase adjustment (props→state 派生，
  // 不走 effect setState 级联)；scrollIntoView 是外部系统同步，留在 effect。
  const anchors = useMemo(() => spec.trace?.anchors ?? [], [spec.trace]);
  if (focusKernelEventId !== undefined && focusKernelEventId !== null && focusKernelEventId !== lastFocus) {
    setLastFocus(focusKernelEventId);
    const index = anchors.findIndex((anchor) => anchor.kernelEventId === focusKernelEventId);
    if (index >= 0) setCursor(index);
  }
  useEffect(() => {
    if (focusKernelEventId === undefined || focusKernelEventId === null) return;
    const index = anchors.findIndex((anchor) => anchor.kernelEventId === focusKernelEventId);
    if (index < 0) return;
    const el = timelineRef.current?.querySelector(`[data-testid="trace-anchor"][data-seq="${anchors[index]!.seq}"]`);
    el?.scrollIntoView({ block: 'center' });
  }, [focusKernelEventId, anchors]);
  const whyIndex = buildNodeIdWhyIndex(spec.tests);
  const divergent = trace ? computeDivergentAnchorSeqs(spec.replay?.divergences ?? [], trace.inputs, trace.anchors) : new Set<number>();
  if (!trace) {
    return (
      <div data-testid="trace-panel">
        <EmptyState note="本 spec 无 trace 数据（仅失败/超时 spec 采集）" reason="trace 录制仅对失败/超时 spec 开启；成功 spec 不占用采集预算。" />
      </div>
    );
  }
  const alignment = alignFramesToAnchors(trace.frames, anchors, trace.origin);
  const transitions: CheckpointTransition[] = diffAdjacentCheckpoints(trace.checkpoints);
  if (anchors.length === 0) {
    return (
      <div className="space-y-2" data-testid="trace-panel">
        <EmptyState
          testid="trace-empty"
          note={trace.absentNote ?? '本 spec 无内核事件锚（录制窗口内无内核活动）'}
          reason="内核事件锚由 SessionEvent 流锚定；录制窗口内无内核活动时如实空态。"
        />
        <DisclosureBlock />
      </div>
    );
  }
  const activeIndex = Math.min(cursor, anchors.length - 1);
  const active = anchors[activeIndex]!;
  const tree = buildAnchorTree(anchors);
  const activeAlignment = alignment.anchors.find((entry) => entry.seq === active.seq);
  const activeFrame = activeAlignment?.frameIndex !== null && activeAlignment?.frameIndex !== undefined ? trace.frames[activeAlignment.frameIndex] : undefined;
  const activeFrameMeta = activeAlignment?.frameIndex !== null && activeAlignment?.frameIndex !== undefined ? alignment.frames[activeAlignment.frameIndex] : undefined;
  const activeFrameAligned = activeFrameMeta && activeAlignment ? alignment.anchors.filter((entry) => entry.frameIndex === activeFrameMeta.index) : [];
  const step = (delta: number) => setCursor(Math.max(0, Math.min(anchors.length - 1, activeIndex + delta)));
  const why = active.nodeId !== undefined ? whyIndex.get(active.nodeId) : undefined;
  return (
    <div
      className="space-y-3 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      data-testid="trace-panel"
      role="group"
      aria-label="内核事件时间轴（←/→ 步进）"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          step(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <Badge variant="outline">锚 {anchors.length}</Badge>
        <Badge variant="outline">帧 {trace.frames.length}</Badge>
        <Badge variant="outline">checkpoint {trace.checkpoints.length}</Badge>
        {trace.truncated ? <Badge variant="outline" data-testid="trace-truncated">会话已截断（落盘上限）</Badge> : null}
        {trace.inlineTruncated ? <Badge variant="outline" data-testid="trace-inline-truncated">内联已截断（轻数据上限）</Badge> : null}
        {trace.framesTruncated ? <Badge variant="outline" data-testid="trace-frames-truncated">帧文件已截断（解码上限 200，其余留在 video.json）</Badge> : null}
        {trace.videoTruncated ? <Badge variant="outline">screencast 已截断（600 帧 / 32MB）</Badge> : null}
        {trace.absentNote ? <span className="text-muted-foreground" data-testid="trace-absent-note">{trace.absentNote}</span> : null}
      </div>
      <DisclosureBlock />
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => step(-1)} data-testid="trace-step-back">← 前一步</Button>
        <Button size="sm" variant="outline" onClick={() => step(1)} data-testid="trace-step-forward">后一步 →</Button>
        <span className="text-xs text-muted-foreground">
          {activeIndex + 1} / {anchors.length}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="mb-1 text-sm font-medium">内核事件时间轴</p>
          <ScrollArea className="max-h-72 rounded border p-1" data-testid="trace-timeline">
            <div ref={timelineRef} className="pr-3">
              {tree.map((node) => (
                <AnchorRow key={node.anchor.seq} node={node} activeSeq={active.seq} divergent={divergent} onSelect={(seq) => setCursor(anchors.findIndex((anchor) => anchor.seq === seq))} />
              ))}
            </div>
          </ScrollArea>
        </div>
        <div className="space-y-3">
          <div className="rounded border p-2 space-y-1 text-xs" data-testid="trace-detail">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="secondary">#{active.seq}</Badge>
              <Badge variant="outline">{active.kind}</Badge>
              {active.actionType !== undefined ? <Badge variant="outline">{active.actionType}</Badge> : null}
              {active.rendererType !== undefined ? <Badge variant="outline">{active.rendererType}</Badge> : null}
            </div>
            <p className="font-mono break-all">{active.summary}</p>
            <p className="text-muted-foreground">
              t=+{active.at}ms · kernelEventId {active.kernelEventId}
              {active.path !== undefined ? ` · path ${active.path}` : ''}
            </p>
          </div>
          <div className="rounded border p-2 space-y-1 text-xs" data-testid="trace-frame-lane">
            <p className="text-sm font-medium">帧泳道</p>
            {activeFrame ? (
              <div className="space-y-1">
                {activeFrame.kind === 'failure-boundary' ? <Badge variant="destructive" data-testid="trace-frame-boundary">失败边界补帧</Badge> : null}
                <img src={`artifacts/${activeFrame.file}`} alt={`trace frame ${activeFrame.file}`} className="max-w-full rounded border" data-testid="trace-frame-img" />
                <p className="text-muted-foreground">
                  artifacts/{activeFrame.file}
                  {activeFrameAligned.length > 1 ? (
                    <span data-testid="trace-frame-coverage"> · 此帧覆盖 {activeFrameAligned.length} 个事件（共帧区间 [+{activeFrameMeta!.fromRel}ms, {Number.isFinite(activeFrameMeta!.toRel) ? `+${activeFrameMeta!.toRel}ms` : '末尾'})）</span>
                  ) : null}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground" data-testid="trace-frame-absent">该事件区间无帧（screencast 抽稀/通道未开启）</p>
            )}
          </div>
          <div className="rounded border p-2 space-y-1 text-xs" data-testid="trace-scope-diff">
            <p className="text-sm font-medium">步进间 scope diff（相邻 checkpoint）</p>
            {transitions.length === 0 ? (
              <p className="text-muted-foreground" data-testid="trace-scope-diff-empty">无 checkpoint 记录（每 5 个自动化步捕获，仅自动化分发驱动）——scope diff 空态如实</p>
            ) : (
              transitions.map((transition) => (
                <div key={`${transition.fromStep}-${transition.toStep}`} className="rounded bg-muted/30 p-1.5" data-testid="trace-scope-diff-transition">
                  <p className="font-mono text-muted-foreground">
                    checkpoint step {transition.fromStep} → {transition.toStep}
                  </p>
                  {transition.changes.length === 0 ? (
                    <p className="text-muted-foreground">无路径变化</p>
                  ) : (
                    <ul>
                      {transition.changes.map((change) => (
                        <li key={`${change.path}-${change.kind}`} className="font-mono">
                          {change.path} <Badge variant={change.kind === 'removed' ? 'destructive' : change.kind === 'added' ? 'default' : 'secondary'}>{change.kind}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(() => {
                    const revisions = revisionChanges(trace.checkpoints, transition.fromStep, transition.toStep);
                    if (revisions.length === 0) return null;
                    return (
                      <p className="mt-0.5 font-mono text-muted-foreground" data-testid="trace-scope-diff-revisions">
                        revisions: {revisions.map((change) => `${change.path} ${change.from}→${change.to}`).join(' · ')}
                      </p>
                    );
                  })()}
                </div>
              ))
            )}
          </div>
          <div className="rounded border p-2 space-y-1 text-xs" data-testid="trace-why">
            <p className="text-sm font-medium">why 侧栏</p>
            {why ? (
              <div data-testid="trace-why-card">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary">{why.why!.verdict}</Badge>
                  <Badge variant="outline">confidence: {why.why!.confidence}</Badge>
                  <span className="text-muted-foreground font-mono">cid: {String(why.cid)}</span>
                </div>
                {why.why!.evidence.length > 0 ? <WhyEvidenceList evidence={why.why!.evidence} testid="trace-why-evidence" className="mt-1" /> : null}
              </div>
            ) : (
              <p className="text-muted-foreground" data-testid="trace-why-absent">{active.nodeId === undefined ? '该锚无 nodeId，无法关联 cid，why 不可用' : '该锚无 cid 关联，why 不可用'}</p>
            )}
          </div>
          {trace.provenance ? <ExecutionProvenancePanel provenance={trace.provenance} /> : null}
        </div>
      </div>
    </div>
  );
}

function ExecutionProvenancePanel({ provenance }: { provenance: ViewerExecutionProvenance }) {
  return (
    <div className="rounded border p-2 space-y-2 text-xs" data-testid="execution-provenance-panel">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-sm font-medium">Execution Provenance</p>
        <Badge variant="secondary">{provenance.status}</Badge>
        {provenance.evictedExecutions > 0 || provenance.evictedCommits > 0 ? (
          <Badge variant="outline">
            evicted: {provenance.evictedExecutions} executions / {provenance.evictedCommits} commits
          </Badge>
        ) : null}
      </div>
      {provenance.executions.length > 0 ? (
        <ul className="space-y-1">
          {provenance.executions.map((exec) => (
            <li
              key={`${exec.executionId}-${exec.scope}-${exec.attempt}-${exec.status}-${exec.lateResult ? 'late' : 'settled'}`}
              className="rounded bg-muted/30 p-1.5 font-mono space-y-0.5"
            >
              <div>
                {exec.executionId} · {exec.actionType} · {exec.scope} · {exec.status}
                {exec.reason ? ` (${exec.reason})` : ''} · attempt {exec.attempt}
                {exec.transportAttempts !== undefined ? ` · transport ${exec.transportAttempts}` : ''}
                {exec.lateResult ? ' · lateResult' : ''}
              </div>
              {exec.source ? (
                <div className="text-muted-foreground">
                  call: {exec.source.assetId ?? 'unknown'}
                  {exec.source.schemaRevision
                    ? `@${exec.source.schemaRevision}`
                    : exec.source.missingRevisionReason
                      ? ` (${exec.source.missingRevisionReason})`
                      : ''}
                  {exec.source.authorPointer ? ` ${exec.source.authorPointer}` : ''}
                </div>
              ) : null}
              {exec.definitionSite ? (
                <div className="text-muted-foreground">
                  def: {exec.definitionSite.assetId ?? 'unknown'}
                  {exec.definitionSite.schemaRevision
                    ? `@${exec.definitionSite.schemaRevision}`
                    : exec.definitionSite.missingRevisionReason
                      ? ` (${exec.definitionSite.missingRevisionReason})`
                      : ''}
                  {exec.definitionSite.authorPointer ? ` ${exec.definitionSite.authorPointer}` : ''}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {provenance.commits.length > 0 ? (
        <ul className="space-y-1">
          {provenance.commits.map((commit) => (
            <li key={commit.commitId} className="rounded bg-muted/20 p-1.5 font-mono">
              {commit.commitId} · {commit.ownerKind}:{commit.ownerId} · {commit.origin} · {commit.attribution}
              {commit.executionId ? ` → ${commit.executionId}/${commit.attempt ?? 0}` : ''}
              {commit.paths.length > 0 ? ` [${commit.paths.join(', ')}]` : ''}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function DisclosureBlock() {
  return (
    <div className="rounded border bg-muted/20 p-2 text-xs text-muted-foreground space-y-0.5" data-testid="trace-disclosure">
      <p data-testid="trace-disclosure-pixel">{DISCLOSURE_PIXEL}</p>
      <p data-testid="trace-disclosure-coframe">{DISCLOSURE_COFRAME}</p>
      <p data-testid="trace-disclosure-semantic">{DISCLOSURE_SEMANTIC}</p>
      <p data-testid="trace-disclosure-scope-diff">{DISCLOSURE_SCOPE_DIFF}</p>
    </div>
  );
}
