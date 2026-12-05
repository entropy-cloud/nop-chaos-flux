import React from 'react';
import type {
  RendererComponentProps,
} from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import { resolveRendererSlotContent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  useCurrentForm,
  useRendererRuntime,
  useRenderScope,
  useScopeSelector,
  useCurrentFormState,
} from '@nop-chaos/flux-react';
import { Button, Input, cn, Spinner } from '@nop-chaos/ui';
import type { DetailFieldSchema } from '../composite-field/composite-schemas.js';
import { useFieldPresentation } from '@nop-chaos/flux-renderers-form';
import { t } from '@nop-chaos/flux-i18n';
import {
  publishValidateResultErrors,
  runTransformIn,
  runTransformOut,
  runValidate,
} from './value-adaptation-helper.js';
import { DetailDraftBody, DetailDraftFooter, DetailSurface } from './detail-surface.js';
import {
  buildDetailDraftInitialValues,
  isDetailDraftDirty,
  readDetailDraftValues,
  useDetailAdaptationAction,
  useDetailChildValidationContract,
  useDetailDraftControllerState,
} from './detail-draft-controller.js';
import { useCurrentValidationScope } from '@nop-chaos/flux-react';
import { logDetailFieldAsyncError, toAsyncFailureMessage } from './detail-field-async.js';
import { useDetailFieldInlineEditing } from './use-detail-field-inline-editing.js';
import { detailFieldRendererDefinition } from './detail-field-definition.js';

export { detailFieldRendererDefinition };

export function DetailFieldRenderer(props: RendererComponentProps<DetailFieldSchema>) {
  const parentForm = useCurrentForm();
  const runtime = useRendererRuntime();
  const parentScope = useRenderScope();
  const parentValidationOwner = useCurrentValidationScope();
  const schemaProps = props.props;
  const name = String(schemaProps.name ?? '');
  const hasName = name.length > 0;
  const readOnly = schemaProps.readOnly ?? false;
  const surfaceMode = (schemaProps.surface as { mode?: string } | undefined)?.mode ?? 'dialog';
  const surfaceTitle = (schemaProps.surface as { title?: string } | undefined)?.title ?? '';
  const fieldLabel = String((schemaProps.label ?? name) || t('flux.common.detail'));
  const triggerLabel = String(
    schemaProps.triggerLabel ?? t('flux.common.editItem', { item: fieldLabel }),
  );
  const validationMessage = t('flux.common.detailDraftValidationError');
  const openFailureMessage = t('flux.common.saveFailed');
  const confirmFailureMessage = t('flux.common.saveFailed');

  function reportOpenFailure(error: unknown) {
    runtime?.env?.notify?.('warning', toAsyncFailureMessage(error, openFailureMessage));
  }

  function reportConfirmFailure(error: unknown) {
    const message = toAsyncFailureMessage(error, confirmFailureMessage);
    setDraftErrorSafe(message);
    runtime?.env?.notify?.('warning', message);
  }

  const presentation = useFieldPresentation(name, parentValidationOwner, {
    disabled: props.props.disabled,
    readOnly,
  });

  const currentValue = useCurrentFormState(
    (state) => (hasName ? (state.values as Record<string, unknown>)[name] : undefined),
    Object.is,
    { enabled: Boolean(parentForm && hasName), path: hasName ? name : undefined },
  );
  const scopeValue = useScopeSelector(
    (data) => (hasName ? getIn(data as Record<string, unknown>, name) : undefined),
    Object.is,
    { enabled: !parentForm && hasName, fallback: undefined, paths: hasName ? [name] : undefined },
  );
  const fieldValue = parentForm ? currentValue : scopeValue;

  const {
    open,
    draftForm,
    opening,
    confirming,
    draftError,
    mountedRef,
    openDraft,
    closeDraft,
    beginOpen,
    finishOpen,
    beginConfirm,
    finishConfirm,
    setDraftErrorSafe,
    openSequencer,
    confirmSequencer,
  } = useDetailDraftControllerState();
  // [G2-R6-视角6-01] baseline the dirty check against the values the draft opened with.
  const draftInitialValuesRef = React.useRef<Record<string, unknown>>({});

  const childOwnerId = React.useMemo(
    () => `detail-field:${props.id}:${name || 'value'}`,
    [props.id, name],
  );

  useDetailChildValidationContract({
    parentValidationOwner,
    draftForm,
    childOwnerId,
    mode: props.templateNode.validationOwnerPlan?.childContractMode,
    active: open,
  });

  const runAdaptationAction = useDetailAdaptationAction({
    helpers: props.helpers,
    parentScope,
    parentForm,
    node: props.node,
  });

  async function settleParentValidation(
    reportError: (message: string) => void = setDraftErrorSafe,
  ): Promise<boolean> {
    if (!hasName) {
      return true;
    }

    const result = parentForm
      ? await parentForm.validateField(name, 'commit')
      : parentValidationOwner
        ? await parentValidationOwner.validateSubtree(name, 'commit')
        : undefined;

    if (!result) {
      return true;
    }

    if (!result.ok) {
      reportError(result.errors[0]?.message ?? validationMessage);
      return false;
    }

    return true;
  }

  function readCurrentParentValue(): unknown {
    if (parentForm) {
      return currentValue;
    }

    return fieldValue;
  }

  function applyParentWriteback(value: unknown) {
    if (parentForm) {
      parentForm.setValue(name, value);
      return;
    }

    parentScope?.update(name, value);
  }

  async function rollbackParentWriteback(
    previousValue: unknown,
    reportError: (message: string) => void = setDraftErrorSafe,
  ) {
    applyParentWriteback(previousValue);

    if (parentForm || parentValidationOwner) {
      await settleParentValidation(reportError);
    }
  }

  async function handleOpen() {
    if (presentation.effectiveDisabled) return;

    const openToken = openSequencer.nextToken();
    beginOpen();

    try {
      const adaptedValue = await runTransformIn(
        schemaProps.transformInAction,
        {
          rawValue: fieldValue,
          name,
          readOnly,
        },
        runAdaptationAction,
      );

      if (!mountedRef.current) return;

      const initialValues = buildDetailDraftInitialValues(adaptedValue);
      draftInitialValuesRef.current = initialValues;

      const newDraftForm = runtime.createFormRuntime({
        id: `detail-field-draft:${name}:${Date.now()}`,
        initialValues,
        parentScope,
        validation: props.templateNode.validationPlan,
      });

      if (!mountedRef.current || !openSequencer.isCurrent(openToken)) {
        newDraftForm.dispose();
        return;
      }

      openDraft(newDraftForm);
    } finally {
      if (mountedRef.current && openSequencer.isCurrent(openToken)) {
        finishOpen();
      }
    }
  }

  async function handleConfirm() {
    if (readOnly || !draftForm || !hasName) return;

    const confirmToken = beginConfirm();

    if (confirmToken == null) {
      return;
    }

    try {
      const submitValidationResult = await draftForm.validateAll('submit');
      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      if (!submitValidationResult.ok) {
        setDraftErrorSafe(validationMessage);
        return;
      }

      const { workingValue } = readDetailDraftValues(draftForm);

      const validation = await runValidate(
        schemaProps.validateValueAction,
        {
          workingValue,
          originalValue: fieldValue,
          name,
        },
        runAdaptationAction,
      );

      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      if (parentForm) {
        publishValidateResultErrors(validation, name, parentForm);
      } else if (parentValidationOwner) {
        parentValidationOwner.applyExternalErrors({
          sourceId: `value-adaptation:${name}`,
          errors: validation.valid
            ? []
            : (validation.issues ?? []).map((issue) => ({
                path: issue.path ? `${name}.${issue.path}` : name,
                message: issue.message,
                rule: 'async',
                sourceKind: 'runtime-overlay',
              })),
          replace: true,
        });
      }

      if (!validation.valid) {
        setDraftErrorSafe(validation.issues?.[0]?.message ?? validationMessage);
        return;
      }

      const writeback = await runTransformOut(
        schemaProps.transformOutAction,
        {
          workingValue,
          originalValue: fieldValue,
          name,
          readOnly,
        },
        runAdaptationAction,
      );

      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      const previousValue = readCurrentParentValue();

      applyParentWriteback(writeback);

      const fieldValidationResult = await settleParentValidation();

      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      if (!fieldValidationResult) {
        await rollbackParentWriteback(previousValue);

        if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

        return;
      }

      parentForm?.touchField(name);

      closeDraft();
    } finally {
      if (confirmSequencer.isCurrent(confirmToken)) {
        finishConfirm();
      }
    }
  }

  function handleCancel() {
    closeDraft();
  }

  const isDraftDirty = React.useCallback(
    () => (draftForm ? isDetailDraftDirty(draftForm, draftInitialValuesRef.current) : false),
    [draftForm],
  );

  const viewerContent = resolveRendererSlotContent(props, 'viewer');
  const editContent = resolveRendererSlotContent(props, 'content');

  const inlineMode = schemaProps.editMode === 'inline';
  const {
    inlinePhase,
    inlineDraft,
    setInlineDraft,
    inlineError,
    inlineViewerRef,
    inlineEditorRef,
    handleInlineOpen,
    handleInlineCommit,
    handleInlineCancel,
  } = useDetailFieldInlineEditing({
    schemaProps,
    fieldValue,
    name,
    hasName,
    readOnly,
    presentation,
    runtime,
    parentForm,
    parentValidationOwner,
    validationMessage,
    confirmFailureMessage,
    runAdaptationAction,
    mountedRef,
    openSequencer,
    confirmSequencer,
    reportOpenFailure,
    readCurrentParentValue,
    applyParentWriteback,
    settleParentValidation,
    rollbackParentWriteback,
  });

  return (
    <>
      <div className={cn('nop-detail-field', props.meta.className)}>
        {inlineMode ? (
          inlinePhase === 'editing' || inlinePhase === 'confirming' ? (
            <span>
              <Input
                ref={inlineEditorRef}
                data-slot="detail-field-inline-editor"
                aria-label={triggerLabel}
                aria-busy={inlinePhase === 'confirming' || undefined}
                value={inlineDraft}
                disabled={inlinePhase === 'confirming'}
                onChange={(event) => setInlineDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleInlineCommit();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    handleInlineCancel();
                  }
                }}
                onBlur={() => {
                  handleInlineCommit();
                }}
              />
              {inlineError ? (
                <span data-slot="detail-field-inline-error" role="status" aria-live="assertive">
                  {inlineError}
                </span>
              ) : null}
            </span>
          ) : (
            <button
              type="button"
              ref={inlineViewerRef}
              data-slot="detail-field-viewer"
              data-editable="true"
              aria-label={triggerLabel}
              aria-busy={inlinePhase === 'opening' || undefined}
              disabled={!hasName || !presentation.interactive}
              onClick={() => {
                handleInlineOpen().catch((error) => {
                  logDetailFieldAsyncError('open', error);
                });
              }}
            >
              {inlinePhase === 'opening' ? <Spinner className="size-4" aria-hidden="true" /> : null}
              {viewerContent ?? (
                <span>
                  {fieldValue !== undefined && fieldValue !== null ? String(fieldValue) : '—'}
                </span>
              )}
            </button>
          )
        ) : (
          <div data-slot="detail-field-viewer">
            {viewerContent ?? (
              <span>
                {fieldValue !== undefined && fieldValue !== null ? String(fieldValue) : '—'}
              </span>
            )}
          </div>
        )}
        {!inlineMode && !presentation.effectiveDisabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={triggerLabel}
            aria-busy={opening || undefined}
            onClick={() => {
              handleOpen().catch((error) => {
                logDetailFieldAsyncError('open', error);
                reportOpenFailure(error);
              });
            }}
          >
            {opening ? <Spinner className="size-4" aria-hidden="true" /> : null}
            {triggerLabel}
          </Button>
        )}
      </div>
      <DetailSurface
        open={open}
        mode={surfaceMode}
        title={surfaceTitle}
        bodySlot="detail-field-surface-body"
        readOnly={readOnly}
        size={(schemaProps.surface as { size?: string } | undefined)?.size}
        placement={(schemaProps.surface as { placement?: string } | undefined)?.placement}
        onClose={handleCancel}
        isDirty={readOnly ? undefined : isDraftDirty}
        footer={
          <DetailDraftFooter
            error={draftError}
            errorSlot="detail-field-draft-error"
            confirming={confirming}
            onCancel={handleCancel}
            onConfirm={() => {
              handleConfirm().catch((error) => {
                logDetailFieldAsyncError('confirm', error);
                reportConfirmFailure(error);
              });
            }}
          />
        }
      >
        <DetailDraftBody
          form={draftForm}
          bodySlot="detail-field-draft-body"
          staticReadOnly={readOnly}
        >
          {editContent}
        </DetailDraftBody>
      </DetailSurface>
    </>
  );
}

export const detailFieldRendererBinding: RendererBinding = bindComponent(
  detailFieldRendererDefinition,
  DetailFieldRenderer,
);
