# M1-WI15 其余页面、应用壳层与历史补丁清理审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md`
> Owner docs：`docs/architecture/theme-compatibility.md` §Remaining Replica Pages And App Shell Scope Rules (M1-WI15)、`docs/architecture/styling-system.md` §Remaining Pages And App Shell Cleanup (M1-WI15)
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> 相对 WI14 交付：`056f65c7f`。Executor：`wi15-executor`；执行日期 2026-12-19。

## 1. 范围与结论

- **范围**：8 个非试点复刻页 CSS（antdpro/bisheng/cal/deepseek/landing/linear/pih/stripe）、共享 `replication.css`、应用壳层 `styles.css`、`styles-theme-utilities.css`、`flow-designer-nodes.css`；契约测试 + owner docs/审计/日志 + WI2 baseline。未改 schema（无需 className 改动）、未改 e2e spec、未改阈值、未重基线。
- **交付决策**（全部 coordinator 批准，approver=coordinator，2026-12-19）：
  1. **duplicate-scope 合并 7 个 token 块**（antdpro `.adp-dialog` light/dark、cal `.cal-dialog` light/dark、linear `.ln-dialog`、pih `.pih-dialog`、stripe `.st-dialog`）：`.xx-dialog` 上只保留真实视觉声明；token 重复删除后经 M1-WI6 portal host 继承，computed 证明 0 差异。
  2. **duplicate-base 删除 1 条**：bisheng `.bs-debug-flow` 第二份逐声明相同副本。
  3. **dead-trigger 删除 6 条**：`styles.css` `.dark .json-viewer` 系列。`.dark` 类在 app 中无生产者（dark 触发唯一为 `data-mode`，见 theme-compatibility §Dark Mode Contract）。
  4. **`!important` 17 条转普通声明**（10 条 replication + 7 条 styles），after probe 逐条零差异；**5 条回退保留 flag**（after probe 实测值变化），**4 条保留登记**（inline/vendor 被压对象）。范围 `!important` 26 声明 → 9。
  5. **删除 28 条零消费者壳层规则**（coordinator 批准；7 条同类规则因仍有同名消费者而保留登记）。
  6. **保留登记**：global `--repl-*` token、页面 scope 共享 token 隔离/变体、overlay 覆盖（owner WI16/WI17）、utilities 词汇、WI14 pilot 登记。
- **computed 结果：0 未批准差异**（1 个 missing capture 已解释，见 §6.4）。

## 2. Inventory（迁移前 → 最终）

| 文件                                   |        行数 | selector alternative | custom property 声明 | `!important` |
| -------------------------------------- | ----------: | -------------------: | -------------------: | -----------: |
| `antdpro-replica/antdpro-replica.css`  |   405 → 403 |              56 → 54 |                   26 |        0 → 0 |
| `bisheng-replica/bisheng-replica.css`  |   445 → 438 |              64 → 63 |                   28 |        0 → 0 |
| `cal-replica/cal-replica.css`          |   630 → 628 |              64 → 62 |                   43 |        0 → 0 |
| `complex-pages/deepseek-replica.css`   | 1216 → 1216 |            188 → 188 |                   22 |        0 → 0 |
| `landing-replica/landing-replica.css`  |   758 → 758 |            126 → 126 |                   12 |        0 → 0 |
| `linear-replica/linear-replica.css`    | 1273 → 1272 |            196 → 195 |                   41 |        0 → 0 |
| `pih-replica/pih-replica.css`          | 1753 → 1753 |            250 → 249 |                   50 |        0 → 0 |
| `stripe-replica/stripe-replica.css`    |   660 → 659 |              81 → 80 |                   53 |        0 → 0 |
| `complex-pages/shared/replication.css` |         976 |                  168 |                   18 |       17 → 7 |
| `styles.css`                           |   574 → 310 |              65 → 31 |                   67 |        7 → 0 |
| `styles-theme-utilities.css`           |         189 |                   32 |                    0 |        2 → 2 |
| `flow-designer-nodes.css`              |         340 |                   64 |                    2 |        0 → 0 |
| 合计                                   | 9219 → 8942 |          1354 → 1312 |                      |       26 → 9 |

- 条件 at-rule（递归计数）：6 个 `@media (max-width: …)` 块、2 个 `@container` 块、1 个 `@media (prefers-color-scheme: dark)`、1 个 `@media (hover: hover)`、1 个 `@supports not (backdrop-filter: …)`、4 个 `@keyframes`（cal-pulse、ln-dialog-in、ln-bulk-in、ln-backdrop-in）。
- `@font-face`/`@property`：0。
- `--f-*` F-token/旧基准覆盖：`grep -- '--f-'` apps/packages 无命中 → **checked-none**。
- `apps/mall-mobile` 壳层：已退役删除（`dc4d8bf97`/`0d1c3c469`）→ **checked-none**。

## 3. Route / subject surface（tracked）

由 in-scope selector 推导的最终 route 面 = **53 条**（探针 `_tmp/wi15/routes.mjs`，本节为 tracked 清单）：

- **8 个复刻页 23 条**：`antdpro-{list,form-basic,form-grouped,form-dialog,form-step,detail-basic,detail-advanced,dashboard,result}`、`bisheng-build`、`cal-{booking,confirm,success}`、`deepseek-harness-console`、`content-landing`、`linear-{issues,board,inbox,detail,projects,settings}`、`pih-workspace`、`stripe-payments`。
- **21 条 business-replication**：`wms-pda-receiving`、`wms-wave-picking`、`wms-stock-ledger`、`crm-opportunity-kanban`、`crm-customer-360`、`crm-sales-dashboard`、`itam-asset-inventory`、`itam-depreciation-dashboard`、`ai-knowledge-chat`、`ai-ticket-console`、`ai-approval-trail`、`mes-shopfloor-board`、`mes-work-reporting`、`mes-andon-material`、`mall-sku-picker`、`mall-distribution`、`doc-ocr-workbench`、`doc-hitl-inbox`、`iot-telemetry-device`、`iot-ota-rollout`、`iot-geofence-videowall`。
- **壳层 3 条**：`#/`、`#/complex-pages`、`#/complex-pages/dashboard`（`dashboard.json`，`dash-card`/`dash-stat-*` 宿主）。
- **设计器/编辑器 6 条**：`#/dashboard-demo`、`#/report-designer`、`#/flow-designer`、`#/taskflow-designer`、`#/code-editor`、`#/spreadsheet`。

每个 route 在 light/dark（desktop 1440×900）与 mobile-light（375×667）三上下文采集（mobile-dark 不采集，理由：mobile 只影响 max-width 分支，dark 只影响 token；两者组合无独立 selector）。surface 从 selector 枚举：overlay 家族（dialog/sheet/drawer/alert-dialog/popover/dropdown/tooltip/floating-panel）在真实页面打开并采集 51 次；`.xx-dialog` token scope 通过 portal-host 内 synthetic mount 覆盖（780 次，标记 synthetic）。无真实 route 的 subject：无（全部 route 均为真实 playground 路由）。

## 4. Disposition 表（先裁决后删除）

决策模型：`duplicate-base/variant/size`、`brand-anatomy/color/density`、`light-isolation`、`duplicate-scope`、`compensation-patch`；混合规则按声明逐项；歧义默认 keep；`keep-registered` 例外带 owner/理由/count。批准记录格式 `{item, before evidence, expected class, decision, approver, date}`；无预批准类别；executor 未自批准。

### 4.1 删除 / 合并（已批准）

| 项                                                          | before evidence                                                                           | 类别            | 决策            | approver    | date       |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------- | --------------- | ----------- | ---------- |
| `antdpro .adp-dialog` light token 块                        | portal-host synthetic mount 27 ctx，token 4095/4095 等于继承值，mismatch 0                | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `antdpro [data-mode='dark'] .adp-dialog`                    | 同上 dark 块                                                                              | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `cal .cal-dialog` light token 块                            | 9 ctx，1392/1392                                                                          | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `cal html[data-mode='dark'] .cal-dialog`（14 shared token） | 9 ctx，1392/1392（dark root 与 dialog 同值）                                              | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `linear .ln-dialog` token 块                                | 18 ctx，2838/2838                                                                         | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `pih .pih-dialog` token 块                                  | 3 ctx，452/452                                                                            | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `stripe .st-dialog` token 块                                | 3 ctx，488/488                                                                            | duplicate-scope | approved-merge  | coordinator | 2026-12-19 |
| `bisheng-replica.css:373` `.bs-debug-flow` 第二份           | 与 L350 逐声明相同（flex/min-height/overflow-y/align-items）                              | duplicate-base  | approved-delete | coordinator | 2026-12-19 |
| `styles.css` `.dark .json-viewer` ×6                        | `.dark` 无生产者（全仓 grep）；探针 0 真实 subject；删除后 compare 0 差异                 | compensation    | approved-delete | coordinator | 2026-12-19 |
| `styles.css` 28 条零消费者规则（§4.3 精确清单）             | 探针 0 subject + apps/packages 精确 token 0 消费者；report-demo 页已改为 `WorkbenchShell` | compensation    | approved-delete | coordinator | 2026-12-19 |

### 4.2 `!important` 逐条（29 文本命中 / 26 声明）

`!important` 文本命中 29 = replication 20（17 声明 + 3 注释引用）、styles 7、theme-utilities 2。逐条处置：

| #   | file:line / selector / property                                        | 被压对象（counterfactual）                               | 处置                                         |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------- |
| 1   | `replication.css:119` `.repl-mall-panel-lift` `bottom`                 | renderer inline `bottom: 0`                              | keep-registered（inline 不可被普通声明覆盖） |
| 2   | `replication.css:297` `.repl-banner …progress-indicator` `background`  | Base UI 内联指示器样式                                   | keep-registered                              |
| 3   | `replication.css:646` `.repl-andon-card` `gap`                         | 页面 utility gap 4px                                     | **rollback**（6px→4px）                      |
| 4   | `replication.css:673` `.repl-andon-head` `gap`                         | 页面 utility                                             | convert（无差异）                            |
| 5   | `replication.css:720` `.repl-andon-level-hot` `color`                  | `.repl-andon-head .repl-andon-level`（更高 specificity） | **rollback**                                 |
| 6   | `replication.css:728` dark `.repl-andon-level-hot` `color`             | 同上                                                     | **rollback**                                 |
| 7   | `replication.css:803` `.repl-andon-stats` `gap`                        | 页面 utility                                             | convert                                      |
| 8   | `replication.css:809` `.repl-andon-stat` `gap`                         | 页面 utility gap 2px                                     | **rollback**（1px→2px）                      |
| 9   | `replication.css:824` `.repl-andon-stat-andon` `color`                 | 页面 utility                                             | convert                                      |
| 10  | `replication.css:827` `.repl-andon-stat-material` `color`              | 页面 utility                                             | convert                                      |
| 11  | `replication.css:830` `.repl-andon-stat-expired` `color`               | 页面 utility                                             | convert                                      |
| 12  | `replication.css:836` dark `.repl-andon-stat-andon` `color`            | 页面 utility                                             | convert                                      |
| 13  | `replication.css:839` dark `.repl-andon-stat-material` `color`         | 页面 utility                                             | convert                                      |
| 14  | `replication.css:842` dark `.repl-andon-stat-expired` `color`          | 页面 utility                                             | convert                                      |
| 15  | `replication.css:907` `.repl-wms-demo-row` `gap`                       | 页面 utility                                             | convert                                      |
| 16  | `replication.css:925` `.repl-wms-group` `gap`                          | 页面 utility                                             | convert                                      |
| 17  | `replication.css:959` `.repl-wms-record` `gap`                         | 页面 utility gap 8px                                     | **rollback**（6px→8px）                      |
| 18  | `styles.css:514` `.dash-card:hover .dash-icon-el` `color`              | 页面 utility                                             | convert（dashboard 路由补充探针零差异）      |
| 19  | `styles.css:518` `[data-testid='dash-stat-total']:hover .dash-icon-bg` | 页面 utility                                             | convert                                      |
| 20  | `styles.css:521` `dash-stat-today`                                     | 页面 utility                                             | convert                                      |
| 21  | `styles.css:524` `dash-stat-active`                                    | 页面 utility                                             | convert                                      |
| 22  | `styles.css:527` `dash-stat-pending`                                   | 页面 utility                                             | convert                                      |
| 23  | `styles.css:530` `dash-stat-revenue`                                   | 页面 utility                                             | convert                                      |
| 24  | `styles.css:533` `dash-stat-growth`                                    | 页面 utility                                             | convert                                      |
| 25  | `styles-theme-utilities.css:118` `.react-flow__controls` `bottom`      | unlayered xyflow vendor                                  | keep-registered                              |
| 26  | `styles-theme-utilities.css:119` `.react-flow__controls` `top`         | unlayered xyflow vendor                                  | keep-registered                              |

- 结果：26 声明 → 9（7 replication + 2 theme-utilities），`importantDeclarations` 全仓 51 → 34。
- 回退证据：after probe 中 `.repl-andon-card` gap `6px→4px`（18 captures）、`.repl-andon-stat` gap `1px→2px`（9）、`.repl-andon-level-hot` color `rgb(218,104,11)→rgb(72,86,106)`（12）与 dark `rgb(250,149,66)→rgb(144,156,173)`（6）、`.repl-wms-record` gap `6px→8px`（18）。回退后 mini after probe（3 routes）0 未批准差异。登记见 `replica-remaining-contract-registry.ts` `IMPORTANT_REGISTRY`（9 条，only-decrease）。

### 4.3 删除的 28 条零消费者壳层规则（`styles.css`）

精确 selector 清单（同时冻结在 `REMOVED_SHELL_RULES`）：

```
[data-slot='report-demo-body']                    [data-slot='report-demo-field-panel-shell']
[data-slot='report-demo-field-panel-shell'][data-collapsed]
[data-slot='report-demo-panel-toolbar']           [data-slot='report-demo-panel-toggle']
[data-slot='report-demo-field-panel']             [data-slot='report-demo-canvas']
[data-slot='report-demo-inspector']               [data-slot='report-demo-log']
[data-slot='field-source-label']                  [data-slot='field-group-items']
[data-slot='field-item-type']                     [data-slot='field-item-label']
.field-item                                       .field-item:hover
.comment-indicator                                .frozen-indicator
.color-preview                                    .inspector-content
.inspector-section                                .inspector-section:last-child
.log-content                                      .log-entry
.log-empty                                        .shortcuts-help
.shortcuts-grid                                   .shortcuts-grid button
.shortcuts-grid button:hover
```

- 零消费者证据：上述 selector 在 156 个探针上下文中 **0 subject**；对 apps/playground/src + packages 的非测试源码做 exact-token 扫描，0 命中。
- 背景：`report-designer-demo` 页已改为 `WorkbenchShell` 结构，旧的 `report-demo-*` 插槽与旧 inspector/log/shortcuts 类不再渲染。
- 保留的 7 条零 subject 规则（closure audit 的 exact-token 扫描未发现外部消费者（仅规则自身与 registry）；保留作为壳层词汇并由 WI16 复核，理由更正为“无法证明零消费时默认保留”）：`.field-source`、`.field-group`、`.inspector-field`、`.inspector-field label`、`.inspector-field input`、`.inspector-field input:focus`、`.inspector-empty`。
- 删除后重跑 full after probe（`after2`）+ full checks：无新 subject、无新消费者。

### 4.4 保留登记（keep-registered）

| 项                                                                                                                 | 分类                      | owner / reason                                                                                                                                                 | count                |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `replication.css :root` / `:root[data-mode='dark']` 的 `--repl-mall-*`、`--repl-low-confidence-*`、`--repl-conf-*` | brand-anatomy             | business-replication page family；被 mobile canvas + desktop mall + OCR workbench 消费，局部化需在 ≥2 scope 重复且无 computed 收益；dark 块为同一 token 的变体 | 11 names / 17 decls  |
| 页面 scope 共享 base token（bisheng 17、cal light 14 + dark 14、deepseek 2、linear 3、pih 23、stripe 16）          | light-isolation / variant | 各 replica page skin；light-only 页面固定浅色隔离，cal dark 为已记录 dark flip，deepseek 为语义重映射，linear 为深色表格对比                                   | 89 declarations      |
| `styles.css` `[data-slot='dialog-overlay']`、`[data-slot='drawer-overlay']`                                        | variant                   | WI16 视觉验收 / WI17 词汇收口；值 0.7/0.6 黑与 carrier `--surface-overlay` 0.4 不同，删除会改 computed                                                         | 2 rules              |
| `.nop-theme-root` token 块（67）与 dark 覆盖                                                                       | brand-anatomy             | playground demo shell；与 theme-tokens 名称重叠 0                                                                                                              | 67 + 26 declarations |
| `@layer utilities` 词汇（44 项）                                                                                   | brand-anatomy             | app shell utility vocabulary；逐项消费者 inventory 见契约 `UTILITY_VOCABULARY_REGISTRY`；0 消费者项保留为词汇债                                                | 44 names             |
| WI14 pilot 登记（32 light-isolation token、98 control-skin selector）                                              | light-isolation           | airtable/notion skin；registry 未变，复核无越界漂移                                                                                                            | 32 / 98              |

### 4.5 WI13/WI14 handoff 41 条逐项 disposition

|     # | file / rule                                                                                        | disposition                                             |
| ----: | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
|     1 | `flow-designer-nodes` `[data-slot='dt-node']`                                                      | keep-registered（schema `dingtalk-workflow-tree` 消费） |
|   2–4 | `dt-node` initiator / approval / cc header                                                         | keep-registered                                         |
|   5–9 | `dt-node` condition（块、header、title、badge、description）                                       | keep-registered（badge 0 消费者 → 词汇债 WI17）         |
| 10–11 | `dt-node` parallel / subprocess header                                                             | keep-registered                                         |
| 12–14 | `dt-node` end（块、`::before`、title）                                                             | keep-registered                                         |
| 15–18 | `dt-node-header/-icon/-title/-subtitle`                                                            | keep-registered                                         |
|    19 | `[data-mode='dark'] [data-slot='dt-node']:not([data-node-variant='end'])`                          | keep-registered                                         |
|    20 | `[data-mode='dark'] [data-slot='dt-node'] [data-slot='dt-node-title'], … [data-slot='af-node']`    | keep-registered                                         |
|    21 | `[data-mode='dark'] [data-slot='dt-node-header'], [data-mode='dark'] [data-slot='af-node-header']` | keep-registered                                         |
|    22 | `styles-theme-utilities` `.theme-card`                                                             | keep（0 消费者 → 词汇债 WI17）                          |
|    23 | `.nop-glass-card`                                                                                  | keep-registered（2 schema 消费）                        |
|    24 | `.nop-glass-card-glow`                                                                             | keep（0 消费者 → 词汇债 WI17）                          |
|    25 | `.nop-designer-node[data-selected] … .nop-glass-card`                                              | keep-registered（1 TSX 消费）                           |
|    26 | `.nop-designer-node:not([data-selected]):hover …`                                                  | keep-registered                                         |
|    27 | `[data-mode='dark'] .nop-glass-card`                                                               | keep-registered                                         |
|    28 | `.react-flow__controls`                                                                            | keep-registered（2 `!important`，vendor 运行时类）      |
|    29 | `styles.css` `.report-designer-demo`                                                               | keep（TSX 消费）                                        |
|    30 | `[data-slot='report-demo-header']`                                                                 | keep（TSX 消费，18 subjects）                           |
|    31 | `[data-slot='report-demo-header'] [data-slot='spreadsheet-toolbar-separator']`                     | keep（toolbar 渲染）                                    |
|    32 | `[data-slot='report-demo-header'] [data-slot='spreadsheet-toolbar-group']`                         | keep（toolbar 渲染）                                    |
|    33 | `[data-slot='report-demo-body']`                                                                   | **deleted**（E；0 subject / 0 consumer）                |
|    34 | `[data-slot='report-demo-field-panel-shell']`                                                      | **deleted**（E）                                        |
|    35 | `[data-slot='report-demo-field-panel-shell'][data-collapsed]`                                      | **deleted**（E）                                        |
|    36 | `[data-slot='report-demo-panel-toolbar']`                                                          | **deleted**（E）                                        |
|    37 | `[data-slot='report-demo-panel-toggle']`                                                           | **deleted**（E）                                        |
|    38 | `[data-slot='report-demo-field-panel']`                                                            | **deleted**（E）                                        |
|    39 | `[data-slot='report-demo-canvas']`                                                                 | **deleted**（E）                                        |
|    40 | `[data-slot='report-demo-inspector']`                                                              | **deleted**（E）                                        |
|    41 | `[data-slot='report-demo-log']`                                                                    | **deleted**（E）                                        |

- 另：`.nop-code-editor:not([data-has-toolbar]) > [data-slot='code-editor-toolbar']` 为 WI13 清单外的同族 styles.css 规则，keep（`flux-code-editor` 设置 `data-has-toolbar`，补偿真实存在）。
- WI14 pilot keep-registered 复核：`replica-pilot-contract-registry.ts` 未变（32 light-isolation token、98 control-skin selector），WI15 探针未发现越界漂移 → 保持登记。

## 5. Token / `!important` before → after 汇总

| 指标                                | before | after | 说明                                                        |
| ----------------------------------- | -----: | ----: | ----------------------------------------------------------- |
| in-scope `!important` 声明          |     26 |     9 | 17 转普通（5 回退、4 保留登记）                             |
| in-scope `!important` 文本命中      |     29 |    12 | 9 声明 + 3 注释引用；replication 7 行、theme-utilities 2 行 |
| global `:root` 品牌/页族 token 声明 |     17 |    17 | 未新增、未扩散（registry 冻结）                             |
| 页面 scope 共享 base token 声明     |    103 |    89 | 14 条 cal dark `.cal-dialog` 随 duplicate-scope 合并删除    |
| `.xx-dialog` token 块               |      7 |     0 | 全部合并                                                    |
| 重复 scope token 块                 |      1 |     0 | cal dark dialog                                             |

## 6. Computed probe

### 6.1 方法

- Node driver `_tmp/wi15/probe-driver.mjs`（WI13/WI14 先例：`@nop-chaos/flux-test-server` 的 `launchBrowser` 真实 Chrome + CDP），对运行中的 fresh playground dev server `http://127.0.0.1:4327`。
- **递归闭合规则→subject 矩阵**：逐文件递归 at-rule（`@media`/`@container`/`@supports`/`@layer`）；`@keyframes` 内层块按非 style 规则（opaque）处理；每条 selector alternative 去状态伪类后真实查询。状态从 selector 推导：`:hover`/`:focus`/`:focus-visible`/`:focus-within`/`:active`/`:disabled`/`:checked`/`[data-*]` 等，可强制状态经 CDP `CSS.forcePseudoState`，`::before`/`::after`/`::-webkit-scrollbar*` 等按伪元素读取；`[data-mode='dark']` 由属性轨采集；max-width media 由 desktop/mobile 双视口覆盖；`@container` 由 mobile 视口触发；`prefers-color-scheme`、`hover:hover`、`@supports not backdrop-filter` 不可 emulated → **not-probe-covered**，仅做规则身份静态证明（不证 media 下级联等价）。
- **显式 custom-property 清单（闭合）**：被探测文件声明的全部名字 ∪ 全部被消费名字 = **345**（before；after 342，因删除的 `.dark` 规则是 `--chart-2/3/4` 的唯一 in-scope 消费者；这 3 个属性在 compare 中记为 out-of-closed-set，值继承自 theme-tokens 未变）。
- **稳定排序**：context 按 route 顺序，element 按 document order + domPath，属性名排序；capture key = `context|domPath|pseudo`。
- **runId/sourceHash/dataHash**：`sourceHash` recipe = 排序 repo-relative 路径；逐文件 `path + "\0" + content`；`"\n"` 连接；UTF-8 sha256。输入 = 12 个 in-scope 源 CSS + 72 个页面 schema JSON + 3 个 probe spec 文件 + mount（本次使用真实路由，无临时 mount → 空）。`dataHash = sha256(JSON.stringify(排序后 data))`。
- 固定时钟 `2026-06-30T00:00:00Z`、视口 1440×900 / 375×667、每 route 等待 DOM 元素数连续 4 次稳定。
- 补充 synthetic subject pass：live 矩阵中 0 subject 的 alternative 在真实页面内构造最小 DOM fixture（`[data-wi15-fixture]` 标记，采集后移除），逐条断言 `element.matches(base)`；`.dark` 触发规则不构造 fixture（否则会伪造 app 永不产生的触发条件），记为 not-probe-covered + 静态证明。

### 6.2 结果

| 项                                              | before                                                                                                                                                                                                                     | after                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| runId                                           | `wi15-probe-before-2026-12-19T07-55-10-373Z`                                                                                                                                                                               | `wi15-probe-after-2026-12-19T08-29-20-048Z`                        |
| sourceHash（CSS-only，payload 内）              | `dd2f271782a77878b4d5905d334793d8b81c4d8bcac719a61fb21c71c5f0fc4f`                                                                                                                                                         | `90e026d85bc235ebcbb40125456920669b52f2135b1e21bd9360110ba9e7053b` |
| sourceHash（完整 recipe，HEAD CSS vs worktree） | `2ced2b6b9854c481bbf2da2efe255dc8e02a7f798088b2421bf8c9f63a6b3c65`（as-of-capture；`_tmp/wi15/routes.mjs` 于 16:22 修改后不可复算，按当前 spec 重算为 `d476ddc9ab8e2b67dc028190ad59fe34bd5e294a5a3f6994345ccc493fad25f1`） | `6c0e4ace5ee469f99ef44e0e85f909ed2dd01d455c0ff16fa340be7139eb70d4` |
| dataHash                                        | `191041d4289982b511dee77e2717fcabe752c2229df19e2eac3b26a544fd66af`                                                                                                                                                         | `e6f127cce9e03ccf2346186e12ae84d3e8c6d10c94d528e4a65137f348daf359` |
| contexts                                        | 156（52 routes × 3；dashboard 补充于 after）                                                                                                                                                                               | 159（53 routes × 3）                                               |
| matrix                                          | 1354 alternatives / 12 files / 345 custom props                                                                                                                                                                            | 1312 alternatives / 12 files / 342 custom props                    |
| forced states / overlays                        | 367 / 51                                                                                                                                                                                                                   | 367 / 51                                                           |

- **覆盖**：before live 889 alternatives + synthetic 460 + dead-dark 5（静态证明）= 1354（迁移后 1312 = −42：7 dialog alternatives + 28 删除规则 + 6 `.dark .json-viewer` + 1 bisheng 重复）；synthetic 100% `matches()` 断言通过。after live + synthetic 同样闭合，缺失项仅为被批准的 7 个 dialog token alternative 与 28 条被删规则。
- **对比**（before vs final after，含 synthetic 与真实 overlay）：`comparedElements` 6,922；`comparedProps` 1,138 个差异全部为已批准项；`approved` 1,230；**`unapprovedDiffs` 0**；`formattingEquivalent` 0；`outOfClosedSet` 23,265（`--chart-2/3/4` × 元素，见 §6.1）；`missingCaptures` 1（§6.4）。
- 具名批准分组：A1 `.adp-dialog` 4、A2 `.cal-dialog` 4、A3 `.ln-dialog` 1,060、A4 `.pih-dialog` 2、A5 `.st-dialog` 82；E（28 条删除规则）与 D-dash（dashboard 路由补充探针）。批准差异的 summary 记录在 `_tmp/wi15/compare-final4.json`（该文件仅含 summary + approvedHits 分组计数，逐项 key/property/before/after 列表需重跑 compare 才生成）（gitignored 证据）。
- **时序披露**：after probe 之后仅有一次 bisheng prettier 空白格式化（`bs-debug-flow` 删除后的空行），规则身份与声明 token 序列不变；未重跑探针。

### 6.3 补充探针（dashboard 与回退后复验）

- `#/complex-pages/dashboard` 加入 route 面后，before/after 各 3 上下文：唯一差异为 transition 中间值（`color` 差 1–4 RGB、`transform -1.99505px/-2px`、`box-shadow` 插值）。对同一 after 源连续两次采集复现同样的 5 条差异 → **run-to-run 非确定性**（transition 插值），不是声明变更。
- 5 条 `!important` 回退后，对 `mes-andon-material`/`wms-pda-receiving` 重采 6 上下文：0 未批准差异。

### 6.4 覆盖限制

- 1 个 missing capture：`dashboard-demo|dark|desktop` 的 json-view 元素。删除的 `.dark .json-viewer` 规则只在探针自行注入的 `.dark` 类下才可能匹配（app 不产生该类）；该元素重渲染后 domPath 不可解析。其余同族 subject 0 差异，且规则删除本身有静态证明。
- 探针只覆盖每条规则匹配到的 subject（每 alternative 最多 6 个）与已打开 overlay 子树；不覆盖整棵 DOM。
- `@supports not (backdrop-filter: …)` 分支、`hover: none` 分支、`prefers-color-scheme` 分支不可 emulated → not-probe-covered（规则身份静态证明）。`deepseek-replica.css:1189` 的 `prefers-color-scheme` 为第二 dark 触发；按 Dark Mode Contract（data-mode 才是触发）裁决为不迁移、登记给 WI16，不改其规则。
- `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` 无 live matrix subject（仅打开态存在），由 51 次真实 overlay capture 证明其 computed 覆盖生效。

## 7. 视觉分类与重基线

fresh playground dev server `http://127.0.0.1:4327`（本 worktree 新起，非共享 stale 端口）。最终源码上 `--visual compare`（阈值未改：visual threshold 0.1 / maxDiffRatio 0.0001）：

| suite                     | runId                                              | exit | 结果               |
| ------------------------- | -------------------------------------------------- | ---: | ------------------ |
| `style-system-baseline`   | `2026-12-19T08-44-04-604Z-airtable-replica-visual` |    0 | 1 passed（33 tag） |
| `airtable-replica-visual` | 同上                                               |    0 | 1 passed（3 tag）  |

- **分类：无变化**。36 个 tag（style 33 + airtable 3）全部通过 compare（阈值内；scheduling-gantt diffRatio=0.00009336 < 0.0001；results.json 记录逐 tag assertion，与 runner exit 0 一致） → 无“已批准提升”、无 AA 等价项、无“回退修复”项；因此**未重基线**，不存在旧/新 sha256，`docs/testing/e2e-baseline-ledger.md` 未改，`tests/e2e/__snapshots__/visual/**` 无 PNG 改动。
- 一次早先的 style spec run（`2026-12-19T08-42-52-839Z-style-system-baseline`）因默认 30s spec timeout 失败（spec 需约 42s）；加大 `--timeout 180000` 后 exit 0。首轮误用不存在的 `--reporter terminal` 使 CLI 在运行成功后以 exit 2 退出（reporter 解析错误，非测试失败）→ 最终以 `--reporter list` 重跑取得干净 exit 0。
- 无 pixel tag 的 route（全部 business-replication 与设计器 route、dashboard 等）为 **computed-only + WI16 handoff**（DOM gate 禁止新增 visual site；本 WI 未改 e2e spec）。

## 8. 契约与测试

- 新增固定路径契约 `apps/playground/src/complex-pages/__tests__/replica-remaining-contract.test.ts`（12 tests）+ `…-helpers.ts` + `…-registry.ts`（均 <500 行）：
  - 8 个页面 CSS 存在且声明登记 root class；
  - 无 `.xx-dialog` token 块重复 `.xx-root`；
  - 页面 scope 共享 token 声明 == registry（逐 selector/token，89 条）；
  - `!important` 多重集 == registry（9 条）且总数 ≤ 冻结值；
  - `replication.css` global `:root` token == registry（11 names / 17 declarations）；
  - overlay 覆盖 == registry（2 条）；
  - `@layer utilities` 词汇 == registry（44 项）；
  - control-skin selector 预算逐页 only-decrease（count + sorted multiset sha256）；
  - 已删壳层规则不得回流、有消费者的零 subject 规则保持存在；
  - 每个 detector 有真实负例 fixture（重复 dialog token 块、未登记 shared token、important 回流、global 品牌 token、未登记 overlay、新 utility）；
  - registry 无 module 顶层可变状态（无 `let/var`、无 `new Set/Map`、无 `.push`）。
- 既有测试等义更新：**无需**。`replication-canvas-css.test.ts`、`deepseek-harness-console-css.test.ts`、`arm8-r3-uiux-p1-fixes.test.tsx` 等的 source-text 断言未被本次改动破坏。
- 定向：`pnpm --filter @nop-chaos/flux-playground exec vitest run src/complex-pages/__tests__/replica-remaining-contract.test.ts` → 12 passed。

## 9. 完整验证

| key              | 命令                                                                                                                | exit | 证据                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- | ---: | ---------------------------------------------------------------------------------------------------- |
| plan-status      | `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md` |    0 | receipt integrity PASS；仅剩独立 closure acceptance（`## Closure` 按交付规则留空）                   |
| typecheck        | `pnpm typecheck`                                                                                                    |    0 | turbo 49/49 tasks                                                                                    |
| build            | `pnpm build`                                                                                                        |    0 | turbo 49/49 tasks                                                                                    |
| lint             | `pnpm lint`                                                                                                         |    0 | turbo 49/49 tasks                                                                                    |
| test             | `pnpm test`                                                                                                         |    0 | turbo 93/93 tasks；2,199 test files / 18,863 tests passed / 0 failed（一次 full run，无 flake 复跑） |
| check            | `pnpm check`                                                                                                        |    0 | 88 个 check 脚本全部通过（含 knip/scanner/duplicates/ratchet/DOM gate）                              |
| style-ratchet    | `node scripts/check-style-system-ratchet.mjs`（+`--json`）                                                          |    0 | `1562/23/34/1862/2565/0/0`                                                                           |
| baseline-compare | `flux-test --spec style-system-baseline --spec airtable-replica-visual --visual compare`                            |    0 | run `2026-12-19T08-44-04-604Z-airtable-replica-visual`；2 passed / 0 failed；阈值未改；无重基线      |

## 10. WI16 / WI17 handoff

- **WI16（最终视觉验收/重基线）**：`[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` 覆盖（owner 转移至 WI16）、无 pixel tag 的 route（全部 business-replication 与设计器 route 仅 computed 证据）、transition 插值的视觉噪声。
- **WI17（词汇收口/ratchet 硬门禁）**：`@layer utilities` 词汇中 0 消费者的 10 项（`theme-card`、`nop-glass-card-glow`、`stack-md`、`hstack`、`hstack-xs`、`hstack-md`、`hstack-lg`、`col-span-3`、`dt-node-badge`、`react-flow__controls`〔vendor 运行时类〕）、仍被 schema 消费的 utilities、`--repl-*` global token 家族。
- **keep-registered 残余**：9 条 `!important`、89 条页面共享 token、11 个 global repl token、2 条 overlay 覆盖、44 项 utilities 词汇。
- **无未登记 in-scope 剩余项**：所有 41 条 WI13/WI14 handoff 输入（flow-designer-nodes 21、theme-utilities 6、styles.css 14）均在 §4 / registry 中有 disposition。

## 11. 偏差、残余风险与未触碰

- **偏差**：
  - `sourceHash` 在 payload 内为 CSS-only 子集；完整 recipe（+ schema + probe spec）的值在 §6.2 以 HEAD/worktree 内容重算，二者都记录。
  - `--chart-2/3/4` 因删除的 `.dark` 规则是唯一 in-scope 消费者而退出闭合集；值为 theme-tokens 继承值，未变。
  - after probe 之后仅一次 prettier 空白格式化（bisheng）。
  - 补充 dashboard route 的 before/after 为 mini run，不在主 before payload 内。
- **残余风险**：探针基于当前 route 的 DOM/状态；未来新增使用同一 `xx-*`/`repl-*` 类的页面可能引入新的级联竞争（契约测试只锁 selector/token/important 集合，不锁运行时）。light-isolation 是 light-only 复刻的显式选择。
- **未触碰**：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它会话源文件、`_tmp/`、`tests/e2e/artifacts/`、roadmap、Draft Review Record/Closure。未 stage/commit。
- **record-note**：无新增 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（light-only 隔离、portal 继承、层契约已在既有 owner docs 覆盖）。

## 11b. 交互 spec 对照（closure audit 后补）

- WI15 树 run `2026-12-19T09-20-09-243Z-antdpro-replica-interactions`：landing-bisheng passed；antdpro/cal/linear/stripe failed。
- HEAD CSS control run `2026-12-19T09-21-20-858Z-antdpro-replica-interactions`（stash 8 个 WI15 CSS 后对 4 个失败 spec 重跑（control 4 spec，WI15 run 5 spec））：0 passed / 4 failed，错误签名逐条相同且四个 failed.png 字节相同。
- 结论：4 个交互 spec 为 HEAD 既有红，不归 WI15；landing-bisheng exit0。
