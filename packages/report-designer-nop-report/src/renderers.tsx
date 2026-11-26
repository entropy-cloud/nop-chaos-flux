import { useState } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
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

function ExpressionEditorComponent(args: {
  adapters: { expressionEditor?: ExpressionEditorAdapter };
  props: RendererComponentProps;
}) {
  const adapter = args.adapters.expressionEditor;
  if (!adapter) {
    // adapter 未注册：回退普通输入（消费路径 fallback 语义）
    return (
      <input
        data-slot="nop-report-expression-fallback"
        value={typeof args.props.props.value === 'string' ? args.props.props.value : ''}
        onChange={(event) => {
          const onChange = args.props.props.onChange;
          if (typeof onChange === 'function') {
            (onChange as (value: string) => void)(event.target.value);
          }
        }}
      />
    );
  }
  return (
    <>
      {
        adapter.render({
          value: typeof args.props.props.value === 'string' ? args.props.props.value : '',
          onChange: (next: string) => {
            const onChange = args.props.props.onChange;
            if (typeof onChange === 'function') {
              (onChange as (value: string) => void)(next);
            }
          },
        }) as never
      }
    </>
  );
}

function ReferencePickerComponent(args: {
  adapters: { referencePicker?: ReferencePickerAdapter };
  props: RendererComponentProps;
}) {
  const [picked, setPicked] = useState<string | undefined>();
  const adapter = args.adapters.referencePicker;
  if (!adapter) {
    return (
      <input
        data-slot="nop-report-reference-fallback"
        value={typeof args.props.props.value === 'string' ? args.props.props.value : ''}
        onChange={(event) => {
          const onChange = args.props.props.onChange;
          if (typeof onChange === 'function') {
            (onChange as (value: string) => void)(event.target.value);
          }
        }}
      />
    );
  }
  const current =
    picked ?? (typeof args.props.props.value === 'string' ? args.props.props.value : '');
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
                setPicked(address);
                const onChange = args.props.props.onChange;
                if (typeof onChange === 'function') {
                  (onChange as (value: string) => void)(address);
                }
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
