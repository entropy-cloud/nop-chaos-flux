import React from 'react';
import { cn } from '@nop-chaos/ui';

/**
 * Line-addressable code frame shared by the report viewer error tab and the
 * console failure drawer (WT13 P2). The two consumers carry different sources
 * — the report reads the compiled `spec.codeFrame`, the console parses a
 * `file:line:column` frame out of a runner stack — so the component takes
 * the resolved `{ source, startLine, errorLine }` and owns only the anatomy:
 * gutter numbers, `>` current-line marker, timeout-tone highlight.
 *
 * The testids stay verbatim (`code-frame` / `code-frame-line`) because the
 * report's visual-structure contract (wt10-visual-structure) pins them.
 */
export interface CodeFrameLine {
  source: string;
  startLine: number;
  errorLine: number;
}

export function CodeFrame({ frame, testid = 'code-frame' }: { frame: CodeFrameLine; testid?: string }): React.ReactElement {
  return (
    <pre className="m-0 overflow-x-auto overscroll-x-contain whitespace-pre rounded border border-border-subtle bg-muted/30 p-3 flux-type-code text-xs" data-testid={testid}>
      {frame.source.split('\n').map((line, index) => {
        const lineNo = frame.startLine + index;
        const current = lineNo === frame.errorLine;
        return (
          <div key={lineNo} data-testid="code-frame-line" data-current={current ? 'true' : undefined} className={cn('flux-code-frame-line flex gap-2 px-1')}>
            <span className={cn('w-8 shrink-0 text-right select-none opacity-60', current ? 'font-semibold text-timeout' : 'text-muted-foreground')}>{current ? '>' : ' '} {lineNo}</span>
            <span className="flex-1">{line}</span>
          </div>
        );
      })}
    </pre>
  );
}
