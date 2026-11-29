// S7 产物完整性 — network 捕获（spec 窗口内发起固定请求）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('issues smoke-data request then fails on text', async () => {
    await ft.evaluate(`fetch('/api/smoke-data').catch(() => {}); 'requested'`);
    await ft.waitFor(() => true, { timeoutMs: 300, intervalMs: 100 });
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
