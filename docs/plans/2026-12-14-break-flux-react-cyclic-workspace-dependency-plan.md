---
status: active
mission: standalone
work-item: local:break-flux-react-cyclic-workspace-dependency
verify: [typecheck, build, lint, test, check]
---

# 2026-12-14 打破 flux-react 工作区循环依赖计划

> Source: 用户报告 `pnpm install` 警告 `There are cyclic workspace dependencies: flux-compiler, flux-react, flux-runtime`，要求消除循环
> Related: `docs/architecture/capability-contract-model.md`（RendererBinding 契约归属）

## Current Baseline

- `packages/flux-compiler/package.json` 与 `packages/flux-runtime/package.json` 在 `peerDependencies` 声明 `@nop-chaos/flux-react: workspace:*`，而 `flux-react` 正向依赖二者 → 两个环。
- 反向边的唯一消费者是单元测试（compiler 19 个 + runtime 60 个测试文件），只 import `installBindings` / `bindComponent` / `toRendererBindings`；两包 `src/` 非测试代码对 `@nop-chaos/flux-react` 零引用。
- 这三个函数位于 `flux-react/src/renderer-binding.ts`（234 行）与类型文件 `flux-react/src/react-contracts.ts`（57 行），实际只依赖 React + `flux-core`。

## Goals

- 新建 `@nop-chaos/flux-react-bindings`（deps: flux-core；peerDeps: react），下移上述两文件。
- `flux-react` re-export 全部原符号，公共 API 零变化；compiler/runtime 反向 peerDep 改为 bindings 的 devDep。
- `pnpm install` 不再输出 cyclic workspace dependencies 警告。

## Non-Goals

- 不改任何绑定/注册运行时行为（纯搬移 + import 改写）。
- 不处理历史文档（`docs/logs/`、`docs/audits/`、`docs/plans/` 旧档、`docs/archive/`）中的旧路径引用（append-only）。

## Task Route

- Type: `architecture change`（跨包边界调整）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/renderer-runtime.md`、`docs/architecture/capability-contract-model.md`
- Skill Selection Basis: 无适用 skill；遵循 AGENTS.md "Adding New Packages" 流程

## Infrastructure And Config Prereqs

- 无 infra prereqs；仅需 `pnpm install` 刷新 lockfile。

## Phase 1 — 新包 + flux-react 改造

Targets: `packages/flux-react-bindings/`、`packages/flux-react/src/`、`packages/flux-react/package.json`

- [x] Add: 新建 `packages/flux-react-bindings`（package.json / tsconfig.json / tsconfig.build.json / vitest.config.ts / src/index.ts），`git mv` 移入 `renderer-binding.ts` + `react-contracts.ts`
- [x] Add: 新包冒烟回归测试 `src/renderer-binding.test.tsx`（bindComponent → toRendererBindings → installBindings → resolveRendererComponent 链路）
- [x] Fix: flux-react `index.tsx` 改从 `@nop-chaos/flux-react-bindings` re-export（公共 API 不变）；7 个内部非测试文件 + 3 个直引 `../renderer-binding.js` 的测试文件改 import 源
- [x] Fix: `flux-react/package.json` devDeps 加 `@nop-chaos/flux-react-bindings`
- [x] Proof: `pnpm --filter @nop-chaos/flux-react-bindings test`（1/1 passed）、`pnpm --filter @nop-chaos/flux-react test`（659 passed / 1 skipped）

Exit Criteria:

- [x] flux-react 包内零 `./renderer-binding.js` / `./react-contracts.js` 残留引用
- [x] `docs/architecture/capability-contract-model.md` 路径锚点更新（`pnpm check:doc-code-anchors` 类检查通过）

## Phase 2 — compiler/runtime 反转 + 注册 + 全量验证

Targets: `packages/flux-compiler/`、`packages/flux-runtime/`、`vite.workspace-alias.ts`、`tsconfig.base.json`、`tsconfig.json`、`pnpm-lock.yaml`

- [x] Fix: compiler/runtime manifest 删除 `@nop-chaos/flux-react` peerDep，devDeps 加 `@nop-chaos/flux-react-bindings`
- [x] Fix: 79 个测试文件 import `'@nop-chaos/flux-react'` → `'@nop-chaos/flux-react-bindings'`（机械 sed，每文件仅一行）
- [x] Add: `vite.workspace-alias.ts` 别名（置于 `@nop-chaos/flux-react` 之前）、`tsconfig.base.json` paths、根 `tsconfig.json` references
- [x] Proof: `pnpm install` 零 cyclic WARN；`pnpm --filter @nop-chaos/flux-compiler test`（598 passed）；`pnpm --filter @nop-chaos/flux-runtime test`（1610 passed / 1 skipped）
- [x] Proof: `pnpm typecheck`（49/49）、`pnpm build`（49/49）、`pnpm lint`（49/49）exit 0
- [x] Proof: `pnpm test` 全量绿（93/93 tasks，exit 0）
- [x] Proof: `pnpm check` 零新增命中（exit 0；duplicates 581 / dom-assertion gate ok / 0 unregistered anchors 均为注册基线）

Exit Criteria:

- [x] 依赖图无环：`bindings → core`，`react → bindings + runtime + compiler`，`runtime → compiler`，`compiler → bindings(dev)`
- [x] `docs/logs/` 更新（见 Phase 2 收尾条目）

## Draft Review Record

- dispatch review #review-cycdep-20261214-1214-a1b2c3d4 to user-exitplanmode-gate
- 2026-12-14：iteration 1，共识 accepted #review-cycdep-20261214-1214-a1b2c3d4
  - 用户在对话内通过 ExitPlanMode 批准本计划；人工 gate。

- 2026-12-14 计划经用户审批后执行（对话内 ExitPlanMode 批准）。

## Verification

- `pnpm install`：WARN 仅剩 4 条 deprecated subdependencies（既有），无 cyclic 项。
- 受影响包单测：bindings 1/1、compiler 598/598、react 659/660(1 skipped)、runtime 1610/1611(1 skipped)。

- pass typecheck cycdep-exec-20261214-typecheck exit=0
- pass build cycdep-exec-20261214-build exit=0
- pass lint cycdep-exec-20261214-lint exit=0
- pass test cycdep-exec-20261214-fulltest exit=0
- pass check cycdep-exec-20261214-check exit=0

- `pnpm typecheck` / `pnpm build` / `pnpm lint`：49 tasks successful；`pnpm test` 全量 93/93 tasks；`pnpm check` exit 0 零新增命中（log `_tmp/check-2026-12-14.log`）。

## Execution

- Executor: cycdep-exec-20261214
- Executor note: 本会话（ExitPlanMode 计划经用户批准后执行，2026-12-14）；closure auditor 为独立子代理 subagent_ba4c26c5，与本执行会话及 draft reviewer 均不同。

## Closure

- dispatch audit #audit-cycdep-20261214-1214-00c10a5d to subagent_ba4c26c5
- accepted #audit-cycdep-20261214-1214-00c10a5d: independent closure audit — plan 16 checkbox 与仓库状态一致；git grep 无 flux-react 反向残留（compiler/runtime 仅 devDeps bindings）；独立复跑 `pnpm install --frozen-lockfile` exit 0 无 cyclic WARN + bindings 1/1 + compiler 598/598 绿；flux-react 公共 API 导出集合不变（仅 3 行 import 来源改动）；dev log / capability-contract-model.md 锚点对账一致。无 minors。

## Deferred But Adjudicated

### docs 历史档案中的旧路径字符串

- Classification: `watch-only residual`
- Why Not Blocking Closure: append-only 历史文档（logs/audits/archive），不参与锚点检查，不追溯改写
- Successor Required: no
