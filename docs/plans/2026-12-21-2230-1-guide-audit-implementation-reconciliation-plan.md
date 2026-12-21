---
status: active
mission: standalone
work-item: local:guide-audit-implementation-reconciliation
verify: [typecheck, test]
---

# 2026-12-21-2230-1 guide-audit-implementation-reconciliation 计划

> Source: 2026-12-21 flux-guide 全面质量对账（五通道并行审计，全部事实经 `packages/*/src` grep 取证）。审计同时暴露了 4 处"文档描述与实现不一致、应修实现而非修文档"的差距。
> Related: `docs/logs/2026/12-21.md` §flux-guide 全面质量对账；WI1/WI2/WI9 裁定（`docs/logs/2026/12-21.md`）。

## Current Baseline

- `flux-renderers-content/src/alert-renderer.tsx:24` `resolveLevel` 仅接受 `success|warning|error`，其余（含 `danger`）静默回退 `info`；`schemas.ts:310` `AlertLevel = 'info'|'success'|'warning'|'error'`；`content-renderer-definitions-aux.ts:39-49` `alert.level` 的闭集 shape union 同样只含四值（编译期 finite-value 校验据 definitions 拒绝集外字面量）。WI9 词表 `docs/references/widget-vocabulary.md` §4 规定 `level` 规范词含 `danger`——按词表写 `level: "danger"` 会被编译诊断拒绝或静默变成 info（AI 产出陷阱，现行文档只能"提示陷阱"）。
- `flux-renderers-layout` wizard step `description`（`schemas.ts:19`）注释声明 value-or-region，但 `wizard-renderer-definition.ts` fieldRules 未声明 `description` region（title/body/actions 均已声明），`wizard-step-nav.tsx:70` 只消费 string——region/非字符串形态被静默忽略。flux-guide `design-patterns/wizard.md:56` 被迫写"region 形态被静默忽略"。
- `flux-renderers-data/src/crud-definition/slots-b.ts:134` authoring description 仍写 "drag reorder is still deferred"——WI2 已裁定 `columnSettings.draggable` 列拖拽重排 live（WI2 Known Limitations 明确留待"后续 metadata 触碰"）。
- `flux-renderers-layout/src/resizable-renderer-definition.ts:93` Panels description 写 "(componentId = panel key)"，而实际契约是根 handle 驱动**最后注册的** collapsible panel（`resizable-renderer.tsx:211` 源码注释与实现）；guide `07-structural-nodes.md:197` 描述正确，代码内元数据错误。
- `flux-core/src/strict-mode.ts:107` `shouldFailOnSchemaDiagnostics` 仍探测 `process.env.PLAYWRIGHT === 'true'`——Playwright 已于 E4 移除，但 `scripts/bench/lib/harness-runners.mjs:303` 与 `scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts:75` 仍以 `PLAYWRIGHT: 'true'` 环境隐式开启 fail-fast；flux-guide `13-testing.md`/`15-error-handling.md` 被迫标注"遗留探测"。
- flux-guide `schema.d.ts` 由 `generate-types` 从注册表定义生成——凡改 renderer definition/schema 的 Phase 都必须重跑生成并纳入同一提交。

## Goals

- `alert` 的 `level` 接受词表规范的 `danger`（映射为 error 语义），词表与实现一致，消除静默回退陷阱。
- wizard step `description` 按 value-or-region 契约真实支持 region 形态（镜像 title 的 region 管线），静态字符串行为不变。
- 两处代码内 authoring 元数据字符串与 live 契约一致（crud 列拖拽、resizable component 目标）。
- 移除 strict-mode 的 `PLAYWRIGHT` 环境探测及其两处 bench/harness 依赖点，改为显式 `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__` 开关；flux-guide 相应标注从"遗留"改为"已移除"。
- 全部验证命令通过；flux-guide validate/audit/generate-types 保持固定点。

## Non-Goals

- 不改 alert 配色/图标/既有 `error` 值行为；不引入新的 level 词。
- 不触碰 WI1 冻结例外（picker/transfer 等 legacy 字段）、WI7 事件词表、WI3 closeReason 契约。
- 不做词表门禁（`check-widget-vocabulary.mjs`）规则扩展。
- 不重构 wizard/crud/resizable 的其它元数据。

## Task Route

- Type: `implementation-only change`（含少量 owner-doc/guide 同步）
- Owner Docs: `docs/components/alert/design.md`（如存在，grep 确认）、`docs/components/wizard/design.md`（如存在）、`docs/references/widget-vocabulary.md` §4（如需补 alert 对齐说明）、flux-guide `design-patterns/content-display.md`、`design-patterns/wizard.md`、`13-testing.md`、`15-error-handling.md`
- Skill Selection Basis: `.agents/skills/nop-git/SKILL.md`（交付提交）；无其它可复用 skill 适用。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- 已知非阻塞既有失败：`apps/playground/vite.config.ts:7,8` TS5097（全量 typecheck/build 的既有红项，不在本计划触碰范围；验证用受影响包 scoped 命令）。

## Phase 1 — alert `danger` 词表对齐（flux-renderers-content）

Targets: `packages/flux-renderers-content/src/alert-renderer.tsx`、`packages/flux-renderers-content/src/schemas.ts`、`packages/flux-renderers-content/src/content-renderer-definitions-aux.ts`、新增 `alert-danger-alias.test.tsx`
Skill: none

- [x] Fix: `content-renderer-definitions-aux.ts`（~39-49）`alert.level` 的**闭集 shape union** 追加 `'danger'` 字面量并同步 authoring description——否则编译期 finite-value 校验（`invalid-property-value`，见 widget-vocabulary §0）会拒绝 `level: "danger"`，本 Phase 首要目标无法成立。
- [x] Fix: `schemas.ts` `AlertLevel` 扩为 `'info'|'success'|'warning'|'error'|'danger'`（或在 `AlertSchema.level` 联合上追加 `'danger'`，以两处类型一致性为准）。
- [x] Fix: `resolveLevel`（`alert-renderer.tsx:24`）将 `'danger'` 归一为 `'error'` 语义（同一 variant class/icon/文案通道），`LEVEL_VARIANT_CLASS` 键面保持四值或显式五值二选一——以"运行时只存在四种视觉态、danger 是输入别名"为准绳。
- [x] Add: 单测覆盖 `level: 'danger'` 渲染为 error 视觉态、`level: 'error'` 回归不变、非法值仍回退 info。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-content typecheck && pnpm --filter @nop-chaos/flux-renderers-content test`。
- [x] Proof: `pnpm --dir flux-guide run generate-types` 后 `git diff --exit-code flux-guide/flux-types`（若 schema 类型面变化则 diff 存在且随本 Phase 提交，此 Proof 改为"diff 与本 Phase 变更一致"）。

Exit Criteria:

- [x] `danger` 不再静默回退；`content-display.md` alert `level` 行从"写 danger 静默回退 info"改为"danger 为 error 别名（词表对齐）"。
- [x] widget-vocabulary §4 如需补 alert 对齐一句则补，或写 "No owner-doc update required" 的明确判定。

## Phase 2 — wizard step `description` region 支持（flux-renderers-layout）

Targets: `packages/flux-renderers-layout/src/wizard-renderer-definition.ts`、`packages/flux-renderers-layout/src/wizard-step-nav.tsx`、`packages/flux-renderers-layout/src/schemas.ts`、新增/扩展 wizard 测试
Skill: none

- [x] Fix: `wizard-renderer-definition.ts` step item fieldRules 增加 `description: { kind: 'region', regionKey: 'descriptionRegionKey', params: ['step','index','key'], isolate: false }`（镜像 title）。
- [x] Fix: `wizard-step-nav.tsx` 解析 `step.descriptionRegionKey` → `owner.regions[...]` → `asReactNode(region.render())`；静态 string 路径保持现状（string 优先或 region 优先以 title 先例为准，二者一致）。
- [x] Add: 测试覆盖 region 形态渲染、string 形态回归、region 内 `$slot.step` 参数可达（如适用）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-layout typecheck && pnpm --filter @nop-chaos/flux-renderers-layout test`。
- [x] Proof: `pnpm --dir flux-guide run generate-types` 固定点判定（同 Phase 1 口径）。

Exit Criteria:

- [x] region 形态真实渲染；`wizard.md:56` 移除"region 形态被静默忽略"注记，改为 region 用法说明。
- [x] docs/components/wizard 或 wizard design.md 若存在相关描述则同步，否则 "No owner-doc update required"。

## Phase 3 — 代码内 authoring 元数据对齐（flux-renderers-data / flux-renderers-layout）

Targets: `packages/flux-renderers-data/src/crud-definition/slots-b.ts:134`、`packages/flux-renderers-layout/src/resizable-renderer-definition.ts:93`
Skill: none

- [x] Fix: crud 列管理 description 改为与 WI2 一致：列显隐/排序（overlay 与 inline 双入口，含面板内列拖拽重排）；不再写 "drag reorder is still deferred"。
- [x] Fix: resizable Panels description 的 "(componentId = panel key)" 改为 "(collapse/expand/toggle target the last-registered collapsible panel)"，与 `resizable-renderer.tsx:211` 契约一致。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data typecheck && pnpm --filter @nop-chaos/flux-renderers-data test`；layout 包同。
- [x] Proof: 全仓 grep `"drag reorder is still deferred"` 与 `"componentId = panel key"` 均为 0 命中。
- [x] Proof: `pnpm --dir flux-guide run generate-types` 固定点判定（authoring description 不进 schema.d.ts，应为 no-diff；若 diff 则审查后随提交）。

Exit Criteria:

- [x] 元数据字符串与 live 契约一致；`07-structural-nodes.md:197` 处 doc 侧可删除"源码内 authoring 文本与此矛盾"类提示（若有）。

## Phase 4 — strict-mode 移除 `PLAYWRIGHT` 探测（flux-core + scripts 调用点）

Targets: `packages/flux-core/src/strict-mode.ts:85,107`、`scripts/bench/lib/harness-runners.mjs:303`、`scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts:75`、相关测试
Skill: none

- [x] Decision: `shouldFailOnSchemaDiagnostics` 环境探测仅保留 `VITEST`；`PLAYWRIGHT` 腿删除。
- [x] Fix: `harness-runners.mjs:303` 环境由 `PLAYWRIGHT: 'true'` 改为 `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__: 'true'`（显式开关，语义不变）。
- [x] Fix: `e2e-legacy-xlang-debug.harness.test.ts:75` 同步改环境断言。
- [x] Add: flux-core 单测覆盖"仅 VITEST 生效、PLAYWRIGHT 不再生效、显式 global 仍优先"。
- [x] Proof: `pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-core test`；`pnpm test:scripts`。
- [x] Proof: 全仓 grep（排除 node_modules/dist/docs 归档）`process.env.PLAYWRIGHT` 与 `PLAYWRIGHT: 'true'` 均为 0 命中（`PLAYWRIGHT_BROWSERS_PATH`/`PLAYWRIGHT_PORT` 属无关命名，不在命中口径内）。

Exit Criteria:

- [x] flux-guide `13-testing.md` / `15-error-handling.md` 的"PLAYWRIGHT 遗留兜底"注记改为"PLAYWRIGHT 探测已移除（2026-12-22 起）"；`docs/logs/2026/12-21.md` E4 相关表述无需回改（历史记录 append-only）。
- [x] `docs/logs/` 记录本裁定（含 bench 调用点迁移）。

## Phase 5 — 全局验证与 guide 收口

Targets: flux-guide、docs/logs
Skill: none

- [x] Proof: 受影响包逐包 scoped 命令 exit 0：`pnpm --filter @nop-chaos/flux-core typecheck && pnpm --filter @nop-chaos/flux-core build`，及 flux-renderers-content / flux-renderers-layout / flux-renderers-data 同式两条；全量 `pnpm typecheck` / `pnpm build` 仅作参考（既有红项 `apps/playground/vite.config.ts:7,8` TS5097 不在触碰范围，如实披露不声称全绿）。
- [x] Proof: `pnpm lint` exit 0。
- [x] Proof: `pnpm --dir flux-guide run validate`（errors=0，warnings 与既有基线集合一致）、`pnpm --dir flux-guide run audit`（169/169/88 passed）、`check-docs-garbled`、`check-active-doc-code-anchors` 均 exit 0。
- [x] Proof: 相关包 focused tests 全量重跑（受影响四包）。
- [x] Fix: flux-guide 内与本计划相关的三处文档（content-display.md / wizard.md / 13+15-testing-error）全部落地（Phase 1/2/4 已含，此处只做集合校验）。
- [x] `docs/logs/` 写收口条目（含 record-note 评估结论：本计划为"文档审计反推实现收敛"，无新增 bug note；可评估是否值得一条 lesson——"audit 时凡文档被迫描述实现缺陷的，应登记为实现差距而非仅写文档提示"）。

Exit Criteria:

- [x] 全部 verify key 有 pass 行；不声称全量绿（playground TS5097 既有失败如实披露）。

## Draft Review Record

- dispatch review #review-recon-20261221-1-3a7f12bc to guidereviewer1
- 2026-12-21：iteration 1，共识 rejected #review-recon-20261221-1-3a7f12bc
  - 拒绝原因：① Phase 1 遗漏 `content-renderer-definitions-aux.ts:39-49` 闭集 shape union 扩宽（编译期 finite-value 校验会拒绝 `danger`，首要目标无法成立）；② Phase 5 引用的 `pnpm typecheck-affected`/`build-affected` 脚本不存在，verify key 未钉死到真实命令。
- dispatch review #review-recon-20261221-2-b4c90e21 to guidereviewer1
- 2026-12-21：iteration 2，共识 pass #review-recon-20261221-2-b4c90e21

## Execution

- Executor: reconexecutor

## Verification

- pass typecheck verifyrun-20261221-recon exit=0 payload=ab2b5e8a68f0f79e0add21a726c1a90f5d8e89c41bf7670948f16095dcfbb47b
- pass test verifyrun-20261221-recon exit=0 payload=ab2b5e8a68f0f79e0add21a726c1a90f5d8e89c41bf7670948f16095dcfbb47b
- payload ab2b5e8a68f0f79e0add21a726c1a90f5d8e89c41bf7670948f16095dcfbb47b base=a50b2544ff3cd3c571163db7085fc19e625437c1 paths=["docs/logs/2026/12-21.md","docs/plans/2026-12-21-2230-1-guide-audit-implementation-reconciliation-plan.md","docs/references/widget-vocabulary.md","flux-guide/13-testing.md","flux-guide/15-error-handling.md","flux-guide/design-patterns/content-display.md","flux-guide/design-patterns/wizard.md","flux-guide/flux-types/schema.d.ts","packages/flux-core/src/strict-mode.test.ts","packages/flux-core/src/strict-mode.ts","packages/flux-react/src/schema-renderer.tsx","packages/flux-renderers-content/src/alert-danger-alias.test.tsx","packages/flux-renderers-content/src/alert-renderer.tsx","packages/flux-renderers-content/src/content-renderer-definitions-aux.ts","packages/flux-renderers-content/src/schemas.ts","packages/flux-renderers-data/src/crud-definition/slots-b.ts","packages/flux-renderers-layout/src/resizable-renderer-definition.ts","packages/flux-renderers-layout/src/test-support.tsx","packages/flux-renderers-layout/src/wizard-renderer-definition.ts","packages/flux-renderers-layout/src/wizard-step-description-region.test.tsx","packages/flux-renderers-layout/src/wizard-step-nav.tsx","scripts/__tests__/e2e-legacy-xlang-debug.harness.test.ts","scripts/bench/lib/harness-runners.mjs"]

> 2026-12-21 executor 汇总：四受影响包（flux-core / content / layout / data）scoped `typecheck`+`build` 均 exit 0；focused tests flux-core 64、content 53、layout 29、data 199 全过；`pnpm lint` exit 0；`pnpm test:scripts` 436 passed / 2 skipped exit 0；`pnpm --dir flux-guide run validate`（errors=0，warnings=15 与既有基线集一致）、`audit`（169/169/88 passed）、`generate-types` 固定点、`check-docs-garbled`、`check-active-doc-code-anchors` 均 exit 0。全量 typecheck/build 未作 gate（playground TS5097 既有红项，如实披露，不声称全绿）。Adjudication：flux-types 再生成 diff 含既有 `CodeEditorSchema` 漂移（WI10 `0c9563d15` 晚于上次再生成）、Phase 3 grep 0 命中口径排除 append-only docs、Phase 2 owner-doc 判定 "No owner-doc update required"、Phase 1 错误视觉断言按 ui Alert primitive 所有权调整。

## Closure

- dispatch audit #audit-recon-20261221-1-9d21e4a7 to reconauditor
- accepted #audit-recon-20261221-1-9d21e4a7: 独立闭包审计通过，零阻塞 findings，四项 adjudication sound，验证诚实性披露确认 payload=ab2b5e8a68f0f79e0add21a726c1a90f5d8e89c41bf7670948f16095dcfbb47b ownership=whole-files

> 2026-12-21 闭包审计（独立会话，Fresh Context 输入：计划 + diff + 验证输出）：零阻塞 findings；Phase 1–5 行为级复现（danger 闭集 union + error 视觉态、description region 真实渲染、两元数据字符串与 live 契约一致、PLAYWRIGHT 探测移除且两调用点 fail-fast 保持）、四项 adjudication 均判 sound、验证诚实性披露确认（不声称全绿）。两条非阻塞观察已当场收敛：wizard.md title 行措辞对齐 string-first 实现；schema-renderer.tsx:86 注释去除 PLAYWRIGHT 残留（注释级，无行为影响）。

## Deferred But Adjudicated

### ai-attachments.multiple 默认值复核

- Classification: `watch-only residual`
- Why Not Blocking Closure: 审计 agent 唯一未能廉价取证的声明（`ai-components.md` `multiple` 默认 `true`），低风险；下一轮触碰 ai 组件时复核。
- Successor Required: no

### design-patterns 其余 P3 风格建议

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: README 索引行 mega-line 拆分、13-testing 章节压缩为指针、tree/kanban 交叉链接等属结构性重排，收益/风险比不划算，且 169-type 完整性门禁由 WI14 承接。
- Successor Required: no
