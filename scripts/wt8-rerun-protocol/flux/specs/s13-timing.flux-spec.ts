// Same failure mode as s01 (shared target page) for scenario-specific artifact runs.
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('text assertion matches expected-but-different', async () => {
    await ft.expectWeb(ft.getByTestId('app')).toHaveText('expected-but-different');
  });
};
