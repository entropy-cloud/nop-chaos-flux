# Round 2 — Open-Ended Adversarial Review（perf ratchet 门禁 + bench harness 完整性）

- **Date**: 2026-12-04
- **Work Item**: `MA2.1`
- **Starting Perspectives**: 恶意输入者 → "想合入性能回归的人如何合法地绕过 ratchet"（门禁完整性/博弈视角）+ 10x 规模运维者（bench 长跑挂死）
- **Scope Explored**: `scripts/check-flux-cli-perf-baseline.mjs` 全文、`scripts/bench/flux-cli-perf-harness.mjs`、`scripts/bench/lib/{harness-core,harness-runners}.mjs`
- **与 Round 1 去重**: R1 的 daemon/gateway 发现不重复；本轮全部是新文件、新问题族。

---

## P0-MA2.1-R2-01 [P2] ratchet 门禁的"忙碌机器不得写基线"不变量被 `--allow-loaded` 一键合法绕过：`loadGated` 在 override 下恒为 false，`loadGateOverride` 只是被记录、从不被执行

- **在哪里**:
  - `scripts/bench/lib/harness-core.mjs:297-307`（`evaluateLoadGate`: `loadGated = exceeded && !allowLoaded`——`--allow-loaded` 下 exceeded 机器的 `loadGated` 是 `false`）
  - `scripts/check-flux-cli-perf-baseline.mjs:286-288`（`mergeBaselineUpdate` 只拒绝 `loadGated === true` 与 `infraFailures > 0`）
  - `scripts/bench/flux-cli-perf-harness.mjs:176-184`（`loadGateOverride` 传入 envMeta，仅落入 baseline 的 env 元数据，无任何分支消费它做拒绝）
- **是什么**:
  设计意图链是"过载机器的测量不可信 → 不得写基线"。但 `--allow-loaded` 同时：(a) 解除运行拦截，(b) 把唯一的写基线拒绝条件（`loadGated===true`）变为永假。于是在 1m loadavg 打满的机器上 `--allow-loaded --write-baseline` 会把被负载污染的测量**合法写入注册基线**，只在 JSON 里留一个没人强制执行的 `loadGateOverride: true` 标记。正确形态是：merge 侧在 `loadGateOverride === true` 时默认拒绝（或要求第二个显式 env/flag 双确认）。
- **为什么值得关心**: 这是性能 ratchet 的核心信任锚；一条被允许绕过的主路径等于 ratchet 对"主动/被动过载测量"不设防。
- **信心水平**: 确定（三个文件的因果链直证，无任何中间消费点）。

---

## P0-MA2.1-R2-02 [P2] `comparePerfResults` 只要求"至少 1 个"受控指标被测到即放行：结果文件只测 9 键中的 1 键也能通过 `pnpm check` 门禁

- **在哪里**: `scripts/check-flux-cli-perf-baseline.mjs:244-246`（`candidate === null || undefined → continue`）与 `:269-273`（`checked.length === 0` 才报错，错误文案自认 "expected at least one of the 9"）
- **是什么**: `--compare` 是唯一把新鲜测量对到注册 `maxAllowedMs` 的路径。它对缺失键静默 `continue`：一次只跑了 `input-suggest` 单场景的 results.json 会以 `checked: 1/9` 通过——其余 8 个受控指标（含 3 个 full-suite 键）的回归在这条门禁路径上完全不可见。正确形态是要求受控键全覆盖（或按 engines/rounds 参数推导期望键集并校验）。
- **信心水平**: 确定。

---

## P0-MA2.1-R2-03 [P2] ratchet 每代最多 +5% 且无绝对上限：`--write-baseline` 可逐代复利上漂，`previousMs` 链没有代数/窗口限制

- **在哪里**: `scripts/check-flux-cli-perf-baseline.mjs:192-202`（validate 侧允许 baselineMs 比 previousMs 高至 `previousMs * (1 + tolerance)`）、`:363-367`（merge 侧无条件滚动 `previousMs = baselineMs; baselineMs = source`）
- **是什么**: 每次 merge 都把 `previousMs` 重置为本代基线，因此"每代 +5%"可以无限复利：10 次连续 maximal regression merge 后 maxAllowedMs ≈ 原基线 ×1.63，门禁全程绿灯。ratchetBounds 没有首代锚点（original baseline）或滚动窗口比较，只有上一代。这是 ratchet 设计的经典缺陷（ratchet creep），对该门禁的长期有效性是结构性风险。
- **信心水平**: 确定（数学事实；是否算可接受 tradeoff 需 owner 裁定，但代码中无任何反 creep 机制）。

---

## P0-MA2.1-R2-04 [P3] `mergeBaselineUpdate` 对测量轮数零要求：`--rounds 1` 的单样本中位数可直接成为注册基线；半程 load-gate 中断的 ABBA 结果也被完整汇总

- **在哪里**:
  - `scripts/check-flux-cli-perf-baseline.mjs:277-382`（merge 无 rounds/validRounds 下限校验）
  - `scripts/bench/lib/harness-core.mjs:397-422`（`if (roundLoad.loadGated) break`——某场景只完成 1/3 轮后仍生成该场景 summary，与刻意 `--rounds 1` 的结果在 shape 上不可区分，仅根级 `loadGated` 有标记）
- **是什么**: 统计强度完全由调用方自觉；门禁链上没有任何"基线更新至少 N 轮/validRounds==rounds"的完整性约束。loadGated 半程结果虽然被 R2-01 之外的 `loadGated===true` 拒绝 merge（非 override 场景），但 results.json 中的 summary 本身无 truncation 标记，下游人工/脚本消费可能把 1 轮中位数当正式数据。
- **信心水平**: 确定。

---

## P0-MA2.1-R2-05 [P3] `spawnCapture` 无超时看门狗：bench 长跑里一次 CLI 挂死（结合 Round 1 R1-05 的 daemon `/run` 无超时）将永久挂起整个 benchmark

- **在哪里**: `scripts/bench/lib/harness-runners.mjs:325-353`（`spawnCapture` 只监听 exit/error，无 deadline）；对照 `waitForHttpReady`（`:50-59`）有 120s 上限
- **是什么**: `runFluxEngine` 逐场景串行 spawn CLI；CLI 一旦挂死（子进程浏览器残留、daemon /run 挂起——见 round-01 R1-05），`await runEngine` 永不 resolve，bench 进程连同共享 dev server 一起僵死，且没有任何部分结果落盘（results.json 只在整轮结束后写）。
- **信心水平**: 很可能（需要上游挂死触发；无自愈通道是确定的）。

---

## 总评

本轮方向结论：**perf ratchet 门禁的完整性依赖调用方自觉的成分过高**。R2-01/R2-02/R2-03 三条共同指向同一根因：`check-flux-cli-perf-baseline.mjs` 把"何时允许写基线 / 何时算完整比较"的策略决定留在了 harness CLI flag 层，而门禁库本身不做策略校验。建议后续 plan 把这三个策略不变量（override 拒写、键集全覆盖、反 creep 锚点）下沉进 `mergeBaselineUpdate`/`comparePerfResults`。

## 盲区自评

- 未审计 `harness-reports.mjs` 的报告解析是否可被 CLI stdout 伪造（parse 层信任边界）。
- 未审计 `flux-cli-perf-samples.mjs` manifest 冻结校验（样本 hash 是否防篡改）。
- 下一轮切回核心包边界（flux-runtime/flux-react/action-core），以 Round 1/2 未覆盖的视角（异常路径侦探 + 组合爆炸测试者）继续。
