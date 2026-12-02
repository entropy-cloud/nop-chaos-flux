import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..', '..');
const scriptPath = resolve(rootDir, 'scripts', 'check-active-doc-code-anchors.mjs');
const fixtureRoot = resolve(here, 'fixtures', 'active-doc-anchor-check');

// Roadmap M6: the three drift-detection classes exec against a throwaway temp
// tree (never the real docs/baselines); drift is injected then restored so each
// case is its own red/green discriminant.
let scanRoot;

beforeEach(async () => {
  scanRoot = await mkdtemp(join(tmpdir(), 'flux-drift-gate-fixtures-'));
  await mkdir(join(scanRoot, 'docs', 'architecture'), { recursive: true });
  await mkdir(join(scanRoot, 'packages', 'sample', 'src'), { recursive: true });
});

afterEach(async () => {
  await rm(scanRoot, { recursive: true, force: true });
});

async function stageFixture(relativePath, content) {
  const target = join(scanRoot, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, 'utf8');
}

async function runGate(config) {
  await stageFixture('drift-config.json', JSON.stringify(config));
  try {
    const { stdout } = await execFileAsync(process.execPath, [scriptPath], {
      cwd: rootDir,
      env: {
        ...process.env,
        NOP_ACTIVE_DOC_ROOT: scanRoot,
        NOP_DRIFT_CONFIG: join(scanRoot, 'drift-config.json'),
        NOP_DRIFT_SRC_ROOTS: join(scanRoot, 'packages', 'sample', 'src'),
      },
    });
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.code ?? 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' };
  }
}

const DOC_CITES = (symbol) => `# Sample\n\nThe mechanism lives in \`${symbol}\` per the runtime.\n`;
const baseConfig = {
  symbolAnchors: [],
  constantSets: [],
  retiredMechanisms: [],
  whitelist: [],
  whitelistBaseline: { count: 0 },
};

describe('check-active-doc-code-anchors', () => {
  it('fails for missing anchors in active docs but ignores analysis and logs', async () => {
    await expect(
      execFileAsync(process.execPath, [scriptPath], {
        cwd: fixtureRoot,
        env: { ...process.env, NOP_ACTIVE_DOC_ROOT: fixtureRoot },
      }),
    ).rejects.toMatchObject({
      stderr: expect.stringContaining(
        'docs/architecture/bad.md:3 -> packages/example/src/missing.ts',
      ),
    });
  });

  it('(a) symbol cited in a doc with zero src hits is red, and green once the symbol exists', async () => {
    await stageFixture(join('docs', 'architecture', 'drift-doc.md'), DOC_CITES('ExprFeatures'));
    const config = {
      ...baseConfig,
      symbolAnchors: [{ name: 'ExprFeatures', pattern: 'ExprFeatures' }],
    };
    const red = await runGate(config);
    expect(red.code).toBe(1);
    expect(red.stderr).toContain('[symbol]');
    expect(red.stderr).toContain('zero hits');

    await stageFixture(
      join('packages', 'sample', 'src', 'lib.ts'),
      'export const ExprFeatures = 8;\n',
    );
    const green = await runGate(config);
    expect(green.code).toBe(0);
    expect(green.stdout).toContain('0 unregistered');
  });

  it('(b) a doc-frozen constant face mismatching the live source set is red, and green once aligned', async () => {
    await stageFixture(
      join('packages', 'sample', 'src', 'constants.ts'),
      "const META_FIELD_KEYS = [\n  'id',\n  'className',\n  'frameWrap',\n] as const;\n",
    );
    await stageFixture(
      join('docs', 'architecture', 'drift-doc.md'),
      "Frozen:\n\n```ts\nexport const META_FIELDS = new Set([\n  'id',\n  'className',\n]);\n```\n",
    );
    const config = {
      ...baseConfig,
      constantSets: [
        {
          name: 'META_FIELDS',
          liveSource: { file: 'packages/sample/src/constants.ts', declaration: 'META_FIELD_KEYS' },
          docFace: { file: 'docs/architecture/drift-doc.md', blockMarker: 'META_FIELDS' },
        },
      ],
    };
    const red = await runGate(config);
    expect(red.code).toBe(1);
    expect(red.stderr).toContain('[constant]');
    expect(red.stderr).toContain('missingInDoc=[frameWrap]');

    await stageFixture(
      join('docs', 'architecture', 'drift-doc.md'),
      "Frozen:\n\n```ts\nexport const META_FIELDS = new Set([\n  'id',\n  'className',\n  'frameWrap',\n]);\n```\n",
    );
    expect((await runGate(config)).code).toBe(0);
  });

  it('(c) a retired mechanism cited as live is red, tombstone files do not count as alive, and a real src hit restores green', async () => {
    await stageFixture(
      join('docs', 'architecture', 'drift-doc.md'),
      DOC_CITES('createFormulaScope'),
    );
    const config = {
      ...baseConfig,
      retiredMechanisms: [
        {
          keyword: 'createFormulaScope',
          deletedSymbol: 'createFormulaScope',
          tombstoneFiles: ['packages/sample/src/tombstone.ts'],
        },
      ],
    };
    const red = await runGate(config);
    expect(red.code).toBe(1);
    expect(red.stderr).toContain('[retired]');

    await stageFixture(
      join('packages', 'sample', 'src', 'tombstone.ts'),
      '// createFormulaScope removed as dead code\n',
    );
    expect((await runGate(config)).code).toBe(1);

    await stageFixture(
      join('packages', 'sample', 'src', 'lib.ts'),
      'export function createFormulaScope() {}\n',
    );
    expect((await runGate(config)).code).toBe(0);
  });

  it('whitelist absorbs a registered hit, a stale entry fails, and the baseline count must match', async () => {
    await stageFixture(join('docs', 'architecture', 'drift-doc.md'), DOC_CITES('ExprFeatures'));
    const config = (whitelist, count) => ({
      ...baseConfig,
      symbolAnchors: [{ name: 'ExprFeatures', pattern: 'ExprFeatures' }],
      whitelist,
      whitelistBaseline: { count },
    });
    const absorbed = await runGate(
      config(
        [
          {
            file: 'docs/architecture/drift-doc.md',
            kind: 'symbol',
            key: 'ExprFeatures',
            line: 3,
            state: 'adjudicated-residual',
            reason: 'registered',
          },
        ],
        1,
      ),
    );
    expect(absorbed.code).toBe(0);
    expect(absorbed.stdout).toContain('absorbed drift hit');

    const stale = await runGate(
      config(
        [
          {
            file: 'docs/architecture/other.md',
            kind: 'symbol',
            key: 'Nope',
            line: 1,
            state: 'adjudicated-residual',
            reason: 'gone',
          },
        ],
        1,
      ),
    );
    expect(stale.code).toBe(1);
    expect(stale.stderr).toContain('stale whitelist entry');

    const countMismatch = await runGate(
      config(
        [
          {
            file: 'docs/architecture/drift-doc.md',
            kind: 'symbol',
            key: 'ExprFeatures',
            line: 3,
            state: 'fix-in-this-plan',
            reason: 'registered',
          },
        ],
        2,
      ),
    );
    expect(countMismatch.code).toBe(1);
    expect(countMismatch.stderr).toContain(
      'whitelistBaseline.count (2) must equal whitelist length (1)',
    );
  });
});
