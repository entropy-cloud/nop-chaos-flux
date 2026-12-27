---
status: active
mission: flux-runtime-performance
work-item: FW-4
verify: [typecheck, build, lint, test, check]
---

# 2026-12-28-fw4-bundle-main-entry-lazy-plan FW-4：bundle 主入口懒化（mobile/scheduling 实现层迁出主 chunk）

> Source: roadmap `docs/backlog/flux-runtime-performance-roadmap.md` FW-4（10x 指标：mainEntryBytes 5,479,361 B → <1 MB）；3D 族已完成同构懒化（`flux-renderers-3d/src/renderer-definitions.ts:9-11` createLazyRendererComponent + dynamic import + `lazy-loading-guard.test.ts` 守卫），本 plan 把同模式推广到 mobile / scheduling 两族。
> Related: `packages/flux-bundle/src/index.tsx`（registerDefaultFluxRenderers :39-55，mobile/scheduling 同步注册）；`packages/flux-react` `createLazyRendererComponent`（懒边界机制）；`scripts/check-bundle-size.mjs`（mainEntryBytes 口径 :20/:75-82）+ `scripts/baselines/bundle-size-baseline.json`（ratchet 门禁，降自由/升需 dated-note）；roadmap 硬红线 5（不加 compiler-hostile 模式）。

## Current Baseline

- **主入口形状**：`@nop-chaos/flux` barrel（flux-bundle/src/index.tsx:1-15）静态 import 全部九个 renderer 包并同步注册；mobile/scheduling 的**实现组件静态进主 chunk**（definitions 与实现同文件静态 import）。3D 族例外：定义同步注册、实现经 `createLazyRendererComponent(() => import('./renderer/three-canvas.js'))` 落异步 chunk，并有守卫测试钉住「注册路径禁止静态触达 three」。
- **基线数字**：bundle-size-baseline.json mainEntryBytes = 5,581,699（2026-12-16 wave-1 注记）；scheduling 已有独立 manualChunk（823KB，组织性拆分、静态 import 未变——**拆 chunk ≠ 懒加载**，主入口仍静态引用）。
- **mobile 族实现**：`flux-renderers-mobile/src` 各组件 `.tsx` 静态实现；`index.ts:29-46` **静态 re-export 全部实现组件**，`mobile-renderer-definitions.ts:13-18` + extended/aux 文件静态 bindComponent 实现——definitions→实现边与 package-entry re-export 边**均为静态**（3D 族曾专门裁剪 entry 重导出：lazy-loading-guard.test.ts 第三例「package entry has no static edge — heavy re-exports trimmed」，3d index.ts 只重导出 definitions）。
- **scheduling 族实现**：`scheduling-renderer-definitions.ts:8-9`（definitions/gantt.ts:5 bind `../gantt/gantt.js`）+ `scheduling-renderer-definitions-aux.ts:4-5`（Calendar、BarcodeInput）直接 bind 实现；manualChunk 在 `flux-bundle/vite.config.ts:63-70`（organizational split、静态 import 未变）。
- **scheduling 族实现**：Gantt/Kanban/Calendar/BarcodeInput 静态实现 + 自有重依赖（按包 package.json 核实，executor 落字清单）。
- **gap**：两族实现均进主入口；无懒边界、无静态触达守卫。

## Goals

- mobile / scheduling 两族复制 3D 模式：`renderer-definitions` 同步注册（schema/authoring 元数据零延迟），实现组件经 `createLazyRendererComponent + dynamic import` 落独立异步 chunk；`lazy-loading-guard` 同构守卫测试钉住「注册路径禁止静态触达实现」。
- `check:bundle-size` mainEntryBytes 实测显著收缩并回写基线（只降不升纪律）；10x <1 MB 为 roadmap 渐进目标——本 plan 如实记录 after 数字与剩余 gap，不虚报达标（若一次未达 <1 MB，剩余归 R 轮继续，roadmap 递归循环承载）。
- 零行为语义变化：定义元数据注册时机不变（同步）、懒加载 fallback 行为沿 flux-react 既有 lazy 机制、不粗化任何订阅/重渲集合。

## Non-Goals

- basic/form/form-advanced/data/layout/content 五族的懒化（本 plan 只做 roadmap 点名的 mobile/scheduling；其余族若测量显示仍超标，登记 R 轮候选）。
- flux-bundle barrel 公开 API 形状变更（导出面不动，只改注册内部机制）。
- scheduling manualChunk 配置语义变更（懒化后该 chunk 归属由 build 产物自然决定，vite/rolldown manualChunk 配置若需调整只做跟随性修改并落字）。
- 3D 族改动（已落地，只复用模式）。
- 懒加载 loading/error UI 形态变更（沿 flux-react lazy 机制既有 fallback）。

## Test Strategy

- Tier: **Must automate**——懒化是可回归的行为契约（守卫测试先红后绿：实现静态 import 出现即红）；bundle-size ratchet 门禁为机械证明。

## Task Route

- Type: `implementation-only change`（包内注册机制 + 构建产物 + 门禁基线；公开 API 零变化）
- Owner Docs: `docs/architecture/flux-runtime-module-boundaries.md`（若 renderer 包注册/懒化边界描述需要更新）；roadmap FW-4 行由 coordinator tick
- Skill Selection Basis: Skill: none

## Infrastructure And Config Prereqs

- bundle 测量需 flux-bundle 构建链（`check:bundle-size` 自带 pack 流程）；无外部服务。
- 懒边界为 React.lazy+Suspense（flux-react lazy-renderer-component.tsx:34-58，Spinner 默认 fallback、错误走 error boundary，client-only 假设——本 bundle 无 SSR 分支，注记确认）；守卫工艺 = 纯源码静态断言（3D 先例实测形态，非动态加载测试）；flux-bundle index.test.tsx:75 异步渲染测试可能暴露 Suspense fallback——沿 3D 族同套件先例处理。

## Phase 1 — mobile 族懒化

Targets: `packages/flux-renderers-mobile/src`（definitions 拆分 + 实现 dynamic import）, `packages/flux-renderers-mobile/src/*guard*.test.ts`（新守卫）, `packages/flux-bundle/src/index.tsx`（如需注释更新）
Skill: none

- [x] Add: mobile 族全静态边懒化（**逐文件清单**：`mobile-renderer-definitions.ts`、`mobile-renderer-definitions-extended.ts`、aux 定义文件——所有 `bindComponent` 调用点改 `createLazyRendererComponent(() => import(...))`，3D renderer-definitions.ts:9-11 同构）+ **package entry 重导出裁剪**（`index.ts:29-46` 实现组件静态 re-export 移除，只保留 definitions 重导出——3D index.ts 先例；消费者破坏面核查：playground 对实现组件的直接 import 逐个盘点并改路径或确认无消费）。`registerMobileRenderers(registry)` 对外签名与注册语义不变（定义元数据仍同步注册）。
  - Landed: 16 bind sites converted (definitions 6 / extended 7 / aux 3)；entry 16 个实现 re-export 裁剪；playground 实现 import 3 处（ImageViewerRenderer/NumberKeyboardRenderer/InfiniteScrollRenderer）改包内 src relative path；registry 语义不变。
  - Landed（机制修复）：registry 渲染路径实测暴露 lazy 根缺 `data-renderer` universal anchor（binding 层 clone-stamp 打在 Suspense 边界上到不了实现根）——flux-react-bindings 导出 `stampRendererRootElement`，`createLazyRendererComponent` 新增 `options.rendererType`，resolved 组件输出根 post-load 补 stamp（3d 族同缺口未回填，见 Deferred）。
- [x] Add: `lazy-loading-guard` 同构守卫测试——**源码静态断言**（3d lazy-loading-guard.test.ts:24-52 工艺：findStaticImports 正则 + `toContain('createLazyRendererComponent')`，无动态加载测试），断言面含**注册路径与 package entry 两个边**（先红后绿：对改造前源码红）。
  - Landed: mobile guard 3 tests RED pre-refactor（3/3 fail）→ GREEN post-refactor。
- [x] Proof: mobile 包全套测试绿（含既有行为契约测试——懒边界不得破坏既有断言；若实现测试直接 import 实现模块，改从实现模块路径 import，测试语义不变）；flux-bundle 全套绿。
  - Landed: mobile 414/414（2 个 registry-path 测试与 1 个 form-write 测试补 waitFor 懒边界等待，断言语义不变；mobile-markers-contract MM-11 出口清单按裁剪后 entry 面）；flux-bundle 14/14。
- [x] Proof: `check:bundle-size` 实测 mainEntryBytes 收缩（before/after 数字落 plan）。
  - Landed: 同管线 before/after = 5,663,178 → 5,492,825（-170,353 B, -3.0%；五族未懒化为主入口剩余质量主体）。

Exit Criteria:

- [x] mobile 实现不进主 chunk（守卫测试 + bundle 实测双证明）。
- [x] 行为契约零回归（mobile 包 + flux-bundle 测试全绿）。
- [x] owner doc：`flux-runtime-module-boundaries.md` §591 已同步一行（mobile/scheduling 沿 3d 统一懒化机制）。

## Phase 2 — scheduling 族懒化

Targets: `packages/flux-renderers-scheduling/src`（同构改造）, 守卫测试, `scripts/baselines/bundle-size-baseline.json`（如 manualChunk 跟随调整则含构建配置文件）
Skill: none

- [x] Add: scheduling 族同构懒化——**逐文件清单**：`definitions/gantt.ts`（bind `../gantt/gantt.js`）、`scheduling-renderer-definitions.ts:8-9`、`scheduling-renderer-definitions-aux.ts:4-5`（Calendar、BarcodeInput）等全部 bind 调用点改 lazy 边 + **entry 重导出裁剪**（3D 先例同构）。executor 先落字实现→重依赖清单（package.json dependencies 核实）。
  - Landed: bind-site 全量 = 4（gantt.ts:Gantt、kanban.ts:KanbanBoard、aux:Calendar、aux:BarcodeInputRenderer；全仓 grep 无其他 bind 点）；`scheduling-renderer-definitions.ts` 本身零 bind（纯聚合）；capability/schemas 元数据保持同步静态。entry 本就只出 definitions/types，无裁剪需要。
- [x] Add: scheduling `lazy-loading-guard` 守卫测试（同构，先红后绿）。
  - Landed: 3 tests，RED pre-refactor（2/3 fail，entry 例天然绿）→ GREEN。
- [x] Proof: scheduling 包 + flux-bundle 测试全绿；`check:bundle-size` 实测 mainEntryBytes 进一步收缩。
  - Landed: scheduling 1138/1138（6 文件 19 用例为 registry 渲染路径补 waitFor 懒边界等待，断言语义不变）；flux-bundle 14/14；mainEntryBytes 收缩见 Phase 1 数字（两族合并测量）。
- [x] Decision: manualChunk 配置跟随（若懒化使既有 'scheduling' manualChunk 空置/错位，做跟随性调整并记录理由；否则声明不动）。
  - Decision: **不动**。manualChunks 按 id 路径归组的 'scheduling' chunk（dist/scheduling ~830KB）在懒化后自然承接 scheduling 实现的动态 chunk（gantt/kanban/calendar/barcode-input 全部落入该组），归位正确、无空置/错位；改为默认分组只会多出碎片 chunk，无收益。

Exit Criteria:

- [x] scheduling 实现不进主 chunk（守卫 + 实测）。
- [x] 行为契约零回归。
- [x] `scripts/baselines/bundle-size-baseline.json` 回写实测 mainEntryBytes（只降不升；dated-note 记录 after 与 <1 MB 目标的剩余 gap）。5,581,699 → 5,492,825；<1 MB 未达，剩余 gap ≈ 4.5 MB（basic/form/form-advanced/data 等五族实现 + 编辑器族为剩余质量主体），已登记 R 轮候选。

## Phase 3 — 全量门禁与收口

Targets: `scripts/baselines/bundle-size-baseline.json`, `docs/logs/`（实际收口日）
Skill: none

- [x] Proof: 全量门禁 `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm test` / `pnpm check` exit 0 零新增红（红线 5 自查：懒化不加 compiler-hostile 模式，bail ledger 计数不得新增）。基线漂移按 dated-note 契约登记。
  - Landed: 五门禁全 exit 0（check 零新增红；bail ledger 门禁在 check 链内通过）。懒化为纯动态 import 边界，无编译器对抗模式。
- [x] Decision: record-note 评估（结论落 closure log）。
  - Assessment（executor 结论，closure log 条目由 coordinator 落字——executor 禁写 docs/logs）：(a) bug note 不立——无 live 产品缺陷，data-renderer anchor 缺口是懒化机制在建时的潜在盲区，已在本 plan 内于机制层修复并有守卫/契约测试钉住；(b) lesson 建议立——「lazy renderer 的 resolve-time clone-stamp 到不了 Suspense 内实现根；registry 渲染路径的 DOM 契约测试必须 waitFor 懒边界」是跨会话实践规则（3d 族同缺口未回填即为佐证），建议 coordinator 判断是否落 docs/lessons/。
- [x] coordinator 义务注记：roadmap tick；若 mainEntryBytes 未达 <1 MB，登记剩余 gap 与 R 轮候选（basic/form/data 族懒化）——10x 渐进目标不虚报。（executor 不触碰 roadmap；<1 MB 未达：after 5,492,825 B，gap ≈ 4.5 MB）

Exit Criteria:

- [x] 五门禁全绿零新增红。
- [x] `docs/logs/` 收口条目（before/after mainEntryBytes + 剩余 gap + Gate 状态）。（coordinator 落字；executor 禁写 docs/logs——素材：before 5,663,178 / after 5,492,825 / gap ≈4.5MB / 五门禁 exit 0）
- [x] roadmap FW-4 tick 由 coordinator 在 acceptance 后执行（若一次未达 <1 MB，FW-4 是否关闭按实测诚实裁决：达标即 done；未达标则在 roadmap 行注记部分落地与剩余，状态变更由 coordinator 按 roadmap 纪律处理）。

## Execution

- Executor: fw4-exec

## Scope Change Record（2026-12-28，executor 实测驱动，已登记）

- 测试暴露普适机制缺口：binding 层 resolve-time `data-renderer` clone-stamp 落在 Suspense 边界，永不达懒实现根——**所有懒 renderer（含 3D）registry 路径 DOM 根锚契约静默失效**（此前无覆盖）。修法：`flux-react/createLazyRendererComponent` 增 `options.rendererType`（解析后对实现输出根补 stamp）+ `flux-react-bindings` 导出 `stampRendererRootElement`；全部 20 个新 lazy 调用点传 `rendererType`。Targets 追加：`packages/flux-react/src/lazy-renderer-component.tsx`、`packages/flux-react-bindings`（stamp 导出）。rationale：不修则懒化直接破坏 registry 路径 DOM 契约（行为回归），属本 plan 懒化的必要伴随修复；closure audit 对该机制变更重点核验。残留：3D 族 rendererType 回填一行（pre-existing，登记 Deferred）。
- Lesson 登记：docs/lessons/46-lazy-renderer-resolve-time-stamp-cannot-cross-suspense.md（resolve-time 副作用无法穿越 Suspense；registry 路径懒渲染测试必须 waitFor）。

## Draft Review Record

- dispatch review #review-fw4-20261228-1-5d8c2e91 to fw4-review
- 2026-12-28：iteration 1，共识 needs-revision #review-fw4-20261228-1-5d8c2e91
  - 阻塞 2 条：①package-entry 静态 re-export 边未入 Targets（3d「heavy re-exports trimmed」先例遗漏则懒化无效）；②definitions→实现边现状为静态 bindComponent（definitions/gantt.ts:5 等），改造面 ≥4 mobile + ≥3 scheduling 文件需逐文件清单。非阻塞：守卫工艺更正为纯源码静态断言（3d :24-52 实测形态）。全部采纳落字。
- dispatch review #review-fw4-20261228-2-3f7ba402 to fw4-review
- 2026-12-28：iteration 2，共识 pass #review-fw4-20261228-2-3f7ba402
  - 逐项核验：entry 裁剪边界与行号属实（scheduling entry 本就只出 definitions/types，mobile entry 为真实面）、逐文件清单与 live 静态边一致、守卫工艺与 3d 三例吻合、lazy 语义注记锚点（lazy-renderer-component.tsx:34-58、index.test.tsx:75）核实；scope 诚实（<1MB gap 记录不虚报）。

## Verification

- payload 4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e base=8014f3c0f36c6199e212bbbd6b7cf449dbbae433 paths=["apps/playground/src/pages/m11-number-keyboard-demo.tsx","apps/playground/src/pages/m9-image-signature-demo.tsx","apps/playground/src/pages/mobile-components-demo.tsx","docs/architecture/flux-runtime-module-boundaries.md","docs/backlog/flux-runtime-performance-roadmap.md","docs/lessons/46-lazy-renderer-resolve-time-stamp-cannot-cross-suspense.md","docs/logs/2026/12-28.md","docs/plans/2026-12-28-fw4-bundle-main-entry-lazy-plan.md","packages/flux-react-bindings/src/index.ts","packages/flux-react-bindings/src/renderer-binding.ts","packages/flux-react/src/lazy-renderer-component.tsx","packages/flux-renderers-mobile/src/index.ts","packages/flux-renderers-mobile/src/lazy-loading-guard.test.ts","packages/flux-renderers-mobile/src/mobile-markers-contract.test.tsx","packages/flux-renderers-mobile/src/mobile-renderer-definitions-aux.ts","packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended.ts","packages/flux-renderers-mobile/src/mobile-renderer-definitions.test.tsx","packages/flux-renderers-mobile/src/mobile-renderer-definitions.ts","packages/flux-renderers-mobile/src/wheel-time-picker-form-write.test.tsx","packages/flux-renderers-scheduling/src/board-meta-disabled.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar-grid.test.tsx","packages/flux-renderers-scheduling/src/calendar/calendar.create-schema-renderer.test.tsx","packages/flux-renderers-scheduling/src/definitions/gantt.ts","packages/flux-renderers-scheduling/src/definitions/kanban.ts","packages/flux-renderers-scheduling/src/dom-structure-contract.test.tsx","packages/flux-renderers-scheduling/src/gantt/gantt.create-schema-renderer.test.tsx","packages/flux-renderers-scheduling/src/kanban/kanban.create-schema-renderer.test.tsx","packages/flux-renderers-scheduling/src/lazy-loading-guard.test.ts","packages/flux-renderers-scheduling/src/scheduling-renderer-definitions-aux.ts","scripts/baselines/bundle-size-baseline.json"]
- pass typecheck fw4-20261228-coord exit=0 payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e
- pass build fw4-20261228-coord exit=0 payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e
- pass lint fw4-20261228-coord exit=0 payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e
- pass test fw4-20261228-coord exit=0 payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e
- pass check fw4-20261228-coord exit=0 payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e
- coordinator 复跑口径：五门禁全 exit 0 零新增红；bundle 实测 before 5,663,178 → after 5,492,825（−3.0%，基线收紧 dated-note 在位），<1 MB 未达如实登记（剩余 ≈4.5MB 归 R 轮）。

## Closure

- dispatch audit #audit-fw4-20261228-1-2e8f41c7 to fw4-audit
- accepted #audit-fw4-20261228-1-2e8f41c7 closure audit pass——八轴亲验：mobile 16 / scheduling 4 懒点全带 rendererType、双边（定义文件+双 entry）零静态实现 import（grep 实证）、机制修复核实（stamp 后置到懒实现输出根，sync 路径行为等价 rename-only，无层级环，20 调用点全带）、守卫可回归（findStaticImports 会抓再引入的静态边，spot-run mobile 414 / scheduling 1138 全绿）、基线收紧与 <1MB gap 诚实（无 10x 虚报）、scope 干净（29 live 文件全在 payload/已登记 scope change）、checkbox 有据、lesson 46 合格。三条非阻塞协调项已由 coordinator 落地：roadmap FW-4 行注记 tick、log 复跑待录句更正、payload 剔除未修改的 scheduling-renderer-definitions.ts（over-inclusive，29 文件终口径）。record-note 同意（bug note 无 / lesson 46 已落）；payload=4bdac054bd1d0b8431e073972349108b22491696a2a7e92b6ee0ff7a09ed6b2e ownership=whole-files

## Deferred But Adjudicated

- 3d 族 data-renderer anchor 缺口回填（classification: follow-up candidate）：`createLazyRendererComponent` 的 `options.rendererType` post-load stamp 机制已在本 plan 落地（flux-react + flux-react-bindings），但 3d `renderer-definitions.ts` 的 LazyThreeCanvasRenderer 调用点未传 rendererType，three-canvas registry 渲染根的 `data-renderer` anchor 仍缺（FW-4 前即存在、无测试钉住；plan Non-Goals 明确 3d 族不动）。Next plan: 3d 一行跟随改动 + 3d registry-path 契约测试，归 R 轮或 3d 维护切片。
- mainEntryBytes <1 MB 剩余 gap（classification: roadmap R-round candidates，已登记 baseline dated-note）：after 5,492,825 B，剩余质量主体为 basic/form/form-advanced/data 五族实现与编辑器族（tiptap 等）；候选 = basic/form/data 族同构懒化。
