// S12 历史回看 — 趋势（同一 spec 多次运行入 history 后由 cli 计算 trend）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('text assertion matches expected-but-different', async () => {
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
