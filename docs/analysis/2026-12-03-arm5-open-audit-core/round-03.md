# Round 3 — Open-Ended Adversarial Review (`xui:actions` ActionScope Ownership, Scope Isolation & Validation/Runtime Edge Cases)

- **Date**: 2026-12-03
- **Work Item**: `MA2.1` (`docs/backlog/audit-remediation-r5-roadmap.md`)
- **Starting Perspectives**: 作用域边界破坏者（`xui:actions` / `ActionScope` inheritance & isolation, `refreshNearest` vs `scope.isolate`）+ 表单存储与安全工具审查（`form-store` write-spine diff, `safe-regex`, `url.ts`, `validators.ts`, `use-keyboard-bindings`, `action-core`, `target-enrichment`）
- **Dedup Baseline**: Checked `round-01.md`, `round-02.md`, and `docs/audits/2026-12-03-arm5-MA1.1-core-formula-compiler-deep.md` — zero overlap.
- **Scope Explored**: `packages/flux-react/src/{node-renderer,node-renderer-providers,schema-renderer,use-keyboard-bindings,context-menu-surface}.ts(x)`, `packages/flux-core/src/{named-action-provider,utils/url,utils/safe-regex,utils/lifecycle/lifecycle-guard,utils/lifecycle/write-drain,utils/lifecycle/link-disposal}.ts`, `packages/flux-runtime/src/{form-store,form-runtime-array-ops,refresh-nearest,validation/validators,async-data/request-runtime-adaptor}.ts`, `packages/flux-compiler/src/{schema-compiler,validation-lowering,schema-compiler/target-enrichment}.ts`, `packages/flux-action-core/src/action-core.ts`.

---

## R3-1 [P1] `NodeRenderer` 对声明 `xui:actions`（无 `xui:imports`）的节点未分配独立子 `ActionScope`，导致嵌套/兄弟节点的命名动作互相覆写并在卸载时清空父级 `xui:actions`；且 `createNamedActionProvider` 未做 `hasOwnProperty` 守卫

- **发现来源视角**: 作用域边界破坏者
- **在哪里**:
  - `packages/flux-react/src/node-renderer.tsx:78-95, 171-184`
  - `packages/flux-react/src/node-renderer-resolved.tsx:500-503`
  - `packages/flux-core/src/named-action-provider.ts:9-40`
- **是什么**:
  全仓仅有 4 个设计器/办公编辑器渲染器（`flow-designer` / `report-designer` / `spreadsheet` / `word-editor`）声明了 `actionScopePolicy: 'new'`；所有标准结构与布局渲染器（`page`、`container`、`panel`、`card`、`form`、`tabs`、`dialog`、`drawer`）均为继承模式。但 `NodeRenderer` 仅在 `nodeImports?.length > 0`（声明了 `xui:imports`）时才创建子 `ActionScope` 并通过 `provideActionScope` 向下提供：
  1. **共享 `ActionScope` 被直接覆写与卸载清空**：当任意标准父节点（如 `page` 声明 `xui:actions: { save }`）下挂一个声明 `xui:actions: { reset }`（不含 `xui:imports`）的子节点或兄弟 `panel` 时，二者拿到的是**同一个继承的 `root-action-scope`**。子节点 `useLayoutEffect` 执行 `resolvedActionScope.registerNamespace('xui', childProvider)`，直接把父节点/兄弟节点的 `xui` provider 覆盖并销毁！更糟的是，`childProvider` 传入的 fallback 为 `resolvedActionScope.parent`（对 `root-action-scope` 为 `undefined`），导致父节点的 `save` 在整页范围立刻变为 `Unknown named action: save`；子节点卸载时调用 cleanup 又把共享 `root-action-scope` 上的 `'xui'` 命名空间彻底删空。
  2. **原型键逃逸与 `evaluationBindings` 覆写（`named-action-provider.ts:16-23`）**：
     - `const program = plans[method]` 未校验 `Object.prototype.hasOwnProperty.call(plans, method)`，分派 `{ action: 'constructor' }` 或 `{ action: 'toString' }` 会直接命中 `Object.prototype` 并把原生 `Object`/`Function` 当作 `CompiledActionProgram` 交给 `executeProgram`。
     - `evaluationBindings: payload` 直接替换而非合并 `{ ...ctx.evaluationBindings, ...payload }`，丢弃了外层传入的求值绑定。
- **亲自核证（Node 探针）**:
  ```text
  invoke("constructor") matched Object: true res: { ok: true }
  calling page "save" after child registers xui:actions: { ok: false, error: Error: Unknown named action: save }
  after child unmounts, rootActionScope.resolve(xui:save): undefined
  ```
- **为什么值得关心**: `xui:actions` 是低代码 schema 中页面级/区块级动作复用的核心能力（`schema-compiler-xui-actions.test.ts` 已显式覆盖父子嵌套 `xui:actions`）；未为 `namedActionPlans` 创建独立子 `ActionScope`（并与 `importOwnedActionScope` 合并且纳入 `useDeferredDispose` 释放）会令任意多块 `xui:actions` 页面在运行期互踩崩溃。
- **信心水平**: 确定（已探针复现）。

---

## R3-2 [P2] `findNearestRefreshable`（`refreshNearest`）遍历作用域链时未在 `scope.isolate` 边界截断，违背作用域隔离契约

- **发现来源视角**: 作用域边界破坏者 + 契约考古学家
- **在哪里**:
  - `packages/flux-runtime/src/refresh-nearest.ts:56-79`
  - 对照正确实现：`packages/flux-runtime/src/async-data/source-registry.ts:439-452`（`refreshDataSource` 显式在 `if (scope.isolate) break;` 截断）
- **是什么**:
  `refreshDataSource` 明确规定：「The walk stops at `isolate` boundaries — an isolated scope cannot refresh sources it cannot read」。但兄弟能力 `refreshNearest` 的 `findNearestRefreshable` 沿 `scope = scope.parent` 一直向上回溯到根节点，**完全未检查 `if (scope.isolate) break;`**。因此当 `isolate: true` 的弹窗/抽屉内触发 `{ action: 'refreshNearest' }` 时，动作会穿透隔离边界直接刷新外层页面的 CRUD、Form 或数据源。
- **亲自核证（Node 探针）**:
  ```text
  findNearestRefreshable from isolated dialog crossed into outer page: component outer-crud
  ```
- **为什么值得关心**: `isolate: true` 弹窗/抽屉的契约是与外层宿主隔离；`refreshNearest` 穿透隔离边界会意外刷新外层未预期的数据视图，造成与 `refreshSource` 的行为分裂。
- **信心水平**: 确定（已探针复现）。
