import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(__dirname, '..', 'check-print-diagnostic-locales.mjs');

async function stageFixture(coreSrc: string, zhCN: string, enUS: string) {
  const root = await mkdtemp(path.join(tmpdir(), 'flux-print-diagnostic-gate-'));
  await mkdir(path.join(root, 'core-src'), { recursive: true });
  await mkdir(path.join(root, 'locales'), { recursive: true });
  await writeFile(path.join(root, 'core-src', 'validate.ts'), coreSrc, 'utf8');
  await writeFile(path.join(root, 'locales', 'zh-CN.ts'), zhCN, 'utf8');
  await writeFile(path.join(root, 'locales', 'en-US.ts'), enUS, 'utf8');
  return root;
}

function runGate(root: string) {
  return spawnSync('node', [scriptPath], {
    encoding: 'utf-8',
    env: { ...process.env, CHECK_PRINT_DIAGNOSTIC_DIRS: `${path.join(root, 'core-src')},${path.join(root, 'locales')}` },
  });
}

describe('check-print-diagnostic-locales', () => {
  it('fails when an emitted code is missing from a locale file', async () => {
    const root = await stageFixture(
      `export function validate() { push('error', 'PRINT_FIELD_REQUIRED', 'x'); }\n`,
      `export const zhCN = { print: { diagnostic: { PRINT_FIELD_REQUIRED: 'x' } } };\n`,
      `export const enUS = { flux: { print: { diagnostic: {} } } };\n`,
    );
    try {
      const result = runGate(root);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('PRINT_FIELD_REQUIRED');
      expect(result.stderr).toContain('en-US.ts');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('fails on stale locale keys without an emitted code', async () => {
    const root = await stageFixture(
      `diagnostics.push({ level: 'error', code: 'PRINT_ID_DUPLICATE', message: 'x' });\n`,
      `export const zhCN = { flux: { print: { diagnostic: { PRINT_ID_DUPLICATE: 'x', PRINT_REMOVED_CODE: 'y' } } } };\n`,
      `export const enUS = { flux: { print: { diagnostic: { PRINT_ID_DUPLICATE: 'x' } } } };\n`,
    );
    try {
      const result = runGate(root);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('PRINT_REMOVED_CODE');
      expect(result.stderr).toContain('stale');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('passes when both locales carry every emitted code', async () => {
    const root = await stageFixture(
      `push('warning', 'PRINT_SOURCE_REQUIRED', 'x');\n`,
      `export const zhCN = { flux: { print: { diagnostic: { PRINT_SOURCE_REQUIRED: 'x' } } } };\n`,
      `export const enUS = { flux: { print: { diagnostic: { PRINT_SOURCE_REQUIRED: 'x' } } } };\n`,
    );
    try {
      const result = runGate(root);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('1 PRINT_* diagnostic codes');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('fails when a PRINT_ key lives outside the diagnostic: subtree (PU-10)', async () => {
    const root = await stageFixture(
      `export function validate() { push('error', 'PRINT_FIELD_REQUIRED', 'x'); }\n`,
      `export const zhCN = { flux: { print: { element: { PRINT_FIELD_REQUIRED: 'x' }, diagnostic: {} } } };\n`,
      `export const enUS = { flux: { print: { diagnostic: { PRINT_FIELD_REQUIRED: 'x' } } } };\n`,
    );
    try {
      const result = runGate(root);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('PRINT_FIELD_REQUIRED');
      expect(result.stderr).toContain('zh-CN.ts');
      expect(result.stderr).toContain('missing');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('ignores PRINT_-shaped keys outside the diagnostic: subtree (PU-10 scoping)', async () => {
    const root = await stageFixture(
      `export function validate() { push('error', 'PRINT_FIELD_REQUIRED', 'x'); }\n`,
      `export const zhCN = { flux: { print: { element: { PRINT_DECOY: 'y' }, diagnostic: { PRINT_FIELD_REQUIRED: 'x' } } } };\n`,
      `export const enUS = { flux: { print: { element: { PRINT_DECOY: 'y' }, diagnostic: { PRINT_FIELD_REQUIRED: 'x' } } } };\n`,
    );
    try {
      const result = runGate(root);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('1 PRINT_* diagnostic codes');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('fails instead of silently shrinking the scan when a configured dir is missing', () => {
    const result = spawnSync('node', [scriptPath], {
      encoding: 'utf-8',
      env: { ...process.env, CHECK_PRINT_DIAGNOSTIC_DIRS: 'packages/flux-print-core/src,gone/locales' },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('gone/locales');
  });
});
