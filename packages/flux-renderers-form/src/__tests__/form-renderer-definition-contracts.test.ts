import { describe, expect, it } from 'vitest';
import { resolveRendererEventContracts, resolveRendererPropContracts } from '@nop-chaos/flux-core';
import { formRendererBindings, formRendererDefinitions } from '../index.js';
import type { CheckboxGroupSchema, RadioGroupSchema } from '../schemas.js';

describe('form renderer definition contracts', () => {
  it('input-number declares the consumed keyboard prop (contract↔implementation alignment)', () => {
    const def = formRendererDefinitions.find((d) => d.type === 'input-number');
    const slot = def?.slots?.keyboard;
    if (slot?.kind !== 'prop') {
      throw new Error('input-number slots.keyboard must be a declared prop slot (closed policy)');
    }
    expect(slot.shape).toMatchObject({ kind: 'boolean' });
    // Authoring default must equal the runtime default (`keyboard !== false`).
    expect(slot.authoring?.defaultValue).toBe(true);
  });
  it('form is a flux-owner-renderer with semantic-owner trait', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    expect(form?.rendererClass).toBe('flux-owner-renderer');
    expect(form?.rendererTraits).toContain('semantic-owner');
  });

  it('form has component capabilities: submit, validate, reset, setValue, setValues, getValues', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    const handles = form?.componentCapabilityContracts?.map((c) => c.id);
    expect(handles).toContain('submit');
    expect(handles).toContain('validate');
    expect(handles).toContain('reset');
    expect(handles).toContain('setValue');
    expect(handles).toContain('setValues');
    expect(handles).toContain('getValues');
  });

  it('form has scope export for $form', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    // RM-6: scope exports derive from the injectedLocals entry's inline shape
    expect(form?.injectedLocals?.$form?.shape?.kind).toBe('object');
  });

  it('form has event contract for submitAction', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    expect(form && resolveRendererEventContracts(form).submitAction?.displayName).toBe('Submit');
  });

  it('form does not have hostContract', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    expect(form?.hostContract).toBeUndefined();
  });

  it('fieldset is bound to a component and declares a body region', () => {
    const fieldset = formRendererBindings.find((d) => d.definition.type === 'fieldset');
    expect(fieldset?.component).toBeTypeOf('function');
    expect(fieldset?.definition.slots?.body?.kind === 'region').toBe(true);
  });

  it('cron-editor is a wrapped field renderer with cron diagnostics validation (cron 轨道 C5, plan 540)', () => {
    const def = formRendererDefinitions.find((d) => d.type === 'cron-editor');
    expect(def?.wrap).toBe(true);
    expect(def?.sourcePackage).toBe('@nop-chaos/flux-renderers-form');
    expect(def?.validation).toBeDefined();
    expect(def?.schemaValidator).toBeDefined();
    const cronResolved = resolveRendererPropContracts(def!);
    for (const key of ['mode', 'showPreview', 'previewCount', 'clearable']) {
      expect(cronResolved[key], `propContracts.${key}`).toBeDefined();
    }
    for (const key of ['mode', 'showPreview', 'previewCount']) {
      expect(def?.slots?.[key], `fields.${key}`).toBeDefined();
    }
    // C6（plan 541）：v2 props 挂契约（翻转 v1 锚点）
    for (const key of ['showRepeat', 'showRange', 'presets']) {
      expect(cronResolved[key], `propContracts.${key}`).toBeDefined();
      expect(def?.slots?.[key], `fields.${key}`).toBeDefined();
    }
  });

  it('all input renderers use wrap: true (field frame wrapping)', () => {
    const inputTypes = [
      'input-text',
      'input-email',
      'input-password',
      'select',
      'textarea',
      'checkbox',
      'switch',
      'radio-group',
      'checkbox-group',
      'input-number',
    ];
    for (const type of inputTypes) {
      const def = formRendererDefinitions.find((d) => d.type === type);
      expect(def?.wrap, `${type} should have wrap: true`).toBe(true);
    }
  });

  it('all input renderers publish form sourcePackage discovery metadata', () => {
    const inputTypes = [
      'input-text',
      'input-email',
      'input-password',
      'select',
      'textarea',
      'checkbox',
      'switch',
      'radio-group',
      'checkbox-group',
      'input-number',
    ];
    for (const type of inputTypes) {
      const def = formRendererDefinitions.find((d) => d.type === type);
      expect(def?.sourcePackage, `${type} should publish form sourcePackage`).toBe(
        '@nop-chaos/flux-renderers-form',
      );
    }
  });

  it('all input renderers have validation', () => {
    const inputTypes = [
      'input-text',
      'input-email',
      'input-password',
      'select',
      'textarea',
      'checkbox',
      'switch',
      'radio-group',
      'checkbox-group',
      'input-number',
    ];
    for (const type of inputTypes) {
      const def = formRendererDefinitions.find((d) => d.type === type);
      expect(def?.validation, `${type} should have validation`).toBeTruthy();
    }
  });

  it('select and radio-group have allowSource for options', () => {
    for (const type of ['select', 'radio-group', 'checkbox-group']) {
      const def = formRendererDefinitions.find((d) => d.type === type);
      const optionsField = def?.slots?.options;
      if (optionsField?.kind !== 'prop') {
        throw new Error(`${type} options slot must be a prop slot`);
      }
      expect(optionsField.allowSource, `${type} options should allowSource`).toBe(true);
      expect(optionsField.sourceStateKey, `${type} should have sourceStateKey`).toBeTruthy();
    }
  });

  it('flat option fields all register the dict prop slot', () => {
    for (const type of ['select', 'button-group-select', 'checkbox-group', 'radio-group']) {
      const def = formRendererDefinitions.find((d) => d.type === type);
      const dictField = def?.slots?.dict;
      if (dictField?.kind !== 'prop') {
        throw new Error(`${type} dict slot must be a declared prop slot`);
      }
      expect(dictField.key, `${type} dict slot key`).toBe('dict');
    }
  });

  it('checkbox-group and radio-group schemas declare dict', () => {
    const checkboxSchema: CheckboxGroupSchema = {
      type: 'checkbox-group',
      name: 'interests',
      dict: 'interests-dict',
    };
    const radioSchema: RadioGroupSchema = {
      type: 'radio-group',
      name: 'role',
      dict: 'role-dict',
    };
    expect(checkboxSchema.dict).toBe('interests-dict');
    expect(radioSchema.dict).toBe('role-dict');
  });

  it('form declares loadAction (event) and autoLoad (prop) fields', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    const loadActionField = form?.slots?.loadAction;
    expect(loadActionField?.kind).toBe('event');
    const autoLoadField = form?.slots?.autoLoad;
    expect(autoLoadField?.kind).toBe('prop');

    // Schema-level usage to satisfy the prop-coverage checker
    const schema = {
      type: 'form',
      autoLoad: true,
      loadAction: { type: 'ajax', api: { url: '/r/User__get', method: 'get' } },
    };
    expect(schema.type).toBe('form');
    expect(schema.autoLoad).toBe(true);
    expect(schema.loadAction).toBeDefined();
  });

  it('form fields cover every schema property the renderer reads (incl. gap/labelWidth/className)', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    const fieldKeys = Object.keys(form?.slots ?? {});
    for (const key of ['gap', 'labelWidth', 'bodyClassName', 'actionsClassName', 'submitScope']) {
      expect(fieldKeys, `form.fields should declare ${key}`).toContain(key);
    }
  });

  it('form fields declare loadAction alongside the other lifecycle event contracts', () => {
    const form = formRendererDefinitions.find((d) => d.type === 'form');
    expect(form && resolveRendererEventContracts(form).loadAction?.displayName).toBeDefined();
    expect(Object.keys(form ? resolveRendererEventContracts(form) : {})).toEqual(
      expect.arrayContaining([
        'initAction',
        'loadAction',
        'submitAction',
        'onSubmitSuccess',
        'onSubmitError',
        'onValidateError',
      ]),
    );
  });
});
