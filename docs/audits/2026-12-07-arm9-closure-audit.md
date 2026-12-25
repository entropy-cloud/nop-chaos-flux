# arm9 独立 fresh cold Closure Audit（2026-12-07）

> 审计者：独立 fresh 子代理（review-only，cold replay：roadmap + 主索引 + 各报告 + live repo，未读执行过程；除本文件外零改动）。
> 依据：`docs/age-guides/plan-authoring-and-execution.md` Closure Audit Rule + arm8 closure 先例。
> 审计对象：`docs/backlog/audit-remediation-r9-roadmap.md`（arm9 审计-修复轮）。

## Verdict：`fail`（1 Blocker；修复后复审可达 pass-with-minors）

Blocker 唯一项：MV 真机复测新增 3 项发现（2 a11y 残余 + ai-widgets-showcase setSenderDraft schema error）均未登记至 `arm9-index.md` Deferred/追踪区。按 MG 前置条件（主索引 100% 追溯闭环）不满足，且 roadmap MV 行明确 closure audit "遇 Blocking 修复复审直至 pass"——补登记后由本审计链复审即可翻转。

---

## 逐项审计

### 1. R1–R4 修复真实落地抽查 — pass

- **R1（ai-chat 7 契约 + 漂移钉）**：live 抽查 `packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts` 确有 `componentCapabilityContracts` 数组（:35 sendMessage … :89 setSenderDraft），漂移钉文件 `src/definitions/__tests__/ai-chat-capability-drift.test.ts` 在案，本次审计实跑 `vitest run` → **3 passed**。并案修复 dashboard setMode 亦 live 落地：`use-dashboard-editor-handles.ts:9` `EDITOR_HANDLE_METHODS` 含 `'setMode'`、`:60` invoke case + payload 校验、`dashboard-editor-definitions.ts:24` 契约 args。
- **R2（use-overlay-semantics + 接入点）**：`packages/flux-renderers-mobile/src/hooks/use-overlay-semantics.ts` 在案；4 个接入点（number-keyboard:91/117、wheel-picker-popup:25/30、action-sheet:102/111、image-viewer:89/253）逐一 grep 确认；遮罩死键盘惯用法已清除（eslint disable 注释附 P1-MA2.2-001 理由）。静态门禁 `check:overlay-mask-keyboard-idiom` 已入 `package.json` 主 check 链（:19）+ 脚本 `scripts/check-overlay-mask-keyboard-idiom.mjs` 在案。本次实跑 overlay-semantics 测试 → **5 passed**。
- **R3（crud toggleSelection + ComponentTargetContract）**：live `apps/playground/src/component-lab/renderers/crud-lab-page.tsx:84-85/:118-119` 两分区按钮均为 `component:toggleSelection` + componentId（cards-mode-crud / list-mode-crud）；framework 通道落地：`flux-core/src/types/renderer-compiler.ts`（componentTargets/ComponentTargetContract）、`flux-compiler/src/schema-compiler.ts` 及 3 个子模块、`flux-renderers-data/src/crud-definition/contracts.ts`（防循环共享常量）均在案；parity 单测 `crud-selection-parity.test.tsx` 实跑 → **2 passed**；e2e spec `tests/e2e/flux/component-lab-crud-interactions.flux-spec.ts:39` 含 `Selected: 2 / Total: 25` parity 断言。
- **R4（文档回写）**：`docs/bugs/167-*:3` Status 已回写 `fixed（WA-content-007 / plan 567…）`；`interaction-state/ledger.md:424` IS-airtable-grid-001 disposition `closed-invalid` + 终判依据；`scripts/check-finite-prop-contracts.mjs:12-22` MR0.1 重锚注记在案；`docs/audits/2026-12-06-arm8-R2-dispatch-type-hijack-fix.md` 勘误注记在案（R4 报告落点表）；`docs/skills/README.md:153` 'use no memo' 清单已校准为 live 4 pragma 文件 + 注释提及排除说明。全部为签名+内容双确认，非仅签名存在。

### 2. 先红后绿证据完整性 — pass

- R1：红态记录 `3 failed | 875 passed (878)`（grep 定向），钉断言为集合相等 + 逐位对齐 + displayName 三重，强度足够锚住契约漂移。
- R2：红态 `5 failed`（38 文件其余 396 绿），5 断言覆盖 dialog 语义 / Esc / trap / 回绕 / 焦点归还，接入点+清扫面均有对应断言。
- R3：双段红（setValue 版 parity 2 failed；中途 toggleSelection strict fail-fast）→ 绿 2 passed，parity 断言（计数器==勾选数）直接命中 bug 语义，强度足够。
- R4：先红后绿不适用（纯文档/脚本），锚点红绿证据指向 MR0.1 报告 §二（先红 6 失配 → 后绿 ok），闭环成立。
- 三批红态均为报告文字记录（无原始 log 落盘），但报告内 vitest 计数自洽（878=875+3、401=396+5）且绿态本次审计实跑复现，可信。

### 3. arm9-index 追溯闭环 — pass（除 §6 Blocker 项）

- P1 汇总表 4 项（P1-MA9.2-001 / P1-MA2.2-001 / P1-MA3.1b-R07 / BUG-167）全部 done 且指向对应 R 报告；P0 追踪区"暂无"与各报告 0 P0 一致。
- 跨维度裁决表 7 项（并案 1 / 不立项 6）均有裁决理由与证据指针，R4 回写完成标注已回填。
- Deferred 区按报告逐份登记，合计 P2×13 / P3×15 + watch×7，与各报告计数核对一致；MA1.1 报告汇总口径与索引表枚举出入（3/5 vs 2/6）已在索引内显式标注"以索引表枚举为准"——诚实，不扣分。
- 唯一缺口 = §6 所列 MV 新发现未入册。

### 4. MV 验证证据 — pass

- `_tmp/arm9-mv-verify-20261207.log`：typecheck / build / lint / test / test:scripts / check 六段均 `exit=0`（check 段 343 passed）。
- `docs/audits/2026-12-07-arm9-MV-live-recheck.md`：R3（e2e passed 15312ms + 手工双向 parity 表）、R2（三弹层主判据全 pass）、R1（ai-chat invoke 链路 + 零 console error）真机程序化取证（DOM/evaluate/console 读数，非截图判据），符合 AGENTS.md 程序化取证要求。

### 5. 范围诚实 — pass

- 遗留注记去向核查：R1 strict-mode 判别测试 → successor（R1 §5）；R2 eslint 原生规则未替换 + P3-MA2.2-006 留 Deferred（R2 §三）；R3 e2e 真机执行归 MV（已在 MV 报告执行并 passed）、compile 通道结构性局限注记——均有显式去向，无静默 narrowing。
- WIP 隔离：`flux-test-server/src/cli.ts` diff 内容核验确属 dialog-edit-locality 注记（performance-table timeout），未被 arm9 吞并；R2 报告对 `check:console-baseline` 在飞瞬态（R3 `[R07-DEBUG]`）"不越权处置"的披露属实（本次 grep 确认该 debug console 已清除，check 门禁终态 exit 0）。
- MV e2e 全量旁跑 183 passed / 70 failed 未逐项归因：已在 MV 报告显式披露且 e2e 不在 roadmap MV 必跑清单内（R3 权威 spec passed 即闭环凭据）→ 记 Minor（MG 收官时建议对 70 failed 做归因批次注记或确认均属既有 red 台账）。

### 6. MV 真机复测新发现登记 — **fail（Blocker）**

`arm9-index.md`（全文 grep）、`interaction-state/ledger.md`、`docs/logs/2026/12-07.md` 均无以下三项登记：

1. **MV 发现 1（a11y，中）**：mobile 弹层关闭后焦点归还 body 而非触发元素，7/7 采样全失败（m11 / m7×4 / m8）——与 R2 hook "焦点归还" 能力宣称直接相悖，疑 hook 缺陷或 synthetic-Esc 路径差异，必须登记（建议作为 R2 successor / focus-ledger 候选）。
2. **MV 发现 2（a11y，低）**：m8 手势关闭 Sheet 变体缺 `aria-modal`、Esc 不关、程序化点击关闭按钮未关闭（存疑待手势复核）。
3. **ai-widgets-showcase setSenderDraft schema error**：`unvalidated-component-target` console.error（缺 explicit target-binding metadata），e2e 失败在案——与 R1 修复面同族（component target 契约缺口），须登记（候选并入 R1 successor / 全族 drift-gate Deferred 项备注）。

处置要求：协调会话在 `arm9-index.md` Deferred/追踪区补登记三项（MV 报告为证据源），属 MG 前置。本审计仅报告，不代改。

### 7. roadmap Phase Status 准确性 — pass

- M0..R4 共 12 行全部 `done` 且附完成注记与报告指针；MV/MG `todo`——MV 报告与 closure audit 属 MV 执行中段，MV 行在 closure audit pass + MG 收官时翻转，当前状态不构成虚报。逐行注记与本次 live 抽查结论一致（R1/R2/R3/R4 行内的测试计数、文件路径均能对上）。

### 8. git 工作树改动面 — pass

- 65 项改动全部落在 arm9 范围内：`?? docs/audits/2026-12-07-arm9-*`（13 报告 + index + matrix + 本文件）+ roadmap；修复代码 = R1（ai/dashboard 5 文件）、R2（mobile hook+4 接入点+test+form region-renderer+package.json 门禁注册）、R3（crud-lab + flux-core/compiler/react/data 链 + parity test + e2e spec）、R4（bug167/ledger/arm8-R2/skills README/finite-prop-contracts 脚本）。
- dialog-edit-locality WIP 完整保留（performance-table 全套 / cli.ts / calendar.tsx / e2e-dom-assertion-baseline），抽验 cli.ts diff 内容确认归属，未被吞并未被回滚。
- `tests/e2e/artifacts/` 无 A/M 条目（pre-commit 卫生合规）。

### 9. record-note 评估建议（供 MG 输入）

建议入 `docs/bugs/`：

- MV 发现 1（焦点归还 body）——若定位为 use-overlay-semantics hook 缺陷，按 bug note 落盘并在 focus 台账登记。
- ai-widgets-showcase setSenderDraft 契约缺口——若 AI 渲染器批确认为独立缺陷，落 bug note；否则并入 successor 登记即可。

建议入 `docs/lessons/`：

- R3 根因教训：模板 slot 内 `setValue` 写页面级 scope 结构性不同源（own store shadow 无"向上写"）——同类布线防呆可沉淀为 lesson。
- 编译通道 vs root 诊断通道 componentTargets 可见性不一致导致 strict fail-fast 误报——框架级 false-positive 源教训（R3 §一第 2 点，已含高质量堆栈实证）。
- 'use no memo' 清单"grep 命中 ≠ pragma 本体"的清单漂移失败模式（MA1.1-008/R4 校准过程）。
- 锚点式门禁脚本随文件拆分批量过期（finite-prop-contracts 重锚）→ 稳定符号派生方向（MR0.1 遗留观察，可升 lesson）。

---

## 结论

- **Verdict：`fail`** — Blocker ×1（MV 三项新发现未登记，追溯闭环 100% 不成立）。
- Minor ×2：MV e2e 全量 70 failed 未归因注记（MG 时补）；R1–R3 红态为报告文字记录无原始 log 落盘（可接受，绿态已实跑复现）。
- Blocker 处置路径明确且为纯登记动作：协调会话补登记 `arm9-index.md` 三项 MV 发现 → 本审计链复审即可翻转为 `pass-with-minors`。除该登记缺口外，arm9 修复落地、先红后绿、范围诚实、门禁基线、状态准确性、工作树纪律均核验通过。
