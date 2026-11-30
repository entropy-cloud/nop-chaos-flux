import React from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@nop-chaos/ui';
import { InfoIcon } from './icons.js';

// WT10 Phase 3: unified empty-state block (§Design Spec: centered 64px
// breathing whitespace + main note + collapsible reason detail). Used by the
// three absent-data surfaces: trace panel, history panel, DOM replay.

export function EmptyState({ note, reason, testid }: { note: string; reason?: string; testid?: string }) {
  return (
    <div className="flux-empty flex flex-col items-center gap-1.5 text-muted-foreground" data-testid={testid ?? 'empty-state'}>
      <InfoIcon className="flux-icon size-5 opacity-60" />
      <p className="m-0 text-sm font-medium">{note}</p>
      {reason ? (
        <Collapsible>
          <CollapsibleTrigger className="text-xs text-muted-foreground underline decoration-dotted">原因详情</CollapsibleTrigger>
          <CollapsibleContent className="flux-expand-transition">
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground" data-testid="empty-state-reason">
              {reason}
            </p>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
