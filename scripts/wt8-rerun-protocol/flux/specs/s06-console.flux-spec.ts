// S6 产物完整性 — console 捕获（spec 窗口内发射固定体积 console 记录）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('emits console records then fails on text', async () => {
    await ft.evaluate(`(() => { console.warn('tr8-in-spec-warn-1'); console.warn('tr8-in-spec-warn-2'); console.error('tr8-in-spec-error-1'); return 'emitted'; })()`);
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
