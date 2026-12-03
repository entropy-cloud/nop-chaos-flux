# arm5 Master Index（Audit Remediation Round 5）

> Status: active（2026-12-03 M0 初始化）
> Roadmap: `docs/backlog/audit-remediation-r5-roadmap.md`（工作项状态唯一权威）
> 矩阵: `docs/audits/arm5-scope-and-dimension-matrix.md`

## 基线区（M0 实测 2026-12-03）

| 门禁                               | 结果                                                | 备注                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HEAD                               | `45be3204c`                                         | 含 arm4 未提交修复 + 并行会话在飞 WIP（见矩阵 §3 避让表）                                                                                                                                                                                                                                                                          |
| `pnpm typecheck`                   | exit 0（48/48 workspace tasks；47 包 + playground） | 全绿                                                                                                                                                                                                                                                                                                                               |
| `pnpm check`（非短路 39 门禁实测） | **33 PASS / 6 FAIL**                                | 6 FAIL：`check:scanner-baselines`（4 计数超基线：suspects 1001>986, async 455>444, perf 127>123, non-retained 164>162）、`check:audit-ui-consistency-gaps`、`check:duplicates-baseline`（577>573）、`check:jsdom-pragma-whitelist`、`check:knip-baseline`、`check:deps-baseline`（live 55 vs reg 63）。归入 `MR0.2` 逐项溯源与治理 |

## 报告登记表

| Work Item | 报告路径                                                                                                                               | P0  | P1  | P2/P3                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- | --- | --- | -------------------------------------------------------------------- |
| M0        | 本文件 + `arm5-scope-and-dimension-matrix.md` + 路线图共识审查 R1 `approved`                                                           | —   | —   | —                                                                    |
| MR0.1     | `docs/audits/2026-12-02-arm4-closure-audit.md`（Round 2 & 3 终审节）                                                                   | —   | —   | arm4 闭环（Round 3 `pass-with-minors`，0 Blocking）                  |
| MR0.2     | `docs/audits/2026-12-03-arm5-MR0.2-static-gates-remediation.md`                                                                        | —   | —   | 5/6 门禁 PASS；scanner-baselines 按共识 R1-Major-2 登记「在飞-转交」 |
| MA1.1     | `docs/audits/2026-12-03-arm5-MA1.1-core-formula-compiler-deep.md`                                                                      | 0   | 10  | 8 P2 + 3 P3                                                          |
| MA1.2     | `docs/audits/2026-12-03-arm5-MA1.2-domain-viz-renderers-deep.md`                                                                       | 2   | 13  | 7 P2 + 1 P3                                                          |
| MA1.3     | `docs/audits/2026-12-03-arm5-MA1.3-platform-tools-print-deep.md`                                                                       | 0   | 4   | 3 P2 + 1 P3                                                          |
| MA1.4     | `docs/audits/2026-12-03-arm5-MA1.4-basic-form-layout-deep.md`                                                                          | 0   | 8   | 7 P2 + 4 P3                                                          |
| MA1.5     | `docs/audits/2026-12-03-arm5-MA1.5-designer-office-deep.md`                                                                            | 3   | 16  | 7 P2 + 3 P3                                                          |
| MA2.1     | `docs/analysis/2026-12-03-arm5-open-audit-core/round-*.md` + `docs/audits/2026-12-03-arm5-MA2.1-core-adversarial.md`                   | 1   | 14  | 6 P2 + 1 P3                                                          |
| MA2.2     | `docs/analysis/2026-12-03-arm5-open-audit-platform/round-*.md` + `docs/audits/2026-12-03-arm5-MA2.2-renderers-security-adversarial.md` | 0   | 5   | 3 P2 + 1 P3                                                          |
| MA3.1     | `docs/audits/2026-12-03-arm5-MA3.1-3d-map-graph-uiux.md`                                                                               | 0   | 6   | 7 P2 + 2 P3                                                          |
| MA3.2     | `docs/audits/2026-12-03-arm5-MA3.2-ai-complex-uiux.md`                                                                                 | 0   | 7   | 10 P2 + 4 P3                                                         |
| MA3.3     | `docs/audits/2026-12-03-arm5-MA3.3-erp-dev-workbench-uiux.md`                                                                          | 2   | 8   | 9 P2 + 2 P3                                                          |
| MA3.4     | `docs/audits/2026-12-03-arm5-MA3.4-mobile-gesture-uiux.md`                                                                             | 0   | 4   | 3 P2 + 2 P3                                                          |
| Closure   | `docs/audits/2026-12-03-arm5-closure-audit.md`                                                                                         | —   | —   | —                                                                    |

## P0 追踪区（即时通道）

| P0 ID        | 发现                                                                                                                                                                                                                                     | 处置路径                                                                                                                                                                                                                                                         | 状态     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| P0-MA1.2-001 | `flux-renderers-scheduling/src/kanban/hooks/use-kanban-column-resize.ts` `handlePointerUp` 闭合旧 `getWidth` 致每次看板列宽拖拽松手回弹至拖拽前宽度                                                                                      | 即时修复：`resizeStartRef` 追踪 `latestWidth` 并在 `pointerup` 提交 `latestWidth` + 新增完整 `pointerdown -> pointermove -> pointerup`（非受控 + 受控双态）回归测试                                                                                              | `closed` |
| P0-MA1.2-002 | `flux-renderers-ai/src/engine/create-engine.ts` `runOnce` 跨 `await` 缓存裸数组下标 `assistantIndex` 无 ID 校验，在 `abort()->sendMessage()` / `abort()->clear()->sendMessage()` 下丢弃或删错第 2 轮助手消息（同源 `tool-execution.ts`） | 即时修复：`tool-execution.ts` 抽 `resolveMessageIndexById(messages, id, hint)` O(1) 校验+反向兜底，全链接入 `commitAssistant`/`commitOrDropResidue`/`executeToolCalls`/`cleanDanglingAssistantAt` + 新增双竞态回归测试 `abort-send-index-race.test.ts`           | `closed` |
| P0-MA1.5-001 | `spreadsheet-core`/`spreadsheet-renderers` `applySetCellValue`、替换路径与 `commitEditingCell` 保留旧 `existing.formula`，`recalcDocument` 立即回滚普通值覆盖与点离编辑公式                                                              | 即时修复：`applySetCellValue`/`replaceInDocument`/`replaceAllInDocument` 删除旧 `formula`；`use-selection.ts` `commitEditingCell` 按 `=` 路由至 `setCellFormula` 并保真 `cell.sheetId` + `formula-dispatch-recalc.test.ts` 回归测试（`spreadsheet-core` 237 绿） | `closed` |
| P0-MA1.5-002 | `page-designer-core` `applyTreePatches`/`resolveParent` 存在 `/__proto__/*` 与 `/constructor/prototype/*` 原型污染（`round-trip.ts` 亦用裸属性赋值）                                                                                     | 即时修复：`tree-patch.ts` `FORBIDDEN_POINTER_SEGMENTS` 阻断 + `Object.hasOwn` 守卫；`round-trip.ts` `setSafeOwnProperty` + `used.add(sid)` + `tree-patch.test.ts` 安全回归测试（`page-designer-core` 127 绿）                                                    | `closed` |
| P0-MA1.5-003 | `spreadsheet-renderers` `SpreadsheetPageRenderer` 把未 memo 的 `resolvedConfig`/`resolvedDocument` 传进 `createSpreadsheetCore` 依赖，每次编辑/选中重建核心并清空用户状态                                                                | 即时修复：`page-renderer.tsx` 对 `resolvedDocument` 与 `resolvedConfig` 按稳定原语依赖 memo 化 + `schema-integration.test.tsx` 回归测试（18/18 绿）                                                                                                              | `closed` |
| P0-MA3.3-001 | `flux-renderers-content/src/diff-view` Split View 左右两栏渲染相同混合 hunk；`diff-parse.ts` 用字符级 `diff_main` 撕碎行内编辑；`use-diff-line-maps.ts`/`diff-inline.ts` 错配 context 且 delete 分支漏滤对方文本                         | 即时修复：`diff-parse.ts` 改 `diff_linesToChars_` 行级 diff；`diff-hunk.tsx`/`diff-split-view.tsx` 增 `side` 对齐过滤与空占位行；`use-diff-line-maps.ts` 块内配对 + `diff-inline.ts` 滤除非本侧 token + `diff-view` 10/78 绿                                     | `closed` |
| P0-MA3.3-002 | `flux-renderers-content/src/diff-view/adapters/syntax-highlight.ts` 仅单层遍历 HAST，静默丢弃嵌套元素（`getDisplayName(user: User)` 渲染为 `getDisplayName(: )`，同 `P1-MA1.4-001`）                                                     | 即时修复：改为递归 `serializeHastNodes()` 支持任意深度嵌套 + `syntax-highlight.test.ts` TS/模板字符串/XML 零丢失回归测试                                                                                                                                         | `closed` |
| P0-MA2.1-001 | `flux-formula/src/compile/static-eval.ts` 绕过 `DANGEROUS_MEMBER_KEYS` 安全沙箱：编译期可篡改全局 `Math`/`$Date` 单例、泄漏 `Object.prototype`，且折叠动态计算属性键 `{ [dynKey]: 42 }`（并案 `P1-MA1.1-001/002`）                       | 即时修复（R7a）：`property.computed` 动态键返回非静态、全路径 `DANGEROUS_MEMBER_KEYS` + `Object.create(null)` + `hasOwn`、冻结 `dateHelper`、禁止返回可变静态对象/数组/函数 + `evaluator.test.ts` / `formula-compiler.test.ts` 回归测试（`flux-formula` 286 绿） | `closed` |

## P1 Finding 索引区（R1–R7b 批量修复，去重并案后 9 组）

> 完整逐 ID 清单见各报告（合计唯一 ID 199：P0×8〔全部 closed〕、P1×95、P2×70、P3×26；总量经独立 closure audit union range audit 修正）。P1 按包簇去重并案为 `R1`–`R7b` 9 个零重叠批次执行：

| 批次 | 覆盖 Finding IDs                                                                                               | 包                                                 | 状态                                                              |
| ---- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| R1   | P1-MA1.3-001..004（+P3-MA1.3-008 顺带）                                                                        | flux-test-server                                   | `closed`（38/334 绿）                                             |
| R2   | P1-MA1.4-002..008、P1-MA2.2-002、P1-MA3.3-007/008（包级）                                                      | basic/form/form-advanced/layout                    | `closed`（30 文件 / 197 用例绿）                                  |
| R3   | P1-MA1.2-005..007、010..015、P1-MA2.2-005、P1-MA3.1-004/005                                                    | 3d/map/graph/scheduling/dashboard/pivot/industrial | `closed`（7 包 2,483 用例绿）                                     |
| R4   | P1-MA1.2-003/004/008/009、P1-MA2.2-001、P1-MA3.2-001/002/004/005/007（包级）、P1-MA3.4-002/003（包级）         | ai/mobile                                          | `closed`（ai 105/871 + mobile 38/394 绿）                         |
| R5   | P1-MA3.1-001/002/003/006、P1-MA3.2-003/006（页面级）、P1-MA3.3-003..010、P1-MA3.4-001/004（+白底页头全仓清扫） | code-editor/xlang-debug/playground                 | `closed`（3 包 typecheck 绿 + 826 用例绿，ui-consistency 0 新增） |
| R6a  | P1-MA1.5-004..009、016..019（+P2/P3 顺带项不立项）                                                             | flow/page-designer/word-editor                     | `closed`（5 包 126/1161 绿）                                      |
| R6b  | P1-MA1.5-010..015、P1-MA2.2-003/004                                                                            | spreadsheet/report-designer                        | `closed`（4 包 83/722 绿）                                        |
| R7a  | P0-MA2.1-001 + P1-MA2.1-002..006 + P1-MA1.1-001..006（superset 并案）                                          | formula/compiler/action-core                       | `closed`（3 包 1,134 用例绿，8/8 P0 全闭环）                      |
| R7b  | P1-MA1.1-007..010 + P1-MA2.1-010..016、020、022                                                                | core/runtime/react                                 | `closed`（3 包 3,119 用例绿）                                     |

## Deferred 区（P2/P3，全量逐 ID 登记——P2×70 / P3×26，独立 audit union 口径）

> 严重性绑定通道：P2/P3 = deferred 记录（roadmap 横切关注点 7），不立项修复；下轮 roadmap 处理。全量清单如下（摘要见各报告对应条目）：

| Finding IDs                                    | 来源报告                                            |
| ---------------------------------------------- | --------------------------------------------------- |
| P2-MA1.1-011..018、P3-MA1.1-019..021           | MA1.1（8 P2 + 3 P3）                                |
| P2-MA1.2-016..022、P3-MA1.2-023                | MA1.2（7 P2 + 1 P3）                                |
| P2-MA1.3-005..007、P3-MA1.3-008                | MA1.3（3 P2 + 1 P3；P3-MA1.3-008 已随 R1 顺带修复） |
| P2-MA1.4-009..015、P3-MA1.4-016..019           | MA1.4（7 P2 + 4 P3）                                |
| P2-MA1.5-020..026、P3-MA1.5-027..029           | MA1.5（7 P2 + 3 P3）                                |
| P2-MA2.1-007/008/017/018/019/021、P3-MA2.1-009 | MA2.1（6 P2 + 1 P3）                                |
| P2-MA2.2-006..008、P3-MA2.2-009                | MA2.2（3 P2 + 1 P3）                                |
| P2-MA3.1-007..013、P3-MA3.1-014/015            | MA3.1（7 P2 + 2 P3）                                |
| P2-MA3.2-008..017、P3-MA3.2-018..021           | MA3.2（10 P2 + 4 P3）                               |
| P2-MA3.3-011..019、P3-MA3.3-020/021            | MA3.3（9 P2 + 2 P3）                                |
| P2-MA3.4-005..007、P3-MA3.4-008/009            | MA3.4（3 P2 + 2 P3）                                |

## Closure 审计（独立子代理）

- 独立 fresh 子代理冷审（2026-12-03，read-only + 验证命令复跑）：verdict **`pass-with-minors`**（**0 Blocker**）——11 报告完整性、8/8 P0 源码+回归测试实证、R1–R7b 抽样复跑（flux-runtime 1601 / flux-test-server 334）、7 项静态门禁独立复绿、`nthBox` 修复诚信检查、§3B 范围纪律全部 PASS；4 项 bookkeeping minors（索引头总量修正、closure-audit 文件回填、MA1.3 `P1-MA1.5-003` 标签滑移、picker-tags 豁免归属迁移事故记录）已在 MG 收口。报告：`docs/audits/2026-12-03-arm5-closure-audit.md`。arm5 正式收官。
