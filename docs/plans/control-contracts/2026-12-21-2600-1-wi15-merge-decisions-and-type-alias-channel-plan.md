---
status: active
mission: control-contracts
work-item: M5-WI15
verify: [anchors, guide, docs, format]
---

# 2026-12-21 WI15 合并决策记录补全 + type 级别名通道裁定计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M5-WI15
> Related: `docs/components/amis-baseline-matrix.md`、`docs/references/flux-json-conventions.md`、`docs/architecture/release-strategy-decision.md`、`docs/components/index.md`、`docs/components/roadmap-ai.md`、`docs/analysis/2026-12-20-widget-system/00-catalog.md`

## Current Baseline

- **不重开既有保留族/合并裁定（事实源）**：
  - `docs/components/amis-baseline-matrix.md:18-20`：已对 137 个 AMIS 顶 type 逐项保留/不保留，无未决 AMIS type；`Date` 族在 `:164-167`、`Upload` 族在 `:171-172` 为 `runtime`；折叠/不保留规则在 `:233-249`。
  - `docs/components/date-range/design.md:5-6,86`：date-range 是日期/日期时间/时间范围家族的 canonical owner，不恢复 input-date-range/datetime-range/time-range 三套并行 canonical type。
  - `docs/components/index.md:203-205,209,229,232`：已裁 dialog/drawer 共享 surface family 但作者 type 保持各自；`tree`/`input-tree`/`tree-select` 保持独立，不合并。
  - `docs/components/input-email/design.md:5`/`input-password/design.md:5`（特化对照行 email `:21-22`、password `:22-23`）：为 input-text 的语义特化版，保留独立 type，不回收为 input-text `type` 字段。
  - `docs/components/roadmap-ai.md:22-27,279-296`：AI 渲染器 14 型由该 roadmap 拥有（A1–A6 done；覆盖表 279-296 含 14 个 `ai-*` type + `:292,:295` 两个 enhancement 行，二者非 type）；`docs/analysis/2026-12-20-widget-system/00-catalog.md:37,303-312` A11 是设计公理“组合优先于新增”及新增控件前的组合优先六问（新控件准入准则，不是既有 14 型 AI 的发布门禁）。注意 roadmap-ai 与 catalog 属依据/owned docs，本 WI 只在矩阵记录决策指针，不修改其状态/排序。
- **type 级别名通道空白（live 核实）**：
  - `packages/flux-core/src/registry.ts` 的 registry 只做 `Map<type, RendererDefinition>` 精确查找；无 alias 字段/解析；重复 type 抛错。
  - `packages/flux-core/src/constants.ts:46-67`（`compatibilityAliases: ['submit']` 在 :59）的 `BUILT_IN_ACTION_REGISTRY` 是 built-in action 名（submit→submitForm 等），不是 RendererDefinition type alias；`packages/flux-compiler/src/schema-compiler/action-selector-validation.ts:160` 的 alias 是 action-selector 校验，不是 type alias。搜索 `registry.ts` 无 alias/别名能力。
  - 现有 schema 演进裁定（`docs/references/flux-json-conventions.md` §11，约 :406-412）：当前**不引入全局版本字段**；顶层 `$schemaVersion` 仅为保留字（无消费者/无校验，添加无效果）；`migrateSchema(input, fromVersion) => SchemaInput` 为迁移 hook 草案，随首个破坏性变更 plan 落地；翻转条件=首个无法加法表达的 schema 变更。
  - 发布策略（`docs/architecture/release-strategy-decision.md`）：A npm publishing not now；B Changesets not adopted；C source maps in tarball；D credentials none；E Offline upgrade assessment before manual distribution（精确双制品离线比较 + 发布 owner sign-off + receipt ledger + rollback unit；`docs/backlog` PH-12 私有 tarball/PH-13 版本迁移）。type alias/废弃策略须与这些发布/回滚/证据约束对齐，不能单独宣称兼容。
- **本 WI 交付性质**：M5 业务范围/架构人工裁定 gate；AI 只产出决策记录 + type alias 通道 **裁定材料**，不实现 alias registry/compiler/codemod/发布工具，不改 `$schemaVersion`/migrateSchema/任何 runtime/package code。根用户直接目标“执行 control-contracts-roadmap.md 直到彻底完成”授权本 WI 的 docs-only 材料交付，不构成 alias 功能实现或业务范围拍板授权。
- 工作树有并发 dirty flux-guide 文件，本 WI 不触碰；owner docs 当前无 Merge Decision Record/type alias channel 决策节。
- **环境/验证**：docs-only；不运行 typecheck/build/test/check 全链，不声称 full-green。

## Goals

- 在 `docs/components/amis-baseline-matrix.md` 增加 `## Merge Decision Record (WI15)`（或贴近 Maintenance Rule 的权威节）：逐族引用既有裁定并补“为什么合并/不合并”的决策记录，覆盖：
  - 日期/时间范围族：`date-range` canonical owner；不 resurrect 三套 range 别名；`input-date/input-datetime/input-time` 等保留现状（依据 `date-range/design.md:5-6,86`、matrix Date 族 `:164-167` runtime）。
  - 上传族：`input-file`/`input-image` 等保留现有 runtime/共享上传字段（matrix `:171-172`），不合并为单 type；无新合并。
  - `dialog`/`drawer`：共享 surface runtime/ownership family，但作者 type 与 API 仍独立，不合并成单 type；引用 `docs/architecture/surface-owner.md`/`index.md:203-205,209,229,232`。
  - `tree`/`input-tree`/`tree-select`：保持独立（渲染展示 vs 表单字段 vs 弹出选择壳），不合并；引用 `index.md:203-205,209,229,232`。
  - `input-email`/`input-password`：保留为 `input-text` 语义特化 type（`type` 字段/原生 input 语义/文档/校验差异），不并入 TextInput type/format 字段；引用各自 design :5（特化对照行 :21-22/:22-23）。
  - **AI 族 14 型**：引用 `docs/components/roadmap-ai.md:22-27,279-296` 的 14 renderer 清单/已实现状态与归属（279-296 含 14 个 type + `:292,:295` 两个 enhancement 行，非 type），记录它们保持为 package 内独立 type（不合并进一个 ai-chat 变体）；**新增控件**前必须按 `00-catalog.md:37,303-312` A11 设计公理“组合优先于新增”回答六问（属性→模式→预置→模式组合→适配器→新控件，优先组合既有原语，不重复建控件）；这不是既有 14 型 AI 的发布门禁；不改变既有 14 型裁定，不修改 roadmap-ai 状态。
  - 其他已裁定合并/折叠族（容器/layout 家族、content/display 等）用矩阵现状表+理由摘要引用既有 entries，不新造裁定；每行含 `Decision (existing)`、`Why merged/not merged`、`Owner/authority pointer`、`Reopen condition`（无新需求不重开）。明确本记录仅补理由与指针，不改 Status Vocabulary/137 项保留结论。
- 在 `docs/references/flux-json-conventions.md` §11 后追加 `### Type-level alias channel decision material (WI15)`：
  - 当前事实：registry 无 type alias（`registry.ts`）；constants 的 `compatibilityAliases` 是 built-in action 名、action-selector alias 是校验器别名，均非 type alias；现有 `$schemaVersion` 保留无消费者、`migrateSchema` 是草案；不引入全局版本字段的既有裁定仍有效。
  - 选项矩阵（评估材料，不自行拍板）：A 不引入 type alias（保持精确 registry；breaking rename 用 major + codemod + deprecation 文档）；B 引入显式 type alias 通道（registry/compiler 边界映射 canonical target，alias 只作迁移兼容，必须带弃用窗口/诊断/唯一 canonical type 冲突处理/回归测试）；C codemod-only（无 runtime alias，发布 codemod + 迁移指南 + 版本/通知）。逐项写 pros/cons/风险/所需验证/与 `$schemaVersion`/`migrateSchema`/PH-12/PH-13 的关系。
  - 建议材料（非执行）：当前不新增 runtime alias 机制；若首个无法加法表达的破坏性改名经人工批准，优先 codemod-first + 文档/诊断，只有在确需消费者兼容窗口时才按 B 设计独立 plan；`$schemaVersion`/migrateSchema 保留字与渲染发生 hook 必须由该 plan 一并启用/定义；alias 不可静默产生重复 type/改变注册 type 数量/绕过 unknown-property 诊断；不修改 registry/compiler/locales/types/code。废弃/清理流程必须沿用既有 `docs/skills/deprecated-feature-cleanup.md`（two-condition cleanup）与 `docs/references/scheduling-deprecations.md` 的台账模式，不另发明平行流程。
  - 写明人工 gate：本 WI 交付裁定材料，alias 是否引入/何时引入由人类 owner 决定；未批准前无实现。
- 在 `docs/architecture/release-strategy-decision.md` 追加 `## F. Type-level alias/deprecation channel (WI15 decision material)`：把 alias/废弃策略与既有发布决定 E/PH-12/PH-13 对齐：alias 若获批须随私有 tarball/离线升级评估（双制品比较、rollback unit、receipt ledger、宿主复验）分发；deprecation 窗口/旧 schema 接受期/移除条件/发布说明/codemod 交付与回滚要写清；当前不实现 alias/不改 registry；指针 flux-json-conventions 决策材料。
- 更新日志，运行文档验证；不改代码/门禁/registry/族状态。
- 不把既有裁定重开为投票；不修改 `docs/components/roadmap-ai.md` 工作项状态（仅引用它作为 owner）；不改变 `docs/analysis` 文件。

## Non-Goals

- 不实现 type alias 通道/registry alias/compiler alias/migrateSchema/$schemaVersion 消费/codemod/发布工具/任何代码/类型/测试/locale。
- 不新增/删除/重命名任何 `type`、不改变 137 项保留/不保留结论、不改变 AI 14 型、date/upload/dialog/drawer/tree/email/password 裁定或状态。
- 不做 alias 是否引入的业务拍板（只产出裁定材料/选项矩阵/触发条件与人工 gate；未来实现另立人工批准 plan）。
- 不修改 `docs/components/roadmap-ai.md` status/工作项、`00-catalog.md` A11 规则本身、docs/analysis、并发 dirty flux-guide 文件。
- 不在 flux-guide README 追加长表；不新建竞争 owner 文档（只更新三份 owner docs）。
- 不改 `release-strategy-decision.md` 既有 A–E 决定/发布门禁；仅追加 F 决策材料。

## Test Strategy

- Tier: **Not applicable** — docs-only decision records/evaluation material; no runtime behavior/code/gate changes.
- Verification: `anchors`（`node scripts/check-active-doc-code-anchors.mjs`）、`guide`（`pnpm --dir flux-guide run audit`）、`docs`（`node scripts/check-docs-garbled.mjs`）、`format`（scoped prettier --check all changed files）；人工 proof 检查每条 decision 有既有裁定引用/owner 指针/AI 14 型与 A11 组合优先六问/alias 事实与选项矩阵/PH-12/13 对齐，无实现声明。

## Task Route

- Type: `verification or audit work`（合并决策记录 + type alias 裁定材料，docs-only）
- Owner Docs: `docs/components/amis-baseline-matrix.md`、`docs/references/flux-json-conventions.md`、`docs/architecture/release-strategy-decision.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Human Approval Gate (M5 业务/架构人工裁定)

- 授权来源：根用户直接目标指令“执行 control-contracts-roadmap.md 直到彻底完成”；本 WI 严格限定为 docs-only 决策记录 + type alias 通道裁定材料，不授权实现/启用 alias、不授权改变任何保留族/合并裁定、不批准具体 alias API 或发布策略。alias 引入与废弃策略由人类 owner 依材料另行裁定；任何实现需独立人工批准 plan-first。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无依赖变更。
- 验证命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2600-1-wi15-merge-decisions-and-type-alias-channel-plan.md docs/components/amis-baseline-matrix.md docs/references/flux-json-conventions.md docs/architecture/release-strategy-decision.md docs/logs/2026/12-21.md`
- docs-only，不运行全量 typecheck/build/test/check，不声称 full-green；验证范围限定文档。

## Phase 1 — 合并决策记录落位 amis-baseline-matrix

Targets: `docs/components/amis-baseline-matrix.md`
Skill: none

- [x] Proof: 先核对 live owner 引用：matrix :13-20 无未决 type、Date/Upload :164-172、折叠 :233-249；`date-range/design.md:5-6,86`、`docs/components/index.md:203-205,209,229,232` dialog/drawer 与 tree 族裁定、`input-email/password/design.md:5`（对照行 :21-22/:22-23）语义特化、`roadmap-ai.md:22-27,279-296` 14 型/ownership/状态（:292,:295 非 type）、`00-catalog.md:37,303-312` A11 组合优先于新增/六问（新控件准入准则）；记录每条真实行号/章节，不修改这些被引 file。
- [x] Decision: 新增 `## Merge Decision Record (WI15)`（放在 matrix Maintenance Rule 附近/保持 137 baseline 状态文本不变）：逐族记录 `Family / Existing decision / Why merge or not merge / Owner pointer / Reopen condition`，覆盖 Date range、Upload、Dialog/Drawer、Tree family、Input email/password、AI 14 types（引用 roadmap-ai:279-296 14 renderer 清单与 A11 新控件六问准入准则，不是既有 14 型发布门禁）、其他 retained/folded families 摘要；明确“仅补记录，不重开裁定/不改 §Status Vocabulary、不新增/删除 type”。
- [x] Fix: 在 matrix 的 Maintenance Rule 加一句 type rename/alias 相关变更指针（将来若涉及 type alias 先看 flux-json-conventions decision material；当前 registry 无 alias，不因本次记录引入）。
- [x] Proof: grep matrix 新节包含所有族/owner pointer/A11/14 型；所有引用文件路径和章节存在；运行 anchors/docs/format。
      Exit Criteria:
- [x] Merge Decision Record 覆盖要求族与 AI 14 型/A11 门禁，全部引用既有裁定，无新合并决策/无 status 改动。
- [x] 无实现/代码改动；无日志条目（Phase 3）。

## Phase 2 — type alias 通道裁定材料 + 发布策略对齐

Targets: `docs/references/flux-json-conventions.md`、`docs/architecture/release-strategy-decision.md`
Skill: none

- [x] Proof: 核对 live：`registry.ts` 无 alias；`constants.ts:59`（registry :46-67）built-in action compatibilityAliases 与 `action-selector-validation.ts:160` action-selector alias 非 type alias；flux-json-conventions §11 `$schemaVersion`/`migrateSchema` 现状及“不引入全局版本字段”裁定；release-strategy A–E/PH-12/PH-13/offline double-artifact/receipt/rollback；记录引用。
- [x] Add: `flux-json-conventions.md` §11 后追加 `### Type-level alias channel decision material (WI15)`（不改变既有不引入全局版本字段裁定/不启用 $schemaVersion）：现实事实、选项矩阵 A 不引入 runtime alias / B 显式 alias 通道（registry/compiler boundary mapping canonical target, deprecation window, diagnostics, unique canonical conflict/回归测试, $schemaVersion/migrateSchema 联动）/ C codemod-only；pros/cons/risks/验证/发布约束；明确当前推荐仅材料（不实现、不预拍板），触发条件/人工 gate，alias 不得静默/重命名既有注册 type；保持 $schemaVersion reserved/migrateSchema draft 不变。
- [x] Add: `release-strategy-decision.md` 追加 `## F. Type-level alias/deprecation channel (WI15 decision material)`：若 alias/废弃获人工批准，须与 A–E/PH-12/PH-13 对齐：私有 tarball 分发、离线双制品升级评估、旧 schema 接受窗口/弃用通知/codemod 交付/回滚单元/宿主复验/receipt ledger；废弃/清理必须遵循 `docs/skills/deprecated-feature-cleanup.md`（two-condition cleanup）与 `docs/references/scheduling-deprecations.md` 台账模式（不另造流程）；说明当前未实现/未批准；链接 flux-json-conventions 决策材料。
- [x] Proof: grep alias/type alias/registry/constants/action-selector/$schemaVersion/migrateSchema/PH-12/PH-13/A11/14 types 在新节存在且引用真实；运行 anchors/guide/docs/format。
      Exit Criteria:
- [x] 两 owner 文档含完整选项矩阵/事实/发布约束/人工 gate，明确无实现/无 registry/compiler 行为变更，无重开既有裁定。
- [x] 无代码/门禁/类型/测试改动；无日志条目（Phase 3）。

## Phase 3 — 日志与最终验证

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI15 聚合收口记录（Merge Decision Record 覆盖族/AI 14 型+A11、type alias 事实/三选项/建议仅为材料、无实现/人工 gate、验证结论）。
- [x] Proof: 运行 `anchors`、`guide`、`docs`、`format` 全部 exit0，记录四条 pass 行（带 payload）；`git status` 确认仅交付路径改动、并发 dirty flux-guide 文件未触碰；`node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2600-1-wi15-merge-decisions-and-type-alias-channel-plan.md` 通过。
      Exit Criteria:
- [x] 日志更新；四项验证 pass 并记录；无 full-green 声称；无代码/裁定状态变更。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2600-1-wi15-merge-decisions-and-type-alias-channel-plan.md`
- `docs/components/amis-baseline-matrix.md`
- `docs/references/flux-json-conventions.md`
- `docs/architecture/release-strategy-decision.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI15 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi15-20261221-1-95a02f5d to wi15reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi15-20261221-1-95a02f5d
  - 拒绝原因：引用行号过时/错误（index.md:404-416 不存在→203-205,209,229,232；date-range:6,85→5-6,86；email/password:5,20→:5 + 对照行；constants 行号→46-67/:59）；A11 误称发布门禁（实为设计公理+新增控件前六问准入，不是既有 AI14 发布门禁）；遗漏复用既有废弃机制 `docs/skills/deprecated-feature-cleanup.md` 与 `docs/references/scheduling-deprecations.md`；补充 matrix:18-20, Date:164-167, Upload:171-172, roadmap-ai:22-27,279-296 精确锚点。已修正。

- dispatch review #review-ccwi15-20261221-2-2632269e to wi15reviewer2
- 2026-12-21：iteration 2，共识 rejected #review-ccwi15-20261221-2-2632269e
  - 拒绝原因：Phase2 Proof 仍写 constants 旧行号 63（应为 :59 / registry :46-67）；§11 范围补 :412；surface-owner 用全路径。已修正。

- dispatch review #review-ccwi15-20261221-3-8f0e7369 to wi15reviewer3
- 2026-12-21：iteration 3，共识 accepted #review-ccwi15-20261221-3-8f0e7369
  - 独立复审接受。

## Closure Findings

## Verification

- payload a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5 base=aec1a1f19c406fad825cac23c799f0bfbf1689ed paths=["docs/architecture/release-strategy-decision.md","docs/components/amis-baseline-matrix.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2600-1-wi15-merge-decisions-and-type-alias-channel-plan.md","docs/references/flux-json-conventions.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors ccwi15-20261221-anchors exit=0 payload=a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5
- pass guide ccwi15-20261221-guide exit=0 payload=a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5
- pass docs ccwi15-20261221-docs exit=0 payload=a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5
- pass format ccwi15-20261221-format exit=0 payload=a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5

## Execution

- Executor: wi15executor

## Closure

- dispatch audit #audit-ccwi15-20261221-1-99aa7406 to wi15auditor
- accepted #audit-ccwi15-20261221-1-99aa7406: independent closure audit verified WI15 merge decision record and type alias channel decision material; docs-only, no implementation payload=a3967fa79e9a220fd5b7f665e35805b7d40a35c49f9035e855b0ee26f549c9f5 ownership=whole-files

## Deferred But Adjudicated

### type 级别名通道实现 + codemod + 废弃流程

- Classification: `out-of-scope improvement`（M5 人工裁定 / 业务范围）
- Why Not Blocking Closure: WI15 交付为决策记录 + 裁定材料（docs-only）；alias registry/compiler 行为、`$schemaVersion`/`migrateSchema` 启用、codemod、私有 tarball 发布/回滚策略均未获人工批准实现，且超出本 WI 范围。材料已列事实/选项/风险/验证与发布对齐条件。
- Successor Required: `yes` — 若人工裁定引入类型别名/废弃通道，须另立 plan-first（含 registry/compiler/类型/codemod/发布验证与回滚）。
