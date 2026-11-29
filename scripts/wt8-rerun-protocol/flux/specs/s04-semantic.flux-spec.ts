// S4 失败定位 — 语义断言失败（expect.why 白盒语义通道记录失败断言 + 语义证据后抛错）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('semantic.why verdict mismatch fails the spec', async () => {
    await ft.expect.why(1).verdict('pass');
    throw new Error('tr8-semantic: why verdict mismatch (semantic evidence attached to failed assertion)');
  });
};
