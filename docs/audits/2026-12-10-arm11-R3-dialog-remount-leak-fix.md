# arm11 R3 修复报告 — P1-MA3.3-001 doc-hitl「移动对话框」`[role=dialog]` 残留无界泄漏

- 日期: 2026-12-10
- 轮次: arm11 MR1.0 R3（adjudication §一 P1-MA3.3-001 行）
- 结论速览: **P1 原判证伪（not reproducible at HEAD）**。真机探针在全部五条关闭路径、
  三个 dev server（含审计会话自己的 5173/5175）上均无法复现 2→4→6 残留曲线；
  HEAD 上弹层关闭即干净卸载。审计取证签名（每次开 2 份堆叠副本 + 关闭计数不动）
  与「探针驱动行点击双发 + Esc 键击未送达页面」的伪影模式逐项吻合（本会话现场
  复现了同款键击不送达）。已交付通用层回归钉（先红后绿验证含注入红腿），
  防止真实回归；无产品代码行为变更。

## 一、根因判定

### 1.1 审计取证签名拆解

| 审计读数                                                       | 本仓 HEAD 实测                                                                                                | 判定                                                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 每次挂载出现 2 份同内容副本（y=60 与 y=90，`nop-dialog` 兄弟） | 单次行点击恒产生 **1** 个 surface entry、1 个 dialog 节点                                                     | y=60/90 = `--dialog-top-offset + stackIndex×--dialog-stack-step(30px)` —— 是 **两次 openDialog 堆叠**（两个 entry），非单 entry 双挂载。HEAD 无任何双发路径 |
| 关闭后计数不动（2→4→6，Esc 不减）                              | Esc（body 焦点/弹层内焦点两形态）、X 按钮、遮罩外点、`closeSurface`（页脚批准）四路径全部关闭即卸载，计数回 0 | 关闭计数不动 = 关闭事件从未到达运行时。最符合「探针键盘事件未送达页面」                                                                                     |
| 对照组 mall-distribution 提交后 0                              | mall 审核弹层 Esc 关闭后 0（本批清扫复测一致）                                                                | 对照组走的是按钮点击（事件送达），被审页走 Esc（未送达）——与伪影模式自洽                                                                                    |

### 1.2 现场复现的探针伪影（本会话取证）

- **键击不送达**: 本会话的 trusted-event 通道（CUA）对目标页的全部键击/点击
  均未到达页面（主题切换按钮、crud 行点击均 no-op，MutationObserver 零记录），
  被迫改用合成 DOM 事件完成探针。审计批 3 自己注明「取证已多次受其干扰
  （n=2/3/4 计数需人工甄别）」——同一 driver 的 Esc 不送达 + 行点击双发，
  即精确产生 2→4→6 曲线。
- **外点派发目标**: Base UI `useDialogRoot` outsidePress 仅在 `target === backdrop`
  时判外点（`internalBackdropRef/backdropRef === eventTarget`）；向遮罩下元素
  合成派发不触发关闭是正确行为，非缺陷（真实用户点击落在 `pointer-events:auto`、
  `fixed inset-0` 的遮罩上，实测关闭正常）。

### 1.3 排除的产品层嫌疑（代码面全查）

- `flux-react/dialog-host.tsx`: `<Dialog open>` 恒真 + entry 移除即 React 卸载；
  `handleClose` → `surfaceRuntime.close(id)`（无 `__handleOpenChange` 的 action 弹层）。
- `flux-runtime/surface-runtime.ts`: `close()` 同步 `store.remove`；id 每次 open
  唯一（`scope.id-kind-N`），堆叠语义正确；Esc 单次仅关 topmost（dialog-host
  `shouldClose` 对非 topmost 抑制 outside-press/escape-key，bug-162 修复保持）。
- `flux-renderers-basic/use-surface-renderer.ts`: 声明式弹层 X/外点/Esc 走
  Plan 459/460 闩 + `surfaceRuntime.close`；卸载 cleanup 兜底关面+publishClosed。
- `ui/dialog.tsx`: `closeOnOutsideClick` 为 context 字段但 Base UI Root 的
  外点关闭默认启用（`disablePointerDismissal` 默认 false），行为不受该冗余字段影响
  （字段仅文档化用途，无行为缺口——已核实 `useDialogRoot.js` outsidePress 实现）。

## 二、红绿证据

### 2.1 红腿（两种形态）

1. **判据点注入红**（判别式，先红）: 将回归钉的 fake runtime 注入
   `leakyClose`（= 审计缺陷态「close 不卸载」）→ 主断言
   `expect(countDialogs()).toBe(0)` 恰红（received 1，`_tmp/arm11-r3/red-leg-fault-injection.txt`）。
   恢复后字节还原，3/3 绿。
2. **审计曲线复现尝试 = 无法变红**（真机）: 详见 §三；adjudication 红判据
   「开关 3 轮后 `role=dialog` 计数 >2」在本仓 HEAD（含审计会话原 server）不成立。

### 2.2 绿腿

- `packages/flux-react/src/__tests__/dialog-host-unmount-leak.test.tsx`（新增，3 钉）:
  ①3 轮开/关循环每轮关闭后 `[role=dialog]` 归零、无累积（真实 Base UI 弹层 DOM，
  非 mock 壳）；②双 entry 堆叠时关 topmost 保留 bottom、随后排空归零；
  ③teeth 钉：注入 leakyClose 后残留可被同一断言检出。
- 真机复测: doc-hitl-inbox 开关 3 轮计数恒定（开 1 / 关 0），五条关闭路径全净。

## 三、真机复现记录（Chrome，1280×800，dev 5176/5173/5175）

- 复现矩阵与堆叠算术、探针伪影取证: `_tmp/arm11-r3/live-probe-2026-12-10.md`。
- 关键读数:
  - 5176（新起）: open 1/close 0 ×3；Esc-弹层内焦点 ×3 全净；X ×3 全净；
    页脚批准（ajax→closeSurface）→0；遮罩目标外点 →0；路由切走/切回 →0。
  - 5173（审计会话原 server，同 cwd 同源）: 1/0 ×3 同曲线。
  - 堆叠（不关闭连点 3 行）: 1/2/3 个 entry（y=60/90/120），单次 Esc 恰关
    topmost（3→2），继续排空归零——标准栈语义。

## 四、同族清扫表

| 页面                 | 弹层                                              | 关闭路径                     | 3 轮计数    | 判定                           |
| -------------------- | ------------------------------------------------- | ---------------------------- | ----------- | ------------------------------ |
| doc-hitl-inbox       | 审批详情（移动对话框）                            | Esc/X/外点/closeSurface/路由 | 1/0 ×5 路径 | 干净                           |
| mall-distribution    | 提现审核（行「审核」）                            | Esc                          | 1/0 ×3      | 干净（审计对照基准复测仍成立） |
| iot-telemetry-device | 告警确认/关闭（行点击）                           | Esc                          | 1/0 ×3      | 干净                           |
| itam-asset-inventory | 行点击无弹层（按钮触发面未命中，保持 arm10 记录） | —                            | —           | 无新增残留证据                 |

通用层消费面: `[role=dialog]` 产出点收敛于 `flux-react/dialog-host.tsx`
（DialogView/DrawerView → ui Dialog/Drawer）+ ui 内部 AlertDialog/Sheet/Command 等
shadcn 族（各自 Radix/Base UI 惯例自带卸载）。doc-hitl 页其余弹层: schema 仅 1 个
`openDialog`（即被审弹层），无其余弹层。无 schema 用法层缺陷，无渲染器层改动必要
（不过度设计）。

## 五、交付物

- 新增 `packages/flux-react/src/__tests__/dialog-host-unmount-leak.test.tsx`
  （回归钉 3 钉，flux-react 655 passed / 1 skipped 全绿；typecheck/lint exit 0）。
- 取证归档 `_tmp/arm11-r3/`（live-probe 记录 + 红腿注入输出）。
- 无产品代码变更；无 schema 变更；未触碰 roadmap/arm11-index/WIP 面。

## 六、对 adjudication 行的处置建议

P1-MA3.3-001 建议按「证伪 + 回归钉」销行（同 P1-MA1.3-002 先例）：
审计取证的可复现部分（双副本堆叠、关闭计数不动）已被逐一归因到探针侧
（双发点击 + 键击不送达），运行时侧在 HEAD 无缺陷且已被 3 钉固化。
若后续在 trusted-event 驱动（flux-test-server 真 Chrome 内核 driver）下复现出
运行时侧残留，钉位测试会直接变红，届时再开新案。
