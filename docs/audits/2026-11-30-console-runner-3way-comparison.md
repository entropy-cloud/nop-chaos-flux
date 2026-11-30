# 三方对照审计：flux 测试控制台 vs Playwright UI Mode vs Cypress App（测试运行管理职能）

- 日期：2026-11-30
- 对照对象：
  - flux：`http://127.0.0.1:50631/__flux_test__`（本机实跑；`flux-test --open` 随机端口，任务书中的 55158 为历史会话端口，本机实际起在 50631）。源码 `packages/flux-test-server/src/console/`（app.tsx 318 行 + history/flake-panel/probe-panel/scope-diff/step-tree/run-result 共约 1200 行）。
  - Playwright UI Mode（下称 PW）：官方文档内嵌官方截图 + 功能文档。
  - Cypress App / runner（下称 CY）：官方文档内嵌官方截图 + 功能文档。
- 证据分级声明：
  - flux 侧：全部为**真机实跑证据**（CDP/IAB 真浏览器截图 + `page.evaluate` / `getComputedStyle` 程序化取证），截图存 `_tmp/console-runner-3way/flux/`（01–14）。
  - PW/CY 侧：本机无可用 runner（`node_modules/.bin` 仅 `playwright-core` 无 CLI 与浏览器；`~/Library/Caches/ms-playwright` 为空；无 cypress 安装）——按任务书走**路径 2：官方文档截图**，逐张登记来源 URL，存 `_tmp/console-runner-3way/references/`。未降级到路径 3。
- 红线遵守：美学不做总评结论（终判归 WT8）；在途脏文件零接触（本次仅新增 docs 审计文档与 `_tmp/` 产物，不动任何在途文件）；落后项只登记建议，不改代码。

## 证据登记（来源逐条）

### flux 侧截图（真机，`_tmp/console-runner-3way/flux/`）

| 文件                                     | 场景                                                 | 取证方式                                                            |
| ---------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| 01-runner-dark.png / 02-runner-light.png | 运行器页双主题                                       | 截图 + `documentElement.dataset.mode` 显式回读（dark/light 均验证） |
| 03-diagnostics-light.png                 | 诊断页：历史运行(200) + flake/趋势                   | 真机截图                                                            |
| 04/10/11/12-\*.png                       | run 详情、失败 spec 明细、scope diff、视觉画廊、暗色 | 真机截图                                                            |
| 05-run-inprogress-light.png              | 运行态指示（badge spinner + 行内 Running）           | 真机截图 + `[data-testid="run-state"]` 文本回读                     |
| 06/07-\*.png                             | 运行结束结果 + 结果详情展开 + 探针卡                 | 真机截图；重叠缺陷见下                                              |
| 08/09-\*.png                             | demo-must-fail 失败运行：运行中→失败详情展开         | 真机截图                                                            |
| 13/14-\*.png                             | 暗色 flake 表局部                                    | 截图 + `getComputedStyle` 行色回读 rgb(231,232,233)                 |

### 程序化取证结论（真机，非截图）

1. 双主题：`data-mode` dark/light 均显式回读成功；主题持久化走 `localStorage('flux-console-mode')`（app.tsx:18,45）。
2. 深链冷启动：`#/runs/2026-11-30T14-05-45-587Z-demo-must-failspec` 冷加载后回读 `{activeTab:true, detailVisible:true, runShown:true}` —— TR6 hash 路由在真机成立。
3. 运行互斥：单运行槽（第二个 Run 请求返回 run-in-progress，app.tsx:153,170），无并发队列。
4. 布局缺陷坐实（建议项，见 §落后项 L6）：结果详情展开后 `[data-testid="console-result-detail"]` 底边 486.6px 与「命令日志」标题顶边 343.7px **真实重叠**（`overlap:true`）。截图 07 中可见文字叠字。
5. live Command Log：a11y-axe-baseline 运行结束后步骤树出现 compile 语义步并如实标注「丢弃 16 条」；demo-must-fail 因内核未附着回「无内核事件」——诚实降级成立。

### 参考侧截图（官方文档内嵌官方图，`_tmp/console-runner-3way/references/`）

| 文件                                                                 | 来源 URL                                                                                                           | 内容                                                                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| pw-uimode-running-tests.png                                          | https://playwright.dev/docs/test-ui-mode （内嵌 github assets 6b87712f…）                                          | PW UI Mode 全景：树状用例列表、过滤框、Status/Projects、时间轴、Actions/Metadata、底部 Locator/Source/Call/Log/Errors/Console/Network/Attachments |
| pw-uimode-filtering.png                                              | 同上（6f05e589…）                                                                                                  | 文本 `edit` 过滤 + passed/failed/skipped 状态复选 + 项目复选                                                                                      |
| pw-uimode-timeline.png                                               | 同上（811a9985…）                                                                                                  | 时间轴视图 + Network 面板 + 逐 action 耗时                                                                                                        |
| cy-launchpad.png                                                     | https://docs.cypress.io/app/getting-started/opening-the-app （/img/app/core-concepts/open-mode/the-launchpad.png） | CY App Launchpad（选择测试类型入口）                                                                                                              |
| cy-spec-list.png                                                     | https://docs.cypress.io/app/getting-started/writing-your-first-test （spec-list-with-new-spec.png）                | Specs 页：搜索框（1 match）、E2E/Component 切换、文件夹分组、Last updated / Latest runs / Average duration 列                                     |
| cy-failing-test.png                                                  | https://docs.cypress.io/app/core-concepts/testing-types （cypress-failing-test.png）                               | 失败用例：命令日志 + 断言高亮 + **行内代码帧（行号+高亮行）** + Stack trace + Print to console                                                    |
| cy-passing-test.png / cy-first-test-run.png / cy-run-single-spec.gif | docs.cypress.io /img/app/… 同源                                                                                    | 通过态、首次运行、单 spec 运行动图                                                                                                                |

补充功能文档口径（非截图证据，引用页）：PW https://playwright.dev/docs/test-ui-mode#watch-mode （watch all/单测 watch、时间轴、pop out snapshot、pick locator）；CY Runs 页（run 历史/flake 检测）属 **Cypress Cloud**（https://docs.cypress.io/app/dashboard/introduction），本地 App 无 run 历史页。

---

## 场景矩阵判定表

判定四档：领先 / 持平 / 落后 / 缺席（缺席=flux 该有而没有；并入落后栏并给 P 级）。

| #   | 场景               | flux 控制台                                                                                                                                                                                              | PW UI Mode                                                                               | CY App                                                                                                  | 判定                                                                        |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1   | 用例管理列表       | 平铺文件名列表（249 行，仅文件名 + Run 按钮 + 总数），无搜索/过滤/分组/树                                                                                                                                | describe 树两级展开、每用例状态图标+耗时、过滤框(@tag)、状态/项目复选、run-all/watch-all | 搜索框带 match 计数、E2E/Component 切换、文件夹分组、Last updated/Latest runs/Avg duration 列、New spec | **落后**（P1×2，见 L1/L2）                                                  |
| 2   | 运行触发与实时进度 | 单 spec Run（WS 双向 + HTTP 回退）、watch 开关、运行 badge + 行内 spinner、live 内核语义步骤树（含丢弃计数）、单运行槽互斥                                                                               | 单测/单文件/run-all/watch-all、顶部时间轴实时推进、树内逐用例实时状态                    | 单 spec / 全部运行、命令日志逐条实时 pass/fail、运行计时                                                | **持平偏落后**（触发面持平；进度可视化落后 P2，L4；无 run-all 入口 P1，L3） |
| 3   | 失败下钻动线       | 两层动线：runner 结果行展开（错误+栈+断言+log尾≤20，Escape 返回）→ 诊断页 run 详情（失败 spec 明细+scope diff+DevSession 回放链接+视觉 diff 画廊 base/actual/hash/diffRatio）                            | 树点失败用例 → Errors/Call/Source/Log/Console/Network/Attachments 多 tab + pop out trace | 用例内联失败卡片：断言高亮 + 行内代码帧 + Stack trace                                                   | **持平偏领先**（产物维度独有，见 §独有增量；错误呈现缺行内代码帧 P2，L5）   |
| 4   | 过滤与检索         | 无（无文本搜索、无状态过滤、无 tag、无排序）                                                                                                                                                             | 文本+@tag+状态复选+项目复选，URL 持久                                                    | 搜索 + 匹配计数 + 列排序                                                                                | **缺席→落后**（P1，L1）                                                     |
| 5   | 历史/统计          | 历史运行 200 条持久化（runId/mode/branch/失败数）、flake 分类表（stable-pass/transient-red/persistent-red + flake率 + 切换数）、时长趋势 badge + sparkline + 逐 run 时长条 + 失败 Top 列表               | 无本地历史（trace 文件为主）                                                             | 本地无 Runs 页；历史/flake 检测属 Cypress Cloud 付费                                                    | **领先**（本地零依赖即得 CY Cloud 同类能力子集）                            |
| 6   | 交互细节           | Escape 关详情、hash 深链（真机验证）、主题持久化、空态/错误态/加载态齐全（testid 化）、错误 banner 可关闭                                                                                                | 键盘导航、深链、状态 URL 持久、watch 持久                                                | 键盘快捷键、URL 路由 Specs/Runs/Debug                                                                   | **持平**（列表键盘导航缺席 P3，L7；过滤状态 URL 持久化随 L1 一并缺席）      |
| 7   | flux 特有面        | 诊断 tab、语义探针（why/explainValue/explainMeta/reactions/dependencyImpact，真机探针卡含诚实错误态「input channel: no active page」）、checkpoint scope diff、DevSession 回放入口、内核语义 Command Log | 无对应                                                                                   | 无对应（Debug 页 closest to 失败下钻但无 scope/依赖面）                                                 | **flux 独有增量**（见下）                                                   |

## flux 独有增量清单（参考侧均无对应）

1. **语义探针面板**（probe-panel.tsx）：对运行中页面现场追问 why/explainValue/explainMeta/reactions/dependencyImpact，应答卡即时渲染且不进 results.json；无内核页如实报错（真机取证）。
2. **checkpoint scope diff**（scope-diff.tsx）：失败 spec 相邻 checkpoint 路径 diff，步进不足 5 锚时如实标注「步进未达 5 步锚密度」。
3. **DevSession 诊断包回放入口**：sessionId + replayUrl（M5 replayer 定稿前显式标「预留」）。
4. **视觉 diff 画廊**：screenshot-hash base/actual 双图 + hash 前缀 + yiq-diff diffRatio。
5. **内核语义 Command Log**：nodeId/actionType/durationMs/path 步骤树 + 丢弃计数诚实标注——与 CY 的应用级命令日志、PW 的 action 级 log 不同层（内核语义层）。
6. **flake 本地统计**：分类/切换数/趋势方向 + 时长序列，本地零外部依赖。
7. 双主题（light/dark 全面板 token 化）——PW UI Mode 有暗色，CY App 无本地主题切换。

## 落后项与缺席项登记（P1–P3，建议不改码）

| 编号 | 级  | 项                                                                                                 | PW/CY 的具体做法                                                                             | 建议                                                                                          |
| ---- | --- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| L1   | P1  | spec 列表无文本搜索/状态过滤/@tag/排序                                                             | PW：过滤框 `text, @tag` + passed/failed/skipped 复选；CY：搜索框 + `N match` 计数            | `/api/specs` 已有数据面，纯前端增量：输入框 + client-side filter + match 计数即可达到 CY 下限 |
| L2   | P1  | 列表无分组/树与信息密度（仅文件名）                                                                | CY：文件夹分组 + Last updated/Latest runs/Avg duration 列；PW：describe 树 + 每用例状态/耗时 | 分组按目录前缀折叠；行上加「上次结果 + 耗时」两列（数据已在 run history）                     |
| L3   | P1  | 无 run-all / dir 模式 UI 入口                                                                      | PW run-all 按钮；CY 「Run all specs」                                                        | server 已支持 `mode: dir/full`，控制台加两个按钮走现有 `/api/run`                             |
| L4   | P2  | 无时间轴/进度条（运行时长不可视）                                                                  | PW 顶部 0–30s 时间轴 + 逐 action 定位                                                        | 中期；步骤树已有 durationMs，可先加线性进度 + 已用时长文本                                    |
| L5   | P2  | 错误无行内代码帧（源码行高亮）                                                                     | CY 失败卡内联代码帧+高亮行；PW Source tab                                                    | error stack 已含 `file:line:col`，读文件切片即可渲染                                          |
| L6   | P2  | 布局缺陷：结果详情展开与「命令日志」标题/说明文字重叠（程序化坐实 overlap:true；截图 07 可见叠字） | —                                                                                            | 疑因详情容器溢出到相邻 section；单点 CSS/布局修复                                             |
| L7   | P3  | 列表无键盘导航（↑↓ 选择 + Enter 运行）；249 行无虚拟滚动                                           | PW 树键盘可达                                                                                | 低优先；量大时再上虚拟化                                                                      |
| L8   | P3  | spec 行无「上次结果」缓存显示（首跑前列表全灰）                                                    | CY Latest runs 列                                                                            | 复用 `/api/runs` 最近记录回填                                                                 |

## 结论

- 运行管理**核心动线**（跑单个→看结果→下钻失败→历史/flake/趋势）flux 全部闭环，且历史/统计/诊断/探针为参考侧本地不具备的独有增量，场景 5 判**领先**、场景 3/7 含独有增量。
- 主要差距集中在**列表管理面**（搜索/过滤/分组/密度，L1/L2）与 **run-all 入口**（L3）——均为纯前端、依赖已有 API 的增量，无架构性缺口。
- 记录一个布局缺陷（L6）供后续修复工作项。
- 按红线不做美学总评；终判归 WT8 合闸。

## 产物位置

- flux 真机截图：`_tmp/console-runner-3way/flux/`（01–14）
- 参考侧官方截图：`_tmp/console-runner-3way/references/`（来源逐条登记如上）
- 服务端日志：`_tmp/console-runner-3way/server.log`
