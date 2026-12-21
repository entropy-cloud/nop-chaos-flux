import type { MouseEvent as ReactMouseEvent } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { Button, cn } from '@nop-chaos/ui';
import { CheckIcon, XIcon } from 'lucide-react';
import type { WizardSchema } from './schemas.js';
import type { CompiledWizardStep } from './wizard-step-body.js';
import {
  asReactNode,
  computeCanGoTo,
  isStepDisabled,
  resolveStepKey,
  toStepKeyString,
} from './wizard-step-helpers.js';

interface WizardStepNavItemProps {
  owner: RendererComponentProps<WizardSchema>;
  steps: CompiledWizardStep[];
  step: CompiledWizardStep;
  index: number;
  currentStepIndex: number;
  currentStepHasError: boolean;
  /** G1-R3-视角3-01: a step commit in flight locks step-nav clicks. */
  committing: boolean;
  mode: 'horizontal' | 'vertical';
  linear: boolean;
  allowStepJump: boolean;
  furthestReached: number;
  onGoToStep: (index: number) => void;
}

// Per-step navigation item. Extracted from wizard-renderer.tsx to keep the
// renderer within the workspace max-lines budget (same pattern as
// wizard-step-body.tsx). Hidden steps never reach this component — the parent
// filters them out (C5.1 P1-3: hidden steps are not rendered as disabled nav
// items).
export function WizardStepNavItem(props: WizardStepNavItemProps) {
  const {
    owner,
    steps,
    step,
    index,
    currentStepIndex,
    currentStepHasError,
    committing,
    mode,
    linear,
    allowStepJump,
    furthestReached,
    onGoToStep,
  } = props;

  const stepKey = resolveStepKey(step, index);
  const isActive = index === currentStepIndex;
  const isPast = index < currentStepIndex;
  const reachable = computeCanGoTo(
    steps,
    index,
    linear,
    allowStepJump,
    furthestReached,
  );
  const titleRegion =
    typeof step.titleRegionKey === 'string' ? owner.regions[step.titleRegionKey] : undefined;
  const titleContent = titleRegion ? asReactNode(titleRegion.render()) : null;
  const titleText =
    (typeof step.title === 'string' ? step.title : null) ??
    (typeof titleContent === 'string' ? titleContent : null) ??
    toStepKeyString(stepKey);
  const descriptionRegion =
    typeof step.descriptionRegionKey === 'string'
      ? owner.regions[step.descriptionRegionKey]
      : undefined;
  const descriptionContent = descriptionRegion
    ? asReactNode(descriptionRegion.render())
    : null;
  const descText =
    (typeof step.description === 'string' ? step.description : null) ??
    (typeof descriptionContent === 'string' ? descriptionContent : null);

  const stepStatus = isActive && currentStepHasError
    ? 'error'
    : isActive
      ? 'process' as const
      : isPast
        ? 'finish' as const
        : 'wait' as const;

  // G1-R3-视角3-01: committing locks step-nav — the click path already
  // no-ops (goToStep guard), this renders the lock on the button.
  // plan 552 R1 (IS-lab-wizard-001): in linear mode the next unvisited step
  // (furthestReached + 1) is reachable ONLY through the step-commit path (the
  // 下一步 button runs formId validation / onStepCommit) — a direct nav click
  // used to bypass that gate entirely. computeCanGoTo still reports it
  // reachable for the goToStep guard; the nav click opts out here.
  const gatedByCommit =
    linear && !allowStepJump && index === furthestReached + 1;
  const clickable =
    reachable && !isActive && !isStepDisabled(step) && !committing && !gatedByCommit;
  const handleStepClick = clickable
    ? (event: ReactMouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        onGoToStep(index);
      }
    : undefined;

  return (
    <li
      data-slot="wizard-step-nav-item"
      data-step-index={index}
      data-status={stepStatus}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-slot="wizard-step-nav-button"
        data-step-index={index}
        data-active={isActive || undefined}
        data-past={isPast || undefined}
        data-reachable={reachable || undefined}
        data-disabled={isStepDisabled(step) || undefined}
        data-status={stepStatus}
        aria-current={isActive ? 'step' : undefined}
        disabled={!clickable && !isActive}
        onClick={handleStepClick}
        className={cn(
          'nop-wizard-step-nav-item h-auto gap-1.5 px-3 py-2 text-sm',
          isActive
            ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground'
            : stepStatus === 'error'
              ? 'text-destructive hover:bg-destructive/10'
              : reachable
                ? 'text-foreground hover:bg-muted'
                : 'text-muted-foreground cursor-not-allowed',
          mode === 'vertical' && 'w-full justify-start',
        )}
      >
        <span
          data-slot="wizard-step-nav-marker"
          className={cn(
            'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs',
            stepStatus === 'process'
              ? 'bg-primary-foreground/20'
              : stepStatus === 'finish'
                ? 'bg-primary/20 text-primary'
                : stepStatus === 'error'
                  ? 'bg-destructive/20 text-destructive'
                  : 'bg-muted',
          )}
        >
          {stepStatus === 'finish' ? (
            <CheckIcon className="size-3" />
          ) : stepStatus === 'error' ? (
            <XIcon className="size-3" />
          ) : (
            index + 1
          )}
        </span>
        <span className="flex flex-col items-start text-left">
          <span data-slot="wizard-step-nav-title">{titleText}</span>
          {descText !== null || descriptionContent !== null ? (
            <span data-slot="wizard-step-nav-description">
              {descText ?? descriptionContent}
            </span>
          ) : null}
        </span>
      </Button>
    </li>
  );
}
