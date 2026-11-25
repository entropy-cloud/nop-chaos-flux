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

- [ ] 实测两旧 spec 被测面（git show 全文），设计 harness 等价承接：flux-bundle（构建→静态服务→浏览器加载冒烟，复用 runner launcher 或最小 CDP client）+ xlang-debug（**非纯 Node**——5 用例为真实浏览器 UI 驱动（goto /#/xlang-debug、CodeMirror 坐标点击、eval 断言），控制面断言经 page.request 但流量由浏览器产生；harness = launcher/CDP 浏览器执行体 + vite dev server 代理 + mock server 孵化，Wave 11 裁决缺口实为"flux runner 无服务孵化面"）。（Add）
- [ ] harness 落码 + vitest 接入（`pnpm test` 可达）；旧 spec oracle 复跑真实结果记录后删除两 spec。（Fix）
- [ ] Proof: harness 单测绿 + 旧 spec 复跑记录在案。

Exit Criteria:

- [ ] tests/e2e 根目录零 Playwright spec 残留；harness 在 `pnpm test` 全量内绿。
- [ ] `docs/logs/` 决策条目（Node harness 承接裁决）。

## Phase 2 — 删 Playwright 依赖/config/残留 + DOM 断言门禁

Targets: 根 `package.json`、`.github/workflows/ci.yml`、`playwright.config.ts`、`tests/e2e/{fixtures.ts,helpers,select-helpers.ts,_debug-lab.mjs,xlang-debug-mock-server.mjs,__fixtures__,component-lab,exploratory,artifacts,flux-bundle-built-dist}`、`scripts/baselines/scanner-baselines.json`（仅 xlang-mock-server 登记项）、DOM 断言门禁脚本
Skill: none

- [ ] 依赖删除：@playwright/test、@axe-core/playwright（axe-core 本体保留——runner 注入通道依赖；axe-runner.ts 的 @axe-core/playwright fallback 已有 try/catch 守护）、playwright.config.ts、`test:e2e` 与 `test:e2e:headed` 脚本处置（移除或改 flux runner 别名，记录裁决）；**`.github/workflows/ci.yml` e2e job 处置**（playwright install + pnpm test:e2e 的独立 job 改 flux runner（含浏览器可用性前置）或删除，记录裁决——2026-11-24 draft review B1）。（Fix）
- [ ] `apps/playground/vite.config.ts:18` playwright webServer 注释失准随批修正（comment-only，doc hygiene）。（Fix）
- [ ] 残留资产逐引用实测（grep flux spec 引用面）后删除/保留裁决：已知 `tests/e2e/flux/a11y-axe-baseline.flux-spec.ts:3` import `../__fixtures__/axe-baseline.json`——`__fixtures__` 保留并在 handbook 标注；fixtures/helpers/select-helpers 同法实测；死目录（component-lab/exploratory/artifacts/flux-bundle-built-dist/）与 `_debug-lab.mjs`、`xlang-debug-mock-server.mjs` 按引用删除；`scripts/baselines/scanner-baselines.json` 中 xlang-debug-mock-server.mjs 的 11 处登记随批清理或注明（2026-11-24 draft review Minor 3/4）。（Fix）
- [ ] DOM 断言门禁脚本：扫描 tests/e2e/flux/\*.flux-spec.ts 的 DOM 白名单断言 site（按迁移守则白名单类目：视觉截图/axe/真输入/跨 tab），产出计数基线 + 只减不增门禁（scripts/**tests**/ 入 `pnpm test`；超基线即红）。（Add）
- [ ] `scripts/visual-quality/capture-visual-matrix.mjs:22` 对 `node_modules/.pnpm/playwright@1.63.0` 的深导入依赖裁决：并行 visual-quality plan 479 在途——不触碰该脚本，显式 Deferred（reopening 事件 = plan 479 收口；届时 lockfile playwright 消失前须改导入或随其删除）；knip-baseline 已登记 known debt。并评估 lockfile 实际影响面（@playwright/test 删除是否连带 playwright 包——实测 pnpm 结构后如实记录）。（Decision）
- [ ] Proof: pnpm test 含新门禁绿；删除后 pnpm lint/typecheck/build 零新红。

Exit Criteria:

- [ ] root package.json 无 playwright 依赖；`grep -r "@playwright" package.json pnpm-lock.yaml` 只余历史引用零活依赖。
- [ ] 门禁脚本红/绿判别证据（人为 +1 site 红→移除后绿）。

## Phase 3 — Console v2（历史 run + 诊断页 + 视觉 diff 画廊）

Targets: `packages/flux-test-server/src/{console,console-server.ts,reporter.ts}`
Skill: none

- [ ] 历史 run 持久化：reporter 落 `_tmp/flux-runs/<ts>/`（results.json + 失败 spec 诊断入口）；Console 诊断页列出历史 run、失败 spec 明细、DevSession 诊断包链接（复用 M5 DevSession 采集）。watch-only 存储（\_tmp 政策，不入 git）。（Add）
- [ ] 视觉 diff 画廊：失败 run 内 visual 断言产物（ft.screenshot hash/YIQ diffRatio 超阈）在 Console 展示 base image vs actual + diffRatio。（Add）
- [ ] Console 单测扩展（console-server route 层）+ Launchpad/Runner 零回归（既有 console 单测全绿）。（Proof）
- [ ] Proof: Console v2 三面（历史 run 列表 / 失败 run 诊断 / diff 画廊）程序化验证（单测 + 一次真实失败 run 的端到端 Console 数据面）。

Exit Criteria:

- [ ] Console v2 三面可用且 UI 一致性门禁照常适用（ui 组件、无裸元素）。
- [ ] flux-test-server/driver 单测全绿。

## Phase 4 — handbook 定稿 + 台账/roadmap/log 收口

Targets: `docs/references/e2e-migration-handbook.md`（新）或设计文档定稿节、§5.5 E4 续表、roadmap E4 行勘误、ledger、daily log
Skill: none

- [ ] handbook 定稿：§5.1 API 映射表全文 + §5.2 守则族全文 + 能力组通道表（Wave 14 五组）+ 批次 1–14 台账指针 + Node harness 承接模式。（Add）
- [ ] §5.5 续表 E4 行、roadmap E4 勘误（E3 轨道收口声明——措辞受 B1 红线约束）、ledger、daily log。（Add）
- [ ] Proof: flux-dir 三轮 + full-check 实测落 `## Verification`。

Exit Criteria:

- [ ] 四处文档一致；plan `## Verification` 如实。

## Test Strategy

档位选择：`必须自动化`

理由：依赖删除/门禁脚本属公共基础设施契约面；Console v2 属用户可见工具面（单测 + 程序化验证）；Node harness 本身即回归测试。

## Execution

## Draft Review Record

- dispatch review #review-20261124-2026-11-24-e4-playwright-exit-console-v2-plan-2-9f3c17ab to subagent-e4-review-iter2
- 2026-11-24：iteration 2，共识 pass #review-20261124-2026-11-24-e4-playwright-exit-console-v2-plan-2-9f3c17ab
  - iteration 1 rejected（blocking B1：ci.yml e2e job 连锁面缺失；major M1：xlang-debug "纯 Node" 定性不实；major M2：capture-visual-matrix playwright 深导入未裁决；minors 4 项）。
  - iteration 2 fresh 复核：B1 落 Phase 2 Targets + 依赖删除条（ci.yml e2e job 改 flux runner 或删、记录裁决）；M1 落 Phase 1 首条与 Goals（非纯 Node 定性改写、launcher/CDP + vite 代理 + mock server 孵化）；M2 落 Decision 条（Deferred + reopening = plan 479 收口 + lockfile 影响面实测）；test:e2e:headed、vite.config.ts:18 注释、scanner-baselines 登记、死目录/artifacts/**fixtures** 保留裁决均已入对应条目。verify 键绑定实测复核不变（test:flux + --dir cli 支持在册）；axe-core 本体保留与 axe-runner fallback 守护再证；格式门 plan-status --check receipt integrity PASS。无新 blocking，verdict pass，status 翻 active。

## Verification

## Closure

## Deferred But Adjudicated
