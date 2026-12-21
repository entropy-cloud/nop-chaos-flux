import React, { useEffect, useRef, useState } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { isSafeNavigationUrl } from '@nop-chaos/flux-core';
import { useInputComponentHandle } from '@nop-chaos/flux-react';
import {
  Button,
  buttonVariants,
  cn,
  resolveLucideIconStrict,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useIsMobile,
} from '@nop-chaos/ui';
import type { ButtonSchema, CountDownStorage } from './schemas.js';

export type { CountDownStorage };

const BUTTON_METHODS = ['focus'] as const;

type ButtonVariant = NonNullable<ButtonSchema['variant']>;
type ButtonSize = NonNullable<ButtonSchema['size']>;

const MOBILE_TOUCH_TARGET_SIZES: readonly ButtonSize[] = ['default', 'lg'];

function renderIconSlot(
  icon: React.ComponentType<Record<string, unknown>> | null,
  position: 'inline-start' | 'inline-end',
) {
  if (!icon) {
    return null;
  }
  const IconComp = icon;
  return (
    <IconComp
      data-icon={position}
      size={16}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Storage key for countdown persistence. Includes pathname to avoid cross-page collisions.
 *  Only persists when the author supplied an explicit `id` or `name`; generated node ids
 *  (path keys like `_.body_0_`) are skipped to avoid storage garbage. */
function countDownStorageKey(
  id: string | undefined,
  name: string | undefined,
): string | null {
  // A name is always author-supplied (never generated).
  if (name) {
    return `flux-countdown-${typeof location !== 'undefined' ? location.pathname : ''}-${name}`;
  }
  // An explicit author id is a stable string; generated node ids look like `_.body_0_`.
  if (id && !id.startsWith('_')) {
    return `flux-countdown-${typeof location !== 'undefined' ? location.pathname : ''}-${id}`;
  }
  return null;
}

export function ButtonRenderer(props: RendererComponentProps<ButtonSchema>) {
  const label = props.props.label;
  const variant = (props.props.variant ?? 'default') as ButtonVariant;
  const size = (props.props.size ?? 'default') as ButtonSize;
  const isMobile = useIsMobile();

  const disabled = props.props.disabled === true;
  const loading = props.props.loading === true;
  const block = props.props.block === true;
  const active = props.props.active === true;

  const iconComp = resolveLucideIconStrict(props.props.icon);
  const rightIconComp = resolveLucideIconStrict(props.props.rightIcon);

  const tooltip = props.props.tooltip;
  const disabledTip = props.props.disabledTip;
  const tooltipPlacement = props.props.tooltipPlacement;
  const tooltipSide = tooltipPlacement?.side ?? 'top';
  const tooltipAlign = tooltipPlacement?.align ?? 'center';
  const tooltipText = disabled ? (disabledTip ?? tooltip) : tooltip;
  const hasTooltip = Boolean(tooltipText);

  // ── countDown ────────────────────────────────────────────────────────────
  const countDownSeconds = typeof props.props.countDown === 'number' ? props.props.countDown : undefined;
  // INV-1: persistence goes through the host-injected adapter (B 档 import
  // injection, renderer-env.md §9). Without an adapter the countdown is
  // session-only — the renderer never touches localStorage itself.
  const countDownStorage = props.props.countDownStorage as CountDownStorage | undefined;
  // Use {timeLeft} token (not ${timeLeft}) so the Flux compiler does not treat it as a
  // scope expression. amis uses a similar `${timeLeft}` token resolved at the i18n layer;
  // Flux resolves it directly in the renderer to stay expression-system-free.
  const countDownTpl = props.props.countDownTpl ?? '{timeLeft}s';
  const countDownKey = countDownStorageKey(props.id, props.props.name);
  // Restore an in-progress countdown from the injected adapter at first render
  // (survives refresh) when an identity exists. Computed via a lazy
  // initialiser so the restore never needs a synchronous setState-in-effect.
  const [countDownLeft, setCountDownLeft] = useState<number | null>(() => {
    if (countDownSeconds === undefined || !countDownKey || !countDownStorage) return null;
    try {
      const stored = countDownStorage.get(countDownKey);
      if (!stored) return null;
      const endsAt = Number(stored);
      if (!Number.isFinite(endsAt) || endsAt <= Date.now()) {
        countDownStorage.remove(countDownKey);
        return null;
      }
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      return left > 0 ? left : null;
    } catch {
      // Adapter failure — countdown stays session-only.
      return null;
    }
  });
  const countDownEndRef = useRef<number>(0);

  // Sync the restored end-timestamp ref once the restored countdown is known.
  useEffect(() => {
    if (countDownLeft !== null && countDownSeconds !== undefined && countDownKey && countDownStorage) {
      try {
        const endsAt = Number(countDownStorage.get(countDownKey));
        if (Number.isFinite(endsAt) && endsAt > Date.now()) {
          countDownEndRef.current = endsAt;
        }
      } catch {
        // ignore
      }
    }
  }, [countDownLeft, countDownSeconds, countDownKey, countDownStorage]);

  const countDownInactive = countDownLeft === null || countDownLeft <= 0;

  useEffect(() => {
    if (countDownInactive) {
      return;
    }
    // Drive the tick on a fixed interval regardless of whether the displayed value
    // changes this tick (it may stay the same for several 250ms ticks while the
    // ceiling rounds to the same second). Recompute from the stored end timestamp
    // to avoid drift. Using a recurring interval (not a self-rescheduling timeout)
    // guarantees the countdown keeps progressing even when a tick yields the same
    // remaining second and React bails out of re-rendering.
    const interval = setInterval(() => {
      const remaining = Math.ceil((countDownEndRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        setCountDownLeft(null);
        if (countDownKey) {
          try {
            countDownStorage?.remove(countDownKey);
          } catch {
            // ignore
          }
        }
      } else {
        setCountDownLeft(remaining);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [countDownInactive, countDownKey, countDownStorage]);

  const countDownActive = countDownLeft !== null && countDownLeft > 0;
  const countDownLabel = countDownActive
    ? countDownTpl.replace(/\{timeLeft\}/g, String(countDownLeft))
    : undefined;

  function startCountDown() {
    if (countDownSeconds === undefined) return;
    const endsAt = Date.now() + countDownSeconds * 1000;
    countDownEndRef.current = endsAt;
    setCountDownLeft(countDownSeconds);
    if (countDownKey) {
      try {
        countDownStorage?.set(countDownKey, String(endsAt));
      } catch {
        // ignore adapter failures
      }
    }
  }

  const leadingSlot = loading ? (
    <Spinner data-icon="inline-start" />
  ) : (
    renderIconSlot(iconComp, 'inline-start')
  );
  const trailingSlot = renderIconSlot(rightIconComp, 'inline-end');

  const mobileTouchTarget = isMobile && MOBILE_TOUCH_TARGET_SIZES.includes(size);
  const buttonClass = cn(
    'nop-button',
    props.meta.className,
    block && 'w-full',
    mobileTouchTarget && 'min-h-11',
  );

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const anchorRef = useRef<HTMLAnchorElement | null>(null);

  useInputComponentHandle({
    id: props.id,
    type: 'button',
    cid: props.meta.cid,
    methods: BUTTON_METHODS,
    getFocusTarget: () => buttonRef.current ?? anchorRef.current,
    isInteractive: () => !(disabled || loading),
    isVisible: () => props.meta.visible !== false,
  });

  const effectiveDisabled = disabled || loading || countDownActive;
  const displayLabel = countDownActive && countDownLabel ? countDownLabel : label ? String(label) : null;

  const handleClick = async (event: React.MouseEvent) => {
    if (effectiveDisabled) {
      // [G1-视角3-02] the anchor branch is a real <a>: without preventDefault the
      // browser default navigation runs even while disabled/loading.
      event.preventDefault();
      return;
    }
    // Start the countdown only after the onClick action resolves on its success
    // branch (the action runtime rejects on error). This matches the design's
    // "action 成功分支后触发" semantics — a rejecting action does NOT start the
    // countdown, so the user can retry immediately. The rejection itself is
    // swallowed here so a failed action never surfaces as an unhandled promise
    // rejection (the runtime already routes diagnostics through notify()).
    try {
      await props.events.onClick?.(event);
    } catch {
      return;
    }
    if (countDownSeconds !== undefined) {
      startCountDown();
    }
  };

  const commonProps = {
    className: buttonClass,
    'data-testid': props.meta.testid || undefined,
    'data-cid': props.meta.cid || undefined,
    'data-active': active ? 'true' : undefined,
    'aria-pressed': active ? true : undefined,
    'data-tooltip': hasTooltip ? (tooltipText as string) : undefined,
    'data-countdown': countDownActive ? String(countDownLeft) : undefined,
  };

  // P2-14 (plan 483 A5): anchor rel contract, same semantics as the content
// link renderer's resolveRel (link.tsx precedent): an author rel wins; a
// `target="_blank"` anchor without one is topped up to `noopener noreferrer`.
function resolveRel(target: unknown, rel: unknown): string | undefined {
  const trimmedRel = typeof rel === 'string' ? rel.trim() : '';
  if (trimmedRel.length > 0) {
    return trimmedRel;
  }
  if (target === '_blank') {
    return 'noopener noreferrer';
  }
  return undefined;
}

// URL protocol guard (shared contract with content link renderer,
  // `isSafeNavigationUrl` from flux-core): href may be data-bound
  // (`${item.link}`), and an unsafe scheme (javascript:/vbscript:/…)
  // would execute on click. Unsafe hrefs degrade to a non-navigable
  // anchor (label still renders, href attribute stripped) — fail-safe,
  // same shape as the link renderer.
  const rawHref = props.props.href;
  const href =
    typeof rawHref === 'string' && rawHref.length > 0
      ? (isSafeNavigationUrl(rawHref) ? rawHref : undefined)
      : undefined;
  const renderAsAnchor = typeof rawHref === 'string' && rawHref.length > 0;

  const button = renderAsAnchor ? (
    <a
      ref={anchorRef}
      href={effectiveDisabled ? undefined : href}
      target={props.props.target}
      rel={resolveRel(props.props.target, props.props.rel)}
      aria-disabled={effectiveDisabled || undefined}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      {...commonProps}
      onClick={(event) => void handleClick(event)}
      className={cn(
        // [G1-R2-视角2-01] the anchor branch keeps the button visual contract
        // (variant weight + size geometry); schema meta classes stay appended.
        buttonVariants({ variant, size }),
        commonProps.className,
        effectiveDisabled && 'pointer-events-none opacity-60',
      )}
    >
      {leadingSlot}
      {displayLabel}
      {trailingSlot}
    </a>
  ) : (
    <Button
      ref={buttonRef}
      variant={variant}
      size={size}
      type="button"
      disabled={effectiveDisabled}
      onClick={(event) => void handleClick(event)}
      {...commonProps}
    >
      {leadingSlot}
      {displayLabel}
      {trailingSlot}
    </Button>
  );

  if (!hasTooltip) {
    return button;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side={tooltipSide} align={tooltipAlign}>
        {tooltipText}
      </TooltipContent>
    </Tooltip>
  );
}
