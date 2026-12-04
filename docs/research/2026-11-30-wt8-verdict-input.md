# 2026-11-30 WT8 裁决输入（单一裁决入口单文件）

> status: **材料就绪，等待人工裁决**。本文件是 roadmap §WT8 的裁决输入汇总：①程序化结论区（agent 可裁部分，全绿可复算）；②美学评审入口（评分表**全空**，分数由需求方填写）；③合并规则（逐字自冻结文件）；④人工裁决记录区（**agent 不得代填**）。裁决协议（场景清单/rubric/锚点/阈值）唯一冻结于 `docs/research/2026-11-29-wt8-verdict-freeze-draft.md`（**frozen（WT8，2026-11-30）**，改动须新 plan）。
> 诚实红线：本文件不含任何「全面超越/超越」结论——该整体表述解禁 = WT8 美学人工裁决 PASS **合取** TR8 人工双盲门禁 PASS（roadmap :148，见 §3 逐字引用），两条人工门禁均非 agent 可代行。

## 1. 程序化结论区（agent 可裁，2026-11-30 同协议复测，数字可复算）

### 1.1 TR8 三指标复算对账（复算脚本 `_tmp/wt8-verdict/reconcile-wt8.mjs` → `rerun-reconciliation.json`）

| 指标                       | 2026-11-29 基线            | 2026-11-30 复测                            | 结论                                  |
| -------------------------- | -------------------------- | ------------------------------------------ | ------------------------------------- |
| 产物完整性（flux 侧）      | 13/13 PASS                 | **13/13 PASS**                             | 零漂移                                |
| 产物完整性（Cypress 侧）   | 13/13 PASS                 | **13/13 PASS**                             | 零漂移                                |
| junit 尺寸比（s09，≤2×）   | 0.88×（942 vs 1,071B）     | **0.88×**（942 vs 1,071B）                 | PASS，与基线一致                      |
| 失败截图尺寸比（s05，≤2×） | 0.091×（4,128 vs 45,459B） | **0.091×**（4,128 vs 45,457B）             | PASS，与基线一致（cy 侧 2B 编码抖动） |
| CI 产物可解析              | PASS                       | **PASS**（双侧 junit + flux `::error` ×1） | 零漂移                                |
| gate-verdict               | PASS                       | **PASS**                                   | 程序化前置门保持绿                    |

尺寸漂移如实呈现：flux s13 静态报告 530,941B → **558,098B（+5.1%，方向=增大）**——归因 WT5–WT7 交付的 viewer/控制台增强入报告；该对为 declared 不可比对（Cypress App runner 无静态报告），不进阈值裁决。s08 视频仍 declared 不可比对（格式/默认档位 tradeoff）。计时锚点 flux 中位 82.1ms（基线 run2 197.6ms；N=5 记录值，跨侧不可比口径不变）。Cypress 版本 16.4.0 复测前核验，无漂移。

### 1.2 WT7 交互/键盘/主题程序化断言引用（agent 可裁面）

- WT7 冒烟 20/20 PASS（2026-11-29 落账，`docs/logs/2026/11-29.md`）：token 双管线解析（getComputedStyle 真值）、主题切换 color-scheme 同步、键盘 `/` 聚焦/Enter 下钻/Escape 返回、空态 testid、reduced-motion 硬降级、flake 面板 inline hex 零残留。
- WT8 复测轮新增程序化判别（`_tmp/wt8-verdict/shots/probes.json` + `verify-shot-pack.mjs` PROOF PASS）：scene 14 语义卡真实载荷（TR8 S4 真实 run，verdict=fail，expect.why 通道）、scene 15 探针卡真实应答（probe.why → verdict=visible / confidence=high，mid-run 真探针）。
- 功能维度判定输入 = 本节 + §1.1：TR8 门禁 PASS 且 WT7 断言无回退 → **功能/交互两维程序化面维持绿**（合并规则 §3 的前置门成立）。

## 2. 美学评审入口（人工双盲；分数栏全空，agent 不得代填）

### 2.1 评审材料索引

- flux 侧 15 scene：`_tmp/wt8-verdict/shots/flux/`（01–13 来自 WT7 包原样并入；14 语义卡 = TR8 S4 真实 run 报告；15 探针卡 = WT6 探针面板真应答）：
  `01-console-runner-dark.png`、`02-console-runner-light.png`、`03-console-diagnostics-dark.png`、`04-console-diagnostics-light.png`、`05-viewer-summary-light.png`、`06-viewer-failed-list-light.png`、`07-viewer-spec-detail-light.png`、`08-viewer-trace-light.png`、`09-viewer-command-tree-light.png`、`10-viewer-spec-detail-dark.png`、`11-viewer-trace-dark.png`、`12-viewer-history-light.png`、`13-viewer-history-dark.png`、`14-semantic-card.png`、`15-probe-card.png`。
- PW 对照包：`_tmp/wt8-verdict/shots/pw/`（共 6 张：`05-summary.png`、`06-failed-list.png`、`07-failed-detail.png`、`08-trace-viewer.png`、`10-failed-detail-dark.png`、`11-trace-viewer-dark.png`；declared 缺席记录见 `_tmp/wt8-verdict/shots/probes.json` §pw-scenes.declaredAbsent）。
- Cypress 第三列参考索引：`_tmp/wt8-verdict/cy-reference-index.json`（**仅参考不评分**——不入五维均值对照基线）。
- 场景逐项映射（flux/PW/cy + declared 注记）：冻结文件 §1 表。

### 2.2 评分表（15 scene × 五维 × flux/PW 双列——**全部留空待人工填写**；PW declared 缺席 scene 该行 PW 列记 N/A 不计均值，评分锚点见冻结文件 §3）

| scene                      | flux 层级 | flux 清晰 | flux 一致 | flux 反馈 | flux 暗亮 | PW 层级 | PW 清晰 | PW 一致 | PW 反馈 | PW 暗亮 |
| -------------------------- | --------- | --------- | --------- | --------- | --------- | ------- | ------- | ------- | ------- | ------- |
| 01 console-runner          |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 02 console-runner          |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 03 console-diagnostics     |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 04 console-diagnostics     |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 05 viewer-summary          |           |           |           |           |           |         |         |         |         |         |
| 06 viewer-failed-list      |           |           |           |           |           |         |         |         |         |         |
| 07 viewer-spec-detail      |           |           |           |           |           |         |         |         |         |         |
| 08 viewer-trace            |           |           |           |           |           |         |         |         |         |         |
| 09 viewer-command-tree     |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 10 viewer-spec-detail dark |           |           |           |           |           |         |         |         |         |         |
| 11 viewer-trace dark       |           |           |           |           |           |         |         |         |         |         |
| 12 viewer-history          |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 13 viewer-history dark     |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 14 viewer-semantic-card    |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |
| 15 console-probe-card      |           |           |           |           |           | N/A     | N/A     | N/A     | N/A     | N/A     |

单项 <3 缺陷条目区（人工填写，无则记「无」）：

-

### 2.3 TR8 双盲任务卡交叉引用（T1–T5，覆盖 S1–S13；协议全文 = TR8 报告 Appendix A）

| 卡            | 覆盖           | 材料入口                                                                                                    |
| ------------- | -------------- | ----------------------------------------------------------------------------------------------------------- |
| T1 失败定位   | S1、S2、S3、S4 | `_tmp/flux-tr8-harness/out/flux/s13/flux-report/index.html`（含 S1–S4 语义/错误面）；`cypress/out/s01–s04/` |
| T2 产物完整性 | S5、S6、S7、S8 | `out/flux/s05–s08/` run dirs；`cypress/out/s05–s08/`                                                        |
| T3 CI 面      | S9、S10        | `out/flux/s09/junit.xml`、s10 github 指令；`cypress/out/s09/junit-run1.xml`                                 |
| T4 历史回看   | S11、S12       | `out/flux/s11、s12` analytics；`cypress/out/s11、s12/junit-run1–5.xml`                                      |
| T5 体验计时   | S13            | flux s13 报告；cypress `npx cypress run` 交互面 / mp4                                                       |

## 3. 合并规则（逐字自冻结文件 `docs/research/2026-11-29-wt8-verdict-freeze-draft.md` §4，frozen）

> - 程序化面（功能/交互）exit 0 是美学评审的**前置门**：程序化红时 WT8 不进入美学评审。
> - 美学裁决 = 人工双盲评审多数意见；agent 只产出材料（截屏包 + probes.json + 本表），不得代填美学分数。
> - 合并阈值（frozen）：功能维度不满足（TR8 门禁非 PASS 或 WT7 程序化断言回退）→ 直接 fail（无论美学分）；美学总分（五维均值）**flux ≥ 对照 且无单项 <3** → 「美学维度不劣于对照」结论；任一单项 flux <3 → 记缺陷条目并阻断「不劣于」结论。
> - 整体表述解禁条款（roadmap :148 逐字引用）：**「红线归属：TR8 门禁 scoped 的报告对比结论解禁于 TR8 人工双盲门禁；『flux 原生全面超越』整体表述解禁于 WT8（合取 TR8 门禁，严于彼轨、不放松彼轨）。」**——即「全面超越」结论 = WT8 美学人工裁决 PASS **合取** TR8 人工双盲门禁 PASS，两条人工门禁均非 agent 可代行。

## 4. 人工裁决记录区（需求方落笔；agent 不得代填——本节留空即重启事件）

- 美学五维分数（§2.2 表填写后此处落每维均值 + flux vs PW 对照结论）：
-
- 单项 <3 缺陷条目清单：
-
- TR8 双盲门禁结论（Appendix A 协议执行后，含分侧/合计完成率数字）：
-
- 「flux 原生全面超越」整体裁决（解禁条件 = 上两条 PASS 合取；勾选其一）：
  - [ ] PASS（解禁整体表述）
  - [ ] FAIL（登记缺陷/后续工作项）
- 裁决人 / 日期：
-

## 5. 复算指令（全部数字可复算）

```bash
cd _tmp/flux-tr8-harness
npx cypress --version                      # 16.4.0 协议预检
node flux-main.mjs > logs/flux-run-wt8.jsonl 2>&1
TR8_PORT=46922 node cypress-main.mjs > logs/cypress-run-wt8.jsonl 2>&1
node metrics/collect.mjs both && node metrics/measure-timing.mjs && node metrics/gate.mjs
node ../wt8-verdict/reconcile-wt8.mjs      # → ../wt8-verdict/rerun-reconciliation.json
node ../wt8-verdict/verify-shot-pack.mjs   # 截屏包完整性判别
node ../wt8-verdict/gen-cy-index.mjs       # cy 第三列参考索引
```
