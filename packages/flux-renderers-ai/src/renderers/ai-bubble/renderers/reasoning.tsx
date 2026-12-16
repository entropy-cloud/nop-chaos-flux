import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import type { ChatMessage } from '../../../engine/types.js';
import type { BubbleContentRendererProps } from '../types.js';
import { safeMarkdownSlice } from '../markdown-buffer.js';
import { TextShimmer } from '../text-shimmer.js';
import { MarkdownContentRenderer } from './markdown.js';

/**
 * `reasoning` bubble content renderer (design.md §3.3). Matches assistant
 * messages carrying a non-empty `reasoning_content` (DeepSeek / Anthropic
 * style) and renders a collapsible "thinking" panel. Collapse state honors
 * `message.state.thinking.open` only when the engine explicitly holds a value;
 * otherwise it is local component state.
 *
 * P1-8 (2026-08-10 multi-audit): `thinkingPlugin` no longer pins `open: false`
 * (write-once-false froze the panel + disabled the button). With `open`
 * undefined-absent the local expand state engages and the button stays enabled.
 *
 * M2-WI3 (design.md §5):
 * - the streaming "Thinking…" label shimmering is driven by a boolean
 *   (`TextShimmer active`), never by a streaming flag;
 * - the collapsed summary is paragraph-level: while streaming it shows the
 *   first line of the LAST completed paragraph (`\n\n` split), settled it
 *   shows the first line; the streaming state also carries a static
 *   right-edge fade (marker + styles.css rule);
 * - `streaming` is sourced with the markdown renderer's convention
 *   (`streamingProp ?? message.loading === true`): on the block path the
 *   engine has already cleared `message.loading` at the first chunk, so the
 *   prop is the only signal that stays true through the accumulation window.
 *
 * Registered at `CONTENT` priority.
 */
export function ReasoningContentRenderer({
  message,
  streaming: streamingProp,
}: BubbleContentRendererProps): React.ReactElement | null {
  const reasoning = message.reasoning_content;
  const [internalOpen, setInternalOpen] = useState(false);
  if (typeof reasoning !== 'string' || reasoning.length === 0) return null;

  const controlled = message.state?.thinking;
  const open = controlled && controlled.open !== undefined ? controlled.open : internalOpen;
  const streaming = streamingProp ?? message.loading === true;

  // A-10: reasoning duration from thinking-plugin timing (ms → s).
  const timing = controlled;
  const seconds =
    timing?.startedAt != null && timing?.endedAt != null
      ? Math.max(0, Math.round((timing.endedAt - timing.startedAt) / 1000))
      : 0;

  function toggle() {
    // Local expand state — the engine never pins `open`, so the panel is
    // always user-toggleable on the plugin path.
    setInternalOpen((v) => !v);
  }

  const summary = summarizeReasoning(reasoning, streaming);

  return (
    <div
      data-slot="ai-bubble-reasoning"
      data-open={open ? '' : undefined}
      className="rounded-md border border-border bg-muted/30 text-xs text-muted-foreground"
    >
      <Button
        variant="ghost"
        size="xs"
        className="flex w-full justify-start gap-1 px-2 py-1 text-left"
        aria-expanded={open}
        onClick={toggle}
        disabled={controlled !== undefined && controlled.open !== undefined}
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        {streaming ? (
          <TextShimmer active>{t('flux.ai.thinking')}</TextShimmer>
        ) : (
          <span>{t('flux.ai.thoughtFor', { seconds })}</span>
        )}
        {!streaming && summary ? (
          <span
            data-slot="ai-bubble-reasoning-summary"
            className={cn('flux-ai-reasoning-summary-fade min-w-0 truncate text-muted-foreground/70')}
          >
            {summary}
          </span>
        ) : null}
      </Button>
      {open ? (
        <div className={cn('border-t border-border px-2 py-1')}>
          <MarkdownContentRenderer message={message} content={reasoning} contentIndex={-1} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Collapsed summary line (design.md §5). Streaming: the first line of the LAST
 * completed paragraph, so the summary only advances on a paragraph boundary
 * (`\n\n`) — an in-flight paragraph never flickers into the summary. Settled:
 * the first line of the whole reasoning text.
 */
export function summarizeReasoning(reasoning: string, streaming: boolean): string {
  const firstLine = (segment: string): string =>
    segment
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  if (!streaming) return firstLine(reasoning);
  const paragraphs = reasoning.split(/\n{2,}/).filter((segment) => segment.trim().length > 0);
  if (paragraphs.length === 0) return '';
  // A trailing paragraph that is still being written has no closing boundary;
  // only intermediate (completed) paragraphs are candidates while streaming.
  const completed = paragraphs.length > 1 ? paragraphs.slice(0, -1) : paragraphs;
  const last = completed[completed.length - 1] ?? '';
  return firstLine(last);
}

export function reasoningMatcher(message: ChatMessage): boolean {
  return typeof message.reasoning_content === 'string' && message.reasoning_content.length > 0;
}

/** Re-export so callers can import the buffer slice helper from one place. */
export { safeMarkdownSlice };
