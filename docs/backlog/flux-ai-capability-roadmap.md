# flux-ai Capability Roadmap (M2)

Last updated: 2026-12-14
Source docs: `docs/components/flux-ai-design/design.md`（唯一设计 owner doc，DSH 源码机制对照）· 源基线 `~/ai/deepseek-harness` @ `bb6cdc3826`

## Purpose

flux-ai 组件族核心能力对齐 DeepSeek Harness 的执行索引（M2）。与 M1（deepseek-harness-replica-roadmap，样式适配层）分离：M2 改渲染器/引擎契约，work item 粒度 = 一个执行 plan。AI 依序取 `todo` 项起草 plan → 独立 review → 执行 → closure audit → 回写。

## Phase Status

| Work Item                                                                      | Status | Owner Doc            | Dependencies   | Reuse                                                    | Plan                                                      |
| ------------------------------------------------------------------------------ | ------ | -------------------- | -------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| M2-WI1 引擎语义补齐（stopped 元数据/preparing 态/排队钩子/子调用与中断合成）   | done   | design.md §2, §3, §4 | —              | engine plugin 词汇、abort 竞态守卫                       | `docs/plans/flux-ai-m2-wi1-engine-semantics-plan.md`      |
| M2-WI2 块投影与内联渲染                                                        | done   | design.md §1         | M2-WI1         | `resolveContentSlices`、`data-*` part 缝                 | `docs/plans/flux-ai-m2-wi2-block-projection-plan.md`      |
| M2-WI3 流式观感对齐 DSH（三重 rAF 合并 + TextShimmer + 段落级摘要 + 光标撤除） | done   | design.md §5, §2     | M2-WI2         | `safeMarkdownSlice`、既有 time-slice 节流                | `docs/plans/flux-ai-m2-wi3-streaming-cadence-plan.md`     |
| M2-WI4 tool 行框架/body slot + 结构化折叠摘要 + 有源状态行 + question 卡       | done   | design.md §3, §4, §6 | M2-WI2         | slot 声明载体 registry-renderer-bindings、data-part 匹配 | `docs/plans/flux-ai-m2-wi4-tool-body-status-rows-plan.md` |
| M2-WI5 截图落盘导出通道 + AI 截图验收 + e2e 保证套件                           | todo   | design.md §7         | M2-WI3, M2-WI4 | kernel ft.screenshot、deepseek-harness-visual spec       | —                                                         |

## Framework / Platform Reuse

- engine 既有：`combineDeltaData` 积累、`commitAssistant` 缓存索引、abort `finalizeAbortedRound`、plugin 钩子（`onTurnStart/onCompletionChunk/onError`）。
- 渲染器既有：`data-streaming`、markdown 流式节流+光标、reasoning 折叠+计时、HITL approval footer、`BubbleToolRendererMatch` 注册表、`data-*` part 渲染缝。
- 测试既有：engine 流式/abort 单测族、ai-\* flux-spec 族、mock connector（`apps/playground/src/ai/mock-ai-env.ts`）。

## Current Baseline

- M1 已交付 deepseek-harness-console 页面（样式适配层）与 visual 验收 spec；缺口已升级为 M2 范围：无 stopped 标记、无 preparing 态、tool 无 body slot、无块级交错、无状态行族、无截图落盘通道、markdown 全量重解析。
- DSH 机制契约已冻结进 design.md（流式积累/增量 markdown/工具三态/retry/HITL/分组折叠/持久化契约七节，含 file:line 证据）。

## Phase Details

### M2-WI1 引擎语义补齐

abort 写 `metadata.finishReason='stopped'`；tool `preparing` UI 态（首 delta 置、执行转 running）；运行中二次 send → 排队事件（`onQueuedSubmit` 插件钩子）；子调用 `parentToolCallId` + 中断合成 `Interrupted` 结果。验收：引擎单测（先红后绿）。

### M2-WI2 块投影与内联渲染

`src/engine/blocks.ts`：chunk 流 → append-only `AssistantBlock[]` 投影（text/reasoning/tool-call/data-part）；`ai-bubble` 按块序内联渲染（正文切片与工具区统一）。

### M2-WI3 流式观感对齐 DSH

DSH 实测无字符级 typewriter、无光标；观感=token 级 delta + 三重 rAF（≈50ms）合并发布 + TextShimmer（遮罩渐变扫动）+ reasoning 段落级摘要与右缘渐隐。本 WI 落：`scheduleCoalescedFlush` 合并器、撤除 `▍` 光标、TextShimmer 三用例、段落级摘要、`data-stopped` 冻结标记。mdast 冻结/尾分区（成本优化非观感）登记 Deferred。

### M2-WI4 工具呈现与有源状态行

`ToolCallRowFrame` 抽取 + `body` region（经 bindings 声明 slot）+ `resultSummary` 结构化摘要（新增字段，`result` 不动）；turn-error/max-tokens/inherited-history 三行（各有真实数据源）；`ai-chat.questionCard`（替换 composer）+ IME 安全 keymap 工具采纳三处内联实现。model-retry 行因无引擎词汇外移。

### M2-WI5 验收基建与收口

`FTS_EXPORT_SCREENSHOTS=1` 落盘导出；ai 能力 e2e 套件（mock connector 真流式驱动：stopped 冻结、preparing→running→result、块交错、行族、question 接管）；deepseek 页 + ai demos 截图导出 → AI 多模态逐张目检对照 DSH 参照 → 差异清单回灌修复。

## Dependency Graph

```mermaid
flowchart LR
  WI1[M2-WI1 引擎语义] --> WI2[M2-WI2 块投影+内联]
  WI2 --> WI3[M2-WI3 增量md+shimmer]
  WI2 --> WI4[M2-WI4 行族+body slot]
  WI3 --> WI5[M2-WI5 截图导出+AI目检+e2e]
  WI4 --> WI5
```

## Cross-Cutting

- 渲染器契约：新渲染器走 `RendererComponentProps`；不改 wire 契约（OpenAI 兼容 chunk 保留）。
- 验收纪律：AI 目检为补充证据，程序化断言门禁不降级；截图导出物永不入库。
- 完整 e2e 全绿受既有并行 WIP 红干扰时，沿用 M1-WI4 的 Recorded scope change 纪律（零新增红 + 归因记录）。

## Rule

按 `docs/backlog/00-roadmap-authoring-guide.md` 执行；本 roadmap 完成后做 completion bugs/lessons summary。
