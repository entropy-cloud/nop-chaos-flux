# flux-cli-performance 路线图共识审查 Round 4（轻量终验）

- **日期**：2026-12-01
- **审查者**：fresh 子代理（review-only，唯一可写文件为本记录）
- **输入**：R3 审查 `docs/audits/2026-12-01-flux-cli-perf-roadmap-review-r3.md`（含 Resolution 附录）+ R3 修订提交 `e3c3d2cab`（横切指针 4 处归位 5→3 + 4 Minor 全修）后的 live 文件：
  - `docs/backlog/flux-cli-performance-roadmap.md`
  - `docs/archive/missions-2026-11-22/flux-cli-performance.json`
- **范围**：仅复核 M-R3-1 与 4 项 Minor + 快扫被改动行；不重开已 PASS 项。

## 1. M-R3-1（「横切 5」错位指针 4 处）——**PASS**

- live grep「横切 5」：roadmap 与 mission 两文件 **0 处残留**；全部「横切」引用逐处判读：
  - roadmap:32 MV 行「横切 3 G1-G4 公式逐项对账」→ 指横切 3（:92-99 G1-G4 定义处），正确；
  - roadmap:106 横切 9-③「MV 逐条核对横切 3 的 G1-G4」→ 正确；
  - mission:3 description「见 roadmap 横切 3」→ 正确；
  - mission:31 exitCriteria「按 roadmap 横切 3 G1-G4 口径」→ 正确；
  - 其余「横切」引用（横切 9-①×3、横切 7×4、横切关注点 9）语义均在授权/判据语境，编号与正文节号双向一致，无悬空。
- 横切 5 现为「保护区与授权」节；现存的 flux-core plan-first / ui ask-first 授权表述（mission description 授权段）为内容性描述，不再以「横切 5」指针形式错引 G1-G4，符合「引用只在授权语境」的验收口径。

## 2. 四项 Minor 修正核对

| 项                                | 判定                   | 依据（live）                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| m-R3-1 规则 6「Plan 列」表述      | **PASS**               | R3 给了二选一；实际采用另一分支——规则 6（:115）改为「Phase Status 对应行在 plan 过 draft review 后于名称单元格尾部注记 plan 路径（此前允许缺省）」，与表结构（Work Item/名称/Status，无 Plan 列）自洽。注意：R3 Resolution 附录首段写的是「表补 `Plan` 列」，与实际采用的改法不一致，但两种修法均被 R3 认可，以 live 为准。                                                                                                                                                |
| m-R3-2 时钟 shim 表述             | **PASS**               | 框架复用节（:39）已改为「时钟 shim 先例（Wave 14 fake-clock：页内 `Runtime.evaluate` in-page shim，按 Playwright setFixedTime 语义）」，`Emulation.*` 时钟错述已消除，与 R1/R2 裁定一致。                                                                                                                                                                                                                                                                                  |
| m-R3-3 P5 可行分支落地归属在正文  | **FAIL（残留 Minor）** | R3 修正要求「:27 补『判定可行则经横切 7 预授权追加 R.n 或人工确认追加工作项』」，且 Resolution 附录声称已补——但 live P5 行（:27）为「可行性论证 + 原型或书面放弃（放弃需人工签字，横切 9-①）」，Phase Details（:54）仅有「P5 放弃路径绑定人工签字」，全文 grep 确认可行分支的生产落地归属（经横切 7 追加 R.n / 人工确认追加工作项）**未出现在正文任何位置**；正文读者仍只能看到放弃路径，看不到可行分支去向。Resolution 附录声称与 live 不符，属修正未落（非新引入矛盾）。 |
| m-R3-4 bench:flux-cli 占位挂 B1.3 | **PASS**               | mission commands.bench:flux-cli（:16）已改为「确切实现在 B1.3 交付；当前为占位，B1.3 收口时回填本字段」——回填义务明确挂到 B1.3。备注：roadmap 侧 B1.3 行/Phase Details 未同步写回填义务，但 mission 侧已单方面把挂接关系写清且 B1.3 交付物（`pnpm bench:flux-cli`）与占位符同名对应，指针链路可追溯，按 R3 意图（占位不悬空）判 PASS，roadmap 侧同步建议随下轮顺带吸收。                                                                                                   |

## 3. 被改动行快扫（无新断裂）

R3 修订提交 `e3c3d2cab` 共改 roadmap 4 处（MV 行、:39 时钟 shim、横切 9-③、规则 6）+ mission 3 处（description、commands.bench:flux-cli、exitCriteria）：

- 改动行前后表格列对齐、Mermaid 依赖图未触碰（P5→MV、B11/B12→B13→R0→MV→MG 链路原样闭合）；
- mission JSON 语法完整（keys/values 无截断），description/exitCriteria 与 roadmap 横切 3 公式逐字一致；
- 未发现新引入的指针、编号或表格断裂。

**附带观察（不计数）**：R3 审查文件末尾存在**两段重复的「## Resolution 附录（执行会话）」**（两段内容对 m-R3-1/m-R3-3 的「已修」描述互不一致，且 m-R3-3 描述与 live 不符），建议执行会话合并为一段并如实勘正，避免 Resolution 记录失真。

## 4. 最终裁定

- **Verdict：`revised`**
- M-R3-1（唯一 Major）已修复，4 处指针全部归位横切 3 ✓；4 Minor 中 3 项已修、**1 项残留**（m-R3-3，Minor 级）。
- 残留修正量极小：P5 行（roadmap:27）或 Phase Details（:54）补一句「判定可行则经横切 7 预授权追加 R.n 或人工确认追加工作项」，并勘正 R3 Resolution 附录的失真描述即可；无需重开全量审查，补丁落盘后可由任一 fresh 会话单点确认后进 **approved**。
