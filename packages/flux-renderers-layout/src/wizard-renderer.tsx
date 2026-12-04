import React, { useMemo, useState } from 'react';
import type { RendererComponentProps, RendererRenderOutput } from '@nop-chaos/flux-core';
import { useCurrentComponentRegistry, useStatusPathPublication } from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { Button, Spinner, cn } from '@nop-chaos/ui';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type {
  WizardLastCommitStatus,
  WizardSchema,
  WizardStatusSummary,
} from './schemas.js';
import { CompiledWizardStep, WizardStepBody } from './wizard-step-body.js';
import { WizardStepNavItem } from './wizard-step-nav.js';
import {
  asReactNode,
  computeCanGoTo,
  findStepIndexByKey,
  isStepDisabled,
  isStepVisible,
  resolveStepKey,
  resolveStepLifecycleAction,
  toStepKeyString,
} from './wizard-step-helpers.js';
import { compiledItems } from './compiled-items.js';

// WA-layout-003 (plan 567): the two guard abort exits were fully silent. A
// guard that returns ok:false is the documented blocking convention, but a
// user clicking "next" with zero feedback is also the classic schema-author
// debugging hole ("why won't my wizard advance?") — and a guard that THROWS
// reaches the same silent abort via the dispatcher's ActionResult folding.
// Both abort kinds get one dev warn per session, keyed by kind.
const wizardGuardWarned = new Set<'blocked' | 'threw'>();

function warnWizardGuardOnce(
  kind: 'blocked' | 'threw',
  phase: 'beforeLeave' | 'beforeEnter' | 'beforeLeave/beforeEnter',
  detail: string,
): void {
  if (import.meta.env?.DEV !== true || wizardGuardWarned.has(kind)) return;
  wizardGuardWarned.add(kind);
  console.warn(`[flux:wizard] wizard-transition-guard-${kind}: ${phase} guard ${detail} — navigation aborted.`);
}

// ───────────────────────────── Interaction state (step switching) ─────────────────────────────
// Per design §6.1: step navigation is the interaction owner layer. This is intentionally
// a SEPARATE state object from the lifecycle layer below — never collapse them.
interface WizardInteractionState {
  currentStepIndex: number;
}

// ───────────────────────────── Lifecycle state (step commit) ─────────────────────────────
// Per design §6.2: step commit / validation / completion is the semantic lifecycle owner layer.
// This MUST stay separate from interaction state — the closure gate (Phase 4 Exit Criteria)
// asserts that stepIndex and committing are NOT in the same state object.
interface WizardLifecycleState {
  committing: boolean;
  validating: boolean;
  lastCommitStatus: WizardLastCommitStatus;
  stepError: string | undefined;
}

const INITIAL_LIFECYCLE: WizardLifecycleState = {
  committing: false,
  validating: false,
  lastCommitStatus: 'idle',
  stepError: undefined,
};

// `isStepDisabled` re-exported for consumers importing the public renderer API
// (wizard-boolean-literal-compile-through.test.ts); implementation lives in
// wizard-step-helpers.ts.
export { isStepDisabled };

export function WizardRenderer(props: RendererComponentProps<WizardSchema>) {
  const schemaProps = props.props;
  const rawSteps = compiledItems<CompiledWizardStep>(schemaProps.steps);
  const steps = rawSteps;
  const stepCount = steps.length;
  const linear = schemaProps.linear !== false; // default true per design
  const allowStepJump = schemaProps.allowStepJump === true;
  // plan 552 R1 (IS-lab-wizard-002): keep visited step bodies mounted by
  // default — the previous false default unmounted the step (and its embedded
  // form store) on leave, so 上一步 always returned to a blank step.
  const mountOnEnter = schemaProps.mountOnEnter !== false;
  const unmountOnExit = schemaProps.unmountOnExit === true;
  const mode = schemaProps.mode === 'vertical' ? 'vertical' : 'horizontal';
  const componentRegistry = useCurrentComponentRegistry();

  const prevLabel =
    typeof schemaProps.actionPrevLabel === 'string'
      ? schemaProps.actionPrevLabel
      : t('flux.wizard.previous');
  const nextLabel =
    typeof schemaProps.actionNextLabel === 'string'
      ? schemaProps.actionNextLabel
      : t('flux.wizard.next');
  const finishLabel =
    typeof schemaProps.actionFinishLabel === 'string'
      ? schemaProps.actionFinishLabel
      : t('flux.wizard.complete');

  const statusPath =
    typeof schemaProps.statusPath === 'string' ? schemaProps.statusPath : undefined;

  // LAYER 1: interaction state (step switching). Local controlled.
  const [interaction, setInteraction] = useState<WizardInteractionState>(() => {
    const initial =
      schemaProps.value !== undefined
        ? schemaProps.value
        : schemaProps.defaultValue !== undefined
          ? schemaProps.defaultValue
          : 0;
    if (typeof initial === 'number') {
      // P2-09: numeric values key-match first (a step may declare a numeric
      // key); only fall back to 0-based index clamping when no key matches.
      const keyMatch = findStepIndexByKey(steps, initial);
      if (keyMatch >= 0) {
        return { currentStepIndex: keyMatch };
      }
      return { currentStepIndex: Math.max(0, Math.min(initial, Math.max(0, stepCount - 1))) };
    }
    const found = findStepIndexByKey(steps, initial);
    return { currentStepIndex: found >= 0 ? found : 0 };
  });

  // LAYER 2: lifecycle state (step commit / completion). Local controlled.
  // Kept deliberately separate from `interaction` per design §6 / Phase 4 Exit Criteria.
  const [lifecycle, setLifecycle] = useState<WizardLifecycleState>(INITIAL_LIFECYCLE);

  // P1-MA2.2-014: synchronous re-entrancy & navigation-ordering guards.
  // `committingRef` prevents same-frame double-clicks from bypassing the
  // async React state `lifecycle.committing`; `transitionSeqRef` invalidates
  // any in-flight `runStepTransitionGuards` continuation when a newer jump or
  // `commitStep` starts.
  const committingRef = React.useRef(false);
  const transitionSeqRef = React.useRef(0);

  // Track the furthest step the user has reached, for linear-mode gating.
  // Updated inside the navigation handler (goToStep) — NOT via effect+setState,
  // so we avoid the react-hooks/set-state-in-effect violation while still
  // tracking high-water-mark progress.
  const [furthestReached, setFurthestReached] = useState<number>(interaction.currentStepIndex);

  // Track which step bodies have been mounted (for mountOnEnter/unmountOnExit).
  const [mountedSteps, setMountedSteps] = useState<ReadonlySet<number>>(
    () => new Set([interaction.currentStepIndex]),
  );
  const markStepMounted = React.useCallback((index: number) => {
    setMountedSteps((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  }, []);

  const currentStepIndex = interaction.currentStepIndex;
  const currentStep = steps[currentStepIndex];
  const currentStepKey = currentStep ? resolveStepKey(currentStep, currentStepIndex) : undefined;

  // 20-09 (APG wizard): after a step change, move focus into the new step body's
  // first focusable element so keyboard/screen-reader users get a feedback
  // anchor instead of silently losing the focus position. Skipped on initial
  // mount (only runs when the index actually changes).
  const bodyRegionRef = React.useRef<HTMLDivElement | null>(null);
  const prevStepIndexRef = React.useRef<number>(currentStepIndex);
  React.useLayoutEffect(() => {
    const prev = prevStepIndexRef.current;
    prevStepIndexRef.current = currentStepIndex;
    if (prev === currentStepIndex) return;
    const bodyEl = bodyRegionRef.current;
    if (!bodyEl) return;
    const activeBody = bodyEl.querySelector<HTMLElement>(
      '[data-slot="wizard-step-body"]:not([hidden])',
    );
    if (!activeBody) return;
    const focusable = activeBody.querySelector<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();
  }, [currentStepIndex]);

  // 20-09: polite live region announcing the current step (aria-current="step"
  // updates are not reliably announced by screen readers).
  const currentStepTitle = currentStep
    ? (typeof currentStep.title === 'string' ? currentStep.title : null) ??
      (currentStepKey !== undefined ? toStepKeyString(currentStepKey) : '')
    : '';

  const canGoPrev = useMemo(() => {
    for (let i = currentStepIndex - 1; i >= 0; i -= 1) {
      if (isStepVisible(steps[i]) && !isStepDisabled(steps[i])) return true;
    }
    return false;
  }, [currentStepIndex, steps]);

  const canGoNext = useMemo(() => {
    for (let i = currentStepIndex + 1; i < steps.length; i += 1) {
      if (computeCanGoTo(steps, i, linear, allowStepJump, furthestReached)) return true;
    }
    return false;
  }, [currentStepIndex, steps, linear, allowStepJump, furthestReached]);

  // The FINAL step is the last VISIBLE step (C5.1 P1-3): a hidden trailing
  // step must not leave the wizard un-finishable (canGoNext=false yet the
  // current step is not treated as final, so onComplete never fires).
  const lastVisibleStepIndex = useMemo(() => {
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (isStepVisible(steps[i])) return i;
    }
    return -1;
  }, [steps]);

  const isLastStep = stepCount > 0 && currentStepIndex === lastVisibleStepIndex;

  const summary: WizardStatusSummary = useMemo(
    () => ({
      kind: 'wizard',
      currentStepKey,
      currentStepIndex,
      stepCount,
      canGoNext,
      canGoPrev,
      committing: lifecycle.committing,
      validating: lifecycle.validating,
      lastCommitStatus: lifecycle.lastCommitStatus,
      stepError: lifecycle.stepError,
    }),
    [
      currentStepKey,
      currentStepIndex,
      stepCount,
      canGoNext,
      canGoPrev,
      lifecycle.committing,
      lifecycle.validating,
      lifecycle.lastCommitStatus,
      lifecycle.stepError,
    ],
  );

  useStatusPathPublication(props.node.scope.parent ?? props.node.scope, statusPath, summary);

  // ─────────── Navigation handlers (interaction layer) ───────────

  // Per-step lifecycle dispatch (beforeLeave of the current step, then
  // beforeEnter of the target step). Both run BEFORE the transition; either
  // returning `{ ok: false }` aborts the navigation (blocking convention
  // shared with onStepCommit). A throwing guard action also aborts the
  // navigation (C5.1 P2-1 — never leak an unhandled rejection from the
  // nav-click path).
  const runStepTransitionGuards = async (
    targetIndex: number,
  ): Promise<boolean> => {
    const targetStep = steps[targetIndex];
    if (!targetStep) return false;

    try {
      const beforeLeaveAction = currentStep
        ? resolveStepLifecycleAction(currentStep, 'beforeLeave')
        : undefined;
      if (beforeLeaveAction) {
        const result = await props.helpers.dispatch(beforeLeaveAction, {
          scope: props.node.scope,
          evaluationBindings: {
            currentStepKey,
            currentStepIndex,
            targetStepKey: resolveStepKey(targetStep, targetIndex),
            targetStepIndex: targetIndex,
          },
        });
        if (result && (result as { ok?: boolean }).ok === false) {
          warnWizardGuardOnce('blocked', 'beforeLeave', 'returned ok:false');
          return false;
        }
      }

      const beforeEnterAction = resolveStepLifecycleAction(targetStep, 'beforeEnter');
      if (beforeEnterAction) {
        const result = await props.helpers.dispatch(beforeEnterAction, {
          scope: props.node.scope,
          evaluationBindings: {
            targetStepKey: resolveStepKey(targetStep, targetIndex),
            targetStepIndex: targetIndex,
            fromStepKey: currentStepKey,
            fromStepIndex: currentStepIndex,
          },
        });
        if (result && (result as { ok?: boolean }).ok === false) {
          warnWizardGuardOnce('blocked', 'beforeEnter', 'returned ok:false');
          return false;
        }
      }
    } catch {
      // WA-layout-003: a guard throw means a schema-author bug — aborting the
      // navigation is safe, but it must be observable (the commit path already
      // reports via lastCommitStatus/stepError; this nav path was fully
      // silent). Never a user-facing leak (cd4953f3d contract preserved).
      warnWizardGuardOnce('threw', 'beforeLeave/beforeEnter', 'threw');
      return false;
    }

    return true;
  };

  const goToStep = async (
    targetIndex: number,
    options?: { skipLinearGate?: boolean },
  ) => {
    // P1-03 / P1-MA2.2-014: navigation is locked while a step commit is in
    // flight — checked synchronously via `committingRef` as well as state.
    if (committingRef.current || lifecycle.committing) return;
    if (targetIndex < 0 || targetIndex >= stepCount) return;
    if (targetIndex === currentStepIndex) return;
    const skipLinearGate = options?.skipLinearGate === true;
    if (
      !skipLinearGate &&
      !computeCanGoTo(steps, targetIndex, linear, allowStepJump, furthestReached)
    ) {
      return;
    }

    const seq = ++transitionSeqRef.current;
    const allowed = await runStepTransitionGuards(targetIndex);
    if (!allowed || committingRef.current || transitionSeqRef.current !== seq) {
      return;
    }

    setInteraction({ currentStepIndex: targetIndex });
    // Update high-water-mark in the same handler (not in an effect) so render
    // derivations read a consistent value next pass.
    setFurthestReached((prev) => (targetIndex > prev ? targetIndex : prev));
    const targetKey = resolveStepKey(steps[targetIndex], targetIndex);
    // CX-10 / bug-83 family convention: schema event dispatches carry a second
    // dispatch-arg ctx { event, evaluationBindings, scope } so action args
    // templates can read payload keys (${currentStepKey}) as bare bindings.
    const changePayload = {
      type: 'wizard:change',
      currentStepKey: targetKey,
      currentStepIndex: targetIndex,
    };
    void props.events.onChange?.(changePayload, {
      event: changePayload,
      evaluationBindings: changePayload,
      scope: props.node.scope,
    });
  };

  const goPrev = (): Promise<void> => {
    if (committingRef.current || lifecycle.committing) return Promise.resolve();
    if (!canGoPrev) return Promise.resolve();
    for (let i = currentStepIndex - 1; i >= 0; i -= 1) {
      if (isStepVisible(steps[i]) && !isStepDisabled(steps[i])) {
        return goToStep(i, { skipLinearGate: true });
      }
    }
    return Promise.resolve();
  };

  // ─────────── Commit handler (lifecycle layer — separated from navigation) ───────────

  const commitStep = async () => {
    if (committingRef.current || lifecycle.committing) return;
    committingRef.current = true;
    transitionSeqRef.current += 1;

    // P1-03: freeze the step being committed BEFORE any await — the
    // continuation below must reason about the step that was current when the
    // commit started. Navigation is locked during the commit, so the snapshot
    // equals the live values; it also removes the stale-closure hazard if a
    // future change ever allows interaction mid-commit.
    const committedStepIndex = currentStepIndex;
    const committedStepKey = currentStepKey;
    const committedIsLastStep = isLastStep;

    // Enter committing state — lifecycle layer ONLY, interaction state untouched.
    setLifecycle({
      committing: true,
      validating: false,
      lastCommitStatus: 'idle',
      stepError: undefined,
    });

    try {
      // ─── Step form validation (if step.formId is configured) ───
      const stepFormId = typeof currentStep?.formId === 'string' ? currentStep.formId : undefined;
      if (stepFormId && componentRegistry) {
        const formHandle = componentRegistry.resolve({ componentId: stepFormId });
        if (formHandle?.capabilities?.hasMethod?.('validate')) {
          setLifecycle((prev) => ({ ...prev, validating: true }));
          const validateResult = (await Promise.resolve(
            formHandle.capabilities.invoke('validate', undefined, {} as never),
          )) as { ok?: boolean };
          setLifecycle((prev) => ({ ...prev, validating: false }));

          if (!validateResult?.ok) {
            committingRef.current = false;
            setLifecycle({
              committing: false,
              validating: false,
              lastCommitStatus: 'validationError',
              stepError: t('flux.wizard.validationFailed'),
            });
            const stepErrorPayload = {
              type: 'wizard:step-error',
              currentStepKey: committedStepKey,
              currentStepIndex: committedStepIndex,
              reason: 'validation-failed',
            };
            void props.events.onStepError?.(stepErrorPayload, {
              event: stepErrorPayload,
              evaluationBindings: stepErrorPayload,
              scope: props.node.scope,
            });
            return;
          }
        }
      }

      // ─── User-defined commit action ───
      const commitPayload = {
        type: 'wizard:step-commit',
        currentStepKey: committedStepKey,
        currentStepIndex: committedStepIndex,
      };
      const result = await props.events.onStepCommit?.(
        commitPayload,
        {
          event: commitPayload,
          evaluationBindings: commitPayload,
          scope: props.node.scope,
        },
      );

      const ok = !result || (result as { ok?: boolean })?.ok !== false;

      if (!ok) {
        committingRef.current = false;
        setLifecycle({
          committing: false,
          validating: false,
          lastCommitStatus: 'error',
          stepError: t('flux.wizard.commitFailed'),
        });
        const stepErrorPayload = {
          type: 'wizard:step-error',
          currentStepKey: committedStepKey,
          currentStepIndex: committedStepIndex,
          reason: 'commit-failed',
        };
        void props.events.onStepError?.(stepErrorPayload, {
          event: stepErrorPayload,
          evaluationBindings: stepErrorPayload,
          scope: props.node.scope,
        });
        return;
      }

      committingRef.current = false;
      setLifecycle({
        committing: false,
        validating: false,
        lastCommitStatus: 'success',
        stepError: undefined,
      });

      if (committedIsLastStep) {
        const completePayload = {
          type: 'wizard:complete',
          currentStepKey: committedStepKey,
          currentStepIndex: committedStepIndex,
        };
        void props.events.onComplete?.(completePayload, {
          event: completePayload,
          evaluationBindings: completePayload,
          scope: props.node.scope,
        });
        return;
      }

      // Advance to the next step AFTER the committed one — resolved from the
      // frozen index (P1-03: never from a stale closure's currentStepIndex).
      // Awaiting keeps the beforeLeave/beforeEnter transition guards gating
      // the advancement.
      for (let i = committedStepIndex + 1; i < stepCount; i += 1) {
        if (computeCanGoTo(steps, i, linear, allowStepJump, furthestReached)) {
          await goToStep(i);
          return;
        }
      }
    } catch (error) {
      committingRef.current = false;
      setLifecycle({
        committing: false,
        validating: false,
        lastCommitStatus: 'error',
        stepError:
          error instanceof Error
            ? t('flux.wizard.commitFailedDetail', { message: error.message })
            : t('flux.wizard.commitFailedDetail', { message: String(error) }),
      });
      const stepErrorPayload = {
        type: 'wizard:step-error',
        currentStepKey: committedStepKey,
        currentStepIndex: committedStepIndex,
        reason: 'commit-threw',
        error,
      };
      void props.events.onStepError?.(stepErrorPayload, {
        event: stepErrorPayload,
        evaluationBindings: stepErrorPayload,
        scope: props.node.scope,
      });
    }
  };

  // ─────────── Step nav rendering ───────────

  const currentStepHasError = lifecycle.lastCommitStatus === 'error';

  const stepNav = steps
    .map((step, index) => {
      // Hidden steps are skipped entirely in navigation (C5.1 P1-3): they are
      // not rendered as disabled nav items.
      if (!isStepVisible(step)) return null;

      return (
        <WizardStepNavItem
          key={toStepKeyString(resolveStepKey(step, index))}
          owner={props}
          steps={steps}
          step={step}
          index={index}
          currentStepIndex={currentStepIndex}
          currentStepHasError={currentStepHasError}
          committing={lifecycle.committing}
          mode={mode}
          linear={linear}
          allowStepJump={allowStepJump}
          furthestReached={furthestReached}
          onGoToStep={(target) => {
            void goToStep(target).catch(() => undefined); // Errors routed through lifecycle.committing + toast
          }}
        />
      );
    })
    .filter((node): node is React.ReactElement => node !== null);

  const currentActionsRegion = currentStep
    ? typeof currentStep.actionsRegionKey === 'string'
      ? props.regions[currentStep.actionsRegionKey]
      : undefined
    : undefined;
  const hasStepActions = Boolean(currentActionsRegion);

  return (
    <div
      className={cn('nop-wizard', props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-slot="wizard-root"
      data-current-step-index={currentStepIndex}
      data-current-step-key={currentStepKey !== undefined ? toStepKeyString(currentStepKey) : undefined}
      data-step-count={stepCount}
      data-committing={lifecycle.committing || undefined}
      data-last-commit-status={lifecycle.lastCommitStatus}
      data-mode={mode}
    >
      {stepCount > 0 ? (
        <nav
          data-slot="wizard-step-nav"
          data-mode={mode}
          aria-label={t('flux.wizard.stepNav')}
        >
          <ol>
            {stepNav}
          </ol>
        </nav>
      ) : null}

      <div
        ref={bodyRegionRef}
        data-slot="wizard-body-region"
      >
        {stepCount === 0 ? (
          <div data-slot="wizard-empty">{t('flux.wizard.noSteps')}</div>
        ) : (
          steps.map((step, index) => (
            <WizardStepBody
              key={toStepKeyString(resolveStepKey(step, index))}
              owner={props}
              step={step}
              index={index}
              isActive={index === currentStepIndex}
              mountOnEnter={mountOnEnter}
              unmountOnExit={unmountOnExit}
              hasBeenMounted={mountedSteps.has(index)}
              markMounted={() => markStepMounted(index)}
            />
          ))
        )}
      </div>

      <div
        data-slot="wizard-actions"
      >
        {hasStepActions ? (
          <div data-slot="wizard-step-actions-region">
            {asReactNode(currentActionsRegion?.render() as RendererRenderOutput)}
          </div>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="wizard-prev"
              data-slot="wizard-prev-button"
              onClick={goPrev}
              // G1-R3-视角3-01: committing blocks prev — not just in the
              // handler, but on the button (a11y + visual lock).
              disabled={!canGoPrev || lifecycle.committing}
            >
              <ChevronLeftIcon />
              <span>{prevLabel}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="wizard-next"
              data-slot="wizard-next-button"
              data-committing={lifecycle.committing || undefined}
              onClick={commitStep}
              disabled={lifecycle.committing}
            >
              {lifecycle.committing ? (
                <span data-slot="wizard-committing" role="status" aria-live="polite">
                  <Spinner aria-hidden="true" />
                  <span>{t('flux.wizard.committing')}</span>
                </span>
              ) : null}
              {!lifecycle.committing ? (
                <span>{isLastStep ? finishLabel : nextLabel}</span>
              ) : null}
              {!lifecycle.committing && !isLastStep ? (
                <ChevronRightIcon />
              ) : null}
            </Button>
          </>
        )}
      </div>

      <div
        data-slot="wizard-status"
        role="status"
        aria-live="polite"
      >
        {currentStepTitle}
      </div>

      {(lifecycle.lastCommitStatus === 'error' ||
        lifecycle.lastCommitStatus === 'validationError') && (
        <div data-slot="wizard-step-error" role="alert">
          {/* P2-10: render the real stepError message; generic i18n only when empty */}
          {lifecycle.stepError ||
            (lifecycle.lastCommitStatus === 'validationError'
              ? t('flux.wizard.validationFailed')
              : t('flux.wizard.commitFailed'))}
        </div>
      )}
    </div>
  );
}
