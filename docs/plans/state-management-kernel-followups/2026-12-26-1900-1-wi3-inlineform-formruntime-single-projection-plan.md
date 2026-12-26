---
status: active
mission: state-management-kernel-followups
work-item: M2-WI3
verify:
  [check, typecheck-fa, build-fa, lint-fa, test-parity-drift, test-parity-object-field, test-fa]
---

# 2026-12-26-1900-1-wi3 InlineForm FormRuntime 双代理归一（单一投影构造 + 4 消费点收敛 + 锁定套件零修改绿）

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M2-WI3（InlineForm FormRuntime 双代理归一）
> Related: `docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md`（WI5 半边评估 + 二次 re-route 落账方）；`docs/plans/state-management-kernel/2026-12-24-0700-1-wi9-legacy-state-retirement-plan.md`（form store kernel record 区承载现状）；`docs/architecture/state-management-kernel.md` §3；`docs/architecture/flux-runtime-module-boundaries.md`

## Current Baseline

来源追溯（Roadmap Cross-Cutting「来源可溯」）：本 WI 的直接来源是 state-management-kernel roadmap 交付链上对 InlineForm FormRuntime 投影半边的两次具名 re-route，**reopen 触发 = 立项（本 roadmap WI3 即该 reopening）**。原文逐字引用：

1. WI10 计划 Phase 3 Decision（`docs/plans/state-management-kernel/2026-12-24-0800-1-wi10-owner-doc-sync-plan.md:138`）：「WI5 移交的 InlineForm FormRuntime 投影半边（`projected-form-runtime` store/runtime 代理归一，WI3→WI5→WI10 链）——本 docs 计划**不落代码归一**：评估结论（现状是否构成语义债/文档误导）落账；若需实现归一 → 显式 re-route successor=**WI11**（随阶段 B 契约面重构），禁止静默搁置。**评估结论**：现状（`createProjectedFormStore`/`createProjectedFormRuntime` 直接构造，setValue/setValues 经映射回调写父 store）语义自洽、有消费面与测试锁定，不构成行为债；但 store/runtime 双代理仍是 WI3 合并实现之外的平行投影形态（文档面已按现状改写，无误导）——归一属代码重构，**re-route successor=WI11**（随阶段 B 契约面重构处置）。」
2. WI11 12-25 二次 re-route（`docs/logs/2026/12-25.md:58`）：「**InlineForm 双代理归一二次 re-route（Decision）**：实勘归一对象在 `flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`（332 行），跨包消费方 4 处（object-field/array-field/condition-builder/variant-field）+ 2 个锁定测试套件——归一即 renderer 包内重构，打破本计划「调用方零改动」证明边界；WI10 评估「无行为债」仍成立 → 显式二次 re-route（具名 successor = 独立 scoped plan「form-advanced 双代理归一」，reopening = 立项），非静默搁置。」

WI5 Deferred 的「语义自洽无行为债」评估是本计划的**起点而非终点**：起点 = 行为面已由该评估钉死（setValue/setValues 经映射回调写父 store、投影 values/fieldStates、validation 投影、P0-5 clearErrors 子树限定），终点 = 把**双代理构造形态**归一，行为零漂移。

**实勘现状（双代理的准确含义）**——`packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`（332 行）导出两个平行构造器，每个消费点被要求**成对调用**并自行保持两半配置一致：

- `createProjectedFormStore(parentStore, options)`（:58）——store 半代理：`FormStoreApi` 包装，内部 `createPathBinding({ownerRootPath, scalarValueAlias})`，投影 `values`（`projectValues` 回调或 `getIn` 缺省）与 `fieldStates`（`projectFieldStates`），并翻译 diagnostics snapshot 的 changedPaths。
- `createProjectedFormRuntime(parentForm, options)`（:134）——runtime 半代理：`FormRuntime` 包装，内部独立做路径映射（`prefixPath`/`mapChildPath`）与 validation 投影（`projectValidationModel`），其 `get store()` 直接返回**外部传入的** `options.store`。

**4 个消费点（实勘行号，均为「双构造 + 手工复制绑定参数」形态）**：

| 消费点            | 双代理构造位置                                                                                                       | 复制的绑定参数                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| object-field      | `packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx:437-439`（runtime + :439 内嵌 store）    | `ownerRootPath=name`、`projectValues`（projectedValue）                               |
| array-field       | `packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.ts:60-65`（`createItemFormProxy`）    | `ownerRootPath=itemFullPrefix`、`scalarValueAlias`（scalar→'value'）、`projectValues` |
| condition-builder | `packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx:293-295`                          | `ownerRootPath=name`、`scalarValueAlias:'value'`、`projectValues`（item.right）       |
| variant-field     | `packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.ts:19-24`（`createVariantFormProxy`） | `ownerRootPath=prefix`、`scalarValueAlias:'value'`、`projectValues`                   |

每个消费点把同一组绑定语义（ownerRootPath/scalarValueAlias/projectValues）写两遍：一遍给 store 工厂、一遍以 `prefixPath`/`setValue`/`setValues` 形式给 runtime 工厂——这就是「双代理」的工程债形态：两半一致性靠调用方手工维持，无单一权威构造。

**kernel 承载面**：被投影的父 store 已是 kernel record 区承载（WI9：`fieldStates`/`values`/`summary`/`submitting` 落 `packages/flux-runtime/src/state-kernel/kernel-record-store.ts`，zustand 已退役；WI11 后底层为 signal 存储）。本 WI 的归一是 **form-advanced 包内投影构造层**的重构：不新增 store 形态、不触碰 `FormStoreApi`/`FormRuntime` 冻结签名、不触碰 kernel 记录区语义——单一投影构造复用同一条 `createPathBinding` 承载两半映射，父 store 侧 kernel record 承载面原样。

**2 个锁定 parity 套件（实勘路径）**：

1. `packages/flux-renderers-form-advanced/src/__tests__/composite-item-instance-path-drift.test.tsx`（O-01 回归：composite-item memo 比较器对 `itemInstancePath` 漂移的重渲染断言）。
2. object-field 相关套件：`packages/flux-renderers-form-advanced/src/composite-field/object-field-scope.test.tsx`、`object-field-render.test.tsx`、`object-field-transform.test.tsx`、`object-field-transform-owner-isolation.test.tsx`、`object-field-runtime.test.ts`（object-field 家族全覆盖）。

另有两个直接针对投影实现本身的 characterization 套件（`detail-view/projected-form-runtime.test.ts` 9 例、`projected-form-runtime-p0-5.test.ts` 3 例）——它们锁定 store 半与 runtime 半的现有行为契约，**同样零修改**（见 Non-Goals；它们是行为不变的证据面，不是本计划新增断言的载体）。

**验证基线**：本 worktree（branch `smk-followups`）HEAD 处 `pnpm typecheck`/`build`/`lint`/`check` 与全量 `pnpm test` 均绿（WI1/WI2 交付口径，`docs/logs/2026/12-26.md`）；`@nop-chaos/flux-renderers-form-advanced` 测试命令 = `pnpm --filter @nop-chaos/flux-renderers-form-advanced test`（vitest run）。

Gap（本计划真实 payload）：

- `projected-form-runtime.ts` 内**单一投影构造**：一条绑定（`createPathBinding` 单实例）同时驱动 store 半与 runtime 半，调用方不再成对手工构造两代理。
- 4 个消费点全部收敛到单一构造调用，消费点侧双代理字面归零（grep 证明）。
- parity 门：上述锁定套件**零修改绿**；新增回归钉仅限「单一投影构造」自身的一致性断言。

## Goals

- `projected-form-runtime.ts` 提供单一投影构造入口：消费点一次调用即得到 `FormRuntime`，其 `.store` 半由同一 binding/同一投影配置内部构造——store 投影与 runtime 路径映射不再依赖调用方手工成对配置。
- 4 个消费点（object-field.tsx / array-field-runtime.ts / condition-builder.tsx / variant-field-runtime.ts）全部改用单一构造，消费点侧 `createProjectedFormStore` 独立调用归零。
- 行为零漂移：setValue/setValues 经映射回调写父 store、投影 values/fieldStates、validation 投影、P0-5 clearErrors 子树限定、diagnostics 翻译——全部语义逐字节保持。
- parity 门达成：composite-item-instance-path-drift 套件 + object-field 家族套件 + 两个投影 characterization 套件全部**零修改**通过；新增测试仅限单一投影构造的回归钉。
- owner 文档同步：`flux-runtime-module-boundaries.md`（或 form-advanced 归属小节）记录单一投影构造现状；`state-management-kernel.md` §3 不变（其合并目标行本就以 ProjectedScope 单实现为方向，本 WI 落的是 form-advanced 侧 FormRuntime 投影半边）。

## Non-Goals

- 不修改任何既有测试文件（含两个投影 characterization 套件与全部锁定套件）——零修改是 parity 门本体，不是豁免。
- 不触碰 `FormStoreApi`/`FormRuntime` 类型签名（`flux-core` 冻结面）、kernel record 区、`createPathBinding`/`projectFieldStates`/`projectValidationModel` 语义。
- 不退役 `createProjectedFormStore` 导出符号本身（两个 characterization 套件直接消费它；退役判定归后续契约面收口，非本 WI——本 WI 交付的判据是**消费点侧**双代理归零，不是符号删除）。
- 不新增 shim/开关/dual-write/兼容层（Roadmap Cross-Cutting 红线）；旧的双构造形态随消费点收敛直接消失。
- 不触碰 `projected-scope.ts`（ProjectedScope，WI3-merged scope 投影）——那是 ScopeRef 投影半边，本 WI 只归一 FormRuntime/FormStore 投影半边。
- 不改 `docs/architecture/state-management-kernel.md` §3 表格（无语义变更；如执行中发现表述需精化，按范围裁定流程落 Decision，不静默扩权）。

## Task Route

- Type: `implementation-only change`（renderer 包内结构归一重构，行为零漂移，parity 门 = 既有套件零修改绿）
- Owner Docs: `docs/architecture/state-management-kernel.md` §3、`docs/architecture/flux-runtime-module-boundaries.md`（form-advanced 归属面）
- Skill Selection Basis: `Skill: none`——纯结构归一重构，无可复用技能面；重构方法遵循 AGENTS「大文件重构：新形态先落地 → 验证 → 替换」与 Roadmap Cross-Cutting「无兼容层」「单形态裁定」。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（worktree `smk-followups`，node_modules 已装，vitest 可用，无端口/密钥/外部服务）。
- verify 键绑定（执行与 Verification 阶段按此实跑）：

| 键                         | 命令                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| `check`                    | `pnpm check`（零新增红，超出登记基线的红即失败）                                                   |
| `typecheck-fa`             | `pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck`                                  |
| `build-fa`                 | `pnpm --filter @nop-chaos/flux-renderers-form-advanced build`                                      |
| `lint-fa`                  | `pnpm --filter @nop-chaos/flux-renderers-form-advanced lint`                                       |
| `test-parity-drift`        | `pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- composite-item-instance-path-drift` |
| `test-parity-object-field` | `pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- object-field`                       |
| `test-fa`                  | `pnpm --filter @nop-chaos/flux-renderers-form-advanced test`（整包全量口径）                       |

- git diff 证明命令（parity 门配套）：`git diff --stat -- packages/flux-renderers-form-advanced/src/__tests__/composite-item-instance-path-drift.test.tsx 'packages/flux-renderers-form-advanced/src/composite-field/object-field-*.test.*' 'packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime*.test.ts'` 必须为空。

## Phase 1 — 单一投影构造设计裁决

Targets: `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`
Skill: none

- [x] Decision: 单一投影构造的接口形态裁决落账（写入本项文本）——推荐形态：`CreateProjectedFormRuntimeOptions` 增加 store 投影配置组（`storeProjection: { ownerRootPath; scalarValueAlias?; projectValues? }`），当调用方**省略 `store`** 时由 `createProjectedFormRuntime` 内部以同一次 `createPathBinding` 构造 projected store（单一绑定实例同时驱动 store 半的 `toAbsolute` 映射与 runtime 半的 `prefixPath` 映射，两半配置不可能漂移）；显式传入 `store` 的既有签名保持（characterization 套件零修改的前提）。评估过的备选：(a) 新增独立 `createProjectedForm(parentForm, spec)` 合并入口——被否：引入第三个入口名，消费点 API 面变大且旧入口仍需保留供 characterization；(b) 让 `prefixPath` 从 binding 推导、调用方不再传——被否：condition-builder 的 `prefixPath('value')→name` 与 array-field 的 scalar alias 分支是消费点语义，上收会改变各消费点的路径语义边界。残余风险：binding 单实例化后 store 半与 runtime 半共享 binding 对象——`createPathBinding` 为纯函数式映射（无状态），共享安全，Phase 2 回归钉覆盖。alternatives/residual 齐备。
- [x] Decision: 锁定套件清点复核落账——实勘列出 parity 门全部文件（Current Baseline 所列 8 个测试文件）当前通过状态（`test-parity-drift` + `test-parity-object-field` + 投影 characterization 两文件定向跑）作为 Phase 4 对照基线；若任何文件在本计划启动时已红，以实测如实落账并归因（不得以「本应绿」掩盖）。实测基线（改动前，2026-12-26）：`test-parity-drift` exit 0、`test-parity-object-field` exit 0（1146 passed | 1 skipped）、characterization 两文件定向跑 exit 0（projected-form-runtime.test.ts 9 例 + projected-form-runtime-p0-5.test.ts 3 例 = 12 passed）——8 文件全绿，无既有红需归因。口径备注：`test -- <pattern>` 形式在 vitest run 下实际执行整包（pattern 未收窄文件集），绿结果为超集覆盖，判定有效。

Exit Criteria:

- [x] 接口形态裁决 + 锁定套件基线清点两项 Decision 落账，零模糊词。
- [x] `docs/logs/` updated——Phase 1 为设计裁决，落日志仅当裁决改变 owner-doc 表述预期；否则记录 "No log entry required"（Phase 4 统一收口）。

## Phase 2 — projected-form-runtime.ts 单一投影实现 + 回归钉

Targets: `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts`、新增 `packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime-unified.test.ts`
Skill: none

- [x] Fix: `projected-form-runtime.ts` 落地 Phase 1 裁决形态——`createProjectedFormRuntime` 在 `options.store` 省略时以 `storeProjection` 内部构造 projected store（复用同一次 `createPathBinding` 结果；`scalarValueAlias`/`projectValues` 直通）；显式 `store` 路径行为逐字节不变；`ownerRootPath` 缺省回退语义保持（runtime `validateAll` 的 `options.ownerRootPath` 分支不受影响）。
- [x] Add: 回归钉 `projected-form-runtime-unified.test.ts`（本 roadmap 新增回归钉，唯一新增测试文件）——断言：①省略 `store` + `storeProjection` 时 `projected.store` 为内部构造的投影 store（`getState().values` 走 `projectValues`、`getFieldState` 走 binding.toAbsolute）；②同一实例上 runtime 半与 store 半共享同一绑定（`setValue(path,v)` 经 `storeProjection` 映射写父 + `store.setFieldState(path,…)` 落父侧同前缀路径）；③显式传 `store` 时行为与既有 characterization 一致（守卫零回归）。（另加第 4 例：`store`/`storeProjection` 双缺省 throw，钉住非法调用面。）
- [x] Proof: `typecheck-fa` + `lint-fa` + `test-fa` exit 0（整包含既有 characterization 与新回归钉）；`git diff --stat` 证明既有测试文件零改动（命令见 Infrastructure 节）。

Exit Criteria:

- [x] 单一投影构造在 `projected-form-runtime.ts` 落地，显式 `store` 路径与内部构造路径双通道均有断言覆盖。
- [x] 相关 owner-doc update 待 Phase 4 统一执行（单一投影属实现面，Phase 2 无独立语义变更）；本阶段 "No owner-doc update required"。

## Phase 3 — 4 消费点收敛（双代理字面归零）

Targets: `packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx`、`packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.ts`、`packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx`、`packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.ts`
Skill: none

- [x] Fix: object-field.tsx:437 收敛——`createProjectedFormRuntime` 单调用 + `storeProjection`（ownerRootPath=name、projectValues=projectedValue），删除内嵌 `createProjectedFormStore` 调用与重复的 `ownerRootPath` 参数复制；`setValue`/`setValues`→`writeProjectedValue` 映射回调原样保留。
- [x] Fix: array-field-runtime.ts:60（`createItemFormProxy`）收敛——单调用 + `storeProjection`（ownerRootPath=itemFullPrefix、scalarValueAlias 按 itemKind、projectValues 原函数体直通）；`prefixPath`/`supportsArrayMutations` 原样保留。
- [x] Fix: condition-builder.tsx:293 收敛——单调用 + `storeProjection`（ownerRootPath=name、scalarValueAlias='value'、projectValues→item.right）；`prefixPath('value')→name` 分支与 `setValue` 分支原样保留。
- [x] Fix: variant-field-runtime.ts:19（`createVariantFormProxy`）收敛——单调用 + `storeProjection`（ownerRootPath=prefix、scalarValueAlias='value'、projectValues 原函数体直通）；`prefixPath`/`supportsArrayMutations` 原样保留。
- [x] Proof: 消费点双代理归零证明——`grep -rn "createProjectedFormStore(" packages/flux-renderers-form-advanced/src --include="*.ts" --include="*.tsx"` 仅剩 `detail-view/projected-form-runtime.ts`（实现体）+ 两个既有 characterization 测试文件（零修改的既有消费面）；4 个生产消费点零命中。每条 Fix 配 `test-fa` 局部定向跑（对应消费点家族套件）绿后勾选。（定向跑：composite-field + condition-builder + variant-field + detail-view 四目录 = 507 passed | 1 skipped，exit 0。）

Exit Criteria:

- [x] 4 个消费点全部单调用形态，grep 证明消费点侧 `createProjectedFormStore(` 归零（仅实现体 + characterization 测试残留）。
- [x] No owner-doc update required（消费点收敛为内部结构，模块归属与职责表述由 Phase 4 统一复核）。

## Phase 4 — parity 门 + 全量验证 + owner-doc/日志收口

Targets: 全部 verify 键、`docs/architecture/flux-runtime-module-boundaries.md`、`docs/logs/2026/12-26.md`
Skill: none

- [x] Proof: parity 门零修改绿——`test-parity-drift` + `test-parity-object-field` exit 0；`git diff --stat` 对 Current Baseline 所列 8 个测试文件（composite-item-instance-path-drift + object-field 家族 5 + 投影 characterization 2）全空。任何套件需要修改才能绿 = 行为漂移 = 本计划失败，按实际漂移回滚归一而非改测试。
- [x] Proof: 全量门禁——`typecheck-fa`、`build-fa`、`lint-fa`、`test-fa`、`check` 逐键实跑 exit 0 并落 `## Verification` pass 行；`check` 如出现登记基线外红，逐红归因（新增红 = 失败，不得宣称 full-green）。`check` exit 0；输出中 `check-e2e-dom-assertion-gate` visual 计数行与 `zz-nesting-guard-fixture` 提示为非阻断既有噪声，与本 diff 无关（未触碰 e2e 断言与 UI family class）。
- [x] Fix: owner-doc 同步——`docs/architecture/flux-runtime-module-boundaries.md` form-advanced/detail-view 归属面补记单一投影构造现状（消费点单调用、内部构造 store 半、characterization 测试消费面）；`state-management-kernel.md` §3 若表述与本计划落地形态有出入，按实勘最小修订（无出入则记录零改动结论）。实勘结论：§3 与落地形态无出入，零改动。
- [x] Proof: 日志收口——`docs/logs/2026/12-26.md` 增补本 WI 条目：归一交付摘要 + parity 门证据（套件零修改 + pass 行）+ 记录-note 评估（bug note/lesson 是否需要，含否定结论的理由）。

Exit Criteria:

- [x] parity 门成立：锁定套件 + characterization 全部零修改绿，diff 证明为空。
- [x] verify 七键全部有 exit=0 的 pass 行（或 `check` 按登记基线口径零新增红）。
- [x] owner-doc 与日志同步完成，无静默搁置项；`## Deferred But Adjudicated` 内每项（若有）均带分类与 reopen 触发。

## Execution

- Executor: wi3-executor

## Draft Review Record

- dispatch review #review-20261226-wi3-inlineform-formruntime-single-projection-plan-1-b41e7c02 to wi3-reviewer
- 2026-12-26：iteration 1，共识 pass #review-20261226-wi3-inlineform-formruntime-single-projection-plan-1-b41e7c02
  - 证据实勘：WI10 计划 :138 与 12-25 日志 :58 两处 re-route 原文逐字核对一致；4 个消费点行号（object-field.tsx:437-439 / array-field-runtime.ts:60-65 / condition-builder.tsx:293-295 / variant-field-runtime.ts:19-24）与 `projected-form-runtime.ts` :58/:134/332 行均与 live code 一致。
  - 非阻塞注记（不要求改稿，执行时留意）：Phase 1 Decision 的「两半配置不可能漂移」表述略有夸大——调用方仍独立传 `prefixPath` 与 `storeProjection.ownerRootPath`，两参数的语义一致性仍是调用点义务（Decision 已裁定不上收 prefixPath，属合理取舍）；回归钉 ② 与零修改 characterization 套件已覆盖该一致性面，风险可接受。
  - `createProjectedFormStore` 符号保留判定为正当 adjudicated residue 而非兼容层：该符号是活导出且行为不变，保留唯一原因是两个零修改 characterization 套件直接消费它（parity 门前提），退役已在 Deferred 带分类与 reopen 触发，符合 Cross-Cutting「无兼容层」红线（无 shim/dual-write/双形态并存于生产调用面）。

## Verification

- pass check runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm check`；输出含既有非阻断噪声行（e2e-dom-assertion-gate visual 计数、zz-nesting-guard-fixture），零新增红与本 diff 关联。
- pass typecheck-fa runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck`（首跑 TS2741 因 `store` 未改可选，改 `store?: FormStoreApi` 后复跑绿）。
- pass build-fa runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced build`。
- pass lint-fa runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced lint`；仅 transfer-pane.tsx 既有 1 warning（react-hooks/incompatible-library，非本 diff 文件）。
- pass test-parity-drift runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- composite-item-instance-path-drift`。
- pass test-parity-object-field runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- object-field`。
- pass test-fa runId-wi3-exec-20261226 exit=0 payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659
  - `pnpm --filter @nop-chaos/flux-renderers-form-advanced test`：183 files，1150 passed | 1 skipped（基线 1146 passed | 1 skipped + 新增 unified 回归钉 4 例）。

- payload bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659 base=c3df3b411a12918bc1dc7eadc2208c3edb1cf5b5 paths=["docs/architecture/flux-runtime-module-boundaries.md","docs/logs/2026/12-26.md","docs/plans/state-management-kernel-followups/2026-12-26-1900-1-wi3-inlineform-formruntime-single-projection-plan.md","packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.ts","packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx","packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx","packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime-unified.test.ts","packages/flux-renderers-form-advanced/src/detail-view/projected-form-runtime.ts","packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.ts"]

## Closure

- dispatch audit #audit-20261226-wi3-inlineform-formruntime-single-projection-plan-1-90b491cd to wi3-auditor
- accepted #audit-20261226-wi3-inlineform-formruntime-single-projection-plan-1-90b491cd payload=bfb7a2b192f4dbb256e9e8e9c152e599c6403d503ab14534c2caed9ae3ce4659 ownership=whole-files

## Deferred But Adjudicated

### `createProjectedFormStore` 导出符号退役判定

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 两个既有 characterization 套件（`projected-form-runtime.test.ts`/`projected-form-runtime-p0-5.test.ts`）直接消费该符号且零修改是 parity 门前提；符号退役牵动 flux-core 侧契约面清点，超出本 WI「消费点归零双代理」判据。
- Successor Required: `yes`——reopen 触发 = 投影 characterization 套件改写为仅经单一入口消费（随 form-advanced 测试面重构切片），届时符号可退役并 grep 归零。
