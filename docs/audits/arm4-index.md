# arm4 Master Index（Audit Remediation Round 4）

> Status: active（2026-12-02 M0 初始化）
> Roadmap: `docs/backlog/audit-remediation-r4-roadmap.md`（状态唯一权威）
> 矩阵: `docs/audits/arm4-scope-and-dimension-matrix.md`

## 基线区（M0 实测 2026-12-02）

| 门禁             | 结果                      | 备注                                                                             |
| ---------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `pnpm typecheck` | exit 0（48/48 包）        | 含在飞 WIP 树                                                                    |
| `pnpm check`     | exit 1（在飞 WIP 既有项） | `packages/flux-formula/src/evaluator.ts` 等并行会话 WIP 瞬态，本轮要求零新增命中 |
| HEAD             | `74a21ef95`               | 含并行会话在飞 WIP（避让）                                                       |

## 报告登记表

| Work Item | 报告路径                                                  | P0  | P1  | P2/P3                                                                                                                     |
| --------- | --------------------------------------------------------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------- |
| M0        | 本文件 + `arm4-scope-and-dimension-matrix.md`             | —   | —   | —                                                                                                                         |
| MA1.1     | `2026-12-02-arm4-MA1.1-core-runtime-deep.md`              | 1   | 2   | 1 P2                                                                                                                      |
| MA1.2     | `2026-12-02-arm4-MA1.2-renderers-platform-deep.md`        | 0   | 1   | 3 P2 + 3 P3                                                                                                               |
| MA1.3     | `2026-12-02-arm4-MA1.3-designer-office-deep.md`           | 0   | 5   | 0                                                                                                                         |
| MA2.1     | `2026-12-02-arm4-MA2.1-core-adversarial.md`               | 0   | 3   | 1 P2 + 3 P3                                                                                                               |
| MA2.2     | `2026-12-02-arm4-MA2.2-renderers-security-adversarial.md` | 1   | 3   | 2 P2（报告含负结果记录）                                                                                                  |
| MA3.1     | `2026-12-02-arm4-MA3.1-office-designer-uiux.md`           | 0   | 0   | 3 P2 + 5 P3                                                                                                               |
| MA3.2     | `2026-12-02-arm4-MA3.2-industrial-data-debugger-uiux.md`  | 0   | 1   | 6 P2 + 5 P3                                                                                                               |
| Closure   | `2026-12-02-arm4-closure-audit.md`                        | —   | —   | Round 1 `fail`（5 Blocking）→ Round 2 `fail`（2 Blocking）→ Round 3 **`pass-with-minors`**（0 Blocking，2026-12-03 闭环） |

## P0 追踪区

| P0 ID        | 发现                                                                                                                                 | 处置路径                                                                                                                      | 状态     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| P0-MA1.1-001 | `node-source-prop-controller.ts` dispose() 中止在飞 fetch 未重置 currentRunState → StrictMode 重挂载命中去重早退，节点永久卡 loading | 即时修复：dispose() 清空 currentRunState + StrictMode 模拟重挂载回归测试                                                      | `closed` |
| P0-MA2.2-001 | `flux-print-core/src/render-html.ts` page.background 未消毒直插 style 属性，经 export-pdf innerHTML 非沙箱挂载 → 存储型 XSS          | 即时修复：cssSafe 扩展剥离 `"'<>\`` 引号族 + page.background 走 safeColor + image fit 消毒 + XSS 回归测试（print-core 89 绿） | `closed` |

## P1 Finding 索引区

| Finding ID   | 包/面                            | 一句话                                                                                                          | 来源  | 状态     | 修复                                                                                                                                                                                                                                                               |
| ------------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1-MA1.1-002 | flux-react node-renderer-effects | 仅 onMount 无 onUnmount 时 cleanup 同步清 lastInitKeyRef 绕过微任务防抖 → StrictMode onMount 双触发             | MA1.1 | `closed` | cleanup 统一走 queueMicrotask resolveUnmount（类型放宽 undefined）                                                                                                                                                                                                 |
| P1-MA1.1-003 | flux-react schema-renderer       | 原始 useEffect cleanup 在 StrictMode 模拟卸载时同步注销 rootActionScope 命名空间，击穿 useDeferredDispose       | MA1.1 | `closed` | 命名空间注销移入 useDeferredDispose dispose 回调                                                                                                                                                                                                                   |
| P1-MA1.2-001 | flux-renderers-industrial        | undo/redo 缺 isInTransaction 守卫 → 拖拽事务中 Ctrl+Z 弹 redo 栈 + commit 用 stale 快照算 diff，undo 栈永久背离 | MA1.2 | `closed` | runtime-mutators undo/redo 加 isInTransaction 硬拒（同 arm3 R2.3 家族守卫）；industrial 1725 绿                                                                                                                                                                    |
| P1-MA1.3-001 | editor-core                      | revert() 未清 txStart → 活动事务悬空阻断 undo/redo                                                              | MA1.3 | `closed` | revert() 补 `txStart = null`；editor-core 44 绿                                                                                                                                                                                                                    |
| P1-MA1.3-002 | flow-designer-core               | rollbackTransactionState off-by-one 漏最内层回滚 ID 且重复目标 ID                                               | MA1.3 | `closed` | 循环改为 `innerStack.length - 1` 全量收集；flow-designer-core 223 绿                                                                                                                                                                                               |
| P1-MA1.3-003 | spreadsheet-core                 | applySortRange(hasHeader) preservedCells 用 startRow 前边界 → 表头行被排序永久删除                              | MA1.3 | `closed` | preservedCells 边界改 `cell.row < startRow`；spreadsheet-core 236 绿                                                                                                                                                                                               |
| P1-MA1.3-004 | spreadsheet-core                 | applyDeleteRow/Column 未收紧合并区尾边界 → 合并区静默扩张覆盖移入单元格                                         | MA1.3 | `closed` | 尾边界 clamp（`row - 1`/`col - 1`）+ 退化合并过滤                                                                                                                                                                                                                  |
| P1-MA1.3-005 | nop-debugger                     | capture-uploader dispose 无 disposed 标志 → 在飞 pump 继续循环/调度重试定时器                                   | MA1.3 | `closed` | disposed flag + pump 循环/定时器守卫；nop-debugger 349 绿                                                                                                                                                                                                          |
| P1-MA2.1-001 | flux-react render-nodes          | fragment/dialog-body 编译每 Compile 永久新增 snapshotRegistries 条目（R1.1 只接了根通道）                       | MA2.1 | `closed` | R1：强 `Map` + `ownerSnapshotIds` `WeakMap` 反向索引 + `releaseSnapshotsOfOwner`（`schema-compiler` `releaseSnapshots()` → `flux-runtime` `dispose()` 接线），确定性按 compiler owner 回收、无 GC 抖动、保留共享 registry 兄弟与 `dialog-reopen-compile-once` 契约 |
| P1-MA2.1-002 | action-core                      | plugin.afterAction 抛错逃逸 dispatch（跳过兄弟/onError 链 + 未处理拒绝），与 beforeAction 保护不对称            | MA2.1 | `closed` | R2：emitAfterAction try/catch → ctx.onActionError 路由                                                                                                                                                                                                             |
| P1-MA2.1-003 | flux-react schema-renderer       | prepare effect deps 含 props.env identity → inline env 宿主每次渲染全量重编译+闪烁                              | MA2.1 | `closed` | R3：deps 收窄为 props.env.importLoader                                                                                                                                                                                                                             |
| P1-MA2.2-002 | flux-print-core                  | cssSafe 未剥离双引号族 → 6+ 处 style 拼接点 HTML 属性逃逸 XSS                                                   | MA2.2 | `closed` | 同 P0-MA2.2-001 一并修复（cssSafe 引号族 + fit 消毒）                                                                                                                                                                                                              |
| P1-MA2.2-003 | flux-print-renderers             | print-designer-canvas 卸载不取消挂起 rAF、不收口拖拽事务                                                        | MA2.2 | `closed` | 卸载 effect：cancelAnimationFrame + pending 清空 + endDrag；print-renderers 86 绿                                                                                                                                                                                  |
| P1-MA2.2-004 | flux-test-server                 | /api/run 与 /api/watch POST 请求体无界累积 → 本地进程 OOM                                                       | MA2.2 | `closed` | 64KB 上限 + 413 + req.destroy() 双端点                                                                                                                                                                                                                             |
| P1-MA3.2-001 | playground dashboard-demo        | Saved Layout 卡 schema 用 json-view 不存在的 `data` 属性 → 保存回显链路死                                       | MA3.2 | `closed` | R4：`data:`→`value:` 对齐 renderer 声明                                                                                                                                                                                                                            |

## Deferred 区（P2/P3，全量 32 条逐 ID 登记）

| Finding ID   | 来源  | 级别  | 处置状态                 | 摘要                                                                                                                |
| ------------ | ----- | ----- | ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| P2-MA1.1-004 | MA1.1 | P2    | `deferred`               | `StabilityTracker.noteScopeWrite()` debounce timer 覆盖活动 `acquire('scopeDebounce')` lease                        |
| P2-MA1.2-002 | MA1.2 | P2    | `deferred`               | report viewer DOM 回放：quoted-printable 逐字节 `String.fromCharCode` 破坏 UTF-8 多字节 CJK 内容                    |
| P2-MA1.2-003 | MA1.2 | P2    | `deferred`               | console TR6 hash 路由：`#/runs/<runId>` 仅冷启动生效，后续 hashchange 只切 tab 不打开 run 详情                      |
| P2-MA1.2-004 | MA1.2 | P2→P0 | `merged -> P0-MA2.2-001` | print `render-html`：`page.background` 未经 `cssSafe`/`safeColor` 插值（已在 MA2.2 升级并案至 `P0-MA2.2-001` 闭环） |
| P3-MA1.2-005 | MA1.2 | P3    | `deferred`               | console WS 通道无 close/error 处理：gateway 断开后 live 面静默失联                                                  |
| P3-MA1.2-006 | MA1.2 | P3    | `deferred`               | `parseMhtmlSnapshot` 重复 `Content-Type: text/html` 死条件                                                          |
| P3-MA1.2-007 | MA1.2 | P3    | `deferred`               | 3d `three-canvas` 进度合帧 rAF 未在 unmount 取消                                                                    |
| P2-MA2.1-004 | MA2.1 | P2    | `deferred`               | `ImportStack.push()` 异步 frame 在 await 期间不可 pop（卸载竞态泄漏 owned actionScope）                             |
| P3-MA2.1-005 | MA2.1 | P3    | `deferred`               | 组合 scope store `lastChange` 预追踪仅覆盖 own 通道                                                                 |
| P3-MA2.1-006 | MA2.1 | P3    | `deferred`               | reaction debounce 窗口内第二次 schedule 丢弃首批 changedPaths                                                       |
| P3-MA2.1-007 | MA2.1 | P3    | `deferred`               | `AsyncGovernanceStore.markCancelled` 零调用方且不减 `activeHandles`                                                 |
| P2-MA2.2-005 | MA2.2 | P2    | `deferred`               | `PrintDesignerCanvas` 拖拽未做指针捕获且 `onPointerLeave` 提前截断手势                                              |
| P2-MA2.2-006 | MA2.2 | P2    | `deferred`               | `flux-renderers-industrial` `attachEditorAdapter` 卸载时未闭合进行中 transform 事务                                 |
| P2-MA3.1-001 | MA3.1 | P2    | `deferred`               | page-designer 与 print-designer 主按钮 focus 后无可见焦点指示（WCAG 2.4.7）                                         |
| P2-MA3.1-002 | MA3.1 | P2    | `deferred`               | taskflow-designer 节点副标题文本静默截断、无逃生口                                                                  |
| P2-MA3.1-003 | MA3.1 | P2    | `deferred`               | taskflow-designer 连线手柄 8×8px、边标签高 23px（低于 WCAG 2.5.8 最小 24×24）                                       |
| P3-MA3.1-004 | MA3.1 | P3    | `deferred`               | word-editor 保存状态条文档预览文本截断无 title                                                                      |
| P3-MA3.1-005 | MA3.1 | P3    | `deferred`               | word-editor 工具栏无可发现的撤销入口                                                                                |
| P3-MA3.1-006 | MA3.1 | P3    | `deferred`               | print-designer dark 态纸面保持纯白                                                                                  |
| P3-MA3.1-007 | MA3.1 | P3    | `deferred`               | print-designer 页码元素目标高度 23px（<24px）                                                                       |
| P3-MA3.1-008 | MA3.1 | P3    | `deferred`               | react-flow 缩放控件为库内原生 button（无 `data-slot`，有 title 兜底）                                               |
| P2-MA3.2-002 | MA3.2 | P2    | `deferred`               | dashboard Revenue KPI 主数值静默截断无 title/tooltip 逃生口                                                         |
| P2-MA3.2-003 | MA3.2 | P2    | `deferred`               | scada-editor 保存动作无可感知反馈（toast 未接 host、sessionDirty 回显为空）                                         |
| P2-MA3.2-004 | MA3.2 | P2    | `deferred`               | scada-editor 800px 视口整页横向溢出 298px（C1/C4）                                                                  |
| P2-MA3.2-005 | MA3.2 | P2    | `deferred`               | dashboard 800px 视口面板内容溢出边框叠印相邻区域（chart SVG 越界 86px）                                             |
| P2-MA3.2-006 | MA3.2 | P2    | `deferred`               | debugger-lab「Wait For API / Screenshot」异步按钮未 await → 输出恒 `{}` 且未捕获 promise rejection                  |
| P2-MA3.2-007 | MA3.2 | P2    | `deferred`               | debugger-lab AI Copilot 状态标签在深色渐变卡上对比度 ≈1.3:1                                                         |
| P3-MA3.2-008 | MA3.2 | P3    | `deferred`               | pivot-table 返回按钮为 icon-only 且无 aria-label/title                                                              |
| P3-MA3.2-009 | MA3.2 | P3    | `deferred`               | debugger-lab CID 输入框无关联 label（仅 placeholder）                                                               |
| P3-MA3.2-010 | MA3.2 | P3    | `deferred`               | 面板/列宽拖拽把手命中区 4px / 7px（<24px）                                                                          |
| P3-MA3.2-011 | MA3.2 | P3    | `deferred`               | pivot Filtered 卡 AVG 利润数值被单元格截断为「168....」                                                             |
| P3-MA3.2-012 | MA3.2 | P3    | `deferred`               | debugger 浮动面板默认落位（bottom-left）遮挡宿主页左列「SNAPSHOT & DIAGNOSTICS」区                                  |

## Closure 审计（独立子代理）

- Round 1（2026-12-02）：verdict `fail`，5 Blocking（BLK-1 XSS 残余拼接点、BLK-2 R1 WeakRef 无效 + GC-flaky、BLK-3 transactions 回滚顺序破坏 `core.ts:608` 返回值、BLK-4 console-server 复制粘贴新增 clone、BLK-5 报告与 32 条 P2/P3 漏登）。
- Round 2（2026-12-03，由 arm5 `MR0.1` 独立 fresh 子代理冷复审）：BLK-2（`releaseSnapshotsOfOwner` 强 Map + 反向索引）、BLK-3（栈序回滚 + 3 用例）、BLK-4（`readJsonBody` 零 clone）通过；verdict `fail`，2 残余 Blocking：① BLK-1 `render-html.ts` 8 处数值型 JSON 字段未做有限数值校验仍可属性逃逸；② BLK-5 Deferred 区未按 ID 登记全部 32 条 P2/P3 且存在归属错位。
- Round 3（2026-12-03，独立 fresh 子代理终审）：verdict **`pass-with-minors`**（**0 Blocking**；BLK-1 全部 12 处数值插值 + 全量属性消毒通过、BLK-5 32/32 ID 零漏零错通过、4 项 Minor 与账目修正通过；详情见 `docs/audits/2026-12-02-arm4-closure-audit.md` Round-3 节）。arm4 正式收官。
