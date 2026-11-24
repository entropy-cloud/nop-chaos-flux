import React, { useEffect, useMemo, useState } from 'react';
import type {
  BaseSchema,
  FormRuntime,
  ScopeRef,
  ValidationScopeRuntime,
} from '@nop-chaos/flux-core';
import {
  FormContext,
  FormLayoutContext,
  ScopeContext,
  ValidationContext,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { Button, Input } from '@nop-chaos/ui';
import { XIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@nop-chaos/ui';
import { NativeSelect, NativeSelectOption } from '@nop-chaos/ui';
import { Badge } from '@nop-chaos/ui';
import type {
  ConditionCustomField,
  ConditionField,
  ConditionFormulaConfig,
  ConditionSelectField,
} from './types.js';
import type { EvaluateConditionFormula } from './condition-builder.js';

interface ValueInputProps {
  inputIdPrefix?: string;
  field: ConditionField;
  op: string;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  formulas?: ConditionFormulaConfig;
  evaluateFormula?: EvaluateConditionFormula;
  renderCustomSchema?: (schema: BaseSchema, options: RenderCustomSchemaOptions) => React.ReactNode;
  projectedForm?: FormRuntime;
  projectedScope?: ScopeRef;
  projectedValidationOwner?: ValidationScopeRuntime;
}

interface RenderCustomSchemaOptions {
  field: ConditionCustomField;
  op: string;
  value: unknown;
  disabled?: boolean;
  scope: ScopeRef;
}

interface CustomValueEditorHostProps extends RenderCustomSchemaOptions {
  schema: BaseSchema;
  renderSchema: NonNullable<ValueInputProps['renderCustomSchema']>;
  form?: FormRuntime;
  scope: ScopeRef;
  validationOwner?: ValidationScopeRuntime;
}

function coerceScalar(v: unknown): unknown {
  if (Array.isArray(v)) return undefined;
  return v;
}

export function ValueInput({
  inputIdPrefix,
  field,
  op,
  value,
  onChange,
  disabled,
  formulas,
  evaluateFormula,
  renderCustomSchema,
  projectedForm,
  projectedScope,
  projectedValidationOwner,
}: ValueInputProps) {
  if (!op) return null;
  if (op === 'is_empty' || op === 'is_not_empty') return null;

  if (op === 'between' || op === 'not_between') {
    return <BetweenInput field={field} value={value} onChange={onChange} disabled={disabled} />;
  }

  if (formulas?.enabled) {
    return (
      <FormulaValueSlot
        inputId={inputIdPrefix}
        value={value}
        onChange={onChange}
        disabled={disabled}
        evaluateFormula={evaluateFormula}
      />
    );
  }

  if (field.type === 'custom' && field.value) {
    if (!projectedScope) {
      throw new Error(
        `Condition builder custom field "${field.name}" requires a projected scope, but none was provided.`,
      );
    }
    if (!renderCustomSchema) {
      throw new Error(
        `Condition builder custom field "${field.name}" requires schema rendering support, but none was provided.`,
      );
    }

    return (
      <CustomValueEditorHost
        schema={field.value}
        field={field}
        op={op}
        value={value}
        disabled={disabled}
        renderSchema={renderCustomSchema}
        form={projectedForm}
        scope={projectedScope}
        validationOwner={projectedValidationOwner}
      />
    );
  }

  const scalar = coerceScalar(value);

  switch (field.type) {
    case 'text':
      return (
        <TextInput
          inputId={inputIdPrefix}
          value={scalar}
          onChange={onChange}
          disabled={disabled}
          placeholder={field.placeholder}
        />
      );
    case 'number':
      return (
        <NumberInput
          inputId={inputIdPrefix}
          value={scalar}
          onChange={onChange}
          disabled={disabled}
        />
      );
    case 'select':
      return (
        <SelectInput
          inputId={inputIdPrefix}
          field={field}
          op={op}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      );
    case 'boolean':
      return (
        <BooleanInput
          inputId={inputIdPrefix}
          field={field}
          value={scalar}
          onChange={onChange}
          disabled={disabled}
        />
      );
    default:
      return (
        <TextInput inputId={inputIdPrefix} value={scalar} onChange={onChange} disabled={disabled} />
      );
  }
}

function CustomValueEditorHost({
  schema,
  field,
  op,
  value,
  disabled,
  renderSchema,
  form,
  scope,
  validationOwner,
}: CustomValueEditorHostProps) {
  const staticReadOnlyValue = useMemo(
    () => (disabled === true ? { staticReadOnly: true } : undefined),
    [disabled],
  );
  return (
    <FormContext.Provider value={form}>
      <ScopeContext.Provider value={scope}>
        <ValidationContext.Provider value={validationOwner}>
          {/* The builder umbrella (disabled/readOnly) must freeze the nested
              value-editor schema. The composite-family mechanism
              (FormLayoutContext.staticReadOnly) is reused here so child
              fields render readonly/disabled instead of staying interactive
              and leaking writes into the store (C3.3 P1-2, CX-8 mechanism). */}
          <FormLayoutContext.Provider value={staticReadOnlyValue}>
            {renderSchema(schema, { field, op, value, disabled, scope })}
          </FormLayoutContext.Provider>
        </ValidationContext.Provider>
      </ScopeContext.Provider>
    </FormContext.Provider>
  );
}

function FormulaValueSlot({
  inputId,
  value,
  onChange,
  disabled,
  evaluateFormula,
}: {
  inputId?: string;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  evaluateFormula?: EvaluateConditionFormula;
}) {
  const formulaStr = typeof value === 'string' ? value : '';
  const [preview, setPreview] = useState<string | null>(null);
  const canEvaluate = Boolean(formulaStr && evaluateFormula);

  useEffect(() => {
    if (!canEvaluate || !evaluateFormula) return;
    const controller = new AbortController();
    evaluateFormula(formulaStr)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.error) {
          setPreview(t('conditionBuilder.formulaEvalError'));
        } else {
          setPreview(t('conditionBuilder.formulaPreview', { value: String(result.value) }));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPreview(t('conditionBuilder.formulaEvalError'));
      });
    return () => {
      controller.abort();
    };
  }, [formulaStr, evaluateFormula, canEvaluate]);

  const displayPreview = canEvaluate ? preview : null;

  return (
    <div className="flex flex-col gap-0.5 min-w-[100px]">
      <div className="flex items-center gap-1">
        <span className="text-[10px] font-mono text-muted-foreground select-none" aria-hidden>
          {t('conditionBuilder.formulaValuePrefix')}
        </span>
        <Input
          id={inputId}
          data-slot="condition-formula-value"
          type="text"
          value={formulaStr}
          aria-label={t('conditionBuilder.formulaValueLabel')}
          placeholder={t('conditionBuilder.formulaValuePlaceholder')}
          disabled={disabled}
          className="h-7 text-xs min-w-[80px] font-mono"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {displayPreview && (
        <span
          data-slot="condition-formula-preview"
          className="text-[10px] text-muted-foreground truncate"
        >
          {displayPreview}
        </span>
      )}
    </div>
  );
}

function TextInput({
  inputId,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  inputId?: string;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <Input
      id={inputId}
      type="text"
      value={value == null ? '' : String(value)}
      aria-label={t('conditionBuilder.valueLabel')}
      placeholder={placeholder}
      disabled={disabled}
      className="h-7 text-xs min-w-[100px]"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function NumberInput({
  inputId,
  value,
  onChange,
  disabled,
}: {
  inputId?: string;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      id={inputId}
      type="number"
      value={value == null ? '' : String(value)}
      aria-label={t('conditionBuilder.valueLabel')}
      placeholder={t('conditionBuilder.numberPlaceholder')}
      disabled={disabled}
      className="h-7 text-xs min-w-[80px]"
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === '' ? undefined : Number(v));
      }}
    />
  );
}

function SelectInput({
  inputId,
  field,
  op,
  value,
  onChange,
  disabled,
}: {
  inputId?: string;
  field: ConditionSelectField;
  op: string;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}) {
  const options = field.options ?? [];
  const isMulti = op === 'select_any_in' || op === 'select_not_any_in' || field.multiple;

  if (isMulti) {
    return (
      <MultiSelectInput
        inputIdPrefix={inputId}
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled}
        placeholder={field.placeholder}
      />
    );
  }

  const stringValue = value == null ? '' : String(value);
  return (
    <Select
      value={stringValue}
      onValueChange={(v) => onChange(v)}
      disabled={disabled}
      items={Object.fromEntries(options.map((opt) => [String(opt.value), opt.label]))}
    >
      <SelectTrigger
        id={inputId}
        size="sm"
        className="h-7 text-xs min-w-[100px]"
        aria-label={t('conditionBuilder.valueLabel')}
      >
        <SelectValue placeholder={field.placeholder ?? t('conditionBuilder.selectPlaceholder')} />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={String(opt.value)} value={String(opt.value)}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MultiSelectInput({
  inputIdPrefix,
  options,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  inputIdPrefix?: string;
  options: Array<{ label: string; value: unknown }>;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const selected = Array.isArray(value) ? value.map(String) : [];

  const toggle = (itemValue: string) => {
    const next = selected.includes(itemValue)
      ? selected.filter((v) => v !== itemValue)
      : [...selected, itemValue];
    onChange(next.length > 0 ? next : undefined);
  };

  return (
    <div className="flex flex-wrap gap-1 min-w-[100px]">
      {selected.length > 0 ? (
        selected.map((v) => {
          const opt = options.find((o) => String(o.value) === v);
          return (
            <Button
              key={v}
              type="button"
              variant="secondary"
              size="xs"
              className="h-auto px-1.5 py-0 text-[10px]"
              aria-label={t('conditionBuilder.removeValue', { label: opt?.label ?? v })}
              disabled={disabled}
              onClick={() => toggle(v)}
            >
              {opt?.label ?? v} <XIcon className="size-3" />
            </Button>
          );
        })
      ) : (
        <span className="text-xs text-muted-foreground">
          {placeholder ?? t('conditionBuilder.selectPlaceholder')}
        </span>
      )}
      <div className="relative">
        <NativeSelect
          id={inputIdPrefix ? `${inputIdPrefix}-select` : undefined}
          className="absolute inset-0 w-full opacity-0"
          aria-label={t('conditionBuilder.valueLabel')}
          disabled={disabled}
          value=""
          onChange={(e) => {
            if (e.target.value) toggle(e.target.value);
          }}
        >
          <NativeSelectOption value="">
            {placeholder ?? t('conditionBuilder.addOption')}
          </NativeSelectOption>
          {options
            .filter((o) => !selected.includes(String(o.value)))
            .map((opt) => (
              <NativeSelectOption key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </NativeSelectOption>
            ))}
        </NativeSelect>
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 cursor-pointer">
          + {t('conditionBuilder.addOption')}
        </Badge>
      </div>
    </div>
  );
}

function BooleanInput({
  inputId,
  field,
  value,
  onChange,
  disabled,
}: {
  inputId?: string;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  field: { trueLabel?: string; falseLabel?: string };
}) {
  const stringValue = value == null ? '' : String(value);
  const trueLabel = field.trueLabel ?? t('conditionBuilder.boolTrue');
  const falseLabel = field.falseLabel ?? t('conditionBuilder.boolFalse');

  return (
    <Select value={stringValue} onValueChange={(v) => onChange(v === 'true')} disabled={disabled}>
      <SelectTrigger
        id={inputId}
        size="sm"
        className="h-7 text-xs min-w-[80px]"
        aria-label={t('conditionBuilder.valueLabel')}
      >
        <SelectValue placeholder={t('conditionBuilder.selectPlaceholder')} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="true">{trueLabel}</SelectItem>
        <SelectItem value="false">{falseLabel}</SelectItem>
      </SelectContent>
    </Select>
  );
}

function BetweenInput({
  inputIdPrefix,
  field,
  value,
  onChange,
  disabled,
}: {
  inputIdPrefix?: string;
  field: ConditionField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}) {
  const arr = Array.isArray(value) ? value : [undefined, undefined];
  const clean = (v: unknown) => (v === undefined || v === '' ? undefined : v);
  return (
    <div className="flex items-center gap-1">
      <BetweenFieldInput
        inputId={inputIdPrefix ? `${inputIdPrefix}-start` : undefined}
        ariaLabel={t('conditionBuilder.valueLabel')}
        field={field}
        value={arr[0]}
        disabled={disabled}
        onChange={(v) => {
          // Preserve the surviving side when one slot is cleared: emit the
          // tuple with an `undefined` slot (sanitizeRight keeps the array as
          // long as one side is defined) instead of nuking the whole range to
          // `undefined` and silently destroying the entered value.
          const left = clean(v);
          const right = clean(arr[1]);
          onChange([left, right]);
        }}
      />
      <span className="text-muted-foreground text-xs select-none">~</span>
      <BetweenFieldInput
        inputId={inputIdPrefix ? `${inputIdPrefix}-end` : undefined}
        ariaLabel={t('conditionBuilder.valueLabel')}
        field={field}
        value={arr[1]}
        disabled={disabled}
        onChange={(v) => {
          const left = clean(arr[0]);
          const right = clean(v);
          onChange([left, right]);
        }}
      />
    </div>
  );
}

function BetweenFieldInput({
  inputId,
  ariaLabel,
  field,
  value,
  onChange,
  disabled,
}: {
  inputId?: string;
  ariaLabel?: string;
  field: ConditionField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}) {
  if (field.type === 'number') {
    return (
      <Input
        id={inputId}
        type="number"
        aria-label={ariaLabel}
        value={value == null ? '' : String(value)}
        placeholder={t('conditionBuilder.numberPlaceholder')}
        disabled={disabled}
        className="h-7 text-xs min-w-[70px]"
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? undefined : Number(v));
        }}
      />
    );
  }
  return (
    <Input
      id={inputId}
      type="text"
      aria-label={ariaLabel}
      value={value == null ? '' : String(value)}
      placeholder={t('conditionBuilder.valuePlaceholder')}
      disabled={disabled}
      className="h-7 text-xs min-w-[70px]"
      onChange={(e) => onChange(e.target.value || undefined)}
    />
  );
}
