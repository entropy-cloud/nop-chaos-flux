// WT9 S15 — 帧策略判别（--frame-strategy mutation|every-event）: c 档仅合成器
// 静默补帧（去抖 250ms / 关联窗 700ms / 最小间隔 1000ms），b 档逐锚强制帧。
// 持续重绘 + 持续 DOM 变更，产物体积差异落 Decision 注记。
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('repaints + dom mutations then fails on text', async () => {
    await ft.evaluate(`(() => {
      window.__wt9timer = setInterval(() => { document.body.style.background = document.body.style.background === 'rgb(238, 238, 238)' ? 'rgb(255, 255, 255)' : 'rgb(238, 238, 238)'; }, 120);
      window.__wt9busy = setInterval(() => { const d = document.createElement('div'); d.className = 'box'; d.textContent = 'node ' + document.querySelectorAll('.box').length; document.body.appendChild(d); }, 400);
      return 'animating';
    })()`);
    await new Promise((r) => setTimeout(r, 4000));
    await ft.evaluate(`clearInterval(window.__wt9timer); clearInterval(window.__wt9busy); 'stopped'`);
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
