---
status: active
mission: flux-runtime-performance
work-item: FW-12
verify: [typecheck, lint, test, check]
---

# 2026-12-28-fw12-kernel-dispatch-bench-plan FW-12：kernel 双后端派发微基准转正

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-12（2026-12-27 增量修订）；依据同日临时 vitest 基准（W1 精确订阅 ×2000 写 / W2 wildcard / W3 节点管线，signal vs stage-A 同序列 + 通知数等价校验，跑完已删）——FW-1 复测与 R 轮回归需要可复跑的 kernel 派发基准面。
> Related: `packages/flux-runtime/src/state-kernel/__tests__/kernel-cross-backend-differential.test.ts`（双后端同构负载装载先例，WI11 Phase 4）；`stage-a-kernel-replica.ts`（stage-A 复刻，Decision D1 载体）；FW-11 已交付的 `scripts/bench/m5-bench-*`（页面级基准面，与本 bench 互补——本 bench 量 kernel 层派发，m5 量页面端到端）；FW-1 复测 plan（本 bench 的消费方）。

## Current Baseline

- **临时基准已删**：2026-12-27 的 W1/W2/W3 双后端微基准以临时 vitest 文件承载，跑完即删，结论只落在 `docs/logs/2026/12-27.md`（W1 精确订阅 stage-A 61–126ms vs signal ~2ms，约 30–62×；W2 wildcard 20–60×；W3 节点管线 ~15% 噪声边缘，resolve 输出逐字节等价）。不可复跑。
- **可复用装载先例**：`kernel-cross-backend-differential.test.ts` 展示了完整装载方式——`createStateKernel()`（signal 缺省）+ `createStageAStateKernel()`（复刻直造）+ `createKernelScopeStore` + `createScopeRef` + node-runtime 文本插值管线（`createRendererRuntime` + schemaCompiler.compileNode + resolveNodeProps），双后端同序列 LCG 固定种子、通知数逐次等价校验。
- **vitest 面形状**：`packages/flux-runtime/vitest.config.ts` 经 `vitest.shared.ts` 只含 `**/*.{test,spec}.ts{,x}`——`*.bench.ts` 命名天然不进默认门（已核实 vitest.shared.ts:38）。包内已有 `vitest.stryker.config.ts` 独立 config 先例。
- **root/package scripts**：root 有 `bench:flux-cli`（scripts/bench 面）与 `bench:m5`（FW-11）；`packages/flux-runtime` scripts 仅 `test`。无 kernel 层 bench 面。
- **gap**：kernel 派发性能无任何可复跑取数面；FW-1 复测（订阅索引残余收益复核）与 R 轮回归以其为前置。

## Goals

- Test Strategy tier: **Must automate**（先红后绿单测 + 通知等价守卫——Phase 1 core 单测与 Phase 2 等价破坏红证据承载）。

- W1/W2/W3 双后端微基准固化为 `packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts`（`*.bench.ts` 命名，零默认门侵入），经独立 `vitest.bench.config.ts` 以 `pnpm bench:kernel-dispatch`（包级 + root 转发）复跑。
- 基准自带**等价守卫**：双后端同随机序列（LCG 固定种子）+ 通知数逐次等价断言——数字只在等价成立时输出（P8 纪律：噪声窗 load 采样 + JSON 落盘含 loadAverage/isContractWindow，复用 FW-11 `scripts/bench/lib/load-window.mjs`）。
- workload 构建器与摘要逻辑入可单测的纯模块（`kernel-dispatch-bench-core.ts`），核心逻辑进默认 test 门（先红后绿）。
- 数字为**研究性取数面**，不绑定任何 10x 达标宣称（Human Gate 1 未签核面不动）。

## Non-Goals

- FW-1 订阅索引实现变更（bench 只测量，不优化）。
- `kernel-cross-backend-differential.test.ts` 等既有测试改动（只读复用其装载方式）。
- 页面级基准（FW-11 m5-bench 已承载）与 CLI 基准（flux-cli-perf-harness）。
- stage-A 复刻的语义增强（复刻按现状使用；其 recheckCalls 桩缺失等披露沿用 12-27 口径注记）。
- CI 门禁接入 / 基线 ratchet（bench 默认不进任何门；是否设 kernel 派发基线由后继 FW-1 复测 plan 裁决）。

## Task Route

- Type: `implementation-only change`（包内 bench 面 + config + scripts + 纯逻辑单测，无产品行为变更）
- Owner Docs: `docs/architecture/performance-design-requirements.md`（M5-prereq dated-note 旁补一行 kernel 层 bench 面指注，语义零改动）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部服务/端口/浏览器依赖；bench 为进程内 vitest 运行（node environment），复用 flux-runtime 包内既装依赖。
- load 采样沿用 `uptime` 解析（`scripts/bench/lib/load-window.mjs` 以相对路径 import —— 跨目录 import repo 根 scripts 的可行性需 executor 核实；若包内 import 越界（dep-cruiser / knip 边界），把 `readLoadAverage`/`isContractWindow` 的最小副本落 bench-core 并注明 FW-11 为规范源，避免包边界违规。此为拟制 Decision，executor 复核后落字）。
- bench 输出默认 `_tmp/fw12-kernel-dispatch-bench.json`（`--out` 参数化；`_tmp` 为 gitignored 临时目录，产线文件不落 repo 跟踪面）。

## Phase 1 — bench-core 纯逻辑模块与单测（先红后绿）

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.ts`, `packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.test.ts`
Skill: none

- [x] Add: `kernel-dispatch-bench-core.ts` 纯逻辑——`lcgSequence(seed, count)`（固定种子随机键序列，可复现）、`buildWorkloads()`（W1 = 400 record keys + 200 精确路径订阅者 × 2000 写；W2 = 同写序列 × wildcard 单订阅；W3 = node-runtime 文本插值管线 ×500 写（12-27 口径，保证 before 复录可比）——只构造参数与序列，真实 kernel 装载归 bench 文件）、`summarizeRuns(samples)`（min / median / 通知数等价校验结果）、`judgeLoadWindow`（若 Decision 判定副本方案则在此实现并注明 FW-11 规范源）。落地为 `isContractWindow`/`parseLoadAverage`（FW-11 规范源注明，Decision 见 Phase 2）。
- [x] Proof: `kernel-dispatch-bench-core.test.ts` 先红（模块未实现时失败）后绿——覆盖：LCG 序列确定性（同 seed 同序列、跨实例一致）、workload 参数合同（订阅数/写数/键数）、summarizeRuns 的 min/median 与通知数不等价时的 fail 标记、负载窗判定边界。`pnpm --filter @nop-chaos/flux-runtime test -- kernel-dispatch-bench-core` 全绿（11 tests）。

Exit Criteria:

- [x] core 模块进默认 test 门（`*.test.ts` 命名），bench 本体不在默认门（`*.bench.ts` 不匹配 include——Proof: `pnpm --filter @nop-chaos/flux-runtime test` 全绿且不执行 bench 文件）。
- [x] No owner-doc update required（本 Phase 纯逻辑；owner doc 注记归 Phase 2 统一落）。

## Phase 2 — bench 本体、运行面与文档注记

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts`, `packages/flux-runtime/vitest.bench.config.ts`, `packages/flux-runtime/package.json`, `package.json`, `docs/architecture/performance-design-requirements.md`
Skill: none

- [x] Add: `kernel-dispatch.bench.ts` —— 三 workload 双后端（signal 缺省 + stage-A 复刻）同序列执行，装载方式对齐 differential test 先例；每 workload 每 backend 采样 5 次取中位（12-27 口径）；通知数逐次等价断言（不等价 → bench 失败退出，不输出数字）；load 采样落 JSON（含 loadAverage/isContractWindow，复用或最小副本 load-window 逻辑）；输出 JSON（`--out` 经环境变量 `KERNEL_DISPATCH_BENCH_OUT` 透传——vitest run 传参限制下用 env 透传，`--out` 语义在 root script 文档化）+ 终端摘要表（W1/W2/W3 × 双后端 ms 中位 + 比值，P8 措辞：只报逐 workload 比值，禁"整体快 N 倍"）。
- [x] Add: `vitest.bench.config.ts`（复用 createSharedVitestConfig，include 仅 `**/*.bench.ts`，environment node）+ `packages/flux-runtime/package.json` script `"bench:kernel-dispatch"` + root `package.json` 转发 script。
- [x] Proof: `pnpm bench:kernel-dispatch` 真跑一次（输出落 `_tmp/fw12-kernel-dispatch-bench.json`）——三 workload 双后端数字产出、等价守卫通过、退出码 0；红绿判别：人为破坏通知等价（临时改动单侧计数）时 bench 失败退出非零（红证据留 logs，改后还原）。
- [x] Proof: 默认门零侵入——`pnpm --filter @nop-chaos/flux-runtime test` 全绿且不含 bench 文件；`pnpm check` 全链 exit 0 零新增红（重点盯 dep-cruiser/knip 对跨目录 import 或新 config 的命中；若有基线漂移按 dated-note 契约登记）。
- [x] Add: `docs/architecture/performance-design-requirements.md` §M5-prereq 附近 dated-note 一行：kernel 层派发微基准面 `pnpm bench:kernel-dispatch`（FW-12，2026-12-28），与 m5 页面面互补，研究性口径不绑达标宣称。
- [x] Decision: record-note 评估（预期无 bug note / 无 lesson；结论落 closure log）。Decision 已复核：load-window 取 bench-core 最小副本（`isContractWindow`/`parseLoadAverage`，FW-11 规范源注明）——flux-runtime 包 tsconfig 无 @types/node、`allowJs:false`，跨目录 import repo 根 scripts 的 .mjs 无法过包内 typecheck/lint 面。

Exit Criteria:

- [x] `pnpm bench:kernel-dispatch` 单命令可复跑（fresh checkout 冷启动可用：config/script/依赖全部在库）。
- [x] 等价守卫生效：通知数不等价时 bench 非零退出（先红后绿证据落 logs）。
- [x] `docs/logs/2026/12-28.md` 增补 FW-12 收口条目（由 coordinator 在 closure 阶段落字，executor 留待办注记即可）。

## Execution

- Executor: fw12-exec

## Draft Review Record

- dispatch review #review-fw12-20261228-1-c5d92e17 to fw12-review
- 2026-12-28：iteration 1，共识 pass #review-fw12-20261228-1-c5d92e17
  - 全锚点对照 live repo 核实（differential 装载面 / stage-a 复刻导出+import 注册 / vitest.shared include `*.bench.ts` 零默认门侵入 / stryker config 先例 / 12-27 log 数字逐字一致）。3 条非阻塞修订已采纳落字：①W3 钉死 ×500 写（12-27 口径可比）；②输出文件名统一 `_tmp/fw12-kernel-dispatch-bench.json`；③补 Test Strategy tier 行。提示项：bench config 复用 createSharedVitestConfig 时注意 root/cwd pin（stryker 注释先例 P1-MA4.1-009）。

## Verification

- payload 52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32 base=fd8794670e32fce12e806c36d09f63a69fed1f14 paths=["docs/architecture/performance-design-requirements.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw12-kernel-dispatch-bench-plan.md","package.json","packages/flux-runtime/package.json","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.test.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch-bench-core.ts","packages/flux-runtime/src/state-kernel/__tests__/kernel-dispatch.bench.ts","packages/flux-runtime/vitest.bench.config.ts"]
- pass typecheck fw12-20261228-coord exit=0 payload=52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32
- pass lint fw12-20261228-coord exit=0 payload=52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32
- pass test fw12-20261228-coord exit=0 payload=52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32
- pass check fw12-20261228-coord exit=0 payload=52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32
- coordinator 复跑口径（工作树含并行会话已独立提交的 flux-test-server 修复 fd8794670，非本 payload 路径）：typecheck/lint/test/check 全 exit 0，零新增红。

- Phase 1 RED evidence：`vitest run kernel-dispatch-bench-core` 模块未实现时 `Test Files 1 failed (1)`（cannot resolve `./kernel-dispatch-bench-core.js`）；GREEN：11 tests passed。
- 等价守卫 RED evidence：临时给 stage-A 侧计数 push 哨兵 → bench exit 1（`W1/W2 notification counts diverged`，3 tests failed）；还原后 exit 0。
- `pnpm bench:kernel-dispatch` exit 0，输出 `_tmp/fw12-kernel-dispatch-bench.json`（load 12.39 contract window）：W1 signal 1.05ms / stage-A 29.90ms（28.4x）；W2 0.78 / 28.02（35.8x）；W3 2.07 / 1.93（1.07x inv）。P8 逐 workload 比值口径。
- 默认门零侵入：`pnpm --filter @nop-chaos/flux-runtime test` 182 files / 1817 tests 全绿，bench 文件未被执行（log 仅命中 bench-core 单测）。
- Gates：`pnpm typecheck`=0、`pnpm lint`=0、`pnpm test`=0、`pnpm check`=0（knip 曾命中 3 个未消费 exported types，改包内非导出 interface 后零新增红；无基线漂移登记）。

## Closure

- dispatch audit #audit-fw12-20261228-1-3ab71f04 to fw12-audit
- accepted #audit-fw12-20261228-1-3ab71f04 closure audit pass——七轴全对照 live tree 亲验：bench 本体/守卫/运行面（等价守卫 fail 语义、P8 无整体倍数宣称面、bench config root pin）、零默认门侵入（vitest list 实证 bench 文件不在默认门）、复刻装载面与 differential 先例一致、core 11 用例非空洞、owner doc dated-note 纯增量、docs/logs/2026/12-28.md 收口条目与 roadmap tick 在位、\_tmp JSON 数字与 Verification 行逐项吻合（审计员独立复跑 flux-runtime 包级 182 files/1817 tests 全绿）；import-boundary Decision 有据；record-note 无 bug note/无 lesson 同意；payload=52ac07c291ddaa8fd26e65ed8f467615018f192844c855f68e7f52502f2e2d32 ownership=whole-files

## Deferred But Adjudicated
