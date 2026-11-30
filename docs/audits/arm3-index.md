# arm3 Master Index（Audit Remediation Round 3）

> Status: active（M0 初始化 2026-12-01；同日 MA 全部执行、MR 首批修复落地）
> Roadmap: `docs/backlog/audit-remediation-r3-roadmap.md`（状态唯一权威）
> Mission: `docs/archive/missions-2026-11-22/audit-remediation-r3.json`
> 矩阵: `docs/audits/arm3-scope-and-dimension-matrix.md`

## 基线区（M0 实测 2026-12-01）

| 门禁             | 结果                             | 备注                                                                                                                                                                                                                   |
| ---------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck` | exit 0                           | 含在飞 WIP 树                                                                                                                                                                                                          |
| `pnpm test`      | exit 0（91/91 任务，turbo 缓存） | `--force` 全绿证据：commit `ee6837593`（2026-11-30）                                                                                                                                                                   |
| `pnpm check`     | exit 1（5 scanner 超基线）       | discover 996>986 / async 451>444 / react19 707>705 / perf 126>123 / non-retained 164>162——归因**并行会话在飞 WIP 未跟踪新文件**（stash 探针：tracked 改动仅 discover+5/async+5）；按 11-02 先例登记为在飞瞬态；MV 复测 |
| HEAD             | `ee6837593`                      | 工作树含并行会话在飞 WIP——避让（roadmap 横切 1）                                                                                                                                                                       |

## 报告登记表

| Work Item             | 报告路径                                                             | P0  | P1  | P2/P3                    |
| --------------------- | -------------------------------------------------------------------- | --- | --- | ------------------------ |
| M0                    | 本文件 + `arm3-scope-and-dimension-matrix.md`                        | —   | —   | —                        |
| MA1.1                 | `2026-12-01-0028-arm3-MA1.1-core-runtime-deep.md`                    | 0   | 1   | 4 P3                     |
| MA1.2                 | `2026-12-01-0030-arm3-MA1.2-basic-renderers-deep.md`                 | 0   | 1   | 1 P3                     |
| MA1.3                 | `2026-12-01-0039-arm3-MA1.3-content-scheduling-ai-deep.md`           | 0   | 0   | 1 P2+1 P3                |
| MA1.4                 | `2026-12-01-0043-arm3-MA1.4-designer-office-deep.md`                 | 0   | 1   | 3 P2                     |
| MA1.5                 | `2026-12-01-0028-arm3-MA1.5-domain-platform-deep.md`                 | 0   | 4   | 1 P3（另 5 项在飞-转交） |
| MA2.1                 | `2026-12-01-0032-arm3-MA2.1-core-runtime-adversarial.md`             | 0   | 2   | 3 P2+1 P3                |
| MA2.2                 | `2026-12-01-0029-arm3-MA2.2-renderers-adversarial.md`                | 0   | 2   | 2 P3                     |
| MA2.3                 | `2026-12-01-0030-arm3-MA2.3-designer-office-platform-adversarial.md` | 0   | 3   | 3 P2+4 P3                |
| MA3.1–3.4（合并报告） | `2026-12-01-0022-arm3-MA3-complex-pages-uiux.md`                     | 1   | 1   | 3 P2+2 P3                |

## P0 追踪区

| P0 ID        | 发现                                                                                                                                                                                                                                                                                                                                                    | 处置路径                                                                                                                                                                                                                                                                                                            | 状态     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| P0-MA3.1-001 | flow-designer playground host 编辑回路断链：palette 添加后 undo/redo/restore/save 永久 disabled、脏标不翻转。三层根因：① scope 数据缺 `isDirty` 别名（`buildDesignerScopeData` 只发 `dirty`，schema 契约 `${isDirty}`）；② 工具栏未订阅 host 作用域 store，replace 后无重渲染；③ React Compiler 缓存 items 映射（version 值非追踪依赖），渲染体不重执行 | 修复：`designer-context.ts` 加 `isDirty` 别名 + `designer-toolbar.tsx` version 订阅（`useSyncExternalStore`）+ 文件级 `'use no memo'`（known-failure-mode #2 先例）。回归测试 `designer-page.toolbar-reactivity.test.tsx`（StrictMode 下先红后绿，变异验证过）+ 浏览器 live 复验（添加后 badge=未保存、三按钮启用） | `closed` |

## P1 Finding 索引区

| Finding ID   | 包/面                           | 一句话                                                                                                                                  | 来源  | 状态                 | 修复                                                                                                                                                                                                                    |
| ------------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-MA1.1-001 | flux-core snapshot-index        | compile 每次写 SnapshotId→registry 条目零释放 → 长会话确定性内存泄漏                                                                    | MA1.1 | `closed`             | R1.1；R1.1 修复：releaseSnapshotRegistry/snapshotRegistrySize API + CompiledSchema.snapshotId + schema-renderer useDeferredDispose 接线 + compile 错误路径自回收；flux-core 863 / flux-compiler 593 / flux-react 642 绿 |
| P1-MA1.2-001 | echarts-renderer                | loadFailed 状态机缺口：chunk 失败后无复位路径、canvas 卸载使重试静默早退，永久卡加载失败                                                | MA1.2 | `closed`             | R1.2；R1.2 修复：canvas 常驻挂载 overlay 化 + loadFailed 成功侧唯一复位 + 有界单次自动重试 + error>loading>empty 分支序；flux-renderers-data 1189 绿                                                                    |
| P1-MA1.4-001 | xyflow Escape 回滚              | rollback/deselect 只写 RF 本地层绕过 core 文档通道，adoptSnapshotPosition 会把取消位置吞回                                              | MA1.4 | `closed`             | R1.3；R1.3 修复：Escape 回滚走 handleNodesChange→onMoveNode core 通道 + 签名刷新防吞回 + deselect 经 rfSelectionBridge 上报；plan 738 判别测试原位升级，包级 323 绿                                                     |
| P1-MA1.5-001 | flux-test-server console-server | /api/run **与 WS console.command.rerun** 路径守卫缺 basename+sep → 兄弟目录 spec 可达 runner（closure audit 发现 rerun 残缺，同日闭环） | MA1.5 | `closed`             | 本轮修复（两通道 guard 对齐 /api/source）+ 回归测试                                                                                                                                                                     |
| P1-MA1.5-002 | run-history runId 解码          | 疑似 runsDir 外任意文件读                                                                                                               | MA1.5 | `closed（误报裁定）` | 实测 `isSafeRunId` 已拒绝 `%2f`/`..` 全形态（探针 null），finding 不成立                                                                                                                                                |
| P1-MA1.5-003 | gateway WS 握手                 | 无 Origin 校验 → 任意网页可连入驱动 console                                                                                             | MA1.5 | `closed`             | 修复：Origin≠Host 拒绝升级；gateway.test 11/11 绿                                                                                                                                                                       |
| P1-MA1.5-004 | console-server JSON.parse       | 畸形请求 uncaughtException 击穿全进程                                                                                                   | MA1.5 | `closed`             | 修复：run/watch 路由 try/catch→400；回归测试绿                                                                                                                                                                          |
| P1-MA2.1-001 | action-core debounce            | parallel 子动作共享全局 debounce key 池，同 key 兄弟被静默 cancel 违反契约                                                              | MA2.1 | `closed`             | R2.1；R2.1 修复：parallel 分支 debounce key 加 #parallel:<branchIndex> 隔离，顺序 dispatch 语义不变；兄弟互不取消契约测试钉                                                                                             |
| P1-MA2.1-002 | runtime scope 快路径            | 三处直调 setSnapshot 绕过 DANGEROUS_KEYS 消毒 → `__proto__` 视图原型注入                                                                | MA2.1 | `closed`             | 修复：导出 `sanitizeSnapshot` 并在 schema-renderer/render-nodes/runtime-host-projection-scope 三处消毒 + 回归测试（host-projection-scope 4/4）                                                                          |
| P1-MA2.2-001 | calendar offset ISO             | parseUTCDate 丢偏移后缀 → 偏移事件错位 + 双解析器分歧                                                                                   | MA2.2 | `closed`             | R2.2；R2.2 修复：parseUTCDate 保留偏移语义统一 UTC instant，纵横布局共用                                                                                                                                                |
| P1-MA2.2-002 | calendar UTC-midnight           | 本地时区格式化 → 负偏移时区标题/aria 错日错月                                                                                           | MA2.2 | `closed`             | R2.2；R2.2 修复：展示层 formatUTCDate 强制 UTC——NY 时区标题/aria 不再回退一天；scheduling 1111 绿含 plan 836 回归                                                                                                       |
| P1-MA2.3-001 | editor-core undo                | 事务中 undo 静默吞历史步 + 清 redo 链                                                                                                   | MA2.3 | `closed`             | R2.3；R2.3 修复：三包统一事务守卫（undo/redo 事务活跃时硬拒绝、栈零触碰、可观察拒绝信号）                                                                                                                               |
| P1-MA2.3-002 | flow-designer-core undo         | 拖拽事务中 Ctrl+Z 销毁 gesture 编辑                                                                                                     | MA2.3 | `closed`             | R2.3；同 R2.3 统一守卫（flow-designer-core lifecycleHookError 通道，快捷键路径可观察拒绝）                                                                                                                              |
| P1-MA2.3-003 | spreadsheet-core                | handleUndo/Redo 未判 transactionDoc（审计称同构失真）                                                                                   | MA2.3 | `closed（误报裁定）` | 与 plan 598 G3 pin 冲突——事务内 undo=操作时点语义（drift 恢复）为已裁决契约，守卫使 2 个既有 pin 红（cx18/editor-core-adapter）；守卫已回退，finding 驳回（审计漏看 plan 598 裁决）；spreadsheet-core 236/236 恢复绿    |
| P1-MA3.3-001 | complex-pages 弹窗              | 新增弹窗打开后焦点不进入 dialog（activeElement=BODY）                                                                                   | MA3   | `closed`             | R3.1；R3.1 修复：rAF 停顿 48ms timer 兜底 + 受控复开重武装 + DialogHost finalFocus 显式归还触发元素/堆叠逐层；ui 380 / flux-react 647 绿 + Headless Chrome 三 case 实证                                                 |

### arm2 带入项对账（MR0.2）

| ID                                               | 裁决                                                                                                                        |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| P1-MA2.3-001（arm2；barcode 媒体 IO INV-2 提案） | `open（待人审）`——通道实施前保持 open；提案在 `docs/discussions/2026-10-24-env-camera-channel-inv2-proposal.md`，需人类裁决 |
| P1-MA4.2-002（arm2；signature capability 漂移）  | `delegated → arm2 R3.12`（MR4.0 案 B 已裁决归并；现场核实 plan 748 已对齐 undo/export 声明）                                |
| P1-MA9.2-001（arm2；ComponentHandle 5 成员漂移） | `部分收敛`——plan 748 已闭 4/5，ai-chat 成员归 arm2 R3.12 successor 跟踪                                                     |
| arm2 R3.2–R3.10 状态表回写缺口                   | `closed`——MR0.1 已回写 8 行 `done`（plans 739-747 收口记录在案）                                                            |
| arm2 MV/MG 缺口                                  | `closed`——MV/MG 两行状态已为 `done`（2026-10-24 收官链），本轮补 R3.x 回写后 arm2 状态机自洽                                |
| GV2（plan 816 header draft）                     | `closed`——已由 plan 864 G1 勘注解决（本轮核实）                                                                             |

## Deferred 区（P2/P3）

各报告 §deferred：合计 P2×12、P3×19（含 MA1.5 在飞-转交 5 项、MA3 未覆盖面披露）。不入 MR 范围（范围纪律）。

## MR 裁决（MR4.0 跨维度）

- undo 家族（MA2.3-001/002/003）与 P1-MA1.4-001 同属"undo/事务守卫"跨包根因族 → R2.3 单行统一修（事务守卫模式一次落地四包）。
- calendar 时区双 finding（MA2.2-001/002）同根（UTC-midnight 模型 vs 本地展示）→ R2.2 单行统一修。
- 其余无跨维度冲突。
