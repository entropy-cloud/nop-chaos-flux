---
status: active
mission: state-management-kernel
work-item: M1-WI1
verify: [typecheck, build, lint]
---

# 2026-12-23-2100-1 WI1 内核契约冻结（StateKernel 契约类型 + 语义规范 + 差分测试清单）

> Source: `docs/roadmaps/state-management-kernel-roadmap.md` WI1；设计权威 `docs/architecture/state-management-kernel.md`（§2.1–§2.6）。
> Related: WI2（kernel 适配层，将消费本契约）；`docs/analysis/2026-12-23-state-store-usage-inventory-and-redesign-analysis.md`。

## Current Baseline

- 设计文档 `docs/architecture/state-management-kernel.md` 已入仓（normative 草案，round 3 共识 approved），§2.1 已含 `StateKernel`/`LocalCell`/`Computed` 的概念级 TS 与 6 条规范语义；§2.2 ScopeView、§2.3 Locals、§2.4 DerivedCell、§2.5 通知路径、§2.6 Surface。
- `packages/flux-core/src/types/scope.ts` 已有 `ScopeRef`（get/has/readOwn/readVisible/materializeVisible/update/merge/replace）、`ScopeStore`（4 方法）、`ScopeChange`、`ScopeDependencySet`、`ScopeDependencyCollector`、`CreateScopeOptions`——WI1 不改这些既有接口。`flux-core` 公开面 = `src/index.ts` → `export * from './types.js'` → `types/index.ts`。
- 现状无任何 `state-kernel` 类型或实现文件；无 `scope.computed`/`watch`/`subscribeDeps` 契约。
- **启动 gate 批准记录**：2026-12-23 晚（约 21:00，Asia/Shanghai），用户经 harness goal 下达直接指令「执行 state-management-kernel-roadmap.md 直到彻底完成」（本计划所在执行会话的 goal objective 原文）。该指令构成 roadmap「阶段 A 以人类确认『批准启动』为 gate」的批准，并**取代同日早前 dev log 记录的「只写文档，暂不执行」口径**（`docs/logs/2026/12-23.md` "### 追加" 节）。批准口径已回写当日 dev log（Phase 2 Exit Criteria）。
- WI11（阶段 B signal）不在本计划范围，其 gate（T4-4 越线或人工裁决）未获，另行处置。

## Goals

- 落契约类型草案：`packages/flux-runtime/src/state-kernel/kernel-contract.ts`（**flux-runtime 内部契约**——roadmap WI1 明确允许「落为 flux-core 类型草案**或** flux-runtime 内部契约」）——`StateKernel`、`LocalCell`、`Computed`、`Equal`、`KernelKey`、ScopeView 三概念最小契约（`ScopeView` 内部扩展、`ProjectedScope`、`ItemScope`/`CreateItemScopeOptions`）、`ScopeLocals`、`SurfaceOptions`；只定义类型与 TSDoc 语义注释，不改任何实现。
- 产出「行为等价差分测试」清单：语义套件 15 用例（S-01…S-15）+ 差分方法 + ERP 红线断言清单，落设计文档。
- 审查确认 6 条规范语义（§2.1）可被 zustand 与 signal 实现同时满足，逐条结论回写设计文档。

## Non-Goals

- **不新增任何公开导出**（`flux-core/src/index.ts`、`types/index.ts`、`flux-runtime/src/index.ts` 均不动）——契约类型仅在 flux-runtime 内部，供 WI2 起的实现 import 相对模块消费。将来把大写公开类型提升到 `flux-core` 属 ask-first（design §2.1「最终以大写的公开类型落 flux-core」），本计划明确不执行该提升，留待 WI2 计划携带显式人类裁决通道。
- 不写任何 kernel 实现（zustand 版归 WI2；signal 版归 WI11）。
- 不改 `ScopeRef`/`ScopeStore`/`FormStoreApi`/`PageStoreApi`/`SurfaceStoreApi` 既有接口。
- 不迁移任何订阅消费者（WI7/WI12）。
- 不引入 `alien-signals`（阶段 A 不引）；不做 Z1/Z3 索引（WI13）。

## Test Strategy

- Tier: **Not applicable（纯类型面 + 文档，无行为变更）**——本 WI 明确禁止实现落地，无可运行行为可测；类型面正确性由 `tsc`（typecheck/build）编译期保证，语义正确性由设计文档审查（Phase 2 Decision 项）保证。语义套件 15 用例的**实现与执行**归 WI2（先写失败测试），本 WI 只产出清单。

## Task Route

- Type: `app-layer design change`（契约冻结，仅类型面 + 文档）
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.1–§2.6 契约与本文类型签名一致性）
- Skill Selection Basis: `docs/age-guides/plan-authoring-and-execution.md`（本格式）；无其它可复用 skill 适用。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。
- verify key 绑定真实命令：`typecheck` = `pnpm --filter @nop-chaos/flux-runtime typecheck`（`tsc -p tsconfig.json`）；`build` = `pnpm --filter @nop-chaos/flux-runtime build`；`lint` = `pnpm --filter @nop-chaos/flux-runtime lint`（均存在于 `packages/flux-runtime/package.json` scripts）。
- 既有非阻塞红项（如 playground TS5097）沿用既有口径：验证用受影响包 scoped 命令，不声称全量绿。

## Phase 1 — 契约类型草案落 flux-runtime 内部

Targets: `packages/flux-runtime/src/state-kernel/kernel-contract.ts`（新增，唯一代码文件）
Skill: none

- [x] Add: 新增 `kernel-contract.ts`，按设计 §2.1–§2.6 落类型（全部带 TSDoc 语义注释 + 设计文档章节号引用）：`Equal<T>`、`KernelKey`（路径键空间，默认 string）、`StateKernel<K>`（get/has/set/update/batch/subscribeDeps/watch/computed/local）、`LocalCell<T>`（get/set/subscribe）、`Computed<T>`（get/subscribe/dependencies）、`ScopeView` 内部扩展接口（`ScopeRef` 公开方法 + `local`/`computed`/`surface`/`watch`，标注"内部扩展契约，不是新公开 `ScopeRef` API"，§2.2 归属段）、`ProjectedScope` 最小契约（projection/readOnly 映射语义，§2.2 表格行）、`ItemScope`/`CreateItemScopeOptions`（`{collectionPath, itemKey, index, record, isolated?, locals?}`，§2.2 ItemScope 行）、`ScopeLocals`（`$slot` 必选 + `$form/$crud/$page/$picker/$surface` 可选，§2.3）、`SurfaceOptions`（kind: 'dialog'|'drawer'|'sheet'；params/data/isolate，§2.6）。
- [x] Decision: 类型落点 = flux-runtime 内部（`src/state-kernel/` 目录创建，仅此一文件）；备选 flux-core 公开类型被否——理由：公开导出属 ask-first，本计划无人类裁决记录；flux-runtime 内部契约是 roadmap WI1 显式允许的等价选项，且 WI2 实现同住 flux-runtime，零跨包成本。残余风险：未来提升到 flux-core 公开面需一次性 import 路径迁移（WI2/WI11 计划处置）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime typecheck` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime build` exit 0。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime lint` exit 0。
- [x] Proof: `git diff --stat` 显示仅 `packages/flux-runtime/src/state-kernel/kernel-contract.ts` 1 个代码文件新增（无其它 src 变更；docs 变更归 Phase 2）。

Exit Criteria:

- [x] `kernel-contract.ts` 类型完整覆盖设计 §2.1–§2.6 契约面（StateKernel/LocalCell/Computed/Equal/ScopeView/ProjectedScope/ItemScope/ScopeLocals/SurfaceOptions）且零运行时代码；既有接口零改动。
- [x] No owner-doc update required（类型与设计文档一致性由 Phase 2 收口；设计文档 §2.1 已是 normative）。

## Phase 2 — 语义规范确认 + 差分测试清单 + gate 记录回写

Targets: `docs/architecture/state-management-kernel.md`（§5.1 或新增附录：差分测试清单）、`docs/logs/2026/12-23.md`（gate 批准记录）
Skill: none

- [x] Decision: 逐条审查 6 条规范语义（batch 同步性/通知一次、subscribeDeps 的 undefined/[]/'\*' 三态、watch 动态依赖 + equals 剪枝、computed 惰性 + 标脏 + 循环 fail-fast + 默认 Object.is、fn 内禁写、登记序稳定 + 级联下批排队 + 错误隔离）——每条给出 zustand 实现路径与 signal 实现路径的满足性判断；结论与任何修订回写设计文档。
- [x] Add: 设计文档落「行为等价差分测试清单」：语义套件 15 用例（glitch-free ×2、等值剪枝 ×2、动态依赖 ×2、batch ×2、dispose ×2、cycle ×1、untracked ×2、自定义 equals ×2，编号 S-01…S-15）+ 差分方法（同一操作序列在旧实现与 kernel 实现上跑 `resolveNodeProps`，断言输出序列一致且触发次数不增）+ ERP 红线断言清单（裸字段名 95%、`$slot.{record,index}`、`args.data` handoff、`${id}` 继承、`$_picker.selection` 路径）。
- [x] Add: `docs/logs/2026/12-23.md` 追加 gate 批准记录节（谁/何时/原文/取代「暂不执行」口径，见 Current Baseline 第 4 条），并记录 WI1 交付。
- [x] Proof: `node tools/check-doc-references.mjs` 对设计文档无新增 error。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/state-management-kernel/2026-12-23-2100-1-wi1-kernel-contract-freeze-plan.md` 格式 clean。

Exit Criteria:

- [x] 6 条语义的双方实现满足性结论落设计文档；15 用例清单编号完整且与 roadmap §Cross-Cutting 测试口径一致。
- [x] `docs/logs/` 当日条目记录 WI1 启动 gate 批准口径与契约冻结交付。

## Draft Review Record

- dispatch review #review-wi1-20261223-1-8c41e2d9 to smk-review-wi1
- 2026-12-23：iteration 1，共识 rejected #review-wi1-20261223-1-8c41e2d9
  - 拒绝原因（4 Blocker）：① gate 批准仅存在于 chat、无文件记录且被当日 dev log「暂不执行」反向佐证；② 公开导出缺人类裁决、把 reviewer/auditor 审查偷换为裁决通道；③ ProjectedScope/ItemScope 契约类型静默收窄出范围；④ Targets 含"可选"测试文件违反 Anti-Slacking 且与 git-diff Exit Criteria 矛盾。另 3 条非阻塞建议（Test Strategy 节、verify key 绑定、check-doc-references 确切命令）。
- 修订：① gate 批准（谁/何时/原文/取代关系）写入 Current Baseline 并由 Phase 2 回写 dev log；② 契约类型改落 flux-runtime 内部（roadmap WI1 允许的等价落点），公开导出提升显式移入 Non-Goals 留待 WI2 携人类裁决；③ ProjectedScope/ItemScope/`CreateItemScopeOptions` 补入 Phase 1 Targets 与 Add 项；④ 删除可选测试文件（Test Strategy 节声明 Not applicable 理由）；非阻塞三条全部采纳。
- dispatch review #review-wi1-20261223-2-f5a03b77 to smk-review-wi1
- 2026-12-23：iteration 2，共识 pass #review-wi1-20261223-2-f5a03b77

> iteration 2 审查确认 4 个 Blocker 全部解决（gate 批准记录 + 回写通道、flux-runtime 内部落点消除公开导出、ProjectedScope/ItemScope 补入、可选测试文件移除）；verify 三键绑定真实 scripts；冷启动可执行性确认。1 条非阻塞残留（`--check` 缺 plan path）已当场修正。

## Execution

- Executor: smk-exec-wi1

## Verification

- pass typecheck verifyrun-wi1-20261223 exit=0 payload=1ea5cfefed58dbee3a6b43159c6f8fff62fffacbfd72957857858079866ec6ca
- pass build verifyrun-wi1-20261223 exit=0 payload=1ea5cfefed58dbee3a6b43159c6f8fff62fffacbfd72957857858079866ec6ca
- pass lint verifyrun-wi1-20261223 exit=0 payload=1ea5cfefed58dbee3a6b43159c6f8fff62fffacbfd72957857858079866ec6ca
- payload 1ea5cfefed58dbee3a6b43159c6f8fff62fffacbfd72957857858079866ec6ca base=c407a9981a280ec62e2ddafdf42a09a3c6b4de9d paths=["docs/architecture/state-management-kernel.md","docs/logs/2026/12-23.md","docs/plans/state-management-kernel/2026-12-23-2100-1-wi1-kernel-contract-freeze-plan.md","docs/roadmaps/state-management-kernel-roadmap.md","packages/flux-runtime/src/state-kernel/kernel-contract.ts"]

## Closure

- dispatch audit #audit-wi1-20261223-1-3e9c7a41 to smk-audit-wi1
- accepted #audit-wi1-20261223-1-3e9c7a41: 独立闭包审计通过（fresh context：计划 + diff + 自跑验证），契约类型逐条对齐设计 §2.1–§2.6、零运行时代码、零公开面变更；typecheck/build/lint 独立复跑 exit 0；§6.5 差分清单 15 用例 + ERP 红线完整；gate 批准记录诚实（who/when/原文/取代关系）；receipt 语法合规。3 条非阻塞观察（pnpm-lock 噪音归处置、$crud/$pager 摘要类型命名 lag 归 WI5、StateKernel TSDoc 措辞）payload=1ea5cfefed58dbee3a6b43159c6f8fff62fffacbfd72957857858079866ec6ca ownership=whole-files

## Deferred But Adjudicated

### flux-core 公开类型提升（大写公开契约类型 + barrel export）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 公开导出属 ask-first（roadmap Cross-Cutting + design §2.2 归属段），本计划无人类裁决；flux-runtime 内部契约已满足 WI2 消费需求（同包相对 import）。
- Successor Required: yes（WI2 计划携带显式人类裁决通道时处置；或维持内部契约直至阶段 B）
