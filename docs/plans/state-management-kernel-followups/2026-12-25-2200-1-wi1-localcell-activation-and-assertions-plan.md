---
status: active
mission: state-management-kernel-followups
work-item: M1-WI1
verify: [typecheck, build, lint, test]
---

# 2026-12-25-2200-1 WI1 LocalCell 生产激活 + 内核语义显式断言补齐

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M1-WI1（deps: 无；启动 gate 无）。
> Owner 权威：`docs/architecture/state-management-kernel.md` §2.3（Locals 模型 / LocalCell 规则 2）、§2.1（六条规范语义：subscribeDeps 三态、listener 错误隔离、computed 惰性）、§2.5（写入与通知路径）。
> Related: `docs/plans/state-management-kernel/2026-12-24-0200-1-wi5-locals-model-plan.md`（通道基础设施已交付，生产激活 Deferred 归本计划）；`docs/plans/state-management-kernel/2026-12-23-2200-1-wi2-kernel-adapter-zustand-plan.md`（闭包审计三条显式断言缺口归本计划）；WI7（订阅面 watch 化已落地 = 激活 reopen 条件成立）。

## Current Baseline

**来源 Deferred 条目与 reopen 触发（逐条引用，路径 + 原文）：**

1. **WI5 LocalCell 生产激活 Deferred**（`docs/plans/state-management-kernel/2026-12-24-0200-1-wi5-locals-model-plan.md` §Deferred But Adjudicated「`$_crud.*`/`$_picker.*` 底层存储 LocalCell 生产激活（Phase 4 偏差收编）」）：
   - Classification 原文："`deferred implementation`（通道基础设施已交付，生产激活暂缓）"。
   - 回退原因原文："生产激活在共享 worktree 上与并行落地的 WI7 订阅迁移（hooks watch 化 + fallback 通道）组合时破坏 picker 发布/确认流（`picker-schema-override`「commits its published selection」/`picker-crud-row-isolation` 红，根因=选择器经 watch 依赖收集不再感知 same-snapshot cell 变更通知），按 parity 红线优先回退"。
   - Successor / reopen 触发原文："reopen 触发：WI7 订阅订阅面稳定后重放两处 `__registerLocalsCell__` 调用并复跑 picker/crud 套件"。**触发已成立**：WI7 已交付（commit 59beb4db3 + 2026-12-25 CF-1 rework 修复，`docs/logs/2026/12-25.md` CF-1 rework 条目；flux-runtime 1758 passed 复验），本计划即该 reopen 的兑现切片。Phase 4 同条目注记（同文件 :135）已具名两处调用点为 "`crud-renderer-ownership.ts`/`crud-renderer-state.ts` 的 ownerStatePath 存储" 与 "`picker-state.ts` 两路径"。
2. **WI2 闭包审计三条显式断言缺口**（`docs/plans/state-management-kernel/2026-12-23-2200-1-wi2-kernel-adapter-zustand-plan.md` §Deferred But Adjudicated，三条全部 `Successor Required: yes`）：
   - (a) 「subscribeDeps `[]`/`['*']` 直接单测用例」——"`Successor Required: yes（WI8 验收或下一个触碰 kernel 的 WI 补直接用例）`"；
   - (b) 「listener 错误隔离 / fn 内写入拦截的显式断言」——"行为已实现（runGuarded 逐 listener try/catch + evaluation 期写入拦截上报），仅缺显式测试断言"；"`Successor Required: yes（WI7/WI8 验收补显式用例）`"；
   - (c) 「computed 惰性显式断言（首 get 前不求值）」——"惰性/标脏已由 S-02/S-10 间接覆盖；显式"未 get 不求值"断言待补"；"`Successor Required: yes（WI8 验收补）`"。
   - 三条的 successor 触发均落在"下一个触碰 kernel 的 WI"——本 WI1 即下一个触碰 kernel 的 WI，义务由本计划履行。
3. **flux-core 公开类型提升裁定（无残留，记录在案）**：WI1 follow-up 计划须记录「flux-core 公开类型提升」为已裁定无残留——阶段 B（WI11 signal 切换）关闭未需要提升任何 flux-core 公开类型（kernel-contract.ts 保持 flux-runtime 内部契约、零公开导出，见 `docs/logs/2026/12-25.md`「新增 followups roadmap」条目及 WI1 注记），维持内部契约，不作为本 WI 残留、不立项。

**Live 代码基线（2026-12-25 实读）：**

- 通道基础设施已交付并锁定：`packages/flux-runtime/src/state-kernel/locals.ts` —— `registerLocalsCell`（:422，幂等：`channel.hasCellRoot` 重注册保 live cell）、`__registerLocalsCell__` 宿主扩展（:326-328）、写路由 `routeWrite`（:252-266，写入 cell 后发 ``[`${key}.${rest}`, key]`` **双 path store change** = path 命中订阅桥）、overlay/materialize 空 cell 不遮蔽祖先（:222-224/:244-246）、cell 内 miss 读透祖先（`resolve` `cellRoot` 标记，:163-169）。`locals.test.ts` ④/④b 已锁定（含 `$_picker.selection` byte-path 红线用例，`docs/logs/2026/12-25.md`）。
- 生产调用点一（picker）：`packages/flux-renderers-form-advanced/src/picker-renderer.tsx` :33-37 已声明 `LocalsHost.__registerLocalsCell__` 类型（**生产调用未发生**）；三条写入 `scope.update(PICKER_SELECTION_STATE_PATH, ...)`（:344、:379、:656）目前落业务 snapshot；`picker-state.ts` 常量 `$_picker.selection` / `$_picker.rows`（:15-16）。
- 生产调用点二（crud）：`packages/flux-renderers-data/src/crud-renderer-ownership.ts` :58 `ownerStatePath = \`$_crud.${String(id ?? cid ?? 'crud')}\``；`packages/flux-renderers-data/src/crud-renderer.tsx`:122-137`useEffect`整根`scope.update(ownerStatePath, { query, pagination, sort, filters, selection })`落业务 snapshot；读取侧`crud-renderer-state.ts`:536-563 五个`useScopeSelector`（`paths` hint 预订阅）。
- 语义套件现状：`kernel-semantics.test.ts` 17 用例（S-01…S-15 映射见 `docs/logs/2026/12-25.md`）；subscribeDeps `[]`/`['*']` 仅有 S-13 flush 期 wildcard 间覆盖，无直接单测；listener 错误隔离 / fn 内写入拦截、computed 首 get 前不求值均无显式断言。

## Goals

- 两处生产调用点（picker `$_picker`、crud `$_crud.<id>`）接入 kernel LocalCell：注册可写 cell，读写经通道路由，业务 snapshot / merge/replace diff 不再含 `$_*` 子树。
- 对外路径名逐字节不变：`$_picker.selection` / `$_crud.<id>.query|pagination|sort|filters|selection` schema 契约保持；path 命中订阅桥（`routeWrite` 双 path store change）保持。
- WI2 三条显式断言缺口补齐：subscribeDeps `[]`/`['*']` 直接单测、listener 错误隔离 / fn 内写入拦截显式断言、computed 首 get 前不求值显式断言。
- parity 门：既有 characterization/锁定套件**零修改绿**；新断言仅限上述具名缺口 + 新增 LocalCell 激活回归钉。

## Non-Goals

- 不改 `StateKernel` 冻结公开契约（`subscribeDeps` 签名、`LocalCell`/`Computed` 面、`kernel-contract.ts`）。
- 不新增任何公开导出（`flux-core/src/index.ts`、`flux-runtime/src/index.ts` 不动）；`__registerLocalsCell__` 保持内部扩展形态。
- 不做 WI2（e2e 残余归档）、WI3（InlineForm 归一）、WI5（fork 退役）、WI6（图式传播轨）范围的工作。
- 不引入兼容层/开关/dual-write；picker/crud 行为语义（发布/确认流、URL sync、load reaction）不变。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/architecture/state-management-kernel.md`（§2.3 实现注记如需同步激活状态）、`docs/architecture/state-management-kernel.md` §2.1（断言面）
- Skill Selection Basis: `Skill: git`（worktree 纪律）；其余无适用 skill——`Skill: none` per phase 2/3。

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（本地 vitest + pnpm workspace；无端口/密钥/外部服务）。
- 验证命令绑定（frontmatter `verify` 键 → 真实命令）：
  - `typecheck` → `pnpm typecheck`
  - `build` → `pnpm build`
  - `lint` → `pnpm lint`
  - `test` → `pnpm test`

## Test Strategy

Tier: **Must automate**（公开状态通道契约 + 内核语义回归路径）。Proof items 先于 Fix/Add items 落失败/绿证据：Phase 1 先落三条显式断言（绿，行为已实现）；Phase 2/3 激活前先记录 parity 基线，激活后复跑同套件零修改绿。

## Phase 1 — 内核语义显式断言补齐（WI2 三缺口）

Targets: `packages/flux-runtime/src/state-kernel/__tests__/kernel-semantics.test.ts`（或新增同目录 `kernel-contract-assertions.test.ts`）
Skill: none

- [x] Add: subscribeDeps 三态直接单测——`subscribeDeps([], listener)` 对任意写入不通知（空集不匹配）、`subscribeDeps(['*'], listener)` 对任意写入通知（wildcard）、`subscribeDeps(['a.b'], listener)` 仅命中该路径；补 S-13 之外的双后端（缺省 signal + `backend:'stage-a'` seam）对称断言。
- [x] Add: listener 错误隔离显式断言——登记序 [L1(抛错), L2] 下写入后 L2 仍被通知、错误经 `reportRuntimeHostIssue`/console.error 通道上报且 kernel 状态一致（后续 get/写正常）。
- [x] Add: watch/computed fn 内写入拦截显式断言——fn 内调用 `kernel.set/update` 被拦截并上报（不产生无限递归、不破坏该次求值）。
- [x] Add: computed 惰性显式断言——`computed(fn)` 创建后不 `get()`/不 `subscribe()` 时 fn 求值计数为 0；首次 `get()` 恰好求值 1 次；上游写入后未读取前不重算（标脏），读取时恰重算 1 次。
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- kernel-semantics`（全绿且用例数 ≥ 21）
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- kernel-cross-backend-differential`（零修改绿，双后端等价不被新断言破坏）

Exit Criteria:

- [x] 三条 WI2 缺口各有一条具名显式断言（grep 可见：`subscribeDeps([]`、`subscribeDeps(['*']`、错误隔离、写入拦截、惰性/首 get 前计数 0）
- [x] 既有 S-01…S-15 用例零修改绿（diff 仅新增用例）
- [x] No owner-doc update required（断言补齐不改语义；§2.1 六语义文本已是权威表述）

## Phase 2 — picker `$_picker` LocalCell 生产激活

Targets: `packages/flux-renderers-form-advanced/src/picker-renderer.tsx`、`packages/flux-renderers-form-advanced/src/picker-state.ts`
Skill: none

- [x] Proof: 激活前基线——`pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- picker` 记录用例数与全绿（`picker-schema-override`、`picker-crud-row-isolation`、`icon-picker-selection` 在内）。
- [x] Fix: picker popup surface scope 上调用 `__registerLocalsCell__('$_picker', { selection: [], rows: [] })`（激活 WI5 回退的两处调用之一；幂等注册保证渲染期重入不换 live cell）；三条 `scope.update(PICKER_SELECTION_STATE_PATH, ...)`（picker-renderer.tsx :344/:379/:656）写路由进 cell，写入代码行本身不改路径常量。
- [x] Decision: 激活形态 = 仅注册 cell（写路径经 `routeWrite` 自然改道），不改 picker 读侧 selector/hook 代码——备选（读侧改走 cell handle get/set）被否：改动面大且违反"读写行为逐字节等价" parity 线；残余风险 = watch 依赖收集对 same-snapshot cell 变更的感知（WI5 回退根因），由 WI7 CF-1 修复后的依赖面 + 本 phase 复跑套件闭环验证。
- [x] Add: 回归钉——popup surface scope 上 `get('$_picker.selection')` 经 cell、`readOwn()` 不含 `$_picker`、确认发布后业务 snapshot 无 `$_picker` 残留、path 订阅（`subscribeDeps(['$_picker.selection'], …)`）在发布时触发（订阅桥证据）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-form-advanced test -- picker`（与基线同数全绿，零既有用例修改）

Exit Criteria:

- [x] `$_picker.selection`/`$_picker.rows` 对外读写行为与激活前逐字节等价（既有套件零修改绿）
- [x] cell 落地：业务 snapshot 与 merge/replace diff 不含 `$_picker` 子树（新断言锁定）
- [x] No owner-doc update required（§2.3 规则 2 语义不变，激活属实现就位）

## Phase 3 — crud `$_crud.<id>` LocalCell 生产激活 + 全量验证收口

Targets: `packages/flux-renderers-data/src/crud-renderer.tsx`、`packages/flux-renderers-data/src/crud-renderer-ownership.ts`、`docs/architecture/state-management-kernel.md`、`docs/logs/`
Skill: git

- [x] Proof: 激活前基线——`pnpm --filter @nop-chaos/flux-renderers-data test -- crud` 记录用例数与全绿（`crud-query-and-pagination`、`crud-b33-nested-isolation`、`scope-subscription-gating` 在内）。
- [x] Fix: crud renderer mount 时在 owner scope 上调用 `__registerLocalsCell__(ownerPaths.ownerStatePath, { query: defaultQuery, pagination: <初始分页>, sort: <初始 sort>, filters: <初始 filters>, selection: [] })`（初始值与现 `useEffect` 整根写入形状一致，`crud-renderer.tsx` :122-137 的写入经 `routeWrite` 进 cell）；实例隔离由既有 `$_crud.<id>` 根名承载（cell root 按实例 scope 注册，多实例互不串写）。
- [x] Add: 回归钉——`crud-renderer-ownership` 侧 `ownerStatePath` 形状断言保持（`` `$_crud.<id>` `` 逐字节）、`readOwn()` 不含 `$_crud`、query/pagination 写入触发 `subscribeDeps(['$_crud.<id>.query'], …)` 订阅（订阅桥证据）、嵌套 crud（b33 隔离族）实例 cell 不互串。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-data test -- crud`（与基线同数全绿，零既有用例修改）
- [x] Proof: `pnpm --filter @nop-chaos/flux-runtime test -- locals`（通道套件含 ④b byte-path 红线零修改绿）
- [x] Proof: `pnpm typecheck` && `pnpm build` && `pnpm lint` 全 exit 0
- [x] Proof: `pnpm test` 全绿；`pnpm check` 零新增命中（余红逐条对照已登记 pre-existing red list 归因）
- [x] Fix: owner 文档同步——`docs/architecture/state-management-kernel.md` §2.3 实现注记补一行「生产激活已落地（followups WI1）：picker/crud 两处生产调用点经 `__registerLocalsCell__` 注册，WI5 Deferred 关闭」；`docs/logs/` 记录激活 + 断言补齐 + 套件证据。

Exit Criteria:

- [x] 两处生产调用点激活完成，`__registerLocalsCell__` 生产调用非零（grep 证据：picker-renderer.tsx / crud-renderer.tsx 各一处调用表达式）
- [x] `$_picker.selection` / `$_crud.<id>.*` 路径名逐字节不变、path 命中订阅桥保持（Phase 2/3 回归钉全绿）
- [x] 既有 characterization/锁定套件零修改绿（runtime locals / kernel-semantics / form-advanced picker / data crud / cross-backend differential）
- [x] owner 文档 + `docs/logs/` 更新完成

## Execution

- Executor: wi1-executor
- 2026-12-26：三 phase 全部落地，runId-wi1-exec-20261226a。执行披露（非计划偏离的必要实现口径）：
  - crud cell root 形状：通道按首段（head segment）键控，点分 root（`$_crud.<id>`）无法被 `routeWrite` 命中（WI5 交付的锁定套件 `locals.test.ts` ④/④b 亦以 `'$_crud'` 裸 head 注册）→ 激活注册为 `__registerLocalsCell__('$_crud', { [id]: initialState })`（实例 id 为子树键，`$_crud.<id>.*` 对外路径逐字节不变）；`registerLocalsCell` 增补「仅合并缺失键」的重入语义（同 scope 兄弟实例合并、live cell 已有键永不重置）。
  - 激活实勘暴露并修复两处内核基础设施缺口（均非公开契约面）：①`store-backed-scope-adapter`（form/page adapter store）订阅门控吞掉 `__notifyLocalsWrite__` 的同快照 store change → 同快照 `setSnapshot`（显式 ScopeChange）直发当前订阅者；②`createProjectedScope` 包装不挂通道/不做通道感知聚合 → 包装共享 base 通道（`CHANNEL_KEY` + `__notifyLocalsWrite__` 委托 base），`get`/`has` 首段查自身通道，`readVisible()`/`materializeVisible()`/`store.getSnapshot()` 仅注入**可写 LocalCell root** 键（readonly locals 不注入，避免 base 发布键如 `$form` 泄漏进投影数据视图）；另加非枚举 `__projectedBase__` 诊断指针。
  - `scripts/check-oversized-code-files.mjs`：picker-renderer.tsx（698→703）/ crud-renderer.tsx（695→708）因激活注册行越过 700 红线，按门禁口径登记两条具名豁免（reason 引用本计划；拆分归后续结构变更）。
  - Phase 2 回归钉「确认发布后业务 snapshot 无残留」以发布时点断言 + 既有锁定套件 `picker-schema-override`（确认流 commit parity，零修改绿）共同覆盖；确认 commit 流本身的 parity 由该锁定套件承载。

## Draft Review Record

- dispatch review #review-20261225-wi1-localcell-activation-and-assertions-plan-1-3f9c1a27 to wi1-reviewer
- 2026-12-25：iteration 1，共识 accepted #review-20261225-wi1-localcell-activation-and-assertions-plan-1-3f9c1a27

> 独立实勘结论：① Current Baseline 引用的 WI5 Deferred 条目「`$_crud.*`/`$_picker.*` 底层存储 LocalCell 生产激活（Phase 4 偏差收编）」及其 Classification/回退原因/reopen 触发原文在 `2026-12-24-0200-1-wi5-locals-model-plan.md` :239-244 逐字核实；WI2 三条 Deferred 原文及 `Successor Required: yes` 在 `2026-12-23-2200-1-wi2-kernel-adapter-zustand-plan.md` :145-161 逐字核实。② Live 锚点全部实读核实：`locals.ts` `routeWrite` :252-266 双 path store change、`__registerLocalsCell__` :326-328、`registerLocalsCell` :422 幂等（`hasCellRoot`）、resolve `cellRoot` :163-169、overlay/materialize 空 cell 跳过 :222-224/:244-246；`picker-renderer.tsx` :33-37 LocalsHost 类型、:344/:379/:656 三条 `scope.update(PICKER_SELECTION_STATE_PATH,…)`；`picker-state.ts` :15-16 常量；`crud-renderer-ownership.ts` :58 ownerStatePath；`crud-renderer.tsx` :122-137 useEffect 整根写入；`crud-renderer-state.ts` :536-563 五个 `useScopeSelector`。③ verify 键与具名套件均实存（kernel-semantics / kernel-cross-backend-differential / locals.test ④ ④b / picker-schema-override / picker-crud-row-isolation / icon-picker-selection / crud-query-and-pagination / crud-b33-nested-isolation / scope-subscription-gating；WI7 commit 59beb4db3 与 12-25 CF-1 rework + flux-runtime 1758 passed 日志条目核实）。④ flux-core 公开类型提升无残留注记在案（Baseline 条目 3）——roadmap WI1 注记义务已履行；parity 门措辞（零修改绿 + 新断言仅限具名缺口与回归钉）与 Cross-Cutting 测试口径一致；anti-slacking 无违禁词、3 phases、typed checkboxes、append-only 区无 receipt 污染。⑤ Cold-start 裁定：成立——owner docs、逐 phase Targets、精确验证命令、逐字引用的 baseline 与已裁决 Decision（激活形态、否决备选、残余风险）自足，冷会话可闭卷执行。非阻塞 nit 两条：kernel-semantics 现有用例数实测 18（计划写 17，Phase 1 的 ≥21 判据两种计数下均可达）；Phase 3 的 `test -- crud` 文件名过滤不会命中 `scope-subscription-gating.test.tsx`（文件名不含 "crud"），执行时该套件需用显式文件名或整包 run 纳入基线。

## Verification

- runId-wi1-exec-20261226a：首轮（旧基线）全量记录，被 20261226b 取代；当时 4 次全量并行 test 失败点各不相同（data worker-spawn 超时 / flux-code-editor / nop-debugger AbortError，均 vitest 基建级、无断言失败）+ playground TS5097（后由基线 1afc6d2a3 根治）。
- runId-wi1-exec-20261226b：基线 1afc6d2a3 后复测，`pass typecheck/build/lint`；`fail test`（唯一红点 flux-test-server worktree 端口锚点用例，linked-worktree 环境性）与 `fail check`（唯一红点 flux-cli-perf-harness 冻结清单 live-tree 校验，新基线 pre-existing）——两条红均由 6b26ba638 与协调者侧根治，历史保留于此。
- pass typecheck runId-wi1-exec-20261226c exit=0 payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069
  - 全 workspace（含 playground）。
- pass build runId-wi1-exec-20261226c exit=0 payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069
  - 全 workspace（含 playground）。
- pass lint runId-wi1-exec-20261226c exit=0 payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069
- pass check runId-wi1-exec-20261226c exit=0 payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069
  - 首次全绿：perf-manifest verify 通过（协调者侧根治）；`check:oversized-code-files` 13 errors 全部 exempt（含本次新增 2 条具名豁免：picker-renderer.tsx / crud-renderer.tsx，见 Execution 披露）；零新增未登记命中。
- fail test runId-wi1-exec-20261226c exit=1
  - 唯一红点：playground `crud-selection-parity.test.tsx`「list mode: counter tracks actual toggled-on items」（1 failed | 799 passed，其余全部包全绿，含 flux-test-server 485/485）。已验证在 stash 清树（基线 1afc6d2a3 + 6b26ba638，无本计划改动）standalone 单红完全一致——属当时基线既有红，与本计划 diff 无关（round-a stash 清树全量运行亦单红同一用例）。
  - 涉改包全绿：flux-runtime 1799 passed | 1 skipped exit=0、form-advanced 1146 passed | 1 skipped exit=0、renderers-data 1220 passed exit=0（基线 1785/1144/1217，增量恰为本计划新增用例，既有用例零修改）。
- pass test runId-wi1-exec-20261226d exit=0 payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069
  - 全 workspace `pnpm test` exit 0：首个真全绿全量通过（协调者 commit f5894cebb —— ItemScope per-instance cache 修复，docs/bugs/100 —— 根治上述 playground crud-selection-parity 基线红，裁定为 fixed 非台账登记）；26c/c-d 两条 test fail receipt 保留作历史。

- payload ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069 base=f5894cebbfa2e173255fe9265573cd47471ddd46 paths=["docs/architecture/state-management-kernel.md","docs/logs/2026/12-25.md","docs/plans/state-management-kernel-followups/2026-12-25-2200-1-wi1-localcell-activation-and-assertions-plan.md","packages/flux-renderers-data/src/__tests__/crud-locals-cell.test.tsx","packages/flux-renderers-data/src/crud-renderer.tsx","packages/flux-renderers-data/src/item-scope.ts","packages/flux-renderers-form-advanced/src/__tests__/picker-locals-cell.test.tsx","packages/flux-renderers-form-advanced/src/picker-renderer.tsx","packages/flux-runtime/src/state-kernel/__tests__/kernel-contract-assertions.test.ts","packages/flux-runtime/src/state-kernel/locals.ts","packages/flux-runtime/src/state-kernel/projected-scope.ts","packages/flux-runtime/src/store-backed-scope-adapter.ts","scripts/check-oversized-code-files.mjs"]

## Closure

- dispatch audit #audit-20261226-wi1-localcell-activation-and-assertions-plan-1-ce35eeda to wi1-auditor
- accepted #audit-20261226-wi1-localcell-activation-and-assertions-plan-1-ce35eeda payload=ce35eeda8f19885b1541e837d30f8fbc396d2a8d3974de73e6877849b8fa5069 ownership=whole-files

## Deferred But Adjudicated
