# MV 终局门禁报告：双基线全量实测对账 + 「全面超越」逐条核对（2026-12-03）

- Plan: `docs/plans/2026-12-03-fcmv-final-gate-plan.md`（worktree `nop-chaos-flux-perf-wt`，分支 `perf/flux-cli-v2`，executor `mv-executor`）
- 原始证据：`_tmp/flux-cli-perf/2026-12-03-mv/`（全量 `flux-249-final{.json,-summary.json,.log}`；镜像 `mirrors/results.json`；write-baseline 行使留证 `mirrors-baseline-run{,3}/`）
- 基线来源：B1.1（`64dd52f3`，PW 203 + Flux 249 全量）、B1.2（`a183f76b`，CY 3-spec 批量 + 三引擎镜像）、B1.3（`dc516a58`，ratchet 基线）、R.0（`7a4b903c`，收敛数据点 #1 = 544.41s）。

## 1. 横切 7 收敛判定（数据点 #2）

| 轮次                     | 全量 249 wall                                                 | 边际变化                            | 判据                               |
| ------------------------ | ------------------------------------------------------------- | ----------------------------------- | ---------------------------------- |
| B1.1（数据点 #0）        | 646.06s                                                       | —                                   | —                                  |
| R.0（数据点 #1）         | 544.41s                                                       | -15.73%（≥5%，缺陷修复收益）        | 触发继续观测                       |
| **MV 终局（数据点 #2）** | **497.21s**（497211.78ms，严格 daemon 直跑、无 preload 补丁） | **-8.67% vs 544.41s**（47193.67ms） | **≥5% ⇒ 未收敛，升级裁决如实记录** |

- **判定：数据点 #2 边际变化 -8.67%，超出 <5% 收敛阈值 ⇒ 横切 7 收敛不成立，按横切 7 记录并升级人工裁决**（executor 不自行追加轮次、不静默降维）。累计对 B1.1 基线 -23.04%。
- 诚实说明：两轮间的提升**并非来自新优化手段**——MV 轮零产品代码修改、零新实验；R.0 之后的差异最可能来自（a）R.0 修复后 daemon 预热路径首次在无 preload 补丁条件下完整发挥（B1.1 的 646.06s 含 preload 补丁绕行成本），（b）全量 249 的失败样本构成漂移（B1.1 31 failed → R.0 28 → 终局 26，failed spec 总时长变化直接影响 wall），（c）宿主负载窗口差异。方向为**改善**而非回退；是否将「连续两轮 <5%」改判为「连续两轮 ≥5% 改善仍不收敛」并追加 R.1，属 coordinator 依横切 7 的裁决范围。
- CLI exit=1 与 B1.1/R.0 同为预存漂移红口径（223 passed / 26 failed / 0 timeout，249/249 报告完整），非超时 exit=2 或空报告。

## 2. G1 全量 wall（对 Playwright 与 Cypress）

### 2.1 对 Playwright（终局重算，PW 侧沿用 B1.1 冻结样本 3622383.04ms）

| 口径                                            | Flux wall   | G1 = PW203 / Flux | 阈值 ≥2.0 | 判定     |
| ----------------------------------------------- | ----------- | ----------------- | --------- | -------- |
| **终局新测口径**（PW 3622.38s / Flux 497.21s）  | 497211.78ms | **7.2854×**       | ≥2.0      | **PASS** |
| B1.1 原口径（PW 3622.38s / Flux 646.06s，参考） | 646057.71ms | 5.6069×           | ≥2.0      | PASS     |
| B1.1 精确匹配 143 子集口径（参考）              | 612915.67ms | 5.9101×           | ≥2.0      | PASS     |

- 披露：PW 203 冻结样本（workers=2、3 顺序分片）取自 B1.1 测量窗口，未在本轮重跑；终局口径为 PW 旧测 / Flux 新测的**跨窗混合**，已如实标注。Ratchet 键 `fullSuite.flux249WallMs` 现值 497211.78 < maxAllowed 678360.60（-23.04%，仅改善、无回退；fullSuite 键不在 `--compare` 6 镜像键范围内，另行呈报）。
- 143 匹配子集 wall 未在终局重算（workers=4 单次 `--dir` 全量运行无法从逐 spec 数据重构子集 wall），沿用 B1.1 值并如实标注测量窗口。

### 2.2 对 Cypress（沿用 B1.2 批量口径，测量窗口披露）

| 口径                                                                         | wall | G1 = CY batch / Flux batch | 阈值 ≥2.0 | 判定     |
| ---------------------------------------------------------------------------- | ---- | -------------------------- | --------- | -------- |
| B1.2 批量合跑（CY 43727.10ms / Flux 5910.49ms，**B1.2 窗口，未在本轮重跑**） | —    | **7.3982×**                | ≥2.0      | **PASS** |

- 披露：MV 范围（plan Phase 1/2）不含 CY 3-spec 批量重测，故对 CY 的 G1 沿用 B1.2 同窗 ABBA 中位数口径（r1 7.3100× / r2 7.3619× / r3 10.2303× 的 median），非本轮实测。

## 3. G2 / G3 / G4 三引擎镜像终局复测（`--engine all --rounds 3 --warmup 1 --allow-loaded`）

终局门禁跑：`_tmp/flux-cli-perf/2026-12-03-mv/mirrors/results.json`（2026-12-03T13:11:42–13:18:21Z，ABBA，`infraFailures=0`）。

### 3.1 原始 wall / duration（median 与 p95，ms）

| 场景          | 引擎       | wall median | wall p95 | dur median | dur p95 | pass/fail |
| ------------- | ---------- | ----------- | -------- | ---------- | ------- | --------- |
| crud-demo     | flux       | 2887.32     | 3028.04  | 1555       | 1586.5  | 3/0       |
| crud-demo     | playwright | 10115.06    | 10134.52 | 18155      | 18156.8 | 18/0      |
| crud-demo     | cypress    | 15466.06    | 15586.16 | 13414      | 13459   | 18/0      |
| kanban-demo   | flux       | 4700.77     | 6969.56  | 3505       | 4299.7  | 3/0       |
| kanban-demo   | playwright | 12884.97    | 12897.90 | 21047      | 21113.6 | 18/3      |
| kanban-demo   | cypress    | 19047.71    | 20545.35 | 16963      | 18145.6 | 18/3      |
| input-suggest | flux       | 3339.80     | 3507.22  | 2038       | 2164    | 3/0       |
| input-suggest | playwright | 7823.70     | 15223.58 | 10650      | 17814.9 | 9/0       |
| input-suggest | cypress    | 10740.24    | 10816.50 | 8440       | 8516.5  | 9/0       |

### 3.2 G2 wall median 倍速（阈值全组 ≥1.0）

| 场景          | vs Playwright | vs Cypress  | 判定 |
| ------------- | ------------- | ----------- | ---- |
| crud-demo     | **3.5033×**   | **5.3565×** | PASS |
| kanban-demo   | **2.7410×**   | **4.0520×** | PASS |
| input-suggest | **2.3426×**   | **3.2158×** | PASS |

vs H1 对照：crud 对 CY 5.3565×（H1 1.25×）、kanban 对 CY 4.0520×（H1 4.17×）、input-suggest 对 CY 3.2158×（H1 0.62× 塌陷持续反转）；对 PW 3.5033×/2.7410×/2.3426×（H1 0.85×/2.19×/0.37× 塌陷持续反转）。**全组 ≥1.0，零塌陷。**

### 3.3 G3 wall p95 倍速（阈值全组 ≥0.8）

| 场景          | vs Playwright | vs Cypress  | 判定 |
| ------------- | ------------- | ----------- | ---- |
| crud-demo     | **3.3469×**   | **5.1473×** | PASS |
| kanban-demo   | **1.8506×**   | **2.9479×** | PASS |
| input-suggest | **4.3406×**   | **3.0841×** | PASS |

duration 口径（补充，非 G2/G3 判据键）：dur median vs PW 11.6752×/6.0049×/5.2257×，vs CY 8.6264×/4.8397×/4.1413×；dur p95 vs PW 11.4446×/4.9105×/8.2324×，vs CY 8.4835×/4.2202×/3.9355×。

### 3.4 G4 塌陷检查（阈值零塌陷）

**PASS**：6 组（3 场景 × 2 基线）wall median 全部 ≥1.0、wall p95 全部 ≥0.8，无任何塌陷组；与 B1.2 基线态一致（无组劣化到阈值以下）。防降维自查：以上倍速均由 `mirrors/results.json` 原始 `summary.{engine}.wallMs/durationMs` 直接按 G2=pwOrCyMedian/fluxMedian、G3=p95 比、G4=逐组阈值核对公式本体重算，未以任何代理指标（均值倍速、dur 口径替代 wall 等）替代。

### 3.5 等价性对齐（H1 母本语义）

- flux 侧 3 场景 × 3 formal rounds = **9/9 全绿**（每轮 1 spec pass）。
- Cypress：crud 18/0、input-suggest 9/0、kanban 18/3（每轮 1 例预期拖拽漂移红）——与 H1 母本及 B1.2 语义 100% 等价。
- Playwright：crud 18/0、input-suggest 9/0、kanban 18/3（同拖拽漂移红）——与 B1.1 母本语义等价。

## 4. R.0 缺陷修复回归确认（bug 100）

- `grep -ci HeadersTimeoutError` 于 `flux-249-final.log` 及 `_tmp/flux-cli-perf/2026-12-03-mv/` 全部产物：**0 命中**。
- 全量 249 经 daemon 直跑 497.21s（>5 分钟阈值 4.6 倍）无客户端掐断；`daemon-client.test.ts` 回归测试随包继续在册。
- 零孤儿 profile：结束后 `daemon stop`，`<tmpdir>/flux-test-profiles/` = 0 项、`<tmpdir>/flux-test-daemon/` = 0 项；端口 14275/4180 无 LISTEN。镜像三轮（含 write-baseline 两跑）结束后同口径复核：daemon not running、零残留、端口释放。

## 5. 横切 9-③「全面超越」逐条核对表（防降维自查）

| #   | 目标词逐条               | 阈值   | vs Playwright                                                            | vs Cypress                                | 判定        |
| --- | ------------------------ | ------ | ------------------------------------------------------------------------ | ----------------------------------------- | ----------- |
| 1   | G1 全量 wall             | ≥2×    | **PASS**（终局口径 7.2854×；B1.1 口径 5.6069×；匹配子集 5.9101×，均 ≥2） | **PASS**（B1.2 批量 7.3982×，窗口已披露） | PASS / PASS |
| 2   | G2 镜像 wall median 全组 | ≥1.0   | **PASS**（3.5033 / 2.7410 / 2.3426）                                     | **PASS**（5.3565 / 4.0520 / 3.2158）      | PASS / PASS |
| 3   | G3 镜像 wall p95 全组    | ≥0.8   | **PASS**（3.3469 / 1.8506 / 4.3406）                                     | **PASS**（5.1473 / 2.9479 / 3.0841）      | PASS / PASS |
| 4   | G4 塌陷                  | 零塌陷 | **PASS**（无任何组 median <1.0 或 p95 <0.8）                             | **PASS**（同左）                          | PASS / PASS |

- 未达项清单：**无**——8 项（4 判据 × 2 基线）全部 PASS，无一以均值掩盖、无一降维。
- 性能以外维度（功能差距、断言表达力等）按横切 4 声明：不在本路线图范围，本报告不对其作判定。

## 6. 性能 ratchet 基线行使（B1.3 机制首次实测）——**行使未完成，已回退，留 coordinator 裁决**

1. **`--compare`（终局门禁跑）**：exit 0，6 项受控镜像键全部在 `maxAllowedMs` 内（无回退）；打印 **3 条 tightening 机会**（>5% 低于基线）：
   - `mirror.crud-demo.flux.durMedianMs`：1555 < 1646（-5.53%）
   - `mirror.kanban-demo.flux.wallMedianMs`：4700.77 < 5301.04（-11.32%）
   - `mirror.input-suggest.flux.wallMedianMs`：3339.80 < 3539.37（-5.64%）
     （另 3 键在容差内：crud wall -3.74%、kanban dur -2.83%、input-suggest dur -1.93%。）
2. **`--write-baseline` 行使（plan 既定触发：收紧 >5%）**：按 plan 以同一终局配置追加 `--write-baseline scripts/baselines/flux-cli-perf.json` 重跑镜像（**双重实测，已披露**；run 2 = `mirrors-baseline-run/`，13:19:00–13:26:21Z，`infraFailures=0`）。harness 机械合并成功（`previousMs` 滚动、`fullSuite` 保留），**但**该跑 crud 受控键受宿主负载噪声回退（wall median 4450.45 vs previousMs 2999.52 = +48.4%；dur 2064 vs 1646 = +25.4%），`check:flux-cli-perf-baseline` 离线校验 **exit 1（RATCHET VIOLATION）**。
3. **第二次 write-baseline 重跑**（run 3 = `mirrors-baseline-run3/`，13:27:35–13:36:19Z，`infraFailures=0`）仍 exit 1（3 键相对已滚动的 previousMs 回退；本轮还出现极端负载毛刺：input-suggest flux r1 wall 19812.7ms / dur 8281ms）。
4. **根因认定（新缺陷观察，本轮不修）**：`mergeBaselineUpdate`（`scripts/check-flux-cli-perf-baseline.mjs` / harness-core）有 `infraFailures`/`loadGated` 写入拒绝防护，但**缺「candidate baselineMs > previousMs × 1.05 时拒绝合并」的回退防护**——允许把离线 ratchet 必红的代际写进基线，且每次重合并继续滚动 `previousMs`、污染链条。建议随 ratchet 防护补丁（scripts 范围，超 MV 允许文件清单）后由 coordinator 裁决重新行使。
5. **处置**：`git checkout -- scripts/baselines/flux-cli-perf.json` 将基线**恢复至 B1.3 已提交代际**（本轮唯一的写基线副作用被完整回退，恢复后离线校验 exit 0、`--compare` exit 0 且 3 条 tightening 机会保持原样）。终态：**基线未变更**；`fullSuite` 9 键与 `previousMs: null` 保持 B1.3 原值。与 R.0 轮先例一致（tightening 属基线代际变更，executor 不代行裁决）。
6. `pnpm check:flux-cli-perf-baseline` 终态 **exit 0**（见 §7）。

## 7. 验证与清理

- `mv-verify`：`pnpm check:flux-cli-perf-baseline` + `pnpm check:docs-garbled` + `pnpm check:active-doc-code-anchors` + `pnpm check:windows-safe-filenames` + `node tools/plan-status.mjs --check docs/plans/2026-12-03-fcmv-final-gate-plan.md` —— 结果见 dev log MV 条目（终态全链 exit 0）。
- 清理收尾：全量跑后与镜像三轮后各执行 `daemon stop`（末次 `daemon not running`）；`<tmpdir>/flux-test-profiles/`、`<tmpdir>/flux-test-daemon/` 零残留；端口 14275/4180 无监听。

## 8. 环境与诚实披露（全量）

1. **执行地**：独立 worktree `nop-chaos-flux-perf-wt`（分支 `perf/flux-cli-v2`），未触碰 `packages/`（本轮零产品代码修改）；dev server 以 cwd `../nop-chaos-flux-master` 启动（`static-seeding.ts` 未跟踪，与 B1.1/R.0 口径一致），严格 Vite 端口 `14275` + xlang mock `4180`。
2. **宿主负载**：全程超过 0.7/核门限（观测 1m loadavg 26–31 / 16 核），镜像三轮均 `--allow-loaded`（`loadGateOverride=true`，`loadSamples` 落盘）；负载对等待密集引擎的膨胀效应与 B1.1/B1.2 同向。
3. **漂移红口径**：全量 249 终局 223 passed / 26 failed / 0 timeout（exit=1 预存漂移红；R.0 221/28、B1.1 217/31），failed 构成逐轮漂移、非 infra 故障。
4. **跨窗口径**：G1 对 PW 的 PW 侧、G1 对 CY 整体、143 匹配子集 wall 均沿用 B1.1/B1.2 冻结测量，未在本轮重跑，已逐项标注；终局 G1 对 PW 为「PW 旧测 / Flux 新测」混合窗。
5. **write-baseline 双重实测与回退**：§6 如实记录（两次合并均产生离线必红代际 → 基线整体回退至 B1.3 代际，行使未完成）。
6. **浏览器**：两基准同系统 Chrome 158.0.8127.38；Cypress 16.4.0 pinned 仓外隔离、`per-spec-file` boot 模型（wall 含 spec 级 boot）与 `screenshotOnRunFailure`/`video` 对齐口径承 B1.2。
7. **收敛判定为「未收敛 + 改善方向」**：-8.67% 为改善但超阈值，升级裁决如实升级至 coordinator，不静默收敛、不静默追加轮次。

## 9. 结论

- 横切 3 门禁终局实测：**G1 / G2 / G3 / G4 对 Playwright 与 Cypress 双基线 8 项全部 PASS**；横切 9-③「全面超越」逐条核对无未达项。
- 横切 7 收敛：数据点 #2 = -8.67%（≥5%），**未收敛，升级裁决**（改善方向、无新优化手段，成因假设已列 §1）。
- ratchet：`--compare` 无回退 + 3 条 tightening 机会在案；基线行使因 merge 缺回退防护未能安全落地，已回退并留 coordinator 裁决。
