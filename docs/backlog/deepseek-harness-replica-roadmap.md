# DeepSeek Harness Replica Roadmap

Last updated: 2026-12-30（M1 + M2-WI1 全部 done；M2-WI2 富内容嵌入显示 done 2026-12-30 closure audit accepted）
Source docs: `docs/components/deepseek-harness-replica/design.md`（要素/操作/状态转换的唯一 owner doc）· 源 UI 基线 `~/ai/deepseek-harness` @ `bb6cdc3826`（v0.3.0-rc.1）

## Purpose

本文件是 DeepSeek Harness 会话界面 Flux JSON 复刻示例的分阶段索引与全局状态面（见 `docs/backlog/00-roadmap-authoring-guide.md`）。每个 work item 由一个独立执行 plan 交付；AI 按 planned 顺序取第一个 `todo` 项起草并执行 plan，closure audit 通过后回写 `done`。

## Phase Status

| Work Item                                                       | Status                                                                                                                                                        | Owner Doc                                                                   | Dependencies | Reuse                                                                                                            | Plan                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| M1-WI1 页面骨架与静态消息流                                     | done                                                                                                                                                          | design.md §1–2, §4                                                          | —            | `complex-pages` registry/schema-page 模式、`ai-chat`/`ai-bubble`/`ai-message-list`                               | `docs/plans/deepseek-harness-replica-m1-wi1-skeleton-plan.md`           |
| M1-WI2 嵌入式工具窗口与全消息类型                               | done                                                                                                                                                          | design.md §2.1–2.2                                                          | M1-WI1       | `ai-tool-call`、`collapse`、代码块/富文本、`flux-renderers-ai` message engine                                    | `docs/plans/deepseek-harness-replica-m1-wi2-tool-windows-plan.md`       |
| M1-WI3 Composer 操作面与 HITL 交互                              | done                                                                                                                                                          | design.md §2.3, §3                                                          | M1-WI2       | `ai-sender`/`ai-prompts`/`ai-tool-call`（HITL footer）、`ai-conversations`                                       | `docs/plans/deepseek-harness-replica-m1-wi3-composer-hitl-plan.md`      |
| M1-WI4 独立界面验收任务（截图检查）                             | done                                                                                                                                                          | design.md §6                                                                | M1-WI3       | flux-test-server kernel ft.screenshot 诊断通道、`*-visual.flux-spec.ts` 模式                                     | `docs/plans/deepseek-harness-replica-m1-wi4-visual-acceptance-plan.md`  |
| M2-WI1 视图切换/轨迹 + ContextMeter + GoalBar 对齐              | done（2026-12-16 closure audit accepted；交付 commit 待 worktree `check` 基线归位 + visual spec 复跑后执行）                                                  | design.md §2–3/§4a + DSH 源码 ground truth                                  | M1-WI4       | 现有 `tabs`/`loop`/`icon`/`badge`/`html` renderer + `dsh-repl` token 层                                          | `docs/plans/deepseek-harness-replica-m2-wi1-views-context-goal-plan.md` |
| M2-WI2 富内容嵌入显示（table/latex/mermaid/svg/html）+ 截图验证 | done（2026-12-30 closure audit accepted；verify exit=1 scoped-red 归因：HEAD 既有 nop-debugger ×2 + 并行在飞 playground cal/notion 契约 ×3，本批文件 0 命中） | design.md §2.1/§4b/§6 + `docs/components/flux-renderers-ai/design.md` §10.4 | M1-WI4       | ai-bubble markdown 管线（remark-gfm/remark-math/rehype-raw 已有）、`sanitizeHtml` allowSvg、mermaid 懒加载（新） | `docs/plans/deepseek-harness-replica-m2-wi2-rich-content-plan.md`       |

## Framework / Platform Reuse

- `complex-pages`：registry + `page-schemas/*.json` + host override 模式（`apps/playground/src/complex-pages/`）。
- `flux-renderers-ai` 全套绑定：`ai-chat`/`ai-message-list`/`ai-bubble`/`ai-sender`/`ai-conversations`/`ai-feedback`/`ai-prompts`/`ai-tool-call`/`ai-welcome`/`ai-attachments`，及框架无关 message engine + React adapter。
- e2e：`flux-test-server`（真实 Chrome + in-page kernel driver）截图/artifacts 通道 + 程序化断言（Playwright 已移除）。
- `@nop-chaos/ui` 组件基座（Tabs/Collapse/Tooltip/Badge/Progress 等）；`cn()`；Tailwind v4。

## Current Baseline

- harness v0.3.0-rc.1 UI 清单已冻结进 design.md（三栏框架、13 类消息 node、10 类嵌入式窗口、composer 全控件、9 条状态转换规则）。
- playground 已有 10 个 ai-\* 渲染器与多条 HITL/会话 demo 路由，但尚无 harness 形态（三栏 + 工具行 + 接管式 HITL + 回合折叠）的整页复刻。
- 缺口：工具行三态 mock 状态机、steering/回显生命周期、回合折叠策略、`--dsh-repl-*` token 映射层、独立 visual 验收 spec。

## Phase Details

### M1-WI1 页面骨架与静态消息流

交付：`deepseek-harness-console` 页面注册 + `--dsh-repl-*` 样式层 + 三栏框架（左会话列表/中消息流/右面板 tabs）+ 静态 mock 的 user/assistant/reasoning 消息渲染 + EmptyHero。验收：路由可达、typecheck/build/lint 绿、页面级单测。

### M1-WI2 嵌入式工具窗口与全消息类型

交付：tool-row 三态（preparing→start→result）mock 状态机；terminal/diff/read/search/web/code 六类展开体；model-retry/turn-error/inherited-history/steering/context/command 行；turn 折叠与 usage pills。验收：状态机单元测试 + 交互单测。

### M1-WI3 Composer 操作面与 HITL 交互

交付：Send/Stop/Continue 多态主按钮 + 提交三分支（普通/steering/queue）+ 本地回显生命周期；模型选择、计划开关、命令菜单、附件、ContextMeter；审批/问询接管 composer 的 Allow/Reject/记住选择。验收：状态转换单测覆盖 design.md §3 全部 9 条规则可达路径。

### M1-WI4 独立界面验收任务（截图检查）

交付：`tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` — 逐区域截图（框架/每类消息/每类工具行/composer 各态/HITL 接管/暗色预留）+ 程序化断言（locator/computed style/data-state）。截图产出到 `.gitignore` 的 artifacts 目录，绝不入库；pass/fail 仅以程序化断言为准。验收：spec 全绿 + 日志记录截图清单。

## Dependency Graph

```mermaid
flowchart LR
  WI1[M1-WI1 骨架+静态消息流] --> WI2[M1-WI2 工具窗口+全消息类型]
  WI2 --> WI3[M1-WI3 Composer+HITL]
  WI3 --> WI4[M1-WI4 独立界面验收]
```

## Cross-Cutting

- 样式对齐：全部视觉值经 `--dsh-repl-*` 变量层取自 harness token；禁止在 renderer 标记类上内联视觉样式（Renderer Styling Contract）。
- 截图纪律：artifacts 目录永不 `git add`；共享基线图放 `tests/e2e/__snapshots__/` 或 `_tmp/baselines/`。
- 文档回写：每 plan closure 时核对 design.md 是否需要 in-place 更新；roadmap 状态只由 closure audit 步骤改写。

## Rule

按 `docs/backlog/00-roadmap-authoring-guide.md` 执行：AI 依序取 `todo` 项起草 plan（`docs/age-guides/plan-authoring-and-execution.md` ledger 格式），独立 draft review 通过后转 `planned`，closure audit 通过后置 `done`。
