---
status: active
mission: flux-native-trace-console
work-item: WT8
verify: [typecheck, build, lint, check, test]
---

# 2026-11-30-wt8-final-rerun-and-verdict 收官复测与裁决（冻结定稿 + 同协议复测 + 人工门禁材料包汇总）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT8
> Related: WT1–WT7 全 `done`（WT7 交付程序化面 + 美学材料 + rubric 草案）；TR8（flux-test-reporting 轨，程序化门禁 PASS、人工双盲门禁待执行）

## Current Baseline

- **冻结草案已就位（WT7 起草）**：`docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（status: draft）——§1 场景清单骨架（WT7 已捕获 13 scene，`_tmp/wt7-shots/` dark+light + probes.json）、§2 三维 rubric 预注册草案（功能=agent 可裁 / 交互=agent 可裁 / 美学=人工）、§3 美学评分表模板（五维 ×1-5 锚点）、§4 程序化/人工合并规则草案 + WT8 冻结动作清单备忘。WT8 负责定稿冻结（本 plan Phase 1）。
- **TR8 复测基座在案**：`_tmp/flux-tr8-harness/`（13 场景 S1–S13 双实现 harness，`flux-main.mjs`/`cypress-main.mjs` 一键重跑；TR8 程序化门禁 2026-11-29 PASS——产物完整性 13/13 双侧、尺寸 junit 0.88×/截图 0.091× ≤ 冻结阈值 2×；全部数字可复算，见 `docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`）。
- **美学对照材料缺口**：WT7 截屏包为 flux 侧单侧（13 scene）；评分表使用规则要求「flux 与 Playwright 对照同表双列」——**Playwright 同场景截屏尚未产出**（先例格式 `_tmp/ui-compare/shots/{flux,pw,cy}/NN-<scene>.png`，出处对比报告 c4563a3f9）。
- **语义卡场景缺口（WT7 如实登记）**：fabricated report 无 session why payload，viewer 语义卡/probe 卡 scene 未捕获（probes.json note + 冻结草案 §1 候选）。TR8 **S4**（`s04-semantic.flux-spec.ts`，expect.why 通道）真实 run 含 semantic.why 证据链与语义证据卡入报告——真实失败报告可产该 scene（勘误注记：初稿误写 S1，draft review iteration 1 MAJOR-1 修正）。
- **人工门禁材料先例**：TR8 报告附录 A T1–T5 双盲任务卡覆盖 S1–S13（flux-test-reporting 轨在案，未执行）。
- **诚实红线（roadmap :148）**：「flux 原生全面超越」整体表述解禁于 WT8 **合取** TR8 人工双盲门禁——两条人工门禁均非 agent 可代行；本 plan 交付 = 冻结定稿 + 可复算复测 + 材料包汇总，**裁决与 roadmap 翻面留人工**（roadmap 自身设计，非 horizon 裁剪）。
- WT1–WT7 交付面：报告 viewer（步骤树/trace 面/语义卡/分歧表/历史 flake 趋势）+ console（live 树/探针/scope diff/主题切换/键盘导航）；五门禁 full-green 终态（WT7 closure 轮，typecheck/build/lint exit 0、全量 test --force exit 0）。

## Goals

- **冻结定稿**：`2026-11-29-wt8-verdict-freeze-draft.md` 定稿为冻结裁决文件——场景清单终稿（补 Playwright 对照 scene 集 + 语义卡 scene 判别）、五维锚点定稿、程序化/人工合并阈值定稿、status 改 `frozen（WT8，日期）` 并回链 roadmap；冻结后场景不得临场增删（TR7 冻结纪律）。
- **同协议复测（程序化，数字可复算）**：①TR8 harness 一键重跑（Cypress 16.4.0 vs flux dist 同协议）——复算产物完整性/可比尺寸/CI 可解析三指标，与 2026-11-29 基线数字对账；②Playwright 同场景截屏包补齐（`_tmp/wt8-verdict/shots/{flux,pw}/NN-<scene>.png`，沿 ui-compare 先例；PW 侧为对照基线，非复刻对象）+ probes.json 更新。
- **人工门禁材料包汇总**：美学评分表实例化（双列空表 + 对照截屏索引，**分数留人工填写**——agent 不得代填）；TR8 T1–T5 双盲任务卡与 WT7 截屏包交叉引用整合；产出单一裁决输入文件（结构化：程序化结论 + 美学评审入口 + 合并规则），需求方按此完成人工裁决后 WT8 方可翻面。
- **本 plan 无 horizon 裁剪**：全部人工门禁原样保留，不新增 Deferred 裁剪条目（lesson 19 口径自查：未把「彻底超越」降维为代理指标——程序化面只是前置门，美学裁决独立在案）。

## Non-Goals

- 人工双盲评审的**执行与评分**（需求方门禁——本 plan 只备料）；「全面超越」结论的书写。
- 新功能面/视觉改动（WT1–WT7 已收口；复测发现缺陷归 bugs 轨，不在本 plan 内修复——如实登记后由协调者裁决是否开后续 plan）。
- Cypress Cloud / 跨浏览器矩阵（roadmap「明确不在本轨」，其中两项 AI 裁定裁剪仍待需求方签字——沿用 roadmap 登记，不在此重开）。
- mmr m5/m6 在途脏面（复测基线归因沿用 lesson-20 口径，不处置）。

## Task Route

- Type: `verification or audit work`
- Owner Docs: `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（本 plan 冻结定稿对象）、`docs/backlog/flux-native-trace-console-roadmap.md`、`docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`（对账基线）
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- TR8 harness 依赖：`_tmp/flux-tr8-harness/` node_modules 在盘（cypress 安装在案）；重跑前确认 Cypress 16.4.0 版本未漂移（`npx cypress --version`，漂移则如实记录为协议偏差不静默续跑）。
- Playwright 对照：playwright-core 取自 `_tmp/flux-tr8-harness/node_modules`（harness 自带 devDep；本仓无 tracked playwright dep）；PW 报告生成先例 `_tmp/ui-compare/pw/`（config.ts + ui-compare.spec.ts + pw-shots.mjs，约 5 场景覆盖——扩展至冻结清单沿此配方）；flux 侧 dist 报告生成先例 `_tmp/flux-wt7-smoke/gen-viewer-report.mjs`。
- 产物落 `_tmp/wt8-verdict/`（截屏/复测输出；gitignore 面，对外分享沿 zip/OSS 政策）。
- 冻结文件与裁决输入文件为 tracked docs；截屏包不 commit（产物政策）。

## Phase 1 — 冻结定稿（复测运行前完成，冻结纪律前置）

Targets: `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`
Skill: none

- [ ] Decision: 对照侧形态定稿——**评分表双列为 flux vs PW**（同 HTML 报告形态可比；Cypress App runner 为运行时形态不同 form-factor 不入评分），**但恢复 roadmap §WT8「三侧截屏对照包」字面要求：冻结清单增设 Cypress 第三列参考索引**（TR8 harness 已产 cy 截图的 scene 列其文件索引；运行时形态差异 declared 注记；cy 列仅参考**不评分**——不入五维均值的对照基线，故美学裁决口径仍为 flux vs PW 双列，无 horizon 裁剪：三侧材料齐备、评分可比性约束如实落文）+ 冻结草案 §1 候选场景逐一处置（每项 in/out + 理由，静默丢弃禁止）：语义卡 in（用 TR8 **S4** 真实 flux run 产含 why 证据的报告截屏补 scene 14；PW 侧同场景取其 failure detail 面板——不可比维度如实 declared）；probe 卡特写 in（WT6 探针面板经冒烟页真探针应答截取，scene 15）；窄视口 out（declared：移动/窄视口形态不在本轨交付面——viewer/console 为桌面报告形态，纳入即新验收面非复测）；失败截图 artifact 版式 out（declared：已由 scene 06/07 失败列表与错误详情面覆盖，独立版式 scene 无新增判别信息）。场景清单终稿编号冻结。结论记本条目下方。
- [ ] Add: 冻结文件定稿——§1 场景清单终稿（flux/PW 两侧 scene 索引 + cy 第三列参考索引 + declared 不可比注记）、§3 锚点定稿、§4 合并阈值定稿（程序化前置门 + 美学五维均值阈值 + 单项 <3 缺陷条目规则 + 「全面超越」解禁合取条款逐字引用 roadmap :148）、头部 status 改 `frozen（WT8，2026-11-30）` + 回链 roadmap §WT8；冻结后本文件只读（改动须新 plan）。
- [ ] Proof: 冻结完整性判别（脚本 grep：文件含 `frozen` 状态行 / 场景表无「候选/备忘」字样 / 合并阈值含数字判据非模糊措辞）。

Exit Criteria:

- [ ] 冻结文件 `frozen` 且场景/锚点/阈值三节定稿
- [ ] No owner-doc update required（冻结文件自身即 owner 面；roadmap 回链在 Phase 3 翻面时一并落）
- [ ] `docs/logs/` 决策条目（对照侧形态 + 场景判别）

## Phase 2 — 同协议复测（程序化，数字可复算）

Targets: `_tmp/wt8-verdict/`、`_tmp/flux-tr8-harness/`（只读基座，复跑不改动）、`_tmp/wt7-shots/`（只读）
Skill: none

- [ ] Proof: TR8 harness 一键重跑（`node flux-main.mjs` + `node cypress-main.mjs`，配方沿 harness README/报告 §6）——复算三指标：产物完整性 13/13 双侧、可比尺寸比（junit/截图 ≤2× 阈值）、CI 产物双侧可解析；与 2026-11-29 基线（`docs/research/2026-11-29-tr8-cypress-live-comparison-report.md`）逐指标对账，漂移如实记录（WT5/WT6/WT7 交付后 flux 侧报告已增强——尺寸漂移方向与量级须呈现，不隐藏）。
- [ ] Add: PW 同场景截屏包——对冻结清单每个 flux scene 产出 PW 对照 PNG（沿 `_tmp/ui-compare/pw/ui-compare.spec.ts` 先例扩展 spec 至冻结清单场景，真实 PW HTML report 打开截屏；无法对应的 scene 如实 declared 缺席，不出伪造对照）+ cy 第三列参考索引（TR8 harness 既有 cy 截图按 scene 列索引，缺图 scene declared）；`_tmp/wt8-verdict/shots/{flux,pw}/NN-<scene>.png` + `probes.json`（每 scene 程序化事实，含语义卡 scene 14 与 probe 卡 scene 15）。
- [ ] Proof: 截屏包完整性判别（脚本：冻结清单 scene 数 = flux 侧文件数；PW 侧缺席 scene 有 declared 记录；每个 PNG 非空且尺寸合理）。

Exit Criteria:

- [ ] TR8 三指标复算对账完成（漂移如实呈现）
- [ ] PW 对照包按冻结清单齐备或 declared 缺席
- [ ] `docs/logs/` 决策条目（复测对账结论）

## Phase 3 — 人工门禁材料包汇总与裁决交接

Targets: `docs/research/2026-11-30-wt8-verdict-input.md`（新，裁决输入单文件）、本 plan、roadmap、`docs/logs/`
Skill: none

- [ ] Add: 裁决输入单文件——①程序化结论区（Phase 2 三指标 + WT7 交互/键盘/主题程序化断言引用，agent 可裁部分）；②美学评审入口（评分表双列空表实例化 + 双侧截屏索引 + cy 第三列参考索引 + T1–T5 双盲任务卡交叉引用；**分数栏全空**）；③合并规则（逐字自冻结文件）；④人工裁决记录区（需求方填写：美学五维分数 + TR8 双盲结论 + 「全面超越」整体裁决——agent 不得代填）。
- [ ] Proof: 材料包完整性判别（脚本/清单核对：评分表为空表、scene 索引与 shots 目录一致、合并规则与冻结文件逐字一致、T1–T5 卡全覆盖冻结 scene）。
- [ ] Decision: 翻面条件显式化——roadmap §WT8 翻 `done` 的唯一条件 = 需求方在裁决输入文件完成人工裁决（美学评审 + TR8 双盲合取）；agent 侧全项落地后本 plan 除该项外收口，**该项保持未勾**（非模糊挂起：重启事件 = 需求方裁决落笔）；`## Closure` 须如实记录此边界——若协调者判定「材料齐备」已达本 plan 交付面，closure audit 按此口径审，roadmap 翻面仍留人工。结论记本条目下方。
- [ ] Proof: 五门禁复跑（typecheck/build/lint exit 0；全量 `pnpm test --force` exit 0；`pnpm check` 按 lesson-20 HEAD 对照归因口径——本 plan 预期零代码改动，残红应与 WT7 closure 轮一致）；`node tools/plan-status.mjs --check` exit 0。
- [ ] Add: roadmap §WT8 行补冻结文件回链（Phase 列 Plan 路径回填本 plan + 冻结文件路径；status 翻面仍留人工裁决后）；`docs/logs/` 收口条目（record-note 评估：bug/lesson 候选逐条裁决）。

Exit Criteria:

- [ ] 裁决输入单文件齐备且程序化区全绿可复算
- [ ] 五门禁复跑对账完成
- [ ] roadmap 人工裁决项显式留口（非模糊）+ closure audit 通过（独立审计者）

## Test Strategy

- 程序化复测/判别（Phase 1–2 全部 Proof + Phase 3 完整性判别）= must automate（脚本可复算）。
- 美学评分 = not applicable（人工门禁，agent 只备料不代填；roadmap Cross-Cutting 自评禁令在案）。
- 本 plan 预期零产品代码改动——五门禁复跑为基线守护非新验证面（若复测暴露缺陷，按 Non-Goals 归 bugs 轨如实登记）。

## Draft Review Record

- dispatch review #review-wt8-2026-11-30-wt8-final-rerun-and-verdict-1-87ef2ee9 to agent_886ea286-a133-49d5-b897-25106989ebd9
- 2026-11-30：iteration 1，共识 reject #review-wt8-2026-11-30-wt8-final-rerun-and-verdict-1-87ef2ee9

  MAJOR-1：语义卡 scene 数据源错写 TR8 S1（实为 S4 s04-semantic expect.why 通道）——plan Baseline 与 Phase 1 Decision 两处已修正。MAJOR-2：「三侧截屏对照包」被单方面收窄为双侧（roadmap 字面要求 + ui-compare 三侧先例；cy 截图不在「明确不在本轨」两项内）——采纳恢复式折入（非签字挂起路径）：cy 第三列参考索引恢复三侧材料齐备，评分可比性约束（form-factor）如实落文、cy 不入评分基线，故无 horizon 裁剪、无需签字。Minor m3（playwright 出处失实——无 tracked dep，实为 harness node_modules playwright-core + \_tmp/ui-compare/pw 先例）/m4（PW 报告配方指针缺失——补 ui-compare.spec.ts 扩展路径）/m5（候选场景处置须逐一 in/out 落文——四项处置已补）全折入。

- dispatch review #review-wt8-2026-11-30-wt8-final-rerun-and-verdict-2-c3d01a4b to agent_886ea286-a133-49d5-b897-25106989ebd9
- 2026-11-30：iteration 2，共识 pass #review-wt8-2026-11-30-wt8-final-rerun-and-verdict-2-c3d01a4b

  MAJOR-1/2 修复逐项对抗核实成立（S4 勘误如实；cy 第三列恢复路径经对抗判定确非 AI 收窄——三侧材料齐备且评分限制系 WT7 冻结草案 §3 预注册规则非新造）；残两 minor：m6（cy 列未同步 Phase 1 Add 与 Phase 3 ②两处复选框文本——已折入）、m7（Baseline 内勘误注记带审查流程细节——无功能影响，记录不改）。冷启动可执行性核可；receipt grammar 合规。

## Verification

## Closure

## Deferred But Adjudicated

### 人工裁决执行（美学双盲 + TR8 双盲 + 整体裁决）

- Classification: `watch-only residual`（roadmap 自身设计的人工门禁，非裁剪——lesson 19 口径：本条不裁剪任何交付面，仅显式留口）
- Why Not Blocking Closure: agent 不可代行人工门禁（roadmap Cross-Cutting「不自评美学」+ 诚实红线合取条款）；本 plan 交付面 = 冻结定稿 + 可复算复测 + 材料包，全部可独立验收
- Successor Required: yes（重启事件 = 需求方在 `docs/research/2026-11-30-wt8-verdict-input.md` 落笔裁决；届时 roadmap §WT8 翻面 + completion bugs/lessons summary 按 roadmap Rule 执行）
