# M1-WI17 护栏清零与契约收口审计快照

> 计划：`docs/plans/style-system-refactor/m1-wi17-guardrail-settlement-plan.md`
> Owner docs：`docs/architecture/styling-system.md`、`docs/references/e2e-test-diagnostic-guide.md`
> 快照性质：执行证据；独立 closure audit 的接受结论由计划 `## Closure` 承载，本文件不是闭环验收。
> Executor：`wi17-executor`；执行日期 2026-12-19（Asia/Shanghai）；执行 HEAD：`30e4fe2de7a2004fc0ad4891278aaf093c637ba7`（M1-WI16 交付；共享工作树，仅记录，不 commit/stage）。

## 1. 范围与结论

- **范围**：护栏定性收口、24 行残余基线的逐文件登记与机器可读对账、3 个 zero-hit `!important` allowlist 身份退役、baseline 元数据重登记、WI2/WI3 审计对账、owner docs/e2e 指南/daily log。**Metric-neutral**：不迁移、不删除任何会改变指标的规则或 class，未改产品视觉/token/层序。
- **结论**：
  - Ratchet 由“迁移期护栏”改为**永久门禁**（`pnpm check` 入口不变；增长失败；下降经 `--update-baselines --note` 收紧）。
  - 残余 baseline `1562/23/34/1862/2565/0/0` 前后完全一致（重登记前 baseline = 重登记后 baseline = live 前后两次扫描）。
  - 24 行残余（23 unlayered 文件 + `diff-view.css` important-only）全部登记 category/owner/reason/successor；JSON sidecar 与 live `byFile` 完整集合相等，且负例（改一行/加一行/删一行）均失败。
  - `!important` allowlist 10→7 文件（historical 8→5），3 个 zero-hit 条目退役；live 计数 0/0/0，总数 34。
  - page-skin 契约裁决为 **(a) 永久例外**；viewer `tokens.css`（95 行）为 **keep-registered**；legacy utilities/`--dialog-overlay-bg` 保留并登记 owner。
  - 不声称全 e2e full-green；16 条既有红保持登记。

## 2. 24 行残余登记表（live `collectStyleMetrics().byFile`）

口径：`unlayeredCssRules > 0 || importantDeclarations > 0` 的非测试源文件；与 `scripts/baselines/style-system-residual-baseline.json` 逐行一致。`#` 行序按 unlayered 降序、important 降序、文件名字典序。

<!-- prettier-ignore -->
| # | 文件 | unlayered | !important | category | owner | reason | successor |
| --: | --- | ---: | ---: | --- | --- | --- | --- |
| 1 | `apps/playground/src/pih-replica/pih-replica.css` | 226 | 0 | `page-skin-approved-waiver` | pih replica page owner | 页面 root 作用域内的复刻页皮肤，无共享组件/包默认样式 | none（waiver 有效期间）；若迁移则入 `@layer skin` 并收紧 baseline |
| 2 | `apps/playground/src/complex-pages/deepseek-replica.css` | 168 | 0 | `page-skin-approved-waiver` | deepseek replica page owner | 页面 root 下的复刻页皮肤；另含 WI16 移交的 ungated `prefers-color-scheme` 块 | 皮肤同左；ungated 暗色块需独立受控改动 + 视觉基线（登记例外，不属 waiver） |
| 3 | `apps/playground/src/linear-replica/linear-replica.css` | 154 | 0 | `page-skin-approved-waiver` | linear replica page owner | 页面 root 作用域内的复刻页皮肤 | none（waiver 有效期间） |
| 4 | `apps/playground/src/complex-pages/shared/replication.css` | 145 | 7 | `page-skin-approved-waiver` | complex-pages shared skin owner | 共享复刻页皮肤；7 条 `!important` 为覆盖 inline/vendor winner 的历史 allowlist（WI15 computed probe 后保留） | `!important` 清理属 metric-bearing successor；unlayered 皮肤保持 waiver |
| 5 | `apps/playground/src/sundial-replica/sundial-replica.css` | 121 | 0 | `page-skin-approved-waiver` | sundial replica page owner | 复刻页皮肤；WI17 因 zero live `!important` 从 allowlist 退役 | none（waiver 有效期间） |
| 6 | `apps/playground/src/landing-replica/landing-replica.css` | 120 | 0 | `page-skin-approved-waiver` | landing replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 7 | `apps/playground/src/airtable-replica/airtable-replica.css` | 119 | 0 | `page-skin-approved-waiver` | airtable replica page owner | 复刻页皮肤；WI17 因 zero live `!important` 退役 | none（waiver 有效期间） |
| 8 | `apps/playground/src/notion-replica/notion-replica.css` | 98 | 0 | `page-skin-approved-waiver` | notion replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 9 | `packages/flux-test-server/src/theme/tokens.css` | 95 | 0 | `test-viewer-theme` | flux-test-server viewer/console theme owner | 独立 viewer/console 主题；duplicate-token 扫描已排除该包 | 若 viewer 主题重构再迁层；非产品面 |
| 10 | `apps/playground/src/stripe-replica/stripe-replica.css` | 78 | 0 | `page-skin-approved-waiver` | stripe replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 11 | `apps/playground/src/bisheng-replica/bisheng-replica.css` | 61 | 0 | `page-skin-approved-waiver` | bisheng replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 12 | `apps/playground/src/cal-replica/cal-replica.css` | 59 | 0 | `page-skin-approved-waiver` | cal replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 13 | `apps/playground/src/antdpro-replica/antdpro-replica.css` | 50 | 0 | `page-skin-approved-waiver` | antdpro replica page owner | 复刻页皮肤 | none（waiver 有效期间） |
| 14 | `apps/playground/src/styles.css` | 31 | 0 | `page-skin-approved-waiver` | playground app shell owner | 应用壳层皮肤；保留 WI15/WI16 移交的 7 条 zero-subject 壳层词汇规则与 `--dialog-overlay-bg` 真实 consumer；WI17 退役其 0 命中的 allowlist 条目 | 7 条壳层词汇清理属 metric-bearing successor；overlay consumer 删除前保留 token |
| 15 | `packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css` | 12 | 14 | `print-media` | scheduling calendar owner | 打印样式：14 条 `!important` 全在 `@media print`（sanctioned） | none（sanctioned 永久例外） |
| 16 | `packages/flux-code-editor/src/code-editor-styles.css` | 9 | 0 | `renderer-framework-exception` | flux-code-editor owner | `@layer base` 块之后 keep-unlayered-registered 的 CodeMirror vendor 覆盖（WI13 契约） | 仅当 CodeMirror 集成被替换时 |
| 17 | `packages/theme-tokens/src/styles.css` | 5 | 0 | `renderer-framework-exception` | theme-tokens owner | token 源样式表在 token 块之外的 5 条规则 | 未来 token 清理时包进 owned layer（仍 metric-bearing） |
| 18 | `packages/flow-designer-renderers/src/designer-theme.css` | 3 | 4 | `renderer-framework-exception` | flow-designer-renderers owner | 设计器主题：xyflow vendor 规则保持 unlayered，4 条 inverted-important winner 在历史 allowlist（WI13） | xyflow 主题纳入层契约后清理 `!important`/vendor |
| 19 | `apps/playground/src/styles-theme-utilities.css` | 2 | 2 | `legacy-utilities` | playground app shell / legacy utilities owner | 历史 `@layer utilities`/base 词汇；`nop-gradient-*`/`nop-glass-card` 各有 2 个 schema consumer；`theme-card`/`nop-glass-card-glow` 零 consumer 但删除会改 `literalColorTokens`；2 条 `!important` 为 xyflow controls | 零 consumer 词汇另立 metric-bearing 计划删除；被消费词汇待 schema 迁移 |
| 20 | `packages/spreadsheet-renderers/src/canvas-styles.css` | 2 | 2 | `renderer-framework-exception` | spreadsheet-renderers owner | 电子表格 canvas vendor 覆盖 + 2 条登记 `!important`（WI13） | 若 canvas 样式迁入 owned layer 再清 vendor |
| 21 | `packages/flux-bundle/src/style.css` | 2 | 0 | `renderer-framework-exception` | flux-bundle owner | bundle 入口样式；`layers.css` import 之后保留 2 条兼容规则 | 兼容规则退役时并入 owned layer |
| 22 | `packages/ui/src/styles/base.css` | 1 | 4 | `reduced-motion` | @nop-chaos/ui owner | sanctioned 无障碍 reset：4 条 `!important` 全在 `@media (prefers-reduced-motion: reduce)` | none（sanctioned 永久例外） |
| 23 | `packages/flux-xlang-debug/src/xlang-debug.css` | 1 | 0 | `renderer-framework-exception` | flux-xlang-debug owner | `@layer base` 块之外的单条 keep-unlayered-registered 规则（WI13） | 下次触碰时并入 `@layer base` |
| 24 | `packages/flux-renderers-content/src/diff-view/diff-view.css` | 0 | 1 | `vendor-important` | flux-renderers-content owner | `@layer base` 内（≤640px media）为 `grid-template-columns` 保留的 1 条登记 `!important`，有 computed 证据（WI11）；唯一无 unlayered 规则的行 | 若窄屏 grid 可不用该 flag 表达则替换 |

汇总：24 行 = 23 个 unlayered 文件 + 1 个 important-only 文件；unlayered 规则合计 1562、`!important` 合计 34，与 ratchet metrics 相等。分类分布：`page-skin-approved-waiver` 13、`renderer-framework-exception` 6、`test-viewer-theme` 1、`print-media` 1、`reduced-motion` 1、`legacy-utilities` 1、`vendor-important` 1。

## 3. 旧入口 inventory 与逐条裁决

### 3.1 WI3 `!important` allowlist（10 → 7）

| 文件                                                                       | live `!important` | 裁决                              |
| -------------------------------------------------------------------------- | ----------------: | --------------------------------- |
| `packages/ui/src/styles/base.css`                                          |                 4 | keep（sanctioned reduced-motion） |
| `packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css` |                14 | keep（sanctioned print）          |
| `apps/playground/src/complex-pages/shared/replication.css`                 |                 7 | keep（历史债务）                  |
| `packages/flow-designer-renderers/src/designer-theme.css`                  |                 4 | keep（历史债务）                  |
| `apps/playground/src/styles-theme-utilities.css`                           |                 2 | keep（历史债务）                  |
| `packages/spreadsheet-renderers/src/canvas-styles.css`                     |                 2 | keep（历史债务）                  |
| `packages/flux-renderers-content/src/diff-view/diff-view.css`              |                 1 | keep（历史债务）                  |
| `apps/playground/src/sundial-replica/sundial-replica.css`                  |             **0** | **retire**                        |
| `apps/playground/src/styles.css`                                           |             **0** | **retire**                        |
| `apps/playground/src/airtable-replica/airtable-replica.css`                |             **0** | **retire**                        |

退役是身份变化而非计数变化：这 3 个文件已无 `!important`，`importantDeclarations` 保持 34。契约测试新增断言：allowlist 恰为 7（historical 5），3 个退役项不存在，且每个 historical 条目仍有 live 命中（防 dead entry 回流）。

### 3.2 Legacy utilities 与 `--dialog-overlay-bg`

| 入口                                                  | 消费者                                                                                               | 裁决                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `nop-gradient-start/end/task/condition/parallel/loop` | 各 2（`apps/playground/src/schemas/workflow-designer-schema.json`、`taskflow-workflow-schema.json`） | keep + owner 登记                                |
| `nop-glass-card`                                      | 2（同上）                                                                                            | keep + owner 登记                                |
| `theme-card`                                          | 0                                                                                                    | keep（删除会改 `literalColorTokens`）→ successor |
| `nop-glass-card-glow`                                 | 0                                                                                                    | keep（同上）→ successor                          |
| `--dialog-overlay-bg`                                 | 1 真实 consumer：`apps/playground/src/styles.css` `[data-slot='dialog-overlay']`                     | keep                                             |

### 3.3 Migration-debt / temporary 措辞

| 位置                                                      | 原措辞                                          | 裁决                                                           |
| --------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| `docs/roadmaps/style-system-refactor-roadmap.md` line 150 | “WI17 才将阈值转成硬门禁或清零”                 | 仅作来源引用，**不编辑**（roadmap 唯一写入是 closure 后 tick） |
| `styling-system.md` §Style Regression Guard (M1-WI2)      | ratchet policy 无“永久”定性                     | re-document：permanent gate                                    |
| `styling-system.md` §Cascade Layer Contract               | “unlayered ... migration debt (WI10–WI15)”      | re-document：registered residual + page-skin waiver            |
| `renderer-markers-and-selectors.md:368`                   | “unlayered selectors are legacy migration debt” | re-document：registered residual surface                       |

### 3.4 WI16 handoffs 与其它 WI17 successor

| 族                                                                                                     | 来源                             | 裁决                                                                               |
| ------------------------------------------------------------------------------------------------------ | -------------------------------- | ---------------------------------------------------------------------------------- |
| 7 条 zero-subject 壳层规则（`.field-source`、`.field-group`、`.inspector-field*`、`.inspector-empty`） | WI15 §4.3/§10 → WI16 §8 签收项 5 | keep-registered（在 `styles.css` 的 31 条内）；删除属 metric-bearing → successor   |
| ungated `prefers-color-scheme`（`deepseek-replica.css`）                                               | WI15 §6.4 → WI16 §8 签收项 6     | keep-registered；删除会改 OS-dark computed → 独立受控改动 + 基线                   |
| no-snapshot “baseline program”（dark mode / overlay family / mobile / viewer-console）                 | WI1 matrix §4 → WI16 §9          | successor（需要新增 visual site；本 WI 的 DOM gate 不允许）                        |
| 16 条既有红                                                                                            | WI16 §6.2                        | keep-registered；逐条沿用 WI16 的 owner，successor = 各 owner/后续计划，本 WI 不修 |
| Badge 几何、字段排版、legend padding                                                                   | WI8/WI10/WI11 handoff            | successor（设计级改动，无 token family）                                           |
| viewer `tokens.css` 迁层                                                                               | 本 WI 裁决                       | successor（非产品面）                                                              |
| 零 consumer legacy 词汇（`theme-card`、`nop-glass-card-glow`）                                         | 本 WI 裁决                       | successor（删除会改指标）                                                          |

## 4. 契约裁决

### 4.1 Page/host skin：选择 (a) 永久例外

- **Decision**：`apps/**` 的 page/host skin 为 **approved permanent waiver**（`page-skin-approved-waiver`），不再表述为“迁移债务”。
- **Reason**：apps 是 skin 的自然边界；`@layer skin` 是 override scope 的纪律，不是页面皮肤的前置条件。残余稳定、逐文件有 owner，且 1562 条规则的迁移是大型页面迁移项目而非护栏收口。
- **Consequence**：这些规则留在 unlayered origin，对其选择器而言优先于所有 layer（包括 utilities）。新页面皮肤仍应优先写 `@layer skin`；不得新增 unlayered 规则（ratchet 永久禁止增长）。
- **Owner**：逐文件见 §2（apps 页面/壳层 owner）。同步更新 `styling-system.md` 与 `renderer-markers-and-selectors.md:368` 的 waiver 文本；计划 `## Deferred But Adjudicated` 中对应条目已改为记录该 waiver。

### 4.2 Viewer `tokens.css`（95 unlayered）：keep-registered

- **Decision**：keep-registered，owner = flux-test-server viewer/console theme owner；迁层为 successor。
- **Reason**：独立 viewer/console 应用主题，非产品面；duplicate-token 扫描已排除该包。WI17 只登记，不改 viewer 视觉。

## 5. 机器可读残余 baseline 与对账测试

- Sidecar：`scripts/baselines/style-system-residual-baseline.json`（`schemaVersion: 1`、`_header`、`totals`、24 行 `rows`）。数值字段为 number（`unlayeredCssRules`/`importantDeclarations`），不使用 `file:count` 字符串，`check:baseline-line-keys` exit 0。
- 测试（`scripts/__tests__/check-style-system-ratchet.test.ts`）：
  - live `collectStyleMetrics().byFile` 过滤残余行后与 sidecar **完整集合相等**（文件集合 + 每文件计数；含新增/删除行）；
  - 负例 fixture：改一行计数 → 失败；加一行 → `missing live residual row`；删一行 → `unregistered live residual row`；
  - `totals` 与 live metrics 相等；每行 category/owner/reason/successor 非空；计数为 number；
  - baseline `_header.reRegistrationNotes` 含 `docs/audits/style-system-refactor/wi17-residual-baseline.md` 指针且该文件存在，并断言 `description` 不含该指针（防止被 `--update-baselines` 重写后丢失）。

## 6. Baseline 元数据重登记

- 命令：`node scripts/check-style-system-ratchet.mjs --update-baselines --note "2026-12-19 WI17 residual-baseline settlement: ...; settlement record docs/audits/style-system-refactor/wi17-residual-baseline.md"`。
- **前后相等证据（共享工作树显式核对）**：重登记前 baseline 与 live 扫描均为 `1562/23/34/1862/2565/0/0`（`duplicateGlobalTokens={}`）；重登记后 baseline 与 live 再次均为 `1562/23/34/1862/2565/0/0`。`metrics`/`duplicateGlobalTokens` 前后完全相同；变化的只有运行元数据（`measuredAt`、`_header.lastUpdated`、`sourceCommit`）。
- 审计指针写入 `_header.reRegistrationNotes`（跨重生成保留），不写入会被 `BASELINE_DESCRIPTION` 覆盖的 `description`。

## 7. 文档对账

| 文档                                                                 | 变更                                                                                                                                                                                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/architecture/styling-system.md`                                | WI2 ratchet 段改为 permanent gate；新增 §Guardrail Settlement And Residual Baseline (M1-WI17)（残余指针、page-skin waiver、最终入口状态）；cascade contract 的 unlayered/migration ownership 改为 settled residual |
| `docs/architecture/renderer-markers-and-selectors.md:368`            | 同步 page-skin waiver 与 registered residual 文本                                                                                                                                                                  |
| `docs/references/e2e-test-diagnostic-guide.md`                       | 新增 §Final guardrail state and visual baseline process (M1-WI17)：永久门禁、连续两次 compare、阈值不动、基线写入治理                                                                                              |
| `docs/audits/style-system-refactor/wi2-style-regression-baseline.md` | 明确标记 **historical superseded**，§1/§6 不再声称权威/三处相等，指向 WI17 审计与 live baseline                                                                                                                    |
| `docs/audits/style-system-refactor/wi3-cascade-layer-contract.md`    | §4 allowlist 表/理由更新（7 文件，live 0/0/0 退役，总数 34）；§6 metrics 更新为 `1562/23/34/1862/2565/0/0` 并指向后续审计                                                                                          |
| `docs/logs/2026/12-19.md`                                            | WI17 条目                                                                                                                                                                                                          |

## 8. 验证

8 个 verify key 全部 exit 0（执行 HEAD `30e4fe2de`，共享工作树）：

| key              | 命令                                                                                                                                                                                                                                    | runId                                                                                                                      | exit | 证据                                                                                                                                                                                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| plan-status      | `node tools/plan-status.mjs --check docs/plans/style-system-refactor/m1-wi17-guardrail-settlement-plan.md`                                                                                                                              | `wi17-exec-20261219-plan-status`                                                                                           |    0 | `receipt integrity: PASS`；仅余预期项 `independent closure acceptance required`（`## Closure` 按交付规则留空）                                                                                                                                                                                          |
| typecheck        | `pnpm typecheck`                                                                                                                                                                                                                        | `wi17-exec-20261219-typecheck`                                                                                             |    0 | turbo 49/49 tasks                                                                                                                                                                                                                                                                                       |
| build            | `pnpm build`                                                                                                                                                                                                                            | `wi17-exec-20261219-build`                                                                                                 |    0 | turbo 49/49 tasks（33.284s）                                                                                                                                                                                                                                                                            |
| lint             | `pnpm lint`                                                                                                                                                                                                                             | `wi17-exec-20261219-lint`                                                                                                  |    0 | turbo 49/49 tasks                                                                                                                                                                                                                                                                                       |
| test             | `pnpm test`                                                                                                                                                                                                                             | `wi17-exec-20261219-test`                                                                                                  |    0 | turbo 93/93 tasks（复跑；首轮 `flux-renderers-industrial` scada-canvas-smoke 2 例超时红，单包复跑 exit 0 后全量复跑 exit 0，非本 WI 文件，归因并行负载时序，登记不掩盖）                                                                                                                                |
| check            | `pnpm check`                                                                                                                                                                                                                            | `wi17-exec-20261219-check`                                                                                                 |    0 | 全部 check 脚本 exit 0（含 `check:e2e-dom-assertion-gate` = `{"visual":23,"axe":5,"realInput":689,"crossTab":0,"evaluate":1790}`、`check:style-system-ratchet`、`check:baseline-line-keys`；`test:scripts` 378 passed / 2 skipped）                                                                     |
| style-ratchet    | `node scripts/check-style-system-ratchet.mjs`（+`--json`）                                                                                                                                                                              | `wi17-exec-20261219-style-ratchet`                                                                                         |    0 | `1562/23/34/1862/2565/0/0` 与 baseline 精确相等（不高于 `1562/23/34/1862/2565/0/0`）；`--json` 输出 `{metrics, duplicateGlobalTokens:{}}`                                                                                                                                                               |
| baseline-compare | `node packages/flux-test-server/dist/cli.js run --base-url http://127.0.0.1:4391 --spec tests/e2e/flux/style-system-baseline.flux-spec.ts --spec tests/e2e/flux/airtable-replica-visual.flux-spec.ts --timeout 180000 --visual compare` | `2026-12-19T12-27-24-282Z-airtable-replica-visual`（第一次）、`2026-12-19T12-28-09-679Z-airtable-replica-visual`（第二次） |    0 | 两次均 2 passed / 0 failed；36 tag 全 passed，最大 diffRatio `0.00009336`（scheduling-gantt，阈值 0.0001）。**无重基线**：`git status --short tests/e2e/__snapshots__/visual` 为空，两次运行后 PNG 树 manifest sha256 `d3076eac93c661d050d9170487a0f5071a2ec06ac9193c5fa8a2f549051fe5c0`，阈值/节拍未改 |

补充证据：fresh dev server `http://127.0.0.1:4391`（启动前端口空闲；Vite ready 287ms；HTTP 200），验收后已停止。格式化后定向复检：scripts 29/29、UI 契约 35/35、style ratchet、`check:baseline-line-keys`、plan-status 均 exit 0。

## 9. Successor 清单

1. 页面/host skin 的进一步迁移（若 owner 决定）：`@layer skin` 化 + 逐文件收紧 ratchet；page-skin waiver 不阻塞。
2. viewer/console 主题（`flux-test-server/src/theme/tokens.css`）迁层。
3. 包级残余例外：`theme-tokens` 5、`flux-code-editor` 9、`flux-bundle` 2、`xlang-debug` 1、`designer-theme`/`canvas-styles` 的 vendor `!important`。
4. legacy 词汇：`theme-card`、`nop-glass-card-glow`（零 consumer，删除会改 `literalColorTokens`）；`nop-gradient-*`/`nop-glass-card` 待 schema 迁移。
5. `!important` 历史债务清理（replication 7、designer-theme 4、theme utilities 2、canvas 2、diff-view 1）。
6. WI16 移交：7 条 zero-subject 壳层规则、ungated `prefers-color-scheme`、no-snapshot baseline program（dark/overlay/mobile/viewer-console）、16 条既有红的 owner 修复。
7. Badge 几何、字段排版、legend padding 等 WI8/WI10/WI11 设计级 handoff。

## 10. 偏差、残余风险与未触碰

- **偏差**：无指标变化；无重基线。共享工作树中其它 session 的改动不计入本 WI。
- **残余风险**：5 个 count metric 仍是总量 ratchet，同 metric 内跨文件搬移只能靠本 WI17 sidecar 的文件归属对账发现；`!important` 位置变化仍由 allowlist + 总数约束；`page-skin` waiver 意味着 apps 的 unlayered 皮肤长期优先于 utilities。
- **未触碰**：`flux-guide/**`、`knip.json`、`docs/skills/ui-ux-audit-prompt.md`、`.zcode/`、`packages/flux-test-server/.vitest/`、`zz-flux-guide-probe.test.tsx`、`packages/flux-renderers-basic/src/definitions/logic.ts`、其它 session 源文件；`_tmp/` 与 `tests/e2e/artifacts/` 不进入交付；未 stage/commit；未 tick roadmap；未编辑 Draft Review Record/Closure。
