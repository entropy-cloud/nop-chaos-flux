import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { numberAdapter, type RendererComponentProps } from '@nop-chaos/flux-core';
import { resolveFieldFrameErrorRefs } from '@nop-chaos/flux-react';
import { useStandardFieldHandle } from '../use-standard-field-handle.js';
import { t } from '@nop-chaos/flux-i18n';
import { Button, cn, Input, useIsMobile } from '@nop-chaos/ui';
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import { useFormFieldFromProps } from '../field-utils.js';
import type { InputNumberSchema } from '../schemas.js';
import { scrollRefIntoViewOnMobile, type InputModeValue } from './mobile-touch-utils.js';

const numericAdapter = numberAdapter();
const INPUT_NUMBER_METHODS = ['clear', 'reset', 'focus'] as const;

const LONG_PRESS_INITIAL_DELAY_MS = 400;
const LONG_PRESS_REPEAT_INTERVAL_MS = 80;

function clamp(value: number, min: number | undefined, max: number | undefined): number {
  let result = value;
  if (min !== undefined && result < min) result = min;
  if (max !== undefined && result > max) result = max;
  return result;
}

function applyPrecision(value: number, precision: number | undefined, mode?: 'round' | 'truncate' | 'ceil' | 'floor'): number {
  if (precision === undefined || precision < 0) return value;
  const factor = Math.pow(10, precision);
  const scaled = value * factor;
  let rounded: number;
  switch (mode) {
    case 'truncate':
      rounded = scaled < 0 ? Math.ceil(scaled) : Math.floor(scaled);
      break;
    case 'ceil':
      rounded = Math.ceil(scaled);
      break;
    case 'floor':
      rounded = Math.floor(scaled);
      break;
    case 'round':
    default:
      rounded = Math.round(scaled);
      break;
  }
  return rounded / factor;
}

export function InputNumberRenderer(props: RendererComponentProps<InputNumberSchema>) {
  const name = String(props.props.name ?? '');
  const isMobile = useIsMobile();
  const min = typeof props.props.min === 'number' ? props.props.min : undefined;
  const max = typeof props.props.max === 'number' ? props.props.max : undefined;
  const step = typeof props.props.step === 'number' ? props.props.step : 1;
  const precision = typeof props.props.precision === 'number' ? props.props.precision : undefined;
  const precisionMode = props.props.precisionMode as 'round' | 'truncate' | 'ceil' | 'floor' | undefined;
  const prefix = typeof props.props.prefix === 'string' ? props.props.prefix : undefined;
  const suffix = typeof props.props.suffix === 'string' ? props.props.suffix : undefined;
  const showStepper = props.props.showStepper !== false;
  const keyboard = props.props.keyboard !== false;

  const { value, handlers, presentation } = useFormFieldFromProps(props, {
    adapter: numericAdapter,
  });

  const numericValue = value as number | undefined;
  const errorId = name ? `${name}-error` : undefined;
  const inputMode: InputModeValue =
    typeof props.props.inputMode === 'string' && props.props.inputMode.length > 0
      ? (props.props.inputMode as InputModeValue)
      : 'decimal';
  // FieldFrame injects the instance-unique error/hint/description reference
  // list (its error element id is cid-suffixed, not `${name}-error`). Prefer
  // the injected chain; the local fallback only covers bare harnesses.
  const { describedBy, errorMessageId } = resolveFieldFrameErrorRefs(props, {
    errorId,
    showError: presentation.showError,
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const initialValueRef = useRef<number | undefined>(numericValue);
  const latestValueRef = useRef<number | undefined>(numericValue);
  // [P2-15] display/commit decoupling: while the user is typing, the input
  // shows this draft verbatim (including badInput intermediates like '12e');
  // the stored value only moves on a valid parse or an explicit clear. `null`
  // = mirror the stored value.
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    latestValueRef.current = numericValue;
  }, [numericValue]);

  const longPressInitialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressIntervalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const steppedViaLongPressRef = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressInitialTimerRef.current) {
        clearTimeout(longPressInitialTimerRef.current);
        longPressInitialTimerRef.current = null;
      }
      if (longPressIntervalTimerRef.current) {
        clearInterval(longPressIntervalTimerRef.current);
        longPressIntervalTimerRef.current = null;
      }
    };
  }, []);

  useStandardFieldHandle({
    id: props.id,
    name,
    type: 'input-number',
    cid: props.meta.cid,
    methods: INPUT_NUMBER_METHODS,
    getFocusTarget: () => inputRef.current,
    interactive: presentation.interactive,
    visible: props.meta.visible !== false,
    clearValue: () => handlers.onChange(undefined),
    resetValue: () => {
      handlers.onChange(initialValueRef.current);
      return { fellBackToDefault: initialValueRef.current === undefined };
    },
  });

  function handleBlur() {
    cancelLongPress();
    setDraft(null);
    if (numericValue !== undefined) {
      const clamped = clamp(numericValue, min, max);
      const withPrecision = applyPrecision(clamped, precision, precisionMode);
      if (withPrecision !== numericValue) {
        handlers.onChange(withPrecision);
      }
    }
    handlers.onBlur();
  }

  function commitStep(direction: 1 | -1): boolean {
    if (!presentation.interactive) {
      return false;
    }

    const current = latestValueRef.current ?? 0;
    let next = current + direction * step;
    next = clamp(next, min, max);
    next = applyPrecision(next, precision, precisionMode);

    if (next === current) {
      return false;
    }

    latestValueRef.current = next;
    setDraft(null);
    handlers.onChange(next);
    return true;
  }

  function handleStep(direction: 1 | -1) {
    commitStep(direction);
  }

  function cancelLongPress() {
    if (longPressInitialTimerRef.current) {
      clearTimeout(longPressInitialTimerRef.current);
      longPressInitialTimerRef.current = null;
    }
    if (longPressIntervalTimerRef.current) {
      clearInterval(longPressIntervalTimerRef.current);
      longPressIntervalTimerRef.current = null;
    }
  }

  function startLongPress(direction: 1 | -1) {
    steppedViaLongPressRef.current = false;
    cancelLongPress();

    longPressInitialTimerRef.current = setTimeout(() => {
      longPressInitialTimerRef.current = null;
      if (!commitStep(direction)) {
        return;
      }
      steppedViaLongPressRef.current = true;

      longPressIntervalTimerRef.current = setInterval(() => {
        if (!commitStep(direction)) {
          if (longPressIntervalTimerRef.current) {
            clearInterval(longPressIntervalTimerRef.current);
            longPressIntervalTimerRef.current = null;
          }
        }
      }, LONG_PRESS_REPEAT_INTERVAL_MS);
    }, LONG_PRESS_INITIAL_DELAY_MS);
  }

  function handleStepperPointerDown(direction: 1 | -1, event: ReactPointerEvent<HTMLButtonElement>) {
    if (!presentation.interactive) {
      return;
    }
    event.preventDefault();
    startLongPress(direction);
  }

  function handleStepperPointerUp() {
    cancelLongPress();
  }

  function handleStepperClick(direction: 1 | -1) {
    if (steppedViaLongPressRef.current) {
      steppedViaLongPressRef.current = false;
      return;
    }
    handleStep(direction);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!keyboard) return;
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      handleStep(1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      handleStep(-1);
    }
  }

  // [G2-视角4-01] the stepper rail (now a horizontal 24×24 pair, arm7 R4)
  // occupies right-1 + 2×w-6 ≈ 3.25rem from the right edge; a suffix pinned at
  // right-3 (0.75rem) rendered underneath it. Park the suffix past the rail
  // (right-14 = 3.5rem) when both are shown, and derive the input padding from
  // the outermost overlay instead of stacking overwriting paddingRight
  // declarations.
  const suffixOffsetClass = showStepper ? 'right-14' : 'right-3';
  // P2 e2e control-adjacency (2026-12-30): the rail moved from an absolute
  // overlay to an in-flow sibling with a 4px gap — the input's rect no longer
  // overlaps the stepper buttons and the two buttons no longer touch, so the
  // adjacency scanner contract (overlap>6px / flex gap<4px) holds without a
  // padding reservation.
  const inputPaddingRight = showStepper ? undefined : suffix ? '2rem' : undefined;

  return (
    <div
      className={cn('nop-input-number', props.meta.className)}
    >
      <div className="relative flex items-center gap-1">
        {prefix ? (
          <span data-slot="prefix" className="pointer-events-none absolute left-3 text-sm text-muted-foreground">
            {prefix}
          </span>
        ) : null}
        <Input
          ref={inputRef}
          type="number"
          inputMode={inputMode}
          id={name ? `${name}-control` : undefined}
          name={name || undefined}
          value={draft ?? (numericValue !== undefined ? numericValue : '')}
          disabled={presentation.effectiveDisabled}
          readOnly={presentation.readOnly}
          aria-label={String((props.props.label ?? name) || '') || undefined}
          aria-required={props.props.required ? true : undefined}
          aria-invalid={presentation.showError ? true : undefined}
          aria-describedby={presentation.showError ? describedBy : undefined}
          aria-errormessage={errorMessageId}
          placeholder={props.props.placeholder ? String(props.props.placeholder) : undefined}
          min={min}
          max={max}
          step={step}
          style={{
            ...(prefix ? { paddingLeft: '2rem' } : {}),
            ...(inputPaddingRight ? { paddingRight: inputPaddingRight } : {}),
          }}
          onFocus={() => {
            handlers.onFocus();
            scrollRefIntoViewOnMobile(isMobile, inputRef);
          }}
          onChange={(event) => {
            const raw = event.target.value;
            // [P2-15] the draft keeps the user's in-progress text visible
            // (no controlled snap-back); the stored value moves only below.
            setDraft(raw);
            if (raw === '') {
              // A badInput intermediate (e.g. a lone '-' in browsers) also
              // reports '' — it must not wipe the stored value; only an
              // explicit clear commits undefined.
              const badInput = (event.target as HTMLInputElement).validity?.badInput === true;
              if (!badInput) {
                handlers.onChange(undefined);
              }
              return;
            }
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
              handlers.onChange(parsed);
            }
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
        />
        {suffix ? (
          <span
            data-slot="suffix"
            className={cn('pointer-events-none absolute text-sm text-muted-foreground', suffixOffsetClass)}
          >
            {suffix}
          </span>
        ) : null}
        {showStepper ? (
          // P1-MA3.1b-002 / MA31a-A3-009 (arm7 R4): the stepper buttons were
          // 24×16 (short side < WCAG 2.5.8 24px minimum). Horizontal 24×24
          // pair fits the 32px control height; the rail/reserved padding
          // below stays in sync.
          <span data-slot="stepper" className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              data-slot="stepper-increase"
              aria-label={t('flux.common.increase')}
              variant="ghost"
              size="icon-xs"
              className="h-6 w-6 rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              disabled={!presentation.interactive}
              onPointerDown={(event) => handleStepperPointerDown(1, event)}
              onPointerUp={handleStepperPointerUp}
              onPointerLeave={handleStepperPointerUp}
              onClick={() => handleStepperClick(1)}
            >
              <ChevronUpIcon className="size-3" />
            </Button>
            <Button
              type="button"
              data-slot="stepper-decrease"
              aria-label={t('flux.common.decrease')}
              variant="ghost"
              size="icon-xs"
              className="h-6 w-6 rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              disabled={!presentation.interactive}
              onPointerDown={(event) => handleStepperPointerDown(-1, event)}
              onPointerUp={handleStepperPointerUp}
              onPointerLeave={handleStepperPointerUp}
              onClick={() => handleStepperClick(-1)}
            >
              <ChevronDownIcon className="size-3" />
            </Button>
          </span>
        ) : null}
      </div>
    </div>
  );
}
