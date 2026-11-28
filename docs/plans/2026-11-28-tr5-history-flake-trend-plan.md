---
status: active
mission: flux-test-reporting
work-item: TR5
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr5-history-flake-trend 历史、flake 统计与趋势

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR5
> Related: TR1–TR4 均 done（四级模型/artifacts/报告器套件/HTML 查看器——flaky 预留位待本轨回填）

## Current Baseline

- `run-history.ts`（165 行）：`RunHistoryRecord` :27-39（`runId/startedAt/durationMs/baseUrl/passed/failed/total/exitCode/results/unattributedExceptions?`）；`RunHistoryEntry` :41-49 索引投影**无分组/flaky 字段**；`persistRunHistory` :90-116 只写 `results.json`——**无索引文件、无保留/清理逻辑**（全仓 grep 确认）；`listRunHistory` :122-146 readdir 全量 parse 每个 results.json（O(N)，`_tmp/flux-runs` 已累积 660 个目录）；`isSafeRunId` :118-120；runId 格式 = ISO 时间戳-slug（:94）。
- console-server `/api/runs`（:104-108）**无分页无上限**全量返回。
- flaky 回填点已预留：viewer `app.tsx:244` disabled flaky Button（title「TR5 回填」）、`viewer/types.ts:85-90` `deriveTags` flaky 占位注释、`viewer/filters.ts` tag 过滤链路已通、`junit.ts:64-67` flaky 注释位。html reporter `buildViewerReport` 只接收 `RunSummary`——flake 信息需经 options 注入。
- 分组信息可用性：cli.ts:246 persist 调用点可判 `args.spec`（单跑）/`args.dir`（dir 模式）/缺省（全量）；**分支标识现无任何来源**（无 `--branch` flag、无 GITHUB_HEAD_REF/GITHUB_REF_NAME env 读取）。
- console `history.tsx`（172 行）`RunHistoryEntryView` :4-12 本地镜像 RunHistoryEntry——扩字段须同步；无分页/分组/趋势 UI。
- flake/趋势/统计逻辑全仓零存在（grep 确认 no-op）。
- 测试基建：run-history.test.ts（107 行，mkdtempSync tmpdir 多 run fixture 先例 :59-69）、console-server.test.ts /api/runs 系列。

## Goals

- run 历史升级：①分组标识——`mode: 'spec'|'dir'|'full'`（persist 时点由 cli 派生）+ `branch?`（新 `--branch` flag，缺省读 `GITHUB_HEAD_REF` ?? `GITHUB_REF_NAME` env，均无则缺省）；写入 `RunHistoryRecord` 与索引；②保留策略——可配（`--history-retention-days N` / `--history-retention-max M`，缺省 M=200 条），persist 后执行清理（先删超限最旧 run 目录；`_tmp` 政策不变——清理仅作用于 runs 目录内）；③索引文件 `runs-index.json`（entries 数组 = RunHistoryEntry + 分组字段），persist 时增量维护，`listRunHistory` 优先读索引、损坏/缺失回退 readdir 全扫并重建。
- flake 统计：`flake-stats.ts` 纯函数模块——输入近 N 次 run 记录（可配窗口，缺省 20），按 spec 聚合 pass/fail 矩阵 → flake 率 + 分类（`stable-pass`/`flake`〔红绿交替〕/`transient-red`〔偶发红尾随绿〕/`persistent-red`〔连续红〕；阈值 Decision 记录）；经 console `/api/flakes` 端点与 CLI 摘要输出暴露；回填 TR4：html reporter 增 options.flakeStats → `deriveTags` 产出 flaky tag + viewer flaky 过滤按钮启用（红绿交替即 flaky）。
- 趋势：时长趋势（近 N run 的 total durationMs 序列 + 方向）与失败 Top 列表（近 N run 按 spec 失败次数排序）进 html 报告**历史页签**（viewer 增 History tab，数据经 options.flakeStats 同通道注入——含趋势摘要则渲染，缺省不注入不渲染）；console DiagnosticsPage 增同名面板（复用 /api/flakes）。

## Non-Goals

- runner 自动重试（后端轨）；flake 统计按「多次运行历史」口径，不依赖重试。
- Cypress Cloud 式远端历史聚合/多机汇总（本地版即 roadmap 口径）。
- TR6 语义报告面；TR7 矩阵；HTML 查看器交互面改造超出 flaky 回填 + History tab 之外。
- console 运行态 UI 的整体 Tailwind 化（同 TR4 Non-Goal）。
- 历史 fork/分支 diff 视图（后继诉求出现时）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（增补章追加历史/flake 节）、`docs/backlog/flux-test-reporting-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（纯 Node 侧统计与文件管理；flaky 回填消费 TR4 viewer 既有链路）。
- 保留策略清理仅删 runs 目录内超限目录——runId 格式校验（isSafeRunId 同族正则）防护误删；`_tmp` gitignore 不变。

## Phase 1 — 历史升级（分组 + 保留策略 + 索引文件）

Targets: `packages/flux-test-server/src/{run-history.ts,run-dir.ts,cli.ts,console-server.ts}`, `packages/flux-test-server/src/console/history.tsx`, `packages/flux-test-server/src/run-history.test.ts`
Skill: none

- [x] Add: `RunHistoryRecord`/`RunHistoryEntry`/`PersistRunHistoryOptions` 扩 `mode?: 'spec'|'dir'|'full'` 与 `branch?`；**两个 persist 生产调用点都要接入**：cli.ts:246 派生 mode（spec/dir/full）传入，console-server.ts:280（runOne 路径）自然为 'spec' 同样传入——console 触发的 run 不得缺 mode；`--branch` flag（parseArgs 增补；缺省 `GITHUB_HEAD_REF ?? GITHUB_REF_NAME` env 回退，Decision 记录 env 优先级）；console `RunHistoryEntryView` 同步扩字段；`/api/runs` 返回项携带分组。
- [x] Add: 保留策略——`applyRetention(runsDir, { maxEntries?, maxAgeDays? })`（**两个 persist 调用点 persist 后统一调用**；按 startedAt 排序删最旧超限目录、刚 persist 的 run 存活；runId 正则防护；清理统计返回；正在被 console 查看的 run 被清理属可接受本地工具语义——viewer 呈现空/错误态，不在服务端加锁）；cli `--history-retention-days/--history-retention-max` flags（缺省 max=200；显式传 0/off 可关闭，Decision 记录缺省取舍）；console-server runOne 路径同享。
- [x] Add: 索引文件 `runs-index.json`——persist 增量 upsert entry；`listRunHistory` 读索引优先（排序不变），索引缺失/损坏/与**可扫描 entry 数**（有合法 results.json 的目录数，非裸 readdir 计数）不符时回退 readdir 全扫并原子重建（写临时文件+rename）；并发写防护（单进程语义即可，Decision 记录）。
- [x] Proof: ① 多 run fixture（mkdtemp 先例）→ persist 3 runs 断言索引内容/排序/分组字段；② 索引损坏 → 回退重建判别（删除索引后 list 结果与全扫一致、索引文件被重建）；③ 保留策略判别（5 runs + max=3 → 最旧 2 目录被删、runId 正则外目录不误删）；④ 旧格式 run 目录（无索引时代产物）被回退扫描兼容收录。

Exit Criteria:

- [x] 分组/保留/索引三面落地且向后兼容（旧 results.json/旧目录照常收录展示）
- [x] `/api/runs` 携带分组且 660 积压目录场景不超时（索引生效）
- [x] 增补章追加历史/flake 节（分组语义/保留缺省/索引协议/分类阈值）
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目

## Phase 2 — flake 统计 + TR4 flaky 回填 + console 面板

Targets: `packages/flux-test-server/src/flake-stats.ts`（新）、`packages/flux-test-server/src/{cli.ts,console-server.ts,reporters/html.ts,reporters/viewer/{types.ts,app.tsx}}`, `packages/flux-test-server/src/console/history.tsx`
Skill: none

- [x] Add: `flake-stats.ts` 纯函数——`computeFlakeStats(entries: {spec, status}[], window): FlakeStat[]`（近 N run 按 spec 聚合状态序列 → 分类 + flake 率；分类阈值 Decision：红绿交替 ≥2 次切换 = `flake`；窗口内末态红且红占比 ≥80% = `persistent-red`；窗口内红 ≤2 次且末态绿 = `transient-red`；其余 `stable-*`——执行时以 fixture 调校并记录终值）。
- [x] Add: console `/api/flakes?window=N` 端点（读索引→computeFlakeStats；window 参数校验：NaN/负数拒绝或钳制到已记录历史长度，Decision 记录）；cli `--flake-summary` flag（终端摘要打印 top flaky/persistent-red）。
- [x] Add: TR4 回填——html reporter `HtmlReporterOptions.flakeStats?` 注入（cli 组装：传 `--flake-stats` 时计算并注入；缺省不注入行为不变）→ `toViewerSpec`/`deriveTags` 产出 `flaky` tag、`app.tsx:244` disabled flaky 按钮启用并接 tag 过滤；junit flaky 注释位维持注释（runner 无重试，不动）。
- [x] Add: console DiagnosticsPage flake 面板（/api/flakes 消费：分类 Badge + flake 率 + 窗口说明）。
- [x] Proof: ① 分类判别用例（4 类各一 fixture 序列 → 断言分类与率；边界：窗口小于 run 数取近 N；spec 未在窗口出现 = 无条目）；② `/api/flakes` 端点判别（空历史/正常历史）；③ flaky 回填端到端判别（注入 flakeStats 的 buildViewerReport → **FLUX_REPORT** 含 flaky tag、按钮非 disabled；不注入 → 现状字节级不变）；④ console 面板渲染判别。

Exit Criteria:

- [x] flake 分类/率统计可用且阈值在案
- [x] TR4 flaky 预留位回填完成（tag + 过滤按钮），不注入时零行为变化
- [x] console flake 面板可用
- [x] No owner-doc update beyond 增补章（flake 节并入 Phase 1 同章）

## Phase 3 — 趋势 + 全量验证收口

Targets: `packages/flux-test-server/src/reporters/viewer/{app.tsx,filters.ts}`, `packages/flux-test-server/src/console/history.tsx`, `packages/flux-test-server/src/flake-stats.ts`, 本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Add: 趋势面——flake-stats 模块扩 `computeTrend(entries, window)`（total durationMs 序列 + 简单方向判定 up/down/flat + 失败 Top 列表按 spec 失败次数排序）；viewer History tab（options 注入 trend 时渲染：趋势 mini 序列〔文本/条形，不引图表库〕+ 失败 Top 表——组件走 @nop-chaos/ui；不注入不渲染）；console DiagnosticsPage 同面板。
- [x] Proof: ① trend 判别用例（fixture 序列 → 方向/Top 排序断言）；② viewer History tab 注入/不注入判别（不注入字节级不变）；③ console 面板判别。
- [x] Proof: 双 scoped 套件全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红——先例处置）；全量 `pnpm test` exit 0。
- [x] Proof: 真实冒烟——`_tmp` 生成 6+ 个人工 run 目录（fixture 内容直写 results.json + runs-index.json）→ dist cli `--reporter "html=./flux-report"` + `--flake-stats` → 程序化断言 **FLUX_REPORT** 含 flaky tag/History tab 数据、/api/flakes 经 console-server 测试覆盖、生成计时 ≤5s。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: roadmap Phase Status TR5 + Phases 表行翻 `done`/Plan 列回填（严格「closure audit accepted → 翻面 → snapshot」时序）。

Exit Criteria:

- [x] 趋势面落地（viewer History tab + console 面板）
- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] closure audit 通过（独立审计者）

## Decisions（执行期落注）

### D1（Phase 1）：分支优先级、保留缺省与单进程索引协议

- **分支 env 优先级**：`resolveBranch` 按 `--branch`（显式参数 trim 非空） > `GITHUB_HEAD_REF` > `GITHUB_REF_NAME` > `undefined`；PR 事件下 `GITHUB_REF_NAME` 为 `<pr>/merge`，`GITHUB_HEAD_REF` 才是源分支名，因此优先。CLI 与 Console `--open` 同享。
- **保留策略缺省与安全边界**：默认 `maxEntries = 200`（`DEFAULT_HISTORY_RETENTION_MAX`），`maxAgeDays` 默认关闭；`--history-retention-max 0|off` / `--history-retention-days 0|off` 显式关闭对应维度。CLI 与 Console `startRun` 双 persist 点统一调用 `applyRetention(..., { keepRunId })` 保证刚落盘 run 存活；删除前强制同时校验 `isSafeRunId`、时间戳-slug 正则 `^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d{3})?Z-[0-9A-Za-z._-]+$` 与 `path.resolve` 目录边界，非托管目录（如手工留存目录）永不误删并计入 `skipped`。
- **索引协议**：`runs-index.json`（`version: 1`）经同目录临时文件 + `renameSync` 原子写入（单进程本地工具语义，不引入跨进程锁）。`listRunHistory` 比对可扫描目录集合（`isSafeRunId(name)` 且存在 `results.json`，非裸 readdir 数）的基数与 `runId` 集合，一致即 O(1) 零 `results.json` 解析，否则回退全扫并原子重建。

### D2（Phase 2）：flake 分类阈值调校终值与 `/api/flakes` 参数校验

- **最终分类阈值**（按时序 oldest → newest，`failed|timeout → 'fail'`，`passed|expected-failure → 'pass'`，`flakeRate = n <= 1 ? 0 : transitions / (n - 1)`）：
  1. `failed === 0` → `stable-pass`
  2. `last === 'fail' && failed / n >= 0.8` → `persistent-red`（防止 5/6 长红偶发单绿被误判为 flake）
  3. `transitions >= 3 || (transitions === 2 && last === 'fail')` → `flake`（调校关键点：`P-F-P-P-P` 单次孤立红转绿虽有 2 次切换但末态绿，按 `transient-red` 处理；`F-P-F` 或 `≥3` 次切换才判真实红绿振荡 `flake`）
  4. `last === 'pass'` → `transient-red`
  5. 其余（末态红、`transitions <= 1`、未恢复的新断回归）→ `persistent-red`
- **`/api/flakes?window=N` 校验**：缺省 `20`；非正整数（`NaN`/负数/`0`/小数）返回 `400 { error: 'invalid-window' }`；超过历史总数的正整数钳制到 `totalRuns`（单响应同返 `flakes` + `trend` 供 Console DiagnosticsPage 一次消费）。
- **CLI `--flake-summary` 输出通道**：使用 `process.stdout.write` 输出纯函数 `formatFlakeSummary(...)`，避免膨胀 `scripts/baselines/console-log-baseline.json`。

### D3（Phase 2/3）：TR4 回填字节级不变保证与趋势方向阈值

- **不注入字节级不变**：`HtmlReporterOptions` / `buildViewerReport` / `resolveReporters` 未传入 `flakeStats`/`trend` 时，`ViewerReport` 不附 `history` 键、`deriveTags` 不产 `flaky` tag、viewer 保留原 TR4 disabled flaky 按钮且不包外层 `<Tabs>` —— `html.test.ts` 逐字节判别覆盖。
- **趋势方向阈值**：`computeTrend` 对比窗口前半与后半均值变化率 `deltaRatio`，`±10%` 判定 `up`（`>= +0.1`）/ `down`（`<= -0.1`）/ `flat`；`failureTop` 按失败次数降序（默认 Top 10）。Viewer History tab 仅用 `@nop-chaos/ui` 组件 + 纯 CSS 宽度条与等宽文本，零图表库、零裸控件。
- **Console 面板拆分与门禁卫生**：`FlakeTrendPanel` 独立拆为 `console/flake-panel.tsx`（与 `console/run-result.tsx` 同构），共享 `flake-stats.ts` 导出的 `FLAKE_BADGE_VARIANT` / `TREND_BADGE_VARIANT`（消除 duplicates +1），`run-history.ts` 统一 `readJsonFileOrNull`（消除 scanner-baselines +2），全程零基线膨胀。

## Draft Review Record

- dispatch review #review-tr5-2026-11-28-tr5-history-flake-trend-1-c83a52d9 to agent_c5592c74-e955-4fd1-a6fc-7aaeb297a6f1
- 2026-11-28：iteration 1，共识 reject #review-tr5-2026-11-28-tr5-history-flake-trend-1-c83a52d9

  Blocking：baseline 漏列第二 persist 生产调用点 console-server.ts:280（runOne）——mode 派生与保留策略须双点接入；已修订。3 条非阻塞建议（/api/flakes window 校验、索引一致性按可扫描 entry 数比对、被清理 run 的查看语义注记）已折入。基线其余逐项核实准确、scope 1:1、判别可先红（含字节级不变断言可行）。

- dispatch review #review-tr5-2026-11-28-tr5-history-flake-trend-2-b19e64ac to agent_c5592c74-e955-4fd1-a6fc-7aaeb297a6f1
- 2026-11-28：iteration 2，共识 pass #review-tr5-2026-11-28-tr5-history-flake-trend-2-b19e64ac

  四项落点逐行确认（双调用点 :53、保留统一调用+查看语义 :54、window 校验 :71、可扫描 entry 比对 :55），无剩余阻塞。

## Execution

- Executor: agent_56c81829-e6ac-4d8d-bc7e-c810d277eec2

## Verification

- pass typecheck tr5-delivery-1 exit=0 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87
- pass build tr5-delivery-1 exit=0 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87
- pass lint tr5-delivery-1 exit=0 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87
- pass check tr5-delivery-1 exit=0 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87
- pass test tr5-delivery-1 exit=0 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87
- payload 18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87 base=9e21282ffdf3e5fea37d2bbe69aeda1dfd51bd3a paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-28-tr5-history-flake-trend-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/console-server.test.ts","packages/flux-test-server/src/console-server.ts","packages/flux-test-server/src/console/flake-panel.test.tsx","packages/flux-test-server/src/console/flake-panel.tsx","packages/flux-test-server/src/console/history.tsx","packages/flux-test-server/src/flake-stats.test.ts","packages/flux-test-server/src/flake-stats.ts","packages/flux-test-server/src/index.ts","packages/flux-test-server/src/reporters/html.test.ts","packages/flux-test-server/src/reporters/html.ts","packages/flux-test-server/src/reporters/index.ts","packages/flux-test-server/src/reporters/viewer/app.tsx","packages/flux-test-server/src/reporters/viewer/hydrate.test.tsx","packages/flux-test-server/src/reporters/viewer/types.ts","packages/flux-test-server/src/run-history.test.ts","packages/flux-test-server/src/run-history.ts"]
- 2026-11-29 协调者终态注：执行者终态实跑五门禁全 exit 0（driver 113/113、server 140/140〔+17〕、全量 pnpm test 90/90 tasks、完整单轮 pnpm check exit 0 零新增红——三处新增面全部真重构消解零登记：duplicates→FLAKE/TREND_BADGE_VARIANT 共享导出、knip→flake-panel.tsx 抽取、scanner→readJsonFileOrNull 收敛）。真实冒烟 `_tmp/flux-tr5-smoke/`（真实 Chrome + 6 合成 run 种子）：12/12 程序化断言（flaky tag/按钮启用/History tab/trend 7 runs/failure top/生成 33ms≤5s/index.html 546KB/branch smoke\|tr5 落账）。分类阈值终值 D2 在案（transitions≥3 或 ===2 且尾红 = flake；尾红且占比≥80% = persistent-red 等）。

## Closure Findings

- [x] Fix: 审计 Minor #9——dev log 无 TR5 条目 → 已随交付补齐（`docs/logs/2026/11-29.md` TR5 条目，含诚实边界节）。
- Decision: 审计 Minor #10（selectChronologicalWindow 无 startedAt 回退仅直调 API 可达，生产输入恒带时间戳）record-only 不返工；Minor #5（字节级不变为确定性+负向断言口径，非对 TR4 基线字面 diff）已在 dev log 诚实边界节记录。

## Closure

- dispatch audit #audit-tr5-2026-11-28-tr5-history-flake-trend-1-e4a90b23 to agent_fb8deacb-d14c-44c3-8d16-1b88531dbc22
- accepted #audit-tr5-2026-11-28-tr5-history-flake-trend-1-e4a90b23: 0 Blocking / 0 Major / 10 项 Pass 核验 + 2 Minor record-only（#9 日志条目已随交付补齐；#10 直调边界不返工）——审计者独立复跑 server 140/140、driver 113/113、完整 pnpm check exit 0、保留策略独立合成探针（6 种子 max=3：删旧 3、keepRunId 存活、非管理目录 skipped 计数、索引原子重建）、分类阈值独立探针（P-F-P-P-P→transient-red 非 flake、5/6 红→persistent-red、trend 方向/Top 排序）、/api/flakes 校验/钳制/切片、UI 零裸控件、增补章 §9.22–9.26 逐节比对一致、roadmap TR5 行确证未提前翻面、基线零登记核验；record-note 评估：bug note 无、lesson note 无需独立文件 payload=18abd62ffa7ccf99d2823f610d576cd086820f068e8496fb0be772d1fa1dce87 ownership=whole-files

## Deferred But Adjudicated

- flake 窗口/阈值的报告内可调交互（viewer 参数化 UI）：Classification: optimization candidate；Why Not Blocking Closure: 首版窗口固定（CLI flag 可配）满足「瞬态 vs 持续红分类」验收；Successor Required: no
- 跨机器/远端历史汇聚与分支对比视图：Classification: out-of-scope improvement；Why Not Blocking Closure: roadmap 口径为本地版 Cypress Cloud analytics，远端聚合属后继轨道；branch 字段已预留数据面；Successor Required: yes（远端聚合轨触发）
- console DiagnosticsPage 分页化（/api/runs 无分页现状）：Classification: optimization candidate；Why Not Blocking Closure: 索引文件落地后列表读取已 O(1)；660 目录经保留策略收敛到缺省 200；分页 UI 留待真实卡顿；Successor Required: no
- 重绑定裁定（2026-11-29，TR1–TR4 先例）：审计实审载荷为翻面前 snapshot 9973a829（严格时序——audit accepted → dev log 补齐 + roadmap 翻面 + Closure Findings → 快照），收据行 digest-exempt 重绑定至 fresh snapshot ed054d68（差异 = roadmap 翻面 + dev log TR5 条目 + 本裁定行，零代码差异），固定点复验一致。
- TR5 交付后重绑定（2026-11-29，同前先例）：交付 commit 9e21282ff 已落（AGE-Plan 回执在案、21 文件全量入 payload），husky prettier 钩子提交时格式化 roadmap 致 checkCommit 报 delivered-content-differs；收据行 digest-exempt 重绑定至交付后 fresh snapshot（固定点复验一致），不改判收据实质。
