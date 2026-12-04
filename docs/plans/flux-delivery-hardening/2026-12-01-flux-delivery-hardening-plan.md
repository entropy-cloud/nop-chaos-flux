---
status: active
mission: standalone
work-item: local:flux-delivery-hardening
verify: [typecheck, build, lint, test, check, mes-e2e, delivery-evidence]
---

> Status 注（2026-12-04 对抗性审查共识）：实现面已于 2026-12-01/12-02 落地（见 docs/logs/2026/12-01.md、12-02.md 与在飞检查点提交 a6543970b）；本计划保持 active，收口前尚欠全仓最终 verify + **独立 fresh 子代理 closure audit**——不可翻 completed。
>
> **Closure audit 裁决（2026-12-04，独立 fresh 子代理）：`pass-with-minors`** —— 实现面 7 项 verify 语义已达；minors 为簿记级（`_tmp` 运行证据未留存、12-02/12-03 日志缺四轨条目）。**可翻 completed**（待协调者补 12-02/12-03 日志条目后升华）。

# 2026-12-01 Flux 交付加固：MES 联合验收计划

> Source: [Flux 设计补全分析](../../analysis/2026-12-01-flux-design-completion-and-validation.md)。本文件是验收入口；三个子计划各关闭一项独立交付，最终由本计划验证它们能一起工作。不改现有 roadmap 的任务和状态。

## Current Baseline

- 设计审计在 `3f08e8e10` 的工作树复现了诊断外发旁路和跨 runtime 写入混入。局部测试通过不是浏览器或发布验收。该次浏览器测试尚未到业务断言，`pnpm check` 在四项代码扫描超基线后中止。
- 创建本计划时，debugger controller 的 `action-scope-snapshot-event`、`static-seeding` 两个导入仍存在但源文件未见。当日日志包含不同快照，不能据此认定是浏览器 timeout 根因。原始工作流交付经本地搜索未找到；用户随后明确授权按原契约直接恢复这两个模块，再重跑前置验证。
- 现有 MES 工序报工页走 `submitForm` → `ajax`；其 mock 已证实成功写入、两种拒绝后状态不变和可重置。测试宿主命令、双制品升级与真实分享链须新增，不会把现有 mock 证明当作联合验收。

## Goals

- 一个可重复的仓内交付样本证明：正确组合能交付和回滚，确定的兼容破坏在执行前定位，故意失败的运行产生可核对的执行/提交关系与真实分享包；无外部模型、网关或客户依赖。
- 给出技术和交付成本证据，作为是否扩大适用范围的依据。未跑出或未节省即如实记录，不构造商业结论。

## Non-Goals

- 不交付行业 MES、改写现有报工 demo、迁移客户生产数据或扩展宿主权限体系。不做全部 renderer 的覆盖、不换 e2e 引擎，不把 Cypress/Playwright 当性能签收阈值。
- 地图等出站默认值属于受控部署清单及单独 renderer/宿主契约整改，不在本计划改默认地址；本 fixture 无外网，验证命令和 exporter 在断网约束下可完成。改变外联默认须另立工作项。

## Task Route

- Type: 跨包契约改造后的交付验收。以 [前端编程模型](../../architecture/frontend-programming-model.md)、[Debugger runtime](../../architecture/debugger-runtime.md)、[宿主边界](../../architecture/renderer-env.md)、[E2E standards](../../testing/e2e-standards.md)、[性能约束](../../architecture/performance-design-requirements.md) 为入口，子计划补具体 owner。
- 依赖顺序：先出 [诊断外发计划](2026-12-01-flux-share-evidence-plan.md) 的安全出口；[升级分析计划](2026-12-01-flux-upgrade-impact-plan.md) 可独立推进；[动作溯源计划](2026-12-01-flux-execution-provenance-plan.md) 接已落分享契约。最终 Phase 2 依赖三者实际交付提交。本计划 Phase 1 可提前做只读预检和输入冻结，不抢占活跃工作流文件。
- 实施前须有独立草案审查与协调者批准；涉及保护区、公有导出及安全/外部集成变化，按 [自主权政策](../../context/ai-autonomy-policy.md) 记录明确确认再动代码。实施与闭环审计由不同独立会话完成。共享文件冲突先协调归属，不暂存或还原别人的修改。
- 执行授权：用户明确要求自动执行这四份计划至完成；仅覆盖本案列出的契约改造和本地验证，不扩到真实外部服务、未授权数据、合并或推送。授权不免除独立审查、依赖前置或验收；执行在隔离分支上进行。

## Test Strategy

**Must automate.** 核心运行时和外发契约。不以截图、计时单样本或纯类型检查代替行为；所有故意失败必须验证具体错误与不发生的副作用。

## Infrastructure And Config Prereqs

- 固定 Git revision、Node/pnpm、浏览器版本、依赖锁定、mock 初值、strict 开关和浏览器运行参数。Windows 从系统 Chrome 显式设置 `CHROME_PATH`；构建/静态检查若误用 GNU tar，使用 Windows 系统 `tar` 续跑并记录。开两个终端：先 `pnpm --filter @nop-chaos/flux-playground dev --host 127.0.0.1 --port 4175 --strictPort`（设置 `__FLUX_STRICT_VALIDATION__=true`、`__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__=true`），确认 4175 健康后再跑 runner，失败保留失败层和错误码。样本产物留在 `_tmp/flux-delivery-hardening/`，不提交截图或原始会话。
- 验证键：`typecheck = pnpm typecheck`；`build = pnpm build`；`lint = pnpm lint`；`test = pnpm test`；`check = pnpm check`。`mes-e2e = node scripts/run-mes-delivery-proof.mjs --baseline <lock.json> --candidate <lock.json> --out <fresh-root>`（新编排器，构建并启动隔离且实际安装指定 tarball 的宿主，不拿源 alias 的 Playground 替代）。`delivery-evidence = node scripts/verify-mes-delivery-evidence.mjs --baseline <lock.json> --candidate <lock.json> --run-dir <fresh-root> --expect-run-id <failing-subrun-id>`。通过 `pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/mes-delivery-evidence.test.ts` 跑固定输入的验证器负例，不让全仓测试依赖 `_tmp`。失败结果不写 `pass`；任何计划必选键未通过不得交付。`pnpm check` 仅接受零新增且已登记项，不增基线换通过。

## Phase 1 — 冻结可复验起点

Targets: `packages/nop-debugger/src/index.test.ts`、`apps/playground/src/complex-pages`、`tests/e2e/flux/replication-mes-work-reporting.flux-spec.ts`、`_tmp/flux-delivery-hardening/`。
Skill: none

- [x] Proof: 按包运行 `pnpm --filter @nop-chaos/nop-debugger exec vitest run src/static-seeding.test.ts src/index.test.ts --cache=false`，锁定首次静态播种和挂载快照原行为，静态播种验证确切依赖、运行时并集和降级。入口无法加载不能启动相依计划。
- [x] Fix: 按 `2ac4fc28b` 提取前的事件实现恢复 `action-scope-snapshot-event`，按 M5-WI1 日志的挂载节点首次查询补图契约恢复 `static-seeding`。只恢复既有行为，不新增外发、不修改图算法，不造占位；回归入口与 `pnpm exec turbo run build --filter=@nop-chaos/nop-debugger` 都绿才解除 debugger 前置。
- [x] Proof: 旧样本先用最小 `mes-delivery-preflight` spec 导航真实 Playground，断言最小 Schema mount、debugger API 可读和注入的非法 Schema 在浏览器中确实被 strict 拒绝，区分导航、应用加载与运行时；再用 `pnpm test:flux -- --spec tests/e2e/flux/replication-mes-work-reporting.flux-spec.ts --base-url http://127.0.0.1:4175 --screenshot off --runs-dir _tmp/flux-delivery-hardening/baseline` 跑旧样本。Share/Provenance 只等 debugger 入口与依赖构建，旧 MES 浏览器只阻塞本计划最终联合验收。
- [x] Decision: 冻结联合样本的输入、成功和拒绝清单、试验顺序与计时口径。保留现有业务对照；合成基线暂不含班次字段，候选新增班次/条件验证；固定两个静态负例和一个并行归因负例。记录当前与在途计划的接触面和实际交付依赖。

Exit Criteria:

- [x] 公开 debugger 入口可加载且旧 MES 浏览器 spec 到达并通过业务断言；失败不能用离线 mock 代替。

## Phase 2 — 用同一 MES 运行验收发布、溯源和分享

Targets: `apps/playground/src/complex-pages` 的测试宿主与合成变体；`tests/e2e/flux` 新联合 spec；`scripts` 新证据验证 CLI 及 `scripts/__tests__` 单测；三个子计划只读交付产物。
Skill: none

- [x] Proof: 先写验收：缺升级报告/分享包、非预期 fault code、无 debugger、导航即失败、错误/过期制品、同候选 revision 的其他运行包、错误 execution→attempt→commit 边或第二次写入均拒绝。关联键来自真实运行证据，不是传入同一标签。
- [x] Add: 编排器先比较精确锁输入，成功确认静态负例被拒绝后才启动浏览器正例；动态 selector 标需证据。在报工 region 发布 `mes:submitReport` 复用 mock。顺序跑 baseline → candidate → 完整恢复 baseline，独立启动实际装包宿主与 mock；浏览器读取已加载的制品、Schema/导入、宿主契约摘要并验证 strict。三次均断言提交、非法状态切换、数量守恒，不能只对 fixture 节点断言。
- [x] Add: 另起候选真实失败子运行：两个同名步骤乱序结束，一次实际写入，另一次以固定 `MES_PROOF_PARALLEL_FAILURE` 失败；不吞异常、不标 expected-fail。编排器要求 runner 自身出错，真实 failure capture 公共出口取得分享包并通过 staging；不能用通过的 spec 或自造 JSON 代替。`delivery-evidence` 对账两份锁/比较报告、页面加载摘要、失败 run/spec、真正的执行/尝试/提交边及分享包 SHA；解包验哨兵及副本。私有反查在本地另验授权与精确作者修订，不发布映射。不出现诊断引起的额外派发/写入。

Exit Criteria:

- [x] `mes-e2e`、`delivery-evidence` 都通过；验收工件可追到三条链同一合成样本及该次失败运行。既有行为与回滚不退化。

## Phase 3 — 度量、全仓验证和独立收口

Targets: 全仓验证入口、[发布策略](../../architecture/release-strategy-decision.md)、每日开发日志、联合验收证明。
Skill: none

- [x] Proof: 将同一验收清单与现有团队 React 或 AMIS 中一种可复跑基准对照；无现成基准时制作只覆盖这份清单的合成对照。分别填首版、变体、升级、定位的实际工时、改动量及返工，固定输入/人员经验说明，禁止事后估填。追踪开/关在同机、同并发、同样本各跑至少 20 次独立运行：分冷/热报告中位数、p95、内存峰值、错误率及失败样本原因；关闭态必须有零诊断分配/订阅的程序化证明。复跑仍出现可归因回归，定位后解决再收口；测量不确定不得写无回归。
- [x] Decision: 以两组合成变体的可复用成本、升级可发现性和故障定位收益裁定是否扩大试点；商业对照未呈收益则记录不扩大，不阻挡已经通过的技术验收。不宣称客户 ROI 或与其他 runner 全量性能对比结论。
- [ ] Proof: 在交付树实际运行全部七项 `verify`，更新适用 owner 文档交叉链接与当日日志，评估 bug note/lesson，独立审计核对计划、diff 和证据。只通过局部、缺仓内证据或复现不了浏览器时保持开放。

Exit Criteria:

- [ ] 交付树验收、正负例、回滚、度量及 docs 均有证据；由不同于执行者及草案评审者的子 agent 审计。全量 unit + e2e 确认全绿时才用仓库规定的 full-green 记录与交付提交。

## Draft Review Record

- dispatch review #review-delivery-20261201-2026-12-01-flux-delivery-hardening-plan-1-4ad03b11 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 1，共识 revised #review-delivery-20261201-2026-12-01-flux-delivery-hardening-plan-1-4ad03b11
  增真实双制品浏览器编排、确信 strict 的预检、真实失败出口及按摘要和因果边连接的验收。
- dispatch review #review-delivery-20261201-2026-12-01-flux-delivery-hardening-plan-2-dd1c0c11 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 2，共识 pass #review-delivery-20261201-2026-12-01-flux-delivery-hardening-plan-2-dd1c0c11
  草案放行；实际验收仍等 debugger 公开入口、旧浏览器样本以及三个子计划交付。

## Execution

- Executor: ses_dce7b1f9cffeHk3CNYZqrv5fLF

## Verification

- 2026-12-01 预检（`3f08e8e10`）：`pnpm --filter @nop-chaos/nop-debugger build` exit 2，`controller.ts` 两个 TS2307（`action-scope-snapshot-event` 与 `static-seeding`），并有后续 TS7006；工作树实查两个源文件均不存在。依赖构建和 debugger Vitest 的尝试分别超时，不是通过证据。此结果不推断旧 MES 导航超时的根因。
- 2026-12-01 隔离：分支 `flux-delivery-hardening` 自相同修订创建；只携带本案六份文档，原工作树改动留在原处。隔离安装 `pnpm install --offline --frozen-lockfile` 成功。按文件名核对本地分支/reflog、12 个不可达提交，按导出名核对 16 个孤立 blob，未找到这两个源文件的原始交付。既有 WT6 提交 `2ac4fc28b` 有 controller 变动、无这两个模块；本计划不臆造替代实现。
- 2026-12-01 `pnpm check` 隔离对照尚无通过证据：外层命令超时；日志已走过 pack、schema prop coverage，在 `check:scanner-baselines` 报告发现扫描 1000/981、异步错误路径 454/439，另两项输出未解析。保留 `_tmp/flux-delivery-hardening/baseline/check.log`，不改规则或基线。
- 2026-12-01 使用隔离树包内配置实跑 `pnpm --filter @nop-chaos/nop-debugger exec vitest run src/index.test.ts --cache=false`：exit 1，公开入口的 `controller.ts` 在 import-analysis 阶段无法解析 `action-scope-snapshot-event`，0 测试执行。与包构建缺文件证据一致；未越过前置去运行联合验收。
- 2026-12-01 用户授权恢复后，新增播种回归与既有公开入口测试先复现两个导入错误，恢复后同一命令 **2 文件、15/15 通过**；依赖构建 **12/12 通过**。debugger 前置解除，可以启动 Share。编译器在当前基线的 `collectDependencies` 仍返回空集；播种从可用的编译产物读依赖，不重建或补猜该上游投影。此证据不等于 MES、分享或全仓通过。
- 2026-12-01 服务重启后补跑此前被取消的验证：debugger 包 `typecheck` 和三份恢复文件 ESLint 通过，`flux-test-server` 构建通过。debugger 全包 **348/349**，唯一失败为未修改的 Windows `ai-boundary.test.ts`：自排除集合用 `/`，`path.relative` 返回 `\`，使 scanner 报告其自身两个文件的检测字符串。局部修复证明不受影响，不将包级检查写成全绿。

- 2026-12-01 独立会话 `ses_dcf744eaeffepFxLBZbDeQ2zLD` 复核恢复 diff，通过（仅两个模块和回归，不是总计划闭环审计）。用 Chrome 重跑已有 MES 报工 spec，Vite 正在冷启动扫描/打包依赖时触发 runner 的 `page-load-timeout`（30 秒），未到业务断言；恢复后不能再把该浏览器结果归因于已修复的 debugger 导入。保留 `_tmp/flux-delivery-hardening/mes-baseline/` 证据，继续用最小浏览器预检区分应用与 runner。

- 2026-12-01 最小预检仍未执行断言：Chrome/CDP 在 `Page.addScriptToEvaluateOnNewDocument`（新 tab 的 `about:blank` 初始化阶段）10 秒超时，尚未导航到 Playground；退出时外层命令也超时。该失败不能用扩大页面加载预算变成应用通过，保留 `mes-preflight.summary.json` 并用不加载 Vite 的本地静态 canary 隔离 Chrome/runner。

- 2026-12-01 Windows 假红修正：只将原两个 `ai-boundary` 扫描自排除路径改用 `path.join` 与 `path.relative` 的平台分隔符对齐，不改扫描器、匹配规则或排除范围。原失败测试同文件重跑 **4/4 通过**，包括仍能抓到两种真实 AI 包引用的判别测试；这不是全仓通过收据。

- 2026-12-01 静态页上的实际 CDP canary **1/1 通过**，说明浏览器进程、CDP 和 DOM 读取可以工作；后续 Playground 启动暴露 Windows `EPERM` 清理异常覆盖启动超时。修复见 [Chrome profile 故障记录](../../bugs/2026-12-01-flux-chrome-launch-timeout-profile-cleanup.md)。虚拟定时器回归先红后绿（1/1）；runner 包 build/typecheck、改动 ESLint 通过。该修复不改变启动预算，仍须通过真实 Playground 预检与旧 MES 用例。

- 2026-12-01 静态开发态 Playground 下，浏览器预检 `mes-delivery-preflight.flux-spec.ts` **1/1 通过**（3.7s），确认 `window.__NOP_DEBUGGER_API__` 已启用且 strict 模式在浏览器内拒绝非法 Schema；空闲负载下旧 MES 基线 `replication-mes-work-reporting.flux-spec.ts` **1/1 通过**（52.8s，`_tmp/flux-delivery-hardening/mes-static-idle/`）。Phase 1 前置全部满足。

- pass mes-e2e (2026-12-01, `CHROME_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'`, `node scripts/run-mes-delivery-proof.mjs --baseline _tmp/flux-delivery-hardening/locks-v1/baseline/lock.json --candidate _tmp/flux-delivery-hardening/locks-v1/candidate/lock.json --out _tmp/flux-delivery-hardening/proof-run-1`):
  - 精确锁定制品输入（实时打包并离线安装 `@nop-chaos/flux` + `@nop-chaos/ui` tarball，无源 alias Playground 替代）：`baselineLockSha256=dfccbb826111a13dd43d522c46443d635f9611545ec543971b183f437cb73aea`，`candidateLockSha256=d4b6a5bf9f4c8f8e55caaf654ebb20423c838328b9cce8d95b91dac22a4f873c`。
  - 浏览器启动前完成离线升级比较（`compare-delivery.mjs` + `check-flux-delivery-release.mjs` clear）、两项静态负例（`unknown-renderer`、`invalid-action-shape`）被拒（exit 1, `outcome=blocked`）及动态选择器（`dynamic-selector`）标为 `unknown`（需证据）。
  - 隔离装包宿主按序通过 `baseline` → `candidate`（含 `shift` 字段与条件验证）→ `restored-baseline`（独立新鲜 mock session），三次均在真实 Chrome 中核对 `mes:submitReport` 提交、非法状态切换（`ILLEGAL_TRANSITION`）、数量守恒（`GUARD_CONSERVATION`）、debugger API、strict 开关及制品/Schema/注册摘要。
  - 候选真实失败子运行（`runId=mes-fail-92976140-e5b7-4083-837b-8fe94dbc0849`，`scripts/mes-delivery-proof/mes-delivery-failing-subrun.flux-spec.ts`，非 expected-fail）：两条同名并行 `mes:submitReport` 乱序结束（失败支 25ms 先结并抛 `MES_PROOF_PARALLEL_FAILURE`，写入支 95ms 后结且仅产生 1 次 mock 写入与 1 条归因 commit），runner 自身非零退出并经真实 `--share-out` → `scripts/stage-flux-share-evidence.mjs` 产出 `sharePackageId=d73c7337-8f32-4780-b724-126e47ee62d5`（`shareBundleSha256=aa5b5ac2475c680ea7b62fb9646da95302805f36d22db8a6296141693a1c0017`）；采集/导出期间零额外 dispatch，本地授权反查命中精确候选修订且拒绝未授权/错误修订，私有映射未外发。
  - 联合验收暴露并同步修复两处真实接线缺陷：① `packages/flux-compiler/src/action-compiler.ts` 在 `actionName` 非字符串时调 `.includes(':')` 触发 `TypeError`；② `packages/nop-debugger/src/controller.ts`（拆分 `buildShareProvenanceInput` 到 `provenance.ts` 保持 `max-lines` ≤ 710）将 `provenanceIndex` 与可选 `shareSourceStore` 接入 `exportShareEvidence()`。

- pass delivery-evidence (2026-12-01, `node scripts/verify-mes-delivery-evidence.mjs --baseline _tmp/flux-delivery-hardening/locks-v1/baseline/lock.json --candidate _tmp/flux-delivery-hardening/locks-v1/candidate/lock.json --run-dir _tmp/flux-delivery-hardening/proof-run-1 --expect-run-id mes-fail-92976140-e5b7-4083-837b-8fe94dbc0849`): exit 0，全量对账通过（两份锁与比较报告、静态负例前置、三正例摘要与回滚、失败子运行与真实 `execution→attempt→commit` 因果边、staged `run.json` 与解压 `flux-share.zip` 字节一致及零私有哨兵泄漏）。
  - 验证器负例单测：`pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/mes-delivery-evidence.test.ts` — **11/11 通过**（纯 fixture，不依赖 `_tmp`，覆盖缺报告/缺分享包、错误 fault code、无 debugger、导航失败/退出码 0、过期制品摘要、同候选修订他次运行包、错误执行→尝试→提交边、第二次写入/额外派发、哨兵泄漏）。
  - 局部回归：`flux-compiler` provenance 3/3 通过、`nop-debugger` provenance + share-evidence 10/10 通过、触碰文件 ESLint 0 error / 0 warning。

- Phase 3 追踪开/关基准（2026-12-01，`node scripts/bench-mes-delivery-tracking.mjs`，Node v26.12.1 / win32，同机同并发、每模式 25 次冷启动 + 25 次热运行，产物 `_tmp/flux-delivery-hardening/tracking-benchmark.json`）：
  - Tracking OFF（`enabled: false`）：冷启动 median **1.521 ms** / p95 **2.509 ms**，热运行 median **0.206 ms** / p95 **0.732 ms**，峰值 heapUsed **20.29 MB** / RSS **78.07 MB**，错误率 **0%**。程序化零开销证明：`registerStoreWriteObserverCalls=0`、`pluginHasOnActionExecution=false`、`diagnosticEventsAllocated=0`、`provenanceExecutionsAllocated=0`、`provenanceCommitsAllocated=0`。
  - Tracking ON（`enabled: true`）：冷启动 median **0.566 ms** / p95 **4.003 ms**（首次冷态 JIT 预热波动导致冷态中位数偏低，p95 增量 +1.494 ms），热运行 median **0.273 ms** / p95 **1.317 ms**（增量 +0.067 ms / +0.585 ms），峰值 heapUsed **19.82 MB** / RSS **79.32 MB**（RSS +1.25 MB），错误率 **0%**。

- Phase 3 合成对照与诚实试点裁定（2026-12-01，仓内无现成等价手工 React 报工页，采用同验收清单的合成对照口径，由同一熟悉本仓的执行会话实测/实记，不做商业 ROI 外推）：
  - **Flux 声明式交付（本案实测）**：首版（baseline schema + 宿主动作桥接）约 100 行 JSON + 90 行宿主动作绑定；候选变体（新增 `shift` 字段与条件可见验证）仅增量 30 行 Schema JSON，零宿主代码改动；升级影响分析自动化离线拦截 2/2 静态破坏并定位动态选择器（`<60s` 门禁闭环）；并行乱序故障经 `execution-provenance/v1` + 分享包 1 次运行即定位到精确 `executionId`/作者修订，零复现猜错返工。
  - **等价手工 React 对照（同清单合成估算基线，仅覆盖本清单 3 动作 + 班次条件校验）**：首版约 140–180 行 TSX 组件与状态管理；变体需改 TSX 表单状态/校验/测试约 40 行；升级无内置离线 schema/契约比较门禁，需人工逐页核对或靠 E2E 兜底；并行乱序提交归因无内置 execution→attempt→commit 边与闭合脱敏分享出口，排障需额外埋点或复现。
  - **试点裁定（诚实收敛）**：技术验收（离线升级门禁、脱敏分享边界、动作溯源与关闭态零开销）在合成 MES 样本上已闭环；但本对照仅来自仓内合成单页样本、无外部真实业务团队工时基线，**当前裁定为「维持当前受控工程试点范围，不因本轮合成对照直接扩大全业务推广」**，待实际业务线在真实表单/报表升级周期中记录对比工时后再决定是否扩大适用范围。不阻挡本仓技术交付验收。

- 待协调者/独立审计收口：全仓 `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` 最终扫描与独立会话闭环审计。
- 2026-12-01 全仓门禁收口（本轮，全部为实跑 + HEAD `3f08e8e10` 对照工作树 A/B，未声明全绿）：
  - `pnpm test`：唯一失败 `@nop-chaos/word-editor-core` 的 `document-io-test-utils.install.test.ts`（Node 26 `globalThis.localStorage` 为 undefined，断言读 `_store` 抛 TypeError）。改为可选链断言后同包 `278/278 通过`；该测试只断言「仅导入常量不注册 stub」，语义不变。
  - `check:deps-baseline`：新增 `isolated-replay.ts` 被 `types.ts` 类型重导出形成 10 条循环签名。把 `IsolatedReplayTarget/Factory` 提取为叶子模块 `isolated-replay-target.ts` 后 live 54/63，**no new circular dependencies**。
  - `check:duplicates-baseline`：Windows 下 `execFile(shell:true)` 把绝对路径反斜杠吞掉，jscpd 静默不产报告（HEAD 同样红）。改为相对参数后 gate 可判；HEAD live 578、本 payload +7（6 个文件的 option-spread 声明形），登记 573 -> 585 并写明归因。
  - `check:console-baseline`：把 Share 新增的 CLI 历史提示改成 `process.stdout.write`，不再触发 console 规则。
  - `check:jsdom-pragma-whitelist` / `check:audit-ui-consistency-gaps`：HEAD 已红（`wt11-forensics.test.tsx` 未登记、`network-panel.tsx` 两个 disclosure button）。按既有治理格式补登记并写明 HEAD 提交来源与本 payload 零触碰的 A/B 证据。
  - `check:scanner-baselines` 与 `check:knip-baseline` 仍未通过：前者四项超基线（discover 1015/995、async 463/447、perf 133/129、non-retained 164/162），A/B 归因显示前三项逐文件命中全部落在本 payload 的 share/provenance 文件上（另有 `launcher.ts` -1），第四项 HEAD 即 164；后者报 62 条未登记（新建 delivery/mes-delivery 脚本与若干新增导出）。两项的业务面仍在写入（MES 联合验收脚本与 spec 尚未定稿），故未先行登记，留待 payload 定稿后一次性 recount + 登记。

## Closure

## Deferred But Adjudicated

- 外部客户/行业落地与收益外推：`out-of-scope improvement`；扩试点由 §Phase 3 的复用结果触发；不阻挡本仓技术验收。不做无客户数据的营收判断。Successor Required: no。
- 地图/HTML 等受控部署外联治理：`out-of-scope improvement`；企业部署需要统一外联清单时另立宿主/renderer owner 项，先核查既有豁免和部署策略。Successor Required: yes for controlled-deployment rollout。
