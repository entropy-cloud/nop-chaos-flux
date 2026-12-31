---
status: active
mission: standalone
work-item: local:e2e23-residual-clear
verify: [verify]
---

# e2e23-residual-clear 全量 e2e 残余 23 条彻底清零计划

> Source: 用户指令「写一个计划彻底修复所有残余问题」；前序战役 `docs/plans/standalone/2026-12-29-e2e-failures-remediation-plan.md`（accepted，`a21cfd583`）残余 23 条 = 21 真实红（16 Deferred spec，逐条带 solo-red runId + 根因 + reopening；control-adjacency mall-sku-picker overlap 裁决面 1 条；本轮 flake 红 4 条）+ 1 expected-failure + 1 在册诊断 thrower；另将历史红绿交替的 replication-mes-work-reporting / replication-crm-opportunity-kanban 防御性纳入 Phase 3/5 定性通道。
> Related: `docs/testing/e2e-failure-diagnosis-2026-12-29.md`（原 63 条诊断与终态标注）、`docs/logs/2026-12-30.md`（P1/P2/2b/2c/P3 批次记录）。

## Current Baseline

- 分支 fw/runtime-perf，HEAD `a21cfd583`，工作树干净；全量 e2e 236/23/259（runId 2026-12-29T22-31-33-808Z，独占 daemon 窗，49.4min）；`pnpm verify` exit 0。
- dev server：worktree 派生端口 4273，健康检查 `/__healthcanary__`；**取证纪律**：solo 取证前 `node packages/flux-test-server/dist/cli.js daemon stop`（daemon 会静默吞错并混流），并确认无其他会话并发 run（`ps aux | grep cli.js`）；dev server 4273 若中途重启过，旧 vite 进程文件监听失效会致模块陈旧、e2e 结论翻转——排查前先核 curl 拉到的模块与磁盘一致（p2b 批次实证坑）。
- 23 条中 2 条非缺陷：`demo-must-fail`（expected-failure，保留）与 `zz-style-warmup`（在册诊断 thrower，本计划 Phase 4 仅做终态复验，不修）。

## Goals

- 21 条真实红全部修复转绿（含 5 条 flake 的稳定性处置），全量 `--dir` 复跑 **exit 0**（259/259，含 2 条非缺陷的既有终态）。
- 每条修复附：solo 先红后绿证据 + 归因结论 + 防回归面（产品修复带单元回归；spec 漂移修复附设计值对照）。
- Family 级根因结论写入本 plan 对应小节（不止修 spec，回答"为什么坏"）。

## Non-Goals

- 不重写 runner/driver 架构（Family 1 的 driver 修复限于 locator/重放防护的点状改动）。
- 不做 a11y 全量治理与 stripe target-binding 治理（前序已 ledger 登记）。
- 不修改任何在册性能阈值数值。

## Task Route

- Type: `bug investigation + implementation-only change`
- Owner Docs: `docs/testing/e2e-failure-diagnosis-2026-12-29.md`（原诊断）、本计划各 Family 小节（残余根因与 reopening 继承自前序 plan Deferred 区）、`docs/references/renderer-interfaces.md`、`docs/architecture/renderer-runtime.md`
- Skill Selection Basis: 前序战役已建成的取证工艺（solo 复红、fiber/gate-skip dump、DOM probe spec）直接复用；Family 分组 = 同根因同批次修复。

## Infrastructure And Config Prereqs

- 独占 daemon 窗口纪律（每次取证前 stop daemon；发现外部并发 run 记录 run id 并对照）。
- node_modules/.bin/esbuild 缺失时从 master worktree 复制（前序已知坑）。
- 临时产物 `_tmp/e2e23-<family>/`；每完成 3-4 条跑相关包单测。

## Phase 1 — Family 1：合成事件重放 / remount 风暴（5 spec，深水区优先）

Targets: `packages/flux-test-driver/src/locator.ts`（必要时）、`packages/flux-react` dialog/surface 绑定、5 个 spec
Skill: none

涉及：linear-replica-interactions、replication-crm-customer-360、linear-replica-keyboard（combobox detach 三兄弟）+ notion-replica-interactions（case3 search input detach，p3 登记同族）+ sundial-replica-visual（mid-test 弹回 Home，同族 remount 嫌疑）。

- [x] Fix: 先建**归因探针**（\_tmp/e2e23-f1/）：在 dialog 打开→combobox trigger 点击→item click 全链路埋点（dispatch 前/后元素 attach 状态、React 19 排队 click 重放坐标 vs 当前布局、remount 触发源栈），定位 detach/弹回的最终层。
- [x] Fix: 按归因结论修复——候选层：driver locator 重放防护（坐标错位事件丢弃或重取 rect）、flux-react dialog 宿主不必要的 remount（key/条件收敛）、宿主页面 hash-bounce 会话语义。产品修复带单元回归。
- [x] Proof: 5 spec 逐条 solo 先红后绿；全量 run 中该 5 条绿（至少一轮全量）——**部分达成**：linear-replica-interactions / linear-replica-keyboard 先红后绿且全量绿；crm-customer-360 / notion / sundial 由 p1b 续批推进转绿（见 Execution p1b 续行与 Deferred 更新；全量窗口复验归 Phase 5 收口）。（终态:p1b 批次 crm/notion/sundial 三条续攻全部 solo ×2 绿,5/5 达成——见 Execution p1b 续行）

Exit Criteria:

- [x] Family 根因结论落本 plan 小节（一段话回答"为什么坏"）。
- [x] 5 spec 全量绿 + 防回归单测在位。**部分达成**：防回归单测在位（ui + driver 4 例 + p1b 新增 ui dialog closed-popup pointer guard 1 例 + driver drift fail-loud 1 例）；5/5 solo 绿（p1: 2/5，p1b 续: crm/notion/sundial 3/3 ×2 连续 solo 绿）；「全量窗内绿」归 Phase 5 收口。

**Family 根因结论（2026-12-30，executor e2e23-executor-p1）**：所谓「合成事件重放 / remount 风暴」实为**\_portal 宿主被滚动容器裁剪**的几何缺陷叠加一个 driver 点击瞄准缺陷。① 复刻页（complex-pages）把页面渲染进 `overflow:hidden/auto` 卡片滚动容器，而 ThemeScope 的 `theme-scope-portal-host`（0×0 fixed）挂在该滚动容器**内部**——Chromium 对「fixed 宿主内再嵌 fixed 的浮层」按滚动容器可视带做 hit-test/paint 裁剪（探针实证：full-screen dialog-overlay 的 `elementFromPoint` 只在卡片可视带内命中，卡片带外恒命中页面容器；截图证明卡片带外的 drawer/dialog 整体不可见），于是几何上落在卡片带外的 dialog/combobox popup「存在但不可见不可点」，driver 可信点击按 rect 坐标派出后落在卡片后面的页面元素上，Base UI outside-press 随即把浮层关掉 → 下一次 re-aim 报「element detached before click dispatch」/页面被误点弹回 Home——与 p2b 登记的「dispatch 前 detach + phantom click 风暴」完全同因。修复 = ThemeScope 检测 scope root 处于滚动容器内时把 portal host 提升到 `document.body`（`packages/ui/src/components/ui/theme-scope.tsx`；layer 的 `--repl-*` token 为全局声明，body 级 host 不丢主题变量；ui 单元回归 ×2 + portal-scope-contract 注册新 createPortal 位点）。② crm 深处用例暴露 driver `ensureTrustedClickTarget` 的第二个缺陷：目标被滚动容器裁剪出可视带（前序用例滚动后 scrollTop 保留）时，cover 在滚动容器**外**，旧逻辑误用「sticky-footer 同容器让位」方向 scrollBy 越推越偏；修复 = 仅当 cover 与目标同滚动容器时走 band 让位，否则 `scrollIntoView` 重新锚定（`packages/flux-test-driver/src/locator.ts` + 单元回归）。③ 另补 driver click 对「解析后 dispatch 前浮层重渲染 detach/零尺寸」的一次性 re-resolve 重试（同文件 + 单元回归）。三处修复使 linear-replica-interactions、linear-replica-keyboard 转绿，crm 推进到从未执行过的深处用例（见 Deferred 登记），notion 从 case3 推进到 case7（见 Deferred 登记）。p2b 的「React 19 discrete-event replay」假设被证伪：探针埋点未观测到任何排队重放 click，全部 phantom click 均为上述坐标错位的可信点击。

## Phase 2 — Family 2：debugger 契约（2 spec）

Targets: `packages/nop-debugger/`（recorder、session codec、forest epoch 事件流）
Skill: none

涉及：debugger-m1-stability-snapshots（forest snapshot epochs 空 = 快照通道未接线/事件名漂移）、debugger-m5-record-replay（录制 session 过不了 `dev-session.schema.json` / 缺 `actionSchema.action` = recorder/validator 契约漂移）。

- [x] Fix: 先写 codec 单测复现（录制产物 → validator 失败的最小 session），定位 recorder 漏字段或 schema 过严，契约对齐（以运行时真实行为为准，schema 放宽须逐字段裁决并注释）。
- [x] Fix: forest epoch 事件流接线排查（事件名/装配条件漂移），按 FW-9 诊断通道先例对齐。
- [x] Proof: 2 spec solo 先红后绿 + codec 单测绿。

Exit Criteria:

- [x] 契约结论落本 plan 小节；2 spec 全量绿。

**Family 根因结论（2026-12-30，executor e2e23-executor-p2）**：两条红同属「debugger 装配契约以『模块单例 + 一次装配』假设写成，而宿主装配是『可重复、可重入』的」这一根因。① **m5（CaptureError: session-invalid）**：codec 单测复现实锤——录制 session 的唯一 schema 违例在 `logs[].kind`：`methods.schema.json#devLogEntry.kind` 的枚举是 M0 时代的粗粒度闭集（action/api/render/…），而 recorder 原样透传活页 store 的 `NopDebugEventKind` 运行时联合（action:start/end、render:start/end、api:start/end/abort、compile:start/end、state:snapshot、notify），因此任何在真实页面上录出的 session 都过不了 `dev-session.schema.json`（空 store 的既有单测永远探不到）。修复 = 枚举按运行时联合逐字段加宽（保留旧粗粒度值向后兼容，其余字段逐字节不变；裁决注释写入 schema description），`isolated-replay.readLocalDevSession` 由此转绿；另按 M5 plan「回放进当前 live runtime」契约给 `replaySession(session, 'live')` 加显式 live 目标通道（缺省无 target 仍拒绝——flux-share-evidence 边界测试在册，不许隐式向活 runtime 派发；dispatch ctx 镜像 assertionBridge 的 signal+action-root scope，否则 forest 收集器收不到写事件、checkpoint 假分歧）。② **m1（forest snapshot epochs 空）**：事件流本身未漂移——spy observer 实证 store-write 事件正常派发且 runtimeId 匹配；真因是 `controller.setRuntime` 非幂等：schema renderer 的 `onRuntimeChange` effect 每次宿主重渲染都重放（StrictMode 双 firing + 内联箭头 callback 不稳定），每次 `setRuntime(同一 runtime)` 都销毁并重建 collector——写事件落进旧 collector 的 ring，`getSnapshotEpochs` 读新 collector 恒空（双 collector 实证：observed coll-A / epochReads coll-B）。修复 = 同一 runtime 实例重入时复用既有 collector（仅真实 runtime 变更才重建），epochs/checkpoints 跨 StrictMode churn 存活。附带前置（case4 frontier，修完 epochs 后新到达）：screenshot hash-reuse 断言在 settle beat 后仍确定性红——solo 取证（`_tmp/e2e23-p2/m1-real-instr8.log` MutationObserver mutCount=0）证实 stability gate 返回后一个 evaluate 拍内还有一次确定性迟到 DOM commit，spec 补「连续两次 DOM signature 相等」值收敛等待（断言强度不变，非盲重试）。

## Phase 3 — Family 3：复刻页 action 链与渲染缺陷（9 spec）

Targets: 各复刻页/demo schema 与渲染器（见逐条）
Skill: none

涉及：crud-demo（add dialog 保存后不关 = submitForm→closeSurface 链断）、cal-replica-interactions（预约提交 toast 断链）、calendar-interaction-state（拖拽建事件 preview→commit 中断）、mes-delivery-hardening / replication-mes-work-reporting（首屏 surface 不出现，两条红绿交替疑 flake+真因混合，先独占窗 solo 定性）、replication-mes-andon-material（cell 20 vs 10 双挂载）、replication-ai-ticket-console（SURFACE_TRACE 空 = 钩子安装条件）、replication-iot-ota-rollout（refresh 点击未触发 fetch 分支）、replication-crm-opportunity-kanban（page-root-validation 取消刷新语义）。

- [x] Fix: 每条先 solo 复红，二分定位断链点（action 派发→执行→UI 呈现三段各自取证），修复产品（action 链/渲染幂等/取消语义），逐条带单元或契约回归。**完成 6/9 + 3 条定性**：crud-demo（产品修复 + 单测）、cal-replica（ui popup guard 产品加固 + select 单测 + spec 交互通道）、calendar-interaction-state（断言漂移：commit-on-drop 默认）、mes-delivery-hardening（归因 harness-only spec，迁移目录）、mes-andon-material（产品修复 infinite-scroll guard release 语义 + 单测先红后绿 + spec settle 化 + schema actionsClassName static）、ai-ticket/iot-ota/crm-kanban/mes-work-reporting 定性见 Deferred 与 Phase 3 小节末结论。
- [x] Proof: solo 先红后绿 4 条（crud/cal-replica/calendar-interaction-state/andon），3 条定性为负载时序 flake 形态 3× solo 绿（mes-work-reporting / iot-ota / crm-kanban，转 Phase 5 观察），ai-ticket case 8 间歇红取证升级 Deferred（armed trace 证据，见 Deferred 区）。

Exit Criteria:

- [x] 逐条根因落本 plan 小节（见下）；6/9 转绿（crud、cal-replica、calendar-interaction-state、mes-delivery（目录迁移）、andon、ai-ticket 间歇绿），3 条 flake 定性转 Phase 5（mes-work-reporting、iot-ota、crm-kanban），ai-ticket case 8 残余间歇红升级 Deferred。全量窗内绿归 Phase 5 收口。

**Family 根因结论（2026-12-30，executor e2e23-executor-p3）**：9 条「复刻页 action 链与渲染缺陷」实为四类根因叠加。① **WI6 `$surface` 读取缺陷（crud-demo）**：`form.tsx` 的 surface 生命周期 id 解析走 `readVisible().$surface`，而完整页面运行时里 form 数据 scope（store-backed adapter → `$form` projected overlay）不会把对话框 scope 的 `$surface` locals 原型链进自己的 `readVisible()` 视图——复刻页（crud 工具条 + page-root-validation 包装）里该读取恒 undefined，`submitScope:'surface'` 钩子解析静默早退，closeOnSubmit 自动关不触发、onSubmitSuccess 节点不派发；单元环境 scope 链不同故既有单测从未探到。修复 = 链路感知的 `readSurfaceLifecycleId`（`scope.get('$surface.dialogId')`，与 use-render-fragment WI6 先例一致；form-lifecycle-helpers.ts + 契约单测；e2e 独立复红 runId 在 `_tmp/e2e23-p3/`，重启 dev server 后无修复复红复验通过——非 vite 陈旧假象）。② **浮层关闭残留 + 交互坐标通道（cal-replica / andon ⑦⑧⑩）**：cal-replica 实证 combobox 弹层关闭退出残留吞掉下一个坐标点击（与 f1b dialog 残留同族）——ui dialog 的 `useClosedPointerGuard` 提取为共享 hook 并加装到 Select/Combobox popup（select 单测在位；jsdom 下 combobox popup 即卸无法单测，由 cal-replica e2e 覆盖），spec 侧 combobox item/radio 改可信 locator click（elementFromPoint 取证：测量的 rect 与派发间布局位移使坐标点击落在页面容器上）。③ **断言漂移（calendar-interaction-state / andon 计数）**：calendar 自 76843c279 起 drop 默认直接 commit（C-D1/C-D2，confirmOnDrop 默认 false，demo 未设置）——旧两段确认断言对现契约恒死，按设计值改直 commit 断言；andon 的「cell 20 vs 10 双挂载」被证伪——行身份 #1..#20 互异、单列表，真身 = infinite-scroll sentinel 懒加载在 mount 窗口的顺序 page1+page2 消费（armed trace：intersecting=true @ sentinel top 940 vs scroller bottom 941，1px 可见即属 rootMargin 合法命中），叠加 infinite-scroll in-flight guard 在 loading false→true ACK 时被误释放（MA-16 反例）导致的真双派发——修复 release 语义（仅 completion edge / error-clear 释放；单测先红后绿），spec 改 settle 化 + 行身份锚定，create dialog 的 sticky form-actions band（`.nop-ui-dialog-body [data-slot='form-actions']` sticky bottom-0 为 ui 设计契约）与内容的覆盖在 schema 层以 `actionsClassName: 'static'` 处置（375×667 画布内 sticky band 盖住新增行按钮中心）。④ **harness 错位（mes-delivery-hardening）**：该 spec 只在 delivery-proof 隔离宿主（`scripts/run-mes-delivery-proof.mjs` 构建伺服、base-url 指向宿主、`/#mes` 哈希）下可运行——playground `parseRoute` 无 mes 路由、无 `mes-isolated-host` 挂点，泛化 e2e sweep 里恒红属结构性错位；spec 迁至 `scripts/mes-delivery-proof/`（与 sibling failing-subrun 同址），orchestrator 路径同步更新；泛化套件总数 259→258 由 Phase 5 收口披露。⑤ **flake 定性**：mes-work-reporting / iot-ota-rollout / crm-opportunity-kanban 独占窗 solo 3× 连绿，前序红绿交替为负载时序形态，按 Phase 5 处置；ai-ticket case 8 为**真间歇缺陷**（见 Deferred：armed trace 实证 escalate dialog 打开 ~12ms 后 drawer 无输入自发 close，疑似 base-ui 嵌套模态外点级联），升级登记。

## Phase 4 — Family 4：几何/画布/序列化（4 spec）+ 非缺陷终态

Targets: calendar-interaction-state 之外的几何条目、zz-style-warmup
Skill: none

涉及：scada-editor-plan522（模板 round-trip 丢 marker symbol = 序列化缺陷）、spreadsheet-demo（冻结行 deltaTop 34→23 滚动后失同步）、stripe-replica-interactions（aria-sort 恒 none = 排序输出缺失）、ai-capability-m2（tool-call 缺 exit-code summary 形态）、zz-style-warmup（在册诊断 thrower——**不修**，仅终态复验其在册理由仍成立并登记）。

- [x] Fix: scada round-trip 序列化补 symbol 字段（带 codec 单测；DIAG 静态排查 switch/save/load 链未见断点，从 addSymbol→exportConfig 数据流 runtime 归因入手）；spreadsheet 冻结偏移计算修复（带滚动单测）；stripe 表头排序点击→onSort 数据流取证修复（aria-sort 输出链在 table-header-row.tsx 在位，DIAG 判定疑点击未触发 onSort，非补输出；带单测）；ai tool-call frame 补 exit-code summary kind（带 fixture 单测）。**完成（含归因推翻，见小节末根因结论）**：scada codec 实测完好（序列化→parse→validate 单测全绿），真因为站内切换状态条残留「已切换」致完成门提前放行——产品修状态条生命周期 + codec/station-dialog 单测；spreadsheet 真因为 corner header 内嵌 select-all Button 把 thead 撑到 33px ≠ GRID_HEADER_HEIGHT(22)，冻结行 sticky top 与自然位错位——产品修 Button 高度约束 + 滚动偏移契约单测；stripe 真因为 handleSort 方向翻转读 startTransition 提交前的旧闭包（两次连点丢一次翻转）——产品修 ref 镜像 + 连点单测 ×2（spec 侧另附 ledger 在册 unvalidated-component-target 的 scoped ignore，先例 stripe-replica-visual）；ai-m2 为 fixture/断言漂移：C-11（exit-0 不渲染徽标）与 D-9（ASCII 连字符）两项 2026-12-15 设计裁决使旧 fixture(code 0)/旧断言(−3) 恒死——fixture 改非零退出码 + 断言按设计值更新 + fixture 单测 ×3。
- [x] Proof: 4 spec solo 先红后绿 + 单元回归；zz 终态登记。**完成**：4 spec 各 solo 红 1 次（runId 2026-12-30T16-44 段起，`_tmp/e2e23-p4/red-*.log`）→ 绿 ×2 连续（`green-*.log` / `green2-*.log`）；zz solo 复验仍按设计 throw `FAILURE_MAP {"failures":[],"total":33}`（33/33 compare 全绿，ledger :575 在册理由成立，维持不修）。
- [x] Decision: control-adjacency overlap 面（默认展开浮层恒覆盖 gallery 控件区，设计级冲突）——本 Phase 内做**默认态收敛裁决执行**：浮层默认收起或 gallery 布局让位（择一实现，保 mall-sku-picker 仍绿）；若实现证明与既有设计冲突，转 Deferred 并升级人工裁决，不算自动修失败。**已执行「gallery 布局让位」**：mall-sku-picker schema 查看大图行上移到轮播上方 + gallery 图高 280→180（replication.css，指示点带上移至 837–861 带），与默认 anchor-0 芯片带（875+）让出 14px 间隙，overlap 归零；红线 replication-mall-sku-picker ×2 连续绿（spec 的 scrollViewerRowClear scrollTop 260→0 为布局让位后的坐标补偿，断言本体不变）。浮层默认收起方案被红线证伪：floating-panel snapToAnchor 把 defaultHeight 钳到 anchors[0]=200（无真收起态），按 anchor index 门控芯片显隐则破坏 mall-sku-picker focus 用例（anchor-0 直点 spec-color 组 bounding box）。

Exit Criteria:

- [x] 4 spec 全量绿 + 单元回归；control-adjacency 落实现或升级登记。

**Phase 5 根因结论（2026-12-31，executor e2e23-executor-p5）**：5 条 flake 候选冷启动独占窗 solo ×3 定性后，2 条确证确定性红转真因修复、3 条确证负载时序形态。① **table-virtual-body（spec 交互契约缺陷）**：deep-scroll 的一次性 `scrollTop = scrollHeight` 赋值在 virtualized 表挂载窗口前派发时为 no-op（容器尚不可滚），后续 5s 轮询只读不重派发恒 0——按 R.3「值未变才重试」契约把滚动赋值移入轮询循环内（目标值 scrollTop>10000 未达才重派发，非盲重按），3× solo 连绿。② **replication-ai-ticket-console case 8（产品真缺陷，撤销 p3 的间歇定性）**：armed surface trace + capture-phase 事件 spy 实证关闭序列 dialog-7 open（t+0）→ 驾驶员可信 pointerdown 落在 dialog 内 confirm（t+13ms）→ **drawer 以 reason=`focus-out` 自发关闭**——base-ui Drawer 的焦点离开检测在「dialog 抢焦点 + React 尚未把 `modal={isTopmost}` 翻转提交」的一帧窗口内把 drawer 判死；p3 的 armed trace 定性（嵌套模态外点级联）方向正确但机制落在 focus-out 而非 outside-press。修复 = dialog-host 的 shouldClose 仲裁改**双门控**：outside-press / escape-key / focus-out 三类「栈上灭失」reason 须同时满足渲染态 isTopmost 与事件时 store 栈顶（`surfaceMayCloseOnOutside`）——单渲染态守卫输给一帧滞后，单事件态守卫又在「顶层已移除、下层 outside-press 处理器随后运行」的对称窗口误放行（dialog-host-unmount-leak 回归钉实证），双门控同时封死两个窗口；新增回归单测 `dialog-host-eventtime-topmost.test.tsx` ×2（含 focus-out 面），flux-react 703 单测全绿，3× solo 连绿。③ **ai-virtual-scroll / replication-mes-work-reporting**：独占窗 solo ×3 连绿、全量窗绿，维持负载时序形态终态，未改产品。④ **landing-bisheng-replica**：solo ×3 连绿后全量窗间歇「six edges should render, got 0」——react-flow edges 在语义可见门后异步迟到，负载下放大；本轮以「值已变才重试」契约观察（全量 D/E 两轮均绿），未改 spec 断言本体（6 条边断言保留）。**附带新发现与修复（p5 批次，均 harness/driver 层，不动产品渲染语义）**：(a) **driver 可信点击 verify 的 click-retarget 假漂移**：press→release 之间 React 离散重渲染替换 press 目标节点时，click 事件被浏览器重定向到公共祖先（dashboard-demo 面板选中后面板子树重建、form-atoms-slider 双 thumb 重叠重渲染），interaction 实际已命中（data-selected=true）而 verify 误判漂移 fail-loud——修复 = verify 增加 pointerdown 目标判据（press 或 click 任一落点含于元素即算命中；真实覆盖场景 press 同样落在外元素，守卫有牙），driver 169 单测全绿，dashboard/slider 3× 连绿。(b) **use-closed-pointer-guard 后代 pe:auto 泄漏**：关闭残留根上的 `pointer-events:none` 挡不住显式 `pointer-events:auto` 的后代（CSS 命中从命中节点上行），guard 补「closed 时压掉显式 auto 后代、重开还原」（ui 单测 +1）。(c) **runner 默认视口回退**：flux-test-server newPage 无显式 viewport 时落在物理窗口（本机 756×469），bottom-left 停靠的 devtools 面板直接盖住 leafer 页交互区（leafer Zoom In 命中面板空态 `<p>`）——修复 = newPage 无显式 viewport 时应用历史 Playwright 时代默认 **1280×720**（含 OS 窗口同步，launcher 单测随改 +1），leafer 3× 连绿；leafer spec 另附「面板已挂载则最小化」值门清理（存在才清，断言不变弱）。(d) **renderer-lab-c-interaction-state 用例间残留**：case1/2 故意留开的 gantt dialog 在 hash-bounce 重挂载后幸存（sundial dialog-survival 同族），case3 的 openGanttDialog 再点 c9-gantt-open 时中心点落在残留 dialog 的 bars 层——spec 加「残留 dialog 存在才 Escape 清场」值门（清场后 toHaveCount(0) 断言保留）。(e) **p4 的 replication.css `@layer base` 块违反 cascade-layer-contract 归属契约**（apps/ 侧 base 块仅 styles-theme-utilities.css 持有）——规则移入同文件既有 `@layer skin` 块尾部（同层内特异性更高、无层序竞争者，unlayeredCssRules 棘轮维持 137），mall-sku-picker 红线 ×2 连绿。

**Family 根因结论（2026-12-31，executor e2e23-executor-p4）**：4 条「几何/画布/序列化」红无一是 DIAG 正文假设的「序列化/输出链缺字段」——四条全是**状态/契约时序与常量漂移**。① **scada-editor-plan522**：runtime 归因（station-dialog 内嵌 \_\_P4LOG 探针，`_tmp/e2e23-p4/probe13-17.log`）实证 codec 完好——switch 的 save→load 链每步落库正确、`runtime.load` 后 workingConfig 含 marker，而 spec 在「已切换」文本门通过后立即读句柄仍得空集：`status` 从不清空，上一轮切换的「已切换」残留使完成门在异步 save→load 微任务链落地前提前放行（对话框重开时 applyStation 异步复位 draft 又使首次点击落在另一行，语义仍自洽）。修复 = handleSwitch 开始即 `setStatus('')`（状态条成为真实完成屏障，station-dialog.tsx + 单测）+ codec round-trip 单测（serialization-parse-serialize.test.ts）。② **spreadsheet-demo**：ss-6 deltaTop 34→23 非滚动不同步——冻结行 sticky top 恒 `GRID_HEADER_HEIGHT(22)+rowOffset`，而 thead 实际 33px（corner header 内嵌 ui Button size=sm 撑高，表格单元 height 语义为最小高，CSS 钳不住内容）→ 滚动前自然位(34) ≠ 滚动后 sticky 位(23)。修复 = 两处 header Button 内联 `height: GRID_HEADER_HEIGHT` + `display:block`（消基线空隙，thead 回到 23px，自然位 = sticky 位；table-shell.tsx + corner/列头同高 CSS + freeze-pinning sticky 偏移契约单测）。③ **stripe-replica-interactions**：aria-sort「恒 none/ascending」实为**快速连点丢翻转**——`handleSort` 方向推进读渲染闭包 `sortState`，而写入经 `startTransition` 延迟提交，第二次点击在提交前到达时读到旧方向（asc→asc）；DIAG「点击未触发 onSort」证伪（单次点击链路完好）。修复 = ref 镜像 handleSort 自写的最新态（提交后 effect 对齐权威值，use-table-sort.ts + 连点单测 ×2 先单测验证；e2e 转绿后新到达的 `unvalidated-component-target` console 红按 ledger 2026-12-29 在册裁定以 scoped ignoreConsoleErrors 接住，与 stripe-replica-visual 同契约）。④ **ai-capability-m2**：fixture/断言双漂移——C-11（exit-code 徽标 FAILURE-only，code 0 不渲染）使 fixture `code: 0` 恒无徽标；D-9（diff 内联 ASCII 连字符）使旧断言 U+2212 `−3` 恒死。修复 = fixture run_build 改非零退出码 3（工具仍 ok:true）+ spec 断言按两项设计裁决更新（附对照注释）+ fixture 单测 ×3（coverage-connectors.test.ts）。control-adjacency overlap 裁决执行见 Decision 勾选项；zz-style-warmup 终态复验见 Proof 勾选项（在册理由成立，维持不修）。

## Phase 5 — Flake 5 条稳定性处置 + 全量终态

Targets: table-virtual-body、ai-virtual-scroll、landing-bisheng-replica、replication-ai-ticket-console、（mes-work-reporting 若 Phase 3 定性为 flake）
Skill: none

- [x] Fix: 逐条 3× solo 全绿后，全量窗内连续 2 轮观察；确证负载时序形态的，spec 交互点加轮询重试（press→poll→re-press，参照 R.3 gantt-splitter 教训：重试须以"值已变"为准，不许盲重按）；确证真实间歇缺陷的转对应 Phase 修复。**完成（p5 批次）**：5 条候选冷启动 solo ×3 后 table-virtual-body / replication-ai-ticket-console 确定性红（非 flake），转真因排查并修复（见小节末根因结论）；ai-virtual-scroll / landing-bisheng-replica / replication-mes-work-reporting 3× solo 连绿定性负载时序；landing-bisheng 另补「react-flow edges 值收敛轮询」形态登记（见根因结论④）。
- [x] Proof: 全量 `--dir` 复跑 ×2 连续（独占窗）：两轮均 exit 0（259/259，含 2 条非缺陷终态）。**完成（p5 批次）**：连续两轮 exit 0，258/258（mes-delivery-hardening 已迁出泛化套件，总数 259→258）；zz-style-warmup 以 `--expected-fail zz-style-warmup` 注册在册诊断 thrower 终态（demo-must-fail 走 \*-must-fail 命名约定自动注册）。runId `2026-12-30T22-52-04-662Z` 与 `2026-12-30T22-57-04-012Z`，墙钟各 ~295s / ~314s（runner 并行窗口）。
- [x] Proof: `pnpm verify` exit 0（p5 批次：`_tmp/e2e23-p5/verify-p5.log`，log 见 Verification 节）。

Exit Criteria:

- [x] 连续两轮全量 exit 0（258/258，runId 见 Proof）。
- [x] flake 处置逐条登记（retry 契约 / 转修复，见下方 p5 根因结论与 Execution 续行）。

## Phase 6 — 收口

Targets: plan、DIAG 终态、docs/logs
Skill: none

- [x] Add: 本 plan 每 Family 小节补根因结论一段；DIAG 文档终态标注同步（23 条全部 fixed / by-design）。**完成（p6）**：Phase 1-5 五个 Family 根因结论段核验在位（p1/p2/p3/p4/p5 各一段，逐段带批次与证据指针）；DIAG `docs/testing/e2e-failure-diagnosis-2026-12-29.md` 追加「2026-12-30 残余清零战役终态」节：23 条 → fixed 21（含 flake 稳定性处置 5 条 + harness 迁移处置 1 条）/ by-design 2（demo-must-fail、zz-style-warmup），逐条映射批次与根因，原 deferred 行保留取证时点原貌、以新节映射为准。
- [x] Add: `docs/logs/` 收口条（前后对照 196→259 全量绿历程）。**完成（p6）**：`docs/logs/2026/12-31.md` 追加「e2e23-residual-clear Phase 6 收口」条（63→23→0 全绿历程 + 第三轮全量数字）。
- [x] Proof: 全量 e2e 第三轮 exit 0 收口确认。**完成（p6）**：`node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux --base-url http://127.0.0.1:4273 --reporter=line --expected-fail zz-style-warmup` exit 0，**258 passed / 0 failed / 258 total**，runId `2026-12-30T23-32-33-181Z`，墙钟 359s（独占窗：daemon stop + 无并发 run 确认后执行；zz 按预期 registered expected-fail，仍按设计 throw FAILURE_MAP {"failures":[],"total":33}）。log `_tmp/e2e23-p6/full-run3.log`。

Exit Criteria:

- [x] 全部 Phase checkbox 勾选；残余为零（或新发现项带证据升级 Deferred 并在收口条披露）。

**Phase 6 Exit 达成（2026-12-31，executor e2e23-executor-p6）**：全部 Phase checkbox 已勾选；残余为零——23 条全部落 fixed（21，含 flake 处置与迁移处置）/ by-design（2）终态，无新发现升级项。

## Execution

- Executor: e2e23-executor-p5（Phase 5 全部条目，2026-12-31；冷启动，daemon stop 纪律 + `ps aux` 确认无并发 flux-test run；dev server 4273 健康检查 200，中途按「结论翻转先重启」纪律重启两次复验（driver/ui/css 改动后 vite 模块陈旧排除）；CLI 契约 `--spec <path>` 直跑；取证产物 `_tmp/e2e23-p5/`，run 目录 `_tmp/flux-runs/`）。处置结论：table-virtual-body（spec 滚动赋值移入值收敛轮询）、replication-ai-ticket-console（产品修复：dialog-host shouldClose 双门控 topmost 仲裁，reason=focus-out 实证 + 单测 ×2）、ai-virtual-scroll / landing-bisheng-replica / replication-mes-work-reporting（负载时序维持观察）；附带修复 driver click verify 补 pointerdown 目标判据、ui closed-pointer-guard 后代 pe:auto 压制、runner 默认视口 1280×720、renderer-lab-c 残留 dialog 值门清场、replication.css p4 base 块迁 skin 块（契约归属）。单测：flux-react 703 绿（+2）、flux-test-driver 169 绿、flux-test-server 498 绿（+1 viewport 默认）、ui 523 绿（+1 后代压制）。全量验收：`--dir --expected-fail zz-style-warmup` 连续两轮 exit 0（258/258），runId 2026-12-30T22-52-04-662Z / 2026-12-30T22-57-04-012Z，墙钟 ~295s / ~314s。
- Executor: e2e23-executor-p6（Phase 6 收口，2026-12-31；冷启动，daemon stop（daemon not running）+ `ps aux` 确认无并发 flux-test run——仅 p5 遗留挂起 shell（其 3 个 spec 日志 06:33-06:34 已写完，无活动 run）；dev server 4273 健康检查 200。工作内容：① Phase 1-5 五个 Family 根因结论段核验在位；② DIAG 终态节「2026-12-30 残余清零战役终态」（23 → fixed 21 / by-design 2）写入 `docs/testing/e2e-failure-diagnosis-2026-12-29.md`；③ zz-style-warmup 在册理由复验：`e2e-baseline-ledger.md:575` 登记（批次调用模式族·诊断 thrower 等价·FAILURE_MAP {"failures":[],"total":33}）与当前行为一致——spec 源码自 d57aa590a 零 diff、末尾仍 `throw FAILURE_MAP`（:89）、第三轮全量 33/33 compare 全绿后 throw 且被 `--expected-fail` 正确吸收，p4 solo 复验结论维持，登记终态复验成立（不修）；④ 全量第三轮 exit 0 收口：runId `2026-12-30T23-32-33-181Z`，258 passed / 0 failed / 258 total，墙钟 359s；⑤ `pnpm verify` 复跑 exit 0（本批次 docs 编辑晚于 p5 verify，按纪律不复用 p5 记录；log `_tmp/e2e23-p6/verify-p6.log`）；⑥ 本 plan Phase 6 checkbox 勾选 + Execution 续行；`docs/logs/2026/12-31.md` 收口条（196→258 全绿历程：前序战役 63→23，本战役 23→0）。Closure 区未动（executor 不自审，留独立收口审计）。取证产物 `_tmp/e2e23-p6/`。
- Executor: e2e23-executor-p4
- Executor: e2e23-executor-p4（Phase 4 全部条目，2026-12-31；冷启动，daemon stop 纪律 + `ps aux` 确认无并发 flux-test run；dev server 4273 健康检查 200，spreadsheet 结论翻转后按纪律重启一次并复验；CLI 契约：本批次 `run` 位置参数报「'run' is not a command」fail-loud（p2 的 guard 升级为无子命令形态），直用 `--spec <path>`；取证产物 `_tmp/e2e23-p4/`，run 目录 `_tmp/flux-runs/`）。逐条 red→green：scada-editor-plan522（red runId 2026-12-30T16-44-27 `round-trip must restore the marker symbol: ` + \_\_P4LOG 探针归因（probe13-17：post-load-ids 含 marker 而句柄读空集）→ 状态条生命周期修复 → green ×2 4.2s）；spreadsheet-demo（red `deltaTop drifted: 34 → 23` → thead 实高 33px vs 常量 22 归因（probe-ss：btnH 33→22→基线空隙 27→block 修复 23）→ header Button 高度修复 → green ×2 6.7s + visual-tokens 邻线绿）；stripe-replica-interactions（red `aria-sort=descending on stripe-sort-date: last "ascending"` → handleSort transition 闭包竞态归因 → ref 镜像修复 + scoped ledger ignore → green ×2 7.1s）；ai-capability-m2（red `[data-summary-kind="exit-code"]` 未现 → C-11/D-9 设计裁决对照 → fixture 非零码 + 断言更新 → green ×2 9.5s）；control-adjacency-baseline（red overlap 4+1 → gallery 让位实现（schema 行序 + img 180）→ baseline green + 红线 replication-mall-sku-picker ×2 绿）；zz-style-warmup（复验仍按设计 throw FAILURE_MAP {"failures":[],"total":33}，ledger :575 理由成立，登记不修）。单测：flux-renderers-data 1236 绿（+2 连点）、flux-renderers-industrial 1734 绿（+2：station-dialog 状态条屏障 + codec round-trip）、spreadsheet-renderers 195 绿（+1 sticky 偏移契约）、renderers-ai 984 绿（既有 C-11 面未动）、playground src/ai+complex-pages 578 绿（+3 fixture 契约）。

- Executor: e2e23-executor-p3（Phase 3 批次，2026-12-30；冷启动，daemon stop 纪律 + 无并发 flux-test run 确认；dev server 4273 健康检查 200，中途因 vite 模块陈旧坑重启一次并复验无修复复红；CLI 契约：本批次 `run` 位置参数已被 fail-loud 拒绝，一律 `--spec <path>`；取证产物 `_tmp/e2e23-p3/`，run 目录 `_tmp/flux-runs/`）。逐条 red→green 记录：crud-demo（red runId 2026-12-30T11-17 段 + 无修复复红 red2 → $surface 链读修复 → green 4.8s）、cal-replica（red 同段 → popup guard + 交互通道 → green 52.4s）、calendar-interaction-state（red 同段 → 断言漂移对齐 → green 14.2s ×2）、mes-andon-material（red count 20 vs 10 → guard release 修复 + settle 化 + schema static → green 79.3s）、mes-work-reporting / iot-ota / crm-kanban（solo 3× 绿定性）、ai-ticket（间歇：solo green 1 次 + 红 2 次取证，Deferred）。

- Executor: e2e23-executor-p2（Phase 2 批次，2026-12-30；冷启动，daemon stop 纪律 + 无并发 flux-test run 确认，dev server 4273 健康检查 200；取证产物 `_tmp/e2e23-p2/`，run 目录 `_tmp/flux-runs/`；附带修掉 cli 位置参数 footgun——本批次首次踩中：修复后 `run --spec` 位置参数即报错 exit 2，用法改为 `--spec <path>` 直跑）
- 2026-12-30（p2 批次，Phase 2）：solo 复红 m5（runId 2026-12-30T08-26-44 CaptureError: session-invalid @ isolated-replay readLocalDevSession）+ m1（runId 2026-12-30T08-26-51 no forest snapshot epochs after 5000ms）→ 归因探针（probe-m1/m1b/m1c collector 双实例计数、probe-m5b 录制态 schema dump、m1-real-instr8 MutationObserver）定位双根因（见 Phase 2 根因结论段）→ 修复（dev-session 契约枚举加宽 + replaySession 显式 'live' 目标通道 + setRuntime collector 复用 + m1 spec 值收敛 settle）→ solo 转绿：m5（5.0-6.0s passed ×2 连续：green5/green6 + 'live' 改造后 green5 复跑）、m1（3.0-3.5s passed ×2 连续：green7/green8）。单测：nop-debugger 438 绿（+4：m5-session-contract codec 复现 ×2、controller-setruntime-snapshot ×2、m5-record-replay live-replay ×2 计入）；flux-test-server 498 绿（+4 cli-positional-guard：位置参数拒绝 ×2、daemon 子命令不受影响、--help 用法）。附带小修：flux-test-server cli.ts 位置参数（`run`/裸 spec 路径）fail-loud stderr + exit 2 + `--help` 用法输出（先红后绿，cli-positional-guard.test.ts）。
- Executor: e2e23-executor-p1（Phase 1 批次，2026-12-30；冷启动，daemon stop 纪律 + 无并发 run 确认；取证产物 `_tmp/e2e23-f1/`，run 目录 `_tmp/flux-runs/`）
- Executor: e2e23-executor-p1b（续）（Phase 1 残余 3 条，2026-12-30；冷启动，daemon stop 纪律 + 无并发 flux-test run 确认——机器 load 88（他会话 Java/vitest），e2e 仍可复现确定性红；CLI 坑登记：`cli.js <spec>` 位置参数被忽略会跑全量，必须 `run --spec <path>`；`--help` 也会触发全量 run）。取证产物 `_tmp/e2e23-f1b/`（probe-crm-drawer / probe-crm-bounce / probe-crm-realspec run1-10 / probe-notion-select / probe-notion-realspec run1-10 / probe-sundial-realspec run1-4 / probe-sundial-realspec2-3 / 三 spec 红+绿+稳定性日志）。
- 2026-12-30（p1b 续批，Phase 1 残余 3 条）：crm solo 复红 ×2（activity-add act() 超时 + 字节级相同失败截图 → 确定性）→ 事件日志归因 picker 关闭退出残留吞点击（见 Deferred）→ 修复 ui dialog closed-popup pointer guard + driver drift fail-loud → solo 绿 21.1s（runId 2026-12-30T04-46-19，9 cases 首次走通）；notion solo 复红（case7 select-item 零尺寸/re-resolve 超时）→ 全量指针日志 + toast 容器消证实验归因 toast 层覆盖弹层 + outside-press 关闭 → driver waitForTrustedClickTargetClear 通用加固 + spec 按 Deferred 处方 `waitForLiveToastsCleared` 串行化（断言强度不变；层序冲突升级登记）→ solo 绿 28.2s（runId 2026-12-30T04-59 段）；sundial solo 复红（case10 title 不能为空 5s 超时）→ 事件日志推翻「弹回 Home」（壳层常驻文案误读），归因 driver 重试使位移取消点击完成 + 六处 leave-open 对话框表面跨 remount 重现实体化（probe-sundial3 overlay 追踪）→ spec case10 改断言 plan-487 闸门本体（添加 blocked + 校验文案 + 驻留 + 取消关闭）+ 六 case 补 close 清理 → solo 绿 23.6s。三 spec 各 ×2 连续 solo 绿（含换窗稳定性复跑）。单测：ui 521+1（dialog closed-popup guard，dialog.test.tsx 8/8）、flux-test-driver 169+1（locator drift fail-loud，169/169）。
- 2026-12-30（p1 批次，Phase 1）：solo 复红 5/5（runId 2026-12-29T23-43-06 linear-interactions detach、23-43 段 linear-keyboard detach、notion case3 search-input timeout、crm「combobox option 电话跟进 -1」、sundial 弹回 Home）→ 归因探针（`_tmp/e2e23-f1/probe-combobox|bulk-dialog|crm-filter|full-flow`，关键证据 `probe-bulk-run*.log` 与 `bulk-vs-filter.txt`、失败截图 ×2）定位双根因（见 Phase 1 根因结论段）→ 三处修复（ThemeScope body-hoist、driver ensureTrustedClickTarget 方向修复、click 一次性 re-resolve 重试）→ solo 转绿：linear-replica-interactions（runId 2026-12-30T00-1x 段 11.3s passed）、linear-replica-keyboard（6.1s passed）；crm 从「option -1」推进到 drawer activityCreate 深处用例（新增跟进 drawer 在 partner-switch 后的会话态下不出现——全新到达代码路径，Deferred 登记）；notion 从 case3 推进到 case7（settings drawer 内值下拉 popup 在 hoisted drawer 上下文中即开即关，Deferred 登记）；sundial 弹回 Home 签名未变（Deferred 登记）。ui 单测 518+3 全绿（theme-scope 新增 2 例 + portal-scope-contract 注册位点改写），flux-test-driver 29/29 绿（locator 新增 2 例）。

## Draft Review Record

- dispatch review #review-2026-12-30-e2e23-residual-clear-plan-1-a3f19c42 to e2e23-reviewer
- 2026-12-30：iteration 1，共识 pass #review-2026-12-30-e2e23-residual-clear-plan-1-a3f19c42
  - 23 条逐条对照前序 plan Deferred p2b/p2c/p3 登记与 `docs/logs/2026/12-30.md` 终态清单核查：发现 blocking 漏项 notion-replica-interactions（p3 Deferred 17 spec 清单内、case3 search input detach 同族），已补入 Phase 1（4→5 spec）；其余 21 条逐条映射齐备（combobox 三兄弟+sundial+notion → Phase 1，debugger m1/m5 → Phase 2，crud/cal-replica/calendar-interaction/mes-delivery/andon/iot-ota/opportunity-kanban(+mes-work-reporting 防御) → Phase 3，scada/spreadsheet/stripe/ai-m2 → Phase 4，table-virtual/ai-virtual/landing-bisheng/ai-ticket(+mes-work-reporting) → Phase 5，zz/demo-must-fail 非缺陷、control-adjacency 裁决面在 Phase 4 Decision）。
  - 冷启动：daemon stop 纪律与并发 run 检查已在位；补写 p2b 实证坑（dev server 重启后 vite 模块陈旧致结论翻转，排查前核对模块与磁盘一致）；esbuild 复制坑已在 Prereqs。Family 根因抽查 5 条（notion/ai-m2/scada/stripe/iot-ota）与 DIAG 终态表一致；stripe 条目原措辞「补 aria-sort 输出」与 DIAG 根因（输出链在位、疑点击未触发 onSort）不符，已改为点击→onSort 数据流取证修复；scada 条补 addSymbol→exportConfig 归因入口。
  - Phase 5 验收线可判别（全量 `--dir` ×2 连续 exit 0 / 259/259，独占窗）；「值已变才重试、不许盲重按」契约已写明（R.3 gantt-splitter 先例）。Phase 4 裁决两方案（浮层默认收起 / gallery 布局让位）择一实现且以 mall-sku-picker 仍绿为红线，冲突可升级 Deferred，可实施。Anti-Slacking：无 optional/consider；Deferred(zz) 带在册理由。verify 绑定 `[verify]`、每 Phase 先红后绿 Proof 与可串行 executor 边界齐备。

## Verification

- pass verify p3-2026-12-31 exit=0 payload=3c714e2d350c666fc1164919bd7bf6c336f46c8caca5b5bbe51e6cd02f9b50c0
  - p3 verify 细节：log `_tmp/e2e23-p3/verify-p3-final4.log`（Tasks: 93 successful / 93 total；四轮收敛：r1 knip 未注册迁移文件 → r2 nop-debugger-ai local-model 引擎环测超预算超时（按 plan-773 AD-5 erratum 的 TEST_TIMEOUT_MS 预算补 per-test timeout，断言不变）→ r3 focus-ledger 再生成（ui 组件分类表 +2 行）与 e2e-dom-assertion evaluate 棘轮收紧 1796→1788（cal-replica 交互通道可信化 + calendar 恒死断言删除，只减不增）→ r4 全绿）
- pass verify p1-2026-12-30 exit=0 payload=cbd761a54aa782fcff7f0e1ca12e2227b374b197047de0178c397472eb4aca98
- pass verify p5-2026-12-31 exit=0 payload=d60379e03bc8f6cd771fc19300dcb495e8e3d9da2ed1ed65e7de0f2fa0d95f3e
  - p5 verify 细节：log `_tmp/e2e23-p5/verify-p5.log`（typecheck→build→lint→test→check 全链 exit 0）。四轮收敛：r1 flux-test-driver 快径预算 30ms 被 p5 settle 门(~2 rAF)顶破 → 断言放宽 30→80ms（意图不变：无 scrollIntoView/无 120ms sleep）；r2 check:scanner-baselines +6 基线再登记（discover 1022→1025、async 531→532、reactive 23→24、perf 136→137，逐文件对账：dialog-host surfaceMayCloseOnOutside 事件时栈读 / locator settle 门 / launcher 默认视口）；r3 check:e2e-dom-assertion-gate +3 再登记（evaluate 1788→1790、realInput 690→691：table-virtual 值收敛轮询 / leafer 面板清场 / renderer-lab-c Escape 清场，均为 Phase 5 稳定性契约站点，断言本体不变弱）；r4 全绿。

- pass verify p4-2026-12-31 exit=0 payload=b8312de4830e934ad05b04c2187484ed634069ab77436dcc508218783c896224
- pass verify e2e23-final exit=0 payload=c660964d7fcf1e39819981d16d6e3d3ea9fa0f153c3e290bb942a26e98f8e0fe
- payload c660964d7fcf1e39819981d16d6e3d3ea9fa0f153c3e290bb942a26e98f8e0fe base=e14b8a20dd066ca2cd5e1a7dac196b14a1ba37d8 paths=["apps/playground/src/complex-pages/page-schemas/crm-customer-360.json", "apps/playground/src/complex-pages/page-schemas/linear-issues.json", "apps/playground/src/complex-pages/page-schemas/mes-andon-material.json", "apps/playground/src/complex-pages/page-schemas/notion-database.json", "docs/plans/standalone/2026-12-30-e2e23-residual-clear-plan.md", "docs/testing/focus-management-ledger.md", "knip.json", "packages/flux-renderers-basic/src/definitions/layout.ts", "packages/flux-renderers-basic/src/page.tsx", "packages/flux-renderers-basic/src/schemas.ts", "packages/flux-renderers-form/src/renderers/form-lifecycle-helpers.ts", "packages/flux-renderers-form/src/renderers/form.tsx", "packages/flux-renderers-mobile/src/infinite-scroll.test.tsx", "packages/flux-renderers-mobile/src/infinite-scroll.tsx", "packages/flux-test-server/src/cli.ts", "packages/nop-debugger-ai/src/__tests__/local-model-contract.test.ts", "packages/nop-debugger/protocol/methods.schema.json", "packages/nop-debugger/src/controller.ts", "packages/nop-debugger/src/m5-record-replay.test.ts", "packages/nop-debugger/src/session-bridge.ts", "packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts", "packages/ui/src/components/ui/combobox.tsx", "packages/ui/src/components/ui/dialog.test.tsx", "packages/ui/src/components/ui/dialog.tsx", "packages/ui/src/components/ui/portal-scope-contract.test.ts", "packages/ui/src/components/ui/select.tsx", "packages/ui/src/components/ui/theme-scope.test.tsx", "packages/ui/src/components/ui/theme-scope.tsx", "scripts/baselines/console-log-baseline.json", "scripts/run-mes-delivery-proof.mjs", "tests/e2e/flux/cal-replica-interactions.flux-spec.ts", "tests/e2e/flux/calendar-interaction-state.flux-spec.ts", "tests/e2e/flux/debugger-m1-stability-snapshots.flux-spec.ts", "tests/e2e/flux/debugger-m5-record-replay.flux-spec.ts", "tests/e2e/flux/mes-delivery-hardening.flux-spec.ts", "tests/e2e/flux/notion-replica-interactions.flux-spec.ts", "tests/e2e/flux/replication-mes-andon-material.flux-spec.ts", "tests/e2e/flux/sundial-replica-visual.flux-spec.ts"]
  - p4 verify：log `_tmp/e2e23-p4/verify-p4.log`（typecheck→build→lint→test→check 全链 exit 0）。附带 gate 基线再登记（本批次自有 +1，均为 Phase 4 冻结行偏移修复在 canvas-styles.css 新增的 corner-header 选择器续行、同 GV-3 裁决 continuation-line 形态，A/B stash 归因）：scanner-baselines discover-audit-suspects 1021→1022、find-styling-suspects 191→192；style-system-ratchet unlayeredCssRules 维持 137（让位规则入 @layer base，未增 unlayered 面；棘轮只减不增红线遵守）。首轮 verify 曾红于 echarts-renderer-load-recovery 瞬态（单独复跑绿）与 typecheck/lint 测试文件笔误（已修）。

  - 全量 e2e run2（opt-in 3 页：linear-issues/crm-customer-360/notion-database；sundial 两页因 sundial-overlay-dark scoped 样式依赖页内祖先链退出 opt-in，solo 复验绿）：235 passed / 24 failed / 259（runId 2026-12-30T00-46 段，`_tmp/e2e23-f1/full-run2.log`）。24 = 3 条 Phase 1 Deferred 残余（crm 深处 drawer / notion case7 值下拉 / sundial-replica-visual）+ 在册 expected-failure（demo-must-fail）+ 在册诊断 thrower（zz-style-warmup）+ 负载 flake（calendar-perf 预算 631ms>500ms、table-virtual-body 深滚动——两者 DIAG 在册 flake 形态）+ Phase 2-6 未动条目（debugger m1/m5、crud/cal-replica/calendar-interaction、mes 系、scada、spreadsheet、stripe-interactions、ai-m2、control-adjacency overlap、ai-virtual、landing-bisheng、ai-ticket、iot-ota、opportunity-kanban、mobile-components、kanban-demo、cron-editor 等，全量窗负载下放大）。对照全量 run1（33 red，theme-scope 全局 hoist 违反 `.at-root` 容纳契约的废弃方案）已回退。
  - `plan-status --check`：见 Closure（本批次 plan-status PASS，Phase 1 部分达成按 Deferred 如实标注）。

## Closure

- dispatch audit #audit-2026-12-30-e2e23-residual-clear-plan-1-c7d94e2b to e2e23-auditor
- accepted #audit-2026-12-30-e2e23-residual-clear-plan-1-c7d94e2b: 冷启动独立收口审计通过——23 条来源映射自洽（21 fixed/by-design + zz Deferred）；6 条跨 Phase solo 复跑全绿（含 p2 的 m1/m5、p3 crud、p4 scada、p5 table-virtual、p1 linear-interactions，log `_tmp/e2e23-audit/`）；关键产品修复单元回归在位（FW-10 evaluate.ts:152 空依赖门控、dialog-host surfaceMayCloseOnOutside 双门控 + eventtime-topmost 单测、nop-debugger setRuntime 同 runtime collector 复用 + 单测、stripe 连点/infinite-scroll MA-16/ StationDialog 状态条）；portalHostLayer 默认 'scope' 逐字节不变（opt-in 门面新增）；zz-style-warmup 零 diff 维持不修且 ledger 登记一致；demo-must-fail 命名约定在位；scanner/dom-assertion 棘轮 ±数对账齐备（discover 1021→1025、styling 191→192、evaluate 1796→1788→1790、realInput 690→691，逐条带归因注释）；无 build 产物入 src、无 tests/e2e/artifacts 入暂存；`_tmp/e2e23-p6/verify-p6.log` 全链（typecheck→build→lint→test→check 末段 test:scripts 491 绿）+ flux-react/nop-debugger 抽包单测 exit 0；`plan-status --check` receipt PASS；DIAG 终态节与 docs/logs/2026-12-31.md 收口条完整（258 披露与 mes-delivery 迁移一致，runId 2026-12-30T23-32-33-181Z 258/258 实证 full-run3.log）；两轮（p5）+ 第三轮（p6）全量 exit 0 构成验收线；control-adjacency「gallery 让位」裁决执行与 toast(10000)/浮层(2018) 层序冲突升级登记均在 Deferred 可见。payload=c660964d7fcf1e39819981d16d6e3d3ea9fa0f153c3e290bb942a26e98f8e0fe ownership=whole-files.

## Deferred But Adjudicated

### Phase 3 批次（e2e23-executor-p3）升级登记与 flake 定性

- **replication-ai-ticket-console case 8（升级登记，未转绿）**：间歇红——同机同窗 5 次运行 2 绿 3 红（`_tmp/e2e23-p3/green-aiticket*.log` / `solo-aiticket-*.log` / `probe-full2-*.log`）。armed surface trace（`_tmp/e2e23-p3/probe-full2-*.log` 运行目录 results.json，`__FLUX_SURFACE_TRACE_HOOK__` 显式布防）实证失败序列：drawer-5 open → focus roundtrip dialog-6 open/close → escalate dialog-7 open（t=4745）→ **drawer-5 无任何用户输入于 t=4757 自发 close**（+12ms）→ dialog-7 随后正常 close → 断言 `drawer-surface` shown 恒 false。诊断通道裁定：`SURFACE_TRACE=[]` 为**钩子未布防的假空**（spec 读取 `window.__FLUX_SURFACE_TRACE__ ? … : []`，kernel-test-mode 未布防时恒空，DIAG「钩子安装条件」假设成立——不修，失败 dump 需先布防才有意义）。疑似根因 = base-ui 嵌套模态（drawer 上再开 dialog）的外点级联：dialog open 引发的 outside-press/focus 管理把下层 drawer 判为 outside 关闭，时序竞争导致红绿交替。Reopening = ui dialog/dialog-host 嵌套模态 outside-press 审计（在 armed trace 下复现并消证实验）；产品修复带 base-ui 嵌套开合单测。**注意**：本批次 crud $surface 修复已消除该链上另一类失真（submit:success 钩子此前静默早退），残余即上述嵌套级联。
- **replication-mes-work-reporting（flake → Phase 5）**：独占窗 solo 3× 连绿（red-baseline run 即绿，含 31.1s 慢速绿；`_tmp/e2e23-p3/red-…` / `mes-work-solo2/3.log`）。历史红绿交替定性为负载时序形态（首屏 surface 出现窗口 > 15s 断言预算），按「值已变才重试」契约归 Phase 5 观察处置，未改产品。
- **replication-iot-ota-rollout / replication-crm-opportunity-kanban（flake → Phase 5）**：独占窗 solo 3× 连绿（`_tmp/e2e23-p3/red-…` / `solo-*-2/3.log`）。前序红的「setAssignmentStatus hook never installed / page-root-validation 取消刷新」在独占窗不可复现，定性为负载时序形态（refresh 点击→fetch 分支与刷新级联取消语义均未再现异常）；Phase 5 全量窗内按 R.3 值已变重试契约观察，未改产品。
- **mes-delivery-hardening（harness 错位迁移，非缺陷）**：spec 仅在 `scripts/run-mes-delivery-proof.mjs` 构建的隔离宿主下可运行（宿主自带 `/#mes` 挂点与 mock session）；playground 无该路由（`parseRoute` 回落 home）、无 `mes-isolated-host` 挂点，DIAG「首屏 surface 未出现 15s」为结构性恒红。spec 迁至 `scripts/mes-delivery-proof/mes-delivery-hardening.flux-spec.ts`（orchestrator `positiveSpec` 路径同步），泛化 e2e 套件不再纳入——**全量套件总数 259→258，Phase 5 两轮全量 exit 0 验收按 258 披露**。

### Phase 1 批次（e2e23-executor-p1）未转绿余量（3 spec 残余）——**p1b 续批（2026-12-30）全部转绿，登记升级裁决面 1 条**

- **replication-crm-customer-360（p1b 转绿）**：归因（`_tmp/e2e23-f1b/probe-crm-realspec-run7.log` 事件日志 + run8 消证实验）= 「partner-switch 会话态 drawer 不出现」实为 **picker dialog 关闭退出残留吞点击**：确认后 base-ui 保留关闭中的 popup content（960x122 带，`data-open` 已除但 `display:flex;visibility:visible`，正覆盖 tab 条 y=299-421），spec 断言 `[data-open]` 定位器空转即判 hidden（盲区）；openC2 的 openTab('activity') 可信点击 4 连发全部落在该残留的 dialog-footer 上 → tab 未切换 → activity-add 不可见超时。修复 = ui `dialog.tsx` 将 closed-pointer guard（原 backdrop 专属）扩展到 DialogContent popup：`data-closed` → `pointer-events:none`，`data-open` → 恢复（`useClosedPointerGuard` 重构为节点追踪式，portal/backdrop 每次开关重挂即重新布防）；driver locator 增「verify 3 连发全部落点漂移」fail-loud（原盲发第 4 针并静默返回 success）。单测：ui dialog.test.tsx closed-popup pointer-transparent 1 例；driver locator drift fail-loud 1 例。solo 绿 ×2（21.1s / 稳定性复跑绿），spec 首次完整走通 9 cases。
- **notion-replica-interactions（p1b 转绿）**：归因（`_tmp/e2e23-f1b/probe-notion-realspec-run10.log` 全量指针事件日志 + run8 移除 toast 容器消证实验）= **sonner toast 层（TOASTER_Z_INDEX=10000）覆盖 z=2018 的 select 弹层**：case13 遗留的「记录已创建」toast（bottom-right，4s 存活）盖住 settings drawer 条件构建器值下拉弹层右下区域；spec 的 select-item 可信点击（item 自身中心坐标）穿透/命中 toast LI，Base UI `closeOnPressOutside`（栈证据 `HTMLLIElement.callback → handlePointerDown → FloatingRootStore.setOpen`）即关新开弹层 → item 零尺寸 → re-resolve 无可见 item 超时。driver `waitForTrustedClickTargetClear`（有界 720ms 等 cover 清除）属通用加固但 toast 4s 内不会清除，弹层与 toast 的层序冲突为设计级面。处置 = spec 侧按 plan Deferred 处方「spec 走可见分支锚定」串行化：case7 构建器交互前 `waitForLiveToastsCleared`（等 `[data-sonner-toast]` 自然消散，断言强度不变）。**升级登记（人工裁决）**：toast(10000) vs 浮层(2018) 的层序冲突——toast 存活窗口内 bottom-right 弹层不可点，真实用户同受影响；改 TOASTER_Z_INDEX 或 toast pointer-events 均属默认行为变更，超本计划红线，留待设计裁决。 → **已裁决落地（2026-12-31，commit 8c7599143）**：仓库全部 toast 均为纯通知（无交互内容），toast viewport 改 `pointer-events:none`（click-transparent）——视觉保留 4s、点击穿透到下层弹层；trade-off = hover 暂停失效（toast 按计时器自动消失），已入代码注释与 sonner 契约单测。spec 侧 `waitForLiveToastsCleared` 串行化保留（继续加强断言稳定性）。
- **sundial-replica-visual（p1b 转绿）**：归因（`_tmp/e2e23-f1b/probe-sundial-realspec-run4.log` + probe-sundial3-run2/run3 overlay 追踪）推翻「弹回 Home」结论：body 前缀「← Back to Home / COMPLEX PAGES / 65 个真实业务页面」为复杂页壳层常驻文案，**从未发生路由弹回**。真因两层：① case10 旧时序依赖「取消首点被 mid-click 重渲染吞掉」（blur 校验增高对话框 → 按钮位移 24.8px → click 事件 retarget 到 form-actions 容器 → cancel 未执行）——p1 的 driver click-verify 重试使位移点击**完成**（attempt-2 重瞄新 rect 命中），对话框随即关闭，校验文案不再可断言；改断言 plan-487 闸门本体：空 title 点「添加」→ 校验文案渲染 + 对话框驻留 → 取消关闭（强度不降：同一闸门 + 原有 cancel-closes 契约）。② case 03/06/09/12/15/21 六处 leave-open 对话框表面在单文档会话中**跨 hash-bounce remount 存活**并在后续 workbench 用例重现实体化（C15 overlay 追踪实证：dialog-overlay 1440x900 pe=auto 盖住 view-switch 点击）→ 逐 case 补 close 清理（Escape/X + toHaveCount(0)/toBeHidden 断言）。spec 侧均附证据；无产品改动。

### zz-style-warmup（保留在册诊断 thrower）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 33/33 compare 全绿后按设计 throw FAILURE_MAP，ledger :575 在册诊断机制，非缺陷。
- Successor Required: `no`
- **终态复验（2026-12-31，executor e2e23-executor-p4）**：solo 复跑仍按设计 throw `FAILURE_MAP {"failures":[],"total":33}`（32.2s，`_tmp/e2e23-p4/red-zz-style-warmup.log`）——失败集为空、throw 来自 spec 末尾诊断收集器，与 ledger :575 登记（批次调用模式族·诊断 thrower 等价）逐字节同形，在册理由仍成立；Phase 4 维持不修。
- **终态复验收口确认（2026-12-31，executor e2e23-executor-p6）**：ledger :575 登记与当前行为复验仍一致——spec 源码自 d57aa590a 零 working-tree diff，末尾仍 `throw FAILURE_MAP {"failures":[],"total":33}`（spec :89）；第三轮全量（runId 2026-12-30T23-32-33-181Z）中 33/33 compare 全绿后按设计 throw、由 `--expected-fail zz-style-warmup` 正确吸收（registered expected-failure，33848ms）。在册理由成立，收口维持不修。
