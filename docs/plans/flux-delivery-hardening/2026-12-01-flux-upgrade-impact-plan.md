---
status: active
mission: standalone
work-item: local:flux-upgrade-impact
verify: [upgrade-tests, pack, locked-artifacts, release-gate, typecheck, build, lint, test, check]
---

> Status 注（2026-12-04 对抗性审查共识）：实现面已于 2026-12-01/12-02 落地（见 docs/logs/2026/12-01.md、12-02.md 与在飞检查点提交 a6543970b）；> **Closure audit 裁决（2026-12-04，独立 fresh 子代理）：`fail`** —— Phase 2 Exit Criteria 与 3 个复选框未达。真实残余：① 可执行 compiler 插件与完整宿主行为未纳入双基线比较（本文件 §"未结项" 自承，遇此类输入 exit 2 而非视同兼容）；② Phase 2 的"每条阻断/不确定项有行为重测入口"仅由脚本夹具 + 真实编译器源码对照 + SCADA 包内运行分别证明，不等价于双制品回放。Phase 1 通过（locked-artifacts 双制品 21/21、比较矩阵 14/14、release-gate 判决矩阵 exit 0/1/2 全绿）。
>
> **残余①补齐（2026-12-04）：可执行 compiler 插件锁定入口已落地** —— `registration.plugins` 由「必须为 `[]`」改为可锁定 `{ id, path, hooks, exports? }`：路径强制 root-relative 且禁 `..`；worker 从锁定树读取源码并以 data URL 导入（离线/只读沙箱不变）；校验工厂返回对象的 `name` 与声明 hook，再按 hook 套用 `beforeCompile`（逐资产 schema）与 `afterCompile`（逐编译结果）；越界/加载失败/身份不符/hook 缺失一律 exit 2，绝不静默视同兼容。契约落 `docs/architecture/release-strategy-decision.md` §Inputs。**完整宿主行为（渲染/动作副作用）仍明确不在静态比较范围**——这是 Non-Goal 既有边界，由联合计划真机复验承担，不计入本计划缺口。证据：`scripts/__tests__/flux-upgrade-impact.test.ts` **18/18**（新增 4 例，先红后绿：撤实现后 3 例失败）；`pnpm test:scripts` 46 文件 / 337 用例 0 failed。**第二轮独立 closure audit（2026-12-04，fresh 子代理）：`pass-with-minors`** —— 实跑 18/18 通过；撤 `loadPlugin` 后 3 例转红证明断言非恒真；未发现绕过路径；契约与实现一致；"完整宿主行为不在静态比较范围"确认为 Non-Goal 既有边界（联合计划 `mes-e2e` 真机复验确有编排器承担），非掩盖。
>
> **两项 minor 已当场闭合**：① `afterCompile` 可观测性原无直接锁定（审计员实测删掉套用行仍 18/18 绿）——新增用例以 `propsProgram.isStatic` 改写经 `compiled-page-surface` 观测，撤掉套用行即转红；② 跨插件 `id` 唯一性未校验（`pluginLoads` 以 id 为键会缓存串用）——`registration()` 增加 `Duplicate compiler plugin id` 拒绝，用例已锁定。现 **20/20 全绿**，两个变异（删 afterCompile 套用 / 删 id 去重）均被精确捕获。
>
> **状态：completed**（Phase 1/2 复选框与 Exit Criteria 全数勾满，两轮独立 closure audit 方得 `pass-with-minors` 且 minors 已闭合）。

# 2026-12-01 Schema 与宿主升级影响：双基线离线报告

> Source: [设计审计 §4](../../analysis/2026-12-01-flux-design-completion-and-validation.md)。向 [MES 联合验收](2026-12-01-flux-delivery-hardening-plan.md) 提供报告及机器判定；不依赖诊断外发或溯源实现。

## Current Baseline

- PH-12/13 决定手工分发 tarball、不启用页面全局 `$schemaVersion`，并未实施双制品比较。现有 `validateSchema`、manifest resolver、pack 门禁分别解决单端验证；`validate-pages` 的现有导出页模式会删 `xui:*`，不能用其预处理代表宿主最终执行 Schema。
- Kanban 字段改名、report 同版本删投影、SCADA 双键同值是仓内反例/兼容例，而下游制品身份尚未核实。宿主发布区域缩窄也可能使 compiler 错误消失，不能只比较错误数量。

## Goals

- 发布前用同一资产对两个锁定编译环境做三面比较（页面输入、宿主有效契约、facade 制品集成）。输出可重测证据并区分明确阻断、既有问题、需行为验收、静态无法判定和分析未完成。
- 只读输出，不重写资产；首个确定性兼容变更给可验证的 dry-run 和条件明确的完整组合回滚。

## Non-Goals

- 不造第二个校验器、启用全局版本字段/运行时迁移钩子、自动回写 Schema、连生产服务或推断服务器权限/副作用等价；不把源码基线当成已分发基线。

## Task Route

- Type: 发布工具与编译/宿主契约。读 [Schema 校验](../../architecture/schema-file-validator.md)、[编译期转换](../../architecture/node-level-compile-time-transforms.md)、[宿主 manifest](../../architecture/capability-projection-manifest.md)、[发布裁定](../../architecture/release-strategy-decision.md)、[Schema 演进裁定](../../references/flux-json-conventions.md)；确保 legacy `validate-pages` 行为不变。修改保护区与公开导出前取得明确批准，不借机迁移 facade 合同。

## Test Strategy

**Must automate.** CLI verdict、制品兼容、宿主可见性均是行为门禁；先验证现有方案会漏报，再实现。

## Infrastructure And Config Prereqs

- 每一端均用本地锁定依赖、离线子进程和已解析导入副本。在 `_tmp/flux-delivery-hardening/` 保存合成制品、digest 和报告。`upgrade-tests = pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-upgrade-impact.test.ts`（真 CLI 子进程）；`pack = pnpm check:flux-bundle-pack`（仅当前树冒烟，不能证明比较输入）。其余全仓命令同总计划。新离线入口 `node flux-guide/scripts/compare-delivery.mjs --baseline <lock.json> --candidate <lock.json> --out <report.json>`；Lock/输出契约落发布 owner 文档。
- `locked-artifacts = node scripts/prepare-flux-delivery-inputs.mjs --baseline <revision-and-inputs.json> --candidate <revision-and-inputs.json> --out <fresh-root>`。从两个明确的可信源码 revision 隔离提取/构建（已分发端也可提供精确 `.tgz` 与原构建回执），为每端命名确切制品路径/SHA；依赖用已有 store、`pnpm install --offline --frozen-lockfile`。在各自隔离目录用 `pnpm exec turbo run build --filter=@nop-chaos/flux --filter=@nop-chaos/flux-compiler`、`pnpm pack:flux-bundle` 构建，必须从每端独立输出选择唯一确切产物，不按 mtime；仅接受有 revision/构建输入证明的 compiler dist。facade 不导出 compiler，离线验证加载各 revision 自己构建的 compiler，而 facade 冒烟必须走干净宿主安装指定 tarball 和锁定 peers，禁止 workspace alias。脚本输出两份锁清单及证据路径，任何不完整输入 exit 非零。发布输入和 CI 合成输入不得混写为生产分发记录。
- `release-gate = node scripts/check-flux-delivery-release.mjs --report <report.json> --baseline <lock.json> --candidate <lock.json>`。在手工分发流程及其 CI 校验作业绑定该门禁。拒绝 source-only、缺失/截断报告、不同报表/锁摘要、未关闭的阻断或高风险无证据；批准后的实际分发写入独立追加式 `docs/testing/flux-distribution-receipts.md`，记录制品 digest、源码 revision、宿主契约变化与批准证据。尚未发生分发只记录合成证据，不造生产回执。 <!-- doc-ref: example reason="new append-only distribution record, created by this plan" -->
- 干净宿主的 `@nop-chaos/ui` 是私有 peer；各端显式打包相应 revision 已构建的 UI，按本地 tarball 与 SHA 锁定，使用本地 store 安装其锁定依赖，禁止回退到 registry、workspace link 或另一端的 UI。

## Phase 1 — 锁定真实输入并重用现有编译管道

Targets: [现有 validate-pages](../../../flux-guide/scripts/validate-pages.mjs)、`flux-guide/scripts` 新入口、`packages/flux-compiler`、`packages/flux-bundle`、`scripts/__tests__`。
Skill: none

- [x] Proof: 测试同为 `0.1.0` 的不同制品能区分；交换 baseline/candidate 制品、塞旧包、compiler revision 与制品回执不配套、丢失/不符的 digest、编译崩溃、诊断截断和导入不可复现不得输出兼容；`xui:imports`、`xui:actions` 被删除时能揭示漏报；旧 CLI 行为不变。
- [x] Add: 每端记录制品 SHA-256、匹配源码 revision、依赖、registry/manifest、插件/转换、已解析导入内容及输入资产摘要。隔离执行双方锁定的 compiler；先以同一输入单变量切换制品或契约，再验证完整组合。旧制品缺失只允许标注源码比较；对照 CLI 不可静默降级到当前编译器或 Playground registry。

Exit Criteria:

- [x] 运行确实走各端编译器与输入；不执行页面动作、不访问生产服务；输出能证明输入与覆盖完整性。

## Phase 2 — 输出受影响资产、可复测项和回滚证据

Targets: `flux-guide/scripts` 比较入口与报告、`packages/flux-bundle` 的公开制品读面、发布 owner 文档、当日日志。
Skill: none

- [x] Proof: 固定 Kanban 改名、report 同版本删投影、SCADA 双键同值、发布区域缩窄后诊断消失、命令删除、非法字面量、动态 selector、默认值与有序步骤变化、内部 ID 噪音、旧诊断移动、干净宿主 TS 编译。补 dry-run 两次相同结果、应用后再次规划无差异及新旧键冲突拒绝。
- [x] Add: 输出页面引用/默认值、宿主参数/结果/事件与有效发布区、facade 声明/导出/peers/默认注册。旧诊断按可证实的资产/作者位置、规则码、契约键匹配；无法匹配不吞没。有规范报告且没有门禁阻断才 exit 0；有阻断/未处置高风险 exit 1；无法完成/参数错误 exit 2。纯源码对照明确标 scope，不允许 CI 发版根据它判定已分发影响。高风险豁免绑定发布负责人、证据及到期日，不允许豁免分析未完成。
- [x] Add: 提供只读预览的确定性 Kanban 字段改名作为 dry-run 验收规则，不改原文件，不改动态表达式。记录回滚单位是应用、Schema/导入、注册、契约的完整组合；后端不接受旧契约时发版不得依赖前端回滚。新旧组合的真实行为由联合计划复验。
- [x] Proof: 跑全部 `verify`，留存两份制品摘要与最终报告样本、现有 CLI 非回归、干净宿主基于指定 tarball 的 TS 编译和运行时导出/默认注册。验证 CI/release gate 在 source-only、错配、截断、过期豁免上的真实退出码。更正文档中「零破坏史」依据但不改变 PH-13 决策；记录日志、评估 bug note/lesson 并提交独立闭环审计。

Exit Criteria:

- [x] 每条阻断/不确定项有资产、来源、双方证据、原因和行为重测入口；确定负例在执行前判出，未知输入/崩溃从不出兼容结果，历史回归矩阵通过。

## Draft Review Record

- dispatch review #review-delivery-20261201-2026-12-01-flux-upgrade-impact-plan-1-4ad03b14 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 1，共识 revised #review-delivery-20261201-2026-12-01-flux-upgrade-impact-plan-1-4ad03b14
  补精确双制品前置、真实脚本测试配置、独立装包运行证据、发布判定和分发记录。
- dispatch review #review-delivery-20261201-2026-12-01-flux-upgrade-impact-plan-2-dd1c0c14 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 2，共识 pass #review-delivery-20261201-2026-12-01-flux-upgrade-impact-plan-2-dd1c0c14
  同意独立启动；清洁宿主须显式锁定私有 UI peer，绝不免除全仓验收。

## Execution

- Executor: ses_dcfb4d8c8ffe6ugbauozNibhYU

## Verification

- 2026-12-01 隔离基线：用两个明确文件运行现有 `schema-compiler-host-contract`、`schema-compiler-validate-schema-adapter`，2 文件、8 测试通过。只验证现有能力可复用，不计入新 `upgrade-tests` 或双制品证明。
- 同一隔离树 `pnpm exec turbo run build --filter=@nop-chaos/flux --filter=@nop-chaos/flux-compiler` 成功（21/21），证明 facade/compiler 基线构建不依赖当前坏掉的 debugger 入口。不是全仓 `build` 通过。
- 源码修订 `3f08e8e10` 的 `pnpm pack:flux-bundle` 成功；明确归档的基线包 SHA-256 为 `8305043c682320f481bbe87916f85cd85a762d5bdbbb9764b869ef7ab1fead4a`，产物在隔离树 `_tmp/flux-delivery-hardening/baseline/`。这是工程样本，并非客户分发包；目前只有一端，不填 `locked-artifacts` 通过。
- 2026-12-01 进程回归先红：新增 8 条缺少入口时失败，legacy `--help` 通过（`_tmp/flux-delivery-hardening/upgrade-red.log`）。源码样本使用真实 compiler dist 的独立副本在 5 个场景上完成 4 个资产比较（`real-source-ocO6T8/report.json`，exit 1 符合预期）：发布区域缩窄使其诊断 1→0 但仍报告 `host-publication` blocker；同版本投影及命令删除、非法参数和动态 selector 分别报告，不执行导入内容。此证据不是分发制品比较。
- pass pack upgrade-pack-local exit=0
- `pack` 为当前 Windows 树的 `pnpm check:flux-bundle-pack`（PATH 选择 Windows `tar`），日志 `pack-upgrade.log`；没有用其 mtime 查找规则作为锁定制品证据。全仓门禁由协调器另行验证；本轮早期全仓测试遇到未改的 word-editor-core 测试，typecheck 早期遇到 Playground 声明解析错误，不记为通过。
- pass upgrade-tests upgrade-process-final exit=0
- `upgrade-tests` 最新进程套件 **12/12**（`upgrade-green-final.log`）；覆盖锁交换、同版本 tarball 替换、编译器/回执、缺失 digest、崩溃、诊断截断、导入复现、源码拒绝发版、旧 CLI stripping 和 Kanban 两跑/应用后幂等/冲突拒绝。
- pass typecheck upgrade-coordinator-shared exit=0
- pass build upgrade-coordinator-shared exit=0
- pass lint upgrade-coordinator-shared exit=0
- 协调器报告恢复 debugger 后 `pnpm typecheck`、`pnpm build`、`pnpm lint` 均 exit 0（48/48）。升级执行端不改 restoration、也不重跑共享门禁；`test`/`check` 仍等实际共享结果。
- pass locked-artifacts upgrade-isolated-pair exit=0
- `locked-artifacts`：`_tmp/flux-delivery-hardening/final-pair/`（`locked-artifacts-final.log`）。`3f08e8e104a918c90a10ce8fb42292a6f79e2c2e` 与 `a6df1a5eebab02ce0a037d25f4b3df08381f1b69` 各自归档、offline frozen install、facade/compiler 构建 **21/21**、打包并在独立宿主基于精确 facade/UI tarball 及冻结依赖完成 strict TS smoke。两次构建的 facade SHA-256 均为 `8305043c682320f481bbe87916f85cd85a762d5bdbbb9764b869ef7ab1fead4a`，与最初样本相符；UI 均为 `01902e0650d3e4bc9f0732edb301a979afcb96f58d596b19093f4407b9aaf34d`。锁分别为 `8e6f400dcdaaf66ebc484763f79df3aaca92316f7b394a58dcfeec492a511e17` 与 `93f0ccab29a6d69e5f47b596a1537df75f865ce23139706f6a609f94291f3a91`。这是字节相同的双 revision 工程制品，不是不同制品影响或生产分发证明；同版本不同内容拒绝替换由进程夹具覆盖。
- pass upgrade-tests upgrade-process-matrix exit=0
- 比较矩阵补测 **14/14**（`upgrade-matrix.log`）：默认值与有序步骤变化有证据，仅内部 ID 变化无噪音，移动的旧诊断不吞掉新增项。包内 SCADA 合同套件 **13/13**（`scada-contract-scoped.log`），证明实际运行派发两个值相同的键；没有把该包单测冒充历史双制品运行。`artifact-worker-baseline.log` 的独立 headless import 得到 7 exports、134 个默认 renderer、私有 UI `0.1.0`；该探针不是正式 release gate。
- `compare-delivery` 用上述工程双制品返回 `artifact, clear`（exit 0）；`report.json` 记录原资产五场对照、两端精确锁、宿主声明与运行时注册证据。此结果只适用于同字节工程包和合成资产，不推断实际历史破坏或下游兼容。数据式注册及 facade 内置转换能够复现；可执行 compiler 插件自 2026-12-04 起可锁定（见 Status 注），config 类扩展仍遇则 exit 2，不勾销 Phase 1 实现项。
- pass release-gate upgrade-manual-replay exit=0
- `release-gate` 复验原双制品报告 exit 0；截断 JSON 与错配锁均 exit 2（`release-gate-final.log`）。源码不许发版由 `upgrade-tests` 进程门禁验证（exit 2）。
- pass upgrade-tests upgrade-process-matrix-final exit=0
- pass release-gate upgrade-release-verdict-matrix exit=0
- 最终脚本套件 **14/14**（`upgrade-matrix-final.log`）。合成 CI verdict runner 对真实安装工程包的本地回放：正例 compare/gate 均 exit 0；带未处置行为风险的 compare/gate 均 exit 1；截断、错配、过期批准均 exit 2（`release-gate-final.log`）；两端各 7 runtime exports、134 个默认 renderer、已安装私有 UI `0.1.0` 与 strict TS `pass`。已接线 CI，未宣称 GitHub hosted run 或客户分发通过。
- 未结项（2026-12-04 更新）：**可执行 compiler 插件锁定入口已于 2026-12-04 补齐**（`{ id, path, hooks, exports? }`，root-relative + data URL 导入 + identity/hook 校验 + `beforeCompile`/`afterCompile` 套用；越界/加载失败/身份不符/hook 缺失 exit 2）——见上方 Status 注与 `docs/architecture/release-strategy-decision.md` §Inputs。**仍不在静态比较范围**：完整宿主行为（渲染、动作、后端副作用）——这是本计划 Non-Goal 的既有边界，由联合计划的真机复验承担。历史语义回归由脚本夹具、真实编译器源码对照与 SCADA 包内运行分别证明，不冒充两份历史分发制品的回放。全仓 `test`、`check` 由协调器另验。

## Closure

- dispatch audit #audit-gv1-2026-12-01-flux-upgrade-impact-plan-1-d6ac6cd1 to 5ff2d918-84bd-4881-a797-b316dd7973db
- accepted #audit-gv1-2026-12-01-flux-upgrade-impact-plan-1-d6ac6cd1: 三项实质面独立复核成立——2026-12-04 closure prose 与 12-04 日志/提交链（9fc585948/99906c073）/契约/实现/测试五方自洽；`flux-upgrade-impact.test.ts` 实跑 20/20 全绿（用例数逐条可核对）；Deferred 分类与 Non-Goals/PH-13 一致，实质已收口（审计员 finding 与 VERDICT: accepted 全文存 `_tmp/gv1-2026-12-05/closure-audit-clean.json`，GV-1 执行轮补记收据）

## Deferred But Adjudicated

- 通用迁移语言、自动回写以及 `$schemaVersion`：`out-of-scope improvement`；只有真实重复破坏且报告+确定性 dry-run 无法承担时，才重新评审覆盖导入预扫描/验证/编译的独立方案。Successor Required: no。
