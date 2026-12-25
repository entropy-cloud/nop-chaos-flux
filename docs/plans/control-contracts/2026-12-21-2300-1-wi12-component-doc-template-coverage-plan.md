---
status: active
mission: control-contracts
work-item: M3-WI12
verify: [coverage, scripts, format, lint, anchors, guide, docs, wiring, baseline]
---

# 2026-12-21 WI12 控件文档模板与 docs/components 覆盖门禁计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M3-WI12
> Related: `flux-guide/README.md`、`docs/components/index.md`、`docs/references/new-renderer-introduction-audit.md`、`docs/testing/a11y-family-contracts.md`

## Current Baseline

- **两套组件文档模板并存**：
  - flux-guide 作者页模板：`flux-guide/README.md:9`「一句话定位 → 源码 → 最小示例 → Props → 事件 → 插槽 → 组件方法 → 进阶」；`:123`（当前行）组件索引导语重复该结构。
  - docs/components 工程契约模板：`docs/components/index.md:47-62` 的 12 节目录（组件定位/AMIS 对照/Flux renderer 定义/schema 设计/字段分类/regions 与 slots/运行期状态归属/事件动作句柄/数据源表达式导入/样式与 DOM marker/实现拆分/风险取舍）。
- **第三模板事实（提案 §16）**：`docs/analysis/2026-12-20-widget-system/01-foundations.md:948-1001` §16 提出第三套完整骨架（用途/值模型/属性/事件/插槽/状态与变体/键盘与可访问性/平台适配/组合与相关控件/反例与边界）。本 WI 裁定**不采纳该骨架为第三套维护模板**，只将其缺失的四主题导入既有两套模板，不整段照搬；
- **提案 §16 四项增补缺失**：现有两套模板都未要求 **值模型 / 键盘与可访问性 / 平台适配 / 反例与边界** 四节；WI6/WI10/WI11 已提供事实源：`ValueContract`（`capability-contract-model.md`）、`support`/`a11yPattern` 字段与映射、`docs/testing/a11y-family-contracts.md`、`docs/references/widget-vocabulary.md`。需裁定模板差异（作者页 vs 工程契约的深度/落位）并增补四节，不整段照搬。
- **覆盖现状（根 `loadRegisteredDefinitions()` 实测）**：169 个注册 type；`docs/components` 下共有 150 个 `design.md` 文件（其中仅 138 个对应当前注册 type，另 12 个对应未注册/family 目录，不可用 169−150 推算缺失数），**31 个 type 缺 `docs/components/<type>/design.md`**：
  `keyboard, command-palette, responsive, hidden, query-filter, batch-bar, result, floating-bubble, wheel-date-picker, wheel-time-picker, wheel-cascader, picker-view, ai-chat, ai-message-list, ai-bubble, ai-sender, ai-conversations, ai-welcome, ai-prompts, ai-feedback, ai-tool-call, ai-attachments, ai-citations, ai-voice-input, ai-token-usage, ai-suggestions, scada-canvas, three-canvas, xlang-debug-editor, scada-editor-canvas, dashboard`。
  - `flux-guide/scripts/audit.mjs` 已保证注册 type 有索引行/页面（169/169 rows/88 pages），但 `docs/components` 覆盖无门禁；`docs/components/index.md:13` 写「每个组件一个目录，至少 design.md + example.json」而 31 type 实际缺失；family/shared 文档（如 wheel 5 type 共用 `wheel-picker/design.md`、AI 族总览）存在但不等于 `docs/components/<type>/design.md`。
- **已存在模板/审计入口**：`docs/references/new-renderer-introduction-audit.md` 的强制审计 checklist（IO/复用/state/契约/扩展点/样式/包结构）尚无“文档契约”检查项（design.md、模板四节、flux-guide 索引/页面、a11y 族契约/元数据字段指针）。
- **字节预算**：`flux-guide/README.md` 当前 40,681 bytes（<40,960 40KB warn；50KB fail），剩 279 bytes；模板增补必须紧凑（改单行/短句），不得追加长节；`docs/components/index.md` 可按需扩展。
- 工作树存在并发 dirty flux-guide 文件（01/02/04/05 等）；本 WI 只改 README 相关行，不触碰其他 flux-guide 文件与 `docs/analysis/`。本 WI 不改 runtime/UI/schema/注册 type。

## Goals

- **模板差异裁定**：明确三类来源职责与统一要求 —— `flux-guide` 组件页是作者向精简使用契约（简短、示例驱动、四主题可压缩为子节/链接）；`docs/components/<type>/design.md` 是工程契约（规范细节、AMIS 对照、schema/状态/风险）；提案 §16 完整骨架**不作为第三套维护模板**（不整段采纳其节序/全部章节），只取四缺失主题融合进以上两套既有模板；两者都必须覆盖四主题：**值模型（ValueContract/empty/normalize/number/String 值域）、键盘与可访问性（role/keyboard/focus/aria-live/状态）、平台适配（support.platforms/levels、mobile/touch/scroll lock）、反例与边界（禁止用法/已知限制/不采纳项）**，但深度不同（作者页给要点+链接，工程页给完整契约/证据）。
- 更新 `flux-guide/README.md` 组件页结构与索引说明包含四主题（保持 <40,960 bytes）；更新 `docs/components/index.md` 的 12 节模板为 16 节（新增 13 值模型/14 键盘与可访问性/15 平台适配/16 反例与边界及每节要求/事实源指针），并写明模板差异裁定。不整段复制 WI6/WI11 契约。
- 更新 `docs/references/new-renderer-introduction-audit.md` 强制审计 checklist 增加“文档契约”一组：`docs/components/<type>/design.md` 存在且按 16 节（四主题不得省）、flux-guide 索引行/组件页覆盖（169 type）、a11y 族契约引用（`docs/testing/a11y-family-contracts.md`）、值模型/元数据字段（ValueContract/support/a11yPattern）要求、跨族共用页说明（wheel 5 type 共用 `wheel-picker/design.md` 等不替代 design.md 的登记规则）。
- **覆盖门禁**：新增 `scripts/check-components-design-coverage.mjs`：复用 WI10 source discovery（`collectSourceRendererDefinitions`）取得全部注册 type（无 dist、fresh-checkout 可运行），检查每个 type 的 `docs/components/<type>/design.md` 是否存在；真实缺失按 registered-red baseline `scripts/baselines/components-design-coverage-baseline.json` 登记 31 type；未登记新缺失 fail、baseline 过期提示可收缩、baseline 排序/去重/合法校验。脚本接入 `package.json` `check:components-design-coverage` 与 `pnpm check` 聚合链（`pnpm check:renderer-definition-metadata` 之后、`pnpm test:scripts` 之前）；新增 `scripts/__tests__/check-components-design-coverage.test.ts` fixture 测试（pass/新缺失 fail/已登记 pass/过期收缩提示/非法 baseline/真实仓库 169 type/31 baseline/0 unregistered）。
- 新增聚合日志；运行 scoped 验证（coverage、test:scripts、prettier、lint、anchors、guide、docs-garbled）。不创建 31 个 design.md（登记为既有覆盖债，后续逐族补）；不声称 docs/components 全覆盖。

## Non-Goals

- 不新建/补齐 31 个 `docs/components/<type>/design.md`（本 WI 交付模板裁定 + 覆盖清查门禁；31 缺失登记 registered-red，不静默通过/不假称已覆盖）。
- 不改任何 renderer/UI/schema/注册 type/生成 types/runtime 行为。
- 不改 `flux-guide/scripts/audit.mjs` 既有注册页/索引门禁，不新建与 `flux-guide audit` 重复的 type 索引检查；新门禁只查 docs/components design.md 覆盖。
- 不在 flux-guide README 追加长词表/000模板正文；不触碰并发 dirty flux-guide 文件；不改 `docs/analysis/`。
- 不改变既有 `docs/components/index.md` 12 节顺序/含义（仅追加 13-16 节与模板差异裁定），不删已有 owner 文档。

## Test Strategy

- Tier: **Must automate** — 新覆盖门禁与 registered-red baseline 必须有 fixture 单元/CLI 测试，真实仓库 source discovery 169 type 运行。
- Proof-first: 测试文件先在脚本实现前失败；真实门禁在新 baseline 登记前应 fail 31 missing（记录），baseline 登记后 exit 0。
- Verification: `coverage`（`node scripts/check-components-design-coverage.mjs`）、`scripts`（`pnpm test:scripts`）、`format`（scoped prettier check 全部变更文件）、`lint`（`pnpm lint`）、`anchors`、`guide`、`docs`；不运行全量 typecheck/build/check（无产品代码变更），不声称 full-green。

## Task Route

- Type: `verification or audit work`（文档模板/审计 checklist + scripts 覆盖门禁/基线/测试；docs+scripts-only）
- Owner Docs: `flux-guide/README.md`、`docs/components/index.md`、`docs/references/new-renderer-introduction-audit.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无新依赖；source discovery 复用 `scripts/check-renderer-definition-metadata.mjs` 的 `collectSourceRendererDefinitions`（不依赖 dist）。
- 验证命令（`verify` 键对应）：
  - `coverage`: `pnpm check:components-design-coverage`
  - `scripts`: `pnpm test:scripts`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2300-1-wi12-component-doc-template-coverage-plan.md flux-guide/README.md docs/components/index.md docs/references/new-renderer-introduction-audit.md scripts/check-components-design-coverage.mjs scripts/baselines/components-design-coverage-baseline.json scripts/__tests__/check-components-design-coverage.test.ts package.json docs/logs/2026/12-21.md`
  - `lint`: `pnpm lint`
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `wiring`: `node scripts/check-wiring-coverage.mjs`
  - `baseline`: `node scripts/check-baseline-line-keys.mjs`
- 验证范围 docs/scripts-only；不运行全量 typecheck/build/check（已知既有 playground TS5097 baseline），不声称 full-green；`pnpm test:scripts` 顺序运行避免与 `lint` 并发 fixture 竞态。

## Phase 1 — 模板差异裁定与文档更新

Targets: `flux-guide/README.md`、`docs/components/index.md`、`docs/references/new-renderer-introduction-audit.md`
Skill: none

- [x] Decision: 在 `docs/components/index.md` 写明模板差异裁定：flux-guide 作者页（精简、示例优先、四主题可短段/链接）vs docs/components design.md（工程契约、全节、证据）；**提案 §16 骨架不采纳为第三套维护模板（不整段照搬其自有三段式/节序/用途等结构），仅将其四缺失主题并入两套既有模板**；两者均必须覆盖四主题，不得以 flux-guide 页替代 design.md，也不得把 16 节工程模板整段复制进作者页；wheel 5 type 共用 `wheel-picker/design.md` 的注册页约定不替代 `<type>/design.md` 覆盖要求（31 缺失按 baseline 管理）。
- [x] Fix: `flux-guide/README.md` 组件页结构行/索引描述更新为包含 `值模型 → ... → 键盘与可访问性 → ... → 平台适配 → 反例与边界`（紧凑，保持 `wc -c` < 40,960；不追加长模板）；若空间不足仅改结构短语并在 `docs/components/index.md` 详述，`guide` key 通过。
- [x] Fix: `docs/components/index.md` 将“单组件文档建议结构”扩为 16 节（13 值模型〔ValueContract: valueKind/emptyValue/cardinality/modeFields/boundaryShape/normalize（可选）/valueAdaptation（transformInAction/transformOutAction 命名），link capability-contract-model〕、14 键盘与可访问性〔role/name/keyboard/focus/aria-live/status + link a11y-family-contracts〕、15 平台适配〔support.platforms/levels、a11yPattern、mobile/touch/scroll lock 链接〕、16 反例与边界〔不采纳/禁止用法/已知限制/迁移约束〕），并加模板对照判定（AMIS 对照可精简，但 1-12/13-16 不可缺少；纯展示/布局组件可标 N/A 但须显式说明）。
- [x] Add: `docs/references/new-renderer-introduction-audit.md` 强制审计 checklist 增加 `### H. 文档契约（对应 INV-5/组件文档模板）`：design.md 存在并按 16 节（四主题显式覆盖）、flux-guide 索引/页面存在且按作者页结构（169 type 审计）、值模型（ValueContract）与 support/a11yPattern 元数据说明、a11y 族契约引用、跨族共享页例外记录、覆盖门禁 `check:components-design-coverage` 通过/新增缺失未登记禁止；同步 §4 审计产出模板从“Checklist A–G 勾选状态”更新为“Checklist A–H 勾选状态”并加入文档契约 H 产出字段（历史 A–G 记录可保持原样）；同时用 prettier --write 规范该文件既有的 :282 表格行尾空白漂移（format 基线会先失败，记录并修复）。
- [x] Proof: `grep` 四主题在三份文档均出现且无矛盾；`wc -c flux-guide/README.md` < 40,960；运行 `anchors`/`guide`/`docs`/`format`。

Exit Criteria:

- [x] 三份 owner 文档包含模板差异裁定、四主题增补与文档契约审计项；不整段复制大契约。
- [x] README 字节预算满足，flux-guide audit 通过；无代码/生成类型变更。

## Phase 2 — docs/components design.md 覆盖门禁 + registered-red baseline + 测试

Targets: `scripts/check-components-design-coverage.mjs`、`scripts/baselines/components-design-coverage-baseline.json`、`scripts/__tests__/check-components-design-coverage.test.ts`
Skill: none

- [x] Proof (failing-first): 新增 `scripts/__tests__/check-components-design-coverage.test.ts`，fixture 断言：所有 type 有 design.md pass；一个未登记缺失 fail 且列出 type/path；缺失在 baseline 中 pass 且报告 registered 数；baseline 过期条目（文档已存在）提示可收缩不失败；重复/非法/未排序 baseline fail；真实仓库 collectSource 169 type、当前 31 baseline missing、0 unregistered。实现前测试失败并记录。
- [x] Add: 实现 `scripts/check-components-design-coverage.mjs`（ESM node；导入 `collectSourceRendererDefinitions` 从 `./check-renderer-definition-metadata.mjs`，取 type 集合；检查 `docs/components/<type>/design.md` 存在；读取 `scripts/baselines/components-design-coverage-baseline.json`（schemaVersion: 1、\_header registered-red说明/date/scope、missing entries sorted exact `{type, reason}`），未登记缺失逐条打印 exit1、已登记 pass、resolved 仅提示、重复/非法 baseline exit1；支持 `--root`/`--baseline` fixture 与 `--write-baseline` 显式登记；输出 total types/missing/registered/unregistered 摘要；不扫描 dist、不依赖 build）。脚本必须 <700 行。
- [x] Add: 生成 baseline `scripts/baselines/components-design-coverage-baseline.json`：对当前仓库真实扫描写入 31 个缺失 type（与 Current Baseline 列表完全一致、排序去重、逐项注明既有覆盖债 reason），人工核对无额外/漏项；脚本初始未登记时应真实 fail 31 missing，记录 evidence。
- [x] Add: `package.json` 增加 `"check:components-design-coverage": "node scripts/check-components-design-coverage.mjs"`，并加入 `check` 聚合链（`pnpm check:renderer-definition-metadata` 之后、`pnpm test:scripts` 之前）；不改其他 scripts/deps。
- [x] Proof: `pnpm check:components-design-coverage` exit0（169/31/0）；`pnpm test:scripts` 通过（新测试全绿）；`pnpm lint` 通过；确认新 script <700 lines、无需 exemption。

Exit Criteria:

- [x] 覆盖门禁 source-mode 无 dist 可运行，真实 169/31/0，未登记缺失失败，baseline 精确登记 31 既有覆盖债；测试覆盖正反例。
- [x] package.json/check chain 接线正确；与 flux-guide audit 分工不重复；脚本无 dist 依赖。

## Phase 3 — 日志与验证收口

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI12 聚合收口记录（模板裁定/四主题、31 缺失登记 baseline、新门禁/check 接线、验证结论）。
- [x] Proof: 运行 `coverage`、`scripts`、`format`、`lint`、`anchors`、`guide`、`docs`、`wiring`、`baseline` 全部 exit0，记录九条 pass 行（带 payload）；`wc -c flux-guide/README.md` < 40,960；`git status` 确认只改交付路径、并发 dirty flux-guide 其他文件未触碰。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2300-1-wi12-component-doc-template-coverage-plan.md` 通过。

Exit Criteria:

- [x] 日志更新；九项验证 pass 并记录；不声称 full-green；无 31 design.md 新建/无产品代码改动。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2300-1-wi12-component-doc-template-coverage-plan.md`
- `flux-guide/README.md`
- `docs/components/index.md`
- `docs/references/new-renderer-introduction-audit.md`
- `scripts/check-components-design-coverage.mjs`
- `scripts/baselines/components-design-coverage-baseline.json`
- `scripts/__tests__/check-components-design-coverage.test.ts`
- `package.json`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI12 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi12-20261221-1-c52c3f37 to wi12reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi12-20261221-1-c52c3f37
  - 拒绝原因：① 未裁定提案 §16 第三模板（不采纳为第三维护模板，仅并入四主题）；② audit doc 需同步 §4 Checklist A–H/产出字段；③ format 旧漂移 :282 与新增 wiring/baseline 集成验证 key 未纳入；④ 150 design.md 与 138 注册 type 覆盖关系、index 行号、schemaVersion 空格笔误。已补入。

- dispatch review #review-ccwi12-20261221-2-6c4e186d to wi12reviewer2
- 2026-12-21：iteration 2，共识 rejected #review-ccwi12-20261221-2-6c4e186d
  - 拒绝原因：计划正文仍残留 schemaVersion 空格笔误（应为 `schemaVersion: 1`），其余迭代 1 修复均验证通过。已修正笔误。

- dispatch review #review-ccwi12-20261221-3-7b370d5c to wi12reviewer3
- 2026-12-21：iteration 3，共识 rejected #review-ccwi12-20261221-3-7b370d5c
  - 拒绝原因：仅评审历史记录中仍引用旧笔误字面量；已改写为 schemaVersion 空格笔误，无其他问题。

- dispatch review #review-ccwi12-20261221-4-f32a8000 to wi12reviewer4
- 2026-12-21：iteration 4，共识 accepted #review-ccwi12-20261221-4-f32a8000
  - 独立复审接受。

## Closure Findings

## Verification

- payload 6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4 base=a464496f23da14eccd99733f942706610e6b2b77 paths=["docs/components/index.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2300-1-wi12-component-doc-template-coverage-plan.md","docs/references/new-renderer-introduction-audit.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/README.md","package.json","scripts/__tests__/check-components-design-coverage.test.ts","scripts/baselines/components-design-coverage-baseline.json","scripts/check-components-design-coverage.mjs"]
- pass coverage ccwi12-20261221-coverage exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass scripts ccwi12-20261221-scripts exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass format ccwi12-20261221-format exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass lint ccwi12-20261221-lint exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass anchors ccwi12-20261221-anchors exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass guide ccwi12-20261221-guide exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass docs ccwi12-20261221-docs exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass wiring ccwi12-20261221-wiring exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4
- pass baseline ccwi12-20261221-baseline exit=0 payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4

## Execution

- Executor: wi12executor

## Closure

- dispatch audit #audit-ccwi12-20261221-1-231b6da6 to wi12auditor
- accepted #audit-ccwi12-20261221-1-231b6da6: independent closure audit passed: checkboxes, owner docs/README budget, source-only 169/31/0 coverage gate and 9 tests, nine verification commands, and scoped format all verified. payload=6813921ccfc9a47f4a7cbc7e9c123ba8060a683230621fd2397de08730d1ddb4 ownership=whole-files

## Deferred But Adjudicated

### 31 个缺失的 `docs/components/<type>/design.md`

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: WI12 交付模板差异裁定 + 覆盖清查门禁；31 个历史缺失按 registered-red baseline 精确登记，未登记新增会被门禁阻断。逐 type 补文档需按 16 节模板逐族写真实契约，必须独立内容工作与 owner 审核，不能以空 stub 伪造覆盖。
- Successor Required: `yes` — 逐族文档补齐计划；每补一个 type 同步收缩 baseline。

### 文档模板符合性的机器语义检查（design.md 是否真的含 16 节/四主题内容）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 WI 门禁只清查 design.md 存在覆盖（精确 registered-red）；模板完整性由 new-renderer audit checklist + 人工评审约束，自动检查 prose 语义/质量易误报，需独立设计。
- Successor Required: `no`
