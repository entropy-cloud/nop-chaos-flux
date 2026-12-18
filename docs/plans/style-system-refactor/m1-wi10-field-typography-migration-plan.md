---
status: active
mission: style-system-refactor
work-item: M1-WI10
verify: [plan-status, typecheck, build, lint, test, check, style-ratchet, baseline-compare]
---

# M1-WI10 布局、表单默认值与字段排版迁移

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M1-WI10；`docs/analysis/2026-12-17-complex-pages-variables-and-design-system-analysis.md` §5 P1
> Related: WI3 层契约、WI4 token 单源、WI5 字段排版 token（`ce829b5cb`）、WI7/WI8/WI9 UI 迁移（`55fb901b2`/`61828dbc5`/`4c830dae0`）

## Current Baseline

- `packages/flux-react/src/default-spacing.css`在 `@layer base` 驱动 page/form/fieldset/container/tabs/field 默认节奏，布局间距主体已用 `--space-*` token（legend 4px、field-required 2px 等残余 literal 见 Phase 1 处置表）；字段排版仍是字面值：
  - `.nop-field [data-slot='field-label']`：`font-size: 13px; font-weight: 500; line-height: 1.4;`
  - horizontal label `padding-top: 6px`
  - `field-error`/`field-hint`/`field-description`：`12px` + `line-height: 1.4`
  - `field-remark`/`field-label-remark`：`11px`
  - `.nop-fieldset legend`：`font-size: 0.875rem; font-weight: 500;`
- WI5 已在 `theme-tokens` 定义并冻结对应 token：`--field-label-font-size(13px)`、`--field-label-line-height(1.4)`、`--field-label-font-weight(500)`、`--field-label-padding-top(6px)`、`--field-message-font-size(12px)`、`--field-message-line-height(1.4)`、`--field-remark-font-size(11px)`、`--fieldset-legend-font-size(0.875rem)`、`--fieldset-legend-font-weight(500)`；WI5 契约测试明确允许 `default-spacing.css` 用字面值**或** `var(--field-*)`（WI10 迁移形态），并记录 remark 不设 line-height（继承）、error/hint/description 共用 message token。
- 相关测试：`packages/flux-react/src/__tests__/default-spacing-contract.test.ts`（结构性断言）、`packages/theme-tokens/src/control-size-contract.test.ts`（字段 CSS literal-or-var 断言）、`packages/flux-react/src/field-frame-layout.test.tsx`、`packages/flux-renderers-form/src/renderers/shared/index.test.tsx`、`packages/flux-renderers-form/src/__tests__/{form-validation-rules,hidden-renderer,form-markers-contract,cx11-consumer-contract-pins}.test.tsx` 等可能断言字段 DOM/class；full `pnpm test` 暴露项需逐个确认（已知清单见 Phase 2）。
- 视觉基线：`form-default`、`form-advanced-*`、`complex-standard-crud`、`mobile-pda` 等 tag 覆盖字段排版；本 WI 预期零像素变化（token 值等于字面值），如有差异先修等价性，不得重基线。
- 共享工作树并发风险：严格显式路径白名单，不吞 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、其它 session 源文件。宿主前置：消费方必须已在 Tailwind 输入中导入 `@nop-chaos/theme-tokens/styles.css`（`flux-react` 不直接依赖 theme-tokens）；审计记录该契约并以“编译产物同时含 token 定义与消费”检查（不得用 fallback literal 掩盖）。

## Goals

- 将 `default-spacing.css` 的字段排版字面值替换为 WI5 token 消费（label 字号/字重/行高/顶部内边距；message 字号/行高；remark 字号；legend 字号/字重）；不改 selector、层、间距语义、颜色或任何布局规则。
- 检查布局/表单渲染器 CSS 中与字段排版重复的同类字面值（如 `packages/flux-renderers-layout/src/styles.css`、`packages/flux-renderers-form/src/styles.css`、`packages/flux-renderers-form-advanced/src/styles.css` 的 field label/hint/error）并在**不改变视觉**前提下改用同一 token；若某处语义不同（不同字号/上下文）保留并登记，不强行统一。
- 更新 WI5 `control-size-contract` 的字段断言为 token 形态（helper 可继续对组件表宽容，但 live 字段 CSS 必须为精确 `var(--field-*)` 形式；`hasCssLiteralOrToken` 对空格敏感，写精确形式或先收紧 helper 的 tokenReference），并新增/更新契约测试锁定 `default-spacing.css` 中所有 `--field-*`/`--fieldset-legend-*` 消费、无残留字面值（message/remark/legend/label/padding）。
- 更新 `docs/architecture/container-spacing-design.md` 的 “Field Typography Tokens (M1-WI5)” 节为 WI10 已迁移状态（token 消费、selector scope、remark 继承、无视觉变化），`docs/architecture/styling-system.md` 交接表更新 WI10 完成；审计 `docs/audits/style-system-refactor/wi10-field-typography-migration.md`；daily log 顶部 WI10。
- 验证：full `pnpm test`、`pnpm check`、typecheck/build/lint；ratchet 不增长（预计不变；若下降按规程收紧并记录）；视觉 compare `style-system-baseline` + `airtable-replica-visual` exit 0 且不更新 PNG/阈值；computed probe（字段 label/message/remark/legend before/after）零差异（沿用 WI7–WI9 探针方法；本 WI 差异面小，可用定向字段探针并在最终源码采集）。

## Non-Goals

- 不改变任何间距值/布局（`--space-*` 规则保持）；不改色值/主题/层序/UI 控件 skin/弹层（WI7–WI9 已交付）；不改 renderer 私有样式表以外的页面 CSS；不做 WI11–WI17。
- 不新增 token 名（WI5 已冻结）、不改 token 值、不复制 Tailwind 标尺；不新增依赖/lockfile/`!important`/unlayered 默认/额外 layer。
- 不迁移 UI `Label`/`Field` 组件排版（WI8 登记为独立系统；本 WI 只处理 Flux renderer 字段 DOM）。
- 不重基线视觉；不声称全 e2e full-green。

## Test Strategy

- Tier: **Must automate**（共享字段排版契约 + token 消费；单元/契约 + computed/visual 证据）。

## Task Route

- Type: `architecture change`（token 消费迁移 + 契约测试 + owner docs；视觉意图等价）
- Owner Docs: `docs/architecture/container-spacing-design.md`、`docs/architecture/styling-system.md`
- Audit snapshot: `docs/audits/style-system-refactor/wi10-field-typography-migration.md`
- Related: `docs/audits/style-system-refactor/wi5-control-density-contract.md`
- Skill Selection Basis: `Skill: none`。

## Infrastructure And Config Prereqs

- 共享 worktree：显式交付路径；不触碰/不纳入并发文件；HEAD 被推进时记录并按 WI6 先例处理。
- 视觉验证：fresh managed dev server（记录 base-url，不信任 stale 端口）；先 build；runner 根级 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`；不改阈值/节拍。
- 交付前格式化：changed md/json/css prettier、changed ts/tsx eslint --fix；coordinator receipt 后复检；不绕过 hook。
- 离线、不新增依赖/不改 lockfile。

## Phase 1 — 字段排版 token 消费迁移

Targets: `packages/flux-react/src/default-spacing.css`、`packages/flux-renderers-form/src/styles.css`（inventory/登记）、`packages/flux-renderers-layout/src/styles.css`、`packages/flux-renderers-form-advanced/src/styles.css`（checked-none 记录）、临时探针 mount/route 文件

- [x] Add: 临时探针 fixture `apps/playground/src/wi10-probe-mount.tsx` + 路由注册文件（交付前删除），覆盖 label default/left/right、error、hint、description、remark、legend；随后立即采集 before（见 Phase 3 的 computed 要求）。
- [x] Audit: `default-spacing.css` 完整字面值 inventory（本 WI 不静默）：
  - 迁移到 WI5 token：label 13px/500/1.4、horizontal label padding-top 6px、error/hint/description 12px/1.4、remark 11px、legend 0.875rem/500。
  - 登记为不迁移（无对应 WI5 语义 token，且不得新增 token）：legend `padding: 4px …`（布局 literal，交 WI11/WI17）、field-required `margin-left: 2px`、`.nop-node-error` 0.75rem/1rem/gap/0.25rem 0.5rem、node-error-retry 0.6875rem/1rem/0.25rem、颜色 `var(--nop-field-error,#b53b2c)`/`hsl(var(--muted-foreground))`、`--field-label-width` fallback `auto`。每条在审计表给 file/rule/value/原因/successor。
- [x] Fix: `default-spacing.css`：
  - label 规则：`font-size: var(--field-label-font-size); font-weight: var(--field-label-font-weight); line-height: var(--field-label-line-height);`；horizontal label `padding-top: var(--field-label-padding-top);`。
  - error/hint/description：`font-size: var(--field-message-font-size); line-height: var(--field-message-line-height);`（颜色不变）。
  - remark/label-remark：`font-size: var(--field-remark-font-size);`（不设 line-height，保持继承；颜色/display/cursor 不变）。
  - legend：`font-size: var(--fieldset-legend-font-size); font-weight: var(--fieldset-legend-font-weight);`（padding/border/radius 不变）。
  - 仅替换上述属性；selector、层、其它声明逐字保持。
- [x] Audit/Fix（精确 inventory，已由 draft review 实查）：递归扫描 `packages/flux-renderers-*/src/**/*.css` 的 `-error`/`-label`/`-hint`/`-remark`/`legend`/字段邻近 `font-size`。
  - `packages/flux-renderers-form/src/styles.css`：[data-slot='select-error'] 0.875rem、[data-slot='radio-group-error']/[data-slot='checkbox-group-error'] 0.875rem（均 destructive 色）、[data-slot='checkbox-label'] 500、[data-slot='switch-label'] 600、item labels 500、loading 0.875rem → **不迁移到 12px message token（会改变视觉）**，登记为 WI11 交接；仅当某值与 WI5 token 完全相等且语义相同才改 token（预计无）。
  - `packages/flux-renderers-layout/src/styles.css`：无字段 label/hint/error/remark/legend 排版（wizard/steps/collapse 文本不在字段族）→ 记录“checked, none”。
  - `packages/flux-renderers-form-advanced/src/styles.css`：无字段排版（editor/markdown 内容）→ 记录“checked, none”。
  - 不改 renderer CSS 的布局/颜色/selector；每文件在审计表记录 file/rule/value/disposition。
- [x] Proof: `pnpm --filter @nop-chaos/flux-react build`/`typecheck` exit0；`grep` 证明 `default-spacing.css` 无上述字段排版字面值残留；`pnpm --filter @nop-chaos/theme-tokens test`（WI5 契约 literal-or-var 接受 token）exit0。

Exit Criteria:

- [x] 字段排版全部由 WI5 token 驱动，selector/层/间距/颜色零变化；重复字面值已统一或登记。
- [x] `docs/logs/` updated（Phase 3 聚合）。

## Phase 2 — 契约测试与既有测试等义更新

Targets: `packages/theme-tokens/src/control-size-contract.test.ts`(+helper 如需)、`packages/flux-react/src/__tests__/default-spacing-contract.test.ts`、full test 暴露的受影响测试

- [x] Add/Fix: `default-spacing-contract.test.ts` 增加字段排版 token 契约：断言 label/message/remark/legend 规则使用 `var(--field-*)`/`var(--fieldset-legend-*)` 且不含对应字面值（13px/12px/11px/1.4/6px/500/0.875rem），并保留既有结构断言。
- [x] Fix: `control-size-contract` 字段断言从“literal-or-var”收紧为 live token 断言（仍保留负例证明缺 token 会失败）；helper 不复制标尺。
- [x] Fix: 已知受影响测试（源码实查）：`default-spacing-contract.test.ts`（新增 token 契约）、`theme-tokens/control-size-contract`（字段断言收紧）；其余既有测试当前不因 literal→token 失败（`flux-bundle/src/index.test.tsx` 只断言 selector；`token-contract` 只查 scope-override 拒绝；UI skin contract 不查 field token），但 full `pnpm test` 暴露项仍逐个等义更新（不删除覆盖）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-react test` exit0；`pnpm --filter @nop-chaos/theme-tokens test` exit0；`pnpm test` full exit0（记录计数与已知 flake 复跑）。

Exit Criteria:

- [x] 新契约完整、负例有效；既有测试等义通过；full suite green。
- [x] `docs/logs/` updated（Phase 3 聚合）。

## Phase 3 — computed 证据、owner docs、审计与最终验证

Targets: `_tmp/wi10-field-probe.flux-spec.ts`（临时）、`docs/architecture/container-spacing-design.md`、`docs/architecture/styling-system.md`、`docs/audits/style-system-refactor/wi10-field-typography-migration.md`、`docs/logs/2026/12-18.md`

- [x] Proof computed：临时字段探针在 fresh server 捕获迁移前/后（label default/left/right、error、hint、description、remark、legend；font-size/weight/line-height/padding-top/color）稳定排序对比零差异；**before 是 Phase 1 的第一个动作**（迁移前采集；在共享工作树不得 `git stash` 扫入并发改动——用已存在的 temporary probe mount/route 先采集，或在干净 base worktree 采集并记录 sourceHash；不得依赖 Phase 3）。探针 fixture 为临时 mount + 路由文件（交付前删除），覆盖每种状态；记录可能掩盖状态的页面级 selector 覆盖（如 `linear-replica.css` field-label color、`bisheng-replica.css` `.nop-field > span` 12px）并在探针中避开/单独标注。after 在最终源码采集；runId/hash 记录审计，探针文件 `_tmp` 不交付。
- [x] Proof 视觉：fresh server compare `tests/e2e/flux/style-system-baseline.flux-spec.ts` 与 `tests/e2e/flux/airtable-replica-visual.flux-spec.ts` exit0；PNG/阈值零改动；任何差异先修等价性。
- [x] Add/Fix docs：`container-spacing-design.md` 字段排版节更新为 WI10 已迁移（token 表/consumer/remark 继承/无间距语义变化），**保留 WI5 契约测试固定的标题/短语**（`## Field Typography Tokens (M1-WI5)`、`--control-line-height-compact` 等）；若必须改标题/短语，Phase 2 同步更新对应断言并说明理由；`styling-system.md` WI10 状态/交接；审计 `wi10-field-typography-migration.md`（文件/规则映射、重复值登记、测试、computed before/after runId、视觉 run、ratchet、full verify、残余/handoff）；daily log 顶部 WI10。
- [x] Proof: `node scripts/check-style-system-ratchet.mjs`（+`--json`）exit0；指标不高于 `2464/46/93/1862/2602/0/0`；下降按规程 `--update-baselines --note` 收紧且 note 与审计/日志一致。
- [x] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test`、`pnpm check` 全部 exit0（新 hit 就地修复；仅并发外因则记录真实 exit）。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi10-field-typography-migration-plan.md` 执行期除预期 pending 原因外无结构错误；`git status --short` 核对 payload 仅本计划/字段 CSS/测试/docs/log/roadmap pre-tick，不含并发/临时文件。

Exit Criteria:

- [x] computed/visual 零差异；token 化完整；owner docs/审计/日志一致。
- [x] Phase 1–3 计数域全部 `[x]`（独立 closure audit 的接受由 `## Closure` receipt 承载）。
- [x] 无未登记 in-scope 剩余项；并发改动未纳入。

## Delivery Coordination (outside counting domain)

- post-closure：coordinator 勾选 roadmap M1-WI10（唯一 roadmap 写入；pre-tick 计入 payload，tick 由 commit-plan 规范化），snapshot、写 payload 行、pass 行加 payload、closure accepted `payload=<sha> ownership=whole-files`、固定点后 `--commit`。并发 sweep 时按 WI6 先例从干净 base worktree 合法交付并合并保留并发历史；不绕过 hook。
- 交付路径不含 `_tmp/`、`tests/e2e/artifacts/`、`.zcode/`、`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`knip.json`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`。

## Draft Review Record

- dispatch review #review-20261218-m1-wi10-field-typography-migration-plan-1-7d3a9e15 to wi10-draft-reviewer
- 2026-12-18：iteration 1，共识 changes-required #review-20261218-m1-wi10-field-typography-migration-plan-1-7d3a9e15
  采纳：renderer CSS 精确 inventory（form error/label/loading 等 0.875rem/500/600 不迁 12px token，登记 WI11；layout/form-advanced 记录 checked none）；`default-spacing.css` 完整 literal inventory 与逐项处置（legend 4px、field-required 2px、node-error 排版、颜色/local fallback 不迁移并登记）；computed before 改为 Phase 1 首个动作（共享工作树不得 stash 扫入并发改动，定义临时 mount/route 与状态、记录 sourceHash、页面 selector 覆盖标注）；Deferred 补 renderer 字段 CSS、node-error/残余 literal、UI Label/Field 三项；owner-doc 更新保留 WI5 固定标题/短语或同步断言；修 `default-spacing.ts`→`.css`；记录 theme-tokens 宿主前置与编译产物双检；helper 精确 `var(--token)` 形式；并发清单补 zz probe；Phase 2 列出已知受影响测试。
- dispatch review #review-20261218-m1-wi10-field-typography-migration-plan-2-4e8b1c63 to wi10-draft-reviewer
- 2026-12-18：iteration 2，共识 pass #review-20261218-m1-wi10-field-typography-migration-plan-2-4e8b1c63

## Verification

- payload fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd base=4c830dae08f628b45c580a49c4f6d839da85d138 paths=["docs/architecture/container-spacing-design.md","docs/architecture/styling-system.md","docs/audits/style-system-refactor/wi10-field-typography-migration.md","docs/logs/2026/12-18.md","docs/plans/style-system-refactor/m1-wi10-field-typography-migration-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/flux-react/src/__tests__/default-spacing-contract.test.ts","packages/flux-react/src/default-spacing.css","packages/theme-tokens/src/__tests__/control-size-contract-helpers.ts","packages/theme-tokens/src/control-size-contract.test.ts"]
- pass plan-status wi10-exec-20261218-plan-status exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass typecheck wi10-exec-20261218-typecheck exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass build wi10-exec-20261218-build exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass lint wi10-exec-20261218-lint exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass test wi10-exec-20261218-test exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass check wi10-exec-20261218-check exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass style-ratchet wi10-exec-20261218-style-ratchet exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd
- pass baseline-compare wi10-exec-20261218-baseline-compare exit=0 payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd

## Execution

- Executor: wi10-executor
- 执行说明：按 active 计划 Phase 1–3 执行；未改 Draft Review Record/Closure，未 tick roadmap（coordinator closure 后），未触碰并发 `flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`。
- 实际实现：`default-spacing.css` 字段排版改为消费 `--field-*`/`--fieldset-legend-*`；renderer CSS 递归 inventory 后零改动（form 字段 error/label/loading 等登记 WI11）；残余 literal 逐条登记。
- 证据：computed probe before/after 各 10 subjects / 17,390 属性、0 差异（dataHash 相同）；两视觉 spec compare exit 0；ratchet 不变。runId/sourceHash 见审计 `docs/audits/style-system-refactor/wi10-field-typography-migration.md`。
- record-note 评估：无需 `docs/bugs/`（无产品缺陷）；无需 `docs/lessons/`（无新跨会话规则）。
- 范围/收尾：探针 mount/路由已删除；`_tmp/wi10-*` 为 gitignored 证据，不交付。

## Closure

- dispatch audit #audit-20261219-m1-wi10-field-typography-migration-plan-1-6b2f8d04 to wi10-closure-auditor
- accepted #audit-20261219-m1-wi10-field-typography-migration-plan-1-6b2f8d04: independent closure audit accepted (10-path payload, 22/22 boxes, 8 bound pass keys, token substitution byte-equivalent to HEAD, probe mtime ordering and recomputed dataHash verified, visual 33/33 + 3/3 within threshold, ratchet unchanged, owner-doc pins preserved) payload=fc066a2ab1bf2d5099d781a9b4b8402d79f95a90a10f01f71350f25e88fe9bfd ownership=whole-files

## Deferred But Adjudicated

### Renderer-private field/error/label CSS (`flux-renderers-form`, layout)

- Classification: `deferred migration debt`
- Why Not Blocking Closure: values (0.875rem errors, 500/600 labels) differ from the WI5 field token family; migrating them would change visuals. WI10 records the exact inventory and leaves them to WI11.
- Successor Required: yes — WI11 renderer/basic control normalization.

### `.nop-node-error` typography and residual `default-spacing.css` literals (legend padding, field-required margin)

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: no WI5 semantic token exists for these values and WI10 may not mint new token names; they are registered with values and successors instead of silently changing.
- Successor Required: yes — WI11/WI17 vocabulary closure.

### UI `Label`/`Field` typography adoption

- Classification: `deferred migration debt`
- Why Not Blocking Closure: separate UI label system recorded by WI8; the Flux renderer field DOM is the WI10 scope.
- Successor Required: yes — a later UI field migration (WI11/WI17) if adopted.
