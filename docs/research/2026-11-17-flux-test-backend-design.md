# Flux 测试后端设计：以 nop-debugger 为核心彻底替代 Playwright e2e

- 日期：2026-11-17 · 状态：设计稿（v4：真实浏览器 + 页内内核驱动，Cypress 模式；启动端仅"拉浏览器+开tab+加载+注入"，无代理/扩展/driver 层）
- 上游：[总体设计](./2026-11-17-flux-devtools-design.md) · [截图专章](./2026-11-17-flux-devtools-capture-design.md) · [Roadmap](./2026-11-17-flux-debugger-roadmap.md)
- 目标：flux 仓库（`tests/e2e/`，现有 **244 个 spec**）的 e2e 全部迁移到自研测试后端（测试网关 + 内核驱动 API），最终从仓库依赖中**彻底移除 Playwright**。
- **终态断言模型（v2 定调）**：迁移完成后**不保留 DOM 判断**。测试断言全面基于业务语义层——节点 cid 的 meta/props 求值结果、scope store 状态、事件与 Log 树、reaction 命中、快照 diff、视觉基线。DOM 选择器兼容层只是**迁移脚手架**（T0–T3 存在），T4 连同 Playwright 一起删除。
- 现状量化（迁移规模依据）：`page.getByTestId` ×2078、`page.locator` ×1996、`page.evaluate` ×540、`page.goto` ×377、`page.waitFor` ×333、`page.keyboard` ×285、`page.mouse` ×222、`page.screenshot` ×18、`page.request` ×6；仅 4 个 spec 已用 `__NOP_DEBUGGER_API__`。结论：兼容层决定迁移**速度**，语义断言层决定迁移**终态质量**。

---

## 1. 目标与非目标

### 1.1 目标

1. e2e 语义升级：测试通过内核白盒 API（cid、waitFor、快照、store 断言、录制回放）表达，而不是黑盒 DOM 猜测——这是相对 Playwright 的**代际提升**，也是"基于 Cypress 思想"的自然终点（Cypress 的 command queue + retry-ability + snapshot，全部以内核白盒方式实现）。
2. 自研测试后端三件套：**测试网关**（Node，替代 Playwright Test Server）、**浏览器启动器**（裸 CDP，替代 Playwright browser 层）、**页内驱动**（nop-debugger 内核，替代 page.\* API）。
3. 全量迁移 244 个 spec 后删除 `@playwright/test` 依赖、`playwright.config.ts`、Playwright 专属 helper **以及 DOM 兼容层**；CI 命令面保持 `pnpm test:e2e` 不变（内部换引擎）。
4. 副产品：测试即调试会话——每个失败的 spec 自动产出可重放的 `DevSession` 诊断包（M5/M7 能力直接复用）。

### 1.2 非目标

- 不做多浏览器矩阵承诺（Chromium 系优先；Firefox/WebKit 支持列为远期，见 §9 风险）。
- 不迁移 `tests/` 之外的 Playwright 使用（如有）与本设计无关。
- 不追求 Playwright API 完全 1:1 兼容——兼容层覆盖常用子集（§5 迁移映射表），覆盖不了的部分改写为内核惯用法。

### 1.5 业务语义断言模型（终态核心，无 DOM 判断）

终态 spec 中**不出现任何 CSS 选择器/testid/innerHTML 断言**。断言对象从"页面长什么样"升级为"业务状态是什么、渲染结论是什么"：

```ts
// —— 断言原语（全部经内核白盒，零 DOM）——
ft.expect
  .cid('form-submit-btn') // 语义定位：cid / nodeId / 组件语义标记
  .meta({ disabled: false, visible: true }) // meta 求值结论
  .prop('label', '提交订单') // prop 求值结论（表达式求值后的值）
  .rendered() // 节点渲染结论（含 error boundary 归因）
  .not.rendered({ because: 'region-inactive' }) // 且断言归因原因
  .scope('orderForm.total') // 业务状态断言（scope 路径，非实现细节）
  .toEqual(9900)
  .reaction('orderForm.discount') // reaction 命中断言
  .triggeredBy('coupon.apply')
  .event('ajax:order/submit') // 事件/Log 断言
  .ended({ status: 'passed' })
  .withBackendSpan({ service: 'order.create', ok: true }) // 全栈结论（M6 后）
  .snapshotPath('orderForm.items') // 快照/数据流断言
  .writtenAtStep(3)
  .visual('order-form-default') // 视觉结论（截图对比，唯一的"看"手段）
  .matchBaseline();
```

分层规则（写 spec 时的断言选择顺序）：

1. **业务状态**（scope/store 路径）——首选；
2. **渲染结论**（cid 的 meta/prop/rendered + Why 归因）——验证"界面语义"；
3. **事件/数据流**（Log 树、reaction、快照 diff）——验证"行为"；
4. **视觉基线**——唯一的像素级手段，用于纯展示性验收；
5. `ft.evaluate`（裸 DOM/JS）——**禁止**，仅遗留迁移期存在。

这依赖三个主线能力落地：Why 归因与 `inspectByCid`（M4）、快照 diff（M2）、事件/Log 树（M1）。因此**语义断言 API（`ft.expect`）排在 E3 之后成熟，E4 才能删兼容层**。

**例外白名单**（仍允许 DOM/CDP 级手段，注册制）：视觉基线的截图本身（§5.3）、axe 可达性、真实输入（CDP Input）、跨 tab 编排。白名单在 `pnpm check` 门禁中按文件登记。

### 1.6 执行运行时：真实浏览器 + 页内内核驱动（Cypress 模式，唯一主运行时）

测试在**真实浏览器、真实页面**上运行——e2e 测的就是真实渲染。启动端的职责被压缩到极限（**比 Cypress 还少两件**：无网络代理、无浏览器扩展）：

启动端（Node，`flux-test-server`）只做四件事：

1. **拉起浏览器**：裸 CDP 启动 Chromium（`--remote-debugging-port`，复用系统安装的 Chrome，CI 装 chromium）；
2. **开 tab、加载页面**：`Target.createTarget` → playground/preview URL，每 spec 一个干净 tab（等价 Playwright per-test context）;
3. **注入测试代码**：spec 经 Vite 打包，CDP 注入页面执行（Cypress spec iframe 的简化版）;
4. **CDP 级杂项**：视口模拟（`Emulation`）、保真截图（`Page.captureScreenshot`）、真输入（`Input.*`，个别用例）——全部可选项，非通道依赖。

其余一切——定位、交互、等待、断言、截图、录制——都由**页内内核（nop-debugger 测试装配）**在同事件循环内完成，Node 与页面之间只有一个轻量 WebSocket（M0 协议本地子集）传结果与指令。这就是 Cypress "测试代码跑在浏览器里"的核心架构，但没有它的代理/扩展/同源 iframe 三大包袱。

jsdom 不用于 e2e（真实浏览器为准）；仅作为纯语义层单测（不涉及渲染的 store/reaction 逻辑）的可选快速通道，与 e2e 体系无关。

---

## 2. 总体架构

```
┌ pnpm test:e2e ──→ flux-test（Node CLI，新包） ─────────────────────────────┐
│  · SpecLoader：读取 tests/e2e/*.spec.ts（迁移期兼容旧写法）                  │
│  · Launcher：裸 CDP 拉起浏览器 + 开 tab + 加载真实页面（仅此四件事，§1.6）    │
│  · Gateway：本地 WSS（M0 协议本地子集）：传结果/指令，非控制通道              │
│  · Runner：spec 编排、worker 池、报告（JUnit/自研）、失败自动 DevSession      │
└──────────────┬────────────────────────────────────────────────────────────┘
               │ 裸 CDP（启动/注入/杂项）+ WSS（结果/指令）
┌──────────────┴────────────────────────────────────────────────────────────┐
│ Chromium 页面（真实页面：playground dev/preview server 渲染的 flux 应用）    │
│  · flux 应用 + DevTools 内核（测试模式全开，无需面板 UI）                    │
│  · DriverAPI（页内，同事件循环）：ft.expect 语义断言 / byCid / waitFor /     │
│    dispatch / snapshot / capture / replay                                   │
│  · CompatLayer（迁移脚手架，T0–T3 存在，E4 删除）：                          │
│    page.locator/getByTestId/keyboard/mouse 的页内等价实现                    │
└────────────────────────────────────────────────────────────────────────────┘
```

关键决策（v4）：**测试代码执行位置 = 浏览器内**（Cypress driver 模式），Node 只做"启动 + 编排"：

- 与被测应用同事件循环（Cypress 核心优势）：`waitFor`/断言零网络往返，内核对象直接可用；
- 交互在页内派发：`ft.dispatch` 语义事件 + Locator 兼容层的合成 DOM 事件，`whenStable` 门控，天然消灭大部分 actionability 等待；
- Node 侧职责收敛为四件（§1.6），无代理、无扩展、无 Playwright driver 层——**比 Cypress 更简，比 Playwright 轻一个数量级**；
- `page.evaluate` ×540 的迁移大部分**直接删除**（白盒 API 替代）。

---

## 3. 模块设计

### 3.1 `@nop-chaos/flux-test-server`（Node 包，新）

```
packages/flux-test-server/src/
  cli.ts            # pnpm test:e2e 入口：filter/worker/timeout/report 参数
  launcher.ts       # 裸 CDP：拉起浏览器（复用系统 Chrome 或 CI chromium）→ 开 tab →
                    # 加载真实页面（playground/preview URL）。仅启动级控制（§1.6）
  gateway.ts        # 本地 WSS：M0 协议本地子集（session.attach/log.emit/capture.*/assert.*）
                    # 只传结果与显式指令，非浏览器控制通道
  spec-loader.ts    # spec 文件 → Vite 打包 → 经 CDP Page.addScriptToEvaluateOnNewDocument
                    # 注入页面（Cypress"spec iframe"思路的简化版：同页直接执行）
  spec-loader.ts    # spec 文件 → Vite 打包 → 经 CDP Page.addScriptToEvaluateOnNewDocument
                    # 注入页面（Cypress 同款"spec iframe"思路的简化版：同页直接执行）
  runner.ts         # 编排：每 spec 一个干净 tab（等价 Playwright per-test context），
                    # 超时/重试/并发 worker、结果聚合
  reporter.ts       # 终端 + JUnit XML + JSON（对齐现有 CI 消费格式）
  session-store.ts  # 失败 spec → DevSession 诊断包落 tests/e2e/artifacts/（gitignore 政策不变）
```

- 启动器实现选型：**不用 puppeteer/playwright 依赖**，直接 `ws` + CDP JSON 协议（`Target.createTarget`、`Runtime.evaluate`、`Page.captureScreenshot`、`Emulation.*`）。Cypress 的 launcher 证明这一层很薄。
- 视口/设备模拟：CDP `Emulation.setDeviceMetricsOverride`（替代 Playwright `viewport` 配置项）。
- console/网络监听：CDP `Runtime.consoleAPICalled`、`Network.*`（供断言与诊断）。

### 3.2 页内驱动 `@nop-chaos/flux-test-driver`（新包，复用 nop-debugger 内核）

```ts
// 测试模式内核装配（替代 NopDebuggerPanel，无 UI）
createTestKernel(app: SchemaRenderer挂载点, opts: { serveUrl?: string /* 连测试网关 */ })

// spec 全局对象（迁移期与 page.* 同名共存，见 §5）
ft = {
  // —— 导航/生命周期（Node 协同）——
  goto(url): void; reload(): void;

  // —— 定位（兼容层，仅迁移期；终态删除）——
  locator(sel: string | { testid: string; cid?: string }): Locator;
  getByTestId(id: string): Locator;

  // —— 业务语义断言（终态 API，依赖 M1–M4 能力）——
  expect: SemanticExpect;   // 见 §1.5：cid meta/prop/rendered、scope、reaction、event、snapshotPath、visual

  // —— 内核白盒（超越 Playwright 的部分）——
  byCid(cid: string): CidHandle;                    // 语义定位
  dispatch(cid: string, event: FluxActionEvent): void;
  waitFor(pred: WaitForPredicate, opts?): Promise<WaitResult>;   // M3 断言 API
  scope<T>(selector: (data) => T): T;               // 同步读 store
  snapshotAt(epoch): SerializedForestSnapshot;
  evaluate<T>(fn: string): Promise<T>;              // 兜底（等价 page.evaluate，仅存量迁移用）
  screenshot(opts?: ScreenshotOptions): Promise<ScreenshotResult>;  // M2 capture
  session: { record(): Handle; stop(): DevSession; replay(s: DevSession): ReplayHandle };
}

interface Locator {          // Playwright Locator 语义子集
  click(opts?): Promise<void>; dblclick?; fill(text): Promise<void>; type(text, opts?);
  press(key): Promise<void>; hover(): Promise<void>;
  text(): Promise<string>; innerHTML(): Promise<string>;
  attr(name): Promise<string | null>; isVisible(): Promise<boolean>; isEnabled(): Promise<boolean>;
  count(): Promise<number>; nth(i): Locator; first(): Locator;
  waitFor(state: 'visible'|'hidden'|'attached', opts?): Promise<void>;
  screenshot(opts?): Promise<ScreenshotResult>;
}
```

- Locator 实现：解析为元素后走内核检查（`inspectByElement` → cid 关联），操作前过 `whenStable` + actionability 检查（可见/可点/无动画——Cypress `actionability.ts` 思路），操作后自动 `waitFor` 默认稳定。**重试语义内建**（查询可重试、动作执行一次）。
- 键盘/鼠标：页内 `dispatchEvent` 合成事件（Cypress 同款）为主；`hover` 用 pointerover 序列；`page.mouse` ×222 迁移期映射到合成序列，涉及拖拽的 spec 优先改写为 `dispatch` 语义事件（更好）。

### 3.3 测试管控界面（Test Console UI，对标 Cypress App/Runner）

开发者的日常入口，对标 Cypress 的 **Launchpad（选择/配置）+ Runner（运行/观察）** 双形态，基于 `@nop-chaos/ui` 组件与 NopDebuggerPanel 既有组件拼装，随 `flux-test-server` 一同提供（`pnpm test:e2e --open` 进入，普通浏览器 tab 打开即可，无 Electron）。

```
┌ Test Console（http://localhost:<port>/__flux_test__）──────────────────────┐
│ ① Launchpad 页                                                             │
│   · Spec 树（tests/e2e/ 目录 + 搜索/标签过滤：交互/visual/白名单）           │
│   · 运行配置：浏览器（已检测）、视口预设、并发 worker 数、retry 策略           │
│   · 环境：dev server 选择（playground dev / preview）、env stub 配置          │
│ ② Runner 页（选中 spec → Run / Watch）                                      │
│   · 左：Command Log 树（= 内核 Log 树，嵌套 action/api/eval/assertion/capture│
│     节点；状态色 pending/passed/failed；点击节点 → 详情抽屉：full props、     │
│     快照、截图、Why 归因链接）                                               │
│   · 中：真实页面预览（被测页 iframe 嵌入或受控 tab 投影）+ 时间旅行 scrub 条   │
│     （复用 M2 预览协议：hover/pin 步骤 → store 状态 + DOM 影子还原）          │
│   · 右：断言详情（ft.expect 结论、尝试次数、失败时 diverge diff）             │
│ ③ 会话/诊断页                                                               │
│   · 历史 run 列表（本地 runner 落库）、失败 spec → DevSession 诊断包          │
│     一键回放（M5 回放器）、截图/视频画廊、视觉基线 diff 对比视图               │
│ ④ CI 模式：--open 不传时无 UI，runner 直接出报告（同一内核，两种宿主）         │
└──────────────────────────────────────────────────────────────────────────────┘
```

设计要点：

- **Runner 页的页面预览**：被测应用在受控 tab 中真实运行，Console 通过网关拉取 Log/快照/截图流展示；时间旅行 scrub 直接复用 DevTools 面板的预览协议（同一内核两套宿主：调试 Dock 面板 / 测试 Console）。
- **Watch 模式**：spec 或被测源码变更 → 自动重跑选中 spec，Command Log 增量刷新（diff 日志总线直接支撑）。
- **失败即诊断**：任何 failed 节点一键"导出 DevSession / 打开时间旅行 / 查看基线 diff"——把 Cypress "失败后开 trace viewer"的体验做成原生的。
- 实现复用清单：Log 树渲染与状态色（NopDebuggerPanel 时间线组件）、预览协议与 scrub（M2）、快照 diff 视图（M2）、视觉 diff 对比（M3 采集 §8）、会话回放器（M5）。**Console 无独立状态源**，一切读内核/网关。
- 路由边界：Console 是开发工具页，`pnpm check` 的 UI 一致性门禁照常适用（用 ui 组件、无裸元素）；不进入生产构建。

### 3.4 与 DevTools 主线的关系

- `flux-test-driver` = nop-debugger 内核的**无 UI 装配 + Locator 兼容层**，不是新内核；M1–M3 交付的 StabilityTracker/waitFor/capture 是它的地基。
- 测试网关（3.1 gateway.ts）与 M6 生产网关共用 M0 协议，实现仅本地子集——**一次协议，两个宿主**（本地测试 / nop-entropy 平台）。

---

## 4. 稳定性语义（替代 Playwright 自动等待）

| Playwright 行为                       | flux-test 等价                                              | 说明                                                |
| ------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------- |
| locator 自动等待可见                  | `Locator.click/fill` 内建 `whenStable` + actionability 重试 | Cypress retries.ts 语义                             |
| `expect(locator).toHaveText` 自动重试 | `ft.waitFor({type:'cid',...})` / `expect.poll` 等价物       | 断言重试 + 尝试次数日志                             |
| `page.waitForLoadState`               | `ft.waitFor({type:'stability'})`                            | 计数器含 fetch/suspense，比 load 事件更准           |
| `page.route` 网络拦截                 | env stub（总体 §3.4）                                       | flux 层拦截；浏览器级用 CDP `Fetch` 域（Node 协同） |
| 失败自动截图/trace                    | 失败 spec 自动 `DevSession` + 关键帧截图                    | 诊断包可直接重放复现                                |

---

## 5. 迁移设计（244 spec → 0 Playwright）

### 5.1 API 映射表（迁移 handbook 的核心）

| Playwright                   | flux-test                                                                        | 迁移方式                                                    |
| ---------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `page.goto` (×377)           | `ft.goto`                                                                        | 机械替换                                                    |
| `page.getByTestId` (×2078)   | `ft.getByTestId`（兼容层）                                                       | 机械替换；逐步改 `ft.byCid`                                 |
| `page.locator` (×1996)       | `ft.locator`（兼容层）                                                           | 选择器子集：CSS、`:has-text`、`:has`、`>>` 深度组合器需翻译 |
| `page.evaluate` (×540)       | 优先白盒 API 替换；无法替换的走 `ft.evaluate`                                    | **迁移后逐步清零**，注册"evaluate 债务"清单                 |
| `page.keyboard/mouse` (×507) | Locator 方法 + 合成序列                                                          | 拖拽类优先改 `dispatch`                                     |
| `page.waitFor` (×333)        | `ft.waitFor`                                                                     | 多数可换 stability 谓词                                     |
| `page.screenshot` (×18)      | `ft.screenshot`（M2 capture）                                                    | visual spec 走 §5.3                                         |
| `page.request` (×6)          | Node 侧 fetch（gateway 暴露）                                                    | 少量，Node 直发                                             |
| `test.describe/step`         | 保留同名结构（runner 解析）                                                      | 报告结构对齐                                                |
| `expect` 断言                | 引入 `@nop-chaos/flux-test-assert`（基于现有 strict helpers 风格）+ 内建重试断言 |                                                             |

#> 落地状态（2026-11-18 勘误附注，E2 T0 试点实测，plan `docs/plans/2026-11-18-e2-test-console-v1-plan.md`）：**T0 完成**——交互试点 `boolean-control-value-contract`（4 用例）与 visual 试点 `ai-chat-ux-visual`（5 用例）已迁 flux 引擎全绿，旧 spec 同 commit 删除。**试点实测兼容层缺口与绕行**（回灌 §3.2/§5.1，E3 处置）：

> 1. 嵌套 `locator.locator()`——试点用平铺后代 CSS 选择器绕行（`[a] [b]` 形态等价）；
> 2. 元素级 `evaluate`——用整页 `ft.evaluate` 兜底（evaluate 债务 2 处登记：getBoundingClientRect 高度、computed opacity）；
> 3. `getByRole`（含 name 过滤）——试点用 `[role=...]` 属性选择器 + nth 绕行；name 语义过滤待 E3 补；
> 4. CSS `:hover` 不可合成——已实现 §5.4 真实输入通道：driver 经 gateway `input.hover/click` 请求 → runner CDP `Input.dispatchMouseEvent`（trust 事件），Locator hover/click 自动 scrollIntoView + 真实坐标；合成事件仅在通道不可用时兜底；
> 5. 键盘组合键（ControlOrMeta 等 Chord）与 `page.mouse` 拖拽序列——试点未触及，E3 迁移 keyboard 密集 spec 时补 CDP `Input.dispatchKeyEvent` 序列；
> 6. `viewport` 由 runner CDP `Emulation.setDeviceMetricsOverride` 承接（E1 已有），Console 页面预览另需投影（E3）。
>    另：`waitForValue`（input value 轮询）以 `ft.evaluate` 读原生 value 兜底；E3 语义重写目标为 `ft.expect.prop/scope` 白盒断言。

#> 兼容层缺口清单（2026-11-26 勘误附注，E5 T4 Phase 1 pilot 实测，plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Phase 1）：

> 1. **driver `ft.expect.scope` 错绑数据面（已修，red-green 在案）**：原实现读 `getSnapshot().scopes`——那是面板 UI 状态快照（enabled/panelOpen/events…），`scopes` 恒为空，live 内核上 `ft.expect.scope` 必失败。已改绑内核 V2 语义面 `waitForScopePath`（ForestSnapshot 收集器）+ `getLatestSnapshotScopes`（actual 读数），`[scopeId]` 头段 + 点路径尾段映射内核 scopeId/path 谓词；旧 getSnapshot 路径保留为无 waitForScopePath 内核的 fallback。driver 单测 95→97 全绿。**缺口残留**：`ft.scope()`（ft.ts 直读面）仍绑面板快照，同型错绑未修。
> 2. **内核语义数据面在 flux-test runner 上下文不活——已解除（2026-11-26 实测 → 2026-11-26 二次勘误解除）**：`window.__NOP_DEBUGGER__` flag enabled、面板已挂载、automation V2 面应答正常，但——ForestSnapshot 收集器恒空（store 写观察者未产生数据，点击写值后 `waitForScopePath` 仍 `ok:false`、`getSnapshotEpochs()` 空）；`inspectByCid(cid)` 对已渲染节点返回 undefined；`why(cid)` 对 schema 渲染节点返回 `verdict:'unknown'/confidence:low/无 parts/evidence`；`evaluateNodeExpression` 返回 "Node scope is unavailable for expression evaluation"；`getComponentTree()` 空；**全 playground 路由（含完整接线 flux-basic）DOM 零 `data-cid`**——编译 cid enrichment 未落到 `props.props.cid`（auto-renderer `data-cid` 恒空）。即 M4 cid/why/scope 数据面在 playground 编译/注册链路上未激活，runner 上下文内可活的 driver 语义面仅剩：inspectByElement 派生的 `cid().rendered/visible`（element→cid 映射存活）、stability/event/errors 门。**Phase 2 批量 Wave 的 scope/prop/why 改写面在此缺口闭合前不可开工**——需先立"内核语义数据面 runner 活性"前置工作项（cid enrichment 落 props + store 写观察者接线 + component registry 注册，三层归因最小复现：playground 任意 schema 页）。**【解除勘误 2026-11-26，kernel plan closure audit approved 0B/0M/3M】**：实测根因改判——非内核缺陷，而是 playground 消费侧装配缺口（85 页仅 5 页 wire 四回调 → componentRegistry 恒 undefined）；data-cid "全站为零"亦不成立（flux-basic 45 个、boolean 路由 15 个，enrichment 经 props.props.cid + FieldFrame 通道本就活）。最小修 = boolean-control-value-contract-demo 接线 + 路由表传 controller + driver `ft.evalNode` 新通道；探针四项全绿（inspectByCid RESOLVED/why RESOLVED/ForestSnapshot 注册面活）；pilot 语义改写单飞绿 ×2；driver 101 全绿。残缺口在册：其余 80 页接线、ft.scope() 同型错绑、form 字段值不产生 scope-store 写（scope-path 通道对 form 值不可用）、getComponentTree 未入 automation 面。
> 3. **页面接线缺口**：`boolean-control-value-contract` 等直接自建 registry/SchemaRenderer 的 demo 页未接 `debuggerController`（标准接线 = `onRuntimeChange→setRuntime` / `onComponentRegistryChange→setComponentRegistry` / `onActionScopeChange→setActionScope`，flux-basic-page 为样板）。Phase 1 已实测：即使补齐该接线（试改后还原），cid 面仍不活（缺口 2 的编译层在先）。
> 4. **visual/几何面无语义等价物（终态缺口）**：实测 19 个 `*visual*` spec 的三模式面均为 scrollWidth/getBoundingClientRect/getComputedStyle/文本探测类（最小 designer-family-visual-fixes 5 处、建议 pilot cal-replica-visual 68 处：5 个 evaluate helper 定义 + ~45 getByTestId expectWeb 文本/样式断言 + locator 链），内核语义通道无 text/style/geometry/count/attr faces 且按本设计不应有（DOM 派生值伪装语义面 = 伪语义）。该类目的终态归属：真实截图视觉断言（§5.3 hash 断言）或登记永久白名单，不清零。
> 5. **runner dev server 绑定**：vite 默认仅绑 `::1`，runner canary 探测 `http://127.0.0.1:4175/__healthcanary__` → `page-load-timeout`；外部 dev server 须 `--host 127.0.0.1` 启动（infra finding 已在册，补操作面细节）。

## 5.2 分阶段迁移

- **T0 试点**（选 2 个 spec：1 个纯交互 + 1 个 visual）：验证 runner/兼容层/截图/CI 报告全链路。产出兼容层缺口清单回灌设计。
- **T1 双引擎期**：`pnpm test:e2e` 同时跑 Playwright（存量）与 flux-test（已迁移），CI 比对两份报告；**禁止删旧 spec 先于新 spec 全绿**（每个 spec 迁移 = 新 spec 全绿 + 旧 spec 删除，同一 commit）。
- **T2 批量迁移**：按 API 使用复杂度分层（只用 goto/testid 的先迁，mouse/route/request 的后迁）；每批 ≤20 spec，保持 full-green 记录节奏。**迁移分两步走，同一 spec 内允许共存**：
  - 第一步（引擎替换）：用兼容层机械替换 `page.*` → `ft.*`，保行为不变；
  - 第二步（语义重写，依赖 M2–M4）：把 DOM 断言改写为 `ft.expect` 语义断言（§1.5 分层规则）。第二步完成才标记该 spec "迁移完成"。
- **T3 收尾**：删除 `@playwright/test` 依赖、`playwright.config.ts`、`tests/e2e/` 内 Playwright 专属 helper；`pnpm check` 新增两项**防回归门禁**：① 禁止 `@playwright` import 出现在 workspace；② **DOM 断言门禁**：`tests/e2e/` 内 `ft.locator/getByTestId/evaluate/innerHTML` 等调用按文件登记白名单（仅 §1.5 例外 + 未完成语义重写的存量登记），只减不增。
- **T4 语义清零**：兼容层代码与 DOM 白名单一并删除——`flux-test-driver` 不再发布 Locator/`ft.evaluate` API；spec 全量基于 `ft.expect` 语义层 + §1.5 例外白名单。此后语义重写随功能开发持续进行（byCid/expect 为唯一写法）。

### 5.3 visual spec 专项（18 个 screenshot 调用 + 基线政策）

- `page.screenshot({path})` → `ft.screenshot`（S2 通道）+ `capture.compare`（M3 视觉基线）；基线走网关本地模式（`tests/e2e/__snapshots__` 政策不变，产物仍 gitignore）。
- CDP 保真通道（`Page.captureScreenshot`）作为全页/跨域场景的后端（launcher 已有 CDP 连接，零额外依赖）。
- 逐像素差异风险：Playwright 与自研截图像素级结果不同 → **迁移时重新生成基线**，并在 CI 双引擎期比对"判定结论"而非像素。

### 5.4 覆盖缺口与对策（诚实清单）

真实浏览器模式下语义断言之外的边界（均经 launcher 的 CDP 杂项通道承接，不引入 Playwright）：

| 场景                                  | 处理                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| 真实 OS 级输入（trust 事件）          | CDP `Input.dispatchMouseEvent/KeyEvent`（个别用例，launcher 直发）；页内合成事件为主 |
| 截图保真/全页                         | CDP `Page.captureScreenshot`；页内 S2 foreignObject 通道为默认（采集专章 §2）        |
| 跨 tab / 弹出窗口                     | CDP `Target.createTarget` 多 tab 编排（Node 侧 API：`ft.tabs`）                      |
| 浏览器级网络断言（`page.request` ×6） | Node 侧 fetch 直发（本就无需特殊控制）                                               |
| 下载文件、clipboard 权限              | CDP `Browser.setDownloadBehavior` / 权限域                                           |
| a11y-axe-baseline                     | axe 在页内执行（本就如此），经页内内核收集结果                                       |

所有 CDP 杂项均为**启动端可选项**：不用它们，页内内核照常完成全部定位/交互/等待/断言。

---

## 6. 测试策略

- **Must automate**：runner 编排（超时/重试/worker 隔离/tab 清洁）、Locator 兼容层语义（对照表逐项）、actionability 检查、失败 DevSession 产出、双引擎报告对齐、`pnpm check` 防回归门禁。
- **Should have**：`byCid` 断言用例集、重试断言的尝试次数日志、visual 判定一致性。
- 迁移全程遵守仓库 full-green 记录政策（每批迁移完整绿 → dev log + commit 注明）。

## 7. 风险登记

| 风险                                                       | 等级   | 缓解                                                                                       |
| ---------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| 兼容层语义偏差导致"假绿"（测试松了）                       | **高** | 双引擎期结论比对（不是像素比对）；迁移 checklist 要求断言强度不降级；strict helpers 复用   |
| 244 spec 迁移工作量失控                                    | 中     | 分层批量 + 机械替换占比高（testid/locator/goto ≈ 70% 调用量）；每批限 20                   |
| 自研裸 CDP launcher 边角缺陷（僵尸 tab/崩溃恢复/版本差异） | 中     | launcher 单测先行（mock CDP）；双引擎期 Playwright 作为 oracle 对照；CI 锁定 chromium 版本 |
| Firefox/WebKit 支持缺失                                    | 中     | 明示降级：CI 仍留 Chromium 单浏览器（与现状等价则无损）；跨浏览器列为远期                  |
| 自研 runner 边角缺陷（超时/隔离/报告）                     | 中     | runner 单测先行                                                                            |
| 失去社区生态（trace viewer、parallel fixtures）            | 低     | DevSession 诊断包 > trace viewer（可重放）；worker 池自实现                                |

## 8. 里程碑（并入主 Roadmap 为 E 轨道）

| 阶段 | 内容                                                                                                                                                 | 依赖                            |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| E1   | flux-test-server 骨架（裸 CDP launcher / 本地网关 / runner / reporter）+ 页内驱动装配 + `ft.expect` 语义断言骨架 + 兼容层 Locator 子集（迁移脚手架） | M0、M1                          |
| E2   | **Test Console v1**（§3.3：Launchpad spec 选择 + Runner Command Log 树/预览/scrub）+ T0 试点 2 spec（1 交互 + 1 visual）+ 缺口清单回灌               | E1、M2（capture/预览）          |
| E3   | 双引擎 CI（Playwright 为 oracle 对照）+ 批量迁移（分 4–6 批，每批"引擎替换→语义重写"两步）；Console 增强（Watch 模式、断言详情抽屉）                 | E2、M3–M4（waitFor/visual/Why） |
| E4   | T3 收尾：删 Playwright 依赖 + DOM 断言门禁 + 迁移 handbook 定稿；**Console v2**（会话/诊断页：历史 run、DevSession 回放、视觉 diff 画廊）            | E3 全绿、M5                     |
| E5   | T4 语义清零：删兼容层与 DOM 白名单；语义重写随开发持续                                                                                               | E4 + M4 全量落地                |

> 与主 Roadmap 的关系：E1–E2 依赖 DevTools 主线 M1–M2 交付物；E3 可与 M4/M5 并行；E5 在 M7 后。

> E5 落地状态（2026-11-28 终态勘误，plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Phase 1–4）：**收敛（终态裁定 B）**——Phase 1 `ft.expect.why`/`ft.evalNode` 通道 + kernel plan 数据面解锁；Phase 2 批量语义改写 Wave 1–13 收官（249/249 spec 全量 Wave 注释档覆盖，`cid().visible()` 语义门 repo 实测 185 处，Waves 10–13 明细见上表勘误注记与其 plan 注记）；Phase 3 经用户裁决 B 终态裁定——原"删兼容层/grep 零命中/TODO 361→0"经逐 site 实测证据裁定不可达（真实输入句柄/条件挂载 dialog/scenario-lab-designer shell/evaluate 探针面无内核语义等价物），落地面 = 门禁五类目基线永久生效 + handbook §4 七类永久白名单终态 + ft.expect 为内核语义断言唯一入口；内核语义锚扩展登记 deferred kernel plan。本表 E5 行原文"删兼容层与 DOM 白名单"按此勘误。措辞受 B1 收官红线约束：不声称"全面超越 Cypress"（B1 实测前）。

## 5.5 E3 批次 1 双引擎对照台账（2026-11-19，plan `docs/plans/2026-11-18-e3-batch-migration-wave1-plan.md`）

判定结论对照（非像素比对）：每 spec 新旧引擎均跑通、结论一致（全绿）后方同 commit 删除旧 spec；迁移时 20 个旧 spec 共 55 用例在 Playwright 上复跑绿（oracle），flux 引擎同批全绿。

| spec                        | 旧用例 | 新覆盖 | 升级点（判别性）                                                 | evaluate 债务              |
| --------------------------- | ------ | ------ | ---------------------------------------------------------------- | -------------------------- |
| table-density               | 1      | 1/1    | boundingBox ±2px 显式断言 + kernel 白盒错误检查替代 console 捕获 | 0                          |
| kanban-card-template        | 1      | 1/1    | getByText→toContainText 重试轮询                                 | 0                          |
| calendar-grid-shape         | 1      | 1/1    | toHaveCount 重试 + kernel 白盒                                   | 0                          |
| ai-tools                    | 1      | 1/1    | kernel 白盒错误检查                                              | 0                          |
| ai-citations                | 2      | 2/2    | kernel 白盒逐用例                                                | 0                          |
| ai-hitl                     | 2      | 2/2    | attr 显式等价检查 + 路由反弹隔离                                 | 0                          |
| ai-p4-widgets               | 3      | 3/3    | expectWeb 重试 + SVG 附着断言                                    | 0                          |
| scada-editor-panel-collapse | 2      | 2/2    | 显式 1280×800 viewport（runner 默认 756px 低于 md 断点）         | 0                          |
| form-atoms-input-color      | 3      | 3/3    | computed style 重试探针                                          | 1（toHaveCSS 缺口）        |
| form-atoms-rating           | 3      | 3/3    | 真实 CDP 鼠标偏移点半星                                          | 0                          |
| ai-attachments              | 2      | 2/2    | DataTransfer 真实选档                                            | 1（setInputFiles 缺口）    |
| ai-branches-linkage         | 3      | 3/3    | 稳定门控路由反弹隔离                                             | 0                          |
| w1b-feedback-family         | 5      | 5/5    | expectWeb 重试 + kernel 白盒                                     | 0                          |
| input-city                  | 3      | 3/3    | 视口 set/restore + 隔离反弹                                      | 0                          |
| org-select-department       | 2      | 2/2    | toContainText 等价替代 regex toHaveText                          | 0                          |
| nop-report-profile          | 3      | 3/3    | per-assertion timeoutMs + 显式视口                               | 0                          |
| calendar-demo               | 6      | 6/6    | toHaveText/not.toHaveText 重试导航断言                           | 0                          |
| three-industrial-demo       | 2      | 2/2    | expect.poll→重试谓词 helper                                      | 0                          |
| gantt-states                | 8      | 8/8    | SVG 可见性 helper（附着+非空 bbox）                              | 1（locator.evaluate 缺口） |
| w3d-upload-family           | 2      | 2/2    | expectWeb 重试 + 错误检查                                        | 1（setInputFiles 缺口）    |

批次 1 实测新增兼容层缺口（回灌 §5.1，E3 Wave 2 处置）：

1. SVG 可见性——driver `isElementVisible` 曾按 HTMLElement 判定，SVG rect 永不可见；本批已在 driver 侧修复（Element 判定 + checkVisibility）。
2. `nth(i).locator(sub)` 退化为后代选择器 `sel sub`、丢失索引——现以唯一属性选择器绕行；Wave 2 需要时实现 scoped-nth。
3. `toHaveText` 不接受 RegExp；`locator.getByText` / `locator.getByRole`（scoped）不存在——以页级 getByRole/toContainText 绕行。
4. `setInputFiles` / `locator.evaluate` / `allTextContents` 无对应——evaluate 债务 4 处登记（上表），语义重写期清偿。
5. `ft.reload()` 中途重载会摧毁 CDP 求值上下文（runner 每 spec 单次 evaluate 无上下文重试）——以稳定门控的 hash 路由反弹替代；runner 侧上下文重试列为 Wave 2 候选。
6. runner 默认视口 756×469 低于 Playwright 桌面断点——依赖桌面布局的 spec 须显式 `ft.setViewportSize`（或将 runner 默认视口提到 1280×800，Wave 2 裁定）。

### §5.5 续表：批次 2（2026-11-19，plan `docs/plans/2026-11-19-e3-batch-migration-wave2-plan.md`）

20 个旧 spec 共 101 用例 Playwright oracle 复跑绿后同 commit 删除（225→205）；flux 引擎全批绿。

| spec                      | 旧用例 | 新覆盖 | 升级点                                             | evaluate 债务 |
| ------------------------- | ------ | ------ | -------------------------------------------------- | ------------- |
| table-column-width-layout | 2      | 2/2    | resetRoute 隔离 + 显式 heading 门                  | 2             |
| ai-conversations          | 5      | 5/5    | kernel 白盒逐用例                                  | 0             |
| map-demo                  | 2      | 2/2    | OL 锚点暴露轮询 + kernel 白盒                      | 1             |
| m2-touch                  | 9      | 9/9    | 视口切换 matchMedia 门控（desktop 负断言重试轮询） | 0             |
| org-select-user           | 4      | 4/4    | 双变体全文本显式检查（强于单 regex）               | 0             |
| scada-size-consistency    | 2      | 2/2    | expect.poll→显式重试环 + 引擎白盒                  | 1             |
| w3d-markdown-editor       | 5      | 5/5    | computed style 精确串比较 + resetRoute             | 0             |
| gantt-editor-fields       | 9      | 9/9    | 逐用例 kernel 白盒                                 | 0             |
| tree-display-ux           | 6      | 6/6    | getByText.count→树级 toContainText 等价            | 0             |
| ai-persistence            | 2      | 2/2    | 存储引导 mount 重放 reload 路径                    | 1             |
| w2a-data-composition      | 6      | 6/6    | store 向导状态按序消费 + 稳定门                    | 0             |
| word-editor-template-expr | 7      | 7/7    | kernel 白盒 + 弹层卸载探针                         | 3             |
| m3-layout                 | 7      | 7/7    | waitForFunction→带末值报错显式轮询                 | 1             |
| w4a-multimedia-family     | 9      | 9/9    | 公共指示器复位替代重挂载                           | 2             |
| gantt-splitter-scroll     | 4      | 4/4    | expect.poll→带末值报错轮询 + 分步拖拽              | 3             |
| w3c-value-mapping         | 10+    | 11 块  | 一次性 evaluate→重试轮询类检查                     | 0             |
| ai-widgets-showcase       | 5      | 5/5    | 遮挡规避（fill+Enter 替代被覆盖点击）              | 1             |
| cron-editor               | 5      | 5/5    | roving tabindex 键盘走查保留                       | 2             |
| w4c-composite-form-family | 7      | 8 块   | kernel 白盒逐用例                                  | 0             |
| scada-pressure-demo       | 3      | 3/3    | assertScadaCanvasRendered 同强度重实现             | 1             |

批次 2 新增缺口回灌（Wave 3 处置候选）：Locator.focus()/toBeFocused 缺失（cron-editor 键盘走查兜底 evaluate）；真实点击遮挡检测（playground 固定 overlay 覆盖目标中心——driver 可加 elementFromPoint 命中断言）；CDP 逐字符 keyDown text+char 双插入（keyboard.type 对 React 受控输入不可用——fill 兜底）；`getByRole` string name 全匹配语义与 Playwright 的默认子串不匹配不一致（文档化即可）。

### §5.5 续表：批次 3（2026-11-19，plan `docs/plans/2026-11-19-e3-batch-migration-wave3-plan.md`）

20 个旧 spec 共 45 用例（+1 存量 skip 保留）Playwright oracle 复跑绿后同 commit 删除（205→185）；flux 引擎全批 65 全绿。附带两个 live defect 修复（详见 docs/bugs/15/16）与一个 runner 契约修复：

| spec                             | 旧用例 | 新覆盖           | 升级点                                                                  | evaluate 债务 |
| -------------------------------- | ------ | ---------------- | ----------------------------------------------------------------------- | ------------- |
| kanban-keyboard-reorder          | 1      | 1/1              | activeElement 轮询焦点证明（Space=' ' 键名约束记录）                    | 1             |
| three-canvas-ux                  | 2      | 2/2              | DPR 整数时 buffer 宽度改为精确倍数断言                                  | 1             |
| ai-component-handle              | 2      | 2/2              | 空 evaluate(true) 换真实挂载/气泡计数探针                               | 1             |
| leafer-examples                  | 2      | 2/2              | canvas buffer 像素尺寸 >0 追加断言                                      | 1             |
| graph-level-tint                 | 1      | 1/1              | 逐 level 表面色与卡片底色差异断言                                       | 1             |
| flux-basic-row-inspect           | 1      | 1/1              | 逐行 kernel 白盒（附带修复 flux-basic 页面装饰环境竞态 + docs/bugs/15） | 1             |
| calendar-perf                    | 2      | 2/2              | 到达门稳定等待 + 同阈值内联 fps                                         | 1             |
| scada-pointer-events-regression  | 3      | 3/3              | 引擎句柄存在断言追加                                                    | 2             |
| flow-designer-edge-creation      | 1+skip | 1/1（skip 保留） | 提交后追加 kernel 白盒                                                  | 2             |
| crud-views-export-tab-visibility | 1      | 1/1              | 400ms 判别窗口语义保留                                                  | 1             |
| diff-perf                        | 1      | 1/1              | hash 守卫防陈旧 0ms 读数                                                | 1             |
| condition-builder-formula        | 4      | 4/4              | 逐用例错误标记                                                          | 2             |
| debugger-ai                      | 1      | 1/1              | 资源时序双半判别保留                                                    | 1             |
| composite-editor-handles         | 5      | 5 断言           | 稳定门后再断言                                                          | 0             |
| w3d-period-family                | 4      | 4/4              | 逐用例 kernel 白盒（原 spec 无错误面）                                  | 1             |
| gantt-perf                       | 3      | 3/3              | measure-perf helper 内联等价                                            | 2             |
| mobile-number-keyboard           | 5      | 5/5              | 正则文本断言升级精确等值                                                | 0             |
| form-atoms-slider                | 3      | 3/3              | aria-valuenow 追加断言                                                  | 1             |
| verification-code                | 3      | 3/3              | 两次 Backspace 复查                                                     | 2             |
| w1a-content-family               | 7      | 7/7              | sanitize 三合一单趟断言                                                 | 1             |

批次 3 附带契约修复（driver/server）：

1. **runner 存储隔离**（docs/bugs/16）：单浏览器 profile 下 localStorage 跨 spec 泄漏（debugger-ai 打开的浮动面板持久化遮挡后续 spec 点击）——`Page.addScriptToEvaluateOnNewDocument` 每文档清空 storage，Playwright fresh-context 等价；mock 增加 methodLog 测试挂勾。
2. **nth() 谓词贯穿**（docs/bugs/15 附带）：getByRole name 过滤后的 `nth(i)/last()` 曾在未过滤全页选择器上取索引（点错按钮）——createIndexedLocator 复用 predicate；判别性单测恰红→绿。
3. **per-spec 超时约定**：`*-perf.flux-spec.ts` dir 模式自动 200s（对齐 Playwright describe 级超时），specTimeouts 覆盖机制 + 单测。

### §5.5 续表：批次 4（2026-11-19，plan `docs/plans/2026-11-19-e3-batch-migration-wave4-plan.md`）

20 个旧 spec 共 66 用例（57 绿 + 2 存量 skip + 7 pre-existing 红）Playwright oracle 复跑后同 commit 删除（185→165）；flux 引擎全批 85 全绿。7 红为 ai-widgets-button-actions 全部用例——strict-validation `unvalidated-component-target` 诊断击穿 console-error allowance，pre-existing（P1-MA9.2-001 已裁决的 ai-chat invoke-model contract 缺口），初记误为"复跑绿"已更正。

| spec                       | 旧用例 | 新覆盖              | 升级点                                                      | evaluate 债务 |
| -------------------------- | ------ | ------------------- | ----------------------------------------------------------- | ------------- |
| url-filter-sync            | 2      | 2/2                 | expect.poll→带末值重试环（hash 写回）                       | 2             |
| table-column-drag          | 1      | 1/1                 | dragTo→DataTransfer DragEvent 合成 + 顺序 oracle 重试       | 1             |
| large-dataset-windowing    | 2skip  | 2 skip 保留 + smoke | 旧用例本就 skip（页面未建），形态文档化保留                 | 0             |
| report-designer-ux-r9      | 3      | 3/3                 | waitForTimeout→stability 门控 + toHaveClass→带末值重试      | 2             |
| input-password-strength    | 1      | 1/1                 | kernel 白盒 + 场景标记可见性门                              | 1             |
| word-editor-persistence    | 1      | 1/1                 | reload→卸载重挂载 + localStorage 再水化（强于同包重载）     | 3             |
| convergence-n1-n2          | 2      | 2/2                 | fresh-load 循环→门控反弹                                    | 2             |
| form-input-enhancements    | 3      | 3/3                 | dispatchEvent→真实 CDP 长按                                 | 3             |
| table-virtual-body         | 2      | 2/2                 | waitForTimeout→滚动位置条件轮询                             | 2             |
| table-popover              | 3      | 3/3                 | 逐用例 kernel 白盒                                          | 1             |
| home-entry-navigation      | 6      | 6/6                 | 逐入口 kernel 白盒 ×6                                       | 1             |
| w1c-list                   | 4      | 4/4                 | ComponentLab helper 内联 + 逐用例反弹                       | 0             |
| word-editor-dataset        | 5      | 5/5                 | 持久化经完整重挂载再水化验证                                | 4             |
| w1c-list-pagination        | 2      | 2/2                 | IO 测试缝线移植 + 终态 no-op 复核                           | 2             |
| ai-virtual-scroll          | 2      | 2/2                 | waitForTimeout→几何可达性条件轮询                           | 0             |
| three-gallery              | 5      | 5/5                 | waitForTimeout→条件轮询（镜像帧）                           | 2             |
| designer-summary-renderers | 3      | 3/3                 | networkidle→标记计数到达门                                  | 0             |
| pivot-table-demo           | 4      | 4/4                 | hasText div→语义 slot 锚（更强）                            | 1             |
| ai-widgets-button-actions  | 7      | 7/7                 | waitForTimeout→去重条件轮询；console 守卫降级裁决见勘误附注 | 2             |
| ai-rich-text-sender        | 8      | 8/8                 | dark-flip finally 复位（防用例间泄漏）                      | 3             |

批次 4 附带契约修复（driver）：

1. **索引 locator 全方法委托**（Wave 2 缺口销账）：nth()/last() 重构为 index-predicate 普通定位器——isEnabled/inputValue/fill 等全部方法解析到索引元素（此前退化为第一个元素）；判别单测恰红→绿（2 个）。
2. **嵌套组合谓词泄漏修复**：nth 父定位器的谓词曾流入 `locator(sub)` 子定位器，子元素永不满足父匹配表 → click 永超时（debugger-ai adopt 按钮实修发现）；组合时清空父谓词 + 判别单测。
3. 超时约定扩充：pivot-table-demo 240s、ai-widgets-button-actions 120s（继承 Playwright describe 级超时）。

> **勘误附注（2026-11-19，closure audit B1 处置）**：oracle 复跑真实结果为 **57 passed + 2 skipped + 7 FAILED**——7 个失败全部是 `ai-widgets-button-actions.spec.ts`（该页 schema 的 `component:setSenderDraft` 触发 dev strict-validation `unvalidated-component-target` 诊断，fixtures console-error allowance 0 被击穿）。该红为 **pre-existing**（ai-chat capability contracts 因 invoke 模型未声明——`ai-renderer-definitions.ts` P1-MA9.2-001 已裁决的 follow-up），与本批 diff 无关，HEAD 与各历史点同样红。初记"57+2skip 复跑绿"系执行者误读 oracle 输出（截断未查失败行），在此更正。强度裁决：flux 替代 spec 的 `expectNoPageErrors` 走内核白盒通道而非 console 通道——ai-widgets 页的 console schema 诊断守卫在该 spec 维度确有降级，随 P1-MA9.2-001 follow-up（ai-chat invoke-model contract pattern 落地后 strict 诊断消除）一并收口；successor 登记于 Wave 5 plan。

### §5.5 续表：批次 5（2026-11-19，plan `docs/plans/2026-11-19-e3-batch-migration-wave5-plan.md`）

20 个旧 spec 共 99 用例（98 绿 + 1 存量 skip：form-enter-ime-keyboard 的 keyCode-229 IME `test.fixme`，从未执行过，driver key 通道无 windowsVirtualKeyCode 覆盖，文档化不迁移）Playwright oracle 复跑 **全部绿** 后同 commit 删除（165→145）；flux 引擎全批 105/105 ×2 连续全绿。Wave 4 移交项处置：map-dark-redraw / theme-switcher 本批随迁完成（getByLabel→`[aria-label]` / label 关联属性选择器）；ai-widgets console 守卫继续挂起（P1-MA9.2-001 ai-chat invoke-model 契约 live 核验仍 open，successor = AD-1）。

| spec                               | 旧用例  | 新覆盖 | 升级点                                                                      | evaluate 债务 |
| ---------------------------------- | ------- | ------ | --------------------------------------------------------------------------- | ------------- |
| w2b-date-family                    | 6       | 6/6    | toContainText→精确 toHaveText + 逐用例 kernel 白盒                          | 2             |
| w3a-w3b-layout-action-family       | 5       | 5/5    | gridTemplateColumns 精确串比较（旧仅子串）                                  | 3             |
| w4b-process-display-family         | 9       | 9/9    | timeline 标题精确数组 deep-equal                                            | 3             |
| event-prevention                   | 4       | 4/4    | waitForTimeout→stability 门控；逐 case URL/aria 精确断言                    | 1             |
| resizable-layout                   | 1       | 1/1    | blind sleep→stability 门控 + 宽度携带末值的 settle 轮询                     | 0             |
| m5-mobile-showcase                 | 21      | 21/21  | tab 走查 sleep→stability 门控；pull-refresh 状态精确等值重试探针            | 1             |
| taskflow-tree-ux-r12               | 3       | 3/3    | sleep→stability 门控 + 注册签名豁免的严格噪声白盒（旧 spec 无错误断言）     | 2             |
| layout-family-enhancements         | 9       | 9/9    | className 子串→classList token 精确匹配                                     | 2             |
| landing-bisheng-replica            | 2       | 2/2    | 6 处 sleep→门控/条件轮询（panel 高度轮询）                                  | 1             |
| form-ai-mobile-interaction-state   | 7       | 7/7    | waitForTimeout(2500)→路由标记门 + stability                                 | 1             |
| form-enter-ime-keyboard            | 1+1skip | 1/1    | waitUntil:commit→反弹 + stability 门 + 精确值断言（IME fixme 不迁移，见上） | 0             |
| interaction-state-flow-designer-v5 | 2       | 2/2    | transform/selection 精确等值；旧 stale toHaveCount(6) 按 10 节点现状勘误    | 2             |
| interaction-state-probe-template   | 5       | 5/5    | toMatch 正则→startsWith/endsWith 精确断言                                   | 1             |
| renderer-lab-c-interaction-state   | 3       | 3/3    | sleep→stability 门控 + press-point 命中交叉校验                             | 0             |
| mobile-gesture-lab                 | 4       | 4/4    | 触摸手势→真实 TouchEvent 序列（16ms 步进坐标）                              | 2             |
| mobile-image-signature             | 4       | 4/4    | toDataURL 探针→显式重试环 + 位图塌缩重试                                    | 1             |
| scheduling-ux-r8                   | 4       | 4/4    | waitForTimeout(3500)→谓词重试轮询                                           | 0             |
| input-signature                    | 3       | 3/3    | 值语义精确等值（data:image/png 前缀 / 空 Value）                            | 1             |
| theme-switcher                     | 4       | 4/4    | computed token 精确串比较；reload case→持久化载荷+活属性一致断言            | 2             |
| map-dark-redraw                    | 1       | 1/1    | canvas 存活 expect.poll→绘制像素谓词重试环                                  | 1             |

批次 5 附带契约修复（driver）：

1. **keyPress 单 keyDown 携带 text**（`launcher.ts`）：可打印键不再派发独立 `char` 事件——keyDown 携带 text 时 Chrome 仅在页面未 preventDefault 时生成插入（Playwright 语义）；旧实现独立 char 派发无条件插入文本，击穿 keydown preventDefault（event-prevention 迁移发现的真缺口）。判别单测入 launcher.test.ts（46 server 单测绿），event-prevention flux spec 为判别性 e2e（旧实现下必红）。
2. **受影响存量 spec 对账**：word-editor-persistence 的 batch-4 双插补偿（每字符 Backspace）随单插语义失效恰红——已改为单插直书并复跑绿；cron-editor / verification-code / ai-rich-text-sender 三处补偿语义仍成立（Backspace 删除/退格语义不变），仅勘误其 stale 注释。
3. **CDP 拖拽按钮态**（`launcher.ts` mouseMove 按压态 buttons=1 跟踪）——批次 5 迁移实修（react-resizable-panels / react-flow 拖拽需 buttons 位）；验证为既有拖拽 spec（input-signature / gantt-splitter-scroll）+ demo-smoke 回归绿（无独立判别单测，登记为后续缺口）。
4. evaluate 债务计数口径（Minor-1 处置）：以 `grep -c "TODO(migrate-debt)" tests/e2e/flux/*.flux-spec.ts` 注释出现次数为准，批次 5 收口时全量 **90 处**（本批新增 28 处）；此前台账行内数字按当批手工登记，口径自此统一。

### §5.5 续表：批次 6（2026-11-20，plan `docs/plans/2026-11-19-e3-batch-migration-wave6-plan.md`）

20 个旧 spec（声明口径 149 用例，其中 2 处 `test.fail(true)` 反转棘轮为用例内修饰而非独立用例、无 skip/fixme；playground-entry-pages 含 90 路由数据驱动循环）Playwright oracle 复跑真实结果为 **229 passed + 9 FAILED（exit 1）** 后同 commit 删除（145→125）；flux 引擎全批 125/125 ×2 连续全绿（exit 0）。9 红逐条归因：**8 个 pre-existing**（stash 工作树改动后于 HEAD 独立复跑同 5 spec：8 红全部在 HEAD 复现，exit 1——data-viz Save persists（serialized layout 断言）、kanban-demo 拖拽（真实断言红：列计数 3 vs 期望 2）+ Ctrl+Z undo（`test.fail` 反转棘轮）、playground-entry ai-component-handle / ai-widgets console 守卫、crm-customer-360 交互③/④/focus③（陈旧 4 条 fixture 断言）；多数已在 11-12 PH-9 台账在册）、**1 个为 working-tree 修复的预期后果**（replication-crm-opportunity-kanban:436 focus③ `test.fail` 反转用例——本批 kanban `boardLive` 修复落盘后注册的 async 看板键盘缺口已解除，反转断言报 "Expected to fail, but passed"）；两个 `test.fail` 反转用例在新 spec 中按修复后行为改写为正向断言。plan review Minor-1 处置：replication-crm-customer-360 的 `page.clock.install` + `timezoneId` 月边界用例无驱动等价物，按 Failure Path 不迁移 + 债务登记（新覆盖 9/10）；Minor-2 处置：kanban-demo 同路由 goto no-op 实证后改 `/#/` 反弹复位。附带产品修复：kanban `boardLive`（source-fed 看板 skeleton/empty 分支期间 board-scoped effects 不挂载，真板挂载后重绑——键盘拖拽/undo 监听 async 数据下缺失的 live 缺口修复）；附带 runner 修复：launcher 临时 profile 关闭即清理（tmpdir 905 个泄漏 profile ≈115GB 对账后加 rmSync）；cli 注册批次 6 长预算 spec 超时（playground-entry-pages 300s / mes-work-reporting 120s / crm-customer-360 120s）。

| spec                               | 旧用例                | 新覆盖 | 升级点                                                                                        | evaluate 债务 |
| ---------------------------------- | --------------------- | ------ | --------------------------------------------------------------------------------------------- | ------------- |
| replication-ai-approval-trail      | 9                     | 9/9    | assertTrackedPageErrors→kernel 白盒 expectNoPageErrors；.focus()→activeElement 白盒探针       | 5             |
| replication-ai-knowledge-chat      | 9                     | 9/9    | waitForTimeout 双采样→显式重试环证明流式单调增长 + kernel 白盒                                | 3             |
| replication-ai-ticket-console      | 12                    | 12/12  | 12 步真实指针拖拽→board 键盘拖拽契约（Space/ArrowRight/Escape 键序）+ kernel 白盒             | 6             |
| replication-crm-customer-360       | 10                    | 9/10   | 交互③/④/focus③ 陈旧 4 条 fixture 断言勘误为 8 条精确等值；timezone clock 用例不迁移（见上）   | 2             |
| replication-crm-opportunity-kanban | 10                    | 10/10  | 指针拖拽→五跳键盘链拖拽；focus③ test.fail 反转改正向断言；console 宽容取消→kernel 零错误白盒  | 3             |
| replication-doc-hitl-inbox         | 9                     | 9/9    | assertTrackedPageErrors→逐用例 kernel 白盒 expectNoPageErrors                                 | 6             |
| replication-doc-ocr-workbench      | 9                     | 9/9    | 两处 allowConsoleErrors(1) 宽容探明 kernel-clean 后取消→零错误白盒                            | 3             |
| replication-iot-geofence-videowall | 7                     | 7/7    | 旧 spec 无错误断言→逐用例 kernel 白盒 expectNoPageErrors                                      | 5             |
| replication-iot-ota-rollout        | 7                     | 7/7    | STRENGTH UPGRADE：console/pageerror tracker→kernel 跟踪错误通道白盒                           | 3             |
| replication-iot-telemetry-device   | 7                     | 7/7    | 设备切换回设 DEV-1001 三 tile 相位值往返断言（STRENGTH UPGRADE）+ kernel 白盒                 | 3             |
| replication-mes-shopfloor-board    | 9                     | 9/9    | kernel 白盒 + 相位-1 KPI 精确首帧用例前置、计数器用例间复位                                   | 2             |
| replication-mes-work-reporting     | 12                    | 12/12  | kernel 白盒 + 可变 mock 会话每用例独立卡重排（杜绝跨用例污染）                                | 1             |
| replication-wms-wave-picking       | 9                     | 9/9    | kernel 白盒 + 释放（变异）用例置末保 pristine 板面断言                                        | 2             |
| calendar-interaction-state         | 2                     | 2/2    | waitForTimeout(800/600/900)→stability 门控 + kernel 白盒                                      | 1             |
| data-viz-interaction-state         | 5                     | 5/5    | waitForTimeout（5 处，含 2000ms）→stability 门控 / kernel 白盒                                | 4             |
| mobile-bottom-panels               | 6                     | 6/6    | expect.poll(transform)→有界重试环 + 终局硬断言；CDP 可信触摸→同坐标合成 TouchEvent            | 3             |
| mobile-list-navigation             | 4                     | 4/4    | 每 case `/#/` 弹跳 + stability 门控路由重挂载（替代 fresh-page 隔离）                         | 3             |
| mobile-wheel-pickers               | 4                     | 4/4    | 同 stability 门控路由重挂载 + 触摸桥缺失的合成 TouchEvent 等价替换                            | 2             |
| playground-entry-pages             | 2 声明（90 路由循环） | 91/91  | 旧 allowConsoleErrors(9999)×8 路由宽容→全路由 kernel 跟踪错误通道；路由重挂载 stability 门控  | 2             |
| kanban-demo                        | 7                     | 7/7    | waitForTimeout×6→stability 门控；Ctrl+Z undo test.fail 反转探明修复后改正向断言 + kernel 白盒 | 3             |

批次 6 附带修复记账：

1. **kanban `boardLive` effects 重绑**（`flux-renderers-scheduling/src/kanban/`）：source-fed 看板先渲染 skeleton/empty 分支（无 boardRef div），board-scoped effects（键盘拖拽/undo 全局与元素监听）以 `boardLive = !loading && columns.length>0` 入依赖数组在真板挂载时重绑——修复 async 数据看板键盘层永不挂载的 live 缺口（旧 spec 两处 `test.fail` 棘轮所登记的缺口本体）；验证为批次 6 两个 kanban flux spec 正向断言绿。
2. **launcher 临时 profile 清理**（`flux-test-server/src/launcher.ts`）：每 launch 的 mkdtemp profile 在 handle 关闭/启动失败时 rmSync——2026-11-19 对账 tmpdir 905 个泄漏 profile ≈115GB 后补齐。
3. cli 长预算超时注册：playground-entry-pages 300s、replication-mes-work-reporting / replication-crm-customer-360 各 120s（继承 Playwright describe 级超时）。
4. evaluate 债务计数（统一口径）：批次 6 收口时全量 **152 处**（本批新增 62 处）。

### §5.5 续表：批次 7（2026-11-20，plan `docs/plans/2026-11-20-e3-batch-migration-wave7-plan.md`）

20 个旧 spec（声明口径 152 用例，无 skip/fixme/test.fail）Playwright oracle 复跑真实结果为 **124 passed + 28 FAILED（exit 1）** 后同 commit 删除（125→105）；flux 引擎全批 145/145 ×3 连续全绿（exit 0）+ 批次 7 的 20 spec 逐 spec 单独复验全绿。28 红逐条对账 `docs/testing/e2e-baseline-ledger.md` 全部为在册 pre-existing、与本批 diff 无关（本批仅新增 flux spec 与 runner 超时注册，不触及 Playwright 面）：**26 项 F1 console 守卫族**（ai-bubble-visual 1 + ai-widgets-demo 17 + ai-widgets-fixture 8——`component:setSenderDraft` 缺 target-binding metadata 触发 dev strict-validation 诊断击穿零 console.error 门，根因本体挂 P1-MA9.2-001 follow-up）+ **2 项 F7 45s 超时族**（ai-bubble-content edit toggle 两用例）。附带台账更正三处先行转绿（本批 oracle 实证红签名不再复现）：component-handles（F1，6/6 绿）、crud-demo（F6，6/6 绿）、ai-bubble-content corner/avatar 两用例（F9 增补，预热后通过）。flux 侧亮点：ai-chat-states 的 fail-once connector 模块级状态使旧 spec 的 3 个独立失败注入用例融合为单真实失败上的三契约同源断言（Continuation 语义，先例 ai-persistence）；m4-data 桌面组改 live-resize 语义（比 fresh-page 更贴近用户路径）；word-editor 以 `/#/` 弹跳 + unmount poll 替代 reload 隔离。runner 附带注册批次 7 长预算超时：ai-widgets-demo 180s / ai-widgets-fixture 240s / table-interaction-maturity 120s / word-editor 180s。

| spec                       | 旧用例 | 新覆盖 | 升级点                                                                                                   | evaluate 债务 |
| -------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------- | ------------- |
| ai-bubble-content          | 14     | 14/14  | 45s 超时击穿的 edit-toggle 点击→stability 门控 + 逐字符 press 真实 CDP 桥；逐用例 kernel 白盒            | 6             |
| ai-bubble-visual           | 1      | 1/1    | computed-style/geometry 程序化断言保留 + kernel 白盒（console 守卫族红不再以 Playwright 门复现）         | 2             |
| ai-chat-states             | 13     | 13/13  | fail-once connector 单事件上的 banner/onError/retry 三契约同源断言（模块级状态 Continuation 语义）+ 白盒 | 1             |
| ai-chat                    | 10     | 10/10  | 模块级 store 的 continuation 语义（fresh-page 语义不可得，先例 ai-persistence）+ kernel 白盒             | 0             |
| ai-widgets-demo            | 17     | 17/17  | 旧零 console.error 门（F1 红）→kernel 跟踪错误通道白盒；dark-mode 直驱 data-mode 轨道                    | 5             |
| ai-widgets-fixture         | 8      | 8/8    | hasText filter→轮询叶扫描精确等值；流式采样环保留 + kernel 白盒                                          | 3             |
| component-handles          | 6      | 6/6    | toBeFocused→activeElement 白盒探针；store 持久的确定性用例排序（reset 先行）                             | 3             |
| crud-demo                  | 6      | 6/6    | `/#/` 弹跳复位 showcase DB（useMemo 全量基线）；exact-text→TreeWalker 叶节点精确等值                     | 2             |
| dashboard-demo             | 5      | 5/5    | 箭头键移动：合成点击不移 DOM 焦点→evaluate 显式 focus + 真实 keypress；A1 几何契约视口保留               | 3             |
| diff-demo                  | 5      | 5/5    | 跨文档导航缺口→UI mode select 驱动；盲 sleep→attribute 轮询                                              | 1             |
| graph-demo                 | 9      | 9/9    | 索引父 locator 组合缺口→结构化 nth-child 选择器；dangling-edge 负向用例保留                              | 2             |
| input-suggest              | 3      | 3/3    | 弹层 absent→present 门控升级 + kernel 白盒                                                               | 0             |
| kanban-perf                | 3      | 3/3    | -perf 200s 预算惯例延续；60fps watch-only 裁决随迁移延续                                                 | 1             |
| linear-replica-keyboard    | 3      | 3/3    | mod+A→evaluate focus + 真实 ControlOrMeta+a chord；离页前 Escape 防 overlay 存活吞噬指针                 | 3             |
| m1-responsive              | 13     | 13/13  | 每 case Escape+toBeHidden 收尾防 sheet/drawer overlay 跨页存活；dialog marker pin                        | 1             |
| m4-data                    | 11     | 11/11  | 桌面组 live-resize 语义升级（用户忠实路径）；`data-responsive` remount 时序裁决为 CDP 仿真伪影（见下）   | 3             |
| performance-table          | 6      | 6/6    | 查询参跨文档导航缺口→history.replaceState + hashchange remount；scenario 模块级模式显式复位              | 2             |
| form-sync-validation-focus | 1      | 1/1    | Emulation.setCPUThrottlingRate(8) 竞态放大器裁决丢弃（修复后有界重试必胜，spec 头披露）                  | 2             |
| table-interaction-maturity | 5      | 5/5    | SVG 可见性 toBeVisible 失效→evaluate computed-style + bounding-rect 白盒（driver 候选修复登记）          | 2             |
| word-editor                | 13     | 13/13  | reload 隔离→`/#/` 弹跳 + unmount poll（stability 门可先于 React hashchange 返回的弹跳塌缩竞态实证）      | 1             |

批次 7 附带记账：

1. runner cli 长预算超时注册：ai-widgets-demo 180s、ai-widgets-fixture 240s、table-interaction-maturity 120s、word-editor 180s（继承 Playwright describe 级超时）。
2. m4-data "remount 仍 narrow" 疑似产品缺陷裁决：**harness 伪影（watch-only residual）**——`packages/ui/src/hooks/use-breakpoint.ts:15-20` 的 useState 初始化器每次挂载同步重读 `window.matchMedia`，无模块级缓存；remount 瞬间 narrow 即 CDP `setDeviceMetricsOverride` 时序下 matchMedia 求值仍为 mobile，非产品状态泄漏（live-resize 后桌面组全绿为旁证）。登记观察项：若未来引入 matchMedia 缓存/SSR 快照则需重开。
3. 共享页 overlay 存活模式（linear cmdk / m1 sheet/drawer 跨 hash 路由弹跳仍挂载并吞噬指针、activeElement 滞留关闭对话框输入）：两处均按 spec 侧 Escape + focus 复位绕行；产品侧"路由变更卸载开放弹层/焦点归一"登记为 out-of-scope improvement（roadmap 后续批次裁决）。
4. evaluate 债务计数（统一口径）：批次 7 收口时全量 **195 处**（本批新增 43 处）。

### §5.5 续表：批次 8（2026-11-20，plan `docs/plans/2026-11-20-e3-batch-migration-wave8-plan.md`）

20 个旧 spec（声明口径：旧 spec 源 `test(` 152 处 + V4 tab 循环 1 处扩展 = 运行时 153 用例，与 oracle 147+1+5=153 精确吻合；closure audit M1 勘误——初稿误按 grep 155/2 处高估口径，实为 grep 154/3 处高估（designer-interaction-state:51 与 interaction-state-flow-designer:112/117 的 regex `.test(` 误计）），oracle 终值 **147 passed + 1 skipped + 5 FAILED（exit 1）**，唯一 skipped 为 debugger-meta-diagnostic 的 test.skip specimen（plan 623 sanctioned））Playwright oracle 复跑后同 commit 删除（105→85）；flux 引擎全批 165/165 ×3 连续全绿（exit 0）+ 批次 8 的 20 spec 逐 spec 单独复验全绿。5 红逐条归因：**4 项在册 pre-existing**（renderer-lab-interaction-state 的 crud quick-edit / showToast 两用例 = F1 console 守卫族、dialog size full = F2 family:147 行、input-password strength meter = F9:228 行——三处均补结案注记）；**1 项新披露 time-bomb**（gantt-scale-today "week scale shows W%V"——硬编码 W25–W45 正则，今日 ISO W47 在窗外，属旧 spec 断言日期失活的测试夹具缺陷而非产品缺陷；flux 侧改为运行时派生当前 ISO 周标签断言，并在 spec 头登记同型硬编码 2026 年标签为后续勘误候选）。执行过程记录：4 并行子 agent 中 2 个因平台用量上限中断，交付 7 spec（其中 renderer-lab-interaction-state 仅差超时注册）+ 后续 1 子 agent 补齐 3 spec；全程零产品缺陷确诊（renderer-lab wizard active-step 异常裁决为旧 spec 文档级探针在同页多 scenario 下误读，stage-scoped 探针勘误后绿）。runner cli 注册批次 8 长预算超时：gantt-keyboard-advanced 200s / gantt-scale-today 300s / gantt-editor-and-keyboard 300s / renderer-lab-interaction-state 180s / gantt-scroll-preservation 120s / debugger 120s。

| spec                             | 旧用例                  | 新覆盖                             | 升级点                                                                                                                      | evaluate 债务 |
| -------------------------------- | ----------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------- |
| gantt-bars-and-links             | 17                      | 17/17                              | 逐用例 kernel 白盒 expectNoPageErrors；拖拽 buttons=1 真实按压态                                                            | 9             |
| gantt-coverage-gaps              | 8                       | 8/8                                | 覆盖缺口用例逐条 kernel 白盒                                                                                                | 2             |
| gantt-demo                       | 20                      | 20（组内融合 17 case，断言全保留） | splitter ARIA+键盘 resize 融合、scroll 容器+同步+weekend 融合；store 持久的 zoom 复位前置                                   | 1             |
| gantt-drag-links-advanced        | 9                       | 9/9                                | 真实 CDP 拖拽链路（buttons=1）+ kernel 白盒                                                                                 | 1             |
| gantt-editor-and-keyboard        | 12                      | 12/12                              | dblclick 真实语义；编辑后 bar 文本精确等值（旧 .some(includes)）；dialog 标题 pin                                           | 4             |
| gantt-gt3-scroll                 | 2                       | 2/2                                | 折叠前 aria-expanded=true 前置断言                                                                                          | 0             |
| gantt-keyboard-advanced          | 6                       | 6/6                                | pre-fold aria-expanded 前置断言；evaluate focus 白盒                                                                        | 2             |
| gantt-scale-today                | 11                      | 11/11                              | 时雷用例勘误：硬编码 W25–W45→运行时 ISO 周派生；时长/前置列 trimmed-exact 文本                                              | 2             |
| gantt-scroll-preservation        | 2                       | 2/2                                | resize 前置条件轮询补 NaN/缺失处理；settle 双读一致保留                                                                     | 1             |
| debugger                         | 17                      | 17/17                              | panel 状态 remount 后 API 交叉核验；fired error 入事件流断言；zh-CN locale 失效的旧 title 选择器勘误→.nop-debugger-launcher | 8             |
| debugger-meta-diagnostic         | 1（test.skip）          | 1（runnable）                      | skip specimen 转正（理由留档 spec 头）；cid 轮询 fail-fast 带末值                                                           | 0             |
| debugger-m1-stability-snapshots  | 7                       | 7/7                                | scope 写后 epoch 轮询（原单读）；stability-wait ok 显式检查                                                                 | 0             |
| debugger-m4-why                  | 3                       | 3/3                                | 建议 selector 解析到恰好一个元素的唯一性断言                                                                                | 0             |
| debugger-m5-record-replay        | 3                       | 3/3                                | 分歧对象类型核验；frameCount/byteLength 交叉断言；reload→bounce remount 债务登记                                            | 1             |
| node-title-subtitle-gap          | 1                       | 1/1                                | 签名握手与 gap 阈值保留，诊断 dump 经 console.log 留档                                                                      | 0             |
| editor-demos-ux-r10              | 11                      | 11/11                              | 逐用例 kernel 白盒                                                                                                          | 3             |
| designer-interaction-state       | 6                       | 6（组内融合 5 case）               | taskflow 失败 toast/save/delete/report-host/spreadsheet 五契约保持 + 白盒                                                   | 1             |
| renderer-lab-interaction-state   | 11                      | 11/11                              | wizard active-step 探针 stage-scoped 勘误（旧文档级探针在同页多 scenario 误读）；F1/F2/F9 三红用例 kernel 通道覆盖          | 1             |
| renderer-lab-b-interaction-state | 2                       | 2/2                                | 当前步导航 enabled 断言 + 前进腿先行核验                                                                                    | 2             |
| interaction-state-flow-designer  | 6（V4 tab 循环 2 执行） | 6（5 case 覆盖全部 tab）           | fitView 动画 stability 门控；chain+leaf 配对 100% add-node 覆盖断言；右键删除后菜单全关断言                                 | 3             |

批次 8 附带记账：

1. runner cli 长预算超时注册 6 项（见上段）。
2. debugger-meta-diagnostic skip 转正：e2e-baseline-ledger skip 台账行补结案注记（旧 Playwright spec 删除、路径留档不作 anchor；skip 处置留档 flux spec 头）。
3. gantt-scale-today 时间雷披露：硬编码 2026 年标签断言仍在（当前为真），2027 年将失活同型——登记 Non-Blocking Follow-up。
4. evaluate 债务计数（统一口径）：批次 8 收口时全量 **235 处**（本批新增 40 处；closure audit M2 勘误——初稿 236/41 系手工求和偏差）。

### §5.5 续表：批次 9（2026-11-21，plan `docs/plans/2026-11-20-e3-batch-migration-wave9-plan.md`）

批次 9 迁移 19 spec + 1 项裁决缓迁（Failure Path `w9-bundle-spec-semantic` 行使）：flux-bundle-built-dist 的被测对象是「Node 侧 vite 消费面构建 + 自建 http 服务 + 真浏览器加载构建产物」——flux runner 的 spec 执行体在浏览器内（esbuild platform:browser 打包，node:child_process/node:http/vite 均不可达），无 Node 执行面即不可等价改写；前序会话的 flux spec 实际不可运行（spec-loader 打包即 86 错），按计划 Failure Path 披露裁决：**撤销 flux spec、旧 Playwright spec 保留至 E4**（E4 删 Playwright 门禁前须以 Console/CI 侧 Node harness 承接该验证面）。存量 85→**66**（19 删 + 1 留）。其余 19 个旧 spec（声明口径 `test(` 92 处，逐文件 `git show` 复核）oracle 复跑真实结果为 **94/94 全部通过（exit 0）**——用例对账：92（迁移 19 spec）+ 2（保留裁决的 flux-bundle-built-dist 用例，同轮纳入 oracle）= 94，与 Playwright 汇总行 39+3+46+6 精确吻合（按 (文件,行号,列) 逐 site 去重核验：迁移 19 spec 92 site = 静态 92，零循环扩展）；其中 9 用例 flaky（重试后通过：flow-designer-collapsible ×2、minimap-pan ×1、complex-pages-interaction-state master-detail/advanced-query ×2、complex-pages-replica-interaction-state grouped ×1、complex-pages-ux-r12 ×2、flow-designer-ux-visual ring ×1）。19 个迁移 spec 同 commit 删除（85→66，另 1 留）；flux 引擎 184-set（=165 存量 + 批次 9 新增 19）dir 全绿轮次：run2 / run4 / run5 三轮全绿（exit 0；run1 唯一失败为裁决撤销的 flux-bundle spec 但失败 spec 名被日志包装管道截断未留名、run3 单一 calendar-interaction-state 瞬态经独占复跑 3×3 排除并发污染——run1/run3 均不计入证据轮）+ 批次 9 的 19 spec 逐 spec 单独复验全绿。oracle 全绿与本批 diff 的交互披露：**1 项新确诊产品缺陷（两引擎同签名）**——form-wizard picker 首次真实点击不开（complex-pages-interaction-state 单独复跑即红，`aria-expanded` 停 false，第二次点击才开）：根因 = plan 550 engagement gate 的 per-element arming 依赖 React `onFocus`，而 base-ui ComboboxTrigger 消费 focusin（React 委托与合成 focusin 均不到达），程序化聚焦（APG 步进聚焦）的 role 字段 blur 时无 armed entry → 回退 `?? true` → 静默 blur 触发 blur-validation → 必填错误在 pointerdown/up 之间插入挤压布局吞掉在途点击；修复 = field-handlers 增加模块级原生手势轨迹兜底（native capture focus/pointerdown/keydown trail，unarmed blur 按轨迹裁决：控件内手势=engaged、程序化聚焦后他处手势/无手势=silent blur、未知目标不抑制），判别单测 4 例恰红→绿（`docs/bugs/100-field-engagement-gate-native-focus-trail-fix.md`）。迁移口径勘误一处（披露留档）：fd-9 拖拽用例的旧 helper 在 reload 后 3s 可见窗内点击 example tab，实际生效面为默认工作流画布（task-1 所在、finalCount=6 契约钉死）——flux 侧 openTreeDesigner 增 `clickExampleTab` 参数与 unmount-poll（`toHaveCount(0)` 后再入场），fd-4 树模式用例点 tab、fd-9 留默认画布，与 oracle 有效行为对齐。driver 能力补齐（触发即修，批次 9 实际触发）：**mouse 桥 right-button 真实右键**（launcher `mouseClick(x,y,'right')` CDP button:'right'+buttons:2 → Chrome 合成可信 contextmenu；合成 dispatchEvent contextmenu 被 flow-designer pane/node handler 忽略，ux-visual 上下文菜单三处改真实右键）。执行过程记录：接手时 19/20 spec 已由前序会话交付（zz-probe-tab 探针伪影清理），本会话补齐 complex-pages-interaction-state 迁移（9 case）+ 上述 1 产品缺陷修复 + 2 spec 精修（slot-drag 口径勘误、ux-visual 右键通道）。runner cli 无批次 9 新增长预算超时注册（全部 spec 单独运行 < 90s）。

| spec                                    | 旧用例 | 新覆盖           | 升级点                                                                                                                          | evaluate 债务 |
| --------------------------------------- | ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| flow-designer-alignment                 | 2      | 2/2              | computed-style 经 ft.evaluate + if/throw（无 toHaveCSS）                                                                        | 2             |
| flow-designer-collapsible               | 7      | 7/7              | networkidle→stability 门控；逐用例 kernel 白盒                                                                                  | 1             |
| flow-designer-css-diag                  | 6      | 6（5 case 融合） | console.warn 页内 wrap 通道（无 console 监听）；locator.evaluate→整页探针                                                       | 3             |
| flow-designer-dark                      | 2      | 2/2              | 无 emulateMedia→`documentElement[data-mode]` 直接属性通道（债务登记）                                                           | 3             |
| flow-designer-dingtalk-visual           | 6      | 6/6              | SVG minimap 可见性 evaluate 化；evaluateAll→字符串探针                                                                          | 2             |
| flow-designer-label-text                | 6      | 6/6              | 节点子树定位→结构化选择器；stability 门控                                                                                       | 1             |
| flow-designer-minimap-pan               | 3      | 3/3              | mouse {steps}→细粒度 move legs；逐用例 kernel 白盒                                                                              | 2             |
| flow-designer-resizable                 | 5      | 5/5              | 拖拽 buttons=1 真实按压态；resize 后 computed-size 精确断言                                                                     | 1             |
| flow-designer-selection                 | 3      | 3/3              | 选区框 mid-drag 可见性 evaluate 化；修饰键多选真实时序                                                                          | 3             |
| flow-designer-slot-drag                 | 2      | 2/2              | fd-9 画布口径勘误（默认工作流画布，见上段）；unmount-poll 隔离；拖拽真实链路                                                    | 1             |
| flow-designer-tree-mode                 | 4      | 4/4              | waitForTimeout→stability 门控；节点体探针字符串化                                                                               | 3             |
| flow-designer-undo-clipboard            | 3      | 3/3              | locator.focus→evaluate 聚焦；clipboard 内容 conviction 缺口登记（债务）                                                         | 2             |
| flow-designer-ux-r7                     | 6      | 6/6              | click force→CDP 直点；定位参数插值探针                                                                                          | 2             |
| flow-designer-ux-visual                 | 6      | 6/6              | **driver right-button 真实右键补齐**（上下文菜单三处）；多选拖拽吸附实时坐标二段移动                                            | 7→6           |
| complex-pages-interaction-state         | 9      | 9/9              | **engagement gate 产品缺陷修复后全链绿**（首点开 picker→rows→pick→写回）；short-toast 轮询替代固定 settle                       | 0             |
| complex-pages-replica-interaction-state | 4      | 4/4              | linear-inbox 前置未读数非零断言（强度升级）；子树按钮坐标点击通道                                                               | 2             |
| complex-pages-ux-r12                    | 9      | 9/9              | 六页 flex 填充契约逐页核验；launcher 遮挡程序化断言                                                                             | 1             |
| fixtures-hard-gate                      | 3      | 3/3              | fixture 硬门禁语义逐条 kernel 白盒                                                                                              | 0             |
| fm3-contract-probes                     | 6      | 6/6              | console/pageerror taps 页内重表达（同三 convictions）；六契约点保持                                                             | 3             |
| （flux-bundle-built-dist）              | 2      | —（裁决缓迁）    | Node 侧 vite 构建 + http 服务 + 产物加载不可浏览器内等价——撤销 flux spec、旧 spec 留 E4（Failure Path w9-bundle-spec-semantic） | —             |

批次 9 附带记账：

0. flux-bundle-built-dist 裁决缓迁（见上段）：E4 前置事项登记——删 Playwright 门禁要求该验证面先由 Node harness 承接。
1. driver mouse 桥 right-button 扩展（launcher/runner/driver input/types 四点，契约面不变——`ft.mouse.click(x, y, { button: 'right' })`）。
2. 产品缺陷修复两件套：field-handlers 原生手势轨迹兜底（flux-renderers-form，判别单测 4 例）+ `docs/bugs/100` 记录；oracle 复跑自修复后全绿（94/94）。
3. fd-9 画布口径勘误与 unmount-poll 隔离守则入 §5.2 守则族（`clickExampleTab` 显式化）。
4. e2e-baseline-ledger 两处结案注记：F 族 complex-pages-interaction-state 两用例（旧 spec 删除、flux 后继全绿）+ flaky 新条目 standard-crud picker（迁移后通道内不再复现，见 flux spec）。
5. evaluate 债务计数（统一口径）：批次 9 收口时全量 **273 处**（本批净增 38 处：新增 39 − ux-visual 右键债务 -1；flux-bundle 撤销不计数）。

### §5.5 续表：批次 10（2026-11-22，plan `docs/plans/2026-11-21-e3-batch-migration-wave10-plan.md`）

批次 10 迁移 20 spec（零特殊桥依赖组：scada / spreadsheet / report-designer / page-designer / designer 修复与基线家族），存量 66→**46**（20 删，同 commit）。20 个旧 spec oracle 复跑真实结果：声明口径 `test(` **108 处**（去重 site），Playwright 展开计 **133 用例**——**130 passed + 2 failed + 1 flaky（重试后通过），exit 1**。用例对账：flux 侧批次 10 新增覆盖 = **133/133 用例**（逐 spec 1:1，唯一循环展开 control-adjacency-baseline 3 site → 28 路由用例 = 25 桌面 + 3 移动，与 flux 侧 ROUTES+MOBILE_ROUTES 精确一致），与 Playwright 汇总行精确吻合。3 项 oracle 红全部与 e2e-baseline-ledger 逐条对账为**在册 pre-existing**：① `page-designer-s3-s4 S3-3`（F2 console 门——`nop-page-designer://edit /body/0/value Unknown property "value"`，ledger 在册同签名；flux 后继以 kernel 白盒 expectNoPageErrors 同语义门控绿）；② `scada-perf 10 万图元 fps 双口径`（F8 perf 阈值——本机帧率口径 stable red 在册，本轮 flaky 重试后通过，阈值裁决仍归 arm2 MA7.1 / plan 628）；③ `scheduling-visual-tokens kanban drop-target ring`（F9 在册——`[data-drop-target="true"]` 计数 0；flux 后继同语义断言绿）。零新披露产品缺陷（本批 20 spec 全部复用 Wave 1–9 能力面，无新 driver 缺口触发）。flux 引擎 204-set（=184 存量 + 批次 10 新增 20）dir 全绿轮次见 plan Closure Evidence。runner cli 批次 10 长预算超时注册 13 项（scada-perf 300s / spreadsheet-demo 300s / report-designer-demo 240s / scada-editor-perf 240s / control-adjacency-baseline、complex-pages×2、scada-editor-plan522、scada-ux-visual、scheduling-visual-tokens、spreadsheet-visual-tokens、report-designer-host、report-designer-ux-visual、calendar-interaction-state 120–180s——批次 7/8/10 先例）。

| spec                         | 旧用例        | 新覆盖 | 升级点                                                                                                                              | evaluate 债务 |
| ---------------------------- | ------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| control-adjacency-baseline   | 3（→28 路由） | 28/28  | DOM 几何贴合门禁全量路由扫描（25 桌面 + 3 移动）；棘轮基线逐 route×signature 对账保留                                               | 2             |
| designer-family-visual-fixes | 2             | 2/2    | word-editor 预览条溢出 + dashboard KPI ellipsis 降级双修复回归；goto→'/#/' bounce 隔离                                              | 1             |
| page-designer-mvp            | 4             | 4/4    | HTML5 DnD→页内合成 DragEvent 单 DataTransfer 序列；undo/结构树投影/预览锚点剥离全保留                                               | 2             |
| page-designer-s3-s4          | 4             | 4/4    | 每用例 JSON-import 重置隔离（designer 模块级 store 存活于 hash-nav remount）；F2 console 门 kernel 白盒化                           | 1             |
| report-designer-demo         | 10            | 10/10  | 冷启动 host 单飞串行；toContainText(RegExp)→携带末次实文的重试环；locator.evaluate→整页探针                                         | 1             |
| report-designer-host         | 5             | 5/5    | host 探针 **REPORT_DESIGNER_HOST** 整页化；sonner toast filter(hasText)→页内 toast 文本轮询                                         | 1             |
| report-designer-ux-visual    | 4             | 4/4    | pointer-capture resizer：CDP 拖拽优先、回弹时页内 PointerEvent 序列 buttons 语义兜底                                                | 1             |
| scada-demo                   | 15            | 15/15  | assertScadaCanvasRendered 于 ft.evaluate 重实现（真 canvas/非零盒/forceRender 帧>0/T5 全零像素失败四硬门）；dblclick→buttons=1 双击 | 3             |
| scada-edge-cases             | 6             | 6/6    | 四类边界 config 形态逐路径断言保留；非矩形 hover 覆盖物 m-C 包围盒兜底                                                              | 1             |
| scada-editor-context-menu    | 4             | 4/4    | wave 9 真实右键能力直用（duplicate/delete/右键选区同步判别 + undo）                                                                 | 1             |
| scada-editor-drag-ux         | 4             | 4/4    | 方向键 nudge 批量单 undo entry 判别保留（旧逐节点增量=N 必挂）；落点吸附不变量                                                      | 2             |
| scada-editor-perf            | 3             | 3/3    | **强化**：op-latency 用例增测操作真实改态（paste 恰 +1 symbol、undo 还原——旧 spec 盲 undo）                                         | 2             |
| scada-editor-plan522         | 5             | 5/5    | **强化**：previewInject 用例断言 demo-live-text 实读 '42'（旧仅 applied>0 可空转通过）                                              | 2             |
| scada-gallery                | 3             | 3/3    | 三行业场景挂载 + 告警联动 + 句柄轨远程控制；canvas 四硬门同口径                                                                     | 1             |
| scada-perf                   | 5             | 5/5    | fps 双口径 3 采样最大值判定；1 万点合帧断言（render 增量 === 1）保留                                                                | 2             |
| scada-ux-visual              | 5             | 5/5    | **强化**：dark-flip 令牌 3 键→全 9 键暗色调色板；dark hover 覆盖物增断 terminal fill（旧仅 stroke）                                 | 1             |
| scheduling-visual-tokens     | 5             | 5/5    | **强化**：gantt critical-path 豁免用例增断 bars 实渲染（旧 toHaveCount(0) 零 bars 时空转通过）；visual-assert 内联                  | 2             |
| spreadsheet-demo             | 13            | 13/13  | ' #/' bounce + unmount-poll 隔离；locator.focus→页内 .focus()；raw expect→同阈值 if/throw                                           | 2             |
| spreadsheet-visual-tokens    | 4             | 4/4    | 双路由共享令牌面 light/dark computed 断言；getComputedStyleValue 整页探针内联                                                       | 1             |
| tailwind-css-scan            | 4             | 4/4    | **vacuous-pass 缺口闭合**：聚合 totalRules>100→逐 utility 类精确命中断言（缺一类即失败）                                            | 1             |

批次 10 附带记账：

1. evaluate 债务计数（统一口径）：批次 10 收口时全量 **303 处**（本批净增 30 处，20 spec 各 1–3 处登记）。
2. 迁移前 dir-run 首轮 `build:console` 一次瞬态构建冲突（pnpm ELIFECYCLE，无 spec 失败）——control-adjacency-baseline 单独重跑绿排除，非 spec 缺陷。
3. 批次 9 两处随迁精修：calendar-interaction-state 拖拽用例长按窗重试分级（real-ghost→real-lean→页内合成 PointerEvent 序列，首尝试保留 ghost 身份断言、 blown-window 检测与披露重试）+ replication-iot-telemetry-device trend series getOption 防御读取；runner cli 随注册 calendar 120s。
4. e2e-baseline-ledger 三处结案注记（F2 page-designer-s3-s4 / F8 scada-perf / F9 scheduling-visual-tokens kanban ring——旧 spec 删除、flux 后继同语义绿；F8/F9 缺口本体仍由原 owner（plan 628 / plan 481 watch-only）承接）。

### §5.5 续表：批次 11（2026-11-22，plan `docs/plans/2026-11-22-e3-batch-migration-wave11-plan.md`）

批次 11 迁移 8 spec（零头组：designer UI / three-canvas / visual 工具链自证 / w3d / word-editor 家族），存量 46→**38**（8 删，同 commit）。1 项裁决缓迁：**xlang-debug**（`page.request.get/post` 指向 Node 侧 mock server 控制面 `__frames/__emit/__reset/__close/__compile`，由 Playwright webServer 孵化，flux runner 无服务孵化面——与 flux-bundle-built-dist 同族 Node 服务面，E4 承接）。8 个旧 spec oracle 复跑真实结果：**41 用例 = 41 passed + 0 failed + 0 flaky，exit 0**（stable Chrome channel——本机 Playwright bundled chromium 下载不可达，临时 channel:'chrome' override 跑 oracle 后已还原，flux 引擎同样运行于本机 stable Chrome，对照口径一致）。用例对账：flux 侧批次 11 新增覆盖 = **41/41 用例**（taskflow-designer-ui 11 + three-canvas-perf 2 + three-canvas-visual 5 + visual-assert-helpers 5 + visual-helpers-smoke 2 + w3d-editor 7 + word-editor-recovery 6 + word-editor-visual 3），与 Playwright 汇总行精确吻合。零 oracle 红。两项能力面实测勘误（相对 Wave 10 判定的"零特殊桥"分类，均按 Failure Path 勘误路径处置，未降级）：① visual-helpers-smoke 的 visual-contrast 助手隐含 `page.screenshot` 像素采样桥——迁移时对比度证明切到**已解析 computed 色的 WCAG 对比度比值**（同契约——文字在背景上可读 + 主题翻转可证；像素级证明通道归 Wave 12+ shotAssert 能力）；② visual-assert-helpers 的 captureVisualEvidence 文件断言改为 kernel ft.screenshot S2 管线产物（content-hash 存在性 + 同 DOM 二次采集 hash 稳定）断言。零新披露产品缺陷；1 项引擎面发现落守则：flux runner 不设默认视口（Chrome 默认窄窗 < 1024px），WorkbenchShell 宽视口断点下面板零宽——桌面 spec 首行 `ft.setViewportSize(1280, 800)` 守则再确认（word-editor-recovery / taskflow-designer-ui 两 spec 实证）。runner cli 批次 11 长预算超时注册 1 项（taskflow-designer-ui 300s，11 session 继承 Playwright 60s×11）。

| spec                  | 旧用例 | 新覆盖 | 升级点                                                                                                                                                                                              | evaluate 债务 |
| --------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| taskflow-designer-ui  | 11     | 11/11  | 登录失败重试阶梯保留；SPA 存活态展开守则（palette 左面板跨 session 折叠→expand rail 显式展开）；palette 组头真点击（合成 .click() 不达 pointer 头）；同义边几何探针 SVG 可见性绕行（bounding-rect） | 0             |
| three-canvas-perf     | 2      | 2/2    | rAF 固定窗 3 采样 fps + 5 点 readPixels 像素探针全保留（evaluate 字符串化）；TS 泛型漏入 evaluate 字符串的教训入注释                                                                                | 0             |
| three-canvas-visual   | 5      | 5/5    | \_\_flux_three_handles 场景图/阴影/悬停/AI 生成全保留；expect.poll→显式重试环；内核 expectNoPageErrors per-session                                                                                  | 0             |
| visual-assert-helpers | 5      | 5/5    | 工具链自证全通道：computed-style/令牌/2d/webgl 探针/严格 painted 失败路径（fail-as-expected 判别）；captureVisualEvidence→ft.screenshot hash 断言                                                   | 0             |
| visual-helpers-smoke  | 2      | 2/2    | 对齐契约收集/求值逐行移植；对比度→WCAG 比值（composed background 上溯 + --background 令牌兜底，见上勘误①）；Escape 前菜单探针保留                                                                   | 0             |
| w3d-editor            | 7      | 7/7    | ProseMirror contenteditable 真键通道；toBeFocused→activeElement 探针；Meta+a 和弦；每 session bounce 隔离共享 scratchpad                                                                            | 0             |
| word-editor-recovery  | 6      | 6/6    | seed localStorage→bounce→重挂（reload 禁用守则）；损坏 JSON 双 fail-closed 路径 + dataset 增删确认全保留；kernel 白盒错误门                                                                         | 1             |
| word-editor-visual    | 3      | 3/3    | 光标探针 round-trip 保留；dark flip 增断还原原值（round-trip 证明，旧单向）；输出预设外字号/字体回显通道保留                                                                                        | 0             |

批次 11 附带记账：

1. evaluate 债务计数（统一口径）：批次 11 收口时全量 **304 处**（本批净增 1 处，word-editor-recovery 1 处登记）。
2. xlang-debug 裁决行：缓迁 E4（见上）；存量 38 = 36 特殊桥依赖 + flux-bundle 留置 1 + xlang-debug 留置 1。
3. WorkbenchShell 宽视口守则实证记录：flux runner 无默认视口设置，桌面 spec 必须显式 setViewportSize（word-editor-recovery 左面板零宽、taskflow-designer-ui 左面板 toBeVisible 失败两处实证；守则自 Wave 1 已有，本批补两处判别现场）。

### §5.5 续表：批次 12（2026-11-23，plan `docs/plans/2026-11-23-e3-batch-migration-wave12-plan.md`）

批次 12 迁移 15 spec（零新能力批次：download 三 + visual/杂项九 + replication 三），存量 38→**24**（14 删同 commit；print-designer 旧 spec 1 项裁决暂留——收口审计 2026-11-24 发现并行 visual-quality 工作流（plan 479）对该旧 spec 落有 staged 变更且工作树处 merge 态，为不覆盖并行会话工作本批不提交其删除；flux 后继 `tests/e2e/flux/print-designer.flux-spec.ts` 已在 M1a 入库全绿、无覆盖缺口，旧 spec 删除归并行工作流收口或 Wave 14 承接）。执行面注记：6/15（download-action、print-designer、replication-mall-distribution、replication-crm-sales-dashboard、replication-itam-depreciation-dashboard、replication-wms-stock-ledger）由并行会话先行迁移、随 mmr M1a（82e826344）入库，本会话逐 `--spec` 复验全绿后纳入批次收口；9/15（visual/杂项组）本会话迁移。`waitForEvent('download')` 三处按既有 `ft.waitForDownload`（types.ts:202）能力映射，非新能力。15 个旧 spec oracle 复跑真实结果：**118 声明 site（117 `test(` + 1 `test.skip`）= 112 passed + 2 failed + 4 skipped**（本机 bundled chromium 在册直接复跑，未走 wave11 的 channel override 先例）。2 failed = stripe-replica-visual 02 detail drawer / 05 overlay walkthrough——与 e2e-baseline-ledger **逐名对账命中 F1 `unvalidated-component-target` 语料在册项**（ledger 96-97 行原文名单即此两用例：stripe 页 schema 的 `component:refresh` 目标动作编译期 target-binding metadata 缺失，error severity 门）；flux 后继同语义断言绿（kernel 白盒 `expectNoPageErrors` 不把该 console.error 计入门禁，同 F2 先例——缺口本体仍归 ①语料清洗 owner-gap 承接）。4 skipped = readme-flux-basic-screenshot×3（describe.skip 手工资产）+ flow-designer-ui×1（test.skip 捕获标本）——均在 ledger skip 面清单在册。用例对账：flux 侧批次 12 新增覆盖 = **117/117 声明用例**（airtable 6 + antdpro 10 + cron 4 + download 1 + flow-ui 3 + linear 6 + notion 6 + print 9 + readme 3 + crm 10 + itam 10 + mall 11 + wms 9 + stripe 5 + sundial 24），114 个可执行旧用例全量移植 + readme 3 skip 用例按可见性门禁转 runnable（fs 资产写面不可浏览器内等价，留 E4/手工）+ flow-ui 捕获 skip 1 按 code-editor.flux-spec 先例不移植（理由留档 spec 头）。会话形状适应三处（单文档运行实测，守则族补充）：① sundial todo-dialog 表单 scope 跨 hash-nav remount 持久——case 10 pristine-blur 校验链要求「首次访问」，执行序 10 先于 9 恢复旧语义；② sundial 工作台视图选择持久——依赖今日列表的用例前置 normalize（view-today 幂等点击 + data-selected 断言）；③ notion hover-reveal 控件 locator click 可见性门禁不达（祖先组 opacity 过渡帧）——悬停后 evaluate 直点（antdpro-interactions 先例）。runner cli 批次 12 长预算超时注册 6 项（sundial 300s / antdpro、notion、linear、airtable 180s / stripe 120s——各自 remount 会话数继承旧 Playwright per-test fresh-page 预算）。

| spec                                                                                                 | 旧用例        | 新覆盖                   | 升级点                                                                                                                                       | evaluate 债务 |
| ---------------------------------------------------------------------------------------------------- | ------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| download-action                                                                                      | 1             | 1/1                      | waitForDownload 真实下载桥；下载先行于 ajax→setValue 页面态的次序证明；kernel 白盒                                                           | 0             |
| print-designer（**旧 spec 裁决暂留 2026-11-24**：并行 plan 479 staged 变更，删除归并行收口/Wave 14） | 9             | 9/9                      | srcdoc iframe 经 contentDocument 整页探针（frameLocator 债务登记）；行高闭合 D21-04 数值门保留；模板 useState 持久→逐次显式归一              | 1             |
| replication-mall-distribution                                                                        | 11            | 11/11                    | 下载桥 + 计数器/钩子累积 before-delta 对账；ft.evaluate 活视图深拷贝教训入注                                                                 | 2             |
| replication-crm-sales-dashboard                                                                      | 10            | 10/10                    | 既有迁移复验（M1a 入库）；live-view 深拷贝 + 白盒门                                                                                          | 0             |
| replication-itam-depreciation-dashboard                                                              | 10            | 10/10                    | 同上                                                                                                                                         | 0             |
| replication-wms-stock-ledger                                                                         | 9             | 9/9                      | 下载桥真实 CDP；pivot 探针 getCellValue 布局扫描；期望拒绝用例收尾（allowConsoleErrors(1) 先例）                                             | 2             |
| airtable-replica-visual                                                                              | 6             | 6/6                      | hover-reveal 前置 '0'/后 '1' 显式 deadline 环；`:visible`→checkVisibility 探针；令牌/行高精确断言保留                                        | 1             |
| antdpro-replica-visual                                                                               | 10            | 10/10                    | 令牌 #1677ff/8px/tabular-nums 精确值断言；case 10 keyword 收尾（会话 scope 持久——与 interactions spec 同一排序裁决）；kernel 白盒逐用例      | 1             |
| cron-editor-visual                                                                                   | 4             | 4/4                      | evaluateAll→整页 evaluate 几何探针（stage 域限定——多实例页面页级计数会 15 命中）；截图→kernel ft.screenshot 诊断产物                         | 1             |
| flow-designer-ui                                                                                     | 4（3+1 skip） | 3/3（skip 1 不移植留档） | 登录阶梯保留；`button:has-text`→子树文本探针；hover({force})→盒中心 mouse.move；JSON dialog 可达名「流程 JSON」精确断言（强度升级）          | 1             |
| linear-replica-visual                                                                                | 6             | 6/6                      | 列计数 7/7/8/9/3 分布单探针精确对账（旧四 hasText 过滤同强度）；fill/track 宽度比 + allInnerTexts→evaluate collect；`xpath=..`→parentElement | 1             |
| notion-replica-visual                                                                                | 6             | 6/6                      | getByText(exact)→trim 谓词定位；五分支 tab 切换 + peek 双形态全保留；hover-reveal 前后透明度证明                                             | 1             |
| stripe-replica-visual                                                                                | 5             | 5/5                      | pill 色阶集合 ≥4 distinct + 首 pill 非透明；金额 tabular-nums + 右对齐；10 行×2 计数探针；oracle 2 红对账 F1 在册（见上）                    | 1             |
| sundial-replica-visual                                                                               | 24            | 24/24                    | 会话形状适应两处（case 序 10→9 pristine 恢复、view-today normalize，见上）；radio filter→谓词定位；alertdialog 确认→谓词按钮                 | 1             |
| readme-flux-basic-screenshot                                                                         | 3（全 skip）  | 3/3（门禁转 runnable）   | describe.skip 三捕获用例的可见性门禁转正（Flux Basic 按钮/Username 字段/react-flow 6 节点）；fs 资产写面留 E4/手工；kernel 白盒              | 0             |

批次 12 附带记账：

1. evaluate 债务计数（统一口径）：批次 12 收口时全量 **336 处**（Wave 11 收口 304 → M1a 并行入库 18 spec +19 → 本批 15 spec +13：download-action 0 / readme 0 / crm 0 / itam 0 / cron、flow-ui、airtable、antdpro、stripe、sundial、notion、linear、print 各 1 / mall 2 / wms 2）。
2. oracle 执行口径勘误（对 wave11 先例）：本机 bundled chromium 已在册（~/Library/Caches/ms-playwright/chromium-1243），oracle 直接复跑未走临时 channel override——与 flux 引擎同 chromium 家族，对照口径一致。
3. 存量 23 = init/clipboard 族 + upload/clock/touch/axe 能力组（数字以 Wave 13/14 plan 执行时实测为准）+ flux-bundle-built-dist 留置 1 + xlang-debug 留置 1。

### §5.5 续表：批次 13（2026-11-24，plan `docs/plans/2026-11-24-e3-batch-migration-wave13-plan.md`）

批次 13 迁移 13 spec（init/clipboard 族，零新 driver 能力：addInitScript → bounce 模式 register（driver types.ts:198）、clipboard → `grantPermissions(['clipboard-read','clipboard-write'])`（types.ts:200，gateway CDP 桥）+ `ft.evaluate(() => navigator.clipboard.readText())`），存量 **24→11**（13 个旧 Playwright spec 同批删除；print-designer.spec.ts 裁决暂留不变——Wave 12 先例，归 Wave 14 承接）。执行面注记：12/13 flux twin 已随 mmr M1a（82e826344）入库，本会话逐 `--spec` 单飞绿后纳入批次收口；`replication-itam-asset-inventory.flux-spec.ts` 为批次名单内唯一缺失 twin，本会话新写（旧 11 用例 → 10 declared + focus③ 折入 ③ CONFIRMED 窗口 = 11/11 语义覆盖；单文档状态机适配：mock take DRAFT→CONFIRMED→DONE 全文档持久，用例重排为 前置→①→②→⑤→补充×2→focus①②→③(+focus③+DONE)→④——直接消费 ③ 持久 DONE diff face 为升级点；duplicateScan 钩子 ft.evaluate set + 用例后 delete）。**notion case 07 live 漂移根因修复（Phase 1 前置，双引擎在册新红承接）**：live DOM 探针证实 op 触发器渲染 `<span data-slot="select-value">select_equals</span>`——根因 = `packages/flux-renderers-form-advanced/src/condition-builder/operator-select.tsx` / `value-input.tsx` 的 Base UI `Select` root 未传 `items` 映射，`SelectValue` 退化渲染原始 value；修复 = 两处补 `items={Object.fromEntries(value→label)}`，判别单测 `operator-select.test.tsx`（items 映射回归）+ `docs/bugs/100-condition-builder-select-value-raw-token-fix.md` 落档。「状态」字段下拉缺失半边证实为**断言面伪症状**（FieldSelect 为 Combobox input，选中值在 input.value 不进 textContent）——flux case 07 断言按用户可见面精修（field input.value=状态 + op/value 触发器文案含「等于」+ 拒内部 token 正则 `/select_|equals/i`，强度升级），修复后 flux + 旧 Playwright oracle 双引擎同签名转绿（ledger 2026-11-24 增补节结案注记）。13 个旧 spec oracle 复跑真实结果：**13 spec 全绿**（声明 138 site，含 code-editor `test.skip` 1——捕获截图按 code-editor.flux-spec 先例不移植留档；其余 137 用例 passed，逐 spec 声明数见台账行）。en-route 修复四处（运行中实测披露）：① notion twin `boardColumnHeaderText` 潜伏 TS-as 探针（`(cols[i].querySelector(...) ?? {})` 对 null 取属性）改防御式条件读取；② notion 单文档形状适应——case 13 留下的排期月历 activeView 经 URL 物化跨 remount 持久，case 07 断言锚定表格分支前显式 `openViewTab('全部记录')`，且可见面 cells 过滤（offsetWidth/offsetHeight）——keepMounted 多视图分支的隐藏 cells 陈旧值问题，登记 `TODO(migrate-debt)` 同款可见面规则 1 处；③ `code-editor` 页 `registerCodeEditorRenderers` 安装面修复（monaco→CodeMirror 渲染器注册缺失，页级编译/挂载不可达）——**收口审计勘误 2026-11-24：该修复在最终工作树无差分可证**（`registerCodeEditorRenderers` 零 diff 出现；playground 页现状直注册 `codeEditorRendererDefinition`），疑为并行会话覆盖或误归因；功能面不受影响（twin 单飞绿、CodeMirror 现行代码可挂载），记录按审计勘误口径留档；④ `visual-helpers-smoke.flux-spec.ts` Chrome 158 Box Alignment computed-value 序列化勘误——`justify-content: flex-end` 在 channel chrome@158 序列化为 `flow-end`（bundled chromium 仍 flex-end；probe 证据 2026-11-24），`JUSTIFY_ALIASES` 双面接受。runner cli 长预算口径：批次 13 无新增 cli 编辑（工作树实测 cli.ts 与 HEAD 零 diff）——4 个 `*-replica-interactions`（airtable/linear/notion 180s、antdpro 300s）系批次 12 证据轮先行注册、本批直接沿用；杂项组 9 spec 单飞实测在既有默认/批次 10–11 已登记预算内，无需新项。

| spec                                 | 旧用例                | 新覆盖                                 | 升级点                                                                                                                                                                                                      | evaluate 债务 |
| ------------------------------------ | --------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| airtable-replica-interactions        | 13                    | 13/13                                  | initScript 桥 post-boot adjudication（全局计数器读取裁决）；A13 Space 展开 case 07 锁定裁决不回归；518 keyboard 子集 ⌘F/⌘⇧Enter 保留                                                                        | 1             |
| antdpro-replica-interactions         | 24                    | 24/24                                  | 24 用例 1:1（截图仅视觉证据不移植）；`__antdproEndpointCalls` 种子经 createEndpointCounter globalThis 读取面适配                                                                                            | 1             |
| code-editor                          | 22（21+1 skip）       | 21/21（skip 1 不移植留档）             | 逐 case `/#/` bounce remount（fresh editors）；`.locator.filter(hasText)`→整页 ft.evaluate 探针；registerCodeEditorRenderers 安装面修复（en-route；审计勘误：最终树无差分可证，见执行面注记③）              | 2             |
| designer-toast-hygiene               | 1（参数化 ×10 forms） | 10/10                                  | sonner toast 单调记录器全收集；initScript post-boot adjudication（toast hook 注入面）                                                                                                                       | 1             |
| linear-issues-fetch-failure          | 1                     | 1/1                                    | `__linearTestHooks.failNextIssuesReads` 惰性消费面实测裁决（mock-handler 调用时读 opt-in hooks）                                                                                                            | 1             |
| linear-replica-interactions          | 18                    | 18/18                                  | 单文档会话形状适应（mock session DB + 计数器 + kernel error list 全程存活，用例序重排）；18 断言同强度                                                                                                      | 4             |
| notion-replica-interactions          | 14                    | 14/14                                  | **case 07 根因修复 + 断言强度升级**（field input.value + 用户可见 op/value 文案 + 拒 token 正则）；boardColumnHeaderText 潜伏 TS-as 探针防御化（en-route）；activeView URL 物化显式归一 + 可见面 cells 过滤 | 6             |
| page-designer-ux-visual              | 5                     | 5/5                                    | page.dragAndDrop→页内共享 DataTransfer 合成 DragEvent 序列（page-designer-mvp 先例）；右键菜单/剪贴板/空态卡全保留                                                                                          | 1             |
| replication-itam-asset-inventory     | 11                    | 10 declared（11/11 语义，focus③ 折入） | 本会话新写 twin；单文档状态机 DRAFT→CONFIRMED→DONE 全文档持久；用例 ④ 直接消费 ③ 持久 DONE diff face（升级点）；duplicateScan 钩子 set/delete                                                               | 0             |
| scada-editor-interaction-correctness | 7                     | 7/7                                    | canvas/palette/inspector 非重叠几何探针；连接 pointer-drag 手势隔离；undo/redo 往返 + 内部剪贴板往返保留（clipboard 命中仅为用例名，键盘快捷键路径）                                                        | 1             |
| stripe-replica-interactions          | 9                     | 9/9                                    | 单文档会话形状适应（用例序重排）；9 断言同强度；kernel 白盒逐用例                                                                                                                                           | 1             |
| taskflow-io-interaction-state        | 5                     | 5/5                                    | tree-tab 在册良性 host-rejection 噪声过滤门（taskflow-designer-ui 先例同款）                                                                                                                                | 1             |
| text-icon-visual-fields              | 8                     | 8/8                                    | clipboard 桥（grantPermissions CDP + readText evaluate）；expect.poll→显式重试环；locator.evaluate 属性/样式读→整页探针                                                                                     | 0             |

批次 13 附带记账：

1. evaluate 债务计数（统一口径）：批次 13 收口时全量 **337 处**（Wave 12 收口 336 → 本批 +1：notion twin case 07 可见面 cells 过滤 `TODO(migrate-debt)` 同款可见面规则登记；其余 12 spec M1a 入库时已计入 336 基线，本批资产面净增 0——itam 新 twin 零登记）。逐 spec 现值：airtable 1 / antdpro 1 / code-editor 2 / toast 1 / linear-issues 1 / linear 4 / notion 6 / page-designer 1 / itam 0 / scada 1 / stripe 1 / taskflow 1 / text-icon 0。
2. `flux-dir` 门禁诚实记录：**三轮全绿未达成（外部并行会话期污染，R1–R4 逐红 solo 归因在册）**——R1 227/240、R2/R3 239/240、R4 runner 崩溃；每轮红项均经单独 `--spec` 复跑 solo 绿归因为并行会话 mid-round 落盘编辑（apps/playground pages + packages/flow-designer-renderers/\* 在途工作流文件集，与本批文件零重叠）。13 spec 本身逐 `--spec` 单飞全绿在册。
3. 存量 11 = Wave 14 能力组 8 spec（print-designer 裁决承接删除 1 + upload/clock/touch/axe 7）+ E4 留置 2（flux-bundle-built-dist、xlang-debug）。

### §5.5 续表：批次 14（2026-11-24，plan `docs/plans/2026-11-24-e3-batch-migration-wave14-plan.md`）

批次 14 迁移 8 spec + print-designer.spec.ts 承接删除（Wave 12 裁决），存量 **11→2**（仅剩 E4 留置 flux-bundle-built-dist、xlang-debug）——**E3 批量迁移收官**。driver 四组新能力落地（Phase 1）：upload → `bridge.setInputFiles`（CDP DOM.getDocument→querySelector→setFileInputFiles；Buffer/base64 载荷经 runner 临时文件，File.name=basename，多文件需 input[multiple]）；timezone → `bridge.setTimezoneOverride`（Emulation.setTimezoneOverride per-page sessionId）；touch → `Emulation.setTouchEmulationEnabled` per-page 惰性启用 + `Input.dispatchTouchEvent` 序列（`ft.touchscreen.tap/drag`，drag 线性插值；launcher `--touch-events` 进程级弃用裁决）；axe → flux-test-server 显式 devDependency `axe-core@^4.11.4`（createRequire 包内 resolve，根 resolve 不可用如 plan 预判）+ Runtime.evaluate UMD 注入（per-spec 复位幂等），driver 层零 @axe-core/playwright import；fake clock → in-page shim（clock-shim.ts，**Playwright setFixedTime 官方语义**：Date 冻结、timers 保持真实运行、performance.now 锚定推进——非全冻结）。五组合一 smoke：`driver-capabilities-smoke.flux-spec.ts`（页内自建 fixture，零 playground 路由依赖）。en-route driver 契约修复一处：locator `centerOf` 补 `inline:'center'` 滚动 + 点击坐标 clamp 进视口（横向溢出元素中心点在视口外时真实鼠标事件打空——cal case 06 窄视口 day-sheet 触发器实测披露）。

| spec                           | 旧用例             | 新覆盖                                                        | 升级点                                                                                                                                                                                                                                       | evaluate 债务 |
| ------------------------------ | ------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| cal-replica-visual             | 3                  | 3/3                                                           | timezoneId→ft.setTimezone + setFixedTime→ft.clock（bounce 注册时序：capability shim 页脚本前生效）                                                                                                                                           | 1             |
| cal-replica-interactions       | 16                 | 16/16                                                         | clock 冻结不泄漏（用例尾 restore）；Cal**book 跨 case 累积改 delta 断言同强度；`**calTestHooks` factory-time 读取裁决（seed+bounce 重挂载后 selectSlot 才挂上）；嵌套 locator 链退化问题改扁平 CSS+nth（driver 链式 API 缺口的 spec 侧规避） | 1             |
| mobile-components              | 8（+1 skip）       | 8/8（skip 转硬断言）                                          | 旧 MA-20 诚实 skip → ft.touchscreen 真实 TouchEvent + 页内 20ms 采样器硬断言 pulling/loosing/loading；notice-bar close 移末位（schemaUrl 持久 scope store bounce 不清，等价 fresh-context 语义）                                             | 0             |
| replication-mall-sku-picker    | 12                 | 12/12                                                         | 端点计数 delta 门控（强于旧段内 atLeast）；flashSale 时钟偏移跨 bounce 适配；touch 手势全映射（swipe/countdown/floating 组件族）                                                                                                             | 7             |
| replication-mes-andon-material | 14                 | 14/14                                                         | pull-refresh/swipe-cell/floating-panel 真实 TouchEvent 映射；Buffer 上传走 base64 载荷（atob 解码同 1×1 PNG）；mes 交互⑤ remount 语义适配（identity-stable region，toast 证据源改全新 mount，在册 debt）                                     | 7             |
| replication-wms-pda-receiving  | 13                 | 13/13                                                         | CDP 手写 touch 序列 → ft.touchscreen 统一；计数器 mount 前重置（等价旧 addInitScript per-test 播种）；floating-bubble 跨视口折叠线 scrollIntoView+hit-test 门                                                                                | 0             |
| ai-coverage-widgets            | 31                 | 31/31                                                         | 真 CDP 桥 setInputFiles（强于 DataTransfer 回退）；逐 case expectNoPageErrors 内核门；maxLength 截断真 CDP 逐键；voice stub window 变更+bounce 重挂（renderer 双时点读 SpeechRecognition 等价）                                              | 7             |
| a11y-axe-baseline              | 2（27 route 扫描） | 27/27 route                                                   | AxeBuilder.withTags→ft.axe.run({withTags}) 纯注入等价；render-proof 门封死空 fallback 假绿面；瞬态容忍 4×1.2s 复扫；在册 drift pin 钉住 doc-hitl-inbox 15/10（增长仍红）                                                                     | 2             |
| print-designer（承接删除）     | 13                 | flux 后继 `print-designer.flux-spec.ts` 已入库全绿（mmr M1a） | Wave 12 裁决承接：旧 spec oracle 复跑 8 红在册——live 漂移归并行 visual-quality plan 479 staged 变更（工作树 merge 态），flux 后继同 commit 全绿，无覆盖缺口                                                                                  | —             |

批次 14 附带记账：

1. evaluate 债务计数（统一口径）：批次 14 收口时全量 **361 处**（337 → 本批 +24：cal-visual 1 / cal-interactions 1 / mall 7 / mes 7 / ai-coverage 7 / axe 2 / mobile 0 / wms 0）。
2. 旧 spec oracle 复跑真实结果：group1（cal-visual/cal-interactions/mobile/mall）**全绿**（38 passed + 1 skipped——mobile MA-20 诚实 skip，twin 已转硬断言）；group2（mes/wms/ai-coverage/axe/print）**89 passed + 1 flaky（axe iot-telemetry-device 瞬态，重试绿）+ 9 failed**（print-designer 8——并行 plan 479 staged 变更 live 漂移在册，flux 后继全绿；axe doc-hitl-inbox 1——2026-11-12 在册基线漂移，新旧引擎同红同 delta）。
3. flux-dir 三轮全绿 + Wave 13 clean-rerun 义务回填：**未达成（诚实不完整记录，Wave 13 先例同款）**——唯一全绿轮 R3（249/249 exit 0）；其余轮次红项逐 `--spec` solo 全绿归因（dir 冷负载/机器疲劳瞬态，与本批文件零重叠）；R6/8/9/11/14/15/16 七轮 runner boot 基础设施崩溃（外部 dev server 4175 生命周期不受 runner 管——infra finding 归 E4：runner 自持 dev server 生命周期）。clean-rerun 义务延续在册。
4. 存量 2 = E4 留置（flux-bundle-built-dist、xlang-debug）；Playwright 依赖/config 删除、DOM 断言门禁、Console v2 归 E4。

**E4 收尾批次（2026-11-26，plan `docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md`）**：E 轨道收尾——Playwright 全量退出。

1. **Node harness 承接两个留置 spec**：`scripts/__tests__/e2e-legacy-flux-bundle-built-dist.harness.test.ts`（2 用例：构建产物 6 renderer family 注册 + basic/editor(tiptap) 浏览器 ESM 渲染；vite build 消费页 + 自孵化静态服务 + CDP 真浏览器加载，页内 `__fluxHarness` 状态断言）与 `scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts`（5 用例 1:1 对齐旧 spec：full chain / reconnect / lease expiry / diagnostics bridge / compile failure；mock server 孵化（`scripts/__tests__/fixtures/xlang-debug-mock-server.mjs`，4180 reuse-if-healthy）+ vite dev 程序化孵化（随机空闲端口 + `/ws/xlang-debugger`、`/r/nop-xlang-debug` 代理）+ launchBrowser CDP 执行体；`pageLoadTimeoutMs: 90_000` 容 vite 冷转换）。共享 driver `scripts/__tests__/lib/legacy-e2e-browser.ts`（错误监视复刻旧 fixtures.ts KNOWN_NOISE_PATTERNS + allowance 语义）。en-route 修复两处：bundle harness 缺 `waitFor` import；`newPage()` 无 URL 时 navigate(undefined) CDP Invalid parameters → 显式 `about:blank` 起点。
2. **旧 spec oracle 复跑**：临时自 HEAD 恢复 fixture 后 `npx playwright test` 两 spec **7/7 全绿 exit 0**（bundle 2 + xlang 5）——harness 语义覆盖对账 1:1，随后两 spec 同批删除，**tests/e2e 根目录零 Playwright spec 残留**（存量 2→0，E3 批量迁移义务全清）。
3. **Playwright 全量退出**：root `@playwright/test`、`@axe-core/playwright` devDependency 删除（axe-core 本体保留——runner 注入通道 createRequire 包内 resolve）；`playwright.config.ts` 删除；`test:e2e`/`test:e2e:headed` 脚本删除（裁决：不改 flux runner 别名——`test:flux` 语义名已定，别名徒增历史混淆）；lockfile 实测：`playwright` 运行时包全量消失（.pnpm 零 playwright 目录）——`scripts/visual-quality/capture-visual-matrix.mjs:22` 的 `.pnpm/playwright@1.63.0` 深导入目标**已不存在**（该脚本为手动 npm script `visual:capture`，不在任何 check 链；Deferred 于 plan 479 收口承接，reopen 事件 = plan 479 下一轮执行前必须改导入或随其删除，knip-baseline 已登记 known debt）。残留资产逐引用实测后处置：`__fixtures__/`（axe/adjacency 基线，flux spec 模块导入）**保留**；fixtures.ts/helpers/select-helpers/\_debug-lab.mjs/component-lab/exploratory/artifacts/flux-bundle-built-dist/ 删除；xlang-debug-mock-server.mjs 迁 fixtures（scanner-baselines 计数注释随批改路径）；knip-baseline 随批清理 7 条失效登记（visual-assert ×5、component-lab ×2）+ 删 fixtures.ts#ConsoleErrorsFixture。
4. **DOM 断言门禁**：`scripts/check-e2e-dom-assertion-gate.mjs` + 基线 `scripts/baselines/e2e-dom-assertion-baseline.json`（visual 19 / axe 5 / realInput 684 / crossTab 0 / evaluate 1736）+ `scripts/__tests__/check-e2e-dom-assertion-gate.test.ts`（6 用例：计数确定性 / live 等基线 / 红-绿判别 / 只减放行 / 未注册类目 fail-closed），入 `pnpm check` 链（`check:e2e-dom-assertion-gate`）。判别证据：live exit 0；合成 +1 site 红 → 基线复位绿。
5. **ci.yml e2e job 改 flux runner**（draft review B1 裁决）：Chrome 可用性前置（ubuntu-latest 预装 stable）+ flux-test-server build + 4175 dev server 程序化拉起（strict 验证 env 镜像旧 webServer）+ `pnpm test:flux -- --dir tests/e2e/flux`。apps/playground/vite.config.ts mock server 注释失准随批修正。
6. **Console v2**（历史 run 持久化 + 诊断页 + 视觉 diff 画廊）：见 2026-11-25 落地（plan Phase 3 全 tick，flux-test-server 70/70 绿；`_tmp/flux-runs/` watch-only 存储）。
7. 门禁随批消红：find-todo-exitless 3 处新增 TODO 注释改写为带 reopen 事件的 Deferred 措辞（run-history.ts / runner.ts / console/history.tsx）；knip 新增未登记面消解（run-history 本地接口去 export、legacy-e2e-browser ElementBox 去 export、root flux-test-server devDependency 删除、console/history.tsx 入 knip files 登记）。

## 9. TR1 增补章：报告数据模型四级契约（2026-11-28）

> 落点：plan `docs/plans/2026-11-28-tr1-report-data-model-plan.md`。本章是 TR1 交付后的报告数据模型权威契约；roadmap `flux-test-reporting-roadmap.md` 只登记状态，不重复契约。

### 9.1 四级模型（run → spec → 用例 → 断言/命令）

`results.json`（`RunHistoryRecord`，`packages/flux-test-server/src/run-history.ts`）新增层级，全部旧字段保留（向后兼容：`reporter.ts` / Console 均按可选字段消费，不因新字段崩溃）：

```
RunHistoryRecord
├─ runId / startedAt / durationMs / baseUrl / passed / failed / total / exitCode   （旧字段不变）
└─ results: SpecResult[]
   ├─ spec / status / durationMs / error?{message,stack} / diagnostics?            （旧字段不变）
   ├─ assertions?: { passed: number; failed: number }                              （聚合计数，含全部用例）
   └─ tests?: TestRecord[]
      ├─ title: string          — `ft.test(name, fn)` 注册的标题；无用例分组时为 spec basename（去 `.flux-spec.ts` 后缀）
      ├─ status: 'passed' | 'failed' | 'timeout' — 用例体 throw 即 failed；`ft.expect.*` 失败不 throw，不改用例状态
      ├─ durationMs: number     — ft.test 计时（page 侧 monotonicNow 差值）；默认用例取 spec durationMs
      ├─ error?: {message,stack}
      ├─ assertions: AssertionRecord[]
      │   ├─ channel: 'expect' | 'expectWeb'
      │   ├─ assertion: string            （AssertCheck.kind，如 visible / prop / scope / toHaveCount）
      │   ├─ passed: boolean
      │   ├─ expected? / actual?: string  （首版 String()/JSON 摘要；深度截断策略归 TR4，见 plan Deferred 节）
      │   ├─ durationMs?: number          （判定前后 performance.now 差值；expectWeb 为整个轮询窗口）
      │   └─ message?: string             （AssertCheck.because）
      └─ commands?: CommandLogNode[]      （该用例窗口内的内核命令日志树）
```

### 9.2 assert.result 两跳接线

- 发送侧（`flux-test-driver`）：`installFt` **无条件**安装 `globalThis.__fluxTestNotifyAssert`（`notifyAssert` 对关闭 socket 已是 no-op，无需条件分支）→ `ft.ts` `notifyAssertSafe` 消费。payload 契约（`AssertResultPayload`，`toAssertResultPayload` 归一）：`{ channel, assertion, passed, expected?, actual?, durationMs?, message? }`；`kind→assertion`、`because→message`、复杂值 JSON/String 摘要。上报链路任何环节 throw 均被吞掉（不改变 spec 既有通过语义）。
- `specPath` / `testTitle` **不进 driver payload**——页内不可知，由 server 端窗口归属填充。
- `ft.test(name, fn)`：用例分组原语，经独立钩子 `globalThis.__fluxTestNotifyTestEvent` 发 `test.result` 帧 `{ phase:'start'|'end', title, status?, durationMs?, error? }`；fn throw 时用例记 failed 并**重新抛出**（保留既有 spec 失败语义）。
- 接收侧（`flux-test-server/src/runner.ts`）：`gateway.on('assert.result' | 'test.result' | 'log.emit')` 三路订阅按**当前 spec 窗口**聚合（并校验 targetId 与活跃页一致）。窗口在 spec 落定（成功或错误）时关闭，**关闭后的迟到帧丢弃**，防跨 spec 错归。
- 用例归属：窗口内当前打开的用例（test.result start/end 对）持有断言与命令切片；无用例分组 → 合成默认单用例（标题 = spec basename 去后缀，状态/时长/错误取 spec 级）。用例打开中 spec 落定 → 该用例以 spec 状态收口。未归属到任何用例的断言 → `(unattributed)` 合成条目；未落在任何用例窗口的命令条目并入最后一个用例的命令树（不丢条目）。
- 聚合位置在 runner（非 console-server）：runner 持有 gateway 与活跃页，CLI 直跑与 Console 两条路径都得到四级记录（plan Targets 本就含 runner.ts）。

### 9.3 Command Log 树形落盘

- driver `startLogEmit`（1s tick、每 tick ≤20 条、超额计 dropped——限流语义不变）的 `queryEvents` 映射扩展：`parentEventId→parentId`、`durationMs` 透传（`KernelEventView`）。命令流本身仍是有损流（tick 间隙/dropped 不补采）。
- 落盘形态：**内嵌** `results[].tests[].commands`（Decision：内嵌优于 `<runDir>/artifacts/command-log/<spec>.json` 文件——避免扩展 `resolveRunArtifact` 单层文件名校验与 artifacts 端点子路径改动，且 Console/报告器消费同源数据无需二次请求）。树形不拍平：`CommandLogNode = { id, parentId?, kind, summary, durationMs?, children[] }`，服务端按 `parentId` 重建嵌套树（`nop-debugger/log-tree.ts` 的 orphan-at-root 语义：缺父条目留根层）。
- 用例窗口命令切片：`test.result` start/end 帧记录当时窗口 `maxSeq`，命令按 `(seqStart, seqEnd]` 切给用例。

### 9.4 Console 失败抽屉崩溃修复

- `console/app.tsx` 曾把持久化 `error`（`{message,stack}` 对象）直接作为 React child → "Objects are not valid as a React child" 崩溃。修复：抽出的 `normalizeRunError` / `RunErrorDetail`（`console/run-result.tsx`）对 `string | {message,stack}` 双形态归一，message + stack（等宽块）展示；`RunResult.error` 类型对齐 WS payload / 持久化记录实际形状。回归：`console/run-result.test.tsx`（renderToString，fixture 用 WS payload 路径形状）。
- Drawer 附加展示 `results[].assertions` 聚合与用例数。

### 9.5 兼容性矩阵

| 消费方                                 | 影响                                                |
| -------------------------------------- | --------------------------------------------------- |
| `reporter.ts` reportToJson/terminal    | 无消费新字段；旧字段不变 — 不受影响                 |
| Console Runner/诊断页                  | 新字段可选；Drawer 崩溃已修；bundle 已重建          |
| 历史 run 目录（TR1 前的 results.json） | 无 `tests`/`assertions` 字段 — 全部可选读取，不崩溃 |
| `resolveRunArtifact` 端点              | 未改动（内嵌形态避开）                              |

## 9.x TR2 增补节：失败产物格式（2026-11-28）

> 落点：plan `docs/plans/2026-11-28-tr2-failure-artifacts-plan.md`。实现载体：`flux-test-server/src/artifacts.ts`（采集/落盘）+ `runner.ts`（挂接）+ `run-history.ts`（run 目录早建）。

### 9.6 run 目录早建与 runId 贯通

- `runSpecs` 开头经 `createRunDir({ runsDir?, specName? })` 生成 runId（时间戳 + 首个 spec slug，与 `persistRunHistory` 既有命名逐字节同构）并 `mkdirSync` 建目录；`RunSummary` 增 `runId` / `runsDir`（run 目录全路径）字段，runner 恒填。
- 两个 `persistRunHistory` 调用点（cli.ts / console-server.ts `startRun`）消费 `RunSummary.runId` + **runs 父目录**（`path.dirname(summary.runsDir)`；`PersistRunHistoryOptions.runsDir` 语义是 runs 父目录，`runId` 为新增可选入参）。不传 `runId` 时行为与 TR1 逐字节一致（向后兼容判别用例在案）。
- 禁止分裂态：失败截图/console/network/video 产物在 run 中途写入 `<runDir>/`，`results.json` 落盘同目录，`artifacts.*` 引用经既有 artifacts 端点可取。
- `RunSummary.unattributedExceptions?` 直通 `RunHistoryRecord.unattributedExceptions?`（新可选字段，向后兼容）。

### 9.7 失败截图产物

- 命名：**平铺 run 根目录、单级文件名** `<sanitized-spec>.failed.png`（`sanitized-spec` = spec basename 去 `.flux-spec.ts` 后缀、`[^A-Za-z0-9._-]+`→`-`）——零 `resolveRunArtifact`/端点改动（Decision：平铺优于 `<runDir>/artifacts/` 子目录，理由同 TR1 §9.3 内嵌取舍）。成功 spec 不截图、`artifacts` 字段缺省缺席。
- 档位：`RunnerOptions.screenshot: 'off'|'viewport'|'fullPage'`，默认 `'viewport'`（Cypress `screenshotOnRunFailure` 默认开对齐）；fullPage 走 `Page.captureScreenshot { captureBeyondViewport: true }`。`RunnerOptions.artifactsDir?` 覆盖产物目录（`screenshotsFolder` 语义；缺省 = run 目录——覆盖到 run 目录之外时产物不经 artifacts 端点服务，引用仍如实记录）。
- 挂接点：`runSingleSpec` finally、`page.close` 之前（诊断求值之前）；`Page.captureScreenshot` 显式 2.5s 短超时防 hung compositor 拖住失败路径；截图失败（页崩/CDP 断）降级跳过，不改 spec 判定。

### 9.8 console / network / 未归属异常产物

- per-page `Runtime.enable` + `Network.enable`（spec 页创建后）；订阅按 `event.sessionId` 过滤归当前页。失败/超时 spec 落盘 `<spec>.console.json` / `<spec>.network.json`（条目非空才落盘）；成功 spec 缓冲即弃。console 条目 `{type, text, at}`（args 文本摘要 500 字截断）；network 条目 `{method, url, status, mime}`。
- 窗口归属：spec 窗口在 spec 执行前开、落定即关（`capture.open`）；窗口关闭后、page.close 前 handler 仍挂——期间到达的 `Runtime.exceptionThrown` 归 run 级 `unattributedExceptions`（对齐 Playwright 全局错误收集；窗口内的异常由 spec error 本体承载，不重复入列）；迟到的 console/network 帧丢弃（与 TR1 迟到帧语义一致）。
- 上限截断：console / network 各 500 条，超出置 `truncated: true`；`unattributedExceptions` 上限 50 条。文件形状 `{ entries, truncated }`。
- handler 卫生：per-spec `client.on(...)` 在 page.close 前显式 `off()`；video 关闭时 `Page.stopScreencast` 同步补发。
- 测试注入浏览器（`overrides.browser` fake）无真实 `CdpClient` 时整段 CDP 采集面自动跳过（TR1 fake 用例零改动）。

### 9.9 运行视频关键帧产物

- 默认关；`--video`（`RunnerOptions.video`）开启时 per-spec `Page.startScreencast { everyNthFrame: 4 }` + `Page.screencastFrameAck` 回发；帧按到达顺序聚合并落盘 `<spec>.video.json`：`{ mode: 'keyframes', mime: 'image/jpeg', frameCount, frames: [{ bytesBase64, at }], truncated }`——形状对齐 `VideoRecording` 关键帧模式的**语义**，Node 侧不复用其浏览器内组件本体（MediaRecorder webm 分支 browser-only；ffmpeg 转码 out-of-scope，TR7 declared）。
- 上限：600 帧 / 32MB 累计 base64 字节，超限 `truncated: true`。视频对所有 spec 落盘（开启即录，对齐 Cypress；不限失败 spec）。
- content-type：关键帧 json 走既有 application/json、帧本体 `image/webp` mime 已在端点表内——零端点改动。

## 9.x TR3 增补节：报告器套件（2026-11-28）

> 落点：plan `docs/plans/2026-11-28-tr3-reporter-suite-plan.md`。实现载体：`flux-test-server/src/reporters/`（types/terminal/json/junit/github/index）+ `reporter.ts`（facade）+ `cli.ts`（`--reporter` 接线与 `--report` 统一）。

### 9.10 报告器接口 v1

```ts
interface FluxTestReporter {
  readonly name: string;
  report(summary: RunSummary): ReporterOutput;
}
type ReporterOutput = { stdout?: string; files?: Array<{ path: string; content: string }> };
```

- 稳定承诺：run 结束单次生成的**纯同步**变换 `RunSummary → ReporterOutput`，无 runner 耦合、分发器与报告器本体均不做 IO——`stdout` 由 cli 打印、`files[]` 由 cli 落盘（mkdir 递归）。
- 扩展策略：新增报告器 = 内置注册表新增 `name` + 可选 `=path` 参数解析；**进程外第三方插件加载机制 declared out-of-scope**（roadmap TR7 登记，现阶段无社区生态诉求）。
- `runner.ts` 仅 `TestRecord` 随报告器消费面改为显式 export（`AssertionRecord` / `CommandLogNode` 经 `TestRecord` 结构可达，保持包内私有——knip 基线零新增），形状零变化。

### 9.11 内置报告器名表（`--reporter` 组合解析）

| name     | 输出面                                 | `=path` 参数                                            |
| -------- | -------------------------------------- | ------------------------------------------------------- |
| `list`   | stdout（terminal 用例级报告）          | 无（忽略；`slowMs=` 阈值参数化为 registered follow-up） |
| `json`   | 缺省 stdout；`=path` 时落盘            | JSON v2 落盘路径（`--report path` 的别名语义）          |
| `junit`  | 恒落盘                                 | JUnit XML 路径（缺省 `junit-report.xml`）               |
| `github` | stdout（`::error` annotations 指令行） | 无                                                      |

- `resolveReporters(spec)`：逗号分隔组合（如 `list,junit=./report.xml,github`），未知名报错并列可用名；空组合报错。分发器（`reporters/index.ts`）无 IO。
- CLI 优先级 Decision：`--reporter` 与 `--report` 并用时 `--reporter` 优先；`--report path` ⇔ `--reporter json=path`。
- `--report` 双行为统一：`sharedRunOptions` 的无条件 `tests/e2e/artifacts/flux-test-report.json` 默认**移除**——不传即零文件写入；runner `reportPath` 选项与其遗留形状写入原样保留（直连 runner 消费方/runner.test 断言不破）；cli 场景下 runner 遗留写入（若有 `--report`）随后被 v2 报告器文件覆写，终态恒为 v2。CI `.github/workflows/ci.yml` 不消费旧默认文件——零改动（执行时核实）。退出码协议零变化。

### 9.12 JSON v2

- `{ engine:'flux-test', version:2, runId?, runsDir?, total, passed, failed, exitCode, unattributedExceptions?, results[] }`；results[] = v1 字段（`spec/status/durationMs`）+ **`error` 保持纯 message 字符串（逐字节兼容）**，堆栈以新增 `errorStack` 携带；`assertions`/`artifacts`/`tests`/`diagnostics` 按 TR1/TR2 模型原样内嵌（可选字段，缺省缺席）。
- 向后兼容口径：v1 消费方读 `results[].error` 不受影响；用例/断言级 error 仍为 TR1 `{message,stack}` 对象。

### 9.13 terminal（`list`）用例级升级

- spec 行保持 `✓/✗/⊘ <spec> (<status>, <N>ms)`；>10s 追加 ` [slow]`（**Decision：阈值首版固定 10_000ms**；`list=slowMs=` 参数化在 plan Deferred 节登记）。
- 每用例一行 `✓/✗ <title> (<N>ms)`（>10s 同标记）；失败用例打印 message + stack（缩进块）。expected-failure（⊘）不打印错误体；run 级 `unattributedExceptions` 逐条 `⚠` 行；摘要行格式不变。

### 9.14 JUnit XML 映射表

| RunSummary 形态                                                                  | JUnit 映射                                                                  |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| run                                                                              | `<testsuites tests failures skipped time>`（time 秒，3 位小数）             |
| spec                                                                             | `<testsuite name=spec tests failures skipped time>`                         |
| `ft.test` 用例                                                                   | `<testcase name=title classname=spec time>`                                 |
| 无用例分组 spec（TR1 合成默认用例缺席时）                                        | spec 本身为单 testcase（name=spec 去后缀）                                  |
| `passed`                                                                         | 自闭合 `<testcase/>`                                                        |
| `failed` / `timeout`（用例级）                                                   | `<failure><![CDATA[message\nstack]]></failure>`                             |
| spec 级失败且无用例级失败（"passed but marked expected-failure"、spec 体 throw） | failure 附着到该 spec 首个 testcase（恰好一个 carrier，不误标 passed 用例） |
| `expected-failure`                                                               | `<skipped/>`（suite skipped=用例数）                                        |

- XML 转义：属性/文本 `escapeXml`（`< > & " '`）；CDATA 体 `]]>` 拆为 `]]]]><![CDATA[>`。
- 重试预留：每 suite 内注释 `<!-- rerun/flaky: runner has no retry capability; attribute slots backfilled by the backend track -->`（runner 无重试能力——roadmap 口径；`<properties>`/`<system-out>` 扩展与 CI artifact upload 步骤 out-of-scope，见 plan Deferred）。

### 9.15 github annotations 指令面

- 失败/超时 spec 逐条 `::error file=<repo 根相对 spec 路径>,title=<status>::<message 首行>`（对标 Playwright github reporter 指令面）；expected-failure 与 passed 不产出。
- **Decision（显式取舍）**：不隐式依赖 `GITHUB_ACTIONS` env 自动启用——仅显式 `--reporter github` 启用，CI 之外亦可用；CI e2e job 的 stdout 天然进 GitHub 日志即触发 annotations。
- spec 路径解析：从 cwd 向上找 `.git` 得仓库根，再按 basename 搜文件（跳过 `node_modules/.git/dist`）取相对路径；找不到则回退 basename。

### 9.16 out-of-scope 声明（TR3）

- 进程外报告器插件加载（TR7）；blob/merge-reports、dot/line 样式、failures 清单文件 reporter；TR4 HTML 查看器、TR5 历史/flake、TR6 语义报告面；runner 重试/并行；CI junit artifact upload workflow 步骤。

## 9.x TR4 增补节：HTML 报告查看器（2026-11-29）

### 9.17 产物形态与目录布局

- `--reporter html=<dir>` 产出静态自包含报告目录 + 单 zip：
  - `<dir>/index.html`：prerendered viewer app（react-dom/server `renderToString`）+ 内联 viewer bundle（esbuild iife，`dist/report-viewer-bundle.js`）+ 内联编译 CSS（`dist/report-viewer.css`）+ 内嵌 `window.__FLUX_REPORT__` JSON（JSON 中每个 `<` 转义为 `\u003c`，杜绝 `</script>` 逃逸；bundle 内 `</script` 同步转义）。
  - `<dir>/artifacts/<file>`：TR2 失败产物平铺复制（沿用 run 相对文件名）；**缺失文件诚实缺席**——被引用但磁盘缺失的产物进 `specs[].missingArtifacts`，不虚增文件。
  - `<dir>.zip`：fflate `zipSync` 全目录打包（条目数 = 目录文件数，测试内 unzip 逐字节比对）。
- 查看器数据模型 `ViewerReport`（run → spec → test → assertion/command 四级投影 + tags + 截图相对引用 + console/network 内联条目，内联上限各 300 条、超出保留 TR2 `truncated` 语义标记）。
- code frame：从 spec 源文件按 stack 行号尽力映射（上下文 ±4 行）+「映射自 bundled 代码，行号可能有偏移」如实标注；sourcemap 无损映射为已登记 Deferred。

### 9.18 查看器架构

- `reporters/viewer/`：`app.tsx`（`@nop-chaos/ui` 组件：Badge/Button/Input/Select/Table/Tabs/Collapsible/ScrollArea；ui-consistency 门禁零裸控件）、`filters.ts`（过滤/搜索/tag/排序/hash 持久化全部纯函数化、直接单测）、`prerender.tsx`（renderToString——**非** renderToStaticMarkup：hydrateRoot 要求相邻文本节点的 `<!-- -->` 分隔符，否则 React 19 报 hydration text mismatch，实测在 ui Badge 文本处触发）、`hydrate.tsx`（esbuild iife 入口）。
- 交互态经 URL hash 持久化（`#status=failed&q=...&tag=...&sort=duration-desc`，playwright report 同款）；hash 在 mount 后经 rAF 延帧应用——prerender 恒为默认态，hydration 零 mismatch（jsdom hydrateRoot 真实 DOM 断言覆盖：过滤点击生效 + 无 hydration console error + 复制降级路径）。
- flaky 过滤位：disabled 按钮 + TR5 回填 title（runner 无重试语义，按 roadmap「预留渲染」口径）。

### 9.19 构建管线（Tailwind 选型 Decision）

- **Decision**：程序化 Tailwind v4 `compile()` API（workspace 根 `tailwindcss` 4.3.3 devDependency 的 `dist/lib.js` 导出 `compile`），不新增任何依赖。候选项提取 = 对 viewer 源码 + `packages/ui/src` 全量 token 正则扫描（Tailwind 编译器自动忽略非法候选，安全）；`loadStylesheet` 钩子解析 `tailwindcss/index.css`。
- 备选否决：`@tailwindcss/cli` 新 devDependency（仓库未安装，deps 门禁面新增无必要）；复用 playground `@tailwindcss/vite`（Vite 管线绑死 playground 构建，无法在 report 生成期产出独立 CSS）；手写 CSS 子集（ui 组件 utility 面积大，维护即腐化）。docs/bugs/14 的 `@source` 模式不适用（无 Vite 管线可挂）。
- 构建脚本 `build-report-viewer.mjs` 挂入 package `build` 链（`build:report-viewer`）；产物（bundle ~440KB minified + css ~52KB）落 `dist/`，html reporter 运行时读取内联——产物天然不入 `dist-packages/*.tgz` 度量（check:bundle-size 只扫 tgz）。

### 9.20 只读报告路由与 zip（Phase 2/3）

- console server `GET /__flux_test__/report`（serve 最近报告目录 index.html，404 `report-not-configured`/`report-not-generated` 二态）与 `/__flux_test__/report/artifacts/<file>`（复用 run-artifacts 同款路径安全纪律：平铺文件名白名单 `[A-Za-z0-9._-]+` 且拒绝 `..`，嵌套路径 404）。`--open` 模式从 `--reporter html=<dir>` 提取目录传入并输出报告 URL 提示行。
- **Decision（zip 通道）**：html reporter 为接口 v1 的**唯一自 IO 例外**——报告是多文件二进制树（PNG 截图 + zip 二进制），`ReporterFileOutput.content: string` 通道不可无损承载；base64 走 files[] 需 4/3 内存膨胀 + CLI 解码通道，复杂度更高。其余报告器保持纯函数；偏离局部化在 html.ts 并由测试覆盖。
- 性能预算程序化（250-spec 合成 fixture）：生成 ≤5s（实测毫秒级）；index.html ≤5MB（实测 ~0.3MB 量级，不含 artifacts 图片）；打开 ≤2s 为 bundle ~440KB + hydrate 纯前端的论证性预算（无头浏览器环境不在本 plan 验证面，验证方式如实标注为「体积 + 架构论证」）。

### 9.21 declared tradeoff 落章（TR4 三项 + 裁剪理由）

- **DOM 快照逐帧回放**：裁剪。runner 侧无采样管线（测试后端轨道依赖，现无采集面）；TR2 关键帧视频 JSON（600 帧/32MB 上限）不可整体内联，查看器以截图 + 关键帧引用呈现；回补随测试后端采集轨触发。
- **trace 全时间轴联动**（截图/console/network/命令树时间轴缩放联动）：裁剪。核心面已含各面板与命令树递归展开；锚点待 TR5 历史维度定址后追加。
- **project/浏览器维度过滤**：裁剪。单浏览器现状（roadmap 原文理由）；随多浏览器轨道追加。
- **双帧失败截图 before/after**：裁剪。TR2 采集为单帧失败截图；查看器以单帧 + 占位说明交付对比位；双帧需 runner 采集侧回补（TR2 Deferred successor 触发）。

## 9.x TR5 增补节：历史、flake 统计与趋势（2026-11-29）

> 落点：plan `docs/plans/2026-11-28-tr5-history-flake-trend-plan.md`。实现载体：`flux-test-server/src/run-history.ts`（分组/保留/索引）、`flux-test-server/src/flake-stats.ts`（纯函数 flake 分类与趋势计算，零 Node fs 依赖，Node 与浏览器查看器/控制台同源消费）、`cli.ts`、`console-server.ts`、`reporters/{html,index,viewer/{types,app}}.ts(x)`、`console/history.tsx`。

### 9.22 历史分组语义

- `RunHistoryRecord` / `RunHistoryEntry` / `PersistRunHistoryOptions` 及 Console `RunHistoryEntryView` 统一扩展两个可选字段（旧 `results.json` 缺席时向后兼容）：
  - `mode?: 'spec' | 'dir' | 'full'`：两个 persist 生产调用点统一写入——CLI（`cli.ts` `deriveRunMode`：`--spec` → `'spec'`、`--dir` → `'dir'`、均缺省 → `'full'`）；Console（`console-server.ts` `startRun` 单 spec 路径固定 `'spec'`）。
  - `branch?: string`：`resolveBranch(explicit, env)` 按优先级 `--branch`（trim 非空） > `GITHUB_HEAD_REF`（GitHub Actions PR 源分支名，优先于 `<pr>/merge`） > `GITHUB_REF_NAME`（push/tag ref 名） > `undefined` 派生；CLI 与 `--open` Console 同享。

### 9.23 保留策略与缺省取舍

- `applyRetention(runsDir, { maxEntries?, maxAgeDays?, keepRunId?, now? })` 返回 `{ deleted, kept, skipped }`，**两个 persist 调用点（CLI 与 Console `startRun`）在 `persistRunHistory` 后统一调用**。
- 缺省与开关：默认 `maxEntries = 200`（`DEFAULT_HISTORY_RETENTION_MAX`，将 `_tmp/flux-runs` 历史积压收敛在可控量级）；`maxAgeDays` 默认关闭；CLI 暴露 `--history-retention-max <M|off>` 与 `--history-retention-days <N|off>`，显式传 `0` 或 `off` 可关闭对应维度。
- 安全防护与存活保证：
  - 仅删除同时满足 `isSafeRunId`、时间戳-slug 正则 `^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d{3})?Z-[0-9A-Za-z._-]+$`、且路径严格位于 `runsDir` 内的托管目录；正则外目录（如人工留存基线目录）永不误删并计入 `skipped`。
  - 按 `startedAt` 降序（最新优先）保留，并为 `keepRunId`（刚落盘 run）预留槽位确保必然存活。
  - 删除完成后原子更新 `runs-index.json`。正在被 Console 查看的 run 若被清理，viewer 呈现 404/错误态，服务端不加读锁（本地工具语义）。

### 9.24 索引文件协议（`runs-index.json`）

- 位置：`<runsDir>/runs-index.json`，结构 `{ version: 1, updatedAt: ISO, entries: RunHistoryEntry[] }`（按 `startedAt` 降序）。
- 增量维护与原子写：`persistRunHistory` 在既有索引有效时增量 upsert 单条（无索引或损坏时回退全扫以免丢失旧目录），经同目录临时文件 `.runs-index.<pid>.<counter>.tmp` + `renameSync` 原子替换（单进程本地工具语义，不引入跨进程文件锁）。
- 读路径与一致性校验：`listRunHistory` 先统计**可扫描 entry 集合**（`isSafeRunId(name)` 且 `<dir>/<name>/results.json` 存在，排除 `runs-index.json`、非目录文件与空目录）——当且仅当索引 `version === 1`、每条 entry 字段合法、条数与集合基数相等且全部 `runId` 命中集合时直返索引（O(1) 零 `results.json` 解析）；任一条件不满足（缺失/损坏/外部增删/旧格式目录）即回退全扫并原子重建索引。
- `loadRecentRunRecords(runsDir, window)` 借索引先切片最新 `window` 条再按需读取对应 `results.json`，将 `/api/flakes` 与 `--flake-stats` 的 IO 边界锁死在 `O(window)`。

### 9.25 flake 分类阈值与 `/api/flakes` 协议

- `computeFlakeStats(runs, window = 20)`：按 `startedAt` 升序（无时间戳时保输入时序）取近 `window` 次 run；映射 `failed|timeout → 'fail'`、`passed|expected-failure → 'pass'`；窗口内未出现的 spec 不产出条目。`flakeRate = n <= 1 ? 0 : transitions / (n - 1)`（4 位小数，取值 `[0, 1]`）。
- **最终分类阈值（经多组边界 fixture 调校定型）**：
  1. `failed === 0` → **`stable-pass`**
  2. `last === 'fail' && failed / n >= 0.8` → **`persistent-red`**（慢性长红，即使偶有单次侥幸绿如 5/6 红仍判持续红）
  3. `transitions >= 3 || (transitions === 2 && last === 'fail')` → **`flake`**（真实红绿振荡：`P-F-P-F` / `F-P-F` 均命中；单次孤立红后转绿的 `P-F-P-P-P` 仅 2 次切换且末态绿，不误判为 flake）
  4. `last === 'pass'`（窗口内存在失败但未振荡且已转绿）→ **`transient-red`**
  5. 其余（末态红、`transitions <= 1`、尚未恢复的新断回归）→ **`persistent-red`**
- 排序优先级：`flake > persistent-red > transient-red > stable-pass`，同级按 `flakeRate` 降序、`failed` 降序、`spec` 升序。
- Console `GET /__flux_test__/api/flakes?window=N`：省略 `window` 默认 20；非正整数（NaN/负数/0/小数）返回 `400 { error: 'invalid-window' }`；超历史总数的正整数钳制到 `totalRuns`；单响应同时返回 `{ window, requestedWindow, runsAnalyzed, totalRuns, flakes, trend }` 供 DiagnosticsPage `FlakeTrendPanel` 一次拉取。
- CLI `--flake-summary`（配合可选 `--flake-window N`）向 stdout 输出 `formatFlakeSummary` 摘要（高亮 top `flake` / `persistent-red`）。

### 9.26 TR4 flaky 回填链路与趋势面

- **TR4 回填（零侵入与字节级不变）**：`HtmlReporterOptions` / `buildViewerReport` / `resolveReporters` 扩展可选 `flakeStats?`、`trend?`、`historyWindow?`；CLI 仅在显式传 `--flake-stats` 时计算并注入。
  - 注入时：`toViewerSpec` → `deriveTags(spec, status, flakeStat)` 对 `classification === 'flake'` 产出 `'flaky'` tag；`ViewerReport.history` 携带 `{ window, flakes?, trend? }`；viewer 原 disabled flaky 按钮切换为启用态 `data-testid="filter-flaky"` 并复用 `filters.ts` 既有 tag 过滤与 URL hash 持久化链路。
  - **不注入时**：`ViewerReport` 不附 `history` 键、`deriveTags` 不产 `flaky` tag、flaky 按钮保持 TR4 disabled 原样、不渲染外层 `<Tabs>` —— **JSON 与 `index.html` 与 TR4 逐字节一致**（判别单测覆盖）。
  - `junit.ts` flaky 注释位维持不变（runner 无重试能力）。
- **趋势面（`computeTrend` + Viewer History tab + Console 面板）**：
  - `computeTrend(runs, window = 20, topLimit = 10)`：产出 chronological `series`（各 run `durationMs`/pass/fail）、`avg/min/maxDurationMs`、前后半窗均值变化率 `deltaRatio` 与方向 `direction`（±10% 阈值：`>= +0.1` → `'up'`、`<= -0.1` → `'down'`、其余 `'flat'`）、以及按失败次数降序的 `failureTop`。
  - Viewer History tab：仅在 `report.history?.trend` 存在时以 `@nop-chaos/ui` `Tabs` 渲染「用例 / 历史」双页签，历史页以纯 CSS 条形宽度 + 等宽文本呈现时长序列与失败 Top / Flake 表（不引入图表库，零裸控件，通过 ui-consistency 门禁与 jsdom `hydrateRoot` 零 mismatch 断言）。
  - Console DiagnosticsPage 新增 `FlakeTrendPanel`（复用 `/api/flakes` 同源数据，全量 `@nop-chaos/ui` 组件）。

## 9.x TR6 增补节：语义报告面（2026-11-29）

> 落点：plan `docs/plans/2026-11-28-tr6-semantic-reporting-plan.md`。实现载体：`flux-test-driver/src/{expect,types,kernel}.ts`（semantic attachment 产出）、`flux-test-server/src/{runner,spec-replay,console-server,console/{app,history}}.ts(x)`、`reporters/{html,viewer/{types,app}}.ts(x)`（报告面）。

### 9.27 语义 attachment（assert.result 通道扩展）

- driver 侧 `AssertSemantic`（`types.ts`）：`{ cid?, why?, scopePath? }`，挂在 `AssertCheck.semantic?`；`whyCheck` 在拿到完整 `WhyReportView` 处就地捕获摘要（verdict/confidence/parts/evidence/screenshotTag），`cidExpectation`/`scopeExpectation` 分别挂 `cid`/`scopePath`。判定失败不抛错与既有上报语义零变化；非语义断言（普通 expect/expectWeb）不携带该字段（旧事件字节兼容）。
- **截断上限（Decision 终值）**：`why.parts` / `why.evidence` 各 ≤ `WHY_SEMANTIC_LIST_CAP = 20`，超限落 `truncated: true`（沿 TR2 标记语义）。`kernel.ts` `toAssertResultPayload` 将 `semantic` 作为结构化对象透传（不走 String 摘要，channel/assertion 等既有字段摘要语义不变）。
- runner 侧 `AssertionRecord` 透传 `semantic?` → `TestRecord.assertions` → results.json → viewer `ViewerAssertion.semantic`；归因机制（spec 窗口切片）零改动。

### 9.28 查看器语义证据卡（「为什么失败」面）

- viewer 断言面由计数升级为断言行列表（channel Badge + pass/fail + expected/actual/时长）；语义断言行展开 `SemanticCard`（`data-testid="semantic-card"`）：verdict Badge（失败高亮 destructive）、confidence/screenshotTag/truncated Badge、parts 表（`semantic-parts`）、evidence 列表（`semantic-evidence`）、cid/scopePath 等摘要源。Cypress/Playwright 黑盒架构无法提供此面（超越项登记口径）。
- `buildSpecView` 内联通道携带 semantic 与 replay 面（沿 TR4 内联上限，超限 `consoleTruncated`/`networkTruncated` 标记既有语义）。

### 9.29 失败 spec 回放证据（DevSession 臂/停流）

- **因果链**：spec setup 期（page 就绪、driver 注入后、spec body 前）`page.evaluate(armSpecRecording)` 调 `__NOP_DEBUGGER_API__.startRecording()` 臂录制（无内核/录制面的页返回 false 如实不臂）；成功 spec 结束前 `stopRecording` 停流零采集；失败/超时 spec 在 runSingleSpec finally（page 存活窗口，sessionId 捕获同点）`stopRecording()` → session 交接 → `collectDiagnosticBundle`（仅计数 keyframes/cdpFrames/degraded，不携 base64）+ `replaySession`（steps + divergences[{step,path,expected,actual}]）。
- **截断上限（Decision 终值）**：steps ≤ `REPLAY_STEPS_CAP = 50`、divergences ≤ `REPLAY_DIVERGENCES_CAP = 20`，超限 `truncated: true`；薄/空会话如实呈报（steps=0/divergences 空，不虚构、不标 error）。
- 采集逻辑抽 `spec-replay.ts` helper 模块（表达式合同 + `summarizeReplay` 纯函数 + `parseRunHash`），runner.ts 不新增 oversized 命中。内核未附着的页 try/catch 降级为 sessionId-only（与 TR2 现行为一致）。

### 9.30 replayUrl：console 诊断锚方案

- `replayUrl = <consoleBaseUrl>/__flux_test__#/runs/<runId>`，`consoleBaseUrl` 由 console-server 注入 RunnerOptions（CLI 直跑无 console 时缺席，报告 viewer 渲染诚实注记「replayUrl 缺席：本次运行无 console 服务承载」）。M5 原生 replayer URL scheme 全仓未定稿——本轨以 console 锚填充预留字段，scheme 定稿后切换归 Deferred（留切换接口）。
- console 新增 `#/runs/<runId>` hash 路由（`parseRunHash` 协议：`#/runs/` 前缀 + 非空 runId，decodeURIComponent；其余 hash 返回 null）：冷启动与 hashchange 均引导（切 diagnostics tab + 打开 run detail）；`history.tsx` DiagnosticsPage 接 `initialRunId` 冷启动锚（既有占位链接即真通）。
- viewer 详情区渲染分歧表（步/路径/期望/实际，`replay-divergences`）+ 回放入口链接（`replay-link`）/ 诚实注记（`replay-note`）。

### 9.31 请求泳道（viewer Network 面升级）

- 纯消费 TR2 既有 `Network.responseReceived` 捕获数据（不新增采集）：按 `method + status` 分组泳道（`network-lane`，首现序稳定排序），方法 Badge + 状态码 Badge（2xx secondary / 3xx/4xx outline / 5xx destructive）+ 条目数 + URL 列表。
- 拦截帧泳道 declared out-of-scope（TR7 矩阵预登记）：测试后端 intercept 未交付（M6 属 nop-debugger 全栈网关且未与真实 Java 网关联调），roadmap 为条件子句口径。

## 10 白盒 trace 与诊断控制台（flux-native-trace-console，2026-11-29）

> 落点：plan `docs/plans/2026-11-29-wt1-whitebox-step-tree-plan.md`（WT1）。实现载体：`flux-test-driver/src/{kernel,locator}.ts`、`flux-test-server/src/{runner,gateway,reporters/html,reporters/viewer/{types,app}}.ts(x)`。

### 10.1 白盒步骤树

- **数据链**：内核事件树天然存在（nop-debugger `buildLogTree` 按 `parentEventId` 建树）；driver `startLogEmit` 1s tick 经 `queryEvents()` 读页内内核事件，`collectLogBatch` 每 tick ≤20 条限流（超出计 `dropped`），经 gateway WS `log.emit` 推流；runner `log.emit` handler 落 `commandEntries` → `buildCommandTree` 产出 `TestRecord.commands`（孤儿落根层、越窗残留归最后用例，TR1 语义不变）。
- **语义步字段集（Phase 1 勘察 Decision）**：内核 `NopDebugEvent` 无 `cid` 字段，可透传集为 `nodeId` / `actionType` / `rendererType` / `path`（加既有 `parentEventId`/`durationMs`）。driver `KernelEventView` 与 runner `CommandLogEntry`/`CommandLogNode`、viewer `ViewerCommand` 全链可选透传；**内核不产 cid 时节点如实无 cid（不虚构）**，旧内核事件逐字节兼容。
- **附着保障与降级口径**：driver `installFt` gateway 连接成功后在 open 帧补发 `test.result { phase:'attach', attached, gatewayConnected }`；runner 记录 spec 窗口附着状态，`SpecResult.kernelAttach = { attached, gatewayConnected, dropped }`（无 attach 帧如实记 false/false = degraded）。viewer spec 头渲染 `kernel-degraded` 注记（内核未附着时命令树缺失系未附着，非无操作）与 `dropped-badge`（dropped>0 时如实呈报，限流不静默丢）。
- **realInput 覆盖裁决（Phase 2，验证证据为先）**：真实 Chrome + playground dev server（`#/flux-basic` 路由，内核 exposeAutomationApi 附着 + gateway 接入）实测——CDP 可信坐标点击触发 flux action 管线的按钮（Submit Form）后页内 `queryEvents()` 新增 `action:start`/`error`/`notify:error` 事件（基线 36 → 40）；同一按钮合成 `element.click()` 对照产生**完全相同**的事件集（40 → 44）。**结论：已产生（无需注入）**——内核 instrumentation 在 action 管线层、与输入来源无关，CDP 可信输入不被歧视；未触发 action 的交互（导航按钮、输入框 fill）不产生内核事件，属命令树语义（动作步）之外，非覆盖缺陷。据裁决**不落 driver 注入**（注入会对每个 action click 双记）——`log.inject` 通道与 driver 端 `notifyLogInject` 按裁决移除，不进基线。
- **断言/语义卡挂接步骤节点（Phase 3）**：断言到达时刻归属「最近活跃命令 seq」（case 窗口内最后一条 `commandEntries.seq > seqStart` 的条目，记 `AssertionRecord.commandSeq`；无活跃步骤/无 ft.test 窗口 → 字段缺席 = spec 级，viewer 断言行标注 `spec 级` Badge）。节点状态推导：任一挂接断言失败 → `status:'fail'`，全部通过 → `'pass'`，无挂接 → 字段缺席（中性）；viewer 命令树节点行内呈现 verdict 徽标（fail destructive / pass secondary，`data-testid="command-status"`）+ 挂接断言计数 Badge + 详情展开复用 TR6 `AssertionRow`/`SemanticCard`（语义证据卡在节点详情可开）。

### 10.2 内核事件级录制增强（WT2，2026-11-29）

> 落点：plan `docs/plans/2026-11-29-wt2-kernel-event-recording-plan.md`（WT2）。实现载体：`nop-debugger/src/{recorder,session-bridge,protocol/types}.ts` + `protocol/dev-session.schema.json`、`flux-test-server/src/{spec-replay,runner}.ts`。

- **事件边界锚（缺陷 #7 缓解）**：recorder 在 `createRecorder` 内经 `store.subscribe` 挂接内核事件单点入口（`store.append`），录制臂（`recording=true` 首行守卫，零开销先例同 `recordAction`）时按 `event.id > lastAnchoredKernelEventId` 增量扫描 store 快照落 `SessionEventAnchor`（seq/at/kind/summary/kernelEventId + 可选 parentEventId/nodeId/actionType/rendererType/path——WT1 字段集，kind 透传全集、非 action 事件语义字段如实缺省）。store notify 为 microtask 批合且无载荷，id 增量扫描保证批合并不丢锚；`append` 的 disabled/paused 早退与 render:start 节流两侧（锚与 gateway `queryEvents()`）口径一致。锚 seq 为独立锚序列（不与 inputs seq 共享，避免扰动 recordDispatch checkpoint 步进），`start()` 以当时 store max id 划定 pre-arm 边界。无自动化动作分发的纯内核活动录制会话锚随内核活动增长（WT1 冒烟同型 fake-kernel 页实测 20 事件 → 20 锚）。
- **会话形态与兼容**：`DevSession` 新增可选 `eventAnchors?: SessionEventAnchor[]`（version 恒 1；frozen dev-session schema 追加 optional 属性、不入 required）——旧会话无字段仍过 schema 校验，`replaySession`/spec-replay 可选消费向后兼容。锚 summary 走既有 `redactData` 通道（键策略命中即掩码），exportedData 结构性不入锚。残余风险：极端突发超过 store maxEvents 环形缓冲时旧事件被逐出未锚。
- **覆盖率对齐（验收锚，反自证）**：`kernelEvents` 取 **gateway `log.emit` 对端累计 emitted+dropped**（runner spec window `commandEntries.length + dropped`），`anchors` 取会话锚序列（页内 buildSession 边界）；`spec-replay.summarizeCoverage` 纯函数两参分立，页内 store 自比对不作验收。输出 `coverage {kernelEvents, anchors, ratio, aligned}` 入 `SpecResult.diagnostics.replay`（失败 spec TR6 捕获路径合并）。容差 Decision：`COVERAGE_RATIO_TOLERANCE = 0.5`——gateway 自 driver attach 起推流全量 store 缓冲（含 pre-arm bootstrap 事件），受控边界（arm 先于内核活动）ratio=1，真实页面 ratio≥0.5 判 aligned；`kernelEvents=0 ∧ anchors>0` 恒不 aligned（独立源未见即不可自证）。对 roadmap 验收词「steps 覆盖率对齐内核事件数」的等价改写：steps 由自动化分发 `recordDispatch` 驱动，WT1 已证输入来源无关性，故以「锚覆盖率」操作化（显式声明，非沉默降维）。
- **clock.events 恒空处置（写入方案）**：fake-clock shim 为 replay-scoped（仅 `replaySession` 内 install），录制臂期间无 clock 活动是事实而非缺陷。recorder 新增可选 `getClockEvents` 依赖，session-bridge 以 replay 期间安装的 shim 实例（`activeReplayClock`）供给——录制窗口与 replay 重叠时 `buildSession` 写入 shim `getEvents()`（ClockEvent M0 口径原样），否则如实空数组。字段口径：`clock.events` = 「录制窗口内 fake-clock shim 调度事件」。
- **冒烟配方**：`_tmp/flux-wt2-smoke/rerun-smoke.sh`（绝对路径，冷启动自含）——①python3 静态伺服 `site/`（fake `__NOP_DEBUGGER_API__` 面：20 事件纯合成生产 + startRecording/stopRecording 返回带 eventAnchors 会话）；②`node packages/flux-test-server/dist/cli.js --spec specs/wt2-smoke.flux-spec.ts --base-url … --reporter html=…`（spec 体掷错走失败捕获路径）；③程序化断言（attach、replay 捕获、kernelEvents=anchors=20、ratio=1 aligned、degraded 页如实无 replay）→ `SMOKE_OVERALL PASS`。

### 10.3 cid→schema 代码帧（WT4，2026-11-29）

> 落点：plan `docs/plans/2026-11-29-wt4-cid-schema-codeframe-plan.md`（WT4）。实现载体：`nop-debugger/src/{schema-frame,controller-component-inspector,types}.ts` + `flux-test-driver/src/{types,expect}.ts` + `flux-test-server/src/{semantic.ts,reporters/viewer/{types,app}.tsx}`。

- **取数通道 Decision（复用既有桥，零新增索引、零编译器侵入）**：schema 帧出口取 `getHandleDebugData(cid).nodeInstance.templateNode`——`use-node-debug-data.ts` 已按 mounted cid 发布 `{nodeId, path: templatePath, rendererType, nodeInstance}`，controller `buildInspectResult` 消费同一 debugData 落 `NopComponentInspectResult.schemaFrame`（`NopSchemaFrameView`：`{cid, nodeId, rendererType, regionPath, schemaFragment, bindings?, truncated?}`）。**不新增 `schemaFrame?(cid)` 独立出口**——扩展既有 `inspectByCid` 面最小侵入（帧与 meta/props 同源同一致性，一次 evaluate 取全）。**反向索引不启用**：对抗核实结论 `CompiledCidState.byId` value 为 templateNodeId（编译期空间），与运行时 mounted cid（`allocateMountedCid` 挂载计数器）不相交，反演 byId 达不成 cid→schema；且 debugData 未覆盖（未挂载/内核降级）时 handle 亦无 template 链接可反查——如实缺席（`schemaFrame` 缺席不虚构），不落消费侧伪降级。
- **同空间对账证明（三通道一空间）**：`expect.cid` ↔ DOM `data-cid` ↔ `inspectByCid`/`getHandleDebugData` 同走 mounted cid 计数器空间，与编译期 templateNodeId 空间不相交。判别三环：①flux-react 单测（`debug-data-cid-reconciliation.test.tsx`）——`useNodeDebugData` 发布的 payload `nodeInstance.templateNode.schema` 与渲染用 raw schema 对象同一（identity），异 cid 查询如实 undefined；②nop-debugger 单测（`schema-frame.test.ts`）——`buildInspectResult` 经 registry debugData 落帧、未覆盖 cid 帧缺席；③真页冒烟（playground dev server + exposeAutomationApi，`_tmp/flux-wt4-smoke/specs/wt4-reconcile.flux-spec.ts`）——DOM `data-cid` → `expect.cid(cid).rendered()` → `semantic.schemaFrame` 携 `$schemaFrameHit` 命中标注，且 `inspectByCid` 通道与断言通道对同 cid 一致。
- **帧内容与截断口径（Decision 数值）**：`schemaFragment` = 命中节点 raw schema JSON（2 空格缩进），`$schemaFrameHit`（= templateNode.id ?? cid）**置于键序首位**以在截断后仍可判别命中；上限 `SCHEMA_FRAME_JSON_CAP = 4000` 字符（超限切片 + `truncated:true`），`bindings` 取命中节点自有字符串值含 `${` 的表达式（`key: expr` 形态），上限 `SCHEMA_FRAME_BINDING_CAP = 8`（超限同样 `truncated`）。截断沿 TR2 `truncated` 语义如实呈报（viewer `schema-frame-truncated` 徽标）。
- **报告链与降级链（三态）**：driver `expect.cid` 各断言在 inspect 解析时就地捕获 `semantic.schemaFrame`（TR6 semantic 通道扩展，`AssertResultPayload.semantic` 逐字透传，runner 零改动）→ viewer SemanticCard 渲染 schema 帧（`schema-frame`/`schema-frame-source`/`schema-frame-bindings` testid）。降级链：有 cid 有帧 → schema 帧为主；有 cid 无帧 → `schema-frame-absent`「schema 帧缺席（未挂载/内核降级）」如实注记；无 semantic → `non-render-tree-assertion`「非渲染树断言」徽标；spec 级行号帧（`codeFrame`）保留为 ErrorDetail 降级面，不删除既有能力。
- **错误重复渲染修复（roadmap 落后面④）**：`viewer/app.tsx` ErrorDetail 单一 owner 归 `error-message` pre——stack 首行等于 message 首行、或呈 `Error: <head>` / 运行器包裹 `FluxTestError: <head>` 形态（runner 错误 message 本身可内嵌首个 at 帧，故按首行比对）时剥除 stack 头行（`error-stack` testid 锚定回归判别）；非重复形态不误剥。
- **冒烟配方**：`_tmp/flux-wt4-smoke/rerun-smoke.sh`（绝对路径）——①fake kernel 页（inspectByCid 面：cid 7 带帧、cid 9 桥未覆盖、其余未解析）跑失败 spec（deliberate error 走失败捕获路径）；②playground dev server（`:5173`，`#/flux-basic`）真页对账 spec；③程序化断言 12 项（帧字段/命中标注/bindings/降级两态/无 semantic/错误落盘/报告内嵌帧载荷）→ `SMOKE_OVERALL PASS`。

### 10.4 trace viewer v1（WT3，2026-11-29）

> 落点：plan `docs/plans/2026-11-29-wt3-trace-viewer-v1-plan.md`（WT3）。实现载体：`flux-test-server/src/{trace,spec-replay,runner,artifacts}.ts` + `reporters/{html.ts,viewer/{trace-view,trace-viewer.tsx,types,app}}`。

- **会话落盘通道（Node 侧）**：失败/超时 spec 的 TR6 采集点扩展——`replayCaptureExpression` 在 stopRecording → collectDiagnosticBundle → replaySession 后把**全量 DevSession** 随 evaluate 返回（redaction 已在页内 `redactData` 完成，Node 侧不二次脱敏，payload 携 `redaction` 声明行记录该前提），runner 落 `<base>.session.json` 入 run dir 并登记 `artifacts.session`。体积上限 Decision：`TRACE_ANCHORS_CAP=1000 / TRACE_CHECKPOINTS_CAP=200 / TRACE_ENV_FRAMES_CAP=50 / TRACE_INPUTS_CAP=500 / TRACE_LOGS_CAP=100`，超限 `session.truncated:true`（TR2 截断语义）。成功 spec 零采集（TR6 先例「臂了即停」自然延伸；trace 面价值主场景为失败诊断，体积/信噪比理由在案 Deferred）。
- **帧落盘链（TR2→TR4 哲学延续）**：失败 spec 的 screencast base64 解码为 `artifacts/<base>.frame-<n>.jpeg` 文件 + 引用清单（帧→文件名→at→kind）入 session.json `frames`；解码上限 `TRACE_FRAME_DECODE_CAP=200`（screencast 本体沿 TR2 600 帧/32MB cap），超限 `framesTruncated:true`、其余留在 video.json。html reporter 帧图一律 `artifacts/` 相对引用，不内联。
- **帧↔锚对齐 Decision（纯函数 `trace.ts::alignFramesToAnchors`）**：帧 `at` 为 epoch ms、锚 `at` 为相对录制起点 ms，基准换算 `anchorAbs = clock.origin + anchor.at`；每帧覆盖区间 `[at, nextAt)`（末帧开区间至 ∞）；每锚命中唯一帧或如实「无帧」（早于首帧/无帧通道），共帧时帧侧标注覆盖事件数与区间（稀疏帧共帧语义显式呈现）。
- **补帧双通道取舍 Decision**：选定 **runner 侧 Node `captureScreenshot` 失败边界补帧**——既有 failed.png 失败单帧复用为失败边界帧（frame index `kind:'failure-boundary'`，零新增页面往返，最小侵入）；页内 cdp-channel hook 接线通道归 Deferred（注册入口在 nop-debugger controller.ts，该文件处于无关 mmr m5 在途脏集）。通道生效判别 = frame index 含 failure-boundary 条目且失败 spec 独有（单测 + 冒烟双判别）。真实 Chrome headless=new 实证：screencast 抽稀（everyNthFrame 4）下合成点击 ≥6 次方产 1 帧——稀疏帧事实由披露条款显式呈报。
- **checkpoint 密度裁决**：**维持每 5 自动化步**（唯一触发点 session-bridge `step % 5`，仅自动化 dispatch 驱动；页内 recorder 属 nop-debugger 面，本 plan 不触碰在途脏包）+ 无 checkpoint 步空态披露入面板；失败落盘通道内每步捕获归 Deferred。scope diff 口径 = **相邻 checkpoint 间 pathHashes 差集**（`diffAdjacentCheckpoints` 纯函数，added/removed/changed 三态，`scope::path` 键直读）。
- **锚→why 关联 Decision**：锚无 cid 字段——关联通道走报告内静态反查：断言 `semantic.why`+`semantic.cid`+`commandSeq` → WT1 命令节点 `nodeId` → 锚 `nodeId` 匹配（`buildNodeIdWhyIndex` 纯函数）；无桥接的锚如实降级「该锚无 cid 关联，why 不可用」并计入披露条款。运行时 `why?(cid)` 动态反查通道不做（报告为自包含静态产物）。
- **viewer 面板（新模块 `trace-viewer.tsx`，app.tsx 仅 +3 行接线）**：时间轴（锚树 parentEventId 嵌套 + 前进/后退步进 + 点选 scrubbing）、帧泳道（artifacts 相对引用 img + 共帧标注 + 无帧如实 + 边界帧 Badge）、scope diff 面板（相邻 checkpoint 变化路径列表 + 密度事实空态）、why 侧栏（随步联动/降级）、分歧步高亮（divergence step → inputs at → `nearestAnchorSeq` 锚标红）；能力边界披露条款四句固定注记（像素级任意检视放弃/稀疏帧共帧/语义补偿/无 checkpoint 步空态说明），DOM testid 全预置（hydrate 判别套件）。轻数据内联 caps：anchors 300/checkpoints 50/inputs 300（超限 `inlineTruncated` 徽标）。
- **冒烟配方**：`_tmp/flux-wt3-smoke/rerun-smoke.sh`（绝对路径，冷启动自含）——①python3 静态伺服 `site/`（fake `__NOP_DEBUGGER_API__` 面：20 事件 + 全量 session〔checkpoints/inputs〕+ replaySession 报 step 2 分歧；端口 4640）；②`node packages/flux-test-server/dist/cli.js --spec specs/wt3-smoke.flux-spec.ts --base-url … --reporter html=… --video`（spec 体 6 次点击产真实 screencast 帧 + 掷错走失败捕获路径）；③程序化断言 28 项（attach、replay 分歧、session.json 锚/checkpoint/帧索引含 failure-boundary、帧文件在盘、报告 trace 轻数据内联、帧↔锚对齐复算 ≥1 锚命中、artifacts 拷贝、披露条款四句〔bundle 内 \uXXXX 转义形态兼容〕）→ `SMOKE_OVERALL PASS`。

### 10.5 交互式诊断控制台核心（WT5，2026-11-29）

> 落点：plan `docs/plans/2026-11-29-wt5-diagnostic-console-core-plan.md`（WT5）。实现载体：`flux-test-server/src/{command-tree,gateway,console-server}.ts` + `console/{step-tree.tsx,app.tsx,history.tsx}` + `{build-console.mjs,build-report-viewer.mjs}`。

- **onRequest 单槽冲突与 mux 裁决（强制 Decision 门槛）**：基线对抗核实在案——`gateway.onRequest` 单槽（二次注册静默覆盖）且 runner 按 run 重注册，console-server 启动时注册会被首次 spec run 覆盖。裁决：**扩展 gateway 支持 method-prefix 多 handler**（`onRequestPrefix(prefix, handler)`，最长前缀优先；`onRequest` 语义不变，继续作为 fallback 单槽供 runner 按 run 重注册——runner 调用位零改动）。未覆盖路径兜底回包：无任何匹配 handler 时错误帧 `no request handler registered`（与原单槽缺席行为一致）。分发实现为 `Promise.resolve().then(dispatchRequest)` 链（同步 throw 转链上拒绝，错误帧行为不变）。交错判别（同一活跃 run 内 `input.*` 与 `console.command.*` 互不互扰 + fallback 重注册不 clobber prefix handler）落 `gateway.test.ts` / `console-server-wt5.test.ts` 双层单测钉死。**failure-path 补充（closure audit R1 修复轮）**：console-server 两处 `void startRun` 挂 `reportRunFailure`——runOne 拒绝（浏览器/launch 失败）经既有 notify 通道推 `console.run.failed {spec,message}`，app 侧消费为 error badge（非破坏性新 notify 事件）。
- **树构建共享面 Decision**：单一 owner = `command-tree.ts`（`CommandLogEntry`/`CommandLogNode` 类型 + `buildCommandTree` 纯函数 + `toCommandNode`）。共享面限定为 parent/根解析纯函数（孤儿落根层）；两种消费模式显式分立不强行合一——runner 窗口关闭时全量重建（`buildCommandTree`），console 侧 `step-tree.tsx` 增量插入（锚到达即插入、`attachAssertion` 绑定最近 seq、断言计数/status 推导镜像 runner `deriveCommandStatuses` 语义：任一 fail → fail、全 pass → pass、无挂接缺席）。runner.ts 净减约 50 行。
- **console.assert 转发口径 Decision**：`assert.result` 订阅 → `console.assert` 原样转发（`{targetId, payload}` 信封，沿 `console.log` 先例）；payload 逐字透传不裁剪（断言计数挂接所需最小字段 = `passed` + 归属锚由 console 侧自持 `lastSeq` 推导，非 runner 派生 `commandSeq`——console 流内断言早于首条命令到达时如实 spec 级不挂接，与 runner 口径一致）。gateway `on()` 为 EventEmitter 多播，runner/console 双消费者共存零改动。
- **console.command 协议 Decision**：request-frame 方法集 `console.command.rerun {spec}` → `{started:true}` / 错误帧（`bad-spec` / `run-in-progress` / 未知方法具名）；`console.command.status` → `{running:false}` / `{running:true, spec}`。仅 console 预留 peer（`__console__`）可调用，其他 peer 回 `reserved for the console peer` 错误帧。rerun 复用 `startRun` 单飞语义（与 HTTP `/api/run` 同一 `running` 闸门）；HTTP 端点保留兼容。**已知面（非缺陷，记录）**：gateway peers map 按 targetId 键——第二个 `__console__` 连接会顶替页面 UI 的 peer 槽位（关闭后两 socket 均不在册），冒烟脚本据此把裸 WS 探针排到用例序列末尾。
- **Tailwind 管线 ESM/CJS 处置 Decision**：`build-console.mjs`（纯 ESM）经 `createRequire(repoRoot/package.json)` 消费 CJS `tailwindcss` + `require.resolve('tailwindcss/index.css')`——`build-report-viewer.mjs` 同款先例（其本身亦为 ESM .mjs）。产出 `dist/console.css`，console-server 经 `/__flux_test__/console.css` 伺服（dist 布局相邻文件优先、vitest src 布局回退 `../dist/console.css`），shell `<link>` 注入。**en-route 陷阱（记录）**：`compile()` 输入 CSS 中的 `//` 行注释是非法 CSS，`@theme` 块被静默忽略（shadcn 语义 token 工具类 `bg-background` 等整族缺席、无报错）——改 `/* */` 后 51KB→55KB、token 工具类全量生成。`@theme` 映射 `--color-*: hsl(var(--*))` 引用 shell `:root` 运行时值（playground styles.css 先例）；暗色 token 调色板单一 owner 为 shell `CONSOLE_TOKEN_CSS` 块，组件标记零硬编码 hex。
- **样式迁移**：app.tsx/history.tsx inline style → Tailwind 工具类（`bg-background`/`text-foreground`/`border-border` token 族），`@nop-chaos/ui` 控件沿用（Badge/Button/ScrollArea/Separator，无裸 button/select/textarea/label）。app.tsx 222→256 行、history.tsx 221 行、console-server.ts 359→420 行（均 <500 WARN 线）；console-server.test.ts WT5 判别面拆独立 `console-server-wt5.test.ts`（512+204，防 700 MUST 线新增红）。
- **冒烟配方**：`_tmp/flux-wt5-smoke/rerun-smoke.sh`（绝对路径，冷启动自含）——①`build:console`（bundle+css）；②python3 静态伺服 `site/`（fake `__NOP_DEBUGGER_API__` 面：6 事件 parentEventId 链 + 语义字段 + inspectByCid 两态）；③`node packages/flux-test-server/dist/cli.js --open --dir specs/ --base-url … --runs-dir …`；④`ui-assert.mjs`（playwright-core，19 项程序化断言：WS 重跑起跑/run-state、HTTP+WS 双通道 409 单飞、live 树 6 节点嵌套/语义字段/断言挂接/fail status、run.finished 推回 UI、迁移面零 inline style/color-in-style-attr、wrapper bg 与 badge token 背景 computed style 均非透明〔类来源〕、hash 路由非回归）→ `SMOKE_OVERALL PASS`。裸 WS 探针置于序列末尾（peers map 顶替面）。环境注意：高负载带（load 50+）下 cli 冷启导入可 starving 数十秒——配方循环轮询 console URL 至 120s 预算。

### 10.6 语义探针与反应面（WT6，2026-11-30）

> 落点：plan `docs/plans/2026-11-29-wt6-semantic-probe-reaction-plan.md`（WT6）。实现载体：`nop-debugger/src/{types,automation,controller}.ts`（三处链）+ `flux-test-server/src/{probe.ts,runner.ts}` + `console/{probe-panel.tsx,scope-diff.tsx,app.tsx,history.tsx}`。

- **api 面补齐（唯一真缺口）**：对抗核实在案——`explainNodeValue`/`explainNodeMeta` 已在页内 automation api 面（types.ts + controller.ts 构建/接线），探针缺的只是传输分支；真缺口仅 `reactionSnapshot`。三处链补齐：types.ts `reactionSnapshot?(): Promise<ReactionRegistryDebugSnapshot>`（复用 flux-core `ReactionRegistryDebugSnapshot`，含 queued/running 全字段）→ automation.ts 显式输入映射（方法到不了 `__NOP_DEBUGGER_API__` 的缺口就是缺这行）→ controller.ts 挂载 `runtime?.getReactionDebugSnapshot?.() ?? { reactions: [] }`（持 getRuntime 闭包，无 runtime 如实回空注册表，不悬挂不伪造）。
- **探针传输 Decision（协议与路由）**：方法集 `probe.why {cid}` / `probe.expect {cid, kind: 'why'|'why-part'|'why-evidence', expected, part?}`（镜像 driver `expect.cid().why()` 三语义，Node 侧对 why 应答判定 ok/detail）／`probe.explainValue {cid, expression}`／`probe.explainMeta {cid, field: 'visible'|'disabled'}`（field 越界 fail-closed 具名错误）／`probe.reactions {}`／`probe.dependencyImpact {path}`；应答信封 `{ probe, cid?, field?, path?, result | ok/detail }`。**路由**：`probe.*` 不注册 prefix handler——刻意骑 runner fallback `onRequest` 单槽（探针需要 `activePage`，仅 run 存续期在册；WT5 `console.command.*` prefix mux 分发在前不受影响），与 `input.*`/`bridge.*` 同槽共存，交错判别落单测。evaluate 表达式为 fail-closed IIFE（`__NOP_DEBUGGER_API__` 缺席如实 throw `kernel-not-attached`），超时 8s（gateway 10s 预算之下）。探针为交互面：不进 results.json、不进报告。
- **scope diff 控制台承接 Decision（批形态）**：组件复用路径取**控制台侧轻渲染**——`console/scope-diff.tsx` 直接消费 trace.ts 纯函数（`toTraceCheckpoints` + `diffAdjacentCheckpoints`，同一 `CheckpointTransition` 形态），不抽 viewer 共享组件（viewer TracePanel 是重交互面，控制台只需列表；抽共享将把 viewer 的交互状态机拖进 bundle）。数据链：失败 spec `<base>.session.json`（`sanitizeSpecBase` 客户端侧镜像，artifacts.ts 为 Node 侧 owner 不可入 bundle）经既有 `GET /api/runs/:id/artifacts/:name` 拉取 → transitions 列表渲染（path:added/changed/removed 徽标）。降级形态如实：404 → 「session.json 缺失（仅失败/超时 spec 采集 trace 负载，或内核未附着）」、checkpoints 空 → 锚密度提示、解析失败 → 具名 error 态。
- **WT5 契约对齐核对（executor 开工核对结论）**：WT5 已交付且与 plan 引用一致——`onRequestPrefix` 最长前缀优先 + fallback 单槽（gateway.ts dispatchRequest）、`console.command.*` reserved-peer 校验、console WS request-frame 客户端（app.tsx `sendCommand`）全部在案；探针通道直接复用 `sendCommand('probe.*', …)`，零 WT5 协议出入，无对齐勘误。
- **判别落点**：probe 通道 8 例（`probe.test.ts`：why/expect 三语义/explain 两签名/field 守卫/reactions+impact 透传/无页与无内核降级/未知方法/input×probe×console.command 交错）；面板 8 例（`probe-panel.test.tsx` 4 例 + `scope-diff.test.tsx` 4 例）；reactionSnapshot 三处链 3 例（`wt6-reaction-snapshot.test.ts`）。冒烟：`_tmp/flux-wt6-smoke/rerun-smoke.sh`（绝对路径冷启动）——①build:console；②静态伺服 fake kernel 页（全探针面）；③console-server 真实 Chrome run（spec 故意失败以触发 session.json 采集）；④probe-assert.mjs：pre-run 降级错误帧、mid-run 六方法 WS 回包判别、未知方法/field 守卫、UI reactions 表（fireCount/disposed）与 why 卡渲染、run 落史 + artifacts 端点可达、scope-diff 面板渲染（transitions 或如实 missing 态）→ `SMOKE_OVERALL PASS`。

### 10.7 统一设计系统 pass（WT7，2026-11-30）

> 落点：plan `docs/plans/2026-11-29-wt7-design-system-pass-plan.md`（WT7）。实现载体：`flux-test-server/src/theme/tokens.css`（新建单源）+ `build-{console,report-viewer}.mjs`（双管线注入）+ `console-server.ts`（shell 瘦身）+ `reporters/viewer/{app.tsx,spec-panels.tsx(新拆),history-panel.tsx(新拆),trace-viewer.tsx,hydrate.tsx}` + `console/{app.tsx,flake-panel.tsx}`。

- **单一 token 源 Decision**：`src/theme/tokens.css` 为唯一定义点（light+dark 全 shadcn HSL 套 + sidebar/chart/radius），以字符串拼接进两构建管线的 Tailwind `compile()` 输入（`@import 'tailwindcss'` 之后）——非 candidates 追加、非 html 内联。dark 块沿 WT5 `CONSOLE_TOKEN_CSS` 调色板（控制台延续），light 块镜像 `@nop-chaos/theme-tokens` `:root` 回退值。修复中心缺口：viewer dist css 此前无任何 HSL 变量，`bg-muted`/`text-muted-foreground` 解析为 undefined——现两 dist css 均含 token 块（程序化判别：dual-pipeline grep + 真实浏览器 getComputedStyle）。
- **主题机制 Decision**：`[data-mode='dark']` 为主、`.dark` 为双形态别名（沿 ui/playground 现状取 data-mode 为主）；console shell 硬编码 `data-mode="dark"` 冷启动（控制台延续），viewer 默认 light（prerender 确定性）+ localStorage 覆盖 + `prefers-color-scheme` 初值（系统偏好**变更自动跟随**仍 Deferred，watch-only）。`color-scheme` 随块同步（原生控件/滚动条不再钉死）。
- **viewer app.tsx 拆分（触碰即拆规则执行）**：699→226 行；具名 panel 模块 `spec-panels.tsx`（SpecDetail/ErrorDetail/CommandTree/SemanticCard/AssertionRow/Replay/Network/Artifact/CopyButton + status helpers，439 行）与 `history-panel.tsx`（114 行）拆出；hydrate 缺数据面改 `ViewerLoading` skeleton（testid `viewer-loading`）。
- **键盘导航面**：viewer `/` 聚焦搜索、Enter/Space 行下钻（`role="button"`+`aria-expanded`）、Escape 返回列表、trace 时间轴 ←/→ 步进（`role="group"`+`tabIndex`，复用既有 step 按钮通道）；console 结果详情 Escape 收起；`focus-visible` ring 接线。空/加载态 testid 补齐（console-specs/results/commandlog-empty、console-flake-loading/-empty、console-trend-series-empty、console-failure-top-empty）。
- **flake-panel 整文件迁移**：26 处 `style={{}}` + 4 处硬编码 hex（`#2a2d31`/`#1d2023`→border/bg-muted token、`#ef4444`/`#22c55e`→destructive/primary）全清；保留动态 width inline（序列条百分比，与 viewer 同口径豁免）。
- **过渡动画**：`flux-fade-in`/`flux-panel-transition` opt-in 类定义在 tokens.css，`@media (prefers-reduced-motion: no-preference)` 硬降级（真实浏览器 emulateMedia 判别 `flux-fade-in`→`none`）。
- **判别落点**：组件/DOM 断言 `wt7-keyboard-theme.test.tsx`（键盘逐键 + 主题 DOM 机制 + skeleton + 过渡类）；token **值**判别走真实浏览器通道（happy-dom CSS 自定义属性解析不完整，不作 token 判据）：`_tmp/flux-wt7-smoke/rerun-smoke.sh`（绝对路径冷启动一键复跑）——①双管线构建判别（两 dist css 含 token 块 + prefers-reduced-motion）；②viewer 静态报告生成（gen-viewer-report.mjs，含 command tree/console/network artifacts + trend/flake history）；③console-server 真实 Chrome（WT5 smoke site/specs 复用跑 live tree）；④ui-assert.mjs：dark/light computed 值翻转、color-scheme 同步、`/`-Enter-Escape 键盘 DOM 判别、console 空/加载 testid、inline hex 审计清零、reduced-motion 降级、同脚本产出 `_tmp/wt7-shots/` 13 场景 dark+light 截屏包与 probes.json → `SMOKE_OVERALL PASS` 20/20。美学评分表模板落 WT8 冻结草案 `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（WT7 起草、WT8 冻结）；美学裁决人工门禁在 WT8 合闸。

### 10.8 像素层回放增强（WT9，2026-11-30）

开关式 DOM 快照回放 + 双档补帧（plan `docs/plans/2026-11-30-wt9-pixel-replay-enhancement-plan.md`）：

- **开关面**（默认全关，零采集）：`--capture-dom-snapshots` + `--snapshot-density sampled|per-anchor` + `--frame-strategy off|mutation|every-event`（`RunnerOptions` 同名，console-server 直通 CLI）。采样密度默认首锚 + 每 5 锚 + 末锚强制。
- **采集通道**：采样锚上调 `Page.captureSnapshot`（MHTML——`DOM.captureSnapshot` 在真实 Chrome 不存在，实测裁决）+ `Accessibility.getFullAXTree` 双产物（`<base>.dom-<seq>.mhtml` / `.ax-<seq>.json`），双索引入 `<base>.session.json`（`domSnapshots` + `domTruncated`/`domSkippedOversize` 如实链）；c 档 `dom.mutated` gateway 事件（driver `installFt` 臂 MutationObserver，150ms 去抖）→ runner 单一时钟基关联（screencast 帧到达 ≥ mutation-700ms 即不补帧；去抖 250ms / 最小间隔 1000ms）→ `Page.captureScreenshot` 补帧；b 档逐锚强制帧。
- **caps**：快照 20 份/锚（单份 2MB 超限 skip 计数）、mutation 补帧 40 帧/512KB，truncated/missingArtifacts 沿 TR2 语义。
- **体积实测**（8s 激变页、18 内核锚）：DOM 快照 1.7 KB、AXTree 21.1 KB 均值；10 事件 spec 采样档 ≈91 KB；c 档补帧 15.1 KB/帧（7 帧/8s）；b 档 15.4 KB/帧（10 事件 ≈154 KB）。
- **viewer 回放页签**（`reporters/viewer/dom-replay.tsx`，spec-panels 挂线）：`sandbox="allow-same-origin"`（显式排除 allow-scripts）iframe；资源解析 = client-side MHTML 解档（boundary → text/html 分节 quoted-printable 解码 → srcdoc），外链资源按 Content-Location 绝对 URL，离线/file:// 如实降级；事后检视 = 父文档向快照文档注入 same-origin 监听（iframe 区域指针事件不冒泡父文档——合成 mousemove 高亮 overlay + `contentDocument.elementFromPoint` 点击选中）、scrollTop 切换恢复（load 时重放）、AXTree 面板 focused 标注（真实 headless 采集无 OS focus → focused 如实缺席，渲染路径由 fixture 验证）、Before/After 相邻锚双栏（PW 参考形态）、无快照如实降级。
- **协议**：WT8 复测协议 rev.2 增补 flux-only 场景 s14/s15（开关判别），MANIFEST 重算；gate 阈值与可比性矩阵不变。

### 10.9 报告/控制台美学对标精修（WT10，2026-11-30）

需求方 §4g 实机裁定不达标后的系统性打磨（plan `docs/plans/2026-11-30-wt10-visual-parity-polish-plan.md`，§Design Spec 具体规格为绑定值，双审查员共识 pass 后由独立 executor 执行）：

- **页面容器系统**：viewer 内容列 `max-w-[1080px] mx-auto`；summary/列表/详情收进 `rounded-lg border bg-card` 分组卡片（4/8/12/16/24 间距节奏）。
- **排版字阶**：tokens.css 5 级变量 + `flux-type-*` 类（页标题 1.5rem semibold / 区块 1rem / 正文 0.875rem / meta 0.75rem / 代码 0.8125rem mono）。
- **状态四色**：`--status-pass/fail/timeout/flaky`（emerald-500/red-500 系/amber/violet，light+dark 双值）→ `@theme` 语义色；行左缘 3px 色条 + 12% 色底徽标；✓✕ 判定标记走 CSS `::before`（DOM 文本 verbatim——hydrate.test.tsx:343 `toBe('fail')` 具名看守约束）。
- **summary 统计卡行**：exit/通过率/failed（failed>0 强调色）/duration 四卡网格（`data-testid="stat-grid"`）。
- **spec 列表**：卡片化 + `flux-row-hover`（bg-muted/50 + 120ms，纯 CSS :hover）+ 断言/tag 徽标化 + 行密度紧凑。
- **页签/过滤器分级**：`flux-tab-trigger[data-active]` / `flux-chip[data-tier]`（active 实底/ghost + 计数徽标），tier 由确定性 prerender 状态推导，水合零 mismatch。
- **错误块深度**：code frame 行号（muted）+ 当前行 `>` 高亮（timeout 色）；错误消息 `locator(...)` 内联红 span（纯函数 of 消息串）；断言行 expected 绿/received 红内联 span；call log 缩进 + 连续重复行淡显 60% + 「N ×」计数徽标 + error 级行红。
- **命令树**：比例时长条（4px，amber 三档 ramp，宽度∝duration，`command-duration-bar` 判别断言宽度比例 25%/100%）+ 右对齐 mono 时长 + ✓✕ 色徽标 13px；CommandTree/AssertionRow 预登记抽取为 `command-tree-panel.tsx`（spec-panels 442→远低于 500 门；语义卡仍单源 spec-panels，经 `semanticSlot` 注入避免模块环）。
- **图表**：`sparkline.tsx` 纯 SVG 趋势迷你图（无图表库，Non-Goal 保持）+ flake 率四档色类（`flakeRateTier`：0/1/2/3 → pass/violet/amber/fail）；console flake-panel 复用。
- **空态统一组件**：`empty-state.tsx`（居中 64px 留白 + 主说明 + 「原因详情」折叠），trace 缺席/无锚、DOM 快照缺席三处落位（testid 保持：trace-empty/dom-replay-absent）。
- **trace/console**：锚 lane kind 四色标记（`flux-anchor-kind[data-kind]`）；console 步骤树 ✓✕ 色徽标 + 时长条复用（StepTreeView 求全树 max 归一）。
- **判别面**：`wt10-visual-structure.test.tsx` 15 用例（容器 1080/卡片/stat 网格/色条/徽标色阶/chip tier/时长条宽度比例/内联着色/call log 淡显+计数/sparkline SVG/flake 四档/空态折叠/水合零 mismatch 富载荷端到端）；具名看守 hydrate.test.tsx:55-67/:145-152/:227/:333-349、wt7-keyboard-theme.test.tsx:140-141 全绿。前后对照包 `_tmp/wt10-shots/`（13 scene after + pw-cy-reference 并置）；美学终裁留需求方实机复看。
