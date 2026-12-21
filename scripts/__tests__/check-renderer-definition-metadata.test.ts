import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import {
  classifyRegistryLoadError,
  compareSourceAndRegistryTypes,
  discoverRendererDefinitionsInSource,
  validateRendererDefinitions,
} from '../check-renderer-definition-metadata.mjs';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..', '..');
const scriptPath = resolve(rootDir, 'scripts', 'check-renderer-definition-metadata.mjs');

const fixtureDirs: string[] = [];

function discover(source: string) {
  return discoverRendererDefinitionsInSource(source, 'fixture.ts');
}

function validateSource(source: string) {
  return validateRendererDefinitions(discover(source));
}

function validDefinition(overrides: Record<string, unknown> = {}) {
  return {
    type: 'valid-widget',
    displayName: 'Valid Widget',
    category: 'form',
    ...overrides,
  };
}

function codes(result: { findings: Array<{ code: string }> }): string[] {
  return result.findings.map((finding) => finding.code);
}

describe('source discovery forms', () => {
  it('discovers bindComponent, annotated, satisfies, as, and family-builder definitions', () => {
    const definitions = discover(`
      import { defineRendererFamily } from '@nop-chaos/flux-core';
      const CUSTOM_TYPE = 'const-widget';
      const DISPLAY_NAME = 'Const Widget';
      const defineCustomRenderer = defineRendererFamily({ sourcePackage: 'fixture' });

      const annotated: RendererDefinition = {
        type: 'annotated',
        displayName: 'Annotated',
        category: 'layout',
      };
      const satisfied = {
        type: 'satisfied',
        displayName: 'Satisfied',
        category: 'layout',
      } satisfies RendererDefinition;
      const casted = {
        type: 'casted',
        displayName: 'Casted',
        category: 'layout',
      } as RendererDefinition;
      export const bindings = [
        bindComponent(
          { type: CUSTOM_TYPE, displayName: DISPLAY_NAME, category: 'form' },
          Component,
        ),
        bindComponent(
          defineCustomRenderer({
            type: 'family',
            displayName: 'Family',
            category: 'form',
            support: { platforms: ['web', 'mobile'], levels: { mobile: 'adapted' } },
            a11yPattern: 'dialog',
          }),
          Component,
        ),
      ];
    `);

    expect(definitions.map((definition) => definition.type).sort()).toEqual([
      'annotated',
      'casted',
      'const-widget',
      'family',
      'satisfied',
    ]);
    const constWidget = definitions.find((definition) => definition.type === 'const-widget');
    expect(constWidget?.displayName).toBe('Const Widget');
    const family = definitions.find((definition) => definition.type === 'family');
    expect(family?.support).toEqual({
      platforms: ['web', 'mobile'],
      levels: { mobile: 'adapted' },
    });
    expect(family?.a11yPattern).toBe('dialog');
  });

  it('does not treat arbitrary schema-like objects with type properties as definitions', () => {
    const definitions = discover(`
      const schema = { type: 'button', displayName: 'Schema' };
      const list = [{ type: 'card', displayName: 'Card' }];
      export { schema, list };
    `);
    expect(definitions).toEqual([]);
  });

  it('resolves const array and const object support values in the same file', () => {
    const definitions = discover(`
      const PLATFORMS = ['web', 'mobile'] as const;
      const LEVELS = { mobile: 'adapted' } as const;
      const definition: RendererDefinition = {
        type: 'const-support',
        displayName: 'Const Support',
        category: 'form',
        support: { platforms: PLATFORMS, levels: LEVELS },
      };
      export { definition };
    `);
    expect(definitions[0].support).toEqual({
      platforms: ['web', 'mobile'],
      levels: { mobile: 'adapted' },
    });
  });
});

describe('source metadata validation', () => {
  it('passes valid definitions, including support and a11yPattern', () => {
    const result = validateSource(`
      const definition: RendererDefinition = {
        type: 'valid',
        displayName: 'Valid',
        category: 'form',
        support: { platforms: ['web'], levels: { web: 'full' } },
        a11yPattern: 'form-field',
      };
      export { definition };
    `);
    expect(result.ok).toBe(true);
    expect(result.findings).toEqual([]);
    expect(result.total).toBe(1);
  });

  it('reports missing and empty displayName/category', () => {
    const result = validateRendererDefinitions([
      { type: 'missing-both' },
      { type: 'empty-both', displayName: '', category: '   ' },
    ]);
    expect(result.ok).toBe(false);
    expect(result.missingDisplayName).toContain('missing-both');
    expect(result.missingCategory).toContain('missing-both');
    expect(result.invalidDisplayName).toContain('empty-both');
    expect(result.invalidCategory).toContain('empty-both');
    expect(codes(result)).toEqual(
      expect.arrayContaining([
        'missing-displayName',
        'missing-category',
        'invalid-displayName',
        'invalid-category',
      ]),
    );
  });

  it('reports duplicate literal types', () => {
    const result = validateSource(`
      const a: RendererDefinition = { type: 'dup', displayName: 'A', category: 'form' };
      const b: RendererDefinition = { type: 'dup', displayName: 'B', category: 'form' };
      export { a, b };
    `);
    expect(result.ok).toBe(false);
    expect(result.duplicateTypes).toEqual(['dup']);
    expect(codes(result)).toContain('duplicate-type');
  });

  it.each([
    ['empty platforms', { platforms: [] }],
    ['missing platforms', {}],
    ['unknown platform', { platforms: ['desktop'] }],
    ['levels key outside platforms', { platforms: ['web'], levels: { mobile: 'full' } }],
    ['unknown support level', { platforms: ['web'], levels: { web: 'partial' } }],
    ['levels not an object', { platforms: ['web'], levels: ['full'] }],
    ['unknown support key', { platforms: ['web'], extra: true }],
  ])('reports invalid support: %s', (_name, support) => {
    const result = validateRendererDefinitions([validDefinition({ type: 'bad-support', support })]);
    expect(result.ok).toBe(false);
    expect(result.invalidSupport).toEqual(['bad-support']);
    expect(codes(result)).toContain('invalid-support');
  });

  it('accepts explicit unsupported levels and omitted levels (default full)', () => {
    const result = validateRendererDefinitions([
      validDefinition({
        type: 'explicit-levels',
        support: {
          platforms: ['web', 'mobile'],
          levels: { web: 'full', mobile: 'unsupported' },
        },
      }),
      validDefinition({
        type: 'default-level',
        support: { platforms: ['mobile'] },
      }),
    ]);
    expect(result.ok).toBe(true);
  });

  it.each([
    ['empty string', ''],
    ['whitespace only', '   '],
    ['non-string', 42],
  ])('reports invalid a11yPattern: %s', (_name, a11yPattern) => {
    const result = validateRendererDefinitions([
      validDefinition({ type: 'bad-a11y', a11yPattern }),
    ]);
    expect(result.ok).toBe(false);
    expect(result.invalidA11yPattern).toEqual(['bad-a11y']);
    expect(codes(result)).toContain('invalid-a11yPattern');
  });

  it('fails on uncertain non-literal metadata instead of silently skipping it', () => {
    const result = validateSource(`
      const computedDisplayName = getDisplayName();
      const definition: RendererDefinition = {
        type: 'uncertain',
        displayName: computedDisplayName,
        category: 'form',
        support: buildSupport(),
        a11yPattern: A11Y_PATTERN,
      };
      export { definition };
    `);
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual(
      expect.arrayContaining([
        'uncertain-displayName',
        'uncertain-support',
        'uncertain-a11yPattern',
      ]),
    );
    expect(result.uncertain).toEqual(
      expect.arrayContaining(['uncertain', 'uncertain', 'uncertain']),
    );
  });

  it('fails when zero definitions are discovered', () => {
    const result = validateRendererDefinitions([]);
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('no-definitions');
  });
});

describe('source/registry type-set comparison', () => {
  it('passes identical ordered type sequences', () => {
    expect(compareSourceAndRegistryTypes(['a', 'b', 'c'], ['a', 'b', 'c']).ok).toBe(true);
  });

  it('prints missing-from-registry and extra-in-registry differences', () => {
    const missing = compareSourceAndRegistryTypes(['a', 'b'], ['a']);
    expect(missing.ok).toBe(false);
    expect(missing.missingFromRegistry).toEqual(['b']);
    expect(missing.extraInRegistry).toEqual([]);

    const extra = compareSourceAndRegistryTypes(['a'], ['a', 'c']);
    expect(extra.ok).toBe(false);
    expect(extra.extraInRegistry).toEqual(['c']);
  });

  it('fails on order mismatch even when the sets match', () => {
    const result = compareSourceAndRegistryTypes(['a', 'b'], ['b', 'a']);
    expect(result.ok).toBe(false);
    expect(result.orderMismatch).toBe(true);
  });
});

describe('registry-mode load failure classification', () => {
  it('classifies a missing-dist load failure as missing-dist', () => {
    const failure = classifyRegistryLoadError(
      new Error(
        'Failed to import flux-renderers-form/dist — run `pnpm build` first. (Cannot find module)',
      ),
    );
    expect(failure.code).toBe('missing-dist');
    expect(failure.message).toContain(
      'built registry unavailable (build the registered-package dependency closure first)',
    );
  });

  it('classifies duplicate registration separately from missing dist', () => {
    const failure = classifyRegistryLoadError(
      new Error('Duplicate renderer definition for type "button"'),
    );
    expect(failure.code).toBe('duplicate-type');
    expect(failure.message).toBe(
      'built registry registration failed with a duplicate type: Duplicate renderer definition for type "button"',
    );
  });

  it('classifies other registry load errors as registry-load-failed', () => {
    const failure = classifyRegistryLoadError(new Error('unexpected registry loader error'));
    expect(failure.code).toBe('registry-load-failed');
    expect(failure.message).toContain('built registry failed to load');
  });
});

describe('source-mode CLI with --root fixture', () => {
  afterAll(async () => {
    await Promise.all(
      fixtureDirs.map((directory) => rm(directory, { recursive: true, force: true })),
    );
  });

  async function createFixture(files: Record<string, string>): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'renderer-definition-metadata-'));
    fixtureDirs.push(root);
    for (const [relativePath, content] of Object.entries(files)) {
      const absolutePath = join(root, relativePath);
      await mkdir(dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, content, 'utf8');
    }
    return root;
  }

  async function runCli(args: string[]) {
    try {
      const result = await execFileAsync(process.execPath, [scriptPath, ...args], {
        cwd: rootDir,
        env: process.env,
      });
      return { code: 0, stdout: result.stdout, stderr: result.stderr };
    } catch (error) {
      const failure = error as { code?: number; stdout?: string; stderr?: string };
      return {
        code: failure.code ?? 1,
        stdout: failure.stdout ?? '',
        stderr: failure.stderr ?? '',
      };
    }
  }

  it('passes a valid fixture root without dist', async () => {
    const root = await createFixture({
      'packages/demo/src/definitions.ts': [
        'const definition: RendererDefinition = {',
        "  type: 'demo-widget',",
        "  displayName: 'Demo Widget',",
        "  category: 'form',",
        '};',
        'export { definition };',
      ].join('\n'),
      'packages/demo/src/definitions.test.ts':
        "const testDefinition: RendererDefinition = { type: 'test-only', displayName: 'Test', category: 'form' };\nexport { testDefinition };",
      'packages/demo/src/__fixtures__/fixture.ts':
        "const fixtureDefinition: RendererDefinition = { type: 'fixture-only', displayName: 'Fixture', category: 'form' };\nexport { fixtureDefinition };",
    });
    const result = await runCli(['--root', root]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('total=1');
    expect(result.stdout).toContain('missing displayName (0)');
    expect(result.stdout).toContain('missing category (0)');
  });

  it('fails a fixture root with missing metadata and prints the missing lists', async () => {
    const root = await createFixture({
      'packages/demo/src/definitions.ts': [
        "const a: RendererDefinition = { type: 'missing-fields' };",
        "const b: RendererDefinition = { type: 'has-fields', displayName: 'Has Fields', category: 'form' };",
        'export { a, b };',
      ].join('\n'),
    });
    const result = await runCli(['--root', root]);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain('missing displayName (1): missing-fields');
    expect(result.stdout).toContain('missing category (1): missing-fields');
    expect(result.stderr).toContain('missing-displayName');
  });

  it('rejects --registry together with --root', async () => {
    const root = await createFixture({});
    const result = await runCli(['--registry', '--root', root]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('--root is supported only in source mode');
  });
});
