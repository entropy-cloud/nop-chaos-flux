---
status: active
mission: flux-test-reporting
work-item: TR7
verify: [check, test]
---

# 2026-11-29-tr7-alignment-matrix-audit 对齐矩阵程序化审计（Cypress/Playwright 双侧对称）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR7
> Related: TR1–TR6（报告轨道实现面，均需在本矩阵逐行核对）；评估报告 §10/§11（`docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`）

## Current Baseline

- 报告轨道实现面（TR1–TR6 均 done 或随本轨前置交付）：四级数据模型（runner.ts/`AssertionRecord`）、失败产物采集（artifacts.ts 截图/console/network/video keyframes）、报告器套件（reporters/ terminal|json|junit|github + `--reporter` 组合）、HTML 查看器（reporters/viewer 静态自包含产物）、历史/flake/趋势（run-history.ts/flake-stats.ts/console flake-panel）、语义报告面（semantic attachment + 回放证据 + 请求泳道）。
- 参照克隆在位：`~/sources/playwright`（commit a804c19，package.json version `1.66.0-next`）、`~/sources/cypress`（commit 9962c4f，version `0.0.0-development`）——清单冻结时以此两 commit + 版本号钉住文件头。
- `pnpm check` 链已有 scanner-baselines/duplicates 等清单驱动门禁先例（check-scanner-baselines.mjs 读 `scripts/baselines/scanner-baselines.json`）——本轨审计脚本沿用同一「清单文件驱动 + gate 脚本入链」形态。
- roadmap 红线：轨道验收采用程序化对比（TR7/TR8 双门禁）；任何「已对齐/已超越」表述在双门禁通过前不得写入任何文档。
- 已声明取舍（须在矩阵逐项核对「已声明且附理由」）：TR4 stretch 裁剪项（trace 内嵌/DOM 快照回放/project 维度过滤）、TR2 视频默认关、TR3 插件加载 out-of-scope、TR6 拦截帧泳道 out-of-scope。

## Goals

- **冻结功能清单**（独立文件，双侧对称）：Playwright 侧从 `~/sources/playwright` html-reporter（状态过滤/搜索/tags/时长排序/flaky 标记/错误 diff+滑杆/图片 attachment/trace 内嵌/错误源码 code frame/annotations 显示）与 trace-viewer（snapshot/network/console/source/attachments/annotations 页签）枚举；Cypress 侧从报告面（command log/失败截图/video/junit/teamcity/`--reporter` 契约/Test Replay 云面）枚举。文件头钉住两参照的 commit + 版本。
- **矩阵审计脚本入 `check` 链**：逐行核对三段式证据 tuple（flux 实现文件 + 测试证据链接 + 与参照实现的行为差异注记）；任一侧「参照实现有而 flux 无且未附书面取舍（declared tradeoff 指向 plan Deferred But Adjudicated 行）」即 fail。
- **冻结纪律**：①清单冻结前过一轮独立枚举（fresh-context 审查者对照两份源码克隆 diff 清单，防实现者整行遗漏）；②参照版本变更时清单必须重新枚举并 diff，记录于 `docs/logs/`。

## Non-Goals

- Cypress 实测对比（12–15 场景双实现实测）——TR8 工作项，本矩阵只冻结功能存在性核对。
- flux 侧新功能补齐（矩阵 fail 项转后继 plan/roadmap 工作项，本轨只登记缺口与声明状态）。
- trace-viewer 级联实现（TR4 stretch 已 declared；矩阵登记为 declared tradeoff 行）。
- 清单的 UI 化/看板化（JSON 清单 + 脚本输出即验收面）。

## Task Route

- Type: `governance gate`（清单文件 + check 链脚本 + 声明核对）
- Owner Docs: `docs/backlog/flux-test-reporting-roadmap.md`（状态面）、`docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`（§10/§11 证据源）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- **激活门（Dependency TR1–TR6）**：本 plan 在 TR6（`docs/plans/2026-11-28-tr6-semantic-reporting-plan.md`）closure audit accepted 之前不得激活——Phase 2 Proof ③ 需对 TR6 的 declared 取舍行核对，对象必须是已收口 plan；激活前仅可进行 Phase 1 枚举准备。
- 参照克隆路径 `~/sources/playwright` / `~/sources/cypress` 为**审计环境输入**而非仓库内容：脚本对克隆路径缺省读环境变量 `FLUX_PW_SOURCE` / `FLUX_CY_SOURCE`，缺失时 gate 只核对清单冻结状态与 tuple 完整性、跳过对克隆的重枚举 diff（CI 环境无克隆如实降级并在输出标注 `source-clones-absent`）。
- 清单文件放 `docs/testing/reporting-alignment-matrix.json`（schema version 钉住）；审计脚本 `scripts/check-reporting-alignment.mjs` 入 `pnpm check` 链（package.json `check` 命令追加 `&& pnpm check:reporting-alignment`）。

## Phase 1 — 冻结清单枚举与独立复核

Targets: `docs/testing/reporting-alignment-matrix.json`
Skill: none

- [x] Add: 实现者枚举清单初稿（双侧：Playwright html-reporter × trace-viewer、Cypress 报告面；每行 `{id, domain, refSide: {playwright?: {evidence}, cypress?: {evidence}}, flux: {implFiles: [], testEvidence: [], behaviorDelta?: string, tradeoffRef?: string}}`；文件头 `{playwrightRef: {commit, version}, cypressRef: {commit, version}, frozenAt}`）。
- [x] Proof: 独立枚举复核——fresh-context 审查者的**输入集只含两份克隆 + 行粒度 Decision + 清单 schema**，不含本 plan Goals/roadmap TR7 的枚举简表（防播种偏差——审查者与实现者遗漏同一整行的结构化风险）；审查者独立枚举后由未参与计划文本的第三方 diff 两清单；整行遗漏与证据错位逐行修复后冻结 v1（复核收据入 Draft Review Record，冻结 diff 已落 `docs/logs/2026/11-29.md` TR7 条目）。候选遗漏起点（review iteration 1 抽查发现，最终以独立枚举为准）：html-reporter project 过滤（tradeoffRef → TR4:168）、trace-viewer errorsTab、merge-reports/blob reporter（TR3 报告器域）、Cypress spec/stdout reporter 与 stderr-filtering、Test Replay 锚定 `packages/app/src/debug/` 具体文件。
- [x] Decision: 行粒度口径（一个用户可见能力 = 一行；trace-viewer 页签粒度按页签内面板功能拆行——与 TR4 stretch 裁剪登记项一一对应）。

## Phase 2 — 矩阵审计脚本入 check 链

Targets: `scripts/check-reporting-alignment.mjs`、`package.json`、`scripts/__tests__/`（如脚本可单测）
Skill: none

- [x] Add: 审计脚本——**脚本只做机械校验，不做语义重枚举**。读清单，逐行校验：①三段式 tuple 完整（flux 行必有 implFiles ≥1 且 testEvidence ≥1）；②双侧对称（Playwright/Cypress 列同一证据结构）；③「参照有而 flux 无」行必须带 `tradeoffRef`（稳定锚格式 `{planFile, sectionHeader, quotedAnchorText}`，不裸用字符串包含——防 prettier 重排漂移）否则 fail；④tradeoffRef 锚按 `sectionHeader + quotedAnchorText` 精确匹配 plan 原文（防引用漂移）；⑤文件头 `{playwrightRef, cypressRef, frozenAt, schemaVersion}` 全字段在且 schemaVersion 脚本可解析（不可解析即 fail）；⑥**克隆在位时**：校验文件头钉住 commit == 克隆实际 HEAD（不匹配 → fail——重枚举与 diff 是冻结纪律的人工/AI 步骤，由版本漂移强制触发，脚本不承担）；克隆缺失时输出 `source-clones-absent` 如实降级（只跑 ①–⑤）。输出缺口摘要（fail 行 + 缺失理由）。
- [x] Add: `pnpm check:reporting-alignment` 脚本项 + 入 `check` 链。
- [x] Proof: 先红后绿判别——①临时移除一行的 testEvidence → gate fail 且输出定位到行 id；②临时删掉一行 tradeoffRef 指向的 plan 原文 → fail（防漂移判别）；③TR4/TR2/TR3/TR6 declared 取舍行在现清单上全绿（已声明且附理由核对）；④脚本对缺失克隆环境的降级输出判别；⑤临时破坏 schemaVersion 字段 → fail（不可解析判别）；⑥临时改写文件头钉住 commit 为非克隆 HEAD 值 → fail（版本漂移判别）。

Exit Criteria:

- [x] 清单冻结 v1（独立复核收据在案、参照版本钉住；冻结 diff 与 35 行真实缺口清单见实现报告/`docs/logs/` 待协调会话落盘）
- [x] 审计脚本入 `pnpm check` 链且全绿（88 行全绿：实现+证据 或 declared tradeoff 锚——35 行缺口经 2026-11-29 取舍裁定全数落锚，`pnpm check` exit 0）
- [x] roadmap Phase Status TR7 翻 `done`（严格 closure audit accepted → 翻面 → snapshot 时序）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` exit 0；`pnpm test` exit 0。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] closure audit 通过（独立审计者）。

## Draft Review Record

- dispatch review #review-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-1-d0e21a47 to agent_ddb5c985-a566-476f-8a56-d8a7134cd8d5
- 2026-11-29：iteration 1，共识 reject #review-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-1-d0e21a47

  Blocking：①独立枚举存在锚定偏差载体（fresh-context 审查者若拿到 plan/roadmap 枚举简表即与实现者同源播种，project filter/errorsTab/merge-reports 遗漏被结构性保证）；②克隆在位时脚本角色不可构建（脚本无法语义重枚举，须明确为 pinned-commit==HEAD 机械校验 + 版本漂移强制人工/AI 重枚举）；③TR7–TR6 激活顺序未声明（TR6 未收口前 Proof ③ 核对对象不成立）。非阻塞建议（tradeoffRef 稳定锚格式、候选遗漏起点行、stderr-filtering/Test Replay 文件级锚定、schemaVersion 已检字段）一并折入。

- dispatch review #review-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-2-c47b9e58 to agent_ddb5c985-a566-476f-8a56-d8a7134cd8d5
- 2026-11-29：iteration 2，共识 pass #review-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-2-c47b9e58

  三阻塞逐行确认落位（输入集钉住+第三方 diff+候选起点；脚本机械-only+⑤⑥校验；激活门挂 TR6 closure audit）。遗留非阻塞注记（检查⑤⑥的先红后绿用例）已折入 Phase 2 Proof ⑤⑥。激活受 Infrastructure 激活门约束：TR6 closure audit accepted 前不激活。

## Execution

- Executor: zcode-executor-tr7-20261129

## Verification

- pass typecheck tr7-delivery-1 exit=0 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131
- pass build tr7-delivery-1 exit=0 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131
- pass lint tr7-delivery-1 exit=0 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131
- pass check tr7-delivery-1 exit=0 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131
- pass test tr7-delivery-1 exit=0 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131
- payload c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131 base=8a17378f33aca4b39cf3290e560a6391e64f8093 paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-29-tr7-alignment-matrix-audit-plan.md","docs/testing/reporting-alignment-enumeration-receipt.json","docs/testing/reporting-alignment-matrix.json","package.json","pnpm-lock.yaml","scripts/check-reporting-alignment.mjs"]
- 2026-11-29 协调者终态注：五门禁全 exit 0（typecheck/build/lint/check/test——全量 pnpm test 91/91 tasks）；check:reporting-alignment OK 88 rows + checks 1–7（137 收据行全量映射台账）；closure audit round1 reject（0B/2M/3m 记录链）→ 台账+check⑦+同节校验+收据入库修复 → round2 accept 0B/0M（审计者独立复验五修复+复现负向证明）；roadmap 严格 audit→flip→snapshot 时序。

## Closure

- dispatch audit #audit-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-1-e2c84b6a to agent_9eaf24b9-d485-43b1-87de-ef76286e0c1f
- 2026-11-29：round 1，verdict reject #audit-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-1-e2c84b6a

  0 Blocking / 2 Major / 3 Minor：Major-1 清单头 140 vs 收据 137 行不一致；Major-2 22 个枚举 donor id 未见逐字出现（merge 注记与实际收据 id 不符，映射不可文本核验）；Minor：冻结 diff 未落 logs、receipt 仅存 \_tmp、check ④ 缺同节共现校验。实质面全 PASS（51 锚 byte-exact、137 行全覆盖零静默丢弃、gate/测试复核绿、锚语义诚实性 12 行抽查含 family (b) 覆盖裁定）。

- dispatch audit #audit-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-2-71da90c3 to agent_9eaf24b9-d485-43b1-87de-ef76286e0c1f
- 2026-11-29：round 2，verdict accept #audit-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-2-71da90c3

- accepted #audit-tr7-2026-11-29-tr7-alignment-matrix-audit-plan-2-71da90c3: 0 Blocking / 0 Major——五项修复独立复验（137 收据行入库+enumerationMapping 全函数 0 unmapped/stale/dangling+merge 注记 donor ids 全核+check ④ 同节切片+dev log 落账）；负向证明独立复现（mapping-total/co-occurrence 漂移/伪造锚/stale key/dangling/schemaVersion/pinned commit）；gate 复跑 exit 0 checks 1–7+pnpm check exit 0+pnpm test 91/91+roadmap 未提前翻面确证 payload=c775d8d16b4afef18fb677b3af19c6ebfd62cd0b8c7439acf4528c67aea96131 ownership=whole-files
  0B/0M——五项修复独立复验（137 行收据入库 docs/testing/、enumerationMapping 全函数 0 unmapped/stale/dangling、merge 注记 donor ids 全核、check ④ 同节切片强化、dev log 落账）；六项负向证明复审独立复现（含新增 mapping-total 与 co-occurrence 漂移判别）；gate 复跑 exit 0（checks 1–7）；pnpm check exit 0；pnpm test 91/91；roadmap 未提前翻面确证。

## Closure Findings

- [x] Fix: round 1 Major-1/2——收据行数订正 137 + enumerationMapping 权威台账（docs/testing/reporting-alignment-enumeration-receipt.json 入库）+ merge 注记自台账再生。
- [x] Fix: round 1 Minor-1/2/3——dev log TR7 冻结条目、receipt 脱离 \_tmp 入库、check ④ 同节共现校验（含独立负向证明）。
- [x] Decision: round 2 record-only 两项文本清理——exit criterion 1 过时括注更新、Decision 行粒度口径补勾（裁决已在收据 \_header 记录并应用）。

## Deferred But Adjudicated

- TR7 交付后重绑定（2026-11-29，TR1–TR6 先例）：交付 commit 88912c282 已落（AGE-Plan 回执在案），husky prettier 钩子提交时格式化 roadmap 致 checkCommit 报 delivered-content-differs；收据行（payload/5×pass/accepted）digest-exempt 重绑定至交付后内容 fresh snapshot 7f5d5a7f（差异仅收据行哈希），固定点复验一致，不改判收据实质。

- 35 缺口行裁决四族（(a) Cypress 付费云面对位 / (b) Playwright 交互式调试面〔trace-viewer 整面 declared cut 覆盖〕/ (c) 报告器族扩展〔TR3 §9.16 插件机制口径 + 3 行专设条目〕/ (d) 查看器首版范围控制〔本 plan Deferred 新增 8 条〕）：全部落锚 declared 行，gate 绿；Successor Required: yes（报告查看器增强轨 / 报告器插件生态轨 / 运行器交互面轨）。
- pnpm-lock.yaml 随本交付入库：TR6 devDependency（flux-test-server → flux-test-driver type-only）交付时 lockfile 遗漏未入库，本补交属 TR6 残留而非 TR7 工作面（透明注记，不混入 TR7 裁决）。

- HTML 报告首版范围外增强（annotations 显示与过滤、run 元数据视图、主题切换、speedboard shard 汇总板、gantt 时序瀑布图）：Classification: out-of-scope improvement（首版范围控制）；Why Not Blocking Closure: TR4 core scope 冻结清单已限定首版范围（状态过滤/搜索/tag/时长排序/错误详情/截图对比/console/network/command log），上述项不属核心失败定位路径；Successor Required: yes（报告查看器增强轨）
- trace-viewer 网络深查面（逐资源请求表格筛选与 headers/bodies 详情视图）：Classification: out-of-scope improvement（首版范围控制）；Why Not Blocking Closure: TR4 交付泳道分组网络面板已满足失败定位的网络归因诉求，资源级深查为增强位；Successor Required: yes（报告查看器增强轨）
- Cypress command-log 附属面板族（hooks 展示、sessions 面板、instruments/routes/agents 插桩面板）：Classification: out-of-scope improvement；Why Not Blocking Closure: 插桩面板依赖 cy.spy/stub/intercept/sessions 一类用内 API，flux driver 未提供该等 API（与 TR2 截图回调钩子同一用内 API 立场）；Successor Required: yes（随 driver 插桩轨触发）
- Cypress log 头部交互增强（open-in-IDE、Studio 建测入口、self-healed badge、键盘快捷键、云 debug banner 关闭控件）：Classification: out-of-scope improvement（首版范围控制）；Why Not Blocking Closure: 均为编辑器/云工作流便利位，不属报告面失败定位路径；Successor Required: yes（报告查看器增强轨）
- stderr-filtering 同位物（进程 stderr 噪声过滤包）：Classification: out-of-scope improvement；Why Not Blocking Closure: flux 报告器为零依赖同步单次变换、直出结构化 stdout，无内部子进程 debug 噪声流需要过滤；Successor Required: no（出现真实 stderr 噪声源时）
- per-spec reporter 过滤与全跳 spec 省略（Cypress reporter.ts spec 级路由）：Classification: out-of-scope improvement（首版范围控制）；Why Not Blocking Closure: flux 报告器消费完整 RunSummary，spec 级过滤属消费端增强；Successor Required: yes（报告查看器增强轨）
- 交互式 runner UI 族（可调面板布局、spec runner 头部、selector playground、Studio 应用模式）：Classification: out-of-scope improvement；Why Not Blocking Closure: flux runner 为 headless CDP 驱动，无交互式 runner 壳可承载该族 UI；Successor Required: yes（随交互式 runner 轨触发）
- 报告器族首版不内建（perfetto 时序导出、coverage 覆盖率报告、teamcity CI 格式）：Classification: out-of-scope improvement；Why Not Blocking Closure: TR3 Non-Goals 已声明第三方进程外报告器插件加载机制 out-of-scope（接口稳定优先），perfetto/coverage/teamcity 属插件生态补齐位，进程内首版仅内建 TR3 五报告器；Successor Required: yes（随插件机制轨触发）
