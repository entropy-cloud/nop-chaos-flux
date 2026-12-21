---
status: active
mission: style-system-refactor
work-item: M1-WI14
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI14 复刻页试点迁移

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI14；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5/§6
> Related: WI3 层契约、WI4 token 单源、WI5 控件 token、WI6 Portal scope（`ea437335d`）、WI7–WI13（`55fb901b2`/`61828dbc5`/`4c830dae0`/`c1ba352b4`/`af49f8454`/`b0e621423`/`4e11c843e`）

## Current Baseline

- WI4 收敛共享 token 值；页面 scope 的共享 token 覆盖与 global `:root --repl-*` 登记为后续清理。WI4 计划明确“现有页面 scope 覆盖保持视觉不变，交 WI15”。本计划把试点页（Airtable、Notion、Sundial）的重造皮肤/重复 token/`!important` 收敛作为 WI14 交付，并在 WI15 handoff 中重新调和 WI4 的措辞（试点页由 WI14 处理，其余由 WI15）。
- 试点页 CSS（实测）：`airtable-replica.css` 855 行 / 1 个 `!important`；`notion-replica.css` 752 / 0；`sundial-replica.css` 847 / 41；合计 **2,454 行 / 42 个 `!important`**。**不在 WI14 范围**：`complex-pages/shared/replication.css`（976 / 20，消费者为 mobile replication hosts 等，非试点页，且 global `--repl-*` 为 WI4 登记债务）与 `styles-theme-utilities.css`（189 / 2，app-global，import flow-designer-nodes、base body theme、stack utilities、react-flow important）→ 明确交 WI15/app 壳层。
- 试点页 schema：`airtable-grid.json`、`notion-database.json`、`sundial-{workbench,analytics,detail,settings,todo-dialog}.json`（JSON+CSS 约束；schema 编辑仅限 `className`/`classAliases` 字符串，`variant`/renderer/field 变更需单独裁决；guard 为 `page-schemas-validation` 与 `static-analysis-superset`）。
- 试点页存在三类规则，必须区分（不得笼统“删除同名 token”）：
  - `brand-anatomy`：`--at-*`/`--nt-*`/`--sd-*` 品牌 token、品牌色/密度/圆角、`!important` 压过公共控件的品牌解剖（如 `.sd-checkbox [data-slot='checkbox']`、`.sd-btn[data-slot='button']`、`.sd-dialog input…`）→ **默认保留**，仅当与公共控件默认完全重复且有 computed 证明时合并。
  - `light-isolation`：`airtable-replica.css:33-69`/`notion-replica.css:33-74` 等把 `--background/--foreground/--card/…/--table-header-bg/--table-striped-bg` 固定为浅色，显式目的为“隔离 light-only replica 免受全局 dark”。这些不是重复 base token（值不同/意图不同）→ **保留并登记**；只有**在每个被探测状态/模式（light 与 dark）下**逐 token computed 相等才可删除。
  - `duplicate-scope`：`.at-root, .at-dialog` / `.nt-root, .nt-dialog` / `.sd-root, .sd-dialog` 两份相同 token 块（WI6 后弹层已继承 scope）→ 可合并为单一 root scope；但 `.at-dialog` 自身的真实视觉声明（background/color/radius，airtable:135-139）**保留**，只删重复 token 声明。
  - `compensation-patch`：只为抵消已分层 renderer 默认值而存在的页面覆盖 → WI11–13 后逐条 computed 证明可删。
- `!important`（42 条：airtable 1、sundial 41）必须逐条记录“它压过什么”（inline style / utility / Base UI popup class / 其它 unlayered 页面规则）并给出处置；若竞争者是 inline style（如 `replication.css:294-297` 先例），提高 specificity/层无效，只能保留或改 inline-style 来源（需单独裁决）。
- 视觉基线：`airtable-replica-visual` 3 tag；style matrix 的 `replica-notion`/`replica-sundial`；暗色弹层由 `tests/e2e/flux/sundial-overlay-dark.flux-spec.ts` 覆盖（读 `.sd-dialog` computed）。7 个试点 route 中仅 2 个有 style 像素 tag（airtable 另有独立 airtable-replica-visual），其余 4 个 sundial 子 route（analytics/detail/settings/todo-dialog）只能 computed-only + WI16 handoff（DOM gate 禁止新增 visual site）；`notion-replica-visual`/`sundial-replica-visual`/`sundial-overlay-dark` 与 interactions specs 不调用 expectVisualSnapshot，不能重基线。
- 具名既有测试（必须等义更新或保持通过）：e2e `airtable-replica-visual`、`airtable-replica-interactions`、`notion-replica-visual`、`notion-replica-interactions`、`sundial-replica-visual`、`sundial-overlay-dark`；单测 `sundial-replica.test.tsx`、`sundial-detail-replica.test.tsx`、`arm7-r3-saas-replica-p1-fixes.test.tsx`、`arm8-r3-uiux-p1-fixes.test.tsx`、airtable/notion 相关测试与复杂页面测试。
- WI2 ratchet 当前 `1598/23/93/1862/2602/0/0`；本 WI 预计 `importantDeclarations`/`unlayeredCssRules`/`literalColorTokens` 下降，按规程收紧并记录准确 note。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。

## Goals

- 对 3 个试点页逐项 inventory、**先裁决后删除**：
  - 决策模型（每项（混合规则的每个声明单独）必须归类）：`duplicate-base/variant/size`（与公共控件默认完全重复且可 computed 证明）→ 删除并复用公共控件；`brand-anatomy/color/density` → 保留；`light-isolation` → 保留登记（除非 dark computed 证明等价）；`duplicate-scope`（同一 token 块重复）→ 合并；`compensation-patch` → 删除需 computed 证明；**歧义默认 keep**，可经 `keep-registered` 例外保留并记录 owner/理由/count。
  - `!important` 逐条：file/line/selector/值/被压对象（inline style / utility / Base UI / unlayered 页面规则）/处置（delete / convert-to-normal-with-winner-proof / keep-registered）/证据。只减不增。
  - 迁移前生成 disposition 表（`_tmp/wi14-disposition.md` → 审计），含每项 before computed、预期变化类别、批准状态；**批准后才删除**。
- 批准格式与权限：coordinator 按“项/批量”批准；每项记录 roadmap 类别映射（无变化/已批准提升/回退修复）；不允许“不同但不更好”的中间态，必须映射到三类之一并说明；任何回退立即 rollback 该项并修复。
- 视觉差异逐项批准后受控重基线：仅 `style-system-baseline` + `airtable-replica-visual` 目标 spec；旧/新 sha 写入审计与 `docs/testing/e2e-baseline-ledger.md`；阈值不改；证据来自最终源码；WI16 仍做最终全项目重基线。
- 契约测试 `apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts`（固定此路径）：试点页 scope 中共享 base token 只能是登记过的 light-isolation 或经 dark computed 证明的删除项；无重复 `.xx-dialog` **token 块**（`.xx-dialog` 的真实视觉声明允许）；`!important` 计数/allowlist 只减；公共控件重造 selector 在 allowlist 之外为零；无 global `:root` 品牌 token；例外条目带 owner/理由/count；负例真实 detector。
- 真实浏览器 computed probe：**递归闭合规则→subject 矩阵**覆盖 3 个试点页 CSS 的全部规则（100% 覆盖断言），显式 custom-property 查询清单 = 页面声明的全部 `--at-*`/`--nt-*`/`--sd-*` ∪ 被消费的共享名；状态从 selector 推导（dark、hover、focus-visible、disabled、checked、open/selected、`::before`/`::after`），枚举实际 surface（Airtable 9 `.at-dialog`、Notion 22 `.nt-dialog`、Sundial 17 `.sd-dialog` 等打开态）；7 条 route × {light, dark} 全部探测（Airtable/Notion 的 dark 由全局 `data-mode` 强制，不依赖页面 selector）；`(label,section,key,property)` 稳定排序；sourceHash recipe = 排序 repo-relative 路径，逐文件 `path + "\\0" + content`，`"\\n"` 连接，UTF-8 sha256。before 在迁移前、after 在最终源码；零未批准差异。
- 测试与验证：full `pnpm test`/`pnpm check`；DOM gate；ratchet 收紧；owner docs `theme-compatibility.md`/`styling-system.md`；审计 `wi14-replica-pilot-migration.md`；daily log（执行日期；若跨日则用实际日期）。

## Non-Goals

- 不迁移其它复刻页、app 壳层、`replication.css`、`styles-theme-utilities.css`（WI15）；不做 WI16 最终重基线、WI17 词汇收口。
- 不改 token 值/主题/层序/UI carrier 规则（WI7–13）；不新增 React 控件；schema 仅允许 `className`/`classAliases` 字符串编辑（其它变更需单独裁决）；不改页面业务交互/mock backend。
- 不改 WI1 阈值；不新增依赖/lockfile/`@plugin`/unlayered 默认/额外 layer 序语句；不 repurpose renderer marker。
- 不删除试点页品牌视觉（`--at-*`/`--nt-*`/`--sd-*` 保留；只删与公共控件/theme-tokens 完全重复且有证明的部分）。

## Test Strategy

- Tier: **Must automate**（试点页是 WI15 模板；scope/token/important/visual 契约需可执行证明）。

## Task Route

- Type: `architecture change`（页面 skin 收敛 + 公共控件复用 + 契约测试 + owner docs；视觉允许逐项批准）
- Owner Docs: `docs/architecture/theme-compatibility.md`、`docs/architecture/styling-system.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi14-replica-pilot-migration.md`
- Related: `wi6-portal-theme-scope.md`、`wi7`–`wi13` 审计、`docs/analysis/...-analysis.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 build；runner 根级命令；不改阈值/节拍；调用前确认 flux-test dist 按 HEAD 重建。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts` 不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 gate。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — Inventory、决策表与 before 探针

Targets: `_tmp/wi14-inventory.md`、`_tmp/wi14-disposition.md`、`_tmp/wi14-computed-probe.mjs`（Node driver，WI13 先例）、临时 mount/route（交付前删除）

- [x] Add（迁移前）：fresh build/server 对 7 条试点 route（airtable、notion、sundial ×5，含 dark）采集 computed before（`_tmp/wi14-computed-before.json`）：递归规则→subject 矩阵（100% 覆盖断言）、显式 custom-property 清单、selector 推导状态、稳定排序、runId/sourceHash（recipe 见 Goals）。
- [x] Add inventory + disposition（写入审计草稿）：逐文件逐项列出（a）公共控件重造 selector、（b）重复 token 声明（区分 `brand-anatomy`/`light-isolation`/`duplicate-scope`）、（c）全部 42 个 `!important`（file/line/selector/值/被压对象/处置）、（d）页面补丁及其补偿对象、（e）保留品牌规则。每项：before computed、预期变化类别（roadmap 三类）、批准状态（pending/approved/keep-registered）。
- [x] Proof: before JSON、inventory、disposition 存在且 runId/hash 记录；未做迁移；disposition 中无未分类项。

Exit Criteria:

- [x] before 探针先于迁移；每项已分类并有证据需求；无 tracked 改动（除本计划）。

## Phase 2 — Airtable 试点迁移

Targets: `apps/playground/src/airtable-replica/airtable-replica.css`、`airtable-grid.json`（仅 className/classAliases 如需）

- [x] Fix: 按已批准 disposition 逐项执行 airtable：合并 `.at-root, .at-dialog` 重复 token 块（保留 `.at-dialog` 真实视觉声明）；保留 light-isolation token（除非 dark computed 证明等价）；删除与公共控件完全重复的 skin；处理 1 个 `!important`；删除有证明的补丁。每项记录 before/after computed 与类别；未批准项不得删除。
- [x] Proof: airtable computed 对比（差异逐项分类/批准）；`airtable-replica-visual` 与 `airtable-replica-interactions` e2e exit0（或批准重基线后 compare exit0）；定向 airtable 单测绿。

Exit Criteria:

- [x] airtable 每项处置完成或 keep-registered；JSON+CSS 约束保持；交互测试绿。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 3 — Notion/Sundial 试点迁移

Targets: `apps/playground/src/notion-replica/notion-replica.css`、`apps/playground/src/sundial-replica/sundial-replica.css`、相关 schema

- [x] Fix: 同 Phase 2 对 notion、sundial 逐项执行；sundial 41 个 `!important` 逐条处置（品牌解剖默认保留并登记，能证明重复的删除）；notion 的 light-isolation 与重复 scope 处理；每项记录 computed/类别/批准。
- [x] Proof: 两页 computed 对比；`notion-replica-visual`/`notion-replica-interactions`/`sundial-replica-visual`/`sundial-overlay-dark` 及单测 exit0（或批准重基线后 compare exit0）。

Exit Criteria:

- [x] 两页每项处置完成或 keep-registered；品牌视觉保留；交互/暗色测试绿。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 4 — 契约测试与既有测试等义更新

Targets: `apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts`（固定路径，新增）、受影响的 replica/complex-pages 测试

- [x] Add `replica-pilot-contract.test.ts`（≤500 行，源契约）：共享 base token 在试点 scope 中只能是登记的 light-isolation 或 dark-computed 证明项；无重复 `.xx-dialog` token 块（真实视觉声明允许）；`!important` 计数/allowlist 只减；公共控件重造 selector 在 allowlist 之外为零；无 global `:root` 品牌 token；例外带 owner/理由/count；负例（fixture）证明 detector 有效。
- [x] Fix 既有测试：class-string 断言改 marker/data/computed 语义或页面 class 契约；不删除行为覆盖；full `pnpm test` 暴露项逐个修整并记录。
- [x] Proof: 定向 app/complex-pages/replica 测试 exit0；`pnpm test` full exit0（记录计数与已知 flake 复跑）。

Exit Criteria:

- [x] 新契约完整、allowlist 精确；既有测试等义通过；full suite green。

## Phase 5 — 最终源码 computed/视觉、owner docs 与日志

Targets: `_tmp/wi14-computed-probe.mjs`、`tests/e2e/flux/style-system-baseline.flux-spec.ts`、`tests/e2e/flux/airtable-replica-visual.flux-spec.ts`、`docs/architecture/{theme-compatibility,styling-system}.md`、`docs/audits/style-system-refactor/wi14-replica-pilot-migration.md`、`docs/logs/<execution-date>.md`（当前为 2026/12-19.md，跨日则实际日期）、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：最终源码 after 与 before 稳定排序逐属性对比：零未批准差异（批准项逐条记录 key/property/before/after/来源）。
- [x] Proof 视觉：fresh server compare 两个具名 spec；差异逐 tag 分类（roadmap 三类），仅“已批准提升”经 coordinator 批准后重基线（旧/新 sha 写审计与 e2e ledger）；最终 compare exit0，阈值未改；5 个无 tag 的试点 route 记录为 computed-only + WI16 handoff。
- [x] Proof DOM gate：如改 e2e specs，gate exit0 且 baseline 未增。
- [x] Add/Fix docs：`theme-compatibility.md` 试点迁移状态/页面 scope 规则；`styling-system.md` WI14 节；审计 `wi14-replica-pilot-migration.md`（inventory 处置表、token/important before/after、computed、视觉分类/旧新 sha、测试、full verify、WI15 handoff）；daily log 顶部 WI14（执行日期）：
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；视觉分类/重基线完整；owner docs/audit/log 与实码一致。
- [x] WI15 handoff 明确列出：非试点复刻页 scope 覆盖（bisheng/cal/pih/stripe/linear/deepseek/antdpro 等）、`replication.css` global `--repl-*`、`styles-theme-utilities.css`、`apps/playground/src/styles.css` 的 `[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` + `--dialog-overlay-bg`（WI9 handoff）、`flow-designer-nodes.css`（WI13 handoff）、试点页 keep-registered 例外；并写明“WI4 曾记录页面覆盖交 WI15，本次把 3 个试点页纳入 WI14”的 re-scoping 理由。
- [x] `docs/logs/` updated。

## Phase 6 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录计数；既有 flake 复跑确认）。
- [x] Proof: `pnpm check` exit0（新 hit 就地修复；仅并发外因则记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `1598/23/93/1862/2602/0/0`；下降按 `--update-baselines --note "WI14: ..."` 收紧，note 只声明实际变化且与审计/日志一致。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、试点页 CSS/schema（如必要）、契约 tests、owner/audit/log、e2e ledger/PNG（如重基线）、ratchet baseline、roadmap pre-tick；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀 coordinator snapshot 后写入）。
- [x] Phase 1–6 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；Deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI14（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi14-replica-pilot-migration-plan-1-8c1d4f36 to wi14-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi14-replica-pilot-migration-plan-1-8c1d4f36
  采纳：共享 base token 逐 token 分类（brand-anatomy/light-isolation/duplicate-scope/compensation-patch，dark computed 证据，歧义默认 keep）；定义重造皮肤决策模型与 keep-registered 路径；`!important` 逐条记录被压对象与 inline-style 处置；探针改递归闭合矩阵（100% 规则覆盖、状态推导、dark、7 route、sort/sourceHash/custom-property recipe）；迁移前 disposition 表 + 批量批准格式/权限/类别映射/rollback；`replication.css` 与 `styles-theme-utilities.css` 移出 WI14 交 WI15/app 壳层并修正总数（2,454 行/42 important）；补齐具名 e2e/单测（sundial-overlay-dark 等）与 computed-only+WI16 说明；WI15 handoff 列全并记 re-scoping；schema 仅 className/classAliases 且 guard 具名；`.at-dialog` 真实视觉声明允许。
- dispatch review #review-20261219-m1-wi14-replica-pilot-migration-plan-2-2d7b9e51 to wi14-draft-reviewer
- 2026-12-19：iteration 2，共识 pass #review-20261219-m1-wi14-replica-pilot-migration-plan-2-2d7b9e51

## Execution

- Executor: wi14-executor
- 执行日期：2026-12-19（Asia/Shanghai）。

## Verification

- payload 1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383 base=4e11c843ef018b7c139d699e01e76f1c58560c33 paths=["apps/playground/src/airtable-replica/airtable-replica.css","apps/playground/src/complex-pages/__tests__/replica-pilot-contract-helpers.ts","apps/playground/src/complex-pages/__tests__/replica-pilot-contract-registry.ts","apps/playground/src/complex-pages/__tests__/replica-pilot-contract.test.ts","apps/playground/src/notion-replica/notion-replica.css","apps/playground/src/sundial-replica/sundial-replica.css","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi14-replica-pilot-migration.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi14-replica-pilot-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/baselines/style-system-ratchet-baseline.json"]
- pass plan-status wi14-exec-20261219-plan-status exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass typecheck wi14-exec-20261219-typecheck exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass build wi14-exec-20261219-build exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass lint wi14-exec-20261219-lint exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass test wi14-exec-20261219-test exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass check wi14-exec-20261219-check exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass style-ratchet wi14-exec-20261219-style-ratchet exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- pass baseline-compare 2026-12-19T05-44-39-606Z-airtable-replica-visual exit=0 payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383
- test 说明：前两次 full run 的失败均为 flake（`@nop-chaos/ui` sonner 单测单飞复跑 9/9 绿；`@nop-chaos/flux-test-server` 两个 timing 测试位于未改动包），最终 full run 93/93 tasks 全绿。
- baseline-compare 说明：`style-system-baseline` 与 `airtable-replica-visual` 在同一 run 内 2 passed / 0 failed；无重基线、无 PNG/sha 改动、阈值未改；5 个无 pixel tag 的试点 route 为 computed-only + WI16 handoff。
- 具名 e2e 说明：`airtable-replica-interactions`、`notion-replica-visual`、`sundial-overlay-dark` exit 0；`notion-replica-interactions` 与 `sundial-replica-visual` 在 HEAD CSS 上同签名失败（pre-existing，非本 WI，未改测试）。
- DOM gate：未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增，不适用。

## Closure

- dispatch audit #audit-20261219-m1-wi14-replica-pilot-migration-plan-1-6f2a8d31 to wi14-closure-auditor
- rejected #audit-20261219-m1-wi14-replica-pilot-migration-plan-1-6f2a8d31: visual evidence cited a run that exited 1, tag count wrong, important evidence incomplete; docs and detector/registry reworked.
- dispatch audit #audit-20261219-m1-wi14-replica-pilot-migration-plan-2-0e6b7c93 to wi14-closure-auditor
- rejected #audit-20261219-m1-wi14-replica-pilot-migration-plan-2-0e6b7c93: remaining audit-text contradictions (tag count, remaining important count, stale test counts); corrected.
- dispatch audit #audit-20261219-m1-wi14-replica-pilot-migration-plan-3-7f8a2d65 to wi14-closure-auditor
- rejected #audit-20261219-m1-wi14-replica-pilot-migration-plan-3-7f8a2d65: two audit-table values (capture count 13,545 vs 13,544; brand namespace parenthetical); corrected.
- dispatch audit #audit-20261219-m1-wi14-replica-pilot-migration-plan-4-2c9e5a17 to wi14-closure-auditor
- rejected #audit-20261219-m1-wi14-replica-pilot-migration-plan-4-2c9e5a17: sundial style-rule count (122→120 vs measured 122→121, total 339→338); corrected.
- dispatch audit #audit-20261219-m1-wi14-replica-pilot-migration-plan-5-9b4d1e83 to wi14-closure-auditor
- accepted #audit-20261219-m1-wi14-replica-pilot-migration-plan-5-9b4d1e83: independent closure audit accepted (13-path payload; token-block merges with dialog visual declarations retained; 42 pilot !important → 0 with per-declaration evidence; 32 light-isolation tokens registered; probe 13,584 before / 13,544 after captures with 0 value and 0 formatting diffs and 40 vanished sd-dialog keys proven via subtree custom properties; 36 visual tags unchanged, no rebaseline; ratchet 1597/23/51/1862/2602/0/0 with note) payload=1d76c78078060e345f92de1dba1450ce39588e2deb1cbd5007d9aa4d0bd09383 ownership=whole-files

## Deferred But Adjudicated

- **computed-only 试点 route**：5 条无 pixel tag 的 route（sundial analytics/detail/settings/todo-dialog 等）只有 §6 computed 证据；DOM gate 禁止新增 visual site → 分类 computed-only，successor **WI16**（最终全项目重基线）。
- **keep-registered 例外**：airtable/notion 各 16 个 light-isolation token、公共控件重造 selector 集合（契约 registry 为唯一清单）→ successor **WI15/WI16** 复核；非试点复刻页与 `replication.css`/`styles-theme-utilities.css` 归 **WI15**。
- **pre-existing e2e 红**：`notion-replica-interactions`（case-crumb record input title）、`sundial-replica-visual`（case 08 settings connection-info）在 HEAD CSS 上同签名失败 → 非 WI14 引入；successor 为各自页面 owner / WI16 视觉验收。
- **schema**：本次无需 `className`/`classAliases` 编辑（duplicate scope 合并不依赖 schema）；guard `page-schemas-validation` / `static-analysis-superset` 在 full `pnpm check` 中保持绿。
