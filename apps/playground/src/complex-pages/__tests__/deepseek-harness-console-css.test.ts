import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * DeepSeek Harness replica CSS-source contract (M1-WI1 Phase 2): the
 * `--dsh-repl-*` token layer must exist in the replica CSS source with the
 * harness design-token values from design.md §4. jsdom does not apply the
 * stylesheet, so this asserts on CSS source text — no getComputedStyle.
 */
describe('deepseek-replica.css --dsh-repl-* token contract', () => {
  const css = readFileSync(
    resolve(process.cwd(), 'src/complex-pages/deepseek-replica.css'),
    'utf8',
  );

  it('declares the token layer on .dsh-root', () => {
    expect(css).toMatch(/\.dsh-root\s*\{/);
    expect(css).toMatch(/--dsh-repl-brand-blue:\s*rgb\(65,\s*118,\s*230\)/);
    expect(css).toMatch(/--dsh-repl-status-green:\s*rgb\(34,\s*197,\s*94\)/);
    expect(css).toMatch(/--dsh-repl-status-red:\s*rgb\(242,\s*90,\s*90\)/);
  });

  it('maps the bluish-neutral gray ramp', () => {
    for (const step of ['0', '50', '100', '200', '400', '600', '900']) {
      expect(css).toMatch(new RegExp(`--dsh-repl-gray-${step}:\\s*#`));
    }
  });

  it('declares the 0.5px hairline token', () => {
    expect(css).toMatch(/--dsh-repl-hairline:\s*0\.5px solid/);
    expect(css).toMatch(/border-right:\s*var\(--dsh-repl-hairline\)/);
    expect(css).toMatch(/border-left:\s*var\(--dsh-repl-hairline\)/);
  });

  it('keeps layout marker classes visual-only in the replica CSS (no schema-inlined layout styles)', () => {
    // The schema's marker classes (dsh-frame / dsh-sidebar / dsh-main /
    // dsh-rightpanel) must not appear in the page schema JSON with inline
    // Tailwind visual layout beyond structural flex helpers — visuals live
    // here. Assert the key structural classes exist in this file.
    for (const marker of ['.dsh-frame', '.dsh-sidebar', '.dsh-main', '.dsh-rightpanel', '.dsh-header', '.dsh-flow', '.dsh-composer']) {
      expect(css).toContain(marker);
    }
  });

  it('pins .dsh-main min-width:0 (running-state session-list text loss)', () => {
    // P2-3 fix (2026-12-14 AI 目检): `.dsh-main` is a flex row item of
    // `.dsh-frame`. Without min-width:0 its min-content width (composer
    // toolbar) forces the frame to overflow horizontally and the overflow-
    // hidden page card scrolls right on focus/click — clipping the session
    // list to its trailing pencil/x icons. jsdom cannot measure this; assert
    // the CSS source keeps the pin.
    expect(css).toMatch(/\.dsh-main\s*\{[^}]*min-width:\s*0;/);
  });

  // ── M3-WI1 (message-flow parity + hierarchy tones) CSS-source pins ──

  it('B-12: hairline token is neutral black 12% alpha', () => {
    expect(css).toMatch(/--dsh-repl-hairline:\s*0\.5px solid rgba\(0,\s*0,\s*0,\s*0\.12\)/);
  });

  it('B-1: left rail gray / center white hierarchy tones', () => {
    expect(css).toMatch(/\.dsh-sidebar\s*\{[^}]*background:\s*var\(--dsh-repl-bg\);/);
    expect(css).toMatch(/\.dsh-main\s*\{[^}]*background:\s*var\(--dsh-repl-panel\);/);
  });

  it('B-13: no frame-top stroke', () => {
    expect(css).not.toMatch(/\.dsh-frame\s*\{[^}]*border-top/);
  });

  it('C-2/3/4: user bubble pale blue single surface, radius 20px, min(82%,70.2%) cap', () => {
    expect(css).toMatch(/--dsh-repl-bubble-user-bg:\s*rgb\(237,\s*243,\s*254\)/);
    expect(css).toMatch(/\.dsh-bubble-user \[data-slot='ai-bubble-content'\]\s*\{[^}]*border-radius:\s*20px;/);
    expect(css).toMatch(/max-width:\s*min\(82%,\s*70\.2%\)/);
  });

  it('C-1/15: assistant transparent full-width narrative (avatar hidden, 16px padding, 14/24)', () => {
    expect(css).toMatch(/\.dsh-bubble-assistant \[data-slot='ai-bubble-avatar'\]\s*\{[^}]*display:\s*none;/);
    expect(css).toMatch(/\.dsh-bubble-assistant \[data-slot='ai-bubble-content'\]\s*\{[^}]*background:\s*var\(--dsh-repl-bubble-assistant-bg\);/);
    expect(css).toMatch(/--dsh-repl-bubble-assistant-bg:\s*transparent;/);
    const block = css.match(/\.dsh-bubble-assistant \[data-slot='ai-bubble-content'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(block).toMatch(/padding:\s*16px;/);
    expect(block).toMatch(/font-size:\s*14px;/);
    expect(block).toMatch(/line-height:\s*24px;/);
  });

  it('C-9/10: tool rows borderless flow lines + inline 4px-indent panels', () => {
    expect(css).toMatch(/\.dsh-tool-row\s*\{[^}]*border:\s*none;/);
    expect(css).toMatch(/\.dsh-tool-panel\s*\{[^}]*padding:\s*4px 0 0 4px;/);
  });

  it('C-12: turn bar bottom hairline (no card border/radius)', () => {
    const block = css.match(/\.dsh-turn-process\s*\{[^}]*\}/)?.[0] ?? '';
    expect(block).toMatch(/border-bottom:\s*var\(--dsh-repl-hairline\);/);
    expect(block).toMatch(/border-radius:\s*0;/);
  });

  it('C-14: inherited row branch glyph / 13px tertiary / 12px gap / 20px bottom', () => {
    const row = css.match(/\.dsh-history-row\s*\{[^}]*\}/)?.[0] ?? '';
    expect(row).toMatch(/gap:\s*12px;/);
    expect(row).toMatch(/margin-bottom:\s*20px;/);
    const before = css.match(/\.dsh-history-row::before\s*\{[^}]*\}/)?.[0] ?? '';
    expect(before).toMatch(/font-size:\s*14px;/);
    expect(css).toMatch(/\.dsh-history-text\s*\{[^}]*font-size:\s*13px;/);
  });

  it('AI 目检 2026-12-15: reasoning + turn collapse triggers are bare text lines (no card chrome)', () => {
    // DSH 真机 (dsh-ref/04-thinking, 05-answer-long): the reasoning leading
    // row and the turn duration row have no border/bg — the collapse trigger
    // chrome (rounded-lg border px-4 py-3 hover:bg-muted, open bg-muted) must
    // be neutralized. Hairline below the turn row lives on .dsh-turn-process.
    const trigger = css.match(
      /\.dsh-reasoning \[data-slot='collapse-trigger'\],\s*\n\.dsh-turn-process \[data-slot='collapse-trigger'\]\s*\{[^}]*\}/,
    )?.[0] ?? '';
    expect(trigger).toMatch(/border:\s*none;/);
    expect(trigger).toMatch(/border-radius:\s*0;/);
    expect(trigger).toMatch(/background:\s*transparent;/);
    expect(trigger).toMatch(/box-shadow:\s*none;/);
    expect(trigger).toMatch(/padding:\s*2px 0;/);
    // open/hover re-neutralization present
    expect(css).toMatch(/\.dsh-turn-process\[data-open\] \[data-slot='collapse-trigger'\]/);
  });

  // ── M3-WI2 (composer capsule / HITL / toast) CSS-source pins ──

  it('A-1: composer capsule card — radius 16px + hairline + soft shadow, text band ordered first', () => {
    const card = css.match(/\.dsh-composer-area\s*\{[^}]*\}/)?.[0] ?? '';
    expect(card).toMatch(/border:\s*var\(--dsh-repl-hairline\);/);
    expect(card).toMatch(/border-radius:\s*16px;/);
    expect(card).toMatch(/box-shadow:/);
    expect(css).toMatch(/\.dsh-composer-area > \.dsh-composer\s*\{[^}]*order:\s*-1;/);
    // A-4: running send seat pinned bottom-right of the capsule
    expect(css).toMatch(/\.dsh-composer-area \[data-slot='ai-sender-actions'\]\s*\{[^}]*position:\s*absolute;/);
    expect(css).toMatch(/\.dsh-composer \[data-slot='ai-sender-cancel'\]\s*\{[^}]*background:\s*var\(--dsh-repl-brand-blue\);/);
  });

  it('A-3: context ring is a conic-gradient donut (62% arc) with the panel below the card', () => {
    const ring = css.match(/\.dsh-context-ring\s*\{[^}]*\}/)?.[0] ?? '';
    expect(ring).toMatch(/conic-gradient\(/);
    expect(ring).toMatch(/223\.2deg/);
    expect(ring).toMatch(/mask:\s*radial-gradient/);
    expect(css).toMatch(/\.dsh-context-panel\s*\{[^}]*border:\s*var\(--dsh-repl-hairline\);/);
  });

  it('A-5: approval warning strip + warn-bordered card + 15px/500 title + 13px code block', () => {
    const strip = css.match(/\.dsh-approval-strip\s*\{[^}]*\}/)?.[0] ?? '';
    expect(strip).toMatch(/background:\s*rgb\(254, 248, 231\);/);
    expect(css).toMatch(/\.dsh-approval-dot\s*\{[^}]*background:\s*rgb\(245, 158, 11\);/);
    const card = css.match(/\.dsh-hitl-card\.dsh-hitl-card\s*\{[^}]*\}/)?.[0] ?? '';
    expect(card).toMatch(/border:\s*1px solid rgb\(245, 158, 11\);/);
    const title = css.match(/\.dsh-hitl-card \[data-slot='ai-tool-call-toggle'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(title).toMatch(/font-size:\s*15px;/);
    expect(title).toMatch(/font-weight:\s*500;/);
    const args = css.match(/\.dsh-hitl-card \[data-slot='ai-tool-call-args'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(args).toMatch(/font-size:\s*13px;/);
    expect(args).toMatch(/ui-monospace/);
    // Remember 入行内: checkbox positioned inline in the card action row
    expect(css).toMatch(/\.dsh-takeover-approval \.dsh-remember-choice\s*\{[^}]*position:\s*absolute;/);
  });

  it('A-6: numbered option badges (CSS counter) + selected highlight + pager + toast dark banner', () => {
    expect(css).toMatch(/\.dsh-question-card \[data-testid='dsh-question-options'\]\s*\{[^}]*counter-reset:\s*dsh-question-option;/);
    expect(css).toMatch(/\.dsh-question-card \[data-slot='radio-group-item'\]::before\s*\{[^}]*content:\s*counter\(dsh-question-option\);/);
    expect(css).toMatch(/\.dsh-question-card \[data-slot='radio-group-item'\]\[data-state='checked'\],/);
    const toast = css.match(/\[data-testid='dsh-toast-container'\] \[data-sonner-toaster\]\[data-y-position='top'\] \[data-sonner-toast\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(toast).toMatch(/background:\s*rgb\(53, 54, 56\);/);
    expect(toast).toMatch(/color:\s*rgb\(255, 255, 255\);/);
  });

  // ── M3-WI3 (session list structure + tokens) CSS-source pins ──

  it('D-P3: page-scope token remap — destructive rgb(236,19,19), warning amber-500', () => {
    const root = css.match(/\.dsh-root\s*\{[^}]*\}/)?.[0] ?? '';
    expect(root).toMatch(/--destructive:\s*0 85% 50%;/);
    expect(root).toMatch(/--warning:\s*38 92% 50%;/);
  });

  it('B-2: selected session row — 6% dark gray fill, 12px radius, no border', () => {
    const active = css.match(/\.dsh-sidebar \[data-slot='ai-conversations-item'\]\[data-active\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(active).toMatch(/border:\s*none;/);
    expect(active).toMatch(/background:\s*rgb\(236, 238, 240\);/);
    expect(active).toMatch(/border-radius:\s*12px;/);
  });

  it('B-3: row action icons hover-only (opacity swap on row hover)', () => {
    expect(css).toMatch(/\.dsh-sidebar \[data-slot='ai-conversations-rename'\],\s*\n\.dsh-sidebar \[data-slot='ai-conversations-delete'\]\s*\{[^}]*opacity:\s*0;/);
    expect(css).toMatch(/\.dsh-sidebar \[data-slot='ai-conversations-item'\]:hover \[data-slot='ai-conversations-rename'\],/);
  });

  it('B-5: new-session full-width 38px centered bar (12px radius hairline)', () => {
    const bar = css.match(/\.dsh-sidebar \[data-slot='ai-conversations-create'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(bar).toMatch(/width:\s*100%;/);
    expect(bar).toMatch(/min-height:\s*38px;/);
    expect(bar).toMatch(/justify-content:\s*center;/);
    expect(bar).toMatch(/border-radius:\s*12px;/);
  });

  it('B-6/B-7: sidebar fixed 280px, right panel fixed 45%', () => {
    const sidebar = css.match(/\.dsh-sidebar\s*\{[^}]*\}/)?.[0] ?? '';
    expect(sidebar).toMatch(/width:\s*280px;/);
    const right = css.match(/\.dsh-rightpanel\s*\{[^}]*\}/)?.[0] ?? '';
    expect(right).toMatch(/width:\s*45%;/);
  });

  it('B-8/B-9: breadcrumb chain + line-variant view tabs rows styled', () => {
    expect(css).toMatch(/\.dsh-breadcrumb\s*\{[^}]*font-size:\s*12px;/);
    expect(css).toMatch(/\.dsh-view-tabs \[data-slot='tabs-list'\]\s*\{[^}]*background:\s*transparent;/);
  });

  it('B-10: right-panel tab row is a full-width top strip', () => {
    const strip = css.match(/\.dsh-right-tabs \[data-slot='tabs-list'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(strip).toMatch(/width:\s*100%;/);
    expect(strip).toMatch(/border-radius:\s*0;/);
    expect(strip).toMatch(/border-bottom:\s*var\(--dsh-repl-hairline\);/);
  });

  it('B-11: terminal block white surface 13px label-primary', () => {
    const term = css.match(/\.dsh-panel-terminal \.dsh-terminal-text\s*\{[^}]*\}/)?.[0] ?? '';
    expect(term).toMatch(/font-size:\s*13px;/);
    expect(term).toMatch(/background:\s*var\(--dsh-repl-gray-0\);/);
  });

  it('D-P3: stopped quiet tag — borderless 11px with explicit hover fill', () => {
    const tag = css.match(/\.dsh-root \[data-slot='ai-bubble-stopped'\] > \[data-slot='badge'\],\s*\n\.dsh-root \[data-slot='ai-bubble-stopped'\] > span\s*\{[^}]*\}/)?.[0] ?? '';
    expect(tag).toMatch(/border:\s*none;/);
    expect(tag).toMatch(/font-size:\s*11px;/);
    expect(tag).toMatch(/background:\s*transparent;/);
    expect(css).toMatch(/\.dsh-root \[data-slot='ai-bubble-stopped'\] > \[data-slot='badge'\]:hover,\s*\n\.dsh-root \[data-slot='ai-bubble-stopped'\] > span:hover\s*\{[^}]*background:\s*var\(--dsh-repl-gray-100\);/);
  });
});
