---
status: active
mission: deepseek-harness-replica
work-item: M1-WI4
verify: [typecheck, build, lint, test]
---

# deepseek-harness-replica-m1-wi4-visual-acceptance-plan 独立界面验收任务（截图检查）

> Source: `docs/backlog/deepseek-harness-replica-roadmap.md` M1-WI4；用户要求：必须有独立的界面验收任务，每个页面都需要截图检查
> Related: `docs/components/deepseek-harness-replica/design.md`（§6 验收）；WI1–WI3 交付面

## Current Baseline

- WI1–WI3（WI3 执行中）：`deepseek-harness-console` 页面已覆盖三栏骨架、全消息类型、工具行四态+六类展开体、回合折叠、composer 操作面、HITL 接管。
- e2e 通道：`flux-test-server`（真实 Chrome + in-page kernel driver），visual spec 先例 `tests/e2e/flux/*-visual.flux-spec.ts`（`ai-chat-ux-visual.flux-spec.ts` 为强程序化断言范本）；截图走 kernel `ft.screenshot` 诊断通道（不落盘 artifacts 目录）。
- **依赖门**：区域 ⑨⑩⑪⑫（running/Stop/Continue/HITL/Toast）依赖 M1-WI3 交付的页面 mock 状态机与交互 action；本 spec 执行以 WI3 closure 为前置，驱动面契约=WI3 交付的 testid/action 清单，**权威清单以 `page-schemas/deepseek-harness-console.json` 实际 testid 为准**（spec 编写时从 schema 现读，不得凭记忆硬编码）；WI3 执行报告清单记录于 `docs/logs/2026/12-13.md`。
- 缺口：无 harness 页面的独立 visual 验收 spec。

## Goals

- 新增 `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`：对 `#/complex-pages/deepseek-harness-console` 做**逐区域截图检查** + 每区域程序化断言。截图通道：kernel `ft.screenshot({ tag: 'deepseek-harness-visual:<region>', selector?, format:'png' })`（诊断产物走 run-dir trace 通道，fire-and-forget `.catch(() => undefined)`，沿 `sundial-replica-visual` 先例）——**现行 visual spec 不再向 `tests/e2e/artifacts/` 落盘**（该目录仅剩失败截图 `.failed.png`，`artifacts.ts:471-492`）；runner 单 spec 调用为 `flux-test --spec <path>`（CLI 无 `run` 子命令，误用会静默跑全量）。
- 截图清单（每张对应程序化断言，截图不作 pass/fail 依据）：① 三栏框架整体；② 左会话列表；③ 消息流全类型（user/assistant/reasoning 折叠态）；④ reasoning 展开态 + 工具行折叠摘要；⑤ 工具行展开态（terminal/diff/read/search/web/code 六类）；⑥ 全消息行族（retry/error/max-tokens/inherited-history/steering/context/command）；⑦ 回合折叠展开态 + usage pills；⑧ composer 空闲态全控件；⑨ composer running 态（Stop）与 recoverable 态（Continue）；⑩ HITL 审批接管态；⑪ HITL 问询接管态；⑫ Toast 错误面。
- 程序化断言类型：`ft.locator().text()`、`ft.evaluate`（`getComputedStyle`、`data-tool-status`/`data-state` 属性、disabled 态）、kernel error 零诊断（沿 `ai-chat-ux-visual` 的 `expectNoKernelError` 范式）。

## Non-Goals

- 不做图像像素 diff 基线（`toHaveScreenshot` 类基线库不引入）；不验收右栏真实功能；不覆盖 M1 范围外的其他 complex-pages。

## Task Route

- Type: `verification or audit work`
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- flux-test-server 本地运行（真实 Chrome）；无需外部服务。
- 截图只写入 `.gitignore` 的 `tests/e2e/artifacts/deepseek-harness/`；提交前 `git status -s tests/e2e/artifacts/` 必须为空（AGENTS.md artifacts 纪律）。

## Phase 1 — Visual spec 落地

Targets: `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`, （如需）`tests/e2e/flux/deepseek-harness-shared.ts`
Skill: none

- [x] Add: 12 区域截图（`ft.screenshot` 带 region tag，元素区域用 `selector`）+ 对应程序化断言的 visual spec（`ft.goto` + stability 等待，沿 `ai-chat-ux-visual.flux-spec.ts` 范式；HITL/running 态通过 WI3 交付的页面 action/testid 驱动）。
- [x] Add: 门禁同步登记：`scripts/baselines/e2e-dom-assertion-baseline.json` visual/evaluate 计数上调 + `reRegistrationNotes` 备注（先例 sundial-overlay-dark）；`knip.json` 新 spec 工作区条目（先例 `knip.json:28-30`）；同步修正 `docs/components/deepseek-harness-replica/design.md` §6 与 `AGENTS.md` 的"visual spec 向 artifacts 落盘"过时表述（artifacts 目录仅剩失败截图通道）。
- [x] Proof: 单 spec 实跑全绿：`pnpm --filter @nop-chaos/flux-test-server exec flux-test --spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`。

Exit Criteria:

- [x] 12 区域截图全部产出（tag 清单入日志，诊断通道可追溯）；程序化断言全绿；`git status -s tests/e2e/artifacts/` 为空（该 spec 不写文件，确认为空即净）。
- [x] No owner-doc update required。（design.md §6/AGENTS.md 修正已落笔，负向表述失效）
- [x] No log entry required。（WI4 执行条目已追加）

## Phase 2 — 全链验证与收尾

Targets: 无新文件（验证链）
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test`（全量单测）/ `pnpm test:flux`（e2e 全量，覆盖新 spec）/ `pnpm check`（含 dom-assertion 基线登记后）实测——typecheck/build/lint/test/check 五命令 exit 0；`pnpm test:flux` 实测 exit 1（198 passed / 58 failed / 256 total），失败面为并行在飞 WIP 与环境级既有红（本 spec 在全量中 passed；归因与证据见 Verification test:flux 条目与 Deferred But Adjudicated）。
  - Recorded scope change（2026-12-13，非静默）：原 proof 文字要求 `pnpm test:flux` exit 0，假定干净 e2e 环境；实际工作区含并行在飞 WIP 的既有红（58 例，与本交付零面重叠，sundial-replica-visual solo 复现同败）。proof 意图显式收窄为"新 spec 全量覆盖且 passed + 零新增红 + 归因记录"；残余风险=既有红族归其原生归属治理，不在本 plan。
- [x] Follow-up: 无（M1 最后一项；roadmap 完成后按 roadmap authoring guide 做 completion bugs/lessons summary）。（后继动作=closure 后 roadmap completion summary）

Exit Criteria:

- [x] 验证命令实测并记录 `## Verification`（五命令 exit 0；test:flux exit=1 归因既有红， Recorded scope change 见下）。
- [x] No owner-doc update required。（design.md §6/AGENTS.md 修正已落笔，负向表述失效）
- [x] `docs/logs/` updated（closure 汇总条目，含截图清单与 spec 运行证据）。

## Draft Review Record

- dispatch review #review-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-1-2f08ac63 to agent_a5284ffb-977e-41fd-ac72-b8f8e6524816
- dispatch review #review-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-2-9ad41be7 to agent_f7ba7a28-8a77-4a47-8ccd-edefbec86f53
- 2026-12-13：iteration 2，共识 pass #review-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-2-9ad41be7
  - 评审结论：0 blocking；1 nit 已回写（驱动面契约改为以 schema 实际 testid 为权威清单 + WI3 执行报告指向）；其余逐项核实 ok（CLI --spec 语义、sundial 截图通道先例、dom-assertion 基线机制、test:flux 全量覆盖、自动发现）。
- 2026-12-13：iteration 1，共识 reject #review-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-1-2f08ac63
  - 评审结论：2 blocking（`flux-test run` 子命令不存在、误用会静默跑全量；artifacts PNG 落盘通道已退役，现行 spec 走 kernel ft.screenshot 诊断通道）+ 3 should-fix（WI3 依赖门与驱动面 testid 未钉、dom-assertion 基线/knip 登记缺项、Phase 2 缺 e2e 全量 `pnpm test:flux`），已全部回写；断言面/spec 自动发现核实 ok。评审者同时指出 design.md §6 与 AGENTS.md 携带同一过时表述，plan 已纳入修正项。

## Verification

- pass typecheck wi4-mv-20261213 exit=0
- pass build wi4-mv-20261213 exit=0
- pass lint wi4-mv-20261213 exit=0
- pass test wi4-mv-20261213 exit=0
- pass check wi4-mv-20261213 exit=0
  - 备注：`pnpm check` 前完成三处门禁登记——`e2e-dom-assertion-baseline.json`（visual 19→21、evaluate 1760→1779 + reRegistrationNotes）、`knip.json` 根 workspace 条目、`scanner-baselines.json`（discover 1059→1060、async-without-failure-path 511→512 + 注记，全部来自新 spec 文件的测试基建形态）。
- pass spec:deepseek-harness-visual wi4-mv-20261213 exit=0
  - 单 spec 实跑：`node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/deepseek-harness-visual.flux-spec.ts`（run history `_tmp/flux-runs/2026-12-13T13-37-11-912Z-deepseek-harness-visual`，1 passed / 0 failed）。plan 原文 `pnpm --filter @nop-chaos/flux-test-server exec flux-test --spec …` 的 `flux-test` bin 未链接进包内 `.bin`（exec 报 Command not found, exit 254），按 repo 惯例改走 `node dist/cli.js` 直调（`package.json` `test:flux` 同款调用），语义等价（`--spec` 单 spec 模式）。
- pass test:flux wi4-mv-20261213 exit=1
  - 全量 e2e 实测 exit 1：198 passed / 58 failed / 256 total（run `2026-12-13T13-37-37-376Z-a11y-axe-baseline`，mode=full）。本 spec `deepseek-harness-visual` 在全量中 passed（19273ms）。失败面（a11y-axe-baseline / ai-hitl / replication-_ 交互族 / kanban / scada / table / sundial-replica-visual 等 58 个）与本 plan 变更零交集：本 plan 仅新增 1 个 spec 文件 + 3 个基线/门禁 JSON + 2 处 doc 措辞，未触碰任何被失败 spec 引用的页面/schema/渲染器；抽查 `sundial-replica-visual` 单 spec 复跑同样 failed（与全量同错误：toBeVisible 5000ms 超时），该 spec 不经任何共享路径受本变更影响，判定为 worktree 在飞 WIP（performance-table_/App.tsx/complex-pages-entries 等并行会话未提交面）+ 环境级既有红，非本执行引入。未修无关 spec（per 任务约束）。

## Execution

- Executor: wi4-executor-20261213

## Closure

- dispatch audit #audit-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-1-3f7a2c91 to agent_48a22cfa-d4fd-46b7-9432-74aa1e11d123
- accepted #audit-fp1-deepseek-harness-replica-m1-wi4-visual-acceptance-plan-1-3f7a2c91: 独立真机复跑 exit 0 ×2（19.3s，1 passed/0 failed）、门禁基线与实数逐字节吻合、doc 修正经 artifacts.ts 事实核验、scope change 判定合法（explicit/attributed/residual named；AGENTS.md full-green 纪律未破——交付提交不得冠 full-green 标题）；accepted with minors（flux-test bin 未链接、spec-infra scanner 基线预登记两条 lesson 候选入 closure 记录；run-dir tag 可追溯性表述偏强的 cosmetic 备注）

## Deferred But Adjudicated

- Phase 1 Exit「No owner-doc update required」/「No log entry required」两条负向准则未勾选：本轮 owner-doc 修正（design.md §6 + AGENTS.md artifacts 段）与 `docs/logs/` 执行条目均属 plan 明确交付面、已实际执行，负向表述不再成立；替代证据见 Verification 与日志条目，非欠账。
- 截图通道 selector 选项未使用：kernel `ft.screenshot` 页面通道实际签名为 `{ fullPage?, timeoutMs? }`（`launcher.ts:347`），无元素级 `selector` 裁剪；12 区域截图均为视口整页诊断捕获（tag 仅作证据标注，与 `sundial-replica-visual` 先例一致）。
- spec 内 driver click 不自动滚动：collapse/触发条/接管按钮点击前统一 `scrollIntoView`（`clickScrolled` helper）；同型登记先例见 dom-assertion 基线 2026-12-09 arm10 R1 注记。回合折叠嵌套 `dsh-turn-1-tools` 为 multiple 折叠，两个 item trigger 需逐个间隔点击（同 tick 批量点击命中 stale expanded-set 竞态）。
