import { mkdirSync, mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  baselineFilePath,
  buildDiffRenderExpression,
  buildVisualDecodeExpression,
  handleVisualExpect,
  maskToBase64,
  resolveVisualConfig,
  rgbaFromBase64,
  rgbaToBase64,
  type VisualExpectSpecContext,
} from './visual-snapshot.js';
import { yiqPixelDiffWithSize } from '@nop-chaos/nop-debugger/visual-diff';

function solidRgba(width: number, height: number, r: number, g: number, b: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = r;
    pixels[i * 4 + 1] = g;
    pixels[i * 4 + 2] = b;
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

const FAKE_PNG = Buffer.from('not-a-real-png-but-fixed-bytes');

interface FakePageOptions {
  decodeResult?: Array<{ width: number; height: number; rgba: string }>;
  diffPngBase64?: string;
}

function makeFakePage(options: FakePageOptions = {}) {
  const screenshots: Buffer[] = [];
  const evaluates: string[] = [];
  return {
    page: {
      screenshot: async () => {
        const png = FAKE_PNG;
        screenshots.push(png);
        return png;
      },
      evaluate: async (expression: string) => {
        evaluates.push(expression);
        if (expression.startsWith('(() => {\n  const bytesFromBase64')) {
          return options.diffPngBase64 ?? 'ZGlmZg==';
        }
        return (
          options.decodeResult ?? [
            { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 10, 20, 30)) },
            { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 10, 20, 30)) },
          ]
        );
      },
    },
    screenshots,
    evaluates,
  };
}

function makeContext(dir: string, mode: 'write' | 'compare'): {
  ctx: VisualExpectSpecContext;
  artifacts: string[];
} {
  const artifacts: string[] = [];
  return {
    artifacts,
    ctx: {
      specName: 'airtable-replica-visual.flux-spec.ts',
      captureDir: path.join(dir, 'artifacts'),
      visual: { mode, threshold: 0.1, baselineDir: path.join(dir, 'baselines') },
      registerVisualArtifact: (name: string) => artifacts.push(name),
    },
  };
}

describe('resolveVisualConfig', () => {
  it('defaults to none with default threshold and repo baseline dir', () => {
    const config = resolveVisualConfig({});
    expect(config).toMatchObject({ mode: 'none', threshold: 0.1 });
    expect(config.baselineDir.endsWith(path.join('tests', 'e2e', '__snapshots__', 'visual'))).toBe(true);
  });

  it('flag wins over env; invalid env mode falls back to none', () => {
    expect(
      resolveVisualConfig({ flag: 'compare', env: { FTS_VISUAL: 'write' } }).mode,
    ).toBe('compare');
    expect(resolveVisualConfig({ flag: 'none', env: { FTS_VISUAL: 'compare' } }).mode).toBe('none');
    expect(resolveVisualConfig({ env: { FTS_VISUAL: 'sideways' } }).mode).toBe('none');
    expect(resolveVisualConfig({ env: { FTS_VISUAL: 'write' } }).mode).toBe('write');
  });

  it('threshold flag/env flow through; non-finite guards to default', () => {
    expect(resolveVisualConfig({ thresholdFlag: 0.3 }).threshold).toBe(0.3);
    expect(resolveVisualConfig({ env: { FTS_VISUAL_THRESHOLD: '0.05' } }).threshold).toBe(0.05);
    expect(resolveVisualConfig({ env: { FTS_VISUAL_THRESHOLD: 'abc' } }).threshold).toBe(0.1);
    expect(resolveVisualConfig({ thresholdFlag: -1 }).threshold).toBe(0.1);
  });
});

describe('baselineFilePath', () => {
  it('sanitizes spec name and tag into <dir>/<specBase>/<tag>.png', () => {
    expect(baselineFilePath('/b', 'airtable-replica-visual.flux-spec.ts', 'case01-grid')).toBe(
      path.join('/b', 'airtable-replica-visual', 'case01-grid.png'),
    );
    expect(baselineFilePath('/b', 'spec.flux-spec.ts', 'a b/c')).toBe(path.join('/b', 'spec', 'a-b-c.png'));
  });

  it('rejects tags that sanitize to empty', () => {
    expect(() => baselineFilePath('/b', 'spec.flux-spec.ts', '...')).toThrow(/empty/);
  });
});

describe('page expressions', () => {
  it('decode expression embeds both images as png data URLs and returns per-image rgba', () => {
    const expr = buildVisualDecodeExpression(['AAA', 'BBB']);
    expect(expr).toContain('data:image/png;base64');
    expect(expr).toContain('"AAA"');
    expect(expr).toContain('"BBB"');
    expect(expr).toContain('getImageData');
    expect(expr).toContain('naturalWidth');
  });

  it('diff render expression paints mask pixels red over the baseline', () => {
    const expr = buildDiffRenderExpression({ width: 4, height: 2, baseRgbaBase64: 'AAA', maskBase64: 'CQAA' });
    expect(expr).toContain('createImageData(4, 2)');
    expect(expr).toContain('toDataURL(\'image/png\')');
    expect(expr).toContain('imageData.data[offset] = 255');
  });

  it('mask round-trips through base64', () => {
    const mask = new Uint8Array([1, 0, 1, 1]);
    expect(Array.from(rgbaFromBase64(maskToBase64(new Uint8Array(Buffer.from(mask)))))).toEqual([1, 0, 1, 1]);
  });
});

describe('yiqPixelDiffWithSize integration (synthetic pixels)', () => {
  it('identical pixels → diffRatio 0', () => {
    const a = solidRgba(3, 2, 10, 20, 30);
    const { diffRatio, diffMask } = yiqPixelDiffWithSize(a, a, 3, 2, { threshold: 0.1 });
    expect(diffRatio).toBe(0);
    expect(Array.from(diffMask)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('below-threshold YIQ delta stays green; large delta fails with mask hits', () => {
    const baseline = solidRgba(3, 2, 100, 100, 100);
    const tiny = solidRgba(3, 2, 100, 100, 102);
    const big = solidRgba(3, 2, 250, 250, 250);
    expect(yiqPixelDiffWithSize(tiny, baseline, 3, 2, { threshold: 0.1 }).diffRatio).toBe(0);
    const { diffRatio, diffMask } = yiqPixelDiffWithSize(big, baseline, 3, 2, { threshold: 0.1 });
    expect(diffRatio).toBe(1);
    expect(Array.from(diffMask)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('ignoreRects remove masked pixels from the ratio', () => {
    const baseline = solidRgba(4, 1, 100, 100, 100);
    const current = solidRgba(4, 1, 250, 250, 250);
    const ignored = yiqPixelDiffWithSize(current, baseline, 4, 1, {
      threshold: 0.1,
      ignoreRects: [{ x: 0, y: 0, width: 4, height: 1 }],
    });
    expect(ignored.diffRatio).toBe(0);
  });
});

describe('handleVisualExpect', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'visual-snapshot-test-'));
  const baselinePngPath = baselineFilePath(
    path.join(dir, 'baselines'),
    'airtable-replica-visual.flux-spec.ts',
    'case01-grid',
  );

  afterEach(() => {
    if (existsSync(baselinePngPath)) rmSync(baselinePngPath);
  });

  it('mode none: skipped without any capture IO', async () => {
    const { page } = makeFakePage();
    const { ctx } = makeContext(dir, 'write');
    const result = await handleVisualExpect(page as never, { tag: 'case01-grid' }, {
      ...ctx,
      visual: { mode: 'none', threshold: 0.1, baselineDir: path.join(dir, 'baselines') },
    });
    expect(result).toEqual({ ok: true, skipped: true });
  });

  it('requires a tag string', async () => {
    const { page } = makeFakePage();
    const { ctx } = makeContext(dir, 'write');
    await expect(handleVisualExpect(page as never, {}, ctx)).rejects.toThrow(/requires a tag/);
  });

  it('write: captures real CDP png and writes the baseline file', async () => {
    const { page, screenshots } = makeFakePage();
    const { ctx } = makeContext(dir, 'write');
    const result = await handleVisualExpect(page as never, { tag: 'case01-grid' }, ctx);
    expect(result).toMatchObject({ ok: true, mode: 'write' });
    expect(screenshots).toHaveLength(1);
    expect(existsSync(baselinePngPath)).toBe(true);
    expect(readFileSync(baselinePngPath)).toEqual(FAKE_PNG);
  });

  it('compare: identical pixels pass with diffRatio 0', async () => {
    const { page, evaluates } = makeFakePage();
    const { ctx } = makeContext(dir, 'compare');
    mkdirSync(path.dirname(baselinePngPath), { recursive: true });
    writeFileSync(baselinePngPath, FAKE_PNG);
    const result = await handleVisualExpect(page as never, { tag: 'case01-grid' }, ctx);
    expect(result).toMatchObject({ ok: true, mode: 'compare', pass: true, diffRatio: 0 });
    expect(evaluates).toHaveLength(1);
    expect(evaluates[0]).toContain('data:image/png;base64');
  });

  it('compare: missing baseline fails with write guidance, never auto-writes', async () => {
    const { page } = makeFakePage();
    const { ctx } = makeContext(dir, 'compare');
    await expect(
      handleVisualExpect(page as never, { tag: 'missing-tag' }, ctx),
    ).rejects.toThrow(/visual baseline missing.*--visual write/);
    expect(existsSync(baselineFilePath(path.join(dir, 'baselines'), ctx.specName, 'missing-tag'))).toBe(false);
  });

  it('compare: exceeded diffRatio fails, writes actual/diff artifacts and registers them', async () => {
    const diffPixels = solidRgba(2, 1, 250, 250, 250);
    const { page, evaluates } = makeFakePage({
      decodeResult: [
        { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 100, 100, 100)) },
        { width: 2, height: 1, rgba: rgbaToBase64(diffPixels) },
      ],
      diffPngBase64: 'ZGlmZlBuZw==',
    });
    const { ctx, artifacts } = makeContext(dir, 'compare');
    mkdirSync(path.dirname(baselinePngPath), { recursive: true });
    writeFileSync(baselinePngPath, FAKE_PNG);
    await expect(
      handleVisualExpect(page as never, { tag: 'case01-grid' }, ctx),
    ).rejects.toThrow(/visual snapshot mismatch.*diffRatio=1.000000.*--visual write/);
    const actualPath = path.join(ctx.captureDir!, 'airtable-replica-visual.visual-case01-grid.actual.png');
    const diffPath = path.join(ctx.captureDir!, 'airtable-replica-visual.visual-case01-grid.diff.png');
    expect(existsSync(actualPath)).toBe(true);
    expect(readFileSync(actualPath)).toEqual(FAKE_PNG);
    expect(existsSync(diffPath)).toBe(true);
    expect(readFileSync(diffPath).toString()).toBe('diffPng');
    expect(artifacts).toEqual([
      'airtable-replica-visual.visual-case01-grid.actual.png',
      'airtable-replica-visual.visual-case01-grid.diff.png',
    ]);
    expect(evaluates).toHaveLength(2);
    expect(evaluates[1]).toContain('bytesFromBase64');
  });

  it('compare: threshold opt flows into the diff and per-call ignoreRegions skip rects', async () => {
    const { page } = makeFakePage({
      decodeResult: [
        { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 100, 100, 100)) },
        { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 250, 250, 250)) },
      ],
    });
    const { ctx } = makeContext(dir, 'compare');
    mkdirSync(path.dirname(baselinePngPath), { recursive: true });
    writeFileSync(baselinePngPath, FAKE_PNG);
    const result = await handleVisualExpect(
      page as never,
      { tag: 'case01-grid', ignoreRegions: [{ x: 0, y: 0, width: 2, height: 1 }] },
      ctx,
    );
    expect(result).toMatchObject({ ok: true, pass: true, diffRatio: 0 });
  });

  it('compare: dimension mismatch fails with viewport guidance', async () => {
    const { page } = makeFakePage({
      decodeResult: [
        { width: 2, height: 1, rgba: rgbaToBase64(solidRgba(2, 1, 1, 1, 1)) },
        { width: 3, height: 1, rgba: rgbaToBase64(solidRgba(3, 1, 1, 1, 1)) },
      ],
    });
    const { ctx } = makeContext(dir, 'compare');
    mkdirSync(path.dirname(baselinePngPath), { recursive: true });
    writeFileSync(baselinePngPath, FAKE_PNG);
    await expect(
      handleVisualExpect(page as never, { tag: 'case01-grid' }, ctx),
    ).rejects.toThrow(/visual size mismatch/);
  });
});
