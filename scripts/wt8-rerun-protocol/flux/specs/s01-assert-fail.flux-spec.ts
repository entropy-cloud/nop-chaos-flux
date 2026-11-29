// S1 失败定位 — DOM 断言失败（与 Cypress should('have.text') 同一失败模式）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('text assertion matches expected-but-different', async () => {
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
