import { useState } from 'react';
import { cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { formatClock } from './format.js';
import type { MergedRequest } from './event-groups.js';
import { aggregateParallelRequests } from './event-groups.js';
import { DisclosureTrigger } from './disclosure-trigger.js';
import { JsonViewer } from './json-viewer.js';

export function NetworkTab(props: {
  mergedRequests: MergedRequest[];
  networkExpandedKey: string | null;
  setNetworkExpandedKey(value: string | null): void;
}) {
  const { mergedRequests, networkExpandedKey, setNetworkExpandedKey } = props;
  // FT5.1（plan 2608）：并行分支折叠（同操作多请求聚合行，展开见实例明细）
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const parallelGroups = aggregateParallelRequests(mergedRequests);

  const getStatusClassName = (status: MergedRequest['status']) =>
    cn('ndbg-badge', {
      'ndbg-status-pending': status === 'pending',
      'ndbg-status-completed': status === 'completed',
      'ndbg-status-failed': status === 'failed',
      'ndbg-status-aborted': status === 'aborted',
    });

  return (
    <div className="ndbg-list">
      {mergedRequests.length === 0 ? (
        <p className="ndbg-empty">{t('flux.debugger.noNetworkEvents')}</p>
      ) : null}
      {parallelGroups.map((group) => {
        const groupExpanded = expandedGroupKey === group.requestKey;
        return (
          <article key={`parallel-${group.requestKey}`} className="ndbg-entry" data-testid="ndbg-parallel-group">
            <DisclosureTrigger
              expanded={groupExpanded}
              controlsId={`ndbg-parallel-${group.requestKey}`}
              onToggle={() => setExpandedGroupKey(groupExpanded ? null : group.requestKey)}
            >
              <div className="ndbg-entry-topline">
                <span className="ndbg-badge" data-group="api">
                  {`parallel ×${group.count}`}
                </span>
                <time>{formatClock(group.lastTimestamp)}</time>
              </div>
              <strong className="ndbg-entry-summary">{group.requestKey}</strong>
              <span className="ndbg-entry-meta">
                {group.minAttempt != null && group.maxAttempt != null
                  ? `attempt ${group.minAttempt}..${group.maxAttempt} | `
                  : ''}
                {`${formatClock(group.firstTimestamp)} – ${formatClock(group.lastTimestamp)}`}
              </span>
            </DisclosureTrigger>
            {groupExpanded ? (
              <div id={`ndbg-parallel-${group.requestKey}`} className="ndbg-entry-expanded">
                {group.requests.map((request) => (
                  <div key={request.key} className="flex items-center gap-2 text-[11px] font-mono text-white/70">
                    <span className={getStatusClassName(request.status)} data-group="api">
                      {request.status}
                    </span>
                    <span>{request.requestInstanceId ?? '—'}</span>
                    <span className="text-white/40">{request.summary}</span>
                    <span className="text-white/40">
                      {request.durationMs != null ? `${request.durationMs}ms` : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </article>
        );
      })}
       {mergedRequests.map((request) => {
         const expanded = networkExpandedKey === request.key;
         const detailId = `ndbg-network-detail-${request.startEvent?.id ?? request.endEvent?.id ?? 'pending'}`;

         return (
           <article key={request.key} className="ndbg-entry">
             <DisclosureTrigger
               expanded={expanded}
               controlsId={detailId}
               onToggle={() => setNetworkExpandedKey(expanded ? null : request.key)}
             >
               <div className="ndbg-entry-topline">
                 <span className={getStatusClassName(request.status)} data-group="api">
                   {request.status}
                 </span>
                 <time>{formatClock(request.startEvent?.timestamp ?? 0)}</time>
               </div>
               <strong className="ndbg-entry-summary">{request.summary}</strong>
               <span className="ndbg-entry-meta">
                 {request.requestInstanceId ? `${request.requestInstanceId} | ` : ''}
                 {request.durationMs != null
                   ? `${request.durationMs}ms`
                   : request.status === 'pending'
                     ? t('flux.debugger.pending')
                     : ''}
               </span>
             </DisclosureTrigger>
             {expanded ? (
               <div id={detailId} className="ndbg-entry-expanded">
                 {request.startEvent?.network ? (
                   <div>
                     <span className="ndbg-json-key">{t('flux.debugger.request')}</span>
                     <JsonViewer data={request.startEvent.network} defaultExpanded={2} />
                   </div>
                 ) : null}
                 {request.endEvent?.network ? (
                   <div>
                     <span className="ndbg-json-key">{t('flux.debugger.response')}</span>
                     <JsonViewer data={request.endEvent.network} defaultExpanded={2} />
                   </div>
                 ) : null}
                 {request.endEvent?.exportedData != null ? (
                   <div>
                     <span className="ndbg-json-key">{t('flux.debugger.responseData')}</span>
                     <JsonViewer data={request.endEvent.exportedData} defaultExpanded={2} />
                   </div>
                 ) : null}
                 {request.startEvent?.detail ? (
                   <code className="ndbg-entry-detail">{request.startEvent.detail}</code>
                 ) : null}
                 {request.endEvent?.detail ? (
                   <code className="ndbg-entry-detail">{request.endEvent.detail}</code>
                 ) : null}
               </div>
             ) : null}
           </article>
         );
       })}
    </div>
  );
}
