import React from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import {
  useCurrentForm,
  useCurrentValidationScope,
  useRendererRuntime,
} from '@nop-chaos/flux-react';
import { useFieldPresentation } from '@nop-chaos/flux-renderers-form';
import type { DetailFieldSchema } from '../composite-field/composite-schemas.js';
import {
  publishValidateResultErrors,
  runTransformIn,
  runTransformOut,
  runValidate,
} from './value-adaptation-helper.js';
import {
  useDetailAdaptationAction,
  useDetailDraftControllerState,
} from './detail-draft-controller.js';
import { logDetailFieldAsyncError, toAsyncFailureMessage } from './detail-field-async.js';

export function useDetailFieldInlineEditing({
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
}: {
  schemaProps: RendererComponentProps<DetailFieldSchema>["props"];
  fieldValue: unknown;
  name: string;
  hasName: boolean;
  readOnly: boolean;
  presentation: ReturnType<typeof useFieldPresentation>;
  runtime: ReturnType<typeof useRendererRuntime>;
  parentForm: ReturnType<typeof useCurrentForm>;
  parentValidationOwner: ReturnType<typeof useCurrentValidationScope>;
  validationMessage: string;
  confirmFailureMessage: string;
  runAdaptationAction: ReturnType<typeof useDetailAdaptationAction>;
  mountedRef: { current: boolean };
  openSequencer: ReturnType<typeof useDetailDraftControllerState>['openSequencer'];
  confirmSequencer: ReturnType<typeof useDetailDraftControllerState>['confirmSequencer'];
  reportOpenFailure: (error: unknown) => void;
  readCurrentParentValue: () => unknown;
  applyParentWriteback: (value: unknown) => void;
  settleParentValidation: (reportError?: (message: string) => void) => Promise<boolean>;
  rollbackParentWriteback: (
    previousValue: unknown,
    reportError?: (message: string) => void,
  ) => Promise<void>;
}) {
  const [inlinePhase, setInlinePhase] = React.useState<
    'idle' | 'opening' | 'editing' | 'confirming'
  >('idle');
  const [inlineDraft, setInlineDraft] = React.useState('');
  const [inlineError, setInlineError] = React.useState<string | undefined>(undefined);
  const inlineBusyRef = React.useRef(false);
  const inlineViewerRef = React.useRef<HTMLButtonElement | null>(null);
  const inlineEditorRef = React.useRef<HTMLInputElement | null>(null);
  const inlinePrevPhaseRef = React.useRef(inlinePhase);

  React.useEffect(() => {
    if (inlinePrevPhaseRef.current === inlinePhase) return;
    inlinePrevPhaseRef.current = inlinePhase;
    if (inlinePhase === 'editing') {
      inlineEditorRef.current?.focus();
    } else if (inlinePhase === 'idle') {
      inlineViewerRef.current?.focus();
    }
  }, [inlinePhase]);

  async function handleInlineOpen() {
    if (!hasName || !presentation.interactive || inlineBusyRef.current) return;

    const openToken = openSequencer.nextToken();
    inlineBusyRef.current = true;
    setInlineError(undefined);
    setInlinePhase('opening');

    try {
      const adaptedValue = await runTransformIn(
        schemaProps.transformInAction,
        { rawValue: fieldValue, name, readOnly },
        runAdaptationAction,
      );

      if (!mountedRef.current || !openSequencer.isCurrent(openToken)) return;

      inlineBusyRef.current = false;
      setInlineDraft(
        adaptedValue === null || adaptedValue === undefined ? '' : String(adaptedValue),
      );
      setInlinePhase('editing');
    } catch (error) {
      if (mountedRef.current && openSequencer.isCurrent(openToken)) {
        inlineBusyRef.current = false;
        setInlinePhase('idle');
        reportOpenFailure(error);
        throw error;
      }
    }
  }

  async function handleInlineCommit() {
    if (!hasName || inlineBusyRef.current) return;

    const confirmToken = confirmSequencer.nextToken();
    inlineBusyRef.current = true;
    setInlineError(undefined);
    setInlinePhase('confirming');

    const backToEditing = () => {
      inlineBusyRef.current = false;
      setInlinePhase('editing');
    };

    const reportInlineSettleFailure = (message: string) => {
      setInlineError(message);
      runtime?.env?.notify?.('warning', message);
    };

    try {
      const workingValue = inlineDraft;

      const validation = await runValidate(
        schemaProps.validateValueAction,
        { workingValue, originalValue: fieldValue, name },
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
        const issueMessage = validation.issues?.[0]?.message ?? validationMessage;
        setInlineError(issueMessage);
        runtime?.env?.notify?.('warning', issueMessage);
        backToEditing();
        return;
      }

      const writeback = await runTransformOut(
        schemaProps.transformOutAction,
        { workingValue, originalValue: fieldValue, name, readOnly },
        runAdaptationAction,
      );

      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      const previousValue = readCurrentParentValue();

      applyParentWriteback(writeback);

      const fieldValidationResult = await settleParentValidation(reportInlineSettleFailure);

      if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

      if (!fieldValidationResult) {
        await rollbackParentWriteback(previousValue, reportInlineSettleFailure);

        if (!mountedRef.current || !confirmSequencer.isCurrent(confirmToken)) return;

        backToEditing();
        return;
      }

      parentForm?.touchField(name);

      inlineBusyRef.current = false;
      setInlinePhase('idle');
      setInlineDraft('');
    } catch (error) {
      if (mountedRef.current && confirmSequencer.isCurrent(confirmToken)) {
        logDetailFieldAsyncError('confirm', error);
        const message = toAsyncFailureMessage(error, confirmFailureMessage);
        setInlineError(message);
        runtime?.env?.notify?.('warning', message);
        backToEditing();
      }
    }
  }

  function handleInlineCancel() {
    if (inlineBusyRef.current) return;
    setInlineDraft('');
    setInlineError(undefined);
    setInlinePhase('idle');
  }

  return {
    inlinePhase,
    inlineDraft,
    setInlineDraft,
    inlineError,
    inlineViewerRef,
    inlineEditorRef,
    handleInlineOpen,
    handleInlineCommit,
    handleInlineCancel,
  };
}
