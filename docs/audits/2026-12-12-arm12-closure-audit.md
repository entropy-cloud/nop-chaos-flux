# arm12 — Cold Closure Audit（2026-12-12）

> 独立 fresh-context 关账审计（arm12 round 12 MV 内嵌 cold closure audit）。输入 = roadmap + arm12-index + 全部 arm12 审计/分析产物 + live repo 实测（`git status -s` / `git diff --stat` on top of `43238f2bd`、定向包测试复跑、代码锚点抽查）。未读执行会话。

## Verdict：**pass-with-minors**

零 Blocking。3 Minor（均为台账回填类，须在 MG 交付提交前修正）。核心交付（R1–R4 修复、验证链、发现追溯主体、diff 纪律）全部核验通过。

## A. Roadmap 闭路核验

| 工作项                | 状态核验                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| M0 / MR0.1            | 报告落盘、`_tmp/arm12-baseline-*.log` 存在、MR0.1 有 56+1 份逐 key log 佐证。无 premature done。                                    |
| MA1.1 / MA1.2 / MA1.3 | 三份报告齐，终裁数字与 index 行一致（MA1.1：0P0/0P1/1P2/7P3/1驳回）。                                                               |
| MA2.1 / MA2.2         | 报告 + analysis 逐轮文件（3 轮 / 4 轮）齐，收敛裁定成立。**但 roadmap Phase Status 两行仍为 `todo`** → Minor-1。                    |
| MA3.1–3.3 / MR1.0     | 页卡落盘（`designer-ai-mobile-batch.md`）、裁决报告落盘、R1–R4 行含 finding 引用，预授权追加合法。                                  |
| R1–R4                 | 均 done，修复代码与验证证据 live 核验通过（见 D）。                                                                                 |
| MV / MG               | `todo` 正确——MV 定义含本 cold closure audit，MG 交付提交未发生（本审计即其门禁）。                                                  |
| Deferred 区           | arm12-index Deferred 区已 populate（M0 watch / MA1.1 P2 WIP 避让 + P3×6 / MA1.2 watch×2 / MA2.1 / MA2.2 / MA3 / MA1.3 维持 9 条）。 |

**Minor-1**：roadmap `audit-remediation-r12-roadmap.md` Phase Status 中 MA2.1、MA2.2 两行仍为 `todo`，而 index 与 MR1.0 均按其 done 推进（MR1.0 依赖列含 MA2.x）。roadmap 自称"唯一状态权威"，存在状态回填缺口。MG 前必须回填为 done（附报告指针）。

## B. 验证诚实性（独立复跑抽查）

- `pnpm --filter @nop-chaos/flux-print-core test`：**exit 0，10 files / 90 tests passed**（与 MV 表 90/90 一致）。
- `pnpm --filter @nop-chaos/nop-debugger test`：**exit 0**（与 MV 表 404/404 一致）。
- `_tmp/arm12-mv-{typecheck,build,lint,check,test}.log` 五份均存在且末行 `exit=0`（check 58 门禁链 133s、test ALLDONE）。
- MR0.1 逐 key 落盘证据（`_tmp/arm12-mr01-*.log` × 57）与 M0 基线 log 五份均在。
- MV 对"真机浏览器复测不可直达两面"如实降级为组件级程序化断言，未虚报真机 PASS——诚实。

## C. Diff 范围纪律

- R1–R4 产品码改动逐文件核验，全部落在声明范围内：`flux-print-core/validate.ts`、`flux-print-renderers/print-designer.tsx+test`、`flux-renderers-form-advanced/array-item-shared.tsx+upload-field.tsx`、`flux-runtime/action-adapter.ts+test`、`flux-i18n/locales en+zh`、`report-designer-renderers/report-designer-toolbar-defaults.ts`、`nop-debugger/screenshot.ts+test+wait-for.ts+test`。无范围外产品码改动。
- 在飞 dialog-edit-locality WIP 文件（performance-table 族、`tests/e2e/flux/performance-table*.flux-spec.ts`、`flux-test-server/cli.ts` timeout 行、`docs/architecture/{debugger-runtime,performance-diagnostics-and-e2e-design}.md`、`docs/logs/2026/12-07|12-09.md`、`docs/index.md`）：R1–R4 修复描述无一触及这些文件；改动内容与 WIP 域一致（locality spec 拆分、2026-12-07/09 日期注记），与 M0/MV "git status 与 M0 快照同集合"声明自洽。判为轮前既有 WIP，非本轮越界。
- 工作区另有未跟踪 `.zcode/`（工具目录，非交付物）。

## D. 声明 vs 实物一致性抽查（5 审计发现 + 2 修复）

**审计发现（5）：**

1. MA2.1 F1（print-core 硬编码中文诊断）：`git show HEAD:packages/flux-print-core/src/validate.ts` L44-49 确认提交态硬编码 `模板 kind 必须为…` 等 —— 成立（本轮 R1 已修）。
2. MA2.1 F2（form-advanced defaultValue 插值）：`array-item-shared.tsx:187/198/213`、`upload-field.tsx:646` 行号精确命中 —— 成立。
3. MA2.1 R2-F2（toast 管线）：`report-designer-toolbar-defaults.ts:51` 行号命中 —— 成立。
4. MA1.1 发现 2（runner 判定保真）：`git show HEAD:…use-locality-diagnostics.ts` L210/327 附近 runner `waitForProbeTrackedValue` / 回显快照结构与描述一致 —— 成立（WIP 避让处置正确）。
5. MA2.2 G1（screenshot 签名碰撞）：`screenshot.ts:54-74` 提交态为 tag+cid+class+文本长度签名（修复前假设成立）；修复后为 djb2 hash+长度 —— 成立。

**修复（2）：**

- R1：`validate.ts` `params` 通道（L16-45）+ `print-designer.tsx:227-228` `t(key, params)` 回退 `translated === key ? message` + zh locale `缺少必填字段…{{actual}}` + 测试钉 `缺少必填字段：fit`（print-designer.test.tsx:187）—— 与报告逐条吻合。
- R4：`wait-for.ts:107` `attempts !== 1 && attempts % 8 !== 0 → return` 采样；`screenshot.test.ts:87` "equal-length different text … (arm12 R4/G1)" 钉 + `wait-for.test.ts:56-62` `≤4` 钉 —— 与报告吻合。

## E. Deferred 可追溯性

MA1.1（发现 2 WIP 避让、3–7+03-01/03-02 登记/合并）、MA1.2（F-1/F-2 watch）、MA2.1（F3/F4/R2-F3/F4/F5/R3-F1/F2/F3 全登记）、MA2.2 主体、MA3 P3×3、M0 launcher watch、MA1.3 18 条三态 —— 均在 arm12-index Deferred 区可追溯。MR1.0 对 P2 立项（R1–R4）给出 arm11 R4/R5 先例路径，裁决理由成立；R2-F3（P2）不立项有"设计型"理由。

**Minor-2**：MA2.2 四轮合计 22 项（D1–D11 + E1–E5 + F1–F2 + G1–G4），但 MR1.0 Deferred 行与 arm12-index Deferred 区仅登记 D1–D7、D11、E1–E4——**D8（createSessionId 毫秒精度）、D9（lastRenderStartTimestamp 无界累积）、D10（run 目录时间戳+slug 碰撞）、E5（console-baseline 三处解析盲点）4 项无三态处置记录**（升级/登记/驳回理由均未落）。MG 的 "index 100% 可追溯校验" 前必须补齐（登记或写明驳回理由）。

## F. 结论

arm12 交付质量与验证诚实性达标：R1–R4 修复真实、有回归钉、定向+全量验证证据齐；审计发现锚点抽查零失真；diff 纪律与 WIP 避让成立；无 P0/P1，P2 处置通道（立项/避让）合规。残留 3 项 Minor 均为台账回填缺口，须在 MG 交付提交前完成：

1. **Minor-1**：roadmap MA2.1/MA2.2 两行 `todo` → 回填 done。
2. **Minor-2**：MA2.2 的 D8/D9/D10/E5 补 Deferred 登记或驳回理由（MR1.0 + arm12-index 同步）。
3. **Minor-3**：MR0.1 报告标题/正文称 "56 key"，roadmap MR0.1 详情行写 "58 key"、MV 称 "58 门禁全链"——数字口径不一致（`_tmp/arm12-mr01-*.log` 实际 56+test:scripts），MG 前统一为实测口径。

回填完成后即可进入 MG 交付提交（交付提交须含 full-green verification 声明）。
