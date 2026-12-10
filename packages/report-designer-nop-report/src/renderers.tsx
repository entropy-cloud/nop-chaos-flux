import { useState } from 'react';
import { getIn, type RendererComponentProps } from '@nop-chaos/flux-core';
import {
  bindComponent,
  useCurrentForm,
  useCurrentFormState,
  type RendererBinding,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import type {
  ExpressionEditorAdapter,
  ReferencePickerAdapter,
} from '@nop-chaos/report-designer-core';
import {
  NOP_REPORT_EXPRESSION_RENDERER_TYPE,
  NOP_REPORT_REFERENCE_RENDERER_TYPE,
} from './field-kinds.js';

/**
 * nop-report 自带 renderer definitions（plan 752）：渲染 expression/reference
 * adapter 的产出。由 NRP-5 装配注册进 live flux registry；测试可直接渲染组件。
 */

export const NOP_REPORT_REFERENCE_PICK_SLOT = 'nop-report-reference-pick';

const UNBOUND = Symbol('nop-report-unbound');

function useNopReportFieldBinding(rendererProps: RendererComponentProps) {
  const fieldName =
    typeof rendererProps.props?.name === 'string' && rendererProps.props.name.trim()
      ? rendererProps.props.name.trim()
      : '';
  const currentForm = useCurrentForm();
  const nodeScope = rendererProps.node?.scope;

  const formValue = useCurrentFormState(
    currentForm && fieldName ? (state) => getIn(state.values, fieldName) : () => UNBOUND,
    Object.is,
    { enabled: Boolean(currentForm && fieldName), path: fieldName || undefined },
  );
  const scopeValue =
    !currentForm && nodeScope && fieldName ? nodeScope.get(fieldName) : UNBOUND;

  const isBound = Boolean(fieldName && (currentForm || nodeScope));
  const rawBound = currentForm ? formValue : scopeValue;
  const propValue = typeof rendererProps.props?.value === 'string' ? rendererProps.props.value : '';
  const value = isBound
    ? typeof rawBound === 'string'
      ? rawBound
      : ''
    : propValue;

  const commit = (next: string) => {
    if (fieldName && currentForm) {
      currentForm.setValue(fieldName, next);
    } else if (fieldName && nodeScope) {
      nodeScope.update(fieldName, next);
    }
    const eventHandler = rendererProps.events?.onChange;
    if (typeof eventHandler === 'function') {
      void Promise.resolve(eventHandler({ name: fieldName || undefined, value: next })).catch(
        () => undefined,
      );
    }
    const propOnChange = rendererProps.props?.onChange;
    if (typeof propOnChange === 'function') {
      (propOnChange as (v: string) => void)(next);
    }
  };

  return { value, commit, isBound, fieldName, propValue };
}

function ExpressionEditorComponent(args: {
  adapters: { expressionEditor?: ExpressionEditorAdapter };
  props: RendererComponentProps;
}) {
  const { value, commit } = useNopReportFieldBinding(args.props);
  const adapter = args.adapters.expressionEditor;
  if (!adapter) {
    // adapter 未注册：回退普通输入（消费路径 fallback 语义）
    return (
      <input
        data-slot="nop-report-expression-fallback"
        value={value}
        onChange={(event) => {
          commit(event.target.value);
        }}
      />
    );
  }
  return (
    <>
      {
        adapter.render({
          value,
          onChange: commit,
        }) as never
      }
    </>
  );
}

function ReferencePickerComponent(args: {
  adapters: { referencePicker?: ReferencePickerAdapter };
  props: RendererComponentProps;
}) {
  const { value, commit, isBound, fieldName, propValue } = useNopReportFieldBinding(args.props);
  // Local state only serves standalone uncontrolled direct-component renders
  // without FormRuntime/Scope; reset whenever fieldName or propValue changes so
  // switching cells never leaks a stale picked address (arm6 P0-MA1.5-003).
  const [uncontrolled, setUncontrolled] = useState<{
    key: string;
    value: string | undefined;
  }>({ key: `${fieldName}::${propValue}`, value: undefined });
  const resetKey = `${fieldName}::${propValue}`;
  const activeUncontrolled = uncontrolled.key === resetKey ? uncontrolled.value : undefined;
  const adapter = args.adapters.referencePicker;
  if (!adapter) {
    return (
      <input
        data-slot="nop-report-reference-fallback"
        value={value}
        onChange={(event) => {
          commit(event.target.value);
        }}
      />
    );
  }
  const current = isBound ? value : (activeUncontrolled ?? value);
  return (
    <span data-slot={NOP_REPORT_REFERENCE_PICK_SLOT}>
      <input
        value={current}
        readOnly
        data-slot="nop-report-reference-value"
        placeholder={
          typeof args.props.props.placeholder === 'string'
            ? args.props.props.placeholder
            : undefined
        }
      />
      <button
        type="button"
        data-slot={NOP_REPORT_REFERENCE_PICK_SLOT}
        onClick={() => {
          void adapter
            .pick({ targetKind: 'cell' })
            .then((address) => {
              if (address !== undefined) {
                if (!isBound) {
                  setUncontrolled({ key: resetKey, value: address });
                }
                commit(address);
              }
            })
            .catch(() => undefined);
        }}
      >
        {t('flux.reportDesigner.referencePick')}
      </button>
    </span>
  );
}

export function createNopReportRendererDefinitions(args: {
  expressionEditor?: ExpressionEditorAdapter;
  referencePicker?: ReferencePickerAdapter;
}): RendererBinding[] {
  return [
    bindComponent(
      {
        type: NOP_REPORT_EXPRESSION_RENDERER_TYPE,
        sourcePackage: '@nop-chaos/report-designer-nop-report',
        slots: {
          value: {
            key: 'value',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          placeholder: {
            key: 'placeholder',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          onChange: {
            key: 'onChange',
            kind: 'event',
          },
        },
        genericSlots: {
          name: {
            key: 'name',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          label: {
            key: 'label',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          disabled: {
            key: 'disabled',
            kind: 'prop',
            shape: { kind: 'boolean' },
          },
        },
        wrap: true,
      },
      (props: RendererComponentProps) => (
        <ExpressionEditorComponent adapters={args} props={props} />
      ),
    ),
    bindComponent(
      {
        type: NOP_REPORT_REFERENCE_RENDERER_TYPE,
        sourcePackage: '@nop-chaos/report-designer-nop-report',
        slots: {
          value: {
            key: 'value',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          placeholder: {
            key: 'placeholder',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          onChange: {
            key: 'onChange',
            kind: 'event',
          },
        },
        genericSlots: {
          name: {
            key: 'name',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
          label: {
            key: 'label',
            kind: 'prop',
            shape: { kind: 'unknown' },
          },
        },
        wrap: true,
        frameRootTag: 'div',
      },
      (props: RendererComponentProps) => <ReferencePickerComponent adapters={args} props={props} />,
    ),
  ];
}
