# Bug 177 — Kanban 虚拟槽位未接线实测导致卡片重叠与拖拽落点错位

- Date: 2026-12-15
- Package: `@nop-chaos/flux-renderers-scheduling` (kanban)
- Reporter: 用户（CRM 商机看板页实操反馈）
- Status: fixed

## 1. Problem

CRM 商机漏斗看板（`#/complex-pages/crm-opportunity-kanban`）pointer 拖拽体验破损：目标占位（落点指示线）位置不对、来源占位不美观、**松手后的插入位置与拖拽时显示的指示线位置不一致**。全部卡片拖走后无法拖回（此条为页面自身 moveStage 回退守卫，见 §4「非缺陷项」）。

## Reproduction

- 环境：playground `crm-opportunity-kanban` 页（kanban 虚拟化常开，卡片模板三行内容真实高 97px）。
- 步骤：鼠标拖住任一卡片，在相邻卡片之间移动观察指示线；松手后对比实际落点。实测槽位步进 88px（估算），卡片高 97px——相邻卡片视觉重叠 9px，hover 命中的元素与视觉目标错位，指示线与最终插入位置系统性偏移。

## 2. Diagnostic Method

- 在真实页面用 evaluate 测量第一列：wrapper `translateY` 步进恒为 88px，而卡片 `getBoundingClientRect().height` 为 97px → 槽位从未被实测更新。
- 追因：`use-kanban-virtualizer.ts` 配置了 `measureElement` 选项但**返回值从未挂到任何元素上**（grep 全包无 `ref={measureElement}`）；tanstack 的 `measureElement(node)` 还要求节点带 `data-index` 属性解析槽位，两处同时缺失时动态测量静默失效、无限回退 `estimateSize`。
- 排除项：`resolveDropIndex`（同列下移补偿）、`dropGap` 映射（过滤态真实索引→显示间隙）均已有正确实现与测试；指示线定位逻辑本身无误，错在喂给它的槽位几何。

## 3. Root Cause

- `kanban-column.tsx` 虚拟分支的 wrapper div 缺 `ref={measureElement}` 与 `data-index`，tanstack 动态测量从未发生，所有槽位固定 88px 估算。
- 估算值 < 真实卡高 → 相邻槽位重叠 → pragmatic DnD 按 DOM rect 命中（后渲染的卡片盖住前一张的下缘）与指示线按槽位 start 定位双双失真。
- 次要：`use-kanban-dnd.ts` onDrop 经 effect 镜像读 `dropState.closestEdge`，最后一次 pointermove 未 flush 时读到过期 edge（叠加性错位源）。

## 4. Fix

- `use-kanban-virtualizer.ts`：导出纯函数 `measureCardSlot(element, gap)`（实测高 + gap，与 `estimateSize` 同构），hook 返回 `virtualizer.measureElement`。
- `kanban-column.tsx`：wrapper 挂 `ref={measureElement}` + `data-index={index}`。
- `use-kanban-dnd.ts`：新增 `liveEdgeRef`，onDrag/onDragEnter 同步写入、onDrop 直读后清空。
- `kanban.css`：拖拽源占位改斜纹底 + 柔化虚线；落点指示线 3px 圆角胶囊 + 轻光晕（美观项）。

**非缺陷项**：「拖走后无法拖回」是 CRM 页自身业务守卫——`mock-backend-repl-crm.ts` 的 moveStage 拒绝回退（`toStage.sequence < fromStage.sequence`）且赢单列只读，拒绝路径 toast + refreshSource 回滚。按页面设计工作。

## 5. Tests

- `kanban/hooks/use-kanban-virtualizer.test.ts` — `measureCardSlot` 加 gap 纯函数钉（unit）。
- `kanban/kanban-virtualized-drop-indicator.test.tsx` — mock `measureElement` 校验 wrapper 必须带 `data-index`（组件，tanstack 解析契约）。
- `kanban/kanban-virtualizer-measured-slots.test.tsx` — **几何级钉**：mock `getBoundingClientRect`（97px）+ `offsetHeight`（800px 视口）驱动真实虚拟器，断言槽位步进 = 105（97+8）而非估算 88、列表总高 = 315。修复前代码此测试必红（88/264）。
- `kanban-drag-placeholder-css.test.ts` — 占位/指示线 CSS 契约更新。

**e2e 缺口（登记为后续工作，不在本次修复范围）**：pointer 拖拽无法被现有 driver 驱动（CDP 鼠标桥与合成事件均起不了 pragmatic 拖拽，见 `kanban-demo.flux-spec.ts` migrate-debt 注记），键盘拖拽替代路径不经过 drop target 注册与槽位几何，无法覆盖本类缺陷。待办：kernel driver 增加 drag 拦截桥（pragmatic 基于 pointer 事件而非原生 HTML5 DnD，可信 pointerdown/pointermove 序列理论上可驱动），并让 UI walkthrough 对拖拽类页面程序化断言「指示线位置 === 最终插入位置」。审计侧已补交互覆盖面缺口检查项：`docs/audits/00-audit-execution-guide.md` §Closure Audit → Interaction Coverage Gap Question。
