# Bug 178 — 月视图缺少「带事件的周网格月历」形态，CRM 360 活动日历被拉成 1 行 31 列窄条

- Date: 2026-12-16
- Package: `@nop-chaos/flux-renderers-scheduling` (calendar) + `@nop-chaos/flux-renderers-basic` (tabs) + `@nop-chaos/ui` (tabs) + playground
- Reporter: 用户（`#/complex-pages/crm-customer-360` 活动日历看到严重不正确的显示）

## 1. Problem

CRM 客户 360 的「活动日历」tab 显示为一条 146px 高的窄横条：7 列周表头下只有 1 行资源，31 天被挤成一横排（每格 27px），事件块叠成蓝色条，完全不是月历。用户描述为「显示界面严重不正确」。

## Reproduction

- 打开 `#/complex-pages/crm-customer-360`，切到「活动日历」tab。
- 实测：`nop-calendar` 高 146px，`[role="rowgroup"]` 48px（1 行），`[data-slot="calendar-cell"]` 31 个 × 27px 宽。

## 2. Diagnostic Method

- 在页面测量几何链，发现三层叠加因素：
  1. **高度链断裂**：页面根 flex 无 `flex-1 min-h-0`，`nop-tabs` 是 block（不传递高度），→ tabs 内容/日历被压成 146px。对照 `calendar-demo` 页（`h-screen flex flex-col` + `flex-1 min-h-0` 包裹 schema，正常 675px）。
  2. **虚拟化放大**：`useCalendarVirtualizer` 视口高度只有 73px 时只出 1 行，且把 `totalSize` 也算成 1 行 → 内容 48px。
  3. **形态错配（根因）**：`monthShape` 默认 `resource` 是「资源行 × 日期列」的排班矩阵。CRM 360 的 `activityCalendar` 事件没有 `resourceId`，`displayResources` 回退成 `_default` 单行 → 1 行里 31 个 cell 全挤在 928px，每格 27px。
- 对照 playground 其他示例：`scheduling-calendar` 示例 10 个资源行 × 31 列（每格 38px）——同一个排班矩阵语义，但当有 10 行时看起来像排班表；单行时就是一条窄条。
- 对照开源参考：`react-big-calendar`（`chunk(month,7)` 按周分块，每周一行 `DateContentRow`，格内事件 + `+N more`）、`schedule-x`（`MonthGridWeek` × `MonthGridDay`）、amis `DaysView`（7 天一行 tr）——**确定的「月历」一致是 7 列 × 4~6 周的周网格**。
- 排除：`monthShape:'grid'` 是 Booker 式纯日期选择，无事件渲染，不能用于活动日历（点事件详情会挂）。

## 3. Root Cause

- calendar 组件只有两个 month 形态：`resource`（排班矩阵，无资源时 = 1 行 31 列窄条）与 `grid`（6 周无事件日期选择），**缺少「带事件的 7 列周网格月历」形态**——即 Google Calendar / react-big-calendar / schedule-x 的月视图。
- 叠加的布局高度链缺口（页面根 flex 无高度、tabs 渲染器不传递高度）放大了问题（容器被压成 146px 只看得到 1 行）。
- `useCalendarVirtualizer` 无视口高度时只吐 1 行，加剧截断。

## 4. Fix

- **新增 `monthShape: 'week-grid'`**：
  - 新组件 `components/calendar-week-grid-view.tsx`：7 列 × 6 周（`getSixWeekGrid` 42 天）+ 事件按日期落格（复用 `positionEventsInMonth` 分桶）+ `+N more` 溢出展开 + 今日高亮 + `data-*` 标记 + roving focus / Enter 创建 / 事件点击 / 指针拖拽接线。
  - `calendar.tsx` 接 `week-grid` 分支（外层 `shrink-0` 自然高度，让页面滚动而不是日历内滚）；`monthShape` 判定扩展。
  - `calendar.types.ts` `monthShape?` 加 `'week-grid'`；`scheduling-renderer-definitions-aux.ts` 的属性 union 加 `'week-grid'`（**漏了这处会让 `resolved.monthShape` 拿不到值、静默回落 resource**）。
  - `crm-customer-360.json` 的 calendar 加 `"monthShape": "week-grid"`。
- **高度链修复**（普适，与形态无关）：
  - playground 页面根 flex 加 `flex-1 min-h-0`。
  - tabs 渲染器：`nop-tabs` 加 `flex flex-col flex-1 min-h-0`，`tabs-root` 加 `flex-1 min-h-0`。
  - ui `TabsContent` 加 `min-h-0`。
  - `calendar.tsx` 根容器加 `h-full min-h-0`；`scrollRef` 容器加 `min-h-0`。
- **虚拟化兜底**：`useCalendarVirtualizer` 视口 `offsetHeight` 为 0 时回退全量条目（ResizeObserver 观测就绪后恢复）。

**非缺陷项**：「该页日历可拖吗」——CRM 360 按 D2 设计是只读日历（只有 `onEventClick`，没有 `onEventChange`），无拖拽需求。`week-grid` 形态的拖拽接线与 `resource` 一致（`onDragStart` → `useCalendarDrag`，无 `onEventChange` 时弹回并 console.warn），未在该页启用。

## 5. Tests

- `calendar/components/calendar-week-grid-view.test.tsx`（新，6 例，component）：42 cells / 7 列头、事件按日期落格（含跨日拆分）、today 标记、onEventClick 载荷、`+N more` 溢出、showWeekends=false。
- `calendar/hooks/use-calendar-virtualizer.test.ts`：既有 5 例（自定义 estimateSize 等）通过——虚拟化兜底实现保持契约。
- 全量：`@nop-chaos/flux-renderers-scheduling` 129 files / 1147 tests exit 0；`@nop-chaos/flux-renderers-basic` 71/554；`@nop-chaos/ui` 77/383；`@nop-chaos/flux-playground` 77/756；typecheck 各包 exit 0；lint 仅 1 条既有 TanStack 警告。

**遗留**：`scheduling-calendar` 示例（10 资源 × 31 列排班矩阵）保持原形态不变（用户未要求改）；若希望示例本身也变成周网格月历，是同一形态的另一消费点。
