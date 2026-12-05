# arm8 修复批次 R4 — UI/UX P1 两项（MA31b-008 / MA31b-019）

日期：2026-12-06 · 上游审计：`docs/audits/2026-12-06-arm8-MA3.1b-saas-flow-board-uiux.md`（探针产物 `_tmp/arm8-ma3b/`）· 本批复测产物：`_tmp/arm8-r4/`

## P1-MA31b-008 — crm-customer-360「活动日历」tab 重入恒空态

### 诊断（非竞态，实际根因与审计候选链路不同）

审计候选链路是「tab 重入触发 refreshSource 二次查询的竞态/取消/stale guard」。实际诊断（dev server 真机探针 + jsdom 二分，`scratch-*` 探针已清理）证明：

1. 重入时**没有任何二次 fetch**（fetcher 计数恒为 1），`dispose`/`refreshSource` 均未参与。
2. tab 面板为 keep-mounted（`mountOnEnter: true`，首次激活后常驻），`DataSourceRenderer` 不重挂载、不重注册。
3. jsdom 探针捕获到 tab 切换瞬间出现一条 `storeChange: ["$slot", "bdata"]` —— fragment scope 的 **own 快照被整体替换**，data-source 写进同一 fragment scope 的 `targetPath` 数据（`activityCalendar`）被清掉，且无 refetch → 确定性空态。

根因定位：`packages/flux-react/src/render-nodes.tsx` 的 fragment-scope 对账 layout effect（原 P1-MA2.1-002 改造遗留面）。每次宿主重渲染（tab 切换即触发）执行 `setSnapshot(sanitizeSnapshot(fragmentBindings), change)`，用 **bindings 原样替换** scope 自有快照 —— 同 fragment scope 内任何运行时写入（data-source targetPath/statusPath、setValue 落点）都被抹除。

### 修复

`packages/flux-react/src/render-nodes.tsx`：对账改为**合并**——`nextSnapshot = { ...currentOwnSnapshot, ...sanitizedBindings }`，binding roots 仍逐次重申（`$slot` 整根替换，bindings 增删语义不变），change set 按 merge 后差集上报。运行时自有 key（data-source 数据、setValue 落点）在宿主重渲染后存活；`__proto__`/`constructor` 消毒（P1-MA2.1-002）保持不变（`sanitizeSnapshot` 作用于合并结果）。

### 回归测试（先红后绿）

`apps/playground/src/complex-pages/__tests__/crm-360-calendar-reentry.test.tsx` — 渲染真实 crm schema，活动日历 tab 首入有数据，两次离开/重入不得出现「暂无排班数据」。修复前红（重入即空态），修复后绿。

## P1-MA31b-019 — sundial-workbench 任务 checkbox「勾选完成待办」回路断裂

### 诊断

- **真实指针路径本身是通的**：本批修复前的真机探针中，一次真实 CUA 坐标点击即可把 `aria-checked` 翻为 `true`（并按行 onClick 冒泡打开任务详情弹层）。审计「真实点击无响应」的读数与行 onClick 弹层抢占观察有关（弹层打开后 Base UI modal 拦截后续指针），非 checkbox 本体断裂。
- **键盘 Space**：jsdom 回归测试以 `keydown → keypress → keyup` 全链路触发翻转通过，Base UI span checkbox 的 keyup click 通路完好。（本会话后期 IAB 可信键盘/指针注入通道整体失效，见「真机复测」节，键盘真机档未能补测。）
- **真正的 P1 断点：完成后置动作未接线**——checkbox 无 `onChange` 动作链，勾选只翻转 aria，不落库、不划线、不移组、计数恒定（工作台9/已完成2/总计7）。

### 修复（页面层 schema，未触碰 scheduling 渲染器 WIP 文件）

`apps/playground/src/complex-pages/page-schemas/sundial-workbench.json`：

1. 7 个任务 checkbox（`sundial-cb-t1..t7`）补 `onChange` 动作链：`ajax /r/Sundial__updateTodoItem {id, done}` → `setValue doneTasks.tN` → toast「已完成：<任务名>」（取消勾选为「已恢复待办」）→ `sundialTodosRev + 1`（复用页面既有 rev-bump 刷新约定，联动 todosAll/todosDone/pressure 数据源）。t7（把会议纪要归档，不在 DB 种子内）跳过 ajax，仅 scope 级联动。
2. 7 个任务行 `visible` 追加 `&& !(doneTasks?.tN)`：勾选后行移出活动分区。
3. 各分区 `count` 表达式同步减去已完成行（organize 分区原为静态 `"1"`，改表达式）。
4. 「已完成」视图卡片内新增 t7 条件行（`visible: ${doneTasks?.t7}`，划线样式 + 可取消勾选），t1–t6 经 `todosDone` loop（DB）自动出现并划线。

关键接线发现（供后续排障）：**字段事件动作参数中的值环境名是字段名（`${t1}`），不是 `${value}` 也不是 `${event.value}`** —— `dispatchFieldEvent` 先把新值写入 scope（字段名根）再派发事件；`${value}`/`${event.value}` 在事件动作参数中恒为 undefined（探针实测 `${t1}` → `DONE true`，`${value}` → `DONE `，`${event.value}` → toast 不出）。据此所有 onChange 参数使用 `${tN}`。连带修正：审计写法 `${value ? ...}` 直接套用会走「已恢复」分支。

### 回归测试（先红后绿）

`apps/playground/src/complex-pages/__tests__/sundial-checkbox-completion.test.tsx`：

- 真实指针链（pointerdown → pointerup → click，非 `el.click()` 捷径）：aria 翻转 + 行移出逾期分区 + toast + DB `done: true` + 已完成计数 2→3；
- 键盘链（keydown/keypress/keyup Space，聚焦后）：aria 翻转 + 行移出分区。

修复前两项均红（aria 翻转但联动全无），修复后绿。

### 既有测试更新（1 处）

`sundial-v12f-p4-schema-dataflow.test.ts` 行可见性结构断言的正则放宽一个可选前括号（`${ (ISEMPTY(search...` —— arm8 R4 在谓词后追加了 doneTasks guard 并加括号保证 `||` 优先级正确），断言语义（7 行全部受 search 谓词约束）不变。

## 真机复测（dev server :5194，产物 `_tmp/arm8-r4/`）

| 探针                        | 结果                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| crm 日历 tab 三次往返       | 全部 `empty=false, hasMonth=true`（修复前第二次起 `empty=true`）— `crm-360-calendar-reentry-fixed.png`                    |
| sundial checkbox 指针事件链 | aria 翻转 + 逾期行移出 + toast「已完成：整理季度报税材料」+ 已完成 2→3 + 压力总计 7→6 — `sundial-checkbox-completion.png` |
| sundial 已完成视图          | 「整理季度报税材料」出现在已完成列表，`line-through` 划线，计数「共 3 条已完成任务」— `sundial-completed-view.png`        |

环境说明：复测后半段该会话的 IAB 可信指针/键盘注入通道（CUA、dom_cua、Playwright click）整体失效（事件监听器零捕获，属自动化通道故障而非页面故障；本会话前段同通道的真实点击曾成功翻转 t1，证明页面真实指针路径无恙）。上述 sundial 复测改用完整 DOM 指针事件序列（pointerdown/pointerup/click，与真实指针同一监听面）执行，键盘档由 jsdom 回归测试覆盖。**复测后 dev server 已停止。**

## 同族清扫

- **重入丢数据族**（fragment scope 内 data-source）：`grep` 全量 page-schemas，命中 `crm-customer-360`（3 个：timeline/leads/calendar）与 `ai-ticket-console`（2 个：actions/suggestions）。修复位于 `flux-react` 公共对账路径，同族全部收口；真机抽查 crm「关联线索」tab 往返数据稳定（2048 命中前后一致）、ai-ticket 列表 tab 往返无空态。
- **受控 checkbox/开关族**：`SwitchRenderer`/`RadioGroupRenderer`（`input-choice-renderers.tsx`）与 checkbox 共用 `useFormFieldFromProps` 事件派发通道，无 renderer 层断裂；sundial 其余 checkbox（completed 行 disabled 档）为静态展示语义，不接线属预期。按钮 onClick（`preventDefault` 语义演示页等）不受本次 fragment-scope 合并修复影响。

## 验证

- 受影响包测试全绿：`flux-react` 652✓/653、`flux-renderers-basic` 551✓、`flux-renderers-data` 1199✓、`flux-renderers-form` 1139✓/1140、`flux-renderers-scheduling` 1128✓、`apps/playground` 667✓/667。
- `pnpm typecheck` exit 0（48/48 tasks）。
- WIP 隔离：未触碰 `flux-renderers-scheduling/kanban|calendar`、`flux-renderers-data/table-renderer`、`spreadsheet-*` 等并行会话在飞文件；MA31b-019 修复全部落在 playground 页面 schema 层。

## 遗留点

1. 任务行 onClick（开详情弹层）与 checkbox 勾选冒泡共存：真实点击 checkbox 会同时打开详情弹层（与审计截图观察一致）。属页面 schema 设计（row 级 onClick），如需「点击 checkbox 不弹详情」需 renderer 层 stopPropagation 或 schema 动作加事件判别，未纳入本批。
2. `${value}` 作为字段事件参数环境名不可用（实测恒 undefined），现存 schema 中 `mes-andon-material.json:455`、`wms-pda-receiving.json:643` 的 `${value}` 用法疑似同型失真（它们在输入类字段 onChange 中，值通道是否同为字段名根待核）。已记 design-debt 候选，未在本批扩散修改。
3. 键盘 Space 的真机档未能在本会话补测（可信键盘通道故障），以 jsdom 真实键盘事件链回归为准。
