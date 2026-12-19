---
status: active
mission: style-system-refactor
work-item: M1-WI17
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI17 护栏清零与契约收口

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI17；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5/§6
> Related: WI2 ratchet（`322b8a251`）、WI3 层契约、WI7–WI16（`55fb901b2`…`30e4fe2de`）

## Current Baseline

- WI2 ratchet 已是 `pnpm check` 的常规门禁（`check:style-system-ratchet`），当前 `1562/23/34/1862/2565/0/0`。duplicate 指标已清零。真正带“临时/迁移期”框架的表述在 **roadmap line 150** 与 **`styling-system.md` 的 migration-debt 段落**（文档中不存在字面 “临时 ratchet”）。
- 残余 unlayered/important 按文件（collector `byFile` 实测）：23 个 unlayered 文件 + 1 个仅 important 的例外（`diff-view.css`，0 unlayered / 1 important）：
  - 页面/host skin（apps）：`pih` 226、`deepseek` 168、`linear` 154、`replication.css` 145（7 important）、`sundial` 121、`landing` 120、`airtable` 119、`notion` 98、`stripe` 78、`bisheng` 61、`cal` 59、`antdpro` 50、`styles.css` 31、`styles-theme-utilities` 2（2 important；其 `@layer utilities` 块本身不在 unlayered 计数内）。
  - 框架/测试/例外：`packages/flux-test-server/src/theme/tokens.css` 95（viewer 独立主题；duplicate-token 扫描已排除 flux-test-server）、`calendar-print.css` 12（14 important，print 例外）、`code-editor-styles.css` 9、`theme-tokens/src/styles.css` 5、`designer-theme.css` 3（4 important）、`canvas-styles.css` 2（2 important）、`xlang-debug.css` 1、`flux-bundle/src/style.css` 2（keep-registered；若未来迁层则属 successor）、`ui/styles/base.css` 1（4 important，reduced-motion）、`diff-view.css` 0（1 important，登记例外）。
- **契约冲突**：`styling-system.md:1027` 说 page/host skin 只能进 `@layer skin`，`:1029` 说 unlayered 为 migration debt 且禁止新增；而 apps 页面 skin 实际大量 unlayered。WI17 必须显式裁决：要么把页面 unlayered skin 作为**批准的永久例外**写入契约（带理由/后果/owner；若选此项，`renderer-markers-and-selectors.md:368` 的 “unlayered selectors are legacy migration debt” 也需同步 waiver 文本与契约断言），要么登记为继续迁移的债务（successor）。不得只是断言“正常形态”。
- **WI2 审计已过期**：`docs/audits/style-system-refactor/wi2-style-regression-baseline.md` 的 metrics/metadata 停留在 `837fac3df`（`2468/46/93/2375/2602/43/44`），而 live baseline 为 `1562/23/34/1862/2565/0/0`（measuredAt 2026-12-19、sourceCommit `056f65c`）。拍摄快照与永久门禁声明必须对账（更新或明确标记 historical superseded 并指向 WI17 审计）。
- **Zero-hit allowlist（可退役）**：WI3 important allowlist（`packages/ui/src/__tests__/cascade-layer-contract-helpers.ts`）中 `apps/playground/src/sundial-replica/sundial-replica.css`、`apps/playground/src/styles.css`、`apps/playground/src/airtable-replica/airtable-replica.css` 现均无 `!important`。退役需同步 `cascade-layer-contract.test.ts`（10/8）、`designer-editor-css-layering-contract.test.ts`、`domain-renderer-css-layering-contract.test.ts` 与 WI3 审计 §4/§6。
- **Legacy utilities**：`nop-gradient-*`/`nop-glass-card` 仍被 workflow-designer/taskflow schema 消费（各 2）；`theme-card`/`nop-glass-card-glow` 零消费者但删除会改变 `literalColorTokens`，登记为 successor，不在本 WI 删除。
- **WI16→WI17 移交**：7 条零 subject 壳层规则、未门控的 `prefers-color-scheme`、no-snapshot “baseline program”（dark mode/overlay/mobile/viewer-console）、16 个既有红的 owner 分配；另有 WI8/WI10/WI11 的 Badge 几何、字段排版、legend padding 等更远 handoff。本 WI 必须逐族裁决（in scope / keep-registered / successor）并写入 `## Deferred But Adjudicated`。

- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、其它 session 源文件。

## Goals

- Ratchet 定性收口：把 roadmap/styling-system 中的“迁移期/临时”框架改为**永久门禁**语义（持平或下降；收紧需 note 为流程约定，现有测试仍允许无 note 更新；增长失败；`pnpm check` 入口不变）。**本 WI 限定为 metric-neutral 动作**：只登记、不迁移、不删除会改变指标的规则/class；metrics 必须保持 `1562/23/34/1862/2565/0/0`。
- 批准残余基线：新增 `docs/audits/style-system-refactor/wi17-residual-baseline.md`，逐文件登记上表全部 24 行：category（`page-skin-approved-waiver` / `renderer-framework-exception` / `test-viewer-theme` / `print-media` / `reduced-motion` / `vendor-important` / `legacy-utilities`）、owner、reason、successor。**契约裁决**：对 page-skin 选择 (a) 显式永久例外（更新 styling-system 契约，理由：apps 是 skin 的自然边界，`@layer skin` 非强制）或 (b) 继续债务（successor）。viewer `tokens.css` 95 裁决为 **keep-registered**（owner: flux-test-server viewer；理由：独立 viewer 应用，duplicate 扫描已排除），迁移登记为 successor。
- 机器可读对账：残余表同时以 JSON sidecar（如 `scripts/baselines/style-system-residual-baseline.json`）保存 per-file 分类，并新增测试与 live `collectStyleMetrics().byFile` 做**完整集合相等**对账（含新增/删除行；负例 fixture 改一行即失败）；sidecar 用数值字段（不用 `file:count` 字符串，避免 `check:baseline-line-keys` 误判），批准变化时同步更新 sidecar 与审计。
- Baseline 元数据收口：`--update-baselines --note "WI17 residual-baseline settlement..."` 重新登记以刷新 `measuredAt`/`sourceCommit`/`lastUpdated` 到 HEAD（metrics 不变）；审计指针写入**可跨重生成保留**的 `reRegistrationNotes`（不是会被 `BASELINE_DESCRIPTION` 重写的 `description`），并加测试绑定指针；记录是否刷新元数据。
- 旧入口退役：退役 3 个 zero-hit important allowlist 条目（10→7 / historical 8→5），同步 3 个测试 + WI3 审计 §4（allowlist 表与理由）与 §6（metrics 更新为 live `1562/23/34/1862/2565/0/0`；metric-neutral：这些文件已无 `!important`，allowlist 身份变化不改变 important 计数）。legacy utilities 全部保留并登记 owner（`nop-gradient-*`/`nop-glass-card` 有 2 个 schema 消费者；`theme-card`/`nop-glass-card-glow` 零消费者但删除会改变 `literalColorTokens`，故登记为 successor，不在本 WI 删除）。`--dialog-overlay-bg` 保留（真实 consumer `apps/playground/src/styles.css:179`）。
- Owner docs/示例同步：`styling-system.md`（层/皮肤契约、ratchet 永久门禁、残余基线指针、legacy debt 最终状态；净中性替换以控制 117KB 体量）、`docs/references/e2e-test-diagnostic-guide.md`（最终视觉基线流程）、WI2 审计对账、WI17 审计、daily log（`docs/logs/<year>/<month>-<day>.md`）。
- 测试：新增/更新有意义断言（Proof 先于 Fix）：残余 JSON 与 live byFile 对账（负例：一行改变失败）、baseline `reRegistrationNotes` 指针存在且指向 WI17 审计文件、重要 allowlist 10→7 与 3 个 zero-hit 不再存在（在 `cascade-layer-contract.test.ts`）。不重复既有“增长失败/note 保留”用例。
- 最终验证：`pnpm typecheck/build/lint/test/check`、ratchet（+`--json`）、DOM gate、`baseline-compare` 连续两次 exit0（并声明无重基线、PNG/sha 不变、阈值不变）。

## Non-Goals

- 不继续大规模迁移残余页面 CSS（1562 条）；本 WI 只裁决、登记、退役 zero-hit 入口与文档收口。
- 不改 token 值/层序/UI carrier/页面视觉；不新增控件/schema 字段；不改 WI1 阈值；不删除仍被消费的 legacy utilities。
- 不新增依赖/lockfile/`@plugin`/`!important`/unlayered 默认/额外 layer 序语句。
- 不声称全 e2e full-green（既有红登记保持）。

## Test Strategy

- Tier: **Must automate**（门禁语义、残余对账与 allowlist 身份需可执行证明）。Proof items precede Fix items in Phase 2.

## Task Route

- Type: `architecture change`（门禁定性与基线治理 + 少量 allowlist 退役/文档；无产品视觉变化）
- Owner Docs: `docs/architecture/styling-system.md`、`docs/references/e2e-test-diagnostic-guide.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi17-residual-baseline.md`
- Related: `wi2-style-regression-baseline.md`、`wi3-cascade-layer-contract.md`、`wi16-visual-acceptance.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉验证：fresh managed dev server（记录 base-url）；先 build；runner 根级 `node packages/flux-test-server/dist/cli.js run --base-url <fresh> --spec <spec> --timeout 180000 --visual compare`；不改阈值/节拍；调用前确认 flux-test dist 按 HEAD 重建。
- DOM gate：不改 `tests/e2e/flux/*.flux-spec.ts`；跑 `node scripts/check-e2e-dom-assertion-gate.mjs`。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — Inventory 与裁决

Skill: none

Targets: `docs/audits/style-system-refactor/wi17-residual-baseline.md`（草稿）、`scripts/baselines/style-system-residual-baseline.json`（草案）、`_tmp/wi17-inventory.md`

- [x] Proof: 用 collector `byFile` 生成 24 行残余表（23 unlayered + diff-view important-only），每行 category/owner/reason/successor，并生成 JSON sidecar 草案；与 live metrics 对账。
- [x] Proof: 旧入口 inventory：WI3 important allowlist 每项 live 命中数（标出 3 个 zero-hit）、legacy utilities 每类消费者（gradient/glass-card/theme-card/glass-card-glow）、`--dialog-overlay-bg`、基线与文档中的 migration-debt/temporary 措辞（roadmap line 150、styling-system 段落）、WI16 handoff 清单、其它 WI 的 WI17 successor。逐条裁决（retire / keep / re-document / successor）。
- [x] Decision: 对 page-skin 契约选 (a) 永久例外更新契约 或 (b) 继续债务；对 viewer 95 行确认 keep-registered owner（迁层为 successor）；对 7 零 subject/`prefers-color-scheme`/baseline program/16 既有红逐族裁决。

Exit Criteria:

- [x] 残余表与旧入口表完整、每行有裁决；无 tracked 改动（除本计划、审计草稿与 `scripts/baselines/style-system-residual-baseline.json` 草稿）。

## Phase 2 — 契约测试先行、门禁定性与入口退役

Skill: none

Targets: `packages/ui/src/__tests__/cascade-layer-contract.test.ts`(+helper)、`packages/ui/src/__tests__/{designer-editor,domain-renderer}-css-layering-contract.test.ts`、`docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`（§4/§6 对账）、`scripts/__tests__/check-style-system-ratchet.test.ts`、`scripts/check-style-system-ratchet.mjs`（仅元数据/说明）、`scripts/baselines/style-system-ratchet-baseline.json`（note/metadata；metrics 不变）、`scripts/baselines/style-system-residual-baseline.json`（新增）

- [x] Proof (failing tests first): 在 `cascade-layer-contract.test.ts` 加断言：important allowlist 恰为 7 个文件（historical 5），3 个 zero-hit 条目不存在；在 `scripts/__tests__/check-style-system-ratchet.test.ts` 加：残余 JSON 与 live `byFile` 对账（含负例 fixture：改一行 → fail）、baseline `reRegistrationNotes` 含指向 `docs/audits/style-system-refactor/wi17-residual-baseline.md` 的指针且该文件存在。
- [x] Fix: 退役 3 个 zero-hit allowlist 条目（helper 10→7、historical 8→5），同步上述两个 layering contract 测试与 WI3 审计 §4/§6；（successor-only，不在本 WI 执行：任何 legacy class 删除需另行计划并更新 registry/消费者测试。）
- [x] Fix: 重写 baseline note 并 `--update-baselines --note "WI17 residual-baseline settlement..."`（metrics 不变，刷新 measuredAt/sourceCommit/lastUpdated 到 HEAD；`reRegistrationNotes` 保留审计指针）；执行前后必须显式核对 metrics 相同（共享工作树可能吸收并发 CSS 变化；若不同则停止并归因）。若决定不刷新元数据，则在审计写明理由。
- [x] Fix: 只更新 `styling-system.md` 的 migration-debt 措辞为永久门禁语义（不改 metrics）；roadmap line 150 仅作为措辞来源引用，不编辑（roadmap 的唯一写入是 closure 后 tick）。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0 且 metrics 不高于 `1562/23/34/1862/2565/0/0`（本 WI 为 metric-neutral，预期精确相等；任何下降必须走 `--update-baselines --note` 并同步 sidecar/审计）；`pnpm test:scripts` / 相关 UI 契约测试 exit0。

Exit Criteria:

- [x] 新断言先行并有负例；allowlist 已退役至 7/5；baseline 指针可跨重生成保留；metrics 未增长；无仍被消费的规则被删。

## Phase 3 — Owner docs、日志与最终验证

Skill: none

Targets: `docs/architecture/styling-system.md`、`docs/references/e2e-test-diagnostic-guide.md`、`docs/audits/style-system-refactor/{wi17-residual-baseline,wi2-style-regression-baseline}.md`、`docs/logs/<year>/<month>-<day>.md`

- [x] Fix: `wi2-style-regression-baseline.md` 与 live baseline 对账（更新 §1/§6 与 metadata），或明确标记 historical superseded 并指向 WI17 审计（不得同时声称三处相等而保留旧值）。
- [x] Fix: `styling-system.md` 永久门禁/残余基线指针/最终 legacy debt 状态（净中性替换）；`e2e-test-diagnostic-guide.md` 最终视觉基线流程；WI17 审计完成（24 行表、旧入口裁决、baseline 指针、对账测试、验证、successor 清单）。
- [x] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check` exit0；`node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0 且不高于 `1562/23/34/1862/2565/0/0`；`node scripts/check-e2e-dom-assertion-gate.mjs` exit0。
- [x] Proof: `node packages/flux-test-server/dist/cli.js run --base-url <fresh> --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` 连续两次 exit0（记录 runIds；无重基线、PNG/sha 不变、阈值不变）。
- [x] Proof: `git status --short`/`git diff --name-only` 核对 payload：本计划、ratchet 脚本/测试/baseline/残余 JSON、cascade helper+3 tests、WI3/WI2 审计、legacy utilities 登记、owner/audit/log、roadmap pre-tick；不含并发/临时文件与 `_tmp`。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi17-guardrail-settlement-plan.md` 执行期除预期 pending 原因外无结构错误（记录真实 exit）。

Exit Criteria:

- [x] 全仓验证 exit0；门禁语义/残余基线/allowlist/文档全部一致；无未登记 in-scope 剩余项。
- [x] Phase 1–3 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI17（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。本 WI 交付后 roadmap 17/17，目标可标记 complete。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261219-m1-wi17-guardrail-settlement-plan-1-7b4e2a95 to wi17-draft-reviewer
- 2026-12-19：iteration 1，共识 changes-required #review-20261219-m1-wi17-guardrail-settlement-plan-1-7b4e2a95
  采纳：把 cascade helper/3 个 contract tests/WI3 审计加入 target 与 payload（10→7、8→5）；残余表修正为 23 unlayered + 1 important-only，并逐行裁决（含 viewer 95 行、flux-bundle 2、theme-tokens 5、code-editor 9）；page-skin 契约显式裁决（永久例外或继续债务），不作“正常形态”断言；WI2 审计对账或标 historical；baseline 指针写入可跨重生成保留的 `reRegistrationNotes` 并加测试，说明元数据刷新；契约测试去重并前置 Proof（残余 JSON↔live byFile 负例、allowlist 7/5），零命中测试放 cascade contract；WI16/WI15 及其它 WI17 successor 逐族裁决并写 Deferred；daily log 路径改 year 目录；styling-system 净中性替换；删除 either/or；baseline-compare 连续两次并声明无重基线；引用 roadmap line 150 / migration-debt 而非不存在的“临时 ratchet”；保留 `--dialog-overlay-bg`；legacy utilities 中零消费者项列删除候选。
- dispatch review #review-20261219-m1-wi17-guardrail-settlement-plan-2-5e2b8c41 to wi17-draft-reviewer

- dispatch review #review-20261219-m1-wi17-guardrail-settlement-plan-5-2a6d9f14 to wi17-draft-reviewer
- 2026-12-19：iteration 5，共识 pass #review-20261219-m1-wi17-guardrail-settlement-plan-5-2a6d9f14

## Verification

- payload 4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba base=30e4fe2de7a2004fc0ad4891278aaf093c637ba7 paths=["docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi17-residual-baseline.md","docs/audits/style-system-refactor/wi2-style-regression-baseline.md","docs/audits/style-system-refactor/wi3-cascade-layer-contract.md","docs/logs/2026/12-19.md","docs/plans/style-system-refactor/m1-wi17-guardrail-settlement-plan.md","docs/references/e2e-test-diagnostic-guide.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/ui/src/__tests__/cascade-layer-contract-helpers.ts","packages/ui/src/__tests__/cascade-layer-contract.test.ts","packages/ui/src/__tests__/designer-editor-css-layering-contract.test.ts","packages/ui/src/__tests__/domain-renderer-css-layering-contract.test.ts","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]
- pass plan-status wi17-exec-20261219-plan-status exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass typecheck wi17-exec-20261219-typecheck exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass build wi17-exec-20261219-build exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass lint wi17-exec-20261219-lint exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass test wi17-exec-20261219-test exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass check wi17-exec-20261219-check exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass style-ratchet wi17-exec-20261219-style-ratchet exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba
- pass baseline-compare 2026-12-19T12-28-09-679Z-airtable-replica-visual exit=0 payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba

## Execution

- Executor: wi17-executor

## Closure

- dispatch audit #audit-20261219-m1-wi17-guardrail-settlement-plan-1-2e5d8b61 to wi17-closure-auditor
- accepted #audit-20261219-m1-wi17-guardrail-settlement-plan-1-2e5d8b61: independent closure audit accepted (16-path payload; residual baseline 24 rows reconciled to live byFile; allowlist 7/5 with 3 zero-hit retired; metrics exactly unchanged 1562/23/34/1862/2565/0/0; page-skin waiver documented in both owner docs; WI2 historical/WI3 reconciled; DOM gate unchanged; both visual compares exit 0 with 36 tags and no PNG/threshold change; flake handling recorded) payload=0a6980e5a9870bd8c897e43a6e9b5e3dd0302a0f5c9cfc8fcbf248b77b4c4cdc ownership=whole-files
- dispatch audit #audit-20261219-m1-wi17-guardrail-settlement-plan-2-8a1f6d52 to wi17-closure-auditor
- accepted #audit-20261219-m1-wi17-guardrail-settlement-plan-2-8a1f6d52: independent closure audit accepted after the roadmap completion-summary log line (delta proven to be that single line; roadmap 17/17; no-new-lesson conclusion consistent with docs/lessons) payload=4b3c767ede016432d56b76ea4fceb377f9201b8ee1456d207e9cc56fb0e8f2ba ownership=whole-files

## Deferred But Adjudicated

### Further page/host skin migration (app replicas and shell)

- Classification: `approved permanent waiver`（Phase 1 选择 page-skin 永久例外；裁决与后果见 WI17 审计 §4.1）
- Why Not Blocking Closure: WI17 registers the residual page-skin baseline with per-file owners; app page/host skin is an approved permanent waiver (apps are the skin boundary, `@layer skin` is not mandatory), and the ratchet permanently forbids growth. Migrating the remaining 1562 unlayered rules is a large page-migration program, not a guardrail settlement.
- Successor Required: no for the waiver; optional page-migration program if an owner ever chooses to migrate.

### Viewer theme, print, vendor and legacy utilities

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: these are registered exceptions (flux-test-server viewer theme, calendar-print media, reduced-motion, retained `!important`, legacy `@layer utilities` with schema consumers); changing them is metric-bearing and outside this metric-neutral WI.
- Successor Required: yes if ever migrated.

### WI16 baseline program and pre-existing reds

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: the no-snapshot baseline program (dark mode, overlay family, mobile, viewer/console), the ungated prefers-color-scheme block, the 7 zero-subject shell rules and the 16 pre-existing reds were handed to WI17 by WI16 but require visual/baseline work; WI17 records their owner/successor instead of changing visuals.
- Successor Required: yes.

### Badge geometry, UI field typography, legend padding

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: handed off by WI8/WI10/WI11 as design-level changes; no token family exists and they would change visuals.
- Successor Required: yes.
