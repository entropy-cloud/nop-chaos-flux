# Flux 调试器对 Cypress 思想的吸收度与超越性评估（实盘核验）

- 日期：2026-11-28
- 性质：调研评估报告（独立复核，非路线图附注）
- 评估对象：`packages/nop-debugger`、`packages/nop-debugger-ai`、`packages/flux-test-server`、`packages/flux-test-driver`，以及 `packages/flux-runtime` 中的稳定性/写观察者插桩
- 对比基线：Cypress 16.4.0（2026-11-25 发布，官方 changelog 于 2026-11-28 抓取）
- 上游文档：[Cypress 深度分析](./2026-11-17-flux-debugger-cypress-deep-analysis.md) · [路线图](./2026-11-17-flux-debugger-roadmap.md) · [测试后端设计](./2026-11-17-flux-test-backend-design.md)
- 结论先行：**尚未充分吸收 Cypress，也未在功能、性能、显示效果上超越 Cypress**；「完整的用例报告管理」与「自动录制并查看」两项均不具备。真实且值得保留的优势在 Cypress 没有的白盒语义层。

---

## 0. 结论速览

| 问题                         | 结论         | 主要依据                                                                           |
| ---------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| 是否充分吸收 Cypress 思想    | **部分吸收** | 设计层对五大机制的理解准确；落地层逐级衰减：机制已建但生产接线缺失的比例很高（§3） |
| 功能是否超过 Cypress         | **否**       | 网络拦截、用例级报告、命令日志、失败截图/视频、重试、并行、多浏览器均缺失（§4）    |
| 性能是否超过 Cypress         | **无法判定** | 从未做过同场景实测；路线图自定的 B1 收官门禁未执行（§5）                           |
| 显示效果是否超过 Cypress     | **否**       | 调试面板精致但信息密度低；测试控制台未样式化且失败详情一展开即崩溃（§6）           |
| 完整的测试用例报告管理和查看 | **不具备**   | 粒度只到 spec 文件；仅终端文本 + JSON；无用例/断言级数据、无截图、无堆栈渲染（§7） |
| 自动录制并查看               | **不具备**   | 只录自动化派发的动作；真实用户操作实测 0 条；没有录制入口和查看器（§8）            |

一句话概括：现状是「一个有真实差异化价值的白盒调试内核」加「一个能跑通 249 个 spec 的最小测试后端」。距离「吸收 Cypress」还差一批基础能力，距离「超越 Cypress」还需先补齐、再实测。

值得肯定的两点：一是路线图自己立了红线（「B1 实测前不得声称超越」），各 plan 与日志基本守住了这条线；二是本次没有发现弄虚作假——问题主要是「机制写了但没接线」，且这些缺口在文档里没有被区分出来。

---

## 1. 评估方法与证据口径

证据分三级，全文引用均标注级别：

- **A 级｜本次实测**：单测实跑、真实浏览器探针、控制台/命令行实跑、磁盘历史记录统计、微基准探针。
- **B 级｜代码核实**：直接阅读源码并以 `路径:行号` 引用。
- **C 级｜文档声称**：路线图与 plan 的附注，本次未能用 A/B 证实或证伪。

本次实际执行的验证：

| 验证                                                  | 结果                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 四个包单测（`pnpm --filter <pkg> test`）              | nop-debugger 46 文件/330 用例、nop-debugger-ai 10/59、flux-test-server 11/70、flux-test-driver 7/101，合计 560 全绿 |
| 真实浏览器探针（playground 5199 端口，Chromium 内核） | 截图保真度、时间旅行预览、录制、Why 归因、面板各页，共 7 组                                                         |
| 测试控制台 + 命令行实跑                               | 1 个通过 spec、1 个故意失败 spec                                                                                    |
| 历史运行记录分析                                      | 409 条记录，其中 8 次为 249 spec 全量运行                                                                           |
| 无监听者快速路径微基准探针                            | store 写入、稳定性 acquire/release                                                                                  |
| Cypress 基线                                          | 官方 changelog 16.0.0–16.4.0                                                                                        |

**局限**：单机、单浏览器（应用内 Chromium）、多数计时为单次采样；未重跑全量 e2e（以磁盘上的历史全量记录代替）；Cypress 侧未实跑。探针产物未入库。

---

## 2. 现状全景

### 2.1 规模

| 包                          | 源码行数             | 单测 | 角色                                            |
| --------------------------- | -------------------- | ---- | ----------------------------------------------- |
| `packages/nop-debugger`     | 约 21.6K（112 文件） | 330  | 调试内核 + 浮动面板                             |
| `packages/nop-debugger-ai`  | 约 2.8K              | 59   | AI 副驾驶工具面（10 个只读工具 + schema patch） |
| `packages/flux-test-server` | 约 2.5K              | 70   | 裸 CDP 启动器、runner、报告、控制台             |
| `packages/flux-test-driver` | 约 1.7K              | 101  | `ft` 全局、Locator 兼容层、断言                 |

`tests/e2e/flux/` 下 249 个 flux-spec 全部跑在自研后端上；`@playwright/test` 与 `playwright.config.ts` 已全量删除（A 级，依赖与文件检索为零）。这是一项扎实的工程成果：迁移过程有逐批 oracle 对照与台账。

### 2.2 里程碑：文档状态对照核验结果

| 里程碑                | 文档状态（C 级） | 本次核验结果                                                                     |
| --------------------- | ---------------- | -------------------------------------------------------------------------------- |
| M0 协议冻结           | 前端半收敛       | JSON Schema 与符合性用例在；仅 mock 网关验证                                     |
| M1 稳定性 + 快照地基  | 前端侧收敛       | 稳定性 5 个计数器仅 `fetch` 在生产被驱动；快照不含表单/页面 store；日志树未接 UI |
| M2 时间旅行 UI + 截图 | 前端侧收敛       | DOM 预览未接线（实测只有角标）；S2 截图输出无样式                                |
| M3 断言 + 视觉基线    | 前端侧收敛       | `waitFor` 可用；视觉基线仅存内存，且基于无样式截图                               |
| M4 Why + 依赖图       | 前端侧收敛       | Why 归因仅 `meta` 一类可达；依赖图无 UI                                          |
| M5 录制回放 + 视频    | 前端侧收敛       | 录制面仅自动化派发；无查看器；fake-clock 事件未入会话                            |
| M6 Java 网关          | WI4 mock 验证    | 前后端各自符合性测试通过，但从未与真实 Java 网关联调                             |
| M7 生产诊断           | 前端侧收敛       | 裁剪门禁依赖预构建产物；CDP 钩子宿主未接                                         |
| E1–E5 测试后端        | 全链收敛         | 249 spec 跑通；报告、隔离、重试、网络拦截缺失                                    |
| B1 Cypress 实测       | 未执行           | 无 plan、无报告、无 commit                                                       |

共性问题：路线图的「前端侧收敛」没有区分「机制已建」和「已接线到生产路径」，读者容易高估完成度。

---

## 3. Cypress 思想吸收度

### 3.1 五大机制

评级：✅ 已落地并接线｜🟡 机制存在但接线/覆盖不全｜🔴 未落地或生产不可用。

| Cypress 机制                | 设计理解                            | 实现                                                                                    | 生产接线与界面                                                                                                                                                                         | 评级             |
| --------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 命令队列 + 嵌套 Command Log | 准确（引用 `command_queue.ts:151`） | `packages/nop-debugger/src/log-tree.ts:45` 70 行                                        | `buildLogTree` 只被自己的单测调用；`parentEventId` 没有任何生产方；spec 是 async 函数，没有命令队列，因而没有逐命令日志的来源                                                          | 🔴               |
| 稳定性门 `whenStable`       | 准确                                | `packages/flux-runtime/src/stability-tracker.ts`，5 个计数器                            | 只有 `fetch` 被驱动（`packages/nop-debugger/src/adapters.ts:151`）；`suspense` 仅 debugger-lab 页注册；`stream`/`transition`/`scopeDebounce` 零调用方（`noteScopeWrite` 定义于 `:95`） | 🟡               |
| 每步快照时间旅行            | 准确（引用 `snapshots.ts:149`）     | 状态层 ForestSnapshot（环 200）；DOM 层 `packages/nop-debugger/src/dom-shadow.ts` 42 行 | 状态层实测可用，但只覆盖 action 根作用域与子作用域；DOM 层 `captureDomShadow` 只在测试里被调用，`latestDomShadow` 在 `packages/nop-debugger/src/controller.ts:199` 声明后从未赋值      | 状态 🟡 / DOM 🔴 |
| query/command 二分 + 重试   | 准确（引用 `retries.ts`）           | `packages/nop-debugger/src/wait-for.ts`，四类谓词 + 重试事件                            | runner 用上了（`ft.waitFor({type:'stability'})` + Locator 隐式等待）；但 `ft.expect.*` 失败不抛错，需手动判断 `passed`；`hidden()` 在内核缺失时误通过                                  | 🟡               |
| diff 节流日志总线           | 准确（引用 `log.ts:896`）           | `packages/nop-debugger/src/store.ts:113` 4ms 合并 + diff 更新；driver 侧 20 条/秒限频   | 机制在，但主要消费者（`action:end`、`render:*`）没有生产方，实际用到的调用点很少                                                                                                       | 🟡               |

**时间旅行实测（A 级）**：在 debugger-lab 页写入 3 次状态得到 3 个纪元，`getSnapshotAt(1)` 返回正确快照。随后把页面标题改掉再 `enterPreview(1)`：返回 true，覆盖层里只有一个无样式角标「预览中 · epoch 1」和一个空容器（子节点数 0），下方仍是改过的实时 DOM。Cypress 悬停命令时看到的是该时刻的完整 DOM，flux 这边没有等价物。

### 3.2 其他 Cypress 思想

| 思想                                       | flux 现状                                                                                                  | 评级 |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---- |
| 测试与应用同运行循环（Cypress 的根本前提） | spec 经 `Runtime.evaluate` 注入被测页面执行，天然等价。代价：跨文档导航会销毁 spec                         | ✅   |
| 网络拦截（`cy.intercept`）                 | 设计文档写了「镜像 Cypress net-stubbing」用于 Java 网关；测试后端零实现（`Fetch.*`、`Network.*` 检索为零） | 🔴   |
| 失败自动截图 / 全程视频                    | runner 失败时只记错误文本和一个 sessionId；启动器有 `Page.captureScreenshot` 封装但 runner 从不调用        | 🔴   |
| 测试隔离                                   | 每个 spec 新建 tab 并清 localStorage/sessionStorage；cookie、IndexedDB 不清；spec 内部无隔离               | 🟡   |
| 自动重试（`retries`）                      | 每个 spec 只跑一次；`RunnerOptions.workers` 声明后从未读取                                                 | 🔴   |
| 调试支持（`cy.pause`、`.debug()`）         | 无                                                                                                         | 🔴   |
| Selector Playground                        | `suggestSelector`：`data-testid` > `data-cid` > CSS，实测返回正确且唯一                                    | ✅   |
| spies / stubs / fake clock                 | 设计中的 `EnvStubRegistry` 未实现；`ft.clock` 只有 `setFixedTime`                                          | 🔴   |
| 会话缓存（`cy.session`）                   | 无                                                                                                         | 🔴   |

---

## 4. 功能对比矩阵

### 4.1 Cypress 具备而 flux 缺失或不完整

| 能力     | Cypress 16.4                                        | flux 现状                                                                                           | 缺口                                                                                                  |
| -------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| API 面   | `cy.*` 百余个命令                                   | `ft` 21 个直属函数 + 7 个命名空间；Locator 22 个方法                                                | 无 `filter`/`has`、`getByText`、`clear`、`focus`、`dragTo`、`tap`、`frameLocator`、`locator.evaluate` |
| 网络控制 | `cy.intercept()`                                    | 无                                                                                                  | 全缺                                                                                                  |
| 测试结构 | `describe`/`it`/钩子/`skip`/`only`/`grep`/标签      | spec 是 `export default async (ft) => {}`                                                           | 全缺；结果粒度是文件                                                                                  |
| 键盘     | 按住修饰键、特殊键序列                              | `keyboard.down/up` 不保持按键（中继丢弃 `type` 字段，`packages/flux-test-server/src/runner.ts:96`） | Ctrl 多选等场景失效                                                                                   |
| 鼠标     | 双击、右键、悬停                                    | 双击、`press`、`type` 为合成事件                                                                    | 仅单击/右键/拖拽/滚轮走真实 CDP 输入                                                                  |
| 多浏览器 | Chrome、Edge、Firefox、WebKit                       | 仅 Chromium 系                                                                                      | 单浏览器                                                                                              |
| 跨域     | `cy.origin()`                                       | 无                                                                                                  | `goto`/`reload` 仅支持 hash 路由                                                                      |
| 报告     | spec/json/junit/teamcity + 插件生态 + Cypress Cloud | 终端文本 + JSON                                                                                     | 无 JUnit/HTML、无云端历史与 flake 分析                                                                |
| 并行     | 多进程负载均衡                                      | 严格串行                                                                                            | 全缺                                                                                                  |
| 失败产物 | 默认失败截图、运行视频、堆栈与 code frame           | 错误文本                                                                                            | 全缺                                                                                                  |
| 运行界面 | Launchpad + Command Log + 页面预览 + 时间旅行       | 平铺 spec 列表 + 文本结果                                                                           | 见 §6                                                                                                 |

### 4.2 断言通道的实际使用（A 级，全仓 249 个 spec 检索）

| 通道                                     | 处数     | 说明                                                                      |
| ---------------------------------------- | -------- | ------------------------------------------------------------------------- |
| `ft.expectWeb(...)`（DOM 断言）          | 约 3,800 | 轮询 + 抛错，行为接近 Playwright                                          |
| `ft.expect.cid/why(...)`（内核语义断言） | 122      | 其中 `cid().visible()` 109 处；`scope`/`prop`/`event`/`snapshotPath` 为 0 |
| `ft.evaluate(...)`（逃生口）             | 约 900   | 手册已列为永久白名单                                                      |
| `TODO(migrate-debt)`                     | 361      | 已登记为在册证据，不再作为清零目标                                        |

路线图的终态是「`ft.expect` 成为唯一断言写法、无 DOM 判断」。实际比例约为 122 比 3,800，E5 Phase 3 已裁定原目标不可达，转为永久白名单。这是诚实的裁决，但也说明「语义断言」目前是试点规模，而不是主体。

### 4.3 flux 具备而 Cypress 不具备

见 §9。

---

## 5. 性能

### 5.1 已有实测数据

| 指标             | 数值                                               | 口径与级别                                           |
| ---------------- | -------------------------------------------------- | ---------------------------------------------------- |
| 全量 249 spec    | 52.3–58.6 分钟（8 次）                             | 严格串行；`durationMs` 为各 spec 之和（A，磁盘历史） |
| 同一套件失败数   | 0–10 / 249                                         | 文档归因为机器负载与并行会话干扰（A + C）            |
| 单 spec 冷启动   | 约 3.3 秒（命令行）/ 2.4 秒（控制台）              | 含浏览器启动与内核等待，单次采样（A）                |
| 无监听者快速路径 | store 写入约 40ns，稳定性 acquire/release 约 133ns | Node v25 微基准探针（A）                             |
| S2 截图          | WebP 65ms / PNG 1025ms                             | 1425×1246，单次（A）                                 |
| 对比 Cypress     | **无任何数据**                                     | B1 未执行                                            |

### 5.2 从未被测量的红线

路线图全局验收写了四条量化门槛，均无测量记录：开启调试器时 P95 交互延迟增幅 < 10%；增量媒体 100 步 < 15MB；N=20 重复运行的 flake 率；诊断耗时 < 50% 与界面盲评 SUS。

### 5.3 现有基准测试的局限

`scripts/__tests__/nop-debugger-zero-cost-bench.test.ts` 是唯一的基准，四个用例都偏松：

- store 写入用例是「已插桩代码自己比自己」，阈值 `max(基线×3, 20ms)`。
- 插件快速路径用例测的是测试文件里手写的一段同形逻辑，不调用生产代码。
- 「< 15ms 截图预算」只测 DOM 未变时的复用路径，并使用空栅格器，不触及真实光栅化。实测一次真实 WebP 截图为 65ms。
- 它挂在 `pnpm check` 的 `test:scripts`，不在 `pnpm test` 里。

另外，`.github/workflows/ci.yml` 只对 GitHub 的 `main` 分支触发，而仓库托管在 Gitee、默认分支为 `master`，`check` 任务也没有构建步骤（裁剪门禁要求 `apps/playground/dist` 预先存在）。门禁的自动化执行面在本仓库环境下是否生效，无法从本地确认，目前的验证证据主要是人工全量运行记录。

### 5.4 结论

「调试器关闭时零开销」在绝对量级上成立（纳秒级），但这是微观快速路径的数字，不等于渲染路径或交互延迟被测过。「性能超过 Cypress」没有任何依据。作为旁证：迁移期唯一一次 Playwright 全量运行是 984 用例 36.6 分钟（默认并行），flux 是 249 个 spec 文件 53 分钟（串行），口径不同，不可直接比较。

---

## 6. 显示效果

### 6.1 调试面板（`packages/nop-debugger/src/panel.tsx`）

**做得好的**：420×702 浮动窗，四个 Tab，令牌化主题与亮/暗宿主适配，132 个 i18n 键，时间线有虚拟列表、过滤 chip、正则搜索与搜索历史。视觉完成度高于一般内部工具。

**与 Cypress 运行器的差距**：

- 时间线是平铺列表，不是命令树；每行不显示状态（通过/失败/进行中）。
- 没有悬停时间旅行，只有滑块；快照 diff 只列顶层键名，无前后值。
- 概览页「最近动作」永远是「无」，「渲染提交提示」永远是 0——因为这两类事件没有生产方（见 §10 第 4 项）。
- 面板内没有任何图片或视频渲染：步骤截图、Why 证据截图、录制回放、视觉基线对比、诊断包都只有内核 API，没有界面。
- 内核接线面很窄：playground 90 个路由条目中只有 6 个页面把调试控制器接进了内核，其余页面上语义面不活。

### 6.2 测试控制台（`packages/flux-test-server/src/console/app.tsx`）

实测截图显示：左栏是 249 行 spec 文件名加 Run 按钮，按钮呈浏览器默认样式（控制台打包时没有带 Tailwind）；右栏是 Results 与 Command Log 两个文本区。没有搜索、筛选、用例树、页面预览。

**实测缺陷（A 级）**：点击失败结果想展开错误详情时，整个控制台白屏。控制台报错为 `Uncaught Error: Objects are not valid as a React child (found: object with keys {message, stack})`。原因是 `packages/flux-test-server/src/console/app.tsx:160` 把 `result.error`（对象）当文本渲染。也就是说，在 Runner 页里无法查看任何失败的详情。

诊断页（历史 run → 失败明细）可以正常工作，但只有文本：错误消息、一个 sessionId、「回放入口预留」占位、空的视觉画廊。Command Log 在两次运行后仍是空白。

### 6.3 截图保真度（A 级）

把调试器自带截图管线的输出与真实渲染并排对比：真实页面是浅色渐变背景、深色卡片、琥珀强调、两栏网格；管线输出是黑底加浏览器默认样式的按钮和文字，样式全部丢失。

原因：`packages/nop-debugger/src/capture/screenshot.ts:161` 克隆 DOM 后直接序列化进 SVG `foreignObject`，作为独立图片文档渲染，拿不到页面样式表。采集设计 §2.2 明确要求内联样式表、把 canvas 转成图片，实现里都没有做。单测用的是假栅格器，所以测不出来。

连带影响：Why 证据截图、步骤截图、视频帧全部失真；视觉基线对比的是无样式画面，**纯样式回归（颜色、布局错乱）对它不可见**。

---

## 7. 专题一：测试用例报告的管理与查看

### 7.1 现状

| 环节       | 现状                                                                           | 证据                                                |
| ---------- | ------------------------------------------------------------------------------ | --------------------------------------------------- |
| 结果粒度   | spec 文件；文件内的多个用例只是注释                                            | `packages/flux-test-server/src/runner.ts:137`       |
| 报告格式   | 终端每 spec 一行 + JSON（`spec/status/durationMs/error`）                      | `packages/flux-test-server/src/reporter.ts`，35 行  |
| 断言级数据 | 字段已声明，从未填充；409 条历史记录全为空                                     | `packages/flux-test-server/src/runner.ts:21`        |
| 历史存储   | `_tmp/flux-runs` 下平铺的 results.json，无索引、无保留策略                     | `packages/flux-test-server/src/run-history.ts:53`   |
| 历史展示   | 平铺列表（约 409 条，全量运行与单 spec 复跑混在一起），只显示失败 spec         | `packages/flux-test-server/src/console/history.tsx` |
| 失败产物   | 仅错误文本 + sessionId；无截图、视频、控制台、网络日志                         | `packages/flux-test-server/src/runner.ts:150`       |
| 视觉证据   | 从错误消息里正则提取哈希和 diffRatio；图像引用字段从未被赋值，画廊从未有过内容 | `packages/flux-test-server/src/run-history.ts:61`   |
| 回放入口   | 预留占位，`replayUrl` 从未赋值                                                 | `packages/flux-test-server/src/runner.ts:13`        |
| CI 集成    | 无 JUnit，无法对接 CI 的测试报告面板                                           | 全仓检索为零                                        |

### 7.2 判断

这不是「完整的报告管理」，而是一个最小可用的退出码 + 文本输出。Cypress 在这一面的能力包括：用例与命令两级结果、每条命令的展开详情、失败截图与运行视频、堆栈与 code frame、junit/json 报告，以及 Cypress Cloud 的历史、并行与 flake 分析。

### 7.3 补齐路径

1. **先修崩溃**：控制台失败详情抽屉。
2. **报告模型升级**：spec → 用例 → 断言三级结构。`assert.result` 通道其实已经存在（`packages/flux-test-driver/src/kernel.ts:78`），只是 `ft` 没用它、服务端没订阅。
3. **失败产物**：runner 已有 CDP 通道，失败时调 `Page.captureScreenshot`，并监听控制台与网络。
4. **报告格式**：JUnit XML（CI 对接的最低要求）+ 结构化 JSON。
5. **历史**：加分组（全量/单跑）、保留策略、跨 run 的 flake 统计。

---

## 8. 专题二：自动录制与查看

### 8.1 实测（A 级）

| 操作                                                      | 录制结果                                 |
| --------------------------------------------------------- | ---------------------------------------- |
| 开始录制 → 在文本框真实打字 → 点击两次触发状态写入 → 停止 | `inputs: 0`，什么都没录到                |
| 开始录制 → `api.dispatch(...)` 6 次 → 停止                | `inputs: 6`，1 个检查点；回放 6 步零分歧 |

### 8.2 原因（B 级）

录制器只从一个入口取数：调试器自己的 `dispatch`（`packages/nop-debugger/src/assertion-bridge.ts:160` → `packages/nop-debugger/src/session-bridge.ts:47`）。用户在界面上的点击、输入，以及由界面触发的 schema 动作，都不会进入录制器。路线图自己也写了这是 deferred，但附注的标题仍是「前端侧收敛」。

### 8.3 录制数据面的其他问题

- 会话日志只取事件环的前 50 条（`packages/nop-debugger/src/recorder.ts:167`）。
- 同一 requestKey 多次调用只保留最后一次响应，回放时都会拿到最后一次的结果。
- fake-clock 事件从未写进会话：`clock.events` 被硬编码为空（`packages/nop-debugger/src/recorder.ts:177`），回放侧「有 clock 事件才安装假时钟」的分支因此永远不走。
- 检查点每 5 步一个，只比对被写过路径的哈希。

### 8.4 查看面

- 没有任何界面入口可以开始录制、浏览录制或回放。全仓非测试代码里，调用 `startRecording`/`recordVideo`/`replaySession` 的只有一个 e2e spec。
- 回放是状态级的（重新派发动作并比对哈希），没有画面。
- 视频是把截图逐帧画到 800×600 画布再用 MediaRecorder 编码，默认 5fps，帧来自已经失真的截图管线。单测只覆盖了降级模式。
- IndexedDB 会话缓存已实现（200MB LRU），但缺少列出与读取 API。

### 8.5 判断

「自动录制并查看」目前不存在。已有的部分是一个「自动化动作录制 + 状态回放」的原型，且原型验收用的也是 API 派发而非真实交互。

### 8.6 补齐路径

1. **输入层**：在动作分发器的 `afterAction` 和表单变更处挂录制回调，同时录一份原始 DOM 输入事件作为回退。
2. **先修截图**：帧画面依赖截图管线，样式问题不解决，回放画面没有价值。更直接的做法是改用 CDP 截图或 `Page.startScreencast`。
3. **查看层**：面板增加「会话」Tab：列表、步骤、每步画面、回放进度与分歧点。

---

## 9. 真实的差异化价值

以下是 flux 架构决定、Cypress 做不到或没有的能力。它们是这个项目最值得投入的部分，但成熟度差异很大。

| 能力                                                         | 状态          | 证据                                                                                                                                                     |
| ------------------------------------------------------------ | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 按 cid 白盒检视节点（scope 链、数据、meta/props 摘要、方法） | ✅ 实测可用   | 真实表单页 `inspectByCid(11)` 返回完整检视结果（A）                                                                                                      |
| 节点作用域内表达式求值 `ft.evalNode`                         | ✅ 实测可用   | 试点 spec 以此断言业务值而非文本（A）                                                                                                                    |
| 内核语义断言 `ft.expect.cid(...).meta/rendered/visible`      | 🟡 可用但坑多 | 122 处使用；`hidden()` 内核缺失时误通过（B）                                                                                                             |
| 稳定性门作用于渲染内核                                       | 🟡            | 信号比 Cypress 丰富（Suspense、transition、scope 去抖），但目前只有 fetch 接了线（B）                                                                    |
| scope 状态快照与回溯                                         | 🟡            | 环 200 实测可用；不含表单值与页面数据（A + B）                                                                                                           |
| `explainNodeValue/Meta/Failure/Async` 解释契约               | 🟡            | API 可用，但只有 AI 工具在用，面板无入口（B）                                                                                                            |
| Why 归因                                                     | 🟡            | 设计为五类，生产中只有 `meta` 可达：`packages/nop-debugger/src/why-report.ts:42` 读取的 `inspect.meta`/`prop`/`scopeId`，真实检视结果里并不存在（A + B） |
| 选择器建议                                                   | ✅ 实测可用   | 优先 `data-testid`（A）                                                                                                                                  |
| 脱敏贯穿导出与自动化面                                       | ✅            | `packages/nop-debugger/src/redaction.ts`，有单测                                                                                                         |
| AI 工具面 + schema patch 协议（暂存、采纳、回滚、审计）      | ✅            | Cypress 无对应物                                                                                                                                         |
| 全栈网关协议（会话、拦截帧、关联、归档）                     | 🟡            | 协议冻结且前后端各有符合性测试；从未与真实 Java 网关联调（C）                                                                                            |
| 生产裁剪 + 诊断包                                            | 🟡            | 裁剪门禁依赖预构建产物；CDP 补图钩子宿主未接（B）                                                                                                        |

**对 Why 面板的说明**：它是路线图定义的核心差异化点（回答「为什么 disabled」「为什么不渲染」）。实测一个正常节点的输出是「visible 当前由 resolved-meta 解析为 true」，并自陈「依赖路径不可用，只能基于当前快照」。这离「归因链」还有距离。

---

## 10. 缺陷与接线缺口清单

按影响排序。A 为本次实测复现，B 为代码核实。

| #   | 问题                                                                              | 位置                                                  | 级别  |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------- | ----- |
| 1   | 控制台失败详情抽屉展开即白屏                                                      | `packages/flux-test-server/src/console/app.tsx:160`   | A     |
| 2   | S2 截图无样式，连带影响证据图、视频帧、视觉基线                                   | `packages/nop-debugger/src/capture/screenshot.ts:161` | A     |
| 3   | DOM 时间旅行未接线，预览只有角标                                                  | `packages/nop-debugger/src/controller.ts:199`、`:638` | A     |
| 4   | `action:end`、`render:start`、`render:end` 没有生产方：调试器插件只实现了四个钩子 | `packages/nop-debugger/src/adapters.ts:35`            | B     |
| 5   | 由此，自动截图钩子永不触发，概览两张卡片永远是空值                                | `packages/nop-debugger/src/controller.ts:161`         | B     |
| 6   | 嵌套日志树未接 UI                                                                 | `packages/nop-debugger/src/log-tree.ts:45`            | B     |
| 7   | 录制面只覆盖自动化派发                                                            | `packages/nop-debugger/src/session-bridge.ts:47`      | A     |
| 8   | fake-clock 事件未写入会话                                                         | `packages/nop-debugger/src/recorder.ts:177`           | B     |
| 9   | 稳定性信号 `stream`/`transition`/`scopeDebounce` 无调用方                         | `packages/flux-runtime/src/stability-tracker.ts:95`   | B     |
| 10  | 快照环不含表单与页面 store（通知点只有一个）                                      | `packages/flux-runtime/src/scope.ts:87`               | B     |
| 11  | Why 归因仅 `meta` 可达                                                            | `packages/nop-debugger/src/why-report.ts:42`          | A + B |
| 12  | 视觉基线仅存内存，网关的基线读写未接入对比引擎                                    | `packages/nop-debugger/src/capture/visual-diff.ts:83` | B     |
| 13  | 报告的断言数、图像引用、回放地址三个字段从未填充                                  | `packages/flux-test-server/src/runner.ts:21`          | B     |
| 14  | `keyboard.down/up` 不保持按键                                                     | `packages/flux-test-server/src/runner.ts:96`          | B     |
| 15  | `setInputFiles` 传路径会得到空文件                                                | `packages/flux-test-server/src/bridges.ts:104`        | B     |
| 16  | 内核缺失时 `expectNoPageErrors` 与 `hidden()` 静默通过（假绿风险）                | `packages/flux-test-driver/src/helpers.ts:9`          | B     |
| 17  | runner 临时目录不清理：本机遗留 574 个目录、1.2GB                                 | `packages/flux-test-server/src/bridges.ts:28`         | A     |
| 18  | 48 个 spec 的超时预算硬编码在命令行入口                                           | `packages/flux-test-server/src/cli.ts:92`             | B     |

**文档层面的偏差**（建议按陈旧文档规则标注，而不是改写历史）：

- 路线图 M1–M7 的「前端侧收敛」未区分机制建设与生产接线。
- M0–M5、M7 的交付没有当日日志条目。
- 路线图写 M5 验收为「刷新后重放、注入随机数被捕获」，实际 spec 用的是 hash 跳转和篡改检查点哈希；视频验收写「页面内播放可回看」，实际只断言字节数大于 0。
- 设计文档仍在描述已不存在的 `useRenderMonitor` 与 `capturePerformance` 参数。

---

## 11. 建议

### 11.1 先止损（P0）

1. 修控制台失败抽屉崩溃。
2. 截图改为 CDP `Page.captureScreenshot`，或按采集设计补齐样式内联。这一项不解决，视觉相关的功能都不可信。
3. 把已有机制接到生产路径：DOM 影子按纪元采集；日志树接入时间线；调试器插件补 `afterAction` 与 `onRender`；fake-clock 事件写入会话。这几项的机制都已写好并有单测，接线成本远低于新写。

### 11.2 补 Cypress 的基础盘（P1）

4. 报告模型三级化 + JUnit + 失败截图（§7.3）。
5. 录制输入层与查看层（§8.6）。
6. 网络拦截：裸 CDP 启动器已具备条件，用 `Fetch.enable` 实现的工程量可控。
7. 并行 worker、自动重试、用例级结构（至少 `test()` 与钩子）。
8. 修假绿风险项（第 16 项）与键盘按住（第 14 项）。

### 11.3 再谈超越（P2）

9. 把差异化能力做深：Why 归因补齐 props/reaction/data 三类并把依赖路径接上；`explainNode*` 给面板入口；快照环纳入表单与页面 store；与真实 Java 网关做一次联调。
10. 修正文档口径：在路线图对应里程碑加陈旧标注，并把本文 §10 登记为工作项。

### 11.4 执行 B1

路线图已经定义了 B1：12–15 个场景双实现、程序化采集冷启动/P50/P95/内存/flake 率/诊断耗时/SUS。建议在 P0 与 P1 的 4、6、7 完成后执行，因为其中多项直接决定对比结果（串行对并行、有无失败产物）。B1 通过之前，对外表述应继续使用「参考 Cypress 思想的自研调试与测试内核」，而不是「超越 Cypress」。

---

## 附录：本次核验记录

- 单测原始输出、探针脚本与截图保存在 `_tmp/debugger-cypress-assessment/`，任务结束时已清理；关键数据已写入本文。
- 浏览器探针期间 Vite 依赖重新优化触发过一次整页刷新；另有两次「target closed」未能复现，未计入结论。
- 探针产生的 5 条历史运行记录已删除，历史目录恢复为 409 条。
- Cypress 16.x 要点（官方 changelog）：16.0 起在 Chrome/Chromium/Edge 走原生浏览器网络（HTTP/2），`cy.type()` 击键延迟 10ms → 0，可见性算法换为 `Element.checkVisibility()`，浏览器内存管理默认开启，cookie 与存储命令变为可重试查询，Electron 标记弃用；16.2 新增 `cy.getByRole()`；16.4 新增面向 AI 代理的 `cypress open --headless` 与 `cypress tap`。方向是更快、更稳、对代理更友好——这也意味着「性能超越」的门槛在持续抬高。
