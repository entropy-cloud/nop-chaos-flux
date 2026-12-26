import React from 'react';
import type {
  ActionSchema,
  CompiledRuntimeValue,
  RendererComponentProps,
} from '@nop-chaos/flux-core';
import { writeFieldValue } from './write-field-value.js';
import { PICKER_HANDLE_METHODS } from './picker-capability-contracts.js';
import { getIn, isRecord } from '@nop-chaos/flux-core';
import {
  useCurrentForm,
  useCurrentFormState,
  useCurrentValidationScope,
  useInputComponentHandle,
  useRenderScope,
  useRendererEnv,
  useSchemaProps,
  useScopeSelector,
  PickerRuntimeContext,
  bindComponent,
} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ScopeRef } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import { Button, cn } from '@nop-chaos/ui';
import { XIcon } from 'lucide-react';
import type { PickerSchema } from './composite-field/composite-schemas.js';
import { resolveSelectedLabel } from './option-normalize.js';
import {
  useFieldPresentation,
} from '@nop-chaos/flux-renderers-form';
import { PICKER_ROWS_STATE_PATH, PICKER_SELECTION_STATE_PATH } from './picker-state.js';
// WI5 internal locals-registration contract (runtime scopes attach it).
type LocalsHost = ScopeRef & {
  __registerLocals__?: (locals: Record<string, unknown>) => void;
  __registerLocalsCell__?: (root: string, initial?: Record<string, unknown>) => void;
};
import {
  normalizeFieldValues,
  type PickerValue,
  extractRowsFromActionResult,
  mapSelectionRows,
  selectionToRowKeys,
} from './picker-helpers.js';
import { PickerDropdown } from './picker-dropdown.js';
import { PickerTags } from './picker-tags.js';

/**
 * Picker field. v3 design:
 *  - `pickerSchema` (region) is the sole popup content definition — any
 *    BaseSchema (CRUD / list / tree / form). The picker never inspects what
 *    the content is.
 *  - `pickerPopup` is the popup surface config (dialog / drawer / popover).
 *  - Binding protocol is a single channel: the popup surface's fixed scope
 *    variables (`$_picker.selection` / `$_picker.rows`). Content publishes
 *    via its OWN config (e.g. CRUD `selectionStatePath`) pointed at these
 *    names by the schema author or converter; instance isolation comes from
 *    scope locality, not dynamic path mangling.
 *  - Non-publishing content (buttons etc.) submits through the built-in
 *    `pick` action, delivered via the ambient picker runtime handle.
 *  - `valueField`/`labelField` map selection rows to the form-bound field.
 */
export function PickerRenderer(props: RendererComponentProps<PickerSchema>) {
  const schemaProps = useSchemaProps(props) as PickerSchema;
  const scope = useRenderScope();
  // WI1 followups (WI5 Deferred reopen): the popup surface's `$_picker` state
  // lives in a writable LocalCell (design §2.3 rule 2). Path names stay
  // byte-identical; writes route through the locals channel instead of the
  // business snapshot. Idempotent: render re-entry keeps the live cell.
  (scope as LocalsHost).__registerLocalsCell__?.('$_picker', { selection: [], rows: [] });
  const currentForm = useCurrentForm();
  const validationOwner = useCurrentValidationScope();
  const env = useRendererEnv();
  const name = String(schemaProps.name ?? '');
  const hasName = name.length > 0;
  const multiple = schemaProps.multiple === true;
  const valueField =
    typeof schemaProps.valueField === 'string' ? schemaProps.valueField : undefined;
  const labelField =
    typeof schemaProps.labelField === 'string' ? schemaProps.labelField : undefined;
  const itemClearable = schemaProps.itemClearable !== false;
  const joinValues = schemaProps.joinValues === true;
  const delimiter = schemaProps.delimiter ?? ',';
  const extractValue = schemaProps.extractValue !== false;
  const labelTplProgram = props.templateNode.structuralFields?.labelTpl as
    | CompiledRuntimeValue<string>
    | undefined;
  const maxTagCount =
    typeof schemaProps.overflowConfig?.maxTagCount === 'number'
      ? schemaProps.overflowConfig.maxTagCount
      : undefined;
  const embed = schemaProps.embed === true;
  const pickerPopupConfig = schemaProps.pickerPopup;
  const hasPickerPopup = pickerPopupConfig !== undefined && pickerPopupConfig !== false;
  const popupConfig = (
    hasPickerPopup && typeof pickerPopupConfig === 'object' ? pickerPopupConfig : {}
  ) as {
    type?: 'dialog' | 'drawer' | 'popover';
    title?: string;
    size?: 'xs' | 'sm' | 'default' | 'lg' | 'xl' | 'full';
    placement?: 'left' | 'right' | 'top' | 'bottom';
    width?: string | number;
    confirmText?: string;
    cancelText?: string;
  };
  const surfaceType = popupConfig.type ?? 'dialog';
  const surfaceSize = popupConfig.size ?? 'default';
  const placement: 'left' | 'right' | 'top' | 'bottom' =
    popupConfig.placement ?? (surfaceType === 'popover' ? 'bottom' : 'right');
  const popupTitle = popupConfig.title ?? t('flux.picker.select', { defaultValue: 'Select' });

  // `pickerSchema` is declared as a REGION (deferred template area, same as
  // combo items / detail-view content): its nested schemas are NOT value-
  // compiled in the picker's scope — `${item.*}` expressions evaluate inside
  // the content renderer's own item scope.
  const pickerSchemaRegion = props.regions.pickerSchema;
  const hasContentSchema = Boolean(pickerSchemaRegion?.templateNode);

  const presentation = useFieldPresentation(name, validationOwner, {
    disabled: schemaProps.disabled === true,
    required: schemaProps.required === true,
    readOnly: schemaProps.readOnly === true,
  });

  const formValue = useCurrentFormState(
    (state) => (currentForm && hasName ? getIn(state.values, name) : undefined),
    Object.is,
    { enabled: Boolean(currentForm && hasName), path: hasName ? name : undefined },
  );
  const scopeValue = useScopeSelector(
    (scopeData) => (currentForm || !hasName ? undefined : getIn(scopeData, name)),
    Object.is,
    {
      enabled: Boolean(!currentForm && hasName),
      fallback: undefined,
      paths: hasName ? [name] : undefined,
    },
  );
  const rawFieldValue = currentForm ? formValue : scopeValue;

  const [open, setOpen] = React.useState(false);
  const pickedRef = React.useRef<PickerValue[]>([]);
  const pendingRowsRef = React.useRef<
    Map<PickerValue, { label: string; row: Record<string, unknown> }>
  >(new Map());

  // Single binding channel: the popup surface's well-known scope variables.
  // Content publishes selection via its OWN config (selectionStatePath etc.),
  // pointed at these names by the schema author/converter.
  const publishedSelection = useScopeSelector(
    (scopeData) => {
      const raw = getIn(scopeData, PICKER_SELECTION_STATE_PATH);
      return Array.isArray(raw) ? raw : [];
    },
    (a, b) =>
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => v === b[i]),
    {
      enabled: open,
      fallback: [],
      paths: open ? [PICKER_SELECTION_STATE_PATH] : undefined,
    },
  );

  const selectedValues = React.useMemo(
    () => normalizeFieldValues(rawFieldValue, valueField),
    [rawFieldValue, valueField],
  );

  const [resolvedLabelCache, setResolvedLabelCache] = React.useState<Record<string, string>>({});
  const [selectionRows, setSelectionRows] = React.useState<
    Map<PickerValue, { label: string; row: Record<string, unknown> }>
  >(() => new Map());
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const labelResolveRequestedRef = React.useRef<string | null>(null);

  const interactionDisabled = presentation.effectiveDisabled || presentation.readOnly;
  const labelResolveAction = schemaProps.labelResolveAction;
  const autoFillProgram = props.templateNode.structuralFields?.autoFill as
    | CompiledRuntimeValue<Record<string, unknown>>
    | undefined;

  // labelTpl: pre-evaluated per selected value in an effect (render-time
  // createScope/evaluate is illegal — autoFill evaluates in callbacks only).
  const [tplHtml, setTplHtml] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    if (!labelTplProgram || selectedValues.length === 0) {
      setTplHtml({});
      return;
    }
    const next: Record<string, string> = {};
    for (const value of selectedValues) {
      const row = selectionRows.get(value)?.row;
      if (!row) continue;
      // WI5 unified locals frame: `{ row→record }` bare-name mapping kept.
      const rowScope = props.helpers.createScope({ record: row, row });
      (rowScope as LocalsHost).__registerLocals__?.({ $slot: { record: row } });
      try {
        next[String(value)] = String(
          props.helpers.evaluateCompiled(labelTplProgram, rowScope) ?? '',
        );
      } finally {
        props.helpers.disposeScope(rowScope.id);
      }
    }
    setTplHtml(next);
  }, [labelTplProgram, props.helpers, selectedValues, selectionRows]);

  const selectedLabel = React.useMemo(() => {
    if (!multiple && isRecord(rawFieldValue) && labelField) {
      const rawLabel = rawFieldValue[labelField];
      if (typeof rawLabel === 'string' || typeof rawLabel === 'number') {
        return String(rawLabel);
      }
    }
    if (multiple && Array.isArray(rawFieldValue)) {
      const rawLabels = rawFieldValue
        .filter(isRecord)
        .map((item) => item[labelField ?? 'name'])
        .filter((v): v is string | number => typeof v === 'string' || typeof v === 'number')
        .map(String);
      if (rawLabels.length > 0) return rawLabels.join(', ');
    }
    if (labelTplProgram && selectedValues.length > 0) {
      const key2 = String(selectedValues[0]);
      if (Object.prototype.hasOwnProperty.call(tplHtml, key2)) {
        const html = tplHtml[key2];
        return html || resolvedLabelCache[key2] || selectedValues[0];
      }
    }
    const cachedLabels = selectedValues.map((value) => resolvedLabelCache[String(value)]);
    if (cachedLabels.some((value) => value)) {
      return cachedLabels.filter((value): value is string => Boolean(value)).join(', ');
    }
    return resolveSelectedLabel(
      multiple ? selectedValues : selectedValues[0],
      [],
      t('flux.picker.placeholder', { defaultValue: 'Not selected' }),
    );
  }, [
    labelField,
    labelTplProgram,
    multiple,
    rawFieldValue,
    resolvedLabelCache,
    selectedValues,
    tplHtml,
  ]);

  const writeValue = React.useCallback(
    (next: unknown) => {
      if (currentForm && name) {
        if (!currentForm.isTouched(name)) {
          currentForm.touchField(name);
        }
        currentForm.setValue(name, next);
        writeFieldValue(currentForm, name, name, 'change');
        return;
      }
      scope.update(name, next);
    },
    [currentForm, name, scope],
  );

  const applyAutoFill = React.useCallback(
    (row: Record<string, unknown> | undefined) => {
      if (!currentForm || !autoFillProgram || !row) {
        return;
      }
      // WI5 unified locals frame: `{ row→record }` bare-name mapping kept.
      const rowScope = props.helpers.createScope({ record: row, row });
      (rowScope as LocalsHost).__registerLocals__?.({ $slot: { record: row } });
      let resolved: Record<string, unknown>;
      try {
        resolved = props.helpers.evaluateCompiled(autoFillProgram, rowScope) as Record<
          string,
          unknown
        >;
      } finally {
        props.helpers.disposeScope(rowScope.id);
      }
      for (const [targetPath, value] of Object.entries(resolved)) {
        currentForm.setValue(targetPath, value);
      }
    },
    [autoFillProgram, currentForm, props.helpers],
  );

  // Label reactive resolution via the picker-level labelResolveAction.
  React.useEffect(() => {
    if (!labelResolveAction || selectedValues.length === 0) {
      return;
    }
    const uncached = selectedValues.filter((value) => !resolvedLabelCache[String(value)]);
    if (uncached.length === 0) {
      return;
    }
    const requestKey = JSON.stringify(uncached);
    if (labelResolveRequestedRef.current === requestKey) {
      return;
    }
    labelResolveRequestedRef.current = requestKey;
    void props.helpers
      .dispatch(labelResolveAction as ActionSchema, {
        scope,
        evaluationBindings: {
          value: multiple ? uncached : uncached[0],
          values: uncached,
        },
      })
      .then((result) => {
        if (result.ok && !result.cancelled) {
          const rows = extractRowsFromActionResult(result.data);
          const rowMap = mapSelectionRows({ rows, valueKey: valueField, labelKey: labelField });
          setSelectionRows((current) => new Map([...current, ...rowMap]));
          setResolvedLabelCache((current) => {
            const next = { ...current };
            for (const [value, entry] of rowMap.entries()) {
              next[String(value)] = entry.label;
            }
            return next;
          });
        } else {
          labelResolveRequestedRef.current = null;
        }
      })
      .catch(() => {
        labelResolveRequestedRef.current = null;
      });
  }, [
    labelField,
    labelResolveAction,
    multiple,
    props.helpers,
    resolvedLabelCache,
    scope,
    selectedValues,
    valueField,
  ]);

  // Seed the well-known publish variable with the current value on open so
  // publishing content initializes with the field's current selection.
  React.useEffect(() => {
    if (!open) {
      return;
    }
    scope?.update(PICKER_SELECTION_STATE_PATH, selectionToRowKeys(selectedValues));
  }, [open, scope, selectedValues]);

  const resetPendingDraft = React.useCallback(() => {
    pickedRef.current = [];
    pendingRowsRef.current = new Map();
  }, []);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        resetPendingDraft();
      }
      setOpen(nextOpen);
    },
    [resetPendingDraft],
  );

  const openDialog = React.useCallback(() => {
    if (!hasPickerPopup && !hasContentSchema) {
      env?.notify?.(
        'warning',
        t('flux.picker.configMissing', { defaultValue: 'Picker dialog is not configured' }),
      );
      return;
    }
    resetPendingDraft();
    setOpen(true);
  }, [env, hasContentSchema, hasPickerPopup, resetPendingDraft]);

  const clearValue = React.useCallback(() => {
    if (interactionDisabled) {
      return;
    }
    resetPendingDraft();
    scope?.update(PICKER_SELECTION_STATE_PATH, []);
    writeValue(
      schemaProps.resetValue !== undefined ? schemaProps.resetValue : multiple ? [] : undefined,
    );
    void props.events.onPick?.();
  }, [
    interactionDisabled,
    multiple,
    props.events,
    resetPendingDraft,
    schemaProps.resetValue,
    scope,
    writeValue,
  ]);

  // Confirm reads ONLY the well-known publish variables. Content that
  // published nothing contributes nothing — the picker never inspects what
  // the content is.
  const confirmSelection = React.useCallback(() => {
    const publishedRaw = scope?.get?.(PICKER_SELECTION_STATE_PATH);
    const publishedKeys = Array.isArray(publishedRaw)
      ? publishedRaw.map((value) => String(value))
      : [];
    const publishedRows = extractRowsFromActionResult(scope?.get?.(PICKER_ROWS_STATE_PATH));
    const publishedRowMap = mapSelectionRows({
      rows: publishedRows,
      valueKey: valueField,
      labelKey: labelField,
    });

    const rows = new Map<PickerValue, { label: string; row: Record<string, unknown> }>(
      selectionRows,
    );
    if (pendingRowsRef.current.size > 0) {
      const pendingSnapshot = pendingRowsRef.current;
      for (const [v, entry] of pendingSnapshot.entries()) {
        rows.set(v, entry);
      }
      setSelectionRows((current) => new Map([...current, ...pendingSnapshot]));
      setResolvedLabelCache((current) => {
        const next = { ...current };
        for (const [v, entry] of pendingSnapshot.entries()) {
          next[String(v)] = entry.label;
        }
        return next;
      });
      pendingRowsRef.current = new Map();
    }
    const nextValues: PickerValue[] = [];

    // Channel 1: pick-triggered accumulation (button-driven content).
    for (const value of pickedRef.current) {
      nextValues.push(value);
    }
    // Channel 2: scope-published selection (selectionStatePath content, e.g. CRUD).
    for (const key of publishedKeys) {
      if (nextValues.some((value) => String(value) === key)) {
        continue;
      }
      const optionMatch = rows.get(key as PickerValue);
      if (optionMatch) {
        nextValues.push(optionMatch.row[valueField ?? 'value'] as PickerValue);
        continue;
      }
      const published = Array.from(publishedRowMap.entries()).find(
        ([value]) => String(value) === key,
      );
      if (published) {
        nextValues.push(published[0]);
        rows.set(published[0], published[1]);
        continue;
      }
      nextValues.push(key as PickerValue);
    }

    const finalValues = multiple ? nextValues : nextValues.slice(0, 1);
    if (!multiple && finalValues.length === 0) {
      // G1: an empty Confirm never silently clears the field — just close.
      resetPendingDraft();
      setOpen(false);
      return;
    }
    const firstSelected = finalValues.length > 0 ? rows.get(finalValues[0])?.row : undefined;
    applyAutoFill(firstSelected);
    const baseValue = multiple ? finalValues : finalValues[0];
    const writeVal =
      !extractValue && firstSelected
        ? multiple
          ? finalValues.map((v) => rows.get(v)?.row ?? v)
          : firstSelected
        : baseValue;
    resetPendingDraft();
    writeValue(joinValues && multiple ? (finalValues as PickerValue[]).join(delimiter) : writeVal);
    setOpen(false);
    void props.events.onPick?.();
  }, [
    applyAutoFill,
    extractValue,
    joinValues,
    delimiter,
    labelField,
    multiple,
    props.events,
    resetPendingDraft,
    scope,
    selectionRows,
    valueField,
    writeValue,
  ]);

  useInputComponentHandle({
    id: props.id,
    name: name || undefined,
    type: 'picker',
    cid: props.meta.cid,
    methods: PICKER_HANDLE_METHODS,
    getFocusTarget: () => triggerRef.current,
    isInteractive: () => !interactionDisabled,
    isVisible: () => props.meta.visible,
    openMenu: openDialog,
    clearValue,
  });

  const contentNode = React.useMemo(
    () =>
      (embed || open) && pickerSchemaRegion
        ? (pickerSchemaRegion.render({ pathSuffix: 'pickerContent' }) as React.ReactNode)
        : null,
    [embed, open, pickerSchemaRegion],
  );

  // `pick` action callback (ambient handle for the popup subtree). Pick is the
  // commit trigger: map the picked value via valueField/labelField, write it
  // into the outer scope (form field), close the popup. The action layer knows
  // nothing about the picker; the picker knows nothing about what fired it.
  const handlePick = React.useCallback(
    (args: { value?: unknown; rows?: unknown }) => {
      const value = args.value;
      const rawRows = args.rows;
      const rowList = Array.isArray(rawRows)
        ? rawRows.filter(isRecord)
        : isRecord(rawRows)
          ? [rawRows]
          : [];
      if (rowList.length > 0) {
        const rowMap = mapSelectionRows({
          rows: rowList,
          valueKey: valueField,
          labelKey: labelField,
        });
        // Ref, not state: any PickerRenderer state update during the popup
        // content's fragment-scope pending window re-renders the subtree and
        // breaks region row bindings. Landed into state at Confirm time.
        for (const [v, entry] of rowMap.entries()) {
          pendingRowsRef.current.set(v, entry);
        }
      }
      const firstRow = rowList[0];
      applyAutoFill(firstRow);
      if (multiple) {
        // Item selection does not commit; the popup Confirm commits the
        // accumulated set in one shot (adjudication 2026-09-02). Accumulated
        // in a ref: re-rendering during the popup content's fragment-scope
        // pending window breaks region bindings (row `${item.*}` evaluates
        // against an uncommitted scope version).
        const exists = pickedRef.current.some((existing) => String(existing) === String(value));
        pickedRef.current = exists
          ? pickedRef.current.filter((existing) => String(existing) !== String(value))
          : [...pickedRef.current, value as PickerValue];
        return { ok: true, data: value };
      }
      resetPendingDraft();
      writeValue(extractValue ? value : (rowList[0] ?? value));
      setOpen(false);
      void props.events.onPick?.();
      return { ok: true, data: value };
    },
    [
      applyAutoFill,
      extractValue,
      labelField,
      multiple,
      props.events,
      resetPendingDraft,
      valueField,
      writeValue,
    ],
  );

  const pickerRuntimeValue = React.useMemo(() => ({ pick: handlePick }), [handlePick]);

  const wrappedContent = contentNode ? (
    <PickerRuntimeContext value={pickerRuntimeValue}>
      {contentNode}
    </PickerRuntimeContext>
  ) : null;

  // Labels for committed selected values (tags + labelTpl), resolved from the
  // pick/label caches — never from content-structure assumptions.
  const selectionLabels = React.useMemo(
    () =>
      selectedValues.map((value) => {
        const entry = selectionRows.get(value);
        const label = resolvedLabelCache[String(value)] ?? entry?.label ?? String(value);
        const row = entry?.row;
        const html = labelTplProgram ? (tplHtml[String(value)] ?? '') : '';
        return { value, label, row, html };
      }),
    [labelTplProgram, resolvedLabelCache, selectionRows, selectedValues, tplHtml],
  );

  if (!props.meta.visible) {
    return null;
  }

  const confirmDisabled =
    !multiple && publishedSelection.length === 0 && pickedRef.current.length === 0;

  if (embed) {
    return (
      <div
        className={cn('nop-picker nop-picker-embed', 'flex flex-col gap-2', props.meta.className)}
      >
        {wrappedContent}
      </div>
    );
  }

  return (
    <div className={cn('nop-picker', 'flex items-center gap-2', props.meta.className)}>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="sm"
        data-slot="picker-trigger"
        disabled={interactionDisabled}
        onClick={openDialog}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span
          className="truncate"
          data-testid="picker-selected-label"
          data-slot="picker-selected-label"
        >
          {selectedLabel}
        </span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        data-slot="picker-clear"
        disabled={interactionDisabled || selectedValues.length === 0}
        aria-label={t('flux.picker.clear', { defaultValue: 'Clear selection' })}
        onClick={clearValue}
      >
        <XIcon className="size-4" />
      </Button>
      <input
        type="hidden"
        data-testid="picker-value"
        value={JSON.stringify(multiple ? selectedValues : (selectedValues[0] ?? ''))}
        readOnly
      />

      {multiple && selectedValues.length > 0 && (
        <PickerTags
          selectionLabels={selectionLabels}
          selectedValues={selectedValues}
          maxTagCount={maxTagCount}
          itemClearable={itemClearable}
          interactionDisabled={interactionDisabled}
          onRemoveTag={(value) => {
            pickedRef.current = pickedRef.current.filter((v) => String(v) !== String(value));
            const nextSelected = selectedValues.filter((v) => String(v) !== String(value));
            scope?.update(PICKER_SELECTION_STATE_PATH, selectionToRowKeys(nextSelected));
            if (!extractValue && Array.isArray(rawFieldValue)) {
              const nextRaw = rawFieldValue.filter((entry) => {
                if (isRecord(entry)) {
                  const entryVal = valueField ? entry[valueField] : (entry.value ?? entry.id);
                  return String(entryVal) !== String(value);
                }
                return String(entry) !== String(value);
              });
              writeValue(nextRaw);
              return;
            }
            writeValue(joinValues ? nextSelected.join(delimiter) : nextSelected);
          }}
          onItemClick={() => void props.events.onItemClick?.()}
        />
      )}

      <PickerDropdown
        open={open}
        onOpenChange={handleOpenChange}
        surfaceType={surfaceType}
        surfaceSize={surfaceSize}
        placement={placement}
        width={popupConfig.width}
        title={popupTitle}
        content={wrappedContent}
        confirmDisabled={confirmDisabled}
        onConfirm={confirmSelection}
        onCancel={() => handleOpenChange(false)}
        confirmText={popupConfig.confirmText}
        cancelText={popupConfig.cancelText}
      />
    </div>
  );
}

import { pickerRendererDefinition } from './picker-renderer-definition.js';
export const pickerRendererBinding: RendererBinding = bindComponent(
  pickerRendererDefinition,
  PickerRenderer,
);
