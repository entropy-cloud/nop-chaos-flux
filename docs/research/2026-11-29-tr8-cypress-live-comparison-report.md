# TR8 Cypress 实测对比报告（13 场景双实现，程序化门禁）

- Date: 2026-11-29
- Plan: `docs/plans/2026-11-29-tr8-cypress-live-comparison-plan.md`（Phase 1 + Phase 2 交付物）
- Roadmap: `docs/backlog/flux-test-reporting-roadmap.md` §TR8
- Harness（可重跑，`.gitignore` 内不入 workspace）: `_tmp/flux-tr8-harness/`
- 参照口径连贯性: TR7 冻结矩阵 `docs/testing/reporting-alignment-matrix.json`（frozenAt 2026-11-29，cypressRef 版本与本次实测安装版本一致场景见 §1）

## 0. 门禁裁决（程序化面，先行结论）

**程序化门禁 = PASS**（裁决脚本输出 `_tmp/flux-tr8-harness/out/gate-verdict.json`）：

| 门禁项                                        | 阈值（plan 草案冻结）                            | 结果                                       |
| --------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| 13 场景产物完整性（flux 侧，按侧锚定清单）    | 逐场景 declared 锚点全过                         | 13/13 PASS                                 |
| 13 场景产物完整性（Cypress 侧，按侧锚定清单） | 同上                                             | 13/13 PASS                                 |
| 报告/产物尺寸                                 | flux 不劣于参照超 **2×**（仅可 comparable 对）   | junit 0.88× / 失败截图 0.091×，均 ≤2× PASS |
| CI 产物可解析                                 | 双侧 junit 可解析 + flux github annotations 指令 | PASS                                       |

2× 阈值冻结理由（plan 草案期已冻结）：首版实现 vs 成熟参照的合理容差，劣化超 2× 即不可称「对齐」；备选 1.5× 过紧（样式性差异即触发）、3× 过松（明显劣化仍过），均弃用。

**表述红线（持续有效）**：本门禁只解除「程序化面」的结论表述；「对齐并超越」整体表述在人工双盲门禁完成且 roadmap 登记完整裁决前仍然禁止。TR8 roadmap 状态保持 `todo`，登记语义 = 「程序化门禁通过（人工门禁待执行）」。

## 1. 实测环境

- Cypress：官方发行版 **16.4.0**（`npm install cypress@latest` 于 harness 目录，独立 package.json，不进 workspace manifest；binary 下载至 `~/Library/Caches/Cypress/16.4.0/Cypress.app`，`cypress verify` 通过）。**外网下载成功，plan 的降级口径（单边数据）未触发**。
- flux 侧：本仓 `packages/flux-test-server/dist/cli.js`（TR1–TR6 交付面：results.json + json v2 + junit + github + html viewer + run history/flake/trend）。
- 被测页：双侧共用同一静态页 `_tmp/flux-tr8-harness/site/index.html`（TR6 冒烟形态：fake `window.__NOP_DEBUGGER_API__` 内核面 + 固定体积 console 发射 + `/api/smoke-data` 请求），同一失败模式注入。
- 形态差异（TR7 矩阵已 declared，plan Deferred But Adjudicated 已登记）：Cypress = 交互式 App runner + junit；flux = 静态自包含 HTML 报告（TR4 本地免费形态口径）。

## 2. 场景集与双侧实现（S1–S13）

| #   | 场景                       | flux 实现                                                                         | Cypress 实现                                                                                                                |
| --- | -------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| S1  | 失败定位·断言失败          | `toHaveText` DOM 断言失败（expectWeb）                                            | `should('have.text')` 同一断言                                                                                              |
| S2  | 失败定位·抛错              | spec 内 `throw Error('tr8-boom')`                                                 | 同                                                                                                                          |
| S3  | 失败定位·超时              | `ft.waitFor` 1.5s 超时后显式抛错                                                  | `cy.get(..., { timeout: 1500 })` 命令超时                                                                                   |
| S4  | 失败定位·语义断言失败      | `ft.expect.why(1).verdict('pass')` 白盒语义通道记录失败断言 + 语义证据，spec 抛错 | DOM 等价：页面 why verdict 经 DOM/`cy.window()` 断言失败（Cypress 无白盒语义通道，TR7 `flux-semantic-attachment` declared） |
| S5  | 产物完整性·失败截图        | runner `--screenshot viewport`（CDP 真实渲染）                                    | `screenshotOnRunFailure` 默认开                                                                                             |
| S6  | 产物完整性·console         | spec 窗口内发射 3 条 console，`*.console.json` 落盘                               | **declared gap**：本地 run 不持久化浏览器 console 产物（TR7 cypress-command-log 域）                                        |
| S7  | 产物完整性·network         | spec 窗口内 `/api/smoke-data` 请求，`*.network.json` 落盘（含 404 状态）          | `cy.intercept` 捕获，证据存于 command log/视频，**无独立持久化产物**（declared）                                            |
| S8  | 产物完整性·运行视频        | `--video`：CDP screencast 关键帧 `*.video.json`（默认关、显式开，TR2 取舍）       | 默认录 mp4（ffmpeg 压缩）                                                                                                   |
| S9  | CI·junit 可解析            | `--reporter junit=./junit.xml`                                                    | 内置 junit reporter                                                                                                         |
| S10 | CI·annotations 指令        | github reporter `::error` 指令                                                    | **declared gap**：本地 junit reporter 无 github annotations 产物（Cloud/CI 依赖）                                           |
| S11 | 历史回看·flake 统计        | 同 spec 5 次 run 入 history + `--flake-stats/--flake-summary` 分析 run            | **declared gap**：本地 flake detection 为 Cypress Cloud-only；本地等价 = 5 次 junit run 全失败记录                          |
| S12 | 历史回看·趋势              | `computeTrend`（6 runs 分析，direction/deltaRatio/series）                        | 5 次 junit run 时长序列                                                                                                     |
| S13 | 体验·报告打开→根因定位计时 | 静态 HTML 报告（见 §4 计时锚点）                                                  | junit 产出 + 解析为 CI 面锚点（见 §4）                                                                                      |

## 3. 逐场景双侧指标表（实测值，复算脚本见 §6）

产物存在性/可解析性：双侧 13/13 declared 锚点全过（唯一 Cypress 通过场景 S7 junit fail=0 为预期——该场景验证捕获而非失败）。

| #   | flux 产物（bytes / 条目）                                                                                                                          | Cypress 产物（bytes / 可解码）                                                                                        | 差异注记（TR7 矩阵行 id）                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | 失败截图 4,128B；错误头 `toHaveText expected "expected-but-different", last actual "smoke page"`；断言记录 failed=1（expected/actual 结构化）      | junit 1,095B tc=1 fail=1（含 `AssertionError: Timed out retrying ... to have text`）；截图 44,874B；视频 188,772B dec | `cy-failure-screenshot`、`pw-html-error-detail`                                                                                            |
| S2  | 截图 4,128B；错误头 `tr8-boom: uncaught spec error`                                                                                                | junit 1,468B fail=1；截图 21,297B；视频 125,911B dec                                                                  | 同上                                                                                                                                       |
| S3  | 截图 4,128B；错误头 `tr8-timeout: condition never held`                                                                                            | junit 931B fail=1（命令超时）；截图 35,886B；视频 128,089B dec                                                        | `cy-failure-screenshot`                                                                                                                    |
| S4  | 断言记录 failed=1（expect.why 通道 + 语义证据卡入报告，TR6 面）+ 截图                                                                              | junit 1,370B fail=1（DOM 等价断言）；截图 39,514B                                                                     | `flux-semantic-attachment`（flux 独有白盒面）                                                                                              |
| S5  | 截图 4,128B                                                                                                                                        | 截图 45,459B                                                                                                          | `cy-failure-screenshot`：尺寸比 0.091×（≤2×；尺寸差异源于视口/编码策略，非完整性差异）                                                     |
| S6  | console.json 3 entries / 342B（warn×2 + error×1，与注入数一致）                                                                                    | 无独立 console 产物（declared gap）                                                                                   | `cy-cl-hooks-panel`、`pw-tv-console-tab`（参照面）                                                                                         |
| S7  | network.json 1 entry / 177B（GET /api/smoke-data → 404 text/html）                                                                                 | junit pass（cy.wait('@smoke') 通过），无独立 network 产物（declared）                                                 | `pw-tv-network-tab`（参照面）                                                                                                              |
| S8  | video.json 3 关键帧 / 38,280B（keyframes 模式，默认关）                                                                                            | mp4 169,699B ftyp 可解码头（默认开）                                                                                  | `cy-video-recording`（默认开 vs flux 默认关为 TR7 已 declared 取舍；格式差异 mp4 vs keyframe JSON 为 form-factor tradeoff，plan Deferred） |
| S9  | junit.xml 942B，tc=1，fail=1，`<failure>` 含 expected/actual 消息                                                                                  | junit 1,071B，tc=1，fail=1                                                                                            | `cy-junit-reporter`：尺寸比 0.88×（≤2×）                                                                                                   |
| S10 | `::error` 指令 ×1（stdout，file/title/message 全量）                                                                                               | 无 annotations 产物（declared gap）                                                                                   | `pw-github-reporter`（参照面）                                                                                                             |
| S11 | flake 分析：6 runs，classification=`persistent-red`，flakeRate=0，transitions=0（确定性失败注入的诚实结果）；另有 `flake summary` stdout 文本      | 5 次 junit run 全 fail=1 记录（bytes 1071×5，suiteTime 4.12–4.15s）                                                   | `cy-cloud-runs-face`（Cloud-only，declared gap）                                                                                           |
| S12 | trend：6 runs 分析，direction=`flat`，deltaRatio=0.0283（run1；run2 复算 -0.0531），avgDurationMs=5601（run1）/5592（run2），series=6 点           | 5 次 junit 时长序列 4.131–4.153s                                                                                      | `cy-cloud-runs-face`                                                                                                                       |
| S13 | 静态 HTML 报告 530,941B（zip 166,101B；内嵌 `__FLUX_REPORT__` 数据 + spec-row 节点；点击后 `error-detail`/语义证据节点出现——由计时脚本程序化证明） | junit 1,075B（CI 面锚点）；App runner 交互面无静态产物（declared）                                                    | `cy-interactive-runner-ui`、`pw-html-files-view`                                                                                           |

每场景 junit `<failure>` 双侧均含人类可读根因消息（flux: expected/actual + 堆栈；Cypress: AssertionError + Chai diff 行）——「失败用例 → 打开报告 → 根因证据链」在双侧都可程序化闭合。

## 4. S13 计时（N=5，中位数 + 方差；按侧锚定，不跨侧对比）

plan Decision（冻结口径）：**两侧指标不可直接对比**——flux 侧锚点 = 报告页 load 事件 → 失败用例根因证据 DOM 节点（`[data-testid="error-detail"]`）出现；Cypress 侧无可比静态根因节点（交互式 App runner），以 **junit XML 产出耗时 + 可解析耗时** 为 CI 面锚点，交互式定位耗时标注「不可程序化等价测量」。全部为脚本计时（真实 Chromium 渲染 + 真实点击），非自评。

- flux 侧（`metrics/measure-timing.mjs`，playwright-core + 缓存 Chromium for Testing，file:// 打开 s13 报告，click spec-row 后 rAF 轮询 error-detail 节点；两次测量均留存快照，见 §7 retention）：
  - run1（快照 `out/timing-metrics.run1.json`）：N=5 delta（load→根因节点，含一次点击）241.6 / 257.1 / 99.6 / 81.1 / 257.1 ms，**中位 241.6ms，方差 6332.5 ms²**
  - run2（快照 `out/timing-metrics.run2.json`）：N=5 delta 413.7 / 197.6 / 178.8 / 124.2 / 249.8 ms，**中位 197.6ms，方差 9792.6 ms²**
  - 两次运行 10/10 次 `allEvidenceNodesFound=true`（`toHaveText expected ... last actual "smoke page"` 全量错误详情渲染）
- Cypress 侧（CI 面锚点）：
  - junit 产出墙钟（driver 记录，单次 run）：run1 log **12,507ms** / run2 log **12,698ms**（`logs/cypress-run{,2}.jsonl`；含浏览器启动/App 开销——此为 run 级开销而非报告打开耗时，如实区分）
  - junit XML 解析耗时：run1 N=5 中位 **0.001417ms**（方差 4.97e-4 ms²）；run2 中位 **0.001000ms**（方差 1.84e-5 ms²）——静态字符串解析，量级仅作记录
- 诚实边界：两数字不可比、不应相除。flux 数字回答「报告打开→根因可读」；Cypress 数字回答「CI 面产物产出/可解析」。Cypress 交互式 runner 的定位耗时依赖人工操作，归人工门禁材料（任务卡 T5 计时项）。

## 5. 尺寸汇总与 2× 裁决明细

| 可比对        | flux bytes | Cypress bytes | ratio  | ≤2×  |
| ------------- | ---------- | ------------- | ------ | ---- |
| s09 junit.xml | 942        | 1,071         | 0.88×  | PASS |
| s05 失败截图  | 4,128      | 45,459        | 0.091× | PASS |

不可比对（如实声明，不进阈值裁决）：

- s08 视频：flux keyframe `video.json` 38,280B vs Cypress mp4 169,699B——格式与默认档位均为 declared tradeoff（TR7 矩阵、plan Deferred），按存在性+可解码核对完整性，不做字节比。
- s13 报告：flux 静态 HTML 530,941B；Cypress 侧无静态报告产物（App runner 形态，declared）。
- 耗时：跨侧不可比（§4）。

## 6. 诚实边界汇总

1. 双侧产物完整性按**各侧 declared 锚定清单**核对（plan Decision/矩阵 declared 项）；Cypress 的 console/network/annotations/本地 flake 四个 declared gap 未伪造等价物，如实记录为 gap 并引用 TR7 矩阵行。
2. S4 语义断言失败在 Cypress 侧为 DOM 等价失败——Cypress 黑盒架构无白盒语义通道（`flux-semantic-attachment` 为 flux-beyond-reference 行）。
3. 视频逐帧质量、报告美观度等主观项不进本门禁（Non-Goals），归人工门禁材料评分表。
4. 计时跨侧不可比（§4）；所有计时 N=5，记录单次值与方差，无自评数字。
5. flux 侧 S11/S12 的「persistent-red / flat」是确定性失败注入的诚实输出（flakeRate=0 transitions=0），未构造虚假 flake。
6. Cypress junit 产出墙钟 12.5s 为 run 级开销（含浏览器启动），与 flux cli 单 run 墙钟 ~7–14s 同量级，仅作记录，不进阈值（口径不同）。
7. 本报告不含任何「已对齐并超越」整体表述；程序化门禁通过仅支持 §0 程序化面结论。

## 7. 复算指令（全部数字可由 harness 脚本重算）

```bash
cd _tmp/flux-tr8-harness
npm install                      # cypress 16.4.0 + playwright-core（隔离 package.json）
node flux-main.mjs   > logs/flux-run.jsonl 2>&1     # flux 侧 13 场景（每次 run 前清 runs dir）
TR8_PORT=46922 node cypress-main.mjs > logs/cypress-run.jsonl 2>&1   # cypress 侧 13 场景
node metrics/collect.mjs both    # → out/flux-metrics.json, out/cypress-metrics.json
node metrics/measure-timing.mjs  # → out/timing-metrics.json（flux 计时 N=5 + cypress junit 锚点）
cp out/timing-metrics.json out/timing-metrics.run<N>.json  # 计时快照留存（与本报告 §4 引用的 run1/run2 快照同型；计时字段按 §4 口径记录两次运行值与方差）
node metrics/gate.mjs            # → out/gate-verdict.json（门禁裁决复算）
```

复算判别（plan Phase 2 Proof 口径，已执行两次完整运行）：结构/存在性字段（exists/parseable/entries/frameCount/decodable/directives 计数/分类字段）两次运行完全一致（对比脚本核验 flux+cypress 全部 13 场景，0 个结构字段差异）；仅计时/测量派生字段（trend deltaRatio、avgDurationMs、flux delta 计时、run 目录时间戳）按预期波动，两次运行值均已记录（§4、§3 S12 行）。gate-verdict 两次运行均为 PASS。运行日志：`logs/flux-run.jsonl` + `logs/flux-run2.jsonl`、`logs/cypress-run.jsonl` + `logs/cypress-run2.jsonl`；两次采集快照 `out/{flux,cypress}-metrics.run{1,2}.json`。

## 8. 双侧报告包路径（人工门禁材料引用）

- flux 侧：`_tmp/flux-tr8-harness/out/flux/s13/flux-report/index.html`（自包含 HTML；zip 同目录）。各场景 run 记录：`out/flux/<sid>/runs/<runid>/results.json` + artifacts。
- Cypress 侧：`_tmp/flux-tr8-harness/cypress/out/<sid>/`（junit-runN.xml / videos/_.mp4 / screenshots/_.png）。
- 汇总：`_tmp/flux-tr8-harness/out/{flux,cypress,timing}-metrics.json`、`out/gate-verdict.json`。

## Appendix A. 人工双盲门禁材料包（human gate；执行留需求方）

**状态：材料就绪待执行。** agent 会话不得自评完成率冒充双盲人工实测（plan Non-Goals / Deferred 已裁决）。

### A1. 任务卡（5 张，映射覆盖 S1–S13 全部场景）

| 卡  | 任务                                                                                                                                 | 覆盖场景       | 材料                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------- |
| T1  | 失败定位全程：对同一注入失败的页面，分别在双侧报告中定位根因并写出一句话根因 + 证据引用                                              | S1、S2、S3、S4 | flux s13 报告（含 S1–S4 可经同页复跑生成对应报告）或各 sid run 记录；cypress out/s01–s04（junit+视频+截图） |
| T2  | 产物完整性核对：按 §2 表逐项核对双侧产物存在性并在评分表勾选                                                                         | S5、S6、S7、S8 | out/flux/s05–s08 run dirs；cypress out/s05–s08                                                              |
| T3  | CI 面检视：判断两侧 junit 可否直接接入 CI 测试面板；flux 额外核对 `::error` 指令格式                                                 | S9、S10        | out/flux/s09 junit.xml、s10 stdout；cypress out/s09 junit-run1.xml                                          |
| T4  | 历史回看：解读 flux flake summary/trend 输出并回答「该 spec 是否 flaky/趋势方向」；对 Cypress 序列回答同题                           | S11、S12       | out/flux/s11、s12 analytics；cypress out/s11、s12 junit-run1–5                                              |
| T5  | 体验计时：秒表实测「打开报告 → 定位到根因证据」人工耗时，双侧各 3 次（Cypress 侧为 App runner 交互面——此即程序化不可测项的人工补测） | S13（人工面）  | flux s13 报告；cypress 需执行 `npx cypress run` 打开交互面或查看 mp4                                        |

### A2. 评分表字段（每卡每侧）

- 任务完成（是/否）；根因正确（是/否）；耗时（秒，T5 必填，其余可选）；产物可定位性 1–5；报告可读性 1–5；备注自由文本。
- 完成判定标准：根因正确 + 产物可定位 ≥3 视为该卡该侧通过；卡级通过 = 双侧均通过。

### A3. 双盲执行协议

1. 两名评审者互不通晓对方评分；每评审者只拿任务卡与对应侧报告包，不接触实现代码与本报告结论节。
2. 侧别×评审者 2×2 全组合；顺序随机化；单卡限时 15 分钟（T1）/10 分钟（T2–T4）/自由计时（T5）。
3. 完成率 = 通过卡数 / 总卡数（分侧 + 合计），由需求方汇总后回填 roadmap 裁决。

### A4. 人工门禁与 roadmap 登记

- 程序化门禁（本报告 §0）已 PASS，可登记「程序化门禁通过（人工门禁待执行）」；TR8 保持 `todo`。
- 人工门禁完成后方可翻 `done` 并登记完整裁决（含双盲完成率数字与本报告链接）。「对齐并超越」整体表述解禁条件 = 程序化 + 人工双门禁通过 + roadmap 完整登记。
