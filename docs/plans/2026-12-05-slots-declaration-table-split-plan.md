---
status: active
mission: standalone
work-item: local:slots-declaration-split
verify: [typecheck, build, test, full-check]
---

# 2026-12-05-slots-declaration-table-split-plan M1b slots 声明表拆分（5 文件 <500 行，非行为改动）

> Source: `docs/plans/2026-12-05-post-mmr-governance-cleanup-plan.md` Phase 2 裁决（M1b slots 声明表 oversized 豁免的 M6 重开条件已满足，2026-12-05 裁决为需拆分）；上游豁免登记：`scripts/check-oversized-code-files.mjs` OVERSIZED_EXEMPTIONS
> Related: `docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md`（fields→slots Record 迁移的声明密度来源）、`docs/plans/2026-11-28-mmr-m6-doc-mechanism-alignment-plan.md`（豁免注记所引重开条件，已交付 2026-12-02）

## Current Baseline

- 5 份文件超 oversized ERROR 阈值（700 行）并持登记豁免（豁免注记原文声明"Split opportunity ... reopens with ... the M6 documentation-alignment pass"，M6 已于 2026-12-02 交付，重开条件满足；【2026-12-05 执行轮范围勘定】同款注记实为 5 处——第 5 处 `validation-collection.test.ts` 为 flux-compiler 内的 slots 声明表测试，归入本族）。【R1 m4 特征勘正】豁免文本"纯声明表无逻辑"仅对 `ai-renderer-definitions.ts` 成立；transfer/detail 三文件约 80% 为组件逻辑（state/effects/虚拟化/时序器），拆分轴须含组件内部分解（见 Goals/Phase 1）：
  1. `packages/flux-renderers-ai/src/ai-renderer-definitions.ts` — 719 行
  2. `packages/flux-renderers-form-advanced/src/transfer-renderer.tsx` — 743 行
  3. `packages/flux-renderers-form-advanced/src/detail-view/detail-field.tsx` — 716 行
  4. `packages/flux-renderers-form-advanced/src/detail-view/detail-view.tsx` — 712 行
  5. `packages/flux-compiler/src/validation-collection.test.ts` — 715 行（slots 声明表测试）
- 第 5 份豁免 `variant-field/variant-field-owner-contract.test.tsx`（700 行，恰在阈值）2026-12-05 另裁 **watch-only 维持**（其豁免注记自述 prettier 重排溢出 + 物理拆分复制 mock 样板无内聚收益，理由未被推翻）——不在本 plan 范围。
- 渲染器定义字段属保护区（`docs/context/ai-autonomy-policy.md` plan-first）；本 plan 为该门禁的 plan，执行前需独立 draft review 通过 + 人工授权落字。

## Goals

- 5 文件各自拆分至 <500 行（oversized WARN 阈值以下）。**拆分轴按 R1 M2 实测线数裁定**（声明表+binding 仅 ~100-113 行，单靠声明表外拆组件体仍 560-630 行，须组件内部分解）：`transfer-renderer.tsx` = 声明/binding 模块 + `TransferRenderer` + `TransferPane`（386-629 ≈245 行）独立模块；`detail-view.tsx` = 声明/binding + 组件 + commit/writeback helper 组（185-316）抽模块；`detail-field.tsx` = 声明/binding + 组件 + inline-editing 分支（341-493）抽模块；`ai-renderer-definitions.ts` = 按 renderer 族抽 sibling 模块（跨族共享常量 `SUBMIT_TYPE_LITERALS`/`submitTypeContract` 落共享叶模块〔R1 m1〕，**禁止 sibling 从聚合入口回导**〔防 sibling→index→sibling 环〕）；`validation-collection.test.ts` = 共享 fixtures 抽模块（fixtures 被 ~全部用例共用，复制即违 Non-Goal〔R1 m3〕）+ `Array.prototype.shift/unshift` 猴补丁用例（658-714）隔离成独立文件（本就无 vi.mock、无 hoisting 顾虑）。原路径 re-export 保持消费方 import 面零变化，**显式含非 binding 导出**（如 `TRANSFER_PANE_VIRTUAL_THRESHOLD` 被 `__tests__/transfer-windowing.test.tsx:10` 直引〔R1 m6〕）。
- **非行为改动**：registry 注册结果结构等价（判别验证=**函数安全结构指纹**：`_tmp/slots-split/snapshot-definitions.mts` 递归序列化 definition 树、函数成员映射 `fn:<name>` 稳定标记、键排序；拆分前基线 `snapshot.before.json` 已采集〔34.9KB，2026-12-05〕，拆分后重放 diff 必须零差异——`deepStrictEqual` 对函数按引用比较、跨重写不可行〔R1 M1〕，故采用指纹机制）；另加注册面钉：`aiRendererBindings` 数组拼接顺序与原 `bindComponent` 顺序逐位一致〔R1 m2，binding 顺序为 load-bearing〕。

## Non-Goals

- variant-field 测试文件（watch-only 维持，见 Current Baseline）。
- 声明内容/字段值的任何修改——纯结构性搬移。
- duplicates 基线中"declaration table inherent shape"族的收缩（拆分不减少 clones，仅移动；基线由其自身门禁管辖）。

## Infrastructure And Config Prereqs

- 判别快照基座已在 `_tmp/slots-split/`（snapshot-definitions.mts + vitest.snapshot.config.mts + snapshot.before.json 基线）——运行 `npx vitest run --config _tmp/slots-split/vitest.snapshot.config.mts` 产出 `snapshot.json`，与 before 逐 key diff。
- 相邻门禁预判（R1 m6）：flux-renderers-ai 的 `contract-honesty.test.ts` 会对新 sibling 文件做 readdirSync 扫描（新文件须过其 import 正则）；`check:duplicates` 按总 clone 计数门禁——搬移+新 import 块可能使计数越基线，**越线时逐 clone 归因裁决并如实披露，禁止静默 `--update-baselines`**。

## Task Route

- Type: `architecture change`（保护区：renderer definition fields——本 plan 即 plan-first 门禁凭据；用户 2026-12-05 显式指令"执行"即人工授权落字）
- Owner Docs: `docs/references/renderer-interfaces.md`、`docs/references/quick-reference.md`（若拆分改变文件组织叙述）
- Skill Selection Basis: 机械搬移 + 判别验证；不需要 grillme。

## Phase 1 — 逐文件拆分 + 等价判别

- [x] Fix: `ai-renderer-definitions.ts`（719）按 renderer 族抽 sibling 模块（如 `definitions/<family>.ts`），原文件聚合 re-export；拆分前后 definition 集合 结构指纹判别（`_tmp/slots-split` 机制）。（2026-12-05 执行〔executor 子代理 + orchestrator 复核〕：719→65 聚合器，新 sibling definitions/p0(363)/p1(209)/registry(110)/shared-contracts(17)；bindings 数组原序保持；指纹 diff 零差异。）
- [x] Fix: `transfer-renderer.tsx`（743）按声明表/组件实现职责拆分，原路径 re-export；同上判别。（2026-12-05 执行：743→458；新 transfer-pane.tsx(252)+transfer-utils.ts(44)；`TRANSFER_PANE_VIRTUAL_THRESHOLD` 经原路径 re-export；指纹零差异。【裁定偏差·cycle 规避】binding 留原文件、definition 移 sibling——声明模块 import 组件将成 sibling→aggregator 环。）
- [x] Fix: `detail-field.tsx`（716）/ `detail-view.tsx`（712）按声明表与组件职责拆分；同上判别。（2026-12-05 执行：detail-field 716→492〔definition(107)+inline-editing hook(233，闭包形参同名注入)+async leaf(11)〕；detail-view 712→497〔definition(103)+commit helpers(156)；rollbackCommittedWrites 因闭包 settleParentValidation 留组件〕；指纹零差异；binding 留原文件同上裁定。）
- [x] Fix: `validation-collection.test.ts`（715）slots 声明表按族拆分（测试文件拆分保持 suite 语义不变，测试计数前后一致判别）。（2026-12-05 执行：715→479 + fixtures(196，含去重的两份相同 detailRenderer 内联副本) + monkey-patch 隔离文件(72)；测试计数 23=22+1 保持；flux-compiler 598 passed。执行遗留 lint 未用导入已由 orchestrator 修复。）
- [x] Proof: 五文件拆分后均 <500 行；`check:oversized-code-files` 中对应 5 条豁免删除（豁免清单只减不增）；`pnpm --filter @nop-chaos/flux-renderers-ai test`、`pnpm --filter @nop-chaos/flux-renderers-form-advanced test`、`pnpm --filter @nop-chaos/flux-compiler test` 全绿。（2026-12-05 实测：18 文件全部 <500〔max 497〕；orchestrator 删 5 条豁免，ERROR 15→10、exempt 15→10、gate exit 0；三包测试 ai 875 / form-advanced 1115+1skip / flux-compiler 598 全绿。）

## Phase 2 — 全链验证与收口

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` 全绿（零新增红）。（2026-12-05 实测：typecheck 48/48 exit 0；build exit 0；lint exit 0〔执行轮修复 executor 遗留的 11 处未用导入：flux-compiler 测试 1 + form-advanced 10，纯导入面〕；`pnpm test` 全量 exit 0；`pnpm check` 全链 exit 0〔首轮在 knip 门禁报新文件 `shared-contracts.ts#SUBMIT_TYPE_LITERALS` 未使用导出，orchestrator 去 export 转本地常量〔grep 证实零外部消费者、指纹值不变〕后复跑 exit 0〕。）
- [x] Proof: `docs/logs/` 记录 + 豁免注记/登记面同步。（2026-12-05：豁免注记已在前序计划改写为 successor 指针、本计划交付后豁免本体删除〔15→10〕；`docs/logs/2026/12-05.md` 记录见当日条目。）

## Draft Review Record

- dispatch review #review-2026-12-05-slots-declaration-table-split-1-b8e057c5 to agent_b8e057c5-f9bb-4188-a25a-ebcfef42a351
- 2026-12-05: iteration 1, 共识 fail #review-2026-12-05-slots-declaration-table-split-1-b8e057c5
- dispatch review #review-2026-12-05-slots-declaration-table-split-2-b8e057c5 to agent_b8e057c5-f9bb-4188-a25a-ebcfef42a351
- 2026-12-05: iteration 2, 共识 pass #review-2026-12-05-slots-declaration-table-split-2-b8e057c5
- Round 2: 同一独立子代理 delta 复核。Verdict: **pass-with-minors**（0B/0M/3m）。M1 判别基座被 auditor 实机复跑证实可复现且与 before 基线逐字节一致（9s，diff clean）；`fn:<name>` 标记对同名异函数欠区分被记录为 move-only 场景可接受灵敏度取舍；A=Phase 1 残留 deepStrictEqual 措辞（已同步替换）、B=标题 4→5（已改）、C=收据语法（本轮 pass 收据落字后复查）。
- Round 1: Reviewer = 独立 fresh 子代理（2026-12-05，全读 5 文件+消费链+豁免登记核验）。Verdict: **fail**（0B/2M/7m）。M1=结构指纹判别跨重写不可实现→已改函数安全结构指纹机制（基座与 before 基线已实际落地 `_tmp/slots-split/`）；M2=3 组件文件单靠声明表外拆不可达 <500→已按实测线数写明组件内部分解轴（TransferPane 独立模块/detail-view helper 组 185-316/detail-field inline-editing 341-493）；m1=AI 跨族共享常量落共享叶模块+禁止 sibling 回导聚合入口；m2=binding 数组拼接顺序 load-bearing 已钉；m3=validation-collection 共享 fixtures 抽模块+猴补丁用例隔离；m4="纯声明表无逻辑"特征勘正；m5=格式（Type 值/Infrastructure 节）已补；m6=contract-honesty 新文件扫描、duplicates 越线归因裁决预声明、TRANSFER_PANE_VIRTUAL_THRESHOLD 显式 re-export 均已入计划。修正后待 R2 delta 复核。

## Execution

- Executor: agent_2ff038c0-364d-49ef-93f9-4ad141a334c8

## Verification

- Executor: 独立子代理 agent_2ff038c0-364d-49ef-93f9-4ad141a334c8（逐文件拆分+逐文件验证）；orchestrator sess_68aeedd1-c06f-4d01-8ba0-e40eeb16bdd7 复核指纹/豁免删除/遗留 lint 清理/全链门禁。
- 2026-12-05 五门禁：`pnpm typecheck` 48/48 exit 0；`pnpm build` exit 0；`pnpm lint` exit 0；`pnpm test` 全量 exit 0；`pnpm check` 全链 exit 0（含 knip 新导出修复后复跑）。
- 判别证据：结构指纹 diff 拆分后 4/4 零差异（`_tmp/slots-split/snapshot.json` vs `snapshot.before.json`，orchestrator 独立复跑）；`aiRendererBindings` 原序钉（p0→p1→registry→aiAux）；validation-collection 测试计数 23 保持；oversized 豁免 15→10（只减不增）、gate exit 0。

## Closure

- dispatch audit #audit-2026-12-05-slots-declaration-table-split-1-3f1c9d04 to agent_3f1c9d04
- accepted #audit-2026-12-05-slots-declaration-table-split-1-3f1c9d04: 独立 fresh-session closure audit（2026-12-05）对 live repo 逐项复核通过。① 行数实测：5 原文件 65/458/485/493/478 全 <500，sibling max 363（p0-renderer-bindings）；② 结构指纹独立复跑 `vitest --config _tmp/slots-split/vitest.snapshot.config.mts` 后 `snapshot.json` vs `snapshot.before.json` 零差异；③ export 面保持：ai 三导出（aiRendererBindings/aiRendererDefinitions/AiRendererSchema）原样，bindings 顺序 p0→p1→registry→aiAux 逐位一致；`TRANSFER_PANE_VIRTUAL_THRESHOLD` 经 transfer-renderer.tsx:33 re-export、消费方 `__tests__/transfer-windowing.test.tsx:10` 原路径直引可用；detail-field/detail-view definition 经原路径 re-export（原导出面与 HEAD 逐名比对无缺）；④ 环检查：新 sibling（definitions/_、transfer-pane、transfer-utils、detail-view definition/commit、use-detail-field-inline-editing、detail-field-async）零 aggregator 回导（仅引 `ai-renderer-definitions-aux.js` 叶模块，非环）；⑤ 豁免棘轮：5 条 M1b 豁免已删、variant-field 等其余豁免原样未动、`check:oversized-code-files` exit 0；⑥ 抽查门禁全绿：knip（7 shrinkable、exit 0）、deps-baseline、audit-renderer-metamodel-residue、docs-garbled 均 exit 0；`shared-contracts.ts#SUBMIT_TYPE_LITERALS` 证实为本地 const 无 export（knip 新命中已消）；⑦ 定向套件实跑 `flux-renderers-form-advanced` vitest：175 文件 / 1115 passed + 1 skipped，全绿；⑧ 范围诚实：git status 新/改集合与本 plan 交付物吻合；scripts/baselines/_.json 与 docs/research、docs/plans/2026-11-22-mmr-m0 的改动为并行姊妹计划 `2026-12-05-post-mmr-governance-cleanup-plan.md` Phase 3 的 shrink-only 登记（diff 注记自证 shrink-only、无新增豁免），非本 plan 越权；未见 flux-test-server/gateway 类并行 WIP；⑨ 行为嗅探：TransferPane 与 applyCommittedWrites 逐行比对 HEAD 均为 verbatim 搬移（闭包形参以同名 deps 对象注入 `{parentForm, scopePath, parentScope}`，调用点逐一同名传参；rollbackCommittedWrites 按计划因闭包 settleParentValidation 留组件）。Minor（不影响结论）：`packages/flux-renderers-ai/dist/definitions/shared-contracts.js` 中仍有构建期遗留的 SUBMIT_TYPE_LITERALS export（dist 为构建产物，下次 build 即消，非源码问题）。判定 accepted（0B/0M/1m）。
