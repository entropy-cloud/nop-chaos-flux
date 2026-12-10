# arm9 审计范围与维度矩阵（arm9-scope-and-dimension-matrix）

> 拟制：2026-12-07 · 来源：`docs/skills/audit-remediation-roadmap-authoring-prompt.md` 步骤 1/2 · 消费方：`docs/backlog/audit-remediation-r9-roadmap.md`
> 前序收官面：arm8（`docs/audits/arm8-index.md`，2026-12-06 收官，交付提交 `2410f7b22` full-green）· arm7（`1cbc8e1e9`）

## 一、差异化诊断（步骤 0，选型依据）

- r7 全量收官、r8 差异化增量轮收官（2026-12-06）。**本轮（arm9）继续差异化增量选型（线性 roadmap）**，不做全仓重复扫描。
- arm8 收官（`2410f7b22`）之后新合入且**未经任何审计轮覆盖**的增量面：
  1. `76843c279` kanban/calendar/spreadsheet 拖拽反馈与控制列居中修复（scheduling/ui 面）
  2. `f946a0bf5` component-lab CRUD 按钮交互与 schema error 清理
  3. `b5b9466ee` flux-spec 默认 browser-error 门禁（`flux-test-driver/error-recorder.ts` + `flux-test-server/spec-loader.ts`——测试基建面）
  4. `0b720adcf`/`f5ed975be`/`29e634d5f` GV-2/3/4a 门禁语义与基线收缩（scripts/baselines 面）
  5. GV-4b-D1 六文件声明表拆分波（in-flight WIP，closure audit accepted 待交付）
  6. 在飞 dialog-edit-locality 改动（performance-table / cli.ts / calendar.tsx——并行会话 WIP，基线口径标注不立项）
- 未闭包 P1 存量（M0 汇聚实测，来源 `docs/audits/arm2-index.md` / `docs/bugs/167-*` / interaction-state ledger）：0 P0 / 4 P1（1 项触发条件已满足：P1-MA9.2-001 ai-chat 成员；bug 167 经 MA1.3 核实 live 已修复，bug note 已回写（2026-12-07））。
- **根因诊断**：非"反复复发"型——六链棘轮 + 逐轮修复复核机制在位（arm8 MA1.2 证实 15/15 修复 pass）。缺的是增量覆盖面与新视角对抗面。→ 线性差异化轮（沿 r8 形态）。

## 二、包簇复杂度分级（2026-12-07 live 实测）

| 簇                                                                          | 包数 | 源文件 | 测试文件 | 分级                         |
| --------------------------------------------------------------------------- | ---- | ------ | -------- | ---------------------------- |
| basic-renderers                                                             | 4    | 367    | 575      | S                            |
| runtime-cluster                                                             | 3    | 191    | 260      | A（密度最高，按 A 从严抽样） |
| core-cluster                                                                | 4    | 176    | 153      | A                            |
| designer                                                                    | 5    | 146    | 121      | A                            |
| foundation                                                                  | 6    | 206    | 158      | A（大文件多为 locale/工具）  |
| office                                                                      | 4    | 128    | 95       | A                            |
| scheduling                                                                  | 1    | 98     | 126      | B                            |
| ai                                                                          | 1    | 80     | 106      | B                            |
| content                                                                     | 2    | 77     | 79       | B                            |
| mobile                                                                      | 1    | 39     | 38       | B                            |
| 工具包（flux-print-_/3d/map/pivot/dashboard/graph/industrial/xlang/test-_） | 16   | —      | —        | C                            |

全仓：47 包；10 簇 31 包统计口径 1508 源文件 / 1711 测试文件。

## 三、审计工具基线（2026-12-07，WIP 工作树口径：含 GV-4b-D1 拆分 + dialog-edit-locality 在飞改动；MV 复测时按同口径对比净增量）

| 工具                                         | exit                      | 命中                                                   |
| -------------------------------------------- | ------------------------- | ------------------------------------------------------ |
| check:audit-suspects                         | 0                         | 1055（聚合 11 类）                                     |
| check:audit-runtime-raw-schema-reads         | 0                         | 0                                                      |
| check:audit-fieldframe-bypasses              | 0                         | 12                                                     |
| check:audit-async-failure-paths              | 0                         | 511                                                    |
| check:audit-hardcoded-type-dispatch          | 0                         | 0                                                      |
| check:audit-missing-renderer-markers         | 0                         | 8                                                      |
| check:audit-test-global-leaks                | 0                         | 118                                                    |
| check:audit-performance-suspects             | 0                         | 133                                                    |
| check:audit-styling-suspects                 | 0                         | 250                                                    |
| check:audit-non-retained-renderer-references | 0                         | 165 refs / 14 types（docs/components 基线受控）        |
| check:audit-reactive-render-reads            | 0                         | 23                                                     |
| check:audit-react19-optimization-candidates  | 0                         | 615（全 [info]）                                       |
| audit:knip                                   | 1（既有债务形态，非门禁） | unused files 310 / exports 363 / exported types 585 等 |

## 四、维度 × 包簇覆盖矩阵

标注：✅ 近轮已审且无未闭包 P0/P1（引 arm 轮）· ⚠️ 有未闭包 P1（引 finding）· ❓ 本轮新增审计工作项来源 · N/A 不适用。

| 维度（deep-audit 手册）    | core           | runtime              | basic                      | content/mobile                                                     | scheduling/ai                          | designer/office | foundation/infra                 |
| -------------------------- | -------------- | -------------------- | -------------------------- | ------------------------------------------------------------------ | -------------------------------------- | --------------- | -------------------------------- |
| 01–03 结构边界             | ✅ arm7/8      | ✅ arm7/8            | ✅ arm8(D1 拆分复核→MA1.1) | ✅ arm7/8                                                          | ✅ arm7/8                              | ✅ arm7/8       | ❓ MA1.1（GV-2/3/4a scripts 面） |
| 04–08 运行时状态           | ✅ arm7/8      | ⚠️ R2 修复复核→MA1.2 | ✅ arm8                    | ✅ arm8                                                            | ❓ MA1.1（kanban/calendar 拖拽修复面） | ✅ arm8         | ❓ MA1.1（flux-test error gate） |
| 09–12 渲染器/UI 契约       | N/A            | ✅ arm8              | ✅ arm8                    | ✅ arm8                                                            | ❓ MA1.1                               | ✅ arm8         | ✅ arm8                          |
| 13–15 工程/安全红线        | ✅ arm8        | ✅ arm8              | ✅ arm8                    | ✅ arm8                                                            | ✅ arm8                                | ✅ arm8         | ❓ MA2.1（恶意输入视角）         |
| 16–18 文档/命名/跨包一致性 | ✅ arm8 MA6 系 | ✅                   | ✅                         | ✅                                                                 | ✅                                     | ✅              | ⚠️ GV-4a 台账引用面→MA1.1 抽查   |
| 19 错误传播                | ✅ arm8        | ✅ arm8              | ✅                         | ⚠️ bug 167（content）→MA1.3（已核实 live 已修复，2026-12-07 回写） | ✅                                     | ✅              | ❓ MA1.1（error gate 面本身）    |
| 20 可访问性                | N/A            | N/A                  | ❓ MA2.2（无障碍视角）     | ❓ MA2.2                                                           | ❓ MA2.2                               | ❓ MA2.2        | N/A                              |
| 21–23 显示/接线/测试有效性 | ✅ arm8        | ✅ arm8              | ✅ arm8                    | ✅ arm8                                                            | ❓ MA1.1/MA3.1 复测                    | ✅ arm8         | ❓ MA1.2（arm8 R1–R4 复核）      |
| 开放式对抗（非维度表）     | ❓ MA2.1       | ❓ MA2.1             | ❓ MA2.2                   | ❓ MA2.2                                                           | ❓ MA2.2                               | ❓ MA2.1        | ❓ MA2.1                         |
| UI/UX A–O 逐页             | N/A            | N/A                  | ❓ MA3 复核轮              | ❓ MA3                                                             | ❓ MA3                                 | ❓ MA3          | N/A                              |

**❓ 未审计格收敛**：全部落入 MA1.1 / MA1.2 / MA1.3 / MA2.1 / MA2.2 / MA3.1a / MA3.1b 七个审计工作项，无遗留格。

## 五、未闭包发现清单（步骤 2 产物，修复工作项输入）

| Finding                                                                                                                                                                                                                    | 级别      | 状态                                                                                                                                                        | 触发条件                                                       | arm9 处置                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------- |
| P1-MA9.2-001（arm2）渲染器族 ComponentHandle capability 声明⊂实现漂移，ai-chat 成员未落地（`flux-renderers-ai/src/definitions/p0-renderer-bindings.ts:30-36`；原锚 `ai-renderer-definitions.ts:81-83` 因 D1 前拆分已迁移） | P1        | open                                                                                                                                                        | **已满足**（successor AD-1 已 done）                           | 预登记修复项（MR1.0 确认后展开）               |
| Bug 167 diff-view lowlight 零 grammar 注册（`flux-renderers-content/src/diff-view/adapters/syntax-highlight.ts`）                                                                                                          | P1        | **已修复**（WA-content-007 / plan 567，2026-10-12；MA1.3 live 核实，本表登记时点信息过期——勘误来源 `2026-12-07-arm9-MA1.3-unclosed-p1-adjudication.md` §2） | 不立项（bug note 状态回写归 R4 文档工具批，2026-12-07 已回写） | ~~预登记修复项~~ → 文档收口 done               |
| P1-MA2.3-001（arm2）barcode 摄像头 env INV-2 通道                                                                                                                                                                          | P1        | open                                                                                                                                                        | **未满足**（阻塞人工裁决）                                     | 只登记 + 报人工，不立项                        |
| IS-airtable-grid-001（interaction-state IS-7b）                                                                                                                                                                            | P1        | watch-only                                                                                                                                                  | 需重建复现配方                                                 | MA3.1a 复测时尝试重建；不成立则维持 watch-only |
| e2e B 类 213 项 strict 诊断语料族（根因挂 P1-MA9.2-001）                                                                                                                                                                   | P1 根因面 | watch-only 在册                                                                                                                                             | 随族收敛                                                       | 随 P1-MA9.2-001 修复评估销红面                 |

P2/P3 存量（本轮只登记不立项）：arm Deferred 区 arm5 P2×70/P3×26、arm6 P2×55/P3×42、arm7 P2×33/P3×54、arm8 P2×26/P3×56；workaround/interaction-state 台账见其 ledger。
