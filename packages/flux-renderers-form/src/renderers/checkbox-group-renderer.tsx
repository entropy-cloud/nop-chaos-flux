import { useMemo, useRef, useState } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { type SourceTransientState } from '@nop-chaos/flux-react';
import { useStandardFieldHandle } from '../use-standard-field-handle.js';
import { t } from '@nop-chaos/flux-i18n';
import { Checkbox, cn, Label, Spinner, useIsMobile } from '@nop-chaos/ui';
import { useFormFieldFromProps } from '../field-utils.js';
import type { CheckboxGroupSchema } from '../schemas.js';
import {
  checkboxGroupAdapter,
  type ChoiceOption,
  getChoiceOptionKey,
  getSourceErrorMessage,
  sanitizeChoiceOptions,
} from './input-choice-renderers.js';
import { resolveSourceErrorRefs } from './source-error-refs.js';
import { shouldStackChoicesVertically } from './mobile-touch-utils.js';
import { useDictOptions } from './use-dict-options.js';

// plan 549 (IS-component-handles-001): clear was a dead control — the handle
// only declared focus, so component:clear resolved to "Unsupported component
// method" and was silently swallowed.
const CHECKBOX_GROUP_METHODS = ['focus', 'clear'] as const;

export function CheckboxGroupRenderer(props: RendererComponentProps<CheckboxGroupSchema>) {
  const name = String(props.props.name ?? '');
  const isMobile = useIsMobile();
  const { value, handlers, presentation } = useFormFieldFromProps(props, {
    adapter: checkboxGroupAdapter,
  });
  const selectedValues = value as unknown[];
  const dictName = props.props.dict as string | undefined;
  const dictState = useDictOptions(dictName);
  const hasDict = !!dictName;
  const options = useMemo(
    () => (hasDict ? dictState.options : sanitizeChoiceOptions(props.props.options)),
    [hasDict, dictState.options, props.props.options],
  );
  const horizontal = props.props.direction === 'horizontal';
  const mobileStack = shouldStackChoicesVertically(isMobile, options.length);
  const optionsSourceState = props.props.optionsSourceState as SourceTransientState | undefined;
  const loading = hasDict ? dictState.loading : optionsSourceState?.loading === true;
  const errorMessage = dictState.errorMessage ?? getSourceErrorMessage(optionsSourceState);
  // cid-qualified so same-name instances (combo rows) don't collide; the id
  // and its aria reference derive from the same variable, so they stay paired.
  const sourceError = resolveSourceErrorRefs({
    instanceKey: props.meta.cid != null ? `${name}-${props.meta.cid}` : name,
    errorMessage,
  });
  const groupLabel = String((props.props.label ?? name) || '') || undefined;
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useStandardFieldHandle({
    id: props.id,
    name,
    type: 'checkbox-group',
    cid: props.meta.cid,
    methods: CHECKBOX_GROUP_METHODS,
    getFocusTarget: () =>
      wrapperRef.current?.querySelector<HTMLElement>('button, [role="checkbox"], input') ?? null,
    interactive: presentation.interactive,
    visible: props.meta.visible !== false,
    clearValue: () => commit([]),
  });

  const checkAllEnabled = props.props.checkAll === true;
  const maxSelected =
    typeof props.props.maxSelected === 'number' && props.props.maxSelected >= 0
      ? props.props.maxSelected
      : undefined;
  const minSelected =
    typeof props.props.minSelected === 'number' && props.props.minSelected >= 0
      ? props.props.minSelected
      : undefined;

  const groupDisabled = loading || presentation.effectiveDisabled;

  const selectableOptions = options.filter((option) => !option.disabled);
  const selectedCount = selectedValues.length;
  const maxReached = maxSelected !== undefined && selectedCount >= maxSelected;

  // [G2-视角4-02] user-visible feedback for the max/min caps: blocked toggles
  // set a transient hint; while the cap is reached the hint is proactive so
  // the capped/disabled options are self-explanatory.
  const [limitHint, setLimitHint] = useState<string | null>(null);
  const capHint = maxReached ? t('flux.form.checkboxMaxSelected', { max: maxSelected }) : null;
  const activeLimitHint = limitHint ?? capHint;

  // O(1) per-option membership instead of selectedValues.some per option
  // (select-all state used to be O(options × selected) per render).
  const selectedValueSet = useMemo(() => new Set(selectedValues), [selectedValues]);
  const isSelected = (option: ChoiceOption) => selectedValueSet.has(option.value);

  function commit(nextValue: unknown[]) {
    handlers.onChange(nextValue);
  }

  function toggleOption(option: ChoiceOption, nextChecked: boolean) {
    if (!presentation.interactive) {
      return;
    }
    const currentlySelected = isSelected(option);
    if (nextChecked === currentlySelected) {
      return;
    }
    if (nextChecked) {
      if (maxSelected !== undefined && selectedValues.length >= maxSelected) {
        // [G2-视角4-02] the cap rejected the request — say so instead of a
        // silent return.
        setLimitHint(t('flux.form.checkboxMaxSelected', { max: maxSelected }));
        return;
      }
      setLimitHint(null);
      commit([...selectedValues, option.value]);
    } else {
      if (minSelected !== undefined && selectedValues.length - 1 < minSelected) {
        // [G2-视角4-02] blocked uncheck below the minimum — announce the floor.
        setLimitHint(t('flux.form.checkboxMinSelected', { min: minSelected }));
        return;
      }
      setLimitHint(null);
      commit(selectedValues.filter((candidate: unknown) => !Object.is(candidate, option.value)));
    }
  }

  function handleCheckAllToggle(nextChecked: boolean) {
    if (!presentation.interactive) {
      return;
    }
    if (nextChecked) {
      const target = selectableOptions.map((option) => option.value);
      const clamped = maxSelected !== undefined ? target.slice(0, maxSelected) : target;
      // [G2-视角4-02] a clamped check-all silently picked fewer options than
      // requested — explain the clamp.
      setLimitHint(
        maxSelected !== undefined && target.length > clamped.length
          ? t('flux.form.checkboxMaxSelected', { max: maxSelected })
          : null,
      );
      commit(clamped);
    } else {
      setLimitHint(null);
      commit([]);
    }
  }

  const checkAllState = (() => {
    if (!checkAllEnabled || selectableOptions.length === 0) {
      return { checked: false, indeterminate: false };
    }
    const selectableSelectedCount = selectableOptions.filter(isSelected).length;
    const fullySelected = selectableSelectedCount === selectableOptions.length;
    return {
      checked: fullySelected,
      indeterminate: selectableSelectedCount > 0 && !fullySelected,
    };
  })();

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'nop-checkbox-group',
        'nop-checkbox-group-wrapper',
        mobileStack
          ? 'flex flex-col gap-1'
          : horizontal
            ? 'flex flex-wrap items-center gap-3'
            : 'flex flex-col gap-2.5',
        props.meta.className,
      )}
      data-slot="checkbox-group-wrapper"
      data-mobile-stack={mobileStack ? 'true' : undefined}
      role="group"
      aria-label={groupLabel}
      aria-required={props.props.required ? true : undefined}
      aria-readonly={presentation.readOnly ? true : undefined}
      aria-describedby={sourceError.describedby}
    >
      {loading ? (
        <span data-slot="checkbox-group-loading" role="status" aria-live="polite">
          <Spinner className="size-4" aria-hidden="true" />
          <span>{t('flux.common.loading')}</span>
        </span>
      ) : null}
      {checkAllEnabled && (selectableOptions.length > 0 || loading) ? (
        <Label
          data-slot="checkbox-group-checkall-item"
          className={cn('nop-haptic', isMobile && 'min-h-11 py-2')}
        >
          <Checkbox
            data-slot="checkbox-group-checkall"
            checked={checkAllState.checked}
            indeterminate={checkAllState.indeterminate}
            disabled={groupDisabled}
            aria-label={t('flux.common.selectAll')}
            onFocus={handlers.onFocus}
            onCheckedChange={(nextChecked) => handleCheckAllToggle(Boolean(nextChecked))}
            onBlur={handlers.onBlur}
          />
          <span data-slot="checkbox-group-checkall-label">{t('flux.common.selectAll')}</span>
        </Label>
      ) : null}
      {options.map((option) => {
        const checked = isSelected(option);
        const optionDisabled = Boolean(option.disabled);
        const cappedDisabled = !checked && maxReached;
        const effectiveOptionDisabled = groupDisabled || optionDisabled || cappedDisabled;
        const disabledTip = optionDisabled ? option.disabledTip : undefined;

        return (
          <Label
            key={getChoiceOptionKey(option.value)}
            data-slot="checkbox-group-item"
            className={cn('nop-haptic', isMobile && 'min-h-11 py-2')}
            title={disabledTip}
            data-disabled-tip={disabledTip || undefined}
          >
            <Checkbox
              checked={checked}
              disabled={effectiveOptionDisabled}
              aria-invalid={presentation.showError ? true : undefined}
              aria-label={option.label}
              aria-describedby={sourceError.describedby}
              aria-errormessage={sourceError.errormessage}
              onFocus={handlers.onFocus}
              onCheckedChange={(nextChecked) => {
                if (optionDisabled) {
                  return;
                }
                if (!checked && cappedDisabled) {
                  return;
                }
                toggleOption(option, Boolean(nextChecked));
              }}
              onBlur={handlers.onBlur}
            />
            <span data-slot="checkbox-group-item-label">{option.label}</span>
          </Label>
        );
      })}
      {activeLimitHint && presentation.interactive ? (
        <span
          data-slot="checkbox-group-limit-hint"
          role="status"
          className="text-xs text-muted-foreground"
        >
          {activeLimitHint}
        </span>
      ) : null}
      {sourceError.spanProps ? (
        <span {...sourceError.spanProps} data-slot="checkbox-group-error">
          {errorMessage}
        </span>
      ) : null}
    </div>
  );
}
