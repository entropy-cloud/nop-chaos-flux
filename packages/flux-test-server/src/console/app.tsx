import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Badge, Button, ScrollArea } from '@nop-chaos/ui';
import { DiagnosticsPage } from './history.js';
import { RunErrorDetail } from './run-result.js';
import { parseRunHash } from '../spec-replay.js';

interface SpecEntry {
  spec: string;
}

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
  logTail?: KernelLogEntry[];
}

interface KernelLogEntry {
  id: number;
  seq: number;
  kind: string;
  summary: string;
}

export function ConsoleApp(): React.ReactElement {
  const [specs, setSpecs] = useState<SpecEntry[]>([]);
  const [runningSpec, setRunningSpec] = useState<string | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);
  const [logs, setLogs] = useState<KernelLogEntry[]>([]);
  const [dropped, setDropped] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [tab, setTab] = useState<'runner' | 'diagnostics'>('runner');
  const [diagnosticRunId, setDiagnosticRunId] = useState<string | undefined>(undefined);
  const nextIdRef = useRef(1);
  const logsRef = useRef<KernelLogEntry[]>([]);
  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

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
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as { method: string; params: Record<string, unknown> };
      if (msg.method === 'console.run.started') {
        setRunningSpec(String(msg.params.spec));
        setLogs([]);
        setDropped(0);
      } else if (msg.method === 'console.run.finished') {
        setRunningSpec(null);
        const summary = msg.params.summary as { results: RunResult[] } | undefined;
        if (summary) {
          const logTail = logsRef.current.slice(-20);
          setResults((prev) => [
            ...summary.results.map((result) => ({ ...result, id: nextIdRef.current++, logTail })),
            ...prev,
          ]);
        }
      } else if (msg.method === 'console.watch.state') {
        setWatching(Boolean(msg.params.on));
      } else if (msg.method === 'console.log') {
        const payload = msg.params.payload as { entries?: Array<{ seq: number; kind: string; summary: string }>; dropped?: number } | undefined;
        if (payload?.entries) {
          setLogs((prev) => [
            ...prev,
            ...payload.entries!.map((entry) => ({ id: nextIdRef.current++, seq: entry.seq, kind: entry.kind, summary: entry.summary })),
          ].slice(-500));
        }
        if (typeof payload?.dropped === 'number') setDropped(payload.dropped);
      }
    });
    return () => ws.close();
  }, []);

  const runSpec = async (spec: string): Promise<void> => {
    setError(null);
    const res = await fetch('/__flux_test__/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ spec }),
    });
    if (res.status === 409) setError('已有运行在途（run-in-progress）');
    else if (!res.ok) setError(`run 请求失败：HTTP ${res.status}`);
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
    <div style={{ display: 'flex', width: '100%', color: '#e7e9ea' }}>
      <aside style={{ width: 300, borderRight: '1px solid #2a2d31', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={{ fontSize: 16, margin: 0 }}>Flux Test Console</h1>
        <div style={{ fontSize: 12, opacity: 0.7 }}>Launchpad · {specs.length} specs</div>
        <ScrollArea style={{ maxHeight: '70vh' }}>
          {specs.length === 0 ? (
            <div style={{ fontSize: 12, opacity: 0.6 }}>空态：当前目录无 spec</div>
          ) : (
            specs.map(({ spec }) => (
              <div key={spec} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 4px', borderBottom: '1px solid #1d2023' }}>
                <span style={{ fontSize: 12 }}>{spec}</span>
                <Button size="sm" disabled={runningSpec !== null} onClick={() => void runSpec(spec)}>
                  {runningSpec === spec ? 'Running' : 'Run'}
                </Button>
              </div>
            ))
          )}
        </ScrollArea>
      </aside>
      <main style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error ? <Badge variant="destructive">{error}</Badge> : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {runningSpec ? <Badge>Runner · {runningSpec} in progress</Badge> : <Badge variant="secondary">Runner · idle</Badge>}
          <Button size="sm" variant={watching ? 'default' : 'outline'} onClick={() => void toggleWatch()}>
            {watching ? 'Watch: on' : 'Watch: off'}
          </Button>
          <span style={{ flex: 1 }} />
          <Button size="sm" variant={tab === 'runner' ? 'default' : 'outline'} onClick={() => setTab('runner')}>Runner</Button>
          <Button size="sm" variant={tab === 'diagnostics' ? 'default' : 'outline'} onClick={() => setTab('diagnostics')}>诊断</Button>
        </div>
        {tab === 'diagnostics' ? <DiagnosticsPage initialRunId={diagnosticRunId} /> : null}
        <section style={{ minHeight: 120, display: tab === 'runner' ? undefined : 'none' }}>
          <h2 style={{ fontSize: 13, margin: '0 0 6px' }}>Results</h2>
          {results.length === 0 ? (
            <div style={{ fontSize: 12, opacity: 0.6 }}>尚无结果</div>
          ) : (
            results.map((result) => (
              <div key={result.id} style={{ fontSize: 12, padding: '4px 0' }}>
                <Button
                  variant="ghost"
                  size="sm"
                  style={{ padding: 0, justifyContent: 'flex-start' }}
                  onClick={() => setExpandedId((prev) => (prev === result.id ? null : result.id))}
                >
                  <Badge variant={result.status === 'passed' ? 'secondary' : 'destructive'}>{result.status}</Badge>{' '}
                  {result.spec} ({result.durationMs}ms){result.error ? ' — ⚠' : ''}
                </Button>
                {expandedId === result.id ? (
                  <div style={{ margin: '4px 0 4px 12px', padding: 8, border: '1px solid #2a2d31', borderRadius: 4 }}>
                    <RunErrorDetail error={result.error} />
                    {result.assertions ? (
                      <div style={{ marginTop: 4, opacity: 0.8 }}>
                        断言：{result.assertions.passed} pass / {result.assertions.failed} fail
                        {result.tests?.length ? ` · ${result.tests.length} 用例` : ''}
                      </div>
                    ) : null}
                    <div style={{ marginTop: 6, opacity: 0.7 }}>
                      Command Log 尾部（≤20 条）:
                      {result.logTail && result.logTail.length > 0 ? result.logTail.map((entry) => (
                        <div key={entry.id} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>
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
        <section style={{ flex: 1, display: tab === 'runner' ? undefined : 'none' }}>
          <h2 style={{ fontSize: 13, margin: '0 0 6px' }}>
            Command Log {dropped > 0 ? <span style={{ opacity: 0.6 }}>({dropped} dropped)</span> : null}
          </h2>
          <ScrollArea style={{ maxHeight: '45vh' }}>
            {logs.map((entry) => (
              <div key={entry.id} style={{ fontSize: 11, fontFamily: 'ui-monospace, monospace', padding: '2px 0', opacity: 0.85 }}>
                [{entry.kind}] {entry.summary}
              </div>
            ))}
            {logs.length === 0 ? <div style={{ fontSize: 12, opacity: 0.6 }}>运行 spec 后此处显示内核 Command Log 流</div> : null}
          </ScrollArea>
        </section>
      </main>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<ConsoleApp />);
}
