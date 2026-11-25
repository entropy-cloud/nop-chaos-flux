import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { collectCounts, countCategory, evaluateGate } from '../check-e2e-dom-assertion-gate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GATE = path.join(__dirname, '..', 'check-e2e-dom-assertion-gate.mjs');
const ROOT = path.join(__dirname, '..', '..');
const LIVE_SPECS = path.join(ROOT, 'tests', 'e2e', 'flux');
const LIVE_BASELINE = path.join(ROOT, 'scripts', 'baselines', 'e2e-dom-assertion-baseline.json');

function runGate(args: string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync('node', [GATE, ...args], { encoding: 'utf8' });
    return { status: 0, stdout, stderr: '' };
  } catch (error: unknown) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

describe('check-e2e-dom-assertion-gate', () => {
  it('counts whitelist-category sites deterministically', () => {
    const source = [
      'await ft.screenshot();',
      '// ft.screenshot in a comment counts (occurrence ratchet)',
      'const v = await ft.axe.run();',
      'await ft.mouse.click(1, 2);',
      'await ft.keyboard.press("Enter");',
      'const x = await ft.evaluate("1+1");',
    ].join('\n');
    expect(countCategory(source, /\bft\.screenshot\b/g)).toBe(2);
    expect(countCategory(source, /\bft\.axe\b/g)).toBe(1);
    expect(countCategory(source, /\bft\.(?:mouse|keyboard|touchscreen|setInputFiles|clock|setTimezone|addInitScript|grantPermissions|waitForDownload)\b/g)).toBe(2);
    expect(countCategory(source, /\bft\.evaluate\b/g)).toBe(1);
  });

  it('live tree counts equal the registered baseline (ratchet at zero drift)', () => {
    const baseline = JSON.parse(readFileSync(LIVE_BASELINE, 'utf8'));
    const { totals } = collectCounts(LIVE_SPECS);
    expect(evaluateGate(totals, baseline.categories)).toEqual([]);
    expect(totals).toEqual(baseline.categories);
  });

  it('live gate passes (exit 0)', () => {
    const result = runGate(['--specs-dir', LIVE_SPECS, '--baseline', LIVE_BASELINE]);
    expect(result.status).toBe(0);
  });

  it('a +1 site over baseline turns the gate red, baseline restored turns it green', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dom-gate-'));
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        path.join(dir, 'sample.flux-spec.ts'),
        ['await ft.screenshot();', 'await ft.screenshot();'].join('\n'),
      );
      const baselinePath = path.join(dir, 'baseline.json');
      writeFileSync(baselinePath, JSON.stringify({ categories: { visual: 1, axe: 0, realInput: 0, crossTab: 0, evaluate: 0 } }));
      const red = runGate(['--specs-dir', dir, '--baseline', baselinePath]);
      expect(red.status).toBe(1);
      expect(red.stderr).toContain('visual: 2 > baseline 1');

      writeFileSync(baselinePath, JSON.stringify({ categories: { visual: 2, axe: 0, realInput: 0, crossTab: 0, evaluate: 0 } }));
      const green = runGate(['--specs-dir', dir, '--baseline', baselinePath]);
      expect(green.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('decreases below baseline stay green (只减不增)', () => {
    const failures = evaluateGate({ visual: 0, axe: 0, realInput: 0, crossTab: 0, evaluate: 0 }, { visual: 19, axe: 5, realInput: 684, crossTab: 0, evaluate: 1736 });
    expect(failures).toEqual([]);
  });

  it('an unregistered category fails closed', () => {
    const failures = evaluateGate({ mystery: 3 } as Record<string, number>, { visual: 19 });
    expect(failures).toEqual(['mystery: no baseline entry registered']);
  });
});
