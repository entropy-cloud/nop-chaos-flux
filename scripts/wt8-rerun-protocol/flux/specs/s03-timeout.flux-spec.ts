// S3 失败定位 — 等待超时（waitFor 超时后显式抛错，spec 失败语义与 Cypress 命令超时对齐）
export default async (): Promise<void> => {
  const ft = (window as unknown as { __FLUX_FT__: any }).__FLUX_FT__;
  await ft.test('waits for a condition that never holds', async () => {
    const result = await ft.waitFor(() => false, { timeoutMs: 1500, intervalMs: 200 });
    if (!result.ok) {
      throw new Error(`tr8-timeout: condition never held (attempts=${result.attempts}, waitedMs=${result.durationMs})`);
    }
  });
};
