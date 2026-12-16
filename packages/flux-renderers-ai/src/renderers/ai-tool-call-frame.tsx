import { useEffect, useId as useReactId, useRef, useState } from 'react';
import { Button, Badge, Spinner, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { Check, TriangleAlert, Ban, ChevronDown, ChevronRight, CircleDashed } from 'lucide-react';
import type { ChatToolCall, ChatToolCallUIState } from '../engine/types.js';
import { TextShimmer } from './ai-bubble/text-shimmer.js';
import { highlightJson } from './ai-tool-call-highlight.js';

type ToolCallStatus = NonNullable<ChatToolCallUIState['status']>;
type ToolCallApproval = NonNullable<ChatToolCallUIState['approval']>;

/**
 * M2-WI4 (design.md §3): shared tool-call row frame. Owns the stable chrome of
 * a tool invocation card — status icon, tool name (shimmer while running),
 * collapsed summary line, approval footer — while the EXPANDED BODY is a
 * slot: hosts can swap it via the `ai-tool-call` schema `body` region (or the
 * `BubbleToolRendererMatch` body seam) without losing the row chrome. When no
 * `body` node is provided the built-in args + result `<pre>` JSX renders
 * (zero-regression fallback).
 */
export function ToolCallRowFrame(props: {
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
  /**
   * M2-WI4 `body` region mount: host-rendered expanded body. Present ⇒ it
   * replaces the built-in args + result block while open; absent ⇒ fallback.
   */
  body?: React.ReactNode;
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
  const resultText = (() => {
    const result = state?.result;
    if (result == null || result === '') return null;
    if (typeof result === 'string') return result;
    try {
      return JSON.stringify(result, null, 2);
    } catch {
      return String(result);
    }
  })();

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
      className={cn('nop-ai-tool-call rounded-md border bg-card p-3', NEUTRAL_FRAME_CLASS, props.className)}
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
        {/* M2-WI3: running 态工具名走 TextShimmer——**flux 自有补充项**，非
            DSH 对齐项（上游 shimmer 用例为运行态标签/组标题/disclosure 标题，
            工具卡行不在其中）。 */}
        {status === 'running' ? (
          <TextShimmer active className="font-mono text-xs font-medium">
            {toolCall.function.name}
          </TextShimmer>
        ) : (
          <span className="font-mono text-xs font-medium">{toolCall.function.name}</span>
        )}
      </div>
      {open ? null : <CollapsedSummaryLine state={state} resultText={resultText} />}
      {open ? (
        props.body != null ? (
          // M2-WI4 `body` region: the host body REPLACES the built-in args +
          // result expansion; the row frame above (name/status/summary) and the
          // approval footer below persist.
          <div id={argsRegionId} data-slot="ai-tool-call-body" className="mt-1">
            {props.body}
          </div>
        ) : (
          <>
            <pre
              id={argsRegionId}
              data-slot="ai-tool-call-args"
              className="mt-1 overflow-x-auto rounded bg-muted/40 p-2 text-xs"
            >
              <code dangerouslySetInnerHTML={{ __html: highlightJson(toolCall.function.arguments) }} />
            </pre>
            {resultText ? (
              <div data-slot="ai-tool-call-result" className="mt-1">
                <div className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('flux.ai.toolResult')}
                </div>
                <pre className="overflow-x-auto rounded bg-muted/60 p-2 text-xs">{resultText}</pre>
              </div>
            ) : null}
          </>
        )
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

/**
 * M2-WI4 (design.md §3 折叠摘要契约): collapsed summary line renders the
 * structured `state.resultSummary` by kind — exit-code badge / ±N diff totals
 * / one-line text. Unknown kind or absent summary falls back to the existing
 * first-line truncation of `state.result` (plan 529 Phase 4 behavior).
 */
function CollapsedSummaryLine(props: { state?: ChatToolCallUIState; resultText: string | null }): React.ReactElement | null {
  const { state, resultText } = props;
  const summary = state?.resultSummary;
  const summaryClass = 'mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground';
  if (summary && typeof summary === 'object' && 'kind' in summary) {
    if (summary.kind === 'exit-code') {
      // C-11 (2026-12-15 DSH parity audit D-2): the exit-code marker is a
      // FAILURE-only signal — a success exit (code 0) renders no badge at
      // all; non-zero renders a neutral capsule with a red dot, inline after
      // the summary (no green/destructive outline badge row).
      const ok = summary.code === 0;
      if (ok) return null;
      return (
        <div data-slot="ai-tool-call-result-summary" data-summary-kind="exit-code" className={summaryClass}>
          <span
            data-slot="ai-tool-call-exit-badge"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-1.5 py-px font-mono text-[11px] text-muted-foreground"
          >
            <span data-exit-dot className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden="true" />
            {t('flux.ai.exitCode', { code: summary.code })}
          </span>
        </div>
      );
    }
    if (summary.kind === 'diff-totals') {
      // D-9 (2026-12-15 DSH parity audit): totals are one inline `+N -M`
      // pair with ASCII hyphens, inheriting the summary row's muted color —
      // the collapsed state carries NO per-sign coloring (green/red) anymore.
      return (
        <div data-slot="ai-tool-call-result-summary" data-summary-kind="diff-totals" className={summaryClass}>
          <span className="font-mono" data-diff-added>+{summary.added}</span>
          <span className="font-mono" data-diff-removed>-{summary.removed}</span>
        </div>
      );
    }
    if (summary.kind === 'text' && typeof summary.line === 'string') {
      return (
        <div
          data-slot="ai-tool-call-result-summary"
          data-summary-kind="text"
          className="mt-0.5 truncate text-[11px] text-muted-foreground"
        >
          {summary.line}
        </div>
      );
    }
    // Unknown kind → fall through to the `result` truncation below.
  }
  if (resultText) {
    // plan 529 Phase 4：收起态摘要行（单行截断；展开态完整内容见 result 区）
    return (
      <div
        data-slot="ai-tool-call-result-summary"
        className="mt-0.5 truncate text-[11px] text-muted-foreground"
      >
        {resultText.split('\n')[0]}
      </div>
    );
  }
  return null;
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

function StatusIcon({ status }: { status: ToolCallStatus }): React.ReactElement {
  if (status === 'preparing') {
    // M2-WI1: args still streaming, executor not started — a distinct static
    // glyph (not the running Spinner) so preparing never renders as running.
    return <CircleDashed className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />;
  }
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
    case 'preparing':
      return t('flux.ai.toolStatusPreparing');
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

/**
 * C-9 (2026-12-15 DSH parity audit): the tool row is a borderless flow line —
 * status is carried by the StatusIcon glyph and the collapsed-summary color,
 * never by a status-tinted card border. All statuses share the neutral
 * `border-border` frame (approval footer keeps its semantic badge colors).
 */
const NEUTRAL_FRAME_CLASS = 'border-border';

