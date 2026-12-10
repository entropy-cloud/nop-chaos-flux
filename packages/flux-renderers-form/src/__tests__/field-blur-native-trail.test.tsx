import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { createFieldHandlers } from '../index.js';

// IS-form-wizard-002 regression (E3 Wave 9 disclosure): a control focused
// PROGRAMMATICALLY whose React onFocus never fires (base-ui Trigger consumes
// focusin) must still get silent-blur treatment — blur-validation inserted a
// required error mid-press and swallowed the in-flight click on another
// control. The per-element engagement map alone misses this case, so an
// unarmed control defers to the native focus/gesture trail.

afterEach(() => {
  cleanup();
});

function makeForm() {
  return {
    visitField: vi.fn(),
    touchField: vi.fn(),
    validateField: vi.fn(() => undefined),
    validation: undefined,
  };
}

function makeHandlers(form: ReturnType<typeof makeForm>) {
  return createFieldHandlers({
    name: 'role',
    currentForm: form as unknown as import('@nop-chaos/flux-core').FormRuntime,
    currentValidationScope: undefined,
    setValue: () => {},
  });
}

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('field blur native trail (silent blur for unarmed programmatic focus)', () => {
  it('suppresses blur-validation when programmatic focus was never armed and no gesture landed', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const control = document.createElement('button');
    document.body.appendChild(control);

    control.focus(); // native focus capture: trail records programmatic focus
    handlers.onBlur({ target: control });
    await flush();

    expect(form.touchField).not.toHaveBeenCalled();
    expect(form.validateField).not.toHaveBeenCalled();
    control.remove();
  });

  it('suppresses blur-validation when the only gesture after focus landed on ANOTHER control (wizard picker click)', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const control = document.createElement('button');
    const picker = document.createElement('button');
    document.body.append(control, picker);

    control.focus();
    // the in-flight click: pointerdown on the picker trigger, then the blur
    picker.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handlers.onBlur({ target: control });
    await flush();

    expect(form.touchField).not.toHaveBeenCalled();
    expect(form.validateField).not.toHaveBeenCalled();
    control.remove();
    picker.remove();
  });

  it('runs blur-validation when a real gesture landed on the control itself', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const control = document.createElement('button');
    document.body.appendChild(control);

    control.focus();
    control.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handlers.onBlur({ target: control });
    await flush();

    expect(form.touchField).toHaveBeenCalledWith('role');
    expect(form.validateField).toHaveBeenCalledWith('role', 'blur');
    control.remove();
  });

  it('never suppresses for a target the trail never saw focused (unknown stays validate-on-blur)', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const stranger = document.createElement('button');
    document.body.appendChild(stranger);

    // no focus() at all — no trail entry for this element
    handlers.onBlur({ target: stranger });
    await flush();

    expect(form.touchField).toHaveBeenCalledWith('role');
    expect(form.validateField).toHaveBeenCalledWith('role', 'blur');
    stranger.remove();
  });

  it('P1-MA1.4-002: marks armed control engaged when pointerdown precedes focus (real browser click order)', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const input = document.createElement('input');
    const outside = document.createElement('button');
    document.body.append(input, outside);

    // Real browser sequence: pointerdown(input) -> focus(input) -> React onFocus -> pointerdown(outside) -> onBlur
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.focus();
    handlers.onFocus({ target: input });
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handlers.onBlur({ target: input });
    await flush();

    expect(form.touchField).toHaveBeenCalledWith('role');
    expect(form.validateField).toHaveBeenCalledWith('role', 'blur');
    input.remove();
    outside.remove();
  });

  it('P1-MA1.4-002: marks armed control engaged when clicking its associated label before focus', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const label = document.createElement('label');
    const input = document.createElement('input');
    const outside = document.createElement('button');
    input.id = 'role-input-for-label';
    label.setAttribute('for', input.id);
    document.body.append(label, input, outside);

    label.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.focus();
    handlers.onFocus({ target: input });
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handlers.onBlur({ target: input });
    await flush();

    expect(form.touchField).toHaveBeenCalledWith('role');
    expect(form.validateField).toHaveBeenCalledWith('role', 'blur');
    label.remove();
    input.remove();
    outside.remove();
  });

  it('P1-MA1.4-002: keeps silent-blur for programmatic focus even if armed onFocus fires after clicking another button', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const nextBtn = document.createElement('button');
    const input = document.createElement('input');
    const picker = document.createElement('button');
    document.body.append(nextBtn, input, picker);

    // User clicks wizard Next button -> step 2 programmatically focuses input -> user clicks picker
    nextBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.focus();
    handlers.onFocus({ target: input });
    picker.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handlers.onBlur({ target: input });
    await flush();

    expect(form.touchField).not.toHaveBeenCalled();
    expect(form.validateField).not.toHaveBeenCalled();
    nextBtn.remove();
    input.remove();
    picker.remove();
  });

  it('P1-MA1.4-002: does not reuse a consumed pointerdown on a subsequent programmatic refocus', async () => {
    const form = makeForm();
    const handlers = makeHandlers(form);
    const input = document.createElement('input');
    document.body.appendChild(input);

    // First interaction: real click + blur
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.focus();
    handlers.onFocus({ target: input });
    handlers.onBlur({ target: input });
    await flush();
    expect(form.touchField).toHaveBeenCalledTimes(1);

    // Second focus: purely programmatic without any new pointerdown
    input.focus();
    handlers.onFocus({ target: input });
    handlers.onBlur({ target: input });
    await flush();
    expect(form.touchField).toHaveBeenCalledTimes(1);
    input.remove();
  });
});
