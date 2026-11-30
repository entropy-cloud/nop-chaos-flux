import React, { useState } from 'react';
import { Badge, Button, ScrollArea, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { ActivityIcon, AlertTriangleIcon, BoxIcon, CameraIcon, CheckIcon, ChevronRightIcon, CircleCheckIcon, CircleXIcon, CopyIcon, ExternalLinkIcon, FlaskIcon, GlobeIcon, HistoryIcon, HourglassIcon, ListIcon, TerminalIcon } from './icons.js';
import type { ViewerNetworkEntry, ViewerSemantic, ViewerSpec, ViewerStatus } from './types.js';
import { AssertionRow, CommandTree, withLocatorSpans } from './command-tree-panel.js';
import { TracePanel, WhyEvidenceList } from './trace-viewer.js';
import { DomReplayPanel } from './dom-replay.js';

// WT10 Phase 2: CommandTree/AssertionRow extracted to command-tree-panel.tsx
// (pre-registered split — spec-panels was near the 500-line door). The
// semantic card stays here as the single clone owner and is injected into
// assertion rows via `semanticSlot`.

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

/** R4 unified soft-ground network status tier: 2xx soft pass, 4xx amber
 * (timeout token), 5xx strong fail. One pill language, no solid-blue outlier. */
export function netStatusTier(status: number): 'ok' | 'client-error' | 'server-error' {
  if (status >= 500) return 'server-error';
  if (status >= 400) return 'client-error';
  return 'ok';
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
      {note === '已复制' ? <CheckIcon className="flux-icon" /> : <CopyIcon className="flux-icon" />}
      {note || label}
    </Button>
  );
}

export { AssertionRow, CommandTree };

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
  // Facts come from the failing assertion RECORD (expected/actual are captured
  // fields, scene-07 proven) — never from regexing the prose, which silently
  // missed every message that does not contain a literal `expected:` token.
  const failedAssertion = spec.tests.flatMap((test) => test.assertions ?? []).find((entry) => !entry.passed);
  const errorFacts: Array<{ label: string; value: string; tone?: string }> = [];
  if (failedAssertion?.expected !== undefined) errorFacts.push({ label: 'Expected', value: failedAssertion.expected, tone: 'text-pass' });
  if (failedAssertion?.actual !== undefined) errorFacts.push({ label: 'Received', value: failedAssertion.actual, tone: 'text-fail' });
  if (errorFacts.length === 0) errorFacts.push(...extractErrorFacts(message));
  return (
    <div className="space-y-3" data-testid="error-detail">
      <div className="flex items-center gap-2">
        <CopyButton text={`${message}${stack ? `\n${stack}` : ''}`} label="复制错误" />
        {frame ? <span className="flux-type-meta text-muted-foreground">{frame.disclaimer}</span> : null}
      </div>
      {/* Error anatomy follows the reference: the assertion line, then labelled
          Expected / Received (and Timeout when present) rows with the value set in
          mono and coloured by polarity. Previously the whole message was one 9.5px
          run, so "what was expected" vs "what arrived" had to be parsed by eye. */}
      <div className="rounded-lg border border-destructive/30 bg-destructive/5" data-testid="error-block">
        <pre className="m-0 flex items-start gap-2 whitespace-pre-wrap p-3 flux-type-code font-medium" data-testid="error-message">
          <AlertTriangleIcon className="flux-icon mt-0.5 shrink-0 text-fail" />
          {withLocatorSpans(message).map((part) =>
            part.locator ? (
              <span key={`loc-${part.text}`} className="text-fail font-semibold" data-testid="error-message-locator">
                {part.text}
              </span>
            ) : (
              <React.Fragment key={part.text}>{part.text}</React.Fragment>
            ),
          )}
        </pre>
        {errorFacts.length > 0 ? (
          <dl className="m-0 space-y-1 border-t border-destructive/20 px-3 py-2" data-testid="error-facts">
            {errorFacts.map((fact) => (
              <div key={fact.label} className="flex gap-2 text-xs" data-testid={`error-fact-${fact.label}`}>
                <dt className="w-20 shrink-0 pt-0.5 text-xs text-muted-foreground">{fact.label}</dt>
                <dd className={cn('m-0 flex-1 whitespace-pre-wrap break-words font-mono', fact.tone)}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {stack ? <pre className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 flux-type-code" data-testid="error-stack">{stack}</pre> : null}
      {frame ? (
        <pre className="m-0 whitespace-pre rounded border border-border-subtle bg-muted/30 p-3 flux-type-code text-xs" data-testid="code-frame">
          {frame.source.split('\n').map((line, index) => {
            const lineNo = frame.startLine + index;
            const current = lineNo === frame.errorLine;
            return (
              <div key={lineNo} data-testid="code-frame-line" data-current={current ? 'true' : undefined} className={cn('flex gap-2 px-1', current ? 'bg-timeout/15' : undefined)}>
                <span className={cn('w-8 shrink-0 text-right select-none opacity-60', current ? 'font-semibold text-timeout' : 'text-muted-foreground')}>{current ? '>' : ' '} {lineNo}</span>
                <span className="flex-1">{line}</span>
              </div>
            );
          })}
        </pre>
      ) : null}
    </div>
  );
}

interface ErrorFact {
  label: string;
  value: string;
  tone?: string;
}

/** Pull Expected/Received/Timeout out of a raw assertion message so the error
 * block can present them as labelled rows instead of one run-on line. */
function extractErrorFacts(message: string): ErrorFact[] {
  const facts: ErrorFact[] = [];
  const push = (label: string, value: string | undefined, tone?: string): void => {
    const trimmed = value?.trim();
    if (trimmed) facts.push({ label, value: trimmed, tone });
  };
  const expected = /expected[:\s]+"?([^"\n]*)"?/i.exec(message)?.[1];
  const received = /received[:\s]+"?([^"\n]*)"?/i.exec(message)?.[1];
  const timeout = /timeout[:\s]+(\d+\s*ms)/i.exec(message)?.[1];
  push('Expected', expected, 'text-pass');
  push('Received', received, 'text-fail');
  push('Timeout', timeout);
  return facts;
}

function ArtifactPanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="space-y-4" data-testid="artifact-panel">
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
          <CameraIcon className="flux-icon text-muted-foreground" />
          失败截图（单帧）
        </p>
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
        <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
          <FlaskIcon className="flux-icon text-muted-foreground" />
          视频关键帧
        </p>
        <p className="text-xs text-muted-foreground">{spec.video && !spec.videoMissing ? `关键帧 JSON：artifacts/${spec.video}` : spec.videoMissing ? `关键帧文件缺失：${spec.video}` : '未记录（--video 默认关）'}</p>
      </div>
    </div>
  );
}

export function ConsolePanel({ spec }: { spec: ViewerSpec }) {
  // WT10 call-log presentation: consecutive repeated lines dim to 60% with an
  // «N ×» counter badge; error-level entries carry the failure hue. Pure
  // function of the prerendered entries (hydration-safe).
  const consoleSorted = [...spec.console].sort((a, b) => a.at - b.at);
  const rows: Array<{ entry: (typeof spec.console)[number]; repeat: number; dimmed: boolean; lastOfRun: boolean }> = [];
  for (const entry of consoleSorted) {
    const prev = rows[rows.length - 1];
    if (prev && prev.entry.text === entry.text && prev.entry.type === entry.type) {
      const runLength = prev.repeat + 1;
      for (const row of rows) {
        if (row.entry.text === entry.text && row.entry.type === entry.type) {
          row.repeat = runLength;
          row.lastOfRun = false;
        }
      }
      rows.push({ entry, repeat: runLength, dimmed: true, lastOfRun: true });
    } else {
      rows.push({ entry, repeat: 1, dimmed: false, lastOfRun: true });
    }
  }
  const [levelFilter, setLevelFilter] = useState<'all' | 'log' | 'error'>('all');
  const [expandedRepeats, setExpandedRepeats] = useState<Set<string>>(new Set());
  const firstAt = consoleSorted[0]?.at ?? 0;
  const levelCounts = consoleSorted.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.type] = (acc[entry.type] ?? 0) + 1;
    return acc;
  }, {});
  const visibleRows = rows.filter(({ entry }) => levelFilter === 'all' || entry.type === levelFilter || (levelFilter === 'log' && entry.type !== 'error'));
  const toggleRepeat = (key: string): void => {
    setExpandedRepeats((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  return (
    <div data-testid="console-panel">
      {spec.consoleTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.console.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 console 记录</p>
      ) : (
        <>
          <p className="m-0 mb-1 text-[11px] text-muted-foreground" data-testid="console-timebase">
            时间轴以用例首条 console 记录为 +0ms 基准
          </p>
          <div className="mb-2 flex items-center gap-1.5" data-testid="console-filter">
            <TerminalIcon className="flux-icon mr-0.5 text-muted-foreground" />
            {(['all', 'log', 'error'] as const).map((level) => (
              <Button
                key={level}
                size="sm"
                variant={levelFilter === level ? 'default' : 'outline'}
                className="h-6 px-2 text-xs"
                data-testid={`console-filter-${level}`}
                onClick={() => setLevelFilter(level)}
              >
                {level}
                {level !== 'all' && levelCounts[level] ? <span className="ml-1 opacity-70">{levelCounts[level]}</span> : null}
              </Button>
            ))}
          </div>
          <ScrollArea className="max-h-80 rounded-lg border">
            <div className="space-y-0.5 p-2 font-mono flux-type-code">
              {visibleRows.map(({ entry, repeat, dimmed, lastOfRun }) => {
                const expandKey = `${entry.at}-${entry.text}`;
                const expanded = expandedRepeats.has(expandKey);
                return (
                  <div
                    key={expandKey}
                    className={cn('relative flex items-start gap-2 py-0.5 pl-4', dimmed && !expanded && 'flux-call-dim', entry.type === 'error' && 'text-fail')}
                    data-testid={dimmed ? 'call-log-dim' : entry.type === 'error' ? 'call-log-error' : 'call-log-line'}
                  >
                    <span aria-hidden className={cn('absolute left-0 top-0 bottom-0 w-1 rounded', entry.type === 'error' ? 'bg-destructive/70' : 'bg-muted-foreground/40')} />
                    <span className="w-14 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground" data-testid="call-log-at">
                      +{entry.at - firstAt}ms
                    </span>
                    <span className="w-12 shrink-0 opacity-60">[{entry.type}]</span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap">{entry.text}</span>
                    {repeat > 1 && lastOfRun ? (
                      expanded ? (
                        <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px]" data-testid="call-log-repeat-expand" onClick={() => toggleRepeat(expandKey)}>
                          收起
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" className="ml-auto h-5 shrink-0 px-1.5 text-[10px]" data-testid="call-log-repeat-count" onClick={() => toggleRepeat(expandKey)}>
                          ▸ {repeat} ×
                        </Button>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </>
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
              <AssertionRow
                key={`${test.title}-${assertion.channel}-${assertion.assertion}-${assertion.passed}-${assertion.actual ?? ''}`}
                assertion={assertion}
                semanticSlot={assertion.semantic ? <SemanticCard semantic={assertion.semantic} failed={!assertion.passed} /> : null}
              />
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
          <a href={spec.replayUrl} className="inline-flex items-center gap-1 font-mono text-primary underline" data-testid="replay-link">
            {spec.replayUrl}
            <ExternalLinkIcon className="flux-icon" />
          </a>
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
  // D5 progressive disclosure: each entry is now a row with a real hover/chevron
  // affordance; expanding reveals mime type + the unwrapped full URL (previously
  // the lane was one flat <pre> with no per-entry interaction).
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
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (key: string): void =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div data-testid="network-panel">
      {spec.networkTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.network.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 network 记录</p>
      ) : (
        <div className="space-y-2">
          {lanes.map((lane) => {
            // R5 (blind A round 2): a single-entry lane is ONE clickable block —
            // the chevron leads the true first line (pill line), vertically
            // centered, aria-expanded lives on that button. Multi-entry lanes
            // keep per-entry rows (each row's first line IS its own pill-less
            // URL line, chevron leading).
            const single = lane.entries.length === 1;
            const laneKey = `${lane.key}-0`;
            const laneOpen = expanded.has(laneKey);
            const pill = (
              <>
                <Badge variant="outline">{lane.method}</Badge>
                <span className="flux-net-status font-mono" data-tier={netStatusTier(lane.status)} data-testid="network-status-pill">
                  {lane.status}
                </span>
                <span className="text-xs text-muted-foreground">{lane.entries.length} 条</span>
              </>
            );
            return (
              <div key={lane.key} className="rounded-md border p-2" data-testid="network-lane" data-lane={lane.key}>
                {single ? (
                  <button
                    type="button"
                    className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-md p-1 text-left flux-row-hover flux-panel-transition"
                    aria-expanded={laneOpen}
                    data-testid="network-row-toggle"
                    onClick={() => toggle(laneKey)}
                  >
                    <span className="flex items-center gap-2">
                      <ChevronRightIcon className={cn('flux-icon shrink-0 text-muted-foreground flux-chevron', laneOpen && 'flux-chevron-open')} />
                      {pill}
                    </span>
                    <span className="truncate pl-[22px] font-mono text-xs" data-testid="network-row-url">
                      {lane.entries[0].entry.url}
                    </span>
                  </button>
                ) : (
                  <div className="mb-1.5 flex items-center gap-2 pl-[22px]">
                    {pill}
                  </div>
                )}
                <ScrollArea className={cn('rounded-md', single ? (laneOpen ? 'mt-1' : 'mt-0.5') : 'max-h-40')}>
                  <div className="divide-y divide-border-subtle font-mono text-xs">
                    {lane.entries.map(({ entry, index }) => {
                      const rowKey = `${lane.key}-${index}`;
                      const open = expanded.has(rowKey);
                      return (
                        <div key={rowKey} data-testid="network-row" data-expanded={open ? 'true' : undefined}>
                          {!single ? (
                            <button
                              type="button"
                              className="flex min-h-6 w-full cursor-pointer items-center gap-1.5 px-1.5 py-1 text-left flux-row-hover flux-panel-transition rounded-md"
                              aria-expanded={open}
                              data-testid="network-row-toggle"
                              onClick={() => toggle(rowKey)}
                            >
                              <ChevronRightIcon className={cn('flux-icon shrink-0 text-muted-foreground flux-chevron', open && 'flux-chevron-open')} />
                              <span className="min-w-0 flex-1 truncate">{entry.url}</span>
                              {entry.mime ? <span className="shrink-0 text-muted-foreground opacity-70">{entry.mime}</span> : null}
                            </button>
                          ) : open ? (
                            <div className="px-1.5 pb-2 pt-1 text-muted-foreground" data-testid="network-row-detail">
                              mime: {entry.mime || '(absent)'}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Short ordinary-language statement of what this spec's outcome means. */
function specHeadline(spec: ViewerSpec): string {
  if (spec.status === 'failed') {
    const failed = spec.tests.flatMap((test) => test.assertions ?? []).filter((entry) => !entry.passed);
    const first = failed[0];
    if (first) return `${first.assertion} 未通过`;
    return spec.error?.message ? spec.error.message.split('\n')[0]!.slice(0, 120) : '用例失败';
  }
  if (spec.status === 'timeout') return '用例超时未完成';
  return '全部通过';
}

export function SpecDetail({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="rounded-lg border bg-card p-4 space-y-3 flux-fade-in" data-testid="spec-detail">
      {/* Reference anatomy: statement first, on its OWN line at real title size —
          an inline 15px span inside a badge row reads as badge-sized. */}
      <div className="flex items-center gap-2">
        <Badge variant={STATUS_BADGE_VARIANT[spec.status]} className="flux-status-badge" data-status={spec.status} data-testid="spec-status-badge">
          {statusLabel(spec.status)}
        </Badge>
        {spec.status === 'passed' ? (
          <CircleCheckIcon className="flux-icon text-pass" />
        ) : spec.status === 'timeout' ? (
          <HourglassIcon className="flux-icon text-timeout" />
        ) : (
          <CircleXIcon className="flux-icon text-fail" />
        )}
        <span className="flux-detail-headline block" data-testid="detail-headline">{specHeadline(spec)}</span>
      </div>
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <span className="flux-type-meta font-mono text-muted-foreground" data-testid="detail-breadcrumb">{spec.spec}</span>
        <span className="flux-type-meta text-muted-foreground">{spec.durationMs}ms</span>
        {spec.tags.map((tag) => (
          <Badge key={tag} variant="outline">{tag}</Badge>
        ))}
        {spec.assertions ? (
          <span className="flux-type-meta text-muted-foreground">断言 {spec.assertions.passed} 通过 / {spec.assertions.failed} 失败</span>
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
          {(['error', 'assertions', 'replay', 'console', 'network', 'screenshot', 'commands', 'trace', 'dom'] as const).map((tab) => {
            const TAB_ICONS: Record<(typeof tab), (typeof AlertTriangleIcon)> = { error: AlertTriangleIcon, assertions: CheckIcon, replay: HistoryIcon, console: TerminalIcon, network: GlobeIcon, screenshot: CameraIcon, commands: ListIcon, trace: ActivityIcon, dom: BoxIcon };
            const Icon = TAB_ICONS[tab];
            return (
              <TabsTrigger key={tab} value={tab} className="flux-tab-trigger">
                <Icon className="flux-icon" />
                {tab === 'error' ? '错误' : tab === 'assertions' ? '断言' : tab === 'replay' ? '回放' : tab === 'commands' ? '命令树' : tab}
              </TabsTrigger>
            );
          })}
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
              <p className={cn('flux-type-body', test.status === 'passed' ? 'text-muted-foreground' : 'font-medium')}>{test.title} ({test.durationMs}ms)</p>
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
