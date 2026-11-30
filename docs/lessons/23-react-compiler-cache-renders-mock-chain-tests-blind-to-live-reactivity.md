# 23. React Compiler 缓存让"mock 链单测绿 + 浏览器红"成为默认分裂——响应式回归测试必须走真实 SchemaRenderer + StrictMode

> Date: 2026-12-01
> Severity: test-evidence（arm3 P0-MA3.1-001 三层根因的判别教训）

## Scenario

arm3 UI/UX 审计（浏览器实测）发现 flow-designer playground host 在 palette 添加节点后，schema 驱动的工具栏（`disabled: "${!canUndo}"`/`${!isDirty}`）与脏标徽标永久冻结；而同文件既有的 `designer-controls.test.tsx` 单测「模板随 snapshot 重解析」是绿的——假覆盖。判别过程走了三层根因，每层都只在真实浏览器/真实渲染链中可见：

1. **数据层**：`buildDesignerScopeData` 发布 `dirty`，schema 契约写 `${isDirty}` → 字段名错位，save/badge/restore 永远冻结。mock 单测的 evaluate 直接读 `materializeVisible()`，永远发现不了契约字段名断裂。
2. **时序层**：`useHostScope` 在 layout effect 里 replace 作用域投影（晚于子渲染一拍），工具栏必须**订阅作用域 store** 才能在 replace 后补一次重渲染。mock 单测靠手动 `rerender()` 模拟更新，跳过了这个时序。
3. **编译层（最隐蔽）**：补了 version-based `useSyncExternalStore` 订阅后，vitest 里 `useSyncExternalStore` 触发的重渲染生效，**浏览器里仍冻结**——React Compiler 把 items 映射 IIFE 缓存了，version 值不是它追踪的数据依赖，重渲染命中缓存、渲染体不重执行。vitest 的 transform 链不带 react-compiler，所以测试永远绿。

## Root Cause

React Compiler 的 memo 与测试环境转换链不一致是**结构性的**：任何"外部 store 通知 → 重渲染 → 渲染体内重求值"的响应式契约，在 Compiler 下都要求该值**出现在被缓存表达式的依赖面里**；订阅值只驱动重渲染、不流入缓存体时，Compiler 会合法地跳过重执行。这类缺陷在 mock 链单测（无 Compiler、无真实 scope、无 StrictMode 双挂载）中**原理上不可复现**。

## 正确做法

1. 渲染体依赖外部可变状态的组件（工具栏/面板等 schema 模板求值面），若订阅值不参与 JSX 数据流，用文件级 `'use no memo'` 退出 Compiler（先例：`node-renderer-resolved.tsx`/`render-nodes.tsx`/`dynamic-renderer.tsx`，known-failure-mode #2），并在 `scripts/baselines/react-compiler-bail-ledger.json` 登记 reason。
2. 响应式回归测试的最低标准：**真实 SchemaRenderer + 真实 store + `React.StrictMode` 包裹**（StrictMode 双挂载还会暴露孤儿实例问题——测试若拿 `mock.results.at(-1)` 当唯一实例，会错误地变异到孤儿 core；应遍历全部创建实例或断言 UI 实际渲染的那个）。
3. 先红后绿的变异验证用 stash 修 době"只有目标修复在位时才绿"，防测试本身永远绿。

## 关联

- arm3 P0-MA3.1-001 修复与判别全过程（`docs/audits/arm3-index.md` P0 区）。
- known-failure-mode #1（StrictMode 双触发）/ #2（'use no memo'）的复合形态新例。
