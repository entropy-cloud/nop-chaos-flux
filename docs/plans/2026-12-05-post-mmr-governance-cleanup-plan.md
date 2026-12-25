---
status: active
mission: standalone
work-item: local:post-mmr-governance-cleanup
verify: [static-gates, typecheck, full-check]
---

# 2026-12-05-post-mmr-governance-cleanup-plan 元模型重构后治理面清偿（编排收口 + 挂起项裁决 + 登记基线诚实收缩）

> Source: `docs/analysis/2026-12-05-post-metamodel-refactor-architecture-analysis.md` §五 P1-2/P1-3/P1-4、P2-4/P2-6（P1-1 经 2026-12-05 复核勘误——见 Phase 1）
> Related: `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md`（MMR roadmap，使命完成 2026-12-02）、`docs/plans/2026-11-22-mmr-m0-react-hotfix-plan.md`（Deferred 裁决）、`docs/plans/2026-11-23-mmr-m1b-slots-record-migration-plan.md`（slots 声明表豁免重开）、`scripts/check-oversized-code-files.mjs`（5 份豁免注记）

## Current Baseline

- MMR 波 M0~M6 全部交付（逐 plan closure audit accepted，交付提交链 `defd78f56`→`45be3204c`），roadmap 头部 2026-12-02 宣告"使命完成"，但无 roadmap 级正式收口节（RM roadmap `docs/backlog/renderer-metamodel-roadmap.md` 有收口宣告先例可对照）。
- `tools/plan-status.mjs` 现行 guide 合法 status 值域 = `draft|active|held|cancelled|superseded|deferred`，**`completed` 为派生态、不可写入**；`--unfinished` 查询排除 deliveryReady=true 的计划——9 份 MMR plan（receipt integrity 全 PASS、deliveryReady=true）**未**污染在飞路由。真实问题 = 三种完成态约定并存（legacy 无字段 / wave12 frontmatter `status: completed`（非现行 guide 合法值）/ MMR `active`+完整收据）。
- M0 plan `Deferred But Adjudicated` 节登记 CRUD query-form 侧 deferral（`Successor Required: yes`，触发器=M4b profiler 轮或 CRUD query-input jank 证据）；M4b 已交付（`fa3f7f970`）且其 profiler 轮已发生，该 deferral **无评估记录、无 successor、无驳回记录**。
- M1b slots 声明表 5 份 oversized 豁免（`scripts/check-oversized-code-files.mjs` OVERSIZED_EXEMPTIONS：flux-renderers-ai/ai-renderer-definitions.ts 719 行、flux-renderers-form-advanced/transfer-renderer.tsx 743、detail-view/detail-field.tsx 716、detail-view/detail-view.tsx 712、variant-field/variant-field-owner-contract.test.tsx 700——注记原文"Split opportunity ... reopens with ... the M6 documentation-alignment pass"）；M6 已交付（`45be3204c`，2026-12-02），重开条件已满足，**无拆分立项也无驳回登记**。
- `scripts/baselines/deps-baseline.json` 登记 63 条 no-circular 签名，live 实测 53（`check:deps-baseline` 输出 tightening hint）——10 条陈旧签名待下向收缩。
- `check:knip-baseline` 输出 9 条可收缩登记。【draft review R1 勘正（B1/M1）：root-run knip 与 workspace 口径/knip.json entry 配置存在盲区分歧——`console/app.tsx` 是 `build-console.mjs:74` 的 esbuild 入口（`build:console` 在包 build 链内，**不可删**）；`StepTree`/`BridgeState`/`ViewerTraceCheckpoint`/`FakeLayer`/`FakeVectorSource`/`getCreateDesignerCoreMock` 经 grep 均有 live 消费者（run-timeline.tsx / spec-context.ts→runner.ts / trace-viewer.tsx / map-layer-manager.test.ts / designer-page.toolbar-reactivity.test.tsx）。逐符号裁决取代批量删除：仅删除经 grep+typecheck 证实零 live 消费者的符号（候选余 `nop-debugger/src/diagnostic-bundle.ts#ReplayBundleDeps`+`#ReplayRuntimeLike`，执行时复核），其余条目保留登记并在 knip-baseline note 披露 root-run 盲区。】上述文件均不在并行会话 WIP 修改集（WIP 集实测：gateway/daemon-server/runner/kernel 及 replica CSS/JSON 等）。
- `scripts/baselines/scanner-baselines.json` find-styling-suspects 登记 254，live 252（上向棘轮绿，下向收缩未做）。
- `scripts/baselines/renderer-metamodel-residue-whitelist.json` registry 项 `rm-reg-c2-family-assertion` 的 ref/理由双重陈旧：`renderer-definition-builder.ts` 现位于 **flux-core**（`packages/flux-core/src/renderer-definition-builder.ts`，非 flux-react），且理由所述 `as RegisteredRendererDefinition` 的类型已随 M1a 退役。
- `knip.json` 仍列已退役 mall-mobile 工作区，但该文件在并行会话 WIP 修改集中——本 plan 不触碰（Non-Goal）。

## Goals

1. MMR roadmap 补正式收口节（对齐 RM roadmap 收口宣告形态），编排层职责显式终止；分析报告 P1-1 机制定性勘误落字。
2. 两项挂起裁决落字：M0 CRUD deferral 评估裁决；M1b slots 声明表拆分裁决（判定 + successor plan 立项 + 豁免注记同步）。
3. 登记基线诚实收缩：deps 63→53、knip 逐符号裁决（删除证实零消费的死符号、其余保留登记+root-run 盲区披露）、styling 254→252、rm-reg-c2 ref/理由更新——收缩后全部门禁仍绿、`pnpm build` 仍绿。

## Non-Goals

- slots 声明表拆分的**实际执行**——属渲染器定义字段保护区（plan-first）+ 独立结果面，由本 plan 立项的 successor plan 承接（status: draft，待独立 draft review + 人工授权后执行）。
- duplicates 门禁阈值语义（8% vs live 2.37%）、scanner 存量系统性收缩计划、e2e 全量红漂移——登记观察事项，需人工/独立轨道裁决，本 plan 不动。
- `knip.json` mall-mobile 工作区行——并行会话 WIP 共享面，skip（移交后续会话）。
- MMR plan frontmatter 翻面——勘误后确认非问题（`completed` 不可写入；active+完整收据即现行约定），不改。
- 9 份 MMR plan 的 `> Plan Status:` 头部行补写——收据链已完整承载完成态，属外观改动，不做。

## Task Route

- Type: `docs/baselines bookkeeping`（Phase 3 含少量死导出删除——test-support/类型导出，无文件级删除〔R1 B1 裁决后〕，非契约面）
- Owner Docs: `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md`（编排收口对象）；`tools/plan-status.mjs` 帮助文本与 `docs/age-guides/plan-authoring-and-execution.md`（status 值域事实源）；`scripts/check-oversized-code-files.mjs`（豁免注记载体）
- Skill Selection Basis: 机械账务+基线收缩，形态单一；不需要 grillme。

## Infrastructure And Config Prereqs

- 无 infra 前置。deps live 签名集来源：`npx depcruise --config .dependency-cruiser.mjs --output-type json apps packages scripts`（deps-baseline.json `_header.source` 原文）。
- 并行会话 WIP 共存：本 plan 触碰面已逐一对照 `git status` WIP 集（66 文件），无交集；knip 收缩若因并行在飞产生瞬态 new hits，以披露+归因处理，不吸收并行 WIP 进基线。

## Phase 1 — 编排收口与报告勘误（纯 docs）

- [x] Add: `docs/research/2026-11-22-flux-metamodel-refactor-roadmap.md` 尾部（或头部终态行之后）追加 `## 执行收口（2026-12-05）` 节：交付提交链逐 milestone 哈希（M0 `defd78f56`/M1a `82e826344`+`a260e64f6`/M1b `ba916e822`+`cc61abf4d`/M2 `a09815554`/M3 `eeb516908`/M4 `238f30d24`+`28752c493`/M4b `fa3f7f970`/M5 `7da861f45`+`35b2205b5`/M6 `45be3204c`）、终态行原文引用、遗留挂起项指针清单（T4-4 / M4b×3 / M0 deferral 裁决指向本 plan / M3 retained 面 / M6 tombstone）、编排层职责终止声明。（2026-12-05 执行：节落于文件尾部，含交付链表/挂起指针/收口声明三段；M6 提交哈希 `45be3204c` 已补齐头部终态行"见 M6 plan 交付 commit"所指。）
- [x] Add: `docs/analysis/2026-12-05-post-metamodel-refactor-architecture-analysis.md` 追加 `## 勘误（2026-12-05，执行轮复核）` 节：P1-1 机制定性修正（frontmatter 合法值域不含 completed、`--unfinished` 排除 deliveryReady、MMR 计划未污染路由；真实残留问题=三种完成态约定并存的事实记录）；P1-2/P1-3/P1-4 的处置指向本 plan。（2026-12-05 执行：勘误节落于 §八 局限之后。）
- [x] Proof: 两文件增量自洽（收口节哈希与 git log 一致；勘误节与 `tools/plan-status.mjs` 现行行为一致）；`check:docs-garbled` 与 `check:active-doc-code-anchors` 不因增量变红。（2026-12-05 实测：docs-garbled exit 0，3 候选全为 2026-09-23 旧文档压缩 CSS 假阳性、非本轮文件；anchors 384 docs、1 whitelisted〔M6 tombstone〕/0 unregistered。）

## Phase 2 — 挂起项裁决落字

- [x] Decision: M0 plan `Deferred But Adjudicated` 节追加 2026-12-05 裁决行——触发窗口已过（M4b profiler 轮已交付且未记录 CRUD query-input jank 证据）→ **维持 watch-only 挂起**（不立项、不驳回），显式改写触发器为"下一次任何涉及 CRUD 查询表单的 profiler 轮"；裁决依据=live 无 jank 证据记录（如实引用 11-28 M4b profiler 对照与后续 arm 轮审计均无该面命中）。
- [x] Decision: M1b slots 声明表拆分裁决 = **需拆分**（依据：AGENTS >500 行评估规则、豁免注记的 M6 重开条件已满足、743 行声明表的可维护性）；`variant-field/variant-field-owner-contract.test.tsx`（700 行，恰在 ERROR 阈值上）**另裁为 watch-only 维持**——其豁免注记自成文理由（prettier 重排溢出 + 物理拆分复制 mock 样板无内聚收益）未被推翻，不并入声明表拆分。——新建 successor plan `docs/plans/2026-12-05-slots-declaration-table-split-plan.md`（status: draft，mission: standalone，work-item: local:slots-declaration-split；显式声明保护区 plan-first 待独立 draft review + 人工授权后执行）。【执行轮范围勘定并披露】同款声明表注记 live 实为 5 处（拟制时点枚举 4 处漏计 `packages/flux-compiler/src/validation-collection.test.ts` 715 行——其豁免理由与 4 渲染器文件逐字相同、属声明表族，与 variant-field 的 mock 样板理由不同族），successor 范围已同步扩为 5 文件；该勘定属同族同理由的枚举修正，非范围扩张裁决。
- [x] Fix: `scripts/check-oversized-code-files.mjs` **5 处声明表豁免注记**尾句（"Split opportunity (extract slot-record fragments into sibling modules) reopens with the next renderer slice that touches this file or the M6 documentation-alignment pass."）改写为指向 successor plan（"Split adjudicated 2026-12-05 ... successor plan docs/plans/2026-12-05-slots-declaration-table-split-plan.md drafted"）；variant-field 第 6 处注记尾句措辞不同〔variant-field slice + mock 样板理由〕，本项不动它、其处置见上一条 Decision——豁免数值与文件集不变，门禁行为不变。（2026-12-05 执行：5 处已改写，variant-field 未动。）
- [x] Proof: `check:oversized-code-files` exit 0（豁免面不变）；successor plan 文件 frontmatter/结构符合 plan guide 模板（status: draft 合法值）。（2026-12-05 实测：exit 0，294 warnings / 15 errors / 15 exempt 与执行前一致。）

## Phase 3 — 登记基线诚实收缩

- [x] Fix: deps-baseline 63→53——运行 `npx depcruise --config .dependency-cruiser.mjs --output-type json apps packages scripts` 取 live 签名集（**WIP 树读数披露**：与 knip 同受 66 文件并行 WIP 影响，若 WIP 落地后出现新环属新增面按既有登记制处理，不属本次收缩引入），与登记 63 条 diff，移除 10 条陈旧签名（逐条确认其文件对/路径已不存在或环已解），`_header.lastUpdated` 更新 + 追加 note（收缩清单逐条列出 + 本 plan 出处）。`check:deps-baseline` 收缩后 exit 0 且 tightening hint 消失。
- [x] Decision: knip 9 条**逐符号裁决**（R1 M1 改判，取代批量删除）：对每条 grep 全仓 live 消费者——`console/app.tsx`（esbuild 入口，不删）、`StepTree`/`BridgeState`/`ViewerTraceCheckpoint`/`FakeLayer`/`FakeVectorSource`/`getCreateDesignerCoreMock`（R1 已证有消费者，保留登记）——仅删除证实零消费者的符号（候选：`diagnostic-bundle.ts#ReplayBundleDeps`+`#ReplayRuntimeLike`，执行时 grep+typecheck 复核）；保留条目在 `scripts/baselines/knip-baseline.json` notes 披露 root-run knip 盲区（root-run vs workspace/knip.json entry 口径分歧，逐条列出消费者证据）；若确有删除项，同步收缩对应基线行 + `_header.counts`。
- [x] Fix: styling 254→252——`scripts/baselines/scanner-baselines.json` find-styling-suspects 收缩 + notes 追加（本 plan 出处；执行时 live 复核命中数并确认为已修复面后再收缩，254/252 为拟制时点读数）。
- [x] Fix: `renderer-metamodel-residue-whitelist.json` rm-reg-c2——ref 改 `packages/flux-core/src/renderer-definition-builder.ts`（现行行号以 live 为准），reason 改写为现行 live 形态（builder 迁移至 flux-core + `RegisteredRendererDefinition` 类型已退役的现行断言形态，逐字以 live 代码为准）。白名单只减不增纪律：本项为**同一裁决项的信息更新**，非新增豁免。
- [x] Proof: `check:deps-baseline`、`check:knip-baseline`、`check:scanner-baselines`、`check:audit-renderer-metamodel-residue` 全部 exit 0；受删除影响的包（flux-test-server/flow-designer-renderers/flux-renderers-map/nop-debugger）typecheck + vitest 全绿。

（2026-12-05 执行记录：① deps 63→53，10 条 stale 签名逐条比对 live depcruise 后移除〔9 条 flux-core type-only 环系 M1a 期登记、环形态已在后续演进中消解 + 1 条 runner→spec-window 已被重构消除〕，hint 消失、exit 0；② knip 逐符号裁决结果好于预期——`ReplayBundleDeps`/`ReplayRuntimeLike` 已随 debugger 辅助抽取提交〔3decd6855/986ca9b78〕从源码消失，2 条基线行属纯陈旧登记，直接收缩 590→588、**零代码删除**〔B1 的 build 风险自然消除〕；其余 7 条经 grep 证实各有 live 消费者，保留登记 + root-run 盲区披露 note；③ styling 254→252，live 复核恰 252 后收缩，hint 消失；④ rm-reg-c2 ref 更新至 `packages/flux-core/src/renderer-definition-builder.ts:33`〔live 复核 `as RendererDefinition` 确在 :33〕+ reason 改写现行形态，residue 门禁 8 抑制点/4 登记项/零未裁决命中、exit 0。四门禁全绿。）

## Phase 4 — 全链验证

- [x] Proof: `pnpm typecheck` exit 0（48 包）；`pnpm build` exit 0（R1 B1 要求——覆盖 build-console esbuild 入口面）；`pnpm --filter @nop-chaos/flux-test-server test` 及其余受影响包定向测试全绿。（2026-12-05 实测：typecheck 48/48 exit 0；build 45 cached/48 exit 0〔含 console esbuild 入口〕；fts 测试首跑 1 例 flake 失败、隔离复跑 408/408 全绿——与 arm7 日志记载的同型 flake，非本计划引入；因逐符号裁决终态为零代码删除，其余包无受影响面。）
- [x] Proof: `pnpm check` 全链 exit 0（零新增红；继承红逐项归因披露）。（2026-12-05 实测：exit 0，test:scripts 48 文件/342 用例/2 skipped 全绿，250.9s。）

## Draft Review Record

- Round 1: Reviewer = 独立 fresh 子代理（2026-12-05）。Verdict: **fail**（1B/2M/4m）。B1=console/app.tsx 为 build-console.mjs:74 esbuild 入口、删除破 build 且 Phase 4 原 verify 不可见→已改判不删+Phase 4 补 `pnpm build`；M1=9 条 knip 条目经 grep 多数有 live 消费者（root-run knip 盲区）→已改逐符号裁决+盲区披露；M2=variant-field 测试文件不属声明表族→已 narrowed 至 4 文件+该文件 watch-only 另裁；m1=M4 哈希补 `28752c493`；m2=deps 收缩补 WIP 披露；m3=第 5 处注记尾句措辞差异已显式排除；m4=styling 读数改"执行时复核"措辞。
- dispatch review #review-2026-12-05-post-mmr-governance-cleanup-1-c294b3ec to agent_c294b3ec-3db0-46b6-9adc-ec1583a2ff25
- 2026-12-05: iteration 2, 共识 pass #review-2026-12-05-post-mmr-governance-cleanup-1-c294b3ec
- Round 2: Reviewer = 同一独立子代理（delta 复核，2026-12-05）。Verdict: **pass-with-minors**（0B/0M/1m）——七项修订逐一对照 live 计划文本核验 faithful；新增 m5（Task Route "未用文件"措辞残留在 B1 裁决后失准，非阻塞）已随手修正；审查员确认 B1 破坏路径完全闭合（文件保留 + build 门禁补入）、knip 逐符号裁决与 R1 grep 证据一致（ReplayBundleDeps 零命中、ReplayRuntimeLike 在 replayer.ts 本地使用——执行时复核）。计划可激活执行。

## Execution

- Executor: sess_68aeedd1-c06f-4d01-8ba0-e40eeb16bdd7

## Verification

- Executor: 本文会话（拟制+执行同会话；draft review 与 closure audit 均为独立 fresh 子代理）
- 2026-12-05 全链：`pnpm typecheck` 48/48 exit 0；`pnpm build` 48 tasks exit 0；`pnpm --filter @nop-chaos/flux-test-server test` 复跑 408/408（首跑 1 例非本批次 flake，arm7 同型在案）；`pnpm check` 全链 exit 0（39 门禁 + test:scripts 342/2skipped，250.9s）；四收缩门禁（deps/knip/scanner/residue）单独复跑均 exit 0 且 tightening hint 全部消除。Phase 1 proof：docs-garbled exit 0（3 候选为 2026-09-23 旧档压缩 CSS 假阳性）、active-doc-code-anchors 384 docs / 1 whitelisted / 0 unregistered。

## Closure

- dispatch audit #audit-2026-12-05-post-mmr-governance-cleanup-1-a1e4847d to agent_a1e4847d-13ae-4fe7-8c91-e22d3925285f
- accepted #audit-2026-12-05-post-mmr-governance-cleanup-1-a1e4847d: verdict pass-with-minors (0 Blocker / 0 Major / 1 minor), fresh-session live-repo spot-check 2026-12-05. Key results: (1) roadmap `## 执行收口（2026-12-05）` present; all 13 milestone hashes (defd78f56…45be3204c) verified in git log; section's terminal state matches header 2026-12-02 终态行. (2) analysis 勘误节 matches live `tools/plan-status.mjs` — WRITABLE = draft|active|held|cancelled|superseded|deferred (completed derived), `--unfinished` filter at line 155 excludes deliveryReady. (3) M0 plan line ~186 carries the 2026-12-05 watch-only adjudication with rewritten trigger. (4) successor plan 2026-12-05-slots-declaration-table-split-plan.md exists, status: draft, scope 5 files, variant-field excluded with rationale. (5) exactly 5 declaration-table notes rewritten to successor pointer in check-oversized-code-files.mjs; variant-field note untouched; gate exit 0, 294 warnings / 15 errors / 15 exempt. (6) deps-baseline 53/53 live, gate exit 0, no tightening hint, shrink note lists all 10 removed signatures. (7) knip types 588; ReplayBundleDeps/ReplayRuntimeLike absent from diagnostic-bundle.ts source (only local ReplayRuntimeLike interface in replayer.ts, per note); kept entries spot-checked StepTree / ViewerTraceCheckpoint / FakeVectorSource — live consumers confirmed; gate exit 0. (8) scanner find-styling-suspects registered 252 = live recount 252, gate exit 0. (9) rm-reg-c2 ref → packages/flux-core/src/renderer-definition-builder.ts:33, live line 33 = `} as RendererDefinition;`; residue gate exit 0, 8 suppression points / 4 registry items / zero unadjudicated. (10) independently re-run gates all exit 0: deps / knip / scanner / residue / oversized / docs-garbled / active-doc-code-anchors (384 docs, 1 whitelisted, 0 unregistered). (11) git status contains only this plan's expected file set (11 paths incl. untracked plan/analysis files); no out-of-scope modifications. Minor m6 (fixed by auditor during receipt): Phase 2 M0-deferral Decision checkbox was left unticked although the adjudication verifiably landed at M0 plan line ~186 — ticked after live verification, no content change.

## Deferred But Adjudicated

- duplicates 门禁阈值语义（8% vs live 2.37%）与 scanner 存量收缩：登记观察，需人工裁决是否立项。
- `knip.json` mall-mobile 工作区行清理：并行 WIP 共享面，移交后续触碰 knip.json 的会话。
- MMR plan 完成态约定归一（三种并存形态）：事实记录于分析报告勘误节，归一与否需 guide 维护者裁决。
