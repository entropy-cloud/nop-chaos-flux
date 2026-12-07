# arm9 R1 · P1-MA9.2-001 ai-chat ComponentHandle capability 漂移修复报告

- 日期：2026-12-07
- 依据：`docs/audits/2026-12-07-arm9-MA1.3-unclosed-p1-adjudication.md` §1（MA1.3 收窄裁决）· roadmap R1 行
- 并案：P2-MA2.2-005 第一块机制投入（ai 包漂移回归钉）；全族 drift-gate 留 Deferred
- Status：**done（执行完毕，待独立 closure audit）**

---

## 1. 修复内容

### 1.1 ai-chat 补 7 条 componentCapabilityContracts（主修复）

`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`：移除 P1-MA9.2-001"不声明"就地注释，为 `ai-chat` 补齐 7 条契约，id 与 `AI_COMPONENT_METHODS`（`adapters/ai-component-handle.ts:11`，sendMessage/abort/clear/getMessages/setMessages/regenerate/setSenderDraft）逐一对齐、顺序一致：

| id             | args 契约                                                      | result 契约                  |
| -------------- | -------------------------------------------------------------- | ---------------------------- |
| sendMessage    | object，`text?: string` / `parts?: array<unknown>` 均 optional | —                            |
| abort          | —                                                              | —                            |
| clear          | —                                                              | —                            |
| getMessages    | —                                                              | `array<unknown>`（消息快照） |
| setMessages    | object，`messages: array<unknown>` 必填                        | —                            |
| regenerate     | object，`branchId?: string`                                    | —                            |
| setSenderDraft | object，`text: string` 必填，`mode?: "append"\|"replace"`      | —                            |

invoke handle（`createAiComponentHandle`）零改动——契约仅作校验 overlay（runtime `action-adapter.ts` payload/result 校验 + 编译期 `action-selector-validation.ts` args 校验），与 MA1.3 裁决 §1.2 的机制结论一致。

### 1.2 flat 语义钉适配

全仓排查（ai 包 p0/p1/registry bindings、flux-react `schema-renderer.test.tsx` / `contract-honesty-harness.ts`、flux-core `contract-honesty.test.ts`、flux-runtime `action-adapter.capabilities.test.ts`）：**无任何在案钉把 ai-chat 契约断言为空或 flat**。裁决 §1.2 预判的"历史 component-handle.test.tsx 回退"所指旧 spec 已随 E3 Wave 7 删除（`docs/testing/e2e-baseline-ledger.md:66-69` 结案注记），本项无需适配改动；补契约后 ai 包全量测试直接绿，实证"契约↔调度解耦"。

### 1.3 漂移回归钉（先红后绿）

新钉 `packages/flux-renderers-ai/src/definitions/__tests__/ai-chat-capability-drift.test.ts`（3 断言）：

1. ai-chat 必须声明 `componentCapabilityContracts`；
2. 契约 id 集合 == `AI_COMPONENT_METHODS`（集合相等）；
3. id 序列与 `AI_COMPONENT_METHODS` 逐位对齐 + 每条契约携带 displayName。

**先红证据**（补契约前）：`Tests 3 failed | 875 passed (878)`（vitest grep "P1-MA9.2-001"）。
**后绿证据**：`pnpm --filter @nop-chaos/flux-renderers-ai test` → `Test Files 107 passed (107) · Tests 878 passed (878)`。

该钉同时覆盖 P2-MA2.2-005"methods:[...] 硬编码族"在本 R 的 ai 包投入（硬编码 `AI_COMPONENT_METHODS` ↔ 声明面防漂移）；全族 drift-gate 维持 Deferred。

---

## 2. 同族类别清扫（强制项）

全仓 grep `componentCapabilityContracts` 声明面（basic/data/scheduling/form/form-advanced/content/layout/graph/industrial/dashboard/code-editor），逐成员对照 handle 实现（listMethods/invoke/flat methods）：

| 成员                                                                        | 声明                                                | 实现                                | 判定                                                                                 |
| --------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| ai-chat                                                                     | 0（修复前）                                         | 7（invoke）                         | **漂移 → 本项修复**                                                                  |
| kanban                                                                      | 7                                                   | 7（KANBAN_HANDLE_METHODS）          | 一致                                                                                 |
| gantt                                                                       | 4                                                   | 4                                   | 一致                                                                                 |
| calendar                                                                    | 7                                                   | 7                                   | 一致                                                                                 |
| table                                                                       | 3                                                   | 3                                   | 一致                                                                                 |
| data-source                                                                 | 3                                                   | 3                                   | 一致                                                                                 |
| echarts / chart                                                             | 1 / 1                                               | 1 / 1                               | 一致                                                                                 |
| list                                                                        | 2                                                   | 2                                   | 一致                                                                                 |
| crud                                                                        | 7                                                   | 5 + 条件追加 querySubmit/queryReset | 无漂移（条件注册属 query 配置面，契约描述配置后能力）                                |
| carousel                                                                    | 3                                                   | 3                                   | 一致                                                                                 |
| resizable                                                                   | 3                                                   | 3                                   | 一致                                                                                 |
| tabs                                                                        | 6                                                   | 6                                   | 一致                                                                                 |
| graph                                                                       | 7                                                   | 7                                   | 一致                                                                                 |
| scada-canvas                                                                | 3 ⊆ 9（SCADA_HANDLE_METHODS）                       | 子集声明（诚实收窄面）              | 无漂移                                                                               |
| industrial editor                                                           | 13 ⊆ 20（ALL_HANDLE_METHODS，单一声明源防漂移常量） | 子集声明                            | 无漂移                                                                               |
| command-palette                                                             | 3                                                   | 3                                   | 一致                                                                                 |
| dynamic                                                                     | 1                                                   | 1                                   | 一致                                                                                 |
| dialog / drawer（surface）                                                  | 3                                                   | 3（use-surface-renderer.ts:482）    | 一致                                                                                 |
| form 族（input/textarea/number/cron/select/switch/radio/checkbox-group 等） | —                                                   | flat methods                        | 由 `flux-renderers-form/__tests__/component-handle-contracts.test.ts` 等价断言钉看守 |
| form-advanced 族                                                            | —                                                   | flat methods                        | 由 `contract-honesty.test.ts` 看守                                                   |
| code-editor                                                                 | 4                                                   | —                                   | 编译期 `AssertCodeEditorCapabilityBinding`（AssertTrue 双向）看守                    |

**发现兄弟漂移 1 处，已并案修复**：`dashboard-editor` 契约声明 `setMode`，但 handle（`use-dashboard-editor-handles.ts`）只实现 save/undo/redo/getLayout——`component:setMode` 会被按未知方法拒绝而 authoring 面宣称可用。修复（先红后绿，editor-core `core.setMode(mode)` API 在案）：

- `EDITOR_HANDLE_METHODS` 增补 `'setMode'`，invoke 增 case（payload `{ mode: "edit" | "preview" }` 校验 + `current.setMode(mode)`）；
- 契约补 args 形状（union literal edit/preview）；
- 回归钉：`use-dashboard-editor-handles.test.tsx` 更新为五方法集合断言 + setMode 派发/非法 payload 拒绝两断言。红态 `2 failed`（grep 定向）→ 全绿 `Test Files 12 passed · Tests 100 passed`。

---

## 3. 验证清单

| 项                                                            | 结果                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm --filter @nop-chaos/flux-renderers-ai test`             | 107 files / 878 tests 全绿（含新钉 3 断言）                                    |
| `pnpm --filter @nop-chaos/flux-renderers-ai typecheck`        | 通过                                                                           |
| `pnpm --filter @nop-chaos/flux-renderers-dashboard test`      | 12 files / 100 tests 全绿                                                      |
| `pnpm --filter @nop-chaos/flux-renderers-dashboard typecheck` | 通过                                                                           |
| flux-react                                                    | 零改动（消费面未触）；`useEditorComponentHandles` 签名已支持 payload，无需变更 |

## 4. 改动文件

- `packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`（7 契约 + 注释替换）
- `packages/flux-renderers-ai/src/definitions/__tests__/ai-chat-capability-drift.test.ts`（新钉）
- `packages/flux-renderers-dashboard/src/editor/use-dashboard-editor-handles.ts`（setMode 实现）
- `packages/flux-renderers-dashboard/src/editor/use-dashboard-editor-handles.test.tsx`（回归钉）
- `packages/flux-renderers-dashboard/src/editor/dashboard-editor-definitions.ts`（setMode args 契约）

## 5. 遗留与 successor 候选

- C1 `unvalidated-component-target` ×116 主体为非 ai demo schema（全组件清扫面）——按裁决维持不在本 scope，successor 登记候选不变。
- P2-MA2.2-005 全族 drift-gate：Deferred（本 R 仅 ai 包钉 + dashboard 修复点钉）。
- strict 模式 `component:sendMessage` 编译期判别测试（裁决建议 3 第二半）未单列——编译期路径由 `action-selector-validation.ts` 契约 args 校验承担，ai 包 e2e ai 目标子集已在台账口径消化；如需判别钉可随 successor 全族 drift-gate 一并落。
