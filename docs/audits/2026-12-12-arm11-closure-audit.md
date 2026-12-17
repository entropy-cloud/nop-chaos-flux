# arm11 cold closure audit（独立 fresh 子代理，review-only）

- 日期：2026-12-12 · 角色：独立 fresh closure audit 子代理（未参与 arm11 任何执行）
- 输入（Fresh Context 三件套）：`docs/backlog/audit-remediation-r11-roadmap.md`（Phase Status 唯一权威）+ 产出物（`docs/audits/arm11-index.md` + 17 份 arm11 报告 + `2026-12-12-arm11-MV-verification.md`）+ 执行方验证输出声明（可抽验）
- 工作树口径：`git status --short` 确认在飞 WIP 面（performance-table/dialog-edit-locality 全套、docs/logs、docs/index.md、flux-test-server/cli.ts、docs/architecture 两份在飞文档）与 arm11 交付面并存；本审计按任务书口径将 WIP 面排除在 arm11 之外，不要求其提交。

## A. 追溯闭环 — 有保留的通过（一处 Major 簿记缺口）

- 三方对齐：roadmap Phase Status 的 MR1.0 + R1–R7 行（含逐行 done 详注与报告指针）↔ `arm11-index.md` 报告清单 18 行 ↔ 17+1 份报告文件全部存在（`ls docs/audits | grep arm11` 实证 18 份 + index + matrix），MA2.1/MA2.2 两个 open-audit 落盘目录（round-01..04 / round-01..02）与报告声明轮数一致。
- P0 区：空表（本轮零 P0）自洽。
- P1 区 5 行逐条可追溯：P1-MA2.1-001→R1（done）、P1-MA1.2-001→R2（done）、P1-MA3.3-001→R3（证伪销行 + 钉保留）、P1-MA3.3-002→MV 复核（已裁决关闭，见 §C）、P1-MA3.2-001→watch-only。R3 证伪销行经 roadmap R3 行明示 "closure audit 复核此项裁决"，本审计 §C 复核维持。
- Deferred 区逐 ID 抽验存在性：P3-MA1.1-001/002/003（arm11 MA1.1 报告 §最终保留项三行实证）、P2-MA2.1-002..007（F-02/F-10 等小节实证）、P2-MA2.2-001 D1/D2/D3（MA2.2 表实证）、P3-MA3.3-003 + watch W-01/W-02（MA3.3 §实证）、MA1.3 四候选处置（立项×2 + 测试批 + 销行 + 9 条 WIP 避让逐行实证）。P2/P3 全量登记无 "只修不登" 迹象。
- **[MA-1]（Major）roadmap Phase Status 的 MA1.1–MA3.3 八行仍为 `todo`**，而其产出报告、index 状态列、乃至依赖它们的 MR1.0/R1–R7 行均为 done——权威源与现实矛盾。MV/MG 两行 `todo` 属正常（本 closure audit 即 MV 组成部分），但八条 MA 行必须在 MG 收官前回填 done（含报告指针），否则违反 roadmap 自身 "Phase Status 为唯一权威" 规则。纯簿记、不涉交付面正确性。

## B. 修复正确性抽验（抽 3）— 通过

1. **R1 stream envelope 判定**：live code 实证 `apps/playground/src/env/stream-impl.ts` 头注释码域表（`status===0` 唯一成功 / 非 2xx 映射 HTTP 码 / `-1`+`code:'network-error'|'aborted'`）与实现一致（:241 `-1`、:257-262 非 2xx 映射、:275/:309 成功 `status:0`）；`ai-connector-factory.ts:59` `if (response.status !== 0)` 含 F-01 注释——报告 §四清扫表 10 处 stream 收口 / 8 处 fetcher 核对的判定方向正确（fetcher 侧本就 `===0` 语义，方向①对齐为正确裁决）。回归钉 `apps/playground/src/env/stream-envelope-contract.test.ts` 在盘。
2. **R4 cal dark CSS**：`cal-replica.css` 实证 `html[data-mode='dark'] .cal-root, html[data-mode='dark'] .cal-dialog { color-scheme: dark }`（:126-128）双作用域 + light 侧 `color-scheme: light`（:93），与报告 §2 双作用域覆盖 dialog portal 声明一致；MV 真机复测三页 dark computed 读数（rootBg 15,23,42 / 正文 14.48–17.06:1）与报告绿判据吻合，light 回归抽查无漂移。
3. **R7 calendar memo**：`packages/ui/src/components/ui/calendar.tsx` 实证 4×`useCallback` + 1×`useMemo` 恢复 + R7 bail 宿主注释（:32-35，注明 `String.raw` cooked≠raw CompileError 依据），`String.raw` 标签模板仍在（:100-101）——与 "方向 A 最小充分 + bail 宿主必要例外" 裁决一致。抽验运行 ui 包全量单测：**383 passed (383)**，与 R7 报告声明逐字吻合；`calendar-day-click-remount-pin.test.tsx` 两处 `it.skip` 已转正（2 条 it 在盘）。

回归钉存在性全查（5/5 在盘）：`stream-envelope-contract.test.ts`、`componentid-node-id-pairing-sweep.test.ts`、`dialog-host-close-behavior.test.tsx`（R5）、`dialog-host-unmount-leak.test.tsx`（R3 三钉）、`calendar-day-click-remount-pin.test.tsx`（R7 转正）、`crud-capability-drift.test.ts`（R6 4 用例）。另抽验 `pnpm check:scanner-baselines` → **"within baseline"**（exit 0），与 MV 声明的 1059/120 登记 + notes 归因（HEAD worktree 对称 diff 归因 R2 测试文件测试基建形态）一致，基线登记含完整 attribution 注记。

## C. 裁决合理性抽验 — 通过

- **R3 证伪销行**：报告给出可证伪链——五条关闭路径 × 3 dev server 真机全净、2→4→6 曲线逐项归因探针伪影（双发点击堆叠算术 y=60/90 + 键击不送达）、排除产品层嫌疑四点代码面全查、fault-injection 红腿证明钉的判别力（非恒绿钉）。伪影归因与审计批自注 "键击送达多次受扰" 自洽；MV 独占环境 3 轮复测 0→1→0 恒定佐证。销行 + 回归钉保留的处置恰当（同 P1-MA1.3-002 先例）。
- **P1-MA3.3-002 关闭裁决**：MV 证据链支撑 "设计初始态" 结论——决定性环节是 "三次进入 0 卡且 **fetch 钩子 + performance entries 均 0 次请求**"（排除请求失败），叠加 schema 源码级归因（`andonItems` 仅 pull-refresh `onRefresh` + infinite-scroll `onLoadMore` 两写入点、无 init 通道、`immediateCheck:false`），再用真机合成 pull-refresh 手势证明数据链路健康（10 行 + countdown + 1 条过期标红与 fixture 口径吻合）。零请求读数 + schema 双写入点枚举两者互相锁定，结论成立；留 watch-only UX 附注属合理产品取舍路由。
- **MR1.0 升级/降级**：F-01 升 P1（弱网静默空回复 = 当前错误行为）成立；MA1.2 "R3 清扫证伪 + json 面 live 现症" 升 P1（同族复发 + 真实 demo 页消费实证）成立；P1-MA3.3-002 按 lesson 30 转 MV 独占复现（未满足两次复现不立案）程序正确；P1-MA3.2-001 四序列未复现转 watch-only 合理；P3-MA1.2-003 门禁 regex 不立项（升级成本>收益，沿 arm10 先例）可接受。

## D. 范围纪律 — 通过

- 在飞 WIP 面（performance-table/dialog-edit-locality 全套、cli.ts、docs/logs、docs/index.md）零吞并：R1–R7 修改面（stream-impl/connector/json 面/cal CSS/calendar/dialog-host/render-env doc）与 WIP 文件零交集；MA1.3 对 9 条 arm10 MA1.1 存量逐条给出 WIP 避让实证（发现文件在 `git status` M 面内 + 行号漂移证据），MV-LIVE-004 维持 flux-cli-performance 轨（cli.ts 在飞实证）。
- arm11 全部改动未 commit（各报告明示），与 "收官提交待 MG" 流程一致；工作树中 arm11 面与 WIP 面并存但互不污染。
- P2/P3 全量登记核验见 §A；R7 的 scanner +2/+2 先归因 WIP、MV 阶段经对称 diff 改归因 R2 测试文件并登记 + notes——归因演化有据（comm 双向 diff 实证记录在 notes），最终登记口径自洽。
- **[MI-3]（Minor）**：arm10 MA1.1 存量 ID（P2/P3-MA1.1-001..010）与 arm11 MA1.1 新 IDs（P3-MA1.1-001..003）同前缀不同轮，`arm11-index.md` Deferred 区两处引用未加轮次区分标注，读者需进入 MA1.3 报告才能分辨归属。建议 MG 收官回填时在 index 加一行归属注记。
- **[MI-4]（Minor）**：R7 e2e 补跑在 MV 阶段仍未跑成（runner 静默 exit 2 + 空 run 目录，如实登记留 E 轨）——R7 报告的 "本批未触 playground 产品代码 + 单测代偿" 论证成立，但该遗留验证项须保持 E 轨显式在案，不得随 MG 收官静默消失。

## E. 验证声明抽验 — 通过

抽跑两项低成本命令实证：(1) `pnpm check:scanner-baselines` → "within baseline"（支撑 `pnpm check` 全链 exit 0 声明的该环节）；(2) `pnpm --filter @nop-chaos/ui test` → 383 passed (383)（支撑 R7 声明）。其余声明（typecheck/build/lint/test 全量、test:scripts 343、伪红隔离复跑纪律）与本审计抽查面无矛盾，且各 R 报告均附逐套件计数，未见不可信声明。R1 红腿 4 断言 / R2 先红 1 error / R6 barcode 删 focus 红证据均落盘 `_tmp/arm11-*`（按惯例 MG 清理）。

## 问题清单

| 级别    | ID   | 描述                                                                                        | 处置要求                            |
| ------- | ---- | ------------------------------------------------------------------------------------------- | ----------------------------------- |
| Blocker | —    | 无                                                                                          | —                                   |
| Major   | MA-1 | roadmap Phase Status MA1.1–MA3.3 八行 `todo` 未回填，权威源与 index/报告/MR1.0 依赖关系矛盾 | MG 收官前必须回填 done + 报告指针   |
| Minor   | MI-2 | `arm11-index.md` §P1 汇总表 P1-MA2.1-001 / P1-MA1.2-001 修复状态仍 `todo`（R1/R2 已 done）  | MG 回填                             |
| Minor   | MI-3 | arm10/arm11 MA1.1 ID 前缀碰撞，index Deferred 区无轮次区分注记                              | MG 回填补注记                       |
| Minor   | MI-4 | R7/MV e2e 补跑两次未跑成（环境级 runner 问题），遗留验证项                                  | 维持 E 轨显式台账，不随收官静默消失 |

## Verdict

**pass-with-minors**

理由：零 Blocker；全部确认 P1 修复或经证据链充分裁决（证伪销行 / MV 复核关闭）；P2/P3 全量登记；WIP 避让纪律零违例；修复正确性抽验 3/3 与回归钉 5/5 实证吻合；验证声明抽验 2/2 实证通过。唯一 Major 为纯簿记（roadmap MA 行回填），不涉交付面正确性，限 MG 收官前完成；MI-2/MI-3 同属 MG 回填范围。MG 收官提交须先完成 MA-1/MI-2/MI-3 三项回填，方可宣告 arm11 闭环。
