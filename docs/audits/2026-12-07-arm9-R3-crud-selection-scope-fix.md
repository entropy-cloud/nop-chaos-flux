# arm9 R3 — P1-MA3.1b-R07 component-lab crud cards/list 选择计数 scope 分歧修复报告

- **日期**: 2026-12-07
- **工作项**: audit-remediation-r9-roadmap R3 / arm9-index P1 表 `P1-MA3.1b-R07`
- **页面**: `#/lab/crud`「CRUD cards mode」/「CRUD list mode」（live 面 `apps/playground/src/component-lab/renderers/crud-lab-page.tsx`）
- **结论**: **fixed（先红后绿；单测 parity 双模式 + e2e parity 断言双证据）**

## 一、根因（比审计报告更深一层）

审计报告的修复方向假设是「setValue path 在模板 slot 上下文落到局部 shadow」。实证根因有两层：

1. **运行时层（审计确认的分歧）**：`f946a0bf5` 把模板按钮换成 `setValue('$selCards')` 后，按钮 label 翻转正常但计数器恒 0——`setValue` 写入的是卡片 item 子 scope 的 own store（shadow），而 crud 的选择状态读取（`useCrudRuntimeState` 的 `useScopeSelector(selectionStatePath)`）与 `$crud.selectionCount` 投影同源，位于页面级 scope。写读 scope 不同源。
2. **编译层（f946a0bf5 退回 setValue 的真正原因）**：恢复 `component:toggleSelection` 语义目标后，在 strict 诊断（vitest/dev）下命中 `unvalidated-component-target` **error**（fail-fast）。堆栈实证两条路径：
   - `compileSingleNode → inspectSchemaNodeFields → validateActionShape`：compile 通道的 action 校验**从不携带 componentTargets**（无 target 上下文，severity 降为 warning——这正是全仓其它 `component:refresh` 页面级引用只 warn 不 fail 的原因）；
   - `analyzeSchemaInput`（root 诊断通道）：携带 componentTargets，但 **crud 的 cards/list 派生 carrier（`buildCrudCarrierSchema` + `helpers.render`）是独立二次 compile**，其树内没有任何 id 组件节点 → map 为空 → 契约不可见 → strict 下 error → 白屏级 fail。root 通道（整树收集，含 `cards-mode-crud`）其实能解析成功——证据：每次渲染只 emit 一条 error，且 `console` 序列为「root info（无 error）→ carrier info + error」。

即：**owner 语义目标（crud capability `toggleSelection`，契约描述原文即 "used by non-table carrier templates to express selection"）是唯一正确写入口**；`setValue` 版本在结构上不可能与计数器同源（每卡片 item scope 独立 own store，无"向上写"机制）。

## 二、修复

### 2.1 live 面（`apps/playground/src/component-lab/renderers/crud-lab-page.tsx`）

cards/list 两分区按钮 onClick 恢复语义目标（单一事实来源 = crud owned `selectionStatePath`）：

```ts
onClick: {
  action: 'component:toggleSelection',
  componentId: 'cards-mode-crud', // list-mode-crud 同型
  args: { key: '${$slot.item.id}' },
},
```

### 2.2 编译通道（framework 最小正确解）

- `packages/flux-core/src/types/renderer-compiler.ts`：新增 `ComponentTargetContract` 类型；`CompileSchemaOptions` / `CompileNodeOptions` 增加可选 `componentTargets`。
- `packages/flux-compiler/src/schema-compiler/shape-validation-traversal.ts`：抽出可复用 `collectComponentTargets()`；`createDefaultValidationTraversalState` 接受 prebuilt map（seed 合并）；`ComponentTargetContractResolution` 改为 flux-core 类型的别名。
- `packages/flux-compiler/src/schema-compiler.ts`：每次 compile 计算 componentTargets（显式 override 优先，否则整树收集），同时喂给 root 诊断通道与 `compileSingleNode`。
- `packages/flux-compiler/src/schema-compiler/node-compiler.ts`：compile 通道 `inspectSchemaNodeFields` 现在携带 `componentTargets`（消灭 compile 通道的系统性 false-positive 源）。
- `packages/flux-compiler/src/schema-compiler/node-props-compilation.ts`：region/子编译 options 三处继承 `componentTargets`。
- `packages/flux-react/src/render-nodes.tsx` + `flux-core render-fragment-types.ts`：`RenderFragmentOptions.compileOptions` 透传通道（fragment 自己的 compile 可携带附加编译选项）。
- `packages/flux-renderers-data/src/crud-renderer.tsx`：carrier render 携带 `compileOptions.componentTargets` = 本 crud 节点契约（新 `crud-definition/contracts.ts` 抽出 `crudComponentCapabilityContracts` 共享常量，避免 schema-builders → core → CrudRenderer → schema-builders 循环依赖，deps-baseline 53/53 不变）。

效果：carrier 二次 compile 的 compile/analysis 双通道都拿得到 owner 契约，`component:toggleSelection` 恢复为**零诊断、单一写入口**；其余页面级 `component:*` 引用的 warning 噪音同批消除。

### 2.3 先红后绿（单测优先）

- 新增 `apps/playground/src/component-lab/renderers/crud-selection-parity.test.tsx`：cards/list 双模式，各点 2 个 toggle 后断言「footer `Selected: n` == `✓ Selected` 按钮数」，再反选一个复验 parity。
  - 红（修复前）：setValue 版本 `Selected: 0` vs 2 selected → 2 failed。
  - 红（中途）：恢复 `component:toggleSelection` 未解决编译通道时 → strict fail-fast（`unvalidated-component-target`）。
  - 绿（修复后）：2 passed。
- e2e（`tests/e2e/flux/component-lab-crud-interactions.flux-spec.ts`）：cards-toggle 段从单按钮反馈升级为双 toggle + `Selected: 2 / Total: 25` 计数器 parity 断言（需 flux-test server 真机通道，本轮以单测双模式 parity + 编译通道实证为交付证据；e2e 断言已就位待 MV 全量验证批次执行）。

### 2.4 同族类别清扫（强制项）

全 playground（component-lab + complex-pages + pages）grep `setValue`×selection / `component:toggleSelection` / `selectionStatePath`：

- `setValue` 写选择集合的模板按钮：**仅 crud-lab cards/list 两处**（本票修复对象），无其他兄弟实例。
- 其余 `selectionStatePath` 站点均为 owner 桥接写（checkbox/radio 行选，经 crud/table 自身 `toggleSelection`），无 slot-shadow 分歧：`standard-crud.json`/`crm-customer-360.json`/`form-wizard.json`（picker `$_picker.selection`）、`linear-issues.json`（`issueSelection`）、`crm-customer-360.json`（`selectedLeadKey`，table radio rowSelection）、`pages/performance-table`（`perfState.selectedKeys`）、`component-lab/renderers/picker-lab-page.tsx`、`batch-bar-lab-page.tsx`。清扫结论：零新增立项。

## 三、验证

| 项                                                                | 结果                                                                                                                  |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @nop-chaos/flux-playground test`                   | 69 files / **671 passed**（含 2 条新 parity 测试）                                                                    |
| flux-core / flux-compiler / flux-react / flux-renderers-data test | 872 / 598 / 652+1 skipped / **1201 全绿**                                                                             |
| `pnpm typecheck`                                                  | 全绿                                                                                                                  |
| `pnpm build`                                                      | 全绿                                                                                                                  |
| `pnpm lint`                                                       | 全绿                                                                                                                  |
| `pnpm check`                                                      | exit 0（零新增红；`check:oversized-code-files` crud-renderer.tsx 697→699 行达标；`check:deps-baseline` 53/53 无新环） |

## 四、遗留 / successor

- e2e parity 断言的真机执行归 MV 全量验证批次（dev server + flux-test runner 通道）。
- compile 通道 `validateActionShape` 无 symbolTable 的结构性局限（plain named action 在 compile 通道仍可能误报）维持现状，属 xui:actions 编译上下文问题，与 R7 无关。
- `RenderFragmentOptions.compileOptions` 为通用通道，后续派生子编译（kanban cardTemplate 等）如遇同型约束可复用。
