import { describe, expect, it } from 'vitest';
import type {
  AssertTrue,
  CapabilityBinding,
  HostCapabilityMethod,
  HostCapabilityProjectionManifest,
  HostManifestResolver,
} from './manifest.js';
import { matchesValueShape, validateHostMethodPayload } from './value-shape-runtime.js';

describe('host manifest contracts', () => {
  it('supports resolved and unsupported-version resolver results', () => {
    const manifest: HostCapabilityProjectionManifest = {
      family: 'designer',
      version: '1.0',
      projection: {
        fields: {
          userId: { schema: { kind: 'string' } },
        },
      },
      capabilities: {
        namespace: 'designer',
        methods: {
          export: {
            args: { kind: 'object', fields: {}, optional: [] },
            result: { kind: 'boolean' },
          },
        },
      },
    };

    const resolver: HostManifestResolver = {
      resolve(input) {
        if (input.versionSelector === '1.0') {
          return { kind: 'resolved', manifest };
        }
        return { kind: 'unsupported-version', availableVersions: ['1.0'] };
      },
    };

    expect(resolver.resolve({ family: 'designer', versionSelector: '1.0' })).toEqual({
      kind: 'resolved',
      manifest,
    });
    expect(resolver.resolve({ family: 'designer', versionSelector: '2.0' })).toEqual({
      kind: 'unsupported-version',
      availableVersions: ['1.0'],
    });
  });

  it('allows region-scoped capability attribution declarations', () => {
    const manifest: HostCapabilityProjectionManifest = {
      family: 'designer',
      version: '1.0',
      projection: { fields: {} },
      capabilities: { namespace: 'designer', methods: {} },
      compatibility: {
        deprecatedMethods: ['designer:legacyExport'],
        replacedBy: { 'designer:legacyExport': 'designer:export' },
      },
    };

    expect(manifest.compatibility?.replacedBy?.['designer:legacyExport']).toBe('designer:export');
  });

  it('CapabilityBinding discriminates both drift directions at the type level (retired handle-regex successor)', () => {
    // M1a Phase 1: the retired `isCapabilityHandleReferenced` source regex is
    // replaced by this compile-time gate. A matching listMethods()/contract-id
    // pair satisfies AssertTrue; either drift direction fails to compile —
    // pinned here with @ts-expect-error so a weakened gate goes red.
    type Matched = AssertTrue<CapabilityBinding<'clear' | 'reset', 'clear' | 'reset'>>;
    const matched: Matched = true;
    expect(matched).toBe(true);

    // declared-but-unimplemented (dropped handle drift)
    // @ts-expect-error 'reset' is declared but never listed by listMethods()
    type _DeclaredOnly = AssertTrue<CapabilityBinding<'clear', 'clear' | 'reset'>>;

    // implemented-but-undeclared (drift the regex could not see)
    // @ts-expect-error 'reset' is listed by listMethods() but never declared
    type _UndeclaredOnly = AssertTrue<CapabilityBinding<'clear' | 'reset', 'clear'>>;
  });

  it('shares one method contract shape across host and renderer metadata', () => {
    const method: HostCapabilityMethod = {
      args: {
        kind: 'object',
        fields: {
          value: { kind: 'string' },
        },
      },
      result: { kind: 'boolean' },
      description: 'Shared method shape',
    };

    expect(method.args?.kind).toBe('object');
    expect(method.result?.kind).toBe('boolean');
  });

  it('allows unknown object keys by default but supports explicit closed-object semantics', () => {
    expect(
      matchesValueShape(
        { value: 'ok', extra: true },
        {
          kind: 'object',
          fields: { value: { kind: 'string' } },
        },
      ),
    ).toBe(true);

    expect(
      matchesValueShape(
        { value: 'ok', extra: true },
        {
          kind: 'object',
          fields: { value: { kind: 'string' } },
          unknownKeys: 'reject',
        },
      ),
    ).toBe(false);
  });

  it('validates record shapes as string-keyed dictionaries', () => {
    expect(
      matchesValueShape(
        { a: { dx: 1, dy: 2 }, b: { dx: -3, dy: 4 } },
        {
          kind: 'record',
          value: {
            kind: 'object',
            fields: {
              dx: { kind: 'number' },
              dy: { kind: 'number' },
            },
            unknownKeys: 'reject',
          },
        },
      ),
    ).toBe(true);

    expect(
      matchesValueShape(
        { a: { dx: 1, dy: 'bad' } },
        {
          kind: 'record',
          value: {
            kind: 'object',
            fields: {
              dx: { kind: 'number' },
              dy: { kind: 'number' },
            },
            unknownKeys: 'reject',
          },
        },
      ),
    ).toBe(false);
  });

  it('rejects payloads for no-args host methods', () => {
    const noArgsMethod: HostCapabilityMethod = {
      description: 'No payload accepted',
    };

    expect(validateHostMethodPayload('designer', 'undo', undefined, noArgsMethod)).toEqual({
      ok: true,
      args: {},
    });

    expect(validateHostMethodPayload('designer', 'undo', {}, noArgsMethod)).toEqual({
      ok: false,
      error: new Error('designer:undo does not accept a payload.'),
    });
  });
});
