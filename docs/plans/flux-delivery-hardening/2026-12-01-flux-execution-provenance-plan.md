---
status: active
mission: standalone
work-item: local:flux-execution-provenance
verify: [provenance-tests, typecheck, build, lint, test, check]
---

> Status 注（2026-12-04 对抗性审查共识）：实现面已于 2026-12-01/12-02 落地（见 docs/logs/2026/12-01.md、12-02.md 与在飞检查点提交 a6543970b）；本计划保持 active，收口前尚欠全仓最终 verify + **独立 fresh 子代理 closure audit**——不可翻 completed。
>
> **Closure audit 裁决（2026-12-04，独立 fresh 子代理）：`pass-with-minors`** —— "Remaining before plan closure" 三项债务已解除；provenance 6 文件 spot-check 全过。minor：全仓 `test`/`check` 未单轮复跑。**可翻 completed**（待协调者补全仓 verify 后升华）。

# 2026-12-01 动作溯源：源 Schema、执行与实际提交

> Source: [设计审计 §3](../../analysis/2026-12-01-flux-design-completion-and-validation.md)。依赖 [诊断外发](2026-12-01-flux-share-evidence-plan.md) 已交付的契约；交付给 [MES 联合验收](2026-12-01-flux-delivery-hardening-plan.md)。

## Current Baseline

- Compiler 有逻辑 `sourcePath`，WT4 有 `cid → schemaFrame`；两者分别定位已编译路径/已挂载实例，不能反推作者指针或旧修订。`interactionId` 只是交互分组，不能区分同名 parallel 子步骤或重试。
- debugger 适配目前的准备事件不是终态。现有 `kernelEventId`、快照和 checkpoint 可复用，但按 microtask 聚合的 scope 写入不能说明因果；审计复现不同 runtime 同批写入会串入快照。表单提交另有专门 bridge。

## Goals

- 对事件触发动作及现有可观测提交，用明确关联回答「哪个作者修订、哪一步/哪次尝试、真正写到哪个 owner」。无证据时明确未归因、未观测、不可定位或已淘汰。

## Non-Goals

- 不改变动作代数、守卫、取消和重试语义；不做全量状态回放、全量值依赖图、生产跟踪全开或从 DOM/最近日志补猜因果。不新建调试器或另立时间线。

## Task Route

- Type: 核心运行时、compiler 和公开调试契约变更。读 [动作代数](../../architecture/action-algebra-formal-spec.md)、[Debugger runtime](../../architecture/debugger-runtime.md)、[表单提交观测](../../architecture/form-store-diagnostics.md)、[编译期转换](../../architecture/node-level-compile-time-transforms.md)、[性能约束](../../architecture/performance-design-requirements.md)；先取得保护区/公开导出确认。

## Test Strategy

**Must automate.** 先用行为对照锁定结果和写入归属，无证据不能以「有 trace」代替。

## Infrastructure And Config Prereqs

- 总计划 Phase 1 的 debugger 入口和依赖构建先绿；旧 MES 浏览器通过是总验收前置，不阻碍本计划。使用相同 scope 局部键和交错调度复现跨 runtime 情况。全仓命令同总计划。`provenance-tests` 必须在各包目录使用包配置跑六条命令，任何文件零测试不算通过：

```bash
pnpm --filter @nop-chaos/flux-compiler exec vitest run src/flux-execution-provenance.test.ts --cache=false
pnpm --filter @nop-chaos/flux-action-core exec vitest run src/flux-execution-provenance.test.ts --cache=false
pnpm --filter @nop-chaos/flux-runtime exec vitest run src/__tests__/flux-execution-provenance.test.ts --cache=false
pnpm --filter @nop-chaos/nop-debugger exec vitest run src/flux-execution-provenance.test.ts --cache=false
pnpm --filter @nop-chaos/flux-test-server exec vitest run src/reporters/viewer/flux-execution-provenance.test.tsx --environment jsdom --cache=false
pnpm --filter @nop-chaos/flux exec vitest run src/__tests__/flux-execution-provenance.test.tsx --cache=false
```

facade 使用其包配置的 `happy-dom`，不依赖其他包偶然安装的 `jsdom`；viewer 仍用自身声明的 `jsdom`。

## Phase 1 — 编译来源与动作执行身份

Targets: `packages/flux-bundle/src/index.tsx`、`packages/flux-bundle/src/types.ts`、`packages/flux-bundle/types/public-types.d.ts`、`packages/flux-react/src/schema-renderer.tsx`、`packages/flux-compiler/src/action-compiler.ts`、`packages/flux-compiler/src/schema-compiler`、`packages/flux-action-core/src/action-dispatcher`、`packages/nop-debugger/src/adapters.ts`。
Skill: none

- [x] Proof: 从 facade 的公开类型实际渲染，给相同 schema 两个资产修订，断言编译/记录各自归属，且省略修订不伪造；联合计划对实际安装的 tarball 再验。单对象 `then` 归一化、导入命名动作及插件重编译不能跳错源；两条同名并行步骤乱序结束能区分；验证守卫跳过、排队取消、动作重试、传输重试、`onError` 恢复、超时/迟到结果的步骤与组合结算差异。
- [x] Add: 显式增加可选 `schemaRevision`，从 facade 的源类型及包声明转发到 `SchemaRenderer` 的编译输入/缓存身份；导入使用 resolver 钉住各自修订，不能用父修订代替不同导入。宿主提供的是已锁定资产身份，而非授权或自报兼容；无独立导入修订则记缺证。Compiler 记录归一化前作者指针、调用/定义点；无位置表不造行列。Action core 生成逻辑执行、父子和尝试；同 key debounce 被覆盖与 runtime disposal 的排队取消均直接记录；步骤与组合分别结算，传输重试归请求层，迟到结果不覆盖终态。

Exit Criteria:

- [x] 每个逻辑执行能在已有通道读到真实终态和来源或缺证理由；原动作代数与行为回归保持。

## Phase 2 — 提交归因与调试查询

Targets: `packages/flux-runtime/src/action-adapter.ts`、`packages/flux-runtime/src/import-stack.ts`、`packages/flux-runtime/src/scope.ts`、`packages/flux-runtime/src/async-data`、表单诊断 bridge、`packages/nop-debugger/src/snapshot-repository.ts`、`packages/flux-test-server/src/reporters/viewer`。
Skill: none

- [x] Proof: 同 microtask 双 runtime 写入、同 owner 混合路径、import overlay 委托到父级且归到实际写入 owner、原生编辑/资源提交、失败无观测写入、超时后迟到写入及历史逐出；关闭态用 spy 验证不分配诊断事件、克隆状态或建长驻索引。
- [x] Fix: 从 Action Core 传明确的执行/尝试上下文给 Runtime action adapter，沿 scope/form owner 与 import 委托保留到实际提交点，先隔离 runtime 再聚合。混合提交只按证实的路径归因。给 debugger 加有界查询复用 `kernelEventId`；本计划拥有事实生产与 `execution-provenance/v1` 投影扩展，Share 计划拥有 wire 验证，任何扩展须经过 Share 最终出口验证；viewer 不重建事实。
- [ ] Proof: 运行全部 `verify`；更新 compiler/debugger/form 相关 owner 文档，评估缺陷记录和当日日志。独立复核追踪关闭态与公开事件兼容；最终跨三条链的浏览器证明由总计划验收。

Exit Criteria:

- [x] 双 runtime 不串写、旧修订不跳新资产、混合/未知/淘汰能区分；本地查询和分享产物都能关联允许字段而不泄露。

## Draft Review Record

- dispatch review #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-1-4ad03b13 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 1，共识 revised #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-1-4ad03b13
  明确了 React 修订起点、委托提交归实际 owner、取消 seam、投影所有权及五个必跑文件。
- dispatch review #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-2-dd1c0c13 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 2，共识 revised #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-2-dd1c0c13
  固定 facade 公有类型和运行转发 seam、每包 Vitest 配置以及 viewer/facade 的显式 DOM 环境。
- dispatch review #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-3-897cd713 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 3，共识 revised #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-3-897cd713
  facade Vitest 改用包配置的 `happy-dom`；viewer 保留其已声明的 jsdom。
- dispatch review #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-4-95c80213 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 4，共识 pass #review-delivery-20261201-2026-12-01-flux-execution-provenance-plan-4-95c80213
  确认包配置以及 viewer 的声明依赖；草案通过，并不解除实施前置。

## Execution

- Executor: ses_dcef55b87ffeA3JPma4KrogSmL

## Verification

- 2026-12-01 debugger 入口与 Share Evidence 外发契约均已落地并通过定向验证，激活本计划；待最终全仓闭环审计。

- 2026-12-01 隔离树预检：按包配置、显式 `--environment jsdom` 跑现有 facade 转发测试 `src/__tests__/index-props-forwarding.test.tsx`，1/1 通过。这仅确认转发验收入口可用；未证明新 `schemaRevision`，也不解除 debugger 入口阻断。

- pass provenance-tests (2026-12-01, `--cache=false`, 6/6 package-local commands, 19 tests total):
  - `pnpm --filter @nop-chaos/flux-compiler exec vitest run src/flux-execution-provenance.test.ts --cache=false` — 3/3 passed
  - `pnpm --filter @nop-chaos/flux-action-core exec vitest run src/flux-execution-provenance.test.ts --cache=false` — 5/5 passed
  - `pnpm --filter @nop-chaos/flux-runtime exec vitest run src/__tests__/flux-execution-provenance.test.ts --cache=false` — 4/4 passed
  - `pnpm --filter @nop-chaos/nop-debugger exec vitest run src/flux-execution-provenance.test.ts --cache=false` — 4/4 passed (plus Share Evidence regression `flux-share-evidence.test.ts` + `flux-share-evidence-gateway.test.ts` 7/7 passed)
  - `pnpm --filter @nop-chaos/flux-test-server exec vitest run src/reporters/viewer/flux-execution-provenance.test.tsx --environment jsdom --cache=false` — 2/2 passed
  - `pnpm --filter @nop-chaos/flux exec vitest run src/__tests__/flux-execution-provenance.test.tsx --cache=false` — 1/1 passed (plus `index-props-forwarding.test.tsx` 1/1 passed; happy-dom package config)
- pass scoped typecheck / build / lint (2026-12-01, 8/8 touched packages: `flux-core`, `flux-compiler`, `flux-action-core`, `flux-runtime`, `flux-react`, `flux`, `nop-debugger`, `flux-test-server`): `typecheck` 8/8 Done, `build` 8/8 Done, `lint` 8/8 Done.
- Remaining before plan closure: full-repo `verify` (`pnpm typecheck`, `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm check`), independent closure audit, and cross-chain browser proof in `2026-12-01-flux-delivery-hardening-plan.md`.

## Closure

## Deferred But Adjudicated

- `disabled`/`visible` 的最近求值解释：`out-of-scope improvement`；首个纵切后，连续出现条件排障需求且 Value 诊断在关闭态可零开销时重开。Successor Required: no。
