# Deep Audit 2026-12-16 21:37（代码健康深审计：设计坏味 / 性能热点 / 可读性）

> Status: final（执行回填见文末 §6）

> Date: 2026-12-16
> Method: 3 个独立 fresh Explore 子代理并行审计（核心链路坏味 / renderer+ui 层契约与坏味 / 性能热点）+ 静态扫描基线对照 + 既往深审计（`docs/audits/deep-audit-2026-10-31.md`，plans 820-825 已收口）去重 + live 甄别
> Scope: packages/flux-{core,formula,compiler,action-core,runtime,react}、flux-renderers-\*（basic/form/form-advanced/data/mobile/content/layout/scheduling/ai）、ui、designer 族（轻扫）、apps/playground（轻扫）
> 范围口径：用户选定「均衡」（安全机械收缩 + 定向性能 + 适度拆分）；执行计划 `docs/plans/2026-12-16-code-health-wave-1-plan.md`
> 工作区口径：审计会话启动时存在并行会话 WIP（calendar week-grid / performance-table / flux-renderers-form form.tsx / complex-page schemas），本报告全部发现已逐一排除这些在飞文件；审计收尾时该批 WIP 已由归属会话提交（工作区仅剩 `.zcode/` 未跟踪），排除裁定维持有效（候选清单本就不含这些文件）。

## 0. 门禁基线（2026-12-16 口径，`scripts/baselines/`）

| 扫描器                               | 登记                                                           | 说明                                                                                |
| ------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| find-react19-optimization-candidates | 624                                                            | 10-31 深审 651 → 现值；compiler 已全仓启用（bail ledger 仅 4 处），手写 memo 属死重 |
| find-performance-suspects            | 136                                                            | 本轮新发现均不在此清单内（结构性热点为主）                                          |
| find-as-any-casts                    | 31                                                             | 产品码在六核心包内仅剩 1 处（fields.ts:90），其余为 demo 页登记面                   |
| duplicates-baseline                  | 581 clones / 2.38%                                             | 阈值 3%                                                                             |
| knip                                 | 313 files / 366 exports / 588 types                            | 已登记死代码面                                                                      |
| oversized-code-files                 | warn 500 / error 700                                           | 豁免外无 >700 文件；500-700 warn 带 ~45 文件                                        |
| async-without-failure-path           | 513（demo 页为主）/ styling 250 / console 33 / compiler-bail 4 | —                                                                                   |

## 1. P0 — 高价值热点（含实证热路径）

| #   | 发现                                                                                                                                                                                            | 证据                                                                                                                                                                 | 处置归属                                                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | 表格关闭分页且未显式 `virtualThreshold` 时无界渲染全部行                                                                                                                                        | `flux-renderers-data/src/table-renderer.tsx:458-461`、`table-body-rows.tsx:281-357`（NonVirtualBody 全量挂载）；表格虚拟化契约的默认值即"无界"                       | **Deferred（行为变更，需产品裁决默认阈值）**                                                                                                                                          |
| R1  | flux-bundle 分发产物未启用 React Compiler（playground 已启用且 workspace 别名使全部包源过 compiler），行级/项级 memo 保护在 npm 消费面全部失效——perf 文档 locality 门禁依赖的恰是 compiler 效果 | `packages/flux-bundle/vite.config.ts:36`（仅 `react()`）vs `apps/playground/vite.config.ts:36`（reactCompilerPreset target 19）；无任何文档声明"宿主须自配 compiler" | **本轮纳入**（Phase 5）                                                                                                                                                               |
| F1  | 表达式求值热循环：每叶节点分配 `createScopeDependencyCollector()` + Set + 排序数组（`paths: Array.from(paths).sort()`）                                                                         | `flux-formula/src/evaluate.ts:92`、`scope.ts:60`                                                                                                                     | **Deferred → roadmap FW-3（求值分配）**：`docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md` Non-Goals 明列 FW-3 为 roadmap 后续项；按「在先计划优先」不移交本轮执行 |
| F2  | 每次解析重执行全部编译表达式，投影依赖（`projectDependencies()`）已产出但未用于脏检查                                                                                                           | `evaluate.ts:96-99`、`flux-runtime/src/node-runtime.ts:303-308`                                                                                                      | **Deferred → FW-2 所有权域**（订阅/解析热路径归 `2026-12-09-fwp1` plan）                                                                                                              |
| F3  | `getNodeResolution` 闭包每渲染重建击穿 with-selector memo，无 store 变化的纯 re-render 也全量重解析 props/meta                                                                                  | `flux-react/src/node-renderer-resolved.tsx:103-131`                                                                                                                  | **Deferred → FW-2**：其 revision 门控（lastChange 未变返回缓存 resolved 值）在结构上吸收本项收益；该文件同属 FW-1 订阅迁移改造面，避免双重所有权与基线污染                            |
| O1  | `checkableWhen` 在任意行变更后对全部行重评估（memo deps 含 `normalizedRows`）                                                                                                                   | `flux-renderers-data/src/table-renderer/use-table-selection.ts:148-192`                                                                                              | **本轮纳入**（Phase 3；renderer 层，FW roadmap 无归属）                                                                                                                               |
| F6  | scope-debug 展开时每 tick 对整个可见 scope 做 sanitize + pretty JSON.stringify；`dataPaths` 只过滤订阅不过滤序列化                                                                              | `flux-renderers-basic/src/scope-debug.tsx:97-101`                                                                                                                    | **本轮纳入**（Phase 3）                                                                                                                                                               |
| S2  | 数组字段 item 投影 store 被父 store 任意写唤醒，每次通知逐 item 全量投影重建后靠 selector 丢引用                                                                                                | `flux-runtime/src/projected-scope-store.ts:47-49`、`flux-react/src/hook-subscriptions.ts:199-210`；perf 设计文档 :259-276 已自认 Phase-5 缺口                        | **Deferred → FW-1（既列缺口的所有权 plan，draft 待执行）**                                                                                                                            |
| M1  | scheduling 族实现（gantt grid/kanban board/barcode-input）静态导入进 flux-bundle main chunk（无 scheduling manualChunk；重外部库族已有 lazy 边界，本族无）                                      | `flux-bundle/src/index.tsx:9-20,41-59`、`scheduling-renderer-definitions*.ts:4-5`                                                                                    | **本轮纳入**（Phase 5，chunk 切分零行为）                                                                                                                                             |

已验证干净（不再列项）：公式编译缓存 LRU 1024 + epoch 失效、parsePath LRU、行 scope 缓存卸载清理、快照注册表 deferred dispose、14 处 observer 全部 disconnect、timer/listener 清理合规、getSnapshot 稳定性、memo 链（NodeRenderer/Resolved memo、ambient/provider 值 memo、node.id 键）。

## 2. P1 — 结构坏味 / 契约违规 / 重复族

### 2.1 styling 契约违规（layout 族渲染器携带视觉 chrome，marker-only 契约）

| #    | 位置                                                                  | 违规                                                                                                                                                                                                                                                                                      |
| ---- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-1 | `flux-renderers-layout/src/collapse-renderer.tsx:185`                 | 触发器全套视觉类（flex/rounded/border/px/py/text/hover:bg-muted + `isOpen && 'bg-muted'` 状态即类）                                                                                                                                                                                       |
| SC-2 | `collapse-renderer.tsx:212`                                           | `collapse-content` 槽内匿名包裹 div 带 `px-4 py-3 text-sm`（平铺契约 + 硬编码双违规）                                                                                                                                                                                                     |
| SC-3 | `flux-renderers-basic/src/page.tsx:152`                               | page-remark 触发器视觉类（已有 `data-slot='page-remark'` 可挂 CSS）                                                                                                                                                                                                                       |
| SC-4 | `page.tsx:244-246`                                                    | aside resize handle 视觉 chrome                                                                                                                                                                                                                                                           |
| SC-5 | `flux-renderers-layout/src/steps-renderer.tsx:123`                    | `nop-steps-indicator` 私有区域类与既有 `data-slot='steps-indicator'` 平行                                                                                                                                                                                                                 |
| SC-6 | `wizard-step-nav.tsx:119,156` + `wizard-step-body.tsx:59`             | `nop-wizard__step-nav-item` / `nop-wizard__step-body` BEM 风格内部区域类（红线"禁 BEM"）；全仓零 CSS/test/e2e 引用，但为 `find-missing-renderer-markers` 承载 literal（GV-3 登记，scanner-baselines.json:66）——处置须改名非 BEM marker 而非删除 + 描述槽 `text-xs font-normal opacity-70` |
| SC-7 | `flux-renderers-content/src/diff-view/components/diff-line.tsx:63,82` | 插值修饰类 `nop-diff-line-${type}` / `-clickable` 与既有 `data-diff-type` 状态通道重复                                                                                                                                                                                                    |

合规验证：container/flex/page root/grid/steps root/resizable/tabs affordance/dropdown-button/command-palette 均为 marker-only 或 widget 类；flow-designer 渲染器无节点视觉硬编码；raw-control 元素与登记豁免逐文件一致（无超限）。

### 2.2 重复族

| #     | 族                                | 成员                                                                                                                                                                                                                                                   | 处置                                                                                                   |
| ----- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| DUP-1 | 分页条三胞胎                      | `flux-renderers-data/src/pagination-renderer.tsx:194-321`、`table-renderer/table-pagination-bar.tsx:45-163`（~110 行近重复 ui-Pagination 窗口 JSX）、`crud-list-pagination.tsx`；窗口算法已共享 `pagination-window.ts`；styling 文档已自认"三条分页栏" | **本轮纳入**：抽共享 `PaginationBar`                                                                   |
| DUP-2 | 依赖校验失败发布器                | `flux-runtime/src/form-runtime-owner.ts:451` 与 `:497` 两处 catch 构建 ~15 行完全相同的错误对象（`rule:'async'` / `sourceKind:'form'`）                                                                                                                | **本轮纳入**：抽 `pushDependentValidationFailure`（潜在漂移 bug）                                      |
| DUP-3 | isPlainRecord/isPlainObject ×4    | `flux-compiler/src/schema-compiler/node-compiler-helpers.ts:162`、`flux-runtime/src/form-component-handle.ts:11`、`flux-runtime/src/plugins/xui-roles-plugin.ts:23` vs `flux-core/src/utils/object.ts` 已导出                                          | **本轮纳入**：归并 core                                                                                |
| DUP-4 | shallowEqual 族                   | `flux-react/src/status-path.ts:10` `shallowEqualSummary` ≈ core `shallowEqualRecords`；`hook-subscriptions.ts` 表单域变体为领域特化（保留）                                                                                                            | **本轮纳入**（仅 summary 一处）                                                                        |
| DUP-5 | composeAbortSignals 同名异签名    | `flux-core/src/utils/abort-signals.ts:54`（返回 {signal,cleanup}）vs `flux-runtime/src/abort-signal-helpers.ts:16`（裸 signal）                                                                                                                        | **本轮纳入**：runtime 侧改名消歧                                                                       |
| DUP-6 | 指针拖拽调宽 ×4                   | `page.tsx:198-256` / `use-column-resize.ts`（560）/ `use-kanban-column-resize.ts` / `resizable-renderer.tsx`（ui 包装）                                                                                                                                | **Deferred**：三处语义不同（pointer-capture vs document-listener、表格含键盘路径），中高风险需独立节奏 |
| DUP-7 | clipboard ×2 / mobile 手势骨架 ×2 | `copy-to-clipboard.ts` vs `flux-renderers-ai/clipboard.ts`；`floating-bubble.tsx` vs `floating-panel.tsx`                                                                                                                                              | **Deferred**（价值/风险比低）                                                                          |

### 2.3 魔法串与死代码

- **XUI**：`'xui:actions'` 裸串 11 处、`'xui:imports'` 裸串 6 处（flux-compiler），两段相同 4 行 record 守卫（`shape-validation-analyze.ts:362-365` vs `node-compiler.ts:97-100`）；注意与 `flux-core` `XUI_ACTIONS_NAMESPACE='__xui_actions__'`（常量已存在）是两回事 → 本轮加 schema-key 常量 + 共享读取 helper。
- **死导出**：`flux-react createAutoRendererComponent`（`auto-renderer.tsx:23`，仓内唯一消费者是其自身测试）；`assertRendererRootAnchors`（仅测试消费，测试工具在稳定 barrel）；`flux-runtime/src/error-utils.ts` 整文件单行转发 + action-core 二次转发；blob-download 族 5 个 barrel 导出仓内零外部消费（`kanban-export.ts:60` 为本地自有实现非 barrel 消费者）。
- **test-support 计入产品门禁**：`flux-compiler/src/schema-compiler-prop-coverage.test-support.ts` 636 行，仅 2 个同包测试消费 → 迁 `__tests__` 位。
- **产品码 as-any 最后 1 处**：`flux-compiler/src/schema-compiler/fields.ts:90`（D3 收尾）。
- knip 已登记残留（isCompiledActionProgram、MAX_ACTION_COMPILE_DEPTH、DEFAULT_FIELD_RULES 等，`knip-baseline.json:379-401`）继续登记（不在本轮扩大）。

### 2.4 god files（warn 带最差接缝，本轮只拆接缝最清晰、测试网最厚的 4 个）

| 文件                                                          | 行数          | 拆分方向                                                                                                |
| ------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| `flux-renderers-form-advanced/src/picker-renderer.tsx`        | 691           | → `picker-popup-panel.tsx` + `picker-template.ts`                                                       |
| `flux-renderers-form-advanced/src/upload-field.tsx`           | 685           | → `upload-errors.ts` + `upload-capabilities.ts`                                                         |
| `flux-renderers-data/src/table-renderer/table-header-row.tsx` | 698           | → `nested-table-head.tsx`                                                                               |
| `flux-runtime/src/form-runtime-owner.ts`                      | 735（豁免中） | 失败发布器合并 + validateForm/validateSubtree → `form-runtime-owner-traversal.ts`（拆后 <700 可撤豁免） |

其余 warn 带与拆分方向（`action-adapter.ts` 657 单函数 608 行、`request-runtime.ts` 5 个近义词导出名、`schema-renderer.tsx` 360 行组件工厂、`render-nodes.tsx` 双缓存、designer 族 page-renderer/core.ts 等）登记为候选，本轮不动（Deferred，接缝风险或 FW 归属）。

### 2.5 react19 冗余 memoization

已登记 624 处（compiler 启用后手写 useMemo/useCallback/derived-state-in-effect 死重）。本轮做有界批量收缩（目标 ~40-60 处：排除 4 个 bail 文件、kanban dnd / 虚拟化 / 在飞文件，选择机械面），其余分批后续轮次（D2 既定队列）。

## 3. P2 — 可读性 / 卫生 / 文档漂移

- 命名雾：`request-runtime.ts` prepare/materialize/finalize ×5 近义词导出（+ executeRequestWithControl/executeApiSchema/createApiRequestExecutor）→ Deferred（重命名需核 barrel 消费面）。
- 超长函数登记：`createActionRuntimeAdapter` ~608 行、`NodeRendererResolved` ~460、`registerReaction` ~405、`createSchemaRenderer` ~360 等（归 2.4 Deferred 拆分候选）。
- 文档漂移 3 处（本轮修）：`docs/architecture/flux-core.md:36` RendererBinding 归属写成 flux-react（实主 `@nop-chaos/flux-react-bindings`）；`flux-runtime-module-boundaries.md:385-388` form-store 职责行（page/surface store 已迁出）；`styling-system.md` 组件清单缺 color-picker/rating/direction/dirty-close-guard/scroll-mask + `@nop-chaos/ui/chart` 子路径。
- 边界观察（登记不改）：`flux-react-bindings` 被 flux-runtime 60 处导入（契约包下位合法，命名读似上位）；`flux-core` 3 个已注册活环（deps-baseline ratchet，类型下沉 Deferred）；`contract-honesty.ts`（静态分析工具居于 foundation 包，长期归属候选）。

## 4. 归因与范围裁定记录

1. **FW 计划协调（本审计新增裁定）**：`docs/plans/2026-12-09-fwp1-subscription-resolution-hotpath-plan.md`（draft，flux-runtime-performance FW-1/FW-2）已拥有订阅唤醒 O(1) 化与快照免重算所有权，Non-Goals 明列 FW-3 求值分配 / FW-4 bundle 懒化为 roadmap 后续项。故本审计将 F1→FW-3、F2/F3→FW-2、S2→FW-1 作**后继所有权移交**（Deferred with successor），O1/F6（renderer 层，FW 无归属）保留本轮。依据 Backlog Selection Rule「在先计划优先」+ 避免对同一热文件的双重所有权与基准污染。
2. 10-31 深审 Deferred 表（E1/E4/D2/D4/C4/B7/E3/E10）状态不变；D2 由本 wave 启动首批收缩；D4 calendar/gantt 克隆族继续 Deferred（且 calendar 属刚收口的 week-grid 工作流，冷却期不动）。
3. 与 820-825 已收口项零重叠；与 822 死代码收缩队列衔接（knip 残留继续登记）。

## 5. 执行映射

纳入项全部落入 `docs/plans/2026-12-16-code-health-wave-1-plan.md` 五个 Phase（1 机械收缩 / 2 styling 契约 / 3 性能热点 O1+F6 / 4 拆分去重 / 5 bundle+文档+基线收口）。Deferred 项见该计划 `## Deferred But Adjudicated`（每项带复开条件/后继指针）。

## 6. 执行回填（2026-12-17，plan docs/plans/2026-12-16-code-health-wave-1-plan.md 五 Phase 落地终态）

| 项                 | 终态                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XUI 魔法串         | 常量化落地（`xui-schema-keys.ts`：`XUI_ACTIONS_KEY`/`XUI_IMPORTS_KEY` + `readXuiActionsRecord`），裸串键访问清零（prose 文案保留）；flux-compiler 598 绿                                                      |
| test-support 门禁  | 拆为 `__tests__/` 双半体（285+354 行），原 636 行文件删除；oversized 计数同步缩                                                                                                                               |
| as-any 收尾        | fields.ts buildMetaProgram 改字面量槽位分支 + 泛型 compileMetaSlot 收口；基线 31→30                                                                                                                           |
| wizard BEM         | 改名 `nop-wizard-step-*`（GV-3 承载 literal 保 scanner）；layout 177 绿                                                                                                                                       |
| util 归并          | isPlainRecord 归并（compiler 4 点 isPlainObject / runtime 2 点 isRecord）；shallowEqualSummary 复用 core + 防抛守卫；runtime composeAbortSignals 改名 composeManagedAbortSignal                               |
| 死导出             | createAutoRendererComponent 删除（测试裁剪保 3 用例）；assertRendererRootAnchors→/test-support 子路径；error-utils.ts 删除（含 action-core 二次转发）；blob-download 族收窄至 downloadBlob                    |
| styling 契约       | collapse/steps/wizard-description/page-remark+resize-handle/diff-line 全部 chrome 归包 CSS（data-slot/data-open/data-aside-position/data-clickable 通道）；layout ratchet collapse 5→0、wizard-step-nav 14→13 |
| F6                 | scope-debug dataPaths 投影（getIn）+ 判别钉子；basic 555 绿                                                                                                                                                   |
| O1                 | 尝试后回退——per-record 缓存被 3 契约测试证伪（scope 阶段切换判定不稳）→ Deferred（FW 族依赖投影为复开条件）                                                                                                   |
| react19            | 净收缩 6（quick-edit 字段回调族）；基线 624→618。gantt 7 / picker 14 按实证恢复（deps 链 lint / OOM 对照实验 / store-creator 身份）——GV-3 承载类检查清单登记                                                  |
| form-runtime-owner | context seam 抽取（traversal 426 行 + owner 399 行），DUP-2 失败发布器合并为 pushDependentValidationFailure；735 行豁免条目撤除；boundaries doc 补条目                                                        |
| 拆分               | upload-field 685→617+upload-errors 70；picker/table-header-row/PaginationBar 按证据裁定 Deferred（OOM 敏感性 / 共享 helper 双侧消费 / 行为面收敛）                                                            |
| bundle             | reactCompilerPreset 启用（jsBytes +8.2%/tarball +13.1%，基线带注记上调）+ scheduling manualChunk 823KB；pack 门 + 14 测试绿                                                                                   |
| 文档               | flux-core.md RendererBinding 归属 / module-boundaries form-store 职责 + traversal 条目 + error-utils 锚点 / styling-system 组件清单（+chart 子路径）                                                          |
| 基线回写           | react19 624→618、as-any 31→30、styling 250→248、duplicates 581→572、knip +2（spec-loader，归因 03014e298 交付方）、discover/async +2（flux-test-server，HEAD 归因重登记）、bundle-size 带注记上调             |
