import type { ChangeEvent, ComponentProps } from 'react';
import { useRef, useState } from 'react';
import {
  stringAdapter,
  type RendererComponentProps,
  type RendererDefinition,
} from '@nop-chaos/flux-core';
import { Input, InputGroupButton, InputGroupInput, cn, useIsMobile } from '@nop-chaos/ui';
import { resolveFieldFrameErrorRefs, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { useStandardFieldHandle } from '../use-standard-field-handle.js';
import { t } from '@nop-chaos/flux-i18n';
import { Eye, EyeOff } from 'lucide-react';
import {
  formFieldContractSlots,
  formFieldContractGenericSlots,
  useFormFieldFromProps,
} from '../field-utils.js';
import { selectSpecificContracts } from './input-contracts.js';
import { InputGroupFieldControl } from './input-group-field-control.js';
import { PasswordStrengthMeter } from './input-password-strength.js';
import type { InputSchema } from '../schemas.js';
import { useInputSuggest } from './input-suggest.js';
import { resolveInputMode, scrollRefIntoViewOnMobile } from './mobile-touch-utils.js';
import { useDebouncedFieldCommit } from './input-commit-debounce.js';
import { SelectRenderer } from './input-choice-renderers.js';
import { TextareaRenderer } from './textarea-renderer.js';
import {
  SCALAR_INPUT_CAPABILITY_CONTRACTS,
  SELECT_CAPABILITY_CONTRACTS,
  searchSourcePropContract,
  validatePropContract,
} from './input-shared.js';
import type { Slot } from '@nop-chaos/flux-core';
import { inputAuxRendererBindings } from './input-renderer-definitions-aux.js';

export {
  validateInputFieldSchema,
  createFieldValidation,
  createRangeFieldValidation,
} from './input-field-validation.js';
import { createFieldValidation, validateInputFieldSchema } from './input-field-validation.js';

const INPUT_TEXT_METHODS = ['clear', 'reset', 'focus'] as const;

export const inputEnhancementFieldRules: Record<string, Slot> = {
  prefix: {
    key: 'prefix',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suffix: {
    key: 'suffix',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  trimContents: {
    key: 'trimContents',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  showCounter: {
    key: 'showCounter',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  nativeAutoComplete: {
    key: 'nativeAutoComplete',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  inputMode: {
    key: 'inputMode',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  revealPassword: {
    key: 'revealPassword',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  showStrength: {
    key: 'showStrength',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  minLength: {
    key: 'minLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxLength: {
    key: 'maxLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  pattern: {
    key: 'pattern',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  validate: {
    key: 'validate',
    kind: 'prop',
    ...validatePropContract,
  },
  hiddenFieldPolicy: {
    key: 'hiddenFieldPolicy',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suggestSource: {
    key: 'suggestSource',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suggestDebounce: {
    key: 'suggestDebounce',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suggestTrigger: {
    key: 'suggestTrigger',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suggestMinInputLength: {
    key: 'suggestMinInputLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  suggestTemplate: {
    key: 'suggestTemplate',
    kind: 'region',
    params: ['suggestion', 'index'],
  },
  suggestEmpty: {
    key: 'suggestEmpty',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  commitDebounceMs: {
    key: 'commitDebounceMs',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
};

export const textareaEnhancementFieldRules: Record<string, Slot> = {
  rows: {
    key: 'rows',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  minRows: {
    key: 'minRows',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxRows: {
    key: 'maxRows',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  trimContents: {
    key: 'trimContents',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  showCounter: {
    key: 'showCounter',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  minLength: {
    key: 'minLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxLength: {
    key: 'maxLength',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  pattern: {
    key: 'pattern',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  validate: {
    key: 'validate',
    kind: 'prop',
    ...validatePropContract,
  },
  hiddenFieldPolicy: {
    key: 'hiddenFieldPolicy',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
};

export function createInputRenderer(inputType: string) {
  return function InputRenderer(props: RendererComponentProps<InputSchema>) {
    const name = String(props.props.name ?? '');
    const isMobile = useIsMobile();
    const { value, handlers, presentation } = useFormFieldFromProps(props, {
      adapter: stringAdapter(),
    });
    const inputValue = (value as string | undefined) ?? '';
    const errorId = name ? `${name}-error` : undefined;
    // FieldFrame injects the instance-unique error reference chain (its error
    // element id is cid-suffixed, not `${name}-error`); local id is the bare
    // harness fallback.
    const { describedBy, errorMessageId } = resolveFieldFrameErrorRefs(props, {
      errorId,
      showError: presentation.showError,
    });

    const inputRef = useRef<HTMLInputElement | null>(null);
    const initialValueRef = useRef(inputValue);

    // FW-7: opt-in trailing commit debounce (undefined → inert, bound value
    // flows through unchanged; default path is byte-for-byte identical).
    const commitDebounceMs =
      typeof props.props.commitDebounceMs === 'number' && props.props.commitDebounceMs > 0
        ? props.props.commitDebounceMs
        : undefined;
    const debouncedCommit = useDebouncedFieldCommit(inputValue, commitDebounceMs, (next) =>
      handlers.onChange(next),
    );
    const displayValue = debouncedCommit.draftValue ?? inputValue;

    useStandardFieldHandle({
      id: props.id,
      name,
      type: inputType === 'text' ? 'input-text' : `input-${inputType}`,
      cid: props.meta.cid,
      methods: INPUT_TEXT_METHODS,
      getFocusTarget: () => inputRef.current,
      interactive: presentation.interactive,
      visible: props.meta.visible !== false,
      clearValue: () => {
        debouncedCommit.cancelPending();
        handlers.onChange('');
      },
      resetValue: () => {
        const initial = initialValueRef.current;
        debouncedCommit.cancelPending();
        handlers.onChange(initial);
        return { fellBackToDefault: false };
      },
    });

    const revealEnabled = inputType === 'password' && props.props.revealPassword === true;
    const [revealed, setRevealed] = useState(false);
    const actualInputType = revealEnabled && revealed ? 'text' : inputType;

    const strengthEnabled = inputType === 'password' && props.props.showStrength === true;
    const strengthSlot =
      strengthEnabled && displayValue.length > 0 ? (
        <PasswordStrengthMeter value={displayValue} />
      ) : null;

    const suggest = useInputSuggest({
      config: {
        suggestSource:
          typeof props.props.suggestSource === 'string' ? props.props.suggestSource : undefined,
        suggestDebounce:
          typeof props.props.suggestDebounce === 'number' ? props.props.suggestDebounce : undefined,
        suggestTrigger: props.props.suggestTrigger as 'input' | 'focus' | 'manual' | undefined,
        suggestMinInputLength:
          typeof props.props.suggestMinInputLength === 'number'
            ? props.props.suggestMinInputLength
            : undefined,
        suggestEmpty:
          typeof props.props.suggestEmpty === 'string' ? props.props.suggestEmpty : undefined,
      },
      regions: props.regions,
      helpers: props.helpers,
      interactive: presentation.interactive,
      inputValue: displayValue,
      onChange: handlers.onChange,
    });

    const nativeAttrs: { minLength?: number; maxLength?: number; pattern?: string } = {};
    if (typeof props.props.minLength === 'number') {
      nativeAttrs.minLength = props.props.minLength;
    }
    const maxLength = typeof props.props.maxLength === 'number' ? props.props.maxLength : undefined;
    if (maxLength !== undefined) {
      nativeAttrs.maxLength = maxLength;
    }
    if (typeof props.props.pattern === 'string' && props.props.pattern) {
      nativeAttrs.pattern = props.props.pattern;
    }

    const prefix =
      typeof props.props.prefix === 'string' && props.props.prefix ? props.props.prefix : undefined;
    const suffix =
      typeof props.props.suffix === 'string' && props.props.suffix ? props.props.suffix : undefined;
    const clearable = props.props.clearable === true;
    const trimContents = props.props.trimContents === true;
    const showCounter = props.props.showCounter === true;
    const nativeAutoComplete =
      typeof props.props.nativeAutoComplete === 'string' && props.props.nativeAutoComplete
        ? props.props.nativeAutoComplete
        : undefined;

    const showClearButton =
      clearable &&
      presentation.interactive &&
      displayValue.length > 0;

    function handleBlur() {
      debouncedCommit.flushPending();
      if (trimContents && displayValue.length > 0) {
        const trimmed = displayValue.trim();
        if (trimmed !== displayValue) {
          handlers.onChange(trimmed);
        }
      }
      handlers.onBlur();
    }

    function handleClear() {
      debouncedCommit.cancelPending();
      handlers.onChange('');
    }

    function handleRevealToggle() {
      setRevealed((prev) => !prev);
    }

    const counterText =
      showCounter
        ? maxLength !== undefined
          ? `${displayValue.length} / ${maxLength}`
          : `${displayValue.length}`
        : undefined;

    const revealSlot = revealEnabled ? (
      <InputGroupButton
        size="icon-xs"
        variant="ghost"
        data-slot="input-password-reveal"
        aria-label={t(revealed ? 'flux.common.hidePassword' : 'flux.common.showPassword')}
        aria-pressed={revealed}
        disabled={!presentation.interactive}
        onClick={handleRevealToggle}
      >
        {revealed ? (
          <EyeOff className="pointer-events-none" />
        ) : (
          <Eye className="pointer-events-none" />
        )}
      </InputGroupButton>
    ) : null;

    const hasInlineEndSlot = Boolean(suffix) || clearable || showCounter || revealEnabled;
    const needsInputGroup = Boolean(prefix) || hasInlineEndSlot;

    const inputMode = resolveInputMode(inputType, props.props.inputMode);

    const sharedInputProps: ComponentProps<typeof InputGroupInput> = {
      ref: inputRef,
      type: actualInputType,
      id: name ? `${name}-control` : undefined,
      name: name || undefined,
      value: displayValue,
      inputMode,
      disabled: presentation.effectiveDisabled,
      readOnly: presentation.readOnly,
      'aria-label': String((props.props.label ?? name) || '') || undefined,
      'aria-required': props.props.required ? true : undefined,
      'aria-invalid': presentation.showError ? true : undefined,
      'aria-describedby': describedBy,
      'aria-errormessage': errorMessageId,
      placeholder: props.props.placeholder ? String(props.props.placeholder) : undefined,
      onFocus: (event) => {
        void event;
        handlers.onFocus();
        suggest.handleFocus();
        scrollRefIntoViewOnMobile(isMobile, inputRef);
      },
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        if (commitDebounceMs === undefined) {
          handlers.onChange(event.target.value);
          return;
        }
        debouncedCommit.handleChange(event.target.value, inputValue);
      },
      onBlur: () => {
        handleBlur();
        suggest.handleBlur();
      },
      onKeyDown: (event) => {
        suggest.handleKeyDown(event);
      },
      ...suggest.comboboxAria,
      ...(nativeAutoComplete ? { autoComplete: nativeAutoComplete } : {}),
      ...nativeAttrs,
    };

    const rootMarker = `nop-input-${inputType}`;

    if (!needsInputGroup) {
      const bareControl = (
        <Input {...sharedInputProps} className={cn(rootMarker, props.meta.className)} />
      );
      // Wrapper stays mounted for the whole strengthEnabled lifetime: swapping
      // bare input ↔ wrapped div across empty/non-empty transitions would
      // remount the input and detach it mid-interaction.
      return suggest.wrap(
        strengthEnabled ? (
          <div data-slot="input-strength">
            {bareControl}
            {strengthSlot}
          </div>
        ) : (
          bareControl
        ),
      );
    }

    const groupControl = (
      <InputGroupFieldControl
        className={cn('nop-input-group', rootMarker, props.meta.className)}
        inputProps={sharedInputProps}
        prefix={prefix}
        suffix={suffix}
        counterText={counterText}
        showClearButton={showClearButton}
        onClear={handleClear}
        revealSlot={revealSlot}
      />
    );

    return suggest.wrap(
      strengthEnabled ? (
        <div data-slot="input-strength">
          {groupControl}
          {strengthSlot}
        </div>
      ) : (
        groupControl
      ),
    );
  };
}

export const inputRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'input-text',
      displayName: 'Input Text',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...inputEnhancementFieldRules,
      },
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    createInputRenderer('text'),
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'input-email',
      displayName: 'Input Email',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...inputEnhancementFieldRules,
      },
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(undefined, true),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    createInputRenderer('email'),
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'input-password',
      displayName: 'Input Password',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...inputEnhancementFieldRules,
      },
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    createInputRenderer('password'),
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'select',
      displayName: 'Select',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dict: {
          key: 'dict',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        groups: {
          key: 'groups',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          ...selectSpecificContracts.multiple,
        },
        searchable: {
          key: 'searchable',
          kind: 'prop',
          ...selectSpecificContracts.searchable,
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          ...selectSpecificContracts.clearable,
        },
        filterOption: {
          key: 'filterOption',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        searchPlaceholder: {
          key: 'searchPlaceholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        noResultsText: {
          key: 'noResultsText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        noMatchText: {
          key: 'noMatchText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        virtual: {
          key: 'virtual',
          kind: 'prop',
          ...selectSpecificContracts.virtual,
        },
        optionTemplate: {
          key: 'optionTemplate',
          kind: 'region',
          params: ['option', 'index'],
        },
        searchSource: {
          key: 'searchSource',
          kind: 'prop',
          ...searchSourcePropContract,
        },
        searchMergeMode: {
          key: 'searchMergeMode',
          kind: 'prop',
          ...selectSpecificContracts.searchMergeMode,
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        validate: {
          key: 'validate',
          kind: 'prop',
          ...validatePropContract,
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      valueContract: {
        valueKind: ['scalar', 'array'],
        emptyValue: [
          { when: { multiple: true }, value: { kind: 'empty-array' } },
          { value: { kind: 'undefined' } },
        ],
        cardinality: 'single-or-multiple',
        modeFields: ['multiple'],
        boundaryShape: ['scalar', 'array'],
      },
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SELECT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    SelectRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'textarea',
      displayName: 'Textarea',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...textareaEnhancementFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    TextareaRenderer,
  ),
  ...inputAuxRendererBindings,
];

export const inputRendererDefinitions: RendererDefinition[] = inputRendererBindings.map(
  (binding) => binding.definition,
);
