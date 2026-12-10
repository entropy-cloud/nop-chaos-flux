# ARM8 MA2.1 — Round 01：契约考古（flux-core/flux-action-core 契约签名 vs provider 实收形状）

视角说明：本轮以"契约考古学家"为主视角，沿 manifest 声明 → provider 实收 → action-adapter 消费的管线核对其形状承诺是否兑现。已对照 `docs/references/reopened-design-decisions-and-audit-adjudications.md`（无命中）与 arm5/arm6/arm7 既有报告（本轮发现均不与其重复：arm5 集中在 formula/scope，arm6 集中在渲染器安全/竞态，arm7 集中在 test-server 基础设施）。

## 发现列表

### [MA2.1-AR8-01] `createHostActionProvider` 把校验后的 payload 展开在 `type` 判别键之后，payload 携带 `type` 键可劫持命令路由（P2 / 确定）

- 位置：`packages/flux-core/src/host-action-provider.ts:114-118`
- 是什么：`dispatch({ type: \`${namespace}:${method}\`, ...(validation.args as Record<string, unknown>) })`— spread 位于`type` 之后。`validateHostMethodPayload`只按`contract.args`的 ValueShape 校验，而现有 args 契约大多未设`unknownKeys: 'reject'`（如 `spreadsheet-renderers/src/spreadsheet-host-method-contracts-core.ts:42-51`的`setCellValue`只声明`cell`/`value`字段、无 unknownKeys 限制），也不保留/拒绝`type`键。payload`{ cell, value, type: 'anything' }`校验通过后会把命令判别键`type`覆盖为`anything`。
- 为什么值得关心：下游 designer command 路由按 `command.type` 分发，判别键被覆盖后命令要么路由到错误处理器、要么落入 unknown 分支静默失败；且这是"静态契约校验恰好放行"的组合缺陷——校验器的存在给人"payload 已被契约管住"的安全感，实际最大的那个键没管住。
- 信心水平：确定（机制确定；触发需要 schema 作者在 payload 里写 `type` 键，属于容易踩到的坑而非必然发生）。
- 严重程度：P2。

### [MA2.1-AR8-02] Namespace 型 capability 声明的 `result` ValueShape 全链路无强制执行：handle 型路径校验结果、namespace 型路径只校验入参（P2 / 确定）

- 位置：
  - 声明处：`packages/flux-core/src/schema-diagnostics/manifest.ts:12-27`（`Capability.result`）；实际声明例 `packages/spreadsheet-renderers/src/spreadsheet-host-method-contracts-core.ts:188,198,350,363,376`（`clipboardResultShape`/`selectionResultShape`）
  - handle 型路径有结果校验：`packages/flux-runtime/src/action-adapter.ts:610-626`（`matchesValueShape(baseResult.data, capabilityContract.result)`）
  - namespace 型路径无结果校验：`packages/flux-runtime/src/action-adapter.ts:635-655`（`invokeNamespacedAction` 直接 `provider.invoke` 返回）+ `packages/flux-core/src/host-action-provider.ts:100-129`（只做入参 `validateHostMethodPayload`，返回值仅经 `toActionResult` 透传）
- 是什么：同一份 manifest 类型（`HostCapabilityMethod = Omit<Capability,'id'|'method'>`）同时被两种通道消费。component-handle 通道对返回结果做了形状校验，namespace 通道（spreadsheet/report designer 的 `createHostActionProvider`、word/flow 的 bespoke invoke）从不校验结果形状。
- 为什么值得关心：契约文档（capability-projection-manifest.md）向 schema 作者承诺"该 method 返回此形状"。handle 型有守卫、namespace 型没有，意味着同一份声明的一半是活的契约、一半是死文档；provider 实现漂移（如 clipboard result 少一个字段）不会有任何运行时或测试信号，直到消费侧表达式取值得到 undefined。
- 信心水平：确定（代码路径核实无第二处校验；`matchesValueShape` 全仓非测试调用点仅 action-adapter 的 handle 路径与入参校验）。
- 严重程度：P2。

### [MA2.1-AR8-03] 无参派发 namespace 动作时 `invocation.payload ?? ctx.evaluationBindings` 把环境事件绑定静默变成方法 payload（P2 / 很可能）

- 位置：`packages/flux-runtime/src/action-adapter.ts:650-654`；payload 产生处 `packages/flux-action-core/src/action-dispatcher/action-runners.ts:124`（`evaluateActionArgs` 无 args 时返回 undefined）
- 是什么：作者写 `{ "action": "spreadsheet:setCellFormula", "cell": ... }` 漏写 args（或 action 本身无 args 定义）时，`payload` 为 undefined，adapter 回落到 `ctx.evaluationBindings` ——即当前事件上下文的全部环境绑定（event 数据、按钮携带的 payload 等）。这些键被当作方法参数送进 `validateHostMethodPayload` 做契约校验：必需字段缺失时报"payload does not match the published host args contract"（把环境绑定当成作者显式 args 报错，误导诊断）；若契约字段恰好全 optional 且不拒绝未知键，环境绑定则静默混入命令参数。
- 为什么值得关心：这是跨边界语义泄漏——evaluationBindings 的设计意图是"表达式模板可见的一次性绑定"（renderer-runtime.md §action convention），不是方法调用参数。同一个 dispatch 调用在"事件上下文里"与"非事件上下文里"行为不同，是最难排查的一类组合 bug。
- 信心水平：很可能（链路代码核实；未跑活体复现确认 evaluationBindings 的实际键集）。
- 严重程度：P2。

### [MA2.1-AR8-04] 同一文件内两个"节点触达世界"的通道对 `visible:false` 语义不一致：lifecycleActions 受可见性门控、reactions 不受（P3 / 确定，语义属未裁定）

- 位置：`packages/flux-react/src/node-renderer-resolved.tsx:445-451`（`useNodeLifecycleActions({ enabled: when!==false && visible && !hidden })`）vs `:372-397`（reaction proxy 的 `useLayoutEffect` 无任何可见性条件，`registerRendererReaction` 照常注册并按 `dependsOn` 自动派发）
- 是什么：节点被 `visible:false`/`hidden` 隐藏后仍在组件树中（`:473` 返回 null 但组件保持挂载），其 `kind:'reaction'` 字段（典型如 loadAction 拉数）继续随依赖变化自动派发；而 onMount/onUnmount 生命周期动作在隐藏时被禁用。
- 为什么值得关心：quick-reference 对 reaction 的描述（"auto-fires on declared dependsOn root changes"）不含可见性条款，renderer-runtime.md 也无裁定。两套自动触发语义在同一文件里分叉，未来任何一个"隐藏节点不应发请求"的需求都会先撞上这个不对称；隐藏的批量表单页 10x 字段时也意味着隐藏字段的 loadAction 全部照常发请求（与 Round 03 规模视角交叉）。
- 信心水平：确定（不对称客观存在）；是否为 defect 取决于语义裁定，故判 P3 并建议入 reopened-decisions 记录。
- 严重程度：P3。

### [MA2.1-AR8-05] `SuspenseStabilityFallback` 依赖宿主全局单例 provider：单窗口多内核时 stability 记账跨 runtime 串线；transition 挂起不经过 fallback 完全不记账（P3 / 很可能）

- 位置：`packages/flux-react/src/suspense-stability.ts:6,17-24`；唯一消费 `packages/flux-react/src/lazy-renderer-component.tsx:44`；注册例 `apps/playground/src/pages/debugger-lab-page.tsx:486`
- 是什么：(a) `trackerProvider` 是模块级单例，provider 闭包读 `runtimeRef.current`——同窗口挂两个 runtime（flux-cli 明确支持 single-window multi-instance）时，A runtime 的 Suspense fallback 会 acquire B runtime 的 StabilityTracker，`whenStable()` 的等待集与计数互相污染；(b) `useEffect` 只在 fallback 实际 commit 时 acquire——`startTransition` 内挂起时 React 保留旧 UI 不挂 fallback，这段挂起完全绕过 stability 记账，debugger 的"页面已稳定"判定可能假阳性。
- 为什么值得关心：这是 debugger 判定快照时机的正确性基础设施；串线/漏记不会报错，只会让 `whenStable` 提前放行或挂错对象，属于典型的"静默错但大家都以为它对"。
- 信心水平：很可能（(a) 机制确定，触发条件是多实例并存；(b) 取决于 React 19 transition 挂起行为，未活体验证）。
- 严重程度：P3。

## 本轮未报（已核查排除）

- `use-sync-external-store-with-selector.ts` 手写 fork：memo 失效键控、revert-on-throw 均正确，未发现偏离 React shim 语义的行为。
- composite scope 对 parent.store 的急切追踪（`scope-composite.ts:127-148`，arm5 R2-3 的修复）已兑现，子节点订阅能收到父 scope 变更——非问题。
- `class-aliases.ts` 环解析：visited 集合进出配对正确，环与部分环均终止。
- `NodeRendererResolved` 顶部 `memo(...)`：React19 skill 文档明示已有手写 memo 不作为审查对象（§194）。
- `named-action-provider.ts` listMethods 用 `xui:__list_methods__` 哨兵：机制绕但父 provider 若真有同名 named action 也只是 resolve 不 invoke，无实害。

## 下一轮切入

组合爆炸视角：虚拟化 × 拖拽排序（list-reorder × use-list-windowing 阈值穿越）、受控/非受控 × 校验、table 行 scope cache × 懒加载子节点。
