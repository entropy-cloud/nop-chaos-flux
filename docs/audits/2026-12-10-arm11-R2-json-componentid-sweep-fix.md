# arm11 R2 — json schema 面 componentId↔节点 id 双写清扫修复报告（P1-MA1.2-001 / P3-MA1.2-002 / P3-MA1.1-003）

> 日期：2026-12-10 · 执行：R2 修复 agent · 依据：`docs/audits/2026-12-10-arm11-MR1.0-adjudication.md` §一 R2 行 + `docs/audits/2026-12-10-arm11-MA1.2-arm10-fixes-review.md` P2-MA1.2-001 全文 · 先例：`docs/audits/2026-12-08-arm10-R3-ai-chat-setSenderDraft-fix.md`（修法 A）· 状态：完成（先红后绿）

## 1. 修复裁决

沿 arm10 R3 修法 A（authoring 双写，不动 flux-compiler）：为所有 componentId 补节点级 `id:` 双写，使 `collectComponentTargetsInto`（`packages/flux-compiler/src/schema-compiler/shape-validation-traversal.ts:36`）能注册 component target，strict 编译面不再产出 `unvalidated-component-target`。compiler 兜底拒绝裁决维持不变（MA1.2 §6 已裁定该兜底取舍正确）。

本轮核心增量：**清扫面从 ts/tsx 扩到 json schema 面**（MA1.2 证伪的盲区即清扫通道缺口），并把清扫方法固化为机械回归钉，而非一次性人工复扫。

## 2. 先红证据（留档 `_tmp/arm11-r2/red-run.log`）

新增两枚钉，先跑全红：

1. **json 面 strict 编译钉红**：`apps/playground/src/ai-widgets-showcase-strict-compile.test.ts` 新增第二用例，strict 模式（registry=basic+content+layout+ai，与消费页 `ai-component-handle-demo.tsx` 注册面一致）编译 `apps/playground/src/ai/ai-component-handle-example.json`，产出 **1 条 error**：

   ```
   code: unvalidated-component-target
   message: Component-targeted selector "component:sendMessage" uses the correct
            selector family, but compile-time target typing is unavailable without
            explicit target-binding metadata.
   path: /body/0/items/0/items/1/onClick/action
   ```

   与 MA1.2 复核探针逐字同型（该页 ai-chat 节点缺 `id:`，动作 `component:sendMessage` 查表落空）。

2. **机械对账钉红**：新增 `apps/playground/src/componentid-node-id-pairing-sweep.test.ts`，按 MA1.2 的复扫方法机械实现（ts/json 双面枚举 componentId 字面量 → 73 个去重值；节点级锚定 `id: 'x'` / `"id": "x"` 对账）。红输出恰为 5 个缺口值：

   ```
   ai-handle-chat / crm-sales-dashboard-trend / mall-distribution-trend /
   mes-shopfloor-board-trend / iot-telemetry-device-trend-chart
   ```

   与 MA1.2 报告的 6 缺口（1 现症 + 4 latent + 1 userForm 跨树误报排除）完全一致——**对账方法保真复现，钉机械等价于 MA1.2 人工复扫**。

同 run 中 arm10 R3 的 ai-widgets ts 面用例保持绿（ts 面未回退）。

## 3. 修复内容

| 文件                                                                       | 变更                                                                                                          | 对应缺陷                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `apps/playground/src/ai/ai-component-handle-example.json`                  | ai-chat 节点补 `"id": "ai-handle-chat"`（与 componentId 同值双写）                                            | P1-MA1.2-001（live 现症） |
| `apps/playground/src/complex-pages/page-data.ts:275`                       | grid 节点 `id: 'trend'` → `'crm-sales-dashboard-trend'`                                                       | P3-MA1.2-002              |
| `apps/playground/src/complex-pages/page-data.ts:464`                       | 同上 → `'mall-distribution-trend'`                                                                            | P3-MA1.2-002              |
| `apps/playground/src/complex-pages/page-data-mes.ts:85`                    | 同上 → `'mes-shopfloor-board-trend'`                                                                          | P3-MA1.2-002              |
| `apps/playground/src/complex-pages/page-schemas/iot-telemetry-device.json` | echarts 节点补 `"id": "iot-telemetry-device-trend-chart"`                                                     | P3-MA1.2-002              |
| `apps/playground/src/ai-widgets-showcase-strict-compile.test.ts`           | 扩展：②新增 json 面 strict 编译用例；①两用例断言升级为**整面诊断零断言**（`expect(diagnostics).toEqual([])`） | P3-MA1.1-003              |
| `apps/playground/src/componentid-node-id-pairing-sweep.test.ts`            | 新增机械对账钉（ts/json 双面 73 值复扫固化，`userForm` 显式 allowlist 并注明跨树排除理由）                    | P1-MA1.2-001 清扫通道     |

安全核对：grid renderer（`packages/flux-renderers-layout/src/grid-renderer.tsx`）不读取节点 `id`（仅布局字段 x/y/w/h），trend 节点 id 改名不影响布局；echarts 节点 handle 侧走 `props.componentId`（`chart-renderer.tsx:137-138`），双写与其自洽。

## 4. P3-MA1.1-003 顺带收口（记录）

原钉只断言 `unvalidated-component-target` 单码子集。本轮以一次性探针实测两 schema 在 pin 的 strict options 下整面诊断为空（AI_WIDGETS: [] / AI_HANDLE: []），据此把两个用例升级为整面零诊断断言——任何新 strict 诊断（不限该码）均销红。单码断言缺口对这两页已关闭。

边界如实登记：`iot-telemetry-device.json` 未纳入整面 strict 钉——其消费页注册面含 data 域渲染器（`data-source`/`form`/`stat-tile` 在 basic+content+layout+ai registry 下报 `unknown-renderer-type`），整面零断言会引入与本缺陷无关的 registry 装配耦合；该文件的 componentId↔id 配对已由机械对账钉覆盖（json 面），`unvalidated-component-target` 维度的目标校验由对账钉的节点级锚定等效守卫。

## 5. 先绿证据

- 两钉重跑：`3 passed`（`_tmp/arm11-r2/green-final.log`）。
- playground 全量单测：**72 files / 683 tests 全绿**（含涉改 `page-data.test.ts`）。
- `pnpm --filter @nop-chaos/flux-playground typecheck`：通过。
- 同族清扫终态：机械对账钉绿 = playground src 内 ts/json 双面 componentId 73 去重值全部节点级锚定（allowlist 仅 userForm，MA1.2 裁定的跨树非缺口）；ts 面抽查 `ai-widgets-demo.tsx:33` `id: 'ai-widgets-chat'` 在位，arm10 R3 状态未回退。

## 6. 范围与边界

- 未动 flux-compiler / flux-renderers-ai 任何源码；纯 authoring + 回归钉。
- 未 commit（并行 WIP 批次 dialog-edit-locality / performance-table 在工作区，不纳入本报告）。
- 残余 watch（继承 MA1.2 建议，随钉语义化）：`componentId` 新书写面出现时须同时双写节点 `id:`——新书写面若在 playground src 内，机械对账钉自动销红；parking lot 之外（其他 apps / packages 内嵌 schema）不在钉扫描范围。
