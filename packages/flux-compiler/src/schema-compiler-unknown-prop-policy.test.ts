import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { installBindings, bindComponent, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { createSchemaCompiler } from './schema-compiler.js';

/**
 * M1a (plan 2026-11-22-mmr-m1a-metamodel-core-plan Phase 4): the unknown-key
 * gate's first conjunct is now the explicit `unknownPropPolicy` member
 * (replacing the derived `hasClosedPropModel`). The remaining gate terms —
 * unknown key, `data-` prefix exemption, `unknownBarePropertyPolicy` override
 * — and the severity formula must behave exactly as before:
 *
 *   gate = (closed || strictMode) && !accepted && !data- && policy !== 'ignore'
 *   severity = closed ? (strict ? 'error' : policy==='warn' ? 'warning' : 'error') : 'warning'
 */
function makeCompiler(...renderers: RendererDefinition[]) {
  const registry = installBindings(
    createRendererRegistry(),
    toRendererBindings(renderers.map((r) => bindComponent(r, () => null))),
  );
  return createSchemaCompiler({ registry });
}

const closedRenderer: RendererDefinition = {
  type: 'policy-closed-probe',
  unknownPropPolicy: 'closed',
  slots: {
    text: {
      key: 'text',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: { displayName: 'Text' },
    },
  },
};

const openRenderer: RendererDefinition = {
  type: 'policy-open-probe',
  unknownPropPolicy: 'open',
  slots: {
    text: {
      key: 'text',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

function validate(
  compiler: ReturnType<typeof makeCompiler>,
  schema: Record<string, unknown>,
  validation?: { strictMode?: boolean; unknownBarePropertyPolicy?: 'ignore' | 'warn' | 'error' },
) {
  return compiler.validate?.(schema as never, { validation }) ?? [];
}

function unknownProperty(
  diagnostics: readonly { code?: string; path?: string; severity?: string }[],
) {
  return diagnostics.filter((d) => d.code === 'unknown-property');
}

describe('unknownPropPolicy gate matrix', () => {
  it('closed + strict + policy=ignore → no diagnostic (ignore is a gate conjunct, not a branch)', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(
        validate(
          compiler,
          { type: 'policy-closed-probe', typo: 1 },
          { strictMode: true, unknownBarePropertyPolicy: 'ignore' },
        ),
      ),
    ).toEqual([]);
  });

  it('closed + strict (policy default) → error', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(
        validate(compiler, { type: 'policy-closed-probe', typo: 1 }, { strictMode: true }),
      ),
    ).toEqual([expect.objectContaining({ path: '/typo', severity: 'error' })]);
  });

  it('closed + lenient + policy=warn → warning', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(
        validate(
          compiler,
          { type: 'policy-closed-probe', typo: 1 },
          { unknownBarePropertyPolicy: 'warn' },
        ),
      ),
    ).toEqual([expect.objectContaining({ path: '/typo', severity: 'warning' })]);
  });

  it('closed + lenient + no explicit policy → warning (validate() re-enters the compile path whose policy default is warn — pre-existing behavior)', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(validate(compiler, { type: 'policy-closed-probe', typo: 1 }, {})),
    ).toEqual([expect.objectContaining({ path: '/typo', severity: 'warning' })]);
  });

  it('closed + lenient + explicit policy=error → error', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(
        validate(
          compiler,
          { type: 'policy-closed-probe', typo: 1 },
          { unknownBarePropertyPolicy: 'error' },
        ),
      ),
    ).toEqual([expect.objectContaining({ path: '/typo', severity: 'error' })]);
  });

  it('open + strict → warning (strictMode path keeps the open severity)', () => {
    const compiler = makeCompiler(openRenderer);
    expect(
      unknownProperty(
        validate(compiler, { type: 'policy-open-probe', typo: 1 }, { strictMode: true }),
      ),
    ).toEqual([expect.objectContaining({ path: '/typo', severity: 'warning' })]);
  });

  it('open + lenient → no diagnostic', () => {
    const compiler = makeCompiler(openRenderer);
    expect(unknownProperty(validate(compiler, { type: 'policy-open-probe', typo: 1 }, {}))).toEqual(
      [],
    );
  });

  it('data- prefixed keys are exempt on closed + strict', () => {
    const compiler = makeCompiler(closedRenderer);
    expect(
      unknownProperty(
        validate(compiler, { type: 'policy-closed-probe', 'data-custom': 1 }, { strictMode: true }),
      ),
    ).toEqual([]);
  });
});
