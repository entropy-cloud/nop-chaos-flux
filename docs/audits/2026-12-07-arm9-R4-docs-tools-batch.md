# arm9 R4 · 文档与门禁工具批执行报告（2026-12-07）

> 性质：纯文档/脚本批（bug note 回写、台账回写、勘误注记、清单校准、门禁脚本提交归属），先红后绿不适用（锚点红绿证据由 MR0.1 报告 `2026-12-07-arm9-MR0.1-gate-baseline-recheck.md` §二 留证）。范围依据：`docs/backlog/audit-remediation-r9-roadmap.md` R4 行 + MR1.0 裁决。

## 逐项落点表

| #   | 项                                     | 落点                                                             | 动作与结果                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | BUG-167 回写                           | `docs/bugs/167-diff-view-lowlight-zero-grammar-registration.md`  | Status 行回写 `fixed（WA-content-007 / plan 567，2026-10-12）`，注明 arm9 MA1.3 报告（`2026-12-07-arm9-MA1.3-unclosed-p1-adjudication.md` §2）为勘误来源；Fix 节标题改为"已实施"；Tests 节登记回归钉 `packages/flux-renderers-content/src/diff-view/__tests__/syntax-highlight.test.ts`；Affected Files 补回归钉路径。live 复核：`syntax-highlight.ts:12` 确为 `createLowlight(common)`                  |
| 2   | IS-airtable-grid-001 回写              | `docs/audits/interaction-state/ledger.md`（IS-7b 批 finding 行） | disposition 标注 `closed-invalid`（arm9 MR1.0 终判 2026-12-07）：MA1.3 证伪原定罪前提（schema 无"Enter 开弹层"布线）+ MA3.1a 真机定验 scrollLeft 400 全程保持零复现；证据引 `2026-12-07-arm9-MA3.1a-data-office-scheduling-uiux-recheck.md` §4；finding 描述补终判结论。状态机列保持 `found`（台账状态机无 closed-invalid 态，裁决写入 disposition 列）                                                  |
| 3   | MR0.1 治红脚本提交归属                 | `scripts/check-finite-prop-contracts.mjs`                        | 工作树改动确认完好（4 个 contractFile 锚点重锚至 D1 拆分后路径 + crud 检查拆分为 per-field 两项，contract pattern 语义逐字保留，无断言放松）；MR0.1 原无注记，已在文件头补 MR0.1 重锚注记（含红绿证据指针与 Deferred 观察）。复核运行 `node scripts/check-finite-prop-contracts.mjs` → `ok`；遗留观察（导出符号派生锚点）此前已登记 arm9-index Deferred 区（MR0.1 行），未重复登记                       |
| 4a  | R2 勘误注记（MA1.2 N-2）               | `docs/audits/2026-12-06-arm8-R2-dispatch-type-hijack-fix.md`     | 同族清扫表下补勘误注记：第 5 行 `flux-action-core/src/action-runners.ts:124` 路径在交付树中不存在，系报告撰写时路径失真；MA1.2 独立 grep 复核清扫结论成立无漏修；指向 `2026-12-07-arm9-MA1.2-arm8-remediation-recheck.md` §N-2                                                                                                                                                                           |
| 4b  | 'use no memo' 清单校准（P3-MA1.1-008） | `docs/skills/README.md` 失败模式 2                               | 发现并行 agent 已将三文件旧清单改为六文件清单，但其中 `ai-bubble/renderers/markdown.tsx:48` 与 `performance-table-page.test.tsx:225` 仅为注释提及（明示不携带 pragma），非 pragma 指令——按 live 实测再校准为 4 个真实 pragma 文件（designer-toolbar.tsx / render-nodes.tsx:346 函数级 / dynamic-renderer.tsx / use-table-row-scope-cache.ts），并补 vitest.config.ts fork 名单同步提示与注释提及排除说明 |
| 5   | P1-MA2.3-001 报人工材料确认            | `docs/audits/2026-12-07-arm9-MA1.3-unclosed-p1-adjudication.md`  | 核对存在性：§3 在案，§3.2 一页人工决策材料在案——无需动作                                                                                                                                                                                                                                                                                                                                                 |

## 验证

- `node scripts/check-finite-prop-contracts.mjs` → `[check-finite-prop-contracts] ok`（脚本本体绿）
- `pnpm test:scripts` → 47 files passed / 343 tests passed（1 optional skipped）——脚本改动（注释）后脚本测试套全绿
- 纯 docs/scripts 改动，`pnpm typecheck/build/lint` 与 e2e 不受影响面（无产品代码改动）；`node tools/plan-status.mjs --list` 与本批无关，免跑

## 附带修正（同范围契约面）

- `docs/audits/arm9-scope-and-dimension-matrix.md`：§五 Bug 167 行改标"已修复 / 文档收口 done"（R4 行范围）；§一未闭包存量行与维度矩阵第 19 行的"bug 167 未修复"陈旧表述同步勘正（避免失败模式 #9 同面漂移残留）

## 收官

- roadmap R4 行 todo → done；arm9-index P1 汇总 BUG-167 行与跨维度 BUG-167 / MR0.1 / IS-airtable-grid-001 裁决行补回写完成标注
