import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Badge, Button, ScrollArea, Spinner } from '@nop-chaos/ui';
import { DiagnosticsPage } from './history.js';
import { RunErrorDetail } from './run-result.js';
import { AlertTriangleIcon, EyeIcon, MoonIcon, PlayIcon, SunIcon } from '../reporters/viewer/icons.js';
import { parseRunHash } from '../spec-replay.js';
import { attachAssertion, createStepTree, insertEntries, StepTreeView, type StepTree } from './step-tree.js';
import { ProbePanel } from './probe-panel.js';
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
  const [runningSpec, setRunningSpec] = useState<string | null>(null);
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

  useEffect(() => {
    void fetch('/__flux_test__/api/specs')
      .then((res) => res.json() as Promise<{ specs: string[] }>)
      .then((data) => setSpecs(data.specs.map((spec) => ({ spec }))));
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
          setResults((prev) => [
            ...summary.results.map((result) => ({ ...result, id: nextIdRef.current++, logTail })),
            ...prev,
          ]);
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
    <div className="flex w-full bg-background text-foreground">
      <aside className="flex w-[300px] flex-col gap-3 border-r border-border p-4">
        <h1 className="m-0 text-base font-semibold">Flux Test Console</h1>
        <div className="text-xs text-muted-foreground">Launchpad · {specs.length} specs</div>
        <ScrollArea className="max-h-[70vh]">
          {specs.length === 0 ? (
            <div className="text-xs text-muted-foreground" data-testid="console-specs-empty">空态：当前目录无 spec</div>
          ) : (
            specs.map(({ spec }) => (
              <div key={spec} className="flex items-center justify-between border-b border-border px-1 py-1.5">
                <span className="text-xs">{spec}</span>
                <Button size="sm" disabled={runningSpec !== null} onClick={() => void runSpec(spec)}>
                  {runningSpec === spec ? <><Spinner className="size-3" aria-label="运行中" /> Running</> : <><PlayIcon className="flux-icon" /> Run</>}
                </Button>
              </div>
            ))
          )}
        </ScrollArea>
      </aside>
      <main className="flex flex-1 flex-col gap-3 p-4">
        {error ? (
          <div
            role="alert"
            data-testid="console-error"
            className="flex items-start justify-between gap-2 whitespace-pre-wrap break-words rounded border border-destructive/40 bg-destructive/5 px-2 py-1.5 text-xs text-destructive"
          >
            <span>{error}</span>
            <Button size="sm" variant="ghost" className="shrink-0 p-0" aria-label="关闭错误提示" onClick={() => setError(null)}>×</Button>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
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
        <section className={tab === 'runner' ? 'min-h-[120px]' : 'hidden'}>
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
                    <RunErrorDetail error={result.error} />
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
        <section className={tab === 'runner' ? 'flex-1' : 'hidden flex-1'}>
          <h2 className="mb-1.5 mt-0 text-[13px] font-semibold">
            命令日志 {dropped > 0 ? <span className="opacity-60">（丢弃 {dropped} 条）</span> : null}
          </h2>
          <div className="pb-1 text-xs text-muted-foreground">
            live 步骤树呈现内核语义步（nodeId / actionType / durationMs / path，可得即显）；现场追问由下方语义探针即时应答。
          </div>
          {tree.roots.length === 0 ? (
            <div className="rounded border border-dashed border-border px-2 py-3 text-xs text-muted-foreground" data-testid="console-commandlog-empty">运行 spec 后此处显示内核 Command Log 步骤树流</div>
          ) : (
            <ScrollArea className="max-h-[35vh]">
              <StepTreeView tree={tree} />
            </ScrollArea>
          )}
          <div className="mt-2 border-t border-border pt-2">
            <ProbePanel send={sendCommand} />
          </div>
        </section>
      </main>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<ConsoleApp />);
}
