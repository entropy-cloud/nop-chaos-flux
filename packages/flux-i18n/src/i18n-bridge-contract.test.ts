import { afterEach, describe, expect, it } from 'vitest';
import { initFluxI18n, resetFluxI18n, t } from './i18n.js';

/**
 * SD-11 contract pin: `Symbol.for('nop.ui.i18nBridge')` must name the same
 * registry slot in both bridge owners. Both modules stash their `{ getter }`
 * holder on globalThis keyed by that symbol, so cross-package writes landing
 * on the SAME object prove the literals are identical at runtime (stronger
 * than a source-text grep). zh-CN resolutions below do not exist in ui's
 * built-in English fallback map, so the e2e assertion can only pass through
 * the bound flux-i18n instance.
 */
const BRIDGE_KEY = Symbol.for('nop.ui.i18nBridge');

type UiI18nBridge = { getter: ((key: string) => string) | null };

function readBridge(): UiI18nBridge | undefined {
  return (globalThis as typeof globalThis & { [BRIDGE_KEY]?: UiI18nBridge })[BRIDGE_KEY];
}

async function getUiI18nModule() {
  return import('@nop-chaos/ui/lib/i18n');
}

describe('i18n bridge symbol contract', () => {
  afterEach(() => {
    resetFluxI18n();
  });

  it('pins the shared bridge registry: flux-i18n and ui write the same Symbol.for slot', async () => {
    const uiI18n = await getUiI18nModule();

    uiI18n.setI18nGetter(() => 'ui-probe');
    const uiSlot = readBridge();
    expect(uiSlot?.getter?.('x')).toBe('ui-probe');

    initFluxI18n({ lng: 'zh-CN', fallbackLng: 'zh-CN' });
    const bridge = readBridge();
    expect(bridge).toBe(uiSlot);
    expect(bridge?.getter?.('flux.carousel.label')).toBe(t('flux.carousel.label'));

    uiI18n.setI18nGetter(null);
    expect(readBridge()?.getter).toBeNull();
  });

  it('binds the flux instance so ui t() resolves through the bridge (e2e)', async () => {
    initFluxI18n({ lng: 'zh-CN', fallbackLng: 'zh-CN' });
    const uiT = (await getUiI18nModule()).t;

    expect(uiT('flux.carousel.label')).toBe(t('flux.carousel.label'));
    expect(uiT('flux.carousel.label')).toBe('轮播图');
  });
});
