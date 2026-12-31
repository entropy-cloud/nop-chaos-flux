# e2e 基线失败台账 — 2026-10-26 全量运行（PH-9 权威台账）

> Owner doc: `docs/backlog/platform-hardening-roadmap.md` PH-9
> Plan: `docs/plans/762-ph9-e2e-baseline-ledger-plan.md`
> Status: baseline snapshot 2026-10-26（逐项归因 + 隔离复跑证据）
> **快照滞后指引（2026-11-05 plan 856 注记，2026-11-12 更新）**：本页快照本体仍为 2026-10-26 运行（unexpected 248）；**当前权威基线已滚动至文末「2026-11-11 基线」节（plan 836 Phase 4，逐名对账 + 转出/新转入清单）**。中间过程：2026-11-02 全量（242 failed / 1896 passed，独立子代理逐红对账：在册 237 + plan 836 在途 1 + 新红 3〔complex-pages:180 / renderer-lab:114 / table-virtual-body:43，登记不静默〕，详见 `docs/logs/2026/11-02.md`）以及 11-02/11-03 plan 836 对 18 条台账外红的分诊修复。
> 原始运行产物（gitignored）：`_tmp/ph9-e2e/results.json`（Playwright JSON）、`cluster2.txt`（129 簇全文）、`families.txt`（族归类）、`iso-b1..b8.log`（隔离复跑）

## 1. 运行元数据

| 项       | 值                                                                                                                                                               |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 运行日期 | 2026-10-26                                                                                                                                                       |
| 树 HEAD  | `309a3a567`（PH-8 plan 761）；**confound**：运行期间 plan 758–761（PH-4..PH-8，均为工具链/检查门/ai 内部生命周期迁移，不触碰 renderer/demo schema 行为）并行合入 |
| 环境     | workers=2、retries=1、`E2E_EXCLUDE_WATCH_ONLY=1`（watch-only 三项剔除）、总用例 1940、耗时 50.3m                                                                 |
| 结果     | **expected 1643 / unexpected 248 / flaky 3 / skipped 46**                                                                                                        |
| 对照     | 2026-10-18 运行：1563 passed / 262 failed（52.8m）→ 10-26 为 248 failed，**净 −14**                                                                              |

**10-18 → 10-26 差集说明（含 R2.12 假设证伪裁决）**：10-18 的"主导 = strict schema 诊断 238/263 红同根，R2.12 已治理"假设**被证伪**。R2.12（plan 734，10-24 收官）落地的是 **②severity 分流**（error→console.error / warning+info→console.warn），而其计划文本已诚实披露：**238 红语料主体是 error severity**（C1 unvalidated-component-target ×116 / C2 unknown-property ×56 / C3 invalid-reaction-deps ×50），②对 error 语料无收敛效果；**①语料清洗（component:\* target-binding metadata / AMIS prop 清理 / reaction dependsOn）当时无 owner**（P1-MA4.5-002 finding closed 时以 owner-gap 显式登记）。10-26 实测 213/248 仍为该 error 语料族——与 plan 734 的披露完全一致，属"假设早已在 plan 文本自证伪"而非新发现。期间 R2.13（plan 735）清了 dashboard-demo 子语料、R3.1–R3.10（plan 738–747）修了 flow-designer/kanban/office/CRUD-query 等交互缺陷（若干红转绿）；反向新增 = R3.6（plan 743）CRUD query 合成搜索/重置按钮（有意的产品行为，AMIS 对齐）使 4 个未迁移 spec 产生 6 条 locator 歧义红。净 −14 即此消长结果。

## 2. 汇总表（互斥类别，覆盖 248 failed + 3 flaky = 251 项）

| 类别                                  | 定义                                                                                    |    项数 |  占比 |
| ------------------------------------- | --------------------------------------------------------------------------------------- | ------: | ----: |
| **A 产品回归**（新引入，须修复/升级） | —                                                                                       |   **0** |    0% |
| **B 既有产品缺陷 / 在册诊断语料**     | strict 诊断 error 语料族（F1–F5，验证器与 demo schema 的既存错配，全部早于 10-18 运行） | **213** | 84.9% |
| **C flaky**                           | 重试收敛 + 隔离复跑绿                                                                   |   **4** |  1.6% |
| **D 测试过期/错误断言**               | 有意产品变更后测试未迁移（F6 合成按钮 ×6 + 路由清单 ×1）                                |   **7** |  2.8% |
| **E 环境/基础设施/未定**              | 45s 超时族 ×6 + 预算内无法定根因的稳定红 ×20                                            |  **26** | 10.4% |
| **F perf 阈值未裁决面**               | 帧率/资源 gate（委派 arm2 MA7.1 / plan 628）                                            |   **1** |  0.4% |
| 合计                                  |                                                                                         | **251** |  100% |

## 3. 隔离复跑证据（批次汇总）

全部 79 个含失败项的 spec 分 8 批复跑：`E2E_EXCLUDE_WATCH_ONLY=1 npx playwright test <files...> --reporter=list --retries=0`（repo 根目录，2026-10-26，logs `_tmp/ph9-e2e/iso-b1..b8.log`）。

- **结果：248 项 unexpected 中 247 项隔离复跑仍红（stable red）；1 项隔离复跑绿**（`flow-designer-ux-visual.spec.ts > selected node gets a 2px ring box-shadow`，归 C）。
- 8 批失败计数 55/30/37/18/20/52/17/21（含无 retry 下 3 个 flaky 项按首败复现），与全量失败集逐项 diff 后仅上列 1 项转绿。
- 结论：**失败集不是并行资源竞争/跨 spec 污染的产物**——是确定性红；这也排除了"隔离复跑全绿→C"的大面积豁免路径。

## 4. 族明细（B/D/E/F 类）

### F1 `unvalidated-component-target` — 144 项 → **B**

代表错误（`ai-widgets-demo.spec.ts`，零 console.error 门 fixture 收集到的真实诊断，全文见 `_tmp/ph9-e2e/cluster2.txt`）：

```
[console.error] [flux] schema error unvalidated-component-target playground://pages/ai-widgets-demo
/body/0/beforeMessages/body/2/onSelect/action Component-targeted selector "component:setSenderDraft"
uses the correct selector family, but compile-time target typing is unavailable without explicit
target-binding metadata.
```

- **根因**：demo/lab schema 使用 `component:<handle>` 目标动作但缺 target-binding metadata（`componentId` 无 ComponentTargetContract 解析），flux-compiler strict 诊断（`packages/flux-compiler/src/schema-compiler/action-selector-validation.ts:221`）以 error severity 打 console.error，被零 console.error 门 fixture 捕获；R2.12 T2 实证该 error 语料页在 fail-fast 下页面本体损坏。
- **先在性证据**：诊断消息串自 2026-05-21（commit `5b870f9e0`）即存在；涉事 schema 均早于 10-18 运行（`component-handles-demo.tsx` 最后实质修改 2026-08-28、`scada-editor-demo.tsx` 2026-10-05，均含 `component:*` onClick）。
- **承接指针**：arm2 finding **P1-MA4.5-002**（closed，附 owner-gap 披露）；语料清洗 ① 归 R2.12/plan 734 的 Deferred（"R2.13 扩行或新行，MV/人审裁决"）。
- **隔离复跑**：144/144 stable red。

受影响测试（按 spec 分组，全名）：

<!-- F1-LIST -->

- `ai-bubble-visual.spec.ts`（1）：`bubble surface, right alignment, action bar, scroll affordance, tok-comment`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 7 删除，commit 见 Wave 7；后继 `tests/e2e/flux/ai-bubble-visual.flux-spec.ts` 以 computed-style/geometry 程序化断言 + kernel expectNoPageErrors 正向把关，绿——旧 console 语料红随 F1 守卫家族挂起，不再以 Playwright console 门复现）
- `ai-component-handle.spec.ts`（2）：`external component:sendMessage button drives the chat`；`component:getMessages / component:clear via page.evaluate hit the registered handle`
- `ai-widgets-button-actions.spec.ts`（7）：`① prompt click writes its label into the empty sender draft (single value)`；`② clicking the same prompt again does not duplicate the draft (dedupe)`；`③ suggestion click writes its text into the empty draft`；`④ refresh regenerates the latest assistant message (streaming re-enters, count unchanged)`；`⑤ like toggle flips aria-pressed and data-active`；`⑥ suggestion pill renders a lucide svg icon, not an emoji literal (G9)`；`⑦ sources opens a Popover listing the message sources`
- `ai-widgets-demo.spec.ts`（17）：`ai-welcome renders with title, description, and icon`；`ai-prompts renders items with labels`；`ai-prompts item has description`；`ai-token-usage displays token counts and cost`；`ai-token-usage prompt and completion breakdowns`；`ai-suggestions items render in expand mode`；`ai-voice-input renders marker button`；`sending a message through ai-chat with widgets`；`assistant bubble avatar renders 32×32 circle with a lucide svg (D3)`；`welcome icon renders the Bot lucide preset instead of the literal "bot" text (D3)`；`beforeMessages area renders welcome before messages`；`afterMessages area renders suggestions`；`formula keyword renders KaTeX spans for block and inline math (G5)`；`code keyword renders lowlight token spans in the fenced block (G6)`；`citation fixture typography computes styled h2/blockquote/link (light, product-spec §7 row 1)`；`dark-mode typography computes a dark fenced-code background (product-spec §7 row 2)`；`streaming cadence: full widgets-demo stream spans seconds, not milliseconds (product-spec §7 last row)`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 7 删除；oracle 终跑 17 用例仍全红（F1 console 门），后继 `tests/e2e/flux/ai-widgets-demo.flux-spec.ts` 按 kernel 通道正向把关绿——F1 根因本体仍挂 P1-MA9.2-001 follow-up）
- `ai-widgets-fixture.spec.ts`（8）：`content grows per chunk with a visible cursor during the stream`；`weather keyword renders a forecast table`；`code keyword renders a fenced code block`；`formula keyword renders blockquote and KaTeX math`；`Chinese formula keyword dispatches to the formula preset`；`reasoning keyword renders a task-list checklist`；`citation keyword renders a numbered reference list with links`；`no keyword falls back to the rich default preset`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 7 删除；oracle 终跑 8 用例仍全红（F1 console 门），后继 `tests/e2e/flux/ai-widgets-fixture.flux-spec.ts` 按 kernel 通道正向把关绿——F1 根因本体仍挂 P1-MA9.2-001 follow-up）
- `ai-widgets-showcase.spec.ts`（5）：`(a) first screen shows >= 8 visible widgets (whitelist count)`；`(b) thumbnail cards link to the full demo routes between welcome and prompts`；`(c) reasoning keyword reveals the reasoning collapse panel`；`(d) weather keyword reveals the tool-call card then the forecast table`；`(e) citations widget shows [N] sup markers bound to the static demo message`
- `component-handles.spec.ts`（6）：`component:clear on input-text clears the field value`；`component:reset on input-text restores the initial value`；`component:focus on input-text moves focus to the field`；`component:focus on button moves focus to the button DOM`；`component:open / component:toggle on declarative dialog flip surface state`；`component:open / component:close on declarative drawer flip surface state`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 7 删除；E3 Wave 7 oracle 终跑 6 用例全绿——本条 F1 旧红签名已不再复现（先行治理后转绿），后继 `tests/e2e/flux/component-handles.flux-spec.ts` 全绿）
- `component-lab/c1a-visual-amis-parity.spec.ts`（5）：`table density tokens apply in real browser (12/14px fonts, 40px thead, 10/11px padding, 16px edge)`；`fixed-cell state overlay: fixed base stays opaque and row hover adds the state overlay`；`fixed edge shadow markers render with a real ::after box-shadow`；`row action buttons are constrained to 32px height via token`；`stripe/bordered/fixed-edge CSS rules are loaded in real browser stylesheets`
- `component-lab/c4-2-host-surfaces.spec.ts`（5）：`crud-host: inline quick edit submits the EDITED value (bug 73 pattern re-verify)`；`crud-host: queryForm → loadAction chain carries query values into the fetch (host-crud-load)`；`crud-host: includeScope "*" injects flat CRUD scope variables (host-crud-include)`；`crud-host: load failure keeps data and refresh retries to recovery (host-crud-fail)`；`crud-host: paging/sort/selection echo and cross-page selection (host-crud-paging)`
- `component-lab/c6-4-host-surfaces.spec.ts`（2）：`carousel-host: external handles drive slides + onChange payload (host-carousel-ctrl)`；`carousel-host: autoplay interval drives + scope toggle stops/resumes (host-carousel-auto)`
- `component-lab/c6-5-host-surfaces.spec.ts`（5）：`diff-host: dialog-rendered diff-view + line click payload (host-diff-dialog, bug 73 pattern)`；`diff-host: cross-file nav + out-of-range clamp (host-diff-crosfile)`；`diff-host: CX-9 reaction wiring flips the view (host-diff-reaction)`；`diff-host: component:expandAll/collapseAll drive hunk state (host-diff-expand)`；`diff-host: identical content renders the empty state (host-diff-empty)`
- `component-lab/crud-editing-and-selection.spec.ts`（4）：`supports inline quick edit and persists the updated row value`；`supports dialog quick edit shell and preserves the edited value when reopened`；`updates selection-driven list actions and clears selection on refresh`；`keeps only one selected row in radio selection mode`
- `component-lab/crud-list-mode.spec.ts`（2）：`cards mode renders the cards carrier, self-held selection, and CRUD-driven pagination`；`list mode renders the list carrier, self-held selection, and scope-owned pagination slicing`
- `component-lab/crud-query-and-ownership.spec.ts`（5）：`filters and resets rows through the query workflow`；`refreshes request-owned source data through the CRUD owner surface`；`keeps client-mode filtering local when loadDataOnce is enabled`；`re-enters the upstream source owner when client-mode fetchOnFilter is enabled`；`shows the empty row when a query removes all visible items`
- `component-lab/crud-rendering-and-style.spec.ts`（4）：`renders the basic CRUD shell with sticky fixed columns`；`renders query workflow shell with fixed left and right columns plus inline column settings`；`renders source-result footer summary from $crud binding`；`renders responsive expand detail rows with grid styling`
- `component-lab/smoke.spec.ts`（3）：`smoke: crud — renders and has at least one scenario`；`smoke: carousel — renders and has at least one scenario`；`smoke: diff-view — renders and has at least one scenario`
- `composite-editor-handles.spec.ts`（5）：`component:addItem appends a reviewer (form value length +1)`；`component:moveItem reorders reviewers (swap order via moveValue)`；`component:removeItem removes a reviewer (form value length -1)`；`component:addItem on key-value appends an entry`；`component:removeItem is skipped at minItems (no removal below floor)`
- `designer-toast-hygiene.spec.ts`（1）：`designer toast hygiene: scada-editor-demo (plan 558 G/V7)`
- `editor-demos-ux-r10.spec.ts`（2）：`sc3-productized: dev wall folded away, live binding demo intact and previewable`；`sc1-toolbar-groups: toolbox buttons sit in bounded group containers`
- `exploratory/domain-page-interactions.spec.ts`（1）：`component-handles: trigger available handle buttons`
- `exploratory/domain-page-zero-error.spec.ts`（3）：`zero-error load: component-handles`；`zero-error load: w4a-multimedia`；`zero-error load: scada-editor-demo`
- `exploratory/lab-batch-zero-error.spec.ts`（3）：`lab zero-error: crud`；`lab zero-error: carousel`；`lab zero-error: diff-view`
- `form-ai-mobile-interaction-state.spec.ts`（2）：`component-handles: clear checkbox group clears all options`；`component-handles: Reset Form restores data defaults`
- `home-entry-navigation.spec.ts`（1）：`clicking the 'scada-editor-demo' home card navigates to the target page`（门内 console 语料同 scada-editor-demo 页，见 F1 代表错误）
- `playground-entry-pages.spec.ts`（5）：`playground entry page smoke: component-handles`；`playground entry page smoke: w4a-multimedia`；`playground entry page smoke: ai-component-handle`；`playground entry page smoke: ai-widgets`；`playground entry page smoke: scada-editor-demo`（**已随 E3 Wave 6 删除**，commit 78c11471a，路径留档不作 anchor；后继 `tests/e2e/flux/playground-entry-pages.flux-spec.ts` 以 91 路由 kernel 跟踪错误通道全覆盖并替代旧 allowConsoleErrors(9999)×8 宽容——其中 ai-component-handle / ai-widgets 两路由的旧 console 语料红归 F1 家族，flux spec 按内核通道正向把关）
- `renderer-lab-interaction-state.spec.ts`（2）：`crud: dialog quick-edit typing enables save and the save commits`；`labenv: showToast surfaces a real toast (palette command + crud quick-save)`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 8 删除；oracle 终跑两用例仍红（F1 console 门），后继 `tests/e2e/flux/renderer-lab-interaction-state.flux-spec.ts` 按 kernel 通道正向把关绿——F1 根因本体仍挂 P1-MA9.2-001 follow-up）
- `scada-editor-context-menu.spec.ts`（4）：`symbol right-click pops the menu; duplicate adds; delete removes with undo roll-back (含右键选区同步判别)`；`layering actions reorder the working copy (Ignition toTop 语义)`；`blank right-click: selectAll selects all top-level ids; Escape closes`；`blank right-click fitCanvas applies a viewport fit`
- `scada-editor-drag-ux.spec.ts`（4）：`palette search filters, empties, clears and group collapse toggles`；`palette drop lands snapped and auto-selects the new symbol`；`arrow-key nudge over a multi-selection produces ONE undo entry (判别性)`；`drag move ends snapped to grid or an alignment candidate`
- `scada-editor-interaction-correctness.spec.ts`（7）：`#40 leafer canvas does not overlap sibling palette/inspector panels`；`#1 connection pointer-down drag does not pan the viewport (no gesture conflict)`；`demo initial scene has junction + device; programmatic connect writes custom.connections (W1)`；`connection write enters undo stack; undo/redo round-trip restores connections (W7)`；`toolbox dialogs reachable (connections/history/layers) + clipboard copy/paste round-trip`；`statusBar summarizes mode/viewport/selection; controlled Edit/Preview switch works (W4 + U4)`；`Save dispatches onSave; export button surfaces JSON into collapsible output (W2 + W3)`
- `scada-editor-panel-collapse.spec.ts`（2）：`palette header collapse button collapses the left panel, rail click restores it`；`inspector header collapse button collapses the right panel, rail click restores it`
- `scada-editor-perf.spec.ts`（3）：`② 编辑操作 per-call 响应延迟 <100ms（n=100/1000）`；`① 拖拽响应 fps ≥30fps @ 选区 ≤1k（primary 包络）`；`④ 编辑器内存 ≤320MB（1k 图元场景，CDP JS heap）`（失败签名 = F1 console 门；门清除后 perf 断言本体是否达标未证，若仍红归 F）
- `scada-editor-plan522.spec.ts`（5）：`structured binding editor: point-ref row writes bindings into the working copy and save output`；`template dialog: save selection as template → list → instantiate inserts new ids`；`station dialog: create station/screens; switching round-trips serialization documents`；`previewMock auto-injects in preview; edit restores scene and gates injection (R5 #5)`；`component:previewInject schema action injects static values in preview`
- `scada-ux-visual.spec.ts`（1）：`editor DOM feedback transitions are appearance-only at 120ms`
- `stripe-replica-interactions.spec.ts`（1）：`08 I5 drawer refund writes the session; the row pill follows the refresh`（stripe 页 schema 的 `component:refresh` 目标动作语料）
- `stripe-replica-visual.spec.ts`（2）：`02 detail drawer — summary/timeline/metadata sections from record endpoint`；`05 overlay walkthrough — chips → date range → search → export → widget → drawer, list zero regression`
- `w4a-multimedia-family.spec.ts`（9）：`audio renders the native <audio> element with src, controls, and title`；`audio empty state renders the placeholder when no src is provided`；`audio falls back when the src fails to load`；`video renders the native <video> element with muted (video-only) attribute`；`video empty state renders the placeholder when no src is provided`；`carousel renders slides, indicators, and switches the active item`；`carousel next/prev/setValue handles dispatch and move the active slide`；`qrcode renders a canvas for a value and shows the empty state when absent`；`qrcode canvas output depends on the value (different values differ)`
<!-- /F1-LIST -->

### F2 `unknown-property` — 64 项 → **B**

代表错误（`component-lab` dialog 语料，40 条/页）：

```
[console.error] [flux] schema error unknown-property playground://component-lab/edit-dialog-submits-edited-field-value
/body/0/onClick/args/body/actions/0/level Unknown property "level" for renderer type "button".
[console.error] [flux] schema error unknown-property playground://component-lab/edit-dialog-real-schema-submits-edited-value
/onClick/args/body/api Unknown property "api" for renderer type "form".
```

- **根因**：同 F1 机制，语料为 closed-model 严格属性校验（R2.12 计划文本中的 C2 族 ×56），AMIS 风格 prop（`level`/`api`/`validations`/`body`/`onSubmit`/`minSelect` 等）不在各 renderer 的 closed model 内；典型 `table/kanban/echarts /body Unknown property "body"` = demo schema 用了 renderer 不接受的容器键。
- **先在性**：同 F1（验证器 2026-05-21 起；lab schema 均早于 10-18）。
- **承接指针**：P1-MA4.5-002 + plan 734 Deferred ①（语料清洗：AMIS prop 清理或 closed-model 扩容，owner gap 已登记）。
- **隔离复跑**：64/64 stable red。

受影响测试（按 spec 分组，全名）：

<!-- F2-LIST -->

- `component-lab/_probe-crud-row.spec.ts`（1）：`CRUD dropdown edit submits edited value (probe)`
- `component-lab/c1-1-host-surfaces.spec.ts`（3）：`tabs-host: dialog inside tab panel submits the typed value and closes (bug 73 pattern)`；`tabs-host: drawer inside tab panel opens and closes without residual DOM`；`dialog: Tab cycling keeps focus trapped inside the dialog (a11y-focus-trap)`
- `component-lab/c1-2-host-surfaces.spec.ts`（1）：`loop-host: each row dialog submits ITS OWN row payload (row-scope, bug 73 pattern)`
- `component-lab/c1a-visual-amis-parity.spec.ts`（3）：`dialog size matrix maps to --overlay-size-* ladder widths (xs/sm/base/md/lg/xl/full/default)`；`dialog top anchoring 60px with +30px stacking step for nested dialogs`；`dialog overlay is 0.7 opacity, title 14px, footer buttons min-width 72px`
- `component-lab/c2-3-host-surfaces.spec.ts`（4）：`choice-host: family composite submit publishes native values (bug 73 pattern + host-bgs-submit)`；`combobox-host: falsy option values (0 / "") write back natively and echo the label`；`remote-search-host: success loads remote options, opaque failure shows localized error (P2-3)`；`controlled-echo-host: external scope updates echo into select and switch`
- `component-lab/c3-2-host-surfaces.spec.ts`（1）：`composite-host: readOnly object-field + array-field are immutable (P1-3 proof)`
- `component-lab/c4-1-host-surfaces.spec.ts`（3）：`table-host: inline quick edit writes edited value through quickSaveItemAction (bug 73 pattern)`；`table-host: lazy children failure renders retry affordance and retry loads children (P1-3)`；`table-host: selection change dispatches keys and select-all toggles (host-table-sel)`
- `component-lab/c5-2-host-surfaces.spec.ts`（1）：`dropdown-button-host: CRUD row menu submits current row value (host-dd-row, bug 73 pattern)`（同簇含 1 条 `slot-used-outside-region`，见 F4）
- `component-lab/c9-host-surfaces.spec.ts`（1）：`scheduling-host: kanban in a dialog dispatches onCardClick and onCardMove with ctx-resolved args (host-kanban-drag, bug 73 pattern)`
- `component-lab/complex-form.spec.ts`（2）：`read: preloaded object rows render their child controls and values`；`write: add a contact row and keep the entered values visible in the new item`
- `component-lab/data-renderers.spec.ts`（2）：`read: table column headers render`；`read: empty state message shows when data is empty`
- `component-lab/dialog-dropdown-row-edit.spec.ts`（1）：`CRUD dropdown row edit submits edited value (real browser)`
- `component-lab/dialog-edit-submit.spec.ts`（1）：`dialog edit (tabs) submits edited value via ${field} template (real browser)`
- `component-lab/dialog-real-schema.spec.ts`（1）：`real nop-entropy edit schema submits edited value (real browser)`
- `component-lab/echarts-lab.spec.ts`（2）：`echarts: bar scenario renders a real canvas of non-zero size`；`echarts: dataset swap keeps the chart mounted without errors`
- `component-lab/layout-content.spec.ts`（5）：`write: open informational dialog and close it`；`edit: dialog confirm closes the dialog`；`write: switch to Team tab updates the active tab and reveals the team panel only`；`write: Settings tab is disabled and cannot be activated`；`read: loop scenarios render repeated index and item bindings for every row`
- `component-lab/navigation.spec.ts`（1）：`direct navigation to each tier of routes: read, write, edit all resolve`
- `component-lab/overlay-ladder-anatomy.spec.ts`（2）：`dialog default tier + footer anatomy + drawer sm tier (light)`；`dialog default tier + footer anatomy + drawer sm tier (dark)`
- `component-lab/simple-form.spec.ts`（3）：`write: open select, choose option, and verify the selected option value updates`；`write: custom optionTemplate renders rich content and binds the option value on select`；`write: check TypeScript checkbox updates its state while the summary text remains a static prefix`
- `component-lab/smoke.spec.ts`（8）：`smoke: dialog — renders and has at least one scenario`；`smoke: tabs — renders and has at least one scenario`；`smoke: loop — renders and has at least one scenario`；`smoke: select — renders and has at least one scenario`；`smoke: checkbox-group — renders and has at least one scenario`；`smoke: array-field — renders and has at least one scenario`；`smoke: table — renders and has at least one scenario`；`smoke: kanban — renders and has at least one scenario`
- `component-lab/surface-form-input.spec.ts`（1）：`dialog surface form input keeps typed value under StrictMode`
- `component-lab/surface-rhythm-pagination.spec.ts`（2）：`pagination bars keep the --space-block-gap top rhythm (light)`；`pagination bars keep the --space-block-gap top rhythm (dark)`
- `exploratory/domain-page-zero-error.spec.ts`（1）：`zero-error load: kanban-perf-scale`（`kanban://perf-scale /headerClassName Unknown property "headerClassName" for renderer type "kanban"`）
- `exploratory/keyboard-focus-and-teardown.spec.ts`（4）：`dialog: Enter opens dialog, Escape closes, focus returns to trigger`；`tabs: keyboard navigation moves focus and Enter activates next tab without errors`；`select: keyboard selection updates scope-debug and no runtime failures`；`cross-page teardown: open dialog then navigate across heavy routes with no lingering failures`
- `exploratory/lab-batch-zero-error.spec.ts`（8）：`lab zero-error: dialog`；`lab zero-error: tabs`；`lab zero-error: loop`；`lab zero-error: select`；`lab zero-error: checkbox-group`；`lab zero-error: array-field`；`lab zero-error: table`；`lab zero-error: kanban`
- `page-designer-s3-s4.spec.ts`（1）：`S3-3 formula editor + S3-1 data binding write expression templates through updateProps`（`nop-page-designer://edit /body/0/value Unknown property "value"`）（**结案注记 2026-11-22**：旧 spec 已随 E3 Wave 10 删除；oracle 终跑该用例仍红（同 F2 签名，在册 pre-existing），后继 `tests/e2e/flux/page-designer-s3-s4.flux-spec.ts` 以 kernel 白盒 expectNoPageErrors 同语义门控绿——console 门根因归 F2 family owner，随迁移披露留档）
- `renderer-lab-interaction-state.spec.ts`（1）：`dialog: size full spans the full viewport width`（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 8 删除；oracle 终跑该用例仍红，后继 `tests/e2e/flux/renderer-lab-interaction-state.flux-spec.ts` 同语义覆盖绿——本 family 根因待该 family owner 收口）
<!-- /F2-LIST -->

### F3 `invalid-reaction-deps` — 3 项 → **B**

代表错误：

```
[console.error] [flux] schema error invalid-reaction-deps playground://component-lab/single-owner-pick
/body/0/body/0/pickerSchema/loadAction/dependsOn kind: "reaction" fields require a non-empty dependsOn
array of root-level scope paths.
```

- **根因**：R2.12 C3 族（×50 语料）：`kind:"reaction"` 字段 `dependsOn` 为空/缺失，strict 诊断 error 触门。涉及 lab picker 语料（`single-owner-pick` / `multiple-reviewers-pick` / `crud-mode-picker-per-row-isolation-bug-73-pattern`）与 `host-crud-query-form-loadaction-chain`。
- **承接指针**：P1-MA4.5-002 + plan 734 Deferred ①。
- **隔离复跑**：3/3 stable red。
- 受影响：`component-lab/c3-1-host-surfaces.spec.ts > picker-host: CRUD-mode selection stays isolated per row (bug 73 pattern, P1-1 proof)`；`component-lab/smoke.spec.ts > smoke: picker — renders and has at least one scenario`；`exploratory/lab-batch-zero-error.spec.ts > lab zero-error: picker`。

### F4 `slot-used-outside-region` — 1 项 → **B**

```
[console.error] [flux] schema error slot-used-outside-region
$.body[0].columns[2].buttons[0].fragment.url $slot can only be used inside a parameterized region.
```

- 受影响：`component-lab/c6-3-host-surfaces.spec.ts > status-host: dialog scope eval + levelMap projection (host-status-dialog)`（同簇另含 1 条同码 $.body[0]...text/value）。根因同上族（demo schema `$slot` 用法越界）；承接 P1-MA4.5-002 / plan 734 ①。隔离复跑 stable red。

### F5 `invalid-action-shape` — 1 项 → **B**

```
[console.error] [flux] schema error invalid-action-shape calendar://perf-scale /onEventClick/action
Action objects require a non-empty action field.
```

- 受影响：`exploratory/domain-page-zero-error.spec.ts > zero-error load: calendar-perf-scale`（onEventClick/onEventChange action 缺 `action` 字段，perf-scale demo schema 语料）。承接同上。隔离复跑 stable red。

### F6 CRUD query 搜索按钮 locator 歧义 — 6 项 → **D**

代表错误（`crud-demo.spec.ts` / `antdpro` / `complex-pages` / `url-filter-sync` 同型）：

```
Error: locator.click: Error: strict mode violation: getByRole('button', { name: '搜索' }) resolved to 2 elements:
    1) <button tabindex="0" ... data-slot="button" ...>搜索</button>
    2) <button type="button" data-slot="crud-query-search" ...>搜索</button>
```

- **根因**：R3.6（plan 743）为 CRUD query **有意**新增合成搜索/重置按钮（AMIS 对齐，finding closed）；commit `80aae4239`（2026-10-26）已迁移 4 个测试文件改用 `data-slot=crud-query-search/reset` 选择器，但本 6 项所在 spec 未迁移，按按钮名匹配即歧义。产品行为正确，测试选择器过期。
- **承接指针**：plan 743 / commit `80aae4239` 的选择器迁移模式（照搬 `data-slot` 定位）。
- **隔离复跑**：6/6 stable red（确定性歧义，非 flake）。
- 受影响：`antdpro-replica-interactions.spec.ts > 09 I3 keyword search from page 2 resets pagination to page 1`；`antdpro-replica-visual.spec.ts > 10 list — keyword no-match shows empty state; bulk delete disabled without selection`；`complex-pages-interaction-state.spec.ts > advanced-query: role and ID-range filters return real results`；`complex-pages-interaction-state.spec.ts > approval-tasks: status filter re-queries the visible row set`；`crud-demo.spec.ts > filters rows by keyword and resets back to the full list`；`url-filter-sync.spec.ts > filtering writes back to the URL with replace semantics`。（**结案注记 2026-11-20**：crud-demo 条目旧红签名在 E3 Wave 7 oracle 终跑已不再复现（6/6 绿，先行治理后转绿），旧 spec 随 Wave 7 删除，后继 `tests/e2e/flux/crud-demo.flux-spec.ts` 全绿；**结案注记 2026-11-21**：complex-pages-interaction-state 两用例旧 spec 随 E3 Wave 9 删除，oracle 终跑 94/94 绿，后继 `tests/e2e/flux/complex-pages-interaction-state.flux-spec.ts` 全绿——其内 form-wizard 用例曾两引擎同签名红（engagement gate 失明，docs/bugs/100 修复后转绿））

### F7 45s 超时族 — 6 项 → **E/未定**

错误仅 `Test timeout of 45000ms exceeded.`（无进一步签名）。

- **事实**：全量与隔离复跑（--retries=0）均超时，稳定复现；但无法在本预算内区分"测试流程过长/等待条件不满足"与"产品流卡死"。缺证据：单 worker 本地复跑 + trace。
- 受影响：`ai-bubble-content.spec.ts > user message edit: toggle → textarea → submit regenerates the reply`；`ai-bubble-content.spec.ts > user message edit cancel via Escape restores the bubble`；`ai-conversations.spec.ts > streaming markdown does not flicker garbled CJK halves under chunk pressure`；`linear-replica-interactions.spec.ts > 16 detail copy fires the no-op copyLink endpoint with the page id`；`linear-replica-interactions.spec.ts > 18 detail archive posts archiveIssue, navigates back with toast, row leaves the list`（linear 18 于 2026-09-26 commit `8bf2b4f79` 重写过一次语义，仍红）；`notion-replica-interactions.spec.ts > 07 I3 condition-builder filter narrows the view; empty rule locks the empty copy`。（**结案注记 2026-11-20**：ai-bubble-content 两用例已随 E3 Wave 7 删除（oracle 终跑仍 45s 超时红，pre-existing）；后继 `tests/e2e/flux/ai-bubble-content.flux-spec.ts` 以 stability 门控 + 逐字符 press 真实 CDP 桥同语义覆盖绿——旧 Playwright 45s 预算下的点击击穿不再可复现）

### F8 perf 阈值 — 1 项 → **F**

- `scada-perf.spec.ts > 10 万图元拖动/平移 fps 双口径（渲染吞吐 ≥40fps + 帧钟跟随 ≥0.9，A4 重校准）`：`expect(received).toBeGreaterThanOrEqual` 帧率 gate 未达标。非代码缺陷判定归 QA.7 §C"scada perf rAF 口径"；阈值裁决委派 **arm2 MA7.1 / plan 628**。隔离复跑 stable red（本机帧率口径）。（**结案注记 2026-11-22**：旧 spec 已随 E3 Wave 10 删除；oracle 终跑该用例 flaky 重试后通过，后继 `tests/e2e/flux/scada-perf.flux-spec.ts` 以 3 采样最大值口径同语义覆盖绿；fps 阈值缺口本体仍归 plan 628 承接，不随迁移关闭）
- 注：`scada-editor-perf.spec.ts` 3 项的失败签名是 F1 console 门（计入 F1），其 perf 断言本体在门清除后需复测。

### F9 其余稳定红（无既存 finding 指针）— 20 项 → **E/未定**

预算内未能定根因（各有明确失败签名但缺单点归因证据）；全部隔离复跑 stable red，故**不**是 flake/环境污染。逐项签名摘要（全文 `_tmp/ph9-e2e/cluster2.txt`）：

- `ai-conversations.spec.ts > external ai:send button dispatches through the registered namespace` — `[data-slot="ai-bubble"][data-role="user"]` 10s 未出现（外部 send 未驱动出用户气泡）。
- `antdpro-replica-interactions.spec.ts > 01 select-all shows count + 取消选择; bulk delete removes rows db-observably` — 期望子串 `SO2026080110` 不在列表（数据依赖断言未命中）。
- `antdpro-replica-interactions.spec.ts > 14 I12 form-grouped owner-form submit posts payload then lands on result; reset empties` — toast 文案 `入库登记已提交，即将跳转` 未出现（该测试 2026-09-26 `8bf2b4f79` 已重写过一次）。
- `antdpro-replica-visual.spec.ts > 01 list — ...` — `getByTestId('antdpro-list-export')` 不存在；`> 03 form-grouped — ...` — `入库基信` 子串不命中（页面结构与测试期望漂移，缺产品变更指针）。
- `cal-replica-visual.spec.ts > 01 booking — ...` — `[data-slot="calendar-grid-cell"][data-today="true"]` 计数 0（today 标记缺失，疑似产品缺陷，需单点归因）。
- `component-lab/c2-4-host-surfaces.spec.ts > range-host: calendar selection writes the range back ...` — range 显示 `2024-06-10` vs 期望 `2024-06-18`（日期快捷选段行为漂移）。
- `component-lab/c7-host-surfaces.spec.ts > mobile-host: swipe-cell row action dispatches onAction ...` — swipe 状态 `closed` vs 期望 `open-left`。
- `component-lab/simple-form.spec.ts > write: confirm-password example ...` — 提交后残留 1 个 `field-error`（期望 0）。
- `cron-editor.spec.ts > text mode ...`；`> v2 wizard journey ...` — `cron-editor-text-echo`/wizard echo 空文本（echo 断言未命中）。
- `data-viz-interaction-state.spec.ts > dashboard: Save persists the layout` — 序列化布局不含 panels（R3.7/plan 744 曾修 dashboard Save 序列化 `{panels}` 包装，仍红 → 需对照 plan 744 修复面裁决 D/B）。（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 6 删除；后继 `tests/e2e/flux/data-viz-interaction-state.flux-spec.ts` 同语义升级为逐 panel-ID 精确等值断言且绿——旧红签名不再可复现，本项随迁移收口）
- `editor-demos-ux-r10.spec.ts > sc2-palette-thumb ...` — palette thumb 37 vs 期望 44（计数漂移，未找到对应产品变更指针）。
- `kanban-demo.spec.ts > programmatic card move via evaluate verifies undo` — 空错误消息（results.json 中 message 为空串）；`> drag card reorder between columns` — 列计数 3 vs 期望 2。（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 6 删除；undo 项为 `test.fail(true)` 反转棘轮（P1-MA4.3-009/R3.4/5.2-002 登记 async 看板键盘层缺口），kanban `boardLive` effects 重绑修复（commit 78c11471a）解除缺口本体，后继 `tests/e2e/flux/kanban-demo.flux-spec.ts` 全部 7 用例含 Ctrl+Z undo 正向断言绿；drag 项同 spec 键盘拖拽契约正向覆盖绿）
- `linear-replica-interactions.spec.ts > 15 inbox bulk read flips all unread ...` — `已归档全部通知` 未出现。
- `linear-replica-visual.spec.ts > 03 inbox — ...` — `归档所选` 子串不命中；`> 05 projects — ...` — `fillWidth/trackWidth` 为 NaN（元素不可测，非 perf）。
- `renderer-lab-interaction-state.spec.ts > input-password: strength meter tracks weak→strong programmatically` — strength meter 15s 未出现。（**结案注记 2026-11-20**：旧 spec 已随 E3 Wave 8 删除；oracle 终跑仍红（15s 未出现签名同），后继 `tests/e2e/flux/renderer-lab-interaction-state.flux-spec.ts` 同语义覆盖绿——旧 Playwright 定位通道下不可达的签名不再复现）
- `scheduling-visual-tokens.spec.ts > drag-over target column paints a primary ring that flips with mode` — `[data-drop-target="true"]` 计数 0。（**结案注记 2026-11-22**：旧 spec 已随 E3 Wave 10 删除；oracle 终跑该用例仍红（同签名，在册 pre-existing），后继 `tests/e2e/flux/scheduling-visual-tokens.flux-spec.ts` 同语义断言绿且增断 gantt bars 实渲染（vacuous-pass 闭合）——drop-target ring 缺口本体归 plan 481 watch-only fixation 承接，不随迁移关闭）

### F9 增补（2026-11-06，plan 859 focused e2e 对照发现，未计入上方 20 项）

- `ai-bubble-content.spec.ts > corner shape sets data-shape`；`ai-bubble-content.spec.ts > avatar slot and timestamp footer render` —— `openCoverage` 等待 `heading /AI Coverage/` 25s 未出现。HEAD（命名 stash 对照）与 plan 859 改动两轮 `--retries=0` 均复现；两者为该 spec 的前两个用例，同文件后续用例在页面预热后可通过——疑似 component-lab 冷启动编译时延，根因未定（缺单 worker 冷/热对照 trace）。**E/未定**，与本表其余 F9 同口径。（**结案注记 2026-11-20**：两用例在 E3 Wave 7 oracle 终跑已通过（预热后语料不再触发），旧 spec 随 Wave 7 删除，后继 `tests/e2e/flux/ai-bubble-content.flux-spec.ts` 覆盖绿）

## 5. C 类（flake）登记

| 项                                                                                                                 | 首轮失败签名（retries=1 下 results[0]，全量运行）                                                                         | 承接                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ai-attachments.spec.ts > picking an image renders a preview item then remove clears it`                           | `[data-slot="ai-chat-root"]` 15s 未出现（首入口冷启动窗口）                                                               | QA.7 §C ai-attachments 家族（在册）                                                                                                                                                                                                  |
| `ai-attachments.spec.ts > exceeding maxFiles rejects the surplus file (validation Failure Path)`                   | 同上签名                                                                                                                  | 同上                                                                                                                                                                                                                                 |
| `complex-pages-interaction-state.spec.ts > standard-crud: add-dialog picker popup renders rows and commits a pick` | `locator('[data-slot="picker-dialog-content"][data-open"]')` 5s 未出现（"open picker popup must carry its crud content"） | **新 flaky，QA.7 §C 四族之外，独立新 C 条目**（PH-10 输入）（**结案注记 2026-11-21**：旧 spec 随 E3 Wave 9 删除；flux 后继 `tests/e2e/flux/complex-pages-interaction-state.flux-spec.ts` 逐 spec 复验与 dir 全绿中均未复现该 flaky） |
| `flow-designer-ux-visual.spec.ts > selected node gets a 2px ring box-shadow`                                       | `toContain("2px")` 得 `rgba(28,110,242,0.706)...`；**隔离复跑绿** → 跨 spec 资源/时序干扰                                 | PH-10（免重跑证据：`iso-b7.log`）                                                                                                                                                                                                    |

## 6. Cross-Cutting 裁决：A 类是否存在

**A 类 = 0。** 依据：

1. 主导语料（213/248，B 类）的全部根因面早于 10-18 运行（验证器诊断消息串 2026-05-21 `5b870f9e0`；涉事 demo schema 2026-08-28/10-05），且与 arm2 P1-MA4.5-002 在 10-18 语料上登记的 238/263 同根同源——非新引入。
2. 10-18 → 10-26 之间的产品侧新变更中，唯一产生新红的 R3.6 合成搜索按钮是**有意的产品行为**（审计 finding closed、AMIS 对齐），对应 6 项失败属测试未迁移（D），不构成产品回归。
3. 隔离复跑 247/248 stable red 排除了"并行合入 758–761 引入回归"的假设（758–761 均为检查门/工具链/ai 内部生命周期提交，不触碰 renderer/schema 行为）。

**roadmap"硬红极少"叙事的裁决**：叙事**成立但须加限定**——仓库的 248 项 e2e 存量红不是产品回归，而是（84.9%）一个**已登记、有明确技术方案、但自 plan 734 起即 owner-gap 的 strict 诊断语料清洗工程**（F1–F5：demo schema target-binding metadata / AMIS prop 清理 / reaction dependsOn）+ 少量过期测试定位器（D）与零散单点未定项（E/未定 26 项 ≈ 10%）。"极少"指的是**无 A 类回归**；存量红的规模（248）与"硬红极少"并存的事实必须在 §Cross-Cutting ⚠ 行以本节表述落文。

## 7. 遗留与不确定项

- F7 超时族（6 项）与 F9 未定族（20 项）合计 26 项（10.4%）缺单点根因证据；所需下一步（单 worker 复跑、`--trace`、对照 R3.7/`8bf2b4f79` 修复面）已在各条目注记。
- `kanban-demo.spec.ts > programmatic card move via evaluate verifies undo` 在 results.json 中错误消息为空串，需本地复跑取签名。（**结案注记 2026-11-20**：见上——spec 已删除，缺口经 boardLive 修复收口，签名追补不再适用）
- plan 734 Deferred ① 的 owner gap（语料清洗无既存 owner）仍开放——本台账的 213 项 B 类即其量化边界，可直接作为该新行的 scope 输入。

## 5. Skip 面清单（plan 767 Phase 3 / deep-audit D7）

> 口径：静态 skip call site 逐项登记（内容锚定：spec 文件 + 套件/用例名）；runtime 46 = 2026-10-26 运行 skipped 计数对照。诊断类 spec 的 skip 由 `docs/testing/e2e-standards.md` sanctioned；本节保证 skip 面可对账、不无声腐化（新增 skip 必须落本节）。

| spec 文件                                                                                                                                                                                                                                                                                       | skip 形态                       | 套件/用例（内容锚定）                                                                                                                                                                                                       | 归属                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| tests/e2e/exploratory/interaction-tests.spec.ts（已删除，plan 863；路径留档不作 anchor）                                                                                                                                                                                                        | describe.skip ×6                | Exploratory: form interactions / dialog-drawer lifecycle / tabs switching / dynamic renderer switching / reaction watched field / complex form fields                                                                       | 探索性诊断簇（sanctioned；未转正的手工探索脚本）——**已随 plan 863 删除**（T5 裁决：`.catch(() => {})` 吞断言、无消费方；本行留档） |
| tests/e2e/exploratory/subagent-a-independent-review.spec.ts（已随 E4 删除，2026-11-26；路径留档不作 anchor）                                                                                                                                                                                    | describe.skip ×7                | Subagent-A: Debugger API deep inspection / Cross-page navigation stress / Flow Designer interaction stress / Concurrency stress / Form field edge cases / Report Designer basic interaction / Word Editor basic interaction | 探索性诊断簇（sanctioned；子代理审查期一次性产物，留档可复跑）                                                                     |
| tests/e2e/exploratory/debug-canvas.spec.ts（已随 E4 删除，2026-11-26；路径留档不作 anchor）                                                                                                                                                                                                     | test.skip ×1                    | debug canvas element                                                                                                                                                                                                        | 探索性诊断（sanctioned）                                                                                                           |
| tests/e2e/code-editor.spec.ts（已删除，E3 Wave 13；路径留档、去锚）                                                                                                                                                                                                                             | test.skip ×1                    | captures code editor page screenshot                                                                                                                                                                                        | 截图诊断（sanctioned；按需手动开启）                                                                                               |
| `tests/e2e/flux/readme-flux-basic-screenshot.flux-spec.ts`（**结案注记 2026-11-23**：旧 Playwright spec 已随 E3 Wave 12 删除，路径留档不作 anchor；后继 tests/e2e/flux/readme-flux-basic-screenshot.flux-spec.ts 将三捕获用例的可见性门禁转 runnable——fs 资产写面留 E4/手工，处置留档 spec 头） | describe.skip ×1（历史口径）    | README screenshots                                                                                                                                                                                                          | 截图诊断（sanctioned；README 配图更新时手动开启）                                                                                  |
| `tests/e2e/flux/flow-designer-edge-creation.flux-spec.ts`（E3 批次 3 迁移 flux 引擎）                                                                                                                                                                                                           | test.skip ×1                    | diagnostic synthetic connect event updates the live edge count                                                                                                                                                              | 诊断（synthetic 事件路径与真实指针交互不等价，留作诊断入口）                                                                       |
| `tests/e2e/flux/flow-designer-ui.flux-spec.ts`（**结案注记 2026-11-23**：旧 Playwright spec 已随 E3 Wave 12 删除，路径留档不作 anchor；skip 捕获标本按 code-editor.flux-spec 先例不移植——理由留档于 tests/e2e/flux/flow-designer-ui.flux-spec.ts 头，其余 3 runnable 用例 flux 侧全绿）         | test.skip ×1（历史口径）        | captures node and hover toolbar html                                                                                                                                                                                        | DOM 捕获诊断（sanctioned）                                                                                                         |
| debugger-meta-diagnostic.spec.ts（**结案注记 2026-11-20**：旧 Playwright spec 已随 E3 Wave 8 删除，路径留档不作 anchor；后继 tests/e2e/flux/debugger-meta-diagnostic.flux-spec.ts 改为 runnable，skip 处置与理由留档于 spec 头）                                                                | test.skip ×1（历史口径）        | diagnose admin code meta explanation on live flux-basic page                                                                                                                                                                | debugger 诊断（sanctioned；需 live 页面环境）                                                                                      |
| tests/e2e/component-lab/crud-table-body-diag.spec.ts（已随 E4 删除——component-lab 整目录，2026-11-26；路径留档不作 anchor）                                                                                                                                                                     | describe.skip ×1                | crud table body diagnostic                                                                                                                                                                                                  | 组件实验台诊断（sanctioned）                                                                                                       |
| `tests/e2e/flux/large-dataset-windowing.flux-spec.ts`                                                                                                                                                                                                                                           | test.skip ×2                    | virtualized list mounts a bounded window and scrolls with content / transfer windowing keeps pane options interactive above the threshold                                                                                   | **待裁决**（非诊断命名，skip 理由未在文内自证——归 PH-10/后续治理核销或转正）                                                       |
| `tests/e2e/flux/form-enter-ime-keyboard.flux-spec.ts`（E3 批次 5 迁移 flux 引擎；旧 Playwright spec 的 test.fixme 随迁移文档化——未执行用例不入新套件，见 spec header）                                                                                                                          | （原 test.fixme ×1 记录性保留） | trusted IME Enter (keyCode 229 via CDP) does not submit the form（driver key 通道无 windowsVirtualKeyCode 覆盖，迁移时无对应能力）                                                                                          | **待裁决**（fixme = 已知缺陷记录，与 `fm3-contract-probes` 单测层 IME it.skip 同根族——归 IME 契约 owner 面）                       |
| `tests/e2e/flux/mobile-components.flux-spec.ts`（E3 Wave 14 迁移 flux 引擎；旧 Playwright spec 已删）                                                                                                                                                                                           | test.skip ×1（条件门控）        | conditional skip（运行时环境条件）                                                                                                                                                                                          | 条件门控（sanctioned；条件即文档）                                                                                                 |

静态合计：12 文件 / 24 call site（15 describe.skip + 8 test.skip + 1 test.fixme）；runtime 对照 46（2026-10-26 运行）。单元测试层游离 skip 另见：`packages/flux-renderers-form/src/__tests__/fm3-contract-probes.test.tsx`（IME characterization it.skip，文内自述 filed-defect record，与上行 fixme 同族）、`packages/flux-react/src/__tests__/values-path-integration.test.tsx`（test.fixme，自述 remove-when-fix）。

## 2026-11-11 基线（plan 836 Phase 4 权威基线，逐名对账）

> 本节体量超限已拆分至 `docs/testing/e2e-baseline-ledger-2026-11-11.md`（运行元数据、逐名对账结论、新转入 3 项、836 处置摘要与转出清单）。快照滞后指引见文件头。

## 2026-11-23 增补（E3 Wave 12 执行期发现：双引擎同签名新红）

- **notion-replica-interactions 07 I3 condition-builder filter narrows the view**（新红，非 Wave 12 批次 15 spec 名单内——M1a 并行入库的 Wave 13 前置资产触达）：flux 侧 `tests/e2e/flux/notion-replica-interactions.flux-spec.ts` case 07 稳定红（`condition rule should read 状态=已完成 before apply, got: 满足以下并且或者select_equals▼已完成▼添加条件|添加分组`——字段下拉未落「状态」，op 显示位渲染内部 token `select_equals`）；同日 oracle 复跑旧 Playwright `tests/e2e/notion-replica-interactions.spec.ts:440` 同用例同签名红（`getByRole('combobox', { name: '条件字段' })` click actionability 45s 超时，重试后仍红；同 spec 其余 13 用例绿）。**双引擎同签名 = live 页面漂移**（condition-builder 条件字段下拉的 accessible name/开合链路），非迁移缺陷、非引擎差异。归属：Wave 13 plan（notion-replica-interactions 迁移批次）承接根因与修复；本行仅登记，不作批次 12 收口缺口（批次 12 名单 15 spec 全绿）。
- 附带：M1a 入库的 4 个 `*-replica-interactions.flux-spec.ts`（airtable/antdpro/linear/notion）默认 30s 预算不可达（solo 实测 57s+）——runner cli 批次 12 长预算注册 4 项（180s/300s），前 3 个注册后单飞绿；notion 项红因见上行。

## 2026-11-24 增补（E3 Wave 13 Phase 1：case 07 根因定位 + 修复落码；双引擎复跑受阻）

- **根因定位（2026-11-24 executor 实测，非显然缺陷，落 `docs/bugs/100-condition-builder-select-value-raw-token-fix.md`）**：live DOM 探针证实——① op 触发器 `select-value` span 渲染内部 token `select_equals`，根因 = `packages/flux-renderers-form-advanced/src/condition-builder/operator-select.tsx`（及 `value-input.tsx` 同型潜伏面）的 Base UI `Select` root 未传 `items` 映射，`SelectValue` 按 `@base-ui/react` SelectRoot 契约退化渲染原始 value；② **「状态」字段下拉缺失半边为断言面伪症状**：字段下拉 4 选项全量可见、选择提交正常（`FieldSelect` 为 Combobox input，选中值在 input.value，不进 builder textContent——原 flux 断言 `textContent.includes('状态')` 结构性不可满足）。修复 = 两处补 `items={value→label}` 映射；flux twin case 07 断言精修为 input.value + op/value 触发器用户可见文案（含拒内部 token 正则，强度升级）；判别单测 `operator-select.test.tsx`（items 映射回归）。
- **结案状态：待双引擎复跑同绿**（2026-11-24 时点修复已落码、复跑未执行）。阻塞 = 工作树并行 stash-pop 冲突（40 源文件含 flux-i18n locales / word-editor-page / dashboard-renderer 等），全仓测试编译与 playground 页面编译双双失败——flux runner 与旧 Playwright oracle 均不可达页面（详见 Wave 13 plan Execution Blocker Record）。冲突解决后按 plan 恢复路径先跑双引擎判别复跑，再回本节补结案注记（同签名转绿/任何残留红归因）。
- **结案（2026-11-24，Wave 13 收口）**：双引擎复跑同绿已达成——flux 侧 notion case 07 单飞绿（断言升级面：field input.value=状态 + op/value 触发器用户可见文案「等于」+ 拒内部 token 正则），旧 Playwright notion-replica-interactions oracle 复跑全 spec 绿（含 case 07；该旧 spec 已随批次 13 删除，路径留档去锚）；在册双引擎同签名新红就此收口。旧 spec 随批次 13 迁移删除（存量 24→11），flux 后继 `tests/e2e/flux/notion-replica-interactions.flux-spec.ts` 14/14 覆盖（详见设计文档 §5.5 续表批次 13）。

## 2026-11-24 增补（E3 Wave 14：批次收口 oracle 真实结果 + 承接删除）

- **print-designer.spec.ts（Wave 12 裁决承接删除）**：旧 spec oracle 复跑 13 用例 = 5 passed + 8 failed——8 红与 Wave 12 收口审计登记的并行 visual-quality 工作流（plan 479）staged 变更 live 漂移同源（工作树 merge 态、非本批文件集）；flux 后继 `tests/e2e/flux/print-designer.flux-spec.ts` 已 mmr M1a 入库全绿，无覆盖缺口。旧 spec 随批次 14 删除（存量 11→2），8 红不再单独建账（跟随 plan 479 工作流的基线重测收口）。
- **a11y-axe-baseline doc-hitl-inbox color-contrast 15 vs 10 / itam-asset-inventory 10 vs 9**：2026-11-12「新登记 3 项」在册基线漂移——本批 oracle 复跑同签名复现（doc-hitl-inbox 红、旧引擎同 delta）；flux twin 以 REGISTERED_DRIFT_PINS 钉住当前确定面（15/10、增长仍红），其余 (route×rule) 门全强度。axe iot-telemetry-device 本轮 1 次 flaky（重试绿，瞬态 mount 竞速，非基线漂移）。
- 批次 14 迁移 8 spec（9 flux spec 含 smoke 全绿）+ 9 旧 spec 删除，存量 **11→2**（E4 留置 flux-bundle-built-dist、xlang-debug）；明细见设计文档 §5.5 续表批次 14。

## 2026-11-26 增补（E4 收尾：留置 2 spec harness 承接 + Playwright 全量退出）

- **存量 2→0**：flux-bundle-built-dist 与 xlang-debug 两个 Node 侧留置验证面以 vitest harness 承接（`scripts/__tests__/e2e-legacy-*.harness.test.ts`，2+5 用例 1:1 对齐旧 spec；旧 spec oracle 复跑 7/7 全绿后同批删除——tests/e2e 根目录零 Playwright spec 残留，E3 批量迁移义务全清）。明细见设计文档 §5.5 E4 收尾批次。
- **Playwright 依赖/config/残留资产全量删除**；lockfile 实测 playwright 运行时包消失；DOM 断言门禁 `check:e2e-dom-assertion-gate` 入 check 链（基线 visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736 只减不增——E5 T4 清零走向的棘轮）。
- **flushed watch-only/长预算登记**：批次 1–14 的 runner cli specTimeouts 注册与 @watch-only 台账随旧引擎退出**语义失效面为零**——flux spec 的长预算注册在 `packages/flux-test-server/src/cli.ts` specTimeouts（引擎无关，保留有效）；`check:e2e-flake-ledger` 实测 0 tests scanned / 12 ledger 历史行一致绿（旧 .spec.ts 全部出池后 watch-only 机器面自然归零，历史行留档）。
- 在册未结：capture-visual-matrix.mjs playwright 深导入失效（Deferred plan 479）；runner 自持 dev server 生命周期 infra finding（Wave 14 登记，E4 未承接）。

## 2026-11-28 增补（E5 T4 Phase 2 Waves 10–13：flux-dir 红项 solo 归因记录）

- **Wave 10 轮（248/249）**：calendar-interaction-state 红同签名在册瞬态族（11-23×2/11-25×2/11-26/M2-R1 续计），solo 绿 7.2s。
- **Wave 11 轮（247/249）**：calendar-interaction-state（同上，solo 绿）+ renderer-lab-c-interaction-state 1.8s CDP 瞬态（Wave 7 已交付 spec，solo 绿）。
- **Wave 12 轮（246/249）**：calendar-interaction-state（在册瞬态，solo 绿 6.3s）+ gantt-scale-today dir 慢行超时（76.9s，solo 绿 169.2s——外部高负载慢行形态）+ graph-demo（solo 绿 5.9s）；后两者为 Wave 10 注释档 spec、非改写面。
- **Wave 13 轮（239/249，外部高负载段）**：complex-pages-ux-r12 82.2s / composite-editor-handles 2.5s / control-adjacency-baseline 34.4s / linear-replica-interactions 33.1s / linear-replica-visual 12.5s / m1-responsive 23.5s / notion-replica-interactions 41.8s / replication-mes-andon-material 67.2s / replication-mes-shopfloor-board 18.9s / replication-mes-work-reporting 49.6s——十红 solo 复跑全绿 ×10；单轮 clean 249/249 四轮均未达成（外部负载窗口），如实记录。
- 门禁五类目四轮零变化（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）；TODO 361 保持。Phase 3 终态裁定 B 后五类目转为永久白名单基线（handbook §4）。

## 2026-12-18 增补（M1-WI6：两张经 coordinator 批准的 visual baseline）

- **`tests/e2e/__snapshots__/visual/style-system-baseline/mobile-pda.png` — stale baseline correction**：old sha256 `37f431f9083ac30460e5ae481746ab0b6e1970afcd9a5a8f91afc088b16db366` → new `0e8afb9f7b1f748f094e083a7ed7b13be9f34e950c3375e394e5789817623c8c`。分类：WI1 PNG 冻结后旧基线/stale dev server 假绿 artifact；HEAD 源码含 `f2bf3aacd` 的 WMS `.repl-wms-scroll` 布局（旧 metrics 无该类 height 413 / 当前 510·718）。clean HEAD fresh server 复现同 diff（diffRatio=0.012040，run `2026-12-18T00-05-00-756Z-style-system-baseline`）；WI6 compare run `2026-12-18T00-23-04-285Z-style-system-baseline` exit 0。未改 WMS/replica 源码或阈值；由 WI16 ledger 承接。
- **`tests/e2e/__snapshots__/visual/airtable-replica-visual/case05-record-modal.png` — 已批准提升**：old sha256 `a147641bcb56777bc0ed298842d60e83efd66843331912992db7c98a415ab1b7` → new `96893c179f0ccbbdca068d783d74400d3097491764a855b7317738c6eaeb6744`；approval source：roadmap M1-WI6 deliverable + `docs/plans/style-system-refactor/m1-wi6-portal-theme-scope-plan.md`（coordinator 2026-12-18）。WI6 让 dialog portal 继承 `.at-root` font-family/tokens（此前继承 body/global font），diffRatio=0.024791（run `2026-12-18T00-06-37-764Z-airtable-replica-visual`）；无 CSS class/token/阈值变化；WI6 compare run `2026-12-18T00-23-57-244Z-airtable-replica-visual` exit 0。
- 其余 32 个 `style-system-baseline` tag 与其它视觉 PNG byte-identical（`--visual write` 的 `--spec` 在重建 dist 后因 HEAD CLI `specs`/`spec` 字段回归落到全目录，误写的 5 张 style tag 已逐张 `git checkout` revert；最终 `git status` 仅上述 2 张 PNG）。

## 2026-12-18 增补（M1-WI7：控件默认皮肤迁移后的受控视觉重基线）

- **分类：已批准提升**（approval source: roadmap M1-WI7 deliverable + WI3 层所有权契约）。WI7 把共享控件默认 skin 从 TSX class 表迁入 `@layer components` carrier 后，调用方声明的 utility 不再被组件默认 utility 压制：component-lab 过滤输入框恢复 `h-7 pl-7 text-xs`（32→28px / 14→12px / left 12→28px）、导航组头恢复声明色、word-editor 工具栏第二行 4px 变矮且右栏滚动条消失。逐 tag 证据与旧/新 sha256 见 `docs/audits/style-system-refactor/wi7-control-skin-migration.md` §6。
- **范围**：`style-system-baseline` 29/33 tag + `airtable-replica-visual` 3/3 tag 更新；其余 4 style tag 逐字节未变；阈值未改。重基线后 compare 全绿（style `2026-12-18T06-37-32-386Z-style-system-baseline`、airtable `2026-12-18T06-38-15-043Z-airtable-replica-visual`）。
- WI16 仍负责全项目最终视觉验收与重基线；本条目只登记 WI7 触达面。

## 2026-12-18 增补（M1-WI8：选择/内容/menu chrome 迁移后的受控视觉重基线）

- **分类：已批准提升**（approval source: WI3 层契约 utilities > components；coordinator 2026-12-18 批准，与 WI7 同类）。根因两类：① Badge 消费者 utility（如 `text-[10px]`）现在生效，迁移前被 `cn()` 与组件自身 `text-xs` 合并去重、line-height 走继承，迁移后 carrier `text-xs` 生效（font-size 本已 10px，line-height 15px→13.33px）；② Card 消费者 `p-4` 现在完整生效（carrier `py-4`/`has-data-footer:pb-0` 不再压制）→ deepseek 页 padding-bottom 0→16px 并级联 −16px 高度（该 tag 5.55% 的主因）。
- **控制证据**：把全部 WI8 迁移改动 stash 回 pre-WI8 源码后，同一 visual scan exit 0、0 个 tag 差异；恢复迁移后 26 个 tag（23 style + 3 airtable）差异。执行者此前“24 style + 3 airtable”为计数笔误，实测集合为 23 + 3 = 26，未写任何无差异 tag。
- **范围**：`style-system-baseline` 23/33 tag + `airtable-replica-visual` 3/3 tag；其余 10 style tag 逐字节未变；阈值（maxDiffRatio 0.0001 / visual threshold 0.1）未改，页面 CSS 与组件源码未为迎合基线而改。
- **特别说明**：`replica-deepseek` diffRatio=0.055502（Card padding 级联为主）；3 个 airtable tag 的 diff 区域均为页头 Badge。
- **逐 tag 旧/新 sha256、diffRatio 与根因表**：`docs/audits/style-system-refactor/wi8-selection-content-chrome.md` §8。
- **重基线后 compare 连续两次 exit 0**：style `2026-12-18T10-34-45-065Z-style-system-baseline` / `2026-12-18T10-35-32-914Z-style-system-baseline`；airtable `2026-12-18T10-36-44-786Z-airtable-replica-visual` / `2026-12-18T10-36-58-335Z-airtable-replica-visual`。
- WI16 仍负责全项目最终视觉验收与重基线；本条目只登记 WI8 触达面。

## 2026-12-19 增补（M1-WI11：renderer/UI CSS 分层后的受控视觉重基线）

- **分类**：5 项“已批准提升”（层契约使调用方 utility 生效；approval source: roadmap M1-WI11 + WI3 层契约）+ 1 项“等价（AA 容差）”（case05：4,330 像素、最大通道差 6、无结构 bbox、两次 repeat 一致；协调者显式批准刷新）。阈值未改。
- **证据**：style run `2026-12-18T18-41-41-340Z-style-system-baseline` exit 0；airtable run `2026-12-18T18-46-08-875Z-airtable-replica-visual` exit 0。逐 tag 根因与说明见 `docs/audits/style-system-refactor/wi11-renderer-css-layering.md` §7。
- WI16 仍负责全项目最终视觉验收与重基线。

| suite                   | tag                      | before sha256(16)  | after sha256(16)   |
| ----------------------- | ------------------------ | ------------------ | ------------------ |
| style-system-baseline   | replica-antdpro.png      | `b089398f65d55f57` | `6319b2b4659cc85b` |
| style-system-baseline   | replica-linear.png       | `d44a4ec8122f598e` | `3d6646dac88543b9` |
| style-system-baseline   | replica-notion.png       | `f710f71b0bd4b47b` | `a0a10ca26611bcc5` |
| airtable-replica-visual | case01-grid-initial.png  | `a09592bd44b62902` | `b26d7da39435e202` |
| airtable-replica-visual | case02-group-density.png | `a09592bd44b62902` | `b26d7da39435e202` |
| airtable-replica-visual | case05-record-modal.png  | `c9244eddcfcfd9e7` | `376f11676e46b4cf` |

## 2026-12-19 增补（M1-WI12：领域 renderer CSS 分层后的受控视觉重基线）

- **分类**：2 项“已批准提升”（层契约使调用方 utility / 共享控件默认 skin 首次胜过领域 renderer 默认；approval source: roadmap M1-WI12 deliverable + WI3 层契约）。阈值（maxDiffRatio 0.0001 / visual threshold 0.1）未改；无 AA 等价刷新。
- **逐 tag 旧/新 sha256 与 diffRatio**：

| suite                 | tag                   | before sha256(64)                                                  | after sha256(64)                                                   | diffRatio | 分类       |
| --------------------- | --------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | --------- | ---------- |
| style-system-baseline | ai-bubble.png         | `49f83b5fe87064c82a4a2631d5389193d9e872ec0f48c1f45ae916a42aa7b810` | `5417f0e68c6bb261317cfb43c1db1f9f37576a3a09992e07be88049dc19f8d29` | 0.014841  | 已批准提升 |
| style-system-baseline | scheduling-kanban.png | `36dc040de41ad959f61433617b955b02f5005a8c1a2c77b994ad53e4adc8de36` | `da91d92bc19a73e9b86e0952257af51fa19cb483a11e02d0724aff9377da67c1` | 0.015483  | 已批准提升 |

- **根因证据**（page-level computed dump before/after，见 `docs/audits/style-system-refactor/wi12-domain-renderer-css.md` §4）：ai-bubble = AI 动作按钮 28px/圆角 8px/0 边框被共享 UI Button 默认 skin（`@layer components`）与调用方 utility 覆盖为 24px/10px/1px transparent，气泡内容整体上移 4px；scheduling-kanban = 调用方 `rounded-xl`/`text-xs` 首次胜过 kanban renderer 默认（圆角 8→12px、卡片正文 14→12px、行高 20→16px）。
- **未变**：其余 31 个 style tag 与 3 个 airtable tag 逐字节未变。
- **重基线后 compare exit 0**：style `2026-12-18T21-10-34-973Z-style-system-baseline`、`2026-12-18T21-11-28-115Z-style-system-baseline`（连续两次）；airtable `2026-12-18T21-12-19-659Z-airtable-replica-visual`。

## 2026-12-19 增补（M1-WI13：设计器/编辑器 CSS 分层后的受控视觉重基线，**WI16 复核**）

- **分类**：3 项“已批准提升”（WI3 层契约使共享 UI 组件默认 skin 与调用方 utility 首次胜过设计器/编辑器包内默认；approval source: roadmap M1-WI13 + WI3 层契约；协调者 2026-12-19 带条件批准）。阈值（maxDiffRatio 0.0001 / visual threshold 0.1）未改；无 AA 等价刷新；`airtable-replica-visual` 3/3 tag 逐字节未变。
- **前置守卫（批准条件 1，真实路由 A/B 8 文件 migrated↔original）**：无新增水平滚动条（页面 `scrollWidth` 未超视口；toolbar/grid `scrollWidth` 不变）、sticky 表头未丢失（column/row header `position: sticky` 且滚动后仍贴边 offset 1px）、无新增 hidden-overflow 裁剪容器（0→0）、控件可达（行头首/中/末按钮 `scrollIntoView` 后命中自身；工具栏末按钮命中自身）。唯一差异是行高增加导致首屏可见行数减少（表格仍可纵向滚动）。
- **逐 tag 旧/新 sha256 与 diffRatio**：

| suite                 | tag                 | before sha256(64)                                                  | after sha256(64)                                                   | diffRatio | 分类       |
| --------------------- | ------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | --------- | ---------- |
| style-system-baseline | designer-flow.png   | `1f6fbe05510d6ba3665e3fb698060e20d890c7509797dfae4fb7f977c36b440a` | `edc7e4b39517fbe35461ebc73687da7022d17bc58402ed4c0f5fb79b5bb837df` | 0.018038  | 已批准提升 |
| style-system-baseline | designer-report.png | `f2bf3280eda0e93e976f0d09beb9072ab86a1d5990322802bedd78398fc89d10` | `0d0dd1601ef6501747198aba3ee48ce2d846ea6bd70f60a350f4dace7946f044` | 0.073127  | 已批准提升 |
| style-system-baseline | spreadsheet.png     | `2ef8d8585f71e5e0cf5729e86329b0b2fcb1b2693f490f0e6d2437a5b5ff9943` | `de3ed2d0fe51397fab3c235f2f9fa1f0944ae0ca36e099bc2d4ddba4610069ae` | 0.100040  | 已批准提升 |

- **根因证据**（page-level computed A/B 于同一路由内切换 8 文件，见 `docs/audits/style-system-refactor/wi13-designer-editor-css.md` §4）：三例同为层契约结果——共享 UI 组件 carrier（`@layer components`：`.nop-button`、`.nop-button-size-icon-sm` 等）与调用方 utility 首次胜过设计器/编辑器包内 `@layer base` 默认；designer-flow 主要是 `.fd-edge-label .nop-text` 排版令牌被 `text-sm` 等调用方 utility 覆盖（边标签尺寸随之变化，另有 `--fd-*` 多行值的 prettier 空白等价差异），designer-report/spreadsheet 是表头/行头按钮回到 28px 标准控件高度并传播为行高。
- **重基线方式**：仅对 `style-system-baseline` spec 执行受控 `--visual write`，仅保留 3 张变化 PNG（同次 write 产生的 `scheduling-gantt.png` 字节抖动已 `git checkout` 还原，像素差在阈值内）。
- **重基线后 compare exit 0（连续两次）**：style `2026-12-19T00-52-44-775Z-style-system-baseline`、`2026-12-19T00-53-40-796Z-style-system-baseline`；airtable `2026-12-19T00-54-29-341Z-airtable-replica-visual`、`2026-12-19T00-54-56-048Z-airtable-replica-visual`。
- WI16 仍负责全项目最终视觉验收与重基线；本 3 项显式标记待 WI16 复核签核。

## 2026-12-19 增补（M1-WI16：全项目视觉验收与受控重基线）

- **矩阵**：机械闭合 A∪B∪C∪D∪E = **63** spec（A2/B24/C22/D5/E14；宇宙 258，补集 195），在干净 sibling worktree `../wi16-base-wt`（HEAD `d1e51fe78`）+ fresh dev server `http://127.0.0.1:4337` 上逐 spec 运行；证据（runId、命令、逐 tag diffRatio、red 登记）见 `docs/audits/style-system-refactor/wi16-visual-acceptance.md`。
- **分类计数（63）**：无变化 **47** / 已批准提升 **0** / 回退修复 **0** / 既有红 **16** / 并发外因 **0**。
- **像素**：36 tag 全部阈值内（最大 `scheduling-gantt` 0.00009336；`case05-record-modal` = 0）→ **无重基线**、无 PNG/sha256 改动、阈值未改。绑定 compare 连续两次 exit 0：`2026-12-19T10-56-32-362Z-airtable-replica-visual`、`2026-12-19T10-57-25-861Z-airtable-replica-visual`。
- **既有红（16，全部第二次运行同签名；无并发外因）**：antdpro/cal/linear/stripe-replica-interactions（计划已列）+ calendar-interaction-state、complex-pages-interaction-state、control-adjacency-baseline、flow-designer-ux-visual、notion-replica-interactions、renderer-lab-interaction-state、scada-ux-visual、stripe-replica-visual、sundial-replica-visual、table-density、visual-helpers-smoke、a11y-axe-baseline（本次新登记）。
- **no-snapshot 面**：dark mode、overlay family（case05 外）、mobile（`mobile-pda` 外）、flux-test-server viewer/console 仍无像素基线 → WI17 baseline program。
- **WI17 后继**：16 条既有红的 owner 分派、补集 195 spec 健康度、no-snapshot 面基线、WI15 遗留词汇（7 条零 subject 规则 / `prefers-color-scheme` / overlay keep-registered）。
- **验证**：typecheck / build / lint / test / check exit 0；style ratchet `1562/23/34/1862/2565/0/0` 未变；DOM gate baseline 未增。

完整矩阵状态（63）：

| spec                                      | exit | class  |
| ----------------------------------------- | ---: | ------ |
| `a11y-axe-baseline`                       |    1 | 既有红 |
| `ai-bubble-visual`                        |    0 | 无变化 |
| `ai-chat-ux-visual`                       |    0 | 无变化 |
| `airtable-replica-interactions`           |    0 | 无变化 |
| `airtable-replica-visual`                 |    0 | 无变化 |
| `antdpro-replica-interactions`            |    1 | 既有红 |
| `antdpro-replica-visual`                  |    0 | 无变化 |
| `cal-replica-interactions`                |    1 | 既有红 |
| `cal-replica-visual`                      |    0 | 无变化 |
| `calendar-grid-shape`                     |    0 | 无变化 |
| `calendar-interaction-state`              |    1 | 既有红 |
| `complex-pages-interaction-state`         |    1 | 既有红 |
| `complex-pages-replica-interaction-state` |    0 | 无变化 |
| `component-lab-crud-interactions`         |    0 | 无变化 |
| `control-adjacency-baseline`              |    1 | 既有红 |
| `control-column-centering`                |    0 | 无变化 |
| `cron-editor-visual`                      |    0 | 无变化 |
| `data-viz-interaction-state`              |    0 | 无变化 |
| `deepseek-harness-visual`                 |    0 | 无变化 |
| `designer-family-visual-fixes`            |    0 | 无变化 |
| `designer-interaction-state`              |    0 | 无变化 |
| `designer-toast-hygiene`                  |    0 | 无变化 |
| `flow-designer-css-diag`                  |    0 | 无变化 |
| `flow-designer-dark`                      |    0 | 无变化 |
| `flow-designer-dingtalk-visual`           |    0 | 无变化 |
| `flow-designer-ux-visual`                 |    1 | 既有红 |
| `form-ai-mobile-interaction-state`        |    0 | 无变化 |
| `graph-level-tint`                        |    0 | 无变化 |
| `interaction-state-flow-designer`         |    0 | 无变化 |
| `interaction-state-flow-designer-v5`      |    0 | 无变化 |
| `interaction-state-probe-template`        |    0 | 无变化 |
| `linear-replica-interactions`             |    1 | 既有红 |
| `linear-replica-visual`                   |    0 | 无变化 |
| `m1-responsive`                           |    0 | 无变化 |
| `map-dark-redraw`                         |    0 | 无变化 |
| `node-title-subtitle-gap`                 |    0 | 无变化 |
| `notion-replica-interactions`             |    1 | 既有红 |
| `notion-replica-visual`                   |    0 | 无变化 |
| `page-designer-ux-visual`                 |    0 | 无变化 |
| `renderer-lab-b-interaction-state`        |    0 | 无变化 |
| `renderer-lab-c-interaction-state`        |    0 | 无变化 |
| `renderer-lab-interaction-state`          |    1 | 既有红 |
| `report-designer-ux-visual`               |    0 | 无变化 |
| `scada-editor-interaction-correctness`    |    0 | 无变化 |
| `scada-ux-visual`                         |    1 | 既有红 |
| `scheduling-visual-tokens`                |    0 | 无变化 |
| `spreadsheet-visual-tokens`               |    0 | 无变化 |
| `stripe-replica-interactions`             |    1 | 既有红 |
| `stripe-replica-visual`                   |    1 | 既有红 |
| `style-system-baseline`                   |    0 | 无变化 |
| `sundial-overlay-dark`                    |    0 | 无变化 |
| `sundial-replica-visual`                  |    1 | 既有红 |
| `table-density`                           |    1 | 既有红 |
| `table-interaction-maturity`              |    0 | 无变化 |
| `table-popover`                           |    0 | 无变化 |
| `tailwind-css-scan`                       |    0 | 无变化 |
| `taskflow-io-interaction-state`           |    0 | 无变化 |
| `text-icon-visual-fields`                 |    0 | 无变化 |
| `theme-switcher`                          |    0 | 无变化 |
| `three-canvas-visual`                     |    0 | 无变化 |
| `visual-assert-helpers`                   |    0 | 无变化 |
| `visual-helpers-smoke`                    |    1 | 既有红 |
| `word-editor-visual`                      |    0 | 无变化 |

既有红登记（16）：

| spec                              | 失败签名                                                                    | register       | owner / successor |
| --------------------------------- | --------------------------------------------------------------------------- | -------------- | ----------------- |
| `a11y-axe-baseline`               | standard-crud `aria-required-attr: 7 (baseline 6)`                          | 既有红（在册） | 见 WI16 审计 §6.2 |
| `antdpro-replica-interactions`    | retry timeout: body text 任务已提交，即将跳转                               | 既有红（在册） | 见 WI16 审计 §6.2 |
| `cal-replica-interactions`        | body text 预约提交成功 not visible within 10000ms                           | 既有红（在册） | 见 WI16 审计 §6.2 |
| `calendar-interaction-state`      | `toBeVisible` failed (caseDragMove)                                         | 既有红（在册） | 见 WI16 审计 §6.2 |
| `complex-pages-interaction-state` | `toBeHidden` failed                                                         | 既有红（在册） | 见 WI16 审计 §6.2 |
| `control-adjacency-baseline`      | new control-adjacency issues on #/component-handles (stepper overlap/touch) | 既有红（在册） | 见 WI16 审计 §6.2 |
| `flow-designer-ux-visual`         | uncaught TypeError: Cannot read properties of null (reading 'document') ×2  | 既有红（在册） | 见 WI16 审计 §6.2 |
| `linear-replica-interactions`     | `toBeHidden` failed                                                         | 既有红（在册） | 见 WI16 审计 §6.2 |
| `notion-replica-interactions`     | locator timeout `notion-record-input-title` (case-crumb 3)                  | 既有红（在册） | 见 WI16 审计 §6.2 |
| `renderer-lab-interaction-state`  | unexpected browser errors (38) — F1/F2 schema corpus                        | 既有红（在册） | 见 WI16 审计 §6.2 |
| `scada-ux-visual`                 | palette transition props missing background-color: opacity                  | 既有红（在册） | 见 WI16 审计 §6.2 |
| `stripe-replica-interactions`     | retry timeout `aria-sort=ascending on stripe-sort-amount`                   | 既有红（在册） | 见 WI16 审计 §6.2 |
| `stripe-replica-visual`           | unexpected browser errors (1) — `unvalidated-component-target`              | 既有红（在册） | 见 WI16 审计 §6.2 |
| `sundial-replica-visual`          | `toBeVisible` failed                                                        | 既有红（在册） | 见 WI16 审计 §6.2 |
| `table-density`                   | unexpected browser errors (2) — `unknown-property` table body               | 既有红（在册） | 见 WI16 审计 §6.2 |
| `visual-helpers-smoke`            | unexpected browser errors (2) — `unknown-property` button level             | 既有红（在册） | 见 WI16 审计 §6.2 |

## 2026-12-20 增补 — M2-WI26 终局走查（style-system-refactor terminal acceptance）

全页面视觉对比走查（本 worktree dev server `127.0.0.1:4362`，`--visual compare` / interaction specs，runIds 见 `_tmp/flux-runs/2026-12-20T08-*`；截图/关键帧为过程性走查材料，非判据；`_tmp/wi26/` 证据随计划收口删除，可按 `docs/audits/style-system-refactor/wi26-terminal-acceptance.md` §6 说明重录）：

- **零重基线声明**：全部 `--visual compare` 运行 exit 0、零 tag 变化、零 `--visual write`。`style-system-baseline` 33 routes exit 0；replica visual 面 notion/landing-bisheng/airtable/linear/deepseek/cal/antdpro exit 0；sundial-replica-visual 与 stripe-replica-visual 为既有红同签名复现（见下）；landing-bisheng-replica 首轮 "six edges should render, got 0" 经隔离复跑 exit 0 归因 vite 冷启动瞬态（WI25 scada-demo 先例），非新增红。
- **既有红同签名对账（2026-12-19 16-red + 2026-12-20 增补家族，全部同签名复现，零新增签名）**：a11y-axe-baseline（standard-crud `aria-required-attr: 7 (baseline 6)`）、calendar-interaction-state（`toBeVisible` failed）、complex-pages-interaction-state（`toBeHidden` failed）、control-adjacency-baseline（new issues on #/component-handles）、flow-designer-ux-visual（uncaught TypeError null 'document' ×2）、notion-replica-interactions（locator timeout `notion-record-input-title` case-crumb 3）、renderer-lab-interaction-state（unexpected browser errors (38)）、scada-ux-visual（palette transition props missing background-color）、stripe-replica-interactions（retry timeout aria-sort=ascending on stripe-sort-amount）、stripe-replica-visual（unexpected browser errors (1) unvalidated-component-target component:refresh）、sundial-replica-visual（`toBeVisible` failed）、table-density（unexpected browser errors (2)）、visual-helpers-smoke（unexpected browser errors (2)）、antdpro-replica-interactions（retry timeout 任务已提交，即将跳转）、cal-replica-interactions（body text 预约提交成功 not visible within 10000ms）、linear-replica-interactions（`toBeHidden` failed）；replication-5 家族（mall-sku-picker `toBeVisible`、wms-pda-receiving body text 收货提交成功、mes-andon-material `toHaveAttribute(data-height)`、doc-ocr-workbench `toHaveCount` 4→3；ai-ticket-console 本轮 pass，与登记 "一次 flaky pass" 先例一致）；linear-issues-fetch-failure（unexpected browser errors — Request failed status=1，环境红漂移候选维持报 coordinator）。
- **pih 无 spec**：按 WI23 §4/§5 adjudicated substitution 处理——HEAD 未变（`eed49638b`，pih-replica.css 最后交付 commit 769c12b8a = M2-WI23），WI23 computed probe 九态 × wide/narrow 0 差异记录复用，无需重录。
- **交互态关键帧抽查**：sundial-replica-visual / replication-wms-pda-receiving / linear-replica-interactions / notion-replica-interactions / complex-pages-interaction-state 五 spec `--video` 录制 CDP 关键帧（每 run 3 帧 JPEG + video.json，落 `_tmp/flux-runs/<runId>/`，gitignored）；关键帧仅作人工/多模态走查材料，不作 pass/fail。
- 绿面（本批全部 exit 0）：style-system-baseline、notion/airtable/linear/deepseek/cal/antdpro visual、landing-bisheng-replica、airtable-replica-interactions、linear-replica-keyboard、complex-pages-replica-interaction-state、replication-mall-distribution、replication-ai-knowledge-chat、replication-ai-ticket-console（flake 先例 pass）。

## 2026-12-25 增补（state-management-kernel M2-WI8 残余对账登记，owner=WI10 收口）

WI8 验收 r1 全量测量（198 passed / 61 failed 批次复用浏览器口径，2026-12-25，见 `docs/logs/2026/12-25.md` WI8 条目）的逐红对账落账；三族登记如下（**登记 ≠ 验收**——批次数字为测量记录，验收口径仍为逐 spec fresh-browser）：

1. **component-lab schema console-gate 假阳性族**（新增登记，ledger 此前未在册）：`unknown-property "body" for renderer type kanban/table` —— component-lab 演示页 schema 的日志被零 console.error 门捕获，与 flux 产品行为无关。同族成员：`table-column-drag`、`ai-hitl`、`kanban-keyboard-reorder` 等。**先在性证据（A/B 实证）**：pre-kernel HEAD 复跑 ai-hitl / kanban-keyboard-reorder 同签名红（WI8 r1 Phase 3 ③，2026-12-25），table-column-drag 同族同根因（schema 日志形态一致）。分类：**测试基建/schema 语料既有假阳性**，非 kernel 引入；owner：component-lab schema 语料清洗（同 PH-9 F2 `unknown-property` 语料族后继）。
2. **airtable-replica-visual case05-record-modal 既有视觉漂移**（更新登记）：`--visual compare` 单独跑 diffRatio **0.005059 > 0.0001** 阈值红；**A/B 实证 pre-kernel HEAD 完全同 diffRatio → 既有视觉漂移，非 kernel 引入**（WI8 r1 Phase 3 ④，2026-12-25）。注意：case05 基线曾于 2026-12-18/19 经批准提升与 AA 等价刷新（见上方 M1-WI6/WI11/WI16 节），本漂移为该重基线之后的又一次 pre-kernel 漂移——按 AGENTS 视觉基线流程处置（不就地重录；重基线归 WI16 后继全项目视觉验收）。
3. **批次 61 红逐例对账表（WI8 r1 全量 198/61，批次复用浏览器口径）**——61 红按四族互斥归属：
   - **ledger 在册既有红族**（本页 2026-12-19 WI16 16-red 对账清单 + 2026-12-20 M2-WI26 对账同签名）：a11y-axe-baseline、calendar-interaction-state、complex-pages-interaction-state、control-adjacency-baseline、flow-designer-ux-visual、notion/antdpro/cal/linear/stripe-replica-interactions、stripe/sundial-replica-visual、scada-ux-visual、table-density、visual-helpers-smoke、renderer-lab-interaction-state、replication-5 家族等；
   - **批次调用模式族**（pixel/visual spec 未带 `--visual compare` 的批次复用浏览器调用红，单独跑绿）：style-system-baseline、deepseek-harness-visual 等；
   - **console-gate 假阳性族**（见第 1 条）：ai-hitl、kanban-keyboard-reorder、table-column-drag 等；
   - **视觉漂移族**（见第 2 条）：airtable-replica-visual case05。
   - 样本外批次红的逐例对账以本四族框架为准；WI8 r2 scoped 复跑（31 spec fresh-browser，26/31）残余 6 红全部落入在册族/第 1/2 条登记族，**零 kernel 引入新红**（`performance-table-locality` 已随 CF-1 修复转绿，见 2026-12-25 CF-1 rework 条目）。

WI2 收口实测（HEAD `e76d547ed`，2026-12-26）：flux-react dist 重建后，自持 dev server `127.0.0.1:4350`（`pnpm --filter @nop-chaos-flux-playground dev --host 127.0.0.1 --port 4350 --strictPort`，HTTP 200）；批次复现运行 `node packages/flux-test-server/dist/cli.js run --spec <259 specs>`（逐 spec 传参、reuseBrowser daemon——与 WI8 r1 同调用模式；CLI 空 `--spec` 数组阻断 `--dir`/目录发现的 quirk 再次实证并按同款绕过）= **198 passed / 61 failed，与 WI8 r1 计数完全一致**；红集两次独立运行（含一次并行 vitest 负载轮 62 红，负载轮多出 `org-select-department` 一例并发敏感红、不记入在册集）稳定同集。逐例证据 = 61/61 全量单 spec fresh-browser 复跑（`node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec <spec>`，run history 落 `_tmp/flux-runs/`，汇总 `_tmp/wi2-solo/`，gitignored）：**61/61 solo 全红（确定性红，零批次调用模式假红）**。

**框架修正（对 2026-12-25 增补第 3 条的诚实修订，不改写历史登记）**：本轮实测「批次调用模式族（批次红 solo 绿）」成员为 **0**——WI8 r1 口径中该族的具名成员 style-system-baseline / deepseek-harness-visual 今日 solo 红（style/deepseek/landing 三 spec 为同根 **React key-prop console 门新签名**，见逐例表「样本外新漂移候选」；zz-style-warmup 为按设计 throw 的诊断收集器，等价归入本族）。四族框架按本轮实测落为：在册既有红族 18 / console-gate 假阳性族 17（机制注记：component-lab schema 语料 + replication showcase 错误路径语料 + benign ResizeObserver/harness 契约诊断——族定义按机制扩展，不回写 12-25 登记原文）/ 批次调用模式族 1（诊断 thrower 等价）/ 视觉漂移族 0（case05 经第 4 条裁决登记，不在批次 61 内）/ **样本外新漂移候选 25（未在册、非四族签名，零强行归属）**。后 25 例 = 当前 HEAD 的未对账确定性红，**超出本 WI 四族框架的对账能力，逐例实测签名落表、owner 对账报 coordinator**（reopen = coordinator 逐例裁决归属；其中三例 React key-prop 签名同根，可并案对账）。

### 批次 61 红逐例对账表（WI8 r1 计数口径 · 2026-12-26 HEAD 实测复现）

| spec                                                   | 族（互斥归属）                      | solo 实测签名（2026-12-26）                                                                                                                                           | 证据                                                                                 |
| ------------------------------------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `a11y-axe-baseline.flux-spec.ts`                       | 在册既有红族                        | new axe violations #/complex-pages/standard-crud（aria-required-attr 族）                                                                                             | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `ai-capability-m2.flux-spec.ts`                        | 样本外新漂移候选（未在册）          | element never appeared cov-chat-m2-tools exit-code summary                                                                                                            | 12-26 solo 实测                                                                      |
| `ai-coverage-widgets.flux-spec.ts`                     | 样本外新漂移候选（未在册）          | retry timeout success border                                                                                                                                          | 12-26 solo 实测                                                                      |
| `ai-hitl.flux-spec.ts`                                 | console-gate 假阳性族               | unknown-property body keyboardreorder（component-lab 语料）                                                                                                           | WI8 r1 具名成员 + 本轮 solo 实测                                                     |
| `cal-replica-interactions.flux-spec.ts`                | 在册既有红族                        | body text 预约提交成功 not visible within 10000ms                                                                                                                     | 12-20 对账同签名                                                                     |
| `calendar-interaction-state.flux-spec.ts`              | 在册既有红族                        | toBeVisible failed within 5000ms                                                                                                                                      | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `calendar-perf.flux-spec.ts`                           | console-gate 假阳性族               | invalid-action-shape calendar://perf-scale onEventClick/onEventChange                                                                                                 | ledger F5 在册行 + 本轮 solo 实测                                                    |
| `complex-pages-ux-r12.flux-spec.ts`                    | 样本外新漂移候选（未在册）          | table header bg rgb(8,9,10) not dark panel color（E5 Wave 13 口径为负载红 solo 绿——今日确定性 solo 红 = 记录面失效）                                                  | 12-26 solo 实测 + 11-28 E5 Wave 13 对照                                              |
| `control-adjacency-baseline.flux-spec.ts`              | 在册既有红族                        | new control-adjacency issues on #/component-handles                                                                                                                   | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `crud-demo.flux-spec.ts`                               | 样本外新漂移候选（未在册）          | add dialog should close after save (timeout 5000ms)                                                                                                                   | 12-26 solo 实测                                                                      |
| `debugger-m1-stability-snapshots.flux-spec.ts`         | 样本外新漂移候选（未在册）          | no forest snapshot epochs after 5000ms (last=[])                                                                                                                      | 12-26 solo 实测                                                                      |
| `debugger-m5-record-replay.flux-spec.ts`               | 样本外新漂移候选（未在册）          | CaptureError session-invalid                                                                                                                                          | 12-26 solo 实测                                                                      |
| `deepseek-harness-visual.flux-spec.ts`                 | 样本外新漂移候选（未在册）          | unexpected browser errors (1) — 同 React key-prop warning 签名（style-system-baseline 同根）                                                                          | 12-26 solo 实测；12-20 该 spec exit 0（对账记录），漂移引入时点未定                  |
| `fixtures-hard-gate.flux-spec.ts`                      | console-gate 假阳性族               | WebSocket ws://127.0.0.1:65535 failed——harness 契约诊断 spec 故意触发的连接失败面                                                                                     | spec 头自述（harness 契约）+ 本轮 solo 实测                                          |
| `flow-designer-selection.flux-spec.ts`                 | 在册既有红族                        | uncaught TypeError null (reading document) ×4——与 flow-designer-ux-visual 在册签名同根同签名（spec 本体未单列注册，按同签名族归属）                                   | 12-19 §6.2 签名 + 本轮 solo 实测                                                     |
| `flow-designer-ux-visual.flux-spec.ts`                 | 在册既有红族                        | uncaught TypeError null (reading document)                                                                                                                            | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `fm3-contract-probes.flux-spec.ts`                     | console-gate 假阳性族               | unexpected browser errors (42) — unknown-property level（component-lab edit-dialog 语料 = ledger F2 同族）                                                            | ledger F2 语料族 + 本轮 solo 实测                                                    |
| `form-atoms-input-color.flux-spec.ts`                  | 样本外新漂移候选（未在册）          | toContainText expected Current accent #dc2626 last #2563eb                                                                                                            | 12-26 solo 实测                                                                      |
| `gantt-demo.flux-spec.ts`                              | 样本外新漂移候选（未在册）          | toHaveCount expected 4 last actual 6（flake ledger 在册行口径为 not-reproduced——今日确定性 solo 红 = 记录面失效）                                                     | 12-26 solo 实测 + flake ledger 2026-10-27 矩阵行对照                                 |
| `gantt-scale-today.flux-spec.ts`                       | 样本外新漂移候选（未在册）          | scale-today timeline must scroll right first scrollLeft=0（E5 Wave 12 口径为慢行超时 solo 169s 绿——签名漂移如实记录）                                                 | 12-26 solo 实测 + 11-28 E5 Wave 12 对照                                              |
| `graph-demo.flux-spec.ts`                              | console-gate 假阳性族               | uncaught ResizeObserver loop ×3（benign ResizeObserver 噪声被错误门捕获）                                                                                             | 本轮 solo 实测（门假阳性机制）                                                       |
| `input-signature.flux-spec.ts`                         | 样本外新漂移候选（未在册）          | Value probe PNG dataURL committed never satisfied                                                                                                                     | 12-26 solo 实测                                                                      |
| `kanban-card-template.flux-spec.ts`                    | console-gate 假阳性族               | unknown-property body keyboardreorder（同 ai-hitl/kanban-keyboard-reorder 语料页）                                                                                    | 本轮 solo 实测；同族根因                                                             |
| `kanban-keyboard-reorder.flux-spec.ts`                 | console-gate 假阳性族               | unknown-property body keyboardreorder                                                                                                                                 | WI8 r1 具名成员 + 12-25 pre-kernel A/B 实证 + 本轮 solo 实测                         |
| `kanban-perf.flux-spec.ts`                             | console-gate 假阳性族               | unknown-property headerClassName for kanban（perf-scale 语料）                                                                                                        | ledger F2 在册行（kanban-perf-scale）+ 本轮 solo 实测                                |
| `landing-bisheng-replica.flux-spec.ts`                 | 样本外新漂移候选（未在册）          | unexpected browser errors (1) — 同 React key-prop warning 签名；12-20 登记其红为 vite 冷启动瞬态（solo 绿），今日确定性 solo 红 = 记录面失效                          | 12-26 solo 实测；漂移引入时点未定                                                    |
| `linear-replica-interactions.flux-spec.ts`             | 在册既有红族                        | retry timeout combobox item 已完成（12-19/12-20 注册签名为 toBeHidden——断言漂移如实记录，spec 在册）                                                                  | 12-19 §6.2 / 12-20 对账（spec 级在册）                                               |
| `linear-replica-keyboard.flux-spec.ts`                 | 样本外新漂移候选（未在册）          | locator timeout linear-issues-cmdk-input 5000ms                                                                                                                       | 12-26 solo 实测                                                                      |
| `mes-delivery-hardening.flux-spec.ts`                  | 样本外新漂移候选（未在册）          | toBeVisible failed within 15000ms                                                                                                                                     | 12-26 solo 实测                                                                      |
| `mobile-image-signature.flux-spec.ts`                  | 样本外新漂移候选（未在册）          | m9 bitmap length beyond blank baseline 2350 never satisfied                                                                                                           | 12-26 solo 实测                                                                      |
| `notion-replica-interactions.flux-spec.ts`             | 在册既有红族                        | locator timeout case-crumb 3（本轮 notion-search-input 10s）                                                                                                          | 12-19 §6.2（case-crumb 3 定位同；具体 input testid 漂移，如实记录）                  |
| `page-designer-mvp.flux-spec.ts`                       | 样本外新漂移候选（未在册）          | toHaveCount expected 0 last actual 8                                                                                                                                  | 12-26 solo 实测                                                                      |
| `page-designer-s3-s4.flux-spec.ts`                     | console-gate 假阳性族               | unknown-property value for text（nop-page-designer 语料）                                                                                                             | ledger F2 在册行 + 本轮 solo 实测                                                    |
| `playground-entry-pages.flux-spec.ts`                  | console-gate 假阳性族               | unexpected browser errors (10) — unknown-property headerClassName kanban 等语料                                                                                       | ledger F1 在册行（语料路由）+ 本轮 solo 实测                                         |
| `renderer-lab-interaction-state.flux-spec.ts`          | 在册既有红族                        | unexpected browser errors (38) — F1/F2 schema corpus                                                                                                                  | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `replication-ai-ticket-console.flux-spec.ts`           | 在册既有红族                        | case 8 poll timeout drawer-surface 10s（12-20 该 spec pass 的一次 flaky 先例）                                                                                        | 12-20 对账家族（先例注记）                                                           |
| `replication-crm-customer-360.flux-spec.ts`            | 样本外新漂移候选（未在册）          | retry timeout combobox option 电话跟进                                                                                                                                | 12-26 solo 实测                                                                      |
| `replication-crm-opportunity-kanban.flux-spec.ts`      | console-gate 假阳性族               | [showcase] action error: Data source refresh cancelled（demo 错误路径日志被零 console.error 门捕获）                                                                  | 本轮 solo 实测（门假阳性机制；族定义按机制扩展至 replication showcase 错误路径语料） |
| `replication-crm-sales-dashboard.flux-spec.ts`         | console-gate 假阳性族               | [showcase] action error: download request failed badReport（demo 错误路径）                                                                                           | 同上                                                                                 |
| `replication-iot-ota-rollout.flux-spec.ts`             | 样本外新漂移候选（未在册）          | setAssignmentStatus hook never installed                                                                                                                              | 12-26 solo 实测                                                                      |
| `replication-itam-asset-inventory.flux-spec.ts`        | console-gate 假阳性族               | [showcase] action error: content required（demo 错误路径）                                                                                                            | 同上                                                                                 |
| `replication-itam-depreciation-dashboard.flux-spec.ts` | console-gate 假阳性族               | [showcase] action error: download request failed（demo 错误路径）                                                                                                     | 同上                                                                                 |
| `replication-mes-andon-material.flux-spec.ts`          | 在册既有红族                        | toBeVisible failed within 10000ms（12-20 注册签名 toHaveAttribute data-height——断言漂移如实记录）                                                                     | 12-20 对账（spec 级在册）                                                            |
| `replication-mes-shopfloor-board.flux-spec.ts`         | console-gate 假阳性族               | [showcase] action error: KPI_UNAVAILABLE（demo 错误路径）                                                                                                             | 同上                                                                                 |
| `replication-mes-work-reporting.flux-spec.ts`          | 样本外新漂移候选（未在册）          | retry timeout first completed editor focused                                                                                                                          | 12-26 solo 实测                                                                      |
| `replication-wms-stock-ledger.flux-spec.ts`            | 样本外新漂移候选（未在册）          | retry timeout badge text-destructive                                                                                                                                  | 12-26 solo 实测                                                                      |
| `replication-wms-wave-picking.flux-spec.ts`            | console-gate 假阳性族               | [showcase] action error: wave not in PLANNED（demo 错误路径）                                                                                                         | 同上                                                                                 |
| `scada-editor-plan522.flux-spec.ts`                    | 样本外新漂移候选（未在册）          | round-trip must restore the marker symbol                                                                                                                             | 12-26 solo 实测                                                                      |
| `scada-ux-visual.flux-spec.ts`                         | 在册既有红族                        | palette transition props missing background-color                                                                                                                     | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `spreadsheet-demo.flux-spec.ts`                        | 样本外新漂移候选（未在册）          | ss-6 frozen cell deltaTop drifted 34→23                                                                                                                               | 12-26 solo 实测                                                                      |
| `stripe-replica-interactions.flux-spec.ts`             | 在册既有红族                        | retry timeout aria-sort=ascending on stripe-sort-amount                                                                                                               | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `stripe-replica-visual.flux-spec.ts`                   | 在册既有红族                        | unexpected browser errors (1) — unvalidated-component-target                                                                                                          | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `style-system-baseline.flux-spec.ts`                   | 样本外新漂移候选（未在册）          | unexpected browser errors (1) — React key-prop warning（TooltipRoot stamped cloneElement）；WI8 r1 口径为批次调用模式族（单独跑绿），今日 solo 红 = 框架修正 + 新签名 | 12-26 --timeout 180000 solo 实测；owner 对账报 coordinator                           |
| `sundial-replica-visual.flux-spec.ts`                  | 在册既有红族                        | text title不能为空 not visible within 5000ms（toBeVisible 族）                                                                                                        | 12-19 §6.2 / 12-20 对账同族（断言文案漂移如实记录）                                  |
| `table-column-drag.flux-spec.ts`                       | console-gate 假阳性族               | unknown-property body for renderer type table                                                                                                                         | 12-25 登记同族（A/B 同族判据）+ 12-26 solo 逐例实证（本节第 2 条）                   |
| `table-density.flux-spec.ts`                           | 在册既有红族                        | unexpected browser errors (2) — unknown-property table body                                                                                                           | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `table-virtual-body.flux-spec.ts`                      | 在册既有红族                        | scrollTop never exceeded 10_000（total:9 dataRowCount:7——数据未达深滚动规模）                                                                                         | 12-25 WI8 r2 scoped 红在册（12-25 log r2 条目）                                      |
| `visual-helpers-smoke.flux-spec.ts`                    | 在册既有红族                        | unexpected browser errors (2) — unknown-property level（同时为 console-gate 语料签名）                                                                                | 12-19 §6.2 / 12-20 对账同签名                                                        |
| `w3c-value-mapping.flux-spec.ts`                       | 样本外新漂移候选（未在册）          | status-success-badge className 不含 text-success                                                                                                                      | 12-26 solo 实测                                                                      |
| `w4c-composite-form-family.flux-spec.ts`               | 样本外新漂移候选（未在册）          | toHaveCount expected 2 last actual 3                                                                                                                                  | 12-26 solo 实测                                                                      |
| `zz-style-warmup.flux-spec.ts`                         | 批次调用模式族（诊断 thrower 等价） | FAILURE_MAP {"failures":[],"total":33}——33/33 visual tag compare 全绿，spec 按设计末尾 throw（诊断收集器）；默认 30s 预算下先 spec-timeout                            | spec 源码自述 + 12-26 --timeout 180000 solo 实测                                     |

两轮运行差集注记：WI11 12-25 批次 59 红（对 r1 61 严格子集）与本轮 61 红的集级差集不可逐例核对（WI11 未落逐例名单）；本轮实测内差集 = `performance-table-locality`、`table-virtual-body` 以外，r1 未落名单的集级差集无 durable 基准可比对——以本轮 61 例全量 solo 实测为当前权威逐例基准。12-20 在册红转绿面（对账正向差集，如实登记）：`replication-mall-sku-picker`、`replication-wms-pda-receiving`、`replication-doc-ocr-workbench` 本轮批次绿（12-20 在册红签名不复现）。

### table-column-drag 逐例结论（对 12-25 增补第 1 条的逐例补齐）

- 实测命令：`node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec tests/e2e/flux/table-column-drag.flux-spec.ts` → exit=1（run history `_tmp/flux-runs/2026-12-26T08-57-45-585Z-table-column-drag`）。
- 逐例签名：`unknown-property playground://component-lab/column-drag-reorder-l4-11a /body Unknown property "body" for renderer type "table"`（unexpected browser errors (2)）——与 ai-hitl / kanban-keyboard-reorder pre-kernel A/B 实证（12-25 WI8 r1 Phase 3 ③）的 `unknown-property "body"` 同族判据成立（同 severity=error、同零 console.error 门捕获、同 demo schema closed-model 错配机制，与 ledger F2 语料族同根）。
- 逐例结论：**测试基建/schema 语料既有假阳性，非 kernel 引入**；owner = component-lab schema 语料清洗（同 PH-9 F2 `unknown-property` 语料族后继）。

### airtable-replica-visual case05-record-modal register-or-rerecord 裁决（对 12-25 增补第 2 条的正式二选一）

- **裁决 = register（入册，不重录）**。实测：`node packages/flux-test-server/dist/cli.js run --no-reuse-browser --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --visual compare` → exit=1，`case05-record-modal diffRatio=0.005059 > maxDiffRatio=0.0001`（run history `_tmp/flux-runs/2026-12-26T08-58-18-595Z-airtable-replica-visual`）——与 12-25 WI8 r1 Phase 3 ④ 登记值逐位一致（≈0.005059，漂移未变化）。
- 理由：①pre-kernel HEAD 完全同 diffRatio 0.005059 的 A/B 实证排除 kernel 引入（12-25 已落账）；②该漂移是 2026-12-18/19 三轮经批准重基线之后的又一次 pre-existing 漂移，就地 `--visual write` 会把未审定的漂移洗成基线（AGENTS 视觉基线流程明令 compare 不自动写基线、重录须显式 sanctioned）；③重基线义务归全项目视觉验收后继 owner。
- 被否备选（重录）的代价与 residual：重录会抹掉「漂移先在于 kernel 交付」的版本钉证据，且在无全项目视觉验收裁决下单点改基线会造成台账与基线双向漂移；residual = 该 tag 在全项目视觉验收轮启动前持续 compare 红（已在册，不产生新盲区）。
- 承接方与 reopen 触发：**承接 = WI16 后继面（style-system-refactor 全项目视觉验收）**；reopen = 全项目视觉验收轮启动时对该 tag 重审重基线。

## 2026-12-27 增补（state-management-kernel-followups M3-WI7 收口验收：61 红宇宙集级复现 + 25 例候选逐红归因落账 + 零未归属残留宣告）

WI7 收口实测（HEAD `4f79283d9`，2026-12-27，executor wi7-executor，runId-wi7-exec-20261227）：本 worktree 自持 dev server `127.0.0.1:4350`（`pnpm --filter @nop-chaos/flux-playground dev --host 127.0.0.1 --port 4350 --strictPort`，HTTP 200；计划绑定命令中 filter 串 `@nop-chaos-flux-playground` 与真实包名 `@nop-chaos/flux-playground` 不符，按真实包名执行——WI5 计划绑定命令偏差登记同款如实披露）；259 spec 逐 `--spec` 传参 reuseBrowser 批次（WI2 同调用模式，原始输出 `_tmp/wi7-gates/e2e-batch.log`，run history 落 `_tmp/flux-runs/`）= **198 passed / 61 failed / 259 total，与 WI2 权威 61 红宇宙计数完全一致**。**集级 diff = 零差集**：本轮 61 红集合与 12-26 逐例表 61 名单逐名比对（`_tmp/wi7-gates/red-set-1227.txt` vs `red-set-1226-ref.txt`）完全相同——零新红、零转绿、WI2 增补节记录的三例 12-20 在册红转绿行（mall-sku-picker / wms-pda-receiving / doc-ocr-workbench）保持绿。61 红宇宙复现成立；WI3–WI6 交付面（InlineForm 消费页 / flux-bundle harness / fork 迁移 5 点消费页 / kernel 语义套件——后者为单测面且全绿）零新增红，本轮无差集需要归因。

**React key-prop console-gate 三例 solo 复跑（12-27 时点证据，Phase 3 并案输入）**：style-system-baseline / deepseek-harness-visual / landing-bisheng-replica 三例以 `--no-reuse-browser --timeout 180000` solo 复跑，**3/3 exit=1 全红、签名存续**——`unexpected browser errors (1): [console.error] Each child in a list should have a unique "key" prop`（run history `_tmp/flux-runs/2026-12-26T17-30-30-844Z-style-system-baseline`、`2026-12-26T17-31-07-276Z-deepseek-harness-visual`、`2026-12-26T17-31-31-424Z-landing-bisheng-replica`）。

### 25 例候选逐红归因表（25/25 恰一裁定态 · 2026-12-27 实测落账）

裁定态三选一：`family-attributed`（归入既有根因族）/ `named-follow-up`（新根因，具名 owner + reopen 触发）/ `fixed`（WI1–WI6 交付顺手修复且 solo 绿）。证据口径：每例引用 12-26 solo 确定性红（`_tmp/wi2-solo/<spec>.log`）+ 12-27 批次同签名红（`_tmp/wi7-gates/e2e-batch.log`）；本轮集级零差集 ⇒ **无任何一例转绿，`fixed` 态 0 例**（诚实归因：不存在可证据支持的 fixed）。React key-prop 三例并案为一条族结论 + 三例指针（同根：renderer binding `cloneElement` key 戳记链在 TooltipRoot 宿主上触发 React key-prop console.error，被零 console.error 门捕获）。

| #   | spec                                           | 裁定态（恰一）      | owner + reopen 触发                                                                                                    | 证据                                                                                                       |
| --- | ---------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | `ai-capability-m2.flux-spec.ts`                | `named-follow-up`   | owner=flux-renderers-ai 后继轨；reopen=该签名复现或 ai 修复轨立项                                                      | 12-26 solo + 12-27 批次：element never appeared cov-chat-m2-tools exit-code summary                        |
| 2   | `ai-coverage-widgets.flux-spec.ts`             | `named-follow-up`   | owner=flux-renderers-ai 后继轨；reopen=同签名复现                                                                      | 12-26 solo + 12-27 批次：retry timeout success border                                                      |
| 3   | `complex-pages-ux-r12.flux-spec.ts`            | `named-follow-up`   | owner=complex-pages/styling-system 后继轨（dark panel token 面）；reopen=同签名复现                                    | 12-26 solo + 12-27 批次：table header bg rgb(8,9,10) not dark panel color（E5 Wave 13 口径漂移已如实记录） |
| 4   | `crud-demo.flux-spec.ts`                       | `named-follow-up`   | owner=flux-renderers-data crud dialog 流转后继轨；reopen=同签名复现                                                    | 12-26 solo + 12-27 批次：add dialog should close after save timeout 5000ms                                 |
| 5   | `debugger-m1-stability-snapshots.flux-spec.ts` | `named-follow-up`   | owner=nop-debugger 后继轨；reopen=同签名复现                                                                           | 12-26 solo + 12-27 批次：no forest snapshot epochs after 5000ms                                            |
| 6   | `debugger-m5-record-replay.flux-spec.ts`       | `named-follow-up`   | owner=nop-debugger 后继轨；reopen=同签名复现                                                                           | 12-26 solo + 12-27 批次：CaptureError session-invalid                                                      |
| 7   | `deepseek-harness-visual.flux-spec.ts`         | `family-attributed` | 并案族指针（见族结论）                                                                                                 | 12-26 solo + 12-27 solo（`_tmp/flux-runs/2026-12-26T17-31-07-276Z-*`）同 key-prop 签名                     |
| 8   | `form-atoms-input-color.flux-spec.ts`          | `named-follow-up`   | owner=flux-renderers-form form-atoms accent token 面；reopen=同签名复现                                                | 12-26 solo + 12-27 批次：expected Current accent #dc2626 last #2563eb                                      |
| 9   | `gantt-demo.flux-spec.ts`                      | `named-follow-up`   | owner=flux-renderers-scheduling gantt 后继轨；reopen=同签名复现（flake ledger 10-27 行 not-reproduced 口径漂移已记录） | 12-26 solo + 12-27 批次：toHaveCount expected 4 last actual 6                                              |
| 10  | `gantt-scale-today.flux-spec.ts`               | `named-follow-up`   | owner=flux-renderers-scheduling gantt 后继轨；reopen=同签名复现                                                        | 12-26 solo + 12-27 批次：must scroll right first scrollLeft=0                                              |
| 11  | `input-signature.flux-spec.ts`                 | `named-follow-up`   | owner=playground signature probe 页 owner（harness 探针语料）；reopen=同签名复现                                       | 12-26 solo + 12-27 批次：Value probe PNG dataURL committed never satisfied                                 |
| 12  | `landing-bisheng-replica.flux-spec.ts`         | `family-attributed` | 并案族指针（见族结论）                                                                                                 | 12-26 solo + 12-27 solo（`_tmp/flux-runs/2026-12-26T17-31-31-424Z-*`）同 key-prop 签名                     |
| 13  | `linear-replica-keyboard.flux-spec.ts`         | `named-follow-up`   | owner=replica showcase（linear）后继轨；reopen=同签名复现                                                              | 12-26 solo + 12-27 批次：locator timeout linear-issues-cmdk-input 5000ms                                   |
| 14  | `mes-delivery-hardening.flux-spec.ts`          | `named-follow-up`   | owner=replication showcase 后继轨；reopen=同签名复现                                                                   | 12-26 solo + 12-27 批次：toBeVisible failed within 15000ms                                                 |
| 15  | `mobile-image-signature.flux-spec.ts`          | `named-follow-up`   | owner=playground signature probe 页 owner（mobile m9 bitmap）；reopen=同签名复现                                       | 12-26 solo + 12-27 批次：bitmap length beyond blank baseline 2350                                          |
| 16  | `page-designer-mvp.flux-spec.ts`               | `named-follow-up`   | owner=nop-page-designer 后继轨；reopen=同签名复现                                                                      | 12-26 solo + 12-27 批次：toHaveCount expected 0 last actual 8                                              |
| 17  | `replication-crm-customer-360.flux-spec.ts`    | `named-follow-up`   | owner=replication showcase 后继轨；reopen=同签名复现                                                                   | 12-26 solo + 12-27 批次：retry timeout combobox option 电话跟进                                            |
| 18  | `replication-iot-ota-rollout.flux-spec.ts`     | `named-follow-up`   | owner=replication showcase 后继轨；reopen=同签名复现                                                                   | 12-26 solo + 12-27 批次：setAssignmentStatus hook never installed                                          |
| 19  | `replication-mes-work-reporting.flux-spec.ts`  | `named-follow-up`   | owner=replication showcase 后继轨；reopen=同签名复现                                                                   | 12-26 solo + 12-27 批次：retry timeout first completed editor focused                                      |
| 20  | `replication-wms-stock-ledger.flux-spec.ts`    | `named-follow-up`   | owner=replication showcase 后继轨；reopen=同签名复现                                                                   | 12-26 solo + 12-27 批次：retry timeout badge text-destructive                                              |
| 21  | `scada-editor-plan522.flux-spec.ts`            | `named-follow-up`   | owner=scada editor 后继轨；reopen=同签名复现                                                                           | 12-26 solo + 12-27 批次：round-trip must restore the marker symbol                                         |
| 22  | `spreadsheet-demo.flux-spec.ts`                | `named-follow-up`   | owner=spreadsheet-core 后继轨；reopen=同签名复现                                                                       | 12-26 solo + 12-27 批次：ss-6 frozen cell deltaTop drifted 34→23                                           |
| 23  | `style-system-baseline.flux-spec.ts`           | `family-attributed` | 并案族指针（见族结论）                                                                                                 | 12-26 --timeout 180000 solo + 12-27 solo（`_tmp/flux-runs/2026-12-26T17-30-30-844Z-*`）同 key-prop 签名    |
| 24  | `w3c-value-mapping.flux-spec.ts`               | `named-follow-up`   | owner=styling-system token/emission 后继轨；reopen=同签名复现                                                          | 12-26 solo + 12-27 批次：status-success-badge className 不含 text-success                                  |
| 25  | `w4c-composite-form-family.flux-spec.ts`       | `named-follow-up`   | owner=flux-renderers-form composite family 后继轨；reopen=同签名复现                                                   | 12-26 solo + 12-27 批次：toHaveCount expected 2 last actual 3                                              |

**族结论（React key-prop console-gate 族，3 例并案）**：root = renderer binding `cloneElement` key 戳记链（`packages/flux-react-bindings/src/renderer-binding.ts` 的 cloneElement stamp 面，WI2 12-26 增补节归因于 TooltipRoot cloneElement key-prop）在 style/deepseek/landing 三语料宿主上产生 React `unique "key" prop` console.error，被零 console.error 门捕获 → 三 spec 红。**owner = renderer binding key 戳记修复 + console-gate 假阳性判据修订（双承接，承接计划由 coordinator 依 Phase 3 清单立项）；reopen = 修复落地后三 spec solo 复跑绿，或同签名在其它语料宿主复现（届时按本族判据并入）**。被否备选（逐例独立归因）的代价：三例同签名同根，拆分归因会产生三条重复 follow-up 且掩盖单一修复点，违反零强行归属与零重复登记的对称纪律；residual = 族判据按签名 + 宿主面绑定，若未来出现同签名不同根的例子需重开判据。

### 零未归属残留宣告（Phase 3 Deliverable 判据）

**25/25 每例恰一裁定态成立（上表全填充，零 `optional`/`consider`/`as needed` 类含混词）**：family-attributed 3 / named-follow-up 22 / fixed 0。61 红宇宙对账结论：**每一例均可溯源到族/owner/fixed 之一**——在册既有红族 18（12-19/12-20/12-25 在册指针）+ console-gate 假阳性族 17（机制注记在案）+ 批次调用模式族 1（诊断 thrower 等价）+ 本 25 例（3 family-attributed + 22 named-follow-up）+ 视觉漂移族 0（case05 register 在册）= 61，逐例可机械复核。

- 被否备选（强行四族归属 22 例 named-follow-up 中签名相近的子集，如 replication retry-timeout 组）：四族框架以**机制同根**为归属判据，不同页面/不同断言/不同机制的 retry timeout 并非同根，强行并族违反 WI2 零强行归属先例——维持逐例 named-follow-up，按 owner 域分组承接（replication showcase 组 4 例 / probe 页组 2 例共享 owner 域但各具独立 reopen）。
- residual 风险：①22 例 named-follow-up 的修复轨均未立项，本轮只保证「归属可溯源」，不保证修复时点；②`fixed=0` 依赖本轮集级零差集 + WI2 solo 确定性红证据链，若 WI3–WI6 交付存在「顺手修复后 spec 又因别因转红」的双跳情形，本表无法区分（签名为 12-26/12-27 双时点一致，无此迹象，如实注记）；③owner 域为承接方向（package/showcase 面），最终 owner 到人/到计划由 coordinator 立项时落定。
- 承接清单（具名，落本计划 `## Deferred But Adjudicated`）：React key-prop 族（1 条并案）+ 22 条 named-follow-up（按 owner 域归组 9 组）——逐条 reopen 触发见上表。

## 2026-12-26 增补（code-health wave-2 Phase 5 e2e scoped 对账）

交付前 scoped e2e（逐 spec fresh-browser，dev server 127.0.0.1:4353，runIds 见 `_tmp/flux-runs/2026-12-26T11-*`；计划 `docs/plans/2026-12-26-code-health-wave-2-plan.md` Phase 5 Proof）：**8 spec = 6 绿 + 2 红，零台账外新增红**。

- 绿：word-editor-persistence、word-editor-recovery（PU-01 注入式 storage 真浏览器端到端）、print-designer（PU-03 i18n 对齐）、table-popover（ARCH-01 cell-chrome 改名 + SD-08 copy-feedback）、component-lab-crud-interactions（SD-03 useItemScopeBinding 消费面）、w1c-list（同上）。
- 红（均台账在册、同签名、与 diff 零关联）：
  - `page-designer-s3-s4`：`nop-page-designer://edit /body/0/value Unknown property "value" for renderer type "text"` ×4 —— 本页上方 :146 结案注记的 F2 family 同签名（2026-11-22 在册 pre-existing）；本波 diff 零触及相关 schema 语料。
  - `playground-entry-pages`：calendar/kanban `perf-scale` schema 语料 console 门（`invalid-action-shape` ×8 + `headerClassName` ×2）—— 本页 :143 / :177 / :181 在册 stable red。
- 披露：PU-02 靶 spec（page-designer-s3-s4）被 console 门遮蔽，palette stage 行为由 page-designer-core 单测（133 绿，gantt fixture 已用 `'scheduling'`）承载；scoped pass 不报 full e2e green。

## 2026-12-29 增补（e2e63 remediation Phase 2 Decision 裁决登记）

- **stripe-replica-visual / `unvalidated-component-target`（DIAG A7，F1 族余量）**：按 e2e-63-remediation plan Phase 2 默认裁决（用户已委托自动修复授权）登记 ledger 不修。`component:refresh` 目标动作缺 ComponentTargetContract metadata，属 P1-MA9.2-001 follow-up 治理面（target-binding ledger 批量治理），非单点修复对象。**owner = P1-MA9.2-001 follow-up；reopen = target-binding 治理计划落地后 stripe-replica-visual solo 复跑。**
