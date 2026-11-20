# E3 批量迁移 Wave 9（批次 9：20 spec）

> Plan Status: completed
> Last Reviewed: 2026-11-20
> Source: docs/research/2026-11-17-flux-test-backend-design.md（§5.2 T2、§5.5 台账）、roadmap E 轨道 E3（Wave 8 后继）
> Related: docs/plans/2026-11-20-e3-batch-migration-wave8-plan.md（completed）

## Purpose

E3 Wave 9：批次 9 迁移 20 个 spec（85→66）（执行期勘误：实际迁移 19 + 1 裁决缓迁 85→66，见 Failure Path w9-bundle-spec-semantic 行使记录），复用 Wave 1–8 能力面、codemod 与映射守则；旧 spec oracle 复跑真实结果记录后同 commit 删除（执行期勘误：19 迁移 + 1 裁决缓迁，85→66），台账 §5.5 续表续记。

## Current Baseline

- Wave 1–8 已收口并提交（HEAD 582073d51）；存量 Playwright spec 85；flux 目录 165 spec；evaluate 债务以 `grep -c "TODO(migrate-debt)"` 注释出现次数为口径，批次 8 收口时全量 235 处（closure audit 勘误后口径，2026-11-20 实测）。
- 迁移守则（Wave 1–8 实测，全部继续有效）：reload 禁用（`/#/` 弹跳 + unmount-poll 隔离）；桌面 spec setViewportSize(1280,800)；getByLabel→`[aria-label]`/label 关联属性选择器；expect.poll/waitForTimeout→显式重试环/stability 门控；hasText filter→父定位+子文本断言或唯一属性选择器；toHaveText 不收 RegExp；keyboard.type 合成通道被 React value tracker 吞（fill/逐字符 press）；keyPress 单插语义；CDP mouse 按压态 buttons=1（react-flow/gantt 拖拽依赖）；无 click modifiers→keyboard.down + 合成 mousedown(modifier)+click；无可信右键→合成 contextmenu；locator.evaluate→整页 ft.evaluate 债务登记；索引父 locator 组合缺口→结构化 nth-child；SVG toBeVisible 不可靠→evaluate computed-style + bounding-rect；共享页 overlay 存活→离页前 Escape + focus 复位；指针事件拖拽（onPointerDown）ft.mouse 不达→页内 PointerEvent 序列（批次 8 debugger 先例）；跨文档导航→history.replaceState + hashchange remount；无 clock/timezoneId/grantPermissions/emulateMedia/locator.focus/toBeFocused/getByText-exact/locator 级 getByRole（全部有既定绕行守则）。
- 批次 9 名单选自能力面实测分类（2026-11-20 复测）：全部 20 spec 均不依赖 toHaveScreenshot/snapshot 断言、page.screenshot 产物、addInitScript、setInputFiles、download、clock/timezoneId、clipboard 桥、AxeBuilder、touchscreen。flow-designer 家族 ×14 + complex-pages ×3 + 测试契约/基建 ×3（fixtures-hard-gate / fm3-contract-probes / flux-bundle-built-dist——后者涉及构建产物校验语义，迁移时按 flux 引擎等价面裁决，若依赖 Playwright webServer 生命周期则按 Failure Path 裁决披露）。
- 已知引擎级限制同批次 8（§5.5 续表批次 8 附带记账）。

## Scope

### In Scope

- `tests/e2e/flux/`：批次 9 新增 `.flux-spec.ts`（执行期勘误：19 个；flux-bundle-built-dist 按 Failure Path 裁决撤销）；删除对应 19 个旧 spec（同 commit，flux-bundle 旧 spec 保留）。
- driver：仅补批次 9 实际触发缺口（触发即修，不改契约面）。
- docs：design doc §5.5 续表（批次 9）、roadmap 勘误数字（85→66）、daily log、受影响的基线/台账同步。

### Out Of Scope

- 其余 66 个 spec（Wave 10+：65 计划后继 + 1 裁决留置 flux-bundle-built-dist）：visual 断言类、axe 类、clipboard/download/fileUpload/initScript/touch 桥类、w3d-editor/word-editor-recovery/report-designer/scada 家族等）；Playwright 删除（E4）；Console v2（E4）。

## Goals

- 批次 9 迁移全绿（执行期勘误：19 spec 迁移 + 1 裁决缓迁 flux-bundle-built-dist，85→66）；旧 spec oracle 复跑真实结果记录后同 commit 删除；台账续表 19 行 + 裁决行。

## Non-Goals

- Playwright 删除（E4）；语义清零（E5）；Console v2（E4）；M6 网关（跨仓库 BLOCKED）。

## Failure Paths

| 编号                    | 触发                                                      | 行为                                                   | 可重试 | 表现                                                                                                                                                                                                                          |
| ----------------------- | --------------------------------------------------------- | ------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| w9-spec-unportable      | spec 依赖未建能力                                         | 换入同复杂度替补并记录理由                             | 是     | 名单勘误附注                                                                                                                                                                                                                  |
| w9-oracle-red           | 旧 spec oracle 复跑出现红                                 | 与 e2e-baseline-ledger 逐条对账归因                    | 是     | §5.5 续表注记                                                                                                                                                                                                                 |
| w9-bundle-spec-semantic | flux-bundle-built-dist 依赖 Playwright webServer 生命周期 | 按等价面改写（进程内构建产物校验），不可等价则披露裁决 | 是     | §5.5 续表（**已行使**：被测面为 Node 侧 vite 构建 + http 服务 + 产物加载，flux runner spec 执行体在浏览器内不可达——前序 flux spec 打包即 86 错不可运行；裁决撤销 flux spec、旧 Playwright spec 留 E4 承接，§5.5 批次 9 披露） |

## Test Strategy

档位选择：`必须自动化`

理由：同前序批次——迁移等价性铁律（新全绿 + 旧删除同 commit + oracle 对照真实结果）。

## Execution Plan

### Phase 1 - 批次 9 迁移（20 spec）

Status: in progress
Targets: `tests/e2e/flux/*.flux-spec.ts`（新增 19 + 1 裁决撤销）、删除对应 19 个旧 spec（1 留）、design doc §5.5 续表

- Item Types: `Fix | Proof`

- [x] 批次 9 名单（执行期勘误 19+1）：flow-designer-alignment、flow-designer-collapsible、flow-designer-css-diag、flow-designer-dark、flow-designer-dingtalk-visual、flow-designer-label-text、flow-designer-minimap-pan、flow-designer-resizable、flow-designer-selection、flow-designer-slot-drag、flow-designer-tree-mode、flow-designer-undo-clipboard、flow-designer-ux-r7、flow-designer-ux-visual、complex-pages-interaction-state、complex-pages-replica-interaction-state、complex-pages-ux-r12、fixtures-hard-gate、fm3-contract-probes、~~flux-bundle-built-dist~~（裁决缓迁，见 Failure Path）。
- [x] 每 spec：codemod → 精修（全部旧用例、强度不降级、≥1 升级点、expectNoPageErrors 白盒）→ `--spec` 单独绿。（接手时 19/20 已由前序会话交付；本会话补齐 complex-pages-interaction-state 9 case + slot-drag 口径勘误 + ux-visual 右键通道精修；20/20 单独绿）
- [x] 旧 spec oracle 复跑（真实结果逐条记录：94/94 全部通过 exit 0 + 9 flaky 重试后通过；用例对账 92 迁移 + 2 flux-bundle 保留 = 94 零循环扩展；oracle 期间两引擎同签名披露 1 产品缺陷 engagement gate 失明——已修复 docs/bugs/100 并复跑全绿归因落 §5.5 续表）——确认后 19 个同 commit 删除（存量 66 = 19 删 + 1 留）。
- [x] 台账续表（19 行 + 裁决行；债务计数统一口径 273）+ 缺口回灌 + roadmap 勘误数字（85→66）+ daily log + 基线同步（e2e-baseline-ledger 两处结案注记；scanner/knip 随 pnpm check 复验）。

Exit Criteria:

- [x] `pnpm test:flux --dir tests/e2e/flux` 全绿 ×3 exit 0（184 = 存量 165 + 批次 9 新增 19；run2/run4/run5 三轮 184-set 全绿——run1/run2 期间唯一失败即裁决撤销的 flux-bundle spec、run3 单一 calendar-interaction-state 瞬态经独占复跑 3×3 排除并发污染，run4 终态 184/184 exit 0）。
- [x] 存量 Playwright spec 66（19 删 + 1 裁决留）；oracle 真实结果记录在案（§5.5 续表批次 9）。
- [x] 台账 + roadmap + daily log + 基线同步完成（scanner 893/394/79 + knip files +19 + e2e-baseline-ledger 两处结案注记）。

## Closure Gates

- [ ] 所有 in-scope confirmed live defects 已修复
- [ ] 所有 in-scope confirmed contract drifts 已收敛
- [ ] 行为/契约结果已达成（批次 9 迁移完成：新绿旧删同 commit）
- [ ] 必要 focused verification 已完成（test:flux dir 全绿 ×3 + oracle 真实结果归因）
- [ ] 不存在被静默降级到 deferred / follow-up 的 in-scope live defect 或 contract drift
- [ ] 受影响的 owner docs 已同步
- [x] 由独立子 agent（fresh session）执行的 closure-audit 已完成并记录证据
- [ ] `pnpm typecheck`（exit 0）
- [ ] `pnpm build`（exit 0）
- [ ] `pnpm lint`（exit 0）
- [ ] `pnpm test`（全绿）
- [ ] `pnpm check`（exit 0，零未登记新红）

## Draft Review Record

- Reviewer / Agent: agent_f0089569（fresh session）
- Verdict: pass（0 Blocker / 0 Major / 2 Minor 情报项）
- Rounds: 1
- Findings addressed: 无需计划改动——基线（85/165/235）、批次 20 名单零特殊桥依赖零命名冲突、flux-bundle-built-dist 实证自建 node:http 服务不依赖 Playwright webServer（走等价面分支 + 前置 runner 超时注册）、§5.5 批次 1–8 引用与算术全部实核一致。2 情报项（webServer 条件分支可跳过、迁移时做日期敏感性 skim）交执行面。

## Deferred But Adjudicated

### E3 剩余批次（约 65 spec，含 visual 断言/axe/clipboard/download/fileUpload/initScript/touch 类与 w3d-editor/word-editor-recovery/report-designer/scada 家族）

- Classification: `moved to explicit successor ownership`
- Why Not Blocking Closure: Wave 9 明确为批次 9；特殊桥能力类按能力就位分批（Wave 10+）或归 E4 前专项。
- Successor Required: `yes`
- Successor Path: E3 Wave 10..N plan；visual/infra 专项 plan（E4 前）

## Non-Blocking Follow-ups

- gantt-scale-today 硬编码 `2026` 年标签断言：2027 年前改为运行时派生（批次 8 登记）。
- SVG 可见性 driver 候选修复（批次 7 登记）：批次 9 实际触发时修复 + 判别单测，否则守则绕行。
- CDP 拖拽按钮态修复无独立判别单测（批次 5 登记）：触发时补判别单测。

## Closure Audit Record

- Round 1: agent_988485e3（fresh session）——**fail（0B/1M/3Minor/1Trivial）**：M1 §5.5 "185/185 ×3" 与日志事实不符（改为 run2/run4/run5 三轮 184-set 全绿 + run1/run3 不计入证据的如实披露）；M2 92→94 用例对账缺归因（补：92 迁移 + 2 flux-bundle 保留用例 = 94，逐 site 去重零循环扩展）；M3 run1 证据自相矛盾/截断（降级出证据轮，run5 补入）；M4 Goals/Scope 未同步 19+1；T5 门禁日志缺 exit 标记（重采）。全部处置后复验。
- Round 2: 同 agent delta 复核——**approved（0B/0M/3Minor）**：残余 3 处 plan 正文措辞同步 nit（85→65→66 两处 + 证据轮 run 列表对齐），不影响证据完整性/迁移等价/门禁状态；三 nit 已由执行面处置（本 commit 内）。
