# arm9 round-02 — designer 命令路由 "payload 键污染" 兄弟路径 + 兼容性契约考古

- 日期：2026-12-07
- 承接：arm8 R2 修复了 `createHostActionProvider` 的 `type` 判别键劫持（`packages/flux-core/src/host-action-provider.ts` 现已 `delete args.type` 后 re-assert）。本轮排查同族"payload 键污染"兄弟路径与文档承诺的兼容性规则。
- 去重：与 AR8-01 同族不同实例的条目均已标注；flow-designer bespoke 路由核查为安全（负向证明留档）。

## 发现清单

### [MA2.1-AR9-04] schema-file-validator.md 承诺的"args 省略时 payload 字段可写在 action 顶层"兼容规则在整个实现中不存在——顶层 payload 字段被静默丢弃且无诊断（P2 / 确定）

- 在哪里：
  - 承诺方：`docs/architecture/schema-file-validator.md:309`（"action-object diagnostics must preserve the current compatibility rule where namespaced or component actions may carry payload fields at the top level when `args` is omitted"）
  - 编译侧事实：`packages/flux-compiler/src/action-compiler.ts:64-66`（仅 `if (action.args !== undefined)` 才产出 `payload.args`，顶层字段零提取）
  - 运行时事实：`packages/flux-action-core/src/action-dispatcher/action-runners.ts:83` + `packages/flux-action-core/src/action-core.ts:309-323`（`evaluateActionArgs` 只读 `action.payload.args`，无顶层回退）
  - 校验侧事实：`packages/flux-compiler/src/schema-compiler/shape-validation-rules-action.ts:146`（`validateHostAction(value.action, value.args, ...)`——args 为 undefined 时 host 契约校验整体跳过，顶层字段不做任何检查）
  - 佐证"已知不合并"：`packages/flux-runtime/src/__tests__/runtime-actions-chained.test.ts:365`（"does not leak onError as top-level payload to namespaced actions"）
- 是什么：文档把"顶层 payload 字段"描述为必须保留的 current compatibility rule；实际三条链路（compiler lowering、runtime payload 评估、compile-time host 契约校验）都不认顶层字段。schema 作者按文档写 `{ "action": "spreadsheet:setCellValue", "cell": "A1", "value": 1 }`（漏写 `args` 包装）：cell/value 在编译期静默消失、无任何诊断；运行时 payload 变 undefined，随即踩中 AR8-03 的 `?? ctx.evaluationBindings` 回落，把事件环境绑定当作方法参数送进契约校验，报出的还是误导性的 "payload does not match the published host args contract"。
- 为什么值得关心（恶意输入者 + 契约考古双视角）：这是"文档承诺了一条数据通道，实现把通道焊死"的直接契约背离——按文档撰写的 schema 数据静默蒸发是数据完整性缺陷；同时校验器对 action 对象的顶层未知键零诊断（validateActionShape 只查已知控制字段），使这一失败模式完全不可观测。与 AR8-03 组合后，错误信息指向完全错误的根因。
- 信心水平：确定（三条链路逐行核实；文档措辞为 "current compatibility rule"，代码无任何对应实现）。

### [MA2.1-AR9-05] word-editor bespoke provider 对 manifest 契约的执行不对称：insertField 用手写检查替代 `validateMethodPayload`，save/undo/redo 从不校验 payload——`save` 携带任意 payload 被静默接受（P3 / 确定）

- 在哪里：`packages/word-editor-renderers/src/word-editor-action-provider.ts`（invoke switch：`save`/`undo`/`redo` 无任何 payload 校验；`insertField` 走 `typeof payload?.datasetName !== 'string'` 手写检查；仅 `insertChart`/`insertCode` 调 `validateMethodPayload`）；契约声明 `packages/word-editor-renderers/src/word-editor-manifest.ts:145-173`（`save`/`undo`/`redo` 无 `args` → `validateHostMethodPayload` 语义应为 "does not accept a payload"）。
- 是什么：manifest 声明 save/undo/redo 不接受 payload，但 invoke 通道对这三个方法不做 `validateMethodPayload`，`{action:'word-editor:save', args:{...任意对象}}` 被静默接受并忽略。insertField 的手写检查与 manifest 契约（required string × 2）当前语义重合，但这是第二份手写副本（arm7 security-smell F-1"本地副本漂移"H 类的同族模式）：契约一旦收紧/放宽，该通道不会有任何失败信号。
- 为什么值得关心：同一 provider 内三种校验姿态并存，"published contract" 对该 namespace 的一半方法是死文档（与 AR8-02 result-shape 死契约同构，但发生在入参侧的 bespoke 通道）；契约漂移不可观测意味着静态校验给编译期的保证与运行时实际执行面脱节。
- 信心水平：确定（逐 case 核实；危害限于契约诚实性而非可利用漏洞——payload 被忽略而非扩散）。

### [MA2.1-AR9-06] 事件规范化族存在两种相反的 spread 顺序习惯：`{ type, ...payload }`（4 处）与 `{ ...payload, type }`（安全向）并存——AR8-01 的原始形态在事件通道仍是活模板（P3 / 确定，当前调用点均恰好安全）

- 在哪里（劫持向 `{ type, ...payload }`）：
  - `packages/flux-renderers-dashboard/src/editor/dashboard-editor-renderer.tsx:134`
  - `packages/flux-renderers-3d/src/renderer/hooks/use-three-events.ts:31`
  - `packages/flux-renderers-industrial/src/renderer/hooks/use-scada-events.ts:88`
  - `packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx:102`
  - 安全向对照：`flux-renderers-basic/src/keyboard.tsx:140`、`command-palette.tsx:337,363`、`use-surface-renderer.ts:199`、`diff-view-renderer.tsx:364`（均为 `{ ...payload, type: '...' }`，runtime 键在后）
- 是什么：与 AR8-01 完全相同的展开顺序反模式在"事件 type 判别键"通道仍有 4 个活实例。当前各调用点的 payload 来源均为固定形状内部对象（`{serialized}`、`{modelId,point}`、`ScadaSymbolEventPayload` 的 symbolId/symbolType/pointValues 等），尚无 schema/数据可控的顶层 `type` 键——所以今天不可利用；但 scada 的 `pointValues` 已是 `Record<string, unknown>` 外部点值投影，任何一次"把点值拍平进事件载荷"的合理演进都会让外部数据直接覆盖 `event.type`，下游按 `event.type` 分支的动作路由随即被污染。
- 为什么值得关心：AR8-01 修复只改了 host-action-provider 单点，没有沉淀"判别键必须在 spread 之后"的约定或 lint；同构反模式在无注册、无注释的情况下继续被复制（两个方向各 4 处），下一个新 renderer 作者抄到哪边全凭运气。
- 信心水平：确定（模式分布逐点核实；可利用性当前为否——依赖未来演进）。

## 负向证明（本轮核查排除）

- flow-designer bespoke provider（`packages/flow-designer-renderers/src/designer-action-provider.ts`）：全部 40+ 方法按 case 逐字段构造 command（`{ type: 'addNode', nodeType: args.nodeType, ... }`），无 payload spread，`type` 全部为字面量——无 AR8-01 同族路径，且 `moveNodes`/`setSelection` 对键做了 nodeSet/edgeSet 白名单校验。安全。
- `action-adapter.ts:604` handle 路径的 `payloadWithSignal = { ...invocation.payload, signal: ctx.signal }`：runtime 键在 spread 之后——payload 无法伪造/覆盖 `signal`。安全方向正确。
- spreadsheet / report designer 均已收敛到 `createHostActionProvider` factory，R2 修复覆盖。安全。
- `json-merge`、`scope-sanitize` 危险键守卫在 host payload 链路上未被绕过（payload 经 ValueShape 校验后逐字段提取，无 setIn 用法）。

## 总评与下一轮切入

"payload 键污染"兄弟路径的实际结论：**factory 修复已覆盖唯一真实的污染点**；bespoke 通道里 flow-designer 逐字段构造是正确姿态，word-editor 的不对称是契约诚实性债而非漏洞。本轮最有价值的发现是 AR9-04——一条被架构文档明文承诺却在三条链路上都不存在的兼容性规则。下一轮切换到"静态能力校验的绕过面"：capability publication（`region-scoped`/`transitiveInheritance:false`）下的子树判定（`shape-validation-traversal.ts` 的 `createChildTraversalState` 只在 `startsHostBoundary` 时更新 currentRegion——嵌套 host 或 slot 边界是否会把不可校验子树误判为 capable），以及 `unknownKeys:'reject'` 在全部已发布 args 契约中的实际覆盖率统计。
