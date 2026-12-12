# arm12 审计范围与维度矩阵

> 本轮（r12）审计维度的增量选择与包簇覆盖。基础维度全域覆盖由 r1（arm-index）及 r2–r11 各轮累计完成；本表只声明 arm12 的**增量对象 × 维度**，不重复历史 ✅ 格。

## 包簇复杂度快照（拟制时口径，执行时以 live 重新枚举）

同 `docs/audits/arm-index.md` Package Cluster Index（core/runtime/basic/designer = S 级；foundation/scheduling = A；office/content = B；ai = B；mobile = C）。r12 审计对象聚焦增量面与 r11 未走查面，不做 S 级全簇重扫。

## 增量对象 × 维度覆盖表

| 工作项 | 对象                                                                                                                           | 维度（deep-audit 编号 / skill）                                                                     | 依据                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| MA1.1  | `ab8fb14e6`（R1 stream envelope / R2 json id / R7 calendar compiler-bail）+ `3a042c7bf`（perf-diagnostics 已提交面，WIP 避让） | 03 API 契约 / 04 状态所有权 / 05 订阅精度 / 06 异步取消 / 09 渲染器契约 / 13 类型边界 / 19 错误传播 | arm11 交付后的代码增量                                  |
| MA1.2  | arm11 R1–R7 修复声明 vs live                                                                                                   | diff-standards-and-spec-review                                                                      | 修复真实性复核惯例（r11 MA1.2 先例）                    |
| MA1.3  | arm10 Deferred（P2×14/P3×39）+ arm11 Deferred（D3/R7-e2e/watch-only；D1 已裁只引用）                                           | implementation-contract-review                                                                      | 存量裁决惯例                                            |
| MA2.1  | i18n 绕过族（D3 深挖）+ `ab8fb14e6` 后字符串增量                                                                               | open-ended-adversarial-review                                                                       | arm11 MA2.2 next-round 候选；带去重通道                 |
| MA2.2  | 诊断/调试面（performance-table 诊断、nop-debugger、flux-test-server cli/artifacts）                                            | open-ended-adversarial-review                                                                       | FW 轨并行域 + arm11 未覆盖面；带去重通道                |
| MA3.1  | 设计器族复杂页面（flow/report/spreadsheet host 面）                                                                            | ui-ux-audit（A–O + 四协议）                                                                         | r11 已走查 CRUD/formflow/flowmall 25 页，设计器族未走查 |
| MA3.2  | AI 族 + 移动端族页面                                                                                                           | ui-ux-audit                                                                                         | 同上增量                                                |
| MA3.3  | scheduling/calendar/gantt 复杂组件复核 + R7 e2e E 轨补跑                                                                       | complex-component-display-operability                                                               | arm11 R7 单测钉转正后的 e2e 补跑义务 + 组件级复核       |

## 显式排除（不重复审计）

- r1–r11 已全域 ✅ 的结构/运行时/代码质量/测试/文档/安全维度基础覆盖。
- r11 已走查的 CRUD/主子表 8 页、表单流/日历/sundial 8 页、流程/商城/AI/MES/ITAM 9 页（r12 仅在有新增量时回看）。
- 在飞 dialog-edit-locality WIP 未提交文件（WIP 避让纪律）。
- arm8/9/10 Deferred 区维持台账只登记（successor 候选经 MA1.3 裁决）。

## P0/P1 处理通道

- P0 → 即时通道（就地修复或异步注入 plan），不进批量修复。
- P1 → MR1.0 裁决后 R1..Rn 展开。
- P2/P3 → 本 index Deferred 区登记，不立项。
