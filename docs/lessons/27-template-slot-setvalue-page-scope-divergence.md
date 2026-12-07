# 27 模板 slot 内 setValue 写页面级 scope 结构性不同源——选择/计数类状态必须单 owner

- Date: 2026-12-07（arm9 R3 根因）
- 关联: `docs/bugs/173-carrier-recompile-channel-misses-component-targets.md` · `docs/architecture/data-domain-owner.md`

## 错误判断（曾发生）

示例页模板按钮用 `setValue('$selCards', ...)` 维护选中集合、另用页面级表达式渲染计数器——看起来是等价的两条写法。f946a0bf5 甚至曾从 `component:toggleSelection` **退回** setValue 以绕开 strict 校验误报。

## 为什么 plausible

setValue 表达式能立即生效、选中态视觉正确；计数的分歧只在同屏对照时暴露。各自的局部验证（单看选中态或单看计数）都绿。

## 决定性证据

`setValue` 写入的是卡片 item 子 scope 的 own store（shadow），无向上写机制；页面级计数器读页面 scope——写读不同源，结构上不可能修对（arm9 R3 红态：`Selected: 0` vs 2 selected）。

## 规则

选择集合、计数、派生展示这类**必须互一致**的状态，只允许一个 owner 写入口：优先组件语义目标（`component:*`，owner 桥接写），或显式 `selectionStatePath`；禁止模板 slot 内用 setValue 手写集合 + 页面级另行推导。strict 校验对语义目标的误报应修编译通道（见 bug 173），不应退回 setValue 绕开。
