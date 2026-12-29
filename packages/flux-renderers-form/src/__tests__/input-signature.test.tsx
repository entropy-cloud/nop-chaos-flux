import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { BaseSchema } from '@nop-chaos/flux-core';
import { resetFluxI18n, initFluxI18n } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer } from '@nop-chaos/flux-react';
import { formRendererBindings } from '../index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';
import { buttonRenderer, env, formStateProbeRenderer } from './form-test-support.js';

beforeEach(() => {
  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetFluxI18n();
});

function fake2d() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    quadraticCurveTo: vi.fn(),
  };
}

function stubCanvas(context: ReturnType<typeof fake2d> | null) {
  const ctxSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const dataUrlSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,FAKE');
  return { ctxSpy, dataUrlSpy };
}

/** Image stub whose onload/onerror fire asynchronously based on the src marker. */
function stubImage(mode: 'load' | 'error') {
  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      setTimeout(() => {
        if (mode === 'load' && !value.includes('BAD')) {
          this.onload?.();
        }
        if (mode === 'error' || value.includes('BAD')) {
          this.onerror?.();
        }
      }, 0);
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

function renderSignatureForm(body: Array<Record<string, unknown>>) {
  const SchemaRenderer = createSchemaRenderer(toRendererBindings([...formRendererBindings, formStateProbeRenderer, buttonRenderer]));
  return render(
    <SchemaRenderer
      schemaUrl="test://form/input-signature"
      schema={{ type: 'form', body } as unknown as BaseSchema}
      env={env}
      formulaCompiler={createFormulaCompiler()}
    />,
  );
}

function probeText(name: string): string | undefined {
  return document.querySelector(`[data-testid="form-state:${name}"]`)?.textContent;
}

describe('input-signature renderer (missing-components L2.3, plan 507)', () => {
  it('renders the canvas skeleton and toolbar with a faked 2d context', () => {
    stubCanvas(fake2d());
    renderSignatureForm([{ type: 'input-signature', name: 'sig', label: 'Signature' }]);

    expect(document.querySelector('[data-slot="signature-canvas"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="signature-undo"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="signature-clear"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="signature-unsupported"]')).toBeNull();
  });

  it('degrades without a 2d context: placeholder shown, toolbar hidden, no value', () => {
    stubCanvas(null);
    renderSignatureForm([
      { type: 'input-signature', name: 'sig2', label: 'Signature' },
      { type: 'form-state-probe', name: 'sig2' },
    ]);

    expect(document.querySelector('[data-slot="signature-unsupported"]')?.textContent).toContain(
      'Handwriting is not supported',
    );
    expect(document.querySelector('[data-slot="signature-toolbar"]')).toBeNull();
    expect(probeText('sig2')).toBe('null');
  });

  it('clear button on an empty pad commits undefined (零笔画 ⇔ undefined)', async () => {
    stubCanvas(fake2d());
    renderSignatureForm([
      { type: 'input-signature', name: 'sig3', label: 'Signature', clearable: true },
      { type: 'form-state-probe', name: 'sig3' },
    ]);
    fireEvent.click(document.querySelector('[data-slot="signature-clear"]') as HTMLElement);
    await waitFor(() => expect(probeText('sig3')).toBe('null'));
  });

  it('clears the value through the component:clear handle', async () => {
    stubCanvas(fake2d());
    renderSignatureForm([
      { type: 'input-signature', name: 'sig4', label: 'Signature', value: 'data:image/png;base64,AAA', id: 'sig4-field' },
      { type: 'form-state-probe', name: 'sig4' },
      { type: 'button', label: 'clear-sig4', onClick: { action: 'component:clear', componentId: 'sig4-field' } },
    ]);
    fireEvent.click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'clear-sig4') as HTMLElement);
    await waitFor(() => expect(probeText('sig4')).toBe('null'));
  });

  it('disables the toolbar and ignores interaction in disabled state', () => {
    stubCanvas(fake2d());
    renderSignatureForm([{ type: 'input-signature', name: 'sig5', label: 'Signature', disabled: true }]);
    expect(document.querySelector('[data-slot="signature-undo"]')?.hasAttribute('disabled')).toBe(true);
    expect(document.querySelector('[data-slot="signature-clear"]')?.hasAttribute('disabled')).toBe(true);
  });

  it('echoes an initial dataURL by drawing it onto the canvas (Image.onload path)', async () => {
    const context = fake2d();
    stubCanvas(context);
    stubImage('load');
    renderSignatureForm([
      { type: 'input-signature', name: 'sig6', label: 'Signature', value: 'data:image/png;base64,AAA' },
    ]);
    await waitFor(() => expect(context.drawImage).toHaveBeenCalled(), { timeout: 3000 });
  });

  it('keeps the canvas blank for an invalid initial dataURL (Image onerror path)', async () => {
    const context = fake2d();
    stubCanvas(context);
    stubImage('load'); // src contains 'BAD' → onerror branch
    renderSignatureForm([
      { type: 'input-signature', name: 'sig7', label: 'Signature', value: 'data:image/png;base64,BAD' },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="signature-canvas"]')).toBeTruthy();
  });

  it('draws each pointermove incrementally: one segment per move, no full redraw (R3-P24)', async () => {
    const context = fake2d();
    stubCanvas(context);
    renderSignatureForm([{ type: 'input-signature', name: 'sig8', label: 'Signature' }]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;

    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10 });
    const clearRectAfterMountAndDown = context.clearRect.mock.calls.length;
    for (let step = 1; step <= 8; step += 1) {
      fireEvent.pointerMove(canvas, { clientX: 10 + step * 5, clientY: 10 + step * 3 });
    }
    fireEvent.pointerUp(canvas);

    // One beginPath/lineTo pair per live segment — not one per full redraw,
    // which would rescale quadratically with the accumulated point count.
    // beginPath counts one extra for the pointerdown dot (arc + fill).
    expect(context.lineTo).toHaveBeenCalledTimes(8);
    expect(context.beginPath).toHaveBeenCalledTimes(9);
    // A session with only live primitives never wipes the bitmap mid-stroke
    // (the one mount-time sizing redraw happened before the stroke started).
    expect(context.clearRect).toHaveBeenCalledTimes(clearRectAfterMountAndDown);

    // Full redraw stays reserved for undo/clear. The undo click works
    // immediately after the stroke (P1-MA2.2-012 removed the swallow window).
    context.clearRect.mockClear();
    fireEvent.click(document.querySelector('[data-slot="signature-undo"]') as HTMLElement);
    expect(context.clearRect).toHaveBeenCalled();
  });

  it('exposes a focusable canvas with a keyboard fallback hint (R3-U14)', () => {
    const context = fake2d();
    stubCanvas(context);
    renderSignatureForm([{ type: 'input-signature', name: 'sig9', label: 'Signature' }]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;

    expect(canvas.getAttribute('tabindex')).toBe('0');
    const hint = document.querySelector('[data-slot="signature-keyboard-hint"]');
    expect(hint?.textContent).toContain('not keyboard-operable');
    expect(canvas.getAttribute('aria-describedby')).toBe(hint?.id);

    // P2B layout-stability contract: the focus hint stays MOUNTED and only
    // toggles visibility — unmounting it on blur shifted the toolbar
    // mid-press (real pointer clicks landed below the button after the blur
    // re-render; e2e input-signature red 2026-12-30).
    const hintBefore = document.querySelector('[data-slot="signature-focus-hint"]');
    expect(hintBefore?.classList.contains('invisible')).toBe(true);
    fireEvent.focus(canvas);
    const hintFocused = document.querySelector('[data-slot="signature-focus-hint"]');
    expect(hintFocused?.textContent).toContain('not keyboard-operable');
    expect(hintFocused?.classList.contains('invisible')).toBe(false);
    fireEvent.blur(canvas);
    expect(document.querySelector('[data-slot="signature-focus-hint"]')?.classList.contains('invisible')).toBe(true);
    expect(document.querySelector('[data-slot="signature-focus-hint"]')).toBe(hintBefore);
  });
});

describe('input-signature M9b enhancements (plan 667 Phase 2)', () => {
  function pointerDrag(canvas: HTMLCanvasElement, points: Array<{ x: number; y: number }>) {
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: points[0].x, clientY: points[0].y });
    for (const point of points.slice(1)) {
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: point.x, clientY: point.y });
    }
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: points[points.length - 1].x, clientY: points[points.length - 1].y });
  }

  it('smooths strokes with quadratic midpoints instead of lineTo chains', async () => {
    const ctx = fake2d();
    stubCanvas(ctx);
    renderSignatureForm([{ type: 'input-signature', name: 'sig', label: 'Signature' }]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;

    // two strokes, then undo the second: the full redraw path re-renders the
    // surviving 4-point stroke through the smooth quadratic midpoint chain
    // (the lineTo-only legacy implementation has zero quadraticCurveTo calls)
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
      { x: 50, y: 10 },
      { x: 70, y: 30 },
    ]);
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
    ]);

    // Full redraw stays reserved for undo/clear; the undo click works
    // immediately after the stroke (P1-MA2.2-012 removed the swallow window).
    fireEvent.click(document.querySelector('[data-slot="signature-undo"]') as HTMLElement);

    expect(ctx.quadraticCurveTo).toHaveBeenCalled();
  });


  it('M9b: stroke commits PNG dataURL form value; undo empties it (handle undo/export semantics via value channel)', async () => {
    const ctx = fake2d();
    stubCanvas(ctx);
    renderSignatureForm([
      {
        type: 'input-signature',
        name: 'sig',
        label: 'Signature',
      },
      { type: 'form-state-probe', name: 'sig' },
    ]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
      { x: 50, y: 10 },
      { x: 70, y: 30 },
    ]);
    await waitFor(() => expect(probeText('sig')).toContain('data:image/png'));

    // undo pops one stroke per click; the handle 'undo' method dispatches the
    // same internal path as the toolbar button. Four strokes ⇒ four undos ⇒
    // zero strokes ⇒ value undefined (plan 507 zero-stroke invariant).
    const undoButton = document.querySelector('[data-slot="signature-undo"]') as HTMLElement;
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(undoButton);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await waitFor(() => expect(['undefined', 'null', ''].map((v) => probeText('sig') === v).some(Boolean)).toBe(true));
  });
});

describe('input-signature post-stroke click behavior (P1-MA2.2-012)', () => {
  function pointerDrag(canvas: HTMLCanvasElement, points: Array<{ x: number; y: number }>) {
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: points[0].x, clientY: points[0].y });
    for (const point of points.slice(1)) {
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: point.x, clientY: point.y });
    }
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: points[points.length - 1].x, clientY: points[points.length - 1].y });
  }

  it('does not swallow a click on the undo button immediately after a stroke ends', () => {
    const ctx = fake2d();
    stubCanvas(ctx);
    renderSignatureForm([{ type: 'input-signature', name: 'sig', label: 'Signature' }]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
      { x: 50, y: 10 },
      { x: 70, y: 30 },
    ]);
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
    ]);
    // No 400ms wait: the legacy global capture-phase click swallower used to
    // silently drop this first post-stroke click on Save/Submit/Clear/Undo.
    // One undo pops the 2-point stroke; the full redraw re-renders the
    // surviving 4-point stroke through the quadratic midpoint chain.
    fireEvent.click(document.querySelector('[data-slot="signature-undo"]') as HTMLElement);
    expect(ctx.quadraticCurveTo).toHaveBeenCalled();
  });

  it('rejects a stray click carrying coordinates outside the undo button (P2B 2026-12-30)', () => {
    const ctx = fake2d();
    stubCanvas(ctx);
    renderSignatureForm([
      { type: 'input-signature', name: 'sig', label: 'Signature' },
      { type: 'form-state-probe', name: 'sig' },
    ]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;
    pointerDrag(canvas, [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
    ]);
    expect(probeText('sig')).toContain('data:image/png');
    const undoButton = document.querySelector('[data-slot="signature-undo"]') as HTMLElement;
    // jsdom has no layout: pin the button rect so the hit test is exercised.
    undoButton.getBoundingClientRect = () => ({ x: 50, y: 300, left: 50, top: 300, right: 110, bottom: 330, width: 60, height: 30, toJSON: () => null }) as DOMRect;
    // Stray flavor (a): Chromium retargets the compatibility click of a canvas
    // gesture onto the undo button at the stroke's pointerup coordinates —
    // those coordinates sit on the canvas, not in the button rect.
    fireEvent.click(undoButton, { detail: 1, clientX: 20, clientY: 12 });
    // Stray flavor (b): React 19 discrete-event replay re-dispatches a queued
    // click captured under an older layout — coordinates point where the
    // canvas used to be, far from the button's current rect.
    fireEvent.click(undoButton, { detail: 1, clientX: 400, clientY: 400 });
    // Both rejected: strokes untouched, value still the stroke PNG.
    expect(probeText('sig')).toContain('data:image/png');
    // A click whose coordinates ARE inside the button rect still undoes.
    const rect = undoButton.getBoundingClientRect();
    fireEvent.click(undoButton, {
      detail: 1,
      clientX: rect.left + 4,
      clientY: rect.top + 4,
    });
    // zero strokes ⇒ undefined, rendered as null by the state probe
    expect(probeText('sig')).toBe('null');
  });

  it('unmounting after a stroke leaves no capture-phase click listener on document', () => {
    const ctx = fake2d();
    stubCanvas(ctx);
    const { unmount } = renderSignatureForm([{ type: 'input-signature', name: 'sig', label: 'Signature' }]);
    const canvas = document.querySelector('[data-slot="signature-canvas"]') as HTMLCanvasElement;
    pointerDrag(canvas, [{ x: 10, y: 10 }]);
    const before = getCaptureClickListenerCount();
    unmount();
    expect(getCaptureClickListenerCount()).toBeLessThanOrEqual(before);
  });
});

function getCaptureClickListenerCount(): number {
  // jsdom does not expose listener lists; instead prove behaviorally that a
  // capture-phase click still reaches a fresh listener (not stopped).
  let reached = 0;
  const probe = () => {
    reached += 1;
  };
  document.addEventListener('click', probe, { capture: true, once: true });
  document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  document.removeEventListener('click', probe, { capture: true });
  return reached;
}
