import React, { useState } from 'react';
import { Badge, Button, ScrollArea, cn } from '@nop-chaos/ui';
import { ChevronRightIcon } from './icons.js';
import { netStatusTier } from './net-status.js';
import type { ViewerNetworkEntry, ViewerSpec } from './types.js';

// WT11 extraction (pre-registered split — spec-panels crossed the 700-line hard
// door after the network-forensics faces landed): the network lane panel + the
// WT11 body/headers detail live here. `netStatusTier` is owned by the leaf
// `net-status.ts` module (single clone owner of the status-tier language).

/** WT11 network forensics detail: mime + post body (truncation disclosed) +
 * request/response headers grouped; masked sensitive headers keep their NAME and
 * carry the masked-value marker — values were redacted runner-side. Pure render
 * of the entry fields (hydration-safe). */
function NetworkEntryDetail({ entry, testidPrefix }: { entry: ViewerNetworkEntry; testidPrefix: string }) {
  const masked = new Set(entry.maskedHeaders ?? []);
  const headerGroups: Array<{ kind: 'request' | 'response'; headers: Record<string, string> | undefined; label: string }> = [
    { kind: 'request', headers: entry.requestHeaders, label: 'Request Headers' },
    { kind: 'response', headers: entry.responseHeaders, label: 'Response Headers' },
  ];
  const hasExtras = entry.postData !== undefined || entry.requestHeaders !== undefined || entry.responseHeaders !== undefined;
  return (
    <div className="space-y-1.5 px-1.5 pb-2 pt-1 text-xs text-muted-foreground" data-testid={`${testidPrefix}-detail`}>
      <div>
        mime: {entry.mime || '(absent)'}
        {entry.bodyTruncated ? (
          <Badge variant="outline" className="ml-2" data-testid={`${testidPrefix}-body-truncated`}>
            body 已截断（8KB 上限）
          </Badge>
        ) : null}
      </div>
      {!hasExtras ? <p data-testid={`${testidPrefix}-detail-absent`}>本条无 body/headers 取证（TR2 薄条目：窗口边沿迟到响应，仅四字段）</p> : null}
      {entry.postData !== undefined ? (
        <div>
          <p className="mb-0.5 font-medium">Post Body</p>
          <pre className="m-0 max-h-40 overflow-auto overscroll-contain whitespace-pre-wrap rounded bg-muted/40 p-2 font-mono" data-testid={`${testidPrefix}-post-body`}>
            {entry.postData}
          </pre>
        </div>
      ) : null}
      {headerGroups.map(({ kind, headers, label }) =>
        headers && Object.keys(headers).length > 0 ? (
          <div key={kind} data-testid={`${testidPrefix}-${kind}-headers`}>
            <p className="mb-0.5 font-medium">{label}</p>
            <ul className="m-0 space-y-0.5 p-0" style={{ listStyle: 'none' }}>
              {Object.entries(headers).map(([name, value]) => (
                <li key={name} className="flex flex-wrap items-center gap-1.5" data-testid={`${testidPrefix}-header-row`} data-masked={masked.has(name) ? 'true' : undefined}>
                  <span className="font-mono">{name}:</span>
                  <span className="min-w-0 flex-1 break-all font-mono">{value}</span>
                  {masked.has(name) ? (
                    <Badge variant="outline" className="shrink-0" data-testid={`${testidPrefix}-header-masked`}>
                      已脱敏
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </div>
  );
}

export function NetworkPanel({ spec }: { spec: ViewerSpec }) {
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
                  <Button
                    type="button"
                    variant="ghost"
                    className="flex h-auto w-full cursor-pointer flex-col items-start justify-start gap-0.5 rounded-md p-1 text-left font-normal flux-row-hover flux-panel-transition"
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
                  </Button>
                ) : (
                  <div className="mb-1.5 flex items-center gap-2 pl-[22px]">
                    {pill}
                  </div>
                )}
                {single ? (
                  <div
                    className={cn('font-mono text-xs', laneOpen ? 'mt-1' : 'mt-0.5')}
                    data-testid="network-row"
                    data-expanded={laneOpen ? 'true' : undefined}
                  >
                    {laneOpen ? <NetworkEntryDetail entry={lane.entries[0].entry} testidPrefix="network-row" /> : null}
                  </div>
                ) : (
                  <ScrollArea className="max-h-40 rounded-md" data-testid="network-lane-scroll">
                    <div className="divide-y divide-border-subtle pr-3 font-mono text-xs">
                      {lane.entries.map(({ entry, index }) => {
                        const rowKey = `${lane.key}-${index}`;
                        const open = expanded.has(rowKey);
                        const hasExtras = entry.postData !== undefined || entry.requestHeaders !== undefined || entry.responseHeaders !== undefined;
                        return (
                          <div key={rowKey} data-testid="network-row" data-expanded={open ? 'true' : undefined}>
                            <Button
                              type="button"
                              variant="ghost"
                              className="flex h-auto min-h-6 w-full cursor-pointer items-center justify-start gap-1.5 px-1.5 py-1 text-left font-mono text-xs font-normal flux-row-hover flux-panel-transition rounded-md"
                              aria-expanded={open}
                              data-testid="network-row-toggle"
                              onClick={() => toggle(rowKey)}
                            >
                              <ChevronRightIcon className={cn('flux-icon shrink-0 text-muted-foreground flux-chevron', open && 'flux-chevron-open')} />
                              <span className="min-w-0 flex-1 truncate">{entry.url}</span>
                              {entry.mime ? <span className="shrink-0 text-muted-foreground opacity-70">{entry.mime}</span> : null}
                              {hasExtras ? <Badge variant="outline" className="shrink-0 text-[10px]">取证</Badge> : null}
                            </Button>
                            {open ? <NetworkEntryDetail entry={entry} testidPrefix="network-row" /> : null}
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

