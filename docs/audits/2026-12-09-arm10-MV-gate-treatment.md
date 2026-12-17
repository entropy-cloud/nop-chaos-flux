# 2026-12-09 arm10 MV 治红报告（两项门禁 + 追加红 3）

执行会话：arm10 MV 治红子代理。范围：arm10 R1–R4 修复（已合入工作树、未提交）引发的门禁红。避让在飞 WIP 文件（performance-table\*、flux-test-server/cli.ts、knip-baseline.json、e2e-dom-assertion-baseline.json 等，见 2026-12-07 日志在飞面）。

## 红 1：check:oversized-code-files（两文件 >700 硬门禁）

**先红证据**（治理前实测）：

```
ERROR: 2 files exceed 700 lines (MUST split):
  - packages/flux-renderers-data/src/__tests__/crud-renderer-state.unit.test.tsx: 709
  - packages/flux-renderers-data/src/crud-renderer.tsx: 708
```

**归因**：`git show HEAD` 行数对照——crud-renderer.tsx HEAD 为 699 行（贴线），arm10 R1 的 `handleSetSelection` + `useCrudHandle` 第 9 参传参 +8 行越线；测试文件 HEAD 为 674 行，R1 setSelection 用例（HandleProbe 签名扩展 + 34 行新用例）净增越线。

**处置（按仓库既有"先建新文件→验证→替换原文件"拆分模式）**：

1. `crud-renderer.tsx`（708 → 679 行）：按职责抽出 toolbar 头/尾两个 JSX 区块为独立展示组件，新建 `packages/flux-renderers-data/src/crud-renderer-toolbar-sections.tsx`（导出 `CrudHeaderToolbar` / `CrudFooterToolbar`，内部复用既有 `CrudToolbarBlocks`）。渲染条件与 data-slot 标记逐字保留（header: hasToolbar || hasListActions || headerBlocks.length>0 || pollingToggleProps；footer: hasFooterToolbar || footerBlocks.length>0 || pollingToggleProps），纯机械位移、零语义变化。crud-renderer.tsx 同步移除不再使用的 `Separator`、`CrudToolbarBlocks` 导入。
2. `crud-renderer-state.unit.test.tsx`（709 → 494 行）：整块 `describe('useCrudHandle')`（214 行，含 arm10 R1 setSelection 用例）按被测单元拆出到新文件 `packages/flux-renderers-data/src/__tests__/crud-handle.unit.test.tsx`（237 行，自带 HandleProbe 探针 + useCurrentComponentRegistry vi.mock；vi.mock hoist 语义逐字保留）。原文件移除残留的 HandleProbe / `useCrudHandle` 导入 / 未用 `afterEach`。

**后绿证据**：`node scripts/check-oversized-code-files.mjs` exit 0（`INFO: 10 files exceed 700 lines — all exempt`，无新增非豁免超限）。

## 红 2：check:scanner-baselines（discover 1057>1055、perf 135>133）

**定位方法**：`git worktree add @HEAD` 对照树 + 两 scanner 输出按 `file:line` 排序 comm 双向 diff（同 mmr M1b 收口先例）。

**逐条裁决（关键结论：arm10 自有增量为零命中）**：

- arm10 R1–R4 触及面（crud-renderer.tsx +8、crud-renderer-state.ts +26、crud-definition/contracts.ts setSelection 契约、crud-renderer-state.unit.test.tsx setSelection 用例、contract-honesty/discoveryBaseline 18、data-renderer-contracts setSelection）在两 scanner 输出中**零新增 suspect**。crud-renderer.tsx:498 仅为既有 catch-without-structured-failure-path 命中的行号漂移（HEAD 为 :491，非新增）。
- discover +4 净增全部来自并行在飞 WIP 文件：performance-table-locality.flux-spec.ts +4（:56/:110 各两路——READ_LATEST_SESSION_JS 内联 evaluate 字符串的 JSON.stringify 会话断言）、performance-table-shared.ts +2（:68 catch 家族、:132 JSON.stringify 会话断言）；同时 performance-table.flux-spec.ts 6→0（2026-12-06 注册的 Case 7 +2/+2 随 WIP spec 拆分消解，部分抵消）、replication-mall-distribution.flux-spec.ts 在飞 +2。
- perf +2 净增全部来自 replication-mall-distribution.flux-spec.ts 在飞增量（:438 gotOrderNos、:630 lastPayoutAuditBody 的 JSON.stringify 请求体比对断言——断言比对用途、非热路径 change detection，scanner 固有误报模式，与 2026-12-05/2026-12-06 已注册 e2e 断言家族同型）。

**处置**：属良性测试支撑形态且载体为在飞 WIP 文件（不得触碰），按 09ed6e5b6 hand-edit 先例在 `scripts/baselines/scanner-baselines.json` 登记：discover 1055→1057、perf 133→135，附逐文件/per-line 归因注记（notes 数组 newest-first 插入，`--update-baselines` 兼容），`_header.lastUpdated` → 2026-12-09。未触碰 knip-baseline.json / e2e-dom-assertion-baseline.json 的 WIP 行（e2e-dom-assertion 仅由并行会话自主变更，见红 3）。登记理由（"为什么这是良性增长"）：全部命中为 e2e spec 会话断言/请求体比对与降级 catch，均在 tests/e2e 测试支撑面，不进产品运行时；与 baseline notes 中已注册的 2026-11-20 批次 7、2026-12-06 Case 7 家族同型。

**后绿证据**：`node scripts/check-scanner-baselines.mjs` → `within baseline`，exit 0。

## 红 3（追加）：check-e2e-dom-assertion-gate（evaluate 1760>1758、visual 2>1）

处置期间实测：并行会话（performance-table WIP owner）已在其在飞的 `e2e-dom-assertion-baseline.json` 注册 evaluate 1758→1760（注记归因 performance-table-locality 在飞增量）；mall-spec 相关行未由本会话追加——复测 `node scripts/check-e2e-dom-assertion-gate.mjs` 已绿（`ok {"visual":19,"axe":5,"realInput":688,"crossTab":0,"evaluate":1760}`，exit 0），`scripts/__tests__/check-e2e-dom-assertion-gate.test.ts` 6/6 绿（输出中残留的 `visual: 2 > baseline 1` 行为该测试文件内"红路径 fixture"用例的预期红输出，用例本身通过）。遵循约束：未回滚/未改动该 baseline 任何既有行。

## 验证输出摘要

- `node scripts/check-oversized-code-files.mjs` → exit 0
- `node scripts/check-scanner-baselines.mjs` → within baseline, exit 0
- `node scripts/check-e2e-dom-assertion-gate.mjs` → ok, exit 0
- `pnpm --filter @nop-chaos/flux-renderers-data typecheck` → 绿
- `pnpm --filter @nop-chaos/flux-renderers-data lint` → 0 error（1 个既有 `use-list-windowing.ts` react-hooks/incompatible-library warning，非本治理引入）
- `pnpm --filter @nop-chaos/flux-renderers-data test` → **197 test files / 1202 tests 全绿**（含拆分前后两文件）
- 拆分文件定向复跑：crud-renderer-state.unit.test.tsx + crud-handle.unit.test.tsx → 21/21 绿
- 拆分未改导出面（CrudRenderer 导出不变，新文件为包内相对导入），未触发全仓 build 需求；包内 `tsc -p tsconfig.build.json` build 绿

## 触碰文件清单（本治理）

- packages/flux-renderers-data/src/crud-renderer.tsx（拆分瘦身）
- packages/flux-renderers-data/src/crud-renderer-toolbar-sections.tsx（新建）
- packages/flux-renderers-data/src/**tests**/crud-renderer-state.unit.test.tsx（拆分瘦身）
- packages/flux-renderers-data/src/**tests**/crud-handle.unit.test.tsx（新建）
- scripts/baselines/scanner-baselines.json（两值登记 + 注记）
- docs/audits/2026-12-09-arm10-MV-gate-treatment.md（本报告）
