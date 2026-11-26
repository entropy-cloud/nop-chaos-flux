# 102 M1b Boolean Gate Union Over-fire On Contract-Only Boolean-String Props Fix

- Date: 2026-11-25
- Plan: `docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md` Phase 5 全链验证轮 en-route 修复
- Packages: `flux-core`（类型 + 判据）、`flux-compiler`（两个读者位）、`flux-renderers-form`（static 标记）、`flux-renderers-basic`（回归测试面）

## Problem

M1b 全链验证轮 `pnpm test` 中 `flux-renderers-basic` 的 `surface-enhancements.test.tsx > confirm > uses a custom confirm button label when confirm is a string` 稳定红（非负载 flake，solo 复跑两轮同红）。症状：dialog schema `confirm: '保存'` 渲染停在 `data-mode="loading"` 的 "Schema is preparing." fallback，stderr 有：

```
[flux] schema error invalid-property-value test://surface-enhancements /confirm
Invalid boolean value for property "confirm". Use a boolean literal or a ${expr} expression, not "保存".
```

首跑全量 suite 未暴露该红——turbo 在 `flow-designer-renderers#test` 失败后取消了 11 个未跑任务，basic 的 test task 实际未执行（"通过"是假象）。

## Diagnosis

M1b Phase 1 把顶层 boolean 归一/校验的判据从 `valueType === 'boolean'` 改为 "shape 含 boolean"（`kind:'boolean'` ∨ union 成员含 boolean，且 union 无 object 成员时触发）。改判据的动机是保真冲突位 `static`（pre-M1b `valueType:'boolean'` + contract `union{boolean,string}`，Phase 3 删除 valueType 后其 shape 取 contract 版）。

缺陷：**shape 不可分辨两种 pre-M1b 行为**——`static`（有 valueType → boolean 门触发）与 dialog/drawer `confirm`（无 valueType、同型 `union{boolean,string}` → boolean 门静默）在 Phase 3 后 shape 完全同型。union-scan 判据把 confirm 误拉进 boolean 门，字符串字面量被拒。全仓爆炸半径逐一核对 HEAD：`static`（需触发）、`confirm`×2（必须静默）、`filterTogglable`×2 `union{boolean,object}`（两代都静默——被旧判据的 object-成员排除面侥幸覆盖）。

## Fix

- `Slot.prop` / `SlotRule` 新增 `booleanLike?: boolean` 显式标记：语义 = "该 slot 是 legacy `valueType:'boolean'` 迁移位、boolean 归一 + authored-boolean 诊断必须保持触发"。
- 判据 `shapeRequiresBooleanLiteral(shape)` → `slotRuleRequiresBooleanLiteral(rule)`：`rule.booleanLike === true || rule.shape?.kind === 'boolean'`——纯 `{kind:'boolean'}` 形状（全部其他 valueType 迁移位的派生形状）免标记自动触发；**union 一律不做扫描**（含 boolean 成员、无标记即静默）。
- `form-definition.ts` 的 `static` slot 落 `booleanLike: true`（唯一需要标记的位点）。
- 两个读者位（`node-compiler.ts` normalize transform、`shape-validation-node-fields.ts` 顶层 boolean 校验）改读 rule-aware 判据。

## Regression Protection

- `flux-compiler/src/schema-compiler-slots-transition.test.ts`：twin 新增 `confirmLike`（union{boolean,string} 无标记）判别位——字符串字面量直通无红 + 数字字面量仍被 union 形状校验拒（双断言对）；`staticLike` 落 `booleanLike: true` 保持既有 authored-boolean 断言。
- `flux-core/src/renderer-definition-slots.test.ts`：`slotRuleRequiresBooleanLiteral` 判别矩阵（标记触发 / 纯 boolean 触发 / 各种 union 静默）。
- `flux-renderers-basic/surface-enhancements.test.tsx` confirm-string 用例本身即端到端回归网。

## Lesson

删除信息承载成员（`valueType`）并用派生代理（shape 形状）近似其行为时，若两类声明在代理面上**不可分辨**，必须为少数冲突位落显式标记，而不是放宽代理判据——放宽会波及所有同型声明。"全链验证必须在 turbo 全绿（而非单包绿）口径下记录"，turbo 取消传播会让失败包之后的活动变成假绿。
