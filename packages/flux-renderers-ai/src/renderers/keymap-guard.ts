/**
 * M2-WI4 (design.md §6): plan-pinned re-export module for the shared IME-safe
 * keymap guard. The implementation lives in `@nop-chaos/flux-core`
 * (`src/keymap-guard.ts`) because the adoption set is cross-package
 * (flux-renderers-ai AND flux-renderers-form; form does not depend on this
 * package). AI-package call sites import from here; other packages import
 * from `@nop-chaos/flux-core` directly.
 */
export {
  isImeComposingKeyEvent,
  hasModifierKeys,
  isEditableKeyTarget,
  isActivatingKeyTarget,
  isEnterSubmitGuardBlocked,
} from '@nop-chaos/flux-core';
export type { KeymapEventLike, KeymapTargetLike } from '@nop-chaos/flux-core';
