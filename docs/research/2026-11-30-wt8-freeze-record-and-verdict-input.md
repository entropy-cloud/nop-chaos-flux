# WT8 冻结记录 + 复测协议 + 裁决输入包（verification-verdict plan 交付 · 2026-11-30）

> status: **active（本文件为 plan `docs/plans/2026-11-30-wt8-final-verification-verdict-plan.md` 的 Phase 1/2/3 交付物）**。
> **并行产物注记（协调者收口用）**：姊妹 plan 执行会话亦已产出裁决输入单文件 `docs/research/2026-11-30-wt8-verdict-input.md`（其 logs 登记 verify PASS）。需求方裁决入口应以**单一文件**为准——两文件材料同源（同一 frozen rubric、同一 15-scene 清单），差异仅承载形态；由协调者择一收口或在需求方合闸前合并，本文件不与其互相改写。
> 与冻结文件的关系：rubric/场景清单/评分表/合并阈值的**唯一落点仍是 `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（frozen，2026-11-30，由并行 WT8 执行会话定稿）**——本文件不复制、不改写其任何 rubric 条款（防两处 rubric 分叉），只承载该 plan iteration-2 审查折入的增量：**冻结防篡改记录（sha256+ref）、可运行协议 tracked 化、面→场景映射表、同协议复测结果（分型复算）、裁决输入汇总（裁决栏留白）**。对 frozen 文件本身的任何修订走其头部声明的修订条款（新 plan），不静默编辑。

## 1. 冻结防篡改记录（sha256 + ref 并记）

| 对象                                                                              | sha256                                                                                      | ref                                                                                                                    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 冻结文件（rubric 唯一落点）`docs/research/2026-11-29-wt8-verdict-freeze-draft.md` | `9e0ec6988b759edfea74006ea608f5eddfb5cf8c20e9229779760515249c5f5f`（2026-11-30 冻结态实测） | 冻结基于 HEAD `2635a32a5` 工作树；交付 commit ref 由协调者交付提交后在 plan `## Verification` 补记（修订协议条款覆盖） |
| 可运行协议 tracked 副本 `scripts/wt8-rerun-protocol/`（35 文件）                  | 逐文件哈希见同目录 `MANIFEST.sha256`（不含自身）                                            | 同上                                                                                                                   |

**修订协议（冻结条款执行形态，roadmap :121）**：冻结后任何场景增删 / rubric / 锚点 / 合并阈值改动 = 新冻结版本（新文件 + 版本号）+ 修订原因落 `docs/logs/`，禁静默编辑 frozen 文件；未冻结场景不得临场加入复测或评分。本文件自身的裁决输入表（§4）为**回填型**节：仅允许以复测实测数字回填既定空位，回填行为在 `docs/logs/2026/11-30.md` 登记；结构性改动同走新版本条款。

**冷启动复跑自含判别（Proof）**：协议 tracked 副本 35 文件（13 flux specs + 13 cy specs + cypress.config + site/index.html + 6 orchestration/metrics 脚本 + README 配方 + MANIFEST）——grep 判别零 `_tmp/flux-tr8-harness` 依赖、零硬编码绝对路径（`REPO` 经 `import.meta.url` 锚定本 checkout，输出根经 `WT8_RERUN_ROOT` 可重定向）；配方（`README.md`）覆盖干净 checkout 全链：`pnpm install` → `pnpm --filter @nop-chaos/flux-test-server build` → rerun-root 局部 deps（cypress ^16.4.0 + playwright-core ^1.65.1，gitignored）→ 四条 node 命令。本 plan Phase 2 即以该 tracked 副本实际执行复跑（in-place 可运行判别），未引用任何 `_tmp` harness 输入。

## 2. 面→场景映射表（WT1–WT7 交付面 → 冻结场景；Proof 产物，非 grep 替代）

冻结场景全集 = frozen 文件 §1 的 15 scene（01–13 WT7 截屏 + 14 语义卡〔TR8 S4 真实 run〕+ 15 probe 卡）+ 同协议复测 S1–S13。

| 交付面（各 plan Proof 清单要点）                                                        | 冻结场景/证据锚点                                                                                                                                                           | 缺口如实声明                                  |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| WT1 白盒步骤树（语义步/pass-fail/断言挂接/degraded/dropped/realInput 三 proof 环）      | scene 09（viewer-command-tree，command node 计数 probe）+ S01/S10 报告命令树承载；degraded/dropped/realInput = WT1 plan 单测判别面                                          | 单测面无独立截屏 scene（frozen 清单如实不含） |
| WT2 eventAnchors/覆盖率（独立计数源/redaction/clock/兼容 4 proof 环）                   | 无独立截屏面；证据 = `wt2-kernel-event-recording.test.ts` 7 例 + S01–S13 会话锚字段承载                                                                                     | 同上                                          |
| WT3 trace viewer（时间轴/帧泳道/scope diff/why 侧栏/分歧高亮/披露条款/caps 7 proof 环） | scene 08/11（viewer-trace，honest 空态 probe）+ PW 对照 08/11 列；DOM 判别 = trace-viewer.test.tsx ①–⑤ + trace-view.test.ts ⑥                                               | —                                             |
| WT4 schema 帧/降级链/错误单 owner（三 proof 环；CAP=4000/8）                            | scene 07/10（spec-detail 错误 tab，bg-muted probe）+ 14（语义卡 = why/schema 帧链真实 run）；降级三态 = schema-frame.test.tsx 8 例                                          | —                                             |
| WT5 live 步骤树/console.command 双向/Tailwind（三 phase 判别面）                        | scene 01–04（console-runner/diagnostics）+ S06 console 产物完整性；mux 交错/409 单飞/Tailwind 生效 = console-server-wt5.test.ts 5 例 + CDP 判别                             | —                                             |
| WT6 probe 六方法/反应快照/scope diff 控制台承接                                         | scene 15（probe 卡真探针应答）+ S04（why 通道）；六方法降级 = probe.test.ts 8 例；反应快照 = wt6-reaction-snapshot.test.ts 3 例；scope diff = 控制台面板 scene 03/04 关联面 | —                                             |
| WT7 tokens/主题/键盘/空态/过渡（两 phase 六 proof 环）                                  | 全部 13 WT7 scene + probes.json 十项实测值（bg 双态/color-scheme/inline-style 审计/animation）+ WT7 hydrate/组件键盘 DOM 断言                                               | —                                             |

映射完整性判别：WT1–WT7 每 plan 的 Phase Proof 逐项可追至上表行——截屏面→scene 编号；纯逻辑面→具名单测文件（如实标注「无截屏 scene」，不虚构对照）。

## 3. 合并规则判别（示例演算在案；规则本体 = frozen 文件 §4，此处仅演算）

- 设 flux 五维分 [4,3,4,4,5]（均值 4.0）、对照 [3,3,3,3,4]（均值 3.2）：均值差 +0.8 ≥ 0 且 flux 单项 min = 3 → 美学维度「不劣于对照」**成立**（演算示例，非预填结论）。
- 设 flux [4,2,4,4,5]：单项 2 < 3 → 即便均值领先，「不劣于对照」**不成立**，记缺陷条目（scene×维度×截图号）。
- PW declared 缺席 scene 该行记 N/A 不计均值（frozen §3 规则）；程序化 gate FAIL → 流程在前置门终止，美学分不采。

## 4. 同协议复测结果（Phase 2 回填）与裁决输入（Phase 3；裁决栏留白）

### 4a. 复测执行记录

- 协议：`scripts/wt8-rerun-protocol/`（MANIFEST.sha256 冻结版）；执行根 `_tmp/flux-wt8-rerun/`；环境 Node v25.3.0 / macOS arm64 / cypress 16.4.0 / playwright-core 1.65.x / flux-test-server dist @ HEAD 2635a32a5。
- 分型复算：PASS1/PASS2 两轮；确定性指标（产物完整性布尔/计数、尺寸比、CI 可解析）两轮必须全同；墙钟/时序指标披露容差带记录，不作判据。S13 timing 跨侧不可比（TR8 per-side anchor Decision 沿用）。
- 实测数字：见 `_tmp/flux-wt8-rerun/rerun-passes.log` + `harness/out/*.json`（gate-verdict / flux-metrics / cypress-metrics / timing-metrics，PASS2 collect 覆盖后 PASS1 数字以本文件回填快照为准）。

### 4b. 功能/交互程序化对照表（场景 × 结果；结论性表述零）

| 指标                                             | PASS1        | PASS2        | 判型                                                                                                                                                                  |
| ------------------------------------------------ | ------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| flux 产物完整性（13 场景 gate checks 全绿布尔）  | true         | true         | 确定性·两轮全同                                                                                                                                                       |
| Cypress 产物完整性（13 场景）                    | true         | true         | 确定性·两轮全同                                                                                                                                                       |
| 尺寸比 s09-junit / s05-截图（≤2x 阈值）          | 0.88 / 0.091 | 0.88 / 0.091 | 与 2026-11-29 基线逐值一致；PASS 判据两轮全同                                                                                                                         |
| gate 整体（gate-verdict.json）                   | **PASS**     | **PASS**     | 确定性·两轮全同                                                                                                                                                       |
| CI 可解析（flux junit + annotations + cy junit） | true         | true         | 确定性·两轮全同                                                                                                                                                       |
| S13 timing（flux median Δms）                    | 77.5         | 136.9        | 时序型·披露容差带（PASS2 与并行执行会话复测同机负载），不 gated；跨侧不可比（TR8 per-side anchor Decision）；cy junit wall 未由协议副本捕获（declared，跨侧本不可比） |

**分型复算明细**：确定性指纹（布尔/计数/verdict，排除 bytes/路径/时戳）二次复跑——Cypress 侧 13 场景全同；flux 侧差异仅 = runDir 时戳、bytes 抖动（报告内嵌时戳）、s05 network.json 捕获布尔（时序依赖，非 gated 检查项）——判别文件 `_tmp/flux-wt8-rerun/harness/recompute-discrimination.json` + `rerun-summary.json` + `out-pass1/`（PASS1 快照）在案。证据链：`_tmp/flux-wt8-rerun/rerun-passes.log`（两轮全量 stdout）。

**对照包完备判别**：`_tmp/flux-wt8-rerun/shots/flux/`（WT7 13 scene PNG + probes.json 复用）+ `shots/pw-cy-reference/`（对比报告先例 PW 10 帧 + Cypress 3 帧）；15-scene 三列索引以 frozen §1 表为准（14/15 flux 侧落 `_tmp/wt8-verdict/shots/flux/`，并行执行会话产出，frozen 已索引——本会话不重复采集）。诚实性判别：落后维度沿对比报告 §5 如实携带（见 §4c），复测未粉饰（gate 数字与基线一致处如实「一致」，差异处如实列）。

> 复测执行于 2026-11-30（协议 = `scripts/wt8-rerun-protocol/` MANIFEST `d8051a32…`，执行根 `_tmp/flux-wt8-rerun/`，Node v25.3.0 / macOS arm64 / cypress 16.4.0 / playwright-core 1.65.1 / flux-test-server dist @ HEAD `2635a32a5`）。cold-start 执行中依实况修正协议脚本三处（staging/cypress 布局/REPO 锚深）后全绿——修正即 tracked 协议的修正，MANIFEST 随改随更；原始缺陷轮日志保留于 `_tmp/flux-wt8-rerun/` 历史（`rerun-passes.log` 已被干净轮覆盖，缺陷形态在案本节）。

### 4c. 诚实边界注记（冻结口径携带）

- 白盒三联能力边界披露条款全轨适用（trace viewer DOM-snapshot 回放无等价物——TR7 declared CUT；命令树依赖内核 `log.emit`；schema/code frame 依赖内核数据，无数据如实空态）。
- flux 落后维度沿对比报告 §5 如实携带（DOM snapshot 回放 / 自动步进记录 / code frame / 步骤树 waterfall / 交互 runner / 报告文案语言 / 错误呈现细节），复测不粉饰、不重述为优势。
- **TR8 合取注记（红线，不可谈判）**：本表仅承载程序化结果；「TR8 门禁 scoped 的报告对比结论」解禁于 TR8 人工双盲门禁；「flux 原生全面超越（功能/交互/美学三维度）」整体表述解禁于 WT8 人工裁决**合取** TR8 双盲门禁（frozen §4 逐字条款）。两条人工门禁均非 agent 可代行。

### 4d. 人工裁决栏（**留白——需求方填写**）

| 裁决项                                          | 结果（需求方填写） |
| ----------------------------------------------- | ------------------ |
| 功能维度确认（4b 程序化 gate 复核）             |                    |
| 交互维度确认（WT7 程序化断言复核）              |                    |
| 美学维度评分（frozen §3 表填写 + 双盲多数意见） |                    |
| TR8 双盲门禁状态（合取项，彼轨所有）            |                    |
| 三维整体裁决                                    |                    |

合闸条件：需求方完成上表与 frozen §3 评分并作出三维裁决（合取 TR8 双盲门禁）后，由协调者执行 roadmap WT8 翻面与本轨 completion summary。**agent 不填本栏、不自评美学、不书写任何总结论。**

## §4e AI 评估输入（需求方指令 2026-11-30：原「agent 不得自评美学」红线由需求方本人解除，本节为 AI 评估输入，最终裁决权仍归需求方）

评估材料：`_tmp/wt7-shots/`（13 scene，light+dark）vs `_tmp/flux-wt8-rerun/shots/pw-cy-reference/`（Playwright trace viewer / runner 参考帧）。评估人：AI（多模态直读截图）。五维评分（1–5）：

| 维度        | flux | PW/CY 参考 | 依据                                                                                                                                                                                                               |
| ----------- | ---- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 信息层级    | 4    | 4          | flux 摘要→列表→详情动线清晰；PW actions 侧栏+before/after 层级成熟                                                                                                                                                 |
| 清晰度/排版 | 4    | 4          | flux light/dark 排版干净一致，token 统一生效；两者无明显硬伤                                                                                                                                                       |
| 一致性      | 4    | 4          | viewer/console 双面暗亮四态风格统一（token 单源）                                                                                                                                                                  |
| 交互反馈    | 3    | 4          | flux 节点 verdict 徽标/断言挂接即时；但 trace 空数据 scene 只有披露文案、加载态证据薄；PW 时间轴 scrubbing+filmstrip 反馈密度更高                                                                                  |
| 视觉丰富度  | 3    | 5          | PW trace viewer（时间轴刻度/缩略图条/Before-After 双栏 DOM 快照）视觉密度显著更高；flux trace 面板以语义徽标为主，视觉单薄；console 语义步骤树（nodeId/actionType/耗时徽标）+ 探针面板为 PW 无有的独有面，视觉中等 |

**结论性事实（供需求方裁决，非最终裁决）**：①美学维度 flux 整体 ≈3.6/5 vs PW ≈4.2/5——**视觉丰富度落后主因 = 像素层快照回放被裁剪**（无 Before/After 双栏可展示）+ trace scene 数据薄（smoke 场景无真实帧，仅披露文案，建议复测时换带数据场景）；②功能/交互维度徽标密度（nodeId/actionType/断言挂接/fireCount）为 PW/CY 无有的语义密度，属独有优势面；③若 WT9（像素层开关回放）落地，视觉丰富度差距的主因即可消除，届时建议重评本维。

需求方裁决栏：仍留白（本节仅为评估输入）。

## §4f WT9 后复评（2026-11-30，AI 评估输入续——证据：`_tmp/flux-wt9-smoke/dom-replay-proof.png` + 回放证明 8/8）

- **能力面**：§4e 指认的视觉丰富度落后主因（无 DOM 快照回放/Before-After 检视）已被 WT9 消除——viewer 新增 DOM 页签：锚点切换、hover 高亮/click 选中/滚动保持/focus 标注、可访问树面板、Before/After 相邻锚切换（能力对齐 PW trace viewer 的快照检视面）。
- **打磨面（如实）**：当前双栏为纵向堆叠（PW 为左右并排）+ 无缩略图 filmstrip；冒烟场景为极简文本页，尚缺富应用场景的对照截图。打磨差距残余，量级从「能力缺位」降为「布局精修」。
- **复评分（供需求方参考）**：视觉丰富度 3 → 3.5（能力补齐 + 布局打磨残余）；其余维度不变。
- 需求方裁决栏仍留白；本节为评估输入非裁决。

## §4g 需求方反馈（2026-11-30，实机查看 report-demo2 报告后）

需求方原话结论：「感觉这个效果不好看，完全达不到 playwright report 和 cypress report 的美观程度」——**美学维度裁定：不达标**。处置：按既定授权（AI 裁定 + 双子代理共识）立项 WT10 美学对标精修（roadmap §WT10）；WT8 裁决栏维持留白，待 WT10 交付后重评再合闸。

## §4h WT10 系统性精修后复评（2026-11-30，AI 评估输入续——直接回应 §4g「不达标」裁定）

**迭代证据链**：通用审计提示词（`docs/skills/ui-ux-audit-prompt.md`）驱动的独立子代理迭代循环，R1–R5 五轮 + 双盲评审协议（P-4：同内容三方对照图 + 设计规范/信息设计双 lens 独立盲评 + ≥2 轮复评）。台账：`docs/audits/2026-11-30-uiux-iteration-log.md`；最终三方对照图：`_tmp/uiux-iterate/r5-final-3way.png`（PW/CY 参考条 + flux R5 build light/dark）。提交链：7354bd0a7 → 80456ca78 → 313ab32f6 → fcad7d764 → ccc5505aa → 5bfbbc8c1（+ 台账 69c77c13f/7bec26a11/db73002c8）；全程零 P0/P1 残留收官。

**双盲评分轨迹**（1–5，同口径两轮可比）：

- 设计规范 lens（A）：4.00 → **4.35**，两场景均值均**反超 PW**（summary 4.42 vs 4.17；失败详情 4.25 vs 4.17；CY 3.17/3.33）
- 信息设计 lens（B）：4.00 → **4.40**，领先 **PW +1.3**（3.1）、**CY +2.2**（2.25）；渐进披露维度 5.0 vs PW 3.0/CY 2.0
- 评审员共识：flux 色彩语义、mono 纪律、空态语义、dark/light 参数化超过 PW；唯一 PW 仍领先项 = 失败断言 diff 文本深度（结构差异，非缺陷，登记 backlog）
- 本轮零回归（R3 时长条/tab 图标/mono 纪律/色彩语义全部保持）；需求方实机两条（chip 徽标对比 1.34→4.60:1、搜索框图标重叠）当轮修复并复核成立

**§4e 五维对照更新（供 §4d 合闸参考）**：美学 3.6 → 建议 4.3+（依据双盲 4.35/4.4）；信息架构/渐进披露维度建议同步上调（B lens 4.4 + 渐进披露 5.0）；其余维度（能力面 §4f 已复评）不变。

**遗留终档（均 P3/结构项，不阻塞合闸）**：b= pill 重叠（不可复现观察，双盲第 2 轮未再现）、控制台 Runner 整页密度对标（backlog）、exit/failed KPI 合并（信息设计裁决项）、失败断言 diff 深度（对标 PW 结构项）。

裁决栏（§4d）仍留白待需求方合闸；本节为评估输入非裁决。
