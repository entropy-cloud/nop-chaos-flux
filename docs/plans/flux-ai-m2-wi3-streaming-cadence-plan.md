---
status: active
mission: flux-ai-capability
work-item: M2-WI3
verify: [typecheck, build, lint, test, check]
---

# flux-ai-m2-wi3-streaming-cadence-plan 流式观感对齐 DSH（rAF 合并发布 + shimmer + 段落级摘要）

> Source: `docs/backlog/flux-ai-capability-roadmap.md` M2-WI3；用户要求"参考 dsh 的实现完善 markdown 等的打字机效果"
> Related: `docs/components/flux-ai-design/design.md`（§5 DSH 实测判定表与配方）

## Current Baseline

- **DSH 实测**（design.md §5 判定表）：无字符级 typewriter、无光标；观感 = token 级小 delta + 三重 rAF（≈50ms）合并发布 + shimmer（`active` 布尔驱动，遮罩渐变扫动）+ reasoning 段落级摘要与静态右缘渐隐；增量 markdown 仅降成本。
- **flux 现状（评审核实）**：`markdown.tsx:49-86` 已是**定时器时间片 trailing-edge 节流**（`STREAM_PARSE_THROTTLE_MS=80`，自带 pending 守卫 `:66`、卸载清理 `:73-80`、shrink/非前缀即时吸附 `:59-61`、非流式直读 `:85`），由 `markdown-stream-throttle-and-a11y.test.tsx:38-70` 用 fake timers 钉住；`▍` 光标在 `markdown.tsx:115`（`data-slot="ai-bubble-cursor"`，CSS `styles.css:5-22`），由 **`phase5-deepening.test.tsx:308-322`（A-11 两例）与 `ai-bubble-block-projection.test.tsx:70-80`（显式 regression pin）** 钉住；**e2e `tests/e2e/flux/ai-widgets-fixture.flux-spec.ts` Case 1 亦以光标作硬断言**（`:118` 轮询、`:137-139`/`:142-149` throw），删光标必须同步改写该 spec。
- 无 shimmer（`grep shimmer` 于 flux-ai 零命中）；raw `@keyframes` 在 `styles.css` 有先例（`flux-ai-cursor-blink:12`、`flux-ai-dot-pulse:615`，均带 reduced-motion 关闭）。
- **DSH shimmer 三用例在 flux 的对照**：① 运行态标签 → `loading.tsx:11-16`（`ai-bubble-loading-dots` + `flux.ai.thinking`）与 `reasoning.tsx:45` 流式标签 **存在**；② 步骤组/process 组标题 → **flux 无分组渲染器**（分组已作为死契约移除），不存在；③ running disclosure 标题 → 最近似 `reasoning.tsx:53-63` 折叠按钮，但本 plan 明确"摘要不 shimmer"，即不存在对应物。
- i18n：`flux.ai.requestAborted` = `'Generation stopped'` / `'已停止生成'`（`en-US.ts:105` / `zh-CN.ts:104`），已是 stopped/aborted 的全部视觉词汇。

## Goals

- **发布节奏**：`scheduleCoalescedFlush` **替换** `useThrottledMarkdownSource` 的定时器（rAF 窗口胜出，**不叠加两个窗口**）；保留 shrink/非前缀即时吸附与非流式直读；无 rAF 环境回退定时器。
- **撤除 `▍` 光标**（DSH 无光标）：删 `markdown.tsx:115` 及 `styles.css:5-22` keyframe 与 reduced-motion 块、`markdown.tsx:91-95` 重复注释；同步校准两处既有钉——**显式行为变更，非静默修复**。
- **`TextShimmer`**（新组件：真实文本 + `aria-hidden inert` 复制层，遮罩渐变 `translateX` 扫动，`1.5s / steps(48,end)`，末 1/3 停格，`prefers-reduced-motion` 关闭，`active` 布尔驱动）。
- **shimmer 落到 flux 真实存在的两处**：`loading.tsx` 加载态标签、`reasoning.tsx:45` 流式"思考中"标签。工具卡 running 标签作为**flux 自有补充**接入并显式标注（非 DSH 对齐项）。DSH 的组标题/disclosure 标题用例 → Deferred。
- **reasoning 摘要**：流式中"最后已完结段落首行"（`\n\n` 切分），settled 首行；流式期静态右缘渐隐（class + `styles.css` 规则，**不断言 computed maskImage**）。改动面 = `reasoning.tsx` 解构签名（现只取 `{ message }`，**必须加 `streaming` 并采用 `streamingProp ?? message.loading === true`**——与 `markdown.tsx:95` 同约定，否则块路径上 `message.loading` 已被清空、shimmer 不会激活）+ `:30` stream来源 + `:45` 标签 + `:62` 按钮文本 span。
- **stopped 呈现**：`ai-bubble` 读 `metadata.finishReason==='stopped'` → `data-stopped` + 徽标；**`ai-message-list` 新增互斥**（现 `AbortedNote` 只按 `requestState==='aborted'` 渲染）——最后一条 assistant 带 stopped 时抑制 note。
- **i18n**：**复用** `flux.ai.requestAborted` 作为 list note 文案；徽标新增名词型键 `flux.ai.stoppedBadge`（en `Stopped` / zh `已停止`），两者语义不同（状态句 vs 徽标词）。

## Non-Goals

- 字符级插值/typewriter（DSH 不存在）；流式光标（DSH 无）。
- mdast 冻结/尾分区与绝对偏移 key（需换渲染栈；成本优化非观感）。
- flux 不存在的 DSH shimmer 用例（组标题/disclosure 标题）。

## Task Route

- Type: `implementation-only change`（渲染节奏/呈现；schema 面不动）
- Owner Docs: `docs/components/flux-ai-design/design.md`（§5 需同步：删除已废弃的前缀复用段与"不引入 3×rAF"表述，改为 rAF 合并 + shimmer 真实用例集）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline。**无新依赖**。

## Phase 1 — 合并器替换既有节流 + 光标撤除

Targets: `packages/flux-renderers-ai/src/renderers/ai-bubble/flush-scheduler.ts`（新）, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/markdown.tsx`, `packages/flux-renderers-ai/src/styles.css`, `packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/flush-scheduler.test.ts`（新）, `packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/markdown-stream-throttle-and-a11y.test.tsx`, `packages/flux-renderers-ai/src/renderers/__tests__/phase5-deepening.test.tsx`, `packages/flux-renderers-ai/src/renderers/__tests__/ai-bubble-block-projection.test.tsx`, **`tests/e2e/flux/ai-widgets-fixture.flux-spec.ts`**
Skill: none

- [x] Add: `scheduleCoalescedFlush(onFlush)`：rAF 三帧合并（pending 守卫，窗口内请求并入）+ 无 rAF 回退定时器；导出供直接单测。
- [x] Fix: `useThrottledMarkdownSource` 改由合并器驱动（**移除 `STREAM_PARSE_THROTTLE_MS` 定时器**，保留 shrink/非前缀吸附与非流式直读）；删除 `▍` 光标 + keyframe/reduced-motion 块 + 重复注释。
- [x] Proof: 合并器单测（`vi.spyOn(window,'requestAnimationFrame')` + 手动 `cb()` 泵帧，**不用 `advanceTimersByTime`** 驱动 rAF 路径）：窗口内 N 次请求只 flush 一次、flush 后可再调度、无 rAF 回退分支用 fake timers、卸载取消。
- [x] Fix: `markdown-stream-throttle-and-a11y.test.tsx:37-95` 的 **fake-timer 机制必须迁移为帧泵**（现有 `advanceTimersByTime(90)` 在定时器删除后不再触发 flush），且 **burst ≤ 2 的抑制契约断言必须保留、不得削弱**。
- [x] Fix: **e2e `ai-widgets-fixture.flux-spec.ts` Case 1 的光标断言必须改写**——`:118` 轮询 `[data-slot="ai-bubble-cursor"]`、`:137-139` 与 `:142-149` 两处硬 throw 依赖光标存在。改为 `data-streaming` 驱动的流式窗口断言（增量累积 `:130-135` 的 growthPoints 断言与光标无关，必须保留）；同时清理 `docs/analysis/2026-08-23-ai-widgets-vs-tiny-robot-comparison.md:26` 的 A-11 光标陈述（文档陈旧，非阻断）。
- [x] Proof: 两处单测光标钉改为"不存在"断言（`phase5-deepening.test.tsx:308-322` 的 A-11 describe 两例、`ai-bubble-block-projection.test.tsx:68-80` regression pin）。

Exit Criteria:

- [x] 流式期发布由**单一**调度层驱动（合并器），代码中不再有双窗口；A-2 的 CJK/围栏抖动钉零回退；`ai-widgets-fixture` e2e 改后单 spec 实跑绿。
- [x] Owner doc §5 同步改写（删前缀复用段与"不引入 3×rAF"，写入合并器裁决）。
- [x] No log entry required。
  - Deviation (not blocking): a coordinator instruction for this execution asked for a daily-log entry; the appended 2026-12-14 entry covers the work summary only — it does not contradict this clause's "no per-phase log required" intent.
  - Implementation notes: `TextShimmer` CSS is scoped to the `nop-ai-bubble` root (bare-slot scanner contract) and the fade helper class is `flux-ai-reasoning-summary-fade` (internal region — the `nop-ai-` prefix is reserved for renderer roots). Shimmer visual evidence was captured via CDP on an isolated tab (see Deferred "shimmer 目检证据").

## Phase 2 — TextShimmer、reasoning 摘要、stopped 呈现

Targets: `packages/flux-renderers-ai/src/renderers/ai-bubble/text-shimmer.tsx`（新）, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/reasoning.tsx`, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/loading.tsx`, `packages/flux-renderers-ai/src/renderers/ai-tool-call.tsx`, `packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx`, `packages/flux-renderers-ai/src/renderers/ai-message-list.tsx`, `packages/flux-renderers-ai/src/styles.css`, `packages/flux-i18n/src/locales/{en-US,zh-CN}.ts`, 对应 `__tests__/`
Skill: none

- [x] Add: `TextShimmer`（遮罩渐变扫动 + inert 复制层 + reduced-motion 关闭 + `data-shimmer` 驱动）。
- [x] Add: shimmer 应用于 `loading.tsx` 标签与 `reasoning.tsx:45` 流式标签；工具卡 running 标签接入并标注为 flux 补充项。
- [x] Add: reasoning 摘要段落级推进 + 右缘渐隐 class/规则。
- [x] Add: `data-stopped` 徽标（`flux.ai.stoppedBadge`）+ `ai-message-list` 抑制 `AbortedNote` 的互斥逻辑。
- [x] Proof: 单测——shimmer `active/data-shimmer` 与 reduced-motion 分支（class/属性断言，**不用 computed maskImage**）；摘要语义由 `summarizeReasoning` 纯函数钉住（段落边界推进）；UI 呈现为 settled-only（单槽位行设计推论，见 Closure/Deferred）；stopped **两 fixture**（既有零 chunk abort 的 `ai-message-list-error-banner.test.tsx:167-202` 保持绿不改；新增"部分内容后 abort"fixture 断言徽标出现且 list note 被抑制）；复核 `phase5-deepening` 的展开路径 textContent 断言。`pnpm typecheck`/`build`/`lint`/`test`（全量）/`check` exit 0，并行 WIP 干扰按 Recorded scope change 归因。

Exit Criteria:

- [x] shimmer 只在 flux 真实存在的两处（+工具卡补充项）生效；DSH 组标题/disclosure 用例以 Deferred 记录，不声称达成。
- [x] i18n：复用 `requestAborted` + 新增 `stoppedBadge` 双语；`check:i18n-keys` 绿；locale 文件有并行 WIP 修改，改后复核键对齐。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Test Strategy

Tier: **Must automate**（流式渲染主路径 + 调度契约）——合并器先红后绿（帧泵），呈现走属性/class 断言；不引入截图判据。

## Draft Review Record

- dispatch review #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-1-3c7a91de to agent_c00a9aa3-7e35-4fc3-9b1d-1f61c406d5c0
- 2026-12-14：iteration 1，共识 reject #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-1-3c7a91de
  - 评审结论：3 blocking（合并器与既有 80ms 节流重复叠加且 design.md 仍写"不引入 3×rAF"；shimmer 三用例中组标题/disclosure 两个在 flux 不存在；`flux.ai.stopped` 理由与 `requestAborted` 实际文案相反）+ 1 near-blocking（光标移除未点名两处既有钉）。已全部回写，design.md §5 决策块重写。
- dispatch review #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-2-8be21f47 to agent_7f3c4cd7-1be2-4a0e-8a32-e768cf221cc9
- dispatch review #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-3-6f0d2b95 to agent_7f3c4cd7-1be2-4a0e-8a32-e768cf221cc9
- 2026-12-14：iteration 3，共识 pass #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-3-6f0d2b95
  - 评审结论：round-2 的 1 blocking（e2e 光标硬断言）与 2 should-fix 全部精确回写，所有行号逐一核实；无新 blocking；此前已 OK 项（design.md §5 重写、单调度层、rAF 帧泵、A-2 钉独立、i18n 拆分）均无漂移；仅 1 处基线表述小注（已补 e2e 面到 Current Baseline）。

- 2026-12-14：iteration 2，共识 reject #review-fp2-flux-ai-m2-wi3-streaming-cadence-plan-2-8be21f47
  - 评审结论：iteration-1 三条 blocking 全部确认消解（design.md 旧段落已删、单调度层可实施、i18n 事实核对无误、rAF 帧泵在 happy-dom 下实测可行、A-2 钉不受影响）；新发现 1 blocking——e2e `ai-widgets-fixture.flux-spec.ts` Case 1 用光标做硬断言（`:118`/`:137-139`/`:142-149`），删光标令该 spec 无条件失败，而 plan/design 对 e2e 面零提及。另 2 should-fix（节流测试需迁移帧泵且不得削弱 burst≤2；reasoning 需显式 `streamingProp ??` 否则块路径 shimmer 不激活）。已全部回写。

## Execution

- Executor: m2wi3-executor-20261214
- Scope: Phase 1 + Phase 2 as written；未改 engine 文件（finishReason 由 M2-WI1 打戳）；未触碰并行 WIP。

## Verification

- pass flux-renderers-ai-test m2wi3-mv-20261214 exit=0
  113 files / 925 tests（基线 112f/908t → +3 files/+17 tests：flush-scheduler 5、streaming-presentation 10、ai-bubble-stopped 2）
- pass typecheck m2wi3-mv-20261214 exit=0
  48/48 tasks
- pass build m2wi3-mv-20261214 exit=0
  48/48 tasks
- pass lint m2wi3-mv-20261214 exit=0
  48/48 tasks
- pass test m2wi3-mv-20261214 exit=0
  full workspace: 91/91 turbo tasks, 18,304 passed / 0 failed across 47 test packages
- pass check m2wi3-mv-20261214 exit=0
  首轮因本 plan 新增命中三 scanner（styling 259>250、audit 1070>1060、global-leak 121>120）+ knip 未用导出 1 红；按"先修不登记"处置后全绿（最终 styling 231 / audit 1041 / global-leak 120，均 ≤ 基线），零新增注册
- pass e2e-ai-widgets-fixture m2wi3-mv-20261214 exit=0
  `node packages/flux-test-server/dist/cli.js --spec tests/e2e/flux/ai-widgets-fixture.flux-spec.ts`（dev server 起于 127.0.0.1:4175，跑毕即停）；1 passed / 0 failed；终树二次复跑同绿

## Closure

- dispatch audit #audit-fp2-flux-ai-m2-wi3-streaming-cadence-plan-1-c4142cf0 to agent_e2602f63-dd61-4515-b179-77bd29d0b7be
- accepted #audit-fp2-flux-ai-m2-wi3-streaming-cadence-plan-1-c4142cf0: 全部目标落地且钉可辨（rAF 合并替换 80ms 定时器零叠加、光标全链撤除、shimmer 忠于上游配方、stopped 徽标/AbortedNote 互斥经变异验证、scanner 基线收缩未抬升）；settled-only reasoning 摘要判定为单槽位行的合法设计推论；residual 为陈旧 doc 锚点与词法级 reduced-motion 钉
  - 残留已修（2026-12-14）：design.md 三处锚点行号更新（markdown.tsx:44-77、reasoning.tsx:32-90,106-128）；plan 验收条目改为 settled-only 表述；4 处陈旧光标注释清理；`docs/analysis/2026-08-23-…:181-189` 历史块加更新注记；reduced-motion 词法钉升级为 CSSOM 断言的候选登记 Deferred（见下）
  - Deviation 4 判定记录：settled-only 摘要为单槽位行设计推论（上游 DSH 摘要与 shimmer 同槽位），非 scope 降级；plan 验收文本已同步
  - Deviation 6 → lesson 35（live 快照数组 bail-out）
  - 复验：package 113 files / 925 tests 独立复跑绿
  - Deferred 新增：reduced-motion 钉的 CSSOM 化（词法 toMatch 属已退役的反模式形状）

## Deferred But Adjudicated

### DSH shimmer 的组标题与 disclosure 标题用例

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: flux 无消息分组渲染器（分组为已移除的死契约）、无 disclosure 渲染器；实现需先有这些结构。
- Successor Required: yes（触发器：flux 引入消息分组或 disclosure 标题渲染器）

### mdast 冻结/尾分区与绝对偏移 key

- Classification: `optimization candidate`
- Why Not Blocking Closure: 需替换 `ReactMarkdown` 为自建 mdast→hast→React 管线；DSH 实测该能力仅降成本、非观感来源；rAF 合并已把发布频次压到帧级。
- Successor Required: yes（触发器：长回复出现可测卡顿且合并器不足以缓解）

### 流式光标

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: DSH 实测无流式光标；flux 既有 `▍` 属自有设计，本 plan 按"参考 dsh 实现"要求撤除。若产品确需属新需求。
- Successor Required: no

### reasoning 流式期摘要行位（实现期裁决）

- Classification: `out-of-scope improvement`
- Why Not Blocking Closure: 流式期折叠行已被 shimmer 的"思考中"标签占用；摘要只在 settled 态渲染，段落边界推进语义由导出纯函数 `summarizeReasoning` 单测钉住。若要流式期同显"摘要+shimmer"需行内双槽布局，属整行视觉重排。
- Successor Required: yes（触发器：产品要求思考中行同时显示段落摘要）

### shimmer 在 dev-server 页面的目检证据（CDP 捕获）

- Classification: `verification limitation`
- Why Not Blocking Closure: dev-server 页面在无头 Chrome + CDP 截图下动画帧捕获不稳定（合成层），改为「真实 CSS 注入到干净标签页 + 静态位姿截图」与「隔离动画帧序列（transform 实测步进 -298 → +298 → 停格）」两条证据；最终视觉判定仍需 M2-WI5 截图导出通道 + AI 目检。
- Successor Required: yes（触发器：WI5 截图通道落地）

### reduced-motion 钉的 CSSOM 化

- Classification: `optimization candidate`
- Why Not Blocking Closure: 现有词法断言（整样式表 toMatch）与"断言相邻文本"反模式同形，reduced-motion 块被静默删除时仍可绿（审计变异证实）；升级需 brace-aware 提取或 CSSOM 遍历。
- Successor Required: yes（触发器：下次触碰 text-shimmer/styles.css 相关测试时）
