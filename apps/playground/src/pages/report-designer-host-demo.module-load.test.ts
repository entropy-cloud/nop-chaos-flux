import { describe, expect, it, vi } from 'vitest';

vi.mock('leafer-ui', () => ({
  Rect: class {},
  Ellipse: class {},
  Line: class {},
  Group: class {},
  Text: class {},
  Image: class {},
}));

/**
 * P4.4 module-load smoke（closure audit Blocker 修正验证）：host-demo 在模块作用域构建
 * registry（recipe 扩展含 definition entry）——load 即全路径把关，防 "register is not a
 * function" 类回归（该页 lazy route 无单测覆盖，e2e 之外唯一把关口）。
 */
describe('report-designer-host-demo module load (P4.4)', () => {
  // 全量 designer registry 模块图较大，冷/热缓存下 import 都可能超过 vitest 默认 5s；
  // 本测试只把关 "模块作用域求值不抛错"，放宽超时避免负载/缓存态引起的假红。
  // 30_000 → 90_000（2026-11-27 mmr-m3 收口轮）：高负载窗口（机器 load 73+，并行会话
  // 争用）下 solo 实测 28.98s —— 30s 预算贴边被 full-suite 并行 turbo 再次击穿；
  // 断言强度不变，仅预算上限随负载现实放宽。
  it('evaluates module scope (registry build) without throwing', async () => {
    const mod = await import('./report-designer-host-demo.js');
    expect(mod.ReportDesignerHostDemo).toBeTruthy();
  }, 90_000);
});
