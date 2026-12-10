// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { buildFtGlobal } from './ft.js';
import type { DebuggerApiView, FtGlobal } from './types.js';

function makeFt(): FtGlobal {
  const api = {
    controllerId: 'c-text',
    sessionId: 's-text',
    getSnapshot: () => ({}),
    getStability: () => ({ stable: true, counters: {} }),
  } as DebuggerApiView;
  return buildFtGlobal(() => api);
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('§6.3 ft.getByText', () => {
  it('normalizes whitespace (collapses newlines/tabs/multiple spaces and trims)', async () => {
    document.body.innerHTML = `<div id="wrap"><span id="target">  Hello\n\t   Flux   World  </span></div>`;
    const ft = makeFt();
    const loc = ft.getByText('Hello Flux World', { exact: true });
    expect(await loc.count()).toBe(1);
    expect(await loc.attr('id')).toBe('target');
  });

  it('ignores script, style, noscript, and template elements', async () => {
    document.body.innerHTML = `
      <script>const secret = "MagicToken";</script>
      <style>.MagicToken { color: red; }</style>
      <noscript>MagicToken</noscript>
      <template><p>MagicToken</p></template>
      <p id="real">Visible Text</p>
    `;
    const ft = makeFt();
    expect(await ft.getByText('MagicToken').count()).toBe(0);
    await ft.expectWeb(ft.getByText('MagicToken')).toBeHidden({ timeoutMs: 100 });
    expect(await ft.getByText('Visible Text').count()).toBe(1);
  });

  it('exact: true matches deepest leaf element case-sensitively without ancestor stealing', async () => {
    document.body.innerHTML = `
      <div id="outer">
        <div id="inner"><span id="leaf1">张三</span></div>
        <div id="other"><span id="leaf2">张三丰</span></div>
        <span id="lower">hello</span>
        <span id="upper">Hello</span>
      </div>
    `;
    const ft = makeFt();
    const zhang = ft.getByText('张三', { exact: true });
    expect(await zhang.count()).toBe(1);
    expect(await zhang.attr('id')).toBe('leaf1');

    const upper = ft.getByText('Hello', { exact: true });
    expect(await upper.count()).toBe(1);
    expect(await upper.attr('id')).toBe('upper');
  });

  it('exact: false (default) performs case-insensitive substring match on deepest matching element', async () => {
    document.body.innerHTML = `
      <section id="sec">
        <div class="row"><span id="s1">Hello Alice</span></div>
        <div class="row"><span id="s2">ALICE Smith</span></div>
      </section>
    `;
    const ft = makeFt();
    const loc = ft.getByText('alice');
    expect(await loc.count()).toBe(2);
    expect(await loc.nth(0).attr('id')).toBe('s1');
    expect(await loc.nth(1).attr('id')).toBe('s2');
  });

  it('supports RegExp matching over normalized text on deepest matching elements', async () => {
    document.body.innerHTML = `
      <div id="footer"><span>第 1-10 条，共   33   条</span></div>
    `;
    const ft = makeFt();
    const loc = ft.getByText(/共 \d+ 条/);
    expect(await loc.count()).toBe(1);
    expect(await loc.text()).toContain('33');
  });

  it('integrates with actions (click) and expectWeb assertions', async () => {
    document.body.innerHTML = `<div><button id="save-btn">保存更改</button></div>`;
    let clicked = 0;
    document.getElementById('save-btn')!.addEventListener('click', () => clicked++);
    const ft = makeFt();
    const btn = ft.getByText('保存更改', { exact: true });
    await ft.expectWeb(btn).toBeVisible({ timeoutMs: 200 });
    await btn.click();
    expect(clicked).toBe(1);
  });
});
