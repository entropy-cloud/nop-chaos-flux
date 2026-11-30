// WT9 S14 — 采集开关判别（--capture-dom-snapshots）: DOM 快照 + AXTree 双产物
// 随采样锚落盘、session.json 双索引一致、caps/truncated 如实链。默认关时零采集。
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('kernel anchor stream then fails on text', async () => {
    await ft.evaluate(`(() => { window.__wt9busy = setInterval(() => { const d = document.createElement('div'); d.className = 'box'; d.textContent = 'node ' + document.querySelectorAll('.box').length; document.body.appendChild(d); }, 400); return 'busy'; })()`);
    await new Promise((r) => setTimeout(r, 4000));
    await ft.evaluate(`clearInterval(window.__wt9busy); 'done'`);
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
