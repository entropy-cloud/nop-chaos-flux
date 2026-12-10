# arm4 Scope And Dimension Matrix

> 创建：2026-12-02 · 所属：`docs/backlog/audit-remediation-r4-roadmap.md`

## 1. 审计簇与包映射

| 簇                      | 覆盖包 / 页面                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 对应工作项    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| C1 核心管线             | `flux-core`, `flux-formula`（避让在飞）, `flux-compiler`（避让在飞）, `flux-action-core`, `flux-runtime`, `flux-react`, `flux-i18n`                                                                                                                                                                                                                                                                                                                                                                 | MA1.1 / MA2.1 |
| C2 渲染器与平台         | `ui`, `flux-renderers-basic`, `flux-renderers-form`, `flux-renderers-form-advanced`, `flux-renderers-data`, `flux-renderers-content`, `flux-renderers-layout`, `flux-renderers-mobile`, `flux-renderers-scheduling`, `flux-renderers-ai`, `flux-renderers-dashboard`, `flux-renderers-graph`, `flux-renderers-map`, `flux-renderers-pivot`, `flux-renderers-industrial`, `flux-renderers-3d`, `flux-code-editor`, `flux-print-core`, `flux-print-renderers`, `flux-test-server`, `flux-test-driver` | MA1.2 / MA2.2 |
| C3 设计器与办公         | `editor-core`, `flow-designer-core`, `flow-designer-renderers`, `page-designer-core`, `page-designer-renderers`, `report-designer-core`, `report-designer-nop-report`, `report-designer-renderers`, `spreadsheet-core`, `spreadsheet-renderers`, `word-editor-core`, `word-editor-renderers`, `nop-debugger`, `nop-debugger-ai`                                                                                                                                                                     | MA1.3 / MA2.2 |
| U1 办公与设计器复杂页   | `word-editor`, `page-designer`, `print-designer`, `taskflow-designer`                                                                                                                                                                                                                                                                                                                                                                                                                               | MA3.1         |
| U2 工业/数据/调试复杂页 | `scada-editor`, `dashboard`, `pivot-table`, `debugger-lab`                                                                                                                                                                                                                                                                                                                                                                                                                                          | MA3.2         |

## 2. 审计维度矩阵

| 维度               | 来源 Skill                                                          | 重点检查项                                                                                  |
| ------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 正确性与契约       | `deep-audit-prompts.md`                                             | 类型/运行时契约对齐、边界条件、错误传播、StrictMode 双触发安全                              |
| 生命周期与资源     | `deep-audit-prompts.md` / `open-ended-adversarial-review-prompt.md` | 监听器/定时器/Store/Registry 释放、cleanup 竞态、异步过时回调                               |
| 状态机与事务       | `open-ended-adversarial-review-prompt.md`                           | Undo/Redo、拖拽/编辑事务、并发动作取消、受控/非受控状态漂移                                 |
| 安全与 IO 边界     | `deep-audit-prompts.md` / `open-ended-adversarial-review-prompt.md` | 路径遍历、原型污染、XSS/SVG 注入、WS Origin 与畸形负载处理                                  |
| 样式与 UI 组件契约 | `deep-audit-prompts.md`                                             | `@nop-chaos/ui` 复用、无 BEM `--`、布局 marker 纯净、Tailwind v4 `@source`                  |
| UI/UX A–O 维度     | `ui-ux-audit-prompt.md`                                             | 视觉层次、对齐间距、溢出错位、交互反馈、焦点/键盘可达性、空态/加载/错误态、双通道程序化取证 |

## 3. 在飞 WIP 避让表（2026-12-02 M0 快照）

以下文件在 M0 启动时已有未提交变更，归属并行会话，本轮**只读不改不提交**：

- `apps/playground/src/pages/performance-table*`
- `docs/architecture/*.md`（并行会话修改中的文档）
- `packages/flux-compiler/src/schema-compiler/static-analysis.ts`
- `packages/flux-core/src/types/compiled-value-types.ts`
- `packages/flux-formula/src/*`
- `packages/flux-runtime/src/__tests__/host-projection-scope.test.ts`
- `scripts/bench/*`, `scripts/baselines/*`, `scripts/check-active-doc-code-anchors.mjs`, `scripts/check-oversized-code-files.mjs`
- `tests/e2e/flux/*.flux-spec.ts`
