import React, { useState } from 'react';
import { Badge, Button, Collapsible, CollapsibleContent, CollapsibleTrigger, ScrollArea, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import type { ViewerAssertion, ViewerCommand, ViewerNetworkEntry, ViewerSemantic, ViewerSpec, ViewerStatus } from './types.js';
import { TracePanel, WhyEvidenceList } from './trace-viewer.js';
import { DomReplayPanel } from './dom-replay.js';

export const STATUS_BADGE_VARIANT: Record<ViewerStatus, 'default' | 'destructive' | 'secondary' | 'outline'> = {
  passed: 'default',
  failed: 'destructive',
  timeout: 'destructive',
  'expected-failure': 'secondary',
};

export function statusBadgeVariant(status: number): 'default' | 'destructive' | 'secondary' | 'outline' {
  if (status >= 200 && status < 400) return 'default';
  if (status >= 400) return 'destructive';
  return 'secondary';
}

export function statusLabel(status: ViewerStatus): string {
  return status === 'expected-failure' ? 'expected-failure' : status;
}

export async function copyText(text: string): Promise<'clipboard' | 'execCommand' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    }
  } catch {
    // file:// or permission-denied — fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok ? 'execCommand' : 'failed';
  } catch {
    return 'failed';
  }
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [note, setNote] = useState('');
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        void copyText(text).then((channel) => {
          if (channel === 'failed') setNote('复制失败');
          else {
            setNote('已复制');
          }
          setTimeout(() => setNote(''), 1500);
        });
      }}
    >
      {note || label}
    </Button>
  );
}

function CommandTreeNode({ node, depth, assertions }: { node: ViewerCommand; depth: number; assertions: ViewerAssertion[] }) {
  const [open, setOpen] = useState(depth < 2);
  const [detailOpen, setDetailOpen] = useState(false);
  const bound = assertions.filter((assertion) => assertion.commandSeq === node.id);
  const failedBound = bound.filter((assertion) => !assertion.passed);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="pl-3">
      <div className="flex items-center gap-1.5 flex-wrap" data-testid="command-node" data-node-id={node.id} data-status={node.status ?? 'neutral'}>
        <CollapsibleTrigger className="text-left text-xs font-mono hover:underline">
          {node.children.length > 0 ? (open ? '▾' : '▸') : '·'} {node.kind}: {node.summary}
          {node.durationMs !== undefined ? ` (${node.durationMs}ms)` : ''}
        </CollapsibleTrigger>
        {node.status === 'fail' ? <Badge variant="destructive" data-testid="command-status">fail</Badge> : null}
        {node.status === 'pass' ? <Badge variant="secondary" data-testid="command-status">pass</Badge> : null}
        {node.actionType !== undefined ? <Badge variant="outline">{node.actionType}</Badge> : null}
        {node.nodeId !== undefined ? <Badge variant="outline">node {node.nodeId}</Badge> : null}
        {node.path !== undefined ? <span className="text-xs text-muted-foreground font-mono">{node.path}</span> : null}
        {bound.length > 0 ? (
          <>
            <Badge variant={failedBound.length > 0 ? 'destructive' : 'secondary'} data-testid="command-assertion-count">断言 {bound.length}</Badge>
            <Button size="sm" variant="ghost" className="h-5 px-1 text-xs" onClick={() => setDetailOpen(!detailOpen)} data-testid="command-detail-toggle">
              {detailOpen ? '收起' : '详情'}
            </Button>
          </>
        ) : null}
      </div>
      <CollapsibleContent>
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
          <CommandTreeNode key={child.id} node={child} depth={depth + 1} assertions={assertions} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function CommandTree({ nodes, assertions = [] }: { nodes: ViewerCommand[]; assertions?: ViewerAssertion[] }) {
  if (nodes.length === 0) return <p className="text-xs text-muted-foreground">无命令记录</p>;
  return (
    <div data-testid="command-tree">
      {nodes.map((node) => (
        <CommandTreeNode key={node.id} node={node} depth={0} assertions={assertions} />
      ))}
    </div>
  );
}

function ErrorDetail({ spec }: { spec: ViewerSpec }) {
  const message = spec.error?.message ?? spec.tests.find((t) => t.error)?.error?.message ?? '(无错误信息)';
  const rawStack = spec.error?.stack ?? spec.tests.find((t) => t.error?.stack)?.error?.stack;
  // WT4 duplicate-render fix: the error-message pre is the single owner; stack
  // heads repeat the message head as `<messageHead>` / `Error: …` / `FluxTestError: …`
  // (the runner error message may itself embed the first at-frame, so compare head lines).
  const messageHead = message.split('\n')[0];
  const head = rawStack?.split('\n')[0] ?? '';
  const stack =
    rawStack && messageHead !== '(无错误信息)' && (head === messageHead || head.endsWith(`: ${messageHead}`))
      ? rawStack.slice(rawStack.indexOf('\n') + 1)
      : rawStack;
  const frame = spec.codeFrame;
  return (
    <div className="space-y-3" data-testid="error-detail">
      <div className="flex items-center gap-2">
        <CopyButton text={`${message}${stack ? `\n${stack}` : ''}`} label="复制错误" />
        {frame ? <span className="text-xs text-muted-foreground">{frame.disclaimer}</span> : null}
      </div>
      <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs font-mono" data-testid="error-message">{message}</pre>
      {stack ? <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs font-mono" data-testid="error-stack">{stack}</pre> : null}
      {frame ? (
        <pre className="whitespace-pre rounded bg-muted p-3 text-xs font-mono" data-testid="code-frame">
          {frame.source}
        </pre>
      ) : null}
    </div>
  );
}

function ArtifactPanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="space-y-4" data-testid="artifact-panel">
      <div>
        <p className="mb-2 text-sm font-medium">失败截图（单帧）</p>
        {spec.screenshot && !spec.screenshotMissing ? (
          <div>
            <img src={`artifacts/${spec.screenshot}`} alt={`failure screenshot of ${spec.spec}`} className="max-w-full rounded border" data-testid="screenshot-img" />
            <p className="mt-1 text-xs text-muted-foreground">TR2 采集为单帧失败截图；before/after 双帧对比位为占位说明，双帧采集回补随 TR2 Deferred 触发。</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{spec.screenshotMissing ? `截图文件缺失：${spec.screenshot}` : '本 spec 无失败截图'}</p>
        )}
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">视频关键帧</p>
        <p className="text-xs text-muted-foreground">{spec.video && !spec.videoMissing ? `关键帧 JSON：artifacts/${spec.video}` : spec.videoMissing ? `关键帧文件缺失：${spec.video}` : '未记录（--video 默认关）'}</p>
      </div>
    </div>
  );
}

function ConsolePanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div data-testid="console-panel">
      {spec.consoleTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.console.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 console 记录</p>
      ) : (
        <ScrollArea className="max-h-72 rounded border">
          <pre className="p-2 text-xs font-mono whitespace-pre-wrap">{spec.console.map((entry) => `[${entry.type}] ${entry.text}`).join('\n')}</pre>
        </ScrollArea>
      )}
    </div>
  );
}

function SemanticCard({ semantic, failed }: { semantic: ViewerSemantic; failed: boolean }) {
  const why = semantic.why;
  return (
    <div
      className={cn('mt-1 rounded border p-2 space-y-2 text-xs flux-panel-transition', failed ? 'border-destructive bg-destructive/5' : 'bg-muted/30')}
      data-testid="semantic-card"
    >
      {semantic.cid !== undefined ? <div className="text-muted-foreground">cid: <span className="font-mono">{String(semantic.cid)}</span></div> : null}
      {semantic.scopePath !== undefined ? <div className="text-muted-foreground">scopePath: <span className="font-mono">{semantic.scopePath}</span></div> : null}
      {semantic.schemaFrame ? (
        <div className="space-y-1" data-testid="schema-frame">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline">schema 帧</Badge>
            {semantic.schemaFrame.rendererType !== undefined ? <Badge variant="outline">renderer: {semantic.schemaFrame.rendererType}</Badge> : null}
            {semantic.schemaFrame.regionPath !== undefined ? <span className="font-mono text-muted-foreground">{semantic.schemaFrame.regionPath}</span> : null}
            {semantic.schemaFrame.truncated ? <Badge variant="outline" data-testid="schema-frame-truncated">已截断</Badge> : null}
          </div>
          {semantic.schemaFrame.bindings && semantic.schemaFrame.bindings.length > 0 ? (
            <ul className="space-y-0.5" data-testid="schema-frame-bindings">
              {semantic.schemaFrame.bindings.map((binding) => (
                <li key={binding} className="font-mono text-muted-foreground">{binding}</li>
              ))}
            </ul>
          ) : null}
          <pre className="whitespace-pre-wrap rounded bg-muted p-2 text-xs font-mono overflow-x-auto max-h-64" data-testid="schema-frame-source">{semantic.schemaFrame.schemaFragment}</pre>
        </div>
      ) : null}
      {semantic.cid !== undefined && !semantic.schemaFrame ? (
        <div className="text-muted-foreground" data-testid="schema-frame-absent">schema 帧缺席（未挂载/内核降级）</div>
      ) : null}
      {why ? (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={failed ? 'destructive' : 'secondary'} data-testid="semantic-verdict">{why.verdict}</Badge>
            <Badge variant="outline">confidence: {why.confidence}</Badge>
            {why.screenshotTag ? <Badge variant="outline">{why.screenshotTag}</Badge> : null}
            {why.truncated ? <Badge variant="outline">列表已截断（≤20）</Badge> : null}
            {failed ? <span className="font-medium text-destructive">为什么失败</span> : null}
          </div>
          {why.parts.length > 0 ? (
            <Table data-testid="semantic-parts">
              <TableHeader>
                <TableRow>
                  <TableHead>part</TableHead>
                  <TableHead>verdict</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {why.parts.map((part) => (
                  <TableRow key={part.category}>
                    <TableCell className="font-mono">{part.category}</TableCell>
                    <TableCell>{part.verdict}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
          {why.evidence.length > 0 ? <WhyEvidenceList evidence={why.evidence} testid="semantic-evidence" /> : null}
        </>
      ) : null}
    </div>
  );
}

export function AssertionRow({ assertion }: { assertion: ViewerAssertion }) {
  return (
    <div className={cn('rounded border p-2 flux-panel-transition', assertion.passed ? '' : 'border-destructive')} data-testid="assertion-row" data-passed={String(assertion.passed)}>
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <Badge variant={assertion.passed ? 'secondary' : 'destructive'}>{assertion.passed ? 'pass' : 'fail'}</Badge>
        <Badge variant="outline">{assertion.channel}</Badge>
        {assertion.commandSeq === undefined ? <Badge variant="outline" data-testid="spec-level-assertion">spec 级</Badge> : null}
        {!assertion.semantic ? <Badge variant="outline" data-testid="non-render-tree-assertion">非渲染树断言</Badge> : null}
        <span className="font-mono">{assertion.assertion}</span>
        {assertion.durationMs !== undefined ? <span className="text-muted-foreground">{assertion.durationMs}ms</span> : null}
        {assertion.expected !== undefined ? <span className="text-muted-foreground">expected: <span className="font-mono">{assertion.expected}</span></span> : null}
        {assertion.actual !== undefined ? <span className="text-muted-foreground">actual: <span className="font-mono">{assertion.actual}</span></span> : null}
        {assertion.message ? <span className="text-muted-foreground">{assertion.message}</span> : null}
      </div>
      {assertion.semantic ? <SemanticCard semantic={assertion.semantic} failed={!assertion.passed} /> : null}
    </div>
  );
}

function AssertionsPanel({ spec }: { spec: ViewerSpec }) {
  const total = spec.tests.reduce((acc, test) => acc + (test.assertions?.length ?? 0), 0);
  return (
    <div className="space-y-3" data-testid="assertions-panel">
      {total === 0 ? (
        <p className="text-xs text-muted-foreground">本 spec 无断言记录</p>
      ) : (
        spec.tests.map((test) => (
          <div key={test.title} className="space-y-1">
            <p className={cn('text-sm', test.status === 'passed' ? 'text-muted-foreground' : 'font-medium')}>{test.title} ({test.durationMs}ms)</p>
            {(test.assertions ?? []).map((assertion) => (
              <AssertionRow key={`${test.title}-${assertion.channel}-${assertion.assertion}-${assertion.passed}-${assertion.actual ?? ''}`} assertion={assertion} />
            ))}
          </div>
        ))
      )}
    </div>
  );
}

function ReplayPanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="space-y-3" data-testid="replay-panel">
      {spec.replayUrl ? (
        <div className="flex items-center gap-2 text-xs">
          <Badge variant="outline">回放入口</Badge>
          <a href={spec.replayUrl} className="font-mono text-primary underline" data-testid="replay-link">{spec.replayUrl}</a>
        </div>
      ) : spec.replayNote ? (
        <p className="text-xs text-muted-foreground" data-testid="replay-note">{spec.replayNote}</p>
      ) : null}
      {spec.replay ? (
        <>
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <Badge variant={spec.replay.steps > 0 ? 'secondary' : 'outline'}>steps: {spec.replay.steps}</Badge>
            {spec.replay.bundle ? (
              <span className="text-muted-foreground">bundle：keyframes {spec.replay.bundle.keyframes} · cdpFrames {spec.replay.bundle.cdpFrames} · degraded {spec.replay.bundle.degraded}</span>
            ) : null}
            {spec.replay.truncated ? <Badge variant="outline">已截断（steps ≤50 / divergences ≤20）</Badge> : null}
            {spec.replay.error ? <span className="text-destructive">{spec.replay.error}</span> : null}
          </div>
          {spec.replay.divergences.length > 0 ? (
            <Table data-testid="replay-divergences">
              <TableHeader>
                <TableRow>
                  <TableHead>步</TableHead>
                  <TableHead>路径</TableHead>
                  <TableHead>期望</TableHead>
                  <TableHead>实际</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {spec.replay.divergences.map((divergence) => (
                  <TableRow key={`${divergence.step}-${divergence.path}-${divergence.expected ?? ''}-${divergence.actual ?? ''}`} className="bg-destructive/5">
                    <TableCell className="font-mono text-xs">{divergence.step}</TableCell>
                    <TableCell className="font-mono text-xs">{divergence.path}</TableCell>
                    <TableCell className="font-mono text-xs">{divergence.expected ?? '-'}</TableCell>
                    <TableCell className="font-mono text-xs">{divergence.actual ?? '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-xs text-muted-foreground">回放未产生分歧点（薄/空会话如实呈报）</p>
          )}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">本 spec 无回放证据（仅失败/超时 spec 采集）</p>
      )}
    </div>
  );
}

function NetworkPanel({ spec }: { spec: ViewerSpec }) {
  // TR6 lane upgrade: group by method + status, lanes ordered by first-seen
  // (stable) index; consumes the TR2 responseReceived data unchanged.
  const lanes: Array<{ key: string; method: string; status: number; entries: Array<{ entry: ViewerNetworkEntry; index: number }> }> = [];
  const laneByKey = new Map<string, { key: string; method: string; status: number; entries: Array<{ entry: ViewerNetworkEntry; index: number }> }>();
  spec.network.forEach((entry, index) => {
    const key = `${entry.method} ${entry.status}`;
    let lane = laneByKey.get(key);
    if (!lane) {
      lane = { key, method: entry.method, status: entry.status, entries: [] };
      laneByKey.set(key, lane);
      lanes.push(lane);
    }
    lane.entries.push({ entry, index });
  });
  return (
    <div data-testid="network-panel">
      {spec.networkTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.network.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 network 记录</p>
      ) : (
        <div className="space-y-2">
          {lanes.map((lane) => (
            <div key={lane.key} className="rounded border p-2" data-testid="network-lane" data-lane={lane.key}>
              <div className="mb-1 flex items-center gap-2">
                <Badge variant="outline">{lane.method}</Badge>
                <Badge variant={statusBadgeVariant(lane.status)}>{lane.status}</Badge>
                <span className="text-xs text-muted-foreground">{lane.entries.length} 条</span>
              </div>
              <ScrollArea className="max-h-40 rounded">
                <pre className="p-2 text-xs font-mono whitespace-pre-wrap">{lane.entries.map(({ entry }) => `${entry.method} ${entry.status} ${entry.url}`).join('\n')}</pre>
              </ScrollArea>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SpecDetail({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="rounded-lg border p-4 space-y-4 flux-fade-in" data-testid="spec-detail">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge variant={STATUS_BADGE_VARIANT[spec.status]}>{statusLabel(spec.status)}</Badge>
        <span className="font-mono text-sm">{spec.spec}</span>
        <span className="text-xs text-muted-foreground">{spec.durationMs}ms</span>
        {spec.tags.map((tag) => (
          <Badge key={tag} variant="outline">{tag}</Badge>
        ))}
        {spec.assertions ? (
          <span className="text-xs text-muted-foreground">断言 {spec.assertions.passed} 通过 / {spec.assertions.failed} 失败</span>
        ) : null}
        {spec.kernelAttach && (!spec.kernelAttach.attached || !spec.kernelAttach.gatewayConnected) ? (
          <Badge variant="outline" className="border-destructive text-destructive" data-testid="kernel-degraded">
            内核未附着（degraded：attached {String(spec.kernelAttach.attached)} / gateway {String(spec.kernelAttach.gatewayConnected)}）— 命令树缺失或为空系未附着，非无操作
          </Badge>
        ) : null}
        {spec.kernelAttach && spec.kernelAttach.dropped > 0 ? (
          <Badge variant="outline" data-testid="dropped-badge">dropped {spec.kernelAttach.dropped}（内核事件限流丢弃，如实呈报）</Badge>
        ) : null}
      </div>
      <Tabs defaultValue="error">
        <TabsList>
          <TabsTrigger value="error">错误</TabsTrigger>
          <TabsTrigger value="assertions">断言</TabsTrigger>
          <TabsTrigger value="replay">回放</TabsTrigger>
          <TabsTrigger value="console">Console</TabsTrigger>
          <TabsTrigger value="network">Network</TabsTrigger>
          <TabsTrigger value="screenshot">截图</TabsTrigger>
          <TabsTrigger value="commands">命令树</TabsTrigger>
          <TabsTrigger value="trace">Trace</TabsTrigger>
          <TabsTrigger value="dom">DOM</TabsTrigger>
        </TabsList>
        <TabsContent value="error"><ErrorDetail spec={spec} /></TabsContent>
        <TabsContent value="assertions"><AssertionsPanel spec={spec} /></TabsContent>
        <TabsContent value="replay"><ReplayPanel spec={spec} /></TabsContent>
        <TabsContent value="console"><ConsolePanel spec={spec} /></TabsContent>
        <TabsContent value="network"><NetworkPanel spec={spec} /></TabsContent>
        <TabsContent value="screenshot"><ArtifactPanel spec={spec} /></TabsContent>
        <TabsContent value="commands">
          {spec.tests.map((test) => (
            <div key={test.title} className="mb-3">
              <p className={cn('text-sm', test.status === 'passed' ? 'text-muted-foreground' : 'font-medium')}>{test.title} ({test.durationMs}ms)</p>
              <CommandTree nodes={test.commands ?? []} assertions={test.assertions ?? []} />
            </div>
          ))}
        </TabsContent>
        <TabsContent value="trace"><TracePanel spec={spec} /></TabsContent>
        <TabsContent value="dom"><DomReplayPanel spec={spec} /></TabsContent>
      </Tabs>
    </div>
  );
}
