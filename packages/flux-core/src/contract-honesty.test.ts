import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from './types/index.js';
import {
  buildPerRendererSourceResolver,
  findUnreferencedContracts,
  isRendererEventKeyReferenced,
} from './contract-honesty.js';

function defineRenderer(overrides: Partial<RendererDefinition>): RendererDefinition {
  return { type: '__probe__', ...overrides };
}

// M1a (plan 2026-11-22-mmr-m1a-metamodel-core-plan): the capability-handle
// source-regex guard (`isCapabilityHandleReferenced`) is retired. Handle
// honesty is now enforced at the type level by `CapabilityBinding`, so this
// suite covers only the surviving event-key channel. The retirement is
// asserted below rather than merely deleted.
describe('contract-honesty capability handle guard retirement (M1a)', () => {
  it('no longer reports unreferenced capability handles — the channel is type-level', () => {
    const renderer = defineRenderer({
      componentCapabilityContracts: [{ id: 'submit', displayName: 'Submit' }],
    });

    const violations = findUnreferencedContracts([renderer], 'const x = 1;');

    expect(violations).toEqual([]);
  });
});

describe('contract-honesty per-definition isolation (G15)', () => {
  it('a sibling renderer usage does NOT mask a missing event implementation', () => {
    // Renderer A genuinely wires onChange; renderer B declares it but wires
    // nothing. With the old whole-package blob, B was masked by A.
    const rendererA = defineRenderer({
      type: 'alpha',
      slots: {
        onChange: {
          key: 'onChange',
          kind: 'event',
        },
      },
    });
    const rendererB = defineRenderer({
      type: 'beta',
      slots: {
        onChange: {
          key: 'onChange',
          kind: 'event',
        },
      },
    });
    const sourceA = `props.events.onChange();`;
    const sourceB = `// beta does not wire onChange yet`;

    const byType: Record<string, string> = { alpha: sourceA, beta: sourceB };
    const violations = findUnreferencedContracts(
      [rendererA, rendererB],
      (def) => byType[def.type] ?? '',
    );

    expect(violations).toEqual([{ rendererType: 'beta', unreferencedEventKeys: ['onChange'] }]);
  });

  it('a comment-only reference does NOT count as a reference', () => {
    const source = `
      // props.events.onChange is wired elsewhere
      /* events['onChange'] */
    `;

    expect(isRendererEventKeyReferenced('onChange', source)).toBe(false);
    expect(
      findUnreferencedContracts(
        [
          defineRenderer({
            slots: {
              onChange: {
                key: 'onChange',
                kind: 'event',
              },
            },
          }),
        ],
        source,
      ),
    ).toHaveLength(1);
  });

  it('keeps the synthetic probe true-negative (a fully unknown event contract is flagged) with a blob source', () => {
    const probe = defineRenderer({
      slots: {
        onInjectedFakeEvent: {
          key: 'onInjectedFakeEvent',
          kind: 'event',
        },
      },
    });

    const violations = findUnreferencedContracts([probe], 'const x = 1;');

    expect(violations).toEqual([
      { rendererType: '__probe__', unreferencedEventKeys: ['onInjectedFakeEvent'] },
    ]);
    expect(isRendererEventKeyReferenced('onInjectedFakeEvent', 'const x = 1;')).toBe(false);
  });
});

describe('contract-honesty per-renderer source resolver (H7)', () => {
  it('isolates co-located and split renderers so a sibling cannot mask a missing event', () => {
    // Two co-located renderers share nothing: alpha wires onChange, beta does
    // not. The resolver must give each renderer ONLY its own file so beta is
    // flagged (a whole-package blob would mask beta with alpha's wiring).
    const files = [
      {
        path: 'alpha.tsx',
        content: `
          export function AlphaRenderer(props: any) { return props.events.onChange(); }
          export const alphaRendererDefinition: RendererBindingInput = {
            type: 'alpha',
            component: AlphaRenderer,
            fields: [{ key: 'onChange', kind: 'event' }],
          };
        `,
      },
      {
        path: 'beta.tsx',
        content: `
          export function BetaRenderer(props: any) { return null; }
          export const betaRendererDefinition: RendererBindingInput = {
            type: 'beta',
            component: BetaRenderer,
            fields: [{ key: 'onChange', kind: 'event' }],
          };
        `,
      },
    ];
    const resolver = buildPerRendererSourceResolver(files, ['alpha', 'beta']);

    const violations = findUnreferencedContracts(
      [
        {
          type: 'alpha',
          slots: {
            onChange: {
              key: 'onChange',
              kind: 'event',
            },
          },
        },
        {
          type: 'beta',
          slots: {
            onChange: {
              key: 'onChange',
              kind: 'event',
            },
          },
        },
      ],
      resolver,
    );

    expect(violations).toEqual([{ rendererType: 'beta', unreferencedEventKeys: ['onChange'] }]);
  });

  it('resolves a split-package component through the definition file imports', () => {
    // Split convention: definitions.ts references an IMPORTED component. The
    // resolver must follow the import to the component file (events are wired
    // there, NOT in the definitions file).
    const files = [
      {
        path: 'definitions.ts',
        content: `
          import type { RendererDefinition } from 'x';
          import { TableRenderer } from './table-renderer.js';
          export const tableDefinition: RendererBindingInput = {
            type: 'table',
            component: TableRenderer,
            fields: [{ key: 'onChange', kind: 'event' }],
          };
        `,
      },
      {
        path: 'table-renderer.tsx',
        content: `export function TableRenderer(props: any) { return props.events.onChange(); }`,
      },
    ];
    const resolver = buildPerRendererSourceResolver(files, ['table']);

    const violations = findUnreferencedContracts(
      [
        {
          type: 'table',
          slots: {
            onChange: {
              key: 'onChange',
              kind: 'event',
            },
          },
        },
      ],
      resolver,
    );

    expect(violations).toEqual([]);
  });

  it('keeps shared capability ids out of the event channel across renderers', () => {
    // The handle-factory mixing hook belonged to the retired regex channel.
    // With the type-level guard in place only event keys are reported, and a
    // renderer that wires its own event stays clean even when a sibling
    // declares the same capability ids.
    const files = [
      {
        path: 'a.tsx',
        content: `
          export function ARenderer(props: any) { return props.events.onChange(); }
          export const aDef: RendererDefinition = {
            type: 'a', component: ARenderer,
            componentCapabilityContracts: [{ id: 'clear', displayName: 'Clear' }],
            fields: [{ key: 'onChange', kind: 'event' }],
          };
        `,
      },
      {
        path: 'b.tsx',
        content: `
          export function BRenderer() { return null; }
          export const bDef: RendererDefinition = {
            type: 'b', component: BRenderer,
            componentCapabilityContracts: [{ id: 'clear', displayName: 'Clear' }],
            fields: [{ key: 'onChange', kind: 'event' }],
          };
        `,
      },
    ];
    const resolver = buildPerRendererSourceResolver(files, ['a', 'b']);

    const violations = findUnreferencedContracts(
      [
        {
          type: 'a',
          componentCapabilityContracts: [{ id: 'clear', displayName: 'Clear' }],
          slots: {
            onChange: {
              key: 'onChange',
              kind: 'event',
            },
          },
        },
        {
          type: 'b',
          componentCapabilityContracts: [{ id: 'clear', displayName: 'Clear' }],
          slots: {
            onChange: {
              key: 'onChange',
              kind: 'event',
            },
          },
        },
      ],
      resolver,
    );

    // 'a' wires onChange, 'b' does not — capability ids never surface either way.
    expect(violations).toEqual([{ rendererType: 'b', unreferencedEventKeys: ['onChange'] }]);
  });
});
