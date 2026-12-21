import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { makeCompiler } from './schema-compiler-shape-validation-test-utils.js';
import { getAcceptedSchemaKeys } from './schema-compiler/shape-validation-utils.js';

const closedInputRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'closed-input',
  genericSlots: {
    name: {
      key: 'name',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: { displayName: 'name' },
    },
  },
};

const openRenderer: RendererDefinition = {
  type: 'open-renderer',
  genericSlots: {
    label: {
      key: 'label',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

const eventRenderer: RendererDefinition = {
  type: 'event-renderer',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

const arrayEditorRenderer: RendererDefinition = {
  type: 'array-editor',
};

describe('event field explicit declaration driven classification', () => {
  it('reports unknown-property for undeclared onXxx (misspelled event) on closedModel renderer', () => {
    const compiler = makeCompiler([closedInputRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'closed-input',
        name: 'quantity',
        onChnage: { action: 'setValue', args: { path: 'quantity', value: 1 } },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onChnage',
          severity: 'error',
        }),
      ]),
    );
  });

  it('reports unknown-property for undeclared onXxx with full nested schema path', () => {
    const compiler = makeCompiler([arrayEditorRenderer, closedInputRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'array-editor',
        columns: [
          {
            type: 'closed-input',
            name: 'quantity',
            onChnage: { action: 'setValue', args: { path: 'quantity', value: 1 } },
          },
        ],
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unknown-property',
          path: '/columns/0/onChnage',
        }),
      ]),
    );
  });

  it('reports unknown-property for AMIS legacy onEvent on closedModel renderer', () => {
    const compiler = makeCompiler([closedInputRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'closed-input',
        name: 'quantity',
        onEvent: {
          change: {
            actions: [{ actionType: 'setValue', args: { value: 1 } }],
          },
        },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onEvent',
          severity: 'error',
        }),
      ]),
    );
  });

  it('accepts vocabulary events onChange/onBlur without renderer declaration (open model, strictMode)', () => {
    const compiler = makeCompiler([openRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'open-renderer',
        label: 'Hello',
        onChange: { action: 'setValue', args: { path: 'label', value: '${event.value}' } },
        onBlur: { action: 'setValue', args: { path: 'blurred', value: true } },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual([]);
  });

  it('warns unknown-property for removed event vocabulary keys on open-model renderer in strictMode', () => {
    const compiler = makeCompiler([openRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'open-renderer',
        label: 'Hello',
        onFocus: { action: 'setValue', args: { path: 'focused', value: true } },
        onKeyDown: { action: 'setValue', args: { path: 'key', value: '${event.key}' } },
        onKeyUp: { action: 'setValue', args: { path: 'key', value: '${event.key}' } },
        onInput: { action: 'setValue', args: { path: 'value', value: '${event.value}' } },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toHaveLength(4);
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onFocus',
          severity: 'warning',
        }),
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onKeyDown',
          severity: 'warning',
        }),
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onKeyUp',
          severity: 'warning',
        }),
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onInput',
          severity: 'warning',
        }),
      ]),
    );
  });

  it('reports unknown-property for removed event vocabulary keys on closed-model renderer', () => {
    const compiler = makeCompiler([closedInputRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'closed-input',
        name: 'quantity',
        onFocus: { action: 'setValue', args: { path: 'focused', value: true } },
        onKeyDown: { action: 'setValue', args: { path: 'key', value: '${event.key}' } },
        onKeyUp: { action: 'setValue', args: { path: 'key', value: '${event.key}' } },
        onInput: { action: 'setValue', args: { path: 'value', value: '${event.value}' } },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'unknown-property', path: '/onFocus', severity: 'error' }),
        expect.objectContaining({
          code: 'unknown-property',
          path: '/onKeyDown',
          severity: 'error',
        }),
        expect.objectContaining({ code: 'unknown-property', path: '/onKeyUp', severity: 'error' }),
        expect.objectContaining({ code: 'unknown-property', path: '/onInput', severity: 'error' }),
      ]),
    );
  });

  it('validates vocabulary event action shape (invalid value → invalid-action-shape with path)', () => {
    const compiler = makeCompiler([openRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'open-renderer',
      label: 'Hello',
      onChange: 'not-an-action',
    });

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'invalid-action-shape',
          path: '/onChange',
        }),
      ]),
    );
  });

  it('validates renderer-declared event action shape (invalid action → invalid-action-shape)', () => {
    const compiler = makeCompiler([eventRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'event-renderer',
      onClick: { args: { path: 'x' } },
    });

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'invalid-action-shape',
          message: 'Action objects require a non-empty action field.',
        }),
      ]),
    );
  });

  it('keeps explicit declared events outside the vocabulary legal (custom event names)', () => {
    const customEventRenderer: RendererDefinition = {
      type: 'custom-event-renderer',
      slots: {
        onCustomThing: {
          key: 'onCustomThing',
          kind: 'event',
        },
      },
    };
    const compiler = makeCompiler([customEventRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'custom-event-renderer',
      onCustomThing: { action: 'setValue', args: { path: 'x', value: 1 } },
    });

    expect(diagnostics).toEqual([]);
  });

  it('keeps explicitly declared onFocus legal on closed-model renderer (renderer-owned event)', () => {
    const codeEditorRenderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'code-editor',
      genericSlots: {
        name: {
          key: 'name',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'name' },
        },
      },
      slots: {
        onFocus: {
          key: 'onFocus',
          kind: 'event',
        },
      },
    };
    const compiler = makeCompiler([codeEditorRenderer]);

    const diagnostics = compiler.validate?.(
      {
        type: 'code-editor',
        name: 'script',
        onFocus: { action: 'setValue', args: { path: 'focused', value: true } },
      },
      { validation: { strictMode: true } },
    );

    expect(diagnostics).toEqual([]);
  });

  it('keeps META_FIELDS from unknown-property on closedModel renderer', () => {
    const compiler = makeCompiler([closedInputRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'closed-input',
      name: 'quantity',
      visible: true,
      disabled: false,
      testid: 'quantity-field',
    });

    const unknowns = diagnostics?.filter((d) => d.code === 'unknown-property') ?? [];
    expect(unknowns).toHaveLength(0);
  });

  it('keeps LIFECYCLE_KEYS action-shape validation without unknown-property', () => {
    const compiler = makeCompiler([openRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'open-renderer',
      label: 'Hello',
      onMount: { action: 'setValue', args: { path: 'mounted', value: true } },
      onUnmount: { action: 'setValue', args: { path: 'unmounted', value: true } },
    });

    const unknowns = diagnostics?.filter((d) => d.code === 'unknown-property') ?? [];
    expect(unknowns).toHaveLength(0);
    expect(diagnostics).toEqual([]);
  });

  it('keeps LIFECYCLE_KEYS invalid value flagged as invalid-action-shape', () => {
    const compiler = makeCompiler([openRenderer]);

    const diagnostics = compiler.validate?.({
      type: 'open-renderer',
      label: 'Hello',
      onMount: 'bad-action',
    } as any);

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'invalid-action-shape',
          path: '/onMount',
        }),
      ]),
    );
  });
});

describe('getAcceptedSchemaKeys vocabulary coverage', () => {
  it('includes only onChange/onBlur from COMMON_EVENT_FIELDS without renderer declaration', () => {
    const renderer: RendererDefinition = {
      type: 'bare',
    };

    const accepted = getAcceptedSchemaKeys(renderer);

    for (const key of ['onChange', 'onBlur']) {
      expect(accepted.has(key)).toBe(true);
    }
    for (const key of ['onFocus', 'onKeyDown', 'onKeyUp', 'onInput', 'onClick', 'onEvent']) {
      expect(accepted.has(key)).toBe(false);
    }
  });

  it('keeps renderer-declared field keys and META_FIELDS in accepted keys', () => {
    const renderer: RendererDefinition = {
      unknownPropPolicy: 'closed',
      type: 'declared',
      slots: {
        onRowClick: {
          key: 'onRowClick',
          kind: 'event',
        },
      },
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'label' },
        },
      },
    };

    const accepted = getAcceptedSchemaKeys(renderer);

    expect(accepted.has('label')).toBe(true);
    expect(accepted.has('onRowClick')).toBe(true);
    expect(accepted.has('visible')).toBe(true);
    expect(accepted.has('type')).toBe(true);
  });
});
