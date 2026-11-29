# 2026-11-29 WT8 裁决冻结文件（草案 · DRAFT）

> status: **draft（模板起草于 WT7，2026-11-30）— 冻结归 WT8**。本文件是 roadmap §WT8 要求的「场景清单 + 三维 rubric + 美学评分表 + 程序化/人工合并规则」的**唯一落点单文件**（防两处 rubric 分叉；WT7 Phase 3 Decision 在案）。WT8 负责定稿冻结；冻结前本文件任何小节都可能被 WT8 改写。
> 输入材料：WT7 截屏包 `_tmp/wt7-shots/`（NN-scene 命名 + probes.json，dark+light 双态）+ TR8 harness `_tmp/flux-tr8-harness/`（同协议复测基座）。

## 1. 场景清单骨架（WT8 冻结时增删定稿）

WT7 已捕获场景（`_tmp/wt7-shots/`， flux viewer/console 面）：

| #     | scene                             | 双态       | 程序化 probes（probes.json 对应） |
| ----- | --------------------------------- | ---------- | --------------------------------- |
| 01-02 | console-runner                    | dark/light | token bg、color-scheme            |
| 03-04 | console-diagnostics（flake/趋势） | dark/light | flake inline style 审计           |
| 05    | viewer-summary                    | light      | summary counts                    |
| 06    | viewer-failed-list                | light      | filter 判别                       |
| 07    | viewer-spec-detail（错误 tab）    | light      | bg-muted 解析                     |
| 08    | viewer-trace                      | light      | trace honest 空态                 |
| 09    | viewer-command-tree               | light      | command node 计数                 |
| 10-11 | viewer-spec-detail / viewer-trace | dark       | bg-muted dark 值                  |
| 12-13 | viewer-history（趋势+flake 表）   | light/dark | trend 方向徽标                    |

WT8 冻结时须补的候选场景（草案备忘，非承诺）：语义卡（why 证据）——WT7 fabricated report 无 session why payload，未捕获（见 probes.json note）；probe 卡特写；窄视口形态；失败截图 artifact 面版式。TR8 侧 13 场景沿 harness 协议另册，不并入本清单。

## 2. 三维 rubric 预注册草案（roadmap §WT8 条款口径）

1. **功能维度**：同协议复测判别（TR8 harness 程序化结论，agent 可裁）。
2. **交互维度**：键盘导航/空态/加载态/过渡的程序化断言（WT7 已落 testid 与 DOM 断言，agent 可裁）。
3. **美学维度**：人工双盲评审（agent 不得自评；WT8 合闸人工门禁）。

## 3. 美学评分表模板（五维 × 1-5 锚点，草案）

评审对象：`_tmp/wt7-shots/` 对照组（Playwright 同场景截屏由 WT8 按 TR8 协议补齐后并列）。每维 1-5 分，锚点描述如下（1=差，3=及格线，5=优）：

| 维度                                   | 1 分锚                             | 3 分锚                    | 5 分锚                                                    |
| -------------------------------------- | ---------------------------------- | ------------------------- | --------------------------------------------------------- |
| 信息层级（摘要→列表→详情动线）         | 层级混乱，详情与摘要同权重堆叠     | 三级动线可辨但需滚动/寻找 | 摘要→列表→详情动线一眼可循，密度分级清晰                  |
| 清晰度（字号阶梯/对齐/留白）           | 字号混用、无对齐基线               | 阶梯存在但个别面板拥挤    | 统一 token 化阶梯，对齐与留白一致                         |
| 一致性（同语义同 token，两实现间）     | 同语义异色/异形（硬编码 hex 残留） | 大体一致，边角面板漂移    | 全量 token 化，dark/light 双态语义一致                    |
| 交互反馈（hover/focus/键盘焦点可见性） | 无可见反馈                         | 部分控件有反馈，焦点难辨  | :focus-visible 明晰，过渡克制不喧宾                       |
| 暗亮两态（对比度/可读性/色彩语义）     | 一态破版或对比不足                 | 双态可读但层次弱          | 双态完整，对比度与色彩语义（destructive/primary）两态保持 |

评分表使用规则（草案）：每场景每维打分；flux 与 Playwright 对照同表双列；单项 <3 记缺陷条目。

## 4. 程序化/人工合并规则（草案）

- 程序化面（功能/交互）exit 0 是美学评审的**前置门**：程序化红时 WT8 不进入美学评审。
- 美学裁决 = 人工双盲评审多数意见；agent 只产出材料（截屏包 + probes.json + 本表），不得代填美学分数。
- 合并规则草案：功能不满足 → 直接 fail（无论美学分）；美学总分（五维均值）flux ≥ 对照 且无单项 <3 → 「美学维度不劣于对照」结论；整体「全面超越」表述的解禁仍按 roadmap 诚实红线（WT8 裁决 × TR8 双盲门禁合取）。
- WT8 冻结动作清单（备忘）：确认/增删 §1 场景 → 定稿 §3 锚点 → 定稿 §4 合并阈值 → 状态行改 `frozen（WT8，日期）` 并回链 roadmap。
