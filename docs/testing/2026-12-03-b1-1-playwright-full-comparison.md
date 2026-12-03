# B1.1 Playwright 全量对照实测：203 冻结样本全量 wall + 3 组镜像 ABBA（flux-test-server v2 P1–P4 vs Playwright 1.63）

> 日期：2026-12-03
> 性质：B1.1 收官实测（plan：`docs/plans/2026-12-03-fcb11-playwright-full-comparison-plan.md`；roadmap：`docs/backlog/flux-cli-performance-roadmap.md` §B1.1；横切 3 G1–G4 实证口径）
> 原始证据：`_tmp/flux-cli-perf/2026-12-03-b1-1/`（mirrors/{results,env}.json + full-suite/summary.json + env.json + 各 shard/flux 原始 JSON 与日志，全部 gitignored）
> 冻结样本 manifest：`scripts/baselines/flux-cli-perf-samples.json`（old=203 @ `72f5bb025`，new=249 @ `63b10e21d`）
> 倍速口径：时间口径、越小越好，倍速 = 基线 B / 新引擎 S；百分位 R-7 线性插值；镜像协议 warmup 1 + 正式 3 轮 ABBA。

## 1. 环境与诚实披露

| 项               | 值                                                                                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 机型 / OS        | Apple M4 Max（16 核）/ darwin 27.0.0 arm64                                                                                                                                                                                                               |
| Node             | v25.3.0                                                                                                                                                                                                                                                  |
| Chrome           | 158.0.8127.38（两引擎同一系统 Chrome；Playwright bundled Chromium 不在盘，经 wrapper config `channel: "chrome"` 注入，不改 pw-baseline worktree，沿 B1 口径）                                                                                            |
| Playwright       | 1.63.0（`../nop-chaos-flux-pw-baseline` @ `72f5bb025`），`workers=2` 冻结配置、`--retries=0`                                                                                                                                                             |
| flux-test-server | v2（P1–P4 全部落地）：缺省 `workers=4` + P2 断言快路径 + P3 daemon/metafile 缓存/profile 治理 + P4 per-spec BrowserContext 隔离                                                                                                                          |
| dev server       | Vite playground，端口 `14275`，严格校验（`__FLUX_STRICT_VALIDATION__` / `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__` / `PLAYWRIGHT=true`），`--dev-server-root ../nop-chaos-flux-master`（`static-seeding.ts` 仍在 master 未跟踪，两引擎共用同一 server，公平） |
| xlang mock       | 端口 `4180`（Playwright 侧复用）                                                                                                                                                                                                                         |
| 宿主机负载       | **全程超 0.7/核门限**（16 核 1m loadavg 实测 14.1–190.3；镜像组 38.9–83.7），按 plan 传 `--allow-loaded` 并在此披露；`loadSamples` 已逐阶段落盘 `env.json` / `results.json`                                                                              |
| 清理收尾         | 每阶段结束 `flux-test daemon stop` 后 `<tmpdir>/flux-test-profiles/` 与 `<tmpdir>/flux-test-daemon/` 均 **0 残留**；端口 14275/4180 释放确认                                                                                                             |

**Playwright 203 分片披露**：单命令全量（workers=2、高负载下预计 60+ 分钟）超出本次执行环境的后台执行上限，因此 203 冻结样本以 **3 个顺序分片**（`--shard=1/3,2/3,3/3`）执行。三份 wrapper config 除 `outputDir`/reporter 路径外逐字相同（`workers=2` 继承冻结 base config、`--retries=0`、`channel:"chrome"`、`testMatch: '**/*.spec.ts'`）；分片按 test 粒度切分，`component-lab/smoke.spec.ts` 被拆入 shard 1+2（已按文件聚合），203/203 文件、1795/1795 用例零重复零遗漏（`--list` 对照 `Total: 1795 tests in 203 files`）。**PW 203 wall = 三分片 wall 之和（3622.38s）**；含分片间 server 重启开销的墙钟为 3902s（01:39:29→02:44:31），差 279.6s（≈7.7%）已在结果中并列披露。Playwright json reporter 的 `stats.duration` 求和口径为 3620.35s，与 wall 求和一致（±0.06%）。

**daemon `fetch()` headersTimeout 缺陷披露（P3/R.0 输入）**：未修改的 `packages/flux-test-server/src/daemon-client.ts:191` 用 Node undici `fetch()` 调 daemon `POST /run`，undici 缺省 `headersTimeout=300s`——全量 `--dir` 运行超 5 分钟时客户端先被掐断（CLI 吞错 exit=2、报告为空），daemon 侧仍在后台跑完（孤儿产物落盘）。本轮实测首次暴露。为不改产品代码，Clean 复测以 `--import daemon-fetch-no-timeout.mjs`（`node:http` timeout=0 补丁，仅 `_tmp/` 下 probe 脚本）绕过；**wall 计时不受影响**（计时围绕整个 CLI 进程）。缺陷本体留待 R.0 修复（client 侧应禁用 headersTimeout 或轮询化）。

**首轮作废披露**：`full-suite/` 下 08:09–08:44 首轮产物（`run-full-suite.mjs` 产出）因上述 headersTimeout 缺陷 Flux 两侧 exit=2/空报告、PW 侧被执行上限中途终止（`pw-203.json` 08:19 为部分写入的无效 JSON），全部被 Clean 复测与分片复测取代，仅留作缺陷证据。

## 2. Phase 1 — 3 组镜像 ABBA（G2 / G3 / G4）

协议：warmup 1 + 正式 3 轮 ABBA（奇轮 flux→playwright，偶轮 playwright→flux）；`--engine both --scenarios crud-demo,kanban-demo,input-suggest --rounds 3 --warmup 1 --allow-loaded --port 14275 --dev-server-root ../nop-chaos-flux-master`；`infraFailures=0`，三场景 flux 侧 3/3 全绿。

| 场景组        | flux wall median (p95) | PW wall median (p95) | **G2 wall median 倍速** | **G3 wall p95 倍速** | flux dur median (p95) | PW dur median (p95) | dur median 倍速 |
| ------------- | ---------------------- | -------------------- | ----------------------- | -------------------- | --------------------- | ------------------- | --------------- |
| crud-demo     | 6.95s (14.24s)         | 17.79s (23.41s)      | **2.5609×**             | **1.6445×**          | 2.20s (6.28s)         | 31.99s (42.52s)     | 14.53×          |
| kanban-demo   | 7.70s (9.37s)          | 26.77s (49.90s)      | **3.4771×**             | **5.3265×**          | 5.12s (5.42s)         | 43.70s (73.14s)     | 8.53×           |
| input-suggest | 8.07s (20.10s)         | 16.12s (19.67s)      | **1.9967×**             | **0.9783×**          | 3.80s (4.33s)         | 20.78s (22.55s)     | 5.47×           |

- **G2（逐组 median ≥ 1.0）**：2.56× / 3.48× / 2.00× —— 全组成立 **PASS**。
- **G3（逐组 p95 ≥ 0.8）**：1.64× / 5.33× / 0.98× —— 全组成立 **PASS**（最低 0.9783×）。
- **G4（单场景无塌陷，任何组 median < 1.0 即塌陷）**：无塌陷 **PASS**。
- 12 项 median/p95 与 12 项倍速已独立 R-7 重算，与 `results.json` 零偏差。

### vs H1 基线（`_tmp/flux-cli-perf/2026-12-02-h1/`，2026-12-02 三引擎首跑）

| 场景组        | H1 PW/flux wall（P1–P4 前）     | 本轮 PW/flux wall | 变化   | 归因                                                    |
| ------------- | ------------------------------- | ----------------- | ------ | ------------------------------------------------------- |
| crud-demo     | 0.85×（塌陷）                   | **2.56×**         | +2.01× | P1 并发 + P3 daemon 复用消除单 spec boot；P2 快路径     |
| kanban-demo   | 2.19×                           | **3.48×**         | +1.29× | 同上                                                    |
| input-suggest | 0.37×（严重塌陷，3×负向满超时） | **2.00×**         | +1.63× | **P2 负向等待快路径**（H1 冻结目标 ①）直接消除 15s 塌陷 |

H1 冻结的 3 项优化目标（P2 快路径 / P1 并发 / P3 daemon 复用）在镜像组全部兑现：H1 的 2 处 wall 塌陷（0.85×、0.37×）全部反转为 ≥2×。

## 3. Phase 2 — Playwright 203 冻结样本全量 wall vs Flux v2（G1）

同一严格 dev server（14275）+ xlang mock（4180）+ 同一系统 Chrome；漂移红按 B1 口径记为有效测量（失败用例时长照计）。

| 运行                                             | 规模                   | wall                                                      | 通过 / 失败 / 跳过 / 超时                                                    | 备注                                       |
| ------------------------------------------------ | ---------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------ |
| Playwright 203 冻结全量（3 分片顺序）            | 203 files / 1795 tests | **3622.38s**（stats 求和 3620.35s；含分片间隔墙钟 3902s） | 1609 / 157 / 29 / 6                                                          | `workers=2`、`--retries=0`、channel=chrome |
| Flux v2 全量                                     | 249 specs              | **646.06s**                                               | 217 / 31 / 0 skip / 0 timeout（+1 expected-failure 约定红 `demo-must-fail`） | 缺省 `workers=4` + P1–P4                   |
| Flux v2 精确匹配子集（203 同名 → 143 flux spec） | 143 specs              | **612.92s**                                               | 119 / 24 / 0 / 0                                                             | 见下「143 口径」说明                       |

### G1 判定

| 口径                                                | 公式             | 结果                               | 门禁 ≥ 2.0 |
| --------------------------------------------------- | ---------------- | ---------------------------------- | ---------- |
| **保守**：PW 203 全量 wall / Flux 249 全量 wall     | 3622.38 / 646.06 | **5.6069×**                        | **PASS**   |
| **精确**：PW 203 全量 wall / Flux 143 匹配子集 wall | 3622.38 / 612.92 | **5.9101×**                        | **PASS**   |
| 参考：PW stats.duration 求和 / Flux 249 wall        | 3620.35 / 646.06 | 5.6038×                            | PASS       |
| 参考：逐 spec 归一 wall                             | —                | 6.88×（v249）/ 4.16×（v143）       | —          |
| 参考：总用例时长（dur sum）比                       | —                | 2.94×（全量）/ 2.25×（143 独立跑） | —          |

两个官方口径均大幅超过 G1 ≥ 2.0× 门禁。**诚实标注**：本轮宿主负载远超门限且两引擎测量时段不同（PW 01:39–02:44，Flux 00:12–01:24 与 01:26–01:37），高负载下 Chrome/页面等待类测试普遍变慢，对 Playwright（单位用例等待更重）的膨胀效应大于对 Flux（P2 快路径等待少）——倍速在高负载环境下通常偏向有利于 Flux 一侧；但即按最保守的「总用例时长比」口径（剔除两引擎 boot/调度差异）也有 **2.25×–2.94× ≥ 2.0**。达标结论对负载口径不敏感。

### 143 匹配口径说明（诚实披露）

- 203 个旧 PW spec 与 249 个新 flux spec 按 basename 精确匹配得 **143 对**（145 top-level 中 143 匹配，仅 `flux-bundle-built-dist` / `xlang-debug` 两 spec 无 flux 对应；60 个 component-lab/exploratory 老 spec 属 E3 迁移中被淘汰的探针/lab 页，无迁移对象）。
- Flux 143 子集以 1 行 re-export wrapper（`_tmp/.../flux-matched-143/`）从 `tests/e2e/flux` 原文件转出：esbuild `bundleSpec` 以 stdin+`resolveDir` 打包，wrapper 不改写相对 import 的解析目录（3 个带相对 import 的 spec 已预验），CLI 的逐名 spec timeout 登记按 basename 全量保留。该 wrapper 仅存在于 `_tmp/`，非产品代码。
- Flux 143 独立跑（612.92s）与 249 全量内嵌 143（按 sumDuration 占比推算 ≈614s）一致；两跑间 1 spec 结果漂移（`page-designer-s3-s4` / `calendar-interaction-state` 二选一红，与 P1 等价性验证登记的负载瞬态抖动同型），不影响 wall 口径。

### 漂移红计数（B1 口径：失败用例时长计入，不偏向任何一方）

- Playwright 203：157 failed + 6 timedOut（漂移红，含 kanban 拖拽等 B1 在册语义漂移与高负载超时）；29 skipped（旧 spec 内 `it.skip`）。
- Flux 249：31 failed（含 `complex-pages-ux-r12` browser-crashed ×1、`page-load-timeout` ×2 等高负载产物）+ 1 expected-failure（`demo-must-fail` 约定红）；Flux 143：24 failed。
- 双方失败集不要求等价（B1.1 是性能对照而非等价性验收；等价性已在 P1 以 249/249 确定性输出序单独验收）。

## 4. G1–G4 对账总表（横切 3）

| 判据                   | 公式                           | 实测                                                            | 结论     |
| ---------------------- | ------------------------------ | --------------------------------------------------------------- | -------- |
| **G1 全量 wall**       | B(wall)/S(wall) ≥ 2            | 保守 **5.6069×**；精确 **5.9101×**（最保守 dur-sum 口径 2.25×） | **PASS** |
| **G2 镜像逐组 median** | median(B)/median(S) ≥ 1.0 全组 | 2.5609 / 3.4771 / 1.9967                                        | **PASS** |
| **G3 镜像逐组 p95**    | p95(B)/p95(S) ≥ 0.8 全组       | 1.6445 / 5.3265 / 0.9783                                        | **PASS** |
| **G4 单场景无塌陷**    | 任何组 median < 1.0 即塌陷     | 无 < 1.0 组                                                     | **PASS** |

**B1.1 实测判定：G1–G4 全部达标**（负载超限与分片协议已如实披露；未达项：无）。

## 5. 结论与下游输入

1. P1–P4 合体后，flux-test-server v2 在 3 组镜像（G2/G3/G4）与全量 wall（G1）对 Playwright 1.63 冻结基线全面超越，且消除了 H1 登记的全部 wall 塌陷。
2. **给 B1.3（ratchet）**：建议基线登记值取本轮 `summary.json`：G1 保守 5.6069× / 精确 5.9101×，镜像三组 median 2.5609/3.4771/1.9967、p95 1.6445/5.3265/0.9783；容差 ±5% 按 roadmap 横切 8。
3. **给 R.0**：本轮发现的 `daemon-client.ts` undici `headersTimeout=300s` 缺陷（>5 分钟 daemon 运行客户端假死 exit=2、daemon 侧孤儿执行继续消耗资源）为最高优先修复项；建议 client 侧禁用 headersTimeout 或改轮询/流式响应。
4. B1.2（Cypress 对照）与本报告无耦合，可并行推进。
