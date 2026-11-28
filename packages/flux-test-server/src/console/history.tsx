import React, { useEffect, useRef, useState } from 'react';
import { Badge, Button, ScrollArea, Separator } from '@nop-chaos/ui';
import { FlakeTrendPanel, type FlakeApiResponse } from './flake-panel.js';

interface RunHistoryEntryView {
  runId: string;
  startedAt: string;
  durationMs: number;
  baseUrl: string;
  passed: number;
  failed: number;
  total: number;
  mode?: 'spec' | 'dir' | 'full';
  branch?: string;
}

interface VisualArtifactView {
  kind: string;
  baseHash?: string;
  actualHash?: string;
  diffRatio?: number;
  baseImageRef?: string;
  actualImageRef?: string;
  message: string;
}

interface RunDetailSpec {
  spec: string;
  status: string;
  durationMs: number;
  error?: { message?: string };
  diagnostics?: { sessionId?: string; replayUrl?: string };
  visual?: VisualArtifactView[];
}

interface RunDetail {
  runId: string;
  startedAt: string;
  baseUrl: string;
  passed: number;
  failed: number;
  total: number;
  exitCode: number;
  mode?: 'spec' | 'dir' | 'full';
  branch?: string;
  results: RunDetailSpec[];
}

export function DiagnosticsPage({ initialRunId }: { initialRunId?: string }): React.ReactElement {
  const [runs, setRuns] = useState<RunHistoryEntryView[]>([]);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flakeData, setFlakeData] = useState<FlakeApiResponse | null>(null);
  const [flakeError, setFlakeError] = useState<string | null>(null);
  const openedInitialRef = useRef(false);

  const loadFlakes = async (): Promise<void> => {
    try {
      const res = await fetch('/__flux_test__/api/flakes');
      if (!res.ok) {
        setFlakeError(`flake 统计读取失败：HTTP ${res.status}`);
        return;
      }
      setFlakeData((await res.json()) as FlakeApiResponse);
      setFlakeError(null);
    } catch {
      setFlakeError('flake 统计读取失败');
    }
  };

  const refresh = async (): Promise<void> => {
    try {
      const res = await fetch('/__flux_test__/api/runs');
      const data = (await res.json()) as { runs: RunHistoryEntryView[] };
      setRuns(data.runs);
      setError(null);
    } catch {
      setError('历史 run 列表读取失败');
    }
    await loadFlakes();
  };

  useEffect(() => {
    void fetch('/__flux_test__/api/runs')
      .then((res) => res.json() as Promise<{ runs: RunHistoryEntryView[] }>)
      .then((data) => setRuns(data.runs))
      .catch(() => setError('历史 run 列表读取失败'));
    void fetch('/__flux_test__/api/flakes')
      .then((res) => (res.ok ? (res.json() as Promise<FlakeApiResponse>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => setFlakeData(data))
      .catch(() => setFlakeError('flake 统计读取失败'));
  }, []);

  const openRun = async (runId: string): Promise<void> => {
    setError(null);
    try {
      const res = await fetch(`/__flux_test__/api/runs/${encodeURIComponent(runId)}`);
      if (!res.ok) {
        setError(`run 详情读取失败：HTTP ${res.status}`);
        return;
      }
      setDetail((await res.json()) as RunDetail);
    } catch {
      setError('run 详情读取失败');
    }
  };

  // TR6 hash-anchor bootstrap: `#/runs/<runId>` cold-start opens the run detail.
  useEffect(() => {
    if (openedInitialRef.current || !initialRunId) return;
    openedInitialRef.current = true;
    // deferred off the effect tick — openRun sets state, and a sync call here
    // would cascade renders during the mount pass
    const timer = setTimeout(() => void openRun(initialRunId), 0);
    return () => clearTimeout(timer);
  }, [initialRunId]);

  const failedSpecs = detail ? detail.results.filter((r) => r.status === 'failed' || r.status === 'timeout') : [];
  const visualArtifacts = failedSpecs.flatMap((spec) => (spec.visual ?? []).map((artifact) => ({ spec: spec.spec, artifact })));

  return (
    <div style={{ display: 'flex', gap: 16, minHeight: 0 }}>
      <section style={{ width: 340, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 13, margin: 0 }}>历史 Run（{runs.length}）</h2>
          <Button size="sm" variant="outline" onClick={() => void refresh()}>刷新</Button>
        </div>
        {error ? <Badge variant="destructive">{error}</Badge> : null}
        <ScrollArea style={{ maxHeight: '60vh' }}>
          {runs.length === 0 ? (
            <div style={{ fontSize: 12, opacity: 0.6 }}>空态：_tmp/flux-runs 下暂无持久化 run</div>
          ) : (
            runs.map((run) => (
              <div key={run.runId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 4px', borderBottom: '1px solid #1d2023' }}>
                <span style={{ fontSize: 11, fontFamily: 'ui-monospace, monospace', display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <span>{run.runId}</span>
                  {run.mode ? <Badge variant="outline">{run.mode}</Badge> : null}
                  {run.branch ? <Badge variant="secondary">{run.branch}</Badge> : null}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Badge variant={run.failed > 0 ? 'destructive' : 'secondary'}>{run.failed > 0 ? `${run.failed} failed` : 'passed'}</Badge>
                  <Button size="sm" variant="ghost" onClick={() => void openRun(run.runId)}>详情</Button>
                </span>
              </div>
            ))
          )}
        </ScrollArea>
      </section>
      <Separator orientation="vertical" style={{ height: '60vh' }} />
      <section style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
        <FlakeTrendPanel data={flakeData} error={flakeError} />
        <Separator />
        {detail ? (
          <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge variant={detail.failed > 0 ? 'destructive' : 'secondary'}>{detail.failed > 0 ? 'failed' : 'passed'}</Badge>
              {detail.mode ? <Badge variant="outline">{detail.mode}</Badge> : null}
              {detail.branch ? <Badge variant="secondary">{detail.branch}</Badge> : null}
              <span style={{ fontSize: 12 }}>{detail.runId} · {detail.baseUrl} · {detail.passed}/{detail.total} passed · {detail.exitCode}</span>
            </div>
            <h3 style={{ fontSize: 13, margin: 0 }}>失败 spec 明细</h3>
            {failedSpecs.length === 0 ? (
              <div style={{ fontSize: 12, opacity: 0.6 }}>该 run 无失败 spec</div>
            ) : (
              failedSpecs.map((spec) => (
                <div key={spec.spec} style={{ padding: 8, border: '1px solid #2a2d31', borderRadius: 4, fontSize: 12 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Badge variant="destructive">{spec.status}</Badge>
                    <span>{spec.spec} ({spec.durationMs}ms)</span>
                  </div>
                  <div style={{ marginTop: 4, opacity: 0.85, whiteSpace: 'pre-wrap' }}>{spec.error?.message ?? '（无错误详情）'}</div>
                  <div style={{ marginTop: 4, opacity: 0.7 }}>
                    DevSession 诊断包：{spec.diagnostics?.sessionId
                      ? <span>sessionId <code style={{ fontFamily: 'ui-monospace, monospace' }}>{spec.diagnostics.sessionId}</code>{spec.diagnostics.replayUrl ? <> · <a href={spec.diagnostics.replayUrl} style={{ color: '#6cb2ff' }}>回放入口</a></> : ' · 回放入口预留（Deferred：M5 replayer URL scheme 定稿后接入）'}</span>
                      : <span>未采集到 sessionId（kernel 未附着或页面提前关闭）</span>}
                  </div>
                </div>
              ))
            )}
            <h3 style={{ fontSize: 13, margin: 0 }}>视觉 diff 画廊（{visualArtifacts.length}）</h3>
            {visualArtifacts.length === 0 ? (
              <div style={{ fontSize: 12, opacity: 0.6 }}>空态：该失败 run 无 visual 断言产物</div>
            ) : (
              visualArtifacts.map(({ spec, artifact }) => (
                <div key={`${spec}-${artifact.kind}-${artifact.actualHash ?? artifact.baseHash ?? artifact.diffRatio ?? 'plain'}`} style={{ padding: 8, border: '1px solid #2a2d31', borderRadius: 4, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Badge variant={artifact.kind === 'yiq-diff' ? 'destructive' : 'secondary'}>{artifact.kind}</Badge>
                    <span>{spec}</span>
                    {typeof artifact.diffRatio === 'number' ? <Badge variant="destructive">diffRatio {artifact.diffRatio}</Badge> : null}
                  </div>
                  {artifact.kind === 'screenshot-hash' ? (
                    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                      <ArtifactImage runId={detail.runId} label="base" imageRef={artifact.baseImageRef} hash={artifact.baseHash} />
                      <ArtifactImage runId={detail.runId} label="actual" imageRef={artifact.actualImageRef} hash={artifact.actualHash} />
                    </div>
                  ) : null}
                  <div style={{ opacity: 0.7, fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{artifact.message}</div>
                </div>
              ))
            )}
          </>
        ) : (
          <div style={{ fontSize: 12, opacity: 0.6 }}>左侧选择一个历史 run 查看失败明细与视觉 diff 画廊</div>
        )}
      </section>
    </div>
  );
}

function ArtifactImage({ runId, label, imageRef, hash }: { runId: string; label: string; imageRef?: string; hash?: string }): React.ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 11, opacity: 0.7 }}>{label}{hash ? ` · hash ${hash.slice(0, 12)}` : ''}</span>
      {imageRef ? (
        <img src={`/__flux_test__/api/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(imageRef)}`} alt={`${label} screenshot`} style={{ maxWidth: 260, border: '1px solid #2a2d31' }} />
      ) : (
        <div style={{ width: 200, height: 60, border: '1px dashed #2a2d31', fontSize: 11, opacity: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>图像产物预留（M3 采集面）</div>
      )}
    </div>
  );
}
