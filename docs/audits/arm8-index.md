# arm8 Master Index（Audit Remediation Round 8）

> Status: 执行中 · 2026-12-06 M0 初始化
> Roadmap: `docs/backlog/audit-remediation-r8-roadmap.md`（工作项状态唯一权威）
> 矩阵: `docs/audits/arm8-scope-and-dimension-matrix.md`
> 前序: `docs/audits/arm7-index.md`（r7 收官于 `1cbc8e1e9`；其 Deferred 区本轮只登记不立项）

## 基线区（M0/MR0.1 实测）

| 门禁                           | 结果                                                                                                  | 备注                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| HEAD                           | `7a8a2a982`（r7 收官 `1cbc8e1e9` 之后增量：2606/2608、slot-declaration 拆分、MMR/GV governance docs） | 工作树含并行会话在飞 WIP（kanban/calendar/spreadsheet/table 修复面），瞬态计数不立项 |
| `pnpm typecheck`               | exit 0（2026-12-06 M0 实测）                                                                          |                                                                                      |
| 非短路 `check:*` 全量（56 项） | 56/56 PASS                                                                                            | duplicates:detail 非门禁归因维持                                                     |
| `pnpm test:scripts`            | 343 passed / 2 skipped，exit 0                                                                        |                                                                                      |

## 报告登记表

| Work Item | 报告路径                                                                                                                       | P0  | P1     | P2/P3                                                                         | 状态                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ | --- | ------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| M0        | 本文件 + `arm8-scope-and-dimension-matrix.md` + 路线图共识审查（R1 needs-revision→修订→approved）                              | —   | —      | —                                                                             | done                                                                              |
| MR0.1     | `docs/audits/2026-12-06-arm8-MR0.1-static-gates-baseline.md`                                                                   | —   | —      | —                                                                             | done（56/56 主门禁 PASS + test:scripts 343 绿；duplicates:detail 非门禁归因维持） |
| MA1.1     | `docs/audits/2026-12-06-arm8-MA1.1-post-r7-increments-deep.md`                                                                 | 0   | 1      | 4 P2 + 4 P3                                                                   | done                                                                              |
| MA1.2     | `docs/audits/2026-12-06-arm8-MA1.2-arm7-remediation-recheck.md`                                                                | 0   | 0      | 1 P3（15/15 修复 pass + 4 驳回全维持 + 同族清扫零漏修）                       | done                                                                              |
| MA1.3     | `docs/audits/2026-12-06-arm8-MA1.3-high-residual-clusters-deep.md`                                                             | 0   | 0      | 2 P2 + 8 P3（每簇 2 轮收敛）                                                  | done                                                                              |
| MA2.1     | `docs/analysis/2026-12-06-arm8-open-audit-pipeline/round-*.md` + `docs/audits/2026-12-06-arm8-MA2.1-pipeline-adversarial.md`   | 0   | 0      | 5 P2 + 6 P3 + 1 观察（4 轮收敛）                                              | done                                                                              |
| MA2.2     | `docs/analysis/2026-12-06-arm8-open-audit-lifecycle/round-*.md` + `docs/audits/2026-12-06-arm8-MA2.2-lifecycle-adversarial.md` | 0   | 2      | 4 P2 + 6 P3（4 轮收敛）                                                       | done                                                                              |
| MA3.1a    | `docs/audits/2026-12-06-arm8-MA3.1a-data-office-platform-uiux.md`                                                              | 0   | 2      | 7 P2 + 20 P3（9 页；3 健康 / 4 有风险 / 2 含 P1）                             | done                                                                              |
| MA3.1b    | `docs/audits/2026-12-06-arm8-MA3.1b-saas-flow-board-uiux.md`                                                                   | 0   | 2      | 5 P2 + 11 P3（9 页；linear-board 满分 pass；arm6 cal-booking 越界复测已消失） | done                                                                              |
| MR1.0     | 裁决记录（本文件 P1 索引区）                                                                                                   | —   | —      | —                                                                             | done（7 项确认 P1：1 并案 + 1 升级，展开 R1–R4）                                  |
| R1        | `docs/audits/2026-12-06-arm8-R1-protocol-drift-fix.md`                                                                         | 0   | 2      | 3 P2 顺带收口（002/003/004）                                                  | done                                                                              |
| R2        | `docs/audits/2026-12-06-arm8-R2-dispatch-type-hijack-fix.md`                                                                   | 0   | 1      | —                                                                             | done                                                                              |
| R3        | `docs/audits/2026-12-06-arm8-R3-uiux-p1-fix.md`                                                                                | 0   | 2      | —                                                                             | done                                                                              |
| R4        | `docs/audits/2026-12-06-arm8-R4-uiux-p1-fix.md`                                                                                | 0   | 2      | 3 遗留点记录                                                                  | done                                                                              |
| MV        | `docs/audits/2026-12-06-arm8-MV-full-verification.md` + `docs/audits/2026-12-06-arm8-closure-audit.md`（pass-with-minors）     | 0   | 7 修复 | 3 Minors（已 MG 回填）                                                        | done                                                                              |
| MG        | `docs/logs/2026/12-06.md`（MG 产出）                                                                                           | —   | —      | —                                                                             | todo                                                                              |

> Finding ID 体例：`P<级别>-<工作项>-<序号>`（如 `P1-MA1.1-001`），ID 在报告产出时分配，写入本索引后不可变。

## P0 追踪区（即时通道）

| P0 ID    | 发现 | 处置路径 | 状态 |
| -------- | ---- | -------- | ---- |
| （暂无） |      |          |      |

## P1 Finding 索引区（MR1.0 裁决 2026-12-06 → R1..R4 修复）

> 裁决口径：7 项确认 P1。并案 1：`MA1.1r7-001` ≡ MA2.2 `F-01`（同根因：协议双声明漂移）。升级 1：`AR8-01`（P2→P1，payload `type` 判别键可劫持 designer 命令路由，产品命令面 + 与 arm6 原型污染族同属"payload 键污染"模式）。其余 P2/P3 登记 Deferred 区。arm7 Deferred 与已裁定项零重开。

| P1 ID                       | 报告        | 描述                                                                                                                  | 目标批次 | 修复状态                                                                                                                               |
| --------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| P1-MA1.1-001（≡MA2.2 F-01） | MA1.1/MA2.2 | `record.resume` 已入 schema（18 方法）但 TS 消费面仍 17 方法，codec 拒新方法；缺 schema↔methods 对账门禁              | R1       | done（methods/map/types/codec 同步 18；drift-gate conformance 测试；fixtures 补样例；5 测试先红后绿，包级 399/399）                    |
| P1-MA2.2-002（F-02）        | MA2.2       | `recordStatusResult.state` enum 缺 GRACE + `recordResumeResult.state` 自由字符串，协议状态机自相矛盾                  | R1       | done（GRACE 入双端 enum；resume state 收敛 7 值枚举；recordStop 保持 6 值裁定待 M6 联调复核）                                          |
| P1-MA2.1-001↑（AR8-01）     | MA2.1       | createHostActionProvider 校验后 payload 展开在 `type` 判别键后，payload `type` 可劫持 designer 命令路由（P2→P1 升级） | R2       | done（`delete args.type` 剥离 + type 后置；回归 1 红后绿；同族清扫 word-editor/flow-designer/handle 通道排除有据；flux-core 872/872）  |
| P1-MA3.1a-001               | MA3.1a      | airtable-grid 800px 下 summary bar 叠压表格数据区，elementsFromPoint 取证遮挡                                         | R3       | done（sticky→≤899px 文档流降级块；探针顶层命中行内元素；3 红后 5 绿）                                                                  |
| P1-MA3.1a-023               | MA3.1a      | doc-ocr-workbench dark 下置信徽标/低置信字段白字浅底不可读                                                            | R3       | done（语义令牌 + dark 档 + color-mix 提亮；cr 1.17→8.37，三徽标全 ≥4.5；light 不回退）                                                 |
| P1-MA3.1b-008               | MA3.1b      | crm-customer-360 活动日历重入确定性空态（refreshSource 竞态候选链路）                                                 | R4       | done（根因改判：render-nodes fragment-scope 对账整快照替换抹数据；改合并语义，公共路径同族收口；3 次往返真机 hasMonth=true；先红后绿） |
| P1-MA3.1b-019               | MA3.1b      | sundial-workbench 待办 checkbox 真实点击/键盘无响应，受控 setter 断裂，核心回路阻断                                   | R4       | done（根因改判：通路完好、完成后置动作未接线；schema 层补 onChange 动作链；真机全联动探针达标；先红后绿）                              |

## Deferred 区（P2/P3 全量登记，本轮不立项修复）

> 登记形态：按报告逐份索引（ID 以各报告体例为准，条目正文完整保留在报告内）；arm7 Deferred 区（P2×33/P3×54）本轮只登记不立项，入口 `docs/audits/arm7-index.md`。后续 roadmap 处理时以本表为入口。

| 报告                                                            | P2                                | P3                                        | 备注                                                             |
| --------------------------------------------------------------- | --------------------------------- | ----------------------------------------- | ---------------------------------------------------------------- |
| MA1.1（`2026-12-06-arm8-MA1.1-post-r7-increments-deep.md`）     | MA1.1r7-002/003/004/005           | MA1.1r7-006~009                           | 002/003/004 已由 R1 顺带收口，回填后划去                         |
| MA1.2（`2026-12-06-arm8-MA1.2-arm7-remediation-recheck.md`）    | —                                 | N-1（focus-visible 双指示器）             | 纯视觉冗余                                                       |
| MA1.3（`2026-12-06-arm8-MA1.3-high-residual-clusters-deep.md`） | MA1.3-001/002                     | MA1.3-003~010                             | 001 Console 循环、002 ended() 等待契约                           |
| MA2.1（`2026-12-06-arm8-MA2.1-pipeline-adversarial.md`）        | AR8-02/03/09/10                   | AR8 P3×6 + 1 观察                         | AR8-01 已升级 P1→R2；04/05/06/07/08 中 AR8-04/05/06/07/08 见报告 |
| MA2.2（`2026-12-06-arm8-MA2.2-lifecycle-adversarial.md`）       | F-03/04/05/08                     | F-06/07/09/10/11/12                       | F-01/F-02 已升级 P1→R1                                           |
| MA3.1a（`2026-12-06-arm8-MA3.1a-data-office-platform-uiux.md`） | MA31a-002/003/013/014/018/019/025 | MA31a-004~012/015~017/020~022/024/026~029 | 含 MA31a-029（closure audit 补登）                               |
| MA3.1b（`2026-12-06-arm8-MA3.1b-saas-flow-board-uiux.md`）      | MA31b P2×5（见报告）              | MA31b P3×11（见报告）                     | linear-board 零发现                                              |

**Deferred 合计**：P2 ×26 / P3 ×56（closure audit 补登 MA31a-029；R1 顺带收口的 3 项回填后在对应报告内标注）
