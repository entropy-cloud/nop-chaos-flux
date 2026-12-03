import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

const root = process.cwd();
const cli = 'packages/flux-test-server/dist/cli.js';
const stage = 'scripts/stage-flux-share-evidence.mjs';
const marker = 'private-staging-fixture-不外发';
const requireServer = createRequire(path.join(root, 'packages/flux-test-server/package.json'));
const { unzipSync } = requireServer('fflate') as { unzipSync(bytes: Uint8Array): Record<string, Uint8Array> };
const launcherFixture = path.join(root, 'scripts/__tests__/fixtures/flux-share-launcher.mjs');
const launcherUrl = pathToFileURL(launcherFixture).href;
let scratch: string;

function run(file: string, args: string[], cwd = root) {
  const env = { ...process.env, ...(cwd === root ? {} : { NODE_OPTIONS: `--import=${launcherUrl}` }) };
  delete env.VITEST;
  return new Promise<{ code: number | string | null; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, [...(file === cli ? ['--import', launcherUrl] : []), file, ...args], { cwd, env, timeout: 90_000 }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code ?? error.signal ?? null : 0, stdout, stderr });
    });
  });
}

beforeAll(() => {
  mkdirSync(path.join(root, '_tmp'), { recursive: true });
  scratch = mkdtempSync(path.join(root, '_tmp', 'share-staging-'));
  if (!existsSync(cli)) throw new Error('Build the public CLI with turbo run build --filter=@nop-chaos/flux-test-server before this test');
});

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
}, 110_000);

const scenarios = [
  ['clean', 'no-failures', 0],
  ['evidence', 'shared', 1],
  ['raw', 'no-compliant-evidence', 1],
] as const;

function fixtureSpec(scenario: typeof scenarios[number][0], name: string = scenario) {
  const spec = path.join(scratch, `${name}.flux-spec.ts`);
  const projection = path.join(root, 'packages/nop-debugger/src/share-evidence.ts').replaceAll('\\', '/');
  writeFileSync(spec, `import { projectShareEvidence } from ${JSON.stringify(projection)};
    export default function () {
      const marker = ${JSON.stringify(marker)};
      const events = [{ id: 511, kind: 'error', level: 'error', summary: marker, exportedData: JSON.stringify({ secret: marker }) }];
      if (${scenario === 'clean'}) return;
      window.__NOP_DEBUGGER_API__ = {
        exportShareEvidence: () => ${scenario === 'evidence'} ? projectShareEvidence(events) : { version: 1, events },
        replaySession() { throw new Error('unexpected replay'); },
        collectDiagnosticBundle() { throw new Error('unexpected collection'); },
      };
      console.error(marker);
      throw new Error(marker);
    }`);
  return spec;
}

it.each(scenarios)('runs the public CLI and stages %s through real child processes', async (scenario, status, code) => {
  const spec = fixtureSpec(scenario);
  const local = path.join(scratch, `local-${scenario}`);
  const input = path.join(scratch, `input-${scenario}`);
  const output = path.join(scratch, `staged-${scenario}`);
  const runner = await run(cli, ['--spec', spec, '--no-driver', '--no-screenshot', '--runs-dir', local, '--share-out', input]);
  expect(runner).toEqual({ code, stdout: `${status} passed=${code === 0 ? 1 : 0} failed=${code} exit=${code}\n`, stderr: '' });
  expect(readdirSync(input)).toEqual(['run.json']);
  const runnerJson = readFileSync(path.join(input, 'run.json'), 'utf8');
  expect(runnerJson.includes(marker)).toBe(false);
  const staged = await run(stage, ['--input', input, '--out', output]);
  expect(staged).toEqual({ code: 0, stdout: `${status}\n`, stderr: '' });
  expect(runner.code || staged.code).toBe(code);
  if (status !== 'shared') {
    expect(readdirSync(output)).toEqual([]);
    expect(JSON.parse(runnerJson).packages).toEqual([]);
    return;
  }
  const localResults = readFileSync(path.join(local, readdirSync(local)[0]!, 'results.json'), 'utf8');
  expect(localResults).toContain(marker);
  expect(readdirSync(output).sort()).toEqual(['flux-share.zip', 'index.html', 'run.json']);
  expect(JSON.parse(runnerJson)).toMatchObject({ status, exitCode: 1, packages: [{ events: [{ kind: 'error', code: 'runtime-error' }] }] });
  const entries = unzipSync(readFileSync(path.join(output, 'flux-share.zip')));
  expect(Object.keys(entries).sort()).toEqual(['index.html', 'run.json']);
  for (const [file, bytes] of Object.entries(entries)) {
    expect(Buffer.from(bytes)).toEqual(readFileSync(path.join(output, file)));
    expect(Buffer.from(bytes).toString('utf8')).not.toContain(marker);
  }
  expect(Buffer.from(entries['index.html']!).toString('utf8')).toContain('runtime-error');
  expect(readFileSync(path.join(output, 'run.json'), 'utf8')).toBe(runnerJson);
}, 110_000);

it('rejects raw input and missing status without a fallback artifact', async () => {
  const input = path.join(scratch, 'invalid-input');
  const output = path.join(scratch, 'invalid-output');
  mkdirSync(input);
  for (const contents of [undefined, JSON.stringify({ version: 1, schema: marker })]) {
    if (contents) writeFileSync(path.join(input, 'run.json'), contents);
    const result = await run(stage, ['--input', input, '--out', output]);
    expect(result).toEqual({ code: 2, stdout: '', stderr: 'no-compliant-evidence code=share-staging\n' });
    expect(existsSync(output)).toBe(false);
  }
});

it('the CI wrapper stages before preserving the actual nonzero runner exit', async () => {
  const spec = fixtureSpec('evidence', 'ci-evidence');
  const cwd = path.join(scratch, 'ci');
  mkdirSync(cwd);
  const wrapper = path.join(root, 'scripts/verify-flux-share-ci.mjs');
  const result = await run(wrapper, ['--spec', spec, '--no-driver', '--no-screenshot'], cwd);
  expect(result).toEqual({ code: 1, stdout: 'shared passed=0 failed=1 exit=1\nshared\n', stderr: '' });
  expect(readdirSync(path.join(cwd, '_tmp/flux-share-staging')).sort()).toEqual(['flux-share.zip', 'index.html', 'run.json']);
}, 110_000);
