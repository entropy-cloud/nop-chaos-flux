import { startTransition, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { stringAdapter, type RendererComponentProps } from '@nop-chaos/flux-core';
import { useStandardFieldHandle } from '../use-standard-field-handle.js';
import { Button, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { useFormFieldFromProps } from '../field-utils.js';
import type { InputSignatureSchema } from '../schemas-signature.js';

interface StrokePoint {
  x: number;
  y: number;
}

const STRING_ADAPTER = stringAdapter();
// plan 667 M9b: `undo` pops the stroke stack; `export` returns the current
// PNG data URL (undefined when the canvas is empty).
const SIGNATURE_METHODS = ['clear', 'reset', 'undo', 'export'] as const;
const DEFAULT_PEN_COLOR = '#1f2937';
const DEFAULT_PEN_WIDTH = 2;
const DEFAULT_HEIGHT = 160;

/**
 * Handwritten signature field (missing-components L2.3, plan 507). Pointer-
 * event canvas with per-stroke undo; the value is the canvas bitmap as a PNG
 * data URL, and the zero-stroke state is always `undefined` (plan 507 值语义
 * 不变式). Bitmap geometry = container CSS width × `height` × devicePixelRatio
 * with CSS→bitmap coordinate scaling on input.
 */
export function InputSignatureRenderer(props: RendererComponentProps<InputSignatureSchema>) {
  const name = String(props.props.name ?? '');
  const penColor = typeof props.props.penColor === 'string' ? props.props.penColor : DEFAULT_PEN_COLOR;
  const penWidth = typeof props.props.penWidth === 'number' && props.props.penWidth > 0 ? props.props.penWidth : DEFAULT_PEN_WIDTH;
  const height = typeof props.props.height === 'number' && props.props.height > 0 ? props.props.height : DEFAULT_HEIGHT;
  const backgroundColor = typeof props.props.backgroundColor === 'string' ? props.props.backgroundColor : '#ffffff';
  const clearable = props.props.clearable !== false;

  const { value, handlers, presentation } = useFormFieldFromProps(props, {
    adapter: STRING_ADAPTER,
  });

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const drawingRef = useRef(false);
  const lastCommittedRef = useRef<string | undefined>(undefined);
  const [hasContext, setHasContext] = useState(false);
  const [canvasFocused, setCanvasFocused] = useState(false);
  const keyboardHintId = useId();
  const interactiveRef = useRef(true);
  useEffect(() => {
    interactiveRef.current = presentation.interactive;
  }, [presentation.interactive]);

  const commit = useCallback(() => {
    const canvas = canvasRef.current;
    const strokes = strokesRef.current;
    const next = strokes.length === 0 ? undefined : (canvas?.toDataURL('image/png') ?? undefined);
    lastCommittedRef.current = next;
    handlers.onChange(next);
  }, [handlers]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) {
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr(), dpr());
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) {
        continue;
      }
      if (stroke.length === 1) {
        // A tap is a dot: degenerate zero-length segments render nothing.
        drawDotOn(ctx, stroke[0], penWidth, penColor);
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      // plan 667 M9b: quadratic midpoint smoothing — each segment curves to
      // the real point, using the midpoint of the previous/next pair as the
      // control anchor, replacing the jagged lineTo chain.
      for (let i = 1; i < stroke.length - 1; i += 1) {
        const midX = (stroke[i].x + stroke[i + 1].x) / 2;
        const midY = (stroke[i].y + stroke[i + 1].y) / 2;
        ctx.quadraticCurveTo(stroke[i].x, stroke[i].y, midX, midY);
      }
      ctx.lineTo(stroke[stroke.length - 1].x, stroke[stroke.length - 1].y);
      ctx.stroke();
    }
    ctx.restore();
  }, [penColor, penWidth]);

  // Live-stroke primitives paint only the newest segment/dot onto the existing
  // bitmap, keeping a pointer session O(points) instead of O(points²) full
  // redraws. Full redraw stays reserved for undo/clear/resize/echo paths.
  const drawDot = useCallback(
    (point: StrokePoint) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!ctx || !canvas) {
        return;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr(), dpr());
      drawDotOn(ctx, point, penWidth, penColor);
      ctx.restore();
    },
    [penColor, penWidth],
  );

  const drawSegment = useCallback(
    (from: StrokePoint, to: StrokePoint) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!ctx || !canvas || (from.x === to.x && from.y === to.y)) {
        return;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr(), dpr());
      ctx.strokeStyle = penColor;
      ctx.lineWidth = penWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.restore();
    },
    [penColor, penWidth],
  );

  // Canvas sizing runs once: a later re-run would re-assign canvas.width and
  // wipe committed ink (the ref-held strokes would no longer match the bitmap).
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      startTransition(() => setHasContext(false));
      return;
    }
    initializedRef.current = true;
    startTransition(() => setHasContext(true));
    const width = wrapperRef.current?.clientWidth ?? 320;
    canvas.width = Math.max(1, Math.floor(width * dpr()));
    canvas.height = Math.max(1, Math.floor(height * dpr()));
    redraw();
  }, [height, redraw]);

  // External value (form init / cross-page restore): decode and echo onto the
  // canvas. Our own commits are recognized and skipped. Invalid data URLs hit
  // onerror → blank canvas, value preserved (plan 507 signature-invalid-echo).
  useEffect(() => {
    // stringAdapter reads an unset form value as '' — only a non-empty,
    // externally-supplied dataURL triggers the echo draw.
    if (!value || value === lastCommittedRef.current) {
      return;
    }
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!ctx || !canvas) {
        return;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(image, 0, 0);
      ctx.restore();
      strokesRef.current = [];
    };
    image.onerror = () => {
      /* keep the raw value echoed on the trigger; canvas stays blank */
    };
    image.src = String(value);
  }, [value]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasContext) {
      return;
    }
    const pointerPos = (event: PointerEvent): StrokePoint => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!interactiveRef.current) {
        return;
      }
      // Canceling pointerdown suppresses the compatibility mouse/click
      // synthesis, so a stroke-finish layout shift can never drop a stray
      // click onto the toolbar buttons under the pointer.
      event.preventDefault();
      drawingRef.current = true;
      strokesRef.current.push([pointerPos(event)]);
      drawDot(strokesRef.current[strokesRef.current.length - 1]![0]);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!drawingRef.current) {
        return;
      }
      const stroke = strokesRef.current[strokesRef.current.length - 1];
      if (!stroke) {
        return;
      }
      const from = stroke[stroke.length - 1]!;
      const to = pointerPos(event);
      stroke.push(to);
      drawSegment(from, to);
    };
    const finishStroke = () => {
      if (!drawingRef.current) {
        return;
      }
      drawingRef.current = false;
      commit();
      // P1-MA2.2-012: `preventDefault()` on pointerdown already suppresses the
      // compatibility click synthesis, so no post-stroke stray click exists and
      // the legacy 400ms global capture-phase `document` click swallower
      // (which leaked listeners/timers and swallowed real toolbar clicks) is
      // intentionally gone.
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
    canvas.addEventListener('pointerleave', finishStroke);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', finishStroke);
      canvas.removeEventListener('pointercancel', finishStroke);
      canvas.removeEventListener('pointerleave', finishStroke);
    };
  }, [commit, hasContext, drawDot, drawSegment]);

  const undo = () => {
    if (!presentation.interactive || !hasContext) {
      return;
    }
    strokesRef.current.pop();
    redraw();
    commit();
  };

  const clear = () => {
    if (!presentation.interactive) {
      return;
    }
    strokesRef.current = [];
    redraw();
    commit();
  };

  // P2B regression fix (e2e input-signature red, 2026-12-30): real-pointer
  // strokes on the canvas are followed by a stray trusted `click` retargeted
  // onto the first toolbar button (observed live: click at the stroke's
  // pointerup coordinates, isTrusted, Chromium's own hit-test on the canvas,
  // yet event.target = undo button ≤5ms after finishStroke; the stray undo
  // wiped the committed PNG — the "store value reverts to empty + bitmap
  // cleared" red). The stray click always carries coordinates inside the
  // canvas rect — the stroke lives on the canvas and the toolbar sits below
  // it — so toolbar handlers reject pointer clicks whose coordinates point
  // into the canvas ("claims to be on the toolbar, coordinates on the canvas"
  // ⇒ retargeted stray click). Keyboard activation and synthetic `.click()`
  // (both detail === 0) are always accepted. The canvas rect (not the button
  // rect) is the test: the toolbar shifts mid-press when the focus hint
  // inserts/removes on canvas focus/blur, so a button-rect hit test would
  // reject real user clicks.
  const isRealToolbarClick = (
    event: Pick<ReactMouseEvent<HTMLButtonElement>, 'timeStamp' | 'detail' | 'clientX' | 'clientY' | 'currentTarget'>,
  ): boolean => {
    // Keyboard activation and synthetic `.click()` (detail === 0) are always
    // accepted.
    if (event.detail === 0) {
      return true;
    }
    // P2B regression fix (e2e input-signature red, 2026-12-30): canvas
    // gestures are followed by stray trusted clicks that never carry
    // coordinates inside the toolbar button: (a) Chromium retargets a
    // compatibility click onto the first toolbar button at the stroke's
    // pointerup coordinates, and (b) React 19 discrete-event replay
    // re-dispatches queued clicks captured under an older layout, so their
    // clientX/Y point where the canvas used to be. Both flavors can never be
    // a real user click on the pressed button, whose dispatch latency is
    // single-digit ms and whose coordinates sit inside the button rect (the
    // focus hint no longer shifts the toolbar on canvas blur — hint stays
    // mounted, visibility-only). Reject anything else.
    const rect = event.currentTarget.getBoundingClientRect();
    // No layout (jsdom unit tests): rect hit-testing is unavailable — accept.
    if (rect.width === 0 && rect.height === 0) {
      return true;
    }
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  };

  const onUndoClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!isRealToolbarClick(event)) {
      return;
    }
    undo();
  };

  const onClearClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!isRealToolbarClick(event)) {
      return;
    }
    clear();
  };

  useStandardFieldHandle({
    id: props.id,
    name,
    type: 'input-signature',
    cid: props.meta.cid,
    methods: SIGNATURE_METHODS,
    getFocusTarget: () => canvasRef.current ?? wrapperRef.current,
    interactive: presentation.interactive,
    visible: props.meta.visible !== false,
    clearValue: () => {
      strokesRef.current = [];
      redraw();
      commit();
    },
    resetValue: () => {
      handlers.onChange(value);
      return { fellBackToDefault: false };
    },
    undo: () => {
      undo();
    },
    export: () => {
      const canvas = canvasRef.current;
      return strokesRef.current.length === 0
        ? undefined
        : (canvas?.toDataURL('image/png') ?? undefined);
    },
  });

  const disabled = !presentation.interactive;

  return (
    <div
      ref={wrapperRef}
      className={cn('nop-input-signature-field', props.meta.className)}
      data-invalid={presentation.showError ? true : undefined}
      data-unsupported={!hasContext ? true : undefined}
    >
      <div className="relative inline-block w-full" data-slot="signature-canvas-wrap">
        <canvas
          ref={canvasRef}
          data-slot="signature-canvas"
          data-testid={props.meta.testid}
          aria-label={String(props.props.label ?? name) || t('flux.form.signatureAriaLabel')}
          aria-describedby={keyboardHintId}
          tabIndex={disabled ? -1 : 0}
          role="img"
          className="block w-full cursor-crosshair rounded-md border border-input touch-none"
          style={{ height, backgroundColor }}
          onFocus={() => setCanvasFocused(true)}
          onBlur={() => setCanvasFocused(false)}
        />
        <p id={keyboardHintId} className="sr-only" data-slot="signature-keyboard-hint">
          {t('flux.form.signatureKeyboardHint')}
        </p>
        {!hasContext ? (
          <div
            className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
            data-slot="signature-unsupported"
          >
            {t('flux.form.signatureUnsupported')}
          </div>
        ) : null}
        {presentation.readOnly && hasContext ? (
          <div className="absolute inset-0" data-slot="signature-readonly-overlay" />
        ) : null}
      </div>
      {hasContext && !disabled ? (
        // P2B layout-stability fix (e2e input-signature, 2026-12-30): the hint
        // unmounting on canvas blur shifted the toolbar mid-press — the
        // mousedown that focuses a toolbar button blurs the canvas, the hint
        // vanished, and the toolbar moved before the click dispatched (real
        // pointer clicks then landed below the button; the flux-test locator
        // re-aim retry turned one intended undo into two). The hint now stays
        // mounted and only toggles visibility, so focusing/blurring the canvas
        // never moves the toolbar.
        <p
          className={cn('mt-1 text-xs text-muted-foreground', !canvasFocused && 'invisible')}
          data-slot="signature-focus-hint"
        >
          {t('flux.form.signatureKeyboardHint')}
        </p>
      ) : null}
      {hasContext ? (
        <div className="mt-1 flex items-center gap-1" data-slot="signature-toolbar">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-slot="signature-undo"
            disabled={disabled}
            onClick={onUndoClick}
          >
            {t('flux.form.signatureUndo')}
          </Button>
          {clearable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-slot="signature-clear"
              disabled={disabled}
              onClick={onClearClick}
            >
              {t('flux.form.signatureClear')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function dpr(): number {
  return typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
}

function drawDotOn(
  ctx: CanvasRenderingContext2D,
  point: StrokePoint,
  penWidth: number,
  penColor: string,
): void {
  ctx.beginPath();
  ctx.arc(point.x, point.y, penWidth / 2, 0, Math.PI * 2);
  ctx.fillStyle = penColor;
  ctx.fill();
}
