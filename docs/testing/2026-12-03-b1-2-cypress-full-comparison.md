# B1.2 Cypress 真实引擎同场景全量对照实测：G1–G4 全部达标（镜像 CY/flux wall 3.19–5.37×；3-spec 批量 G1 7.3982×）（flux-test-server v2 P1–P4 vs Cypress 16.4.0）

> 日期：2026-12-03
> 性质：B1.2 收官实测（plan：`docs/plans/2026-12-03-fcb12-cypress-full-comparison-plan.md`；roadmap：`docs/backlog/flux-cli-performance-roadmap.md` §B1.2；横切 3 G1–G4 实证口径）
> 原始证据：`_tmp/flux-cli-perf/2026-12-03-b1-2/`（mirrors/{results,env}.json + batch/summary.json + batch/rounds/\* + env.json，全部 gitignored）
> 冻结镜像集：仓外隔离 Cypress harness `../nop-chaos-flux-cypress-harness`（cypress@16.4.0 精确锁定），3 组 1:1 语义镜像 spec（`crud-demo.cy.js` 6 用例、`kanban-demo.cy.js` 7 用例含 1 预期拖拽漂移红、`input-suggest.cy.js` 3 用例，共 16 用例）
> 倍速口径：时间口径、越小越好，倍速 = 基线引擎 B（Cypress/Playwright）/ 新引擎 S（flux v2）；百分位 R-7 线性插值；协议 warmup 1 + 正式 3 轮 ABBA。

## 1. 环境与诚实披露

| 项                     | 值                                                                                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 机型 / OS              | Apple M4 Max（16 核）/ darwin 27.0.0 arm64                                                                                                                                                                                                         |
| Chrome                 | 158.0.8127.38（flux 与 Cypress 同一系统 Chrome 二进制）                                                                                                                                                                                            |
| Cypress                | 16.4.0（pinned，仓外隔离 harness，`versionMismatch=false`），`screenshotOnRunFailure: true` / `video: false`（与 flux `--screenshot viewport` / `video: false` 公平对齐），boot 模型 `per-spec-file`                                               |
| flux-test-server       | v2（P1–P4 全部落地）：缺省 `workers=4`（本 Step ② 批量实际 `workers=min(4,3)=3`）+ P2 断言快路径 + P3 daemon/metafile 缓存/profile 治理 + P4 per-spec BrowserContext 隔离                                                                          |
| Playwright（同轮参照） | 1.63.0，`workers=2` 冻结配置、`--retries=0`（bundled Chromium 缺盘走 wrapper `channel:"chrome"`，沿 B1/B1.1 口径）                                                                                                                                 |
| dev server             | Vite playground，端口 `14275`，严格校验（`__FLUX_STRICT_VALIDATION__` / `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__` / `PLAYWRIGHT=true`），`--dev-server-root ../nop-chaos-flux-master`（`static-seeding.ts` 仍在 master 未跟踪，三引擎共用同一 server） |
| xlang mock             | 端口 `4180`（Playwright 侧复用）                                                                                                                                                                                                                   |
| 宿主机负载             | **全程超 0.7/核门限**，按 plan 传 `--allow-loaded` 并在此完整披露：Step ① 逐阶段 `loadSamples` 18.97–61.50（1m loadavg / 16 核，per-core 1.19–3.84）；Step ② batch 采样 15.51–53.35。原始采样逐点落盘 `mirrors/env.json` 与 `batch/summary.json`   |
| 清理收尾               | Step ① 与 Step ② 结束均执行 `flux-test daemon stop`；`<tmpdir>/flux-test-profiles/` 与 `<tmpdir>/flux-test-daemon/` **0 残留**；端口 14275/4180 释放确认（`lsof` 零监听）                                                                          |
| commits                | worktree `nop-chaos-flux-perf-wt` @ `63b10e21da`（new），基线 @ `72f5bb025`（old）                                                                                                                                                                 |

**Cypress boot 模型说明**：Cypress 以进程为单位 per-spec-file boot——每次 CLI 调用内每个 spec 文件都支付一次独立 Cypress runner + 浏览器启动成本，且单命令批量（Step ②）内部仍按 spec 串行 boot；这与 flux-test-server v2 的「单 daemon 常驻 + 浏览器跨 spec 复用 + 进程内并发」协议模型不同。**wallMs 如实计入 Cypress 全部 boot 成本**（其进程模型的固有属性），不做事后剥离；G1 批量口径因此对 Cypress 是「单命令共享一次 CLI 启动」的最公平形态，但其 spec 级 boot 无法共享。

**样本量披露**：Cypress 冻结样本为 3 组镜像 spec（16 用例），**非** B1.1 Playwright 侧的 203 spec / 1795 用例全量。G1 对 Cypress 的「同场景批量」口径（§3）受此限制，与 B1.1 G1（203 全量 wall）不可直接互比；这是 roadmap H1/B1.2 既定口径（不向 Cypress harness 补写 203 spec，见 plan Non-Goals）。

## 2. Phase 1 Step ① — 3 组镜像三引擎同轮 ABBA（G2 / G3 / G4）

协议：warmup 1 + 正式 3 轮 ABBA（奇轮 flux→playwright→cypress，偶轮 cypress→playwright→flux，三引擎同一时间窗口）；`--engine all --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --port 14275 --flux-root . --dev-server-root ../nop-chaos-flux-master --cypress-harness ../nop-chaos-flux-cypress-harness --allow-loaded`；`infraFailures=0`，flux 侧三场景 3/3 全绿。

### 2.1 Cypress 对照（G2 / G3 主判据）

| 场景组        | flux wall median (p95) | Cypress wall median (p95) | **G2 wall median 倍速** | **G3 wall p95 倍速** | flux dur median (p95) | CY dur median (p95) | dur median 倍速 | dur p95 倍速 |
| ------------- | ---------------------- | ------------------------- | ----------------------- | -------------------- | --------------------- | ------------------- | --------------- | ------------ |
| crud-demo     | 3.00s (3.02s)          | 16.10s (20.57s)           | **5.3670×**             | **6.8212×**          | 1.65s (1.70s)         | 13.88s (18.22s)     | 8.4350×         | 10.6911×     |
| kanban-demo   | 5.30s (6.07s)          | 25.52s (28.63s)           | **4.8144×**             | **4.7135×**          | 3.61s (3.87s)         | 22.61s (25.42s)     | 6.2692×         | 6.5652×      |
| input-suggest | 3.54s (3.66s)          | 11.28s (11.58s)           | **3.1882×**             | **3.1633×**          | 2.08s (2.35s)         | 9.05s (9.11s)       | 4.3571×         | 3.8739×      |

### 2.2 Playwright 同轮参照（B1.3 三引擎同窗口基线）

| 场景组        | PW wall median (p95) | PW/flux wall median | PW/flux wall p95 | PW dur median (p95) |
| ------------- | -------------------- | ------------------- | ---------------- | ------------------- |
| crud-demo     | 10.29s (10.31s)      | 3.4321×             | 3.4174×          | 18.20s (18.44s)     |
| kanban-demo   | 17.79s (23.32s)      | 3.3559×             | 3.8397×          | 28.85s (35.96s)     |
| input-suggest | 8.05s (8.58s)        | 2.2753×             | 2.3450×          | 10.78s (11.22s)     |

### 2.3 G2 / G3 / G4 判定（对 Cypress）

- **G2（逐组 wall median ≥ 1.0）**：5.3670× / 4.8144× / 3.1882× —— 全组成立 **PASS**。
- **G3（逐组 wall p95 ≥ 0.8）**：6.8212× / 4.7135× / 3.1633× —— 全组成立 **PASS**。
- **G4（单场景无塌陷，任何组 median < 1.0 即塌陷）**：无塌陷 **PASS**。
- 12 项 median/p95 与 12 项倍速已独立 R-7 重算，与 `mirrors/results.json` 零偏差。

### 2.4 等价性校验（H1 母本语义逐字对齐）

| 场景组        | Cypress（3 轮合计）  | Flux spec     | Playwright | 判定                                              |
| ------------- | -------------------- | ------------- | ---------- | ------------------------------------------------- |
| crud-demo     | 18 passed / 0 failed | 3/3 spec pass | 18/0       | 等价 **PASS**（H1 母本 6/0 × 3 轮）               |
| kanban-demo   | 18 passed / 3 failed | 3/3 spec pass | 18/3       | 等价 **PASS**（每轮 1 例预期拖拽漂移红，H1 在册） |
| input-suggest | 9 passed / 0 failed  | 3/3 spec pass | 9/0        | 等价 **PASS**（H1 母本 3/0 × 3 轮）               |

三引擎通过/失败语义 100% 与 H1 母本一致；`infraFailures=0`。

### 2.5 vs H1 塌陷反转表（CY/flux wall，H1 = 2026-12-02 P1–P4 落地前三引擎首跑）

| 场景组        | H1 CY/flux wall（P1–P4 前） | H1 CY/flux dur | 本轮 CY/flux wall | 变化       | 归因                                                                      |
| ------------- | --------------------------- | -------------- | ----------------- | ---------- | ------------------------------------------------------------------------- |
| crud-demo     | 1.25×                       | 1.26×          | **5.37×**         | +4.12×     | P1 进程内并发 + P3 daemon 复用消除单 spec boot；P2 快路径                 |
| kanban-demo   | 4.17×                       | 5.81×          | **4.81×**         | +0.64×     | 同上（H1 已领先，P1–P4 进一步放大）                                       |
| input-suggest | **0.62×（严重塌陷）**       | 0.64×          | **3.19×**         | **+2.57×** | **塌陷完全反转**：P2 负向等待快路径（H1 冻结目标 ①）消除 3×满超时负向等待 |

H1 冻结的优化目标 ①（P2 快路径）与 ③（P3 daemon 复用）在 Cypress 对照中同样兑现：H1 唯一 CY/flux 塌陷（input-suggest 0.62×）反转为 3.19×，无任何组回落至 <1.0。

## 3. Phase 1 Step ② — 同场景 3-spec 批量合跑 wall 对照（G1 对 Cypress 同场景口径）

协议：Step ① 结束（harness `finally` 释放端口）后另起独立严格 Vite dev server（`cwd=../nop-chaos-flux-master`，端口 `14275`，结束后 `finally` 清理）；3 个镜像 `.flux-spec.ts` 暂存 `_tmp/flux-cli-perf/2026-12-03-b1-2/batch/flux-specs/`，flux 单命令 `--dir` 自动解析 `workers=min(4,3)=3` 并发；Cypress 单命令 `cypress run --spec "cypress/e2e/*.cy.js" --browser chrome --reporter json`（cwd=harness，`CYPRESS_baseUrl=http://127.0.0.1:14275`，多 spec stdout 连续 JSON 块逐块解析）。**warmup 1 + 3 轮 ABBA 交替**：r1 `[flux, cypress]`、r2 `[cypress, flux]`、r3 `[flux, cypress]`。

### 3.1 逐轮 wall（`batch/summary.json`）

| 轮次   | 顺序           | flux batch wall | flux 结果     | Cypress batch wall | Cypress 结果（3 suites / 16 tests） | 轮内 CY/flux |
| ------ | -------------- | --------------- | ------------- | ------------------ | ----------------------------------- | ------------ |
| r1     | flux → cypress | 5981.85 ms      | 3/3 spec pass | 43727.10 ms        | 15 passed / 1 failed（预期拖拽红）  | 7.3100×      |
| r2     | cypress → flux | 5863.69 ms      | 3/3 spec pass | 43168.04 ms        | 15 passed / 1 failed（预期拖拽红）  | 7.3619×      |
| r3     | flux → cypress | 5910.49 ms      | 3/3 spec pass | 60465.93 ms        | 15 passed / 1 failed（预期拖拽红）  | 10.2303×     |
| warmup | （不计正式）   | 8285.42 ms      | 3/3 spec pass | 45427.54 ms        | 15 passed / 1 failed                | —            |

### 3.2 G1 批量判定

| 口径                                                      | 公式               | 结果        | 门禁 ≥ 2.0 |
| --------------------------------------------------------- | ------------------ | ----------- | ---------- |
| **官方**：median(B_cy_batchWall)/median(S_flux_batchWall) | 43727.10 / 5910.49 | **7.3982×** | **PASS**   |
| 参考：wall p95 比（R-7，n=3 取最大值）                    | 60465.93 / 5981.85 | 10.1082×    | —          |
| 参考：总用例时长（stats.duration 求和 median 比）         | 39557 / 10172      | 3.8888×     | —          |

**G1 对 Cypress 同场景批量口径 = 7.3982× ≥ 2.0，PASS**（最保守 dur-sum 口径 3.8888× 仍 ≥ 2.0，达标结论对口径不敏感）。

- daemon 热态：flux 侧 P3 daemon 常驻（`reuseBrowser`），browser/spec-context 按 P4 隔离复用；Cypress 侧无 daemon 概念，每 spec 支付完整 boot（其进程模型固有，见 §1）。
- 负载采样：batch 全程 1m loadavg 15.51–53.35（16 核，per-core 0.97–3.33），超 0.7/核门限（沿 Step ① `--allow-loaded` 披露）；高负载对等待密集引擎的膨胀效应与 B1.1 §3 同向（倍速数值偏乐观），dur-sum 保守口径已并列。
- **样本量披露**：本 G1 为 3 组镜像（16 用例）同场景批量口径，Cypress 侧冻结样本量远小于 B1.1 的 203 spec / 1795 用例；两口径不可直接互比，已按 plan 要求显式披露。

## 4. G1–G4 对账总表（横切 3，对 Cypress 真实引擎）

| 判据                   | 公式                           | 实测（Cypress 口径）                                                                            | 结论     |
| ---------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- | -------- |
| **G1 全量 wall**       | B(wall)/S(wall) ≥ 2            | 同场景 3-spec 批量 **7.3982×**（Cypress 冻结样本 16 用例，非 203 全量；最保守 dur-sum 3.8888×） | **PASS** |
| **G2 镜像逐组 median** | median(B)/median(S) ≥ 1.0 全组 | 5.3669 / 4.8144 / 3.1881                                                                        | **PASS** |
| **G3 镜像逐组 p95**    | p95(B)/p95(S) ≥ 0.8 全组       | 6.8210 / 4.7134 / 3.1639                                                                        | **PASS** |
| **G4 单场景无塌陷**    | 任何组 median < 1.0 即塌陷     | 无 < 1.0 组                                                                                     | **PASS** |

**B1.2 实测判定：G1–G4 对 Cypress 真实引擎全部达标**（负载超限、Cypress boot 模型与 16 用例样本量已如实披露；未达项：无）。

## 5. 结论与下游输入

1. P1–P4 合体后，flux-test-server v2 对 Cypress 16.4.0 真实引擎在 3 组镜像（G2/G3/G4）与同场景批量 wall（G1）全面超越；H1 登记的唯一 CY 塌陷（input-suggest 0.62×）已反转为 3.19×，且三场景对 Cypress 全部 ≥ 3.19×。
2. **给 B1.3（ratchet）**：三引擎同时间窗口权威镜像基线取 `_tmp/flux-cli-perf/2026-12-03-b1-2/mirrors/results.json`——CY/flux wall median 5.3669/4.8144/3.1881、p95 6.8210/4.7134/3.1639；PW/flux wall median 3.4321/3.3560/2.2753；G1 批量 CY 口径 7.3982×。容差 ±5% 按 roadmap 横切 8。
3. Cypress per-spec-file boot 模型是其 wall 劣势的结构性来源（镜像组 cy dur 中位已是 flux 的 4.36–8.44×，再加 boot）；给 Cypress 的进一步公平化（如 `--spec` 合并文件）不改其 per-spec boot 本质，不列入优化项。
4. B1.2 与 B1.1 无耦合；roadmap B1.2 保持 `planned`（`done` 留待独立 closure audit）。
