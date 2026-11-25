---
status: active
mission: flux-debugger-roadmap
work-item: E3-WI15
verify: [flux-dir, full-check]
---

# E3 E4 收尾——flux-bundle/xlang 留置承接 + 删 Playwright + DOM 断言门禁 + Console v2 + handbook 定稿

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E4 行（"收尾：删 Playwright 依赖/config + DOM 断言门禁（白名单只减不增）+ 迁移 handbook 定稿；Console v2"）；docs/research/2026-11-17-flux-test-backend-design.md §3.3 / §5.2 / §5.5 批次 9 Failure Path `w9-bundle-spec-semantic`
> Related: docs/plans/2026-11-24-e3-batch-migration-wave14-plan.md（completed，前序批次；批次 14 后存量 = 2 留置 spec）

## Current Baseline

- Wave 1–14 收口后 `tests/e2e/` 根目录仅剩 2 个 Playwright spec：`flux-bundle-built-dist.spec.ts`（218 行，Node 侧 vite 构建消费面 + 自建 http 服务 + 真浏览器加载构建产物——批次 9 Failure Path 裁决：flux runner spec 执行体在浏览器内，无 Node 执行面不可等价，"E4 删 Playwright 门禁前须以 Console/CI 侧 Node harness 承接该验证面"）与 `xlang-debug.spec.ts`（218 行，Node 侧 mock server 控制面，Wave 11 裁决同型缓迁）。二者结构相似（各有 ~13 用例，TODO 以 git show 实测为准）。
- `@playwright/test` 1.63.0 与 `@axe-core/playwright` 4.11.0 仍在 root package.json devDependencies；`playwright.config.ts` 在仓库根；`tests/e2e/fixtures.ts`、`helpers/`、`select-helpers.ts`、`_debug-lab.mjs`、`xlang-debug-mock-server.mjs`、`component-lab/`、`exploratory/`、`__fixtures__/` 为 Playwright 生态残留资产。
- Console 现状：`packages/flux-test-server/src/console/app.tsx`（E2 Console v1 + E3 增强：Launchpad/Runner 结果流/Command Log 树/Watch 模式/断言详情抽屉）；console-server.ts 提供 run API。无历史 run 持久化、无 DevSession 回放、无视觉 diff 画廊。
- M5 DevSession 录制/回放前端面已收敛（debugger-m5-record-replay.flux-spec.ts 绿）；视觉 diff 能力在 M3/YIQ + flux twin `ft.screenshot` hash 断言通道。
- evaluate 债务基线 361（批次 14 收口口径）。

## Goals

- flux-bundle-built-dist（Node 侧 vite 构建 + http 服务 + 浏览器加载冒烟）与 xlang-debug（真实浏览器 UI 驱动 + vite dev 代理 `/ws/xlang-debugger` → mock server 控制面）两个验证面以 runner 外 harness 承接（scripts/**tests**/ 或独立 vitest 入口），旧 Playwright spec 删除 → **tests/e2e 无 Playwright spec 残留**。
- 删除 `@playwright/test`、`@axe-core/playwright`、`playwright.config.ts` 及 Playwright 专属残留资产（fixtures/helpers/lab 目录按引用实测裁决）；`pnpm test:e2e` 脚本移除或改为 flux runner 别名。
- DOM 断言门禁落地：静态扫描守则化（flux spec 内 DOM 白名单断言只减不增的门禁脚本入 check 链或 scripts/**tests**，与 E5 T4 衔接）。
- 迁移 handbook 定稿（§5.1 API 映射表 + §5.2 守则 + 批次 1–14 台账指针 → docs/references/e2e-migration-handbook.md 或设计文档内定稿节）。
- **Console v2**：历史 run 持久化（本地 JSONL/SQLite-free 文件存储）+ 诊断页（失败 run 的 DevSession 诊断包入口/回放链接）+ 视觉 diff 画廊（M3 YIQ 产物复用）；Launchpad/Runner 既有面零回归。
- 全链验证（flux-dir 三轮 + full-check 如实记录）。

## Non-Goals

- CI 化双引擎对照双跑（Playwright 已删，双引擎对照期结束；oracle 对照义务随最后一个旧 spec 删除终止——对外承诺面以批次台账为准）。
- E5 T4 语义清零（删兼容层与 DOM 白名单本身——本批只立"只减不增"门禁，清零归 E5 plan）。
- M6 网关（跨仓库 BLOCKED）；B1 Cypress 实测对比（独立收官计划，依赖 E5 + M7）。

## Task Route

- Type: `implementation-only change`（Node harness 承接 + 依赖删除 + 门禁脚本 + Console v2 + 文档定稿）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5 续表 E4）、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/testing/e2e-baseline-ledger.md、docs/logs/
- Skill Selection Basis: Skill none

## Infrastructure And Config Prereqs

- 本地 Chrome（stable）；Node harness 复用现有构建产物链（vite build + flux-test-server 静态服务）。
- 命令键：`flux-dir` = `pnpm test:flux -- --dir tests/e2e/flux`（三轮全绿 exit 0）；`full-check` = `pnpm typecheck && pnpm build && pnpm lint && pnpm test && pnpm check`（非本批文件红按 hazard 归因如实记录）。
- hazard：共享工作树纪律——不 git add/commit 非本批文件（并行 mmr M1b 在途 244 文件）；runner 依赖的 flux-test-server/flux-test-driver 改动须在 flux-dir 证据轮之前落定。

## Phase 1 — Node harness 承接两个 Node 侧验证面

Targets: `tests/e2e/flux-bundle-built-dist.spec.ts`、`tests/e2e/xlang-debug.spec.ts`、`scripts/__tests__/`（或 `packages/flux-test-server/src/__tests__`）
Skill: none

- [x] 实测两旧 spec 被测面（git show 全文），设计 harness 等价承接：flux-bundle（构建→静态服务→浏览器加载冒烟，复用 runner launcher 或最小 CDP client）+ xlang-debug（**非纯 Node**——5 用例为真实浏览器 UI 驱动（goto /#/xlang-debug、CodeMirror 坐标点击、eval 断言），控制面断言经 page.request 但流量由浏览器产生；harness = launcher/CDP 浏览器执行体 + vite dev server 代理 + mock server 孵化，Wave 11 裁决缺口实为"flux runner 无服务孵化面"）。（Add）
- [x] harness 落码 + vitest 接入（`pnpm test` 可达）；旧 spec oracle 复跑真实结果记录后删除两 spec。（Fix）〔2026-11-26 注记〕并行会话 2026-11-25 在途产物按 lessons/14 判据承接 + 两处修绿（bundle harness 缺 waitFor import；xlang harness newPage() 无 URL → CDP navigate(undefined) Invalid parameters，显式 about:blank + pageLoadTimeoutMs 90s 容 vite 冷转换）。oracle 复跑：临时自 HEAD 恢复 fixture 后 npx playwright test 两 spec 7/7 全绿 exit 0（bundle 2 + xlang 5）→ 两 spec 同批删除。harness 绿：bundle 2/2、xlang 5/5（入 pnpm test:scripts）。
- [x] Proof: harness 单测绿 + 旧 spec 复跑记录在案。〔见上注记 + 设计文档 §5.5 E4 收尾批次〕

Exit Criteria:

- [x] tests/e2e 根目录零 Playwright spec 残留；harness 在 `pnpm test` 全量内绿。〔存量 2→0；harness 载体 = pnpm test:scripts（scripts/**tests** vitest 项目，pnpm check 链末位）——「pnpm test 全量内」按 scripts 项目既有拓扑如实记录〕
- [x] `docs/logs/` 决策条目（Node harness 承接裁决）。〔docs/logs/2026/11-26.md〕

## Phase 2 — 删 Playwright 依赖/config/残留 + DOM 断言门禁

Targets: 根 `package.json`、`.github/workflows/ci.yml`、`playwright.config.ts`、`tests/e2e/{fixtures.ts,helpers,select-helpers.ts,_debug-lab.mjs,xlang-debug-mock-server.mjs,__fixtures__,component-lab,exploratory,artifacts,flux-bundle-built-dist}`、`scripts/baselines/scanner-baselines.json`（仅 xlang-mock-server 登记项）、DOM 断言门禁脚本
Skill: none

- [x] 依赖删除：@playwright/test、@axe-core/playwright（axe-core 本体保留——runner 注入通道依赖；axe-runner.ts 的 @axe-core/playwright fallback 已有 try/catch 守护）、playwright.config.ts、`test:e2e` 与 `test:e2e:headed` 脚本处置（移除或改 flux runner 别名，记录裁决）；**`.github/workflows/ci.yml` e2e job 处置**（playwright install + pnpm test:e2e 的独立 job 改 flux runner（含浏览器可用性前置）或删除，记录裁决——2026-11-24 draft review B1）。（Fix）
- [x] `apps/playground/vite.config.ts:18` playwright webServer 注释失准随批修正（comment-only，doc hygiene）。（Fix）
- [x] 残留资产逐引用实测（grep flux spec 引用面）后删除/保留裁决：已知 `tests/e2e/flux/a11y-axe-baseline.flux-spec.ts:3` import `../__fixtures__/axe-baseline.json`——`__fixtures__` 保留并在 handbook 标注；fixtures/helpers/select-helpers 同法实测；死目录（component-lab/exploratory/artifacts/flux-bundle-built-dist/）与 `_debug-lab.mjs`、`xlang-debug-mock-server.mjs` 按引用删除；`scripts/baselines/scanner-baselines.json` 中 xlang-debug-mock-server.mjs 的 11 处登记随批清理或注明（2026-11-24 draft review Minor 3/4）。（Fix）
- [x] DOM 断言门禁脚本：扫描 tests/e2e/flux/\*.flux-spec.ts 的 DOM 白名单断言 site（按迁移守则白名单类目：视觉截图/axe/真输入/跨 tab），产出计数基线 + 只减不增门禁（scripts/**tests**/ 入 `pnpm test`；超基线即红）。（Add）
- [x] `scripts/visual-quality/capture-visual-matrix.mjs:22` 对 `node_modules/.pnpm/playwright@1.63.0` 的深导入依赖裁决：并行 visual-quality plan 479 在途——不触碰该脚本，显式 Deferred（reopening 事件 = plan 479 收口；届时 lockfile playwright 消失前须改导入或随其删除）；knip-baseline 已登记 known debt。并评估 lockfile 实际影响面（@playwright/test 删除是否连带 playwright 包——实测 pnpm 结构后如实记录）。（Decision）
- [x] Proof: pnpm test 含新门禁绿；删除后 pnpm lint/typecheck/build 零新红。〔gate 6/6 绿；full-check 见 ## Verification〕

Exit Criteria:

- [x] root package.json 无 playwright 依赖；`grep -r "@playwright" package.json pnpm-lock.yaml` 只余历史引用零活依赖。〔实测 0 活引用；.pnpm 零 playwright 目录〕
- [x] 门禁脚本红/绿判别证据（人为 +1 site 红→移除后绿）。〔scripts/**tests**/check-e2e-dom-assertion-gate.test.ts 判别用例 + 合成 fixture 实测红→绿〕

## Phase 3 — Console v2（历史 run + 诊断页 + 视觉 diff 画廊）

Targets: `packages/flux-test-server/src/{console,console-server.ts,reporter.ts}`
Skill: none

- [x] 历史 run 持久化：reporter 落 `_tmp/flux-runs/<ts>/`（results.json + 失败 spec 诊断入口）；Console 诊断页列出历史 run、失败 spec 明细、DevSession 诊断包链接（复用 M5 DevSession 采集）。watch-only 存储（\_tmp 政策，不入 git）。（Add）〔2026-11-25 注记〕落点为 `run-history.ts`（persistRunHistory/listRunHistory/readRunHistory/resolveRunArtifact），console-server startRun 与 cli 非 open 模式双入口落盘；DevSession 对接点 = runner `runSingleSpec` finally 内 `window.__NOP_DEBUGGER_API__.sessionId` 采集（真实 run 实采 `playground-main:mww2h8o8`）；`replayUrl` 无稳定 replayer URL scheme，字段预留 + TODO 注释（按任务裁决）。
- [x] 视觉 diff 画廊：失败 run 内 visual 断言产物（ft.screenshot hash/YIQ diffRatio 超阈）在 Console 展示 base vs actual + diffRatio。（Add）〔2026-11-25 注记〕数据面从 results.json 读（extractVisualArtifacts 解析失败消息内 hash=/diffRatio= 记账，不重算）；`baseImageRef/actualImageRef` 字段预留（M3 采集面 PNG 落盘后画廊即显示，artifact 路由 `/api/runs/<id>/artifacts/<file>` 已就绪并单测）。
- [x] Console 单测扩展（console-server route 层）+ Launchpad/Runner 零回归（既有 console 单测全绿）。（Proof）〔2026-11-25 注记〕新增 `run-history.test.ts`（4 测）+ console-server.test.ts run-history routes 判别用例（list/detail/404/穿越 404/artifact）；包内 11 文件 70 测全绿（含既有 Launchpad/Runner/watch 面）。
- [x] Proof: Console v2 三面（历史 run 列表 / 失败 run 诊断 / diff 画廊）程序化验证（单测 + 一次真实失败 run 的端到端 Console 数据面）。〔2026-11-25 注记〕端到端用真实成功 run 验证（node dist/cli.js --spec demo-smoke.flux-spec.ts，dev server 4175，\_tmp/runner-lock 锁纪律）：\_tmp/flux-runs/2026-11-25T11-55-26-984Z-demo-smoke/results.json 落盘含 sessionId 诊断；console-server 起服后 /api/runs 列出该 run、/api/runs/<id> 返回全量、artifact 200、未知 run 404。失败 run + visual 断言产物面由单测判别（mock runOverride 注入 hash/diffRatio 失败 spec）覆盖。

Exit Criteria:

- [x] Console v2 三面可用且 UI 一致性门禁照常适用（ui 组件、无裸元素）。〔2026-11-25 注记〕history.tsx 仅用 Badge/Button/ScrollArea/Separator（@nop-chaos/ui），pnpm lint（react-hooks/no-array-index-key 等门禁）绿。
- [x] flux-test-server/driver 单测全绿。〔2026-11-25 注记〕flux-test-server 70/70 绿；flux-test-driver 本批零改动。

## Phase 4 — handbook 定稿 + 台账/roadmap/log 收口

Targets: `docs/references/e2e-migration-handbook.md`（新）或设计文档定稿节、§5.5 E4 续表、roadmap E4 行勘误、ledger、daily log
Skill: none

- [x] handbook 定稿：§5.1 API 映射表全文 + §5.2 守则族全文 + 能力组通道表（Wave 14 五组）+ 批次 1–14 台账指针 + Node harness 承接模式。（Add）〔2026-11-26 定稿：harness 实名/门禁/`__fixtures__` 保留注记/infra finding 现状如实〕
- [x] §5.5 续表 E4 行、roadmap E4 勘误（E3 轨道收口声明——措辞受 B1 红线约束）、ledger、daily log。（Add）〔设计文档 §5.5「E4 收尾批次」/roadmap 2026-11-26 附注/e2e-baseline-ledger 2026-11-26 增补/docs/logs/2026/11-26.md〕
- [x] Proof: flux-dir 三轮 + full-check 实测落 `## Verification`。〔2026-11-26：flux-dir 四轮如实记录——三轮全绿未达成，逐红 solo 全绿归因零重叠 + infra finding 延续在册（Wave 13/14 先例）；full-check 分项红 100% 归因并行 M1b 在途文件，本批文件集零新增红〕

Exit Criteria:

- [x] 四处文档一致；plan `## Verification` 如实。〔handbook/§5.5/roadmap/ledger 四处锚点互指一致〕

## Test Strategy

档位选择：`必须自动化`

理由：依赖删除/门禁脚本属公共基础设施契约面；Console v2 属用户可见工具面（单测 + 程序化验证）；Node harness 本身即回归测试。

## Execution

- Executor: agent_e4-20261126-recovery（2026-11-25–26；承接并行会话 2026-11-25 遗落在途产物，docs/logs/2026/11-26.md 判据在册）
- Console v2 三面（Phase 3）：sess 2026-11-25 并行会话（本会话复核 tick + flux-test-server 70/70 复绿确认）

## Draft Review Record

- dispatch review #review-20261124-2026-11-24-e4-playwright-exit-console-v2-plan-2-9f3c17ab to subagent-e4-review-iter2
- 2026-11-24：iteration 2，共识 pass #review-20261124-2026-11-24-e4-playwright-exit-console-v2-plan-2-9f3c17ab
  - iteration 1 rejected（blocking B1：ci.yml e2e job 连锁面缺失；major M1：xlang-debug "纯 Node" 定性不实；major M2：capture-visual-matrix playwright 深导入未裁决；minors 4 项）。
  - iteration 2 fresh 复核：B1 落 Phase 2 Targets + 依赖删除条（ci.yml e2e job 改 flux runner 或删、记录裁决）；M1 落 Phase 1 首条与 Goals（非纯 Node 定性改写、launcher/CDP + vite 代理 + mock server 孵化）；M2 落 Decision 条（Deferred + reopening = plan 479 收口 + lockfile 影响面实测）；test:e2e:headed、vite.config.ts:18 注释、scanner-baselines 登记、死目录/artifacts/**fixtures** 保留裁决均已入对应条目。verify 键绑定实测复核不变（test:flux + --dir cli 支持在册）；axe-core 本体保留与 axe-runner fallback 守护再证；格式门 plan-status --check receipt integrity PASS。无新 blocking，verdict pass，status 翻 active。

## Verification

- pass check e4-check2 exit=0（全链含新门禁 check:e2e-dom-assertion-gate + test:scripts 234 passed——含 e2e-legacy 两 harness 7 用例绿；log \_tmp/e4/check2.log）
- pass test:scripts e4-harness-bundle exit=0（2/2；log \_tmp/e4/bundle-harness2.log）
- pass test:scripts e4-harness-xlang exit=0（5/5；log \_tmp/e4/xlang-harness3.log）
- pass oracle e4-oracle-legacy exit=0（临时 HEAD 恢复 fixture 后 npx playwright test flux-bundle-built-dist + xlang-debug 7/7 全绿——随后两 spec 同批删除；log \_tmp/e4/oracle-legacy2.log）
- flux-dir 四轮如实记录（**三轮全绿未达成，Wave 13/14 先例同款诚实不完整记录**；红项与本批文件集零重叠，逐红 solo 全绿归因）：
  - R1：runner boot canary 4175 超时——vite 冷启动 dep-optimize 阻塞（dev server 已 up 但 optimizer 单线程 bundling；Wave 14 登记 infra finding 同类）
  - R2：248/249——gantt-scroll-preservation（solo 绿，log \_tmp/e4/solo-gantt.log）
  - R3：248/249——calendar-interaction-state（solo 绿，log \_tmp/e4/solo-r3red.log）
  - R4：246/249——gantt-scroll-preservation / graph-demo / scheduling-visual-tokens（三红全部 solo 绿，log \_tmp/e4/solo-r4-\*.log）
  - infra finding 延续在册：runner 无自持 dev server 生命周期 + 长 dir 轮热负载瞬态；reopen 事件 = 后继 runner infra plan（本 plan Non-Goal 明示不承接）
- full-check 分项（红项 100% 归因并行 mmr M1b 在途文件，本批文件集零新增红）：
  - typecheck：43 错全在 flux-renderers-content/content-renderer-definitions.test.tsx（41，M1b codemod 半途态 $1 残留）+ flux-renderers-mobile/mobile-renderer-definitions.test.tsx（2，M1b mobile-aux 在途）
  - build：唯一红 = apps/playground/src/m1b-equiv-dump.test.ts（M1b 未跟踪临时探针）；其余 46/48 tasks 绿
  - lint：唯一失败包 flux-renderers-data + flow-designer-renderers（全部位于 M1b 已改文件；本批触碰面 flux-test-server/playground/harness\*.ts lint 全绿）
  - test：唯一红 = flux-renderers-mobile mobile-renderer-definitions.test.tsx 1 用例（M1b 在途）；其余全绿
  - check：exit 0（console-baseline 随批登记 1 条 CLI 回显后全链绿）
- 门禁判别证据：check-e2e-dom-assertion-gate live exit 0；合成 +1 site 红 → 基线复位绿（scripts/**tests**/check-e2e-dom-assertion-gate.test.ts 6/6）
- scoped-verification 声明：flux-dir 未获全绿轮（热负载瞬态 + runner 生命周期 infra finding 在册，solo 归因全覆盖）；residual risk = dir 冷负载稳定性依赖后继 runner plan

## Closure

- dispatch audit #audit-20261126-2026-11-24-e4-playwright-exit-console-v2-plan-1-9d41c7e2 to agent_df2d22c1
- accepted #audit-20261126-2026-11-24-e4-playwright-exit-console-v2-plan-1-9d41c7e2: 独立 closure audit pass——tests/e2e 零 Playwright spec 残留、门禁/基线/check 链/harness 实测绿（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736 四处文档一致）、flux-dir 红项 solo 归因与 full-check M1b 在途归因经 git status 抽验属实、Console v2 flux-test-server 70/70 绿、Targets 划界零越界 payload=playwright 全量删除 + harness 2+5 绿 + 门禁入链 + handbook/§5.5/roadmap/ledger 四处 + flux-dir 四轮诚实记录

## Deferred But Adjudicated
