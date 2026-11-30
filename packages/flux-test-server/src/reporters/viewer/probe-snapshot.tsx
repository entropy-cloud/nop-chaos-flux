import React from 'react';
import { Badge } from '@nop-chaos/ui';
import { CheckIcon, CircleXIcon } from './icons.js';
import type { ViewerProbeEntry } from './types.js';

/**
 * WT11 probe snapshot read-only report surface: the WT6 console probe channel's
 * answers (reactions / why / dependencyImpact) captured runner-side at spec
 * settle and persisted as `<base>.probe.json`, inlined into the report. Pure
 * render of the snapshot entries — absent snapshot renders the honest absent
 * state (success specs / kernel-not-attached never fabricate data).
 */

interface ReactionRow {
  id: string;
  scopeId: string;
  when?: string;
  dependencies?: readonly string[];
  disposed: boolean;
  fireCount: number;
}

function reactionsOf(entry: ViewerProbeEntry): ReactionRow[] {
  const frame = entry.result as { result?: { reactions?: unknown }; reactions?: unknown } | undefined;
  const reactions = Array.isArray(frame?.result?.reactions) ? frame.result.reactions : frame?.reactions;
  if (!Array.isArray(reactions)) return [];
  return reactions.filter((row): row is ReactionRow => row !== null && typeof row === 'object');
}

export function ProbeSnapshotPanel({ spec }: { spec: { probeSnapshot?: ViewerProbeEntry[] } }): React.ReactElement {
  const snapshot = spec.probeSnapshot;
  return (
    <div data-testid="probe-snapshot-panel" className="space-y-2">
      {!snapshot ? (
        <p className="text-xs text-muted-foreground" data-testid="probe-snapshot-absent">
          本 spec 无 probe 快照（仅失败/超时 spec 在收尾窗口采集；内核未附着时如实缺席，不虚构）
        </p>
      ) : (
        <>
          <p className="text-[11px] text-muted-foreground">
            快照来自 spec 收尾窗口的只读探针（reactions 恒采；why/dependencyImpact 取失败断言的 cid/scopePath 种子，各 ≤3 条）
          </p>
          <div className="flex flex-col gap-1.5">
            {snapshot.map((entry, index) => {
              const key = `${entry.method}-${entry.params ? JSON.stringify(entry.params) : index}`;
              return (
                <div key={key} data-testid="probe-snapshot-card" data-probe-method={entry.method} className="rounded-md border border-border-subtle bg-muted/30 p-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {entry.state === 'ok' ? <CheckIcon className="flux-icon text-pass" /> : <CircleXIcon className="flux-icon text-fail" />}
                    <span className="font-mono">{entry.method}</span>
                    {entry.params ? <span className="font-mono text-muted-foreground">{JSON.stringify(entry.params)}</span> : null}
                    <Badge variant={entry.state === 'error' ? 'destructive' : 'default'}>{entry.state}</Badge>
                  </div>
                  {entry.state === 'error' ? (
                    <pre className="m-0 mt-1 whitespace-pre-wrap font-mono text-fail" data-testid="probe-snapshot-error">{entry.error}</pre>
                  ) : entry.method === 'reactions' ? (
                    <ReactionsTable rows={reactionsOf(entry)} />
                  ) : (
                    <pre className="m-0 mt-1 max-h-40 overflow-auto overscroll-contain whitespace-pre-wrap font-mono" data-testid="probe-snapshot-body">{JSON.stringify(entry.result, null, 1)}</pre>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function ReactionsTable({ rows }: { rows: ReactionRow[] }): React.ReactElement {
  if (rows.length === 0) {
    return <div className="mt-1 opacity-70" data-testid="probe-snapshot-reactions-empty">反应表为空（无已注册 reaction 或 runtime 未附着）</div>;
  }
  return (
    <table data-testid="probe-snapshot-reactions-table" className="mt-1 w-full border-collapse text-left font-mono">
      <thead>
        <tr className="opacity-70">
          <th className="border border-border px-1 py-0.5">id</th>
          <th className="border border-border px-1 py-0.5">scopeId</th>
          <th className="border border-border px-1 py-0.5">when</th>
          <th className="border border-border px-1 py-0.5">dependencies</th>
          <th className="border border-border px-1 py-0.5">fireCount</th>
          <th className="border border-border px-1 py-0.5">disposed</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-testid="probe-snapshot-reactions-row">
            <td className="border border-border px-1 py-0.5">{row.id}</td>
            <td className="border border-border px-1 py-0.5">{row.scopeId}</td>
            <td className="border border-border px-1 py-0.5">{row.when ?? ''}</td>
            <td className="border border-border px-1 py-0.5">{(row.dependencies ?? []).join(',')}</td>
            <td className="border border-border px-1 py-0.5">{row.fireCount}</td>
            <td className="border border-border px-1 py-0.5">{row.disposed ? <Badge variant="destructive">disposed</Badge> : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
