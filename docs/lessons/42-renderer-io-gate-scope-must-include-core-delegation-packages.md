# 42 renderer 面门禁的包集合必须覆盖被委托的 `*-core` 包

- Date: 2026-12-26
- Source: 2026-12-26 四维深审计 PU 轮 PU-01（`docs/audits/2026-12-26-1331-deep-audit-protocol-unification.md`）；修复 plan `docs/plans/2026-12-26-code-health-wave-2-plan.md` Phase 3

## 场景

`check:audit-renderer-browser-io`（INV-1：渲染器面禁止直调浏览器 IO）长期绿，多轮深审计（10-31 / 11-01 / 11-02 / 12-16 / 12-25）均据此判定「渲染器面无 browser IO」。实际 `packages/word-editor-core/src/document-io.ts` 的 `getStorage()` 直读全局 `localStorage`，由 `word-editor-renderers` 的 page / action-provider 日常调用；`word-editor/design.md` 甚至把「直调 + 容错」写成该族自有契约。门禁看不见它，是因为扫描正则只枚举 renderer 包（`scripts/audit/find-renderer-browser-io.mjs:152`，`^packages\/(?:flux-renderers-[^/]+|…|word-editor-renderers)\/`）——`word-editor-core` 不在集合内。同一句 `localStorage` 写在 renderers 包里会被拦，挪到相邻的 `-core` 包经一次函数调用即漏过。

## 根因

门禁的扫描面是**包名白名单**，而禁令约束的是**行为**。renderer 包把 IO 委托给非 renderer 包（`*-core`、共享 util）之后，行为仍在渲染链路上，但调用点的路径已经出了白名单。「门禁绿」因此只证明白名单内干净，不证明渲染链路干净。

## 正确做法

- 扩门禁前先 dry-run 全量新命中并逐条裁决（修复或登记豁免），**禁止盲扩**：本轮扩入 6 个 `*-core` 包（word-editor / flow-designer / spreadsheet / report-designer / page-designer / editor）后恰好只新增 2 个命中，且都是该违规本身；修复后 exit 0、零豁免。
- 规范落点与实现落点同改：`renderer-env.md` §9（host 注入 adapter）与 `word-editor/design.md` 的冲突契约一并消解——core 只留注入槽（`setDocumentStorage`），localStorage 具体实现落宿主 app（INV-1 门禁对 renderers 包零容忍；flux-renderers-ai「接口在包内、实现在宿主」是先例）。
- 门禁回归测试同步：原先断言「`flow-designer-core` 不在扫描面」的用例随扩面改写，并补新包命中的覆盖用例。

## 判定规则

给任何「某类包不得做 X」的行为禁令配扫描门禁时，核对**包集合 = 行为可达的包集合**：把门禁正则里的包名列表与 `ls packages/` 对账，凡 renderer 包的 package.json deps 里有同仓 `@nop-chaos/*-core` / 共享 util 包而未列入门禁者，即为盲区候选，逐一 grep 禁用 API（`localStorage|sessionStorage|fetch(|new WebSocket|EventSource|XMLHttpRequest|navigator.clipboard`）。读门禁结论时同样适用：**白名单门禁的绿只覆盖白名单**，审计报告引用它作负面结论之前，必须先确认扫描面包含被审计行为的全部可达包。

## Related Files / Docs

- `docs/audits/2026-12-26-1331-deep-audit-protocol-unification.md`（PU-01）
- `scripts/audit/find-renderer-browser-io.mjs`、`scripts/__tests__/find-renderer-browser-io.test.ts`
- `docs/architecture/renderer-env.md` §6.1 / §9、`docs/architecture/word-editor/design.md`
- 同族（门禁视野 ≠ 行为视野）：lesson 10（rescan 范围须覆盖 host 包）、lesson 41（dist 视图对 src-only 门禁不可见）
