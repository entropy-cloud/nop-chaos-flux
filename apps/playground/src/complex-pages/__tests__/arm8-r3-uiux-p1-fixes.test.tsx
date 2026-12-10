import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(here, '../..');
const readCss = (rel: string) => readFileSync(path.join(srcDir, rel), 'utf8');

/**
 * arm8 R3 — 数据/办公平台域 2 项 P1 修复的回归门（arm7 R3 先例：布局/几何修复
 * 无法在 jsdom 测像素，门分两层——schema/CSS 结构断言 + dev server 真机探针
 * （产物 _tmp/arm8-r3/，见 docs/audits/2026-12-06-arm8-R3-uiux-p1-fix.md）。
 */
describe('arm8 R3 — P1-MA31a-001 airtable summary bar 窄断点回流', () => {
  it('airtable-replica.css degrades the sticky summary bar under 900px viewports', () => {
    const css = readCss('airtable-replica/airtable-replica.css');
    expect(css).toMatch(/@media \(max-width: 899px\)/);
    // summary 回文档流：取消 sticky 叠放（回归即此规则缺席）
    const narrow = css.slice(css.indexOf('@media (max-width: 899px)'));
    expect(narrow).toMatch(/\[data-testid='airtable-summary'\]\s*{[^}]*position: static/);
    expect(narrow).toMatch(/\[data-testid='airtable-summary'\]\s*{[^}]*z-index: auto/);
    // grid section 不再撑破宿主横向：min-width 收敛 + 横滚兜底保留
    expect(narrow).toMatch(
      /\[data-testid='airtable-grid-section'\]\s*{[^}]*min-width: 0/,
    );
    expect(narrow).toMatch(
      /\[data-testid='airtable-grid-scroll'\]\s*{[^}]*overflow-x: auto/,
    );
  });

  it('desktop (>=900px) sticky summary pinning stays untouched', () => {
    const css = readCss('airtable-replica/airtable-replica.css');
    const desktopBlock = css.slice(0, css.indexOf('@media (max-width: 899px)'));
    expect(desktopBlock).toMatch(
      /\[data-testid='airtable-summary'\]\s*{[^}]*position: sticky/,
    );
  });
});

describe('arm8 R3 — P1-MA31a-023 doc-ocr 置信面 dark 语义令牌', () => {
  it('low-confidence surface reads data-mode-aware token pair (no cross-theme literal reuse)', () => {
    const css = readCss('complex-pages/shared/replication.css');
    // 令牌成对声明：light 与 dark 各一档
    expect(css).toMatch(/--repl-low-confidence-bg:/);
    expect(css).toMatch(/--repl-low-confidence-fg:/);
    expect(css).toMatch(
      /:root\[data-mode='dark'\]\s*{[^}]*--repl-low-confidence-bg:[^}]*}/,
    );
    // 消费面显式声明前景色（此前只有背景，dark 下继承亮色文字 → cr 1.17）
    expect(css).toMatch(
      /\.repl-low-confidence\s*{[^}]*background-color: var\(--repl-low-confidence-bg\)[^}]*color: var\(--repl-low-confidence-fg\)/,
    );
    // dark 档走语义令牌（destructive），不是第二套硬编码色
    expect(css).toMatch(
      /--repl-low-confidence-fg: [^;]*var\(--destructive\)[^;]*/,
    );
  });

  it('confidence badge tiers carry dark-tier semantic token overrides', () => {
    const css = readCss('complex-pages/shared/replication.css');
    for (const tier of ['high', 'mid', 'low']) {
      expect(css).toMatch(new RegExp(`--repl-conf-${tier}-fg:`));
      expect(css).toMatch(
        new RegExp(
          `\\.repl-conf-${tier}\\s*{[^}]*color: var\\(--repl-conf-${tier}-fg\\)`,
        ),
      );
    }
    const dark = css.slice(css.indexOf(`:root[data-mode='dark']`));
    // dark 档三档全部来自语义令牌 success/warning/destructive
    expect(dark).toMatch(/--repl-conf-high-fg: hsl\(var\(--success\)\)/);
    expect(dark).toMatch(/--repl-conf-mid-fg: hsl\(var\(--warning\)\)/);
    expect(dark).toMatch(/--repl-conf-low-fg: [^;]*var\(--destructive\)/);
  });

  it('doc-ocr schema keeps binding the token-consuming classes', () => {
    const schema = JSON.parse(
      readFileSync(
        path.join(srcDir, 'complex-pages/page-schemas/doc-ocr-workbench.json'),
        'utf8',
      ),
    ) as unknown;
    const raw = JSON.stringify(schema);
    expect(raw).toContain('repl-low-confidence');
    expect(raw).toContain('repl-conf-high');
    expect(raw).toContain('repl-conf-mid');
    expect(raw).toContain('repl-conf-low');
  });
});
