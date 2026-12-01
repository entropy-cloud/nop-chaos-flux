# flux-cli-performance Roadmap & Mission 共识审查记录（Round 3 · 终审）

- 审查日期：2026-12-01
- 审查轮次：Round 3（独立 fresh session，review-only，未修改除本记录外任何文件）
- 被审对象：
  1. `docs/backlog/flux-cli-performance-roadmap.md`（R2 后修订版）
  2. `docs/archive/missions-2026-11-22/flux-cli-performance.json`
- 审查基准：
  - `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r1.md`
  - `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r2.md`（含 Resolution 附录）
  - `docs/backlog/00-roadmap-authoring-guide.md`
  - `docs/skills/roadmap-and-mission-authoring-with-consensus-review.md`
  - `docs/context/ai-autonomy-policy.md`
  - `docs/research/2026-12-01-b1-speed-benchmark-flux-test-server-vs-playwright.md`
  - live 仓库（`tests/e2e/flux/` grep 复核等）
- **Verdict**：**`revised`**（0 Blocker / 1 Major / 4 Minor；R2 三条主修中 2 条全 PASS、1 条部分 PASS——公式口径本体已修好，残留 4 处「横切 5」错位指针）

---

## 1. R2 三条主修核对表（任务 A）

### N-1（G2/G4 口径方向反转）——**PASS**

- 横切 3（roadmap:95-100）已统一为**时间口径 + 倍速=基线/新引擎**：G1 `B(wall)/S(wall) ≥ 2`、G2 `median(B)/median(S) ≥ 1.0` 全组、G3 `p95(B)/p95(S) ≥ 0.8` 全组、G4 任何组 `median(B)/median(S) < 1.0` 即塌陷。四个公式方向全部一致（比值越大=新引擎越快），倍速定义在条首显式声明（「全部为时间口径，越小越好，倍速 = 基线/新引擎」）。
- 自洽性核对：
  - **时间口径/倍速方向**：G1-G4 全部同向，无 R2 指出的「全面超越被全面更慢满足」反转 ✓。
  - **G2 vs G4**：G2（全组 ≥1.0）与 G4（无一组 <1.0）为同一阈值，冗余但不矛盾（R1 批判的 `≥1×` vs `≥0.9×` 异阈值矛盾不复现）；G4 承载「未达项如实保留、不得以均值掩盖」的语义增量，可接受 ✓。
  - **G2 ≥1.0 与 G3 ≥0.8**：median 不得回退、p95 允许 ≤25% 尾部劣化，主/下限口径清晰，无逻辑冲突 ✓。
  - **与 P2 ≥1.5× 验收不冲突**：P2（roadmap:24）「input-suggest ≥1.5× Playwright（B1 0.86× 反超）」为倍速口径（=基线/新引擎），与 G2 方向一致且为单场景更严目标，不与全局下限 G3 ≥0.8 冲突 ✓。
  - **与 mission 同步**：见下条 M-R2-1。

### M-R2-1（mission exitCriteria 同步）——**部分 PASS（内容 PASS、指针 FAIL → 残留 M-R3-1 Major）**

- mission.json:31 `exitCriteria` 内容已同步 G1-G4 倍速口径：G1 wall 倍速 ≥2（203 冻结样本）/ Cypress 真实引擎同口径、G2 median 倍速 ≥1.0 全组、G3 p95 倍速 ≥0.8 全组、G4 无塌陷组；旧「249 wall / ≥1x / <0.9x」三重矛盾已消除 ✓；方向与 roadmap 横切 3 公式逐字一致 ✓。
- **残留 FAIL**：exitCriteria（mission:31）与 description 第①句（mission:3）均写「按/见 **roadmap 横切 5** G1-G4 口径」，但 G1-G4 公式实际定义于 roadmap **横切 3**（:95-99）；横切 5 实为「保护区与授权」。live grep 确认同类错位指针共 **4 处**：mission:3、mission:31、roadmap:32（MV 行「横切 5 公式逐项对账」）、roadmap:106（横切 9-③「MV 逐条核对横切 5 的 G1-G4」）。R2 对 M-R2-1 的修正要求明文是「改写为**引用横切 3** G1-G4」——口径内容已落地但引用未改，属悬空引用，违反 roadmap 规则 4「悬空引用禁止（交叉引用双向核对）」。MV 终局对账（roadmap:32,106）与 mission 门禁（mission:3,31）四处均指向错误的横切编号，故判 **Major**。

### M-R2-2（Mermaid 断链）——**PASS**

- 依赖图（roadmap:61-89）逐边核对：`P01 --> D[D1-D4 设计批]` 后 `D` 有 4 条出边（→D1/D2/D3/D4），`D1Q` 死端节点已删除；`D1 --> P1`、`D3 --> P2`、`D4 --> P3` 使用显式声明节点；全图无死端（P01/H1 入度有源，B11/B12→B13→R0→MV→MG 链路闭合）；图与 Phase Status 表内注记依赖逐项一致（P4←P1+D2、B1.1←P1/P2/P3/P4、MV←P5+R0）✓。

---

## 2. 全文快扫结果（任务 B）

除上述 M-R3-1 外，另发现 4 项 Minor 残留（均为 R2 Minor 的部分吸收或未吸收，无新引入矛盾）：

| ID     | 位置                             | 问题描述                                                                                                                                                                                                                     | 修正建议                                                                                             |
| ------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| m-R3-1 | roadmap Phase Status 表 + 规则 6 | Phase Status 表实际列为 `Work Item / 名称 / Status`，**无 `Plan` 列**；但规则 6（:115）已写「Phase Status 的 **Plan 列**在对应 plan 过 draft review 时回填路径（此前允许缺省）」——规则引用了不存在的列，规则与表结构不自洽。 | 二选一：表头补 `Plan` 列（初始 `—`），或将规则 6 改为「Plan 路径回填至工作项名称行/Phase Details」。 |
| m-R3-2 | roadmap:39                       | 「`Emulation.*` 时区/时钟 shim（Wave 14）」表述残留（R1 m-2/R2 m-R2-5 已裁定：时钟 shim 为页内 `Runtime.evaluate` 注入，`Emulation.*` 仅覆盖时区/viewport/touch），R2 Resolution 未实际修正此句。                            | 改为「时区/viewport/touch 走 `Emulation.*`、时钟为页内 `Runtime.evaluate` shim（Wave 14）」。        |
| m-R3-3 | roadmap:27,54                    | P5 可行分支的生产落地归属仍只在 Resolution 附录声明「绑定横切 7 预授权追加」，roadmap 正文（:27,54）未落该字样，正文读者无法看到可行分支去向。                                                                               | :27 补「判定可行则经横切 7 预授权追加 R.n 或人工确认追加工作项」。                                   |
| m-R3-4 | mission.json:16-17               | `commands.test:flux` 仍为自然语言、`bench:flux-cli` 仍为占位符（已自我标注，过渡态可接受）；但 R2 建议的「回填动作挂到 B1.3 交付项」未落——B1.3（:30）不含 commands 回填义务。                                                | B1.3 交付范围补「回填 mission commands.bench:flux-cli 确切实现」。                                   |

其余快扫无新矛盾：

- 表↔图↔横切：Phase Status 17 工项与依赖图节点一一对应；横切 2 退出参数集与 D1 参数面一致；横切 7 三元组（2 轮 <5% / 上限 6 轮 / 双升级分支）自洽 ✓。
- G1-G4 ↔ mission：内容一致（除指针错位外）；description 授权段与横切 5 保护区逐项一致（flux-core plan-first + owner doc、ui ask-first、导出面声明）✓；派生机制指横切 7，横切 7 确有预授权条款 ✓。
- 计数抽查：`rg "toBeHidden|not\.toBeVisible" tests/e2e/flux/ | wc -l` = **199**，与 :21,43 一致 ✓；203 冻结样本口径全篇一致 ✓；249 仅出现在 P1 等价性语境 ✓。
- 审查记录表互指：R1/R2 行的 verdict、问题计数、记录文件路径与 `docs/audits/` 实际文件一致；R3 空行待本记录回填 ✓。
- 横切 6 诚实红线、横切 8 ratchet 双件套、横切 9 三锚点表述与 R2 通过版一致，无回归 ✓。

---

## 3. 六维度终审意见（任务 C）

| 维度                       | 结论                | 说明                                                                                                                                    |
| -------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| ① 合规（结构/粒度/状态机） | **PASS**            | 九节齐备含 `## 规则`；粒度单 plan 可闭环；17 工项全 `todo` 无预填。唯一瑕疵为规则 6 引用不存在的 Plan 列（m-R3-1，Minor）。             |
| ② 内部一致性               | **FAIL（1 Major）** | G1-G4 公式/表/图三处自洽，但「横切 5」错位指针 4 处（M-R3-1）使 MV 对账链路与 mission 门禁链路引用悬空。                                |
| ③ 事实基础（live 核验）    | **PASS**            | 199 处负向等待、203 冻结样本、复用三层现状、ratchet 先例均经 live 复核；残留 `Emulation.*` 时钟 shim 一处表述不准（Minor，R1 已裁定）。 |
| ④ mission 对齐             | **PASS（带残留）**  | description 四项齐、variant/commitFormat/commands 齐备；exitCriteria 内容已同步；指针错位计入 M-R3-1；commands 占位符 Minor。           |
| ⑤ 门禁纪律                 | **PASS**            | G1-G4 可判定、方向统一、与 P2 验收不冲突；采样协议齐；ratchet 双件套可执行；横切 7 收敛/升级判据自洽。                                  |
| ⑥ 遗漏与风险               | **PASS**            | worktree 外部化+交叉披露、H1 早期人验、冻结/噪声协议、lesson 19 锚点均在册；仅 P5 可行分支正文归属（Minor）。                           |

---

## 4. 最终裁定

- **Verdict：`revised`**
- 唯一 Major：**M-R3-1**——4 处「横切 5」应为「横切 3」（roadmap:32、roadmap:106、mission:3、mission:31）。这是 R2 口径重写后的指针残留，属机械修正，一处批量替换即可。
- Minor 4 项（m-R3-1…m-R3-4）建议顺带吸收，均不阻塞终审。
- R2 三条主修中 N-1 与 M-R2-2 确认真修且质量良好；M-R2-1 内容已同步、指针未同步。完成 M-R3-1 修正后本路线图可进 **approved**（可执行一次轻量 Round 4 复核，仅核对 4 处指针）。

## Resolution 附录（执行会话）

- M-R3-1（4 处「横切 5」错位指针）: 已修——roadmap:32、roadmap:106 与 mission description/exitCriteria 四处「横切 5」统一改为「横切 3」，live grep 确认两文件再无 G1-G4 语境下的「横切 5」残留。
- m-R3-1（Plan 列）: 已修——Phase Status 表补 `Plan` 列（初始 `—`），规则 6 表述同步为「回填至 Plan 列」。
- m-R3-2（Emulation._ 表述）: 已修——:39 改为「时区/viewport/touch 走 `Emulation._`、时钟为页内 `Runtime.evaluate` shim（Wave 14）」。
- m-R3-3（P5 可行分支归属）: 已修——:27 补「判定可行则经横切 7 预授权追加 R.n 或人工确认追加工作项」。
- m-R3-4（commands 回填挂 B1.3）: 已修——B1.3 交付范围补「回填 mission commands.bench:flux-cli 确切实现」（占位符本体保留至 P0.1 落地，过渡态在册）。

## Resolution 附录（执行会话）

- M-R3-1: 4 处「横切 5」指针全部改为「横切 3」（MV 行/横切 9-③/mission description/mission exitCriteria）。
- Minor ①②③④: 全部修正（规则 6 改注记式回填；时钟 shim 表述更正为 Wave 14 页内 Runtime.evaluate in-page shim；P5 落地归属落正文；bench:flux-cli 占位回填挂到 B1.3 交付项）。
