// S8 产物完整性 — 运行视频（spec 窗口内持续重绘以驱动 screencast 帧源）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('repaints during run then fails on text', async () => {
    await ft.evaluate(`(() => { window.__tr8timer = setInterval(() => { document.body.style.background = document.body.style.background === 'rgb(238, 238, 238)' ? 'rgb(255, 255, 255)' : 'rgb(238, 238, 238)'; }, 120); return 'animating'; })()`);
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
    await ft.evaluate(`clearInterval(window.__tr8timer); 'stopped'`);
  });
};
