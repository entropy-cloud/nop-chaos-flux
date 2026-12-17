import { cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import type { AiChatTurnError } from '../adapters/ai-chat-context.js';

/**
 * M2-WI4 (design.md §4): status-row family — only rows with a REAL data
 * source in the flux engine land here. model-retry is DEFERRED (the engine
 * has no retry vocabulary; see plan flux-ai-m2-wi4 "Deferred But Adjudicated").
 *
 * M3-WI3 (DSH parity D-P3): turn-error and max-tokens render as two-line
 * rows — bold colored title + secondary hint/message — pure presentation
 * change; the data contract (`ctx.lastError` projection / finishReason
 * 'length') is unchanged.
 */

/**
 * Local status dot: `@nop-chaos/ui` has no StatusDot export (the ui-consistency
 * audit gate bans raw interactive elements, not decorative spans), so the dot
 * is a plain colored span shared by the rows below.
 */
function StateDot(props: { tone: 'error' | 'warning' }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      data-tone={props.tone}
      className={cn(
        'inline-block h-2 w-2 shrink-0 rounded-full',
        props.tone === 'error' ? 'bg-destructive' : 'bg-warning',
      )}
    />
  );
}

/**
 * turn-error row: consumes the normalized `ctx.lastError` projection
 * (`{ message, code? }`, from `AiChatContextValue`). The engine clears
 * `lastError` at the start of each turn, so the row disappears with the next
 * turn — re-render is driven by the context subscription. Message-level error
 * carriers (`metadata.isError` bubbles / the list banner) stay in place; this
 * row is the compact engine-level carrier. M3-WI3: bold red title on line 1,
 * secondary message line below.
 */
export function TurnErrorRow(props: { error: AiChatTurnError }): React.ReactElement {
  return (
    <div
      data-slot="ai-status-turn-error"
      className="flex items-start gap-2 px-1 pb-1 text-xs"
      role="status"
    >
      <StateDot tone="error" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span
          data-slot="ai-status-turn-error-title"
          className="font-semibold text-destructive"
        >
          {t('flux.ai.statusTurnErrorTitle')}
        </span>
        <span data-slot="ai-status-turn-error-message" className="text-muted-foreground">
          {t('flux.ai.statusTurnErrorDetail', { message: props.error.message })}
        </span>
      </div>
      {props.error.code ? (
        <span data-slot="ai-status-turn-error-code" className="font-mono opacity-80">
          {props.error.code}
        </span>
      ) : null}
    </div>
  );
}

/**
 * max-tokens row: the last assistant message carries
 * `metadata.finishReason === 'length'`. Provider caveat: 'length' is the
 * OpenAI-compatible literal the flux engine forwards verbatim from connector
 * `finishReason` chunks — provider-specific variants (e.g. Anthropic
 * `max_tokens`, Gemini `MAX_TOKENS`) are NOT normalized engine-side yet, so
 * hosts on those providers see no row until normalization lands. M3-WI3:
 * amber bold title on line 1, muted hint line below.
 */
export function MaxTokensRow(): React.ReactElement {
  return (
    <div
      data-slot="ai-status-max-tokens"
      className="flex items-start gap-2 px-1 pb-1 text-xs"
      role="status"
    >
      <StateDot tone="warning" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span data-slot="ai-status-max-tokens-title" className="font-semibold text-warning">
          {t('flux.ai.statusMaxTokensTitle')}
        </span>
        <span data-slot="ai-status-max-tokens-hint" className="text-muted-foreground">
          {t('flux.ai.statusMaxTokensHint')}
        </span>
      </div>
    </div>
  );
}
