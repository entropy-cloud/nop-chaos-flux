# 深审计报告 · kanban / calendar / spreadsheet(Excel) / crud / seq

> Audit Date: 2026-12-05 20:19 (+0800)
> HEAD: working tree `nop-chaos-flux-master`
> Kind: deep-audit
> Scope（用户指令）:
>
> 1. kanban 卡片拖拽过程中是否有占位（placeholder）效果；拖拽用户反馈是否正确。
> 2. calendar 拖拽移动位置后放下结果是否起作用；对比其他开源 calendar，操作与执行效果是否一致。
> 3. Excel（spreadsheet）控件操作是否与 Excel 完全一致；包括批量选择（batch selection）、拖拽（drag fill）、seq 复制（sequence copy）；这些是否有单元测试覆盖。
> 4. crud 控件最左上角 checkbox 是否应自动居中；seq 的 checkbox 是否所有地方都自动居中。
> 5. 全部检查一遍（cross-cutting）。
>
> 方法：live-repo 源码级取证（grep/read 真实文件）+ 纯函数推演（`resolveDropIndex` / `applyFillSeries` / `moveCard`）+ 既有 owner doc 对照（`docs/components/kanban/design.md` / `docs/components/calendar/design.md` / `docs/components/spreadsheet-page/design.md` / `docs/components/table/design.md` / `docs/components/crud/design.md`）+ 既有审计复核（`docs/audits/2026-07-22-0908-multi-audit-scheduling.md` / `docs/audits/2026-10-20-1500-arm2-MA3.14-spreadsheet-quality.md` / arm7 等）+ 既有测试清单核对。**本轮不修改任何源码。**
>
> 证据等级：`[confirmed]` = 源码/测试直接读到；`[inferred]` = 由源码逻辑推演（未跑真机像素/布局）；`[doc]` = owner doc 记录；`[test]` = 既有测试覆盖。

---

## 0. 执行摘要（结论先行）

| 领域               | 用户关切                                | 结论                                                                                                                                                                                                                                                                                                                                            | 级别  |
| ------------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Kanban             | 拖拽过程中没有占位效果                  | **成立**。当前只有 **2px 蓝色指示线** `nop-kanban-drop-indicator`，无卡片尺寸占位/空槽；被拖卡片仅 `opacity:0.5 + scale(0.95)`，不让位；无移动 ghost（依赖浏览器原生 DnD preview）。                                                                                                                                                            | 高    |
| Kanban             | 拖拽用户反馈不正确                      | **部分成立**。指示线与落点在**未过滤 + 非虚拟化**下自洽；但 (a) `virtualize=true` 时**完全不渲染指示线**；(b) **过滤后** `dropTargetCardIndex`(真实 board 序) 与渲染 `idx`(过滤列表序) 错位；(c) 列级落点不给出落点位置反馈；(d) 无 source-card 抬起/占位语义。                                                                                 | 高    |
| Calendar           | 拖拽放下结果起作用了吗                  | **不完全**。pointerup → `onEventChange`，但**先弹出强制二次确认 dialog**；事件本身不内建移动（controlled，无 local ownership），需 consumer 应用；**原位==目标格也弹确认**；未提供 `onEventChange` 则无效果。                                                                                                                                   | 高    |
| Calendar           | 对比其他开源 calendar 操作/效果是否一致 | **不完全一致**。相对 FullCalendar / react-big-calendar / Schedule-X / AntD / Google Calendar：**有** ghost + drop-target 高亮 + keyboard drag + drag-create；**缺** 事件 resize（改时长）、drop 即提交（本控件加确认步骤）、冲突硬阻断（仅标记 `drag-conflict` 仍可放）、放置预览位置。且文档 §12.1 承诺 drop→`onEventChange`，实现多出确认层。 | 中-高 |
| Excel(spreadsheet) | 操作与 Excel 完全一致吗                 | **不完全**。批量选择/拖拽填充/序列复制**有实质能力且有单元测试**，但与 Excel 有明确差异（见 §3）。                                                                                                                                                                                                                                              | 中    |
| Excel              | 批量选择有测试吗                        | **有**（drag-select / shift row+col / row+col / sheet / extend + perf；见 §3.4）。**但**无 cell 级 shift+click / Ctrl+click 非连续 / Shift+Arrow / Ctrl+A。                                                                                                                                                                                     | 中    |
| Excel              | 拖拽（drag fill）有测试吗               | **有**（fillSeries core + fill handle UI + double-click + preview + undo；见 §3.4）。**但**只向下/向右；无 Ctrl 切换；无源区分。                                                                                                                                                                                                                | 中    |
| Excel              | seq 复制有测试吗                        | **有**，且测试**显式记录已知局限**（`p1-features.test.ts` L173 "not detecting step from source cells... known limitation"）。                                                                                                                                                                                                                   | 中    |
| CRUD               | 最左上角 checkbox 自动居中吗            | **否**。`table-select-column` `<TableHead>` 无 `text-center`，`TableHead` 默认 `text-left`；仅固定 40px + `[&:has([role=checkbox])]:pr-0`；**无居中 CSS、无居中测试**。                                                                                                                                                                         | 高    |
| Seq                | seq 的 checkbox 所有地方都自动居中吗    | **否**。`type:'index'`(序号) cell `text-center`；但相邻 checkbox cell 不居中；**无独立 `seq` renderer**；无全仓居中测试。spreadsheet row-header button `justify-content:center` 但无 checkbox。                                                                                                                                                 | 中-高 |

**总体**：四个领域均**有较好的单元测试基线**，但 (1) kanban 缺真正的拖拽占位 + 过滤/虚拟化下反馈错位；(2) calendar 放下结果被强制确认层拦截 + 原位 no-op + 缺 resize + 缺冲突阻断；(3) Excel 不追求「完全一致」，且有若干明确 Excel 差异（序列步长推断、源区分、向上/左填充、Ctrl 切换、cell shift/ctrl 选择、Ctrl+A、Shift+Arrow、公式引用重写、tiling paste）；(4) CRUD/seq 的 checkbox **未自动居中**。已立修改计划（见配套 plan）。

---

## 1. Kanban — 拖拽占位与用户反馈

**Package**: `packages/flux-renderers-scheduling/src/kanban/`

### 1.1 实际 DnD 引擎 `[confirmed]`

- `hooks/use-kanban-dnd.ts`：`@atlaskit/pragmatic-drag-and-drop`。`monitorForElements` `onDrop` L61–110 → `resolveDropIndex`（`kanban-helpers.ts` L221–241）→ `moveCard`（L9–40）→ `onBoardChange` + `onCardMove`。
- `registerCard` L114–160：draggable + `dropTargetForElements`；`onDrag` L143–152 计算 `closestEdge`（`clientY < midY ? 'before':'after'`）；`canDrop` 拦超 WIP；`onDragLeave` L153–157。
- `registerColumn` L162–189：列级 `kanban-column` drop target，`dropIndex=cardCount`(=`filteredCards.length`, L138)。
- `hooks/use-column-dnd.ts`：列头重排 + `registerBoardDropZone`。
- `hooks/use-kanban-board-effects.ts`：**L181–188 设置 `data-dragging`** + `aria-grabbed` + screen-reader announcement；**L169–176 设置 `data-drop-target`**。
  > 纠正：`data-dragging`/`data-drop-target` 并非死 CSS；是否「占位」是另一回事。

### 1.2 占位（placeholder）现状 `[confirmed]`

`kanban-column.tsx`：

- 仅渲染 **2px 指示线**：`nop-kanban-drop-indicator` `<div>`，`before` L321–325 / `after` L342–344 / 列尾 L347–349。
- `kanban.css` L148–154 `.nop-kanban-drop-indicator{height:2px;...}`。
- `kanban.css` L139–142 `.nop-kanban-card[data-dragging='true']{opacity:.5;transform:scale(.95)}`。
- `kanban.css` L144–146 `.nop-kanban [data-drop-target='true']{box-shadow:0 0 0 2px var(--color-primary)}`。
- **空列** `nop-kanban-column-empty` L352–359（仅空列提示，非拖拽专属占位）。
- **被拖卡片不让位、无卡片尺寸空槽、无移动 ghost 副本**；无 `data-drag-over-placeholder` 等占位语义。

### 1.3 反馈正确性分析 `[confirmed]+[inferred]`

- 指示线用 `dropState.closestEdge`；落点用 `resolveDropIndex`（同一 `closestEdge`）。**未过滤 + 非虚拟化**下推演一致：
  - 同列 `A,B,C` 拖 A 悬停 C：`before`→`B,A,C`；`after`→`B,C,A`。
  - 同列拖 B 悬停 C：`before`→no-op（已在前）；`after`→`A,C,B`。
  - 跨列→C：`before`→插 C 前；`after`→插 C 后。✓
- **缺陷 K-D1 虚拟化无指示线 `[confirmed]`**：`kanban-column.tsx` 中 `nop-kanban-drop-indicator` 仅出现在**非虚拟化** `else` 分支；`virtualize && displayCards.length>0` 分支（L280–316）**不渲染任何指示线**，仍可落点但无反馈。
- **缺陷 K-D2 过滤后序号错位 `[confirmed]+[inferred]`**：`registerCard(index=cardIndexMap.get(card.id)...)`（真实 board 序，`cardIndexMap` 由 `column.children` 建 L102–105），但渲染/比较用 `idx`（过滤后 `displayCards` 序 L319–348）。`filterText`/`selectedTagIds`/`filterCardFn` 隐藏卡片后 `idx ≠ 真实序`；
  - 指示线可能显示在错误卡片间隙；
  - 列尾 `dropTargetCardIndex === displayCards.length`（过滤长度）vs 存储真实序；
  - `registerColumn(dropIndex=filteredCards.length)`，但 `moveCard` 向真实 `column.children` 插入 → 列级落点与真实落点可能不符。
  - 既有注释 L190–191 已承认过滤态「显示索引与 data-card-index 真实索引错位」，但仅修了 roving focus，**未修 DnD 指示/落点**。
- **缺陷 K-D3 列级落点无位置反馈 `[confirmed]`**：`registerColumn` `onDragEnter/Leave` 只设 `targetColumnId`，不设 `targetCardIndex`；空列只有空槽高亮，不显示「插到第几位」。
- **缺陷 K-D4 无占位 `[confirmed]`**：见 §1.2。owner doc `kanban/design.md` L331 承诺「目标卡片间隙显示 2px 蓝色指示线」+「原位置 0.5 透明度 + scale(0.95) + 跟随光标 ghost 副本(box-shadow)」。**实现只有 2px 线 + opacity/scale，无 ghost 副本、无占位空槽。** doc 与实现漂移。
- **doc 历史注记 L255 `[doc]`**：记录过「列级 drop target 不参与落位 + `data-drop-target` 生产者断链」；live code 已有 `registerBoardDropZone` + `use-kanban-board-effects` producer + `data-drop-target` 消费。**该注记疑似过时**，需复核清理（不阻塞本轮修复）。

### 1.4 既有测试 `[test]`

- `hooks/use-kanban-dnd.test.ts`：dropState/closestEdge/onDragLeave/onDrop/WIP。
- `kanban-renderer.test.tsx` L157 K-DISP-04 drop indicator；L198 空列；`kanban-list-structure.test.tsx` `role="none"` 列表结构；`kanban-dnd-integration.test.tsx`。
- **空缺**：无 `virtualize=true` 指示线测试；无 filtered DnD 测试；无「占位/空槽」测试；无 `resolveDropIndex` 与渲染 idx 一致性测试。
- 既有审计 `2026-07-22-0908` K-DISP-04 标记「Fixed」+ Issue 4 标记「`use-kanban-dnd.ts` 58.57% / `use-column-dnd.ts` 32.43% branch coverage」——但本轮 live 读到 **无真实占位**，K-DISP-04 的「drop indicator」实为 2px 线，与用户观察一致。需澄清「drop indicator ≠ placeholder」。

---

## 2. Calendar — 拖拽移动放下结果 + 开源一致性

**Package**: `packages/flux-renderers-scheduling/src/calendar/`

### 2.1 实际拖拽引擎 `[confirmed]`

- `hooks/use-calendar-drag.ts`：自研 pointer DnD。`startDrag` L178–193；window `pointermove` L112–136（`document.elementFromPoint` → `data-slot="calendar-cell"` → `{date,resourceId}`；cell-crossing → `data-drop-target`）；**`handlePointerUp` L138–156**；`pointercancel` L161–164；keyboard drag L195–240；ghost `onGhostFrame` L33。
- `calendar.tsx`：`useCalendarDrag` L343；**drop-target effect L385–403**（`data-drop-target`/`data-drop-valid` + `drag-ok`/`drag-conflict`）；**ghost element L582–595** `nop-calendar-drag-ghost`；**confirm dialog L627–643**。
- `hooks/use-calendar-drag-create.ts`：长按 500ms drag-create（独立）。
- `hooks/use-calendar-confirm-dialog.ts`：`handleSwapConfirm` L13–26 → `setConfirmDialog`。
- `components/calendar-confirm-dialog.tsx`：强制 `Cancel` + `Confirm`。
- `calendar.css`：drop-target ring / `drag-ok` / `drag-conflict` token。

### 2.2 放下结果是否起作用 `[confirmed]` —— **答案：不完全**

1. **强制二次确认** `[confirmed]`：pointerup → `onEventChange`(=`handleSwapConfirm`) → `setConfirmDialog(...)`；**只有用户再点 Confirm** → `executeSwap` L277–289 → `events.onEventChange`。**drop 本身不立即移动。**
2. **事件不内建移动** `[confirmed]`：`eventsData` 来自 `resolved.events`(L80)，无 `setEvents`；calendar 是 **controlled**；最终是否变化取决于 consumer 是否监听 `onEventChange` 并回写 `events`。无 `onEventChange` → 放下无任何结果。
3. **原位 no-op 也弹确认** `[confirmed]`：`handlePointerUp` 不比较 target==source；`drag-conflict`(同格) cell 仍 `fire onEventChange` → 确认 dialog。视觉测试 `calendar-drag-drop-visual.test.tsx` "same-cell hover marks drag-conflict" 仅查 class，不查 no-op 抑制。
4. **conflict 不硬阻断** `[confirmed]`：`data-drop-valid=false`/`drag-conflict` 仅标记；`handlePointerUp` 不拦。owner doc §12.1 说「冲突…显示禁止标记且无法放置」+「二次确认 dialog…可配置」；**实现：冲突可放 + 总是弹确认 + 冲突检测不可配**。
5. **文档 vs 实现漂移 `[doc]+[confirmed]`**：`docs/components/calendar/design.md` §12.1 step3「**pointerup 触发 `onEventChange` update**」+ step4「Escape/拖出回滚」；**实现多出强制确认层**；step2「原位置保留半透明 ghost(opacity 0.3)」实现为 ghost 元素 + 原事件不淡出。

### 2.3 对比开源 Calendar 一致性 `[confirmed]+[doc]`

参照：**FullCalendar** (`eventDrop` + `revert`, `editable`, `eventResizable`, `drop`, `select`)；**react-big-calendar** (`onEventDrop`, `resizable`, `dragFromOutsideItem`, `move`);**Schedule-X**（owner doc 实现参考）；**AntD `Calendar`**；**Google Calendar**；**ScheduleX / shadcn-calendar**。

| 维度             | 本控件                                                           | 主流开源                                                                    |
| ---------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| drop→提交        | **确认 dialog 后提交** + controlled                              | drop 即 emit + consumer 更新（FullCalendar `eventDrop` 后 `revert` 可回滚） |
| 移动类型         | 仅移动到**不同/相同 cell**（date+resource），无时间粒度/时长改变 | 可改时间 + 时长 + 跨资源                                                    |
| **event resize** | **无**（`calendar-event-block.tsx` 无 resize）                   | FullCalendar `eventResizable` / react-big-calendar `resizable`              |
| 冲突             | 标记 `drag-conflict`，可放                                       | 可硬阻断（`drop` return false / `eventOverlap`）                            |
| ghost            | 有 `nop-calendar-drag-ghost`                                     | 有                                                                          |
| drop-target 预览 | 有 `drag-ok`/`drag-conflict`                                     | 有                                                                          |
| keyboard         | Space+Arrow+Escape+Enter                                         | 多数有                                                                      |
| drag-create      | 长按 + 选类型                                                    | FullCalendar `select` / `eventCreate`                                       |
| Escape 取消      | pointercancel + keyboard Escape                                  | 有                                                                          |
| 原位 no-op       | **弹确认**                                                       | 多数 no-op                                                                  |

**结论 `[confirmed]`**：不是「操作 + 执行效果完全一致」。**最大偏差 = 强制确认 + 无 resize + 冲突不阻断 + controlled 无内建提交**。

### 2.4 既有测试 `[test]`

- `hooks/use-calendar-drag.test.ts`：**`onEventChange` payload** `{eventId,fromResource,toResource,fromDate,toDate,event}` + target detection + cancel + listener removal。
- `calendar-drag-drop-visual.test.tsx`：drop-target visuals + CSS text + pointercancel；**仅查 class/attrs + `onEventChange` 在 hook 级，不查 drop→最终 events 变化**。
- `calendar-keyboard-drag-confirm.test.tsx` / `calendar-keyboard-move.test.tsx`；`calendar-month-conflict-and-drag-frames.test.tsx`；`calendar-drag-type-selector.test.tsx`；`components/calendar-confirm-dialog.test.tsx` + resource-label；`use-calendar-drag-create.*`。
- **空缺**：无「drop→consumer 应用→event 实际移动」integration；无「same-cell no-op 抑制」；无「conflict 阻断」；无「confirm dialog 是否可跳过」；无 e2e 真机 drag。

---

## 3. Excel（spreadsheet）— 与 Excel 一致性 + 测试覆盖

**Packages**: `spreadsheet-core` + `spreadsheet-renderers`. Owner doc `docs/components/spreadsheet-page/design.md`. 既有审计 `2026-10-20-1500-arm2-MA3.14-spreadsheet-quality.md`（代码质量，非功能 parity）。

> **结论 `[confirmed]`：不追求、也并非「与 Excel 完全一致」。** 是一个**最小但可用的 spreadsheet 子集**（`spreadsheet-core` header："minimal formula engine"；doc：不走插件架构；fill handle pointer-only + context-menu 非指针路径）。下列为**明确差异** + **测试覆盖**。

### 3.1 批量选择（Batch Selection）

实现 `[confirmed]`：

- `spreadsheet-renderers/spreadsheet-interactions/use-selection.ts`：drag-select（`handleCellMouseDown/MouseEnter/MouseUp` + `previewRange`，range highlight `data-range-highlight`）；`handleSelectRow`(`extend` shift)/`handleSelectColumn`(`extend`)/`handleSelectAll`(corner/`spreadsheet:selectAll`);`getSelectedRange` row/col/sheet→range。
- `spreadsheet-core/command-handlers/selection-handlers.ts`：`kind: none|cell|range|row|column|sheet` + `rows[]`/`columns[]`；`selectRow/selectColumn` `extend` + `fillContiguous`；`selectionsEqual` per-tick；`selectAll`。
- `spreadsheet-grid.tsx`：**Arrow keys 单格移动** `moveSelection`；Enter/F2 编辑；printable 进编辑。
- `use-keyboard.ts`：Ctrl/Cmd C/X/V/Z/Y/Shift+Z/B/I/U/F；Delete/Backspace。

**与 Excel 的差异 `[confirmed]`**：
| # | Excel | 本控件 |
| --- | --- | --- |
| S1 | **Shift+click** cell 扩展 range | **无**（cell `onMouseDown/onClick` 不读 shift） |
| S2 | **Ctrl/Cmd+click** 非连续多选 | **无**（单 range + rows[]/columns[]，无 `ranges[]`） |
| S3 | **Shift+Arrow** 扩展选择 | **无**（Arrow 单格移动） |
| S4 | **Ctrl+A** 全选 | **无键盘绑定**（仅 corner + `spreadsheet:selectAll`） |
| S5 | Home/End/Ctrl+Home/Ctrl+End/PageUp/PageDown/Tab | **无** |
| S6 | shift+click **行/列头** 连续扩展 | **有**（`fillContiguous`, Excel 语义注释 + 测试） |
| S7 | row/col 多选 | **有**（`rows[]`/`columns[]`） |

**测试 `[test]`**：`spreadsheet-renderers/__tests__/grid-selection.test.tsx`（drag preview + shift-click 行/列 + select-all + aria）；`grid-selection` perf；`spreadsheet-core/__tests__/new-commands-mutation.test.ts`（selectAll/selectRow/extend/selectColumn）；`cx18-readonly-gate-pin`；`batch-cell-operations.test.ts`；`operation-contracts`。**空缺**：无 cell shift+click / Ctrl+click / Shift+Arrow / Ctrl+A 测试（因未实现）。

### 3.2 拖拽填充（Drag Fill / fill handle）

实现 `[confirmed]`：

- `spreadsheet-renderers/spreadsheet-interactions/use-fill-handle.ts`：`handleFillHandleMouseDown`(getSelectedRange → source range)；**`handleFillHandleDoubleClick`**（auto-fill to adjacent data extent → `fillSeries down`）；mousemove(→`isFillPreview`);mouseup → **`fillSeries`** `direction:'down'|'right'`；`targetRange`；`data-fill-dragging`；`.ss-fill-handle`(table-shell L280)；`data-cell-fill-preview`。
- `spreadsheet-core` `spreadsheet:fillDown` / `fillRight` / **`fillSeries`**。
- `spreadsheet-page/design.md`：fill handle **pointer-only**；非指针路径 = selection + context menu。

**与 Excel 的差异 `[confirmed]`**：
| # | Excel | 本控件 |
| --- | --- | --- |
| F1 | 向下/右/上/左填充 | **仅 down + right**（`isFillPreview` + mouseup `currentRow>endRow\|\|currentCol>endCol`） |
| F2 | **Ctrl 切换 copy↔series** | **无**（fill handle 总是 `fillSeries`；`fillDown/fillRight` 是独立命令/菜单） |
| F3 | 双击 fill handle auto-fill | **有**（`handleFillHandleDoubleClick`，探测相邻列 extent） |
| F4 | fill preview | **有**（`isFillPreview`） |
| F5 | series 可一键菜单 | **有**（context menu + toolbar `fillDown`/`fillSeries` + `spreadsheet:fillSeries`） |

**测试 `[test]`**：`context-menu-fill-and-range.test.tsx`（double-click + presentational + range）；`use-spreadsheet-interactions.test.tsx`；`new-commands-mutation`（fill）；`new-commands-undo-edge`（fill + style undo）；`grid-selection`。**空缺**：无 up/left；无 Ctrl；无 source-extent。

### 3.3 seq 复制 / 序列复制（`spreadsheet:fillSeries`）

实现 `applyFillSeries`（`spreadsheet-core/core/cell-operations.ts` L240–326）`[confirmed]`：

- `incrementSeriesValue` L240–260：number+step；numeric string→number+step；**trailing-digit string** `prefix + (n+step).padStart(len)`；空/不可增→copy。
- `applyFillSeries`：**step = 1**（`step = row-startRow` / `col-startCol`）；**只读 `sourceCell`=`start` 那一格**；**source range 长度被忽略**；清除 `formula`；复制 `style`。
- `useFillHandle` 传 `range = startRow..startCol..endRow(target)..endCol`，**不保留原 source 结束**；core 用 `startRow` 单格。

**与 Excel 的差异 `[confirmed]`**（部分为测试明示 known limitation）：
| # | Excel | 本控件 |
| --- | --- | --- |
| Q1 | 从 source selection 推断**步长**（1,3→5,7;1,2,4→...） | **step 恒=1**；`p1-features.test.ts` L173 "custom step(2,4,6...)" 测试**明示 known limitation** |
| Q2 | 多格 source 决定 pattern，**不覆盖 source** | 只用 start 格 + 从 start+1 起填（**会覆盖 source**）；"multiple cells in source" 测试实为 start 单格语义 |
| Q3 | 复制公式并**重写相对引用** | `applyFillSeries` **丢弃 formula**；`applyFillDown/Right` **原样复制 formula 不调整 refs**；`applyPasteCells` **原样粘贴 formula**；**无 adjustReferences** |
| Q4 | 单文本 source **copy**（非序列） | 无数字→copy（一致）；但单数字 source **increment**（Excel 也 increment）；**无 Ctrl 切换** |
| Q5 | 日期序列/星期/月份 | **不支持**（仅 number + trailing-digit） |
| Q6 | source 内非首格源数据保留 | 被覆盖（见 Q2） |

**测试 `[test]`**：`p1-features.test.ts` fill-series 全族（linear down/right / copy-non-number / **multiple-source** / **custom-step known-limitation** / `abc12`/`item01`/`code001` padStart / `"33"`→number / `12abc99` / non-incrementable + undo）；`new-commands-mutation`（fillDown/fillRight/fillSeries + undo）；`new-commands-undo-edge`；**明示 Q1 已知局限，无 Q2/Q3 测试**。

### 3.4 复制/粘贴 & 批量（相关）

`spreadsheet-core` `copyCells/cutCells/pasteCells`（`clipboard-operations.ts` `copyRangeToClipboard` + `applyPasteCells`）+ core `ClipboardData`；系统 clipboard `use-clipboard.ts`。**差异 `[confirmed]`**：paste 不**tiling**（小块不平铺到大 target）；formula 不重写；cut 语义已实现。**测试** `new-commands-mutation`(copyCells...)+ `clipboard-handlers` 路径 + cut。

### 3.5 「seq复制」术语

本仓**无 `seq` renderer**（见 §4.1）。Excel 侧「seq复制」= `fillSeries`（序号/序列填充，§3.3）。CRUD 侧「seq」= `type:'index'` 序号列（§4.1），与 spreadsheet `fillSeries` 是两个独立面。

---

## 4. CRUD + Seq — checkbox 自动居中

### 4.1 Seq 命名 `[confirmed]`

- **无独立 `seq` renderer**（全仓 grep `seq-renderer`/`type:'seq'`/`'seq'` renderer registration → 无）。「seq」对应 **table `type:'index'` 序号列**（`docs` `index: '序号'`；`packages/flux-i18n`）。序号列 `data-slot="table-index-cell"`。CRUD 通过 `buildCrudTableSchema` 复用 `table` renderer。
- CRUD 最左上角 checkbox = table **`data-slot="table-select-column"` header `<TableHead>`** + `data-column-width-key="__selection__"` + `<Checkbox aria-label=selectAll>`。

### 4.2 CRUD 最左上角 checkbox `[confirmed]`

`packages/flux-renderers-data/src/table-renderer/table-header-row.tsx`：

- **扁平头** L415–458：`<TableHead data-slot="table-select-column" ...>`（无 `text-center`/`justify-center`）+ `<Checkbox checked/indeterminate/disabled onCheckedChange onSelectAll aria-label=flux.table.selectAll>`；`selectionCapped` sr-only；className/style 来自 `fixedColumnLayout.getSelectionCellProps()`。
- **嵌套头** L634–669：第二处同样无居中。
  `fixed-columns.ts` L5 `CONTROL_COLUMN_WIDTH=40`;L50–52 `createControlColumnStyle`=`{width,minWidth,maxWidth}`;L164–167/`getSelectionCellProps` L177–179 **只给 width，无 text-center**。
  `packages/ui/src/components/ui/table.tsx` `TableHead`：`text-left align-middle ... [&:has([role=checkbox])]:pr-0`;`TableCell`:`align-middle ... [&:has([role=checkbox])]:pr-0`.
  `packages/ui/src/styles/table.css`：`thead th`（padding `0 var(--table-cell-padding-x)`）**无 horizontal center**；**无 `table-select-*`/`table-index-*` 居中 CSS**。
  `Checkbox`（`packages/ui/.../checkbox.tsx`）：`flex size-4 items-center justify-center` **居中 box 内部 checkmark，不 `mx-auto`**。

**结论 `[confirmed]`：CRUD 最左上角 checkbox 当前 NOT 自动居中**（`text-left` + 左 padding + `pr-0`；仅 `align-middle` 垂直居中；40px 固定宽不够）。**建议：给 `table-select-column` + `table-select-cell` 加水平居中 + 加居中测试（真机 `getComputedStyle`）**。**owner doc `table/design.md`/`crud/design.md` 未明确承诺居中** → 属实现缺口，非 doc 冲突。

### 4.3 Seq 的 checkbox `[confirmed]`

- **seq(index) cell `text-center`** `table-body-row-rendering.tsx` L375–400（`cn('text-center',...)` L380–384 + 宽度 caps；`data-slot="table-index-cell"`；`viewIndex+indexColumnOffset+1`）。**序号列本身居中。**
- **相邻 checkbox cell 不居中**：`table-row-leading-cells.tsx` `table-select-cell` L133–163；无 `text-center`；`getSelectionCellProps`；CRUD 顺序 = selection col + 可选 index col。
- **seq header 也不居中**：`type:'index'` header `<TableHead>` + `getColumnCellProps`，**无 `text-center`**；仅 body `text-center`。可 `headerAlign:'center'`（schemas L91-92 + `headerAlignClass` L155–165）但**seq 列默认不设**；**未对所有地方统一**。
- **spreadsheet row-header** `ss-row-header-button` `justify-content:center`（canvas-styles L366–378）**但无 checkbox**（spreadsheet 用 row-header button 选行，非 checkbox；corner `ss-header-corner`）。

**结论 `[confirmed]`：「seq的checkbox是所有地方都自动居中了吗」= 否。** seq number centered；checkbox cell（header + body + row-leading）not centered; seq header not centered; no `seq`+checkbox single control.

### 4.4 CRUD selection 测试 `[test]`

`crud-selection-and-features`, `use-table-controls.selection.test.tsx`, `crud-selection-drift-*`, `table-modifier-select`(modifierSelect shift/meta/⌘A — **CRUD table has `modifierSelect` opt-in!** note §4.5), `table-index-column.test.tsx`(seq + width + pagination; **无居中断言**), `table-column-width-strategy`, `table-plain-selection-state`, `toggle-on-row-click`, `table-tree-selection-child-selectable`. **无 computed-style 居中测试。**

### 4.5 重要修正

CRUD/table 在 `use-table-selection.ts` 有 **`modifierSelect`（opt-in，checkbox-only）**：`shift range / meta toggle / ⌘A`（L56-57 注释 + `selectionAnchorRef` + `handleSelectAll`）。**与 spreadsheet §3.1 区分：CRUD table 已有 cell-level shift/meta 批量选择（需 `modifierSelect:true`），spreadsheet 没有。**

---

## 5. 跨领域综合 + 已知局限

1. **kanban `data-dragging`/`data-drop-target` 非死代码**（`use-kanban-board-effects` producer）。**缺的是占位**，非缺 CSS 触发。
2. **calendar vs kanban ownership 不一致 `[confirmed]`**：kanban 3-tier（local/controlled/scope，自己 `moveCard` + `onBoardChange`）；calendar **纯 controlled + 强制确认 + 无本地移动**。
3. **「占位 placeholder」语义不一致 `[confirmed]`**：kanban 空列 `nop-kanban-column-empty` + 2px 线；calendar ghost + drop-target；spreadsheet `data-cell-fill-preview` + `data-fill-dragging`；CRUD `data-drag-over` + `data-dragging`(FM-0 table.css L94-96);**kanban 卡片无占位**。
4. **checkbox 居中不一致 `[confirmed]`**：spreadsheet row-header centered；CRUD selection checkbox not；seq number centered；seq header not；checkbox-in-cell self-centered but cell not。
5. **`applyFillSeries` 已知局限被测试锁定 `[test]`**：Q1 步长不推断；Q3 公式不重写。这是「Excel 不完全一致」的硬证据。
6. **不夸大**：用户「没有占位」「放下不起作用」「checkbox 不居中」**均被 live 源码证实**；但 kanban 未过滤/非虚拟化下**落点本身正确**；calendar **在确认后**结果**会**起作用（前提 consumer 应用 `onEventChange`）；spreadsheet 批量选择/drag-fill/seq 复制**有较好测试且多数工作**，仅非 Excel-complete。

---

## 6. 严重级别与归类

| ID        | 区域        | 标题                                                                                                     | 证据                                                                                                              | 级别  | 性质                          |
| --------- | ----------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------- |
| K-D4      | kanban      | 无卡片尺寸占位/空槽，仅 2px 线                                                                           | `kanban-column.tsx` L321-349;`kanban.css` L139-154;`design.md` L331                                               | 高    | live-defect / doc-drift       |
| K-D1      | kanban      | `virtualize=true` 无指示线                                                                               | `kanban-column.tsx` L280-316 vs L319-349                                                                          | 高    | live-defect                   |
| K-D2      | kanban      | 过滤后 `dropTargetCardIndex`(真实序) vs render `idx`(过滤序) 错位；列级 `dropIndex=filteredCards.length` | `kanban-column.tsx` L102-134,L138,L319-348;`use-kanban-dnd.ts`;L190-191 注释                                      | 高    | live-defect                   |
| K-D3      | kanban      | 列级落点无位置反馈                                                                                       | `use-kanban-dnd.ts` L162-189                                                                                      | 中    | gap                           |
| C-D1      | calendar    | drop → 强制确认 dialog，非即时提交                                                                       | `calendar.tsx` L277-289,L627-643;`use-calendar-confirm-dialog.ts`;`calendar-confirm-dialog.tsx`;`design.md` §12.1 | 高    | live-defect / doc-drift       |
| C-D2      | calendar    | 纯 controlled，无内建移动；无 `onEventChange` 则无效果                                                   | `calendar.tsx` L80;`events.onEventChange`                                                                         | 高    | contract-gap                  |
| C-D3      | calendar    | 原位/冲突 no-op 仍弹确认                                                                                 | `use-calendar-drag.ts` L138-156;`calendar.tsx` L385-403                                                           | 中    | live-defect                   |
| C-D4      | calendar    | 无 event resize（改时长）                                                                                | `calendar-event-block.tsx`                                                                                        | 中    | feature-gap vs 开源           |
| C-D5      | calendar    | 冲突不硬阻断                                                                                             | `calendar.tsx` `drag-conflict` + `handlePointerUp`                                                                | 中    | gap vs 开源 / doc             |
| X-S1..S5  | spreadsheet | 无 cell shift+click / Ctrl+click / Shift+Arrow / Ctrl+A / nav keys                                       | `use-selection.ts`;`spreadsheet-grid.tsx`;`use-keyboard.ts`                                                       | 中    | non-parity                    |
| X-F1/F2   | spreadsheet | 填充仅 down/right；无 Ctrl 切换                                                                          | `use-fill-handle.ts`;`applyFillSeries`                                                                            | 中    | non-parity                    |
| X-Q1..Q6  | spreadsheet | seq 复制非 Excel 序列语义；公式不重写；覆盖 source                                                       | `cell-operations.ts` L240-326;`p1-features.test.ts` L173                                                          | 中-高 | non-parity + known-limitation |
| X-Q3paste | spreadsheet | paste 不 tiling + formula 不重写                                                                         | `clipboard-operations.ts`                                                                                         | 中    | non-parity                    |
| SEL-C1    | crud        | `table-select-column` header checkbox 不自动居中                                                         | `table-header-row.tsx` L415-458,L634-669;`fixed-columns.ts`;`table.tsx`;`table.css`;`checkbox.tsx`                | 高    | live-defect                   |
| SEQ-C1    | seq         | checkbox cell 不居中 + seq header 不居中；无 `seq` renderer；无居中测试                                  | `table-row-leading-cells.tsx`;`table-body-row-rendering.tsx`;`table-header-row.tsx`                               | 中-高 | live-defect                   |
| SEQ-C2    | spreadsheet | row-header centered 但无 checkbox                                                                        | `canvas-styles.css` L366-378;`table-shell.tsx`                                                                    | 低    | n/a                           |

---

## 7. 建议修改方向（指向配套 plan，不在本审计实现）

1. **Kanban 占位 + 反馈**：拖拽时把被拖卡片从原位移除或渲染**卡片尺寸占位**；虚拟化分支渲染指示线；**过滤态统一真实序 vs 渲染序**（指示/落点同源）；列级落点位置反馈；ghost；补 `virtualize` + filtered + placeholder 测试；澄清 K-DISP-04/doc。
2. **Calendar**：决策「drop 即提交 vs 确认」（对齐开源 + `design.md` §12.1：默认 drop→`onEventChange`，确认层可配 `confirmOnDrop`）；原位 no-op 抑制；冲突可硬阻断（可配）；可选 event resize；补 drop→applied + same-cell + conflict-block + no-handler 测试；doc 对齐。
3. **Spreadsheet Excel parity（分级，不承诺 100%）**：优先 **cell shift+click / Ctrl+click / Shift+Arrow / Ctrl+A**；**`applyFillSeries` source-extent + 步长推断 + 不覆盖 source**；**公式引用重写**；**up/left 填充 + Ctrl 切换**；paste tiling；**保留已知局限测试，补新能力测试**。
4. **CRUD/Seq 居中**：给 `table-select-column`/`table-select-cell` 水平居中 + seq header `text-center`；保留 `align-middle`；不破坏 styling contract（protected）；**加真机 `getComputedStyle` 居中回归 + 现有结构测试**；统一「seq checkbox」术语（无独立 seq renderer）。

---

## 8. 本审计自检

- 仅写审计，**未改任何源码**。
- 两轮独立 reviewer 的新断言已用 live code 二次核实（如 `CalendarSchema` 声明 `calendar.types.ts` + re-export `src/schemas.ts`;`applyFillSeries` L262;`arm6-r6-regressions` 路径;`drag-conflict==same-cell` vs `detectConflicts`/`overlap`/`maxConcurrent`;`@nop-chaos/ui` `Checkbox flex` + `pr-0`)。
- 关键结论均指向真实文件+行号；`[inferred]`/`[doc]`/`[test]` 与 `[confirmed]` 分标。
- 不夸大：kanban 落点在常见路径下正确；calendar 确认后会起作用；spreadsheet 非 Excel-complete 但测试扎实。
- 配套修改计划：见 `docs/plans/2026-12-05-2019-kanban-dnd-placeholder` / `-calendar-dnd-drop` / `-spreadsheet-excel-parity` / `-crud-seq-checkbox-centering`。独立 fresh 子代理 2 轮 draft review：Round-1→revised / Round-2 `pass-with-minors`(0 B/0 M);`plan-status --check` receipt integrity PASS；status `draft`.
