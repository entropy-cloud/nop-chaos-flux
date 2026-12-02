import React, { useEffect, useRef, useState } from 'react';
import { Badge, Button, NativeSelect, NativeSelectOption, ScrollArea, Separator } from '@nop-chaos/ui';
import { FlakeTrendPanel, type FlakeApiResponse } from './flake-panel.js';
import { ScopeDiffPanel } from './scope-diff.js';

export const DEFAULT_HISTORY_PAGE_SIZE = 20;
const HISTORY_PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;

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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_HISTORY_PAGE_SIZE);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flakeData, setFlakeData] = useState<FlakeApiResponse | null>(null);
  const [flakeError, setFlakeError] = useState<string | null>(null);
  const openedInitialRef = useRef(false);
  const historyListRef = useRef<HTMLDivElement | null>(null);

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
  const totalPages = Math.max(1, Math.ceil(runs.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleRuns = runs.slice(pageStart, pageStart + pageSize);
  const rangeStart = runs.length === 0 ? 0 : pageStart + 1;
  const rangeEnd = Math.min(pageStart + pageSize, runs.length);

  const goToPage = (nextPage: number): void => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    historyListRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')?.scrollTo?.({ top: 0 });
  };

  return (
    <div className="flex min-h-0 flex-1 gap-4" data-testid="diagnostics-layout">
      <section ref={historyListRef} className="flex min-h-0 w-[340px] shrink-0 flex-col gap-2" data-testid="history-section">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="m-0 text-[13px] font-semibold">历史运行（{runs.length}）</h2>
          <Button size="sm" variant="outline" onClick={() => void refresh()}>刷新</Button>
        </div>
        {error ? <Badge variant="destructive" className="shrink-0">{error}</Badge> : null}
        {runs.length === 0 ? (
          <div className="text-xs opacity-60">空态：_tmp/flux-runs 下暂无持久化 run</div>
        ) : (
          <ScrollArea className="min-h-0 flex-1" data-testid="history-list-scroll">
            <div className="pr-3">
              {visibleRuns.map((run) => (
                <div
                  key={run.runId}
                  data-testid="history-run-row"
                  data-selected={detail?.runId === run.runId ? 'true' : 'false'}
                  aria-current={detail?.runId === run.runId ? 'true' : undefined}
                  className={
                    detail?.runId === run.runId
                      ? 'flux-history-row-selected flex items-center justify-between gap-2 border-b border-border-subtle border-l-2 px-1 py-1.5'
                      : 'flex items-center justify-between gap-2 border-b border-border-subtle border-l-2 border-l-transparent px-1 py-1.5'
                  }
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-[11px]">
                    <span className="break-all">{run.runId}</span>
                    {run.mode ? <Badge variant="outline">{run.mode}</Badge> : null}
                    {run.branch ? <Badge variant="secondary">{run.branch}</Badge> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={run.failed > 0 ? 'destructive' : 'secondary'}>{run.failed > 0 ? `${run.failed} failed` : 'passed'}</Badge>
                    <Button size="sm" variant="ghost" onClick={() => void openRun(run.runId)}>详情</Button>
                  </span>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
        {runs.length > 0 ? (
          <div
            data-testid="history-pagination"
            className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t border-border-subtle pt-2 text-[11px] text-muted-foreground"
          >
            <div className="flex items-center gap-1.5">
              <span data-testid="history-pagination-range" className="tabular-nums">
                {rangeStart}–{rangeEnd} / {runs.length}
              </span>
              <NativeSelect
                size="sm"
                aria-label="每页显示条数"
                data-testid="history-page-size"
                value={String(pageSize)}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  goToPage(1);
                }}
                className="h-6 min-w-14 text-[11px]"
              >
                {HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
                  <NativeSelectOption key={size} value={String(size)}>
                    {size}/页
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {totalPages > 1 ? (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  data-testid="history-page-prev"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                >
                  上一页
                </Button>
                <span data-testid="history-page-indicator" className="px-1 font-mono tabular-nums">
                  {currentPage}/{totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  data-testid="history-page-next"
                  disabled={currentPage >= totalPages}
                  onClick={() => goToPage(currentPage + 1)}
                >
                  下一页
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
      <Separator orientation="vertical" className="h-full shrink-0" />
      <ScrollArea className="min-h-0 flex-1" data-testid="diagnostics-detail-scroll">
        <section className="flex flex-col gap-3 pr-3">
          {/* WT13-F: the selected run's detail is the primary content of this
           * pane and renders FIRST — clicking 详情 must visibly change the top
           * of the viewport, not append below the very tall flake statistics. */}
          {detail ? (
            <>
              <h2 className="m-0 text-[15px] font-semibold" data-testid="detail-title">Run 详情</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={detail.failed > 0 ? 'destructive' : 'secondary'}>{detail.failed > 0 ? 'failed' : 'passed'}</Badge>
                {detail.mode ? <Badge variant="outline">{detail.mode}</Badge> : null}
                {detail.branch ? <Badge variant="secondary">{detail.branch}</Badge> : null}
                <span className="font-mono text-xs">{detail.runId}</span>
              </div>
              <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4" data-testid="detail-summary">
                <div><dt className="text-muted-foreground">通过</dt><dd className="m-0 font-mono tabular-nums">{detail.passed}/{detail.total}</dd></div>
                <div><dt className="text-muted-foreground">失败</dt><dd className="m-0 font-mono tabular-nums">{detail.failed}</dd></div>
                <div><dt className="text-muted-foreground">exit</dt><dd className="m-0 font-mono tabular-nums">{detail.exitCode}</dd></div>
                <div><dt className="text-muted-foreground">baseUrl</dt><dd className="m-0 truncate font-mono" title={detail.baseUrl}>{detail.baseUrl}</dd></div>
              </dl>
              <h3 className="m-0 text-[13px] font-semibold">失败 spec 明细</h3>
              {failedSpecs.length === 0 ? (
                <div className="rounded border border-dashed border-border-subtle px-2 py-3 text-xs text-muted-foreground" data-testid="detail-no-failures">
                  该 run 全部通过（{detail.passed}/{detail.total}），无失败明细
                </div>
              ) : (
                failedSpecs.map((spec) => (
                  <div key={spec.spec} className="rounded border border-border p-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant="destructive">{spec.status}</Badge>
                      <span>{spec.spec} ({spec.durationMs}ms)</span>
                    </div>
                    <div className="mt-1 whitespace-pre-wrap opacity-85">{spec.error?.message ?? '（无错误详情）'}</div>
                    {detail ? <ScopeDiffPanel runId={detail.runId} spec={spec.spec} /> : null}
                    <div className="mt-1 opacity-70">
                      DevSession 诊断包：{spec.diagnostics?.sessionId
                        ? <span>sessionId <code className="font-mono">{spec.diagnostics.sessionId}</code>{spec.diagnostics.replayUrl ? <> · <a href={spec.diagnostics.replayUrl} className="text-ring underline">回放入口</a></> : ' · 回放入口预留（Deferred：M5 replayer URL scheme 定稿后接入）'}</span>
                        : <span>未采集到 sessionId（kernel 未附着或页面提前关闭）</span>}
                    </div>
                  </div>
                ))
              )}
              <h3 className="m-0 text-[13px] font-semibold">视觉 diff 画廊（{visualArtifacts.length}）</h3>
              {visualArtifacts.length === 0 ? (
                <div className="text-xs opacity-60">空态：该失败 run 无 visual 断言产物</div>
              ) : (
                visualArtifacts.map(({ spec, artifact }) => (
                  <div key={`${spec}-${artifact.kind}-${artifact.actualHash ?? artifact.baseHash ?? artifact.diffRatio ?? 'plain'}`} className="flex flex-col gap-1.5 rounded border border-border p-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant={artifact.kind === 'yiq-diff' ? 'destructive' : 'secondary'}>{artifact.kind}</Badge>
                      <span>{spec}</span>
                      {typeof artifact.diffRatio === 'number' ? <Badge variant="destructive">diffRatio {artifact.diffRatio}</Badge> : null}
                    </div>
                    {artifact.kind === 'screenshot-hash' ? (
                      <div className="flex items-start gap-4">
                        <ArtifactImage runId={detail.runId} label="base" imageRef={artifact.baseImageRef} hash={artifact.baseHash} />
                        <ArtifactImage runId={detail.runId} label="actual" imageRef={artifact.actualImageRef} hash={artifact.actualHash} />
                      </div>
                    ) : null}
                    <div className="font-mono text-[11px] opacity-70">{artifact.message}</div>
                  </div>
                ))
              )}
            </>
          ) : (
            <div className="text-xs opacity-60">左侧选择一个历史 run 查看失败明细与视觉 diff 画廊</div>
          )}
          <Separator />
          {/* Flake/trend statistics are reference material — they sit below the
           * selected run's detail so they never push it out of the viewport. */}
          <FlakeTrendPanel data={flakeData} error={flakeError} />
        </section>
      </ScrollArea>
    </div>
  );
}

function ArtifactImage({ runId, label, imageRef, hash }: { runId: string; label: string; imageRef?: string; hash?: string }): React.ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] opacity-70">{label}{hash ? ` · hash ${hash.slice(0, 12)}` : ''}</span>
      {imageRef ? (
        <img src={`/__flux_test__/api/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(imageRef)}`} alt={`${label} screenshot`} className="max-w-[260px] border border-border" />
      ) : (
        <div className="flex h-[60px] w-[200px] items-center justify-center border border-dashed border-border text-[11px] opacity-50">图像产物预留（M3 采集面）</div>
      )}
    </div>
  );
}
