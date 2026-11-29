# TR8-UI 报告 UI/UX 可视化实测对比（flux vs Playwright 1.65.1 vs Cypress 16.4.0）

- Date: 2026-11-29
- 性质：TR8 程序化门禁（`docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`）之上的**可视化补充材料**，供人工双盲门禁参考；不改变该报告任何门禁结论
- 基线：TR7 冻结矩阵 `docs/testing/reporting-alignment-matrix.json`（frozenAt 2026-11-29）
- 截图与探针数据（`.gitignore` 内，不入库）：`_tmp/ui-compare/shots/{flux,pw,cy}/`、`_tmp/ui-compare/{flux,pw}-probes.json`、`_tmp/ui-compare/timing.json`
- 复测脚本：`_tmp/ui-compare/flux-gen.mjs`、`_tmp/ui-compare/flux-shots.mjs`、`_tmp/ui-compare/pw-shots.mjs`、`_tmp/ui-compare/timing.mjs`、`_tmp/ui-compare/pw/`（隔离 playwright 项目）

## 0. 表述红线（先行声明，持续有效）

**本对比不解除「对齐并超越」红线。** 与 TR8 报告 §0 相同：程序化门禁只支持「程序化面」结论；本文件是可视化/体验面的观察记录，属人工门禁材料，任何「已对齐并超越」整体表述在人工双盲门禁完成且 roadmap 登记完整裁决前仍然禁止。flux 落后的维度（§5）如实记录，不做美化。

## 1. 同一夹具、三侧实测

共享夹具 = `_tmp/flux-tr8-harness/site/index.html`（fake `__NOP_DEBUGGER_API__` 内核 + 固定 console 发射 + `/api/smoke-data` 404）。失败模式对齐 S1（DOM 断言失败：expected `expected-but-different` vs actual `smoke page`）。

| 侧         | 版本                                      | 夹具形态                                                                       |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------------------ |
| flux       | 本仓 dist                                 | S1 spec 跑 6 次（历史）→ `--reporter html` + `--flake-stats` 生成富报告        |
| Playwright | 1.65.1（隔离安装于 `_tmp/ui-compare/pw`） | 4 tests：assert 失败 / throw / timeout / passing；`trace: 'on'`；html reporter |
| Cypress    | 16.4.0（harness 安装）                    | `cypress run --headed` S1 spec（junit + 截图 + 视频）                          |

所有截图为真实 Playwright chromium 渲染 + 真实点击后截取；所有功能声明均有程序化探针事实（DOM selector 存在性 / 文件存在性 / 计时）支撑，截图仅作视觉证据。

## 2. flux 报告逐面（截图 + 探针事实）

报告：`_tmp/flux-tr8-harness/out/flux/s01/flux-report-rich/index.html`（自包含单文件 550,282B，file:// 直接打开）。

| 面                            | 截图                                                                                                                                                                        | 程序化事实                                                                                                                                                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (a) 顶部汇总 + 过滤           | [`01-summary-top.png`](../../_tmp/ui-compare/shots/flux/01-summary-top.png) · [`02-filtered-failed-list.png`](../../_tmp/ui-compare/shots/flux/02-filtered-failed-list.png) | `filter-bar` + 状态 chips `filter-{all,passed,failed,timeout,expected-failure,flaky}` + `search-input` + `sort-select` 均存在；点击 `filter-failed` 后列表重渲染（探针 `filteredRows` 返回成功）                                     |
| (b) 失败 spec 详情            | [`03-failed-spec-detail.png`](../../_tmp/ui-compare/shots/flux/03-failed-spec-detail.png)                                                                                   | `error-detail`/`error-message`/`error-stack` 节点存在；消息含 `toHaveText expected "expected-but-different", last actual "smoke page"`；`assertions-panel` 结构化断言记录存在；`复制错误`按钮存在（探针 buttons 列表含「复制错误」） |
| (c) 语义证据卡（S4 why 通道） | [`06-semantic-evidence-card.png`](../../_tmp/ui-compare/shots/flux/06-semantic-evidence-card.png)                                                                           | `semantic-card` 可见；verdict=fail、confidence=high、parts 2 行（props=fail / data=pass）、evidence `[prop] disabled — disabled=true`（探针实测）                                                                                    |
| (d) Console / Network 面板    | [`07-console-panel.png`](../../_tmp/ui-compare/shots/flux/07-console-panel.png) · [`08-network-panel.png`](../../_tmp/ui-compare/shots/flux/08-network-panel.png)           | console 面板文本含 3 条注入记录（2 warn + 1 error）；network 面板 1 lane（GET /api/smoke-data → 404）                                                                                                                                |
| (e) 历史/Flake/趋势 tab       | [`05-history-flake-trend.png`](../../_tmp/ui-compare/shots/flux/05-history-flake-trend.png)                                                                                 | `tab-history` 存在；`trend-summary` 显示「近 6 次 / flat (-6%) / avg 5947ms」+ 6 点序列；`failure-top-table`（失败率 100%）；`flake-stats-table` 1 行：persistent-red / 0% / 6/6 / 切换 0 / 序列 FFFFFF                              |
| 命令树                        | [`04-command-tree-empty.png`](../../_tmp/ui-compare/shots/flux/04-command-tree-empty.png)                                                                                   | tab 存在但本夹具为**空态**（「无命令记录」文本，探针 `[data-testid="command-tree"]` 不出现）——harness fake 内核不发 `log.emit` 条目，属夹具限制，如实记录                                                                            |

如实注记：详情页错误区把同一错误打印两遍（错误头 + `FluxTestError:` 包装全文，见 03 截图），视觉冗余，记为体验小瑕疵。

## 3. Playwright 报告逐面

报告：`_tmp/ui-compare/pw/playwright-report/`（`index.html` 521,898B + `data/` + `trace/`，目录共 1,968KB；trace viewer 需 `playwright show-report` 路由，纯 file:// 打不开 trace）。夹具 spec：`_tmp/ui-compare/pw/ui-compare.spec.ts`。

| 面                  | 截图                                                                                                                                                                                                                                            | 程序化事实                                                                                                                                                                                                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 汇总页              | [`01-summary.png`](../../_tmp/ui-compare/shots/pw/01-summary.png)                                                                                                                                                                               | 「Search tests」搜索框 + 状态 chips All/Passed/Failed/Flaky/Skipped 带计数（探针 subNavItems）                                                                                                                                                                                                                       |
| 失败详情            | [`02-failed-detail.png`](../../_tmp/ui-compare/shots/pw/02-failed-detail.png)                                                                                                                                                                   | 结构化错误：Locator / Expected / Received / Timeout + Call log（14× retry 序列）；**带行号 code frame**（`expect(...).toHaveText` 行高亮）；Test Steps 树带时长 + 迷你 waterfall 条；`View Trace` 链接（href 探针 `/trace/index.html?trace=...zip`）；`Copy prompt` 按钮                                             |
| Trace viewer        | [`03-trace-viewer.png`](../../_tmp/ui-compare/shots/pw/03-trace-viewer.png) · [`03b-trace-network.png`](../../_tmp/ui-compare/shots/pw/03b-trace-network.png) · [`03c-trace-console.png`](../../_tmp/ui-compare/shots/pw/03c-trace-console.png) | 同 tab 路由打开成功；action list（Before Hooks/Navigate/Wait/Expect×fail/After Hooks/Attach error-context）+ 时间轴刻度；**DOM snapshot Before/After iframe 回放**（夹具页面内嵌渲染可见）；底部 tabs Call/Log/Errors(1)/Console(4)/Network(2)/Source/Attachments(1)/Annotations；Console/Network tab 可点开且有数据 |
| timeout 详情 / 其他 | [`04-timeout-detail.png`](../../_tmp/ui-compare/shots/pw/04-timeout-detail.png)                                                                                                                                                                 | S3 等价超时错误渲染正常                                                                                                                                                                                                                                                                                              |

## 4. Cypress 侧（form-factor 差异如实呈现）

`cypress run --headed`（S1 spec）实测产物：junit XML（`out/s01/junit-run1.xml`，1,095B 级）+ 失败截图（48,592B）+ mp4 视频（286,733B, 10.6s, 1920×934）。

**关键 finding（TR7 `cy-interactive-runner-ui` declared 的实证）**：Cypress 本地 run **不产生任何静态 HTML 报告**——`find cypress -name "*.html"` 为空。失败根因只能从 junit XML / 视频 / 截图三件套人工拼合。

**交互式 App runner 窗口未能程序化截图**（本环境 osascript 无「发送 Apple 事件」授权、无 Quartz 绑定，`screencapture -l <windowid>` 的 window id 获取路径均不可用）——如实声明。退而求其次的**程序化证据**：用系统 ffmpeg 从 `--headed` run 的官方 mp4 抽帧（真实 runner 画面录屏）：

- [`02-runner-command-log-video-frame.png`](../../_tmp/ui-compare/shots/cy/02-runner-command-log-video-frame.png)：App runner 命令日志树 `visit /` → `get [data-testid="app"]` → assert（`expected <div#app> to have text expected-but-different, but the text was smoke page`）+ `(fetch) GET 404 /api/smoke-data` instrument 行 + 右侧实时 AUT 面板
- [`03-runner-failure-state-video-frame.png`](../../_tmp/ui-compare/shots/cy/03-runner-failure-state-video-frame.png)：失败态
- [`01-failure-screenshot.png`](../../_tmp/ui-compare/shots/cy/01-failure-screenshot.png)：官方失败截图产物

此为「录屏证据」而非「可交互截图」，两者差异如实标注；runner 的实时交互体验归人工门禁 T5 卡实测。

## 5. 逐维度裁决（截图 + 程序化证据锚定）

### flux 领先的维度

| 维度                       | flux 证据                                                                          | 参照侧事实                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 历史/Flake/趋势（报告内）  | 05 截图：6-run 趋势 + 失败 Top + flake 分类表，报告内一键切换                      | PW html report 无任何 history/flake/trend 面（本轮 4 截图 + DOM 探针均无）；Cypress 本地为 Cloud-only（TR7 `cy-cloud-runs-face` declared gap） |
| 白盒语义证据卡             | 06 截图：why verdict/confidence/parts/evidence 结构化卡                            | 双参照均无等价物（TR7 `flux-semantic-attachment` flux-beyond-reference 行）；Cypress 侧 S4 只能 DOM 等价断言                                   |
| 自包含单文件分发           | 550KB 单 `index.html`，file:// 打开即全功能（trace/历史/产物全内嵌或旁路相对路径） | PW 报告 trace 必须路由服务；Cypress 无静态报告                                                                                                 |
| CI 面注解                  | junit + github `::error`（TR8 §3 S10）                                             | Cypress 本地 junit 无 annotations 产物（declared gap）                                                                                         |
| Console/Network 独立持久化 | console.json / network.json 落盘 + 报告面板                                        | Cypress 本地 run 无独立 console/network 产物（TR8 §2 S6/S7 declared gap）；PW 的 console/network 只在 trace 内                                 |

### flux 落后的维度（如实）

| 维度                                 | 参照侧证据                                                                                                | flux 现状                                                                                                                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **DOM snapshot 回放 / Trace viewer** | PW 03 截图：per-action Before/After 页面快照内嵌回放 + action list + 逐 action Console/Network/Source tab | **无等价物**。TR7 已 declared：trace viewer DOM-snapshot replay 在 flux 被 CUT；flux 回放面板只有内核 `replaySession` 的 steps/divergences 数据（03 截图回放 tab），无页面快照可视化。这是三侧对比中 flux 最大的单点差距 |
| 命令日志丰富度                       | Cypress 02 帧：命令树自动含 visit/get/assert + 网络 instrument 行；PW trace action list 自动记录每步      | flux 命令树依赖内核 `log.emit`，本夹具为空态（04 截图）；即便有数据，也无 PW/Cypress 级的自动步进记录面                                                                                                                  |
| 源码 code frame                      | PW 02 截图：带行号源码帧、失败行高亮                                                                      | flux 错误详情只有 message + stack 文本（探针 `hasCodeFrame: false`，app.tsx 有 `code-frame` 节点但本夹具数据无源码上下文）                                                                                               |
| 步骤树 + waterfall                   | PW 02 截图：Test Steps 树带时长条                                                                         | flux 详情无 per-step 树/waterfall（断言列表为平铺表）                                                                                                                                                                    |
| 交互式调试 runner                    | Cypress 02 帧：实时 AUT + 命令日志联动（form-factor declared）                                            | flux 为静态报告形态，无交互 runner（TR7 declared form-factor difference，非同面竞争，但体验维度如实记为落后）                                                                                                            |
| 报告文案语言                         | PW/Cypress 全英文                                                                                         | flux 报告 UI 中文为主（01–08 截图），英文用户可读性劣势，视目标用户而定                                                                                                                                                  |
| 错误呈现细节                         | PW：单次结构化错误（Locator/Expected/Received 分行）                                                      | flux 同一错误打印两遍（03 截图），视觉冗余                                                                                                                                                                               |

### 平手/不可比（如实声明）

- 失败定位计时：见 §6，同锚点可比（同为静态报告），flux 略快但方差重叠，**不构成「超越」表述依据**。
- Cypress 交互面定位耗时：程序化不可测（TR8 §4 已 declared），归人工门禁 T5。
- 报告美观度等主观项：本文件只提供截图，不打分（Non-Goals，归人工门禁评分表）。

## 6. 计时与尺寸（程序化实测）

计时锚点（三侧中前两侧同构可比）：`goto(load) → 点击失败条目 → 根因错误文本节点出现`，真实渲染 + 真实点击，N=5（`_tmp/ui-compare/timing.json`，全部 ok=true）：

| 侧                                       | N=5 单值 (ms)               | 中位 (ms) | 方差  |
| ---------------------------------------- | --------------------------- | --------- | ----- |
| flux 富报告（file://）                   | 343 / 225 / 153 / 143 / 123 | **153**   | 6,332 |
| Playwright 报告（http://localhost:9323） | 146 / 243 / 134 / 187 / 253 | **187**   | 2,240 |

Cypress：无可比静态根因节点（junit 产出/解析锚点见 TR8 §4：junit wall ~12.5s 为 run 级开销、解析中位 ~0.001ms）——跨侧不除、不比。

尺寸（本次实测）：

| 产物                                                          | bytes                                       |
| ------------------------------------------------------------- | ------------------------------------------- |
| flux 富报告 `index.html`（单文件自包含）                      | 550,282                                     |
| PW 报告目录（index.html 521,898 + trace + data）              | ~2,015,744（du 1,968KB）                    |
| PW 失败截图+trace 单 test data 目录                           | 见 `playwright-report/data/ui-compare-S1-*` |
| Cypress S1 三件套（junit 1,095 + 截图 48,592 + 视频 286,733） | ~336,420                                    |
| Cypress 静态 HTML 报告                                        | **不存在**（finding 本身）                  |

## 7. 诚实边界汇总

1. flux 截图基于 S1（+S4/S6/S7 派生报告）单 spec 夹具；过滤/搜索在多 spec 下的表现未测，不算内。
2. flux 命令树空态源于夹具 fake 内核不发 `log.emit`；不据此断言 flux 命令树功能缺失，但「与 Cypress/PW 自动步进记录的差距」判断成立（§5）。
3. Cypress runner 画面来自官方视频录屏抽帧，非交互截图；窗口级截图因环境授权不可得，已如实声明。
4. PW trace viewer 需本地路由服务；file:// 下仅报告主体可用——该限制已计入 §5 分发维度。
5. 计时数字仅覆盖「报告打开→根因可读」这一个锚点；不代表整体性能。
6. 本文件不含任何「已对齐并超越」整体表述；红线状态见 §0，与 TR8 报告 §0 一致。
