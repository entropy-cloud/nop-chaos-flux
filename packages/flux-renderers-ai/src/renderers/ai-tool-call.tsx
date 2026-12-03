import { useEffect, useId as useReactId, useMemo, useRef, useState } from 'react';
import type { RendererComponentProps, RendererRenderOutput, ScopeRef } from '@nop-chaos/flux-core';
import { buildDispatchCtx } from './dispatch-ctx.js';
import { Button, Badge, Spinner, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { Check, TriangleAlert, Ban, ChevronDown, ChevronRight } from 'lucide-react';
import { jsonrepair } from 'jsonrepair';
import type { ChatToolCall, ChatToolCallUIState } from '../engine/types.js';
import type { BubbleToolRendererProps } from './ai-bubble/types.js';
import type { AiToolCallSchema } from '../schemas.js';

export type ToolCallStatus = NonNullable<ChatToolCallUIState['status']>;
export type ToolCallApproval = NonNullable<ChatToolCallUIState['approval']>;

/**
 * ai-tool-call (Widget, P2): renders a single LLM tool invocation card.
 *
 * - Status icon + A-12 status color (running=muted, success=green, failed=red,
 *   cancelled=amber), Tailwind only — zero CSS asset.
 * - Expand / collapse the `function.arguments` JSON.
 * - `jsonrepair` fixes truncated streamed JSON (Failure Path
 *   `tool-args-truncated`); a regex highlighter colours keys / strings /
 *   numbers / booleans / null.
 * - P3 HITL (A-14): when `state.approval === 'pending'` the card footer shows
 *   approve/reject buttons + a focus trap (Tab cycles within the actions, Esc
 *   restores prior focus). Clicking dispatches `onApproval`; the engine does
 *   NOT mutate `approval` (host action handler owns the workflow). A decided
 *   state (`approved`/`rejected`) renders a status badge instead.
 * - Root `aria-label` (roadmap P1 a11y, deferred from A2).
 *
 * Marker `nop-ai-tool-call`; `data-tool-status` exposes the status to host CSS;
 * `data-requires-approval` is presence-only when approval is pending.
 */
export function AiToolCallView(props: {
  toolCall: ChatToolCall;
  state?: ChatToolCallUIState;
  defaultOpen?: boolean;
  className?: string;
  onToggle?: (open: boolean) => void;
  /** P3 HITL: invoked with 'approve' | 'reject'. No-op when undefined. */
  onApproval?: (action: 'approve' | 'reject') => void;
  /** P2-5 (2026-08-10 multi-audit): node-level `meta.disabled` control. */
  disabled?: boolean;
  cid?: number;
  testid?: string;
}): React.ReactElement | null {
  const { toolCall, state } = props;
  // P2-5: page-level disabled gates the expand toggle + approval buttons.
  const disabled = props.disabled === true;
  const status: ToolCallStatus = state?.status ?? 'running';
  const approval = state?.approval;
  const [internalOpen, setInternalOpen] = useState(props.defaultOpen ?? false);
  // Instance-unique id for the disclosed args region (aria-controls target).
  const argsRegionId = useReactId();
  // P1-7 (2026-08-10 multi-audit): `?? internalOpen` was short-circuited by
  // write-once-false `state.open`. Merge only when the engine actually holds a
  // value — absent `open` falls through to the local expand state (the engine
  // no longer writes `open`, see tool-plugin.ts).
  const open = state?.open !== undefined ? state.open : internalOpen;
  // plan 529 Phase 4：渲染执行结果——字符串直显、对象/数组 JSON 折叠展示；
  // 无 result（尚未完成/引擎未写入）不渲染结果区。
  const resultText = useMemo(() => {
    const result = state?.result;
    if (result == null || result === '') return null;
    if (typeof result === 'string') return result;
    try {
      return JSON.stringify(result, null, 2);
    } catch {
      return String(result);
    }
  }, [state?.result]);

  // Focus trap for the pending-approval footer (a11y §7 P3).
  const approvalFooterRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasPendingRef = useRef(false);
  const trapDismissedRef = useRef(false);

  useEffect(() => {
    const pending = approval === 'pending';
    if (pending && !wasPendingRef.current) {
      // Entering pending: record prior focus (ignoring non-focusable body/root)
      // and move focus to the approve action.
      wasPendingRef.current = true;
      trapDismissedRef.current = false;
      const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      if (
        active &&
        active !== document.body &&
        active !== document.documentElement &&
        approvalFooterRef.current &&
        !approvalFooterRef.current.contains(active)
      ) {
        prevFocusRef.current = active;
      } else {
        prevFocusRef.current = null;
      }
      const approveBtn = approvalFooterRef.current?.querySelector(
        '[data-slot="ai-tool-call-approve"]',
      );
      if (approveBtn instanceof HTMLElement) approveBtn.focus();
    } else if (!pending && wasPendingRef.current) {
      // AI-11: leaving the pending state (resolved) — restore focus to the
      // element that held it before the trap engaged, and clear the ref.
      wasPendingRef.current = false;
      trapDismissedRef.current = false;
      if (prevFocusRef.current?.isConnected) {
        prevFocusRef.current.focus();
      }
      prevFocusRef.current = null;
    }
  }, [approval]);

  // AI-11: if the component unmounts while still pending, restore focus so
  // keyboard / screen-reader users do not lose their place (Failure Path
  // `focus-restored-after-approval`).
  useEffect(() => {
    return () => {
      if (wasPendingRef.current) {
        if (prevFocusRef.current?.isConnected) {
          prevFocusRef.current.focus();
        }
        prevFocusRef.current = null;
        wasPendingRef.current = false;
        trapDismissedRef.current = false;
      }
    };
  }, []);

  function handleToggle() {
    const next = !open;
    setInternalOpen(next);
    props.onToggle?.(next);
  }

  function handleApprovalKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (approval !== 'pending') return;
    if (event.key === 'Escape') {
      event.preventDefault();
      trapDismissedRef.current = true;
      if (prevFocusRef.current && prevFocusRef.current !== document.body && prevFocusRef.current.isConnected) {
        prevFocusRef.current.focus();
      } else if (toggleBtnRef.current && !toggleBtnRef.current.disabled) {
        toggleBtnRef.current.focus();
      } else {
        event.currentTarget.blur();
      }
      return;
    }
    if (event.key === 'Tab') {
      if (trapDismissedRef.current) return;
      const footer = approvalFooterRef.current;
      if (!footer) return;
      const actions = Array.from(
        footer.querySelectorAll('button[data-slot="ai-tool-call-approve"], button[data-slot="ai-tool-call-reject"]'),
      ) as HTMLElement[];
      if (actions.length === 0) return;
      const current = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const idx = current ? actions.indexOf(current) : -1;
      event.preventDefault();
      if (event.shiftKey) {
        const target = idx <= 0 ? actions[actions.length - 1] : actions[idx - 1];
        target.focus();
      } else {
        const target = idx === -1 || idx >= actions.length - 1 ? actions[0] : actions[idx + 1];
        target.focus();
      }
    }
  }

  return (
    <div
      className={cn('nop-ai-tool-call rounded-md border bg-card p-3', statusColorClass(status), props.className)}
      data-slot="ai-tool-call"
      data-tool-status={status}
      data-open={open ? '' : undefined}
      data-requires-approval={approval === 'pending' ? '' : undefined}
      data-approval={approval ?? undefined}
      data-cid={props.cid || undefined}
      data-testid={props.testid || undefined}
      aria-label={`${t('flux.ai.toolCall', { name: toolCall.function.name })} — ${toolStatusLabel(status)}`}
      role="group"
    >
      <div className="flex items-center gap-2">
        <Button
          ref={toggleBtnRef}
          type="button"
          variant="ghost"
          size="sm"
          className="h-5 w-5 p-0"
          data-slot="ai-tool-call-toggle"
          aria-label={open ? t('flux.ai.collapse') : t('flux.ai.expand')}
          aria-expanded={open}
          aria-controls={open ? argsRegionId : undefined}
          disabled={disabled}
          onClick={handleToggle}
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </Button>
        <StatusIcon status={status} />
        <span className="font-mono text-xs font-medium">{toolCall.function.name}</span>
      </div>
      {open
        ? null
        : resultText
        ? (
          // plan 529 Phase 4：收起态摘要行（单行截断；展开态完整内容见 result 区）
          <div
            data-slot="ai-tool-call-result-summary"
            className="mt-0.5 truncate text-[11px] text-muted-foreground"
          >
            {resultText.split('\n')[0]}
          </div>
        )
        : null}
      {open ? (
        <pre
          id={argsRegionId}
          data-slot="ai-tool-call-args"
          className="mt-1 overflow-x-auto rounded bg-muted/40 p-2 text-xs"
        >
          <code dangerouslySetInnerHTML={{ __html: highlightJson(toolCall.function.arguments) }} />
        </pre>
      ) : null}
      {open && resultText ? (
        <div data-slot="ai-tool-call-result" className="mt-1">
          <div className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t('flux.ai.toolResult')}
          </div>
          <pre className="overflow-x-auto rounded bg-muted/60 p-2 text-xs">{resultText}</pre>
        </div>
      ) : null}
      {approval ? (
        <ApprovalFooter
          approval={approval}
          footerRef={approvalFooterRef}
          onKeyDown={handleApprovalKeyDown}
          onApproval={props.onApproval}
          disabled={disabled}
          toolCallId={toolCall.id}
        />
      ) : null}
    </div>
  );
}

function ApprovalFooter({
  approval,
  footerRef,
  onKeyDown,
  onApproval,
  disabled,
  toolCallId,
}: {
  approval: ToolCallApproval;
  footerRef: React.RefObject<HTMLDivElement | null>;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onApproval?: (action: 'approve' | 'reject') => void;
  /** P2-5: node-level `meta.disabled` control (page-level disable). */
  disabled?: boolean;
  toolCallId: string;
}): React.ReactElement {
  if (approval === 'pending') {
    // P2 HITL no-handler guard (FP `hitl-no-handler`): when the host did not
    // wire `onApproval`, the engine never mutates `approval` (host owns the
    // workflow). Buttons would be dead clicks with no feedback. Disable them
    // and expose the reason via `title` (hostile-to-SR tooltip fallback —
    // visible on hover, surfaced verbatim by SR via the title attribute).
    // Approval state machine is unchanged (engine still only holds state).
    const noHandler = !onApproval;
    const noHandlerTitle = noHandler ? t('flux.ai.approvalNoHandler') : undefined;
    return (
      <div
        ref={footerRef}
        data-slot="ai-tool-call-approval"
        role="group"
        aria-label={t('flux.ai.approvalActions')}
        className="mt-2 flex items-center justify-end gap-2 border-t pt-2"
      >
        {/* G5-R2-视角6-01 (plan 486 Phase 2): [secondary(reject), primary(approve)]
            DOM order — the destructive-weighted action sits left, the main
            approval action right; semantic colors preserved. */}
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-slot="ai-tool-call-reject"
          data-tool-call-id={toolCallId}
          aria-label={t('flux.ai.reject')}
          disabled={noHandler || disabled}
          title={noHandlerTitle}
          onClick={() => onApproval?.('reject')}
          onKeyDown={onKeyDown}
        >
          <Ban className="h-3.5 w-3.5" />
          {t('flux.ai.reject')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="default"
          className="bg-success hover:bg-success/90 text-success-foreground"
          data-slot="ai-tool-call-approve"
          data-tool-call-id={toolCallId}
          aria-label={t('flux.ai.approve')}
          disabled={noHandler || disabled}
          title={noHandlerTitle}
          onClick={() => onApproval?.('approve')}
          onKeyDown={onKeyDown}
        >
          <Check className="h-3.5 w-3.5" />
          {t('flux.ai.approve')}
        </Button>
      </div>
    );
  }
  // decided state — show a badge (A-12 palette: approved=green, rejected=red).
  const approved = approval === 'approved';
  return (
    <div data-slot="ai-tool-call-approval" className="mt-2 flex items-center justify-end border-t pt-2">
      <Badge
        variant="outline"
        className={cn(
          'gap-1',
          approved ? 'border-success/40 text-success' : 'border-destructive/40 text-destructive',
        )}
        data-approval-decision={approval}
      >
        {approved ? <Check className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
        {approved ? t('flux.ai.approved') : t('flux.ai.rejected')}
      </Badge>
    </div>
  );
}

/** Registered renderer: schema-driven entry. */
export function AiToolCallRenderer(props: RendererComponentProps<AiToolCallSchema>): RendererRenderOutput {
  const resolved = props.props;
  const toolCall = resolved.toolCall as ChatToolCall | undefined;
  if (!toolCall) {
    return (
      <div
        className={cn('nop-ai-tool-call', props.meta.className)}
        data-slot="ai-tool-call"
        data-cid={props.meta.cid || undefined}
        data-testid={props.meta.testid || undefined}
      />
    );
  }
  return (
    <AiToolCallView
      toolCall={toolCall}
      state={resolved.state as ChatToolCallUIState | undefined}
      defaultOpen={resolved.defaultOpen}
      className={props.meta.className}
      cid={props.meta.cid}
      testid={props.meta.testid}
      disabled={props.meta.disabled === true}
      onApproval={
        props.events?.onApproval
          ? (action) => {
              // C8.1 P1 (bug 83 family convention): the second dispatch arg
              // carries `{ event, evaluationBindings, scope }` so action-args
              // templates can read `${action}` / `${toolCallId}`.
              const payload = {
                type: 'ai:tool-call-approval',
                action,
                toolCall,
                toolCallId: toolCall.id,
              };
              void props.events.onApproval?.(payload, buildDispatchCtx(payload, props.node.scope as ScopeRef | undefined));
            }
          : undefined
      }
    />
  );
}

/**
 * Generic fallback used by the bubble `tools` content renderer when no host
 * tool-card registration matches (A-6 `*` fallback). Implements the
 * `BubbleToolRendererProps` contract.
 */
export function FallbackToolCallCard(props: BubbleToolRendererProps): React.ReactElement {
  return (
    <AiToolCallView
      toolCall={props.toolCall}
      state={props.state}
      defaultOpen={props.state?.open}
      onApproval={props.onApproval}
    />
  );
}

function StatusIcon({ status }: { status: ToolCallStatus }): React.ReactElement {
  if (status === 'running') {
    // aria-hidden keeps this a decorative glyph (role="status" from Spinner is suppressed for AT).
    return <Spinner className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />;
  }
  if (status === 'success') {
    return <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />;
  }
  if (status === 'failed') {
    return <TriangleAlert className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />;
  }
  // cancelled
  return <Ban className="h-3.5 w-3.5 text-warning" aria-hidden="true" />;
}

/**
 * Resolve the i18n key for a tool-call status. The locale file uses flat keys
 * (`toolStatusRunning` / `toolStatusSuccess` …) rather than a nested
 * `toolStatus.{status}` map; this helper centralizes the mapping so the
 * StatusIcon visual signal is also reachable by screen readers via the
 * root `aria-label` (P2 a11y收敛).
 */
function toolStatusLabel(status: ToolCallStatus): string {
  switch (status) {
    case 'success':
      return t('flux.ai.toolStatusSuccess');
    case 'failed':
      return t('flux.ai.toolStatusFailed');
    case 'cancelled':
      return t('flux.ai.toolStatusCancelled');
    case 'running':
    default:
      return t('flux.ai.toolStatusRunning');
  }
}

/** A-12 status → Tailwind border/accent class (zero CSS asset). */
function statusColorClass(status: ToolCallStatus): string {
  switch (status) {
    case 'success':
      return 'border-success/30';
    case 'failed':
      return 'border-destructive/40';
    case 'cancelled':
      return 'border-warning/30';
    case 'running':
    default:
      return 'border-border';
  }
}

/**
 * Repair truncated streamed JSON (e.g. incomplete `function.arguments`) and
 * syntax-highlight it via a token regex. Falls back to the raw text when
 * `jsonrepair` cannot parse (Failure Path `tool-args-truncated`).
 *
 * P2 (FP `highlight-special-chars`): tokens are located on the **raw** pretty
 * JSON *before* HTML-escaping. Each token is then escaped individually and
 * re-emitted wrapped in its highlight span. This guarantees a string literal
 * containing `&`/`<`/`>`/`"` is captured as a single token (the previous
 * escape-then-regex approach fragmented on the first `&` of an entity).
 * XSS safety is preserved: every token substring still passes through
 * `escapeHtml` before reaching the output, and inter-token text is also
 * escaped — no unescaped substring ever lands in the returned HTML.
 */
export function highlightJson(raw: string): string {
  if (!raw) return '';
  let repaired: string;
  try {
    repaired = jsonrepair(raw);
  } catch {
    return escapeHtml(raw);
  }
  const pretty = tryPretty(repaired);
  return tokenizeJson(pretty)
    .map((tok) => {
      const escaped = escapeHtml(tok.text);
      if (tok.kind === 'bool') return `<span class="tok-bool">${escaped}</span>`;
      if (tok.kind === 'key') return `<span class="tok-key">${escaped}</span>`;
      if (tok.kind === 'str') return `<span class="tok-str">${escaped}</span>`;
      if (tok.kind === 'num') return `<span class="tok-num">${escaped}</span>`;
      return escaped;
    })
    .join('');
}

interface JsonToken {
  kind: 'bool' | 'key' | 'str' | 'num' | 'other';
  text: string;
}

/**
 * Walk the pretty-printed JSON string and slice it into tokens. A string
 * literal (double-quoted, with escape handling) immediately followed by
 * optional whitespace + `:` is classified as a `key`; otherwise as a `str`.
 * `true`/`false`/`null` and numbers fall into their own categories; all
 * other punctuation/whitespace is `other`.
 */
function tokenizeJson(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let i = 0;
  const len = text.length;
  const push = (kind: JsonToken['kind'], start: number, end: number): void => {
    if (end > start) tokens.push({ kind, text: text.slice(start, end) });
  };
  while (i < len) {
    const ch = text[i];
    if (ch === '"') {
      // String literal — consume through the closing unescaped quote.
      let j = i + 1;
      while (j < len) {
        const cj = text[j];
        if (cj === '\\') {
          j += 2;
          continue;
        }
        if (cj === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      const strEnd = j;
      // Peek ahead: optional whitespace then ':' → key, else str.
      let k = strEnd;
      while (k < len && (text[k] === ' ' || text[k] === '\t')) k += 1;
      const isKey = text[k] === ':';
      push(isKey ? 'key' : 'str', i, strEnd);
      i = strEnd;
      continue;
    }
    if (/[tfn]/.test(ch)) {
      // Word boundary match for true/false/null.
      const wordMatch = text.slice(i).match(/^(true|false|null)\b/);
      if (wordMatch) {
        push('bool', i, i + wordMatch[0].length);
        i += wordMatch[0].length;
        continue;
      }
    }
    if (ch === '-' || /[0-9]/.test(ch)) {
      const numMatch = text.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        push('num', i, i + numMatch[0].length);
        i += numMatch[0].length;
        continue;
      }
    }
    // Default: accumulate as `other` up to the next token-start character.
    let j = i + 1;
    while (
      j < len &&
      text[j] !== '"' &&
      !/[0-9-]/.test(text[j]) &&
      !/[tfn]/.test(text[j])
    ) {
      j += 1;
    }
    push('other', i, j);
    i = j;
  }
  return tokens;
}

function tryPretty(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
