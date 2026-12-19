---
status: active
mission: style-system-refactor
work-item: M1-WI16
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI16 全项目视觉验收与受控重基线

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI16；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5/§6
> Related: WI1 视觉基线（`837fac3df`）、WI7–WI15 迁移（`55fb901b2`…`d1e51fe78`）、`docs/references/e2e-test-diagnostic-guide.md`、`docs/testing/e2e-baseline-ledger.md`

## Current Baseline

- WI1 固定 33 个 style-system-baseline tag + 3 个 airtable tag 的像素基线（`tests/e2e/__snapshots__/visual/`，共 36 张）；`tests/e2e/flux/` 现有 **258** 个 `*.flux-spec.ts`：24 个 `*visual*`（其中仅 `airtable-replica-visual` 为像素；`style-system-baseline` 是第 25 个 visual-class spec，不在该 glob）、22 个 `*interaction*`、212 其它（名称分区；矩阵补集为 195）。`style-system-baseline.flux-spec.ts` 是第 25 个像素/视觉类 spec（名称不含 visual）。无其它 tracked `*visual*` spec（`scripts/` 下仅 runner 协议 fixture）。
- WI7–WI15 每次迁移都做了逐 tag 分类与受控重基线或零变化证明；最近（WI15）36 tag 全部在阈值内。WI2 ratchet 当前 `1562/23/34/1862/2565/0/0`。
- WI16 是全项目视觉验收：必须给出**全矩阵对比结论**与逐项“无变化/已批准提升/回退修复”清单，仅对批准项更新版本化基线。全矩阵定义（**机械闭合，无“代表性”**）：
  - **Tier A（像素）**：`style-system-baseline.flux-spec.ts`（33 tag）+ `airtable-replica-visual.flux-spec.ts`（3 tag）。
  - **Tier B（程序化视觉）**：`tests/e2e/flux/*visual*.flux-spec.ts` 全集（24；与 Tier A 的交集仅 `airtable-replica-visual`）。
  - **Tier C（交互）**：`tests/e2e/flux/*interaction*.flux-spec.ts` 全集（22）。
  - **Tier D（浮层/暗色相邻面）**：文件名按**词边界**匹配 `(^|[-_])(overlay|dark|popover|toast|dialog|drawer|sheet)([-_.]|$)` 的全部 spec（实测 5：designer-toast-hygiene、flow-designer-dark、map-dark-redraw、sundial-overlay-dark、table-popover；避免 `spreadsheet` 误配）。
  - **Tier E（样式相邻关键字）**：文件名按词边界匹配 `baseline|tokens|shape|centering|density|responsive|diag|theme|tailwind|gap|tint|grid|css` 的全部 spec（实测 14，含 style-system-baseline、axe baseline、control adjacency/column、m1-responsive、table-density、theme-switcher、tailwind scan、visual tokens、css-diag、graph tint、node gap、calendar shape）。
  - **矩阵 = A ∪ B ∪ C ∪ D ∪ E**：实测 **63** 个 spec（A2+B24+C22+D5+E14，去重后 63），补集 **195**。补集包含 functional/behavior specs 以及 screenshot-only 诊断 spec（如 `readme-flux-basic-screenshot`、`ai-capability-m2`，明确分类为 `diagnostic-screenshot-only` 而非 functional）；Tier E 覆盖关键字命中的样式相邻面；补集仍含未被关键字选中的样式相邻 spec（如 layout-family-enhancements、table-column-width-layout、mobile-components、form-atoms-slider、scada-size-consistency、graph-demo、kanban-demo、gantt-bars-and-links、report-designer-demo），逐条登记为 not selected。补集清单与理由写入 tracked 审计与 `## Deferred But Adjudicated`（WI17 successor）。
- 已知既有红（必须登记，不得算作“无变化”）：`antdpro/cal/linear/stripe-replica-interactions` 在 HEAD control 上同签名失败（WI15 审计 §11b，control run `2026-12-19T09-21-20-858Z-antdpro-replica-interactions`，失败截图字节相同）。
- WI16 需签收的移交项：WI6 `mobile-pda` stale correction（ledger 承接）、WI13 3 个 tag“待 WI16 复核签核”、WI11 case05 AA 等价再校验、WI15 overlay owner / 7 条零 subject 规则 / `prefers-color-scheme` 登记、WI1 matrix gaps（dark mode、overlay family、mobile、test-server viewer/console）。
- 当前工作树有并发改动（`flux-guide/**` 等）。本 WI 在**干净 base worktree**（如 `../wi16-base-wt`，HEAD 检出）执行渲染相关与验证工作，避免并发源影响；交付仍在主工作树按显式路径。不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/` 等。

## Goals

- 运行全矩阵（A∪B∪C∪D∪E，机械集合）并产出**可重放证据**：
  - 每条记录：spec、`<runId>/<spec>`（runId 是 run 级）、精确命令行（含 `--spec`、`--timeout 180000`、`--visual compare`（像素）或默认（程序化））、dev server base URL 与 freshness 证明、HEAD sha、flux-test-server dist 身份（源 sha + 构建日志/内容 hash）、viewport/clock/theme、exit、passed/failed、失败签名；像素 spec 另记逐 tag diffRatio（从 `results.json` 提取）。
  - 证据落**tracked 审计**（完整表），不只 `_tmp`。
- 逐项分类：`无变化` / `已批准提升` / `回退修复`，外加**既有红登记簿**：每项 `既有红（在册）` 或 `并发外因`，映射到 roadmap 三类并附 HEAD control 证据、owner/successor；任何红不得计入“无变化”或汇报为绿。
- 重基线治理（只有满足全部条件才允许）：根因已定位且非未解决回退；AA 等价需显式标准（像素数、最大通道差、无结构 bbox、重复一致）；按具名 spec `--visual write`（禁止全目录写）；写后校验 sha256 + `git status` 并 revert 未批准 tag；两次连续 compare exit0；逐 tag 记录 approver/date/approval source。默认预期 0 项（若 compare 有差异，先分类再请求批准）。
- WI16 签收项逐条 disposition（`re-verify` / `sign off` / `defer + named successor`）：上列移交项 + WI1 matrix gaps。
- 产出：`docs/testing/e2e-baseline-ledger.md` WI16 结论（全矩阵状态表、分类计数、批准项旧/新 sha（若有）、no-snapshot 面清单、既有红登记、WI17 后继）；`docs/references/e2e-test-diagnostic-guide.md` WI16 验收流程；审计 `docs/audits/style-system-refactor/wi16-visual-acceptance.md`（含完整矩阵与逐 tag 表，不只是计数）；daily log（执行日期）；roadmap 仅 coordinator closure 后 tick（pre-tick 入 payload）。
- `--video` 决策：runner 支持 `--video`；WI16 显式裁决使用或不使用（Phase 3 以 Proof 行记录决策与理由）。
- Ratchet 不增长（本 WI 预期无源码变化）。**条件路径**：若 `回退修复` 需要源码修复，则修复属本 payload，必须转移到交付树、在最终树重新验证，并按真实指标更新 ratchet note；不得只在 base worktree 修复而交付未含。若决定不修，则记为 `Decision` 并开 successor。

## Non-Goals

- 不做 WI17 词汇/债务收口（ratchet 清零、旧入口退役）；不新增控件/schema 字段；不改 token 值/主题/层序/UI carrier。
- 不把“失败即重基线”当作修复；不修改阈值、页面 CSS、测试节拍或断言来迎合基线；不重写 195 个非矩阵 spec。
- 不声称全 e2e full-green：既有红逐项登记归因，不掩盖。
- 不改 WI1–WI15 已交付结论（仅追加 WI16 验收结论）。

## Test Strategy

- Tier: **Must automate**（视觉验收本身就是自动化矩阵；证据必须可复跑）。

## Task Route

- Type: `architecture change`（视觉验收与基线治理；预期无产品代码变化）
- Owner Docs: `docs/references/e2e-test-diagnostic-guide.md`、`docs/testing/e2e-baseline-ledger.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi16-visual-acceptance.md`
- Related: WI1 matrix、WI7–WI15 审计
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 干净 base worktree：sibling 路径 `git worktree add --detach ../wi16-base-wt HEAD`（不在主 checkout 内，遵守 nop-git worktree 政策），并在该树运行 `pnpm install --offline --frozen-lockfile`（真实 workspace link，不用根 node_modules symlink）；渲染/验证该树（记录 HEAD sha 与 install 日志）。结束后 `git worktree remove --force`（node_modules 存在时）清理。主工作树用于文档与交付。若在该树发现需修复的问题，修复转移回主交付树并重新验证（见 Goals 条件路径）。
- Fresh managed dev server（记录 base-url；不信任 stale 端口）；先 `pnpm build`（精确：`pnpm --filter @nop-chaos/ui build`、`pnpm --filter @nop-chaos/flux-playground build`、`pnpm --filter @nop-chaos/flux-test-server build`，或根 `pnpm build`）；调用 runner 前确认 `packages/flux-test-server/dist` 按 HEAD 重建。
- DOM gate：不改 `tests/e2e/flux/*.flux-spec.ts`；如必须改，不得增加 eval/realInput/visual/axe/crossTab site 并跑 gate。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 全矩阵采集

Skill: none

Targets: `_tmp/wi16-matrix/`（原始 results.json 副本、临时日志）、tracked 审计草稿 `docs/audits/style-system-refactor/wi16-visual-acceptance.md`

- [x] Proof: 在干净 base worktree + fresh server 上按 Tier A–E 机械集合运行；每 spec 按自身行为分类（调用 `expectVisualSnapshot` 者用 `--visual compare` 并逐 tag diffRatio，而非按 Tier 标签），记录 Goals 所列全部字段。矩阵集合与计数由命令生成（`ls tests/e2e/flux/*.flux-spec.ts` 过滤），并写入审计。
- [x] Add: 审计草稿矩阵表（`<runId>/<spec>`、分类、exit、失败签名、diffRatio 表）。
- [x] Proof: `git status` 在主工作树仅本计划与 Phase 1 审计草稿（+ 既有并发项）；无渲染文件改动。

Exit Criteria:

- [x] 矩阵集合机械闭合、全部运行、证据写入 tracked 审计；失败项有原始签名。

## Phase 2 — 分类、既有红登记与基线处置

Skill: none

Targets: `docs/testing/e2e-baseline-ledger.md`、`docs/audits/style-system-refactor/wi16-visual-acceptance.md`、`tests/e2e/__snapshots__/visual/**`（仅批准项，若有）

- [x] Decision: 每项归入 `无变化`/`已批准提升`/`回退修复`；红项另入登记簿（`既有红（在册）`/`并发外因`），附 HEAD control 证据、owner、successor；不得把红算作无变化。
- [x] Fix: “回退修复”类先修（或归因已交付 WI 并开 successor），重跑绿；不得直接重基线。
- [x] Decision: 重基线仅在满足 Goals 全部治理条件时；AA 等价按标准判定；逐项 coordinator 批准。
- [x] Proof: 分类表完整；基线仅批准项变化（默认 0）；ledger 更新；写后 sha256/`git status` 校验并 revert 未批准 tag；两次连续 compare exit0。
- [x] Follow-up: WI16 签收项逐条 disposition 写入审计（re-verify/sign off/defer+successor）。

Exit Criteria:

- [x] 每项有分类与证据；无未分类失败；无未批准基线变化；签收项全部有 disposition。

## Phase 3 — Owner docs、日志与最终验证

Skill: none

Targets: `docs/references/e2e-test-diagnostic-guide.md`、`docs/testing/e2e-baseline-ledger.md`、`docs/audits/style-system-refactor/wi16-visual-acceptance.md`、`docs/logs/<execution-date>.md`

- [x] Add/Fix docs：e2e 指南 WI16 验收流程（矩阵定义、命令、证据字段、分类/重基线治理）；ledger WI16 结论；审计（完整矩阵、逐 tag 表、分类计数、批准项、既有红登记、签收项、no-snapshot 面、WI17 后继）；daily log（执行日期）。
- [x] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check` exit0；`node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0 且指标不高于 `1562/23/34/1862/2565/0/0`；`node scripts/check-e2e-dom-assertion-gate.mjs` exit0。
- [x] Proof: 绑定 `baseline-compare` 到精确命令：`node packages/flux-test-server/dist/cli.js run --base-url <fresh-url> --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare`（exit0，记录 runId）。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、ledger/指南/审计/日志、批准项 PNG（若有）、回退修复源码（若有）、baseline json（若收紧）、roadmap pre-tick；不含并发/临时文件与 `_tmp`。
- [x] Decision/Proof: `--video` 使用裁决（使用则记录输出路径；不使用则记录理由）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi16-visual-acceptance-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）。

Exit Criteria:

- [x] 全矩阵结论与逐项清单已交付；owner docs/audit/log 一致；无未登记 in-scope 剩余项。
- [x] Phase 1–3 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI16（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi16-visual-acceptance-plan-1-6d3f9b27 to wi16-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi16-visual-acceptance-plan-1-6d3f9b27
  采纳：全矩阵改为机械闭合 A∪B∪C∪D（258 spec 宇宙、Tier 定义、其余 212 functional spec 进 Deferred 并给理由）；证据补精确命令行/--timeout 180000/base-url freshness/HEAD sha/runner dist/viewport-clock-theme/逐 tag diffRatio 并落 tracked 审计；既有红登记簿（既有红在册/并发外因、HEAD control、owner/successor、不得算无变化）；WI16 签收项逐条 disposition；重基线治理（禁止未解决回退、AA 标准、具名 spec、sha256/git status 校验、两次连续 compare、逐 tag approver/date/source）；绑定 baseline-compare 精确命令；干净 base worktree；标准条目词汇与 Skill 行；Deferred 预填 no-snapshot/既有红/overlay owner/dark-mobile gaps/test-server surface；daily log 用执行日期；--video 显式裁决。
- dispatch review #review-20261219-m1-wi16-visual-acceptance-plan-2-9c5e1a83 to wi16-draft-reviewer
- 2026-12-19：iteration 2，共识 changes-required #review-20261219-m1-wi16-visual-acceptance-plan-2-9c5e1a83
  采纳：矩阵计数按实测修正（A2/B24/C22/D5/E14→63，补集 195；D 词边界避免 spreadsheet；style-system-baseline 为 glob 外第 25 个 visual-class、仅 airtable 像素）；补集描述改为“未被 Tier 规则选中”（含 diagnostic-only 与剩余样式相邻 spec 并举例），不声称 E 覆盖全部；所有 runner 命令加 `--base-url <fresh-url>`；干净 worktree 改 sibling 路径 + 真实 `pnpm install --offline --frozen-lockfile` + 清理与修复转移；定义回退修复的条件 payload 路径；`--video` 决策 Phase 项、完整既有红 runId、精确 build 命令、runner 身份改源 sha+构建日志。
- dispatch review #review-20261219-m1-wi16-visual-acceptance-plan-3-4d7b8e26 to wi16-draft-reviewer
- 2026-12-19：iteration 3，共识 changes-required #review-20261219-m1-wi16-visual-acceptance-plan-3-4d7b8e26
  采纳：Goal/Phase1 统一为 A∪B∪C∪D∪E / Tier A–E；补集 195 全文一致并标注名称分区；Current Baseline worktree 路径改 sibling；`--video` Proof 项与完整既有红 runId。
- dispatch review #review-20261219-m1-wi16-visual-acceptance-plan-4-1e8c5b74 to wi16-draft-reviewer
- 2026-12-19：iteration 4，共识 pass #review-20261219-m1-wi16-visual-acceptance-plan-4-1e8c5b74

## Verification

- payload 9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d base=d1e51fe7865d31aa968652ea725a88ed76837499 paths=["docs/audits/style-system-refactor/wi16-visual-acceptance.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi16-visual-acceptance-plan.md","docs/references/e2e-test-diagnostic-guide.md","docs/roadmaps/style-system-refactor-roadmap.md","docs/testing/e2e-baseline-ledger.md"]
- pass plan-status wi16-exec-20261219-plan-status exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass typecheck wi16-exec-20261219-typecheck exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass build wi16-exec-20261219-build exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass lint wi16-exec-20261219-lint exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass test wi16-exec-20261219-test exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass check wi16-exec-20261219-check exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass style-ratchet wi16-exec-20261219-style-ratchet exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d
- pass baseline-compare 2026-12-19T10-56-32-362Z-airtable-replica-visual exit=0 payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d

## Execution

- Executor: wi16-executor

## Closure

- dispatch audit #audit-20261219-m1-wi16-visual-acceptance-plan-1-3c8e7b52 to wi16-closure-auditor
- accepted #audit-20261219-m1-wi16-visual-acceptance-plan-1-3c8e7b52: independent closure audit accepted (6-path payload; matrix recomputed A2/B24/C22/D5/E14→63 with 195 complement; all 63 records and exact commands/base-url/timeout verified; 47 no-change + 16 registered reds with two identical runs each, never counted as no-change; 36 pixel tags within threshold and baselines untouched; sign-off dispositions complete; 8 verify keys bound; ratchet/DOM gate unchanged) payload=9aed51a46d893532eddeef7d40b371350d95384a788a97905df31e9a303bc35d ownership=whole-files

## Deferred But Adjudicated

### Remaining 195 flux specs outside the visual matrix

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: the matrix is mechanically the union of pixel, programmatic-visual, interaction and overlay/dark-adjacent specs; the other 195 are not selected by the mechanical tier rule (functional/behavior specs plus diagnostic-only and remaining style-adjacent specs) and are owned by their own suites, and WI16 does not claim full e2e green.
- Successor Required: yes — WI17 or later full-suite e2e health if desired.

### Known pre-existing red interaction specs

- Classification: `watch-only residual`
- Why Not Blocking Closure: registered in the matrix as pre-existing HEAD red with byte-identical control evidence (WI15 audit §11b); fixing them is page-interaction work.
- Successor Required: yes — owning replica page work / WI17.

### Residual overlay override owner and zero-subject shell rules

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI15 handed the overlay overrides, seven zero-subject shell rules and the prefers-color-scheme registration to WI16/WI17; WI16 records their disposition (re-verify or defer) in the audit.
- Successor Required: yes if deferred — WI17.

### WI1 matrix gaps: dark mode, overlay family, mobile, test-server viewer/console

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: these surfaces lack pixel baselines; adding visual sites is blocked by the DOM-assertion gate and would be a new baseline program. WI16 records them as computed-only/no-snapshot faces with WI17 successor.
- Successor Required: yes — WI17 baseline program decision.
