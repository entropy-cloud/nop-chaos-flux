import React, { useEffect, useState } from 'react';
import { Badge, Button, Spinner } from '@nop-chaos/ui';
import { diffAdjacentCheckpoints, toTraceCheckpoints, type CheckpointTransition } from '../trace.js';

/**
 * WT6 scope diff console surface (batch form): pulls a failed spec's
 * `<base>.session.json` trace payload through the existing run-artifacts HTTP
 * endpoint and renders the adjacent-checkpoint path diff (same
 * `CheckpointTransition` shape as the WT3 viewer TracePanel — console-side
 * light rendering, no viewer component extraction).
 */

/** Mirror of `sanitizeSpecBase` in artifacts.ts (Node side — not importable into the client bundle). */
function sanitizeSpecBase(specName: string): string {
  return (specName.replace(/\.flux-spec\.ts$/, '') || 'spec').replace(/[^A-Za-z0-9._-]+/g, '-');
}

function sessionArtifactName(spec: string): string {
  return `${sanitizeSpecBase(spec)}.session.json`;
}

interface ScopeDiffState {
  state: 'loading' | 'missing' | 'ok';
  transitions?: CheckpointTransition[];
  message?: string;
}

/** Rejects on fetch/parse failure — the caller owns the error channel. */
async function fetchScopeDiff(runId: string, spec: string): Promise<ScopeDiffState> {
  const url = `/__flux_test__/api/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(sessionArtifactName(spec))}`;
  const res = await fetch(url);
  if (res.status === 404) {
    return { state: 'missing', message: 'session.json 缺失（仅失败/超时 spec 采集 trace 负载，或内核未附着）' };
  }
  if (!res.ok) {
    throw new Error(`session.json 读取失败：HTTP ${res.status}`);
  }
  const payload = (await res.json()) as { session?: { checkpoints?: unknown } };
  const checkpoints = toTraceCheckpoints(payload.session?.checkpoints);
  if (checkpoints.length === 0) {
    return { state: 'missing', message: 'session.json 无 checkpoint（步进未达 5 步锚密度或未采集）' };
  }
  return { state: 'ok', transitions: diffAdjacentCheckpoints(checkpoints) };
}

export function ScopeDiffPanel({ runId, spec }: { runId: string; spec: string }): React.ReactElement {
  const [diff, setDiff] = useState<ScopeDiffState>({ state: 'loading' });
  const [panelError, setPanelError] = useState<string | null>(null);

  const load = async (): Promise<void> => {
    setDiff({ state: 'loading' });
    setPanelError(null);
    try {
      setDiff(await fetchScopeDiff(runId, spec));
    } catch (err) {
      setPanelError(`session.json 解析失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // setState happens in an async continuation (after await) — external-system
  // synchronization per the React effect rules, not a sync cascading render.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const outcome = await fetchScopeDiff(runId, spec);
        if (!cancelled) setDiff(outcome);
      } catch (err) {
        if (!cancelled) setPanelError(`session.json 解析失败：${err instanceof Error ? err.message : String(err)}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [runId, spec]);

  return (
    <div data-testid="scope-diff-panel" className="mt-1.5 rounded border border-border p-1.5">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold">相邻 checkpoint scope diff</span>
        <Button size="sm" variant="ghost" data-testid="scope-diff-reload" onClick={() => void load()}>重载</Button>
      </div>
      {diff.state === 'loading' ? <div className="mt-1 flex items-center gap-1.5 text-[11px] opacity-60"><Spinner className="size-3" aria-label="读取中" /> 读取中…</div> : null}
      {diff.state === 'missing' ? <div className="mt-1 text-[11px] opacity-60" data-testid="scope-diff-missing">{diff.message}</div> : null}
      {panelError ? <div className="mt-1 text-[11px]" data-testid="scope-diff-error">{panelError}</div> : null}
      {diff.state === 'ok' ? (
        <div className="mt-1 flex flex-col gap-1" data-testid="scope-diff-transitions">
          {(diff.transitions ?? []).length === 0 ? (
            <div className="text-[11px] opacity-60">相邻 checkpoint 间无写路径变化</div>
          ) : (
            (diff.transitions ?? []).map((transition) => (
              <div key={`${transition.fromStep}-${transition.toStep}`} data-testid="scope-diff-transition" className="text-[11px]">
                <span className="font-mono opacity-80">step {transition.fromStep} → {transition.toStep}</span>
                {transition.changes.length === 0 ? (
                  <span className="ml-1 opacity-60">无变化</span>
                ) : (
                  <span className="ml-1 flex flex-wrap gap-1">
                    {transition.changes.map((change) => (
                      <Badge key={change.path} variant={change.kind === 'removed' ? 'destructive' : 'secondary'} className="font-mono">
                        {change.path}:{change.kind}
                      </Badge>
                    ))}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
