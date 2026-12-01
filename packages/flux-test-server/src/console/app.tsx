import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Badge, Button, Input, ScrollArea, Spinner } from '@nop-chaos/ui';
import { DiagnosticsPage } from './history.js';
import { RunErrorDetail } from './run-result.js';
import { AlertTriangleIcon, EyeIcon, MoonIcon, PlayIcon, SearchIcon, SunIcon } from '../reporters/viewer/icons.js';
import { parseRunHash } from '../spec-replay.js';
import { attachAssertion, createStepTree, insertEntries, StepTreeView, type StepTree } from './step-tree.js';
import { ProbePanel } from './probe-panel.js';
import { RunTimeline } from './run-timeline.js';
import { applyRunResults, formatDuration, lastRunBadge, loadLastRuns, matchesStatusFilter, type LastRunDetail, type LastRunSummary, type RunDetailSpecLike, type SpecStatusFilter } from './last-run.js';
import { resolveSpecStack, type RunRecordTestLike } from './stack-frame.js';
import type { CommandLogEntry } from '../command-tree.js';

interface SpecEntry {
  spec: string;
}

// WT7: `[data-mode='dark']` primary (tokens.css dual-form accepts .dark);
// the shell boots dark, the toggle persists the override.
const CONSOLE_MODE_KEY = 'flux-console-mode';
type ConsoleMode = 'light' | 'dark';

interface RunResult {
  id: number;
  spec: string;
  status: string;
  durationMs: number;
  /** WS payload / persisted-record shape: `{ message, stack }` object; legacy string tolerated. */
  error?: string | { message: string; stack?: string };
  assertions?: { passed: number; failed: number };
  tests?: Array<{ title: string; status: string; assertions: Array<{ passed: boolean }> }>;
  /** Command Log tail captured at run finish (assertion detail drawer). */
  logTail?: Array<{ seq: number; kind: string; summary: string }>;
}

export function ConsoleApp(): React.ReactElement {
  const [specs, setSpecs] = useState<SpecEntry[]>([]);
  // WT13: launchpad retrieval (search / grouping / density) — 249 specs need
  // narrowing before a Run click is reachable (scope comparison L1/L2).
  const [specQuery, setSpecQuery] = useState('');
  const [specGrouped, setSpecGrouped] = useState(false);
  const [specDensity, setSpecDensity] = useState<'comfortable' | 'compact'>('comfortable');
  // WT13-F: status filter over the last-run cache (all/passed/failed/timeout).
  const [specStatus, setSpecStatus] = useState<SpecStatusFilter>('all');
  const [runningSpec, setRunningSpec] = useState<string | null>(null);
  // WT13 P3: newest verdict per spec, seeded once from run history and
  // updated in place when a run finishes in this page.
  const [lastRuns, setLastRuns] = useState<Map<string, LastRunSummary>>(() => new Map());
  // Per-run-record details (only for the failures drawn in the results list):
  // the WS summary carries the launcher-wrapped stack, the record carries the
  // failing assertion's page-captured one — the drawer prefers the latter.
  const [runDetails, setRunDetails] = useState<Map<string, Map<string, RunDetailSpecLike>>>(() => new Map());
  const [results, setResults] = useState<RunResult[]>([]);
  const [tree, setTree] = useState<StepTree>(createStepTree);
  const [dropped, setDropped] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [tab, setTab] = useState<'runner' | 'diagnostics'>('runner');
  const [diagnosticRunId, setDiagnosticRunId] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<ConsoleMode>(() => (localStorage.getItem(CONSOLE_MODE_KEY) === 'light' ? 'light' : 'dark'));

  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    if (mode === 'dark') localStorage.removeItem(CONSOLE_MODE_KEY);
    else localStorage.setItem(CONSOLE_MODE_KEY, 'light');
  }, [mode]);
  const nextIdRef = useRef(1);
  const logTailRef = useRef<Array<{ seq: number; kind: string; summary: string }>>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingCommandsRef = useRef(new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }>());
  const nextCommandIdRef = useRef(1);

  // WT13 P3: `/` focuses the launchpad search (same key contract as the report
  // viewer). Skipped while typing in another field so `/` stays a literal char.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== '/') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const search = document.querySelector('[data-testid="spec-search"]') as HTMLInputElement | null;
      if (!search) return;
      event.preventDefault();
      search.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // WT13 P3: one history read on load seeds the per-row last-run badges
  // (bounded window — see last-run.ts); failures leave rows at `—`.
  useEffect(() => {
    void fetch('/__flux_test__/api/specs')
      .then((res) => res.json() as Promise<{ specs: string[] }>)
      .then((data) => {
        const names = data.specs.map((spec) => ({ spec }));
        setSpecs(names);
        void loadLastRuns(names.map((entry) => entry.spec))
          .then((cache) => setLastRuns(cache))
          .catch(() => undefined);
      });
  }, []);

  // TR6 hash routing: `#/runs/<runId>` opens the run detail on cold start and
  // on later hashchange (the anchor carried in failure reports' replayUrl).
  useEffect(() => {
    const applyHash = (): void => {
      const runId = parseRunHash(window.location.hash);
      if (runId) {
        setTab('diagnostics');
        setDiagnosticRunId(runId);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  useEffect(() => {
    const ws = new WebSocket(`ws://${window.location.host}/gateway?targetId=__console__`);
    wsRef.current = ws;
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as { method?: string; id?: number; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } };
      if (typeof msg.id === 'number') {
        const pending = pendingCommandsRef.current.get(msg.id);
        if (!pending) return;
        pendingCommandsRef.current.delete(msg.id);
        clearTimeout(pending.timer);
        if (msg.error) pending.reject(new Error(msg.error.message));
        else pending.resolve(msg.result ?? {});
        return;
      }
      if (msg.method === 'console.run.started') {
        setRunningSpec(String(msg.params?.spec));
        setTree(createStepTree());
        setDropped(0);
        logTailRef.current = [];
      } else if (msg.method === 'console.run.finished') {
        setRunningSpec(null);
        const summary = msg.params?.summary as { results: RunResult[] } | undefined;
        if (summary) {
          const logTail = logTailRef.current.slice(-20);
          // Read before the updater: the updater must stay pure (it is
          // re-invoked under StrictMode), the badge fold is not.
          const finishedRunId = typeof msg.params?.runId === 'string' ? msg.params.runId : undefined;
          const rows = summary.results.map((result) => ({ ...result, id: nextIdRef.current++, logTail }));
          setLastRuns((prev) => applyRunResults(prev, finishedRunId, summary.results));
          setResults((prev) => [...rows, ...prev]);
          const hasFailure = rows.some((row) => row.status === 'failed' || row.status === 'timeout');
          if (finishedRunId && hasFailure) {
            void fetch(`/__flux_test__/api/runs/${encodeURIComponent(finishedRunId)}`)
              .then((res) => (res.ok ? (res.json() as Promise<LastRunDetail>) : Promise.reject(new Error(`HTTP ${res.status}`))))
              .then((detail) => {
                // one bucket per run keeps the newest record per spec from
                // shadowing an older run's still-visible failure row
                const bySpec = new Map((detail.results ?? []).map((entry) => [entry.spec, entry]));
                setRunDetails((prev) => new Map([...prev, [finishedRunId, bySpec]]));
              })
              .catch(() => undefined);
          }
        }
      } else if (msg.method === 'console.watch.state') {
        setWatching(Boolean(msg.params?.on));
      } else if (msg.method === 'console.run.failed') {
        setRunningSpec(null);
        setError(`run 启动失败：${String(msg.params?.message ?? 'unknown')}`);
      } else if (msg.method === 'console.log') {
        const payload = msg.params?.payload as { entries?: CommandLogEntry[]; dropped?: number } | undefined;
        if (payload?.entries?.length) {
          setTree((prev) => insertEntries(prev, payload.entries!));
          for (const entry of payload.entries) logTailRef.current.push({ seq: entry.seq, kind: entry.kind, summary: entry.summary });
        }
        if (typeof payload?.dropped === 'number') setDropped(payload.dropped);
      } else if (msg.method === 'console.assert') {
        const payload = msg.params?.payload as { passed?: unknown } | undefined;
        if (typeof payload?.passed === 'boolean') setTree((prev) => attachAssertion(prev, payload.passed as boolean));
      }
    });
    return () => {
      wsRef.current = null;
      ws.close();
    };
  }, []);

  const sendCommand = (method: string, params: Record<string, unknown>, timeoutMs = 10_000): Promise<Record<string, unknown>> => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('console-socket-not-open'));
    const id = nextCommandIdRef.current++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingCommandsRef.current.delete(id);
        reject(new Error(`console command ${method} timed out`));
      }, timeoutMs);
      pendingCommandsRef.current.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  // WT5 双向通道：Runner 重跑走 gateway request-frame `console.command.rerun`；
  // WS 未就绪/超时时回退既有 HTTP `/api/run`（兼容保留），HTTP 失败显式 setError。
  const runSpecViaHttp = async (spec: string): Promise<void> => {
    const res = await fetch('/__flux_test__/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ spec }),
    });
    if (res.status === 409) setError('已有运行在途（run-in-progress）');
    else if (!res.ok) setError(`run 请求失败：HTTP ${res.status}`);
  };

  // WT13 P1: run-all for the CURRENT filter view (never silently widens to the
  // whole tree — what you see in the launchpad is what runs). The runner is
  // single-flight, so the queue is driven sequentially and stops on the first
  // in-progress rejection only if it is not ours.
  const [runAllProgress, setRunAllProgress] = useState<{ done: number; total: number } | null>(null);
  const runAll = async (): Promise<void> => {
    const queue = visibleSpecs.map((entry) => entry.spec);
    if (queue.length === 0) return;
    setError(null);
    setRunAllProgress({ done: 0, total: queue.length });
    for (let i = 0; i < queue.length; i += 1) {
      await runSpec(queue[i]!);
      setRunAllProgress({ done: i + 1, total: queue.length });
    }
    setRunAllProgress(null);
  };

  // WT13 launchpad derivation: filter by query + status chip, then optionally
  // group by the spec's leading directory segment. Pure render-time derivation
  // (no effect mirror) — the list is small (hundreds) and the filter is a
  // substring test.
  const visibleSpecs = specs.filter(({ spec }) => {
    if (specQuery.trim() && !spec.toLowerCase().includes(specQuery.trim().toLowerCase())) return false;
    return matchesStatusFilter(lastRuns.get(spec), specStatus);
  });
  const specGroups = ((): Array<{ prefix: string; items: SpecEntry[] }> => {
    if (!specGrouped) return [{ prefix: '', items: visibleSpecs }];
    const byPrefix = new Map<string, SpecEntry[]>();
    for (const entry of visibleSpecs) {
      // Flattened spec trees (all files in one dir) group by the area prefix
      // before the first `-` (ai-*, scada-*, flow-designer-*, …) — directory
      // grouping when a path exists, area grouping otherwise.
      const slash = entry.spec.lastIndexOf('/');
      const base = slash > 0 ? entry.spec.slice(0, slash) : entry.spec;
      const dash = base.indexOf('-');
      const prefix = slash > 0 ? base : dash > 0 ? base.slice(0, dash) : '';
      const bucket = byPrefix.get(prefix);
      if (bucket) bucket.push(entry);
      else byPrefix.set(prefix, [entry]);
    }
    return [...byPrefix.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([prefix, items]) => ({ prefix, items }));
  })();

  const runSpec = async (spec: string): Promise<void> => {
    setError(null);
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      await runSpecViaHttp(spec);
      return;
    }
    const rerunError = await sendCommand('console.command.rerun', { spec }).then(
      () => null,
      (err: unknown) => (err instanceof Error ? err : new Error(String(err))),
    );
    if (rerunError === null) return;
    if (rerunError.message === 'run-in-progress') {
      setError('已有运行在途（run-in-progress）');
      return;
    }
    await runSpecViaHttp(spec);
  };

  const toggleWatch = async (): Promise<void> => {
    setError(null);
    const res = await fetch('/__flux_test__/api/watch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: !watching }),
    });
    if (res.ok) {
      const data = (await res.json()) as { watching: boolean };
      setWatching(data.watching);
    } else {
      setError(`watch 切换失败：HTTP ${res.status}`);
    }
  };

  return (
    <div className="flux-console-surface flex h-screen w-full overflow-hidden bg-background text-foreground">
      <aside className="flux-console-aside flex min-h-0 w-[300px] shrink-0 flex-col gap-3 border-r border-border p-4">
        <h1 className="m-0 text-base font-semibold">Flux Test Console</h1>
        <div className="text-xs text-muted-foreground" data-testid="specs-count">
          Launchpad · {visibleSpecs.length}
          {specQuery || specStatus !== 'all' ? ` / ${specs.length}` : ''} specs
        </div>
        <div className="relative">
          <Input
            value={specQuery}
            placeholder="搜索 spec（/ 聚焦）"
            aria-label="搜索 spec"
            data-testid="spec-search"
            className="w-full pl-7"
            onChange={(event) => setSpecQuery(event.target.value)}
          />
          <SearchIcon className="flux-icon pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
        </div>
        <div className="flex flex-wrap items-center gap-1" data-testid="spec-status-filter" role="group" aria-label="按上次结果状态过滤">
          {(
            [
              ['all', '全部'],
              ['passed', 'passed'],
              ['failed', 'failed'],
              ['timeout', 'timeout'],
            ] as Array<[SpecStatusFilter, string]>
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              className="flux-chip"
              data-tier={specStatus === value ? 'active' : 'inactive'}
              variant={specStatus === value ? 'default' : 'ghost'}
              data-testid={`spec-status-${value}`}
              aria-pressed={specStatus === value}
              onClick={() => setSpecStatus(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            className="flux-chip"
            data-tier={specGrouped ? 'active' : 'inactive'}
            variant={specGrouped ? 'default' : 'ghost'}
            data-testid="spec-group-toggle"
            aria-pressed={specGrouped}
            onClick={() => setSpecGrouped((prev) => !prev)}
          >
            目录分组
          </Button>
          <Button
            size="sm"
            className="flux-chip"
            data-tier={specDensity === 'compact' ? 'active' : 'inactive'}
            variant={specDensity === 'compact' ? 'default' : 'ghost'}
            data-testid="spec-density-toggle"
            aria-pressed={specDensity === 'compact'}
            onClick={() => setSpecDensity((prev) => (prev === 'compact' ? 'comfortable' : 'compact'))}
          >
            紧凑
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-testid="spec-run-all"
            disabled={runningSpec !== null || visibleSpecs.length === 0}
            onClick={() => void runAll()}
          >
            {runAllProgress ? (
              <>
                <Spinner className="size-3" aria-label="运行中" />
                {runAllProgress.done}/{runAllProgress.total}
              </>
            ) : (
              <>
                <PlayIcon className="flux-icon" />
                全部运行（{visibleSpecs.length}）
              </>
            )}
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1" data-testid="spec-list-scroll">
          {specs.length === 0 ? (
            <div className="text-xs text-muted-foreground" data-testid="console-specs-empty">空态：当前目录无 spec</div>
          ) : visibleSpecs.length === 0 ? (
            <div className="text-xs text-muted-foreground" data-testid="spec-no-match">无匹配 spec（当前搜索/状态条件下没有用例）</div>
          ) : (
            <div className="pr-3">
              {specGroups.map((group) => (
                <div key={group.prefix}>
                  {specGrouped && group.prefix ? (
                    <div className="sticky top-0 z-[1] bg-background px-1 py-1 text-[11px] font-medium text-muted-foreground" data-testid="spec-group-header">
                      {group.prefix} · {group.items.length}
                    </div>
                  ) : null}
                  {group.items.map(({ spec }) => {
                    const badge = lastRunBadge(lastRuns.get(spec));
                    return (
                      <div
                        key={spec}
                        className={specDensity === 'compact' ? 'flex items-center justify-between gap-1 border-b border-border-subtle px-1 py-0.5' : 'flex items-center justify-between gap-1 border-b border-border-subtle px-1 py-1.5'}
                        data-testid="spec-row"
                        data-density={specDensity}
                      >
                        <span className="min-w-0 truncate text-xs" title={spec}>{specLabel(spec, specGrouped)}</span>
                        <span
                          className="shrink-0"
                          data-testid="spec-last-run"
                          title={lastRuns.get(spec) ? `上次运行 ${spec}: ${badge.label}（${lastRuns.get(spec)!.runId}）` : '尚无历史运行记录'}
                        >
                          <Badge
                            variant={badge.tier === 'fail' ? 'destructive' : badge.tier === 'none' ? 'outline' : 'secondary'}
                            className={specDensity === 'compact' ? 'flux-last-run-badge px-1.5 py-0 text-[10px]' : 'flux-last-run-badge'}
                            data-status={badge.tier}
                          >
                            {badge.label}
                          </Badge>
                        </span>
                        <span
                          className="shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground"
                          data-testid="spec-duration"
                          title="上次运行时长"
                        >
                          {formatDuration(lastRuns.get(spec)?.durationMs)}
                        </span>
                        <Button size="sm" className="shrink-0" disabled={runningSpec !== null} onClick={() => void runSpec(spec)}>
                          {runningSpec === spec ? <><Spinner className="size-3" aria-label="运行中" /> Running</> : <><PlayIcon className="flux-icon" /> Run</>}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </aside>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-4">
        {error ? (
          <div
            role="alert"
            data-testid="console-error"
            className="flex shrink-0 items-start justify-between gap-2 whitespace-pre-wrap break-words rounded border border-destructive/40 bg-destructive/5 px-2 py-1.5 text-xs text-destructive"
          >
            <span>{error}</span>
            <Button size="sm" variant="ghost" className="shrink-0 p-0" aria-label="关闭错误提示" onClick={() => setError(null)}>×</Button>
          </div>
        ) : null}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {runningSpec ? <Badge data-testid="run-state"><Spinner className="size-3" aria-label="运行中" /> 运行器 · {runningSpec} 运行中</Badge> : <Badge variant="secondary" data-testid="run-state">运行器 · 空闲</Badge>}
          <Button size="sm" variant={watching ? 'default' : 'outline'} onClick={() => void toggleWatch()}>
            <EyeIcon className="flux-icon" />
            {watching ? '监视：开' : '监视：关'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-testid="console-theme-toggle"
            aria-pressed={mode === 'dark'}
            onClick={() => setMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          >
            {mode === 'dark' ? <MoonIcon className="flux-icon" /> : <SunIcon className="flux-icon" />}
            主题：{mode === 'dark' ? '暗' : '亮'}
          </Button>
          <span className="flex-1" />
          <Button size="sm" className="flux-chip" data-tier={tab === 'runner' ? 'active' : 'inactive'} variant={tab === 'runner' ? 'default' : 'ghost'} onClick={() => setTab('runner')}>运行器</Button>
          <Button size="sm" className="flux-chip" data-tier={tab === 'diagnostics' ? 'active' : 'inactive'} variant={tab === 'diagnostics' ? 'default' : 'ghost'} onClick={() => setTab('diagnostics')}>诊断</Button>
        </div>
        {tab === 'diagnostics' ? <DiagnosticsPage initialRunId={diagnosticRunId} /> : null}
        {/* WT13-F: while a run is in flight the timeline is pinned directly
            under the runner toolbar so live step progress is visible without
            scrolling; once the run finishes it falls back into the results
            section (collapsed by the timeline's own finished state). */}
        {tab === 'runner' && runningSpec ? (
          <div className="shrink-0 pr-3" data-testid="run-timeline-pinned">
            <RunTimeline tree={tree} running />
          </div>
        ) : null}
        <ScrollArea className={tab === 'runner' ? 'min-h-0 flex-1' : 'hidden'} data-testid="runner-main-scroll">
          <div className="flex flex-col gap-3 pr-3">
            {tab === 'runner' ? (
              <section className="shrink-0">
                {!runningSpec ? <RunTimeline tree={tree} running={false} /> : null}
                <h2 className="mb-1.5 mt-0 text-[13px] font-semibold">结果</h2>
              {results.length === 0 ? (
                <div className="text-xs text-muted-foreground" data-testid="console-results-empty">尚无结果</div>
              ) : (
                results.map((result) => (
                  <div key={result.id} className="py-1 text-xs">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="justify-start p-0"
                      aria-expanded={expandedId === result.id}
                      onClick={() => setExpandedId((prev) => (prev === result.id ? null : result.id))}
                    >
                      <Badge variant={result.status === 'passed' ? 'secondary' : 'destructive'}>{result.status}</Badge>{' '}
                      {result.spec} ({result.durationMs}ms){result.error ? <AlertTriangleIcon className="flux-icon text-fail" /> : ''}
                    </Button>
                    {expandedId === result.id ? (
                      <div
                        className="my-1 ml-3 rounded border border-border p-2 flux-fade-in"
                        data-testid="console-result-detail"
                        role="group"
                        aria-label="run 结果详情（Escape 返回列表）"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setExpandedId(null);
                        }}
                      >
                        <RunErrorDetail
                          error={result.error}
                          spec={result.spec}
                          stack={resolveRecordStack(runDetails, result)}
                        />
                        {result.assertions ? (
                          <div className="mt-1 opacity-80">
                            断言：{result.assertions.passed} pass / {result.assertions.failed} fail
                            {result.tests?.length ? ` · ${result.tests.length} 用例` : ''}
                          </div>
                        ) : null}
                        <div className="mt-1.5 opacity-70">
                          Command Log 尾部（≤20 条）:
                          {result.logTail && result.logTail.length > 0 ? result.logTail.map((entry) => (
                            <div key={entry.seq} className="font-mono text-[11px]">
                              [{entry.kind}] {entry.summary}
                            </div>
                          )) : <div>（无内核事件）</div>}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>
            ) : null}
            <section className="flex-1">
              <h2 className="mb-1.5 mt-0 text-[13px] font-semibold">
                命令日志 {dropped > 0 ? <span className="opacity-60">（丢弃 {dropped} 条）</span> : null}
              </h2>
              <div className="pb-1 text-xs text-muted-foreground">
                live 步骤树呈现内核语义步（nodeId / actionType / durationMs / path，可得即显）；现场追问由下方语义探针即时应答。
              </div>
              {tree.roots.length === 0 ? (
                <div className="rounded border border-dashed border-border px-2 py-3 text-xs text-muted-foreground" data-testid="console-commandlog-empty">运行 spec 后此处显示内核 Command Log 步骤树流</div>
              ) : (
                <ScrollArea className="max-h-[35vh]" data-testid="command-log-scroll">
                  <div className="pr-3">
                    <StepTreeView tree={tree} />
                  </div>
                </ScrollArea>
              )}
              <div className="mt-2 border-t border-border pt-2">
                <ProbePanel send={sendCommand} />
              </div>
            </section>
          </div>
        </ScrollArea>
      </main>
    </div>
  );
}

/** Page-captured test-author frame for a result (falls back to its own stack). */
function resolveRecordStack(details: Map<string, Map<string, RunDetailSpecLike>>, result: RunResult): string | undefined {
  for (const bucket of [...details.values()].reverse()) {
    const record = bucket.get(result.spec);
    if (record) return resolveSpecStack(record.error, record.tests as RunRecordTestLike[] | undefined)?.stack;
  }
  // WS-only fallback: the spec/result error object keeps its own stack (a
  // launcher-wrapped one today — the drawer degrades honestly on it).
  return resolveSpecStack(typeof result.error === 'object' ? result.error : undefined)?.stack;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<ConsoleApp />);
}

/** Grouped rows show the basename (the header already carries the directory). */
function specLabel(spec: string, grouped: boolean): string {
  if (!grouped) return spec;
  const slash = spec.lastIndexOf('/');
  return slash > 0 ? spec.slice(slash + 1) : spec;
}

