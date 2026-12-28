import { useEffect, useRef, useState } from 'react';

/**
 * FW-7 (plan 2026-12-28-fw7-input-commit-reduction-plan): opt-in trailing
 * debounce for the field-commit channel of scalar text inputs.
 *
 * While `commitDebounceMs` is undefined the hook is inert and the bound
 * value flows through unchanged (default path = zero behavior change). With
 * a positive window, keystrokes update a local draft immediately (typing
 * stays responsive) and the store write coalesces into one trailing commit
 * per window — cutting the per-keystroke commit fan-out downstream.
 *
 * Guarantees (behavior guards):
 * - final value: the last typed value is committed (trailing commit + flush
 *   on blur + flush on unmount), never dropped;
 * - external writes (component:reset / clear / programmatic set / other
 *   writers of the same path) win over a pending draft;
 * - re-render set: consumers of the written path render once per commit
 *   instead of per keystroke — a subset of the non-debounced behavior
 *   (plan red line 3), with equality at settle.
 *
 * Draft retirement is derived at render time (`draft.value === inputValue`
 * caught-up, or `draft.supersedes !== inputValue` external-write-won), so
 * the hook needs no setState-in-effect and stays React Compiler clean
 * (no bail markers, plan red line 5).
 */
interface DebouncedFieldCommitState {
  /** Local draft to display while a commit is pending; null → bound value. */
  draftValue: string | null;
  /** Call from the control's onChange. */
  handleChange(next: string, storeValue: string): void;
  /** Commit the pending draft immediately (blur / clear / reset paths). */
  flushPending(): void;
  /** Drop the pending draft (an external write is taking over). */
  cancelPending(): void;
}

interface FieldDraftState {
  value: string;
  /** Store value this draft was typed against (external-write sentinel). */
  supersedes: string;
}

export function useDebouncedFieldCommit(
  inputValue: string,
  commitDebounceMs: number | undefined,
  commit: (next: string) => void,
): DebouncedFieldCommitState {
  const [draft, setDraft] = useState<FieldDraftState | null>(null);
  const draftRef = useRef<FieldDraftState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  const windowRef = useRef(commitDebounceMs);

  // Latest-prop sync runs in the effect phase (never during render).
  useEffect(() => {
    commitRef.current = commit;
    windowRef.current = commitDebounceMs;
  });
  // Ref mirror of the draft for flush paths outside the render closure.
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const flushPending = () => {
    clearTimer();
    const current = draftRef.current;
    if (current === null) {
      return;
    }
    commitRef.current(current.value);
  };

  const cancelPending = () => {
    clearTimer();
    draftRef.current = null;
    setDraft(null);
  };

  const handleChange = (next: string, storeValue: string) => {
    if (windowRef.current === undefined || windowRef.current <= 0) {
      commitRef.current(next);
      return;
    }
    const state: FieldDraftState = { value: next, supersedes: storeValue };
    draftRef.current = state;
    setDraft(state);
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      flushPending();
    }, windowRef.current);
  };

  // Derived retirement: the draft displays only while the store still shows
  // the value the draft superseded and the draft itself is not yet stored.
  const displayDraft =
    draft !== null && draft.value !== inputValue && draft.supersedes === inputValue
      ? draft.value
      : null;

  return { draftValue: displayDraft, handleChange, flushPending, cancelPending };
}
