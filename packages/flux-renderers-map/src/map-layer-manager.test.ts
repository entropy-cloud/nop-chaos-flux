import { describe, expect, it } from 'vitest';
import { createMapLayerManager } from './map-layer-manager.js';
import {
  createFakeOlApi,
  FakeLayer,
  FakeMap,
  FakeVectorSource,
} from './test-support/ol-fake.js';

const THEME = {
  border: '#d0d7de',
  background: '#ffffff',
  text: '#1f2328',
  accent: '#0969da',
};

describe('createMapLayerManager basemap attribution escaping (P1-MA2.2-003)', () => {
  it('HTML-escapes attribution characters (&, <, >, ", \') before passing to OpenLayers setAttributions', () => {
    const api = createFakeOlApi();
    const map = new api.Map({ target: undefined }) as unknown as FakeMap;
    const manager = createMapLayerManager({ api, map: map as never, theme: THEME });

    const malicious = `© OSM & <img src="x" onerror='alert(1)'>`;
    manager.setBasemap({
      type: 'xyz',
      url: 'https://example.com/{z}/{x}/{y}.png',
      attribution: malicious,
    });

    const basemapLayer = map.layers[0] as FakeLayer;
    const source = basemapLayer.getSource() as FakeVectorSource;
    expect(source.attributions).toEqual([
      '© OSM &amp; &lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;',
    ]);

    const container = document.createElement('div');
    container.innerHTML = String(source.attributions[0]);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe(malicious);
  });

  it('HTML-escapes attribution on WMS basemap sources as well', () => {
    const api = createFakeOlApi();
    const map = new api.Map({ target: undefined }) as unknown as FakeMap;
    const manager = createMapLayerManager({ api, map: map as never, theme: THEME });

    manager.setBasemap({
      type: 'wms',
      url: 'https://example.com/wms',
      attribution: '<script>alert("xss")</script>',
    });

    const basemapLayer = map.layers[0] as FakeLayer;
    const source = basemapLayer.getSource() as FakeVectorSource;
    expect(source.attributions).toEqual([
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;',
    ]);
  });
});
