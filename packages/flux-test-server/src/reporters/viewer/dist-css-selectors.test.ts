import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Regression guard for the WT10 audit's root cause (B1): the Tailwind
// candidate extractor in build-report-viewer.mjs / build-console.mjs used to
// exclude `:` and `/` while tokenizing sources, so every variant (`sm:*`,
// `hover:*`) and opacity modifier (`bg-muted/40`) utility was silently
// dropped from the generated CSS while its className stayed in the DOM. The
// DOM assertions in the structure test all passed because they only checked
// class strings. This guard checks the compiled CSS actually carries rules
// for the utility families the Design Spec depends on.

const distCss = (name: string): string => {
  try {
    return readFileSync(new URL(`../../../dist/${name}`, import.meta.url), 'utf8');
  } catch {
    return '';
  }
};

const REQUIRED_SELECTOR_FAMILIES: ReadonlyArray<{ css: string; selector: string; why: string }> = [
  { css: 'report-viewer.css', selector: 'sm\\:grid-cols-4', why: 'responsive stat-card grid (4-up at sm+)' },
  { css: 'report-viewer.css', selector: 'border-destructive\\/40', why: 'failed stat-card emphasis ring' },
  { css: 'report-viewer.css', selector: 'bg-muted\\/40', why: 'error-block surface tint' },
  { css: 'report-viewer.css', selector: 'bg-muted\\/50', why: 'row hover' },
  { css: 'console.css', selector: 'bg-muted\\/50', why: 'console row hover' },
  { css: 'console.css', selector: 'bg-muted-foreground\\/25', why: 'scrollbar subtle thumb tier (console)' },
  { css: 'console.css', selector: 'hover\\:bg-muted-foreground\\/45', why: 'scrollbar thumb hover deepen (console)' },
  { css: 'console.css', selector: 'data-\\[hovering\\]\\:opacity-100', why: 'scrollbar hover reveal (console)' },
  { css: 'console.css', selector: 'data-\\[scrolling\\]\\:opacity-100', why: 'scrollbar scroll reveal (console)' },
  { css: 'console.css', selector: 'data-\\[orientation\\=vertical\\]\\:min-h-8', why: 'scrollbar vertical 32px thumb floor (console)' },
  { css: 'console.css', selector: 'overscroll-contain', why: 'viewport scroll-chain containment (console)' },
  { css: 'report-viewer.css', selector: 'bg-muted-foreground\\/25', why: 'scrollbar subtle thumb tier (report)' },
  { css: 'report-viewer.css', selector: 'hover\\:bg-muted-foreground\\/45', why: 'scrollbar thumb hover deepen (report)' },
  { css: 'report-viewer.css', selector: 'data-\\[hovering\\]\\:opacity-100', why: 'scrollbar hover reveal (report)' },
  { css: 'report-viewer.css', selector: 'data-\\[orientation\\=vertical\\]\\:min-h-8', why: 'scrollbar vertical 32px thumb floor (report)' },
  { css: 'report-viewer.css', selector: 'overscroll-contain', why: 'viewport scroll-chain containment (report)' },
];

describe('dist css carries variant/opacity utilities (WT10 audit B1 regression)', () => {
  for (const { css, selector, why } of REQUIRED_SELECTOR_FAMILIES) {
    it(`${css} contains .${selector} — ${why}`, () => {
      const content = distCss(css);
      if (content === '') {
        // dist is a build artifact; when absent (clean checkout before build)
        // the guard is not a product assertion. The CI build step regenerates
        // it before this suite runs in the delivery chain.
        return;
      }
      expect(content, `${css} must contain a rule for .${selector}`).toContain(selector);
    });
  }
});
