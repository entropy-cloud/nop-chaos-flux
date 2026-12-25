---
status: active
mission: control-contracts
work-item: M1-WI4
verify: [anchors, guide-audit, docs-garbled]
---

# 2026-12-21 WI4 权限剪枝契约对账计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M1-WI4
> Related: `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md` §4.5（仅作为依据，不改写）

## Current Baseline

- **权限剪枝钩子已存在且已文档化**：
  - `packages/flux-runtime/src/plugins/xui-roles-plugin.ts:96-115` 实现 `RendererPlugin`，`name: 'flux:xui-roles'`，在全局 `beforeCompile(schema)` 中调用 `filterByRoles`；无 `hasRole` 时 `:109-111` 原样返回 schema（allow-all/no-op）；配置 `hasRole` 时对每个携带非空 `xui:roles` 的节点以 `roles.some((role) => hasRole(role))` 判定（`isRolesDenied` 使用 `!roles.some(hasRole)`），deny 节点整棵剪除，survive 节点移除 `xui:roles` key；支持字符串/数组 roles（`normalizeRoles`），空/非法 roles 视为无限制，`hasRole` 抛错不被吞（无 try/catch）。
  - 公开导出：`packages/flux-runtime/src/index.ts:5` 与 `runtime-plugins.ts:3` 导出 `createXuiRolesPlugin` / `filterByRoles`；测试 `packages/flux-runtime/src/plugins/xui-roles-plugin.test.ts`、`src/__tests__/xui-roles-plugin-public-contract.test.ts` 覆盖 some/prune/strip/root-prune/no-hasRole no-op/name。
  - 既有文档：`docs/architecture/node-level-compile-time-transforms.md:17,84-93` 记载 global `RendererPlugin.beforeCompile` 位于 pipeline 最前；`docs/architecture/renderer-env.md:189-195` 的 §3.7 `hasRole` 记录 `hasRole?(role: string): boolean`（缺省 allow-all）；`flux-guide/11-host-integration.md:202-218` 说明 `xui:roles` + `createXuiRolesPlugin` 非默认开启、需显式挂 `plugins`、未提供 `hasRole` 为 allow-all 无操作。
- **文档矛盾（需修正）**：
  - `docs/architecture/flux-page-dict-loading-and-precompile.md:10` 把 role filtering 列为 application 实现；`:24-25` 把 Role filtering (`xui:roles`) 列为 application owns；`:102` 明确写 “No `transformPageJson` / `bindActions`. Role filtering and URL rewriting are application concerns, applied before returning from `loadPage`。” 与已存在且随 flux 发布的 `xui:roles` compile-time plugin 冲突。
  - 实际：`loadPage` 宿主只负责按路径取 schema（可自行做宿主前置变换）；`xui:roles` 过滤由 flux 侧可选 `beforeCompile` 插件完成（需宿主显式挂载并提供 `hasRole`）；`pageTransformers` 是宿主 nop-chaos-next 的前置 JSON 变换参考，不是 flux 概念/hook；`transformPageJson`/`bindActions` 不是 flux API。
- **fail-open 与 R3 关系未裁定**：
  - 源文精确归属：`docs/architecture/security-design-requirements.md` **R1（:52-55）** 仅规定“不新增代表运行时权限策略的字段；既有权限字段视为架构债”；“平台层负责权限裁剪 / runtime 不评估权限 / 输入 schema 预期已预剪枝”来自 **Security Boundary Principles §1–2（:18-27）**；“禁止以 UI 隐藏充当安全（render-and-hide）”来自 **Prohibited Patterns（:111）**。R3（:61-64）原文 “Where checks are unavoidable in runtime constraints, errors must not silently grant capability. Emit monitor diagnostics on validation/evaluation failure paths.”；其限定语 “unavoidable in runtime constraints” 在文义上已不包含可选 compile-time UI 剪枝，但文档未明确 `xui:roles` 与 R3 的归属，导致“缺省 hasRole → allow-all（fail-open）”易被误读为违反 R3。
- **角色语义差异未记录**：
  - flux `xui:roles`：节点角色列表按 `some` 任一命中即允许（`xui-roles-plugin.ts:29-32`），空列表/非法值不限制，无内建管理员旁路/层级（由宿主 `hasRole` 决定）。
  - 宿主参照 nop-chaos-next `evaluatePermission`（见 `docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md:221`）：同样以 `some` 任一命中为准（**不要误写为 some vs 交集/AND 差异**）；其模型包含平台管理员旁路、空 `requiredRoles` 即允许，注入点是宿主 `pageTransformers`（渲染前 JSON 变换）。实际差异在管理员旁路/宿主前置注入点（以及 next 侧空 requiredRoles 显式语义），而非 some/AND；需要等价行为时由宿主 `hasRole` 回调实现。这些是宿主侧模型，不是 flux API；需要在 owner 文档记录差异与映射责任。
- **约束**：本 WI 属 Auth/security boundaries，roadmap 明确只写契约/裁定文档、不动 enforcement；不改任何包代码/公共导出/类型，不新增钩子。`docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md` 是依据非 owner 且工作区已有其他未提交改动，本 WI 不修改它；所有结论写入 owner 文档。

## Goals

- 在 `docs/architecture/security-design-requirements.md` 裁定 `xui:roles` 缺省 fail-open/allow-all 与 R3 fail-closed 的关系，明确 compile-time UI 剪枝不是安全 enforcement、R3 仍管辖运行时安全门，并规定配置 `hasRole` 后的 false/prune 与异常传播边界。
- 修正 `docs/architecture/flux-page-dict-loading-and-precompile.md` 关于 role filtering 属 application 回退前处理的矛盾，区分 `loadPage` 取数、flux 可选 `xui:roles` 插件、宿主 `pageTransformers`（宿主参考非 flux 概念）。
- 在 `docs/architecture/node-level-compile-time-transforms.md`、`docs/architecture/renderer-env.md` 与 `flux-guide/11-host-integration.md` 记录该插件作为 global `beforeCompile` 的既有实例、`hasRole` 可选性与 fail-open 裁定、`some` 角色语义及与 nop-chaos-next `evaluatePermission`/`pageTransformers` 的差异/映射责任。
- 记录聚合日志并跑通文档校验；不改任何代码或行为。

## Non-Goals

- 不修改 `packages/flux-runtime/src/plugins/xui-roles-plugin.ts`、`packages/flux-runtime/src/index.ts`、`packages/flux-core` 或任何渲染器/测试代码。
- 不新增权限钩子、新插件字段、运行时权限字段（R1）或 `hasRole` 类型变更。
- 不修改 `docs/analysis/.../flux-comparison-plan.md`（已有未提交改动，且为分析依据非 owner）。
- 不实现 nop-chaos-next `evaluatePermission` 兼容层或 `pageTransformers` 移植；仅记录语义差异与宿主映射责任。
- 不改变 `xui:roles` 剪枝词法/行为（如 `some` 判定、字符串/数组归一、异常传播）。

## Test Strategy

- Tier: Not applicable — docs-only contract adjudication; no runtime behavior change.

## Human Approval Gate (ask-first)

- `Auth/security boundaries` 属 ask-first。已记录的授权来源：根用户直接目标指令 “执行 control-contracts-roadmap.md 直到彻底完成”（2026-12-21 会话 goal objective，round 1），该指令明确要求执行整份 roadmap 直至完成；WI4 在 roadmap 中被限定为 docs-only 契约/裁定文档、不改 enforcement 面。本计划的批准范围严格限于上述五份文档的契约对账与 fail-open/R3 裁定，不授权任何运行时权限实现、公共导出或渲染器行为变更；若签名范围变化须重新请求人工批准。

## Task Route

- Type: `verification or audit work`（权限契约文档对账，docs-only；只写裁定的契约文档，不动 enforcement）
- Owner Docs: `docs/architecture/security-design-requirements.md`、`docs/architecture/flux-page-dict-loading-and-precompile.md`、`docs/architecture/node-level-compile-time-transforms.md`、`docs/architecture/renderer-env.md`、`flux-guide/11-host-integration.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；不需要新依赖。
- 文档校验命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide-audit`: `pnpm --dir flux-guide run audit`
  - `docs-garbled`: `node scripts/check-docs-garbled.mjs`
- 本 WI 不改代码，不要求 typecheck/build/test/lint；不得声称代码全绿。

## Phase 1 — security R3 裁定 + compile-time transform / renderer-env 契约

Targets: `docs/architecture/security-design-requirements.md`、`docs/architecture/node-level-compile-time-transforms.md`、`docs/architecture/renderer-env.md`
Skill: none

- [x] Decision: 裁定 `xui:roles` 默认 fail-open **不在 R3 适用范围内**且不违反 R3 —— `createXuiRolesPlugin` 的 `hasRole` 缺失 allow-all 是**可选 compile-time UI 剪枝未启用**的 no-op，不是安全 capability 授予（选择：显式 opt-in + missing provider no-op，而非 hidden/throw；替代方案：缺省 fail-closed 全剪会破坏未配置角色的集成并可致空白页面；残余风险：消费方误把 UI 隐藏当授权 → 文档强制声明 + 服务端强制授权兜底）。授权/数据执行权威在平台与服务端（Security Boundary Principles §1–2），`xui:roles` 只是有意的前置剪枝 UX 镜像，不能充当 render-and-hide 安全边界（Prohibited Patterns :111）；R3 按其限定语只适用于不可避免的 runtime security gates（URL scheme allowlist、HTML sanitize、regex safety、dangerous-key guard 等），可选 UI 剪枝不在其内。
- [x] Decision: 记录已配置 `hasRole` 后的边界 —— `roles.some(hasRole)` 任一通过即保留节点；false 则整棵剪除（fail-closed 于该剪枝决策）；`hasRole` 抛出异常不被吞/不静默放行（异常沿编译失败传播，由宿主保证可观察性）；宿主显式挂载插件并提供 `hasRole` 才启用剪枝。禁止把 `xui:roles` 隐藏当作服务端授权替代；敏感数据不得因 UI 隐藏而下发。
- [x] Decision: 记录角色语义差异（选择记录差异而非在 flux 内建模；替代方案：引入 flux 权限策略字段 → 违反 R1 且与宿主模型冲突；残余风险：宿主假设管理员旁路自动生效 → 文档要求宿主在 `hasRole` 内显式实现）—— flux `roles.some` 是节点角色列表的“任一命中即允许”（空/非法 roles 不限制）；无内建管理员旁路/层级。nop-chaos-next `evaluatePermission` 同为 `some` 任一命中、空 `requiredRoles` 允许，但含平台管理员旁路，注入点是宿主 `pageTransformers`（渲染前变换）；二者不是 some/AND 语义差异。需要等价行为时由宿主在 `hasRole` 回调内实现（如管理员恒返回 true），flux 不新增权限字段/类型（R1）。`pageTransformers` 是宿主渲染前变换参考，非 flux 概念；flux 对应入口是既有的全局 `RendererPlugin.beforeCompile` 插件链。
- [x] Add: 在 `docs/architecture/security-design-requirements.md` 的 R3 之后新增 "R3 × `xui:roles` fail-open adjudication" 短节（或 R3 子节）：写入上述三条裁定、引用 `xui-roles-plugin.ts` 与 R1，并重申 runtime permission semantics/R1 禁止项不变；同步 "Design Review Checklist" 不要求为可选 UI 剪枝新增 runtime 权限判断。
- [x] Add: 在 `docs/architecture/node-level-compile-time-transforms.md` 的 "Current Status"/"Relationship To Existing Contracts" 附近补 `xui:roles` 作为 global `RendererPlugin.beforeCompile` 既有实例的说明：插件名 `flux:xui-roles`、公开导出、非默认需显式挂载、fail-open 裁定与 `security-design-requirements.md` 指针、`pageTransformers` 是宿主前置变换参考而非 flux hook；不新增 transform 钩子。
- [x] Fix: 在 `docs/architecture/renderer-env.md:189-195` §3.7 `hasRole` 补契约：仅用于 `xui:roles` 编译期 UI 剪枝（配合 opt-in `createXuiRolesPlugin`），不是权限 enforcement；缺省/未提供时插件 allow-all/no-op（fail-open，R3 裁定见 security-design-requirements）；角色列表按 `some` 判定；宿主负责管理员旁路等语义；不新增权限字段。
- [x] Proof: 重读 `xui-roles-plugin.ts:96-115`、`xui-roles-plugin.test.ts` 与 `security-design-requirements.md` R1/R3 原文（含 Principles §1–2、Prohibited Patterns）；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`；运行 `git status --porcelain -- docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md packages/flux-runtime/src/plugins/xui-roles-plugin.ts packages/flux-runtime/src/index.ts` 确认未改代码/未触碰 dirty analysis 文件（预期无本 WI 新改动；若有既有 dirty 记录为 pre-existing）。

Exit Criteria:

- [x] R3 与 `xui:roles` fail-open 关系有可引用的明文裁定，不再被误读为“fail-open 违反 R3”。
- [x] `node-level-compile-time-transforms.md` 与 `renderer-env.md` 对既有插件/`hasRole` 的定位、语义与安全边界一致且无新钩子承诺。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 2 — loadPage 文档纠偏 + flux-guide host integration 对齐

Targets: `docs/architecture/flux-page-dict-loading-and-precompile.md`、`flux-guide/11-host-integration.md`
Skill: none

- [x] Fix: `docs/architecture/flux-page-dict-loading-and-precompile.md` 修正 role filtering 归属矛盾：Purpose/Design Principle 将 “application owns role filtering” 改为 application owns `hasRole` 实现/宿主侧前置策略；`xui:roles` 过滤由 flux 侧可选 `createXuiRolesPlugin`（beforeCompile）提供，不是 `loadPage` 的职责。
- [x] Fix: 同文档 `What flux Does NOT Do`（`:102`）重写：`loadPage` 只负责按路径取 schema；`transformPageJson`/`bindActions` 不是 flux API；role filtering 不是“必须由 application 在 loadPage 返回前完成”的 flux 语义——flux 内置 opt-in `beforeCompile` 插件 `flux:xui-roles` 可剪枝（需显式挂载 + `hasRole`），宿主也可在 `pageTransformers`/loadPage 前置做自有变换；注明 `pageTransformers` 是 nop-chaos-next 宿主前置变换参考，不是 flux 概念；补充失败/未配置行为指针到 security-design R3 裁定。
- [x] Fix: `flux-guide/11-host-integration.md` §`xui:roles + hasRole`（:202-218）补 fail-open/R3 裁定摘要与角色语义：插件非默认显式挂载；未提供 `hasRole` allow-all/no-op（compile-time UI 剪枝未启用，非安全边界）；`roles.some` 任一命中即保留、deny 整棵剪枝并剥离 key；管理员旁路等由宿主 `hasRole` 实现；`xui:roles` 隐藏不能替代服务端授权/数据执行权限（R1）；与 nop-chaos-next `evaluatePermission`/`pageTransformers` 的差异/归属一句说明（宿主模型非 flux API）；同步 §`hasRole?` 表行（:97）描述为“`xui:roles` 编译期 UI 剪枝（opt-in 插件；缺省 allow-all，非安全 enforcement）”。
- [x] Proof: 重读 `flux-page-dict-loading-and-precompile.md` 全文与 `flux-guide/11-host-integration.md` 相关节，确认无“Role filtering 属 application loadPage 前置必做”残留；运行 `node scripts/check-active-doc-code-anchors.mjs`、`node scripts/check-docs-garbled.mjs`、`pnpm --dir flux-guide run audit`。

Exit Criteria:

- [x] `flux-page-dict-loading-and-precompile.md` 与 live 插件实现/`security-design-requirements.md` 裁定一致；明确 `pageTransformers` 非 flux 概念。
- [x] `flux-guide/11-host-integration.md` 保留 169 types/169 rows 审计通过（`11-host-integration.md` 为 guide 页，体量 22.7 KB 远低于 40KB warn）。
- [x] 无代码变更；无需更新 `docs/logs/`（聚合条目在 Phase 3 写入）。

## Phase 3 — 日志、验证与交付准备

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI4 聚合收口记录（R3×fail-open 裁定、角色语义差异、loadPage/plugin/pageTransformers 归属、验证结论；不重复计划细节）。
- [x] Proof: 运行 `node scripts/check-active-doc-code-anchors.mjs`、`pnpm --dir flux-guide run audit`、`node scripts/check-docs-garbled.mjs`，均 exit 0；记录 pass 行。
- [x] Proof: 运行 `node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-1500-1-wi4-permission-pruning-contract-reconciliation-plan.md` 通过。

Exit Criteria:

- [x] `docs/logs/2026/12-21.md` 已更新。
- [x] 五份文档（security-design-requirements / flux-page-dict-loading-and-precompile / node-level-compile-time-transforms / renderer-env / flux-guide 11-host-integration）口径一致。
- [x] `flux-guide` 注册键审计 169 types/169 rows 通过；无新注册 type。
- [x] 机械 no-touch 证明：`git status --porcelain` 仅列出交付路径 + 既有无关 dirty 项；本 WI 未改 `packages/` 与 dirty analysis 文件。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-1500-1-wi4-permission-pruning-contract-reconciliation-plan.md`
- `docs/architecture/security-design-requirements.md`
- `docs/architecture/flux-page-dict-loading-and-precompile.md`
- `docs/architecture/node-level-compile-time-transforms.md`
- `docs/architecture/renderer-env.md`
- `flux-guide/11-host-integration.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI4 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi4-20261221-1-cdb62a71 to wi4reviewer
- 2026-12-21：iteration 1，共识 rejected #review-ccwi4-20261221-1-cdb62a71
  - 拒绝原因：① R1/R3 源文归属不准确（预剪枝/render-and-hide 来自 Principles §1–2/Prohibited Patterns，R3 限定语已排除可选 compile-time 剪枝）；② ask-first 人工 gate 未记录；③ 角色语义误写为 some vs 交集（实际双方都是 some，差异在管理员旁路/宿主 pageTransformers/空 requiredRoles 语义）。另修 line range、Owner Docs、四份→五份、no-touch proof、Decision 备选/残余风险。已全部补入。

- dispatch review #review-ccwi4-20261221-2-4b4d114f to wi4reviewer2
- 2026-12-21：iteration 2，共识 accepted #review-ccwi4-20261221-2-4b4d114f
  - 独立复审接受；minor（deferred 标题“角色交集”→角色匹配、guide 行号 202-218）已就地修正。

## Closure Findings

## Verification

- payload 1e44f1d568c04b61c52cc0ccc08125e9a8708c0331000384e77cdd319ca86989 base=133c9739bd1d32e2fd37618f844ac5daa5d1a771 paths=["docs/architecture/flux-page-dict-loading-and-precompile.md","docs/architecture/node-level-compile-time-transforms.md","docs/architecture/renderer-env.md","docs/architecture/security-design-requirements.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-1500-1-wi4-permission-pruning-contract-reconciliation-plan.md","docs/roadmaps/control-contracts-roadmap.md","flux-guide/11-host-integration.md"]
- pass anchors ccwi4-20261221-anchors exit=0 payload=1e44f1d568c04b61c52cc0ccc08125e9a8708c0331000384e77cdd319ca86989
- pass guide-audit ccwi4-20261221-guide-audit exit=0 payload=1e44f1d568c04b61c52cc0ccc08125e9a8708c0331000384e77cdd319ca86989
- pass docs-garbled ccwi4-20261221-docs-garbled exit=0 payload=1e44f1d568c04b61c52cc0ccc08125e9a8708c0331000384e77cdd319ca86989

## Execution

- Executor: wi4executor

## Closure

- dispatch audit #audit-ccwi4-20261221-1-f6fece52 to wi4auditor
- accepted #audit-ccwi4-20261221-1-f6fece52: All 3 phases/exit criteria checked; owner docs align with live xui:roles source and R3/R1 adjudication; anchors, flux-guide audit (169/169), and docs-garbled all exit 0; no WI4 code changes and dirty analysis untouched. payload=1e44f1d568c04b61c52cc0ccc08125e9a8708c0331000384e77cdd319ca86989 ownership=whole-files

## Deferred But Adjudicated

### 对齐 nop-chaos-next `evaluatePermission` 完整语义（管理员旁路/角色匹配/层级）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 本 WI 属 Auth/security boundaries 的 docs-only 契约对账，roadmap 明确只做文档裁定与差异记录，不写运行时权限实现（R1）；flux 通过宿主 `hasRole` 回调保持语义外置，需要等价行为时由宿主映射，不新增 flux runtime 权限字段。
- Successor Required: `no`（记录为已裁定边界；若未来确需标准权限模型适配，须按 `ask-first` 另立独立计划）
