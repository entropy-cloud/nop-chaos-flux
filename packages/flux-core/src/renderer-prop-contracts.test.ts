import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  resolveRendererEventContracts,
  resolveRendererPropContracts,
  resolveRendererScopeExports,
} from './renderer-prop-contracts.js';
import type { RendererDefinition } from './index.js';

function makeRenderer(definition: Record<string, unknown>): RendererDefinition {
  return definition as unknown as RendererDefinition;
}

describe('resolveRendererPropContracts (RM-4 fields-only)', () => {
  it('maps exactly the prop fields that carry an inline contract', () => {
    const renderer = makeRenderer({
      unknownPropPolicy: 'closed',
      type: 'legacy',
      slots: {
        level: {
          key: 'level',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: { displayName: 'Level' },
        },
        body: {
          key: 'body',
          kind: 'region',
        },
      },
      genericSlots: {
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Title',
            editorType: 'text',
          },
        },
      },
    });

    expect(resolveRendererPropContracts(renderer)).toEqual({
      level: { shape: { kind: 'number' }, displayName: 'Level' },
      title: { shape: { kind: 'string' }, displayName: 'Title', editorType: 'text' },
    });
  });

  it('keeps the first fields occurrence when the same key is declared twice', () => {
    const renderer = makeRenderer({
      unknownPropPolicy: 'closed',
      type: 'both',
      slots: {
        level: {
          key: 'level',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: { displayName: 'Record Level' },
        },
      },
    });

    const resolved = resolveRendererPropContracts(renderer);
    expect(resolved.level).toEqual({ shape: { kind: 'number' }, displayName: 'Record Level' });
  });

  it('surfaces contract-bearing prop slots as prop contracts (required from the slot axis)', () => {
    const renderer = makeRenderer({
      type: 'merged',
      slots: {
        heading: {
          key: 'heading',
          kind: 'prop',
          shape: { kind: 'string' },
          required: true,
          authoring: { displayName: 'Heading', editorType: 'text' },
        },
        body: { key: 'body', kind: 'region' },
        title: { key: 'title', kind: 'event', payload: { kind: 'string' } },
      },
    });

    const resolved = resolveRendererPropContracts(renderer);
    expect(resolved.heading).toEqual({
      shape: { kind: 'string' },
      displayName: 'Heading',
      description: undefined,
      editorType: 'text',
      defaultValue: undefined,
      required: true,
    });
    // non-prop kinds never enter the map
    expect(resolved.body).toBeUndefined();
    expect(resolved.title).toBeUndefined();
  });

  it('defaults the display name to the field key when authoring omits it', () => {
    const renderer = makeRenderer({
      unknownPropPolicy: 'closed',
      type: 'anon',
      slots: {
        level: { key: 'level', kind: 'prop', shape: { kind: 'number' }, authoring: {} },
      },
    });

    expect(resolveRendererPropContracts(renderer).level?.displayName).toBe('level');
  });

  it('keeps the helper output structurally assignable to prop view records', () => {
    expectTypeOf(resolveRendererPropContracts).returns.toMatchTypeOf<
      Readonly<Record<string, { shape: unknown; displayName: string }>>
    >();
  });
});

describe('resolveRendererEventContracts (RM-5 single source)', () => {
  it('surfaces fields-only event contracts as event contracts', () => {
    const renderer = makeRenderer({
      type: 'evt',
      slots: {
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: { kind: 'object', fields: { row: { kind: 'unknown' } } },
          authoring: { displayName: 'Click' },
        },
        onBlur: {
          key: 'onBlur',
          kind: 'event',
        },
      },
    });

    const events = resolveRendererEventContracts(renderer);
    expect(events.onClick).toEqual({
      displayName: 'Click',
      description: undefined,
      payload: { kind: 'object', fields: { row: { kind: 'unknown' } } },
    });
    // events without an inline contract carry no authoring metadata
    expect(events.onBlur).toBeUndefined();
  });

  it('defaults the display name to the field key', () => {
    const renderer = makeRenderer({
      type: 'evt2',
      slots: {
        onRowClick: {
          key: 'onRowClick',
          kind: 'event',
          payload: { kind: 'unknown' },
        },
      },
    });

    expect(resolveRendererEventContracts(renderer).onRowClick?.displayName).toBe('onRowClick');
  });
});

describe('resolveRendererScopeExports (RM-6 single source)', () => {
  it('surfaces injectedLocals entries that carry a shape (crud/form dual-site parity)', () => {
    const renderer = makeRenderer({
      type: 'scope-probe',
      injectedLocals: {
        $crud: {
          kind: 'injected-local',
          shape: { kind: 'object', fields: { loading: { kind: 'boolean' } } },
        },
        $page: { kind: 'injected-local' },
      },
    });

    expect(resolveRendererScopeExports(renderer)).toEqual({
      $crud: { kind: 'object', fields: { loading: { kind: 'boolean' } } },
    });
  });

  it('returns an empty map when no injectedLocals entry carries a shape', () => {
    expect(
      resolveRendererScopeExports(
        makeRenderer({
          type: 'page-probe',
          injectedLocals: { $page: { kind: 'injected-local' } },
        }),
      ),
    ).toEqual({});
    expect(resolveRendererScopeExports(makeRenderer({ type: 'bare' }))).toEqual({});
  });
});

describe('fields/slots dual-form contract views (M1b Phase 1)', () => {
  it('excludes valueType-only props from the slot-form view', () => {
    const renderer = makeRenderer({
      type: 'dual-1',
      slots: {
        plain: {
          key: 'plain',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        titled: {
          key: 'titled',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: { displayName: 'Titled' },
        },
      },
    });

    expect(Object.keys(resolveRendererPropContracts(renderer))).toEqual(['titled']);
  });

  it('counts unknown-shape props whose authoring is present', () => {
    const renderer = makeRenderer({
      type: 'dual-2',
      slots: {
        mystery: {
          key: 'mystery',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'Mystery' },
        },
      },
    });

    expect(Object.keys(resolveRendererPropContracts(renderer))).toEqual(['mystery']);
  });

  it('never lets event slot contracts enter the prop view', () => {
    const renderer = makeRenderer({
      type: 'dual-3',
      slots: {
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: { kind: 'string' },
          authoring: { displayName: 'Click' },
        },
      },
    });

    expect(resolveRendererPropContracts(renderer)).toEqual({});
    expect(Object.keys(resolveRendererEventContracts(renderer))).toEqual(['onClick']);
  });

  it('counts carrier-kind uploads (region/reaction/raw/meta with shape or authoring)', () => {
    const renderer = makeRenderer({
      type: 'dual-4',
      slots: {
        toolbar: {
          key: 'toolbar',
          kind: 'region',
          regionKey: 'toolbar',
          shape: { kind: 'string' },
          authoring: { displayName: 'Toolbar' },
        },
        events: {
          key: 'events',
          kind: 'raw',
          shape: { kind: 'unknown' },
          authoring: { displayName: 'Events' },
        },
        loadAction: { key: 'loadAction', kind: 'reaction', shape: { kind: 'string' } },
        plain: { key: 'plain', kind: 'prop', shape: { kind: 'unknown' } },
      },
    });

    expect(Object.keys(resolveRendererPropContracts(renderer))).toEqual([
      'toolbar',
      'events',
      'loadAction',
    ]);
  });

  it('reads meta carriers from genericSlots', () => {
    const renderer = makeRenderer({
      type: 'dual-5',
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'meta',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    });

    expect(Object.keys(resolveRendererPropContracts(renderer))).toEqual(['disabled']);
  });

  it('defaults displayName to the slot key', () => {
    const renderer = makeRenderer({
      type: 'dual-6',
      slots: {
        named: {
          key: 'named',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: { editorType: 'text' },
        },
      },
    });

    expect(resolveRendererPropContracts(renderer).named?.displayName).toBe('named');
  });

  it('carries the prop required axis from the slot member (SlotAuthoring.required deleted)', () => {
    const renderer = makeRenderer({
      type: 'dual-7',
      slots: {
        must: {
          key: 'must',
          kind: 'prop',
          shape: { kind: 'string' },
          required: true,
          authoring: { displayName: 'Must' },
        },
      },
    });

    expect(resolveRendererPropContracts(renderer).must?.required).toBe(true);
  });
});
