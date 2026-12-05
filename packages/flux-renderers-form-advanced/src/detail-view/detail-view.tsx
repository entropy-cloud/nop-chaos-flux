import React from 'react';
import type {
  RendererComponentProps,
} from '@nop-chaos/flux-core';
import { resolveRendererSlotContent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  useCurrentForm,
  useCurrentFormState,
  useRendererRuntime,
  useRenderScope,
  useScopeSelector,
} from '@nop-chaos/flux-react';
import { getIn } from '@nop-chaos/flux-core';
import { Button, cn, Spinner } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import type { DetailViewSchema } from '../composite-field/composite-schemas.js';
import {
  resolveFieldLabelContent,
  FieldLabel,
} from '@nop-chaos/flux-renderers-form';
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
import {
  applyCommittedWrites,
  buildCommittedWrites,
  buildDraftValuesFromCommitResult,
  readCurrentValueAtPath,
} from './detail-view-commit.js';
import { detailViewRendererDefinition } from './detail-view-definition.js';

export { detailViewRendererDefinition };

export function DetailViewRenderer(props: RendererComponentProps<DetailViewSchema>) {
  const parentForm = useCurrentForm();
  const runtime = useRendererRuntime();
  const parentScope = useRenderScope();
  const parentValidationOwner = useCurrentValidationScope();
  const schemaProps = props.props;
  const readOnly = schemaProps.readOnly ?? false;
  const scopePath =
    schemaProps.scopePath ?? (typeof schemaProps.name === 'string' ? schemaProps.name : undefined);
  const staticData = schemaProps.data as Record<string, unknown> | undefined;
  const surfaceMode = (schemaProps.surface as { mode?: string } | undefined)?.mode ?? 'dialog';
  const surfaceTitle = (schemaProps.surface as { title?: string } | undefined)?.title ?? '';
  const labelContent = resolveFieldLabelContent(props);
  const labelText = typeof labelContent === 'string' && labelContent ? labelContent : undefined;
  const triggerLabel = String(
    schemaProps.triggerLabel ??
      t('flux.common.editItem', { item: labelText ?? t('flux.common.detail') }),
  );
  const validationMessage = t('flux.common.detailDraftValidationError');
  const openFailureMessage = t('flux.common.saveFailed');
  const confirmFailureMessage = t('flux.common.saveFailed');
  const effectiveDisabled = props.props.disabled ?? false;

  function logDetailViewAsyncError(action: 'open' | 'confirm', error: unknown) {
    console.warn(`[detail-view] ${action} failed`, error);
  }

  function toAsyncFailureMessage(error: unknown, fallback: string) {
    return error instanceof Error
      ? t('flux.common.saveFailedDetail', { message: error.message })
      : fallback;
  }

  function reportOpenFailure(error: unknown) {
    runtime.env.notify?.('warning', toAsyncFailureMessage(error, openFailureMessage));
  }

  function reportConfirmFailure(error: unknown) {
    const message = toAsyncFailureMessage(error, confirmFailureMessage);
    setDraftErrorSafe(message);
    runtime.env.notify?.('warning', message);
  }

  const formProjectedValue = useCurrentFormState(
    (state) => (scopePath ? getIn(state.values, scopePath) : state.values),
    Object.is,
    { enabled: Boolean(parentForm && scopePath), path: scopePath || undefined },
  );

  const scopeProjectedValue = useScopeSelector(
    (data) => (scopePath ? getIn(data as Record<string, unknown>, scopePath) : undefined),
    Object.is,
    { enabled: Boolean(!parentForm && scopePath), paths: scopePath ? [scopePath] : undefined },
  );

  function getInitialValues(): Record<string, unknown> {
    if (staticData) {
      return { ...staticData };
    }
    if (
      scopePath &&
      scopeProjectedValue !== undefined &&
      typeof scopeProjectedValue === 'object' &&
      scopeProjectedValue !== null
    ) {
      return { ...(scopeProjectedValue as Record<string, unknown>) };
    }
    if (scopePath && scopeProjectedValue !== undefined) {
      return { __value: scopeProjectedValue };
    }
    return {};
  }

  const {
    open,
    draftForm,
    opening,
    confirming,
    draftError,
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
  const [, bumpViewerRevision] = React.useReducer((value: number) => value + 1, 0);
  // [G2-R6-视角6-01] baseline the dirty check against the values the draft opened with.
  const draftInitialValuesRef = React.useRef<Record<string, unknown>>({});

  const childOwnerId = React.useMemo(
    () => `detail-view:${props.id}:${scopePath ?? 'root'}`,
    [props.id, scopePath],
  );

  useDetailChildValidationContract({
    parentValidationOwner,
    draftForm,
    childOwnerId,
    mode: props.templateNode.validationOwnerPlan?.childContractMode,
    active: open,
    blocked: confirming,
  });

  const currentValue = React.useMemo(() => {
    if (staticData) {
      return staticData;
    }

    return parentForm ? formProjectedValue : scopeProjectedValue;
  }, [formProjectedValue, parentForm, scopeProjectedValue, staticData]);
  const runAdaptationAction = useDetailAdaptationAction({
    helpers: props.helpers,
    parentScope,
    parentForm,
    node: props.node,
  });

  function hasUsableParentValidationOwner() {
    if (!parentValidationOwner) {
      return false;
    }

    if (parentValidationOwner.validation) {
      return true;
    }

    if (parentValidationOwner.lifecycleState === 'active') {
      return true;
    }

    return (
      parentValidationOwner.lifecycleState == null &&
      typeof parentValidationOwner.validateSubtree === 'function' &&
      typeof parentValidationOwner.validateAll === 'function'
    );
  }

  async function rollbackCommittedWrites(previousValues: Record<string, unknown>) {
    applyCommittedWrites(previousValues, { parentForm, scopePath, parentScope });

    if (parentForm) {
      await settleParentValidation();
    } else if (hasUsableParentValidationOwner()) {
      await settleParentValidation();
    }
  }

  async function validateCommittedDraftLocally(
    draftValues: Record<string, unknown>,
  ): Promise<boolean> {
    if (!draftForm) {
      return true;
    }

    const currentDraftValues = readDetailDraftValues(draftForm).draftValues ?? {};
    draftForm.setValues(buildDraftValuesFromCommitResult(draftValues, currentDraftValues));
    const result = await draftForm.validateAll('commit');

    if (!result.ok) {
      setDraftErrorSafe(result.errors[0]?.message ?? validationMessage);
      return false;
    }

    return true;
  }

  async function handleOpen() {
    if (effectiveDisabled) return;

    const openToken = openSequencer.nextToken();
    beginOpen();

    try {
      const adaptedValue = await runTransformIn(
        schemaProps.transformInAction,
        {
          rawValue: currentValue,
          readOnly,
        },
        runAdaptationAction,
      );

      const initialValues = buildDetailDraftInitialValues(adaptedValue, getInitialValues());
      draftInitialValuesRef.current = initialValues;

      const newDraftForm = runtime.createFormRuntime({
        id: `detail-view-draft:${scopePath ?? 'static'}:${Date.now()}`,
        initialValues,
        parentScope,
        validation: props.templateNode.validationPlan,
      });

      if (!openSequencer.isCurrent(openToken)) {
        newDraftForm.dispose();
        return;
      }

      openDraft(newDraftForm);
    } finally {
      if (openSequencer.isCurrent(openToken)) {
        finishOpen();
      }
    }
  }

  async function settleParentValidation(): Promise<boolean> {
    const result = parentForm
      ? scopePath
        ? await parentForm.validateSubtree(scopePath, 'commit')
        : await parentForm.validateAll('commit')
      : hasUsableParentValidationOwner()
        ? scopePath
          ? await parentValidationOwner!.validateSubtree(scopePath, 'commit')
          : await parentValidationOwner!.validateAll('commit')
        : undefined;

    if (!result) {
      return true;
    }

    if (!result.ok) {
      setDraftErrorSafe(result.errors[0]?.message ?? validationMessage);
      return false;
    }

    return true;
  }

  async function applyCommitResult(draftValues: Record<string, unknown>): Promise<boolean> {
    const writes = buildCommittedWrites(draftValues, scopePath);
    const previousValues = Object.fromEntries(
      Object.keys(writes).map((path) => [
        path,
        readCurrentValueAtPath(path, { parentForm, scopePath, formProjectedValue, currentValue, parentScope }),
      ]),
    );

    // 19-01: the apply→validate→rollback chain must converge on rollback even
    // when applying the writes or the parent validation throws (validation
    // actions rethrow through the validateSubtree seam). Without this guard
    // the committed writes stay in the parent scope while the caller only
    // sees the "confirm failed" notification — ghost writes with a failed
    // confirm. Behavior mirrors the explicit !settled / !draftValid branches:
    // restore previousValues, then let the error escape.
    try {
      applyCommittedWrites(writes, { parentForm, scopePath, parentScope });

      if (parentForm) {
        const settled = await settleParentValidation();
        if (!settled) {
          await rollbackCommittedWrites(previousValues);
          return false;
        }

        const draftValid = await validateCommittedDraftLocally(draftValues);
        if (!draftValid) {
          await rollbackCommittedWrites(previousValues);
          return false;
        }

        return true;
      }

      if (hasUsableParentValidationOwner()) {
        const settled = await settleParentValidation();
        if (!settled) {
          await rollbackCommittedWrites(previousValues);
          return false;
        }
      }

      const draftValid = await validateCommittedDraftLocally(draftValues);
      if (!draftValid) {
        await rollbackCommittedWrites(previousValues);
        return false;
      }

      return true;
    } catch (error) {
      await rollbackCommittedWrites(previousValues);
      throw error;
    }
  }

  async function handleConfirm() {
    if (readOnly || !draftForm) return;

    const confirmToken = beginConfirm();

    if (confirmToken == null) {
      return;
    }

    try {
      const result = await draftForm.validateAll('submit');
      if (!confirmSequencer.isCurrent(confirmToken)) {
        return;
      }

      if (!result.ok) {
        setDraftErrorSafe(validationMessage);
        return;
      }

      const { workingValue } = readDetailDraftValues(draftForm);

      const validation = await runValidate(
        schemaProps.validateValueAction,
        {
          workingValue,
          originalValue: currentValue,
        },
        runAdaptationAction,
      );

      if (!confirmSequencer.isCurrent(confirmToken)) {
        return;
      }

      if (parentForm && scopePath) {
        publishValidateResultErrors(validation, scopePath, parentForm);
      }

      if (!validation.valid) {
        setDraftErrorSafe(validation.issues?.[0]?.message ?? validationMessage);
        return;
      }

      const commitResult = await runTransformOut(
        schemaProps.transformOutAction,
        {
          workingValue,
          originalValue: currentValue,
          readOnly,
        },
        runAdaptationAction,
      );

      if (!confirmSequencer.isCurrent(confirmToken)) {
        return;
      }

      const commitApplied = await applyCommitResult(
        typeof commitResult === 'object' && commitResult !== null
          ? (commitResult as Record<string, unknown>)
          : { __value: commitResult },
      );

      if (!confirmSequencer.isCurrent(confirmToken)) {
        return;
      }

      if (!commitApplied) {
        return;
      }

      bumpViewerRevision();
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
  return (
    <div
      className={cn('nop-detail-view', props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
    >
      <FieldLabel content={labelContent} />
      <div data-slot="detail-view-viewer">{viewerContent}</div>
      {!effectiveDisabled && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={triggerLabel}
          aria-busy={opening || undefined}
          onClick={() => {
            handleOpen().catch((error) => {
              reportOpenFailure(error);
            });
          }}
        >
          {opening ? <Spinner className="size-4" aria-hidden="true" /> : null}
          {triggerLabel}
        </Button>
      )}
      <DetailSurface
        open={open}
        mode={surfaceMode}
        title={surfaceTitle}
        bodySlot="detail-view-surface-body"
        readOnly={readOnly}
        size={(schemaProps.surface as { size?: string } | undefined)?.size}
        placement={(schemaProps.surface as { placement?: string } | undefined)?.placement}
        onClose={handleCancel}
        isDirty={readOnly ? undefined : isDraftDirty}
        footer={
          <DetailDraftFooter
            error={draftError}
            errorSlot="detail-view-draft-error"
            confirming={confirming}
            onCancel={handleCancel}
            onConfirm={() => {
              handleConfirm().catch((error) => {
                logDetailViewAsyncError('confirm', error);
                reportConfirmFailure(error);
              });
            }}
          />
        }
      >
        <DetailDraftBody
          form={draftForm}
          bodySlot="detail-view-draft-body"
          staticReadOnly={readOnly}
        >
          {editContent}
        </DetailDraftBody>
      </DetailSurface>
    </div>
  );
}

export const detailViewRendererBinding: RendererBinding = bindComponent(
  detailViewRendererDefinition,
  DetailViewRenderer,
);
