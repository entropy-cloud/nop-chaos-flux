# 2026-12-05-gv4a-oversized-adjudication-ledger 逐文件台账表（伴随文件）

> 本文件是计划 docs/plans/2026-12-05-gv4a-oversized-adjudication-ledger-plan.md 的伴随台账，承载逐文件行；族模板、裁决准则、对账结论与 GV-4b 波次队列在计划内。
> 数据源：\_tmp/gv4a-2026-12-05/oversized-final.txt（2026-12-06 定稿 gate 输出：297 WARN / 10 ERROR / 10 豁免，gate exit 0）。
> 行数漂移注记（对照 2026-12-05 拟制快照 oversized.txt，294 WARN）：performance-table-page.tsx（691）已被并行 WIP 会话拆出清单、map-renderer.tsx（503）回落 <500；新进入：flux-test-server cli.ts（582，并行 WIP 面）、spreadsheet 两文件、performance-table schema/spec 增长——定稿清单为准。

## definitions 声明表族（11 文件）

族模板：slots-split 先例已证明声明表可机械拆（definition parts + registry 聚合），拆分有内聚收益

| 文件                                                                         | 行数 | 级别 | 裁决           | 理由摘要 | GV-4b 波次号或重开条件 |
| ---------------------------------------------------------------------------- | ---- | ---- | -------------- | -------- | ---------------------- |
| `packages/flux-renderers-basic/src/basic-renderer-definitions.ts`            | 633  | WARN | split-approved | 族模板   | D1                     |
| `packages/flux-renderers-basic/src/surface-renderer-definitions.ts`          | 508  | WARN | split-approved | 族模板   | D2                     |
| `packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`    | 541  | WARN | split-approved | 族模板   | D2                     |
| `packages/flux-renderers-content/src/content-renderer-definitions.ts`        | 561  | WARN | split-approved | 族模板   | D2                     |
| `packages/flux-renderers-data/src/crud-renderer-definition.ts`               | 668  | WARN | split-approved | 族模板   | D1                     |
| `packages/flux-renderers-data/src/data-renderer-definitions.ts`              | 676  | WARN | split-approved | 族模板   | D1                     |
| `packages/flux-renderers-form/src/renderers/form-definition.ts`              | 604  | WARN | split-approved | 族模板   | D1                     |
| `packages/flux-renderers-layout/src/layout-renderer-definitions.ts`          | 662  | WARN | split-approved | 族模板   | D1                     |
| `packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts` | 582  | WARN | split-approved | 族模板   | D2                     |
| `packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts`          | 551  | WARN | split-approved | 族模板   | D2                     |
| `packages/flux-renderers-scheduling/src/scheduling-renderer-definitions.ts`  | 568  | WARN | split-approved | 族模板   | D1                     |

## renderers 组件族（45 文件）

族模板：hook 化/子组件化先例（table-renderer 子目录等）已证明可机械拆且有内聚收益；覆盖：engine/controller 文件紧耦合编排 → rejected

| 文件                                                                                      | 行数 | 级别 | 裁决           | 理由摘要 | GV-4b 波次号或重开条件 |
| ----------------------------------------------------------------------------------------- | ---- | ---- | -------------- | -------- | ---------------------- |
| `packages/flux-renderers-3d/src/engine/scene-manager.ts`                                  | 637  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-ai/src/adapters/use-conversation.ts`                             | 655  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-ai/src/engine/create-engine.ts`                                  | 646  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-ai/src/renderers/ai-chat.tsx`                                    | 590  | WARN | split-approved | 族模板   | R4                     |
| `packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx`                               | 575  | WARN | split-approved | 族模板   | R4                     |
| `packages/flux-renderers-basic/src/command-palette.tsx`                                   | 517  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-basic/src/tabs.tsx`                                              | 543  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-basic/src/use-surface-renderer.ts`                               | 553  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-content/src/diff-view/diff-view-renderer.tsx`                    | 550  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-data/src/chart-renderer.tsx`                                     | 667  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/crud-renderer-state.ts`                                 | 586  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-data/src/crud-renderer.tsx`                                      | 698  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/list-renderer.tsx`                                      | 657  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/table-renderer.tsx`                                     | 671  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/table-renderer/table-body-row-rendering.tsx`            | 623  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/table-renderer/table-editable-cell.tsx`                 | 541  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/table-renderer/table-header-row.tsx`                    | 699  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-data/src/table-renderer/use-column-resize.ts`                    | 561  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-data/src/table-renderer/use-table-selection.ts`                  | 506  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-data/src/tree-renderer.tsx`                                      | 663  | WARN | split-approved | 族模板   | R1                     |
| `packages/flux-renderers-form-advanced/src/composite-field/array-container-controller.ts` | 583  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-form-advanced/src/composite-field/array-field.tsx`               | 662  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx`              | 556  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx`       | 664  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/condition-builder/condition-group.tsx`         | 505  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/condition-builder/value-input.tsx`             | 598  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/input-table-renderer.tsx`                      | 575  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/picker-renderer.tsx`                           | 691  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form-advanced/src/tree-controls.tsx`                             | 547  | WARN | split-approved | 族模板   | R3                     |
| `packages/flux-renderers-form-advanced/src/upload-field.tsx`                              | 686  | WARN | split-approved | 族模板   | R2                     |
| `packages/flux-renderers-form/src/field-utils/field-handlers.tsx`                         | 537  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-form/src/renderers/date/date-utils.ts`                           | 691  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-form/src/renderers/form.tsx`                                     | 669  | WARN | split-approved | 族模板   | R3                     |
| `packages/flux-renderers-form/src/renderers/input-choice-renderers.tsx`                   | 656  | WARN | split-approved | 族模板   | R3                     |
| `packages/flux-renderers-form/src/renderers/input.tsx`                                    | 637  | WARN | split-approved | 族模板   | R3                     |
| `packages/flux-renderers-graph/src/graph-renderer.tsx`                                    | 647  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-industrial/src/binding/refresh-pipeline.ts`                      | 506  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-industrial/src/editor/inspector/binding-panel.tsx`               | 569  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-industrial/src/editor/scada-editor-canvas.tsx`                   | 657  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-industrial/src/editor/toolbox/toolbox-panel.tsx`                 | 641  | WARN | split-approved | 族模板   | R5                     |
| `packages/flux-renderers-industrial/src/engine/scada-engine.ts`                           | 574  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flux-renderers-layout/src/wizard-renderer.tsx`                                  | 661  | WARN | split-approved | 族模板   | R4                     |
| `packages/flux-renderers-scheduling/src/calendar/calendar.tsx`                            | 694  | WARN | split-approved | 族模板   | R4                     |
| `packages/flux-renderers-scheduling/src/gantt/gantt.tsx`                                  | 675  | WARN | split-approved | 族模板   | R4                     |
| `packages/flux-renderers-scheduling/src/kanban/kanban-board.tsx`                          | 599  | WARN | split-approved | 族模板   | R4                     |

## designer 设计器族（20 文件）

族模板：面板/画布 tsx 沿子组件化先例可拆；覆盖：core 引擎/投影/manifest/state 文件紧耦合或为声明映射 → rejected

| 文件                                                                                     | 行数 | 级别 | 裁决           | 理由摘要 | GV-4b 波次号或重开条件 |
| ---------------------------------------------------------------------------------------- | ---- | ---- | -------------- | -------- | ---------------------- |
| `apps/playground/src/pages/report-designer-demo.tsx`                                     | 688  | WARN | split-approved | 族模板   | G2                     |
| `packages/flow-designer-core/src/core.ts`                                                | 684  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flow-designer-core/src/tree-projection.ts`                                     | 675  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flow-designer-core/src/types.ts`                                               | 512  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flow-designer-renderers/src/designer-action-provider.ts`                       | 567  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flow-designer-renderers/src/designer-canvas.tsx`                               | 552  | WARN | split-approved | 族模板   | G1                     |
| `packages/flow-designer-renderers/src/designer-inspector.tsx`                            | 558  | WARN | split-approved | 族模板   | G1                     |
| `packages/flow-designer-renderers/src/designer-manifest.ts`                              | 503  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/flow-designer-renderers/src/designer-page-body.tsx`                            | 609  | WARN | split-approved | 族模板   | G1                     |
| `packages/flow-designer-renderers/src/designer-xyflow-canvas/designer-xyflow-canvas.tsx` | 643  | WARN | split-approved | 族模板   | G1                     |
| `packages/page-designer-renderers/src/page-designer-page.tsx`                            | 640  | WARN | split-approved | 族模板   | G1                     |
| `packages/report-designer-core/src/core.ts`                                              | 541  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/report-designer-renderers/src/page-renderer.tsx`                               | 698  | WARN | split-approved | 族模板   | G2                     |
| `packages/report-designer-renderers/src/report-designer-manifest.ts`                     | 533  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/spreadsheet-core/src/core/cell-operations.ts`                                  | 547  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/spreadsheet-core/src/formula/formula-engine.ts`                                | 580  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/spreadsheet-renderers/src/spreadsheet-grid.tsx`                                | 505  | WARN | split-approved | 族模板   | G2                     |
| `packages/spreadsheet-renderers/src/spreadsheet-grid/table-shell.tsx`                    | 544  | WARN | split-approved | 族模板   | G2                     |
| `packages/spreadsheet-renderers/src/spreadsheet-interactions/use-selection.ts`           | 511  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |
| `packages/word-editor-core/src/document-io.ts`                                           | 574  | WARN | rejected       | 族模板   | 重开:GV-4b新plan重审   |

## infra 基建族（51 文件）

族模板：runtime/编译器/求值器/门禁脚本为紧耦合编排、共享可变状态或工具链解析耦合面，拆分风险大于收益 → rejected；覆盖：大型 tsx 面板沿组件拆分先例 → split-approved

| 文件                                                                         | 行数 | 级别  | 裁决           | 理由摘要        | GV-4b 波次号或重开条件 |
| ---------------------------------------------------------------------------- | ---- | ----- | -------------- | --------------- | ---------------------- |
| `apps/playground/src/complex-pages/complex-pages-entries.ts`                 | 535  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `apps/playground/src/component-lab/renderers/crud-lab-page.tsx`              | 629  | WARN  | split-approved | 族模板          | I1                     |
| `apps/playground/src/domain-route-entries.ts`                                | 622  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `apps/playground/src/pages/debugger-lab-page.tsx`                            | 517  | WARN  | split-approved | 族模板          | I1                     |
| `packages/flux-code-editor/src/code-editor-renderer.tsx`                     | 610  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-compiler/src/schema-compiler/flux-value-shape-validation.ts`  | 548  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-compiler/src/schema-compiler/node-compiler-helpers.ts`        | 621  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-compiler/src/schema-compiler/shape-validation-analyze.ts`     | 515  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-core/src/contract-honesty.ts`                                 | 510  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-core/src/value-adapter.ts`                                    | 553  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-formula/src/evaluator.ts`                                     | 518  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-formula/src/parser.ts`                                        | 595  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-react/src/node-renderer-resolved.tsx`                         | 516  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-react/src/render-nodes.tsx`                                   | 647  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-react/src/schema-renderer.tsx`                                | 599  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/action-adapter.ts`                                | 658  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/async-data/api-data-source-controller-runtime.ts` | 525  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/async-data/reaction-runtime.ts`                   | 629  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/async-data/request-runtime.ts`                    | 601  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/async-data/source-registry.ts`                    | 531  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/form-runtime-owner.ts`                            | 736  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `packages/flux-runtime/src/form-runtime-submit-flow.ts`                      | 506  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/form-runtime-validation.ts`                       | 634  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/form-runtime.ts`                                  | 670  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/import-stack.ts`                                  | 655  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-runtime/src/runtime-factory.ts`                               | 679  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/demo-report.mjs`                                  | 511  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/artifacts.ts`                                 | 561  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/cli.ts`                                       | 582  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/console-server.ts`                            | 537  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/console/app.tsx`                              | 581  | WARN  | split-approved | 族模板          | I1                     |
| `packages/flux-test-server/src/launcher.ts`                                  | 580  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/reporters/viewer/spec-panels.tsx`             | 532  | WARN  | split-approved | 族模板          | I1                     |
| `packages/flux-test-server/src/runner.ts`                                    | 615  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-test-server/src/spec-context.ts`                              | 546  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/flux-xlang-debug/src/client/debug-client.ts`                       | 668  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/nop-debugger/src/controller.ts`                                    | 693  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `packages/nop-debugger/src/panel.tsx`                                        | 511  | WARN  | split-approved | 族模板          | I1                     |
| `packages/nop-debugger/src/panel/node-tab.tsx`                               | 531  | WARN  | split-approved | 族模板          | I1                     |
| `packages/ui/src/components/ui/drawer.tsx`                                   | 524  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/audit/find-ai-engine-invariant-violations.mjs`                      | 514  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/audit/find-ui-consistency-gaps.mjs`                                 | 523  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/audit/rules.mjs`                                                    | 650  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/audit/shared.mjs`                                                   | 673  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/audit/ui-consistency-exemptions.mjs`                                | 542  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/bench/lib/harness-core.mjs`                                         | 537  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/bench/lib/harness-runners.mjs`                                      | 536  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/check-i18n-keys.mjs`                                                | 524  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/check-schema-prop-coverage.mjs`                                     | 506  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/code-stats.mjs`                                                     | 557  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |
| `scripts/visual-quality/interactions.mjs`                                    | 615  | WARN  | rejected       | 族模板          | 重开:GV-4b新plan重审   |

## locales/数据声明族（17 文件）

族模板：纯数据/类型声明体、生成物（styles-css）、mock 夹具数据，拆分无内聚收益 → WARN 级 exempt-renewed 为台账注记态（等同 rejected-with-reopen-condition，OVERSIZED_EXEMPTIONS 不覆盖 <700）；ERROR 级两条为真实豁免续期

| 文件                                                                   | 行数 | 级别  | 裁决           | 理由摘要        | GV-4b 波次号或重开条件  |
| ---------------------------------------------------------------------- | ---- | ----- | -------------- | --------------- | ----------------------- |
| `apps/playground/src/complex-pages/shared/mock-backend-repl-ai-k2.ts`  | 507  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/complex-pages/shared/mock-backend-repl-crm-c2.ts` | 522  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/complex-pages/shared/mock-backend-repl-mall.ts`   | 636  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/complex-pages/shared/mock-backend-repl-wms.ts`    | 680  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/complex-pages/shared/showcase-env.ts`             | 613  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/pages/m5-mobile-showcase-schemas.ts`              | 617  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/pages/performance-table/convergence-profile.ts`   | 503  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `apps/playground/src/pages/performance-table/schema.ts`                | 657  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/flux-core/src/types/actions.ts`                              | 561  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/flux-core/src/types/runtime.ts`                              | 602  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/flux-core/src/types/schema.ts`                               | 545  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/flux-i18n/src/locales/en-US.ts`                              | 2140 | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注   |
| `packages/flux-i18n/src/locales/zh-CN.ts`                              | 2139 | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注   |
| `packages/flux-renderers-data/src/schemas.ts`                          | 516  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/flux-renderers-form/src/schemas.ts`                          | 507  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/nop-debugger/src/panel/styles-css.ts`                        | 547  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |
| `packages/nop-debugger/src/types.ts`                                   | 501  | WARN  | exempt-renewed | 族模板          | 重开:耦合解除或切片触碰 |

## tests 测试族（163 文件）

族模板：单文件测试面共享 mock 工厂/夹具样板，物理拆分复制样板无内聚收益 → rejected，重开条件=下一功能切片触碰该文件或超 800 行；e2e flux-spec 另有 oracle 镜像 case-parity 耦合；ERROR 级行为真实豁免续期

| 文件                                                                                              | 行数 | 级别  | 裁决           | 理由摘要        | GV-4b 波次号或重开条件 |
| ------------------------------------------------------------------------------------------------- | ---- | ----- | -------------- | --------------- | ---------------------- |
| `apps/playground/src/complex-pages/__tests__/cal-mock-backend.test.ts`                            | 507  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `apps/playground/src/complex-pages/__tests__/linear-mock-backend.test.ts`                         | 549  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `apps/playground/src/complex-pages/__tests__/mock-backend-replica-kit-pins.test.ts`               | 698  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/editor-core/src/editor-core.test.ts`                                                    | 575  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-core/src/__tests__/core-ui-state.test.ts`                                 | 503  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-core/src/tree-projection.test.ts`                                         | 530  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-core/src/tree-session.test.ts`                                            | 510  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-renderers/src/designer-controls.test.tsx`                                 | 677  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-renderers/src/designer-page-rendering.test.tsx`                           | 543  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flow-designer-renderers/src/designer-provider-and-manifest.test.tsx`                    | 601  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-action-core/src/__tests__/contract-control-flow-retry-and-extras.test.ts`          | 567  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-code-editor/src/code-editor.integration.test.tsx`                                  | 576  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-contract-exploration-part3.test.ts`                   | 539  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-contract-exploration.test.ts`                         | 684  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-host-action-validation.xui-actions.test.ts`           | 672  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-prop-coverage.test-support.ts`                        | 637  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-registry-compilation.test.ts`                         | 525  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-compiler/src/schema-compiler-shape-validation-action-source.test.ts`               | 550  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-formula/src/contract-boundary.test.ts`                                             | 657  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-formula/src/evaluator.test.ts`                                                     | 603  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/__tests__/compilation-and-boundaries.test.tsx`                           | 665  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/__tests__/form-state.test.ts`                                            | 590  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/__tests__/node-source-prop-controller.test.ts`                           | 502  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/__tests__/schema-renderer.test.tsx`                                      | 515  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/field-frame-layout.test.tsx`                                             | 624  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/frame-slot-meta.test.tsx`                                                | 652  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-react/src/schema-renderer-imports-boundaries.test.tsx`                             | 505  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/adapters/__tests__/conversation-invariants.test.ts`               | 522  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/adapters/__tests__/use-conversation-storage.test.ts`              | 523  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/engine/__tests__/engine-invariants.test.ts`                       | 647  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/engine/__tests__/engine-tool-loop.test.ts`                        | 532  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/renderers/__tests__/ai-chat-projection.test.tsx`                  | 512  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-ai/src/renderers/__tests__/ai-citations.test.tsx`                        | 502  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-basic/src/__tests__/basic-dynamic-renderer.test.tsx`                     | 634  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-basic/src/__tests__/basic-page-layout-surfaces.test.tsx`                 | 592  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-basic/src/__tests__/command-palette.test.tsx`                            | 514  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-basic/src/__tests__/keyboard-bindings.test.tsx`                          | 645  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-dashboard/src/editor/dashboard-editor-renderer.test.tsx`                 | 589  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/chart-renderer-config.unit.test.tsx`                  | 672  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/chart-renderer.unit.test.tsx`                         | 608  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/crud-query-and-pagination.test.tsx`                   | 552  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/crud-renderer-state.unit.test.tsx`                    | 675  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/crud-selection-and-features.test.tsx`                 | 681  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/data-crud-quick-edit.test.tsx`                        | 634  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/data-table-columns.test.tsx`                          | 572  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/data-table.test.tsx`                                  | 594  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/list-pagination-infinite.test.tsx`                    | 513  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/table-data-and-layout.test.tsx`                       | 576  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/table-e1b-enhancements.test.tsx`                      | 573  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/table-e1c-tree-table.test.tsx`                        | 501  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-data/src/__tests__/table-internal-components.test.tsx`                   | 552  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/array-keyvalue-min-max-reorder.test.tsx`     | 508  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/composite-field-handles.test.tsx`            | 647  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/cx14-container-drift-pins.test.tsx`          | 612  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/form-array-validation.test.tsx`              | 618  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/form-double-edit-regression.test.tsx`        | 620  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/input-table-erp-enhancement.test.tsx`        | 516  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/tree-cascade.test.tsx`                       | 540  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/tree-structure.test.tsx`                     | 568  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/__tests__/upload-field.test.tsx`                       | 538  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/condition-builder/condition-builder-renderer.test.tsx` | 654  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/detail-view/detail-field-commit.test.tsx`              | 565  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/detail-view/detail-field-inline.test.tsx`              | 650  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/detail-view/detail-view-transform.test.tsx`            | 635  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.test.ts`            | 634  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/variant-field/variant-field-detection.test.tsx`        | 676  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form-advanced/src/variant-field/variant-field-owner-contract.test.tsx`   | 701  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `packages/flux-renderers-form-advanced/src/variant-field/variant-field-selector.test.tsx`         | 593  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form/src/__tests__/field-utils.unit.test.tsx`                            | 622  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form/src/__tests__/form-renderer-lifecycle-scopes.test.tsx`              | 622  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form/src/__tests__/form-shell-enhancements.test.tsx`                     | 655  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form/src/__tests__/form-validation-ui.test.tsx`                          | 593  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-form/src/__tests__/input-suggest.test.tsx`                               | 650  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/binding/binding-expression-unification.test.ts`           | 543  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/editor/renderer/editor-engine.test.ts`                    | 651  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/editor/toolbox/toolbox-panel.test.tsx`                    | 521  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/renderer/scada-canvas-diagnostic-channels.test.tsx`       | 535  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/renderer/scada-canvas-lifecycle.test.tsx`                 | 639  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/renderer/scada-points-bridge-diagnostics.test.tsx`        | 517  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/renderer/scada-points-bridge.test.tsx`                    | 550  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/symbols/compound.test.ts`                                 | 553  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/symbols/device/device-symbols.test.ts`                    | 525  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/symbols/state-visual.test.ts`                             | 567  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-industrial/src/symbols/symbols.test.ts`                                  | 508  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-layout/src/test-support.tsx`                                             | 597  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-layout/src/timeline-renderer.test.tsx`                                   | 624  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-layout/src/wizard-renderer.test.tsx`                                     | 641  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-map/src/map-renderer.test.tsx`                                           | 561  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-mobile/src/countdown.test.tsx`                                           | 550  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-mobile/src/infinite-scroll-advanced.test.tsx`                            | 541  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-mobile/src/notice-bar.test.tsx`                                          | 628  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-mobile/src/pull-refresh.test.tsx`                                        | 556  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-mobile/src/swipe-cell.test.tsx`                                          | 635  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-pivot/src/pivot-option.test.ts`                                          | 584  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-scheduling/src/barcode-input/barcode-input.test.tsx`                     | 575  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-scheduling/src/gantt/gantt.test.tsx`                                     | 700  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-renderers-scheduling/src/kanban/kanban-renderer.test.tsx`                          | 548  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/action-adapter.builtins.test.ts`                             | 676  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/bug-validate-overwrite.test.ts`                              | 553  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/form-runtime-array.test.ts`                                  | 598  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/form-runtime-submit-flow.test.ts`                            | 660  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/hidden-field-policy.test.ts`                                 | 672  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/owner-validation-lifecycle-contracts.test.ts`                | 512  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/reaction-runtime.test.ts`                                    | 620  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/renderer-reaction-handle.test.ts`                            | 570  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/request-runtime.executor.test.ts`                            | 690  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-actions-advanced.test.ts`                            | 518  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-actions-chained.test.ts`                             | 554  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-actions-submit.test.ts`                              | 508  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-imports.test.ts`                                     | 686  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-owned-helpers.test.ts`                               | 562  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-scope-actions.test.ts`                               | 620  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-sources-dedup.test.ts`                               | 517  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-sources-lifecycle.test.ts`                           | 542  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-sources.test.ts`                                     | 561  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/runtime-validation.test.ts`                                  | 525  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/scope-ownership-edge-cases.test.ts`                          | 637  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/__tests__/validators.test.ts`                                          | 501  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-runtime/src/validation/validators-edge-cases.test.ts`                              | 624  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-test-server/src/artifacts.test.ts`                                                 | 556  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-test-server/src/bridges.test.ts`                                                   | 637  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-test-server/src/console-server.test.ts`                                            | 688  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-test-server/src/runner-concurrency.test.ts`                                        | 613  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-test-server/src/runner.test.ts`                                                    | 627  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/flux-xlang-debug/src/__tests__/debug-client.test.ts`                                    | 672  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/nop-debugger/src/store.test.ts`                                                         | 556  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/page-designer-core/src/commands.test.ts`                                                | 697  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/report-designer-renderers/src/field-panel-renderer.test.tsx`                            | 507  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/spreadsheet-core/src/__tests__/core-basics.test.ts`                                     | 665  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/spreadsheet-core/src/p1-features.test.ts`                                               | 535  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/spreadsheet-renderers/src/__tests__/schema-integration.test.tsx`                        | 690  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/word-editor-renderers/src/__tests__/word-editor-action-provider.test.ts`                | 501  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `packages/word-editor-renderers/src/__tests__/word-editor-page-host-scope-projections.test.tsx`   | 518  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `scripts/__tests__/find-ai-engine-invariant-violations.test.ts`                                   | 530  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `scripts/__tests__/flux-cli-perf-harness.test.ts`                                                 | 683  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `scripts/__tests__/flux-upgrade-impact.test.ts`                                                   | 503  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/ai-coverage-widgets.flux-spec.ts`                                                 | 770  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/airtable-replica-interactions.flux-spec.ts`                                       | 618  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/antdpro-replica-interactions.flux-spec.ts`                                        | 818  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/cal-replica-interactions.flux-spec.ts`                                            | 609  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/code-editor.flux-spec.ts`                                                         | 805  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/debugger.flux-spec.ts`                                                            | 601  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/flow-designer-ux-visual.flux-spec.ts`                                             | 524  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/fm3-contract-probes.flux-spec.ts`                                                 | 592  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/gantt-bars-and-links.flux-spec.ts`                                                | 577  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/linear-replica-interactions.flux-spec.ts`                                         | 825  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/notion-replica-interactions.flux-spec.ts`                                         | 873  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/performance-table.flux-spec.ts`                                                   | 571  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-ai-approval-trail.flux-spec.ts`                                       | 514  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-ai-ticket-console.flux-spec.ts`                                       | 530  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-crm-customer-360.flux-spec.ts`                                        | 522  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-crm-opportunity-kanban.flux-spec.ts`                                  | 546  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-doc-hitl-inbox.flux-spec.ts`                                          | 513  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-iot-ota-rollout.flux-spec.ts`                                         | 531  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-itam-asset-inventory.flux-spec.ts`                                    | 591  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-itam-depreciation-dashboard.flux-spec.ts`                             | 563  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-mall-distribution.flux-spec.ts`                                       | 587  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-mall-sku-picker.flux-spec.ts`                                         | 562  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-mes-andon-material.flux-spec.ts`                                      | 711  | ERROR | exempt-renewed | 族模板+豁免续期 | 见豁免理由GV-4a续期注  |
| `tests/e2e/flux/replication-mes-work-reporting.flux-spec.ts`                                      | 615  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-wms-pda-receiving.flux-spec.ts`                                       | 525  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/replication-wms-stock-ledger.flux-spec.ts`                                        | 607  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
| `tests/e2e/flux/scada-demo.flux-spec.ts`                                                          | 662  | WARN  | rejected       | 族模板          | 重开:切片触碰/超800行  |
