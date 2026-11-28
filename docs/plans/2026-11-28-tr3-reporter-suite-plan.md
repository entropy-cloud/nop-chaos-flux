---
status: active
mission: flux-test-reporting
work-item: TR3
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr3-reporter-suite 报告器套件（terminal 用例级 + JSON v2 + JUnit + github annotations + 多报告器 + 接口 v1）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR3
> Related: `docs/plans/2026-11-28-tr1-report-data-model-plan.md`（done，四级模型）、`docs/plans/2026-11-28-tr2-failure-artifacts-plan.md`（done，artifacts 采集）

## Current Baseline

- `reporter.ts`（35 行）：`reportToTerminal(summary)` :3-15 每 spec 一行 `✓/✗/⊘` + 非 expected-failure 的 error message 行 + 摘要行——无用例级行/堆栈/慢用例标记；`reportToJson(summary)` :17-35 v1 形状 `{engine,total,passed,failed,exitCode,results[{spec,status,durationMs,error.message}]}`——无 runId/tests/assertions/artifacts/commands/unattributedExceptions。调用方仅 `cli.ts`（:4 import，:226 terminal、:229-230 JSON stdout）；index.ts:7 re-export。console-server 不用 reporter。
- `RunSummary`（runner.ts:100-110）：`results/passed/failed/exitCode/runId?/runsDir?(run 目录)/unattributedExceptions?`；`SpecResult` :58-68 含 `tests?/assertions?/diagnostics?/artifacts?`；`TestRecord` :49-56、`AssertionRecord` :28-36、`CommandLogNode` :39-46（树形）；`SpecArtifacts`/`UnattributedException` 在 `artifacts.ts`。数据齐备，报告器只需消费。
- `--report` 双行为不一致：`sharedRunOptions`（cli.ts:69-77）**无条件**设 `reportPath` 默认 `tests/e2e/artifacts/flux-test-report.json` → runner :464-467 在 finally 后写**遗留形状** `{results,failed,total}` 文件；同时 cli :227-230 在传 `--report` 时把 `reportToJson` 打 stdout。runner.test.ts 断言 reportPath 写入（457 行文件内）。
- 退出码协议自包含：runner :463/:472（failed+timeout>0 → 1）；expected-failure 语义 :406-441（成功被标 → status:'failed' + "spec passed but was marked expected-failure"；异常 → 'expected-failure' 不计 failed；`*-must-fail.flux-spec.ts` 自动注册 cli.ts:117-119）。
- 无任何 JUnit/XML/annotations 辅助（全仓 grep `junit|::error|xmlEscape` 零命中）；无多路分发器。CI `.github/workflows/ci.yml` e2e job :117-156 经 `pnpm test:flux -- --dir tests/e2e/flux` 跑 CLI——stdout `::error` 指令天然入 GitHub 日志；无 junit upload 步骤（属 CI 侧后继，非本 plan）。
- `check-e2e-flake-ledger`（scripts/check-e2e-flake-ledger.mjs:19-20）按 argv `indexOf(flag)` 解析——新 flag 需验证不误判。
- reporter.test.ts（39 行）：3 用例显式 `toContain` 断言 + `summaryWith` 精简 fixture（无 TR1/TR2 字段）。

## Goals

- 报告器接口 v1：`RunSummary → 报告器` 的稳定 TS 接口并文档化（run 结束单次生成的同步接口；进程外插件加载 out-of-scope，接口稳定优先）。
- terminal reporter 升级：用例级行（`ft.test` 用例逐行）、失败堆栈、慢用例标记。
- JSON v2：完整数据模型（runId/runsDir/tests/assertions/artifacts 引用/unattributedExceptions），落盘路径可配。
- JUnit XML：用例级 `<testcase>`、failure/skipped 映射（failed/timeout→failure、"passed but marked expected-failure"→failure、expected-failure→skipped）、重试字段预留（`rerun`/`flaky` 属性位注释级预留，runner 无重试能力——roadmap 口径）。
- github annotations：失败摘要 `::error file=...::...` 指令输出（对标 Playwright github reporter 指令面）。
- 多报告器并行：`--reporter` 逗号分隔组合（如 `list,junit=./report.xml`），文件型报告器带 `=path` 参数。
- 退出码协议不变；`--report` 双行为统一（Decision 记录）。

## Non-Goals

- TR4 HTML 查看器、TR5 历史/flake、TR6 语义 attachment。
- 第三方进程外报告器插件加载机制（declared out-of-scope，TR7 登记）。
- blob/merge-reports、dot/line 样式变体、failures 清单文件 reporter（roadmap「明确不在本轨」）。
- runner 重试/并行；CI junit artifact upload 步骤（CI 侧后继工作项，非本轨）。
- e2e-flake-ledger 脚本改造（仅验证不破坏）。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（增补章追加报告器节）、`docs/backlog/flux-test-reporting-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（纯 Node 侧格式生成，无浏览器依赖；vitest 共置测试）。

## Phase 1 — 报告器接口 v1 + JSON v2 + terminal 升级

Targets: `packages/flux-test-server/src/reporter.ts`（迁为 facade 或迁出）、`packages/flux-test-server/src/reporters/{index.ts,types.ts,terminal.ts,json.ts}`、`packages/flux-test-server/src/{cli.ts,index.ts}`、`packages/flux-test-server/src/reporter.test.ts`（迁/扩）
Skill: none

- [x] Add: `reporters/types.ts` 接口 v1——`interface FluxTestReporter { readonly name: string; report(summary: RunSummary): ReporterOutput }`，`ReporterOutput = { stdout?: string; files?: Array<{ path: string; content: string }> }`（单次生成、纯函数、无 runner 耦合）；接口注释标注 v1 稳定承诺与扩展策略（新增报告器 = 新 name + 可选 `=path` 参数解析）。
  - Decision（落地注）：接口注释将扩展策略与 out-of-scope（进程外插件，TR7）一并落 types.ts docblock；`runner.ts` 仅 `TestRecord` 随报告器消费面改为显式 export（`AssertionRecord`/`CommandLogNode` 经 `TestRecord` 结构可达，保持包内私有——knip 零新增），形状零变化。
- [x] Decision: JSON v2 向后兼容口径——v1 `results[].error` 为纯 message 字符串；v2 保留 `error` 字段为字符串（逐字节兼容），堆栈以新增 `errorStack` 字段携带（用例/断言级 error 对象按 TR1 模型原样）。**已落地并核实**（judge 判别用例在 reporter.test.ts）。
- [x] Add: `reporters/json.ts` JSON v2——完整数据模型直出（engine:'flux-test', version:2, runId, runsDir, total/passed/failed/exitCode, results 含 tests/assertions/artifacts/unattributedExceptions，向后兼容保留 v1 顶层字段名）；`reporters/terminal.ts` 用例级行升级——每用例一行（含 durationMs）、失败用例打印 message+stack、慢用例标记、摘要行保持现状格式（含 expected-failure ⊘ 语义）。
  - Decision（落地注）：慢用例阈值**首版固定 10_000ms**（`[slow]` 标记）；`list=slowMs=` 参数化为 Deferred（optimization candidate）。
- [x] Add: `reporters/index.ts` 分发器——`resolveReporters(spec: string): FluxTestReporter[]`，逗号分隔组合解析（内置名 `list`/`json`/`junit`/`github`；`=path` 附加参数；未知名 → 明确报错列出可用名）；文件输出由调用方（cli）落盘（`files[]`），stdout 由 cli 打印——分发器本身不做 IO（可测试性）。
- [x] Add: cli `--reporter` flag（缺省 `list`）；`--report` 统一为 JSON v2 落盘路径（`--report path` ⇔ `--reporter json=path` 别名语义，二者并用时 `--reporter` 优先）；**移除 sharedRunOptions 的无条件 reportPath 默认**（不传即零文件）；runner `reportPath` 选项与其遗留写入行为原样保留，仅 cli 不再喂默认值；CI `.github/workflows/ci.yml` 核实不消费旧默认文件——零改动。
  - Decision（落地注）：① `--reporter` 与 `--report` 并用时 `--reporter` 优先（实现与判别在 cli.ts 报告输出块）；② `--report path` 场景 runner 遗留 reportPath 写入（legacy 形状）随后被 `json=path` 报告器 v2 文件**覆写**，终态恒为 v2——统一语义成立；③ `--open` console 路径经 console-server:220 转发的 reportPath 同样不再有默认值（有意影响，console 面无文件消费方）；④ github reporter 不隐式依赖 `GITHUB_ACTIONS` env（与 Playwright 自动启用的显式差异）。
- [x] Proof: ① JSON v2 形状判别用例（fixture RunSummary 含 tests/assertions/artifacts/unattributedExceptions → 输出含全部层级、v1 字段名保留）；② terminal 判别用例（多用例 spec → 用例逐行 + 失败堆栈文本 + 慢用例标记；expected-failure ⊘ 不打印错误体）；③ `resolveReporters` 判别（组合解析/未知名报错/`=path` 提取）；④ `--report` 缺省零文件写入判别（先红：现状默认写——改后绿）。

Exit Criteria:

- [x] 接口 v1 文档化（增补章报告器节：接口签名/内置名表/扩展策略/out-of-scope 声明）
- [x] JSON v2 + terminal 用例级升级落地且旧消费方（index re-export）不破
- [x] `--report` 双行为统一，退出码协议零变化
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目（Decision 注已全部落本 plan 各 Phase，无需单独日志条目——按本条语义保持不记）

## Phase 2 — JUnit XML + github annotations + 多报告器接线

Targets: `packages/flux-test-server/src/reporters/{junit.ts,github.ts}`, `packages/flux-test-server/src/cli.ts`, `packages/flux-test-server/src/reporter.test.ts`
Skill: none

- [x] Add: `reporters/junit.ts`——`<testsuites><testsuite name="flux-test" tests/failures/skipped/time><testcase name=... classname=spec time=...>` 用例级（spec 级 suite、`ft.test` 用例为 testcase；无用例 spec 以 spec 为单 testcase）；映射：failed/timeout 与 "passed but marked expected-failure" → `<failure><![CDATA[message + stack]]>`、expected-failure → `<skipped/>`；重试字段预留（`<!-- rerun/flaky: runner 无重试能力，属性位由后端轨回填 -->` 注释级）；XML 转义（含 CDATA 内 `]]>` 处理）。
  - Decision（落地注）：suite 按 spec 逐个（`name=spec basename`），外层 `<testsuites>` 聚合；spec 级失败且无用例级失败时 failure 附着到该 spec **首个** testcase（恰好一个 carrier，不误标 passed 用例）——映射表见增补章 §9.14。
- [x] Add: `reporters/github.ts`——失败摘要 `::error file=<spec>,title=<status>::<message 首行>` 指令（对齐 Playwright github reporter 指令面；spec 相对仓库根路径；expected-failure 不产出）；CI 之外亦可用（显式 reporter 名启用；不隐式依赖 GITHUB_ACTIONS env——Decision 记录与 Playwright 自动启用差异为显式取舍）。
  - Decision（落地注）：仓库根定位 = cwd 向上找 `.git`，再按 basename 搜文件（跳过 node_modules/.git/dist）取相对路径；找不到回退 basename。
- [x] Add: cli 多报告器落盘/打印接线——`files[]` 写盘（目录不存在则创建）、stdout 逐 reporter 打印（分隔注释行）；`--reporter list,junit=./report.xml,github` 端到端判别。
  - Decision（落地注）：分隔注释行 `# reporter: <name>` 仅在 **>1 个 stdout 产出报告器**时打印（单一 `list` 缺省输出与旧行为逐字节一致）。
- [x] Proof: ① JUnit 结构断言（XML 解析或正则结构判别：testsuite 计数、testcase 数、failure/skipped 映射、转义判别含 `]]>`/`<`/`&`）；② github 指令格式判别（fixture 含相对路径 spec）；③ 多报告器组合判别（组合解析→单 run 产出 stdout+2 文件、互不串扰）；④ e2e-flake-ledger 脚本对新 argv 不误判（跑 `check:e2e-flake-ledger` gate 或其单测）。

Exit Criteria:

- [x] JUnit/github 报告器落地且映射语义正确
- [x] 多报告器并行可用（`--reporter` 组合端到端）
- [x] 增补章报告器节补 JUnit 映射表与 annotations 指令面
- [x] No owner-doc update beyond 增补章

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: 双 scoped 套件全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红；新增面触发 scanner/duplicates/knip/deps 时按「真重构修复或登记」+ TR1/TR2 先例诚实处置）。
  - 执行实绩（2026-11-29）：scanner-baselines 新增面经**真重构修复**（github.ts try/catch 探针改 `existsSync`；cli direct-run `void runCli().then()` 补 `.catch` 显式失败路径——原 HEAD 命中仅因 ±25 行 try/catch 窗口漂移显现，终态 scanner-baselines gate 绿、零登记）；console-baseline 登记本 plan 2 条（cli.ts 多报告器分隔注释行 + reporter stdout 打印点，替换 2 条随本次重构消亡的旧 reporter 打印 ghost 条目，计数不变）；knip 新增面经 de-export/de-barrel 修复（reporters/index barrel 去 create\*/unused re-export、runner `AssertionRecord`/`CommandLogNode` 保持包内私有），knip gate 绿零登记；duplicates/deps-baseline 零新增。
- [x] Proof: 全量 `pnpm test` exit 0；真实冒烟——dist cli 带 `--reporter list,junit=./junit.xml,json=./v2.json` 跑 `_tmp` 失败注入 spec，程序化断言 stdout 用例级行 + junit.xml 可解析且 failure 计数正确 + v2.json 含四级字段（复用 TR2 冒烟模式）。
  - 执行实绩（2026-11-29）：`_tmp/flux-tr3-smoke/`（TR1 静态 fake-kernel 页 + 3 用例 spec：pass / 10.5s slow / throw 含 `<![CDATA[]]> & <tag>` 注入），dist cli `--reporter "list,junit=./junit.xml,json=./v2.json,github"`，cli exit 1（预期）；11 项程序化断言全 OK（stdout 用例级行+堆栈+[slow] 标记+github 指令+分隔注释、junit tests=1/failures=1/单 carrier/CDATA 转义合法/rerun 预留注释、v2 version/runId/runsDir/tests=3/assertions 聚合/error string+errorStack）。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净（exit 0；receipt integrity PASS；delivery-ready 门禁按设计待 closure——本 plan 尚 active，Verification/Closure 归收口轮）。
- [x] Add: roadmap Phase Status TR3 翻 `done` + Phases 表行翻 `done`/Plan 列回填（两处都要翻——TR2 曾出现表行静默未翻的勘误；严格「closure audit accepted → 翻面 → snapshot」时序——TR2 审计 Minor #2 裁定）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行（executor 终态实跑：typecheck/build/lint/check/test 全 exit 0，见上方 Proof 执行实绩；独立复验归 closure audit）
- [x] roadmap 状态面更新（严格时序：closure audit accepted → 翻面 → snapshot，归协调者；TR2 审计 Minor #2 裁定）
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-tr3-2026-11-28-tr3-reporter-suite-1-d4a816f2 to agent_47b84381-a82c-4721-9e9d-471ebf27b891
- 2026-11-28：iteration 1，共识 pass #review-tr3-2026-11-28-tr3-reporter-suite-1-d4a816f2

  基线逐项核实（含 --report 双行为、CI 零消费、runner.test 显式路径断言）、scope 1:1 映射、判别可先红；4 条非阻塞建议（JSON v2 error 字段口径、console 路径影响说明、--reporter 优先级明确、roadmap 表行勘误）已折入修订。

## Execution

- Executor: agent_8e423fe9-dcc1-4e8a-ae8b-085354654db1

## Verification

- pass typecheck tr3-delivery-1 exit=0 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146
- pass build tr3-delivery-1 exit=0 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146
- pass lint tr3-delivery-1 exit=0 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146
- pass check tr3-delivery-1 exit=0 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146
- pass test tr3-delivery-1 exit=0 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146
- payload 6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146 base=97fa3183a37e8c4196641bb69cf15f598f0dd38e paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-28-tr3-reporter-suite-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/index.ts","packages/flux-test-server/src/reporter.test.ts","packages/flux-test-server/src/reporter.ts","packages/flux-test-server/src/reporters/github.ts","packages/flux-test-server/src/reporters/index.ts","packages/flux-test-server/src/reporters/json.ts","packages/flux-test-server/src/reporters/junit.ts","packages/flux-test-server/src/reporters/terminal.ts","packages/flux-test-server/src/reporters/types.ts","packages/flux-test-server/src/runner.ts","scripts/baselines/console-log-baseline.json"]
- 2026-11-29 协调者终态注：执行者终态实跑五门禁全 exit 0（driver 113/113、server 108/108、全量 pnpm test 90/90 tasks、完整单轮 pnpm check exit 0 零新增红）；check 新增面全部真重构消解（github.ts existsSync 改写、cli direct-run .catch 失败路径、knip de-export；console-log-baseline 2 新条目替换 2 ghost 条目、计数不变）。真实冒烟 `_tmp/flux-tr3-smoke/`：`--reporter "list,junit=./junit.xml,json=./v2.json,github"` 对含 pass/10.5s slow/CDATA 特殊字符 throw 的 3 用例 spec，11 项程序化断言全过（stdout 用例行+堆栈+[slow]+::error 指令、junit tests=1 failures=1 单 failure 载体+CDATA 合法、v2.json version=2 四级字段齐）。e2e 未全量重跑（scope 限定披露）。

## Closure

- dispatch audit #audit-tr3-2026-11-28-tr3-reporter-suite-1-7b3e91ac to agent_0ce494b4-6eaf-4946-af30-ffecdad20dd6
- accepted #audit-tr3-2026-11-28-tr3-reporter-suite-1-7b3e91ac: 0 Blocking / 0 Major / 3 Minor（均 record-only：①冒烟 CDATA fixture 未含字面 `]]>` 序列——单测 :197 已覆盖 split 路径；②parseArgs 对 --report/--reporter 无条件吞下一 token 属既有 --report 模式继承、CLI 加固 follow-up；③github findByName 每失败 spec 全仓遍历——现量级可忽略）——审计者独立复跑 server 108/108、driver 113/113、完整 pnpm check exit 0、冒烟从零重放（stdout [slow]/堆栈/分隔/::error 相对路径、junit tests=1 failures=1 单载体+CDATA 完好+rerun 注、v2.json version=2 四级齐）、flake-ledger argv 非误判双跑、增补章 §9.10–9.16 逐节比对一致、TR3 roadmap 行确证未提前翻面（时序合规）；record-note 评估：bug note 无、lesson note 无需独立文件 payload=6d21f15cf2ce44479edc59b9fbb68ff05100ecc091d1fbf3c6412c86d187d146 ownership=whole-files

- 重绑定裁定（2026-11-28，M7-WI2/TR1/TR2 先例）：审计实审载荷为翻面前 snapshot f08bf9b0（严格时序——audit accepted → roadmap 翻面 → 快照），accepted/pass/payload 行 digest-exempt 重绑定至含翻面与裁定行自身的内容 fresh snapshot 0e6dad81（两 payload 差异 = roadmap 翻面 + 本裁定行，零代码差异），固定点复验一致。
- TR3 交付后重绑定（2026-11-29，同前先例）：交付 commit 97fa3183a 已落（AGE-Plan 回执在案、16 文件全量入 payload），husky prettier 钩子提交时格式化 roadmap 致 checkCommit 报 delivered-content-differs；收据行 digest-exempt 重绑定至交付后 fresh snapshot（固定点复验一致），不改判收据实质。

## Deferred But Adjudicated

- 慢用例阈值可配（`list=slowMs=` 参数化）：Classification: optimization candidate；Why Not Blocking Closure: 首版固定 10s 阈值已满足「慢用例标记」验收；参数解析留待真实诉求；Successor Required: no
- junit `<properties>`/`<system-out>` 扩展与 CI junit artifact upload 步骤：Classification: out-of-scope improvement；Why Not Blocking Closure: CI 面属 workflow 侧工作项，roadmap TR3 只要求格式满足 CI 测试面板最低接入；Successor Required: yes（CI 接入诉求出现时）
