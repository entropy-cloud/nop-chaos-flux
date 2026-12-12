# arm12 MA2.2 开放式对抗审计 — Round 3：诊断/调试基础设施（新实例/新根因）

- 日期：2026-12-12
- 对象域（本轮新覆盖）：其余 `check:*` 门禁的活性实证（scanner-baselines / wiring-coverage / baseline-line-keys / flux-cli-perf-baseline / devtools-tree-shake / test-barrels / jsdom-pragma-whitelist / finite-prop-contracts / reporting-alignment）、`packages/flux-test-server/src/run-history.ts`（runs-index.json 完整性与 retention）、`artifacts.ts` 写盘路径全读、`apps/playground/src/pages/debugger-lab-page.tsx` / `xlang-debug-page.tsx`、flux-test-driver `ft.test` 用例分组原语端到端链路（kernel.ts → gateway → spec-context.ts → junit reporter）。
- 方法：门禁逐个实跑取证 + 端到端链路逐行追线（driver 事件生产 → kernel hook → gateway 事件路由 → server 帧处理 → `SpecResult.tests` → junit 渲染），辅以 `grep` 全仓计数验证采纳率。
- 去重：round-01 D1–D11、round-02 E1–E5、arm11 env-resource 均已核对。与 E1 同族但**不同根因/不同层**：E1 是台账门禁扫描空集（gate 端死），本轮 F1 是**用例分组原语零生产者 + 假契约**（spec 端死），且 junit 报告粒度回退是 E1 未覆盖的消费端后果。

---

## F1 — `{ cases: N }` 返回契约全链死值 + `ft.test` 用例分组原语 256 个 spec 零采纳 + `usedFtTest` 只写不读：junit/报告层永远退化为「整 spec 单 testcase」，用例级归属能力是已付费未开通的死资产

- **在哪里**：
  - 契约声明端：全部 256 个 `tests/e2e/flux/*.flux-spec.ts` 均 `export default async function X(ft): Promise<{ cases: number }>` 并以 `return { cases: N }` 结尾（HEAD `performance-table.flux-spec.ts:203,569` 实证）。
  - 消费端缺失：`packages/flux-test-server/src/runner.ts:566-577` —— `const specPromise = page.evaluate(specEvaluateExpression(...)); await Promise.race([specPromise, timeout, abortPromise])`。**race 的 resolved 值被丢弃**，`{ cases: N }` 从未离开页面。`grep -rn "cases" spec-loader.ts runner.ts runner-types.ts` = 0 命中。
  - 分组原语端：`packages/flux-test-driver/src/ft.ts:165-181`（`ft.test(name, fn)` 完整实现）→ `ft.ts:317-320`（`notifyTestEventSafe` 经 kernel.ts:286 安装的 `__fluxTestNotifyTestEvent` hook 发 `test.result` 帧）→ `spec-context.ts:144-170`（server 端 start/end 帧处理、`window.tests.push`）→ junit reporter `casesOf()` 的 per-case 路径。**链路五环全部实现且有测试**。
  - 采纳率：`grep -rln "ft\.test(" tests/e2e/flux | wc -l` = **0 / 256**。
  - 死旗标：`spec-context.ts:58,154` 写 `usedFtTest`，定义于 `spec-window.ts:18` —— **全仓无任何读取点**。
- **是什么**（三层，逐层实证）：
  1. **假契约**：每个 spec 签名宣告并返回 `{ cases: N }`，但 runner 丢弃返回值、无任何代码比对「声明的 cases 数」与实际执行数。契约纯装饰：一个 spec 把 `cases: 7` 改成 `cases: 999` 或删掉 return，run 结果零差异。且 `spec-loader.ts:111` 的 docstring 写的是「default-exports `async (ft) => void`」——与全部现存 spec 的签名互相矛盾，两份「契约」各自失效。
  2. **零采纳的原语**：`ft.test` 是 TR1（`docs/plans/2026-11-28-tr1-report-data-model-plan.md`）明确裁决「采纳并实现 + basename 缺省回退并存、不强制改造存量 spec」的产物。实现齐全，但 0 个 spec 使用 ⇒ server 端 `window.tests` 永远为空 ⇒ `SpecResult.tests` 永远 undefined ⇒ junit `casesOf()`（junit.ts:37-50）永远走 basename 单 testcase 回退分支，`specFailureCarrier` 等 per-case 逻辑是死代码。
  3. **报告粒度回退**：Playwright 时代的日志基线是「1583 tests / 3 @watch-only」（E1 已引）；flux 迁移后 junit `tests=` 顶层 = `summary.results.length`（junit.ts:79）= spec 文件数。`performance-table.flux-spec.ts` 注释里郑重划分 Case 1–7，失败时 junit 只有一个以 spec basename 命名的 blob testcase——Case 5 失败在外部消费方（CI 报表、flake 归因）眼里与整 spec 失败不可区分。且该 spec 的 7 个 case 共享一个 spec-timeout 预算（round-02 已核注册表），单 case 无独立时长/失败统计。
- **为什么值得关心**：
  - 这是 E1「迁移后无人回头接线」同族模式的**第三个活实例**，但方向相反：E1 是检查端扫空集（绿灯假象），F1 是**生产能力建好了、256 个调用点一个没接、也没有任何「采纳率为 0」的可见性**。TR1 plan 的 proof（2026-11-28）用的是手写 smoke 页里的 2 个 ft.test 用例——即该原语自落地日起在真实 spec 库中的采纳率从未离开过 0，而 plan 状态已勾 `[x]`。
  - flake 归因是本仓库的持续痛点（flake 台账、baseline-ledger 均在册多个 flaky 项）：用例级粒度本可以把「spec 内哪个 case flaky」从猜测变成数据，当前整套投资（driver 20 行 + server 帧处理 + junit 路径 + `unattributed` 合成用例逻辑）全部空转。
  - `{ cases: N }` 的死值还有一个**反向危害**：它让 spec 作者（和 AI 生成 spec 时）以为「case 数」是被机器核对的契约，从而在注释/计数里认真维护一个无监督的数字——这正是 D4/E1 家族「文档性声明被误当机器强制」的信任侵蚀。
- **建议方向**（供裁决，不在本轮执行）：三选一——(a) 给 runner 接上返回值消费（与 `ft.test` end 帧计数比对，不符即红），让契约变真；(b) 按废弃流程移除 `{ cases: N }` 签名（全库机械改 `Promise<void>`）并在 TR1 文档标注「采纳待定」；(c) 至少把 `usedFtTest` 接到 run summary（如 `caseGroupedSpecs: n/256`），给采纳率最小可见性。当前状态下任何 e2e 排障文档若指导读者「看 junit 的 testcase 定位 case」都是不可执行的。
- **信心**：确定（链路逐行核实 + grep 计数 + runner 返回值丢弃为代码事实；「采纳率为 0 是 plan 明示的过渡态」已核实，故危害限定在死契约与无可见性，而非违背裁决）。

## F2（次要）— debugger-lab-page 的异步按钮把 Promise 交给同步序列化：「Wait For API」「Screenshot」按钮永远输出 `{}`，且 rejected promise 逃逸为页面 unhandled rejection

- **在哪里**：`apps/playground/src/pages/debugger-lab-page.tsx:103-110`（`handleShowOutput` 同步执行 `fn()` 后立即 `JSON.stringify(result)`）+ 两处异步调用点：`:253-261`（Wait For API → `api?.waitForEvent(...)` 返回 Promise）、`:391-400`（Screenshot → `await api?.screenshot(...)` 的 async arrow 同样被同步消费）。
- **是什么**：`JSON.stringify(PendingPromise)` 恒为 `{}`——两个按钮无论后端发生什么，输出面板永远显示 `[WaitForEvent]\n{}` / `[Screenshot (API)]\n{}`。该页存在的目的是「Interactive testing page for the nop-debugger API」（页面自述），而它对这两个 automation 面的演示输出是恒假的。次级问题：`waitForEvent`/`screenshot` 若 reject（screenshot 在 capture 通道未接线时 throw `kernel-not-attached`，页内其他按钮的 catch 不覆盖这条路径），promise 无人 await → unhandled rejection → 恰好被 kernel 的 `installErrorRecorder` 记入页面错误面——一个用来验证诊断面的工具在污染它自己要验证的诊断面。
- **为什么值得关心**：低。但它是「诊断工具自身产出误导性证据」家族（D6/E2）在 playground dev-tools 层的新实例，修复是 `handleShowOutput` 支持 async（`Promise.resolve(fn()).then(...)`）一行级。
- **信心**：确定（同步序列化路径逐行核实）；影响限于开发演示页。

---

## 本轮核实为非问题的项（自我否定记录）

- **其余 `check:*` 门禁活性**：逐个实跑取证——`check:scanner-baselines`（14 个 scanner 全量重扫、count 解析失败即红，有活性）、`check:wiring-coverage`（58 个 check:\* 全部分类核验，元门禁本身健在）、`check:baseline-line-keys`、`check:flux-cli-perf-baseline`（shape+ratchet bounds 校验）、`check:devtools-tree-shake`、`check:test-barrels`（2203 files 实扫）、`check:jsdom-pragma-whitelist`、`check:finite-prop-contracts`、`check:reporting-alignment`（137 receipt → 88 matrix 实核）——**全部在扫活面，无 E1 式空转**。E1 的「零命中即通过」专项建议据此收窄：空转门禁是少数而非普遍。
- **runs-index.json 完整性**：`run-history.ts` 的 `listRunHistory` 有 size+id-set 一致性校验，不匹配即全量重建并原子回写（含 read-only 目录容错）——索引陈旧/悬挂条目可自愈。并发 `persistRunHistory` 的 read-modify-write 丢更新会被下一次 list 的重建吸收（最终一致），残余风险并入 round-01 D3 的 daemon 并发问题，不单独立项。retention 的 `keepRunId` 配额预留与路径前缀防逃逸均正确。
- **artifacts.ts 写盘路径**：全读 `finalizeSpecCapture`——所有写 try/catch 降级为 skip（裁决明文「artifact collection never changes the spec verdict」）、截图有独立 2.5s CDP 超时防挂、frame 文件名带序号无自碰撞；文件名折叠碰撞与 run 目录毫秒戳问题已被 round-01 D10 覆盖，无新边界。
- **xlang-debug-page**：token 以 `nopDebugToken=` query 注入 WS URL 属页面注释明示的演示态（「真实后端联调归 item 21/22」），且是手工输入的 playground 演示页，不立项。
- **console-server（`app-devtools-host` 实为 flux-test-server 内 console-server）**：其 gateway 接线的 token 缺失已由 round-02 E4 完整覆盖（attachToServer 无 token 面），本轮未发现新增面。
- **`usedFtTest` 之外的 spec-context 帧处理**：`attach` 帧 → kernelAttach 记录、断言帧双窗口（open/pending）路由、命令树 commandSeq 关联——逻辑闭合，无新缺口。

---

## 总评

**新发现 2 项（1 高价值 + 1 次要）。** 本轮最重要的产出是 F1 的定性：E1 式「门禁尸体」之外还存在「**功能尸体**」——ft.test 用例分组是一套五环全通、带 plan 裁决、带单测、proof 走过 smoke 的完整管道，但真实 spec 库采纳率为 0 且无任何可见性仪表；叠加 `{ cases: N }` 这个 256 处共同维护的假契约。它与 E1 合并指向同一个根因层：**e2e 基础设施没有「采纳率/扫描量」类活性指标，绿灯只证明「没崩」，不证明「在用」**。E1 轮建议的「scanned==0 即红」专项若扩展为「零采纳原语 + 死返回契约纳入废弃流程或接线」，可一并清掉本轮 F1。

## 盲区自评

- F1 的修复方向（三选一）需要产品裁决，本轮只完成「死值/零采纳/无可见性」的实证与定性；未评估给 runner 接返回值消费的兼容性风险（如旧 spec 返回 undefined）。
- worker 并发计划（`worker-plan.ts`、runner 分片）连续三轮未审，仍为最大盲区；本轮再次被 F1 链路追线挤占。
- `packages/nop-debugger` 的 panel/、capture/（video/screenshot/cdp-channel 细节）、isolated-replay 消费端假设未读；round-02 已列为盲区，未变。
- F2 未做运行时复现（未起 playground 实点按钮）；「waitForEvent 恒 resolve 不 reject」的假设来自 round-01 D5 的阅读，若其超时路径会 reject，F2 的 unhandled rejection 分支从「边缘」变为「必现」。
- 门禁活性核实只覆盖了诊断/e2e 相关的 9 个；其余 30+ 个 check:\*（i18n、scada、designer-conformance 等）未逐一实跑，不能断言全仓无第二个 E1。
