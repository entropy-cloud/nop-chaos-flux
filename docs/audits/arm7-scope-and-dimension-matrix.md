# arm7 审计范围与维度矩阵（差异化覆盖表）

> 2026-12-05 M0 产出 · Roadmap: `docs/backlog/audit-remediation-r7-roadmap.md`
> 本矩阵不是全仓 23 维全量矩阵（r6 已完成，见 `arm6-scope-and-dimension-matrix.md`），而是第七轮的**差异覆盖表**：标注每包簇在 r1–r6 的审计密度与本轮的增量审计动作。

## 1. 包簇 × 本轮动作

| 包簇                                                          | r1–r6 审计密度                                | 本轮动作                                                                         | 工作项              |
| ------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- | ------------------- |
| `flux-core`/`flux-formula`/`flux-compiler`/`flux-action-core` | 极高（r6 MA1.2 + MA2.1，13 P0/P1 修复史）     | 不整体重扫；仅 MA2.1 对并发/取消语义做信号驱动残差挖掘 + R2 修复复核             | MA1.2, MA2.1        |
| `flux-runtime`/`flux-react`/`flux-bundle`/`flux-i18n`         | 高（r6 MA1.2）                                | 不整体重扫；MA2.1 残差 + R2/R3 修复复核                                          | MA1.2, MA2.1        |
| `flux-renderers-basic`/`form`/`form-advanced`/`data`          | 高（r6 MA1.3）                                | R3 修复复核；不整体重扫                                                          | MA1.2               |
| `flux-renderers-content`/`layout`                             | 中高（r6 MA1.3 + MA2.2）                      | R3 修复复核                                                                      | MA1.2               |
| `flux-renderers-3d`/`map`/`graph`/`dashboard`/`pivot`         | 高（arm5 MA3.1 + r6 MA1.4）                   | R4 修复复核；MA1.3 fresh 深挖之一部分                                            | MA1.2, MA1.3        |
| `flux-renderers-industrial`                                   | 高（r6 MA1.4 + HCA 历轮）                     | R4 修复复核                                                                      | MA1.2               |
| `flux-renderers-scheduling`                                   | 极高（r1–r5 多轮）                            | 不重扫                                                                           | —                   |
| `flux-renderers-ai`/`mobile`                                  | 高（r6 MA1.4 + arm5 MA3.2/3.4）               | R4 修复复核；MA1.3 fresh 深挖之一部分                                            | MA1.2, MA1.3        |
| 设计器 12 包（editor/flow/page/report/spreadsheet/word）      | 极高（r6 MA1.5：3 P0 + 10 P1）                | R5/R6 修复复核                                                                   | MA1.2               |
| `flux-print-*`/`flux-xlang-*`/`flux-code-editor`              | 中（r6 MA1.6：0 P0/P1 但 11 P2/P3）           | MA1.3 fresh 深挖之一部分                                                         | MA1.3               |
| `nop-debugger`/`nop-debugger-ai`                              | 中 + **新增未审增量**                         | MA1.1：frozen protocol `record.*` v1（`986ca9b78`，plan 2598）深审               | MA1.1               |
| `flux-test-server`/`flux-test-driver`/perf-harness            | 高（r6 MA1.1：2 P1 + 20 P2/P3，密度全仓最高） | MA1.3 fresh 深挖（避让 arm6 Deferred 登记）+ R1 修复复核 + MA2.1 daemon/CDP 边界 | MA1.2, MA1.3, MA2.1 |
| `flux-guide/scripts/delivery/*`                               | **新增未审增量**                              | MA1.1：compiler plugin 锁定（`99906c073`）深审                                   | MA1.1               |
| `ui`/`tailwind-preset`/`theme-tokens`                         | 高（r6 R6 修复）                              | R6 修复复核                                                                      | MA1.2               |
| playground `apps/playground`                                  | 高（arm3–arm6 MA3 多轮）                      | MA3：64 复杂页中从未逐页走查的 46 页（6 子批）+ R6 UI/UX 修复复测                | MA3.1a–MA3.3b       |

## 2. 维度 × 本轮重心

| deep-audit 维度                             | 本轮重心                                                  | 归属          |
| ------------------------------------------- | --------------------------------------------------------- | ------------- |
| 01/02/03（架构边界/API 面）                 | 仅对新合入增量（nop-debugger protocol、delivery scripts） | MA1.1         |
| 04/05/07/08（状态/响应式/生命周期/验证）    | R1–R6 修复引入面复核                                      | MA1.2         |
| 06/19（异步/错误传播）                      | 高残留包簇深挖 + MA2.1 并发取消残差                       | MA1.3, MA2.1  |
| 09/10/11/12（渲染器契约/样式/UI 组件/Slot） | 不重扫（r6 已覆盖，门禁已硬）；仅修复复核涉及时核对       | MA1.2         |
| 13/14/15/16/17/18/20                        | 不整体重扫；发现驱动                                      | —             |
| **21/22/23（显示定位/集成接线/测试假绿）**  | 高残留包簇 fresh 深挖主维度 + MA1.2 修复复核              | MA1.2, MA1.3  |
| A–O + P-1~P-4（UI/UX 协议）                 | 46 个从未逐页走查复杂页                                   | MA3.1a–MA3.3b |
| 开放式对抗（信号驱动）                      | 核心管线并发/取消残差；安全 + 补丁坏味兄弟                | MA2.1, MA2.2  |

## 3. 显式避让面

1. **`arm6-index.md` Deferred 区（55 P2 + 42 P3）**：本轮审计若命中同一条目，登记「arm6-deferred-duplicate」不重复立项；MA1.3 执行前必须通读该区。
2. **r1–r6 已裁决设计决定**：命中候选先核对 `docs/references/reopened-design-decisions-and-audit-adjudications.md`。
3. **硬门禁覆盖面**：`docs/references/audit-tooling.md` 已列硬门禁且当前 PASS 的机械问题不重复人工报告。
4. **并行会话在飞 WIP**：M0 实测 `git status`：除 M0 自身产出（roadmap / 矩阵 / 主索引 / mission json，未提交）外工作树 clean，无避让表；执行期间如出现新 WIP 按 r6 矩阵 §3 同款规则只读避让。
