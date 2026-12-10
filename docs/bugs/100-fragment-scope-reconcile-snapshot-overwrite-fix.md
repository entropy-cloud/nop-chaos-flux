# 100 — Fragment-Scope 对账整快照替换抹掉运行时写入的数据（crm-360 活动日历重入空态）

## 1. Problem

Playground `crm-customer-360` 页「活动日历」tab 首次进入有月视图数据，第二次切回确定性变为「暂无排班数据」空态，需整页刷新恢复。arm8 审计（MA31b-008）初判为 refreshSource 重入竞态——诊断后证伪。

## Root Cause

`packages/flux-react/src/render-nodes.tsx` 的 fragment-scope 对账 layout effect 使用 bindings **整快照替换** scope 自有快照。tab 面板 keep-mounted 不重挂载：tab 切换触发重渲染 → 对账 effect 把同 scope 内 data-source 运行时写入的 `activityCalendar` 数据整块抹掉，且无二次 fetch → 确定性空态。

症状层（页面 schema/数据源）与根因层（flux-react 公共对账路径）跨包错位，属于"看起来是业务 bug，实际是渲染内核对账语义"的典型第 3 类（一个 layer 的隐含假设被另一层悄悄违反）。

## Fix

对账语义由**替换**改为**合并**：binding roots 逐次重申、运行时自有 key 存活、change 按差集上报（`sanitizeSnapshot` 消毒保持）。修复落在公共路径，同族 fragment-scope data-source 站点（crm 3 处 + ai-ticket-console 2 处）一并收口。

## Regression Protection

`apps/playground/src/complex-pages/__tests__/crm-360-calendar-reentry.test.tsx`：真实渲染 UI 断言空态文案，重入场景修复前红、修复后绿；真机探针三次往返均有月视图数据（arm8 R4 交付说明）。

## Lessons

- scope 快照的"对账"必须区分**声明面（bindings）**与**运行时自有写入**，前者可重申、后者只能存活——任何整快照替换都会抹掉不在对账输入里的数据。
- 诊断竞态类空态前先证伪竞态：jsdom 二分（无二次 fetch、面板不重挂载）比直接打补丁便宜且避免修错层。
