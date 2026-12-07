import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActionSheetSchema, NumberKeyboardSchema, WheelPickerOption } from './schemas.js';
import { ActionSheetRenderer } from './action-sheet.js';
import { NumberKeyboardRenderer } from './number-keyboard.js';
import { createMockRendererProps } from './test-support.js';
import { WheelPickerPopup } from './wheel-picker-popup.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function pressWindowEscape() {
  fireEvent(window, new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

function focusWithin(container: HTMLElement) {
  return container.contains(document.activeElement);
}

describe('mobile overlay semantics (P1-MA2.2-001): dialog role + aria-modal + focus + window Esc', () => {
  it('number-keyboard exposes dialog semantics, moves focus in, closes on window Esc and restores focus', () => {
    const onCancel = vi.fn();
    const props = createMockRendererProps<NumberKeyboardSchema>({
      schema: { type: 'number-keyboard' },
      props: { open: true, testid: 'nk' },
      events: { onCancel: onCancel as never },
    });
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const view = render(<NumberKeyboardRenderer {...props} />);
    const overlay = view.container.querySelector('[data-slot="number-keyboard"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('role')).toBe('dialog');
    expect(overlay.getAttribute('aria-modal')).toBe('true');
    // dead-keyboard idiom must be gone from the mask
    const mask = view.container.querySelector('[data-slot="number-keyboard-mask"]') as HTMLElement;
    expect(mask.getAttribute('role')).toBeNull();
    expect(mask.getAttribute('tabindex')).toBeNull();
    expect(focusWithin(overlay)).toBe(true);

    pressWindowEscape();
    expect(onCancel).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('wheel-picker-popup exposes dialog semantics and closes on window Esc', () => {
    const column: WheelPickerOption[] = [
      { label: 'a', value: 'a' },
      { label: 'b', value: 'b' },
    ];
    const onCancelClick = vi.fn();
    const view = render(
      <WheelPickerPopup
        columns={[column]}
        draft={['a']}
        cid={1}
        onDraftChange={() => {}}
        onConfirmClick={() => {}}
        onCancelClick={onCancelClick}
      />,
    );
    const overlay = view.container.querySelector('[data-slot="wheel-picker-popup"]') as HTMLElement;
    expect(overlay.getAttribute('role')).toBe('dialog');
    expect(overlay.getAttribute('aria-modal')).toBe('true');
    const backdrop = view.container.querySelector('[data-slot="wheel-picker-backdrop"]') as HTMLElement;
    expect(backdrop.getAttribute('role')).toBeNull();
    expect(backdrop.getAttribute('tabindex')).toBeNull();
    expect(focusWithin(overlay)).toBe(true);

    pressWindowEscape();
    expect(onCancelClick).toHaveBeenCalledTimes(1);
  });

  it('action-sheet exposes dialog semantics, closes on window Esc and restores focus to the trigger', async () => {
    const onCancel = vi.fn();
    const onSelect = vi.fn();
    const props = createMockRendererProps<ActionSheetSchema>({
      schema: { type: 'action-sheet' },
      props: {
        items: [
          { label: 'one', value: 1 },
          { label: 'two', value: 2 },
        ],
        testid: 'as',
      },
      events: { onCancel: onCancel as never, onSelect: onSelect as never },
    });
    const view = render(<ActionSheetRenderer {...props} />);
    const triggerBtn = view.container.querySelector(
      '[data-slot="action-sheet-trigger"]',
    ) as HTMLButtonElement;
    triggerBtn.focus();
    fireEvent.click(triggerBtn);
    const overlay = view.container.querySelector('[data-slot="action-sheet-popup"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('role')).toBe('dialog');
    expect(overlay.getAttribute('aria-modal')).toBe('true');
    const mask = view.container.querySelector('[data-slot="action-sheet-mask"]') as HTMLElement;
    expect(mask.getAttribute('role')).toBeNull();
    expect(mask.getAttribute('tabindex')).toBeNull();
    expect(focusWithin(overlay)).toBe(true);

    pressWindowEscape();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).toBeNull();
    expect(document.activeElement).toBe(triggerBtn);
  });

  it('action-sheet keeps focus and Esc suppression when closeOnMask is false (Esc does not close)', () => {
    const onCancel = vi.fn();
    const props = createMockRendererProps<ActionSheetSchema>({
      schema: { type: 'action-sheet' },
      props: {
        items: [{ label: 'one', value: 1 }],
        closeOnMask: false,
        testid: 'as2',
      },
      events: { onCancel: onCancel as never },
    });
    const view = render(<ActionSheetRenderer {...props} />);
    fireEvent.click(view.container.querySelector('[data-slot="action-sheet-trigger"]') as HTMLButtonElement);
    const overlay = view.container.querySelector('[data-slot="action-sheet-popup"]') as HTMLElement;
    expect(overlay.getAttribute('role')).toBe('dialog');
    expect(focusWithin(overlay)).toBe(true);

    pressWindowEscape();
    expect(onCancel).not.toHaveBeenCalled();
    expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).not.toBeNull();
  });

  it('traps Tab within the overlay (focus wraps from last back to first)', () => {
    const onCancel = vi.fn();
    const props = createMockRendererProps<NumberKeyboardSchema>({
      schema: { type: 'number-keyboard' },
      props: { open: true, testid: 'nk' },
      events: { onCancel: onCancel as never },
    });
    const view = render(<NumberKeyboardRenderer {...props} />);
    const overlay = view.container.querySelector('[data-slot="number-keyboard"]') as HTMLElement;
    const keys = [...overlay.querySelectorAll<HTMLButtonElement>('[data-key]')];
    const confirm = overlay.querySelector<HTMLButtonElement>('[data-slot="number-keyboard-confirm"]');
    const last = confirm ?? keys[keys.length - 1];
    (document.activeElement as HTMLElement | null)?.blur?.();
    last.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
    Object.defineProperty(tab, 'shiftKey', { value: false });
    fireEvent(last, tab);
    const first = keys[0];
    expect(document.activeElement).toBe(first);
  });
});
