# 2026-11-29 WT8 裁决冻结文件

> status: **frozen（WT8，2026-11-30）**。本文件是 roadmap §WT8 要求的「场景清单 + 三维 rubric + 美学评分表 + 程序化/人工合并规则」的**唯一落点单文件**（防两处 rubric 分叉；WT7 Phase 3 Decision 在案）。WT8 于 2026-11-30 定稿冻结；**冻结后本文件只读——任何改动须开新 plan**（TR7 冻结纪律）。roadmap §WT8 翻面回链在人工裁决完成后由 Phase 3 一并落（回链延迟非遗漏：status 翻面 = 人工门禁合取，见 §4）。
> 输入材料：WT7 截屏包 `_tmp/wt7-shots/`（01–13，dark+light 双态 + probes.json）+ TR8 harness `_tmp/flux-tr8-harness/`（S4 真实 run 报告供 scene 14；同协议复测基座）+ WT6 探针冒烟（probe panel 供 scene 15）+ Playwright 对照包 `_tmp/wt8-verdict/shots/pw/`（WT8 复测轮产出）。

## 1. 场景清单终稿（frozen，冻结后不得临场增删）

对照侧形态 Decision（WT8 定稿）：**评分表双列为 flux vs Playwright**——同为静态 HTML 报告形态，同 form-factor 可比；Cypress App runner 为交互式运行时形态，form-factor 不同不入评分双列。按 roadmap §WT8「三侧截屏对照包」字面要求，下表保留 **Cypress 第三列参考索引**（TR8 harness 既有 cy 截图/产物按 scene 列文件索引）：cy 列**仅参考不评分**——不入五维均值对照基线，故美学裁决口径仍为 flux vs PW 双列；三侧材料齐备且可比性约束如实落文，无 horizon 裁剪。

| #   | scene                             | flux 侧索引（`_tmp/wt7-shots/`）                                                                                                                                                                       | PW 对照索引（`_tmp/wt8-verdict/shots/pw/`）                                                | Cypress 第三列参考索引（TR8 harness，仅参考不评分）                                    | declared 不可比注记                                                                                 |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 01  | console-runner                    | `01-console-runner-dark.png`                                                                                                                                                                           | declared 缺席（PW 无 live runner 形态）                                                    | `cypress/out/s01/videos/*.mp4`（App runner 运行时录制）                                | 三侧均为运行时形态差异：flux console live、cy App runner、PW 静态报告；此 scene flux 独有报告外形态 |
| 02  | console-runner                    | `02-console-runner-light.png`                                                                                                                                                                          | declared 缺席（同上）                                                                      | 同 s01 视频索引                                                                        | 同上                                                                                                |
| 03  | console-diagnostics（flake 面板） | `03-console-diagnostics-dark.png`                                                                                                                                                                      | declared 缺席（PW 无 flake 面板；本地 flake 为 flux 独有面）                               | `cypress/out/s11/junit-run1–5.xml`（Cloud-only flake，本地仅 junit 序列）              | cy 本地 flake detection 为 Cloud gap（TR7 `cy-cloud-runs-face` declared）                           |
| 04  | console-diagnostics（趋势）       | `04-console-diagnostics-light.png`                                                                                                                                                                     | declared 缺席（PW 无 trend 面板）                                                          | `cypress/out/s12/junit-run1–5.xml`（时长序列）                                         | 同上，历史回看形态差异 declared                                                                     |
| 05  | viewer-summary                    | `05-viewer-summary-light.png`                                                                                                                                                                          | `05-summary.png`（PW HTML report 摘要页）                                                  | `cypress/out/s01/screenshots/*.png` + junit（失败定位动线起点）                        | cy 无静态摘要页（App runner），以失败截图+junit 为参考产物                                          |
| 06  | viewer-failed-list                | `06-viewer-failed-list-light.png`                                                                                                                                                                      | `06-failed-list.png`（Failed 过滤列表）                                                    | `cypress/out/s01–s04/screenshots/*.png`（逐场景失败截图）                              | cy 失败截图为被测页截图而非报告列表 UI，仅参考                                                      |
| 07  | viewer-spec-detail（错误 tab）    | `07-viewer-spec-detail-light.png`                                                                                                                                                                      | `07-failed-detail.png`（测试详情 error 区）                                                | `cypress/out/s01/videos/*.mp4` + junit `<failure>` 消息                                | cy 错误详情在 command log/视频/junit 消息内，无独立静态版面                                         |
| 08  | viewer-trace                      | `08-viewer-trace-light.png`                                                                                                                                                                            | `08-trace-viewer.png`（PW trace viewer）                                                   | declared 缺席（cy 无 trace viewer；`cypress/out/s01/videos/*.mp4` 为其时序参考产物）   | trace 形态差异 declared：flux trace viewer vs PW trace vs cy 视频                                   |
| 09  | viewer-command-tree               | `09-viewer-command-tree-light.png`                                                                                                                                                                     | declared 缺席（PW 无命令树；trace action list 为最近形态但不同构，不产伪对照）             | declared 缺席（cy command log 为运行时面板无静态产物）                                 | 命令树为 flux 白盒步骤树独有面（TR7 `flux-step-tree` 行）                                           |
| 10  | viewer-spec-detail                | `10-viewer-spec-detail-dark.png`                                                                                                                                                                       | `10-failed-detail-dark.png`（PW 暗色态详情；若无暗色态则 declared 缺席）                   | 同 s01 截图索引（cy 无暗态概念）                                                       | cy App runner 主题跟随系统、无双态报告产物                                                          |
| 11  | viewer-trace                      | `11-viewer-trace-dark.png`                                                                                                                                                                             | `11-trace-viewer-dark.png`（同上口径）                                                     | declared 缺席                                                                          | 同上                                                                                                |
| 12  | viewer-history（趋势+flake 表）   | `12-viewer-history-light.png`                                                                                                                                                                          | declared 缺席（PW report 无 history/trend 面）                                             | `cypress/out/s11/`+`s12/` junit run 序列（数据参考，无 UI 截图）                       | 历史回看 UI 为 flux 独有报告面；cy 侧为 Cloud gap + 裸序列                                          |
| 13  | viewer-history                    | `13-viewer-history-dark.png`                                                                                                                                                                           | declared 缺席（同上）                                                                      | 同 s11/s12 序列索引                                                                    | 同上                                                                                                |
| 14  | viewer-semantic-card（why 证据）  | `_tmp/wt8-verdict/shots/flux/14-semantic-card.png`（TR8 **S4** `out/flux/s04/flux-report-sem/index.html` 真实 run 报告，expect.why 通道 + 语义证据卡；勘误：初稿误写 S1，draft review MAJOR-1 已修正） | declared 缺席（PW 无白盒语义通道——`flux-semantic-attachment` 为 flux-beyond-reference 行） | `cypress/out/s04/screenshots/*.png`（DOM 等价失败截图——cy 黑盒架构无语义卡，declared） | 语义卡为 flux 白盒语义通道独有报告面；PW/cy 双侧均无同构面，对照=缺席本身即判别信息                 |
| 15  | console-probe-card（探针面板）    | `_tmp/wt8-verdict/shots/flux/15-probe-card.png`（WT6 探针面板经冒烟页真探针应答截取）                                                                                                                  | declared 缺席（PW 无探针面板——白盒三联独有面）                                             | declared 缺席（cy 无语义探针通道）                                                     | probe.why/expect/explain/reactions 六方法应答卡为 flux 白盒三联独有面（TR7 矩阵）                   |

**候选场景处置（逐一 in/out，draft review m5 折入）**：

- 语义卡 scene：**in**（scene 14）——WT7 fabricated report 无 session why payload 未能捕获，WT8 以 TR8 S4（`s04-semantic.flux-spec.ts`，expect.why 通道）真实 run 报告补齐；PW 侧同场景无 failure-detail 同构语义面，declared 缺席如实落表。
- probe 卡特写：**in**（scene 15）——WT6 探针面板经冒烟页真探针应答截取（非伪造回包）。
- 窄视口形态：**out**（declared：移动/窄视口形态不在本轨交付面——viewer/console 为桌面报告形态，纳入即新增验收面而非复测；roadmap「明确不在本轨」口径一致）。
- 失败截图 artifact 版式：**out**（declared：失败截图版式已由 scene 06/07 失败列表与错误详情面覆盖，独立版式 scene 无新增判别信息）。

## 2. 三维 rubric（frozen）

1. **功能维度**：同协议复测判别（TR8 harness 程序化结论，agent 可裁）。
2. **交互维度**：键盘导航/空态/加载态/过渡的程序化断言（WT7 已落 testid 与 DOM 断言，agent 可裁）。
3. **美学维度**：人工双盲评审（agent 不得自评；WT8 合闸人工门禁）。

## 3. 美学评分表（五维 × 1–5 锚点，frozen）

评审对象：flux 侧 15 scene 截屏（`_tmp/wt7-shots/` 01–13 + `_tmp/wt8-verdict/shots/flux/` 14–15）与 PW 对照包（`_tmp/wt8-verdict/shots/pw/`）**同表双列**；Cypress 第三列参考索引仅定位材料、不入评分。每维 1–5 分，锚点如下（1=差，3=及格线，5=优）：

| 维度                                   | 1 分锚                             | 3 分锚                    | 5 分锚                                                    |
| -------------------------------------- | ---------------------------------- | ------------------------- | --------------------------------------------------------- |
| 信息层级（摘要→列表→详情动线）         | 层级混乱，详情与摘要同权重堆叠     | 三级动线可辨但需滚动/寻找 | 摘要→列表→详情动线一眼可循，密度分级清晰                  |
| 清晰度（字号阶梯/对齐/留白）           | 字号混用、无对齐基线               | 阶梯存在但个别面板拥挤    | 统一 token 化阶梯，对齐与留白一致                         |
| 一致性（同语义同 token，两实现间）     | 同语义异色/异形（硬编码 hex 残留） | 大体一致，边角面板漂移    | 全量 token 化，dark/light 双态语义一致                    |
| 交互反馈（hover/focus/键盘焦点可见性） | 无可见反馈                         | 部分控件有反馈，焦点难辨  | :focus-visible 明晰，过渡克制不喧宾                       |
| 暗亮两态（对比度/可读性/色彩语义）     | 一态破版或对比不足                 | 双态可读但层次弱          | 双态完整，对比度与色彩语义（destructive/primary）两态保持 |

评分表使用规则（frozen）：每场景每维打分；flux 与 Playwright 对照同表双列；**PW 侧 declared 缺席的 scene 该行 PW 列记 N/A 不计均值**（缺席本身作为判别信息记入评审备注，不折算分数）；单项 <3 记缺陷条目；Cypress 第三列仅参考不评分。

## 4. 程序化/人工合并规则（frozen）

- 程序化面（功能/交互）exit 0 是美学评审的**前置门**：程序化红时 WT8 不进入美学评审。
- 美学裁决 = 人工双盲评审多数意见；agent 只产出材料（截屏包 + probes.json + 本表），不得代填美学分数。
- 合并阈值（frozen）：功能维度不满足（TR8 门禁非 PASS 或 WT7 程序化断言回退）→ 直接 fail（无论美学分）；美学总分（五维均值）**flux ≥ 对照 且无单项 <3** → 「美学维度不劣于对照」结论；任一单项 flux <3 → 记缺陷条目并阻断「不劣于」结论。
- 整体表述解禁条款（roadmap :148 逐字引用）：**「红线归属：TR8 门禁 scoped 的报告对比结论解禁于 TR8 人工双盲门禁；『flux 原生全面超越』整体表述解禁于 WT8（合取 TR8 门禁，严于彼轨、不放松彼轨）。」**——即「全面超越」结论 = WT8 美学人工裁决 PASS **合取** TR8 人工双盲门禁 PASS，两条人工门禁均非 agent 可代行。
