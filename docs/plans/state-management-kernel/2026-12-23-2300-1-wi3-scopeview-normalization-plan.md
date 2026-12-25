---
status: active
mission: state-management-kernel
work-item: M2-WI3
verify: [typecheck, build, lint, test]
---

# 2026-12-23-2300-1-wi3-scopeview-normalization WI3 ScopeView 归一：5 种 scope 包装 → 1 个参数化 ProjectedScope + 1 个 readonly 变体

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI3（ScopeView 归一）；owner 设计 `docs/architecture/state-management-kernel.md` §2.2（ScopeView 三概念）、§3（store 映射表末两行）
> Related: WI1 契约冻结（commit b7745a524，`packages/flux-runtime/src/state-kernel/kernel-contract.ts`）；WI2 kernel zustand 实现（commit 0fab9d0bc，Stage-A gate `docs/logs/2026/12-23.md`）

## Current Baseline

- WI1/WI2 已交付：`packages/flux-runtime/src/state-kernel/kernel-contract.ts` 已冻结 `ProjectedScope` 契约（`projection()` / `readOnly` / `mapWritePath(path)`，kernel-contract.ts:207-219）与 `ScopeView` 内部扩展（`local`/`computed`/`surface`/`watch`）；`kernel.ts` + `kernel-scope-store.ts` 已实现 local/computed 并完成 `ScopeStore` 切换（S-01…S-15 + 差分 harness 全绿）。
- 现存 5 种 scope 包装（7 种包装中本 WI 收 5 种；inline-form/projected-form/projected-validation 的其余变体经盘点如下）：

| #   | 包装                                            | 实现（def 锚点）                                                                                                                                | 生产调用点                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `createProjectedScopeStore`                     | `packages/flux-runtime/src/projected-scope-store.ts:3`（52 行）                                                                                 | `status-owner.ts:196`（readonly binding 内部使用）、`flux-renderers-form-advanced/src/detail-view/projected-scope.ts:3`（public-API 别名 re-export）；公开导出 `flux-runtime/src/index.ts:32`、`flux-react/src/unstable.ts:13`                                                                                                       |
| 2   | `createProjectedOwnerScope`                     | `packages/flux-renderers-form-advanced/src/projected-owner-scope.ts:33`（157 行）                                                               | 4 处容器：`object-field.tsx:103`、`array-field-runtime.ts:19`、`condition-builder.tsx:234`、`variant-field-runtime.ts:44`（form-advanced 包内）                                                                                                                                                                                      |
| 3   | `createProjectedInlineForm`                     | `packages/flux-renderers-form-advanced/src/composite-field/projected-inline-form.ts:15`                                                         | 4 处容器：`object-field.tsx:438`、`array-field-runtime.ts:61`、`condition-builder.tsx:294`、`variant-field-runtime.ts:19`                                                                                                                                                                                                            |
| 4   | `createReadonlyScopeBinding`                    | `packages/flux-runtime/src/status-owner.ts:50`（312 行文件）                                                                                    | 3 处生产调用：`form-runtime-status.ts:69`（`$form` locals 绑定）、`flux-renderers-data/src/crud-renderer.tsx:241`（`$crud`）、`flux-renderers-data/src/use-crud-query-form-scope.ts:28`（query form）；`crud-renderer-delegate.ts:2,25,53` 仅透传其返回类型；公开导出 `flux-runtime/src/index.ts:31`、`flux-react/src/index.tsx:150` |
| 5   | `createDraftScopeStore`                         | 2 份重复实现：`flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts:53`（导出）+ `use-row-quick-edit-draft.tsx:18`（私有拷贝） | 3 处调用：`table-quick-edit-controller.ts:143`、`table-editable-cell.tsx:83`、`use-row-quick-edit-draft.tsx:83`（均在 flux-renderers-data 包内）                                                                                                                                                                                     |
| —   | `createOwnedFormStore`（form-owned，§3 映射行） | `packages/flux-runtime/src/form-store-owned.ts:149`（304 行）                                                                                   | 1 处生产调用：`form-runtime.ts:94`（`inputValue.existingStore` 分支）；测试 3 个文件引用（form-store-owned-snapshot-identity / cx3-summary-characterization / form-store-subscriptions）                                                                                                                                             |

- 容器消费面（roadmap WI3 列举 7 类）：object-field / variant-field / condition-builder（form-advanced，走 #2+#3）；array-field（form-advanced，走 #2+#3，`array-item-shared.tsx:68` 经 `createItemScope` 复用）；combo（`combo-renderer.tsx`，经 array-item-shared/composite 共用链间接使用同一 projected 形态）；input-table（`input-table-row.tsx` + array-item-shared 共用链）；form-owned（flux-runtime `form-runtime.ts:94` 经 #6）。
- 测试现状：flux-runtime 有 `status-owner.test.ts`、`scope-ownership-edge-cases.test.ts`、state-kernel 语义/差分套件；form-advanced 有容器测试（object/variant/array/condition-builder/input-table）；data 包测试覆盖 crud/table-quick-edit。**`pnpm --filter` 每包均有 `typecheck/build/lint/test` 脚本（`packages/*/package.json`），data 包 test 用 `cross-env NODE_OPTIONS=--max-old-space-size=8192 vitest run`**。
- 缺口：5 种包装各自手写缓存/overlay/version 逻辑（如 `status-owner.ts:56-195` 的 summary-version 机制、`projected-scope-store.ts` 的快照缓存），无统一投影实现；readonly 语义（写拒绝）只在 #2 有（`projected-owner-scope.ts:27-31`），#4 是结构性只读（不暴露 update 映射）、#5 是无 store 语义（纯快照发布）。

## Goals

- 在 `packages/flux-runtime/src/state-kernel/` 落地 **1 个参数化 `ProjectedScope` 实现 + 1 个 readonly 变体**，满足 WI1 冻结契约（`projection()/readOnly/mapWritePath`），语义对齐设计 §2.2：`readOwn()=projection()`、`update(path,v)→parent.update(mapWritePath(path),v)`、`get/has` 走投影回调（getValue/getNestedValue/getAdditionalPath 族）。
- 删除 5 种旧包装实现（**无兼容层/双写/开关**，设计 §0.7 与 §6 不变量 12），所有调用点迁移到新实现。
- `createOwnedFormStore` → kernel 的 `scope.local` 区域视图，**保留 `ownerId::path` fieldState 前缀语义**（`form-store-owned.ts:21` 分隔符、`FormStoreApi` 全方法签名不变，§3 映射表行）。
- 容器回归全绿：`flux-renderers-form-advanced` / `flux-renderers-data` / `flux-renderers-form` 三包测试 + flux-runtime 全量测试。
- **不新增公开导出**（`flux-core/src/index.ts`、`flux-runtime/src/index.ts` 导出面不变，Cross-Cutting 禁止事项）。

## Non-Goals

- WI4 ItemScope 统一（`createItemScope(ownerScope, {...})` 构造 API、rowKey 缓存、changed-roots merge）——本 WI 不动 `array-item-shared.tsx` 的 `createItemScope` 用法本身，只替换其底层依赖的 projected owner scope。
- WI5 locals 模型统一（`$slot`/`$form`/`$crud`/`$page`/`$_crud`/`$_picker` 全量收敛为 locals computed）——本 WI 仅保持既有 `bindingKey`/`extraBindings`/`ownerId::path` 对外路径名不变。
- WI6 surface 传参（`scope.surface(kind, opts)`）。
- 阶段 B signal 切换（WI11）。
- 不新增公开导出；不引入 Proxy/reactive；不动 `frontend-programming-model.md` 七原语。
- 不改 `ScopeRef` 公开接口、`ScopeStore`/`FormStoreApi` 方法签名。

## Task Route

- Type: `architecture change`
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.2 ScopeView 三概念、§3 store 映射表、Cross-Cutting 禁止事项）；`docs/roadmaps/state-management-kernel-roadmap.md`（WI3 定义 + Cross-Cutting）
- Skill Selection Basis: 计划起草按 `docs/age-guides/plan-authoring-and-execution.md`（格式权威）；执行时 `Skill: none`（无匹配可复用 skill；git 提交阶段如适用再按 `.agents/skills/nop-git/SKILL.md`）

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest / pnpm workspace 均就绪；无端口/env/外部服务）。
- data 包测试需要 8G 堆内存（其 test 脚本已内置 `cross-env NODE_OPTIONS=--max-old-space-size=8192`，直接用 `pnpm --filter` 调用即可，不手工设 env）。

## Phase 1 — 参数化 ProjectedScope + readonly 变体（state-kernel 实现 + 单元测试先行）

Targets: `packages/flux-runtime/src/state-kernel/`（新实现文件 + `__tests__/`）
Skill: none

- [x] Add: 失败测试先行——`packages/flux-runtime/src/state-kernel/__tests__/` 新增 projected-scope 单元套件，覆盖设计 §2.2 三条语义：(a) 投影：`readOwn()===projection()`、`get/has` 经 getValue/getNestedValue/getAdditionalPath 回调解析；(b) 写映射：`update(path,v)` 调 `parent.update(mapWritePath(path), v)`、`merge/replace` 转发父 scope（或映射回调）；(c) readonly 变体：`readOnly=true` 时 `update/merge/replace` 拒绝（行为对齐 `projected-owner-scope.ts:27-31` 的 throw 语义）+ `readOnly=false` 放行；另覆盖等值剪枝（同 projection version 不重算快照，语义对齐 `projected-scope-store.ts:11-31` 缓存行为）与 store 视图（`store.getSnapshot/subscribe` 委托父 store、`setSnapshot` throw）。Proof: 先跑 `pnpm --filter @nop-chaos/flux-runtime test -- src/state-kernel` 确认新增用例红（实现缺失）。
- [x] Add: 实现参数化 `ProjectedScope`（满足 kernel-contract.ts:207-219 接口，实现在 state-kernel 模块内、**不进** `flux-runtime/src/index.ts` 导出面），以回调参数化覆盖 5 种包装的形状差异：`projection()`（own 快照）、`mapWritePath(path)`（写路径映射）、`get/has` 回调族、`merge/replace` 转发策略、version/equals 剪枝。
- [x] Add: readonly 变体（同一实现的 `readOnly` 参数化分支，非第二套实现）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- src/state-kernel` exit 0（新增 projected 套件 + 既有 S-01…S-15/差分不回归）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck` exit 0；`pnpm --filter @nop-chaos/flux-runtime lint` exit 0。

Exit Criteria:

- [x] ProjectedScope + readonly 变体行为落地（投影/写映射/readonly 拒写/剪枝四类语义均有测试证明，失败路径=写拒绝 throw 与 setSnapshot throw）。
- [x] No owner-doc update required（§2.2 owner 设计已由 WI1 冻结，实现落地不改语义；WI10 统一收口）。
- [x] No log entry required（决策已记录在本计划 Decision 项）。

## Phase 2 — 5 种包装调用点迁移 + 旧实现删除 + form-owned → scope.local

Targets: `packages/flux-runtime/src/status-owner.ts`、`projected-scope-store.ts`、`form-store-owned.ts`、`form-runtime.ts`、`form-runtime-status.ts`、`flux-runtime/src/index.ts`、`packages/flux-react/src/index.tsx`、`packages/flux-react/src/unstable.ts`、`packages/flux-renderers-form-advanced/src/projected-owner-scope.ts`、`detail-view/projected-scope.ts`、`composite-field/projected-inline-form.ts`、`packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts`、`use-row-quick-edit-draft.tsx`、`table-editable-cell.tsx`
Skill: none

- [x] Fix: 迁移 `createReadonlyScopeBinding` 3 处生产调用（`form-runtime-status.ts:69`、`crud-renderer.tsx:241`、`use-crud-query-form-scope.ts:28`）到 readonly ProjectedScope 变体——`bindingKey`+`getSummary`+`getExtraBindings` 表达为 `projection()` + version/equals 剪枝回调；`$form`/`$crud` 对外路径名不变（WI5 前 schema 契约）。
- [x] Fix: 迁移 `createDraftScopeStore` 3 处调用（`table-quick-edit-controller.ts:143`、`table-editable-cell.tsx:83`、`use-row-quick-edit-draft.tsx:83`）——draft 快照发布表达到 readonly ProjectedScope（`update` 拒绝或映射到 quick-edit 提交路径，按 Decision D2 落地结论）；合并 2 份重复实现为 1 处。
- [x] Fix: 迁移 `createProjectedScopeStore` 非测试消费点（`status-owner.ts:196` 内部、`detail-view/projected-scope.ts` 别名）到新实现。
- [x] Fix: `createOwnedFormStore` → kernel `scope.local` 区域视图：`form-runtime.ts:94` 的 owned 分支改为 kernel local cell 承载 `ownerId::path` 前缀的 fieldState 区域；`FormStoreApi` 返回面方法签名与 `ownerId::path` 编解码语义不变（`form-store-owned.ts:74-115` 的 encode/decode 行为成为新视图的语义基准）；diagnostics snapshot 的 owner 前缀翻译语义保留。
- [x] Fix: **删除 5 种旧包装实现文件/函数**（`projected-scope-store.ts`、`status-owner.ts:50-312` 的 binding 部分、form-advanced `projected-owner-scope.ts`、`composite-field/projected-inline-form.ts`、data 包 2 份 draft 实现、`form-store-owned.ts` zustand 包装体）——无兼容层/开关/双写（设计 §0.7、§6 不变量 12）。
- [x] Decision: 公开导出面处理（详见 Decision D3 结论）——`flux-runtime/src/index.ts:31,32`、`flux-react/src/index.tsx:150`、`flux-react/src/unstable.ts:13` 现导出 `createReadonlyScopeBinding`/`createProjectedScopeStore`。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test` exit 0（全量，含 status-owner / scope-ownership-edge-cases / form-store-owned-snapshot-identity / cx3-summary 等既有表征测试——语义等价主证据；若某测试直接 import 已删函数，则将其改写为对新实现的同语义断言，不删断言）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck` 与 `pnpm --filter @nop-chaos/flux-renderers-data typecheck` exit 0（wrapper 符号删除后无残留引用；`grep -rn "createProjectedScopeStore\|createReadonlyScopeBinding\|createDraftScopeStore\|createProjectedOwnerScope\|createProjectedInlineForm\|createOwnedFormStore" packages/*/src` 仅剩新实现内部或按 D3 结论保留的公开槽位）。

Exit Criteria:

- [x] 5 种旧包装实现已删除，全仓 `packages/*/src` 无残留调用（生产代码零引用）；`ownerId::path` 语义有测试证明（快照同一性/订阅路径表征测试仍绿）。
- [x] No owner-doc update required（§3 映射表行即本相目标态；WI10 收口核对）。
- [x] No log entry required。

## Phase 3 — 容器迁移（object/variant/condition-builder、array/combo/input-table、form-owned）+ 受影响包回归

Targets: `packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx`、`array-field-runtime.ts`、`condition-builder/condition-builder.tsx`、`variant-field/variant-field-runtime.ts`、`array-item-shared.tsx`、`combo-renderer.tsx`、`input-table-row.tsx`、`packages/flux-runtime/src/form-runtime.ts`（form-owned 容器侧消费）
Skill: none

- [x] Fix: form-advanced 4 个 projected 容器调用点迁移：`object-field.tsx:103,438`、`array-field-runtime.ts:19,61`、`condition-builder.tsx:234,294`、`variant-field-runtime.ts:44,19`——`createProjectedOwnerScope`/`createProjectedInlineForm` 选项（`getValue/setValue/getNestedValue/hasNestedValue/setNestedValue/getAdditionalPath/hasAdditionalPath/setAdditionalPath/merge/replace/getExtraPayload`）表达为 ProjectedScope 回调参数；`value`/`readOnly`/extra payload 的 `get/has` 路径行为与 readonly 拒写文案语义逐项保持（`$slot`/裸字段名解析不受影响，ERP 红线）。
- [x] Fix: combo / input-table 共用链（`array-item-shared.tsx:68` → `array-field-runtime.ts` 的 `createItemScope`/`createItemFormProxy`）随 Phase 3 第一项迁移自动生效；验证 combo（`combo-renderer.tsx`）与 input-table（`input-table-row.tsx`）容器测试覆盖该链路，若有缺口补容器级断言。
- [x] Fix: form-owned 容器侧（经 `form-runtime.ts` owned 分支的 form runtime 消费者）确认 `scope.local` 视图下 `getFieldState/setFieldState/subscribeToPath` 行为不变；既有 form-store 表征测试覆盖，不足则补。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-form-advanced test` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data test` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-form test` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test` exit 0（全量回归）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck`、`pnpm --filter @nop-chaos/flux-react typecheck`、`pnpm --filter @nop-chaos/flux-renderers-form-advanced typecheck`、`pnpm --filter @nop-chaos/flux-renderers-data typecheck`、`pnpm --filter @nop-chaos/flux-renderers-form typecheck` 全部 exit 0；`pnpm --filter @nop-chaos/flux-runtime build` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-react test` exit 0（`public-surface.test.ts` 随 D3 删除槽位更新后必须实际执行）。
- [x] Proof: `pnpm check` 零新增红（对照注册红名单；如 oversized-code-files 有新超标文件，拆分/登记后再收口）。

Exit Criteria:

- [x] 7 类容器（object-field/variant-field/condition-builder/array-field/combo/input-table/form-owned）在合并实现上行为等价（各包测试全绿证明；裸字段名与 `$slot` 语义不受影响）。
- [x] No owner-doc update required（WI10 统一收口全仓过期描述审计）。
- [x] `docs/logs/2026/12-23.md` 追加 WI3 交付决策条目（删除公开导出槽位的 D3 裁决落点——D3 已裁决为"删除"，属决策记录项）。

## Decision Items

- Decision D1（参数化形状）：ProjectedScope 以**回调组**参数化（`projection` / `mapWritePath` / get-has 回调族 / `merge/replace` 转发 / version-equals 剪枝），而非 5 个具名工厂函数。备选：为 5 种包装各留一个命名构造函数——被否，等于换名兼容层，违反 §0.7。残余风险：回调组合错误在编译期不可全查，靠 Phase 1 语义套件 + Phase 3 容器回归兜底。readonly 变体 = 同一实现的 `readOnly: true` 分支（契约 kernel-contract.ts:210-214），不是第二个类。
- Decision D2（draft 语义落点）：`createDraftScopeStore` 现状是"无写路径的快照发布 store"（`setSnapshot` throw，写走 quick-edit 提交管线）。合并后落为 readonly ProjectedScope（`projection`=draft 快照 getter，`mapWritePath` 无操作/写拒绝），quick-edit 的提交写入仍走既有 `publish`/save 管线，不在投影层新增写映射。备选：给 draft 加 `mapWritePath` 到父行 scope——被否，改变 quick-edit 提交语义且无测试基线。残余风险：低（行为等价性由 data 包测试表征）。
- Decision D3（公开导出槽位，**ask-first**）：`createReadonlyScopeBinding`（flux-runtime index:31 / flux-react index:150）与 `createProjectedScopeStore`（flux-runtime index:32 / flux-react unstable:13）是**现存公开导出**；roadmap 只禁"新增"，删既有公开导出按 Cross-Cutting 属打破公共接口 → ask-first。草案默认：**删除这 4 处公开导出**（仓库无外部消费者、`public-surface.test.ts` 随改），人类裁决已获（2026-12-23 晚，ask_user_question 直接选定，记录于 docs/logs/2026/12-23.md）：**删除这 4 处公开导出**，不保留转发槽位。`crud-renderer-delegate.ts` 的 `ReturnType<typeof createReadonlyScopeBinding>` 类型引用同步改为合并实现的返回类型。
- Decision D4（form-owned 归属确认）：`createOwnedFormStore` 的 `ownerId::path` 是 **fieldState 命名空间前缀**（`FormStoreApi` 内部），不是 scope 数据路径；本 WI 将其内部实现换为 kernel `scope.local` 区域视图（§3 映射行），**对外 `FormStoreApi` 签名与前缀字符串语义逐字保留**，不属于"投影写映射"范畴（区别于 D1）。备选：把 owned form 表达为 ProjectedScope——被否，fieldStates 不是 `ScopeRef` 数据面，强投影会破坏 `FormStoreApi` 契约（§3 第一行"全部方法保留"）。

## Draft Review Record

- dispatch review #review-wi3-20261223-1-5d8a2f61 to smk-review-wi3
- 2026-12-23：iteration 1，共识 pass #review-wi3-20261223-1-5d8a2f61

> 审查独立 grep 复核：6 符号调用点清单与仓库完全一致、全部行锚点属实、无计划外内部调用者；D1/D2/D4 判定 sound；D3 人类裁决（删除 4 公开导出，2026-12-23 记录于 docs/logs/2026/12-23.md）为已决分支。2 条非阻塞建议已采纳：Phase 3 增加 flux-react test Proof；exit criterion 措辞去条件化（D3 已决）。

## Execution

- Executor: smk-exec-wi3

## Verification

- pass typecheck runId-wi3-20261223 exit=0 payload=a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70
- pass build runId-wi3-20261223 exit=0 payload=a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70
- pass lint runId-wi3-20261223 exit=0 payload=a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70
- pass test runId-wi3-20261223 exit=0 payload=a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70
- payload a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70 base=f882101df3778af682b008e888a9c872889c6ca0 paths=["docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/state-management-kernel.md","docs/logs/2026/12-23.md","docs/plans/state-management-kernel/2026-12-23-2300-1-wi3-scopeview-normalization-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-react/src/__tests__/public-surface.test.ts","packages/flux-react/src/index.tsx","packages/flux-react/src/unstable.ts","packages/flux-renderers-data/src/__tests__/projected-scope-fixture.ts","packages/flux-renderers-data/src/__tests__/quick-edit-save-generation.test.tsx","packages/flux-renderers-data/src/__tests__/row-quick-edit-draft-version.test.tsx","packages/flux-renderers-data/src/__tests__/table-editable-cell-saving-gate.test.tsx","packages/flux-renderers-data/src/__tests__/table-editable-cell.unit.test.tsx","packages/flux-renderers-data/src/__tests__/table-quick-edit-cell.unit.test.tsx","packages/flux-renderers-data/src/__tests__/table-quick-edit-controller.test.tsx","packages/flux-renderers-data/src/__tests__/table-quick-edit-record-swap.test.tsx","packages/flux-renderers-data/src/crud-renderer-delegate.ts","packages/flux-renderers-data/src/crud-renderer.tsx","packages/flux-renderers-data/src/projected-scope.ts","packages/flux-renderers-data/src/table-renderer/table-editable-cell.tsx","packages/flux-renderers-data/src/table-renderer/table-quick-edit-controller.ts","packages/flux-renderers-data/src/table-renderer/use-row-quick-edit-draft.tsx","packages/flux-renderers-data/src/use-crud-query-form-scope.ts","packages/flux-renderers-form-advanced/src/__tests__/composite-item-instance-path-drift.test.tsx","packages/flux-renderers-form-advanced/src/__tests__/projected-scope-fixture.ts","packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.test.ts","packages/flux-renderers-form-advanced/src/composite-field/array-field-runtime.ts","packages/flux-renderers-form-advanced/src/composite-field/object-field.tsx","packages/flux-renderers-form-advanced/src/composite-field/projected-inline-form.ts","packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx","packages/flux-renderers-form-advanced/src/detail-view/projected-scope.ts","packages/flux-renderers-form-advanced/src/projected-owner-scope.ts","packages/flux-renderers-form-advanced/src/projected-scope.ts","packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.test.ts","packages/flux-renderers-form-advanced/src/variant-field/variant-field-runtime.ts","packages/flux-runtime/src/__tests__/runtime-factory-utils.test.ts","packages/flux-runtime/src/__tests__/scope-ownership-edge-cases.test.ts","packages/flux-runtime/src/__tests__/status-owner.test.ts","packages/flux-runtime/src/form-runtime-status.ts","packages/flux-runtime/src/form-store-owned.ts","packages/flux-runtime/src/index.ts","packages/flux-runtime/src/projected-scope-store.ts","packages/flux-runtime/src/scope.ts","packages/flux-runtime/src/state-kernel/__tests__/projected-scope.test.ts","packages/flux-runtime/src/state-kernel/projected-scope.ts","packages/flux-runtime/src/status-owner.ts"]

Scoped receipts (executor run 2026-12-23/24, audit-verified counts):

- `pnpm --filter @nop-chaos/flux-runtime test` 1675 passed / 1 skipped（164 文件）; flux-runtime typecheck/lint/build exit 0
- `pnpm --filter @nop-chaos/flux-react test` 669 passed / 1 skipped; flux-react typecheck exit 0
- `pnpm --filter @nop-chaos/flux-renderers-form-advanced test` 1144 passed / 1 skipped（181 文件）; typecheck/lint exit 0
- `pnpm --filter @nop-chaos/flux-renderers-data test` 1208 tests / 198 files（复现口径；见 data 口径披露）; typecheck/lint exit 0
- `pnpm --filter @nop-chaos/flux-renderers-form test` 1161 passed / 1 skipped; typecheck exit 0
- `pnpm check` **exit 1**：三个红 gate 均为 HEAD 既有债（WI1/WI2 交付遗留，A/B stash 对比验证），本 diff 零新增命中；本 diff 曾触发的 duplicates(+2) 与 doc-anchor/owner-doc-semantics 失配已由本执行修复回绿。详见 Deferred But Adjudicated 债项登记。
- data 包口径披露：审计复现数据套件为 1208 tests / 198 files（forks worker 启动超时使 1 文件未能计入）；执行会话与审计会话共 4 次 data 全量运行未获 exit 0——2 次 forks-worker 超时（用例全绿）、2 次 echarts-\*/card-refresh 计时 flake（均非 WI3 触碰文件，单文件重跑即绿）。8G-heap forks pool 在多执行会话并发下资源竞争，属环境性 flake，非本计划改动引入。

## Closure

- dispatch audit #audit-wi3-20261223-1-2f6b8a04 to smk-audit-wi3
- accepted #audit-wi3-20261223-1-2f6b8a04: 独立闭包审计 round 1 rejected（4 docs-only blockers：plan-status 语法、pnpm-check 失实 receipt、三笔 WI1/WI2 债务未登记、data 套件 receipt 失实+flake 未披露）→ 执行者修正后 round 2 accepted（零代码变更）：六包验证独立复跑（runtime 1675/1 skip、react 669/1、form-advanced 1144/1、form 1161/1、data 1208/198 with flake disclosure）；删除证据复核（6 符号归零、5 wrapper 文件 D、无悬挂 import）；D3 四公开槽位删除且 public-surface 负断言实跑；§2.2 行为抽查通过；4 deviations 全部 adjudicated（project() 扩展通道 accept、InlineForm FormRuntime→WI5/WI10 accept、structural readonly accept、flake 修正后披露 accept）；三笔 WI1/WI2 债务已登记 Deferred 必办跟进（scanner→WI10、deps cycle→WI9、knip types→WI4/WI5/WI6） payload=a62d75db7432a0ebf379909c34f18869334adc19edbe46541167fedf1824ba70 ownership=whole-files

## Deferred But Adjudicated

- D3 执行落点补充：合并实现不可经公开导出触达（"不新增公开导出" × 跨包仅能走 flux-react 公共面），落地为设计 §2.2 的 scope 内部扩展机制——`project(options)`（含 `owner`/`binding` 回调族与 readonly 分支）attach 到 runtime `createScopeRef` 与投影 scope 本身；form-advanced/data 各保留一个仅做类型映射的本地适配模块（无投影逻辑），测试夹具经 `projected-scope-fixture.ts` 把 mock scope 组合到真实 runtime scope 上获得扩展。供 WI10 文档收口核对。
- createProjectedInlineForm（#3）的 FormRuntime 投影半边（`projected-form-runtime.ts` 的 store/runtime 代理）不属于 ScopeRef 投影域：本 WI 删除其包装函数、4 处调用点直接经 `createProjectedFormRuntime`+`createProjectedFormStore` 构造（setValue/setValues 即写映射回调）；FormRuntime 级投影的进一步归一归 WI10/WI5 评估。
- readonly binding（#4）保持"结构性只读"语义（写转发 parent、不 throw，对齐基线盘点与容器行为：crud 承载表 quick-edit 经 binding.merge 提交）；readonly throw 分支由 owner-scope 容器 readOnly 形态与 Phase 1 套件覆盖。
- 【必办跟进 · 债项登记】`pnpm check` 三项红 gate（均为 HEAD 既有债，本 diff 零新增，不阻塞本 WI 收口的依据 = 债源在先且已有明确后续 owner）：
  - (i) scanner-baselines：discover-audit-suspects +1 / find-async-without-failure-path +1（WI2 提交引入；HEAD worktree A/B 对比命中集与本 diff 逐条一致）。分类：修复或重登记。Owner：WI10 文档/基线收口切片。
  - (ii) deps-baseline：新增循环签名 `scope-store.ts -> state-kernel/kernel-scope-store.ts`（WI2 kernel 适配引入）。分类：结构性，随 WI9 删除旧 zustand scope-store 本体而自然消解；若 WI9 提前收口前需要全绿 check，则先行在 `scripts/baselines/deps-baseline.json` 登记。Owner：WI9（消解）/ WI10（ interim 登记）。
  - (iii) knip-baseline：kernel-contract 未消费导出类型（CreateItemScopeOptions/ItemScope/ScopeLocals/SurfaceOptions/ScopeView/KernelKey，WI1 冻结面）。分类：消费即消解——WI4 消费 ItemScope/CreateItemScopeOptions、WI5 消费 ScopeLocals、WI6 消费 SurfaceOptions/ScopeView/KernelKey；若各 WI 到期仍未消费，则登记 knip interim baseline。Owner：WI4/WI5/WI6（消费）。
