# M1-WI3 级联层与样式所有权契约审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md`
> Owner docs：`docs/architecture/styling-system.md` §Cascade Layer Contract (M1-WI3)、`docs/architecture/renderer-markers-and-selectors.md` §Cascade Layers And Marker Selectors (M1-WI3)、`docs/architecture/theme-compatibility.md` §Dark Mode Contract / Host integration
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。

## 1. 交付决策与单一事实源

- Canonical order 唯一 authored 来源：`packages/theme-tokens/src/layers.css`，内容为
  `@layer properties, theme, base, components, skin, utilities;`（另有说明注释）。`properties` 是
  Tailwind v4 内部 fallback 层，必须最先，且源码不得书写 `@layer properties { ... }` 块。
- `packages/theme-tokens/package.json` 增加 `./layers.css` export → `./dist/layers.css`；build 脚本在
  `copy-build-assets.mjs` 中同时复制 `src/styles.css → dist/styles.css` 与 `src/layers.css → dist/layers.css`。
- `vite.workspace-alias.ts` 增加 `@nop-chaos/theme-tokens/layers.css` → `packages/theme-tokens/src/layers.css`
  别名（位于 `@nop-chaos/theme-tokens/styles.css` 旁）。
- 入口导入顺序：
  - `apps/playground/src/main.tsx` 的整文件第一条 import 是 `@nop-chaos/theme-tokens/layers.css`，位于 React、
    ReactDOM、i18n、leafer、`App`、`@nop-chaos/ui/styles.css`、`./styles.css` 之前。
  - `packages/flux-bundle/src/style.css` 第一条非注释语句是 `@import '@nop-chaos/theme-tokens/layers.css';`；
    其余 imports 原顺序不变。`packages/flux-bundle/package.json` devDependencies 增加
    `@nop-chaos/theme-tokens: workspace:*`；共享 `knip.json` 含无关并发 `flux-guide` hunk（不可 whole-file 交付），
    本 WI 不修改它也不添加 flux-bundle ignoreDependencies。closure audit 复核确认 knip 根/workspace 报告
    均未把 `@nop-chaos/theme-tokens` 记为 unused，因此无需 baseline 条目；曾试登记的 `scripts/baselines/knip-baseline.json`
    行已撤销，基线保持原样且不进入交付。
- `packages/ui/src/styles/components.css` 新建为共享 UI 组件默认皮肤的 canonical carrier：
  `@layer components { /* comment only */ }`（无规则、无视觉声明）；`packages/ui/src/styles/index.css` 在
  `base.css` 之后引入 `./components.css`。
- `pnpm-lock.yaml` 仅增加 flux-bundle → `@nop-chaos/theme-tokens` 的 3 行 workspace link。离线更新说明：
  `pnpm install --lockfile-only --offline` 在本机因缺少 metadata cache 失败
  （`ERR_PNPM_NO_OFFLINE_META`：`@eslint/js@9.39.4` 不在本地 mirror），未联网；按等价离线方式补齐 workspace
  link 后，`pnpm install --lockfile-only --offline --frozen-lockfile` exit 0 验证 lockfile 一致。
- 本 WI 不迁移任何 UI 组件默认 skin/cva class 表，不改 token 值、renderer/designer 规则、`!important` 清理、
  现有 unlayered 规则或任何视觉数值；WI1 PNG/阈值未改，WI2 baseline 未改。

## 2. 本次交付文件清单（显式白名单）

| 文件                                                                      | 状态 | 说明                                                                       |
| ------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------- |
| `packages/theme-tokens/src/layers.css`                                    | 新增 | canonical layer order 唯一来源                                             |
| `packages/theme-tokens/package.json`                                      | 修改 | `./layers.css` export + build copy 资产                                    |
| `vite.workspace-alias.ts`                                                 | 修改 | layers.css dev alias                                                       |
| `apps/playground/src/main.tsx`                                            | 修改 | layers.css 首条 import                                                     |
| `packages/flux-bundle/src/style.css`                                      | 修改 | layers.css 首条 `@import`                                                  |
| `packages/flux-bundle/package.json`                                       | 修改 | theme-tokens workspace devDependency                                       |
| `pnpm-lock.yaml`                                                          | 修改 | 3 行离线 lockfile workspace link                                           |
| `packages/ui/src/styles/components.css`                                   | 新增 | `@layer components` 空/仅注释 carrier                                      |
| `packages/ui/src/styles/index.css`                                        | 修改 | 引入 components.css                                                        |
| `packages/ui/src/__tests__/cascade-layer-contract.test.ts`                | 新增 | Phase 2 契约测试                                                           |
| `packages/ui/src/__tests__/cascade-layer-contract-helpers.ts`             | 新增 | 契约扫描纯 helper（为 oversized-code-files 门禁拆分；计划 Targets 已注记） |
| `docs/architecture/styling-system.md`                                     | 修改 | Cascade Layer Contract (M1-WI3) owner 节                                   |
| `docs/architecture/renderer-markers-and-selectors.md`                     | 修改 | Cascade Layers And Marker Selectors (M1-WI3) 短节                          |
| `docs/architecture/theme-compatibility.md`                                | 修改 | host integration 的 layers.css 导入前置说明                                |
| `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`         | 新增 | 本审计快照                                                                 |
| `docs/logs/2026/12-18.md`                                                 | 新增 | WI3 聚合日志与 record-note 评估                                            |
| `docs/plans/style-system-refactor/m1-wi3-cascade-layer-ownership-plan.md` | 新增 | 本计划（executor 勾选与验证记录）                                          |

显式排除且未触碰：`docs/skills/ui-ux-audit-prompt.md`、`flux-guide/**`、`.zcode/`、`_tmp/`、`tests/e2e/artifacts/`。

## 3. Live `@layer` owner 表（契约测试实测）

全量 `packages/**` + `apps/**` 源码 `.css` 扫描（排除 `node_modules/dist/.turbo/coverage/.cache/temp/test-results/.git`），
live `@layer` 块恰好 10 个，全部通过 owner 谓词；无 `@layer ...;` 语句位于 `layers.css` 之外：

| 文件                                             | Live 块                   | Owner 依据                                           |
| ------------------------------------------------ | ------------------------- | ---------------------------------------------------- |
| `apps/playground/src/flow-designer-nodes.css`    | `utilities` ×2            | 历史 utilities 例外（只减不增）                      |
| `apps/playground/src/styles-theme-utilities.css` | `base` ×1、`utilities` ×2 | 历史 app base 例外 + 历史 utilities 例外（只减不增） |
| `packages/flux-react/src/default-spacing.css`    | `base` ×1                 | package-owned shipped defaults                       |
| `packages/flux-renderers-basic/src/styles.css`   | `base` ×1                 | package-owned shipped defaults                       |
| `packages/flux-renderers-graph/src/styles.css`   | `base` ×1                 | package-owned shipped defaults                       |
| `packages/ui/src/styles/base.css`                | `base` ×1                 | package-owned UI reset                               |
| `packages/ui/src/styles/components.css`          | `components` ×1           | 本 WI canonical carrier（空/仅注释）                 |

无 `packages/**` 中的 `skin`/`utilities` 块，无 UI styles 之外的 `components` 块，无源码 `properties`/`theme` 块，
无未知层。`packages/flux-renderers-scheduling` 的 calendar-print 等 unlayered 规则保持原状（历史债务）。

## 4. `!important` allowed set 与理由

> M1-WI17 对账（2026-12-19）：allowlist 由 10 个文件退役为 **7** 个（historical 8→5），理由是三处已无 live `!important`（sundial-replica / styles.css / airtable-replica 的 live 计数为 0/0/0）。当前总数 **34**，owner 表与残余登记见 `docs/audits/style-system-refactor/wi17-residual-baseline.md`。

注释/字符串剥离后按 `!\s*important\b` 统计；live 扫描：所有出现文件均在 allowed set，`@layer components` 与 `@layer skin` 内 0 处。总计 34 处（WI17 退役 zero-hit 后的 live 值；退役不改变 important 计数）。

| 文件                                                                       | 数量 | 分类与理由                                                                  |
| -------------------------------------------------------------------------- | ---: | --------------------------------------------------------------------------- |
| `packages/ui/src/styles/base.css`                                          |    4 | sanctioned：全部位于 `@media (prefers-reduced-motion: reduce)` 无障碍 reset |
| `packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css` |   14 | sanctioned：全部位于 `@media print`                                         |
| `apps/playground/src/complex-pages/shared/replication.css`                 |    7 | 登记历史债务（只减不增）                                                    |
| `packages/flow-designer-renderers/src/designer-theme.css`                  |    4 | 登记历史债务（只减不增）                                                    |
| `apps/playground/src/styles-theme-utilities.css`                           |    2 | 登记历史债务（只减不增）                                                    |
| `packages/spreadsheet-renderers/src/canvas-styles.css`                     |    2 | 登记历史债务（只减不增）                                                    |
| `packages/flux-renderers-content/src/diff-view/diff-view.css`              |    1 | 登记历史债务（只减不增）                                                    |

M1-WI17 退役的 zero-hit 条目（live 计数 0/0/0，不再在 allowlist 中）：`apps/playground/src/sundial-replica/sundial-replica.css`、`apps/playground/src/styles.css`、`apps/playground/src/airtable-replica/airtable-replica.css`。契约测试同时断言 historical 条目均有 live 命中，防止 dead entry 回流。

合成 fixture 证明：非 allowed 文件（renderer 或 app 页面）的 `!important`、`@layer components` / `@layer skin`
中的 `!important` 被拒绝；allowed 文件的 reduced-motion/print 合法；注释/字符串中的 `!important` 不计。
allowed 历史文件内新增位置不做额外 per-file 位置断言（保留 WI2 口径），由 `importantDeclarations` 总数 ratchet 约束。

## 5. 契约测试用例清单与实测

命令：`pnpm --filter @nop-chaos/ui exec vitest run src/__tests__/cascade-layer-contract.test.ts`
（exit 0；14 tests / 14 passed）。测试只读 src 与 manifest/owner docs，不依赖 `dist` 构建产物。

| 范围                  | 用例（14）                                                                                                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| canonical order (6)   | `layers.css` 仅含 6 个唯一层名且 strict `properties<theme<base<components<skin<utilities>`；注释可接受、缺失/额外层序失败；`layers.css` 外任何单名/多名 `@layer ...;` 语句失败且注释/字符串安全；theme-tokens export/build 与 Vite alias；`main.tsx` TS AST 首 import；flux-bundle style 首语句 + manifest/knip/peer 约束 |
| ownership/carrier (4) | `components.css` 为仅含 `@layer components { }` 的 carrier 且被 index.css 在 base 后引入；live `@layer` 块零违规且恰为 §3 的 10 owner 块；正例 fixtures（apps skin、UI components、renderer/designer base、legacy utilities）；反例 fixtures（越权 owners、properties/theme/unknown、额外多名单/单名层序语句）            |
| `!important` (2)      | live allowed set 恰为 §4 的 10 文件、sanctioned 4/14 且均在对应 media、components/skin 内 0 处；合成 fixture 证明越权文件与 components/skin 被拒、reduced-motion/print 合法、注释/字符串不计                                                                                                                              |
| docs sync (2)         | `styling-system.md` 节含标题、6 层名、顺序、`components.css` carrier、`!important`/unlayered/WI 关键词；`renderer-markers-and-selectors.md` 节链接契约并含各层选择规则关键词                                                                                                                                              |

> 说明：执行中将扫描纯函数拆入 `cascade-layer-contract-helpers.ts`（389 行；测试 421 行），以满足
> `check:oversized-code-files` 的 700 行硬门禁并保持测试可读性；计划 Phase 2 Targets 同步登记该 helper。

## 6. WI2 指标保持与相关命令

> M1-WI17 对账（2026-12-19）：本节原记录的 `2468/46/93/2375/2602/43/44` 是 WI3 执行时的历史快照。当前 live baseline 为 `1562/23/34/1862/2565/0/0`（`scripts/baselines/style-system-ratchet-baseline.json`，WI17 重登记、metrics 未变）；历史快照的完整说明见 `docs/audits/style-system-refactor/wi2-style-regression-baseline.md`（已标记 historical superseded），当前残余账本见 `docs/audits/style-system-refactor/wi17-residual-baseline.md`。

`node scripts/check-style-system-ratchet.mjs`（= `pnpm check:style-system-ratchet`）exit 0，实测：

| metric                                 | 实测值 | baseline |
| -------------------------------------- | -----: | -------: |
| `unlayeredCssRules`                    |   1562 |     1562 |
| `unlayeredCssFiles`                    |     23 |       23 |
| `importantDeclarations`                |     34 |       34 |
| `arbitraryUtilityTokens`               |   1862 |     1862 |
| `literalColorTokens`                   |   2565 |     2565 |
| `duplicateGlobalTokenNames`            |      0 |        0 |
| `duplicateGlobalTokenExtraDefinitions` |      0 |        0 |

其他定向命令：`pnpm --filter @nop-chaos/theme-tokens build` exit 0（`cmp src/layers.css dist/layers.css` exit 0）；
`pnpm --filter @nop-chaos/ui build` exit 0（`dist/styles/components.css` 存在、`dist/styles/index.css` 引入）；
`pnpm --filter @nop-chaos/flux build` exit 0；`pnpm check:package-css-exports` exit 0（26 个 CSS export）；
`pnpm check:workspace-manifest-deps` exit 0；`pnpm --filter @nop-chaos/theme-tokens test` 14/14 exit 0；
`pnpm --filter @nop-chaos/flux test` 14/14 exit 0。

## 7. Build 产物 layer-order 解析证据

`pnpm build` exit 0（49/49 tasks successful）。用 `_tmp/wi3/parse-built-css-layers.mjs`（不交付的只读解析脚本，
先剥离 CSS 注释/字符串，再按 `@layer` at-rule 的 statement/block 与逗号层名解析；不是 substring grep）读取
`apps/playground/dist/assets/index-GkiTXmfZ.css` 与 `packages/flux-bundle/dist/style.css`：

- Playground minified CSS（543,130 bytes）：first-occurrence 顺序为
  `properties@0 (block) → theme@2089 (block) → base@7744 (block) → components@17013 (statement in @layer components,skin;) → skin@17013 (same statement) → utilities@17036 (block)`。
  该产物经 lightningcss 最小化后把 canonical 声明折叠为实际层块顺序与 `@layer components,skin;` 合并语句，
  没有单独的 6 名 `@layer ...;` 声明；first-occurrence 顺序仍严格是
  `properties < theme < base < components < skin < utilities`，排序语义未变（`@layer properties{@supports ...}` 是
  Tailwind v4 生成的 fallback 块，位于最前）。
- `packages/flux-bundle/dist/style.css`（70,963 bytes）：canonical 6 名声明存在，位置 index 1522
  （`@layer properties, theme, base, components, skin, utilities;`）；第一个分层规则 `@layer base {` 在 index 1729，
  故 canonical declaration 先于任何分层规则；first-occurrence 顺序为
  `properties < theme < base < components < skin < utilities`。文件开头 index 0 的 `@media print` 属于 unlayered
  既有规则，不构成 layered rule。
- 结论：两份构建产物的有效 first-occurrence 层序均严格 canonical；来源中的 canonical 声明先于任何分层规则；
  playground 的最小化产物以等价 first-occurrence 顺序承载（lightningcss 合并/省略冗余声明），flux-bundle 保留
  原始声明。任何后续构建若改变该顺序或出现非法层名，解析脚本/契约测试应红。

## 8. 像素基线 compare 实测

运行方式：仓库根 `node packages/flux-test-server/dist/cli.js run --spec <spec> --timeout 180000 --visual compare`；
未改任何 PNG、阈值、failure artifact。

| spec                                                  | flux run history（runId）                                      | 结果                        | exit |
| ----------------------------------------------------- | -------------------------------------------------------------- | --------------------------- | ---: |
| `tests/e2e/flux/style-system-baseline.flux-spec.ts`   | `2026-12-17T18-05-36-292Z-style-system-baseline`（41,130 ms）  | 1 passed, 0 failed, 1 total |    0 |
| `tests/e2e/flux/airtable-replica-visual.flux-spec.ts` | `2026-12-17T18-06-28-846Z-airtable-replica-visual`（8,008 ms） | 1 passed, 0 failed, 1 total |    0 |

只运行这两个相关视觉基线（非全量 e2e；不声称 full-green e2e）。日志记录：`_tmp/wi3-visual-style-baseline.log`、
`_tmp/wi3-visual-airtable.log`（`_tmp/` 不交付）。

### 8.1 全量验证摘要（最终树）

- `pnpm typecheck`：exit 0（49/49 tasks）。
- `pnpm build`：exit 0（49/49 tasks；playground 与 flux-bundle 构建产物解析见 §7）。
- `pnpm lint`：exit 0（49/49 tasks；含 `check:active-doc-code-anchors`）。
- `pnpm test`：首轮 UI 包 `sonner.test.tsx` 出现一次时序型失败（1 failed / 396 passed；非本 WI 文件），
  UI 包单独重跑 397/397 通过，随后完整 `pnpm test` 重跑 exit 0（93/93 tasks successful）。
- `pnpm check`：exit 0（含 `check:style-system-ratchet`、`check:knip-baseline`、`check:package-css-exports`、
  `check:workspace-manifest-deps` 与 `test:scripts` 369 passed / 2 skipped）。
- `pnpm check:knip-baseline` 最终单独重跑 exit 0；`pnpm check:package-css-exports` exit 0；
  `pnpm check:workspace-manifest-deps` exit 0；`pnpm check:style-system-ratchet` exit 0 且 metrics 保持 §6。

### 8.2 Closure audit rework（2026-12-18）

- 第一次 closure audit 拒绝两点：契约测试仍断言已被隔离撤回的 `knip.json` flux-bundle ignoreDependencies（targeted suite 13/14）；临时登记的 `scripts/baselines/knip-baseline.json` `@nop-chaos/theme-tokens` 行经 `knip` 根/workspace 报告复核并不存在该 unused 命中（over-registered）。
- 已修正：测试删除 stale knip 断言（保留 flux-bundle devDependency/peer、style.css 首 import 与其余 13 用例）；`scripts/baselines/knip-baseline.json` 恢复原样且不在交付 payload；计划/审计/日志中 knip 表述改为真实状态（共享 `knip.json` 并发 hunk 不动，无 ignoreDependencies/baseline 条目）。
- 修正后 coordinator 复跑：targeted `pnpm --filter @nop-chaos/ui exec vitest run src/__tests__/cascade-layer-contract.test.ts` exit 0（14/14）；`pnpm test` exit 0（93/93 tasks）；`pnpm check` exit 0。新 payload 由 coordinator 重新 snapshot，closure 审计需基于新哈希重新接受。

## 9. 后续 WI 迁移交接检查表

- [ ] WI4（token 单源）：不得改变 layer owner/顺序；保持本契约测试与 `check:style-system-ratchet` 绿，指标只降不升；
      任何 token 迁移不引入新 unlayered 规则，涉及视觉面先引用 WI1 基线。
- [ ] WI7–WI9（共享 UI 组件默认皮肤）：将 cva/Tailwind 默认 class 表迁入 `@layer components`，只经
      `packages/ui/src/styles/components.css`/`packages/ui/src/styles/**` carrier，并以组件自有 `data-slot`、
      `data-variant`、`data-size`、`data-state`、ARIA 挂点选择；不得写入 `!important`；迁移前不得新增 cva 默认皮肤。
      迁移后运行 `style-system-baseline`/相关 replica visual compare（不调阈值）。
- [ ] WI10–WI13（renderer/designer）：包内 shipped defaults 只进 package-owned `@layer base`（`packages/**/src/**/*.css`）；
      不把包规则放入 `components` 或 `skin`；不新增 app `@layer base`（历史例外只减不增）；保持视觉基线 compare 绿。
- [ ] WI14–WI15（host skin + `!important` 清理）：`@layer skin` 只落 apps/host 且在页面根/scope/theme 属性范围内；
      不得 `!important`；逐步清理历史 `!important`（allowlist 只缩不放），`check:style-system-ratchet` 指标只降不升。
- [ ] WI17（收口）：unlayered/layer 债务清零或重登记批准基线；同步更新本快照、契约测试与 owner docs；不得放宽
      WI1 PNG/阈值来掩盖迁移视觉差异。
- 每次层归属边界有意变化时，同步更新 `cascade-layer-contract.test.ts` fixtures 与 live owner 表；每次迁移均运行
  契约测试、`pnpm check:style-system-ratchet`、相关 WI1 视觉 compare，并记录 runId/exit。

## 10. 非目标与残余风险

- 未迁移现有 unlayered CSS/组件 cva 表/`!important`；未改 token 值、renderer/designer 视觉规则或基线。
- 历史 `!important` 新位置仍只受 WI2 总数 ratchet 约束（总数不变的文件间搬移/交换是既有 residual risk），
  本 WI 不新增 per-file 位置断言；`@layer components`/`@layer skin` 内 `!important` 已被契约测试硬拒。
- lightningcss 会合并/省略 minified CSS 的冗余 layer order 声明；已用有效 first-occurrence 顺序与 flux-bundle
  未压缩产物双重验证，未以 substring grep 代替解析。
- 共享工作树中 `flux-guide/**`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/` 是并发/预存改动，未纳入交付；
  并发期间 `check:knip-baseline` 曾因未跟踪的并发 `flux-guide/scripts/audit.mjs` 报范围外 unused-file hit；
  该文件未由本执行触碰。本 WI 不修改共享 `knip.json`（其并发 hunk 保持不动）；closure audit 复核确认
  本 WI 新增的 `@nop-chaos/theme-tokens` devDependency 未被 knip 报为 unused（根/workspace 报告一致），
  因此不登记 baseline、`scripts/baselines/knip-baseline.json` 保持原样；最终 `check:knip-baseline` exit 0、`pnpm check` exit 0。
