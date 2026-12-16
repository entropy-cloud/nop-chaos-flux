/**
 * M2-WI4 Phase 2 单测：共享 IME-safe keymap guard（flux-core 实现，
 * design.md §6）。四类按键不触发 + 采纳点行为不变。
 */

import { describe, it, expect } from 'vitest';
import {
  isImeComposingKeyEvent,
  hasModifierKeys,
  isEditableKeyTarget,
  isActivatingKeyTarget,
  isEnterSubmitGuardBlocked,
} from '../keymap-guard.js';

const baseEvent = { key: 'Enter' };

describe('M2-WI4 — keymap guard: IME composition', () => {
  it('isComposing=true blocks', () => {
    expect(isImeComposingKeyEvent({ ...baseEvent, isComposing: true })).toBe(true);
  });
  it('legacy keyCode 229 blocks', () => {
    expect(isImeComposingKeyEvent({ ...baseEvent, keyCode: 229 })).toBe(true);
  });
  it('plain Enter does not compose-block', () => {
    expect(isImeComposingKeyEvent(baseEvent)).toBe(false);
  });
});

describe('M2-WI4 — keymap guard: modifiers', () => {
  it('ctrl/meta/alt block', () => {
    expect(hasModifierKeys({ ...baseEvent, ctrlKey: true })).toBe(true);
    expect(hasModifierKeys({ ...baseEvent, metaKey: true })).toBe(true);
    expect(hasModifierKeys({ ...baseEvent, altKey: true })).toBe(true);
  });
  it('shift is opt-in', () => {
    expect(hasModifierKeys({ ...baseEvent, shiftKey: true })).toBe(false);
    expect(hasModifierKeys({ ...baseEvent, shiftKey: true }, { includeShift: true })).toBe(true);
  });
});

describe('M2-WI4 — keymap guard: targets', () => {
  const target = (overrides: Record<string, unknown>) =>
    ({
      tagName: 'DIV',
      getAttribute: () => null,
      ...overrides,
    }) as never;

  it('input/textarea/select/contenteditable are editable', () => {
    expect(isEditableKeyTarget(target({ tagName: 'INPUT' }))).toBe(true);
    expect(isEditableKeyTarget(target({ tagName: 'TEXTAREA' }))).toBe(true);
    expect(isEditableKeyTarget(target({ tagName: 'SELECT' }))).toBe(true);
    expect(isEditableKeyTarget(target({ isContentEditable: true }))).toBe(true);
    expect(isEditableKeyTarget(target({ getAttribute: (n: string) => (n === 'contenteditable' ? 'true' : null) }))).toBe(true);
    expect(isEditableKeyTarget(target({}))).toBe(false);
  });

  it('button / a[href] / [role=button] are activating', () => {
    expect(isActivatingKeyTarget(target({ tagName: 'BUTTON' }))).toBe(true);
    expect(isActivatingKeyTarget(target({ tagName: 'A', getAttribute: (n: string) => (n === 'href' ? '#' : null) }))).toBe(true);
    expect(isActivatingKeyTarget(target({ tagName: 'A' }))).toBe(false);
    expect(isActivatingKeyTarget(target({ getAttribute: (n: string) => (n === 'role' ? 'button' : null) }))).toBe(true);
    expect(isActivatingKeyTarget(target({}))).toBe(false);
  });
});

describe('M2-WI4 — keymap guard: composite Enter submit guard', () => {
  const div = { tagName: 'DIV', getAttribute: () => null } as never;

  it('plain Enter on a neutral target is allowed', () => {
    expect(isEnterSubmitGuardBlocked(baseEvent, div)).toBe(false);
  });

  it('four key classes block: IME / modifier / editable target / activating target', () => {
    expect(isEnterSubmitGuardBlocked({ ...baseEvent, isComposing: true }, div)).toBe(true);
    expect(isEnterSubmitGuardBlocked({ ...baseEvent, keyCode: 229 }, div)).toBe(true);
    expect(isEnterSubmitGuardBlocked({ ...baseEvent, ctrlKey: true }, div)).toBe(true);
    expect(isEnterSubmitGuardBlocked(baseEvent, { tagName: 'TEXTAREA' } as never)).toBe(true);
    expect(isEnterSubmitGuardBlocked(baseEvent, { tagName: 'BUTTON' } as never)).toBe(true);
  });

  it('non-Enter keys and defaultPrevented events block', () => {
    expect(isEnterSubmitGuardBlocked({ key: 'a' }, div)).toBe(true);
    expect(isEnterSubmitGuardBlocked({ ...baseEvent, defaultPrevented: true }, div)).toBe(true);
  });

  it('allowEditableTarget opts in to Enter-from-input submits', () => {
    expect(
      isEnterSubmitGuardBlocked(baseEvent, { tagName: 'INPUT' } as never, { allowEditableTarget: true }),
    ).toBe(false);
  });
});
