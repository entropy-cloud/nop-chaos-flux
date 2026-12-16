# DSH Visual Parity Roadmap (M3 样式对齐)

Last updated: 2026-12-15（M3 全部完成）
Source docs: `docs/analysis/2026-12-14-dsh-parity-audit.md`（四路独立核对总清单：P2×28 + P3×27）· `docs/components/deepseek-harness-replica/design.md`

## Purpose

按 2026-12-14 四路独立核对的 55 项视觉不匹配清单，把 deepseek-harness-console 页的样式层对齐到 DSH 实机观感。全部为样式/呈现层差距（CSS + 页面 schema 呈现形态），不触及 M2 已对齐的渲染器契约。每批修完走同一验收链：导出 PNG → AI 逐张目检 → 差异归零。

## Phase Status

| Work Item                                                                            | Status                                                                                                                                                          | Owner Doc      | Dependencies | Reuse                                        | Plan                                       |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------ | -------------------------------------------- | ------------------------------------------ |
| M3-WI1 消息流去气泡化 + 层级色调 + 工具行/回合条去卡片化                             | done（2026-12-15，closure audit accepted；plan flux-ai-m3-wi1-message-flow-parity-plan）                                                                        | audit A–D 清单 | —            | deepseek-replica.css、--dsh-repl-\* token 层 | flux-ai-m3-wi1-message-flow-parity-plan.md |
| M3-WI2 Composer 胶囊卡重构 + ContextMeter 环形 + Stop/Continue 发送位 + Toast 重定位 | done（2026-12-15，closure audit accepted；plan flux-ai-m3-wi2-composer-capsule-plan；Remember 落审批卡——question 卡无 remember 语义，裁决见 plan Deviations 3） | audit A 清单   | —            | ai-sender、ai-prompts、ai-question-card-slot | flux-ai-m3-wi2-composer-capsule-plan.md    |
| M3-WI3 会话列表结构化 + 面包屑/tabs + token 逐值 + P3 扫尾                           | done（2026-12-15，closure audit accepted；plan flux-ai-m3-wi3-session-list-tokens-plan；B-15/拖拽手柄/loading 数据源 Deferred 有裁决）                          | audit B/D 清单 | —            | 既有 ai-conversations / tabs 渲染器          | flux-ai-m3-wi3-session-list-tokens-plan.md |

## Framework / Platform Reuse

- `--dsh-repl-*` token 层（M1 建）、`deepseek-replica.css`、`deepseek-harness-console.json` 页面 schema。
- 既有渲染器：`ai-bubble`/`ai-tool-call`/`ai-sender`/`ai-prompts`/`ai-conversations`/`tabs`/`collapse`；`@nop-chaos/ui` 组件。
- 验收链：`FTS_EXPORT_SCREENSHOTS=1` 导出（M2-WI5 建）+ `deepseek-harness-visual.flux-spec.ts`。

## Current Baseline

- M2 已闭环（能力面与 DSH 机制对齐）；四路核对产出 55 项样式差距，全部登记在 audit 文档。
- 正面：TextShimmer 动画几何逐值一致；M2 能力真实呈现。

## Phase Details

### M3-WI1 消息流去气泡化 + 层级色调 + 工具行/回合条去卡片化（audit C 7P2 + B 色调 2P2 + D/P3 部分）

- assistant 全宽透明叙述文（去气泡/头像，14px/24px、16px 块距）；user 淡蓝 rgb(237,243,254)+深字、单表面 radius 20px、70.2% 帽
- 左栏灰底/中央白底反转修正；hairline rgba(0,0,0,0.12)；去多余 frame-top 描边
- 工具行 24px 无边框流线 + 展开体内联 IN/OUT 卡；回合条底 hairline 时长行；usage ghost pill；reasoning 24px 左对齐行
- exit 徽标中性胶囊+红点内联、仅失败态；diff-totals 内联 `+N -M`

### M3-WI2 Composer 胶囊卡重构（audit A 7P2 + A 7P3 + D shimmer 2P2）

- 单卡片（radius-panel + hairline + 软阴影）含文本+控制行；模型/计划无标签 chip；斜杠命令菜单化（非常驻 chips）
- ContextMeter 卡片下方小环+百分比；Stop 蓝色圆形发送位（同发送位切换）；Continue 发送位三角图标；steer 发送位 tooltip
- 审批卡警告条/StateDot/标题/代码块；Question 卡编号选项/选中高亮/分页器/Skip；Remember 入行内（落审批卡，plan Deviations 3 裁决）
- Toast 顶部居中深色横幅；去运行期焦点环；shimmer 色 0.3/0.45 + 聊天蓝 override

### M3-WI3 会话列表结构化 + 面包屑/tabs + token 逐值 + P3 扫尾（audit B 9P2+5P3 + D 5P3）

- 会话行：hover-only 操作、leading 状态点、10px 相对时间、workspace 分组头、选中 6% 灰圆角填充
- "+新建会话" 全宽 38px 条；左栏 280/右栏 45% + 拖拽手柄；面包屑链 + 视图 tabs；右栏顶部 strip tab；终端白底 13px
- error/warning 语义色逐值（rgb(236,19,19)/amber-500）；stopped 无边框 quiet tag；turn-error/max-tokens 两行式

## Dependency Graph

```mermaid
flowchart LR
  WI1[M3-WI1 消息流/色调/工具行] --> WI3[M3-WI3 会话列表+token 扫尾]
  WI2[M3-WI2 Composer 胶囊卡] --> WI3
```

## Cross-Cutting

- 验收链：每 WI 修完 → `FTS_EXPORT_SCREENSHOTS=1` 导出 → AI 逐张目检 → 差异归零；程序化断言不降级。
- 不改渲染器契约（M2 已对齐）；只动页面 CSS/schema 呈现。

## Rule

按 `docs/backlog/00-roadmap-authoring-guide.md` 执行；本 roadmap 完成后做 completion bugs/lessons summary。
