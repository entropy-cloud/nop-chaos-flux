---
status: active
mission: state-management-kernel-followups
work-item: M2-WI4
verify: [build-flux-bundle, check-flux-bundle-pack, harness-built-dist, test-scripts, knip-baseline]
---

# 2026-12-26-2000-1 WI4 flux-bundle 解绑 xlang-debug + zustand peer 移除

> Source: `docs/roadmaps/state-management-kernel-followups-roadmap.md` M2 WI4（完成 state-management-kernel roadmap WI11 在 flux-bundle 侧不可满足的子句）
> Related: `docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md`（来源计划）、`docs/lessons/41-dist-chunk-external-imports-are-invisible-to-src-view-dependency-gates.md`

## Current Baseline

- **来源 Deferred 合并引用（两处来源具名）**：WI11 计划 Phase 5（`docs/plans/state-management-kernel/2026-12-24-0900-1-wi11-signal-kernel-switch-plan.md` L173）执行期裁定原文：「flux-bundle zustand peer 保留——roadmap WI11 的 flux-bundle 移除子句在 xlang-debug editor chunk 仍捆绑于 flux-bundle dist 期间不可满足（reopening = xlang-debug 从 flux-bundle dist 解绑）」。同裁定亦落 `docs/logs/2026/12-25.md`（「执行期裁定（bundle 半边收窄）」条：dist chunk 以 host-owned external 保留运行时 `zustand/vanilla` import，harness 构建红为证据）与 `scripts/baselines/knip-baseline.json` flux-bundle zustand 行的 retention-with-evidence 注记。**reopen 触发条件 = xlang-debug 从 flux-bundle dist 解绑**，即本 WI 的正主。
- **xlang 现状**：`packages/flux-bundle/src/index.tsx:16,26,58-60` 经 `@nop-chaos/flux-xlang-debug/definitions` 轻子路径同步注册 `registerXlangDebugEditorRenderers` 并 re-export；codemirror/lezer 重实现落独立异步 chunk `dist/xlang-debug-editor-BzZsMHmu.js`（懒边界由 `check-flux-bundle-pack.mjs` 的 `xlang-debug-editor-` stem 断言 + 主 chunk `./xlang-debug-editor-*` 头部泄漏守卫钉住）。该 chunk 第 7-8 行以 host-owned external 形态运行时 import `zustand/vanilla` 与 `zustand/react`——这正是 zustand peer 无法移除的直接原因。
- **关键实勘新事实（WI11 未记录）**：flux-bundle dist 的 zustand 运行时面不止 xlang chunk——`dist/scheduling-T-h7Hcs2.js:11` 同样 `import { createStore } from "zustand/vanilla"`，源头是 `packages/flux-renderers-scheduling/src/gantt/gantt-store.ts:5` 与 `packages/flux-renderers-scheduling/src/barcode-input/utils/barcode-queue-utils.ts:1`（src 级 zustand vanilla import；scheduling 经 manualChunks 静态注册进缺省栈）。因此「flux-bundle 零 zustand」必须同时处理 scheduling 包的两个 zustand vanilla 生产文件，仅解绑 xlang 不够。
- **zustand peer 声明**：`packages/flux-bundle/package.json` peerDependencies 含 `"zustand": "^5.0.12"`（devDependencies 同样含 `zustand@^5.0.12` 与 `@nop-chaos/flux-xlang-debug: workspace:*`）；`packages/flux-bundle/src/index.test.tsx:38` manifest 测试断言 `zustand: '^5.0.12'` peer；`packages/flux-bundle/vite.config.ts` `hostOwnedExternal` 含 `/^zustand(\/.*)?$/`。
- **check-flux-bundle-pack fence**（`scripts/check-flux-bundle-pack.mjs`）：requiredEntries 断言 4 个异步 chunk stem（含 `'xlang-debug-editor-'`）；peer 必含断言 `['@nop-chaos/ui', 'lucide-react', 'react', 'react-dom', 'zustand']`（附 WI11 retention 注释段）；另有主 chunk 重库头部泄漏守卫与 xlang 头部泄漏守卫。`scripts/__tests__/check-flux-bundle-pack.test.ts:52` 以 `'xlang-debug-editor-fixture'` 为测试 fixture。
- **knip note**：`scripts/baselines/knip-baseline.json` `packages/flux-bundle/package.json#zustand` 行（`fluxBundle` 面两条 + entry 面 1287-1290 行清单）在册，retention-with-evidence 注记如上——本 WI 关闭 = 该行移除 + 注记改写。
- **消费面现状**：playground xlang 页（`apps/playground/src/pages/xlang-debug-page.tsx:16`）**直接** import `@nop-chaos/flux-xlang-debug` 并自建 registry，不依赖 flux-bundle 缺省注册；`ai`/`graph` 族早已是「host 按需注册」先例（owner doc `docs/architecture/flux-runtime-module-boundaries.md:587`）。owner doc:587 现记「10 renderer families … hosts … get mobile, scheduling, 3d, and xlang-debug-editor renderers by default」——解绑后须同步改写；`scripts/__tests__/check-owner-doc-semantics.test.ts` 以 registerDefaultFluxRenderers 调用数对账 owner doc 族数。
- **README 契约面现状（解绑要退役的承诺面）**：`packages/flux-bundle/README.md:17-18,23` 记载 chunk 布局含 `xlang-debug-editor-*.js` 及其 fence 守卫说明；README:29 起专节承诺「The default stack registers the `xlang-debug-editor` renderer type」并给出 host usage（schema 字段契约、ws/fetcher 前置）。这是**具名的缺省注册契约承诺**——本 WI 将其退役属于 **contract-face change**，理由与披露见 Phase 1 Decision；不得以「从未承诺」淡化。
- **A/B harness 在役**：`scripts/__tests__/e2e-legacy-flux-bundle-built-dist.harness.test.ts`（vitest scripts 面，`pnpm test:scripts` 执行）自持全链：`pnpm --filter @nop-chaos/flux build` → vite 构建消费页 → 自孵化静态服务 → flux-test-server `launchBrowser` CDP 真浏览器加载断言。**prereq（诚实声明）**：终态断言需真 Chrome（flux-test-server launcher）；Chrome 缺失时构建段（WI11 的红点 `Rolldown failed to resolve import "zustand/vanilla"`）仍可独立验证，浏览器段红须如实记 scoped 而非谎报绿。本 harness 即 WI11 A/B 证据的同一执行体，无需 e2e dev server。
- **基线**：分支 `smk-followups`；WI11 已移除 flux-runtime 的 zustand deps+peer（本 WI 不回头）；根 workspace 其它 zustand importer（flux-renderers-graph / spreadsheet-core / report-designer-core / word-editor-core / flux-xlang-debug）不在本 bundle dist 面，范围外保留。

## Goals

- flux-xlang-debug editor chunk 从 flux-bundle dist 彻底解绑（裁决方案落地，见 Phase 1 Decision），flux-bundle 缺省注册栈不再含 xlang-debug-editor，host 需要时按需注册（与 ai/graph 同型）。
- flux-bundle dist 零 zustand 运行时 import（xlang 面 + scheduling 面双清）→ 移除 flux-bundle 的 zustand peer + devDep + vite external 正则 + manifest 测试断言。
- `check-flux-bundle-pack` fence 与 knip baseline 随新事实调整：xlang stem 断言删除、zustand peer 必含项删除、knip `flux-bundle/package.json#zustand` 行移除（note reopening 关闭）。
- A/B 门：e2e-legacy built-dist harness 改前绿（A）→ 改后绿（B），零回归。

## Non-Goals

- 不迁移根 workspace 其它 zustand importer（graph/spreadsheet-core/report-designer-core/word-editor-core/flux-xlang-debug 自身）——不在 flux-bundle dist 面。
- 不退役 `useSyncExternalStoreWithSelector` fork、不触碰 flux-bundle `use-sync-external-store-shim.ts`（WI5 轨道，与 zustand 无依赖关系，WI11 D3 已裁）。
- 不改 kernel 冻结契约、不新增 shim/开关/dual-write（roadmap Cross-Cutting）。
- 不改 flux-xlang-debug 包自身实现（其 zustand 依赖保留——它只是不再被 flux-bundle 打包）。

## Task Route

- Type: `architecture change`（bundle 公开面收窄：缺省注册栈 10 族 → 9 族 + peer 移除）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`（§587 bundle face 段）、`docs/architecture/state-management-kernel.md` §4 zustand 依赖面段（WI11 改写处复核）
- Skill Selection Basis: `git`（worktree 纪律）按需；无其它适用 skill

## Infrastructure And Config Prereqs

- harness 终态断言需真 Chrome（flux-test-server launcher 直用）；无外部 e2e server 依赖（自孵化自清理）。Chrome 不可达时按 Current Baseline 的 scoped 申报处理。
- `pnpm install` 需 npm registry 可达（peer/devDep 移除后落 lockfile）。
- 无数据迁移。

### verify 键绑定

| frontmatter key          | 真实命令                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| `build-flux-bundle`      | `pnpm --filter @nop-chaos/flux build`                                         |
| `check-flux-bundle-pack` | `node scripts/check-flux-bundle-pack.mjs`（即 `pnpm check:flux-bundle-pack`） |
| `harness-built-dist`     | `pnpm test:scripts -- e2e-legacy-flux-bundle-built-dist.harness`              |
| `test-scripts`           | `pnpm test:scripts`                                                           |
| `knip-baseline`          | `pnpm check:knip-baseline`                                                    |

## Test Strategy

- Tier: **Should have tests**（行为/bundling 变更：公开面收窄 + fence 语义调整；非 auth/核心回归路径，不适用 Must automate）。
- Parity 门：scheduling 既有套件（gantt-store / barcode 套件）与 flux-bundle manifest/registry 契约测试**零修改绿**（结构归一 WI 口径；`xlang-debug-editor` 断言翻转为 `false` 是唯一显式修改的回归钉，随本变更落地）。
- 新增回归钉：fence 套件随新 fence 语义更新（`check-flux-bundle-pack.test.ts`）；dist zustand import 扫描作为 Proof 命令（lesson 41 要求，非持久化测试）。

## Phase 1 — A/B 基线与解绑方案裁决

Targets: `scripts/__tests__/e2e-legacy-flux-bundle-built-dist.harness.test.ts`（只跑不改）、`docs/logs/`
Skill: none

- [x] Proof: 改前 A 侧基线——`pnpm test:scripts -- e2e-legacy-flux-bundle-built-dist.harness` 全绿落账（含 `pnpm --filter @nop-chaos/flux build` 构建段）；同时 `grep -n "zustand" packages/flux-bundle/dist/*.js` 记录改前 zustand import 面（xlang chunk + scheduling chunk 两处），作为 B 侧对照。
- [x] Decision: **解绑方案三选一 = host 按需加载（host-registered on demand）**——flux-bundle 移除 `@nop-chaos/flux-xlang-debug` import/re-export/缺省注册 + devDep，包从 dist 消失；host 需要 xlang-debug-editor 时自装包并调用 `registerXlangDebugEditorRenderers(registry)`。Alternatives：①独立 chunk（现状）——chunk 仍在 dist、zustand 仍需 host-owned external，peer 移除子句依旧不可满足，被 WI11 证据否定；②独立入口（flux-bundle 第二 vite lib entry 如 `dist/xlang-debug.js`）——产物仍捆在同一 tarball、zustand import 仍在包面，peer 仍不可移除，且把范围外子系统固化进 facade 公开面，违背解绑语义。Residual risk：**这是对具名契约承诺的退役（contract-face change）**——`packages/flux-bundle/README.md:29` 明文承诺「The default stack registers the `xlang-debug-editor` renderer type」，存量 host 若依赖该 README 契约升级即破。退役理由：范围外子系统（debug 工具面）不应固化进 facade 公开面，usage/schema 字段契约不变、仅注册责任移交 host（ai/graph 先例语义）；README 同步改写 + owner doc 收口 + 本条记录构成完整变更披露。
- [x] Decision: **scheduling zustand 面迁移机制 = 包内自持最小 store 工厂**——`gantt-store.ts` 与 `barcode-queue-utils.ts` 的 `createStore`（zustand vanilla getState/setState/subscribe 面）替换为 `flux-renderers-scheduling` 包内极简实现（~30 行，无外部依赖），消费测试零修改绿为 parity 门。Alternatives：①迁移到 flux-runtime kernel/watch 契约——语义重、改动面大于本 WI 的 bundle 解绑靶心，且 WI5/WI6 轨道才是 store 轨归属；②保留 zustand 并维持 peer——直接违背本 WI deliverable「flux-bundle 零 zustand」。Residual risk：包内私有 store 原语与 kernel 形态并存（非兼容层、非 shim：无 zustand API 面残留），若未来要统一到 kernel 由后续 store 轨 WI 承接。
- [x] Proof: 两项 Decision 与 A 侧证据落 `docs/logs/2026/12-26.md`（decision-bearing 条目）。

Exit Criteria:

- [x] A 侧 harness 绿 + 改前 zustand dist 面清单落账。
- [x] 两项 Decision（含 alternatives + residual risk）成文于本计划。

## Phase 2 — scheduling 双文件去 zustand

Targets: `packages/flux-renderers-scheduling/src/gantt/gantt-store.ts`、`packages/flux-renderers-scheduling/src/barcode-input/utils/barcode-queue-utils.ts`、`packages/flux-renderers-scheduling/package.json`
Skill: none

- [x] Fix: 以 Phase 1 裁定的包内最小 store 工厂替换两文件的 `zustand/vanilla` import；`packages/flux-renderers-scheduling/package.json` 移除 `zustand` dependency；`pnpm install` 落 lockfile。grep 实证 `packages/flux-renderers-scheduling/src` 零 zustand import（测试文件消费的是工厂返回的 store face，不 import zustand 方可保留；若测试直接 import zustand 则一并以包内工厂替换——零修改语义不变）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-renderers-scheduling test` 零修改绿（gantt-store 套件、barcode 套件）；`pnpm --filter @nop-chaos/flux-renderers-scheduling typecheck`、`lint` 绿。
- [x] Proof: `pnpm --filter @nop-chaos/flux build` 后 `grep -l "zustand" packages/flux-bundle/dist/*.js` 仅剩 xlang chunk（scheduling chunk 清零）。

Exit Criteria:

- [x] scheduling 包零 zustand、套件零修改绿。
- [x] No owner-doc update required（包内实现替换，无边界变更）。
- [x] `docs/logs/` 不需独立条目（Decision 已在 Phase 1 落账，此处仅执行）。

## Phase 3 — xlang 解绑 + peer/fence/knip 关账

Targets: `packages/flux-bundle/src/index.tsx`、`packages/flux-bundle/src/index.test.tsx`、`packages/flux-bundle/types/public-types.d.ts`、`packages/flux-bundle/vite.config.ts`、`packages/flux-bundle/package.json`、`packages/flux-bundle/README.md`、`scripts/check-flux-bundle-pack.mjs`、`scripts/__tests__/check-flux-bundle-pack.test.ts`、`scripts/baselines/knip-baseline.json`
Skill: none

- [x] Fix: flux-bundle 解绑 xlang——删 `index.tsx` 的 `@nop-chaos/flux-xlang-debug/definitions` import、re-export 与 `registerXlangDebugEditorRenderers(registry)` 调用；删 `types/public-types.d.ts` 的 xlang 相关注记/导出面（如有）；`package.json` 删 `@nop-chaos/flux-xlang-debug` devDep。
- [x] Fix: 移除 zustand 依赖面——`package.json` 删 peerDependencies 与 devDependencies 的 `zustand`；`vite.config.ts` `hostOwnedExternal` 删 `/^zustand(\/.*)?$/`；`index.test.tsx` peer 断言删 `zustand` 行、`registry.has('xlang-debug-editor')` 断言改为 `false`（解绑回归钉）。
- [x] Fix: `check-flux-bundle-pack.mjs` fence 调整——`expectedAsyncChunkStems` 删 `'xlang-debug-editor-'`、删除主 chunk xlang 头部泄漏守卫段、peer 必含清单删 `'zustand'`、WI11 retention 注释段改写为本 WI 关账事实；`check-flux-bundle-pack.test.ts` 的 `xlang-debug-editor-fixture` 用例随新 fence 语义更新。
- [x] Fix: `packages/flux-bundle/README.md` 同步契约面退役——chunk 布局清单删 `xlang-debug-editor-*.js` 条目与对应 fence 守卫段；「XLang online debug editor」专节改写：缺省注册承诺删除（contract-face change：范围外子系统退出 facade 公开面，usage/schema 字段契约不变、注册责任移交 host），host 用法改为「自装 `@nop-chaos/flux-xlang-debug` + `registerXlangDebugEditorRenderers(registry)`」片段。
- [x] Fix: knip reopening 关闭——`scripts/baselines/knip-baseline.json` 删 `packages/flux-bundle/package.json#zustand` 行，WI11 注记段改写（移除子句已由 followups WI4 兑现；hand-edit 遵 `09ed6e5b6` 先例，不 `--update-baselines`）。`check:knip-baseline` 零新增红。
- [x] Proof: `pnpm --filter @nop-chaos/flux build` + `grep -l "zustand" packages/flux-bundle/dist/*.js` 零命中（lesson 41 的 dist import 扫描要求）；`node scripts/check-flux-bundle-pack.mjs`（即 `pnpm check:flux-bundle-pack`）绿；`pnpm --filter @nop-chaos/flux test`（manifest/registry 契约）绿。
- [x] Proof: B 侧 harness——`pnpm test:scripts -- e2e-legacy-flux-bundle-built-dist.harness` 全绿（构建 + 真浏览器加载 6→5 族断言语义更新后）；与 Phase 1 A 侧构成 A/B 闭环。
- [x] Proof: README 与 live 对账——`packages/flux-bundle/README.md` 零 `xlang-debug-editor-*` chunk 承诺、零缺省注册表述；host 注册片段与解绑后用法一致。

Exit Criteria:

- [x] flux-bundle src + dist + manifest 三面零 zustand、零 xlang；peer 列表更新生效（pack 验证含 peer 检查）。
- [x] fence/knip 与新事实一致，零静默登记债。
- [x] `docs/logs/` 依赖：Phase 1 已落，若 fence 语义执行期再裁定则补条目。

## Phase 4 — owner doc 同步 + 全量门禁收口

Targets: `docs/architecture/flux-runtime-module-boundaries.md`、`docs/architecture/state-management-kernel.md`、`docs/logs/`
Skill: none

- [x] Fix: `flux-runtime-module-boundaries.md` §587 bundle face 段改写——缺省注册 10 族 → 9 族（xlang-debug-editor 移入 host-registered on demand 清单，与 ai/graph 并列；注明 followups WI4 解绑 + zustand peer 移除）；`state-management-kernel.md` §4 zustand 依赖面段把「flux-bundle 保留裁定」更新为已解绑关账（历史 plan/log 不改，仅 owner doc 前向更新）。
- [x] Proof: `pnpm check:owner-doc-semantics` 绿（registerDefaultFluxRenderers 调用数与 owner doc 族数对账）；`pnpm check:bundle-size` 绿（bundle 减负后预算应只降不升，若预算含绝对下限按实情登记）；`pnpm check:knip-baseline` 绿；`pnpm check:flux-bundle-pack` 绿。
- [x] Proof: 受影响包全门禁——`pnpm --filter @nop-chaos/flux typecheck && pnpm --filter @nop-chaos/flux lint`、`pnpm --filter @nop-chaos/flux-renderers-scheduling typecheck && lint`；`pnpm test:scripts`（harness + fence 套件）全绿。
- [x] Proof: `pnpm check` 全链——零新增红（knip/scanner/baseline 面的既有登记项逐项对账，本 WI 只减不增）；`pnpm --filter @nop-chaos/flux typecheck` 后 TS5097 登记债形态复核（WI11 基线 2×，不新增）。
- [x] Fix: `docs/logs/2026/12-26.md` 收口条目（A/B 证据、零 zustand 三面 grep 证据、fence/knip 关账、scoped 范围申报如有）；record-note 评估（bug note / lesson 是否需要）结论落同条目。

Exit Criteria:

- [x] owner doc 与 live 一致、门禁零新增红。
- [x] roadmap WI4 交付面（flux-bundle 零 zustand + 解绑方案落地 + harness 绿）三项均有仓库内证据。

## Execution

- Executor: wi4-executor

## Draft Review Record

- dispatch review #review-20261226-wi4-flux-bundle-unbind-xlang-debug-plan-2-3398b644 to wi4-reviewer
- 2026-12-26：iteration 2，共识 accepted #review-20261226-wi4-flux-bundle-unbind-xlang-debug-plan-2-3398b644
  - 独立评审（wi4-reviewer，非起草者）。iteration 1 裁定 blocking 4 项（README 契约面遗漏、「从未承诺」残余风险表述失实、receipt 区段缺失、WI11 引用非逐字 + verify 键未绑定 + Test Strategy 缺失），本轮逐项复核均已如实解决：README 已入 Current Baseline（具名契约承诺 + contract-face change 定性）与 Phase 3 Targets/Fix/Proof；5 个 receipt 区段齐备；L15 引用为 WI11 计划 L173 干净逐字摘录（log 变体另具名）；verify 五键绑定真实命令；Test Strategy 分层 + 零修改 parity 门（xlang 断言翻转唯一显式钉）。实勘复核（dist 双 zustand chunk、peer/fence/harness/external、playground 自注册、owner doc 先例、scheduling 双文件 zustand import）与 iteration 1 一致，无回归。裁定 accepted，draft→active。

## Verification

- payload 64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3

- pass build-flux-bundle runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm --filter @nop-chaos/flux build`（A 侧经 harness 构建段、Phase 2/3 复建、Phase 4 终态复建均 exit 0）
- pass check-flux-bundle-pack runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `node scripts/check-flux-bundle-pack.mjs`（fence 新语义生效，tarball 校验含 peer 检查）
- pass harness-built-dist runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - A 侧改前 + B 侧改后 `pnpm test:scripts -- e2e-legacy-flux-bundle-built-dist.harness` 均 exit 0（53 files / 436 passed | 2 skipped，含 harness 2 tests 真 Chrome 加载 ✓；文件名过滤未生效跑全套件，证据只增不减，见 docs/logs/2026/12-26.md WI4 条）
- pass test-scripts runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm test:scripts`（同上运行体）exit 0
- pass knip-baseline runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm check:knip-baseline`（zustand 行移除后零新增红；中间态 create-store.ts#VanillaStore 已以非导出消解）
- pass scheduling-suite runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm --filter @nop-chaos/flux-renderers-scheduling test`（gantt-store / barcode 套件零修改绿）+ typecheck/lint exit 0
- pass flux-bundle-suite runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm --filter @nop-chaos/flux test`（manifest/registry 契约，xlang 断言翻转 false 钉）+ typecheck/lint exit 0
- pass owner-doc-semantics runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm check:owner-doc-semantics`（bundle-face 9 族对账）+ `pnpm check:bundle-size` exit 0 within budget
- pass dist-zustand-scan runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `grep -c zustand packages/flux-bundle/dist/*.js` 零命中 + `ls dist | grep -i xlang` 零命中（lesson 41 dist import 扫描）
- pass pnpm-check runId-wi4-exec-20261226 exit=0 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3
  - `pnpm check` 全链零新增红（runId 同批，exit 见 docs/logs/2026/12-26.md WI4 条收口）

- payload 64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3 base=9b0d509c082a4e7ad0cdb6df26594de7f9cb4d6b paths=["docs/architecture/flux-runtime-module-boundaries.md","docs/architecture/state-management-kernel.md","docs/logs/2026/12-26.md","docs/plans/state-management-kernel-followups/2026-12-26-2000-1-wi4-flux-bundle-unbind-xlang-debug-plan.md","packages/flux-bundle/README.md","packages/flux-bundle/package.json","packages/flux-bundle/src/index.test.tsx","packages/flux-bundle/src/index.tsx","packages/flux-bundle/types/public-types.d.ts","packages/flux-bundle/vite.config.ts","packages/flux-renderers-scheduling/package.json","packages/flux-renderers-scheduling/src/barcode-input/utils/barcode-queue-utils.ts","packages/flux-renderers-scheduling/src/gantt/gantt-store.ts","packages/flux-renderers-scheduling/src/shared/create-store.ts","pnpm-lock.yaml","scripts/__tests__/check-flux-bundle-pack.test.ts","scripts/baselines/knip-baseline.json","scripts/check-flux-bundle-pack.mjs"]

## Closure

- dispatch audit #audit-20261226-wi4-flux-bundle-unbind-xlang-debug-plan-1-f13c8a92 to wi4-auditor
- accepted #audit-20261226-wi4-flux-bundle-unbind-xlang-debug-plan-1-f13c8a92 payload=64b33dd06fabf74d4b86f2760da09cbea2efd0a08880405fb43e119b9b7100c3 ownership=whole-files

## Deferred But Adjudicated
