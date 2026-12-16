/**
 * M2-WI4 (design.md §6): shared IME-safe keymap guard, extracted from the
 * three previously-inline implementations (ai-sender `shouldSubmit`,
 * tiptap-sender popup `handleKeyDown` IME guard, flux-renderers-form section
 * keydown). Framework-agnostic: no react/DOM imports — call sites pass their
 * (synthetic or native) event and a plain target view.
 *
 * Composition contract: the predicates are granular so each adoption site
 * keeps its EXACT prior behavior (e.g. form submits on Enter inside
 * `<input>` but not `<textarea>`; ai-sender owns its shift/ctrl mode logic).
 * New call sites (question card takeover, host keymaps) use the composite
 * `isEnterSubmitGuardBlocked`.
 */

/** Minimal structural view of a keyboard event (React synthetic or native). */
export interface KeymapEventLike {
  key?: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  /** Legacy composition marker some browsers emit instead of `isComposing`. */
  keyCode?: number;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  /** React synthetic events carry the native event (its `isComposing` is the
   * reliable flag — the synthetic getter can be undefined under test DOM
   * polyfills); the guard reads both. */
  nativeEvent?: KeymapEventLike;
}

/** Minimal structural view of an event target element. */
export interface KeymapTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?(name: string): string | null;
}

/**
 * IME composition guard (O-3): while a CJK/Japanese/Korean input method is
 * composing, Enter/Arrow keys confirm or navigate candidates — they must NOT
 * trigger submit / popup navigation. `keyCode === 229` covers browsers that
 * do not set `isComposing` on the keydown that ends composition.
 */
export function isImeComposingKeyEvent(event: KeymapEventLike): boolean {
  const native = event.nativeEvent;
  if (event.isComposing === true || native?.isComposing === true) return true;
  const keyCode = typeof event.keyCode === 'number' ? event.keyCode : native?.keyCode;
  return keyCode === 229;
}

/**
 * True when control/meta/alt is held. `shift` is opt-in because several
 * existing keymaps treat Shift+Enter distinctly (ai-sender `shiftEnter`
 * mode, newline insertion).
 */
export function hasModifierKeys(event: KeymapEventLike, opts?: { includeShift?: boolean }): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  return opts?.includeShift === true && event.shiftKey === true;
}

/**
 * True when the target is a text-entry surface where Enter is content
 * (input / textarea / select / contenteditable) and must not trigger an
 * outer submit.
 */
export function isEditableKeyTarget(target: KeymapTargetLike | null | undefined): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  const attr = target.getAttribute?.('contenteditable');
  return attr === 'true' || attr === '';
}

/**
 * True when the target is an element that itself activates on Enter
 * (button, link with href, `role="button"`) — the outer submit must not
 * double-fire.
 */
export function isActivatingKeyTarget(target: KeymapTargetLike | null | undefined): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'BUTTON') return true;
  if (tag === 'A' && target.getAttribute?.('href') != null) return true;
  return target.getAttribute?.('role') === 'button';
}

/**
 * Composite guard for "Enter triggers a submit" call sites (question card,
 * form-section keymaps, host keymaps). Returns TRUE when the Enter keydown
 * must NOT trigger the submit:
 *
 * - key is not Enter;
 * - IME composing (`isComposing` / `keyCode 229`);
 * - modifiers held (`ctrl`/`meta`/`alt`; `shift` opt-in via
 *   `includeShiftModifier`);
 * - the event was already default-prevented by an inner control;
 * - the target is a text-entry surface (unless `allowEditableTarget` —
 *   some call sites deliberately submit from single-line inputs);
 * - the target is an activating element (button / `a[href]` /
 *   `role="button"`).
 */
export function isEnterSubmitGuardBlocked(
  event: KeymapEventLike,
  target?: KeymapTargetLike | null,
  opts?: { includeShiftModifier?: boolean; allowEditableTarget?: boolean },
): boolean {
  if (event.key !== 'Enter') return true;
  if (isImeComposingKeyEvent(event)) return true;
  if (hasModifierKeys(event, { includeShift: opts?.includeShiftModifier })) return true;
  if (event.defaultPrevented === true) return true;
  if (!opts?.allowEditableTarget && isEditableKeyTarget(target)) return true;
  if (isActivatingKeyTarget(target)) return true;
  return false;
}
