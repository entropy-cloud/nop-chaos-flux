# arm5 Scope And Dimension Matrix（Audit Remediation Round 5）

> 创建：2026-12-03 · 所属：`docs/backlog/audit-remediation-r5-roadmap.md`
> 基线 HEAD：`45be3204c`（`docs(mmr): M6 架构文档机制层对齐 + 漂移门禁三类检测交付`）
> 前序：arm1（2026-08）→ arm2（2026-10-24）→ arm3（2026-12-01 收官）→ arm4（2026-12-02 审计与修复完成，MV/MG 残余收口纳入本轮 `MR0.1`）。

## 1. 全仓包簇与页面映射（47 包 + 17 个未走查复杂页面）

| 簇                                 | 覆盖包 / 页面                                                                                                                                                                                                                                                                                | arm4 状态                         | arm5 对应工作项  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------- |
| C0 前序残余与静态红                | arm4 5 项 BLK 修复文件 + 6 项变红静态门禁（`scanner-baselines` / `ui-consistency` / `duplicates` / `jsdom-pragma` / `knip` / `deps`）                                                                                                                                                        | arm4 MV/MG 待闭环；6 门禁红       | `MR0.1`, `MR0.2` |
| C1 核心管线（含 mmr M5/M6 新合入） | `flux-core`, `flux-formula`（M5 合入）, `flux-compiler`（M5 合入）, `flux-action-core`, `flux-runtime`, `flux-react`, `flux-bundle`, `flux-i18n`                                                                                                                                             | formula/compiler 在 arm4 避让未审 | `MA1.1`, `MA2.1` |
| C2 领域与可视化渲染器              | `flux-renderers-3d`, `flux-renderers-map`, `flux-renderers-graph`, `flux-renderers-ai`, `flux-renderers-mobile`, `flux-renderers-scheduling`, `flux-renderers-dashboard`, `flux-renderers-pivot`, `flux-renderers-industrial`                                                                | 仅浅层抽查                        | `MA1.2`, `MA2.2` |
| C3 平台与工具链                    | `flux-test-server`, `flux-test-driver`, `flux-xlang-debug`, `flux-xlang-lang`, `flux-code-editor`, `flux-print-core`, `flux-print-renderers`, `nop-debugger`, `nop-debugger-ai`, `ui`, `tailwind-preset`, `theme-tokens`                                                                     | console/print 有新增改动面        | `MA1.3`, `MA2.2` |
| C4a 基础/表单/布局/内容渲染器      | `flux-renderers-basic`, `flux-renderers-form`, `flux-renderers-form-advanced`, `flux-renderers-data`（避让 table-renderer WIP）, `flux-renderers-content`, `flux-renderers-layout`                                                                                                           | 表单校验/Slot/测试假绿仍有盲区    | `MA1.4`, `MA2.2` |
| C4b 设计器与办公套件               | `editor-core`, `flow-designer-core`, `flow-designer-renderers`, `page-designer-core`, `page-designer-renderers`, `report-designer-core`, `report-designer-nop-report`, `report-designer-renderers`, `spreadsheet-core`, `spreadsheet-renderers`, `word-editor-core`, `word-editor-renderers` | 状态机/文档一致/测试假绿仍有盲区  | `MA1.5`, `MA2.2` |
| U1 3D / 地图 / 图谱复杂页          | `#/three-canvas-demo`, `#/three-gallery`, `#/map-demo`, `#/graph-demo`                                                                                                                                                                                                                       | arm3/arm4 未走查                  | `MA3.1`          |
| U2 AI 对话与 Agentic 复杂页        | `#/ai-conversations`, `#/ai-tools`, `#/ai-hitl`, `#/ai-widgets`                                                                                                                                                                                                                              | arm3/arm4 未走查                  | `MA3.2`          |
| U3 表单 / ERP / 开发者工作台复杂页 | `#/condition-builder-formula`, `#/input-table-erp`, `#/code-editor`, `#/xlang-debug`, `#/diff-view`                                                                                                                                                                                          | arm3/arm4 未走查                  | `MA3.3`          |
| U4 移动端综合与手势复杂页          | `#/m5-showcase`, `#/m6-gesture-lab`, `#/m8-bottom-panels`, `#/m9-image-signature`                                                                                                                                                                                                            | arm3/arm4 未走查                  | `MA3.4`          |

## 2. 审计维度 × Skill 矩阵

| 维度类别                       | 核心检查项                                                                                      | 选用 Skill                                                                                                         | 归属工作项                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| A. 架构与模块边界（01–03）     | 依赖图合规、循环依赖、包边界、导出面收敛、超大文件                                              | `deep-audit-prompts.md` + `architecture-deepening-review-prompt.md`                                                | `MR0.2`, `MA1.1`–`MA1.4`          |
| B. 运行时与状态（04–08）       | 单一事实来源、响应式订阅精度、异步取消/竞态、StrictMode 生命周期、表单校验一致性                | `deep-audit-prompts.md` + `react19-best-practices-review.md`                                                       | `MA1.1`–`MA1.4`, `MA2.1`          |
| C. 渲染器与 UI 契约（09–12）   | `RendererComponentProps`、布局 marker 纯净、无 BEM、`@nop-chaos/ui` 复用、FieldFrame/Slot 建模  | `deep-audit-prompts.md` + `check:audit-ui-consistency-gaps`                                                        | `MR0.2`, `MA1.2`, `MA1.4`         |
| D. 工程质量与测试（13–15）     | 类型安全、测试覆盖与假绿、死代码/重复代码、安全与性能红线（eval/XSS/O(n^2)）                    | `deep-audit-prompts.md` + `code-quality-audit-prompt.md` + `unit-test-logic-and-contract-coverage-audit-prompt.md` | `MR0.2`, `MA1.1`–`MA1.4`          |
| E/F. 文档一致与鲁棒性（16–20） | 文档-代码漂移、错误传播保真度、WCAG 可访问性                                                    | `deep-audit-prompts.md` + `doc-evaluation.md`                                                                      | `MA1.1`–`MA1.4`                   |
| G. 复杂交互组件正确性（21–23） | 坐标/画布定位、schema→store→DOM→事件闭环、测试假绿                                              | `complex-component-display-operability-audit-prompt.md` + `deep-audit-prompts.md`                                  | `MA1.2`, `MA1.3`, `MA3.1`–`MA3.4` |
| 开放式对抗审查                 | 信号驱动跨边界深挖、隐含假设违背、状态机撕裂、补丁坏味类别追踪（多轮迭代至零新高价值发现）      | `open-ended-adversarial-review-prompt.md` + `workaround-code-smell-audit-prompt.md`                                | `MA2.1`, `MA2.2`                  |
| 复杂页面 UI/UX 审计（A–O）     | 交互/颜色/描边/布局/间隔/排布/一致性/设计器/弹层/过程态 + 四强制协议（P-1~P-4）+ 真机程序化取证 | `ui-ux-audit-prompt.md`                                                                                            | `MA3.1`–`MA3.4`                   |

## 3. 在飞 WIP 避让表（2026-12-03 M0 实测快照）

工作树在 M0 启动时存在两类未提交变更，必须严格区分归属：

### A. 归属前序 `arm4`（由 `MR0.1` 独立复审收口，非外来 WIP）

- `apps/playground/src/pages/dashboard-demo.tsx`
- `packages/editor-core/src/editor-core.{ts,test.ts}`
- `packages/flow-designer-core/src/core/transactions.ts`、`transactions-rollback.test.ts`
- `packages/flux-action-core/src/action-dispatcher/action-execution.ts`
- `packages/flux-compiler/src/schema-compiler.ts`
- `packages/flux-core/src/{index.ts,snapshot-index.ts,snapshot-index.test.ts,types/renderer-compiler.ts}`
- `packages/flux-print-core/src/render-html.{ts,test.ts}`
- `packages/flux-print-renderers/src/print-designer-canvas.tsx`
- `packages/flux-react/src/{node-renderer-effects.ts,node-source-prop-controller.ts,schema-renderer.tsx,__tests__/node-source-prop-controller.test.ts}`
- `packages/flux-renderers-industrial/src/editor/runtime-mutators.ts`
- `packages/flux-runtime/src/runtime-factory.ts`
- `packages/flux-test-server/src/console-server.ts`
- `packages/nop-debugger/src/capture-uploader.{ts,test.ts}`
- `packages/spreadsheet-core/src/core/{sort-operations.ts,structure-operations.ts}`
- `docs/backlog/audit-remediation-r4-roadmap.md`、`docs/audits/arm4-*`、`docs/audits/2026-12-02-arm4-*`

### B. 归属并行会话在飞 WIP（**只读不改不接管不提交**；若命中缺陷登记为「在飞-转交」）

- `packages/flux-renderers-data/src/table-renderer.tsx`
- `packages/flux-renderers-data/src/table-renderer/use-table-column-layout.ts`
- `packages/flux-renderers-data/src/__tests__/table-fm0-resize-session-contract.test.tsx`
- `packages/flux-runtime/src/__tests__/host-projection-scope.test.ts`
- `docs/architecture/styling-system.md`
- `docs/lessons/22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md`
- `docs/research/2026-11-17-flux-test-backend-design.md`、`2026-11-28-flux-debugger-cypress-absorption-assessment.md`、`2026-11-30-wt8-verdict-input.md`
- `scripts/baselines/scanner-baselines.json`
- `tests/e2e/flux/*.flux-spec.ts`（19 个在飞改动 spec）
