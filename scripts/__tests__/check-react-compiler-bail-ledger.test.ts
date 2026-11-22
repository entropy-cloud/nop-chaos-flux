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
const scriptPath = resolve(rootDir, 'scripts', 'check-react-compiler-bail-ledger.mjs');

// 0150-1 stagedDirs governance: fixtures live in a throwaway temp tree
// (os.tmpdir), never in real package dirs; the gate is exec'd with
// FLUX_AUDIT_SCAN_ROOT pointing at the temp tree and --baseline pointing at a
// throwaway baseline copy, so tests never touch the committed ledger.
let scanRoot;
let tempBaselinePath;

beforeEach(async () => {
  scanRoot = await mkdtemp(join(tmpdir(), 'flux-bail-ledger-fixtures-'));
  tempBaselinePath = join(scanRoot, 'baseline.json');
});

afterEach(async () => {
  await rm(scanRoot, { recursive: true, force: true });
});

async function stageFixture(relativePath, content) {
  const target = join(scanRoot, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, 'utf8');
}

async function runGate(baselineEntries) {
  await writeFile(
    tempBaselinePath,
    JSON.stringify({ _header: { count: baselineEntries.length }, entries: baselineEntries }),
    'utf8',
  );
  try {
    const { stdout } = await execFileAsync(
      process.execPath,
      [scriptPath, '--baseline', tempBaselinePath],
      {
        cwd: rootDir,
        env: { ...process.env, FLUX_AUDIT_SCAN_ROOT: scanRoot },
      },
    );
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.code ?? 1, stdout: error.stdout ?? '' };
  }
}

function makeComponentSource(directiveLine) {
  const lines = [
    "import { useMemo } from 'react';",
    '',
    'export function ProbeComponent(props: { label: string }) {',
  ];
  while (lines.length < directiveLine - 1) {
    lines.push('  // filler');
  }
  lines.push("  'use no memo';");
  lines.push('  return useMemo(() => props.label, [props.label]);');
  lines.push('}');
  return lines.join('\n');
}

const FIXTURE_PATH = 'packages/flux-renderers-basic/src/dynamic-renderer.tsx';

describe('check-react-compiler-bail-ledger', () => {
  it('fails on an unregistered new bail site', async () => {
    await stageFixture(FIXTURE_PATH, makeComponentSource(4));

    const result = await runGate([]);

    expect(result.code).toBe(1);
    expect(result.stdout).toContain('unregistered-new');
    expect(result.stdout).toContain('packages/flux-renderers-basic/src/dynamic-renderer.tsx:4');
  });

  it('passes when the live set exactly matches the registered entries', async () => {
    await stageFixture(FIXTURE_PATH, makeComponentSource(4));

    const result = await runGate([
      {
        file: FIXTURE_PATH,
        line: 4,
        reason: 'fixture: registered bail',
        registeredBy: 'scripts/__tests__/check-react-compiler-bail-ledger.test.ts',
      },
    ]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('bail ledger clean');
  });

  it('fails on registered line drift (entry missing from the live set)', async () => {
    await stageFixture(FIXTURE_PATH, makeComponentSource(5));

    const result = await runGate([
      {
        file: FIXTURE_PATH,
        line: 4,
        reason: 'fixture: drifted bail',
        registeredBy: 'scripts/__tests__/check-react-compiler-bail-ledger.test.ts',
      },
    ]);

    expect(result.code).toBe(1);
    expect(result.stdout).toContain('registered-missing');
    expect(result.stdout).toContain(`${FIXTURE_PATH}:4`);
  });

  it('does not count directive text inside comments or test files', async () => {
    await stageFixture(
      'packages/flux-renderers-content/src/comment-only.tsx',
      [
        '// header note: the fork used to carry a ' + "'use no memo'" + ' bail.',
        '/* block note: ' + "'use no memo'" + ' also mentioned here */',
        'export function CommentOnly() {',
        "  // 'use no memo'; would be a directive — but it is a comment",
        '  return null;',
        '}',
      ].join('\n'),
    );
    await stageFixture(
      'packages/flux-renderers-content/src/__tests__/directive.test.tsx',
      makeComponentSource(4),
    );

    const result = await runGate([]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('bail ledger clean');
  });
});
