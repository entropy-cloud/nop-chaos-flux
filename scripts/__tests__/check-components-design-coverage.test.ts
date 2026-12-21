import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { collectSourceRendererDefinitions } from '../check-renderer-definition-metadata.mjs';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..', '..');
const scriptPath = resolve(rootDir, 'scripts', 'check-components-design-coverage.mjs');
const defaultBaselineRel = 'scripts/baselines/components-design-coverage-baseline.json';

interface GateResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface BaselineEntry {
  type: string;
  reason: string;
}

interface BaselineDocument {
  schemaVersion: number;
  _header: { description: string; date: string; scope: string };
  entries: BaselineEntry[];
}

const fixtureDirs: string[] = [];

function emptyBaseline(entries: BaselineEntry[] = []): BaselineDocument {
  return {
    schemaVersion: 1,
    _header: {
      description: 'Fixture registered-red baseline.',
      date: '2026-12-21',
      scope: 'Fixture renderer types.',
    },
    entries,
  };
}

async function writeBaseline(
  root: string,
  baseline: unknown,
  rel = defaultBaselineRel,
): Promise<string> {
  const abs = join(root, rel);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(
    abs,
    typeof baseline === 'string' ? baseline : JSON.stringify(baseline, null, 2),
    'utf8',
  );
  return abs;
}

async function createFixture(options: {
  types: string[];
  documented: string[];
  baseline?: unknown;
}): Promise<{ root: string; baselinePath: string }> {
  const root = await mkdtemp(join(tmpdir(), 'components-design-coverage-'));
  fixtureDirs.push(root);
  const registrations = options.types
    .map(
      (type) =>
        `  bindComponent({ type: '${type}', displayName: '${type}', category: 'form' }, Component),`,
    )
    .join('\n');
  const sourcePath = join(root, 'packages', 'fixture-pkg', 'src', 'index.ts');
  await mkdir(dirname(sourcePath), { recursive: true });
  await writeFile(
    sourcePath,
    `export const fixtureDefinitions = [\n${registrations}\n];\n`,
    'utf8',
  );
  for (const type of options.documented) {
    const docPath = join(root, 'docs', 'components', type, 'design.md');
    await mkdir(dirname(docPath), { recursive: true });
    await writeFile(docPath, `# ${type}\n`, 'utf8');
  }
  const baselinePath = await writeBaseline(
    root,
    options.baseline === undefined ? emptyBaseline() : options.baseline,
  );
  return { root, baselinePath };
}

async function runCli(args: string[]): Promise<GateResult> {
  try {
    const result = await execFileAsync(process.execPath, [scriptPath, ...args], {
      cwd: rootDir,
      env: process.env,
    });
    return { code: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failure.code ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

function count(stdout: string, label: string): number {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = stdout.match(new RegExp(`^\\s*${escaped}: (\\d+)$`, 'm'));
  return match ? Number(match[1]) : Number.NaN;
}

function combined(result: GateResult): string {
  return `${result.stdout}\n${result.stderr}`;
}

afterAll(async () => {
  await Promise.all(fixtureDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('components design coverage gate', () => {
  it('passes when every discovered type has docs/components/<type>/design.md', async () => {
    const { root } = await createFixture({
      types: ['alpha', 'beta'],
      documented: ['alpha', 'beta'],
    });

    const result = await runCli(['--root', root]);

    expect(result.code).toBe(0);
    expect(count(result.stdout, 'total types')).toBe(2);
    expect(count(result.stdout, 'missing')).toBe(0);
    expect(count(result.stdout, 'registered')).toBe(0);
    expect(count(result.stdout, 'unregistered')).toBe(0);
    expect(result.stdout).toContain('passed');
  });

  it('fails an unregistered missing type and prints its type and expected path', async () => {
    const { root } = await createFixture({
      types: ['alpha', 'beta'],
      documented: ['alpha'],
    });

    const result = await runCli(['--root', root]);

    expect(result.code).toBe(1);
    expect(count(result.stdout, 'total types')).toBe(2);
    expect(count(result.stdout, 'missing')).toBe(1);
    expect(count(result.stdout, 'registered')).toBe(0);
    expect(count(result.stdout, 'unregistered')).toBe(1);
    expect(combined(result)).toContain('unregistered missing: beta');
    expect(combined(result)).toContain('docs/components/beta/design.md');
  });

  it('passes a registered missing type and reports the registered count', async () => {
    const { root } = await createFixture({
      types: ['alpha', 'beta'],
      documented: ['alpha'],
      baseline: emptyBaseline([{ type: 'beta', reason: 'Pre-existing coverage debt.' }]),
    });

    const result = await runCli(['--root', root]);

    expect(result.code).toBe(0);
    expect(count(result.stdout, 'missing')).toBe(1);
    expect(count(result.stdout, 'registered')).toBe(1);
    expect(count(result.stdout, 'unregistered')).toBe(0);
  });

  it('honors an explicit --baseline path', async () => {
    const { root } = await createFixture({
      types: ['alpha', 'beta'],
      documented: ['alpha'],
    });
    const customBaseline = await writeBaseline(
      root,
      emptyBaseline([{ type: 'beta', reason: 'Pre-existing coverage debt.' }]),
      'custom/baseline.json',
    );

    const result = await runCli(['--root', root, '--baseline', customBaseline]);

    expect(result.code).toBe(0);
    expect(count(result.stdout, 'registered')).toBe(1);
  });

  it('reports resolved baseline entries as info without failing', async () => {
    const { root } = await createFixture({
      types: ['alpha'],
      documented: ['alpha'],
      baseline: emptyBaseline([{ type: 'beta', reason: 'Pre-existing coverage debt.' }]),
    });

    const result = await runCli(['--root', root]);

    expect(result.code).toBe(0);
    expect(count(result.stdout, 'missing')).toBe(0);
    expect(count(result.stdout, 'resolved baseline entries (info)')).toBe(1);
    expect(result.stdout).toContain('resolved baseline entry (shrink): beta');
    expect(result.stdout).not.toContain('unregistered missing');
  });

  it('fails duplicate baseline entries', async () => {
    const { root } = await createFixture({
      types: ['alpha'],
      documented: ['alpha'],
      baseline: emptyBaseline([
        { type: 'alpha', reason: 'one' },
        { type: 'alpha', reason: 'two' },
      ]),
    });

    const result = await runCli(['--root', root]);

    expect(result.code).toBe(1);
    expect(combined(result)).toContain('duplicate');
    expect(combined(result)).toContain('alpha');
  });

  it('fails unsorted, invalid, and malformed baselines', async () => {
    const cases: Array<{ name: string; baseline: unknown; expected: string }> = [
      {
        name: 'unsorted entries',
        baseline: emptyBaseline([
          { type: 'beta', reason: 'b' },
          { type: 'alpha', reason: 'a' },
        ]),
        expected: 'sorted',
      },
      {
        name: 'unsupported schemaVersion',
        baseline: { ...emptyBaseline(), schemaVersion: 2 },
        expected: 'schemaVersion',
      },
      {
        name: 'entries not an array',
        baseline: { ...emptyBaseline(), entries: {} },
        expected: 'entries',
      },
      {
        name: 'missing reason',
        baseline: { ...emptyBaseline(), entries: [{ type: 'alpha' }] },
        expected: 'reason',
      },
      {
        name: 'missing header field',
        baseline: {
          ...emptyBaseline(),
          _header: { description: 'x', date: '2026-12-21' },
        },
        expected: 'scope',
      },
      {
        name: 'malformed JSON',
        baseline: '{"schemaVersion": 1, ',
        expected: 'JSON',
      },
    ];

    for (const testCase of cases) {
      const { root } = await createFixture({
        types: ['alpha', 'beta'],
        documented: [],
        baseline: testCase.baseline,
      });
      const result = await runCli(['--root', root]);
      expect(result.code, testCase.name).toBe(1);
      expect(combined(result), testCase.name).toContain(testCase.expected);
    }
  });

  it('--write-baseline registers current missing types sorted and deduped', async () => {
    const { root, baselinePath } = await createFixture({
      types: ['beta', 'alpha', 'gamma'],
      documented: ['gamma'],
    });

    const write = await runCli(['--root', root, '--baseline', baselinePath, '--write-baseline']);

    expect(write.code).toBe(0);
    const written = JSON.parse(await readFile(baselinePath, 'utf8')) as BaselineDocument;
    expect(written.schemaVersion).toBe(1);
    expect(written.entries.map((entry) => entry.type)).toEqual(['alpha', 'beta']);
    expect(written.entries.every((entry) => entry.reason.length > 0)).toBe(true);

    const gate = await runCli(['--root', root, '--baseline', baselinePath]);
    expect(gate.code).toBe(0);
    expect(count(gate.stdout, 'missing')).toBe(2);
    expect(count(gate.stdout, 'registered')).toBe(2);
    expect(count(gate.stdout, 'unregistered')).toBe(0);
  });

  it('real repository: 169 discovered types, 31 registered missing, 0 unregistered', async () => {
    const result = await runCli([]);

    expect(result.code).toBe(0);
    expect(count(result.stdout, 'total types')).toBe(169);
    expect(count(result.stdout, 'missing')).toBe(31);
    expect(count(result.stdout, 'registered')).toBe(31);
    expect(count(result.stdout, 'unregistered')).toBe(0);
    expect(count(result.stdout, 'resolved baseline entries (info)')).toBe(0);

    const baseline = JSON.parse(
      await readFile(resolve(rootDir, defaultBaselineRel), 'utf8'),
    ) as BaselineDocument;
    expect(baseline.entries).toHaveLength(31);

    const discovered = collectSourceRendererDefinitions(rootDir);
    const types = [...new Set(discovered.definitions.map((definition) => definition.type))].sort();
    expect(types).toHaveLength(169);
    const actualMissing = types.filter(
      (type) => !existsSync(resolve(rootDir, 'docs', 'components', type, 'design.md')),
    );
    expect(baseline.entries.map((entry) => entry.type)).toEqual(actualMissing);
  });
});
