// S2 失败定位 — spec 抛错
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('throws tr8-boom', async () => {
    throw new Error('tr8-boom: uncaught spec error');
  });
};
