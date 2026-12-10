import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const compare = 'flux-guide/scripts/compare-delivery.mjs';
const gate = 'scripts/check-flux-delivery-release.mjs';
const sha = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => JSON.stringify(value);
const tree = (name: string, text: string) => sha(json([[name, sha(text)]]));

const compiler = `export function createSchemaCompiler() {
  return {
    async prepare(schema, { resolveImportUrl }) {
      for (const { from } of schema['xui:imports'] ?? []) resolveImportUrl('', from);
      return { schema, preparedImports: new Map() };
    },
    validate(schema) {
      if (schema.crash) throw Error('engine crash');
      if (schema.truncated) return [{ code: 'diagnostic-limit-reached', path: '', severity: 'warning' }];
      const badLocation = schema.bad ? '/bad' : schema.moved ? '/moved' : null;
      if (badLocation) return [{code: 'example-rule', path: badLocation, severity: 'error', source: 'renderer'}];
      if (schema['xui:actions'] && this.checkActions) {
        return [{ code: 'invalid-action-shape', path: '/xui:actions/run', severity: 'error' }];
      }
      return [];
    },
    checkActions: CHECK_ACTIONS,
    compile(schema) {
      const node = { kind: 'render', type: schema.type, schema, regions: {}, templateNodeId: Math.random() };
      return { node, snapshotId: Math.random() };
    },
  };
}`;

type Role = 'baseline' | 'candidate';
let work: string;

function file(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return sha(content);
}

function side(
  role: Role,
  schema: Record<string, unknown> = { type: 'page' },
  artifact = false,
  importRows: unknown[] = [],
  defaultValue = 'x',
  pluginOptions: {
    source?: string;
    exports?: string;
    hooks?: string[];
    path?: string;
  } | null = null,
) {
  const dir = join(work, role);
  const revision = (role === 'baseline' ? '1' : '2').repeat(40);
  const engine = compiler.replace('CHECK_ACTIONS', json(role === 'candidate'));
  const core =
    'export const createRendererRegistry = () => { const defs = new Map(); return { register: d => defs.set(d.type,d), get: k => defs.get(k), list: () => [...defs.values()] }; };';
  const formula =
    'export const createFormulaCompiler = () => ({}); export const createExpressionCompiler = () => ({});';
  const plugins: unknown[] = [];
  if (pluginOptions) {
    const pluginPath = join(dir, 'plugins', 'tag-plugin.mjs');
    file(
      pluginPath,
      pluginOptions.source ??
        `export default () => ({ name: 'tag-plugin', beforeCompile: (schema) => ({ ...schema, tagged: true }) });`,
    );
    plugins.push({
      id: 'tag-plugin',
      // Relative to the locked root so both sides resolve their own copy (contract-only compares
      // the candidate contract against the baseline root).
      path: pluginOptions.path ?? 'plugins/tag-plugin.mjs',
      exports: pluginOptions.exports ?? 'default',
      hooks: pluginOptions.hooks ?? ['beforeCompile'],
    });
  }
  const inputs = {
    assets: file(join(dir, 'assets.json'), json([{ id: 'example.page.json', schema }])),
    registration: file(
      join(dir, 'registration.json'),
      json({
        defaults: false,
        renderers: [
          { type: 'page', defaultSchema: { marker: defaultValue } },
          {
            type: 'kanban',
            slots: { boardOwnership: { kind: 'prop' }, boardStatePath: { kind: 'prop' } },
          },
        ],
        plugins,
      }),
    ),
    imports: file(join(dir, 'imports.json'), json(importRows)),
  };
  file(join(dir, 'source/packages/flux-compiler/dist/index.js'), engine);
  file(join(dir, 'source/packages/flux-core/dist/index.js'), core);
  file(join(dir, 'source/packages/flux-formula/dist/index.js'), formula);
  const build = {
    dependencies: file(join(dir, 'source/pnpm-lock.yaml'), `lockfileVersion: '9.0'\n# ${revision}`),
    compiler: tree('index.js', engine),
    core: tree('index.js', core),
    formula: tree('index.js', formula),
  };
  const artifacts = artifact
    ? {
        facade: file(join(dir, 'host/facade.tgz'), `@nop-chaos/flux version 0.1.0 ${revision}`),
        ui: file(join(dir, 'host/ui.tgz'), `@nop-chaos/ui version 0.1.0 ${revision}`),
        hostLock: file(join(dir, 'host/pnpm-lock.yaml'), 'offline host lock'),
        hostState: sha('unused'),
      }
    : null;
  const mode = artifact ? 'artifact' : 'source-only';
  const provenance = { version: 1, role, mode, revision, build, artifacts };
  const receipt = file(join(dir, 'build-receipt.json'), json(provenance));
  file(join(dir, 'lock.json'), json({ ...provenance, inputs, receipt }));
  return dir;
}

function run(script = compare, options: { reverse?: boolean; untrusted?: boolean } = {}) {
  const paths = ['baseline', 'candidate'].map((role) => join(work, role, 'lock.json'));
  if (options.reverse) paths.reverse();
  const report = join(work, 'report.json');
  return spawnSync(
    process.execPath,
    [
      script,
      '--baseline',
      paths[0]!,
      '--candidate',
      paths[1]!,
      script === compare ? '--out' : '--report',
      report,
    ],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        FLUX_BASELINE_LOCK_SHA256: options.untrusted ? '' : sha(readFileSync(paths[0]!)),
        FLUX_CANDIDATE_LOCK_SHA256: sha(readFileSync(paths[1]!)),
      },
    },
  );
}

function expectExit(result: ReturnType<typeof run>, code: number, message?: RegExp) {
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(code);
  if (message) expect(`${result.stdout}\n${result.stderr}`).toMatch(message);
}

function report() {
  return JSON.parse(readFileSync(join(work, 'report.json'), 'utf8'));
}

beforeEach(() => {
  mkdirSync(join(root, '_tmp'), { recursive: true });
  work = mkdtempSync(join(root, '_tmp/upgrade-process-'));
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

describe('locked Flux comparison (real CLI processes)', () => {
  it('uses each pinned compiler, preserves xui:actions, and reports a new blocker', () => {
    const schema = { type: 'page', 'xui:actions': { run: 'not-an-action' } };
    side('baseline', schema);
    side('candidate', schema);
    expectExit(run(), 1);
    expect(report()).toMatchObject({
      scope: 'source-only',
      outcome: 'blocked',
      findings: expect.arrayContaining([
        expect.objectContaining({
          code: 'invalid-action-shape',
          asset: 'example.page.json',
          classification: 'blocker',
        }),
      ]),
    });
  });

  it('identifies source-only output, and a release cannot use it', () => {
    side('baseline');
    side('candidate');
    expectExit(run(), 0);
    expect(report()).toMatchObject({ scope: 'source-only', outcome: 'clear' });
    expectExit(run(gate), 2, /source-only/);
  });

  it('fails closed without independent trust or with exchanged roles', () => {
    side('baseline');
    side('candidate');
    expectExit(run(compare, { untrusted: true }), 2, /trust/i);
    expectExit(run(compare, { reverse: true }), 2, /role/i);
  });

  it('fails closed on a substituted tarball with the same version', () => {
    const baseline = side('baseline', { type: 'page' }, true);
    const candidate = side('candidate', { type: 'page' }, true);
    writeFileSync(
      join(baseline, 'host/facade.tgz'),
      readFileSync(join(candidate, 'host/facade.tgz')),
    );
    expectExit(run(), 2, /facade.*digest/i);
  });

  it('fails closed on compiler substitution and on inconsistent revision receipts', () => {
    const baseline = side('baseline');
    const candidate = side('candidate');
    const entry = 'source/packages/flux-compiler/dist/index.js';
    writeFileSync(join(candidate, entry), readFileSync(join(baseline, entry)));
    expectExit(run(), 2, /compiler.*digest/i);
    side('candidate');
    const lockPath = join(candidate, 'lock.json');
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    lock.revision = '3'.repeat(40);
    file(lockPath, json(lock));
    expectExit(run(), 2, /receipt.*revision/i);
  });

  it.each([
    [{ type: 'page', crash: true }, /engine crash/],
    [{ type: 'page', truncated: true }, /diagnostic.*limit|truncat/i],
    [{ type: 'page', 'xui:imports': [{ as: 'tool', from: './unlocked.js' }] }, /unlocked import/i],
  ] as const)(
    'does not make a compatibility claim on incomplete analysis: %j',
    (schema, message) => {
      side('baseline', schema);
      side('candidate', schema);
      expectExit(run(), 2, message);
      expect(report()).toMatchObject({ outcome: 'incomplete' });
    },
  );

  it('records the exact readonly import copy without executing it', () => {
    const schema = { type: 'page', 'xui:imports': [{ as: 'tool', from: './tool.js' }] };
    const content = 'throw Error("import content was executed");';
    const rows = [
      {
        asset: 'example.page.json',
        from: './tool.js',
        options: null,
        resolved: 'local:/tool.js',
        content,
        staticMeta: null,
      },
    ];
    side('baseline', schema, false, rows);
    side('candidate', schema, false, rows);
    expectExit(run(), 0);
    expect(report().coverage.at(-1).assets[0].imports).toEqual([
      expect.objectContaining({ from: './tool.js', sha256: sha(content) }),
    ]);
  });

  it('detects missing input integrity and refuses a lock-requested command', () => {
    side('baseline');
    const candidate = side('candidate');
    const path = join(candidate, 'lock.json');
    const original = JSON.parse(readFileSync(path, 'utf8'));
    file(path, json({ ...original, inputs: { ...original.inputs, imports: '' } }));
    expectExit(run(), 2, /imports digest/);
    file(path, json({ ...original, command: 'node -e "process.exit(0)"' }));
    expectExit(run(), 2, /Invalid candidate lock fields/);
  });

  it('keeps the legacy exported-page CLI stripping xui:* before validation', () => {
    const legacy = 'flux-guide/scripts/validate-pages.mjs';
    file(join(work, legacy), readFileSync(join(root, legacy), 'utf8'));
    file(
      join(work, 'flux-guide/scripts/shared.mjs'),
      `export const buildFullRegistry = async () => ({ get: () => ({}), list: () => ['page'] });`,
    );
    file(
      join(work, 'packages/flux-compiler/dist/index.js'),
      `
      ${compiler.replace('CHECK_ACTIONS', 'true')}
      export const validateSchema = ({ schema }) => createSchemaCompiler().validate(schema);
    `,
    );
    file(
      join(work, 'legacy-resolve.mjs'),
      `
      import { registerHooks } from 'node:module';
      import { isAbsolute } from 'node:path';
      import { pathToFileURL } from 'node:url';
      registerHooks({ resolve(specifier, context, next) {
        return next(isAbsolute(specifier) ? pathToFileURL(specifier).href : specifier, context);
      } });
    `,
    );
    file(
      join(work, 'legacy.page.json'),
      json({ type: 'page', 'xui:actions': { run: 'not-an-action' }, 'xui:imports': [] }),
    );
    const result = spawnSync(
      process.execPath,
      [
        '--import',
        './legacy-resolve.mjs',
        legacy,
        'legacy.page.json',
        '--report',
        'legacy-report.json',
      ],
      { cwd: work, encoding: 'utf8' },
    );
    expectExit(result, 0);
    expect(JSON.parse(readFileSync(join(work, 'legacy-report.json'), 'utf8')).totals).toMatchObject(
      { validated: 1, errors: 0, strippedXui: 2 },
    );
  });

  it('previews Kanban rename deterministically, is idle after applying the preview, and refuses conflicts', () => {
    const schema = { type: 'kanban', kanbanOwnership: 'scope', kanbanStatePath: 'kanban.state' };
    const before = side('baseline', schema);
    const after = side('candidate', schema);
    const untouched = readFileSync(join(after, 'assets.json'), 'utf8');
    expectExit(run(), 0);
    const first = report().migration;
    expect(first[0].operations).toEqual([
      { op: 'move', from: '/kanbanOwnership', path: '/boardOwnership' },
      { op: 'move', from: '/kanbanStatePath', path: '/boardStatePath' },
    ]);
    expectExit(run(), 0);
    expect(report().migration).toEqual(first);
    expect(readFileSync(join(after, 'assets.json'), 'utf8')).toBe(untouched);
    const applied = Object.fromEntries(
      Object.entries(schema).map(([k, v]) => [
        (
          { kanbanOwnership: 'boardOwnership', kanbanStatePath: 'boardStatePath' } as Record<
            string,
            string
          >
        )[k] ?? k,
        v,
      ]),
    );
    side('baseline', applied);
    side('candidate', applied);
    expectExit(run(), 0);
    expect(report().migration).toEqual([]);
    expect(sha(json(Object.fromEntries(Object.entries(applied).sort())))).toBe(first[0].output);
    side('candidate', { ...schema, boardOwnership: 'local' });
    expectExit(run(), 1);
    expect(report().migration[0]).toMatchObject({
      operations: [],
      refused: [expect.objectContaining({ source: '/kanbanOwnership' })],
    });
    expect(relative(root, before)).toMatch(/^_tmp/);
  });

  it('distinguishes authored step ordering and renderer defaults but ignores compiled IDs', () => {
    const steps = [{ action: 'first' }, { action: 'second' }];
    const schema = { type: 'page', onClick: { steps } };
    side('baseline', schema);
    side('candidate', schema);
    expectExit(run(), 0);
    expect(report().findings).toEqual([]);
    side(
      'candidate',
      { ...schema, onClick: { steps: [...steps].reverse() } },
      false,
      [],
      'new default',
    );
    expectExit(run(), 1);
    const findings = report().findings;
    expect(findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          comparison: 'contract-only',
          code: 'compiled-page-surface',
          classification: 'behavior',
        }),
        expect.objectContaining({
          comparison: 'candidate',
          code: 'authored-schema',
          classification: 'behavior',
          baseline: expect.objectContaining({ onClick: { steps } }),
          candidate: expect.objectContaining({ onClick: { steps: [...steps].reverse() } }),
        }),
      ]),
    );
  });

  it('does not swallow a moved diagnostic as an existing issue', () => {
    side('baseline', { type: 'page', bad: 1 });
    side('candidate', { type: 'page', moved: 1 });
    expectExit(run(), 1);
    expect(
      report().findings.filter(
        (finding: { comparison: string }) => finding.comparison === 'candidate',
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          classification: 'blocker',
          code: 'example-rule',
          pointer: '/moved',
        }),
        expect.objectContaining({
          classification: 'unknown',
          code: 'baseline-diagnostic-unmatched',
          pointer: '/bad',
        }),
      ]),
    );
  });

  it('loads a locked executable compiler plugin and applies its beforeCompile hook', () => {
    side('baseline', { type: 'page' }, false, [], 'x', {
      source: `export default () => ({
        name: 'tag-plugin',
        beforeCompile: (schema) => ({ ...schema, 'xui:tagged': 'baseline' }),
      });`,
    });
    side('candidate', { type: 'page' }, false, [], 'x', {
      source: `export default () => ({
        name: 'tag-plugin',
        beforeCompile: (schema) => ({ ...schema, 'xui:tagged': 'candidate' }),
      });`,
    });
    // Both sides' plugins execute; the differing tag they inject is surfaced as a contract difference.
    expectExit(run(), 1);
    expect(report()).toMatchObject({ scope: 'source-only', outcome: 'blocked' });
  });

  it('applies a locked afterCompile hook so its node rewrite is observable', () => {
    const withStatic = (value) => `export default () => ({
      name: 'tag-plugin',
      afterCompile: (compiled) => ({
        ...compiled,
        node: { ...compiled.node, propsProgram: { isStatic: true, value: { tag: '${value}' } } },
      }),
    });`;
    side('baseline', { type: 'page' }, false, [], 'x', {
      source: withStatic('plain'),
      hooks: ['afterCompile'],
    });
    side('candidate', { type: 'page' }, false, [], 'x', {
      source: withStatic('after'),
      hooks: ['afterCompile'],
    });
    expectExit(run(), 1);
    expect(report()).toMatchObject({
      scope: 'source-only',
      outcome: 'blocked',
      findings: expect.arrayContaining([
        expect.objectContaining({ code: 'compiled-page-surface' }),
      ]),
    });
  });

  it('rejects duplicate compiler plugin ids across lock entries', () => {
    side('baseline', { type: 'page' }, false, [], 'x');
    const dir = side('candidate', { type: 'page' }, false, [], 'x');
    const lockPath = join(dir, 'lock.json');
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    const registrationPath = join(dir, 'registration.json');
    const registration = JSON.parse(readFileSync(registrationPath, 'utf8'));
    file(
      join(dir, 'plugins', 'tag-plugin.mjs'),
      `export default () => ({ name: 'tag-plugin', beforeCompile: (s) => s });`,
    );
    const entry = { id: 'tag-plugin', path: 'plugins/tag-plugin.mjs', hooks: ['beforeCompile'] };
    const registrationDigest = file(
      registrationPath,
      json({ ...registration, plugins: [entry, entry] }),
    );
    file(lockPath, json({ ...lock, inputs: { ...lock.inputs, registration: registrationDigest } }));
    expectExit(run(), 2, /Duplicate compiler plugin id/i);
  });

  it('fails closed when a locked plugin cannot be loaded or violates its declared identity', () => {
    side('baseline', { type: 'page' }, false, [], 'x', { source: 'export default 42;' });
    side('candidate', { type: 'page' }, false, [], 'x');
    expectExit(run(), 2, /plugin/i);
  });

  it('fails closed when a locked plugin escapes the locked input root', () => {
    side('candidate', { type: 'page' }, false, [], 'x', { path: '../escape.mjs' });
    side('baseline', { type: 'page' });
    expectExit(run(), 2, /Invalid compiler plugin lock entry/i);
  });

  it('fails closed when a declared plugin hook is missing or unknown', () => {
    side('baseline', { type: 'page' }, false, [], 'x', {
      source: `export default () => ({ name: 'tag-plugin' });`,
    });
    side('candidate', { type: 'page' });
    expectExit(run(), 2, /missing compiler plugin hook/i);
    side('baseline', { type: 'page' }, false, [], 'x', { hooks: ['notAHook'] });
    expectExit(run(), 2, /Invalid compiler plugin lock entry/i);
  });
});
