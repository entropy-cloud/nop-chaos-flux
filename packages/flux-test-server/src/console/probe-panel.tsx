import React, { useRef, useState } from 'react';
import { Badge, Button, Input, Label, NativeSelect, NativeSelectOption, ScrollArea } from '@nop-chaos/ui';
import { CheckIcon, CircleXIcon, ClockIcon, FlaskIcon } from '../reporters/viewer/icons.js';

/**
 * WT6 semantic probe panel (console side): sends `probe.*` request frames over
 * the WT5 bidirectional console channel; the runner fallback slot forwards them
 * into the active page's in-kernel automation api via CDP evaluate. Probe
 * answers render as immediate result cards — probes are interactive, they never
 * enter results.json.
 */

export type ProbeSend = (method: string, params: Record<string, unknown>) => Promise<Record<string, unknown>>;

interface ProbeCard {
  id: number;
  method: string;
  state: 'pending' | 'ok' | 'error';
  /** JSON-serialized answer payload (ok) or error message (error). */
  body: string;
}

interface ReactionRow {
  id: string;
  scopeId: string;
  when?: string;
  dependencies?: readonly string[];
  disposed: boolean;
  fireCount: number;
}

function reactionsOf(answerFrame: unknown): ReactionRow[] {
  // answer frame is the full probe envelope `{ probe, result: { reactions } }`;
  // a bare `{ reactions }` snapshot is tolerated for direct reuse.
  const frame = answerFrame as { result?: { reactions?: unknown }; reactions?: unknown } | undefined;
  const reactions = Array.isArray(frame?.result?.reactions) ? frame.result.reactions : frame?.reactions;
  if (!Array.isArray(reactions)) return [];
  return reactions.filter((entry): entry is ReactionRow => entry !== null && typeof entry === 'object');
}

export function ProbePanel({ send }: { send: ProbeSend }): React.ReactElement {
  const [cid, setCid] = useState('1');
  const [expression, setExpression] = useState('');
  const [field, setField] = useState<'visible' | 'disabled'>('visible');
  const [impactPath, setImpactPath] = useState('');
  const [cards, setCards] = useState<ProbeCard[]>([]);
  const nextIdRef = useRef(1);

  const dispatch = (method: string, params: Record<string, unknown>): void => {
    const id = nextIdRef.current++;
    setCards((prev) => [{ id, method, state: 'pending', body: '' }, ...prev]);
    send(method, params).then(
      (result) => setCards((prev) => prev.map((card) => (card.id === id ? { ...card, state: 'ok', body: JSON.stringify(result, null, 1) } : card))),
      (err: unknown) => setCards((prev) => prev.map((card) => (card.id === id ? { ...card, state: 'error', body: err instanceof Error ? err.message : String(err) } : card))),
    );
  };

  const numericCid = Number(cid);

  return (
    <div data-testid="probe-panel" className="flex flex-col gap-2">
      <h3 className="m-0 text-[13px] font-semibold">语义探针（现场追问运行中页面）</h3>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Label className="flex items-center gap-1 text-xs">cid <Input data-testid="probe-cid" value={cid} onChange={(event) => setCid(event.target.value)} className="h-7 w-16 px-1 py-0.5" /></Label>
        <Label className="flex items-center gap-1 text-xs">expression <Input data-testid="probe-expression" value={expression} onChange={(event) => setExpression(event.target.value)} placeholder="如 user.name" className="h-7 w-52 px-1 py-0.5" /></Label>
        <Label className="flex items-center gap-1 text-xs">meta field
          <NativeSelect data-testid="probe-field" value={field} onChange={(event) => setField(event.target.value === 'disabled' ? 'disabled' : 'visible')} className="h-7 text-xs">
            <NativeSelectOption value="visible">visible</NativeSelectOption>
            <NativeSelectOption value="disabled">disabled</NativeSelectOption>
          </NativeSelect>
        </Label>
        <Label className="flex items-center gap-1 text-xs">impact path <Input data-testid="probe-impact-path" value={impactPath} onChange={(event) => setImpactPath(event.target.value)} placeholder="如 user.name" className="h-7 w-52 px-1 py-0.5" /></Label>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" data-testid="probe-why" onClick={() => dispatch('probe.why', { cid: numericCid })}>
            <FlaskIcon className="flux-icon" />
            why
          </Button>
          <Button size="sm" variant="outline" data-testid="probe-expect" onClick={() => dispatch('probe.expect', { cid: numericCid, kind: 'why', expected: 'visible' })}>expect why=visible</Button>
          <Button size="sm" variant="outline" disabled={!expression} data-testid="probe-explain-value" onClick={() => dispatch('probe.explainValue', { cid: numericCid, expression })}>explainValue</Button>
          <Button size="sm" variant="outline" data-testid="probe-explain-meta" onClick={() => dispatch('probe.explainMeta', { cid: numericCid, field })}>explainMeta</Button>
          <Button size="sm" variant="outline" data-testid="probe-reactions" onClick={() => dispatch('probe.reactions', {})}>reactions</Button>
          <Button size="sm" variant="outline" disabled={!impactPath} data-testid="probe-impact" onClick={() => dispatch('probe.dependencyImpact', { path: impactPath })}>dependencyImpact</Button>
        </div>
      </div>
      {cards.length === 0 ? (
        <div className="text-xs text-muted-foreground">发探针后此处即时渲染应答卡；探针为交互面，不进 results.json。无内核页（__NOP_DEBUGGER_API__ 缺席）将如实回错误。</div>
      ) : (
        <ScrollArea className="max-h-[30vh]" data-testid="probe-cards-scroll">
          <div className="flex flex-col gap-1.5 pr-3">
            {cards.map((card) => (
              <div key={card.id} data-testid="probe-card" data-probe-method={card.method} className="rounded-md border border-border-subtle bg-muted/30 p-2 text-xs">
                <div className="flex items-center gap-1.5">
                  {card.state === 'ok' ? (
                    <CheckIcon className="flux-icon text-pass" data-testid="probe-state-icon" />
                  ) : card.state === 'error' ? (
                    <CircleXIcon className="flux-icon text-fail" data-testid="probe-state-icon" />
                  ) : (
                    <ClockIcon className="flux-icon text-muted-foreground animate-pulse" data-testid="probe-state-icon" />
                  )}
                  <span className="font-mono">{card.method}</span>
                  <Badge variant={card.state === 'error' ? 'destructive' : card.state === 'pending' ? 'secondary' : 'default'}>{card.state}</Badge>
                </div>
                {card.method === 'probe.reactions' && card.state === 'ok' ? (
                  <ReactionsTable payload={card.body} />
                ) : (
                  <pre className="flux-type-code m-0 mt-1 whitespace-pre-wrap">{card.body}</pre>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function ReactionsTable({ payload }: { payload: string }): React.ReactElement {
  // payload is always the JSON.stringify output of the probe answer frame, so
  // JSON.parse cannot throw here; reactionsOf degrades a malformed snapshot to
  // an empty table (honest empty-state below).
  const rows = reactionsOf(JSON.parse(payload));
  if (rows.length === 0) {
    return <div className="mt-1 opacity-70">反应表为空（无已注册 reaction 或 runtime 未附着）</div>;
  }
  return (
    <table data-testid="probe-reactions-table" className="mt-1 w-full border-collapse text-left font-mono">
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
          <tr key={row.id} data-testid="probe-reactions-row">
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
