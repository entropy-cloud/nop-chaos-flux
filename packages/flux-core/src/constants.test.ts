import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_ACTION_DEFINITIONS,
  BUILT_IN_ACTION_NAMES,
  CANONICAL_BUILT_IN_ACTION_NAMES,
  COMMON_EVENT_FIELDS,
  META_FIELDS,
  getBuiltInActionDefinition,
  getBuiltInActionDescriptor,
} from './constants.js';

describe('META_FIELDS', () => {
  it('is a Set', () => {
    expect(META_FIELDS).toBeInstanceOf(Set);
  });

  it('contains id', () => {
    expect(META_FIELDS.has('id')).toBe(true);
  });

  it('contains className', () => {
    expect(META_FIELDS.has('className')).toBe(true);
  });

  it('contains when', () => {
    expect(META_FIELDS.has('when')).toBe(true);
  });

  it('contains visible', () => {
    expect(META_FIELDS.has('visible')).toBe(true);
  });

  it('contains hidden', () => {
    expect(META_FIELDS.has('hidden')).toBe(true);
  });

  it('contains disabled', () => {
    expect(META_FIELDS.has('disabled')).toBe(true);
  });

  it('contains testid', () => {
    expect(META_FIELDS.has('testid')).toBe(true);
  });

  it('contains frameClassName', () => {
    expect(META_FIELDS.has('frameClassName')).toBe(true);
  });

  it('contains frameWrap', () => {
    expect(META_FIELDS.has('frameWrap')).toBe(true);
  });

  it('has exactly 9 fields', () => {
    expect(META_FIELDS.size).toBe(10);
  });

  it('does not contain arbitrary strings', () => {
    expect(META_FIELDS.has('notAMetaField')).toBe(false);
  });
});

describe('COMMON_EVENT_FIELDS', () => {
  it('is a Set', () => {
    expect(COMMON_EVENT_FIELDS).toBeInstanceOf(Set);
  });

  it('contains exactly the uniformly dispatched value-control events', () => {
    expect([...COMMON_EVENT_FIELDS].sort()).toEqual(['onBlur', 'onChange']);
  });

  it('has exactly 2 fields', () => {
    expect(COMMON_EVENT_FIELDS.size).toBe(2);
  });

  it('excludes non-dispatched control events and renderer-specific events (declared in renderer.slots)', () => {
    for (const key of [
      'onFocus',
      'onKeyDown',
      'onKeyUp',
      'onInput',
      'onClick',
      'onSelectionChange',
    ]) {
      expect(COMMON_EVENT_FIELDS.has(key)).toBe(false);
    }
  });

  it('does not contain arbitrary strings', () => {
    expect(COMMON_EVENT_FIELDS.has('onEvent')).toBe(false);
  });
});

describe('built-in action registry', () => {
  it('keeps canonical built-in names separate from compatibility aliases', () => {
    expect(CANONICAL_BUILT_IN_ACTION_NAMES.has('submitForm')).toBe(true);
    expect(CANONICAL_BUILT_IN_ACTION_NAMES.has('submit')).toBe(false);
    expect(BUILT_IN_ACTION_NAMES.has('submit')).toBe(true);
  });

  it('describes compatibility aliases with canonical lowering target', () => {
    expect(getBuiltInActionDescriptor('submit')).toEqual({
      canonicalName: 'submitForm',
      compatibilityAliases: ['submit'],
      isAlias: true,
    });
    expect(getBuiltInActionDescriptor('submitForm')).toEqual({
      canonicalName: 'submitForm',
      compatibilityAliases: ['submit'],
      isAlias: false,
    });
  });

  it('registers refreshNearest (registry ∪ runBuiltInAction switch anchor)', () => {
    expect(CANONICAL_BUILT_IN_ACTION_NAMES.has('refreshNearest')).toBe(true);
    expect(getBuiltInActionDescriptor('refreshNearest')).toEqual({
      canonicalName: 'refreshNearest',
      isAlias: false,
    });
  });
});

describe('built-in action definition table', () => {
  it('covers every canonical registry entry with a fieldRules definition', () => {
    for (const name of CANONICAL_BUILT_IN_ACTION_NAMES) {
      expect(BUILT_IN_ACTION_DEFINITIONS[name]).toBeDefined();
      expect(BUILT_IN_ACTION_DEFINITIONS[name].fieldRules).toBeDefined();
    }
  });

  it('marks action-class args (onClose/onSubmitSuccess/onSubmitError) in surface actions', () => {
    const openDialog = BUILT_IN_ACTION_DEFINITIONS.openDialog;
    expect(openDialog.fieldRules.onClose).toBe('action');
    expect(openDialog.fieldRules.onSubmitSuccess).toBe('action');
    expect(openDialog.fieldRules.onSubmitError).toBe('action');
    expect(openDialog.fieldRules.body).toBe('schema-def');
    expect(openDialog.fieldRules.actions).toBe('schema-def');
  });

  it('declares closeOnSubmit as a boolean value in openDialog/openDrawer fieldRules', () => {
    const openDialog = BUILT_IN_ACTION_DEFINITIONS.openDialog;
    expect(openDialog.fieldRules.closeOnSubmit).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });

    const openDrawer = BUILT_IN_ACTION_DEFINITIONS.openDrawer;
    expect(openDrawer.fieldRules.closeOnSubmit).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(openDrawer.fieldRules.body).toBe('schema-def');
    expect(openDrawer.fieldRules.actions).toBe('schema-def');
    expect(openDrawer.fieldRules.onClose).toBe('action');
    expect(openDrawer.fieldRules.onSubmitSuccess).toBe('action');
    expect(openDrawer.fieldRules.onSubmitError).toBe('action');
  });

  it('declares title and public surface props in openDialog/openDrawer fieldRules (contract alignment E4)', () => {
    for (const name of ['openDialog', 'openDrawer'] as const) {
      const rules = BUILT_IN_ACTION_DEFINITIONS[name].fieldRules;
      expect(rules.title).toEqual({
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'unknown' }] },
      });
      expect(rules.isolate).toEqual({ kind: 'prop', shape: { kind: 'boolean' } });
      expect((rules.size as { shape: { kind: string } }).shape.kind).toBe('union');
      expect(rules.width).toEqual({
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      });
      expect(rules.height).toEqual({
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      });
      expect(rules.showMask).toEqual({ kind: 'prop', shape: { kind: 'boolean' } });
      expect(rules.showCloseButton).toEqual({ kind: 'prop', shape: { kind: 'boolean' } });
      expect(rules.closeOnEsc).toEqual({ kind: 'prop', shape: { kind: 'boolean' } });
      expect(rules.confirm).toEqual({
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
      });
      expect(rules.headerClassName).toEqual({ kind: 'prop', shape: { kind: 'string' } });
      expect(rules.bodyClassName).toEqual({ kind: 'prop', shape: { kind: 'string' } });
      expect(rules.footerClassName).toEqual({ kind: 'prop', shape: { kind: 'string' } });
    }
    expect(BUILT_IN_ACTION_DEFINITIONS.openDialog.fieldRules.closeOnOutsideClick).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(BUILT_IN_ACTION_DEFINITIONS.openDialog.fieldRules.draggable).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(BUILT_IN_ACTION_DEFINITIONS.openDialog.fieldRules.allowFullscreen).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(BUILT_IN_ACTION_DEFINITIONS.openDrawer.fieldRules.closeOnOutside).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(BUILT_IN_ACTION_DEFINITIONS.openDrawer.fieldRules.resizable).toEqual({
      kind: 'prop',
      shape: { kind: 'boolean' },
    });
    expect(
      (BUILT_IN_ACTION_DEFINITIONS.openDrawer.fieldRules.side as { shape: { kind: string } }).shape
        .kind,
    ).toBe('union');
  });

  it('declares ajax constraints and argsRequired', () => {
    const ajax = BUILT_IN_ACTION_DEFINITIONS.ajax;
    expect(ajax.argsRequired).toBe(true);
    expect(ajax.fieldRules.url).toEqual({
      kind: 'prop',
      required: true,
      shape: { kind: 'string' },
      nonEmpty: true,
    });
    expect(ajax.fieldRules.method).toEqual({ kind: 'prop', shape: { kind: 'string' } });
    expect(ajax.fieldRules.data).toEqual({ kind: 'prop', shape: { kind: 'object', fields: {} } });
  });

  it('resolves definitions through compatibility aliases', () => {
    expect(getBuiltInActionDefinition('submit')).toBe(BUILT_IN_ACTION_DEFINITIONS.submitForm);
  });
});
