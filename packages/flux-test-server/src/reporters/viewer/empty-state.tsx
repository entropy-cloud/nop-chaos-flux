import React from 'react';
import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@nop-chaos/ui';
import { InfoIcon } from './icons.js';

// WT10 Phase 3: unified empty-state block (§Design Spec: centered 64px
// breathing whitespace + main note + collapsible reason detail). Used by the
// three absent-data surfaces: trace panel, history panel, DOM replay.
// R4 (blind B-1): empty states carry a primary recovery action — an absent
// action was the audit's "动线不完整" finding; the reason trigger reads as a
// question, not a vague noun.

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export function EmptyState({ note, reason, testid, action }: { note: string; reason?: string; testid?: string; action?: EmptyStateAction }) {
  return (
    <div className="flux-empty flex flex-col items-center gap-1.5 text-muted-foreground" data-testid={testid ?? 'empty-state'}>
      <InfoIcon className="flux-icon size-5 opacity-60" />
      <p className="m-0 text-sm font-medium">{note}</p>
      {action ? (
        <Button size="sm" variant="outline" data-testid="empty-state-action" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
      {reason ? (
        <Collapsible>
          <CollapsibleTrigger className="text-xs text-muted-foreground underline decoration-dotted">为何为空？</CollapsibleTrigger>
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
