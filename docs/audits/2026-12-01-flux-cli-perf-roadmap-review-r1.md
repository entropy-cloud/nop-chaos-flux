# flux-cli-performance Roadmap & Mission 共识审查记录（Round 1）

- 审查日期：2026-12-01
- 审查轮次：Round 1（独立 fresh session，review-only）
- 被审对象：
  1. `docs/backlog/flux-cli-performance-roadmap.md`
  2. `docs/archive/missions-2026-11-22/flux-cli-performance.json`
- 审查基准：
  - `docs/backlog/00-roadmap-authoring-guide.md`
  - `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`
  - `docs/archive/missions-2026-11-22/audit-remediation-r2.json`（及同日 `audit-remediation-r3.json`、`platform-hardening-b.json`、`ai-invariant-loop.json`）
  - `docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`
  - `docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`
  - `docs/lessons/19-horizon-goals-cannot-be-self-narrowed-by-ai-drafting.md`
  - `docs/context/ai-autonomy-policy.md`
  - `.agents/skills/nop-git/SKILL.md`
  - live 仓库代码与历史（`packages/flux-test-server/src/{cli.ts,runner.ts,launcher.ts,bridges.ts,clock-shim.ts}`、`packages/flux-test-driver/src/{expect-web.ts,locator.ts}`、`tests/e2e/flux/`、`_tmp/b1-evidence/input-suggest-report.json`、git commit `72f5bb025` 与 `f8a02ced1~1`、`package.json`、`.gitignore`）
- **Verdict**：**`revised`**（8 Blocker / 7 Major / 5 Minor；须修正全部 Blocker 后进入 Round 2 独立复审）

---

## 1. 逐维度审查结论

| 维度                           | 结论     | 核心发现摘要                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ① 合规（结构 / 粒度 / 状态机） | **FAIL** | 缺失必填 `## 规则`（Rule）节（连带缺少提交纪律、`commitFormat`、独立 closure 规则与 R.0 预授权落位）；`B1.1`/`B1.2` 与 `P1` 粒度/边界未对齐单 plan 可闭环交付；状态机初始值全 `todo` 合法。                                                                                                                                                                                                                                                           |
| ② 内部一致性                   | **FAIL** | 3 处 Blocker 级矛盾：P1「缺省并发 + 共享 boot」与 P4「单窗口多实例」架构重叠且缺多实例退出参数；`mission.json` 指向的「roadmap 横切 8 R.0 预授权」悬空；「双基线全量 249 wall」与 B1.2「独立最小 harness」自相矛盾。另有 Mermaid 依赖图断链（`P0 --> D` 与 `D1..D4` 未连线）及表↔图冲突。                                                                                                                                                             |
| ③ 事实基础（live 核验）        | **FAIL** | 3 处 Blocker 级事实错误：`input-suggest` 0.86× 根因实为 `expectWeb.toBeHidden()` 透传 `timeoutMs` 至 `locator.isVisible()` 导致 3 次死等共烧 13.32s/16.57s（80.4%），而非 `TODO(migrate-debt)` 整页扫描（该 spec 0 处）；`runner.ts` 在 `--dir` 下**已具**单进程 browser+gateway boot 复用；历史 commit `72f5bb025` 仅剩 203 个旧 `.spec.ts`（Wave 1 前 `f8a02ced1~1` 为 303 个），并非 249 组对齐。另 `packages/flux-test-server/README.md` 不存在。 |
| ④ mission 对齐                 | **FAIL** | `commitFormat`（`perf(flux-cli): <description>`）在 roadmap 全文零出现；`packages/ui/src/index.ts` 被私自降级为 `plan-first`（违背 `ai-autonomy-policy.md:47` `ask-first` 与 `:19` Ratchet rule）；`description` 缺失第④项沿用指针且 R.0 指针悬空；`variant: "linear"` 语义错配先例（先例为推理档位 `"max"`）；`commands.b1-harness` 填入不可执行自然语言占位符。                                                                                     |
| ⑤ 门禁纪律                     | **FAIL** | 横切 3「全面超越」存在 `≥1×` 与 `≥0.9×` 数学自矛盾，且缺公式、冷/热启动、并发度、采样次数 N；B1.3 将浏览器耗时基准硬塞入静态门禁 `pnpm check` 不可执行且选错模板（应仿 `check:bundle-size` 分离离线台账校验与在线实测）；R.0 收敛判据缺度量口径、轮次上限与「收敛但未超越」升级分支。                                                                                                                                                                 |
| ⑥ 遗漏与风险                   | **FAIL** | 遗漏 `expectWeb` 负向/嵌套超时反转 bug（全仓 199 处）；worktree 建议路径 `_wt/flux-cli-perf` 落在仓内且不在 `.gitignore`，违反 `nop-git` 规范；Cypress 基线拖到 P1–P4 之后导致全程盲飞并违背 Lesson 19 早期人验前移；缺少 Playwright 冻结/漂移策略、Cypress 版本与依赖隔离、基准噪声控制协议；主仓在飞 WIP 已涉及 `flux-test-server/src/console/*` 与 19 个 flux-spec，并非「零交叉」。                                                               |

---

## 2. 逐维度证据详情

### 维度 ① 合规（FAIL）

- **结构核对**（对照 `docs/backlog/00-roadmap-authoring-guide.md:75-90`、`docs/skills/roadmap-and-mission-authoring-with-consensus-review.md:55`）：
  - Header（roadmap:1–5）、目的（:7–9）、Phase Status 唯一动态区（:11–32）、框架/平台复用（:34–39）、当前基线（:41–46）、Phases 总表（:48–57，不重复 Status 列符合 Anti-Pattern :137）、Phase Details（:59–75，无实现步骤和 checkbox）、依赖图（:77–96）、横切关注点（:98–108）均具备。
  - **缺失 `## 规则`（Rule）节**（roadmap:108 后直接跳至 `## 共识审查记录` :110）。导致 authoring/update 规则、状态写回、独立 fresh-session closure audit、提交纪律与 `commitFormat`、R.0 展开器预授权规则无处落地。
- **粒度核对**（`00-roadmap-authoring-guide.md:26-30`）：
  - `P0.1`、`D1`–`D4`、`P2`、`P3`、`P4`、`P5`、`B1.3`、`MV`、`MG` 单项范围基本符合「一个 plan 可完成」。
  - `B1.1`（Playwright 全量 249 对照）与 `B1.2`（Cypress 独立 harness 对照）在 Phase Status 拆为两项，但在 Phase Details（:71）和依赖图（:87）合并为一处，且若按横切 3 对 Cypress 要求全量 249 wall 则远超单 plan 能力。
  - `P1`（:22, :66）打包了 runner 去单例并发重构 + 6 个 CLI 参数 + 失败隔离 + 重试 + 全量 249 等价性验证，且与 `P4` 架构边界未切清，单 plan 风险偏高。
- **状态机核对**：
  - Phase Status 16 个工作项均为 `todo`，无预填 `planned`/`done`，无里程碑级状态，共识审查记录表留空待登记，合规。

### 维度 ② 内部一致性（FAIL）

1. **P1 vs P4 架构边界冲突 + 参数面缺口**（见 B-4）：
   - Phase Status `P1`（roadmap:22）要求「缺省并发（`--workers N`，缺省 = min(cpu-1, 8)）… 共享 boot」；`P4`（:25）要求「单窗口多实例 v1：单浏览器进程 N Target（tab）池」。若 `P1` 共享单浏览器并开 N 并发，则它已经等价于 `P4` 却在依赖图中不依赖 `D2`（tab 隔离设计）；若 `P1` 是 N 个独立浏览器进程，则与「共享 boot」矛盾。
   - 参数面不自洽：`P3`（:24）使用 `--reuse-browser` 与 `--no-reuse-browser`，`D1` 参数面清单（:62）缺 `--reuse-browser` 且缺多实例退出参数；横切 2（:101）却称「所有提速机制（并发/boot 复用/多实例）缺省开启，行为变化通过显式参数退出（`--serial`/`--no-reuse-browser`/`--workers 1`）」，漏掉多实例退出参数；且 `P1` 在 Phase Status 提前写死 `min(cpu-1, 8)` 而 `D1` 声称定稿 worker 池大小。
2. **R.0 展开器预授权指针悬空**（见 B-5）：
   - `flux-cli-performance.json:3` 声明：`R.0 递归展开器的 R.n 追加由 roadmap 横切 8 预授权（附触发证据回写）`。
   - 核对 roadmap 横切 8（roadmap:107）：内容为「Horizon-goal 三硬规（lesson 19）」，只字未提 R.0 预授权。双向核对失败（违反元提示词规则 4）。
3. **「双基线全量 249 wall」与 B1.2 自相矛盾**（见 B-3）：
   - `B1.2`（roadmap:28）为「Cypress 同场景 harness 对照（独立最小 harness）」，不跑 249 个 spec；但横切 3（:102）与 `mission.json:30` 要求「双基线（Playwright 1.63 样本 + Cypress 真实引擎）在全量 249 wall + 逐场景组 median/p95 两个口径下均 ≥1×」。
4. **Mermaid 依赖图断链 + 表↔图冲突**（见 M-1）：
   - roadmap:81 `P0[P0.1 harness] --> D[D1-D4 设计批]` 后，:82–85 为独立节点 `D1`/`D3`/`D4`/`D2`，节点 `D` 与 `D1..D4` 无任何连线，图中 `P0.1` 与设计批子项断开。
   - Phases 总表（:56）写 `R 递归循环 | Dependencies: B1.1/B1.2`，而依赖图（:91–92）写 `B1 --> B13[B1.3 ratchet] --> R0`。按 `00-roadmap-authoring-guide.md:97` 表胜于图，二者冲突。
   - Phases 总表（:57）写 `MV/MG | Dependencies: R 收敛`，遗漏了依赖图中的 `P5 --> MV`（:94）及 `B1.3`。
5. **P5 放弃/可行双分支不闭合**（见 M-6）：
   - `D2`（:63）与 `P5`（:26, :70）仅写「不可行则书面收口/放弃」，未锚定横切 8（:107）要求的「人工签字」；若 `P5` spike 判定**可行**，后续生产代码落地无对应工作项承接。

### 维度 ③ 事实基础（FAIL）

1. **`input-suggest` 0.86× 根因与 live 代码及 B1 原始证据不符**（见 B-1）：
   - Roadmap（:23, :45, :67）沿用 B1 报告（:25）推测，将 `input-suggest` 慢 16% 归因于「E3 `TODO(migrate-debt)` 整页扫描断言（缺 exact-text locator）」，并将 P2 验收定为「落地 exact-text locator + 批量断言后 `input-suggest` 反超 Playwright（0.86× → >1×）」。
   - **Live 实测核验**：
     - `rg -n "migrate-debt" tests/e2e/flux/input-suggest.flux-spec.ts` 输出 **0 条**；通读 `tests/e2e/flux/input-suggest.flux-spec.ts`（117 行），无任何整页文本扫描（含 `TODO(migrate-debt): getByText unsupported — whole-page innerText scan` 的是 `tests/e2e/flux/crud-demo.flux-spec.ts:20,50`，而 `crud-demo` 已经 2.8× 领先）。
     - 读取 B1 原始 JSON 证据 `_tmp/b1-evidence/input-suggest-report.json`：总耗时 `16569ms` 中，3 次 `expectWeb(list).toBeHidden()` 耗时分别为 **`3004.8ms`**（:47）、**`5157.9ms`**（:79）、**`5159.0ms`**（:127），合计 **`13321.7ms`（占总耗时 80.4%）**！
     - 读取源码 `packages/flux-test-driver/src/expect-web.ts:49-54` 与 `packages/flux-test-driver/src/locator.ts:176-186`：`toBeHidden(options)` 将含 `timeoutMs` 的 `options` 透传给 `locator.isVisible(options)`，而 `isVisible` 内部执行 `retry(..., opts?.timeoutMs ?? Math.min(defaultTimeoutMs(), 1_000))` 等待元素变为可见，直到完整超时抛出异常被 `catch` 才返回 `false`。由此导致每次对隐藏元素的 `toBeHidden` 必定空等满超时（默认 1s，显式传 3s/5s 则空等 3s/5s）。同类反转/嵌套超时同样存在于 `not.toBeVisible`、`toBeDisabled`、`not.toBeEnabled` 等断言中；`rg -n "toBeHidden|not\.toBeVisible" tests/e2e/flux/ | wc -l` 实测全仓 **199 处**。
2. **「无 boot 复用 / 逐 spec 独立 boot」与 live `runner.ts` 不符**（见 B-2）：
   - Roadmap（:9, :44–45）声称 flux-test-server CLI「逐 spec 独立 boot」「无 boot 复用」。
   - **Live 源码核验**：`packages/flux-test-server/src/runner.ts:147-150, 327-390` 在 `runSpecs()` 中只调用一次 `new TestGateway()` 与一次 `launchBrowser()`，并在 `for (const specPath of options.specPaths)` 循环中对所有 spec 复用同一 browser 实例（每个 spec 仅 `browser.newPage()` / `page.close()`）。B1 出现 3 次 boot 是因为 `packages/flux-test-server/src/cli.ts:57-58` 的 `--spec` 仅支持单文件，B1 分别拉起了 3 次 CLI 进程。当前真正阻塞同进程并发的是 `runner.ts:110` 模块级单例 `let activePage: PageHandle | null = null`、单 `window`（`:156`）、单 `lastMouse`（`:155`）、单 `bridgeState.axeInjected`（`:331`）。
3. **Playwright 历史基线 `72f5bb025` 非 249 组对齐**（见 B-3）：
   - Live 实测 `find tests/e2e/flux -name "*.flux-spec.ts" | wc -l` = **249**（与 roadmap 一致）。
   - Live 实测 `git ls-tree -r --name-only 72f5bb025 tests/e2e/ | grep -E '\.spec\.ts$' | grep -v flux-spec | wc -l` = **203**（该 commit 处于 E3 Wave 5 后、Wave 6 前，前 5 批旧 Playwright spec 已删，另含 105 个 `.flux-spec.ts`）；而 E3 Wave 1 前 `f8a02ced1~1` 共有 **303** 个旧 `.spec.ts`。且 B1 报告（:14, :30, :32）已明言 3 组样本中旧 spec 即有 2/16 因应用语义漂移失败，且「需要 249 组旧 spec 对齐，超出本次样本」。
4. **其他事实与引用存在性抽查**：
   - B1 比率核对：`crud-demo 2.8×`（11.0s vs 30.4s）、`kanban-demo 7×`（4.4s vs 30.8s）、`input-suggest 0.86×`（16.6s vs 14.3s）、三组合计 `≈2.4×`（32.0s vs 75.5s）、wall `40.7s vs 41.6s`，与 B1 报告（:18–23）一致（Minor：roadmap:44 未写出 40.7s vs 41.6s 精确值，亦未注明 2.8×/7×/0.86× 为不含 CLI boot 的 spec 时长）。
   - `TODO(migrate-debt)` 全仓实测 361 处，与 11-28 报告（:141）一致。
   - 905 profile 泄漏前例：live 核实 `git show 78c11471a` 与 `docs/logs/2026/11-20.md:11`（tmpdir 905 泄漏 ≈115GB），`packages/flux-test-server/src/launcher.ts:99-149` 已补 `rmSync` 清理，准确。
   - 引用文件核查：
     - `docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`：存在。
     - `docs/research/2026-11-17-flux-test-backend-design.md`：存在。
     - `docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`：存在。
     - `packages/flux-test-server/README.md`（roadmap:52 P0 Owner Doc）：**不存在**。
     - `docs/testing/e2e-baseline-ledger.md`（roadmap:38, :55）：存在，但实为 **PH-9 失败用例归因台账**（记录 unexpected/flaky/stable red），`scripts/check-e2e-flake-ledger.mjs` 实为 `@watch-only` 失败名单校验（且仅扫描 `.spec.ts`），二者均非性能数值 ratchet 设施；仓库真正的数值棘轮先例是 `scripts/check-bundle-size.mjs` + `scripts/baselines/bundle-size-baseline.json`。
     - `xlang-debug-mock-server`（roadmap:39）：已迁至 `scripts/__tests__/fixtures/xlang-debug-mock-server.mjs`（WebSocket 调试协议 mock，与多 tab 隔离弱相关）；`flux-test-server` 内检索 `seed` 为 console 历史回显 seeding（`console/app.tsx:47`）与 probe seeds（`probe.ts:140`），非测试隔离机制，在飞的 `static-seeding` 位于 `nop-debugger`（见 `audit-remediation-r3-roadmap.md:93`）。
     - `Emulation.*` 时区/时钟 shim（roadmap:39）：时区/viewport/touch 确走 `Emulation.*`（`bridges.ts:132`、`launcher.ts:237,270`），但 `clock-shim.ts:5` 明确注明时钟 shim 是页内 `Runtime.evaluate` 注入，非 `Emulation.*` CDP 命令。

### 维度 ④ mission 对齐（FAIL）

对照 `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md:65-74` 与 `docs/archive/missions-2026-11-22/audit-remediation-r2.json`：

- **字段集**：`name`/`description`/`roadmapPath`/`plansDir`/`planGuide`/`auditsDir`/`contextDir`/`moduleDir`/`commands`/`prompts`/`commitFormat`/`model`/`variant`/`status`/`startDate`/`owner`/`exitCriteria`/`targetDate` 均存在，`roadmapPath`、`planGuide` 及 `prompts` 4 个路径均存在。
  - **字段值错配**：`variant: "linear"`（先例 `audit-remediation-r2.json`、`platform-hardening-b.json`、`ai-invariant-loop.json` 中 `variant` 均为模型推理档位 `"max"`，而非路线图形态）；`model: "default"`、`owner: "unassigned"` 较粗糙；`commands.b1-harness`（:16）写入自然语言说明而非可执行命令，且缺少已有入口 `"test:flux": "pnpm test:flux"`（`package.json:85`）。
- **`description` 四项覆盖**：
  1. 范围 + 范围排除：已覆盖。
  2. 授权：**违反 `docs/context/ai-autonomy-policy.md`**（见 B-6）：`packages/ui/src/index.ts` 在 `ai-autonomy-policy.md:47` 为 `ask-first`，`mission.json:3` 与 roadmap 横切 5（:104）将其写为「需 plan 内理由」（实质降级为 `plan-first`），违背 Ratchet rule（`:19`）；`flux-core/src` 漏写 `docs/architecture/flux-core.md` owner doc 要求；漏提 `packages/flux-test-server/src/index.ts` 与 `packages/flux-test-driver/src/index.ts` 公共导出面受 `ai-autonomy-policy.md:36` 约束。
  3. 派生机制：指向「roadmap 横切 8 预授权」为**悬空引用**（见 B-5）。
  4. **沿用指针**：**缺失**（未声明复用既有哪个 roadmap/机制的具体节，也未明说独立不沿用）。
- **`commitFormat` 一致性**：`mission.json:24` 为 `"perf(flux-cli): <description>"`，roadmap 全文零处出现该格式或提交纪律（见 B-5）。

### 维度 ⑤ 门禁纪律（FAIL）

1. **「全面超越」实证定义不可判定**（见 B-3）：
   - 横切 3（roadmap:102）同时写「全量 249 wall + 逐场景组 median/p95 两个口径下均 ≥1×（含 p95），且样本场景组无一项 <0.9×」：若每组 median/p95 均 ≥1.0×，则「无一项 <0.9×」为逻辑冗余/自相矛盾；Cypress 无全量 249 wall；未定义倍速公式、冷/热启动口径、并发度对齐、采样次数 N。
2. **B1.3 ratchet 门禁进 `pnpm check` 不可执行**（见 B-7）：
   - `pnpm check`（`package.json:18`）为无浏览器静态检查链；未区分「进 `pnpm check` 的离线基线台账/产物校验脚本」与「独立在线实测命令」，且「只许变快」零容差在实机负载波动下必然高频假红。
3. **R.0 收敛判据不完备**（见 M-5）：
   - 「连续一轮边际收益 <5% 且手段清单空 → R 里程碑收口」（roadmap:73）：「连续一轮」语病；未指明 <5% 针对哪个指标；未处理「清单空且收益 <5% 但仍未达到全面超越」的阻断/人工介入分支；无轮次上限保护；未衔接横切 8「手段出清单需人工签字」。
4. **Closure 独立性**：因缺失 `## 规则` 节，未在规则中固化每个 work item 均须独立 fresh session draft review + closure audit（仅在 MV 提到「独立 closure audit」）。

### 维度 ⑥ 遗漏与风险（FAIL）

1. **遗漏头号已知性能根因**：`expectWeb` 负向/嵌套超时反转 bug（199 处 `toBeHidden|not.toBeVisible`，占 `input-suggest` 80.4% 时间），见 B-1。
2. **Worktree 路径违规 + 蛋生鸡问题**（见 B-8）：roadmap:5 建议 `_wt/flux-cli-perf`（仓内路径），但 `.gitignore` 未忽略 `_wt/`，且 `.agents/skills/nop-git/SKILL.md:28-31` 明确禁止 worktree 建在仓内（必须建在主仓平级目录，如本机已存在的 `/Users/abc/app/nop-chaos-flux-wt/` 下平级目录 `../nop-chaos-flux-cli-perf`）。且把 worktree 搭建塞进 P0.1 导致 P0.1 自身执行地循环依赖。
3. **主仓在飞 WIP 交叉风险**：live `git status -s` 显示主仓当前有未提交修改涉及 `packages/flux-test-server/src/console/{app.tsx,last-run.ts,wt13-surfaces.test.tsx}` 及 19 个 `tests/e2e/flux/*.flux-spec.ts`（含 B1 样本 `crud-demo.flux-spec.ts`、`kanban-demo.flux-spec.ts`），与 roadmap:5「在飞 WIP 与本路线图文件零交叉」不符——worktree 隔离了开发期，但合入 master 时存在明确冲突面，需在横切 1 显式声明避让边界（不触碰 `console/`，改 spec 前同步最新 master）。
4. **Cypress 早期实测滞后 + 安装/隔离/公平性缺失**（见 M-2）：Cypress 基线被排在 P1–P4 全部完成后（B1.2），违背 Lesson 19「起草/起步期做早期实测对比」原则；同时缺精确版本固定（如 `cypress@16.4.0`）、仓外安装隔离（避免污染主仓 `package.json`/`pnpm-lock.yaml` 和 `check:workspace-manifest-deps`/`audit:knip`）、场景矩阵规模及双方 artifact（截图/视频/trace）开关对齐。
5. **旧 Playwright 基线冻结策略与基准噪声控制缺失**（见 M-3）：未继承/固化 B1 的 worktree + `@playwright/test@1.63` 隔离方案、未规定漂移失败用例处置口径；全文无 warmup 轮、A/B/C 交替采样防时序漂移、独占机器负载门控、环境元数据（CPU/内存/Chrome 版本/并发度）落盘要求。
6. **Lesson 19 三硬规缺少可操作落盘机制**（见 M-7）：未规定人签表落盘路径与格式、未认定起草期早期人验由哪份材料承担、未将防降维自查纳入每个 plan closure audit 门禁。
7. **D3 批量断言协议假设待先证后做**（见 m-3）：`flux-test-driver` 运行在页面内同事件循环，DOM/语义断言本身无逐条 CDP 往返；真正跨 CDP 的是 `ft.input.*` 与 `gateway` 上报帧，需在 D3 先 profile 实证哪些耗时属于页内轮询（50ms sleep + `toBeHidden` bug）、哪些属于真实 CDP 往返。

---

## 3. 分级问题清单

### Blocker（必修，共 8 项）

| ID      | 维度 | 位置                             | 问题描述                                                                                                                                                                                                                                                                                                                                                                                             | 修正要求                                                                                                                                                                                                                                                                                                 |
| ------- | ---- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **B-1** | ③⑥   | roadmap:23,45,67                 | 将 `input-suggest` 0.86× 归因为 `TODO(migrate-debt)` 整页扫描与 live 事实不符：`input-suggest.flux-spec.ts` 0 处 `migrate-debt`；`_tmp/b1-evidence/input-suggest-report.json` 证实 13.32s/16.57s（80.4%）耗于 3 次 `expectWeb.toBeHidden()`，源码根因为 `expect-web.ts:49-54` 透传 `timeoutMs` 至 `locator.ts:176-186` `isVisible()` 导致死等满超时（全仓 199 处）。原 P2 方案无法达成自身验收目标。 | 更正基线与 D3/P2 根因描述，将修复 `expectWeb` 负向/嵌套超时反转 bug（单次即时 probe + 外层轮询）作为 D3/P2 核心交付项，并核查同类 `isEnabled`/轮询断言。                                                                                                                                                 |
| **B-2** | ③    | roadmap:9,44-45,68               | 声称当前 CLI「逐 spec 独立 boot / 无 boot 复用」违背 live code：`runner.ts:147-150,327-390` 在 `--dir` 批量模式下已实现单次 browser+gateway 复用；B1 多次 boot 是因 `--spec` 仅支持单文件。                                                                                                                                                                                                          | 如实区分三层基线：① `--dir` 同进程 boot 复用（已有）；② CLI 多 `--spec`/glob 批量 + 进程内并发（缺失，归 P1，并点出 `runner.ts:110` `activePage` 等单例耦合）；③ 跨 CLI 常驻 daemon 复用（缺失，归 P3）。                                                                                                |
| **B-3** | ②③⑤  | roadmap:27-28,71,102; mission:30 | 「双基线全量 249 wall + 逐场景组 median/p95 均 ≥1× 且无一项 <0.9×」存在三重硬伤：① `72f5bb025` 仅有 203 个旧 Playwright `.spec.ts`（Wave 1 前为 303 个且含漂移红）；② B1.2 Cypress 仅为最小 harness，不存在 249 wall；③ `≥1×` 与 `≥0.9×` 数学自相矛盾，且缺倍速公式、冷/热启动、并发度对齐与采样次数 N。                                                                                             | 分离 Playwright（冻结对齐集 wall + 漂移处理规则 + 同场景组）与 Cypress（冻结代表性场景矩阵，如 12–15 场景）的判定口径；消除 `≥1×` 与 `≥0.9×` 矛盾（明确主口径与下限口径）；补齐公式、冷/热启动、并发度与 N 次采样规范，并同步更新 `mission.json` `exitCriteria`。                                        |
| **B-4** | ②    | roadmap:22,24-25,62,101          | P1「缺省并发 + 共享 boot」与 P4「单窗口多实例」架构边界重叠且依赖图并行无依赖；D1 参数面遗漏 `--reuse-browser` 及多实例退出参数（与横切 2 冲突）；P1 提前写死 `min(cpu-1, 8)` 与 D1「定稿」冲突。                                                                                                                                                                                                    | 明确 P1（多浏览器进程 worker 池并发，每 worker 复用自身 browser）与 P4（收敛为单浏览器进程 N Target/tab 池 + tab 级隔离）的递进边界；在 D1 补齐完整参数面（含多实例开关/退出参数与 `--serial` vs `--workers 1` 语义），去掉 Phase Status 中提前写死的默认公式（或注明以 D1 定稿为准）。                  |
| **B-5** | ①②④  | roadmap:107-115; mission:3,24    | 三连缺口：① `mission.json:3` 引用「roadmap 横切 8 R.0 预授权」悬空（横切 8 为 Lesson 19）；② roadmap 缺失必填 `## 规则`（Rule）节；③ `mission.json:24` `commitFormat`（`perf(flux-cli): <description>`）在 roadmap 全文零出现。                                                                                                                                                                      | 补齐 roadmap `## 规则` 节：写明粒度/状态写回、独立 fresh-session draft review & closure audit、提交纪律与逐字符一致的 `commitFormat`（`perf(flux-cli): <description>` + `tools/commit-plan.mjs`）、R.0 展开器预授权条款（附触发证据回写）；修正 `mission.json:3` 指针指向 `roadmap §规则`。              |
| **B-6** | ④    | roadmap:104; mission:3           | 将 `packages/ui/src/index.ts` 保护规则写为「需 plan 内理由」，私自将 `ai-autonomy-policy.md:47` 的 `ask-first` 降级为 `plan-first`（违背 `:19` Ratchet rule）；`flux-core/src` 漏写 `docs/architecture/flux-core.md` owner doc 要求；漏提 `flux-test-server`/`flux-test-driver` `src/index.ts` 导出面约束。                                                                                          | 恢复 `packages/ui/src/index.ts`（及认证/安全边界）为 `ask-first`（触及前必须人工确认）；补齐 `flux-core/src` 的 owner doc 要求及 `packages/*/src/index.ts` 变更声明，同步 roadmap 横切 5 与 `mission.json:3`。                                                                                           |
| **B-7** | ⑤    | roadmap:29,38,72                 | B1.3 将需真实浏览器的 per-case/全量 wall 基准直接「进 `pnpm check`」，且错误类比失败名单门禁 `check:e2e-flake-ledger`；「只许变快」零容差不可执行。                                                                                                                                                                                                                                                  | 按 `scripts/check-bundle-size.mjs` 双层机制重写 B1.3：① 离线静态门进 `pnpm check`（校验 `scripts/baselines/flux-cli-perf-baseline.json` 格式、近期实测产物不越容差上界、上调须 dated 人签）；② 在线实测命令（如 `pnpm bench:flux-cli`）独立运行并产出 JSON；③ 明确统计容差（如 median +5% / p95 +10%）。 |
| **B-8** | ⑥    | roadmap:5,17,61,100              | 建议仓内路径 `_wt/flux-cli-perf`（不在 `.gitignore`），违反 `.agents/skills/nop-git/SKILL.md:28-31`（worktree 必须建于主仓平级外部目录）；且将 worktree 搭建放进 P0.1 导致 P0.1 执行地蛋生鸡循环；声称与在飞 WIP「零交叉」与 `git status` 不符（主仓在飞涉及 `flux-test-server/src/console/*` 与 19 个 flux-spec）。                                                                                 | 改为仓外平级目录（如 `../nop-chaos-flux-cli-perf`），并将创建 worktree 明确为执行前置条件而非 P0.1 内部交付；横切 1 如实记录主仓在飞 WIP 的 `console/` 与 flux-spec 避让及合并前 rebase 冲突治理。                                                                                                       |

### Major（建议修正，共 7 项）

| ID      | 维度 | 位置                   | 问题描述                                                                                                                                                                                                                                              | 修正建议                                                                                                                                                                                                                                                            |
| ------- | ---- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M-1** | ②    | roadmap:56-57,71,81-94 | Mermaid 依赖图 `P0 --> D` 与 `D1..D4` 断链；总表 `R` 依赖 `B1.1/B1.2` 与图 `B1 --> B13 --> R0` 冲突；总表 `MV/MG` 漏 `P5` 与 `B1.3`；图与 Phase Details 合并 `B1.1/B1.2` 与 Phase Status 不对应。                                                     | 修复 Mermaid 节点连线（`P0 --> D1/D2/D3/D4`）、拆分 `B1.1` 与 `B1.2` 节点及 Phase Details 条目，并逐项对齐 Phases 总表与依赖图。                                                                                                                                    |
| **M-2** | ⑥    | roadmap:28,71,107      | Cypress 首次实测排在 P1–P4 之后（B1.2），整个设计/实现期对 Cypress 性能特征盲飞，违背 Lesson 19 早期实测前移；且缺失 Cypress 精确版本锁定（如 16.4.0）、仓外独立安装隔离（不污染主仓 `package.json`/lockfile/`knip`）及双方 artifact 开关公平性对齐。 | 在 P0.1（或新增 P0.2）完成 Cypress 最小基线实测（前移为起草/起步期人验输入），锁定版本、安装位置（仓外或 `_tmp/` 非 workspace 目录）及双方一致的 screenshot/video/trace 开关。                                                                                      |
| **M-3** | ⑥    | roadmap:17,61,71       | 未明确继承/固化 B1 的 Playwright worktree 冻结方案（commit + `@playwright/test@1.63` 隔离安装 + 漂移红用例处理规则），且全文缺失基准噪声控制协议（warmup、A/B/C 交替采样、独占负载检查、环境元数据落盘）。                                            | 在 P0.1 交付范围和横切 7 中固化 Playwright 冻结策略与基准噪声控制协议（warmup + N 次交替采样 + 负载门控 + JSON 元数据 schema）。                                                                                                                                    |
| **M-4** | ④    | mission:3,16,25-29     | `mission.json` 缺失 `description` 第④项沿用指针；`variant: "linear"` 错用推理档位字段（先例为 `"max"`）；`commands.b1-harness` 放不可执行自然语言占位符且缺少 `test:flux`。                                                                           | 补齐 `description` 第④项（明示独立不沿用既有自动修复机制，仅复用 B1 harness 与 `check:bundle-size` 棘轮模式）；对齐 `variant: "max"`（及合理 `model`/`owner`）；`commands` 补 `"test:flux": "pnpm test:flux"` 并将 `b1-harness` 改为约定脚本路径或移至注释/prompt。 |
| **M-5** | ⑤    | roadmap:30,73          | R.0 收敛判据「连续一轮边际收益 <5% 且手段清单空」存在语病、未指定度量指标、无最大轮次上限、且缺「已收敛但未达全面超越门禁」的升级人工决策分支。                                                                                                       | 改写为可判定规则：明确目标指标（如全量 wall 与最差场景组 median 降幅均 <5%）、连续轮数（如 2 轮或 1 轮+清单空）、轮次上限，并明确「收敛但横切 3 未达标时禁止静默进 MV，须挂起转人工裁决」。                                                                         |
| **M-6** | ②⑥   | roadmap:26,63,70,107   | P5 放弃路径在 Phase Status/Details 中未显式绑定横切 8 人工签字；若 P5 spike 结论为**可行**，缺少后续生产落地归属（是转入 `R.n` 还是经人签追加新 work item）。                                                                                         | 在 P5 条目显式标注「不可行放弃须经横切 8 人工签字；若判定可行，落地生产实现经人工确认后追加独立工作项（或进 R 序列）」。                                                                                                                                            |
| **M-7** | ⑥    | roadmap:107            | 横切 8 对 Lesson 19 三硬规仅作原则转述，缺少具体可操作锚点（人签落盘位置、早期人验承担方、每轮防降维自查门禁化）。                                                                                                                                    | 明确① 人签表落盘于 `docs/architecture/flux-test-runner-v2.md` 或本 roadmap 附录（日期/裁决项/理由/签字人）；② 早期实测人验由 B1（Playwright）+ P0（Cypress）承担；③ 将防降维自查写入 `## 规则` 作为每项 plan closure audit 必检项。                                 |

### Minor（共 5 项）

| ID      | 维度 | 位置              | 问题描述                                                                                                                                                             | 修正建议                                                                                                                                                         |
| ------- | ---- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **m-1** | ②③   | roadmap:52-53,56  | Phases 总表 `packages/flux-test-server/README.md` 不存在；D1–D4 汇入同一新建文档 `docs/architecture/flux-test-runner-v2.md` 未标分节归属；`D1 手段清单` 无具体路径。 | 移除不存在的 README 引用或改为 P0.1 新建；明确 `flux-test-runner-v2.md` §1–§4 对应 D1–D4，优化手段清单落同文档 §5。                                              |
| **m-2** | ③    | roadmap:38-39,55  | `e2e-baseline-ledger.md` 是 PH-9 失败台账而非性能台账；`flux-test-server` 静态 seeding 非隔离先例；`clock-shim.ts` 为页内 `Runtime.evaluate` shim 非 `Emulation.*`。 | 改为新建 `docs/testing/flux-cli-perf-baseline-ledger.md` + `scripts/baselines/flux-cli-perf-baseline.json`（仿 `check:bundle-size`）；修正第 39 行隔离先例表述。 |
| **m-3** | ③⑥   | roadmap:23,64,104 | D3「批量断言单往返协议」隐含假设断言走逐条 CDP 往返，但 `flux-test-driver` 已在页内同运行循环执行，主要 CDP 往返在 `ft.input.*` 与 `gateway` 上报。                  | D3 改为基于真实 profile 区分「页内轮询/超时 bug（expectWeb 50ms sleep + toBeHidden 反转）」与「真实 CDP 往返（input/gateway 上报）」，先证后定协议。             |
| **m-4** | ③    | roadmap:43-44     | 基线节未列出 B1 wall 精确数字（40.7s vs 41.6s），且未区分 2.8×/7×/0.86× 为 spec 执行时长而非含独立 CLI boot 的 wall。                                                | 补齐精确数字并标注 `durationMs` vs `wall` 双口径。                                                                                                               |
| **m-5** | ①    | roadmap:48-57     | Phases 总表无 `Plan` 列（`00-roadmap-authoring-guide.md:84` 标准结构含 Plan link）。                                                                                 | 在 Phases 总表或 Phase Status 补 `Plan` 列（初始填 `—`）。                                                                                                       |

---

## 4. 最终裁定

- **Verdict：`revised`**
- 待拟制方逐条修正 **B-1 至 B-8**（建议一并吸收 **M-1 至 M-7**），附修正对照与实证依据后，开启 **Round 2 独立 fresh session 复审**。
