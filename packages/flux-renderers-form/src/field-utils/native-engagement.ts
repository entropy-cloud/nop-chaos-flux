// Native engagement tracking helpers for field blur-touch gating.
// Extracted verbatim from field-handlers.tsx (Plan 550 / IS-form-wizard-002
// lineage); see the comments below for the full behavioral contract.
// Plan 550 / IS-form-wizard-002: a control that was focused PROGRAMMATICALLY
// (APG wizard step-entry focus, dialog autofocus) and blurred without a single
// real user gesture on it must not be treated as touched — its blur would run
// blur-validation, insert a required error mid-press, shift the layout between
// pointerdown and pointerup, and swallow the in-flight click on another control
// (the wizard department picker trigger died exactly this way). Track whether a
// real pointerdown/keydown landed inside the focused element; a silent blur
// skips touchField + validateField. Missing tracking (unknown target) never
// suppresses — the gate only downgrades the programmatic-focus case.
interface ControlEngagementState {
  engaged: boolean;
  cleanup(): void;
}

const controlEngagement = new WeakMap<Element, ControlEngagementState>();

// Native gesture trail: React's onFocus delegation does not fire for every
// focus path (base-ui Trigger consumes focusin for its own open-state
// management), so the per-element engagement entry above can be missing at
// blur time even though the focus was PROGRAMMATIC — the silent blur then ran
// blur-validation mid-press and swallowed the in-flight click on another
// control (the wizard department picker died exactly this way, again). Track
// the natively focused element and the latest real gesture; an unarmed
// control defers to the trail instead of defaulting to "engaged".
interface NativeFocusTrail {
  target: Element;
  time: number;
}

interface NativeGestureTrail {
  target: Element;
  time: number;
  type: 'pointerdown' | 'mousedown' | 'keydown';
  seq: number;
}

const RECENT_POINTER_ENGAGEMENT_WINDOW_MS = 500;

let nativeFocus: NativeFocusTrail | null = null;
let nativeGesture: NativeGestureTrail | null = null;
let nativeGestureSeq = 0;
let lastConsumedFocusGestureSeq = 0;

function isGestureForControl(gestureTarget: Node, control: Element): boolean {
  if (gestureTarget === control || control.contains(gestureTarget)) {
    return true;
  }
  const el = gestureTarget instanceof Element ? gestureTarget : gestureTarget.parentElement;
  if (!el) {
    return false;
  }
  const label = el.closest('label');
  if (!label) {
    return false;
  }
  if (label.control === control) {
    return true;
  }
  const htmlFor = label.getAttribute('for');
  return Boolean(htmlFor && control.id && htmlFor === control.id);
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'focus',
    (event) => {
      if (event.target instanceof Element) {
        nativeFocus = { target: event.target, time: Date.now() };
      }
    },
    true,
  );
  const recordNativeGesture = (type: NativeGestureTrail['type']) => (event: Event) => {
    if (event.target instanceof Element) {
      nativeGesture = {
        target: event.target,
        time: Date.now(),
        type,
        seq: ++nativeGestureSeq,
      };
    }
  };
  document.addEventListener('pointerdown', recordNativeGesture('pointerdown'), true);
  document.addEventListener('mousedown', recordNativeGesture('mousedown'), true);
  document.addEventListener('keydown', recordNativeGesture('keydown'), true);
}

function nativeTrailVerdict(target: Element): boolean {
  if (!nativeFocus) {
    return true;
  }
  const focused = nativeFocus.target;
  if (focused !== target && !target.contains(focused)) {
    // The blur came from a control this module never saw focused — unknown
    // territory never suppresses (the gate only downgrades the tracked
    // programmatic-focus case).
    return true;
  }
  const gesture = nativeGesture;
  if (gesture && isGestureForControl(gesture.target, target)) {
    // A real gesture landed on this control (click-focus or in-control
    // keypress): engaged, blur validates.
    return true;
  }
  if (gesture && gesture.time >= nativeFocus.time) {
    // Programmatic focus, then a gesture elsewhere — the blur IS that click
    // landing on another control. Silent blur: skip touch + validate.
    return false;
  }
  // Programmatic focus with no gesture at all (direct .blur(), route change):
  // silent blur.
  return false;
}

export function isControlEngaged(target: unknown): boolean {
  if (!(target instanceof Element)) {
    return true;
  }
  const entry = controlEngagement.get(target);
  if (entry) {
    return entry.engaged;
  }
  return nativeTrailVerdict(target);
}

export function armControlEngagement(target: unknown) {
  if (!(target instanceof Element)) {
    return;
  }
  controlEngagement.get(target)?.cleanup();
  const hadRecentPointerOnTarget =
    nativeGesture !== null &&
    (nativeGesture.type === 'pointerdown' || nativeGesture.type === 'mousedown') &&
    nativeGesture.seq !== lastConsumedFocusGestureSeq &&
    Date.now() - nativeGesture.time < RECENT_POINTER_ENGAGEMENT_WINDOW_MS &&
    isGestureForControl(nativeGesture.target, target);
  if (hadRecentPointerOnTarget && nativeGesture) {
    lastConsumedFocusGestureSeq = nativeGesture.seq;
  }
  const state: ControlEngagementState = {
    engaged: hadRecentPointerOnTarget,
    cleanup: () => {},
  };
  const markEngaged = (event: Event) => {
    if (!target.isConnected) {
      disarmControlEngagement(target);
      return;
    }
    if (event.target instanceof Node && isGestureForControl(event.target, target)) {
      state.engaged = true;
    }
  };
  document.addEventListener('pointerdown', markEngaged, { capture: true });
  document.addEventListener('mousedown', markEngaged, { capture: true });
  document.addEventListener('keydown', markEngaged, { capture: true });
  state.cleanup = () => {
    document.removeEventListener('pointerdown', markEngaged, { capture: true });
    document.removeEventListener('mousedown', markEngaged, { capture: true });
    document.removeEventListener('keydown', markEngaged, { capture: true });
  };
  controlEngagement.set(target, state);
}

export function disarmControlEngagement(target: unknown) {
  if (target instanceof Element) {
    controlEngagement.get(target)?.cleanup();
    controlEngagement.delete(target);
  }
}
