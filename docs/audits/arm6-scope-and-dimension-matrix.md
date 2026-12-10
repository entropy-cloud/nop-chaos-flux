# arm6 Scope And Dimension Matrix（Audit Remediation Round 6）

> 创建：2026-12-04 · 所属：`docs/backlog/audit-remediation-r6-roadmap.md`
> 基线 HEAD：`90e392a9b`（`test(flux-test-server): adapt launcher-profile-cleanup test to P3 managed profile dir after sync merge`）
> 前序：arm1（2026-08）→ arm2（2026-10-24）→ arm3（2026-12-01 收官）→ arm4（2026-12-03 收官）→ arm5（2026-12-03 收官，提交 `d3fe7a5ce`）。

## 1. 全仓包簇与 22 个未走查复杂页面映射（47 包 + 22 页）

| 簇                                     | 覆盖包 / 页面                                                                                                                                                                                                                                                                                | arm5 后状态                                  | arm6 对应工作项           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------- |
| C0 门禁治红与新合入 `flux-cli-v2`      | `flux-test-driver`, `flux-test-server`, `scripts/check-flux-cli-perf-baseline.mjs`, `scripts/bench/*`（`d3fe7a5ce..90e392a9b` 新增 80 文件 / +12,434 行）+ `schema-renderer.tsx:546` raw-schema 注释滑移                                                                                     | **全新未审 + 6 项非在飞门禁红**              | `MR0.1`, `MA1.1`, `MA2.1` |
| C1 核心编译与运行时管线                | `flux-core`, `flux-formula`, `flux-compiler`, `flux-action-core`, `flux-runtime`, `flux-react`, `flux-bundle`, `flux-i18n`                                                                                                                                                                   | arm5 R7a/R7b 大改后复探边界与残留            | `MA1.2`, `MA2.1`          |
| C2 基础/表单/数据/布局/UI 套件         | `flux-renderers-basic`, `flux-renderers-form`, `flux-renderers-form-advanced`, `flux-renderers-data`, `flux-renderers-content`, `flux-renderers-layout`, `ui`, `tailwind-preset`, `theme-tokens`                                                                                             | `flux-renderers-data` 解除 WIP 避让          | `MA1.3`, `MA2.2`          |
| C3a 领域/调度/AI/移动端（9 包）        | `flux-renderers-3d`, `flux-renderers-map`, `flux-renderers-graph`, `flux-renderers-dashboard`, `flux-renderers-pivot`, `flux-renderers-industrial`, `flux-renderers-scheduling`, `flux-renderers-ai`, `flux-renderers-mobile`                                                                | arm5 修复后复杂交互与资源释放                | `MA1.4`, `MA2.2`          |
| C3b 设计器与办公套件（12 包）          | `editor-core`, `flow-designer-core`, `flow-designer-renderers`, `page-designer-core`, `page-designer-renderers`, `report-designer-core`, `report-designer-nop-report`, `report-designer-renderers`, `spreadsheet-core`, `spreadsheet-renderers`, `word-editor-core`, `word-editor-renderers` | arm5 修复后状态机/事务与文档一致             | `MA1.5`, `MA2.2`          |
| C3c 调试/打印/代码编辑器/XLang（7 包） | `nop-debugger`, `nop-debugger-ai`, `flux-print-core`, `flux-print-renderers`, `flux-code-editor`, `flux-xlang-debug`, `flux-xlang-lang`                                                                                                                                                      | arm5 修复后安全/IO 与异步边界                | `MA1.6`, `MA2.2`          |
| U1 旗舰 SaaS 复刻复杂页（6 页）        | `#/complex-pages/linear-issues`, `#/complex-pages/linear-board`, `#/complex-pages/notion-database`, `#/complex-pages/airtable-grid`, `#/complex-pages/stripe-payments`, `#/complex-pages/cal-booking`                                                                                        | arm3/arm4/arm5 未走查（notion/cal 已知失败） | `MA3.1`                   |
| U2 工作台与后台复刻页（4 页）          | `#/complex-pages/pih-workspace`, `#/complex-pages/bisheng-build`, `#/complex-pages/antdpro-dashboard`, `#/complex-pages/antdpro-form-step`                                                                                                                                                   | arm3/arm4/arm5 未走查                        | `MA3.2`                   |
| U3 企业领域复杂页（6 页）              | `#/complex-pages/mes-shopfloor-board`, `#/complex-pages/wms-wave-picking`, `#/complex-pages/crm-customer-360`, `#/complex-pages/doc-ocr-workbench`, `#/complex-pages/iot-geofence-videowall`, `#/complex-pages/approval-tasks`                                                               | arm3/arm4/arm5 未走查                        | `MA3.3`                   |
| U4 工业/性能/宿主/AI 高级页（6 页）    | `#/scada-gallery`, `#/three-industrial-demo`, `#/performance-table`, `#/report-designer-host`, `#/ai-rich-text`, `#/ai-persistence`                                                                                                                                                          | arm3/arm4/arm5 未走查                        | `MA3.4`                   |

> 注：以上 6 个代码簇显式列出并完整覆盖 `packages/` 下全部 **47 个包**（C0×2 + C1×8 + C2×9 + C3a×9 + C3b×12 + C3c×7 = 47，零通配符、零遗漏、零重叠）。

## 2. 审计维度 × Skill 矩阵

| 维度类别                       | 核心检查项                                                                                            | 选用 Skill                                                                                                         | 归属工作项                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| A. 架构与模块边界（01–03）     | 依赖图合规、循环依赖、包边界、导出面收敛、超大文件                                                    | `deep-audit-prompts.md` + `architecture-deepening-review-prompt.md`                                                | `MR0.1`, `MA1.1`–`MA1.6`          |
| B. 运行时与状态（04–08）       | 单一事实来源、响应式订阅精度、异步取消/竞态、StrictMode 生命周期、表单校验一致性                      | `deep-audit-prompts.md` + `react19-best-practices-review.md`                                                       | `MA1.1`–`MA1.6`, `MA2.1`          |
| C. 渲染器与 UI 契约（09–12）   | `RendererComponentProps`、布局 marker 纯净、无 BEM、`@nop-chaos/ui` 复用、FieldFrame/Slot 建模        | `deep-audit-prompts.md` + `check:audit-ui-consistency-gaps`                                                        | `MA1.3`, `MA1.4`, `MA1.5`         |
| D. 工程质量与测试（13–15）     | 类型安全、测试覆盖与假绿、死代码/重复代码、安全与性能红线（eval/XSS/原型污染/子进程/孤儿清理）        | `deep-audit-prompts.md` + `code-quality-audit-prompt.md` + `unit-test-logic-and-contract-coverage-audit-prompt.md` | `MR0.1`, `MA1.1`–`MA1.6`          |
| E/F. 文档一致与鲁棒性（16–20） | 文档-代码漂移、错误传播保真度、WCAG 2.2 可访问性                                                      | `deep-audit-prompts.md` + `doc-evaluation.md`                                                                      | `MA1.1`–`MA1.6`                   |
| G. 复杂交互组件正确性（21–23） | 坐标/画布定位、schema→store→DOM→事件闭环、测试假绿                                                    | `complex-component-display-operability-audit-prompt.md` + `deep-audit-prompts.md`                                  | `MA1.4`, `MA1.5`, `MA3.1`–`MA3.4` |
| 开放式对抗审查                 | 信号驱动跨边界深挖、隐含假设违背、状态机撕裂、补丁坏味类别追踪（多轮迭代至零新高价值发现）            | `open-ended-adversarial-review-prompt.md` + `workaround-code-smell-audit-prompt.md`                                | `MA2.1`, `MA2.2`                  |
| 复杂页面 UI/UX 审计（A–O）     | 交互/颜色/描边/布局/间隔/排布/一致性/设计器/弹层/过程态 + 四强制协议（P-1~P-4）+ 真机双视口双主题取证 | `ui-ux-audit-prompt.md`                                                                                            | `MA3.1`–`MA3.4`                   |

## 3. 在飞 WIP 避让表（2026-12-04 M0 实测快照，27 文件）

以下 27 个文件在 M0 启动时已存在于工作树中，归属并行会话在飞 WIP，本轮**只读不改不接管不提交**；若审计命中归入「在飞-转交」登记不立项修复：

- `docs/analysis/2026-07-27-ma43-designer-office-e2e-test-audit/04-e2e-domain-pages.md`
- `docs/architecture/styling-system.md`
- `docs/lessons/22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md`
- `docs/research/2026-11-17-flux-test-backend-design.md`
- `docs/research/2026-11-28-flux-debugger-cypress-absorption-assessment.md`
- `docs/research/2026-11-30-wt8-verdict-input.md`
- `packages/flux-runtime/src/__tests__/host-projection-scope.test.ts`
- `scripts/baselines/scanner-baselines.json`
- `tests/e2e/flux/ai-persistence.flux-spec.ts`
- `tests/e2e/flux/ai-rich-text-sender.flux-spec.ts`
- `tests/e2e/flux/calendar-interaction-state.flux-spec.ts`
- `tests/e2e/flux/crud-demo.flux-spec.ts`
- `tests/e2e/flux/diff-demo.flux-spec.ts`
- `tests/e2e/flux/flow-designer-resizable.flux-spec.ts`
- `tests/e2e/flux/flow-designer-ui.flux-spec.ts`
- `tests/e2e/flux/gantt-coverage-gaps.flux-spec.ts`
- `tests/e2e/flux/gantt-keyboard-advanced.flux-spec.ts`
- `tests/e2e/flux/kanban-demo.flux-spec.ts`
- `tests/e2e/flux/layout-family-enhancements.flux-spec.ts`
- `tests/e2e/flux/m1-responsive.flux-spec.ts`
- `tests/e2e/flux/mobile-image-signature.flux-spec.ts`
- `tests/e2e/flux/scada-demo.flux-spec.ts`
- `tests/e2e/flux/scada-edge-cases.flux-spec.ts`
- `tests/e2e/flux/scada-editor-context-menu.flux-spec.ts`
- `tests/e2e/flux/scada-editor-drag-ux.flux-spec.ts`
- `tests/e2e/flux/spreadsheet-visual-tokens.flux-spec.ts`
- `tests/e2e/flux/taskflow-io-interaction-state.flux-spec.ts`
