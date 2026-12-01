# B1 速度实测：flux-test-server vs Playwright（同场景同应用）

> 日期：2026-12-01
> 性质：B1 收官门禁实测（回应 `2026-11-28-flux-debugger-cypress-absorption-assessment.md` §5「从未做过同场景实测」缺口）
> 样本：3 个场景对（E3 迁移的 1:1 镜像 spec）：crud-demo（6 用例）/ kanban-demo（7 用例）/ input-suggest（3 用例）
> 证据目录：`_tmp/b1-evidence/`（runs 历史 + 双方 report 原始 JSON；gitignored）
> 旧引擎基线：git worktree @ `72f5bb025`（E3 Wave 6 前，旧 spec 完整）+ `@playwright/test` 1.63 + 系统 Chrome（channel）

## 方法（公平性口径）

- **同一应用、同一 server、同一环境**：主仓 HEAD dev server（4175，`__FLUX_STRICT_VALIDATION__` 等 strict 标志与旧 config webServer 协议一致），两套引擎都指向它。
- 旧 Playwright：`--retries=0`（禁重试计时不失真）、json reporter 取逐用例 duration；worktree 内 spec 为历史版本。
- 新引擎：`flux-test-server` CLI `--spec tests/e2e/flux/<name>.flux-spec.ts`，逐条 wall 计时 + run-record durationMs。
- 已知噪声：旧 spec 在当前 HEAD app 上 2 用例红（kanban 拖拽 ×2——boardLive 修复后语义变化，E3 迁移时已重写断言），其 duration 仍计入（跑满的失败时长不偏向任何一方）；两引擎对 3 场景的用例划分粒度不同（flux 单 spec 内串行场景 vs playwright 逐 test），对比以**同场景组总时长**为准。

## 结果

| 场景组                  | flux-test-server（新）  | Playwright（旧）                    | 新引擎倍速              |
| ----------------------- | ----------------------- | ----------------------------------- | ----------------------- |
| crud-demo（6 场景）     | **11.0s**（wall 14.2s） | 30.4s                               | **≈2.8×**               |
| kanban-demo（7 场景）   | **4.4s**（wall 7.0s）   | 30.8s                               | **≈7×**                 |
| input-suggest（3 场景） | **16.6s**（wall 19.5s） | 14.3s                               | **0.86×（反而慢 16%）** |
| 三组合计                | 32.0s（wall 40.7s）     | 75.5s（wall 41.6s，workers=2 并行） | 按组合计 ≈2.4×          |

逐用例均值：flux crud 1.8s/case、kanban 0.6s/case vs playwright 4.4–5.1s/case——页面级 setup/断言场景优势最大；input-suggest 反例（flux 5.5s/case vs pw 4.8s/case）与迁移注记的 `TODO(migrate-debt)`（无 exact-text locator，整页 leaf-text 扫描断言）吻合。

## 结论（诚实口径）

1. **「快很多」部分成立但非全面**：页面渲染/表单/看板类场景 2.8–7× 提速；断言密集依赖整页扫描的场景反而慢 ~16%。
2. **wall-clock 不占优的场景**：flux CLI 每次调用独立 boot（浏览器+gateway ≈2.5–3s/次）且 spec 串行执行；playwright 单次 boot + workers=2 并行。3 组样本下两者 wall 相当（40.7s vs 41.6s）。**全量 249 spec 的 wall 对比未测**（需要 249 组旧 spec 对齐，超出本次样本），不能据此推断全量 wall 提速。
3. **B1 对 Cypress 的口径仍开放**：本次只对照了被替换的 Playwright 引擎（迁移回退检测才是速度问题的核心）；未引入 Cypress 同场景对照（Cypress 为进程内模型，需独立 harness）。「吸收/超越 Cypress」的整体结论不受影响——11-28 报告的功能缺口清单仍然成立。
4. 本轮同时核实：新引擎对 E3 镜像 spec 在当前 HEAD 上 **3/3 绿**；旧引擎同 app 上 14/16 绿（2 红为语义漂移，非引擎问题）。

## 建议后续

- 把「flux CLI 批量模式（共享 boot + 可选并行）」列为提速候选——全量 wall 的主要瓶颈是逐 spec 独立 boot + 串行。
- input-suggest 类整页扫描断言的 locator 语义补齐（已在 E3 迁移债登记）后再复测该场景。
