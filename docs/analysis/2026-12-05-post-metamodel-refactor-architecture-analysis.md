# 2026-12-05 元模型重构后架构治理状态分析报告

- 日期：2026-12-05
- 类型：分析报告（analysis；对"重构是否彻底"的独立复核与遗留问题盘点，非 plan；结论如需转改造工作项，须按 roadmap/plan 流程另立）
- 触发：维护者提问——"经历多轮重构（含最近的 metamodel 重构）后，架构层面的冗余混杂是否已彻底治理？设计是否得到彻底优化？还存在什么问题？"
- 方法：**不采信文档自述，逐项 live 复核**。证据来源四路——①本会话实测 `pnpm check` 全链（exit 0，39 门禁 + `test:scripts` 48 文件/342 用例，2026-12-05）；②4 个并行只读取证（MMR 波完成态逐 plan 核对 / 旧通道符号全仓残余扫描 / 门禁登记面与债信号盘点 / 2026-11-05 深审计基线对照）；③git 提交链核对（RM 收口 2026-10-16、MMR M0→M6 交付 2026-11-22~12-02）；④计划/路线图/日志文档链。
- 证据边界：e2e 与全量单测本轮**未重跑**（引用最近在案全绿记录）；行为级深审未重做（引用 2026-11-05 深审计 + 856~860 修复链）。工作树含 66 个未提交 WIP 文件（arm7 轮 + 三条并行会话在飞），本报告全部读数基于该 live 树（HEAD `986ca9b78` + WIP）。

## 〇、结论先行

**三问三答：**

1. **冗余混杂彻底治理了吗？——元模型层：是，且是"机器可复现"的治理，不是口头收口。** RM 波（RM-0~14，2026-10-16 收口）+ MMR 波（M0~M6+M4b，2026-12-02 宣告使命完成）声明的每一项收口，经本轮 live 逐项复核全部成立（见第二节残余表：生产代码零残余）；守卫已门禁化（残余扫描器、raw-schema 守卫、漂移门禁入 `pnpm check` 链，本轮实测 exit 0、零未裁决命中）。**全仓架构层：机械门禁全绿、零未登记违规，但登记制下的已知债仍成规模**（duplicates 576 clones、scanner 基线数百级计数、53 个包内类型环、294 个超 500 行文件）——这些是"已登记的债"而非"未治理的混杂"，治理机制在运转，但存量收缩没有系统性计划。
2. **设计彻底优化了吗？——结构性收口完成，"彻底优化"不成立，且部分是 explicitly rejected 而非欠账。** 元模型形态已定型（4→2 类型、12→7 SlotKind、Capability 统一、CompiledNode/SnapshotId、运行时去 JSON、context 订阅 10→6）；但 roadmap §7 拒绝清单 20 项（compat 层、zod、RSC、signal 重写、memo 清零等）是**有意的设计边界**；另有 3 组被条件化挂起的改进项（T4-4 / M4b 三残余 / M0 deferral），挂起的共同特征是"有明确重开触发器、多数无 successor plan 登记"。
3. **还存在什么问题？——三类，按治理优先级：** P1 账务/编排面（9 份 MMR plan frontmatter 未翻面、M6 交付后继承裁决未发生、编排层状态不同构）；P2 登记债收缩面（duplicates 灵敏度、scanner 存量、可收缩基线、包内类型环、e2e 红漂移移交面）；P3 已声明挂起面（T4-4、M4b×3、M0 deferral、M6 tombstone、M3 retained 面、流程事故既定成本）。详见第五节。

**一句话总判定：元模型的"冗余混杂治理"是真收口（有机器判定、有门禁棘轮、live 零残余）；"彻底优化"是个错误的问题框架——设计已定型并转为登记制持续治理，当前真实的开口不在元模型本身，而在账务翻面、继承裁决触发、基线收缩三类治理面。**

## 一、治理对象盘点：两波重构实际收了什么

| 波次         | 时间             | 编排                                                                                                                       | 范围                                                                                                                                                                                                                                                                                                                                                    | 收口宣告                                                                                              |
| ------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| RM 波        | 2026-10-15~16    | `docs/backlog/renderer-metamodel-roadmap.md`（RM-0~RM-14，共识审查 R1~R7）                                                 | 分析报告（2026-10-15）全部问题族：死字段/双声明通道×4/类型手抄/帧族/raw-schema 政策+守卫/残余扫描器/词汇三债（事件类型、ownership、itemKey）                                                                                                                                                                                                            | 终态六条逐条实证 + `check:audit-renderer-metamodel-residue` 机器判定入链                              |
| MMR 波       | 2026-11-22~12-02 | `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md`（M0/M1a/M1b/M2/M3/M4/M4b/M5/M6，META-R6+REACT19-R2 双 PASS） | 4→2 渲染器类型（`RendererDefinition`+`RendererBinding`/install）、SlotKind 12→7、ValueShape 独立、Capability 统一+contract-honesty 正则退役、slots Record 全量迁移、CompiledNode/SnapshotId/error 分域、运行时去 JSON（`RendererComponentProps.schema` 契约删除）、React19 机械收敛、context 订阅收敛（10→6）、静态分析+性能、架构文档机制对齐+漂移门禁 | roadmap 执行终态行（2026-12-02）"roadmap 使命完成"；逐 milestone closure audit 全部 approved/accepted |
| 深审计修复轮 | 2026-11-05~06    | `docs/analysis/2026-11-05-full-repo-deep-audit.md` → plans 856~860                                                         | 登记基线诚实性（A1~A7）/运行时缺陷 B1/B2/参考文档漂移 C1~C5/约定落差 D1~D3/core 测试缺口 E1~E2                                                                                                                                                                                                                                                          | 5 plan 全部 completed + 独立 closure audit（本会话复核 frontmatter 确认）                             |

治理机制沉淀（这是"真治理"的关键证据，区别于一次性清理）：`check:audit-renderer-metamodel-residue`（16 规则族+双段基线，白名单只减不增）、`check:audit-runtime-raw-schema-reads`（retained 通道登记制）、`check:active-doc-code-anchors`（M6 漂移门禁：symbolAnchors 10/constantSets 1/retiredMechanisms 1）、scanner-baselines 计数棘轮、literal-closure rg 口径（词汇债的自证口径）。

## 二、独立复核证据：收口声明 vs live 树

### 2.1 旧通道符号残余扫描（2026-12-05 实测，packages/_/src + apps/_/src，排除测试与 dist）

| 符号/通道                                                                                                                                                                                  | 生产码命中                                                                                                                                                                              | 判定   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- | ------- | ---------- | ------------ | ---------------------- | ----- |
| `RendererDefinitionShape` / `RegisteredRendererDefinition` / `reactComponent`                                                                                                              | 仅 3 处解释性 doc comment（renderer-definition-types.ts:67、react-contracts.ts:46-47 等）                                                                                               | clean  |
| `propSchema` / `hasClosedPropModel` / `FluxValueShape` / `FluxLiteralShape` / `ActionSchemaLike` / `kanbanOwnership` / `RendererRendererClass` / `registryPlan` / `getNodeSchemaFrameWrap` | 0（`ActionSchemaLike` 仅存 1 处"负向类型钉"断言其不导出；`hasClosedPropModel` 4 处皆为替代说明注释）                                                                                    | clean  |
| `propContracts:` / `eventContracts:` / `scopeExportContracts:` 声明形态                                                                                                                    | 0                                                                                                                                                                                       | clean  |
| 作者面 `rowKey`（form/data 作者 schema、flux-guide schema.d.ts 2511 行）                                                                                                                   | 0（残余 ~209 处全为成文豁免的内部行身份命名：`normalizeRowKey`/`__rowKey`/`selectedRowKeys` 等）                                                                                        | clean  |
| `valueType:` 声明（原 ~266 处）                                                                                                                                                            | 4 处且均非渲染器定义声明（注释 ×3 + 无关域 DictBean DTO）                                                                                                                               | clean  |
| 旧 SlotKind 值（`value`/`value-or-region`/`ignored` 顶层声明）                                                                                                                             | 0（`SlotKind` 恒等 7 值：`'prop'                                                                                                                                                        | 'meta' | 'region' | 'event' | 'reaction' | 'schema-def' | 'raw'`，schema.ts:64） | clean |
| 注册链                                                                                                                                                                                     | `RendererBinding`/`installBindings` 60 处生产采纳；`resolveRendererComponent` 单一 accessor（renderer-binding.ts:139，快照双参 fail-fast）；flux-react 无同名 `RendererDefinition` 副本 | clean  |

**唯一发现的非代码残余**：`scripts/baselines/renderer-metamodel-residue-whitelist.json` 登记项 `rm-reg-c2-family-assertion` 引用 `renderer-definition-builder.ts:37`——该文件在 flux-react 下已不存在（M1a 迁移后路径失效）。属登记簿陈旧引用，非代码残余（P2-6）。

### 2.2 门禁与债信号实测（2026-12-05，live 树含 WIP）

| 门禁                                        | 实测                                                 | 基线                                          | 判定                                                                               |
| ------------------------------------------- | ---------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm check` 全链（39 门禁 + test:scripts） | **exit 0**；test:scripts 48 文件/342 用例/2 skipped  | —                                             | 全绿                                                                               |
| `check:audit-renderer-metamodel-residue`    | "zero unadjudicated hits"（8 抑制点匹配 + 4 登记项） | 白名单只减不增                                | 绿                                                                                 |
| `check:audit-runtime-raw-schema-reads`      | "No suspect matches found"                           | retained 12+WT4 通道登记                      | 绿                                                                                 |
| oversized（WARN 500/ERROR 700）             | 294 WARN / 15 ERROR / 15 豁免 → **0 未登记超限**     | 豁免全带 plan/审计出处                        | 绿                                                                                 |
| duplicates（jscpd）                         | 576 clones / 2.37%                                   | 基线 585 / 2.45%（2026-12-01），阈值 8%       | 绿（灵敏度问题见 P2-2）                                                            |
| knip                                        | 零新增命中                                           | 基线 309 files/366 exports/590 types（11-30） | 绿（9 条可收缩，P2-4）                                                             |
| 依赖环（deps-baseline）                     | live 53                                              | 登记 63                                       | 绿（门禁自提示可下修；**workspace 协议环 = 0**，53 全为包内、以 type-only 环为主） |
| find-as-any-casts                           | 31                                                   | 31                                            | 绿（增量禁令语义）                                                                 |
| find-todo-exitless                          | 0                                                    | 0                                             | 绿                                                                                 |

### 2.3 MMR 波逐 plan 状态核对（9/9）

全部 9 份 plan：出口准则复选框 **100% 勾选**（合计 247/247）、均带 Draft Review Record + Closure，收口审计 verdict 全部 approved/accepted（无未决 Blocker/Major）；交付提交链 git 可核对（M0 `defd78f56` → M1a `82e826344`/`a260e64f6` → M1b `ba916e822`/`cc61abf4d` → M2 `a09815554` → M3 `eeb516908` → M4 `238f30d24` → M4b `fa3f7f970` → M5 `7da861f45`/`35b2205b5` → M6 `45be3204c`）。行为级判别证据在案：M2 编译等价抽样 69/69 语料 255,535 叶值 0 diff；M3 64/64 入口 121,992 叶值 0 diff + e2e 249/249；M4b profiler 前后对照 + bail 台账 4→3；M5 基准合同三档全在 ×1.10 带内。

## 三、判定一：冗余混杂是否彻底治理

**判定：元模型层"是"——且该结论可机器复验，不依赖人工记忆。全仓层"机械门禁全绿但存量登记债成规模"。**

成立面：

1. **声明面单源**：同一 prop 事实不再有 2~3 个并行声明通道（fields+propContracts、eventContracts、scopeExportContracts+injectedLocals 四组双写全灭，2.1 表零残余）；类型层零手抄（`CompiledRendererContract` 派生化）。
2. **词汇单源**：事件字段类型单一形态、`OwnershipMode` 单原语、`itemKey` 单标准——各自以 literal-closure 口径闭合。
3. **分层钉住**：`TemplateNode` 30 成员 readonly；MMR 后进一步 CompiledNode/SnapshotId 归一（`isCompiledNode` 唯一判据）+ 快照绑定 accessor fail-fast。
4. **收口判定工具化**（终态条件 5 的原话目标）："重构是否全部完成"由 scanner 报告 + exit code 判定，本轮实测即为该机制的运作样本。
5. **无兼容分叉纪律**：RM-10~12 的"零别名/零双读过渡层"用户指令与 MMR 的"无兼容层"拒绝项，使收口不留回退通道——残余扫描因此才可能归零。

限定面（"彻底"的边界）：

1. **治理范围是元模型 + 词汇层，不是全仓一切冗余**。设计器族（flow/report-designer）、replica 语料等领域的重复代码由 duplicates 门禁另行管辖（576 clones，2.37%）。
2. **登记制债 ≠ 未治理，但存量收缩无计划**。scanner-baselines 14 族中 discover 1063、react19 705、async 511、styling 254（live 252 可收缩）、non-retained-references 165——棘轮保证只增不减，但没有任何工作项以"收缩存量"为目标；2026-11-05 深审计 A1~A3 揭示的"基线容忍已消失面"失真模式（当时 ~119 单位）由 plan 856 修过一轮，机制上仍属周期性风险（第六节）。
3. **本轮读数含 WIP**：66 个未提交文件（arm7 + 三并行会话）在树上，scanner/duplicates 读数是该动态基线的值；按仓库披露协议，在飞增量以归因注记方式登记（12-05 scanner-baselines note 即 MR0.1 归因重登记）。

## 四、判定二：设计是否得到彻底优化

**判定：结构性收口完成、设计已定型（settled）；"彻底优化"不成立——剩余空间分三类：有意拒绝（不是债）、条件挂起（是带触发器的开口）、新增代价（重构自身的副作用）。**

已优化到位（MMR 波的实质设计收益）：

- 渲染器注册从"四名字描述一个渲染器 + component 双通道 + WeakMap 桥接"收敛为 `RendererDefinition` + `RendererBinding`/install 单通道（component 嵌入链改 install 侧解析，`as` 断言消除）。
- 声明形态从数组 fields 收敛为 `slots: Record<SlotKey, Slot>`，SlotKind 12→7；`unknownPropPolicy` 取代布尔合取隐语。
- 能力系统 handle 型/namespace 型统一为单 `Capability`；contract-honesty 源码正则退役为类型级约束。
- 编译产物归一 CompiledNode + SnapshotId 权威索引 + error 分域（`SchemaCompileFailureError` 携 path+diagnostics）。
- 运行时去 JSON：`RendererComponentProps.schema` 公开契约成员删除（RM-8 retained 通道 #1/#6/#12 契约保留钉面），dialog body compile-once、CRUD carrier 模板/数据分离。
- React 19 收敛：forwardRef 5 处清零、`.Provider` 生产面清零、memo 17/17 审计裁定、context 订阅 10→6、bail 台账 4→3。

三类"非彻底"：

1. **有意拒绝（roadmap §7，20 项）**——compat 层、component 并回 definition、顶层 literal slot、reaction→event 合并、`PropsOf<D>`、zod、端到端 schema 推断、RSC、`cache()`、Suspense 数据加载、signal 重写（→ 物化为 T4-4 deferral）等。这些是**设计边界**，评审后记录在案；把它们当"未完成"是误读。
2. **条件挂起（带重开触发器）**——M5 T4-4 signal projection（触发=基准越线+四门槛条件）；M4b 三项 context 聚合残余（触发=profiler 热点证据）；M0 CRUD query-form 侧 deferral（触发=M4b profiler 轮或 CRUD 卡顿证据——**该触发器已过评估窗口但无裁决记录，也无 successor 登记**，P1-3）。
3. **重构自身的新增代价**——见第五节 P2：slots Record 迁移把声明密度集中到少数大文件（77 个非测试渲染器文件 >500 行，最大 743 行），并给 duplicates 贡献 ~35 clones；M1a 使 flux-core 新增 ~17 个 type-only 包内环。这些是"用 X 冗余换 Y 冗余"的结构性再平衡，门禁如实登记了增量，但对应的**再拆分裁决**尚未发生（P1-2）。

## 五、现存问题分级清单

### P1 账务/编排面（真实开口，建议尽快处理）

- **P1-1 | 9 份 MMR plan frontmatter 仍 `status: active`**：交付事实（closure audit accepted + roadmap 终态行）与计划账面不符。放大效应：全仓 51 份带 status 字段的 plan 中 47 份为 active，其中 MMR 9 份与 flux-cli-perf 族多份（P0.1~P4/B1.x/MV/R.0 均有 closure-audit-accepted 交付提交）实为"已交付未翻面"——`docs/plans/` 的 active 计数作为"在飞工作"信号已系统性失真，污染"unfinished plans 优先续办"的路由规则。
- **P1-2 | M6 交付后的继承裁决未发生**：M1b slots 声明表 5 份豁免（ai-renderer-definitions 719 行、transfer-renderer 743 行、detail-field 716 行、detail-view 712 行等）的豁免注记明确写"拆分机会随 M6 文档对齐轮重开"——M6 已于 12-02 交付，**触发条件已满足，但既无拆分 plan 也无"驳回拆分"的登记裁决**。这是重构遗留的最大的结构性开口。
- **P1-3 | M0 deferral 无出口**：CRUD query-form 侧延迟项声明 `Successor Required: yes` + 触发器（M4b profiler 轮），M4b 已交付且其 profiler 轮已发生，但该 deferral 未被评估、无 successor plan、无驳回记录。同类风险：挂起项依赖"有人记得触发器"，而触发器本身不在任何门禁/台账里。
- **P1-4 | 编排层状态不同构**：RM roadmap 有正式收口宣告 + 共识审查链；MMR 的编排文件在 `docs/research/`（非 backlog 惯例位），使命完成只落在头部一行 + M6 对齐注，未走 roadmap 级收口宣告。同时 mission driver 已于 11-22 退役、MMR 无 mission.json——轨道状态的权威载体只剩 roadmap 文件本身，其账务纪律（翻面、收口宣告）反而比 RM 波弱。

### P2 登记债收缩面（门禁绿，但存量与灵敏度问题在案）

- **P2-1 | e2e 全量红漂移交面**：Playwright 全量（11-22）853/106 红，处置归 E3 迁移轨（在飞，wave12/13/14 + e4/e5 计划在办）；MMR 各 milestone 的 e2e 证据均为 flux-dir 有效口径 249/249，但**全仓 e2e 的"known-good 全量绿"基线目前不存在**（`docs/testing/known-good-baselines.md` 首行 11-05 才填、scope=full-static）。
- **P2-2 | duplicates 门禁灵敏度**：比率阈值 8% vs live 2.37%（11-05 A2 已指出该失活形态，856 收缩了存量但未改阈值语义）；且 M1b slots 迁移自身 +35 clones——声明表的固有形状被登记为"declaration table inherent shape"族。
- **P2-3 | scanner 存量无收缩计划**：14 族数百级计数（react19 705 / discover 1063 / async 511 / styling 254 等）。12-05 的 MR0.1 重登记是"归因式接受增量"，方向仍是只增不减。
- **P2-4 | 可收缩基线悬置**：门禁自身已提示——deps-baseline 63→53、knip 9 条可收缩、styling 254→252、e2e-dom-assertion 白名单 +1 在案。收缩动作低成本但无人认领。
- **P2-5 | flux-core 包内类型环 ~17 signatures**（M1a-era，schema-diagnostics/types/value-shape 族，type-only、无运行时危害）；industrial/gantt/playground 各有包内环簇。workspace 协议环为 0（层链 `flux-core→…→flux-renderers-*` 无背穿），这是本轮复核中最健康的一项结构指标。
- **P2-6 | 登记簿陈旧引用**：residue-whitelist `rm-reg-c2` 指向已不存在路径（2.1 节）；knip.json 本身在 WIP 中且仍列已退役的 mall-mobile 工作区（`check` 链未红，属配置滞后）。

### P3 已声明挂起/既定成本（有归属、非失察，列出以防静默遗忘）

- T4-4 signal projection（M5 Deferred，watch-only，重开条件四条在 plan）。
- M4b 三项 context 聚合残余（form/pickerRuntime/validationScope 聚合成员、尾栈复合 provider、细粒度消费面——各自带 profiler 触发器）。
- M3 retained 通道面：#1 compile 输入、#12 imports 链、#6 metaRules——RM-8 登记制契约保留，scanner 守卫在岗。
- M6 单条白名单 tombstone（dep-tracking:104 createFormulaScope 溯源注，法证性历史条目）。
- M1b `tools/commit-plan.mjs` reconcile 永久阻断（husky prettier 钩子事故，既定成本，登记 lesson 18；M3/M4/M5 三次收据重绑同源）。
- M4 Non-Goals：25 处测试面 forwardRef mock（codegen 面）、`'use no memo'` 登记集未续减、`<Activity>`/`useOptimistic` 等拒绝项。

## 六、治理机制的固有风险观察

1. **登记制的对称性缺口**：基线协议只强制"加债要记"，"减面要缩"靠自觉——11-05 深审计 A1~A3 失真（~119 单位容忍已删面）与今日 P2-4 的悬置收缩提示同构。856 修了一轮，但没有"周期性基线诚实性审计"的常设机制。
2. **翻面/收口宣告的人工账务**：MMR 九连交付全部走了独立 closure audit，却在 frontmatter 翻面这一步集体缺席——closure audit 检查交付，不检查账务；账务没有门禁。
3. **触发器型 deferral 的可靠性**：T4-4/M4b/M0 三组挂起都以"未来证据出现时重开"为护栏，但触发器评估本身无台账、无门禁、无周期复查；M0 触发器已过窗口未评估即为例证。
4. **并行会话共享树的门禁归因成本**：M5/M6 收口时 literal"五门禁全绿"不可得（6 红全为第三方在飞），以"零新增红+逐门禁归因"收口——该裁决合理，但意味着任何时点的全绿声明都需附带 WIP 归因说明，本报告亦不例外。

## 七、建议（按优先级，均为低成本账务/裁决动作，非代码重构）

1. **翻面清账**：9 份 MMR plan（及 flux-cli-perf 族已交付 plan）frontmatter → `completed`；考虑给 `tools/plan-status.mjs` 补一条"closure audit accepted 后 N 天未翻面"的提醒门禁（治 P1-1 的机制面）。
2. **触发 M1b 声明表拆分裁决**：M6 已交付，豁免注记的 re-open 条件成立——或立项拆分（如 `ai-renderer-definitions.ts` 719 行按 renderer 族分文件），或经人工确认后登记"驳回拆分"并改写豁免注记；不允许继续悬置（P1-2）。
3. **一次基线诚实性收缩轮**：deps 63→53、knip 9 条、styling 2 条、rm-reg-c2 引用修复、knip.json mall-mobile 行清理（P2-4/P2-6，半天量级）。
4. **M0 CRUD deferral 裁决**：补 successor plan 或驳回登记，并把"触发器型 deferral 周期复查"写入 roadmap/plan guide 的常设纪律（P1-3 + 第六节 3）。
5. **MMR roadmap 收口宣告**：在 `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md` 补正式收口节（对齐 RM roadmap 的收口宣告形态），明确其编排层职责终止（P1-4）。

## 八、局限

- e2e 与 `pnpm test` 全量未重跑（成本考量）；单测全绿证据引用 11-26~12-02 里程碑在案记录（17,317~17,598 passed/0 failed 区间），e2e flux-dir 249/249 同期在案。
- 行为级正确性未重做深审——引用 2026-11-05 深审计（B1 已由 plan 860 修复）及其后的 arm3~arm7 审计-修复轮（r6: 5/5 P0 + 43 P1 修复、r7 今日收官中）。
- 残余扫描以符号/grep 口径为准，不覆盖"语义等价的新形态冗余"（该类由 duplicates 与后续审计轮承接）。
- 本报告读数含 66 个未提交 WIP 文件的影响；门禁归因披露见 `scripts/baselines/scanner-baselines.json` notes（2026-12-05 MR0.1）与 `docs/logs/2026/12-05.md` arm7 各条。

## 勘误（2026-12-05，执行轮复核）

执行改进计划（`docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md`，独立 draft review 两轮后激活）时对 §五 P1-1 做了机制级复核，勘误如下：

- **P1-1"frontmatter 未翻面污染在飞路由"定性失实**。`tools/plan-status.mjs` 现行 guide（`docs/age-guides/plan-authoring-and-execution.md`）的 status 合法值域为 `draft|active|held|cancelled|superseded|deferred`——**`completed` 是派生态、明文禁止写入**；且 `--unfinished` 查询的实现（`plan-status.mjs:155`）排除 `deliveryReady=true` 的计划。9 份 MMR plan receipt integrity 全 PASS、deliveryReady=true，**从未进入**在飞路由信号。本报告原建议的"翻面→completed"不可执行也不必要。
- **真实残留问题（降级为事实记录，非缺陷）**：完成态表述三种约定并存——legacy 计划无 status 字段（1071 份）；wave12 计划 frontmatter `status: completed`（非现行 guide 合法值，读取端容忍）；MMR/856 系 `active` + 完整收据链 + 正文 `> Plan Status:` 行。归一与否属 guide 维护者裁决（见计划 Deferred 节）。
- §五 P1-1 的其余三个子项（P1-2 slots 拆分裁决、P1-3 M0 deferral 出口、P1-4 编排收口宣告）定性不变，处置由上述计划 Phase 1/2 执行；P2 各项处置见计划 Phase 3。
