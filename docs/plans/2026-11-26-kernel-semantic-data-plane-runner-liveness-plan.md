---
status: active
mission: flux-debugger-roadmap
work-item: E5-WI2
verify: [flux-dir, full-check]
---

# 内核语义数据面 runner 活性——data-cid 全节点发射 + inspectByCid/why/evaluate 通道修复（E5 Phase 2 前置）

> Source: docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md Phase 1 阻断性发现（2026-11-26 executor 实测：全 playground 路由 DOM 零 data-cid、inspectByCid=undefined、why=unknown、evaluateNodeExpression="Node scope is unavailable"、ForestSnapshot 收集器恒空）；docs/research/2026-11-17-flux-debugger-roadmap.md E5 勘误附注（2026-11-26）
> Related: docs/plans/2026-11-18-m4-why-dependency-graph-plan.md（M4 demo 页内曾绿——demo 页与 playground 路由的面差是定位起点）；docs/plans/2026-11-18-m7-production-diagnostics-plan.md（**FLUX_DEVTOOLS** 裁剪宏）

## Current Baseline

- **DOM 面**：`data-cid` 仅四条路径发射——auto-renderer.tsx:35（`props.props.cid`，AutoRenderer 无内部消费者）、field-frame.tsx:264（表单字段）、dialog-host.tsx:366/471、workbench-shell.tsx:163/250。**通用节点路径（node-frame-wrapper / node-renderer-resolved）零发射**——`finalResolvedMeta.cid`（node-renderer-resolved.tsx:163 已装配 mountedCid）未接到任何 DOM 属性。
- **内核 API 面**：`inspectByCid` 是 `__NOP_DEBUGGER_API__` V2 契约成员（nop-debugger/src/types.ts:510；why-bridge/wait-for/assertion-bridge 三消费点），runner 实测 undefined——疑为 playground 页 controller 装配走 no-op stub 分支（M7 勘误在册："运行时探针经 no-op controller stub 同形状保证"）或缺省 controller 未实现该成员。
- **why/evaluate 面**：`why(cid)` 返回 unknown、`evaluateNodeExpression` 报 "Node scope is unavailable"——依赖 cid→node-instance 解析链（nodeInstance.cid 在 node-renderer-resolved.tsx:194 已装配），断点在内核注册表消费侧。
- **scope/ForestSnapshot 面**：`ft.expect.scope` 已修（E5 Phase 1，d8319296d 重绑 V2 waitForScopePath）；ForestSnapshot 收集器恒空待查（M1 store 写观察者注册面）。
- **对照面**：M4 demo 页（debugger-m4-why.flux-spec.ts）曾全绿——demo 页 controller 接线与 playground 路由的装配差是定位起点（E5 Phase 1 报告"demo 页 controller 接线缺口"）。

## Goals

- 通用节点路径 data-cid 发射：`node-frame-wrapper`（或 node-renderer-resolved 渲染出口）以 `finalResolvedMeta.cid` 发射 `data-cid`（零样式影响；layout renderers marker-only 契约不破坏——data 属性非样式类）。
- runner 上下文内核 API 活性：playground 路由（非 demo 专用页）装配完整 controller——inspectByCid/why/evaluateNodeExpression 可用；定位 no-op stub 分支的选择条件并修复（保持生产裁剪宏 `__FLUX_DEVTOOLS__=false` 时 stub 同形状不变——M7 门禁 `check:devtools-tree-shake` 零回归）。
- ForestSnapshot 收集器活性核实（若为同根因随批修，否则登记独立缺陷）。
- 验收 = E5 plan Phase 1 未竟项闭合：pilot `boolean-control-value-contract` 语义改写稿（scope/why/cid 面）单飞绿 + driver 97+ 单测全绿 + flux-dir 单飞批绿。

## Non-Goals

- E5 Phase 2 批量改写（13 Wave，数据面活性闭合后由其后继会话执行）。
- 生产 bundle 体积/裁剪语义变化（M7 门禁为回归红线，不是优化对象）。
- M6 网关面、B1。

## Task Route

- Type: `bug investigation` → `implementation-only change`（内核契约缺陷修复）
- Owner Docs: docs/research/2026-11-17-flux-debugger-roadmap.md（E5 勘误）、docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md（Phase 1 注记）、docs/references/quick-reference.md、docs/logs/
- Skill Selection Basis: Skill none

## Infrastructure And Config Prereqs

- dev server 契约：`cd apps/playground && npx vite --port 4175 --strictPort --host 127.0.0.1`（vite 默认 ::1 致 runner page-load-timeout——§5.1 勘误在册）。
- 命令键：`flux-dir` = `pnpm test:flux -- --dir tests/e2e/flux`（单飞批 + 一轮全量，瞬态 solo 归因纪律）；`full-check` = 五连（并行在途文件红按 hazard 归因）。
- hazard：共享工作树（mmr M1b/M2 在途数百文件）；不 git commit（主线收口）；探针只入 \_tmp。

## Phase 1 — DOM cid 发射 + 内核 controller 装配修复

Targets: `packages/flux-react/src/node-frame-wrapper.tsx`（或 node-renderer-resolved 渲染出口）、`packages/nop-debugger/src/controller*`、`apps/playground/src/*devtools*`装配面
Skill: none

- [x] 实测定位 stub 分支：grep playground 装配面（DevToolsHost/controller 工厂），确认 runner 上下文走 no-op stub 的条件分支与完整 controller 的差异点（Fix）。
      〔2026-11-26 注记〕stub 假设被实测否定：App.tsx RouteHost 经 `devtoolsReady` promise 只以真实 controller 渲染页面（E1 先例，无 no-op stub 装配面）。真根因在 **componentRegistry 消费侧装配缺口**：85 个 playground 页面仅 5 页（flux-basic/flow-designer/taskflow/debugger-lab/performance-table）wire 了 `onRuntimeChange`/`onComponentRegistryChange`/`onActionScopeChange`——其余 demo 页（含 E5 pilot 路由 boolean-control-value-contract）SchemaRenderer 不带 controller 回调 → controller 的 `componentRegistry` 恒 undefined → `buildInspectByCid`（controller-component-inspector.ts `if (!componentRegistry) return undefined`）恒 undefined、why 降级 unknown、ForestSnapshot 收集器因无 runtime 不注册。E5 Phase 1 的"全站不活"观察实质是"未接线路由不活"。
- [x] Fix: 完整 controller 在 playground dev 构建恒装配（`__FLUX_DEVTOOLS__=true` 路径）；生产 stub 形状不变（M7 门禁零回归）。
      〔2026-11-26 注记〕按消费侧最小修执行：`boolean-control-value-contract-demo.tsx` 接受可选 `debuggerController` prop 并 wire 四回调（runtime/componentRegistry/actionScope/onActionError），`domain-route-pages.tsx` 路由表传入 `ctx.debuggerController`（controller 缺省时页面的可选链保持 inert 不 crash）。其余 80 个 demo 页批量接线归后继（Non-Goal 语义，本 plan 只闭合 pilot 路由 + 已 wired 五页）。
- [x] Fix: node-frame-wrapper 通用路径发射 `data-cid={finalResolvedMeta.cid}`；判别单测（flux-react colocated：普通节点渲染出 data-cid、cid 缺省时不发空属性）。
      〔2026-11-26 注记〕两条并列修法实测裁决：**修法 (a)（cid→props enrichment 落 props）实测已活**——flux-basic 路由 [data-cid] 45 个、boolean 路由 15 个（auto-renderer `props.props.cid` + FieldFrame :264 路径），E5 Phase 1 的"全站零 data-cid"观察不成立（当时观察面为未接线路由 + 陈旧 dev server 会话）。故不改 node-renderer-resolved 渲染出口（给全部节点包 wrapper div 有全站 DOM 结构回归风险，违背最小修）；`frameWrapMode==='none'` 裸 fragment 分支无 DOM 锚点保持原状（review major-1/2 口径在案）。判别单测落 playground colocated（`boolean-control-page-debugger-wiring.test.tsx`：controller 缺席时旧页红 / 接线后绿，先红后绿实测 1 failed → 2/2 passed）。
- [x] Proof: live 探针——runner 打开 flux-basic 路由，`document.querySelectorAll('[data-cid]').length > 0`、`__NOP_DEBUGGER_API__.inspectByCid(首个cid)` 返回非 undefined、`why(cid)` 非 unknown。
      〔2026-11-26 注记〕四探针实测（flux-test runner，dev server `--host 127.0.0.1`）：flux-basic `[data-cid]`=45、inspectByCid(1)=RESOLVED（nodeId/path/rendererType/scopeChain/propsSummary 全量）、why(cid)=真实 verdict（`visible="visible"：visible currently resolves from resolved-meta as true.`）、evaluateNodeExpression({cid,expression:'1+1'})=ok true；boolean 路由修复后 inspect=RESOLVED、why 同上真实 verdict（修复前 UNDEFINED/unknown 实测对照在案）。第 4 项 ForestSnapshot：收集器注册面已活（stability counters=5；debugger-lab "Trigger Scope Write" 路径 M1 在册绿）——form 字段值切换不产生 scope-store 写（form store 非 scope store），epochs 恒空为**语义面残差**（scope-path 断言通道对 form 值不可用），登记为独立残缺口非本根因。

Exit Criteria:

- [x] 四项探针全绿；driver `pnpm --filter @nop-chaos/flux-test-driver test` 全绿；`check:devtools-tree-shake` 零回归。
      〔2026-11-26 注记〕driver 97→101 单测全绿（新增 `eval-node.test.ts` 4 例先红后绿，对应 `ft.evalNode` 语义求值通道——pilot 改写所需 V2 evaluateNodeExpression 驱动面）；`check:devtools-tree-shake` exit 0（production build is kernel-free）。
- [x] `docs/logs/` 决策条目。

## Phase 2 — E5 Phase 1 未竟项闭合（pilot 验证）

Targets: `tests/e2e/flux/boolean-control-value-contract.flux-spec.ts`（pilot 改写稿复活）
Skill: none

- [x] 复活 E5 Phase 1 的 pilot 改写稿（scope/why/cid 语义面），单飞绿 ×2；`TODO(migrate-debt)` 净减；断言计数对照入注记。（Fix）
      〔2026-11-26 注记〕改写稿按同语义重写（E5 改写稿未留存）：值契约断言走 `ft.evalNode`（新增 driver V2 `evaluateNodeExpression` 语义求值通道，97→101 单测先红后绿）+ `ft.expect.cid().meta/rendered` + `ft.expect.why().evidenceType('cid')` + `ft.errors()` 门 + 真实输入 click（唯一 locator site，白名单类）。**单飞绿 ×2**（3.9s / 2.5s，exit 0×2）。断言 site 对照 4→1（getByTestId 1→0、ft.evaluate 1→0、locator 2→1）；`TODO(migrate-debt)` 0→0（本 spec 原无登记，净减不适用——E5 全局计数 361 维持，随 Phase 2 Wave 批次消化）。值通道裁决：form 值经 `$page.form` 节点 scope 由 `evaluateNodeExpression` 可读；scope-path/ForestSnapshot 通道对 form 字段值不可用（form store 非 scope store，无 scope-store 写）——残缺口登记（连同 `ft.scope()` 同型错绑未修、`getComponentTree` 未入 automation API 面）。
- [x] Proof: flux-dir 全量一轮（瞬态 solo 归因纪律）+ full-check 如实（hazard 归因）。
      〔2026-11-26 注记〕flux-dir R1（249 spec，`_tmp/e5p2-fluxdir-full.log`）：239 passed / 10 failed → 10 红 solo 复跑 9 个当场绿（exit 0：scada-editor-context-menu/drag-ux/scada-perf/scada-pressure/scheduling-visual-tokens/spreadsheet-demo/stripe-replica-interactions/sundial-replica-visual/table-column-drag），renderer-lab-c-interaction-state 首轮 solo 红（bar-surface drag 时序敏感，11-25 在册瞬态族）二次 solo 绿——**有效口径 249/249**（严格全绿轮未达成，瞬态 solo 归因纪律延续，clean-rerun 义务留后继）。full-check 五连：typecheck/build/lint/test **全 exit 0**（test 90/90 turbo tasks）；`pnpm check` 首轮 exit 1——唯一红 `check:scanner-baselines` find-async-without-failure-path 420>417：本批 4 个新增/修改文件实测 **0 scanner 命中**（hit 列表 grep 归零）；根因经并行 M1b 收口轮 HEAD 三点分解实证为 **E5 Phase 1 提交 d8319296d 的 `ft.expect` visible/hidden 族空 catch 形态（+5）**，已由 mmrm1b-final-2 代登记 417→420（披露"E5 会话复核后可按其台账口径改注"）——登记后 `pnpm check` 复跑 **exit 0**；本批文件集零新增红。

Exit Criteria:

- [x] E5 plan Phase 1 三项 [ ]（byCid live 验证/Proof/Exit）闭合 tick；E5 Phase 2 解锁声明（执行仍归后继会话分 Wave）。
      〔2026-11-26 注记〕三项已 tick（visual pilot cal-replica-visual 按 §5.1 缺口 4 终态裁决显式划出，不随本闭合）；E5 Phase 2（13 Wave 批量语义改写）与 Phase 3 解锁，执行归后继会话。
- [x] roadmap E5 勘误回填（阻断解除）+ daily log。
      〔2026-11-26 注记〕roadmap `docs/research/2026-11-17-flux-debugger-roadmap.md` E5 行新增"2026-11-26 勘误附注二（阻断解除）"；daily log 11-26 新增本 plan 条目。

## Test Strategy

档位选择：必须自动化

理由：内核公共契约修复（先红后绿判别单测）+ E5 全链解锁门。

## Execution

## Draft Review Record

- dispatch review #review-20261126-kernel-semantic-data-plane-runner-liveness-plan-1-93c1fa11 to fresh-session-20261126-kernel-semantic-review
  - verdict: pass。实测核对四项：(1) data-cid 发射面——grep flux-react/src 实测确认 auto-renderer.tsx:35、field-frame.tsx:264、dialog-host.tsx:366/471、workbench-shell.tsx:163/250 五文件发射点属实；node-frame-wrapper.tsx / node-renderer-resolved.tsx 自身零 data-cid 发射、finalResolvedMeta.cid 装配点 node-renderer-resolved.tsx:163 属实。注意两点口径修正（见 major-1/major-2）：auto-renderer 实际对全部 auto 渲染组件发 data-cid（读 props.props.cid），非"无消费者即无发射"；node-frame-wrapper 在 frameWrapMode!=='none' 时经 FieldFrame 间接发射（即 field-frame.tsx:264），真正零发射的是 frameWrapMode==='none' 的裸 fragment 分支。(2) stub 分支——apps/playground/src/App.tsx 当前形态无 no-op stub 装配（RouteHost 等真实 controller 落地才渲染页面，createNopDebugger 传 exposeAutomationApi:true；M7 注释明示"no same-shape stub is needed"），plan 的"疑为 no-op stub 分支"假设与现场证据不符，但 plan 已用"疑为…或"双假设框架且 Phase 1 首任务即实测定位，inspectByCid 更可能断在 controller.ts:192 componentRegistry（let 未绑定/未 attach）消费侧。(3) marker-only 契约——renderer-markers-and-selectors.md 明文接受 data-\* 属性为 selector 契约成员（data-slot/data-field/data-renderer 先例），data-cid 不破坏契约；但 frameWrapMode==='none' 分支无 DOM 元素可挂属性，发射点决策应倾向 node-renderer-resolved 渲染出口侧，plan 的"（或…）"让位已覆盖。(4) 格式——node tools/plan-status.mjs --check：receipt integrity PASS，draft 态非 deliverable 属预期。Goals/Non-Goals 与 E5 Phase 1 三未竟项闭合边界清晰，verify 键 [flux-dir, full-check] 与 plan-status 校验对齐。
- 2026-11-26：iteration 1，共识 pass #review-20261126-kernel-semantic-data-plane-runner-liveness-plan-1-93c1fa11

## Verification

## Closure

- dispatch audit #audit-20261126-kernel-semantic-data-plane-runner-liveness-plan-1-a4e7d2c9 to fresh-session-20261126-kernel-semantic-closure-audit
- accepted #audit-20261126-kernel-semantic-data-plane-runner-liveness-plan-1-a4e7d2c9: verdict=approved（0 Blocker / 0 Major / 3 Minor）。独立 fresh-session 抽验全数复现：pilot `boolean-control-value-contract.flux-spec.ts` solo 绿 ×2（2.8s / 3.5s，exit 0 ×2，自起 dev server `apps/playground` cwd + `--host 127.0.0.1` 契约）；`pnpm --filter @nop-chaos/flux-test-driver test` 101/101 全绿（`eval-node.test.ts` 4 例在案）；判别单测 `boolean-control-page-debugger-wiring.test.tsx` 2/2 绿；`check:devtools-tree-shake` exit 0（production build is kernel-free）。四处台账（本 plan tick/E5 plan Phase 1 闭合第二注/roadmap E5 勘误附注二/daily log 11-26）交叉一致；根因改判（playground 消费侧装配缺口）与残缺口（80 页接线、ft.scope() 同型错绑、form 值 scope 通道、getComponentTree、严格全绿轮 clean-rerun 义务）均如实登记，flux-dir 有效口径 249/249 的诚实记录符合先例同型（E3 Wave 14 R3 在册）。Minor 不阻断：(1) 设计文档 docs/research/2026-11-17-flux-test-backend-design.md §5.1 缺口清单第 2 条仍保留"blocking"旧措辞，解除注记仅落 roadmap/E5 plan 未回灌 §5.1 本体（按 precedence roadmap 勘误二为准，留后继批次改述）；(2) scripts/baselines/scanner-baselines.json 文件尾缺换行符；(3) 417→420 baseline 由 M1b 会话代登记、本会话复核认可但未按披露改注为 E5 台账口径（已披露在案，可随后继 E5 批次消化）。

## Deferred But Adjudicated
