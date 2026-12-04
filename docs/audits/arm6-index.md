# arm6 Master Index（Audit Remediation Round 6）

> Status: 收官（MV + closure audit `pass-with-minors` 完成，4 minors 全处置；交付提交待维护者授权人类门）· 2026-12-04 M0 初始化
> Roadmap: `docs/backlog/audit-remediation-r6-roadmap.md`（工作项状态唯一权威）
> 矩阵: `docs/audits/arm6-scope-and-dimension-matrix.md`

## 基线区（M0 实测 2026-12-04）

| 门禁                               | 结果                                                | 备注                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HEAD                               | `90e392a9b`                                         | 含 `perf/flux-cli-v2` 合并增量（80 文件 / +12,434 行）与 27 个并行会话在飞 WIP（见矩阵 §3 避让表）                                                                                                                                                                                                                                                                                          |
| `pnpm typecheck`                   | exit 0（48/48 workspace tasks；47 包 + playground） | 全绿                                                                                                                                                                                                                                                                                                                                                                                        |
| `pnpm check`（非短路 40 门禁实测） | **33 PASS / 7 FAIL**                                | 6 项非在飞实债 FAIL 归 `MR0.1`：`audit-runtime-raw-schema-reads`、`console-baseline`、`jsdom-pragma-whitelist`、`deps-baseline`、`knip-baseline`、`duplicates-baseline`（595>585；2026-12-04 closure minor 3 勘误：M0 首记 573 为笔误，以 roadmap L67 实测 585 基线为准）；1 项含 §3B 在飞 WIP：`scanner-baselines`（1064>1000 / 511>452 / 708>705 / 132>129 / 164>162，不改 §3B 基线文件） |

## 报告登记表

| Work Item | 报告路径                                                                                                                                         | P0  | P1  | P2/P3                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --- | --- | ---------------------------------------------------------- |
| M0        | 本文件 + `arm6-scope-and-dimension-matrix.md` + 路线图共识审查 R1 `approved`                                                                     | —   | —   | —                                                          |
| MR0.1     | `docs/audits/2026-12-04-arm6-MR0.1-static-gates-remediation.md`                                                                                  | —   | —   | 6/6 非在飞门禁 PASS + ratchet 回退防护先红后绿 23/23       |
| MA1.1     | `docs/audits/2026-12-04-arm6-MA1.1-flux-cli-v2-deep.md`                                                                                          | 0   | 2   | 7 P2 + 13 P3                                               |
| MA1.2     | `docs/audits/2026-12-04-arm6-MA1.2-core-runtime-deep.md`                                                                                         | 0   | 1   | 4 P2 + 1 P3                                                |
| MA1.3     | `docs/audits/2026-12-04-arm6-MA1.3-basic-form-data-ui-deep.md`                                                                                   | 0   | 1   | 2 P2 + 2 P3                                                |
| MA1.4     | `docs/audits/2026-12-04-arm6-MA1.4-domain-viz-ai-mobile-deep.md`                                                                                 | 0   | 1   | 6 P2 + 4 P3                                                |
| MA1.5     | `docs/audits/2026-12-04-arm6-MA1.5-designer-office-deep.md`                                                                                      | 3   | 10  | 6 P2 + 3 P3                                                |
| MA1.6     | `docs/audits/2026-12-04-arm6-MA1.6-debugger-print-editor-xlang-deep.md`                                                                          | 0   | 0   | 4 P2 + 7 P3                                                |
| MA2.1     | `docs/analysis/2026-12-04-arm6-open-audit-infra-core/round-*.md` + `docs/audits/2026-12-04-arm6-MA2.1-infra-core-adversarial.md`                 | 0   | 3   | 9 P2 + 4 P3（closure minor 2：P2-MA2.1-012 归级统一为 P2） |
| MA2.2     | `docs/analysis/2026-12-04-arm6-open-audit-renderers-security/round-*.md` + `docs/audits/2026-12-04-arm6-MA2.2-renderers-security-adversarial.md` | 2   | 12  | 8 P2 + 0 P3                                                |
| MA3.1     | `docs/audits/2026-12-04-arm6-MA3.1-saas-replicas-uiux.md`                                                                                        | 0   | 5   | 4 P2 + 2 P3                                                |
| MA3.2     | `docs/audits/2026-12-04-arm6-MA3.2-workbench-admin-uiux.md`                                                                                      | 0   | 3   | 2 P2 + 2 P3                                                |
| MA3.3     | `docs/audits/2026-12-04-arm6-MA3.3-enterprise-domain-uiux.md`                                                                                    | 0   | 2   | 2 P2 + 1 P3                                                |
| MA3.4     | `docs/audits/2026-12-04-arm6-MA3.4-industrial-perf-ai-uiux.md`                                                                                   | 0   | 3   | 2 P2 + 2 P3                                                |
| R1–R6     | 6 个零重叠 P1 修复批次（见下方 P1 Finding 索引区）                                                                                               | —   | —   | —                                                          |
| Closure   | `docs/audits/2026-12-04-arm6-closure-audit.md`（独立 fresh 子代理 verdict `pass-with-minors`，0 Blocking）                                       | —   | —   | —                                                          |

> Finding ID 体例注记（closure audit minor 4）：arm6 延续 arm5 的 `P<级别>-<工作项>-<序号>` 体例，未加轮次前缀；跨轮去重边界以各报告头部声明的 ID 范围为准。

## P0 追踪区（即时通道，5/5 全部闭环）

| P0 ID        | 发现                                                                                                                                                                            | 处置路径                                                                                                                                                                                                  | 状态     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| P0-MA1.5-001 | `flow-designer-renderers` `designer-tree-mode.tsx:96` `treeChanged` 未触发 `session.dispatchNext()` + `tree-session.ts:203` `flushCoalesced()` 后提前 `return` 致合并项永久卡死 | 即时修复：补 `void session.dispatchNext()` 并移除 `tree-session.ts:203` 多余 `return` + `tree-session.test.ts` 回归测试（54/326 绿）                                                                      | `closed` |
| P0-MA1.5-002 | `page-designer-renderers` `page-designer-page.tsx:147-165` `handleUpdateProps` 在 `stage === 'commit'` 时丢弃 `mutation`，致 InspectorPanel Raw JSON 编辑 100% 丢失             | 即时修复：`commit` 分支先派发非空 `mutation` 再结束事务 + `p1-ma15-page-designer-regressions.test.tsx` Raw JSON 端到端回归测试（5/5 绿）                                                                  | `closed` |
| P0-MA1.5-003 | `report-designer-nop-report` `renderers.tsx:22-115` 未绑定 FormRuntime/Scope、读 `props.props.onChange` 恒 `undefined` 且本地 `picked` 跨格泄漏                                 | 即时修复：抽 `useNopReportFieldBinding` 接入 `useCurrentForm`/`useCurrentFormState`/`node.scope` + `events.onChange` + resetKey 消除 `picked` 串格 + `interaction-adapters.test.tsx` 回归测试（10/62 绿） | `closed` |
| P0-MA2.2-001 | `flux-renderers-3d` `scene-manager.ts:450-468` `applyUpdate` 遍历任意点路径缺原型污染守卫（`userData.__proto__` 全局污染 + 任意 `.set()` 调用）                                 | 即时修复：阻断 `__proto__`/`constructor`/`prototype`/全局原型对象并排除 `Map`/`WeakMap` `.set()` + `scene-manager.prototype-pollution.test.ts` 安全回归测试（2/2 绿）                                     | `closed` |
| P0-MA2.2-002 | `flux-renderers-content` `sanitize.ts:36-39` SSR 降级单遍正则可被 `<<script>script>` 嵌套标签绕过还原出活 `<script>`                                                            | 即时修复：循环剥离至不动点并转义残余 `<`/`>` + `sanitize.ssr.test.ts` 安全回归测试（1/1 绿）                                                                                                              | `closed` |

## P1 Finding 索引区（合计唯一 ID 145：P0×5 / P1×43 / P2×56 / P3×41〔closure minor 2 归级勘误：MA2.1-012 由 P3 统一为 P2〕；P1 展开 R1–R6 六批次）

| 批次 | 覆盖 Finding IDs                                                                                                                                            | 包                                                                                             | 状态                              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------- |
| R1   | P1-MA1.1-001..002、P1-MA2.1-001..002（4 项）                                                                                                                | flux-test-server                                                                               | `closed`（48/403 绿 +12 回归）    |
| R2   | P1-MA2.1-003、P1-MA1.2-001（2 项）                                                                                                                          | flux-core / flux-action-core / flux-runtime                                                    | `closed`（2,742 绿 +13 回归）     |
| R3   | P1-MA1.3-001、P1-MA2.2-004、006、012、014（5 项）                                                                                                           | flux-renderers-{data,content,form,layout}                                                      | `closed`（4 包 2,902 绿）         |
| R4   | P1-MA1.4-001、P1-MA2.2-003、005（industrial/pivot）、007、013、P1-MA3.3-002（6 项）                                                                         | flux-renderers-{map,industrial,pivot,ai,mobile,scheduling}                                     | `closed`（6 包 4,268 绿）         |
| R5   | P1-MA1.5-004、007..010、012、P1-MA2.2-009、011（8 项）                                                                                                      | editor-core / flow-designer-_ / page-designer-_ / word-editor-renderers / flux-print-renderers | `closed`（7 包 1,200 绿）         |
| R6   | P1-MA1.5-005..006、011、013、P1-MA2.2-005（report-designer-core）、008、010、P1-MA3.1-001..005、P1-MA3.2-001..003、P1-MA3.3-001、P1-MA3.4-001..003（18 项） | report-designer-_ / spreadsheet-_ / theme-tokens / apps/playground                             | `closed`（884 绿 + 真机复测全过） |

## Deferred 区（P2/P3，全量逐 ID 登记——P2×56 / P3×41，共 97 项）

| Finding IDs                                                                                                           | 来源报告                                                      |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| P2/P3-MA1.1（7 P2 + 13 P3，逐 ID 见 MA1.1 报告 §P2/P3 登记表；closure audit minor 1：索引原区间笔误已撤，以报告为准） | MA1.1                                                         |
| P2-MA1.2-002..005、P3-MA1.2-006                                                                                       | MA1.2（4 P2 + 1 P3）                                          |
| P2-MA1.3-002..003、P3-MA1.3-004..005                                                                                  | MA1.3（2 P2 + 2 P3）                                          |
| P2-MA1.4-002..007、P3-MA1.4-008..011                                                                                  | MA1.4（6 P2 + 4 P3）                                          |
| P2-MA1.5-014..019、P3-MA1.5-020..022                                                                                  | MA1.5（6 P2 + 3 P3）                                          |
| P2-MA1.6-001..004、P3-MA1.6-005..011                                                                                  | MA1.6（4 P2 + 7 P3）                                          |
| P2-MA2.1-004..012、P3-MA2.1-013..016                                                                                  | MA2.1（9 P2 + 4 P3；closure minor 2 归级勘误：012 统一为 P2） |
| P2-MA2.2-015..022                                                                                                     | MA2.2（8 P2 + 0 P3）                                          |
| P2-MA3.1-006..009、P3-MA3.1-010..011                                                                                  | MA3.1（4 P2 + 2 P3）                                          |
| P2-MA3.2-004..005、P3-MA3.2-006..007                                                                                  | MA3.2（2 P2 + 2 P3）                                          |
| P2-MA3.3-003..004、P3-MA3.3-005                                                                                       | MA3.3（2 P2 + 1 P3）                                          |
| P2-MA3.4-004..005、P3-MA3.4-006..007                                                                                  | MA3.4（2 P2 + 2 P3）                                          |

## Closure 审计（独立子代理）

- **已完成**（2026-12-04，MV 阶段派发独立 fresh 子代理 cold closure audit）：verdict **`pass-with-minors`（0 Blocking）**，报告 `docs/audits/2026-12-04-arm6-closure-audit.md`。4 项 minors 中 minor 1（本表 MA1.1 区间笔误撤除）、minor 4（上方 Finding ID 体例注记）已处置；minor 2（MA2.1-012 归级统一为 P2）与 minor 3（duplicates 573→585 勘误）已于 2026-12-04 随本文件与 MA2.1 报告/roadmap 勘误落盘。交付提交待维护者授权（人类门）。
