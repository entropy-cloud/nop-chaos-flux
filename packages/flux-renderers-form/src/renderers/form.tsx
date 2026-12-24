import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { reportRuntimeHostIssue, isImeComposingKeyEvent } from '@nop-chaos/flux-core';
import type { ScopeRef } from '@nop-chaos/flux-core';
import {
  FormContext,
  FormLayoutContext,
  ScopeContext,
  createFormComponentHandle,
  hasRendererSlotContent,
  resolveRendererSlotContent,
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentPage,
  useCurrentSurfaceRuntime,
  useRenderScope,
  useRendererRuntime,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { Spinner, cn } from '@nop-chaos/ui';
import type { FormLayoutContextValue } from '@nop-chaos/flux-react';
import { resolveGap } from '@nop-chaos/flux-react';
import type { FormSchema } from '../schemas.js';
import { compileFormLevelValidationModel } from './form-rules.js';

import { createFormLifecycleScope, resolveLifecycleWriteScope } from './form-lifecycle-helpers.js';
import { useFormInitAction } from './form-init-action.js';
import { useFormLoadAction } from './form-load-action.js';

const FOCUSABLE_ERROR_TARGET_SELECTOR =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

// [G2-R5-视角4-01] the first [aria-invalid="true"] match is frequently a
// container (field-control wrapper, radio-group, button-group-select) that
// cannot be a real focus target — resolve the innermost focusable control and
// only then fall back to making the container itself focusable.
function resolveErrorFocusTarget(element: HTMLElement): HTMLElement {
  if (element.matches(FOCUSABLE_ERROR_TARGET_SELECTOR)) {
    return element;
  }
  const inner = element.querySelector<HTMLElement>(FOCUSABLE_ERROR_TARGET_SELECTOR);
  if (inner) {
    return inner;
  }
  element.tabIndex = -1;
  return element;
}

// AMIS parity: a form rendered inside a dialog/drawer surface (no `data` of its
// own) inherits the surface's data at open time as its initial values — that is
// how readonly fields can echo the clicked row. Page-level forms keep their
// previous behavior (no implicit seeding).
function seedInitialValuesFromSurfaceScope(
  scope: ScopeRef | undefined,
): Record<string, unknown> | undefined {
  let surface: ScopeRef | undefined;
  let current = scope;
  while (current) {
    if (current.source === 'dialog' || current.source === 'drawer') {
      surface = current;
      break;
    }
    current = current.parent;
  }
  if (!surface) {
    return undefined;
  }
  // readVisible() merges ancestors via the prototype chain — snapshot the
  // materialized view (plain object incl. inherited row/page data) instead.
  const visible = surface.materializeVisible();
  const seeded: Record<string, unknown> =
    visible && typeof visible === 'object' && !Array.isArray(visible)
      ? { ...(visible as Record<string, unknown>) }
      : {};
  delete seeded.$surface;
  // WI6 (design §2.6): lifecycle ids live in the `$surface` locals channel —
  // the legacy flat business fields no longer exist; the deletes stay as
  // belt-and-braces for equivalence with any ancestor-published keys.
  delete seeded.dialogId;
  delete seeded.drawerId;
  return Object.keys(seeded).length > 0 ? seeded : undefined;
}

export function FormRenderer(props: RendererComponentProps<FormSchema>) {
  const runtime = useRendererRuntime();
  const currentActionScope = useCurrentActionScope();
  const currentComponentRegistry = useCurrentComponentRegistry();
  const currentPage = useCurrentPage();
  const currentSurfaceRuntime = useCurrentSurfaceRuntime();
  const parentScope = useRenderScope();
  const nodeImports = props.templateNode.importsPlan?.preparedImports;
  const bodyContent = resolveRendererSlotContent(props, 'body');
  const actionsContent = resolveRendererSlotContent(props, 'actions');
  const slotProps = props.props as FormSchema;
  const formGap = resolveGap(slotProps.gap as number | string | undefined);
  const importBindings = useMemo(
    () =>
      runtime.getImportedExpressionBindings({
        imports: nodeImports,
        actionScope: currentActionScope,
        schemaUrl: props.templateNode.schemaUrl ?? props.path,
      }),
    [runtime, nodeImports, currentActionScope, props.templateNode.schemaUrl, props.path],
  );

  const formId = typeof props.props.id === 'string' ? props.props.id : props.id;
  const formName = typeof props.props.name === 'string' ? props.props.name : undefined;
  const statusPath = typeof props.props.statusPath === 'string' ? props.props.statusPath : undefined;
  const valuesPath = typeof props.props.valuesPath === 'string' ? props.props.valuesPath : undefined;
  const initialValues =
    props.props.data && typeof props.props.data === 'object'
      ? (props.props.data as Record<string, unknown>)
      : seedInitialValuesFromSurfaceScope(parentScope);
  const initialValuesRef = useRef(initialValues);
  const mountedFormRef = useRef(false);
  const activeOwnedFormRef = useRef<ReturnType<typeof runtime.createFormRuntime> | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const formRulesRef = useRef<FormSchema['rules']>((props.props as FormSchema).rules);

  const ownedForm = useMemo(
    () =>
      runtime.createFormRuntime({
        id: formId,
        name: formName,
        initialValues: initialValuesRef.current, // eslint-disable-line react-hooks/refs -- intentional: initial values must not retrigger useMemo
        parentScope,
        statusPath,
        valuesPath,
        page: currentPage,
        validation: compileFormLevelValidationModel(
          props.templateNode.validationPlan,
          formRulesRef.current, // eslint-disable-line react-hooks/refs -- intentional: form rules are captured at mount to avoid recreating the form runtime
        ),
      }),
    [
      runtime,
      formId,
      formName,
      parentScope,
      statusPath,
      valuesPath,
      currentPage,
      props.templateNode.validationPlan,
    ],
  );

  useEffect(() => {
    mountedFormRef.current = true;
    activeOwnedFormRef.current = ownedForm;

    return () => {
      mountedFormRef.current = false;
      const disposedForm = ownedForm;

      queueMicrotask(() => {
        if (!mountedFormRef.current || activeOwnedFormRef.current !== disposedForm) {
          disposedForm.dispose();
        }
      });
    };
  }, [ownedForm]);

  const baseLifecycleScope = ownedForm.scope;
  const lifecycleScope = useMemo(
    () =>
      createFormLifecycleScope(
        baseLifecycleScope,
        importBindings,
        formName,
        () => ownedForm.store.getState().values,
      ),
    [baseLifecycleScope, formName, importBindings, ownedForm.store],
  );
  const lifecycleWriteScope = useMemo(
    () =>
      createFormLifecycleScope(
        resolveLifecycleWriteScope(parentScope),
        importBindings,
        formName,
        () => ownedForm.store.getState().values,
      ),
    [parentScope, formName, importBindings, ownedForm.store],
  );
  const initAction = props.events['initAction'];
  const autoInit = props.props.autoInit !== false;
  const submitAction = props.events['submitAction'];
  const submitSuccessAction = props.events['onSubmitSuccess'];
  const submitErrorAction = props.events['onSubmitError'];
  const validateErrorAction = props.events['onValidateError'];
  const activationKey = props.node.instancePath?.length
    ? props.node.instancePath.map((f) => `${f.repeatedTemplateId}:${f.instanceKey}`).join('/')
    : `${props.id}:${props.path}`;
  useEffect(() => {
    const submitScope = (props.props as FormSchema).submitScope;
    const surfaceRuntimeForHook = submitScope === 'surface' ? currentSurfaceRuntime : undefined;
    const visibleScope = lifecycleScope.readVisible();
    // WI6 (design §2.6): surface form resolution reads the `$surface`
    // lifecycle ids from the locals channel — the legacy flat
    // `visibleScope.dialogId/.drawerId` business fields are gone.
    const surfaceLocals = visibleScope?.$surface as
      | { dialogId?: unknown; drawerId?: unknown }
      | undefined;
    const surfaceId =
      typeof surfaceLocals?.dialogId === 'string'
        ? surfaceLocals.dialogId
        : typeof surfaceLocals?.drawerId === 'string'
          ? surfaceLocals.drawerId
          : undefined;

    // Register this form as the surface's submittable form so that action
    // buttons outside FormContext (e.g. dialog footer submit) can resolve
    // ctx.form at dispatch time.
    if (surfaceRuntimeForHook?.setSurfaceForm && surfaceId) {
      surfaceRuntimeForHook.setSurfaceForm(surfaceId, ownedForm);
    }

    /**
     * After form's own onSubmitSuccess / onSubmitError runs, trigger the
     * enclosing surface's submit hooks if this form declares
     * `submitScope: 'surface'`. Surface hooks run in the owner ctx (see
     * `docs/architecture/surface-lifecycle-callbacks.md`).
     */
    const triggerSurfaceSubmitHook = async (
      hookName: 'submit:success' | 'submit:error',
      result: unknown,
    ) => {
      if ((props.props as FormSchema).submitScope !== 'surface' || !currentSurfaceRuntime?.triggerHook) return;
      const curVisible = lifecycleScope.readVisible();
      // WI6 (design §2.6): `$surface` locals channel read (flat fields gone).
      const curSurfaceLocals = curVisible?.$surface as
        | { dialogId?: unknown; drawerId?: unknown }
        | undefined;
      const curSurfaceId =
        typeof curSurfaceLocals?.dialogId === 'string'
          ? curSurfaceLocals.dialogId
          : typeof curSurfaceLocals?.drawerId === 'string'
            ? curSurfaceLocals.drawerId
            : undefined;
      if (!curSurfaceId) return;
      const entry = currentSurfaceRuntime.store.getState().entries.find((e) => e.id === curSurfaceId);
      if (!entry) return;
      const hookResult = await currentSurfaceRuntime.triggerHook(entry, hookName, {
        result,
        formData: { ...ownedForm.store.getState().values },
        hookName,
      });
      if (!hookResult?.ok) {
        // FM-017: the hook failure previously had no channel beyond this dev
        // warn — surface it through env.notify (submit itself already
        // succeeded, so this is a side-effect warning, not an error toast).
        // The dev warn carries the full error object; the toast carries the
        // stringified detail (raw .message stays on the console channel).
        console.warn('[form] surface submit hook failed:', hookResult?.error ?? hookResult);
        runtime.env.notify?.(
          'warning',
          t('flux.common.surfaceHookFailed', {
            hookName,
            message: String(hookResult?.error ?? 'unknown'),
          }),
        );
      }
    };

    ownedForm.setLifecycleHandlers({
      submitAction: submitAction
        ? (options) =>
            submitAction(undefined, {
              scope: lifecycleScope,
              form: ownedForm,
              componentRegistry: currentComponentRegistry,
              interactionId: options?.interactionId,
              signal: options?.signal,
            })
        : undefined,
      onSubmitSuccess: submitSuccessAction
        ? async (result, options) => {
            const r = await submitSuccessAction(undefined, {
              scope: lifecycleWriteScope,
              form: ownedForm,
              componentRegistry: currentComponentRegistry,
              interactionId: options?.interactionId,
              signal: options?.signal,
              prevResult: result,
              evaluationBindings: {
                result,
                error: undefined,
                prevResult: undefined,
              },
            });
            await triggerSurfaceSubmitHook(
              'submit:success',
              r && typeof r === 'object' && 'ok' in r ? (r.ok ? r.data : result) : result?.data,
            );
            return r;
          }
        : async (result) => {
            await triggerSurfaceSubmitHook(
              'submit:success',
              result && typeof result === 'object' && 'data' in result ? result.data : result,
            );
            return result;
          },
      onSubmitError: submitErrorAction
        ? async (result, options) => {
            const r = await submitErrorAction(undefined, {
              scope: lifecycleWriteScope,
              form: ownedForm,
              componentRegistry: currentComponentRegistry,
              interactionId: options?.interactionId,
              signal: options?.signal,
              prevResult: result,
              evaluationBindings: {
                result,
                error: result.error,
                prevResult: undefined,
              },
            });
            await triggerSurfaceSubmitHook('submit:error', result);
            return r;
          }
        : async (result) => {
            await triggerSurfaceSubmitHook('submit:error', result);
            return result;
          },
      onValidateError: validateErrorAction
        ? (result, options) =>
            validateErrorAction(undefined, {
              scope: lifecycleWriteScope,
              form: ownedForm,
              componentRegistry: currentComponentRegistry,
              interactionId: options?.interactionId,
              signal: options?.signal,
              prevResult: result,
              evaluationBindings: {
                result,
                error: result.error,
                prevResult: undefined,
              },
            })
        : undefined,
    });

    return () => {
      if (surfaceRuntimeForHook?.setSurfaceForm && surfaceId) {
        surfaceRuntimeForHook.setSurfaceForm(surfaceId, undefined);
      }
      ownedForm.setLifecycleHandlers(undefined);
    };
  }, [
    ownedForm,
    lifecycleScope,
    lifecycleWriteScope,
    submitAction,
    submitErrorAction,
    submitSuccessAction,
    validateErrorAction,
    currentSurfaceRuntime,
    currentComponentRegistry,
    runtime.env,
    props.props,
  ]);

  useFormInitAction({
    initAction,
    autoInit,
    activationKey,
    lifecycleScope,
    ownedForm,
    runtime,
    path: props.path,
  });


  const loadAction = props.events['loadAction'];
  const autoLoad = (props.props as FormSchema).autoLoad !== false;

  const { loadLoading, loadState } = useFormLoadAction({
    loadAction,
    autoLoad,
    activationKey,
    lifecycleScope,
    ownedForm,
    runtime,
    path: props.path,
  });

  // G2-视角5-03 (plan 486 Phase 1): consume the form store's submitting flag so
  // the render surface can show submit-in-progress feedback.
  const formSubmitting = useSyncExternalStore(
    ownedForm.store.subscribe,
    () => ownedForm.store.getState().submitting,
    () => ownedForm.store.getState().submitting,
  );

  const formMode = (props.props as FormSchema).mode;
  const formLabelAlign = (props.props as FormSchema).labelAlign;
  const formLabelWidth = (props.props as FormSchema).labelWidth;
  const formColumnCount = (props.props as FormSchema).columnCount;
  const formStatic = Boolean((props.props as FormSchema).static);
  const autoFocus = (props.props as FormSchema).autoFocus === true;
  const preventEnterSubmit = (props.props as FormSchema).preventEnterSubmit === true;
  const scrollToFirstError = (props.props as FormSchema).scrollToFirstError === true;
  const submitOnChange = (props.props as FormSchema).submitOnChange === true;
  // AMIS parity: deliver values to a named component (typically a crud) on submit
  const submitTarget = typeof (props.props as FormSchema).target === 'string'
    ? ((props.props as FormSchema).target as string)
    : undefined;

  const deliverToSubmitTarget = useCallback(async () => {
    if (!submitTarget) {
      return;
    }
    const handle = currentComponentRegistry?.resolve({ componentId: submitTarget });
    if (handle?.capabilities?.hasMethod?.('querySubmit')) {
      const values = ownedForm.store.getState().values;
      // Both callers fire and forget; a rejecting target must surface through
      // the runtime host channel instead of an unhandled rejection.
      try {
        await Promise.resolve(
          handle.capabilities.invoke('querySubmit', { values }, {} as never),
        );
      } catch (error) {
        reportRuntimeHostIssue({
          env: runtime.env,
          level: 'error',
          message: 'Form submit target delivery failed',
          error,
          phase: 'action',
          path: props.path,
        });
      }
    }
  }, [submitTarget, currentComponentRegistry, ownedForm, runtime, props.path]);

  useEffect(() => {
    let prevSubmitting = ownedForm.store.getState().submitting;

    const unsubscribe = ownedForm.store.subscribe(() => {
      const state = ownedForm.store.getState();
      const justStoppedSubmitting = prevSubmitting && !state.submitting;
      prevSubmitting = state.submitting;

      if (justStoppedSubmitting && state.submitAttempted) {
        const hasFieldErrors = Object.values(state.fieldStates).some(
          (fs) => fs.errors && fs.errors.length > 0,
        );
        if (hasFieldErrors) {
          // [G2-R5-视角4-02] the first invalid control may still be hidden
          // while a collapsed fieldset's auto-reveal render settles — retry a
          // bounded number of frames until the target actually takes focus.
          let attempts = 0;
          const tryFocusFirstInvalid = () => {
            const firstInvalid = sectionRef.current?.querySelector('[aria-invalid="true"]');
            if (!(firstInvalid instanceof HTMLElement)) {
              // The aria-invalid attributes are written by the re-render that
              // the failed submit triggers — that commit may not have landed by
              // the first frame (rAF can fire before React paints). Keep the
              // bounded retry alive instead of early-returning, otherwise the
              // focus is silently lost on exactly the synchronous-failure path.
              if (attempts < 10) {
                attempts += 1;
                requestAnimationFrame(tryFocusFirstInvalid);
              }
              return;
            }
            const target = resolveErrorFocusTarget(firstInvalid);
            target.focus();
            if (scrollToFirstError) {
              target.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              });
            }
            if (document.activeElement !== target && attempts < 2) {
              attempts += 1;
              requestAnimationFrame(tryFocusFirstInvalid);
            }
          };
          requestAnimationFrame(tryFocusFirstInvalid);
        } else if (submitTarget) {
          // Successful explicit submit: deliver values to the AMIS-parity target
          // component (submitOnChange-without-submitAction delivers directly in
          // the change subscription below, so this only runs post-submit).
          void deliverToSubmitTarget();
        }
      }
    });

    return unsubscribe;
  }, [ownedForm.store, scrollToFirstError, submitTarget, deliverToSubmitTarget]);

  const formLayoutValue = useMemo(() => {
    const value: FormLayoutContextValue = {};
    if (formMode) value.mode = formMode;
    if (formLabelAlign) value.labelAlign = formLabelAlign;
    if (formLabelWidth !== undefined) value.labelWidth = formLabelWidth;
    if (formColumnCount !== undefined && Number.isFinite(formColumnCount)) {
      value.columnCount = Math.max(1, Math.floor(formColumnCount));
    }
    if (formStatic) value.staticReadOnly = true;
    return Object.keys(value).length > 0 ? value : undefined;
  }, [formLabelAlign, formLabelWidth, formMode, formColumnCount, formStatic]);

  useEffect(() => {
    if (!autoFocus) {
      return;
    }
    const target = sectionRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [data-slot="combobox"]',
    );
    target?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!submitOnChange || (!submitAction && !submitTarget)) {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastValues: unknown = ownedForm.store.getState().values;

    const unsubscribe = ownedForm.store.subscribe(() => {
      const state = ownedForm.store.getState();
      if (Object.is(state.values, lastValues)) {
        return;
      }
      lastValues = state.values;
      if (state.submitting) {
        return;
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (submitAction) {
          void ownedForm.submit();
        } else {
          // target-only forms (aside filter → crud) have no submitAction;
          // deliver the values straight to the target component.
          void deliverToSubmitTarget();
        }
      }, 300);
    });

    return () => {
      unsubscribe();
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    };
  }, [submitOnChange, submitAction, submitTarget, deliverToSubmitTarget, ownedForm.store, ownedForm]);

  const handleSectionKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter') {
      return;
    }
    // Enter used to confirm an IME candidate (Chinese/Japanese/Korean input)
    // must not submit the form. `keyCode === 229` covers browsers that do not
    // set `isComposing` on the keydown that ends composition.
    // M2-WI4: shared keymap guard (flux-core) replaces the inline check —
    // behavior-preserving.
    if (isImeComposingKeyEvent(event.nativeEvent)) {
      return;
    }
    if (preventEnterSubmit) {
      return;
    }
    // A control that already consumed Enter (e.g. Base UI radio preventDefault)
    // must not additionally trigger a form submit.
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') {
        return;
      }
      const isContentEditable =
        target.isContentEditable ||
        target.getAttribute('contenteditable') === 'true' ||
        target.getAttribute('contenteditable') === '';
      if (isContentEditable) {
        return;
      }
      // Interactive triggers hosted in the form body (e.g. a collapsible
      // fieldset legend rendered with role="button") handle Enter themselves;
      // the form must not additionally submit. Boolean/choice controls
      // (checkbox/switch/radio-group) follow the same interactive-host
      // semantics (C2.3, C2.1 follow-up).
      const role = target.getAttribute('role');
      if (role === 'button' || role === 'checkbox' || role === 'switch' || role === 'radio') {
        return;
      }
    }
    if (!submitAction) {
      return;
    }
    event.preventDefault();
    void ownedForm.submit();
  };

  useEffect(() => {
    if (!currentComponentRegistry) {
      return;
    }

    return currentComponentRegistry.register(createFormComponentHandle(ownedForm), {
      cid: props.meta.cid,
    });
  }, [currentComponentRegistry, ownedForm, props.meta.cid]);

  const isInline = formMode === 'inline';
  const resolvedColumnCount =
    formColumnCount !== undefined && Number.isFinite(formColumnCount)
      ? Math.max(1, Math.floor(formColumnCount))
      : undefined;
  const showGrid = !isInline && resolvedColumnCount !== undefined && resolvedColumnCount > 1;

  const bodyStyle = useMemo(() => {
    const style: React.CSSProperties = { ...formGap.style };
    if (showGrid) {
      style.display = 'grid';
      style.gridTemplateColumns = `repeat(${resolvedColumnCount}, minmax(0, 1fr))`;
    }
    return style;
  }, [formGap.style, showGrid, resolvedColumnCount]);

  return (
    <FormContext value={ownedForm}>
      <ScopeContext value={ownedForm.scope}>
        <FormLayoutContext value={formLayoutValue}>
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Enter-to-submit form convention; section is a structural form shell, not a generic interactive widget */}
          <section
            ref={sectionRef}
            className={cn('nop-form', props.meta.className)}
            data-testid={props.meta.testid || undefined}
            data-cid={props.meta.cid || undefined}
            data-form-mode={formMode ?? undefined}
            data-form-static={formStatic ? '' : undefined}
            data-form-columns={resolvedColumnCount ?? undefined}
            data-load-state={loadState}
            onKeyDown={handleSectionKeyDown}
          >
            {hasRendererSlotContent(bodyContent) ? (
              <div
                data-slot="form-body"
                className={cn(
                  formGap.className,
                  slotProps.bodyClassName,
                )}
                data-form-mode={formMode ?? undefined}
                style={bodyStyle}
              >
                {bodyContent}
              </div>
            ) : null}
            {hasRendererSlotContent(actionsContent) ? (
              <div data-slot="form-actions" className={cn(slotProps.actionsClassName)}>
                {actionsContent}
              </div>
            ) : null}
            {loadLoading || formSubmitting ? (
              <div
                data-slot="form-busy"
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Spinner className="size-4" aria-hidden="true" />
                <span data-slot="form-busy-text">
                  {loadLoading ? t('flux.common.loading') : t('flux.form.submitting')}
                </span>
              </div>
            ) : null}
          </section>
        </FormLayoutContext>
      </ScopeContext>
    </FormContext>
  );
}
