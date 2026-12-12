# arm11 MV 真机复测报告（2026-12-12）

- 执行角色：arm11 轮 MV（真机复测）执行 agent，独立会话，独占环境。
- 范围：arm11 R1–R7 修复面的真机（浏览器实操作证）复测 + P1-MA3.3-002 悬案裁决。
- 边界：不修改代码 / roadmap / arm11-index；截图与探针产物保留在 `_tmp/arm11-mv/`。
- 取证纪律：全部结论以程序化读数（`evaluate` computed style / DOM 计数 / fetch 钩子 / performance entries）为准；dark 模式经页面显式「模式」combobox（P-2）设定后回读。

## Env-note

- 日期：2026-12-12，时间戳锚点 2026-12-12T14:45:59+0800（中途项，全程约 14:20–15:05 +0800）。
- playground dev server：`pnpm dev` @ `http://localhost:5178/`（VITE v8.3.0，strictPort 5178，会话独占）。
- 浏览器：ZCode in-app browser（IAB，1280×720），单 tab 会话内依次复测各路由。
- 并发：复测期间无其它重负载；R7 e2e 单跑尝试在浏览器复测项全部完成后启动（见 §6）。
- 探针产物：`_tmp/arm11-mv/dev-server.log`、`_tmp/arm11-mv/e2e-calendar-demo*.log`（保留）。

## 逐项结论总表

| #   | 复测项                                                  | 结论                                |
| --- | ------------------------------------------------------- | ----------------------------------- |
| 1   | R4 cal 全族 dark（booking/confirm/success）+ light 抽查 | PASS（2 条次要注记）                |
| 2   | R5 Dialog×Drawer Esc 栈仲裁                             | PASS（真机 + 单测钉双证据）         |
| 3   | P1-MA3.3-002 悬案裁决                                   | 已裁决：转关闭（归因成立），详见 §3 |
| 4   | R1 AI 对话 happy path                                   | PASS                                |
| 5   | R3 doc-hitl-inbox 对话框开关 3 轮                       | PASS                                |
| 6   | R7 calendar e2e 单跑尝试                                | 见 §6                               |

## 1. R4 cal 全族 dark 复测 — PASS

方法：逐路由进入 `#/complex-pages/cal-{booking,confirm,success}`，经页面「模式」combobox 显式切 `dark` 后 `evaluate` 回读 `.cal-root` computed style；亮度/对比度按 WCAG 相对亮度公式程序计算（对含 alpha/oklab 背景向上合成有效底色）。

- **cal-booking（dark）**：`.cal-root` backgroundColor = `rgb(15, 23, 42)`（非 255 白）；正文对比度抽读 40 个可见文本节点：主要文本 `rgb(226,232,240)`/`rgb(248,250,252)` on `rgb(15,23,42)` = **14.48–17.06:1**，次要 meta `rgb(148,163,184)` = **5.71–6.96:1**，全部 ≥4.5。边框可见色板：`rgb(41,56,81)` ×43 处、`rgb(51,65,85)`、`rgb(30,41,59)`（均为 dark slate 可见描边）。
  - 注记 A（非阻塞）：时长 tabs 未选中态按钮文字 `rgb(107,114,128)` on dark = 3.69:1（选中态为亮底深字，正常）；属 tab 控件的禁用/未选样式，非正文。
- **cal-confirm（dark）**：rootBg 同为 `rgb(15,23,42)`，rootColor `rgb(226,232,240)`；30 个文本节点中仅 1 条 <4.5：「未填写」占位值 `rgb(100,116,139)` = 3.75:1 —— 为空值占位（placeholder 语义）次要信息，注记 B（非阻塞）。边框含 `rgb(41,56,81)`、`rgb(51,65,85)`、`rgb(185,28,28)`（风险描边）。
- **cal-success（dark）**：rootBg `rgb(15,23,42)`；minRatio = **6.96:1**，badTexts = 0，边框 `rgb(251,191,36)`（成功金）+ `rgb(51,65,85)`。全绿。
- **light 回归抽查（cal-booking）**：切回 `light` 后 rootBg = `rgb(255,255,255)`、rootColor `rgb(55,65,81)`，minRatio 4.39:1（现存 muted 小字，与 R4 前基线一致，未见回归）。

结论：R4 dark token 修复在三个 cal 页面全部生效，无 255 白底、正文对比度全部 ≥4.5（两条占位/未选控件注记不构成阻塞）、边框可见；light 无回归。

## 2. R5 Dialog×Drawer Esc 栈仲裁 — PASS（真机组合页达成）

真机 surface：`#/complex-pages/ai-approval-trail`（行点击 openDrawer 详情 + drawer 内「驳回」打开意见必填 dialog —— 天然 Dialog×Drawer 组合页，无需构造）。

程序化读数（`[role="dialog"]` 计数 + 页面内真实点击/Escape 派发）：

1. 点击 APT-0001 行 → drawer 打开：`[role="dialog"]` = 1（marker `drawer-popup`）。
2. drawer 内点击「驳回」→ 叠加 dialog：计数 = 2。
3. Esc → 计数 = **1**（dialog 关，drawer 保持在上）。
4. 再次 Esc → 计数 = **0**（drawer 关）。

即 Esc 精确命中栈顶、逐层退出，与 R5 修复语义（kind 无关 topmost 计算 + DrawerView `isTopmost`/`shouldClose`/`modal` 接线）一致；drawer 在上时对 drawer 下方的 dialog 未见误关（第 3 步计数稳定为 1）。

反向序（dialog 在上开 drawer）在本页无现成操作路径；该分支由单测契约钉覆盖：`packages/flux-react/src/__tests__/dialog-host-close-behavior.test.tsx` describe「DialogHost mixed Dialog×Drawer stack arbitration (AR10-01 / R5)」含 4 条用例（drawer 栈顶 Esc 关 drawer / dialog 栈顶 Esc 关 dialog / 非栈顶 outside-press 不关 / close-press 直调不受仲裁）。证据组合：真机主路径 PASS + 单测钉 4 用例，判定 PASS。

## 3. P1-MA3.3-002 悬案裁决 — 已裁决：转关闭（归因成立，非运行时 bug）

页面：`#/complex-pages/mes-andon-material`。MA3.3 报告称两次 reload 恒 0 卡；R3 复核未复现归因。本轮独占环境复测与源码级归因如下。

### 复现读数（两次独立进入，间隔 >30s）

| 轮次 | 进入方式                       | 任务卡数 | console 错误                                                   | 网络请求（/r/ReplMes\_\_\*）                                |
| ---- | ------------------------------ | -------- | -------------------------------------------------------------- | ----------------------------------------------------------- |
| 1    | 直接 goto                      | 0        | 0（console.error/warn/error 事件/unhandledrejection 钩子全空） | **0 次**（performance resource entries + fetch 钩子均为空） |
| 2    | SPA 离开再进入（钩子全程在线） | 0        | 0                                                              | **0 次**（fetch 钩子记录为空）                              |
| 3    | 整页 reload（追加验证）        | 0        | —                                                              | —                                                           |

三次进入均为 0 卡且**页面从未发起任何 `/r/ReplMes__andonFindPage` 请求**——即不是「请求失败」而是「根本没有初始请求」。

### 归因（源码级，决定性）

- 页面 schema（`apps/playground/src/complex-pages/page-schemas/mes-andon-material.json`）中 `andonItems` **只**有两个写入点：
  - `pull-refresh` 的 `onRefresh`（ajax `andonFindPage?page=1` → setValues 重置 accumulator）；
  - `infinite-scroll` 的 `onLoadMore`（CONCAT append），且 `immediateCheck: false`。
- schema 无任何 init fetch / initApi / PAGE_DATA 初始通道。因此**首帧空载是 schema 的确定性设计初始态**，与运行环境无关，任何次数 reload 都必然 0 卡——MA3.3 的「恒 0 卡」读数是真实的，但语义是「未做下拉手势前的空态」而非数据链路故障。
- 该流程与 e2e 权威口径一致：`tests/e2e/flux/replication-mes-andon-material.flux-spec.ts` 交互①即为「pull-refresh 手势 → andonFindPage 计数 +1 + 列表重置」，交互②滚动翻页 10→20→26。

### 数据源健康验证（真机，非离线推断）

在真实页面通过合成 TouchEvent 驱动一次 pull-refresh 手势：

- fetch 钩子捕获 `/r/ReplMes__andonFindPage?page=1&pageSize=10`；
- 任务卡 0 → **10 行**，行标题如「缺料叫料 · AOI-02 检测站 · L1 · 待响应」「设备异常 · CNC-05 加工中心 · L2 · 待响应」；
- countdown 实时走秒（「17:17:48 内响应」），过期行精确 **1 条** 标红（`.text-rose-600` 计数 = 1，与 fixture「首页恰 1 条已过期」口径一致）；
- mock 总量 26 行为确定性 fixture（`mock-backend-repl-mes-andon.ts` `MES_ANDON_TOTAL = 26`，分页 pages=3；e2e 钉 10→20→26）。

（infinite-scroll 合成滚动未触发翻页属合成滚动事件不被 observer 命中的探针伪影，真触控路径由 e2e 覆盖，不计入判定。）

### 判定

**转关闭（watch-only 附注）**。依据：0 卡 100% 可复现，但根因是 schema 无初始拉取的设计初始态（无 init fetch + `immediateCheck: false`），数据源正常返回、手势后渲染链路完全正常（10 行 + countdown + 标红均正确）。不满足立项条件（非缺陷、非环境）。**不追加 R8**。watch-only 附注（UX 口径，非缺陷单）：移动列表页首帧空载、依赖用户下拉才有数据，是否补一条 init 拉取/空态引导属产品取舍，交 roadmap owner 酌情；本报告不改动 schema。

## 4. R1 AI 对话 happy path — PASS

页面：`#/complex-pages/ai-knowledge-chat`。正常网络下 composer 输入「样式契约是什么？」并点发送：

- `[role="log"]` 回读：用户消息回显 + 流式应答完整落帧：「这是默认知识库应答。试试『引用…』『护栏…』『长答…』三类预设问题。」（问题未命中预设 fixture 关键词，走默认应答分支——正是 happy path 的普通下发）。
- 发送→渲染全程无 console 错误，无停止按钮/护栏 alert 误现。

结论：R1 envelope 判定修改未引入正常路径回归（弱网注入面按分工由单测钉覆盖，本轮不测）。

## 5. R3 doc-hitl-inbox 对话框开关回归钉抽查 — PASS

页面：`#/complex-pages/doc-hitl-inbox`。3 轮「点击 AP-2026-101 行 → dialog 开 → Esc 关」：

| 轮  | 开前 | 开后 | Esc 后 |
| --- | ---- | ---- | ------ |
| 1   | 0    | 1    | 0      |
| 2   | 0    | 1    | 0      |
| 3   | 0    | 1    | 0      |

计数恒定、无累积、无残留，与 R3「已证伪 + 钉」结论一致。

## 6. R7 e2e 补跑尝试 — 【结果待补，见下节附录】

执行口径：单次尝试，限时 ~10 分钟，不反复重试。过程记录：

- `pnpm --filter @nop-chaos/flux-test-server exec flux-test run …` 失败：该包 bin 名为 `flux-test-server` 侧直接 CLI（`flux-test` 命令不存在）。
- 改用 `node packages/flux-test-server/dist/cli.js run tests/e2e/flux/calendar-demo.flux-spec.ts` 直接执行，日志 `_tmp/arm11-mv/e2e-calendar-demo2.log`。

结果（附录补记）：见文末「R7 附录」。

## R7 附录

结果：**仍无法跑成 —— 登记为环境级 runner 静默退出持续，e2e 留 E 轨**。

过程与读数（单次真实尝试纪律）：

1. 任务书建议的命令 `pnpm --filter @nop-chaos/flux-test-server exec flux-test run …` 不可用：该包无 `flux-test` bin（ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL，日志 `_tmp/arm11-mv/e2e-calendar-demo.log`）。
2. 前两次直调 `dist/cli.js`（位置参数被 CLI 忽略，误触发默认 `a11y-axe-baseline` spec）为调用格式失败，不计入有效尝试。
3. 有效尝试：`node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/calendar-demo.flux-spec.ts`（限时 600s）。现象：
   - CLI 孵化 `--daemon-serve` 子进程后 stdout/stderr **零输出**；
   - 在 `_tmp/flux-runs/2026-12-12T06-49-10-561Z-calendar-demo/` 创建了**空** run 目录（无任何 report/artifact）；
   - 进程以 exit code 2 退出，无任何错误诊断信息；
   - 事后清理：`--daemon-serve` 残留进程已 pkill，未留后台资源。

与 R7 当时观察一致（runner 卡死/无输出）：本轮表现为「静默 exit 2 + 空 run 目录」，非 spec 失败（没有逐用例输出可判）。判定为环境级 runner 问题持续，未消耗更多重试；e2e 验证维持 E 轨处置。

## 结论汇总

- R1 / R3 / R4 / R5 修复面真机复测全部 PASS；R4 附两条非阻塞对比度注记（未选 tab 3.69、空值占位 3.75）。
- P1-MA3.3-002 裁决为关闭：根因 = schema 设计空载初始态，数据源健康；不立项 R8，留一条 watch-only UX 附注。
- R7 单跑尝试：runner 静默 exit 2（空 run 目录、零诊断输出），与 R7 时观察一致，登记「环境级 runner 问题持续，e2e 留 E 轨」；daemon 残留已清理。

## 收尾

- playground dev server（5178）已关闭；`--daemon-serve` 残留进程已清理。
- 探针产物保留于 `_tmp/arm11-mv/`（dev-server.log、e2e-calendar-demo\*.log、e2e-cal-demo-3.log）。
- 本报告为复测记录，未改动任何代码 / roadmap / arm11-index / WIP 面。
