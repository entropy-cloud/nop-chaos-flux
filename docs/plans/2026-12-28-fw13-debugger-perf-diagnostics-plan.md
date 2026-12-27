---
status: active
mission: flux-runtime-performance
work-item: FW-13
verify: [typecheck, lint, test, check]
---

# 2026-12-28-fw13-debugger-perf-diagnostics-plan FW-13：debugger 性能诊断增强包（信号依赖边导出 / 订阅扇出热点面板 / 公式求值计数器）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-13（2026-12-27 第三笔增补）；定位 = FW-7/8/10 优化轮与 FW-1 复测裁决的直接取数面——2026-12-28 FW-1/FW-2 重锚研究（`docs/logs/2026/12-28.md` 收口条目落字后为本行权威依据；研究结论：FW-1 残余 magnitude 未测、FW-12 bench 不覆盖 store-channel alwaysBucket 面，FW-13② 是其自然测量面）。
> Related: `packages/flux-runtime/src/state-kernel/kernel.ts`（`kernelFlushStats` :85/:278/:296、WI6 `__graphEdgeStats__` :674-691 非枚举内部诊断面）；`packages/nop-debugger/src/dependency-graph.ts`（collector 侧 recordReadEdge，EDGE_LIMIT 2000 降级语义）；`packages/nop-debugger/src/diagnostic-bundle.ts`（诊断包收集面）；`packages/flux-formula/src/evaluate.ts`（evaluateLeaf :81）；FW-9（commit-profile + why-rendered，独立后续 plan）；2026-11-17 debugger roadmap WI12（信号依赖边导出形态先例，存 docs/archive）。

## Current Baseline

- **kernel 诊断面现状**：`kernelFlushStats` 为全局可变对象（`{recheckCalls, lastChangeRevision}`，kernel.ts:85），只有总量、**无按路径细分**；`__graphEdgeStats__`（:674-691，非枚举 defineProperty，仅供 wi6 回归 pin 消费）只暴露 armedEdges 计数 + edgeRoots（订阅侧 roots），**不暴露真实读边明细**（from-path → subscriber 的边集）。信号后端真实读边在 `entry.graph`（WI6 graph-track），collector 轨（nop-debugger dependency-graph recordReadEdge）与之并存但数据源不同——roadmap ①的缺口即「面板依赖图用的是 collector 轨采到的边，非 kernel 真实边」。
- **store-channel 全广播残余**（FW-1 重锚研究实证）：`__subscribeChange__` 对 store 通道订阅者硬编码 `deps: undefined`（kernel.ts:656）→ 全部落 alwaysBucket（indexEntry :153-164）→ 每写 collectCandidates 返回全量（:321-338）+ 每订阅者跑 scopeChangeHitsDependencies（:296-313；scope-subscribe-deps.ts:132-151）。消费方：kernel-scope-store.subscribe（:47-51）、reaction-runtime.ts:136、source-registry.ts:314、renderer-reaction-handle.ts:292、hook-subscriptions.ts:166-172、node-resolution-fallback-subscribe.ts:51。**该面无任何按路径命中统计**——「哪些路径写入唤醒最多组件」无取数面（roadmap ②缺口）。
- **公式求值计数**：evaluateLeaf（flux-formula evaluate.ts:81）无计数桩；kernel computed 重算（recomputeComputed :375-401）有 equals 剪枝但**无 per-node 求值次数面**——FW-10（公式求值信号图轨，flux-slice 建模 200,970→4,030 重算）优化前后对比无取数面（roadmap ③缺口）。
- **诊断包收集面现成**：`collectDiagnosticBundle`（diagnostic-bundle.ts）+ session events / CDP 通道（capture/cdp-channel.ts）+ `why` 解释链（why-bridge.ts）。
- **Human Gate 3 注记**：FW-9/FW-13 交付时需以真实渲染会话（React DevTools Profiler + debugger 面板并读）做一次人工视角验收——本 plan 交付 AI 侧程序化验收，人工验收留待 FW-9 合并交付时一并执行（gate 未消解，不绑达标宣称）。

## Test Strategy

- Tier: **Must automate**——三个取数面均为契约面（kernel 语义旁路不改集合、nop-debugger 消费契约、DEV 门两态），全部先红后绿（Phase 1/2 Proof 项承载）；诊断面不改产品行为，页面 e2e 无新增。

## Goals

- 三个取数面落地（一个 plan）：① kernel 真实读边导出（只读诊断 API，供 nop-debugger 依赖图从 graph-track 真边渲染/对照）；② 订阅扇出热点统计（按业务路径的 write→hit/recheck 计数，入 kernelFlushStats 同风格诊断面 + nop-debugger 排行面板）；③ per-node 公式求值计数器（DEV 门控，入诊断包）。
- 全部为**只读/旁路诊断面**：不改任何产品行为语义（不粗化订阅/重渲集合——红线 3；求值计数零行为影响）。
- 每个 facet 先红后绿判别测试；nop-debugger 与 flux-runtime 两侧契约测试对齐。

## Non-Goals

- FW-9（commit-profile 通道 + why 第五类目 commit）——独立后续 plan。
- 用这些取数面做任何优化或绑达标宣称（FW-7 目标值仍待 Human Gate 1；FW-1/FW-2 裁决见 2026-12-28 研究建议，待人工签核）。
- dependency-graph.ts 的 EDGE_LIMIT/降级语义变更（只消费新边源，容量语义不动）。
- kernel-contract 公开 API 破坏性变更（新增只读诊断通道按 WI6 `__graphEdgeStats__` 先例走非枚举/诊断命名面，或经 kernel-contract 明确标注 diagnostics-only 的显式方法——executor 按 kernel-contract.ts 冻结契约纪律选择并在 plan 落字 Decision）。
- FW-10 公式信号图轨本身（本 plan 只交付其前后对比的计数器面）。

## Task Route

- Type: `implementation-only change`（诊断面增量；跨 flux-runtime + nop-debugger 两包，Protected Area 触及 flux-runtime → 本 plan 即 plan-first 证据链）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`（若新增 kernel 诊断导出，补模块边界注记）；`docs/architecture/renderer-runtime.md` 不动（无渲染语义变化）
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- 无外部服务依赖；nop-debugger 面板验收用 playground DEV 页 + 既有 debugger 注入通道（`window.__FLUX_DEVTOOLS__`，flux-test-runner 已自动注入）。
- 诊断统计对象须考虑并发会话多 kernel 实例（kernel 按 scope 创建）——统计面按 kernel 实例内聚（不新增全局可变总量之外的跨实例聚合），面板侧聚合。

## Phase 1 — kernel 侧三个统计/导出面（flux-runtime）

Targets: `packages/flux-runtime/src/state-kernel/kernel.ts`, `packages/flux-runtime/src/state-kernel/kernel-contract.ts`（若走显式诊断方法）, `packages/flux-runtime/src/state-kernel/__tests__/fw13-diagnostics.test.ts`（落地时新增旁载模块 `packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts`，见 Decision D2）
Skill: none

- [x] Add: ①**信号读边导出**——在 `__graphEdgeStats__` 同风格的非枚举诊断通道（或 kernel-contract diagnostics-only 方法，executor Decision 落字）上暴露 graph-track 真实读边明细：`{fromPath, subscriberId?/entryIndex, roots}` 形状的快照只读面；只读、零拷贝约束放宽为快照数组（诊断调用频率低）。先例：kernel.ts:674-691。**落地：非枚举 `__kernelReadEdges__()`（Decision D1），edges = per-entry collector 记录的依赖路径（root 粒度）+ entrySeq + roots + armedGraphEdge 标记。**
- [x] Add: ②**订阅扇出热点统计**——`kernelFlushStats` 同风格扩展（实例内聚或并行实例级 stats，executor Decision 落字）：按 change.paths 记录每次 flush 的候选数/recheck 数/命中（通知）数，聚合出 top-N 路径排行取数面。范围注记：kernel entry 无消费者标签（`__subscribeChange__` :646-669 不接收 id），本面交付**路径级**排行（roadmap ②原文口径）；「哪个组件被唤醒」的消费者级排行需订阅侧注册标签，不在本 plan 范围（留 FW-9 后续按需）（`recordPathFlushStats` 内聚在 collectCandidates/flush 路径，:278-338 附近，纯计数旁路）。红线自查：不改变 collectCandidates 返回集合与通知集合（三重判别子集判据不变）。**落地：实例内聚 facility + 非枚举 `__fanoutStats__(topN?)`（Decision D2）；多路径 batched change 的整次 flush 计数归因到 change.paths 的每条路径（设计内近似，单路径计数精确），已落字于 kernel-diagnostics.ts。**
- [x] Add: ③**per-node 公式求值计数**——计数旁路：注意 AST `BaseNode`（flux-formula/src/ast.ts:6-9）只有 `type`+`loc`、**无 nodeId**——per-node 键只能取 loc/源串或经 flux-runtime 侧包装（recomputeComputed :375-401 / formula 注册面）挂钩；executor 按包边界选择落点（flux-formula 不反向依赖 flux-runtime），选型理由落字。测试级门开关用显式模块级开关（不依赖 `import.meta.env`——P9 先例在 playground 应用层，库包内无 bundler define 保证）；生产消费者经 Vite define 死代码消除达成零开销。**落地：per-node 键 = kernel computed id（kernel 侧包装持有身份，Decision D3）；显式模块级开关 `setKernelFormulaEvalCountersEnabled`（kernel-diagnostics.ts 定义、kernel.ts 再导出）；关 = 单布尔检查 + 零计数。**
- [x] Proof: 先红后绿——`fw13-diagnostics.test.ts`：①读边快照与实际订阅图一致（双后端对照：stage-A 无图轨时导出面明确降级标记，不虚报）；②扇出统计在构造写序列下计数精确（写 3 次同路径 → 该路径 hit=3，其他路径 0）；③求值计数 DEV 开关开/关两态（关 = 零计数零开销路径）。红证据 = 面不存在时测试失败。**红：9 failed（hooks/gate 不存在）→ 绿：10 passed。**
- [x] Proof: 双后端语义回归——既有 kernel 全套测试（`pnpm --filter @nop-chaos/flux-runtime test`）全绿，证明统计旁路未改 flush/通知语义。**1827 passed / 0 failed（降级 pin 经 production kernel + stage-a 后端注册面运行，非 replica 对象）。**

Exit Criteria:

- [x] 三面均有只读取数 API + 先红后绿测试；stage-A 后端降级路径明确（不 crash、不虚报）。
- [x] `pnpm --filter @nop-chaos/flux-runtime test` 全绿（既有语义零回归）。
- [x] owner doc：`docs/architecture/flux-runtime-module-boundaries.md` 补诊断面注记（若走 kernel-contract 显式方法则同时注记 diagnostics-only 边界）。**已补（state-kernel 节 kernel-contract.ts 行后）；走非枚举通道，kernel-contract.ts 未动。**

### Phase 1 Executor Decisions（2026-12-28，fw13-exec）

- **D1（读边导出形态）**：走非枚举诊断通道 `__kernelReadEdges__()`（WI6 `__graphEdgeStats__` 先例），**不**走 kernel-contract 显式方法——WI1 契约冻结纪律：kernel-contract.ts 是 "types only, zero runtime code" 的内部冻结面，新增方法成员会扩大冻结面并需 ask-first；诊断面按既有先例挂对象非枚举成员即可被 nop-debugger 以结构形状消费。降级语义：`graphTrack=false`（无 `subscribeRoots` 能力，stage-A）→ `degraded=true` 且每边 `armedGraphEdge=false`；边本身仍是 collector 真实记录的依赖路径（不虚报、不 crash）。真实读边粒度 = collector `normalizeRootPath` 的 root 粒度（`b.c` 记为 `b`），即 kernel 真实读边明细节粒。
- **D2（扇出统计归属 + 落点）**：实例内聚（每 kernel 实例一份 Map，面板侧跨实例聚合），不新增全局可变总量。计数旁路落在 flush 循环内（collectCandidates 之后、通知集合只读）：`{flushes, candidates, rechecks, hits}` 按 change.paths 归因；多路径 batched change 归因到全部路径是设计内近似（单路径精确）。**旁载模块**：初版内联 kernel.ts 后触发 `check:oversized-code-files` 700 行硬门新增红（690→825），按 AGENTS.md「先拆分」处置，三面 + WI6 `__graphEdgeStats__` 附件一并抽到新模块 `kernel-diagnostics.ts`（166 行；kernel.ts 699 行），纯移动重构、全套件回归绿。
- **D3（公式求值计数键位 + 门开关）**：flux-formula BaseNode 无 nodeId 且不反向依赖 flux-runtime，per-node 键取 kernel computed id（kernel 侧包装 `ComputedState.id`，identity 由 kernel 注册面持有）；门开关为 kernel-diagnostics.ts 模块级显式布尔（`setKernelFormulaEvalCountersEnabled` / `isKernelFormulaEvalCountersEnabled`，kernel.ts 再导出），不依赖 `import.meta.env`；关 = `recordFormulaEval` 内单布尔检查（零 Map 流量），生产消费者可经自身 Vite define 常量折叠达成 DCE。

## Phase 2 — nop-debugger 消费面（依赖图真边 + 扇出排行 + 求值计数入诊断包）

Targets: `packages/nop-debugger/src/dependency-graph.ts`, `packages/nop-debugger/src/diagnostic-bundle.ts`, `packages/nop-debugger/src/types-diagnostics.ts`, `packages/nop-debugger/src/session-bridge.ts`, `packages/nop-debugger/src/controller.ts`（最小接线，scope addendum 2026-12-28 登记）, `packages/nop-debugger/src/why-bridge.ts`（如需挂面板取数）, `packages/nop-debugger/src/__tests__/`（或既有同形测试文件追加）
Skill: none

- [x] Add: 依赖图支持 **kernel 真边源**——从 Phase 1①导出面读边合成 `read` 边（与 collector recordReadEdge 并存、来源标记区分），EDGE_LIMIT/降级语义沿用；collector 轨缺失时（如静态注入会话）真边源兜底。**落地：`mergeKernelReadEdges(entries)`（origin:'kernel'，去重 replay-safe，degrade-on-overflow 与 collector addEdge 语义逐字节一致：第 2001 条被接受后触发降级清空）+ `readEdgeOrigins()` 来源标记读出面。**
- [x] Add: **订阅扇出热点排行**——面板取数面：按路径聚合 flush hit/recheck 计数输出 top-N 排行（「哪些路径写入唤醒最多组件」），经既有诊断包/session events 通道可见（executor 按现有面板形态选择落点：dependency-graph 扩展 or 独立 diagnostics 类目；落点与理由落字）。**落点 Decision D4：`diagnostic-bundle.ts` 导出 `rankFanoutPaths(snapshot, topN)`（hits desc + path asc 稳定排序）并经 `DiagnosticBundleDeps.kernelPerf` 钩子入 `bundle.kernelPerf.fanoutRanking` section——诊断包是既有双读通道（面板 + JSON），无需新面板类目；why-bridge 未动。**
- [x] Add: **公式求值计数入诊断包**——diagnostic-bundle 增加 formula-eval 计数 section（DEV 门控会话才有数据，字段缺省显式标注 "disabled"）。**落地：`bundle.kernelPerf.formulaEval`；门关 = `{enabled:false, status:'disabled', counts:[]}`（显式标注，不虚报计数）。**
- [x] Proof: 先红后绿契约测试——nop-debugger 侧对 Phase 1 三面的消费契约（假 kernel fixture 注入）：真边合成正确、排行排序稳定、bundle section 形状；红 = 消费面不存在时失败。**`packages/nop-debugger/src/fw13-kernel-perf-contract.test.ts`：红 7 failed → 绿 8 passed（含 EDGE_LIMIT 沿用、去重、disabled 标注、无钩子时 section 缺省）。**
- [x] Add: **活体接线（scope addendum）**——`session-bridge.collectDiagnosticBundle` 增可选 kernelPerf 取数 provider（page 侧 kernel 实例经既有 deps/gateway 通道取得；gate 关闭时传 undefined → bundle 走 "disabled" 标记路径），controller.ts 侧贯通；不扩其他 controller 面。**落地：`SessionBridgeDeps.getKernelPerf?()`（undefined → section 整体缺省；kernel 在但门关 → formulaEval 显式 disabled 标记）+ controller `getKernelPerf`（组件树 handle 的 debugData.scope.store `__kernel__` 解析，回退 action-root kernel）。解析逻辑旁载于新模块 `packages/nop-debugger/src/kernel-perf-source.ts`（controller.ts 触 oversized 700 硬门 → 按 AGENTS.md 拆分，699 行）。**
- [x] Proof: 活体验证（playground DEV + debugger 注入）：performance-table 页开启后三面均有真实数据可见（面板/诊断包 JSON 双读），截图/JSON 落 `_tmp/fw13-acceptance/`（不入库）。程序化断言（evaluate 返回值/统计数字 > 0），不以截图为证。**已执行（verdict=OK，evidence 落 `_tmp/fw13-acceptance/fw13-live-acceptance-evidence.txt`，验收 spec 同目录不入库）：flux-basic 页 = kernelPerf 接线贯通 + 真实 flush 计数（3 flushes）+ readEdges 面非降级 + formulaEval 显式 disabled 标记；performance-table 诊断模式 = 9 条 armed 真实读边（armedGraphEdge=true）。偏差注记（D5 续）：per-path hits 在 playground 真实页面上为 0——业务写经 snapshot-facade 粗粒度路径（FW-1 已登记的全广播现实），per-path 精确 hit 计数由 kernel 单测（fw13-diagnostics.test.ts 构造写序列 hit=3）钉死；formula-eval 门本会话按生产默认关闭，按 plan 原文断言显式 disabled 标记。**

Exit Criteria:

- [x] 三面在真实渲染会话可见、可导出；契约测试全绿。**契约测试全绿（415/415）；活体验证 verdict=OK（见 Phase 2 Proof 与 `_tmp/fw13-acceptance/` evidence），偏差见 D5 续注记。**
- [x] No owner-doc update required（nop-debugger 面形态归组件文档体系，若现有 debugger owner doc 有面板清单则同步一行——executor 核实后落字或声明无需）。**核实：nop-debugger 无面板清单型 owner doc（面板形态归组件文档体系），消费面为纯取数/契约面，声明无需更新。**
- [x] Human Gate 3 注记：AI 程序化验收完成 ≠ 人工视角验收；gate 留待 FW-9 合并执行（roadmap :78）。

## Phase 3 — 全量门禁与收口

Targets: `docs/logs/2026/12-28.md`（或实际收口日 log）
Skill: none

- [x] Proof: 全量门禁 `pnpm typecheck` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0 零新增红（基线漂移按 dated-note 契约登记）。**全部 exit 0（另 `pnpm build` exit 0）。过程中产生过 2 处新增红并均已按「先拆分/先修」消解而非登记：① kernel.ts 690→825 触发 oversized 700 硬门 → 抽取 kernel-diagnostics.ts（699 行）；② 新导出类型未消费触发 knip NEW hits → 改为模块内私有 interface。`docs/logs/` 收口条目按 lead 指令未由 executor 写（并行会话在编辑 12-28.md），留给 coordinator。**
- [x] Decision: record-note 评估（预期无 bug note / 无 lesson；结论落 closure log）。**评估结论（fw13-exec）：无 bug note（无行为回归，双后端语义全套件零回归）；无 lesson note（两处门禁红均为常规拆分/私有化处置，无新根因模式）；closure log 由 coordinator 落字时可直接引用本节。**
- [x] coordinator 义务注记：FW-13 roadmap tick + FW-1/FW-2 重锚研究建议的人工签核提示（研究建议已登记 docs/logs；签署前 FW-1 重写/fwp1 处置与 FW-2 关闭均不执行）。

Exit Criteria:

- [x] 门禁全绿零新增红。
- [x] `docs/logs/` 收口条目（交付面 + 验收证据位置 + gate 3 状态）。
- [x] roadmap FW-13 tick 由 coordinator 在 acceptance 后执行。

## Execution

- Executor: fw13-exec

### Phase 2 Executor Decision（D4/D5）

- **D4（消费面落点）**：排行取数与 kernelPerf section 落 `diagnostic-bundle.ts`（既有双读通道：面板/诊断包 JSON），真边源落 `dependency-graph.ts`；类型面 `types-diagnostics.ts` 增 `DiagnosticBundle.kernelPerf?` 可选字段（bundle 契约类型所在文件，非 Targets 清单但为类型面必需旁载，报告已注明）；why-bridge 未动。
- **D5（活体验证未执行）**：真实渲染会话取数需将 kernelPerf 钩子接入 controller.ts / session-bridge.ts 的 bundle 收集链；两文件不在本 plan Targets 清单内，且工作树有并行会话（越界触碰禁令）。按 lead 指令不虚报：契约测试已全绿，活体 Proof 项保持未勾并留因。补线建议：controller 侧从 scope store `__kernel__` 解析 kernel 并传 `collectDiagnosticBundle({ kernelPerf })`，随后跑 performance-table 页程序化断言三面计数 > 0。
  - **D5 续（scope addendum 后的接线 Decision，2026-12-28）**：scope addendum 把 controller.ts / session-bridge.ts 纳入 Targets，阻塞消解。接线形态：`SessionBridgeDeps.getKernelPerf?()` 惰性 provider（bundle 收集时才取；无 kernel → section 缺省，门关 → formulaEval disabled 标记），controller 侧 kernel 解析顺序 = 组件树 handle 的 `getHandleDebugData(cid).scope.store.__kernel__`（真实业务 kernel）→ `getHandleByCid(cid).scope.store` → scope 链根 → action-root kernel 回退。活体偏差记录：(a) performance-table 的交互流量是 React state 驱动、不经 kernel，其 armed 读边面在诊断模式 kernel 上验证（9 条 armedGraphEdge=true）；(b) playground 页面的 kernel 级业务写经 snapshot-facade 粗粒度路径，live per-path hits=0 是 FW-1 已登记的全广播现实而非取数面缺陷（精确 hit 行为由 `fw13-diagnostics.test.ts` 构造写序列 pin 死）；(c) formula-eval 门生产默认关闭，活体断言显式 disabled 标记（与 plan 原文一致）。验收 spec + evidence 落 `_tmp/fw13-acceptance/`（不入库）。

## Draft Review Record

- dispatch review #review-fw13-20261228-1-7f2c1b8e to fw13-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw13-20261228-1-7f2c1b8e
  - 阻塞 1 条：缺 `## Test Strategy` tier 节——已补（Must automate）。3 条非阻塞全部采纳落字：③ per-node 键位无 nodeId 事实与显式门开关机制写入 Phase 1③；② 路径级排行范围注记（消费者级排行不在本 plan）；:153-164 行号修正。
- dispatch review #review-fw13-20261228-2-d94c0a63 to fw13-review
- 2026-12-28：iteration 2，共识 pass #review-fw13-20261228-2-d94c0a63
  - 全锚点对照 live HEAD 82af1b4a1 核实（kernel 诊断面 / dependency-graph EDGE_LIMIT / evaluateLeaf / stage-A 无图轨降级前提 / P9 DEV 门先例 / nop-debugger 经 **FLUX_DEVTOOLS** gateway 边界）；阻塞项已消解，无事实漂移。
- dispatch review #review-fw13-20261228-3-e1b72f46 to fw13-review
- 2026-12-28：iteration 3，共识 pass #review-fw13-20261228-3-e1b72f46
  - scope addendum 批准：Phase 2 Targets 增 session-bridge.ts + controller.ts 最小接线（kernelPerf provider，gate 关 → disabled 路径）；接线前提核实（DiagnosticBundleDeps.kernelPerf 仅可经此链填充）；边界显式、anti-slack 守卫在位、D5 诚实记录无虚报。

## Verification

- payload db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09 base=82af1b4a1664ed5482778b10e3bdbab468b3d0b6 paths=["docs/architecture/flux-runtime-module-boundaries.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw13-debugger-perf-diagnostics-plan.md","packages/flux-runtime/src/state-kernel/__tests__/fw13-diagnostics.test.ts","packages/flux-runtime/src/state-kernel/kernel-diagnostics.ts","packages/flux-runtime/src/state-kernel/kernel.ts","packages/nop-debugger/src/controller.ts","packages/nop-debugger/src/dependency-graph.ts","packages/nop-debugger/src/diagnostic-bundle.ts","packages/nop-debugger/src/fw13-kernel-perf-contract.test.ts","packages/nop-debugger/src/kernel-perf-source.ts","packages/nop-debugger/src/session-bridge.ts","packages/nop-debugger/src/types-diagnostics.ts"]
- pass typecheck fw13-20261228-coord exit=0 payload=db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09
- pass lint fw13-20261228-coord exit=0 payload=db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09
- pass test fw13-20261228-coord exit=0 payload=db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09
- pass check fw13-20261228-coord exit=0 payload=db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09
- coordinator 复跑口径：typecheck/lint/test/check 全 exit 0 零新增红；payload 内 docs/logs/2026/12-28.md 含同日两笔本 roadmap 已验收内容（FW-1/FW-2 重锚研究登记 + FW-13 收口条目），非外来源。

## Closure

- dispatch audit #audit-fw13-20261228-1-9c4de5a1 to fw13-audit
- accepted #audit-fw13-20261228-1-9c4de5a1 closure audit pass——七轴全对照 live tree 亲验：三面旁路纯性实证（fanout 在 notify 循环后计数、collectCandidates/notify 集合零改动）、stage-A 降级诚实（degraded=!storage.subscribeRoots）、mergeKernelReadEdges 溢出/去重语义与 addEdge 逐字节同构、disabled 标记形状、接线链核验、scope 干净（14 文件全在 Targets/已登记 addendum）、活体证据在位且 Gate 3 诚实延后（FW-9）；审计员独立复跑 flux-runtime 1827 / nop-debugger 415 全绿。两条非阻塞注记：①计划 Proof 红跑计数（7→8）为 addendum 扩测试前的时点快照（接线 3 用例红绿在 executor 报告登记，log 条目拆分口径正确）；②kernel.ts/controller.ts 699 行贴 700 硬门零余量——watch item，下次触及优先拆分。record-note 无 bug note/无 lesson 同意；payload=db95c7670303cf9660b6ef10b685c9b7eb58b1374be97743b13ebddf84adbe09 ownership=whole-files

## Deferred But Adjudicated
