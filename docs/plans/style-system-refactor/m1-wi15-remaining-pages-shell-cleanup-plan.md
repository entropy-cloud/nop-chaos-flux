---
status: active
mission: style-system-refactor
work-item: M1-WI15
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-5-8e6c2d47 to wi15-closure-auditor

# M1-WI15 其余页面、应用壳层与历史补丁清理

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI15；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5/§6
> Related: WI3 层契约、WI4 token 单源、WI6 Portal scope、WI11–WI14 分层与试点迁移（`af49f8454`/`b0e621423`/`4e11c843e`/`056f65c7f`）

## Current Baseline

- WI14 已迁移 3 个试点页（Airtable/Notion/Sundial）。剩余范围（实测）：
  - 非试点复刻页 CSS：`antdpro-replica.css` 405、`bisheng-replica.css` 445、`cal-replica.css` 630、`complex-pages/deepseek-replica.css` 1216、`landing-replica.css` 758、`linear-replica.css` 1273、`pih-replica.css` 1753、`stripe-replica.css` 660（合计约 7,140 行，0 important）；共享 `complex-pages/shared/replication.css` 976 行 / **20 important**，含 global `:root { --repl-* }` 与 `:root[data-mode='dark']` 块、`--repl-*` 品牌 token、mobile replication helpers。
  - 应用壳层：`apps/playground/src/styles.css` 574 行 / **7 important**（含 `[data-slot='dialog-overlay'] { background-color: var(--dialog-overlay-bg) }`、`[data-slot='drawer-overlay']` 0.6 黑、`.nop-theme-root` token 块与 base body 主题）；`styles-theme-utilities.css` 189 / **2 important**（import `flow-designer-nodes.css`、`@layer base`/`utilities` 块、stack/hstack 别名）；`flow-designer-nodes.css` 340（WI13 handoff）。
  - mall-mobile 壳层：`apps/mall-mobile` 已退役删除（`dc4d8bf97`/`0d1c3c469`），记录 checked-none；mall 样式现存于 `replication.css`/mall 页面。
  - 历史 F-token/旧基准覆盖：`grep -- '--f-'` 无命中且 repo 无 F-token 定义；因此 inventory 所有 global/非命名空间 token patch、死 dark 触发（`.dark …`、`prefers-color-scheme`）与旧基准覆盖（页面 scope 共享 token 重定义、styles.css overlay，WI4/WI9 登记）。Phase 1 记录实际 grep 结果（零则 checked-none）。
- WI4 曾把“剩余页面 scope 覆盖”整体交 WI15；WI14 处理了试点页。剩余页面的共享 token 覆盖（如 `bisheng-replica.css` `.bs-root { --background … }`）与 global `--repl-*` 需逐 token 分类（brand-anatomy / light-isolation / duplicate-scope / compensation-patch），只有 computed 证明等价才可删除；歧义默认保留并登记。
- `!important` 合计（剩余范围）：replication 20、styles 7、theme-utilities 2 = **29 处**，逐条记录被压对象与处置（删除/转普通并证明/保留登记）。
- 视觉基线：style matrix 含 `replica-antdpro/cal/linear/notion/sundial/deepseek` 等；`airtable-replica-visual` 独立；其余 replica visual/interaction specs 无像素快照（no-snapshot 集合包含 `*-visual` spec）。只有 `style-system-baseline` 与 `airtable-replica-visual` 可重基线；无 tag 的 route 记录 computed-only + WI16 handoff。
- WI2 ratchet 当前 `1597/23/51/1862/2602/0/0`；本 WI 预计 `importantDeclarations` 与 `unlayeredCssRules`/`literalColorTokens` 下降，按规程收紧并写准确 note。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。

## Goals

- 对剩余页面与壳层逐项 inventory、**先裁决后删除**（沿用 WI14 决策模型）：每项归类 `duplicate-base/variant/size`（删除并复用公共控件）/ `brand-anatomy/color/density`（保留）/ `light-isolation`（保留登记，除非所有探测状态/模式 computed 相等）/ `duplicate-scope`（同一 token 块重复→合并）/ `compensation-patch`（computed 证明后删除）；混合规则按声明逐项；歧义默认 keep；`keep-registered` 例外带 owner/理由/count。
- `replication.css` global `:root --repl-*`：逐 token 裁决（品牌 token 保留于页面 scope 还是 global；`:root[data-mode=dark]` 块是否与 theme-tokens 重复）；不得把 global 品牌 token 新扩散到其它页面；若可安全局部化（computed 证明）则移入消费页面 scope。
- `styles.css` 壳层：`[data-slot='dialog-overlay']`/`[data-slot='drawer-overlay']` 覆盖与 `--dialog-overlay-bg` 残余 consumer 处置（删除或保留登记，含 WI9 handoff 结论）；`.nop-theme-root` token 块与 theme-tokens 重复项分类；base body/主题规则保留。
- `styles-theme-utilities.css`：stack/hstack 别名与 `@layer base`/`utilities` 规则 inventory；2 个 important 处置；`flow-designer-nodes.css` 的 `@layer utilities` 规则逐条裁决（legacy utilities 是否仍被 schema 使用）。
- `!important` 29 处逐条处置（只减不增），记录被压对象（inline style / utility / Base UI / unlayered 页面规则）与证据。
- 批准机制（唯一）：approver = coordinator；记录格式 = 审计处置表每行 `{item, before evidence, expected class, decision: approved|keep|keep-registered|rollback, approver, date}`；无预批准类别（逐项或按页批量，批量须列成员）；rollback 项记录恢复内容与 computed 复核；executor 不得自批准。
- 迁移前 disposition 表（before computed、预期 roadmap 类别、批准状态）；只有批准项可删除；视觉差异逐 tag 批准后受控重基线（仅两个可重基线 spec），阈值不改；回退立即 rollback。
- 契约测试 `replica-remaining-contract.test.ts`（固定路径）：页面 scope 共享 token 只能为登记项；无重复 scope token 块；`!important` allowlist 只减；无 global 品牌 token 扩散（已登记者除外）；control skin 重造 selector allowlist；例外带 owner/理由/count；真实 detector 负例。
- 真实浏览器 computed probe（剩余 route × light/dark，递归闭合规则→subject 矩阵 100% 覆盖，显式 custom-property 清单，selector 推导状态，稳定排序，sourceHash recipe）before/after 零未批准差异（对已批准差异逐条记录）。
- 测试：既有 replica/complex-pages/壳层测试等义更新；full `pnpm test` 绿；DOM gate 不增。
- Ratchet 收紧并写准确 note；owner docs `theme-compatibility.md`/`styling-system.md`；审计 `wi15-remaining-pages-shell-cleanup.md`；daily log；roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload）。

## Non-Goals

- 不做 WI16 最终全项目视觉验收/重基线、WI17 词汇收口；不改 token 值/主题/层序/UI carrier 规则（WI7–14 已交付）。
- 不新增 React 控件/schema 字段；schema 仅允许 `className`/`classAliases` 字符串（guard：page-schemas-validation、static-analysis-superset）。
- 不改 WI1 阈值；不新增依赖/lockfile/`@plugin`/unlayered 默认/额外 layer 序语句；不 repurpose renderer marker。
- 不删除品牌视觉（`--at-*`/`--nt-*`/`--sd-*`/`--repl-*`/`--bs-*`/… 保留，只删与公共控件/theme-tokens 完全重复且有证明的部分）。
- 不把“未验证的重构”当作清理：无 computed 证据的删除一律不做。

## Test Strategy

- Tier: **Must automate**（剩余页面/壳层是 WI16 前的最后迁移面；scope/token/important/visual 契约需可执行证明）。

## Task Route

- Type: `architecture change`（页面/壳层 skin 收敛 + 公共控件复用 + 契约测试 + owner docs；视觉允许逐项批准）
- Owner Docs: `docs/architecture/theme-compatibility.md`、`docs/architecture/styling-system.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi15-remaining-pages-shell-cleanup.md`
- Related: `wi14-replica-pilot-migration.md`、`wi4`/`wi9` 审计
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉/计算样式：fresh managed dev server（记录 base-url）；先 build；runner 根级命令；不改阈值/节拍；调用前确认 flux-test dist 按 HEAD 重建。
- DOM gate：若改 `tests/e2e/flux/*.flux-spec.ts` 不得增加 eval/realInput/visual/axe/crossTab site（baseline `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`）；跑 gate。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — Inventory、决策表与 before 探针

Targets: `_tmp/wi15-inventory.md`、`_tmp/wi15-disposition.md`、`_tmp/wi15-computed-probe.mjs`（Node driver，WI13 先例）、临时 mount/route（交付前删除）

- [x] Add（迁移前）：route 面 = 从 in-scope selector 推导：8 个 replica 页全部 route + 21 条 business-replication route + 壳层 route（playground root/mobile hosts）**+ dashboard（dashboard.json）、report-designer、flow-designer、taskflow-designer**（styles.css 的 dash-card/dash-stat-_ 与 report-demo-_、theme-utilities 的 nop-gradient-\*/nop-glass-card、flow-designer-nodes 的 subject 宿主）；最终 route/subject 清单必须写入审计或 registry（tracked），不能只存 `_tmp`；无真实 route 的 subject 用临时 mount 并标记 `synthetic`；sourceHash 输入 = 涉及源 CSS + 相关页面 schema JSON + probe spec + mount（排序后按 recipe）；条件状态从实际 at-rule 推导（6×@media max-width、2×@container、1×prefers-color-scheme、1×hover:hover、1×@supports not backdrop-filter、4×@keyframes 的内层块按非 style 规则处理（不当作可 emulated 状态，WI13 先例））；不可 emulated 者标记 not-probe-covered 并做规则身份静态证明（限制：不证 media 下级联等价）；surface 从 selector 枚举（toast/popover/tooltip/dropdown/drawer/dialog 等，逐 route 记录 subject count）；custom property 集闭合 = 被探测文件声明的全部名字 ∪ 全部被消费名字；；dataHash = sha256(JSON.stringify(排序后 data))；格式等价仅记录已分类的 prettier 空白差异并保留原值；缺失 capture 必须有子树/ DOM 等值证明，否则算未批准差异。采集 computed before：递归规则→subject 矩阵（100% 覆盖断言）、显式 custom-property 清单（闭合规则：被探测文件中声明的全部名字 ∪ 全部被消费名字）、selector 推导状态（dark、hover、focus-visible、disabled、checked、open/selected、`::before`/`::after`）、稳定排序、runId/sourceHash（recipe：排序 repo-relative 路径；逐文件 `path + "\0" + content`；`"\n"` 连接；UTF-8 sha256）。
- [x] Add inventory + disposition（写入审计草稿）：逐文件逐项列出（a）公共控件重造 selector、（b）重复 token 声明（分类）、（c）全部 29 个 `!important`（file/line/selector/值/被压对象/处置）、（d）页面补丁及补偿对象、（e）保留品牌规则、（f）历史 F-token/旧基准覆盖的实际 grep 结果（零则 checked-none）。每项：before computed、预期 roadmap 类别、批准状态。
- [x] Proof: before JSON、inventory、disposition 存在且 runId/hash 记录；未做迁移；无未分类项。

Exit Criteria:

- [x] before 探针先于迁移；每项分类与证据需求明确；无 tracked 改动（除本计划）。

## Phase 2 — 复刻页迁移（antdpro/bisheng/cal/deepseek/landing/linear/pih/stripe）

Targets: 8 个 `apps/playground/src/*-replica/*.css`、`complex-pages/deepseek-replica.css`、相关 schema（仅 className/classAliases 如需）

- [x] Fix: 按已批准 disposition 逐页执行（每页独立记录）：合并重复 scope token 块；保留 light-isolation/brand anatomy（dark computed 证明后才删）；删除与公共控件完全重复的 skin；处理该页 important（0）；删除有证明的补丁。每项记录 before/after computed 与类别；未批准项不得删除。
- [x] Proof: 每页 computed 对比；`replica-*` style tags 通过。交互 spec：landing-bisheng exit0；antdpro/cal/linear/stripe 在 HEAD control 上同签名失败（既有红，非本 WI 引起，登记 WI16/页面 owner）；定向单测绿。

Exit Criteria:

- [x] 8 页逐项完成或 keep-registered；品牌视觉保留；交互证据已采集并归因（4 个既有红已登记）。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 3 — 共享 replication.css 与应用壳层

Targets: `apps/playground/src/complex-pages/shared/replication.css`、`apps/playground/src/styles.css`、`apps/playground/src/styles-theme-utilities.css`、`apps/playground/src/flow-designer-nodes.css`

- [x] Fix: `replication.css`：global `:root --repl-*` 与 dark 块逐 token 裁决（保留/局部化/删除需 computed）；20 个 important 逐条处置；mobile replication helper 保留其布局契约。
- [x] Fix: `styles.css`：overlay 覆盖与 `--dialog-overlay-bg` 残余 consumer 处置（删除需 computed 证明；否则保留并写 WI16（或 WI17）owner；WI14 已关闭，不能再作为 owner）；`.nop-theme-root` 与 theme-tokens 重复 token 分类；base body 主题保留；7 个 important 逐条。
- [x] Adjudicate: WI13/WI14 handoff 输入清单（每项 disposition：migrate / keep-registered / WI16 / WI17）：flow-designer-nodes 21 条、styles-theme-utilities 6 条、styles.css 14 条（WI13 审计 §7；含 glass-card/glow、designer glass、report-demo 系列、code-editor toolbar）；styles.css:550-568 六条 `.dark .json-viewer` 死规则（app 只设 data-mode）→ 无消费者证明后删除或登记；deepseek-replica.css:1189 `prefers-color-scheme` 第二 dark 触发 → 裁决记录；replication.css 345/355 `--repl-low-confidence-*`（doc-ocr-workbench/arm8 测试消费）逐 token 裁决；WI14 pilot keep-registered（32 light-isolation、98 control-skin selectors）保持登记复核。读取这些文件的既有测试/spec（replication-canvas-css、deepseek-harness-console-css、arm7/arm8 等）逐项记录。
- [x] Fix: `styles-theme-utilities.css`：stack/hstack 别名保留（schema 依赖）；2 个 important 处置；`flow-designer-nodes.css` 与 `styles-theme-utilities.css` 的每条 `@layer utilities` 规则做逐 class 消费者 inventory（col-span-2 → 4 schema + 3 TSX 页；nop-gradient-\*/nop-glass-card → workflow-designer/taskflow schema；stack-sm → dingtalk-workflow-tree/action-flow-tree；stack/hstack 同理）；只有零消费者证明才可删除，否则保留登记 owner。
- [x] Proof: 壳层/mobile hosts 视觉与 computed 对比；相关 e2e exit0（或批准重基线后 compare exit0）。

Exit Criteria:

- [x] 共享/壳层逐项完成或 keep-registered；global 品牌 token 未扩散；重要规则只减不增；legend/overlay 处置记录 owner。
- [x] `docs/logs/` updated（Phase 5 聚合）。

## Phase 4 — 契约测试与既有测试等义更新

Targets: `apps/playground/src/complex-pages/__tests__/replica-remaining-contract.test.ts`（固定路径，新增）及其 helper/registry、受影响测试

- [x] Add 契约测试（≤500 行/文件，超限拆 helper；helper/registry 的每个 export 必须被同 WI 测试消费（knip）、无 module 顶层可变状态（scanner）、规则合并避免新 clone（duplicates））：页面 scope 共享 base token 只能是登记项；无重复 `.xx-dialog` token 块（真实视觉声明允许）；`!important` allowlist 只减；无新 global 品牌 token（登记除外）；control-skin 重造 selector allowlist；例外带 owner/理由/count；负例真实 detector（含组合 selector、global root 品牌 token、important 回流）。
- [x] Fix 既有测试：class-string 断言改 marker/data/computed 或页面 class 契约；不删除行为覆盖；full `pnpm test` 暴露项逐个修整并记录。
- [x] Proof: 定向 app/complex-pages/replica 测试 exit0；`pnpm test` full exit0（记录计数与已知 flake 复跑）。

Exit Criteria:

- [x] 新契约完整、allowlist 精确；既有测试等义通过；full suite green。

## Phase 5 — 最终源码 computed/视觉、owner docs 与日志

Targets: `_tmp/wi15-computed-probe.mjs`、`tests/e2e/flux/{style-system-baseline,airtable-replica-visual}.flux-spec.ts`、`docs/architecture/{theme-compatibility,styling-system}.md`、`docs/audits/style-system-refactor/wi15-remaining-pages-shell-cleanup.md`、`docs/logs/<year>/<month>-<day>.md`（执行日期）、`docs/testing/e2e-baseline-ledger.md`（如重基线）

- [x] Proof computed：最终源码 after 与 before 稳定排序逐属性对比：零未批准差异（批准项逐条 key/property/before/after/来源）；after 早于最终格式化的时效差异必须披露。
- [x] Proof 视觉：fresh server compare 两个具名 spec；差异逐 tag 分类（roadmap 三类），仅“已批准提升”经 coordinator 逐 tag 批准后重基线（旧/新 sha 写审计与 e2e ledger）；最终 compare exit0，阈值未改；无 tag route 记录 computed-only + WI16 handoff。
- [x] Proof DOM gate：如改 e2e specs，gate exit0 且 baseline 未增。
- [x] Add/Fix docs：`theme-compatibility.md` 剩余页面/壳层迁移状态与 scope 规则；`styling-system.md` WI15 节；审计 `wi15-remaining-pages-shell-cleanup.md`（完整处置表、token/important before/after、computed、视觉分类/旧新 sha、测试、full verify、WI16/WI17 handoff）；daily log 顶部 WI15（执行日期）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）。

Exit Criteria:

- [x] 最终源码 computed 零未批准差异；视觉分类/重基线完整；owner docs/audit/log 与实码一致。
- [x] WI16/WI17 handoff 明确列出：computed-only route、keep-registered 例外、残余 overlay owner、仍被 schema 消费的 utilities；无未登记 in-scope 剩余项。
- [x] `docs/logs/` updated。

## Phase 6 — 仓库验证与交付准备

Targets: 本计划、本次交付文件集

- [x] Proof: `pnpm typecheck` exit0。
- [x] Proof: `pnpm build` exit0。
- [x] Proof: `pnpm lint` exit0。
- [x] Proof: `pnpm test` exit0（full；记录计数；既有 flake 复跑确认）。
- [x] Proof: `pnpm check` exit0（新 hit 就地修复；仅并发外因则记录真实 exit 且不动并发文件）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `1597/23/51/1862/2602/0/0`；下降按 `--update-baselines --note "WI15: ..."` 收紧，note 只声明实际变化且与审计/日志一致。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、剩余页面/壳层 CSS、schema（如必要）、契约 tests、owner/audit/log、e2e ledger/PNG（如重基线）、ratchet baseline、roadmap pre-tick；不含并发/临时文件与 `_tmp`。

Exit Criteria:

- [x] frontmatter `verify` 每 key 在 `## Verification` 有 exit=0 pass 行（payload 后缀 coordinator snapshot 后写入）。
- [x] Phase 1–6 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；Deferred 写清分类/理由/successor。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI15（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-1-4e7a2c58 to wi15-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-1-4e7a2c58
  采纳：WI13/WI14 handoff 的 41 条壳层规则与 pilot keep-registered 纳入输入清单并逐项 disposition；定义批准机制（coordinator、记录格式、无预批准、rollback 证据）；探针补 route 规则/条件状态/surface 枚举/sourceHash 输入/dataHash/归一化/缺失 capture/custom property 闭合；utilities 逐 class 消费者 inventory（零消费者才删）；mall-mobile 退役 checked-none、overlay 残余 owner 改 WI16/WI17；--f- 定义说明、helper gate 缓解、日志路径规范、handoff 列表与 spec 措辞修正。
- dispatch review #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-2-8b4d6e19 to wi15-draft-reviewer
- 2026-12-19：iteration 2，共识 changes-required #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-2-8b4d6e19
  采纳：探针 route 面从 in-scope selector 推导并显式加入 dashboard/report-designer/flow-designer/taskflow-designer；最终 route/subject 清单写入 tracked 审计/registry（不只 \_tmp）；sourceHash 输入纳入页面 schema JSON；无真实 route 的 subject 用临时 mount 标记 synthetic；@keyframes 内层块按非 style 规则；闭合 custom-property 规则去掉旧省略号；批准记录补 keep-registered 状态；契约 helper/registry 的 knip/scanner/duplicates 缓解写入任务。
- dispatch review #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-3-6c2e9a74 to wi15-draft-reviewer
- 2026-12-19：iteration 3，共识 pass #review-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-3-6c2e9a74

## Execution

- Executor: wi15-executor
- 执行日期：2026-12-19（Asia/Shanghai）。

## Verification

- payload e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b base=056f65c7fc09c606f37995641d35e5c7939129c4 paths=["apps/playground/src/antdpro-replica/antdpro-replica.css","apps/playground/src/bisheng-replica/bisheng-replica.css","apps/playground/src/cal-replica/cal-replica.css","apps/playground/src/complex-pages/__tests__/replica-remaining-contract-helpers.ts","apps/playground/src/complex-pages/__tests__/replica-remaining-contract-registry.ts","apps/playground/src/complex-pages/__tests__/replica-remaining-contract.test.ts","apps/playground/src/complex-pages/shared/replication.css","apps/playground/src/linear-replica/linear-replica.css","apps/playground/src/pih-replica/pih-replica.css","apps/playground/src/stripe-replica/stripe-replica.css","apps/playground/src/styles.css","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi15-remaining-pages-shell-cleanup.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi15-remaining-pages-shell-cleanup-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/baselines/style-system-ratchet-baseline.json"]
- pass plan-status wi15-exec-20261219-plan-status exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass typecheck wi15-exec-20261219-typecheck exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass build wi15-exec-20261219-build exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass lint wi15-exec-20261219-lint exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass test wi15-exec-20261219-test exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass check wi15-exec-20261219-check exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass style-ratchet wi15-exec-20261219-style-ratchet exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- pass baseline-compare 2026-12-19T08-44-04-604Z-airtable-replica-visual exit=0 payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b
- test 说明：`pnpm test` 一次 full run exit 0（turbo 93/93 tasks），无 flake 复跑需求。
- baseline-compare 说明：`style-system-baseline` + `airtable-replica-visual` 在同一 run 内 2 passed / 0 failed；无重基线、无 PNG/sha 改动、阈值未改。
- DOM gate：本 WI 未改 `tests/e2e/flux/*.flux-spec.ts`，baseline 未增，不适用。

## Closure

- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-1-2a7f4e63 to wi15-closure-auditor
- rejected #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-1-2a7f4e63: Phase 2 interaction proof ticked without runs; after full-recipe sourceHash stale.
- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-2-7c3e5a91 to wi15-closure-auditor
- rejected #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-2-7c3e5a91: payload drift (shared daily log), sourceHash correction incomplete, interaction evidence not recorded.
- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-3-2d8f6b04 to wi15-closure-auditor
- rejected #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-3-2d8f6b04: per-item evidence claim false; before sourceHash non-reproducible.
- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-4-5b8a3f16 to wi15-closure-auditor
- accepted #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-4-5b8a3f16: independent closure audit accepted (18-path payload; token-block merges keep visual declarations; 34 dead shell rules removed with zero-consumer evidence; 17 !important conversions with 5 evidence-based rollbacks and 4 keeps; 53-route probe with recursive closed matrix and 0 unapproved diffs, 1,230 approved synthetic-fixture diffs, explained missing capture; 36 visual tags within threshold, no rebaseline; ratchet 1562/23/34/1862/2565/0/0; 4 interaction specs proven pre-existing HEAD red by byte-identical control failures; before/after full-recipe sourceHashes independently recomputed) payload=931b5e3b02b37fb1e274cab6449a2343f97e0b4eb9a6a5d86eb980ac123954ce ownership=whole-files

- dispatch audit #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-5-8e6c2d47 to wi15-closure-auditor
- accepted #audit-20261219-m1-wi15-remaining-pages-shell-cleanup-plan-5-8e6c2d47: independent closure audit accepted after the EOF blank-line trim (formatting-only; prior accepted evidence unchanged) payload=e6131a2ba8a33d3350c88f4cd90736013e6a4edbfcabf6369053ee819b35a14b ownership=whole-files

## Deferred But Adjudicated

### Pre-existing red interaction specs (antdpro/cal/linear/stripe replicas)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: a HEAD CSS control run reproduces the same four failures with byte-identical failure screenshots, so they are not caused by WI15; fixing them is page-interaction work outside a CSS-layering migration.
- Successor Required: yes — the owning replica page work / WI16 visual acceptance.

### Residual overlay overrides (`[data-slot=dialog-overlay]`/`drawer-overlay`)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: overlay captures prove the computed override is deliberate; removing it needs a page-level design decision.
- Successor Required: yes — WI16 (or WI17) with WI14 closed.
