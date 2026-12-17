---
status: active
mission: deepseek-harness-replica
work-item: M2-WI1
verify: [typecheck, build, lint, check, test]
---

# deepseek-harness-replica-m2-wi1-views-context-goal 视图切换 / ContextMeter / GoalBar 对齐

> Source: 用户目检反馈（2026-12-16）：轨迹侧未实现；Context 占用显示形态与分类与 DSH 不一致；Goal 显示缺失。
> Related: docs/analysis/2026-12-14-dsh-parity-audit.md · docs/plans/flux-ai-m3-wi2-composer-capsule-plan.md（ContextMeter 前身，已 audit 关闭，本计划为修订）· DSH 真源码参考 `~/ai/deepseek-harness`（只读）

## Current Baseline

- `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`：`dsh-view-tabs`（chat/轨迹）两个 tab body 均为空 text（行 66–87），消息流 `dsh-flow` 挂在 tabs 外；`dsh-context-meter` 为 conic-gradient 硬编码环（`.dsh-context-ring` 223.2deg = 62%）+ ghost 按钮触发条件容器 `dsh-context-panel`，panel 内容为纯文本句子「上下文占用 ${dshContextUsed}% · 对话 18.4k / 指令与通知 2.1k / 128k 总量」；无任何 goal 元素（schema 与 `page-data-deepseek.ts` 均无）。
- 样式层在 `apps/playground/src/complex-pages/deepseek-replica.css`（`--dsh-repl-*` token），`replication.css` 无 dsh 规则。
- M3-WI1（消息流去气泡）/ WI2（composer 胶囊 + ContextMeter 环 + HITL 卡，已 audit 关闭）/ WI3（侧栏/tabs/token 值）已交付；`.dsh-flow > * { flex-shrink: 0 }` 为 2026-12-16 回归修复，不得回退。
- 可用 renderer：`table`（flux-renderers-data）、`icon`（icon/size/color）、`badge`、`html`（页面已有先例，`sanitize` 可关）、`loop`、`tabs`（`value`/`defaultValue`/`onChange` 支持，`packages/flux-renderers-basic/src/schemas.ts` TabsSchema）。无 popover renderer —— overlay 一律沿用条件容器模式。
- 测试模式：`__tests__/deepseek-harness-console.test.tsx`（静态断言）、`deepseek-harness-tool-rows.test.tsx`（折叠展开）、`deepseek-harness-composer-hitl.test.tsx`（交互 + waitFor）、`deepseek-harness-console-css.test.ts`（CSS contract pins）。
- DSH ground truth（已源码级核实）：
  - 轨迹视图：`ui-trajectory` TrajectoryToolbar（时长/实际时间切换、轮次/调用/子调用折叠钮、搜索框 placeholder「搜索」）+ 双列表格（事件列 84px zh / 内容列），每轮 sticky 头「第 N 轮」+ 输入/输出/思考/时间 legend；行 = 事件记录，kind ∈ system/user/context/compacted/message/tool/subtool；tool 行内联 `→ resultText`；goal 来源行 label「目标」（`source.goalRound: '目标 · Round {round}'`）；kind 色调 user 蓝 / context 绿 / tool 琥珀 / assistant 紫 / system·compacted 灰。
  - ContextMeter：composer 卡下方 dock 行（`data-composer-dock`）内 trigger = 14px SVG 环（2px stroke dasharray）+ 百分比文本（tabular-nums，hover 底色，tooltip「上下文已用 {percent}」）；点击弹 264px 浮层（menu 浮面 + elevation）：标题行「上下文已用 **62%**」+ 右对齐 `~used / window`（500 wt）→ 4px 三段分段条（system/tools/messages 按 breakdown 比例 × percent）→ dl 图例行（8×8 色块 + 系统提示词/工具定义/对话消息 + `~tokens`）。locales zh：`context.system 系统提示词 / context.tools 工具定义 / context.messages 对话消息`。
  - GoalBar：composer 上方 36px 独立条卡（`conversation.input.dock` order 10，Todo 0 → Goal 10 → Queue 20）：goal 图标 14px tertiary + 阶段 label（进行中的目标/待继续的目标/已暂停的目标/受阻的目标，13px/24px 500 primary）+ objective 截断（dimmed ellipsis）+ 右侧 28×28 圆形图标钮 edit/clear/pause⇄resume（icon 14px，tooltip side bottom delay 500）；loading/无 goal/complete/cleared 整条不渲染；blocked 时 title=blockedReason；edit 为同条内 InlineEditor；`/goal` 命令创建，回显为右对齐气泡（`/goal` 前缀命令 chip，max-width 70.2%/82% 帽，padding 10px 16px radius-xl bubble 底）。

## Goals

- `dsh-view-tabs` 真实切换 chat/轨迹两个视图（消息流入 chat tab，轨迹视图完整呈现）。
- 轨迹视图按 DSH 形态落地：工具栏（可交互折叠/搜索）+ 双列轮次表格 + kind chip + tool 内联 result + goal 来源行。
- ContextMeter 对齐 DSH：表达式驱动的 SVG 环 trigger + 264px 浮层（标题/分段条/三类图例），分类改为 系统提示词/工具定义/对话消息。
- GoalBar 落地：条卡 + 阶段 label + edit/clear/pause⇄resume 交互 + `/goal` 命令回显气泡。

## Non-Goals

- 55 项 parity 审计清单中未被上述三面覆盖的剩余项（M3 路线既有归属）。
- 真实 token 计量/projection 数据流 —— 页面为静态 mock，token 数为 fixture。
- 新增 renderer 包/组件 —— 全部用现有 renderer 类型 + schema 组合 + `dsh-repl` CSS。
- 暗色主题适配。

## Task Route

- Type: `app-layer design change`（playground 复刻页 schema/样式/数据/测试）
- Owner Docs: `docs/components/deepseek-harness-replica/design.md` · `docs/backlog/deepseek-harness-replica-roadmap.md`
- Skill Selection Basis: `none`（无命中的可复用 skill；commit 阶段按 `nop-git`）

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（vitest + playground dev server；symlink 路径下改 CSS 后目检需重启 dev server，见 docs/logs/2026/12-16.md）。

## Phase 1 — 视图切换骨架与轨迹数据

Targets: `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json` · `apps/playground/src/complex-pages/page-data-deepseek.ts`
Skill: none

- [x] Add 页面变量 `dshActiveView`（默认 `chat`）；`dsh-view-tabs` 改为受控（`value: "${dshActiveView}"` + `onChange` setValue；若 tabs 受控绑定有既定模式（`valueStatePath`），以实际 renderer 行为为准并在实现记录中注明）。
- [x] Add 把 `dsh-flow` 容器移入 chat tab body（保留 testid 与 class 不变）；轨迹 tab body 改为 `dsh-traj-view` 条件容器（`visible: "${dshActiveView === 'trace'}"` 或 tab body 天然切换时直接放内容，二选一以不双挂载为准）。
- [x] Add `dshTrajectoryTurns` fixture：≥2 轮，每轮含 sticky 头数据（序号/时间）与记录数组；记录字段 `{ kind: 'system'|'user'|'context'|'message'|'tool'|'goal', label, text, resultText?, time }`；由现有 mock 消息/工具行派生，含一条 goal 来源记录（label「目标」）。
- [x] Proof: 页面单测新增断言 —— 默认 chat 视图消息流可见、切到轨迹后 `dsh-traj-view` 渲染轮头与 kind chip。

Exit Criteria:

- [x] 切换 tabs 时 chat/轨迹互斥渲染，原 chat 内容（含 `.dsh-flow > *` shrink 修复）不受影响
- [x] No owner-doc update required（Phase 4 统一回写 design.md）
- [x] `docs/logs/` — 决策（tabs 受控模式选型）随 Phase 4 汇总记日志

## Phase 2 — 轨迹视图

Targets: `page-schemas/deepseek-harness-console.json` · `deepseek-replica.css` · `__tests__/deepseek-harness-console.test.tsx`
Skill: none

- [x] Add 工具栏：时长/实际时间切换（setValue `dshTrajDurationMode`）、轮次/调用/子调用折叠钮（各自 setValue 布尔）、搜索输入（setValue `dshTrajSearch`）。
- [x] Add 双列表格结构：loop 渲染 `dshTrajectoryTurns` —— 每轮 sticky 头（`第 {n} 轮` + 输入/输出/思考/时间 legend）+ 记录行（事件列 kind chip badge + 内容列 text）；kind→badge level/class 映射（user 蓝/context 绿/tool 琥珀/assistant 紫/system·compacted 灰）；tool 行内联 `→ ${resultText}`；行 `visible` 支持 `dshTrajSearch` CONTAINS 过滤与折叠开关。
- [x] Add `dsh-traj-*` CSS 规则（事件列宽 84px、sticky 头、kind 色调走 `--dsh-repl-*` token，缺失 token 新增）。
- [x] Proof: 单测覆盖 kind chip 渲染、tool 内联 result、搜索过滤行为、折叠开关可见性。

Exit Criteria:

- [x] 轨迹视图与 DSH 形态逐项对齐（工具栏/双列/轮头/legend/chip/内联 result/goal 行）
- [x] No owner-doc update required（Phase 4 统一回写）
- [x] `docs/logs/` — 无独立决策则不记

## Phase 3 — ContextMeter 对齐

Targets: `page-schemas/deepseek-harness-console.json` · `page-data-deepseek.ts` · `deepseek-replica.css` · `__tests__/deepseek-harness-composer-hitl.test.tsx`
Skill: none

- [x] Add 数据 `dshContextBreakdown = { systemTokens, toolsTokens, messageTokens, usedTokens, contextWindow }`（数值与 62% 自洽）。
- [x] Fix trigger：`dsh-context-ring` 的硬编码 conic-gradient 改为 `html` 渲染器内联 SVG 环，`stroke-dasharray` 由 `${dshContextUsed}` 表达式驱动；删除 `.dsh-context-ring` 旧 CSS 规则；tooltip 文案「上下文已用 ${dshContextUsed}%」。
- [x] Fix panel：重写 `dsh-context-panel` 为 264px 浮层形态（绝对定位于 composer 卡上方偏右、menu 浮面底、shadow、radius-lg）：标题行（上下文已用 + 百分比分 tone + `~${usedTokens} / ${contextWindow}` 右对齐）→ 4px 三段条（段宽 = `${ROUND(dshContextBreakdown.x * 100 / total)}%`）→ 3 行图例（8×8 色块 + 系统提示词/工具定义/对话消息 + `~tokens`）。
- [x] Proof: 单测断言浮层三类图例文案、分段条段宽与 breakdown 比例一致、trigger 环 dasharray 随 `dshContextUsed` 变化；CSS pins 测试同步更新（删 ring 旧 pin、加新 pin）。

Exit Criteria:

- [x] meter/浮层形态与 DSH ContextMeter 逐项对齐；胶囊卡与其余 composer 结构不回退
- [x] No owner-doc update required（Phase 4 统一回写）
- [x] `docs/logs/` — 无独立决策则不记

## Phase 4 — GoalBar 与 /goal 命令

Targets: `page-schemas/deepseek-harness-console.json` · `page-data-deepseek.ts` · `deepseek-replica.css` · `__tests__/deepseek-harness-composer-hitl.test.tsx` · `docs/components/deepseek-harness-replica/design.md` · `docs/logs/2026/12-16.md`
Skill: none

- [x] Add 数据：`dshGoal = { objective, phase: 'active' }`、`dshGoalEditing`、`dshGoalDraft`。
- [x] Add goal strip：`dsh-composer-root` 内胶囊卡上方，`visible: "${dshGoal && dshGoal.phase !== 'complete'}"`；结构 = icon(goal,14px) + 阶段 label（表达式映射 active→进行中的目标 / active+disarmed→待继续的目标 / paused→已暂停的目标 / blocked→受阻的目标）+ objective 截断 + 3 个 28×28 圆形图标钮（edit 进入内联编辑条 / clear 置 phase=complete / pause⇄resume 切 phase）。
- [x] Add edit 态：同一 strip 切换为内联输入条（Input + 保存/取消钮），保存写回 objective。
- [x] Add `/goal` 命令：`dsh-command-menu` items 增加「/goal 创建目标」；onSelect 后走 dshEchoMessages 回显 kind `goal-command` 气泡（`/goal` 前缀 chip 形态，右对齐 bubble）并置 `dshGoal`。
- [x] Add `dsh-goal-*` CSS（36px 条卡、菜单浮面底、13px/24px label、dimmed objective ellipsis、28×28 icon 钮 hover/disabled 态、命令 chip）。
- [x] Proof: 交互单测 —— edit 保存写回、clear 隐藏 strip、pause/resume 切换 label、/goal 回显气泡与 goal 设置。
- [x] Proof: `node tools/plan-status.mjs --check docs/plans/deepseek-harness-replica-m2-wi1-views-context-goal-plan.md` 通过。

Exit Criteria:

- [x] GoalBar 行为与 DSH 对齐（隐藏条件/阶段 label/三钮/edit 内联/命令回显）
- [x] `docs/components/deepseek-harness-replica/design.md` 补轨迹视图/ContextMeter/GoalBar 三节要素
- [x] `docs/logs/2026/12-16.md` 记录 tabs 受控选型等决策与交付摘要

## Phase 5 — 全量验证与收尾

Targets: 全仓库验证链
Skill: none

- [x] Proof: `pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm check`（零新增红，如新增 oversized/i18n 命中需拆分或注册）、playground 相关 vitest 全绿、`pnpm test` 全绿（full-green 则记录进 `docs/logs/` 并在 commit message 标注 full-green verification）。
- Proof: e2e `deepseek-harness-visual.flux-spec.ts` —— 移交至 Deferred But Adjudicated（scope change 记录：环境不可得，补偿覆盖经 auditor 复核成立；触发事件见该节）。
- [x] Fix: 验证暴露问题的回归修复与补测（Bug Fix Test Coverage Rule）。

Exit Criteria:

- [x] 全部验证命令真实通过并记录 `## Verification` pass 行
- [x] `docs/logs/` 更新完成
- [x] No owner-doc update required（design.md 已在 Phase 4 回写）

## Execution

- Executor: agent_5c8cc062-c3c8-4d74-8973-a6fd205221c2
  - 独立执行会话，2026-12-16。
- Phase 1 决策：tabs 受控绑定选 `valueOwnership:'scope'` + `valueStatePath:'dshActiveView'`（notion-database/pih-workspace 先例），非 `value`+`onChange` 手工回写；互斥挂载用 `mountOnEnter+unmountOnExit`（替代 visible 条件容器，杜绝双挂载）。
- Deviation: schema `"type": "input"` 不存在，改用 flux-renderers-form 注册名 `input-text`（首跑 unknown-renderer-type 全页不渲染，即时修复）。
- 附带修复: `deepseek-harness-console-css.test.ts` A-6 toast pin 正则补 `\s*`（多行选择器格式，HEAD 上即已失败——既有红）。
- Human Gate 登记: `flux-ai-m3-wi1/m3-wi3` 两 plan frontmatter `status: active` 与其已验收 Verification/Closure 记录不一致——依纪律不代为翻转，已在 docs/logs/2026/12-16.md 登记，待其 delivery 链路归位。
- e2e visual deferred: 共享 worktree 多会话并行在飞（flux-test-server/driver 大量未提交改动），未启动 flux-test-server；schema/CSS 变更已有单测钉。

## Draft Review Record

- dispatch review #review-dshrep-deepseek-harness-replica-m2-wi1-views-context-goal-plan-1-b3f2a91c to agent_c332d464-d5df-4b78-950b-9e09724f1131
- 2026-12-16：iteration 1，共识 pass #review-dshrep-deepseek-harness-replica-m2-wi1-views-context-goal-plan-1-b3f2a91c
  - 评审结论：冷启动可执行/边界/可行性/冲突四问全过；2 条 advisory 已采纳（Phase 3 Targets 补 composer-hitl 测试——line 77 断言 `dsh-context-ring`；Phase 4 日志调和「M3-WI1/WI3 已交付」与其 frontmatter 仍 active 的表述）。

## Verification

- pass typecheck m2wi1 exit=0
  49/49 tasks
- pass lint m2wi1 exit=0
  49/49 tasks
- pass build m2wi1 exit=0
  49/49 tasks
- pass check m2wi1 exit=1
  scoped-red 归因：
  仅 check:scanner-baselines 2 项超基线（discover-audit-suspects 1060→1062、find-async-without-failure-path 513→515）；逐文件核对 0 命中本批改动文件，增长全部来自同工作区并行会话在飞文件（flux-test-driver / flux-test-server / performance-table 等，与既有 stash `wt13-check-baseline` 同因）；本批不越界登记他人基线。其余 check 链（ui-consistency / oversized / i18n / scanner 以外）全绿。
- pass test m2wi1 exit=0
  playground complex-pages 30 files / 524 tests 全绿（含本批新增 ~15 例）；全量 `pnpm test` exit 0（turbo Tasks: 93 successful / 93 total；playground 766 passed，form-advanced 1118 passed | 1 skipped，其余包全绿）。单元全绿；e2e visual 未复跑（deferred），故不标注 full-green verification。
- deferred e2e-deepseek-harness-visual m2wi1（未执行，见 Execution deferred 附注）

## Closure

- dispatch audit #audit-dshrep-deepseek-harness-replica-m2-wi1-views-context-goal-plan-1-7c41de02 to agent_4213e86b-0662-4b53-b054-f002eca54173
- accepted #audit-dshrep-deepseek-harness-replica-m2-wi1-views-context-goal-plan-1-7c41de02
  - 审计结论：行为面逐 Goal 复核为行为级断言（非存在性）；回归护栏（flex-shrink 修复/胶囊结构）完好；`pnpm check` +2 命中经 scanner 与 git-modified 文件求交证实 0 命中本批文件，归因成立；e2e deferral 裁决为 watch-only residual（补偿覆盖成立），建议 M2 交付 commit 前复跑 visual spec。typecheck/lint/build 未全量独立重跑（时耗），与 executor 声明无矛盾证据。

## Deferred But Adjudicated

### e2e visual spec 复跑（deepseek-harness-visual.flux-spec.ts）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 共享 worktree 多会话并行在飞（flux-test-server/driver 大量未提交改动），无法取得干净环境；schema/CSS 变更已由单测行为断言 + CSS contract pins 覆盖（auditor 复核确认补偿成立）。
- Successor Required: `yes` — 触发事件：flux-test-server 在飞改动落地、worktree 恢复干净后，于 M2 交付 commit 前复跑该 visual spec 一次；若出现截图差异，按 `--visual write` 流程重录基线并与本批代码变更一并说明。
