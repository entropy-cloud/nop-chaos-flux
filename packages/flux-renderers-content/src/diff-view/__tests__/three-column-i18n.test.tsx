import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { changeLanguage, initFluxI18n } from '@nop-chaos/flux-i18n';

// WA-content-009 (plan 567 closure): the renderPane extraction once hoisted
// t() into the module-scope THREE_COL_PANES constant. That lazily initialized
// the flux-i18n singleton at import-evaluation time and froze the pane
// headers at whichever language happened to be active then — silently
// breaking later initFluxI18n({ lng }) in other packages' test files (the
// flux-react registration stack imports this module everywhere) and making
// the headers unresponsive to changeLanguage at runtime. Headers must be
// translated at render time.
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

// Explicit budget: the dynamic import pulls the diff engine (diff-match-patch)
// and renders the full three-column view — ~4s solo, and the vitest default
// (5s) crossed under pnpm test's parallel turbo load twice on 2026-11-27
// (mmr-m3 close-out round). Assertion strength unchanged.
it(
  'three-column pane headers follow the active language at render time',
  { timeout: 20_000 },
  async () => {
    const { DiffThreeColumnView } = await import('../components/diff-three-column-view.js');

    const props = { oldContent: 'a\n', middleContent: 'a\n', newContent: 'b\n' };
    const first = render(<DiffThreeColumnView {...props} />);
    expect(first.container.textContent).toContain('Old');

    await changeLanguage('zh-CN');
    const second = render(<DiffThreeColumnView {...props} />);
    expect(second.container.textContent).toContain('旧版');

    await changeLanguage('en-US');
  },
);
