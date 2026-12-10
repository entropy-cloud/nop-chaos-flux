# arm10 R3 — P1-MA1.3-002（arm9 MV-LIVE-003）ai-widgets-showcase `component:setSenderDraft` strict 误报修复

- 日期：2026-12-08
- 工作项：arm10 R3 · P1-MA1.3-002（并案 arm9 MV-LIVE-003 / P2-MA1.2-005 live 确认）
- 输入裁决：`docs/audits/2026-12-08-arm10-MR1.0-adjudication.md` §一 R3 行、`docs/audits/2026-12-08-arm10-MA1.3-deferred-adjudication.md` 候选②、`docs/audits/2026-12-08-arm10-MA1.2-arm9-fixes-review.md`（P2-MA1.2-005）、`docs/audits/2026-12-07-arm9-R3-crud-selection-scope-fix.md`（先例参照）
- 状态：已完成（修法 A，先红后绿）

## 根因

`apps/playground/src/pages/ai-widgets-demo.tsx` 的 ai-chat 节点只有 `componentId: 'ai-widgets-chat'`，无节点级 `id:`。`packages/flux-compiler/src/schema-compiler/shape-validation-traversal.ts` 的 `collectComponentTargetsInto` 仅在 `typeof schema.id === 'string'` 时注册 component target；动作侧 `action-selector-validation.ts` 按 `actionValue.componentId` 查表。两套 id 未打通 → targets map 为空 → strict 下 `unvalidated-component-target`（error）。契约本身在位（`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts:88-103`，arm9 R1 交付），问题纯在收集通道 id 打通。

## 判别实验：修法 A 成立，无需修法 B

判别方法：直接在 root 编译通道做红→绿（非 carrier 通道）。

1. **红**：新增 `apps/playground/src/ai-widgets-showcase-strict-compile.test.ts`，用 `validateSchema`（flux-compiler，strict 模式 `validation.strictMode: true`）编译导出的 demo SCHEMA（registry = basic+content+layout+ai，与 demo 页注册面一致）。红输出：3 条 `unvalidated-component-target` error，path 分别为 `/body/0/beforeMessages/body/1/onSelect/action`、`/body/0/header/body/1/...`、`/body/0/afterMessages/body/1/onSelect/action`（即三处 `component:setSenderDraft`）。
2. **绿**：仅给 ai-chat 节点补一行 `id: 'ai-widgets-chat'`（与 componentId 同值），同断言零诊断。

结论：错误发生在 **root 编译通道**，补节点级 `id:` 即可让 `collectComponentTargetsInto` 收集到 target 并命中已声明契约。**不涉及 ai-chat region 二次编译通道丢 targets 的同构问题，修法 B（carrier 通道 + ai-definition/contracts.ts 契约抽取）不需要。**

## 修复内容

| 文件                                                             | 变更                                                                                                                          |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `apps/playground/src/pages/ai-widgets-demo.tsx`                  | ai-chat 节点补 `id: 'ai-widgets-chat'`（与 componentId 同值双写，比照 crud-lab-page 先例）；`SCHEMA` 加 `export` 供回归钉引用 |
| `apps/playground/src/ai-widgets-showcase-strict-compile.test.ts` | 新增回归钉：strict 编译 ai-widgets-showcase SCHEMA 断言零 `unvalidated-component-target`                                      |

未触碰任何 WIP 文件（performance-table\*、flux-test-server/cli.ts、baselines、nop-debugger、debugger-runtime.md）。

## 全仓同族清扫（componentId ↔ id 双写核对）

方法：枚举 `apps/playground/src` 全部 `componentId: '...'` 值（34 个去重值、75 处使用），逐一 grep 对应节点级 `id: '<value>'`。

结论：**ai-widgets-chat 是唯一缺 `id:` 的同型缺口**（已修复）。其余 33 个全部双写完整，代表性证据：

| componentId                                                                                                   | 节点 id 所在文件                                       |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| scada-demo-canvas                                                                                             | pages/scada-demo.tsx                                   |
| editor-canvas                                                                                                 | pages/scada-editor-demo.tsx                            |
| demoTraceGraph                                                                                                | pages/graph-demo.tsx                                   |
| demo-carousel                                                                                                 | pages/w4a-multimedia-demo.tsx                          |
| name/kv/arr/tags/tree/lang/bio/agree/count/color-field、handles-form、demo-dialog、demo-drawer、target-button | pages/component-handles-demo.tsx                       |
| demo-list-pagination                                                                                          | component-lab/renderers/list-lab-page.tsx              |
| c6c4-carousel / c6c5-reaction-diff / c6c5-expand-diff / c4c3-users-source / c4c3-flaky-source                 | component-lab/renderers/data-c6c4-host.ts 等 host 文件 |
| cards/list-mode-crud、selection-refresh-crud、request-owned-crud                                              | component-lab/renderers/crud-lab-page.tsx              |
| c4c2-flaky                                                                                                    | component-lab/renderers/crud-lab-page-c4c2.ts          |
| manual-dynamic                                                                                                | component-lab/renderers/dynamic-renderer-lab-page.tsx  |
| variant-field-string-or-list                                                                                  | component-lab/renderers/variant-field-lab-page.tsx     |
| mes-shopfloor-board-trend                                                                                     | complex-pages/page-data-mes.ts                         |
| mall-distribution-trend / crm-sales-dashboard-trend                                                           | complex-pages/page-data.ts                             |

## 验证结果

- 红证据：新回归钉先跑 1 failed（3 条 strict error，见上）。
- 绿证据：补 `id:` 后同测试 1 passed；`flux-renderers-ai` 全量 107 files / 878 tests passed；playground 全量 70 files / 676 tests passed。
- `pnpm --filter @nop-chaos/flux-playground typecheck` 通过；playground `lint` 通过。

## Non-goals / 移交

- 未改 `collectComponentTargetsInto` 认 `componentId` prop 的兜底（裁决卡默认不做，跨包语义变更须过 flux-compiler owner doc 审）。
- 未动 flux-compiler / flux-renderers-ai 任何源码；本项为纯 authoring 修正 + 回归钉。
