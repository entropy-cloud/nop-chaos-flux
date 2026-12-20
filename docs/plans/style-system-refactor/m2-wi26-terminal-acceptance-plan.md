---
status: active
mission: style-system-refactor
work-item: M2-WI26
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI26 终局验收与护栏终态改写（全页面视觉走查 + 登记制终态硬门禁 + waiver 类别退役）

> Source: roadmap `docs/roadmaps/style-system-refactor-roadmap.md` M2 WI26 行（Deliverable: 全页面视觉对比走查（含录制关键帧抽查交互态）；ratchet 阈值改写为终态硬门禁；`page-skin-approved-waiver` 类别从契约与基线 schema 退役；styling-system.md § Cascade Layer Contract 与 renderer-markers-and-selectors.md waiver 文本同步）。
> Related: m2-wi18/19/20/21/22/23/24/25 plans + audits（残余台账与永久类登记的全部先例与证据）。

## Current Baseline

- HEAD `eed49638b`；M1 WI1–WI17 与 M2-WI18–WI25 全部关闭。WI2 ratchet 实测/冻结 **`136/18/31/1841/2496/0/0`**（unlayeredCssRules 136 / unlayeredCssFiles 18 / importantDeclarations 31 / arbitraryUtilityTokens 1841 / literalColorTokens 2496 / duplicates 0/0），任何增长即硬失败（`evaluateStyleRatchet` grow=hard-fail 已存在）。
- 残余台账 `scripts/baselines/style-system-residual-baseline.json`（schemaVersion 1）：**20 行 = 12 行 `page-skin-approved-waiver`（全部已被 WI19–WI23 迁移进 `@layer skin`，行内仅保留裁决后 keep-unlayered 的竞争/inline-winner 规则）+ 8 行 `normative-approved`（branch (a) print 12+14imp / reduced-motion 1+4imp；branch (b) vendor/inline wins code-editor 8、designer-theme 2+4imp、styles-theme-utilities 2imp、spreadsheet 2+2imp、xlang-debug 1、diff-view 1imp）**。`scripts/__tests__/check-style-system-ratchet.test.ts` 对 live `collectStyleMetrics().byFile` 做逐行完整集合对账（增/删/改任一行即失败），并硬断言 `toHaveLength(20)`。
- WI24 交接物：literalColorTokens 永久类 **(a)–(h)** 已登记（`docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md` §2 认可清单 + §4 family×count 终表；`styling-system.md` Guardrail Settlement "字面色规范认可清单（M2-WI24）" 节）。≤2361 起草锚点被 Phase-1 ground truth 证伪（§3：零视觉变更前提下算术不可达，最优 ≈2486），志向按 **二选一条款移交 WI26**（本计划 §Goals 作出裁决）。
- WI25 交接物：arbitraryUtilityTokens 永久类 **A–E** 已登记（wi25 audit §2 + §4 终表，1841 = 330+547+303+304+357；`styling-system.md` "Arbitrary-Utility Sanctioned-Classes Register (M2-WI25)" 节）。dynamic-scale 判据线（`w-[240px]`→`w-60` Tailwind v4 技术等值）按计划明示名单 keep、移交 WI26 裁决。
- 视觉面：`--visual compare` 版本化基线（`tests/e2e/__snapshots__/visual/`，36 tags over 33 routes）绿；录制关键帧通道 `--video`（CDP screencast JPEG 关键帧 JSON，诊断用，不作 pass/fail）。roadmap M2 裁剪签字 4：WI20 关闭前已产出的真实渲染走查材料分散在 wi20/wi21/wi22/wi23 各审计快照 §6（过程性人类验收输入，截图非判据）。
- 已登记红（走查必须同签名纪律）：2026-12-19 16-red（`docs/logs/2026/12-19.md`：a11y-axe-baseline、calendar-interaction-state、complex-pages-interaction-state、control-adjacency-baseline、flow-designer-ux-visual、notion-replica-interactions、renderer-lab-interaction-state、scada-ux-visual、stripe-replica-interactions/-visual、sundial-replica-visual、table-density、visual-helpers-smoke、antdpro/cal/linear-replica-interactions）；2026-12-20 增补（`docs/logs/2026/12-20.md`）：replication-5 家族（`replication-mall-sku-picker/-wms-pda-receiving/-mes-andon-material/-ai-ticket-console/-doc-ocr-workbench`）、`linear-issues-fetch-failure`（环境红，漂移候选）、deepseek `harness-console-css` stale-regex 4 例。

## 终局裁决（本计划的已决定立场，非开放问题）

### D1 终态硬门禁定义：登记制零容忍（register-relative zero）

roadmap 字面 `unlayered=0 / 非规范认可 important=0` 与其自身 M2 裁剪签字 1（"彻底判定为'非规范认可 = 0'而非字面全部为零"；print/reduced-motion "不迁移、不退出台账"）已经不一致，且与 WI19–WI23 的真实 Chrome 逐条反事实证据（130+ 条 keep-unlayered 竞争/inline/vendor-winner 规则，迁移即视觉回归）直接冲突。**本计划裁决：终态门禁 = 登记制零容忍**：

- 台账（terminal register）即终态：20 行冻结为终局登记，每行 category/owner/reason/successor 齐备、命名 owner。
- **登记之外的 unlayered 规则 = 0、非登记认可的 important = 0**。机械表达 = 现有三重门禁叠加并保持精确相等：(i) WI2 ratchet 六 metric 任一超冻结值 `136/18/31/1841/2496/0/0` 即硬失败（grow=hard-fail）；(ii) residual 对账测试 live `byFile` ↔ 台账逐行完整集合相等（台账外新文件/新规则 = `unregistered live residual row` 硬失败）；(iii) tightening 提示要求任何下降必须走一次 `--update-baselines --note` 有意识收紧，禁止静默漂移。
- 语义后果：`unlayered=0` 读作"登记外 unlayered = 0"，`非规范认可 important=0` 读作"登记外 important = 0"——与 roadmap 头部既有措辞的偏差由 Phase 4 的 roadmap M2 头部终态文字对齐收口（WI24/WI25 closure note 的 coordinator 措辞对齐先例），保留 trail 不改边界。

### D2 waiver 类别退役机制：改名重登记，不迁移

- `page-skin-approved-waiver` 类别**退役**（从 residual baseline schemaVersion 2 的 `categoryLegend` 与契约文本中删除；契约测试禁止该类别值再现）。
- 12 行页面 skin 规则以 **`terminal-adjudicated-keep`**（终局裁决保留，新类别）重登记——**不迁移**。证据：WI19–WI23 全部 computed probe（真实 Chrome 全量枚举 computed 矩阵 + 反事实）证明这 136 条 unlayered 规则的每一类都是分层的反事实败者。逐行分解（136 = 110 + 26）：12 行 waiver = 110 条（pih 21、linear 43、replication 19、deepseek 8、sundial 2、notion 4、landing 3、bisheng 5、cal 2、airtable 1、stripe 1、antdpro 1）= ~104 utilities-competition 竞争胜者 + 4 条 replication inline-winner（!important）+ 2 条 deepseek sonner vendor-winner；8 行 normative = 26 条 = 13 条 branch (a)（calendar-print 12 + reduced-motion 1）+ 13 条 branch (b)（code-editor 8、designer-theme 2、spreadsheet 2、xlang-debug 1）；104+4+2+13+13 = 136。强行迁移 = 已被 probe 证伪的视觉回归，违反视觉不变原则。这与 M2 裁剪签字 1 对 print/reduced-motion 的先例同构：类别改名入台账，规则本体按裁决保留。
- schemaVersion 1 → **2**：`categoryLegend` 只含 `terminal-adjudicated-keep` 与 `normative-approved` 两类；`_header.description/scope/owner` 改写为终局登记语义（"register is the terminal state; any out-of-register value is a hard failure"）；`audit` 指针指向 wi26 审计快照；`reRegistrationNotes` 追加 WI26 终局注记（脚本追加语义保持既有指针不丢）。

### D3 ≤2361 志向裁决：选项 (1)，接受永久类为终态豁免

literalColorTokens 终态值 = live 实测冻结 **2496**，永久类 (a)–(h) 即终态豁免，**不另立 successor token work item**。证据：wi24 audit §3 算术证伪（目标家族消费位 ground truth 292 非 ~333；其中 (g) ~75 条为 plan-475 契约要求的 live public-override fallback，删除即 standalone-host 视觉/host-API 破坏；(h) ~110 条单点规范认可 chrome；即使违约删除也仅 ≈2431 > 2361）；更低的数字只能靠视觉变更或契约破坏达成，二者均被视觉不变原则与 theme-compatibility 契约禁止。同构裁决 arbitraryUtilityTokens：终态值 = **1841**（WI25 冻结于授权下界），永久类 A–E 即终态豁免；B1 全量 named 化（metric 中性、无收敛收益）与 dynamic-scale 判据线（`w-[240px]`→`w-60` 技术等值）**裁决为不放宽、不扩档、不立 successor**——记录在案即可，reopen 事件 = 未来 Tailwind 档位/主题 token 扩档的显式 owner 线裁决，非本 roadmap 债务。

## Goals

- 全页面视觉对比走查 + 交互态抽查落地为审计快照 §走查 材料（过程性人类验收输入；自动判据仍是 `--visual compare` exit 0 + registered red 同签名对账 + computed 断言）。
- ratchet 门禁改写为 D1 的登记制终态硬门禁（schemaVersion 2 台账 + 对账/契约测试 + 冻结值精确相等），`page-skin-approved-waiver` 类别退役。
- owner docs 终态收口：`styling-system.md` § Cascade Layer Contract + Guardrail Settlement 终态文字、`renderer-markers-and-selectors.md` waiver 文本、`theme-compatibility.md`、`docs/testing/e2e-baseline-ledger.md`、roadmap M2 头部终态。
- 审计快照 `docs/audits/style-system-refactor/wi26-terminal-acceptance.md` + dev log；closure note 声明终态与 "M2 无剩余 work item"。

## Non-Goals

- 不迁移任何已登记 keep-unlayered 规则（D2 裁决禁止；任何迁移 = 新视觉变更，需独立批准，不在本 roadmap）。
- 不做 token 迁移/扩档/named 化（D3：无 metric 收益面；WI24/WI25 已冻结诚实全集）。
- 不改 `collect.mjs` 的 metric 语义/口径（终态改写只动基线 schema、测试与文档；口径变更属新契约工作）。
- 不为 pih 新增 e2e spec（WI23 §5 先例：adjudicated substitution，scope discipline）。
- 不提交视觉/关键帧产物（`tests/e2e/artifacts/` 与关键帧 JSON 永不入库；走查图走审计 §6 式说明，可重录）。

## Task Route

- Type: `verification or audit work`（+ 门禁 schema/契约测试的实现性收尾）
- Owner Docs: `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`, `docs/architecture/theme-compatibility.md`, `docs/references/e2e-test-diagnostic-guide.md`, `docs/testing/e2e-baseline-ledger.md`, `docs/roadmaps/style-system-refactor-roadmap.md`
- Skill Selection Basis: 无匹配 skill（`Skill: none`）；走查纪律沿用 e2e-test-diagnostic-guide 与 WI20–WI23 审计 §6 先例。

## Infrastructure And Config Prereqs

- 本 worktree 自有 dev server 端口（WI25 教训：probe 必须锚定本 worktree server，禁止打并发会话端口）。
- `pnpm install` 已完成；`flux-test` runner + `--visual compare` / `--video` 可用（Playwright 已移除）。
- No data-migration plans（纯基线/schema/文档/测试变更；基线改写有 ratchet 测试负例保护，可回退 git checkout）。

## Phase 1 — 终态门禁定义定稿与台账 schema 改写设计

Targets: `scripts/baselines/style-system-residual-baseline.json`（设计稿，落地在 Phase 3）、`scripts/__tests__/check-style-system-ratchet.test.ts`（改动面清单）
Skill: none

- [x] (Decision) D1/D2/D3 三项裁决按上文"终局裁决"节定稿并逐项核对证据指针（wi19–wi23 audit keep 表、wi24 §2/§3/§4、wi25 §2/§4、12-19/12-20 红登记）；若 Phase 2 走查推翻任一证据前提，halt 并提交 coordinator 重裁（WI24 falsification 条款同款，禁止静默放宽）。
- [x] (Add) 台账 schemaVersion 2 改写规格（本 Phase 只写规格入本计划 Execution 记录，Phase 3 落地）：两类别 legend 终稿、20 行 category 改映射清单（12 行 waiver→terminal-adjudicated-keep，8 行 normative-approved 不变）、`_header` 四字段终稿文案、`audit` 指针、`reRegistrationNotes` 追加文本。
- [x] (Add) 测试改动面清单：`toHaveLength(20)` 保留；新增类别值白名单断言（`page-skin-approved-waiver` 出现即 fail）；新增登记内 important 全量分解断言 **31 = 14（print，branch a）+ 4（reduced-motion，branch a）+ 9（branch b：designer-theme 4 + styles-theme-utilities 2 + spreadsheet 2 + diff-view 1）+ 4（replication inline-winner，waiver 行）**，登记内 sanctioned；`非规范认可 important = 0` 的机械表达 = 该分解之外的任何 important 即 fail。
- [x] (Proof) 规格评审：三项裁决 + schema 规格与 roadmap WI26 Deliverable、M2 裁剪签字 1/3、styling-system.md 既有 Guardrail Settlement 节逐条对得上；偏差（字面 `unlayered=0` vs 登记制零容忍）已显式记录待 Phase 4 roadmap 文字对齐。

Exit Criteria:

- [x] 三项裁决 + schema 规格成文于本计划（Decision 落地，无 chat-only 决策）。
- [x] No owner-doc update required（本 Phase 无代码落地）。
- [x] `docs/logs/` updated — satisfied by D1–D3 裁决条目（终局裁决属 major AI decision）。

## Phase 2 — 全页面视觉对比走查与交互态抽查

Targets: `tests/e2e/flux/*-visual.flux-spec.ts`（只运行）、`_tmp/wi26/`（过程产物）、审计快照 §走查（Phase 5 落稿）
Skill: none

- [x] (Proof) 全覆盖面 `--visual compare`：运行全部现有 `*-visual.flux-spec.ts`（style-system-baseline 全套——36 tags over 33 routes（spec header 33 routes；12-19 log 36 tags 计数口径）——+ notion/landing/airtable/sundial/replication/linear/deepseek/pih-替代面 + interactions specs），固定本 worktree dev server；判据 = exit 0、零 tag 变化、零重基线；pih 无 spec 按 WI23 §5 adjudicated substitution（computed probe 九态 × wide/narrow 0 差异）执行或直接复用 WI23 probe 记录并复核 HEAD 未变。
- [x] (Proof) 交互态抽查（录制关键帧）：对代表性页面（sundial hover/settings、replication 弹层与 PDA、linear kanban 拖拽面、notion table/kanban、complex-pages interaction-state、pih bubble-actions hover 联动）按 roadmap 录制决定 3 开启 `--video` 采集关键帧 + 既有 interaction specs 同脚本命名截图断言；关键帧仅作人工/多模态走查材料，不作 pass/fail。
- [x] (Proof) registered red 同签名纪律：本 Phase 所有 e2e 运行的红项逐条与 12-19 16-red + replication-5 家族 + linear-issues-fetch-failure + deepseek stale-regex 4 对账——同签名 = 登记 red 复现（非新增），任何新签名红必须先隔离归因（pre-HEAD 反事实）再判 blocker；漂移候选（如 linear-issues-fetch-failure）按台账先例报 coordinator，不在本计划内修。
- [x] (Add) 走查材料整理（审计快照 §6 式）：wide/narrow × light/dark 全页截图对比 + 交互态关键帧清单 + 建议人类走查 checklist（WI20–WI23 §6 先例格式），落 `_tmp/wi26/` 并在审计快照写重录说明；截图/关键帧永不入库。
- [x] (Proof) 走查结论表：逐页 无变化 / 已批准提升（预期 0）/ 回退修复（预期 0）/ 既有红同签名复现（逐名）——任何"已批准提升/回退修复"非零即 halt 报 coordinator（本计划无迁移面，预期全部无变化）。

Exit Criteria:

- [x] 全部 visual specs exit 0（或 pih adjudicated substitution 记录完整）、关键帧材料落盘 `_tmp/wi26/`、走查结论表零意外项。
- [x] `docs/references/e2e-test-diagnostic-guide.md` 无需更新（行为无变化；若 `--video` 用法有新先例价值，记录推迟到 Phase 4 一并裁决）。
- [x] `docs/logs/` updated — satisfied by 走查执行条目（含 registered red 对账结果）。

## Phase 3 — 终态硬门禁落地（基线 → terminal register）

Targets: `scripts/baselines/style-system-residual-baseline.json`, `scripts/baselines/style-system-ratchet-baseline.json`, `scripts/__tests__/check-style-system-ratchet.test.ts`
Skill: none

- [x] (Fix) residual baseline 落 schemaVersion 2（按 Phase 1 规格）：12 行 category → `terminal-adjudicated-keep`（reason 内 WI19–WI23 指针保留；successor 字段改写为终态语义 "terminal register row; out-of-register growth is a hard failure; migration requires a new approved plan"）、8 行 normative-approved 行不动、`categoryLegend` 两类终稿、`_header` 终局文案（`audit` → wi26-terminal-acceptance.md）。
- [x] (Fix) `check-style-system-ratchet.test.ts` 对账测试等义更新：20 行硬断言保留、新增类别白名单与 branch (a)/(b) important=31 断言、负例 fixtures 覆盖"新增未登记行/改动类别回 waiver/行数变化"均失败；注释同步 WI26 终态。
- [x] (Fix) ratchet 主基线一次 `node scripts/check-style-system-ratchet.mjs --update-baselines --note`：冻结值 = live 实测（预期精确 `136/18/31/1841/2496/0/0`），note 写 M2-WI26 终局登记语义 + D3 两项 token 终态值；只收紧一次，`reRegistrationNotes` 追加不改写（脚本语义保证 WI17 以来指针不丢）。
- [x] (Proof) `node scripts/check-style-system-ratchet.mjs` exit 0 且 `formatSummary` 与冻结值精确相等；`pnpm test:scripts` 全绿（对账测试 + 既有 29+ 用例无回归）；负例手验（临时构造超登记行 → gate FAIL，验证后撤销零残留）。
- [x] (Proof) WI24/WI25 register 交叉链接落地：residual baseline `_header` 与 wi26 审计快照互引 wi24 §2/§4、wi25 §2/§4（(a)–(h)、A–E 永久类 = terminal register 的 token 侧组成），确保终态登记一份齐全、三处可查（residual JSON / styling-system.md / wi26 审计快照）。

Exit Criteria:

- [x] schemaVersion 2 台账 + 等义测试 + 一次收紧冻结落地，gate exit 0 精确相等，负例均失败。
- [x] Owner-doc update 归 Phase 4 统一收口（本 Phase 不改 architecture docs，避免两处漂移）。
- [x] `docs/logs/` updated — satisfied by 门禁改写条目。

## Phase 4 — owner docs 终态收口

Targets: `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`, `docs/architecture/theme-compatibility.md`, `docs/testing/e2e-baseline-ledger.md`, `docs/roadmaps/style-system-refactor-roadmap.md`（仅 M2 头部文字）
Skill: none

- [x] (Fix) `styling-system.md` § Cascade Layer Contract：waiver 段改写为终态——`page-skin-approved-waiver` 类别退役；`@layer skin` 是唯一标准路径；已登记 keep-unlayered 规则属 `terminal-adjudicated-keep`（终局裁决保留，登记外零容忍），迁移需独立批准的新计划；**写入默认拒绝条款（verbatim）："no new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan"**；Guardrail Settlement 节补 D3 终态（literalColorTokens 2496 / arbitraryUtilityTokens 1841 = 永久类终态豁免值，successor 不立，reopen 事件记录）。
- [x] (Fix) `renderer-markers-and-selectors.md` waiver 文本同步：同一终态语义 + 同款默认拒绝条款 verbatim "no new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan"（两文档同句改写，防止漂移；`:368` 历史锚点区域核对）。
- [x] (Fix) `theme-compatibility.md`：token 契约节补 WI26 终态句（(a)–(h)/(g) fallback 契约与 A–E 终态值冻结指针，M1-WI4 契约不变）。
- [x] (Add) `docs/testing/e2e-baseline-ledger.md` 增补：2026-12-20 增补条目（M2-WI26 走查运行结论 + registered red 同签名对账 + 零重基线声明，沿用台账既有格式）。
- [x] (Fix) roadmap M2 头部终态文字对齐（coordinator 措辞对齐先例，不改 work-item 边界）："目标终态" 改写为 D1 登记制零容忍表述（字面 `unlayered=0` 的偏差 trail 保留：登记 20 行 + 冻结六 metric），"最后更新" 行标注 WI26 终局；**roadmap WI26 checkbox 不 tick**（唯一 roadmap 写入属 coordinator closure）。

Exit Criteria:

- [x] 五份 owner docs 终态收口完成，两份 waiver 文本语义一致，roadmap 头部与 D1 一致。
- [x] `check:active-doc-code-anchors` / `check:docs-garbled` 零新增命中（owner docs 改写不引入未注册 drift）。
- [x] `docs/logs/` updated — satisfied by docs 收口条目（与 Phase 5 合并亦可，跨日则分日记）。

## Phase 5 — 终局验证、审计快照与 closure 材料

Targets: `docs/audits/style-system-refactor/wi26-terminal-acceptance.md`, `docs/logs/2026/12-20.md`（或执行当日）
Skill: none

- [x] (Proof) 全量验证：`pnpm typecheck` / `pnpm build` / `pnpm lint` exit 0；`pnpm test:scripts` 全绿；受影响包（playground 契约测试：replica-remaining-contract、replica-pilot-contract、ratchet 对账）全绿；`pnpm check` 零新增红；`node tools/plan-status.mjs --check <plan>` receipt 干净。verification scope 如有受限面（如某 visual spec 环境红）按"scoped verification"纪律显式记录残差。
- [x] (Proof) `style-ratchet` verify 项 = gate exit 0 精确相等 `136/18/31/1841/2496/0/0`；`visual-compare` verify 项 = Phase 2 全套 exit 0 零 tag 变化（pih substitution 记录在案）。
- [x] (Add) 审计快照 `docs/audits/style-system-refactor/wi26-terminal-acceptance.md`：§1 D1–D3 裁决与证据表；§2 终态登记总表（residual 20 行分类 + token 永久类 (a)–(h)/A–E 交叉引用）；§3 门禁改写机械记录（schemaVersion 2、测试等义、一次收紧 receipt）；§4 走查结论表 + registered red 对账；§5 deviation/方法论记录；§6 人类走查材料清单与重录说明。
- [x] (Add) dev log 条目：终局裁决（D1–D3）、走查结论、门禁终态、closure 定位——**closure note 必须显式声明：终态 = 登记制硬门禁 + 冻结 `136/18/31/1841/2496/0/0` + 20 行 terminal register，M2 无剩余 work item，本 roadmap 完结（此后任何样式债登记属新 roadmap/新计划）**。record-note 评估照做（预期无新增 bugs/lessons；如有方法论修正按 WI25 先例记录在审计 §5 并在 log 说明"无条目"结论）。
- [x] (Fix) 清理：`_tmp/wi26/` 删除（走查材料以审计 §6 重录说明替代）；`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 并发会话内容零波及；不 stage、不 commit；roadmap WI26 不 tick；`## Closure` 不写入（独立 closure auditor 职责）。

Exit Criteria:

- [x] 全量验证绿（含 scoped-verification 显式记录），审计快照 + dev log 落稿，closure note 含终态与 roadmap 完结声明。
- [x] Owner-doc 更新已在 Phase 4 完成，无遗漏面。
- [x] `docs/logs/` updated — satisfied by Phase 5 closure 条目。

## Verification

- pass plan-status wi26-planstatus-20261220T0903Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass typecheck wi26-verifychain-20261220T0848Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass build wi26-verifychain-20261220T0848Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass lint wi26-lintretry-20261220T0855Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass test-scripts wi26-testscripts-20261220T0856Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass affected-tests wi26-playground-20261220T0858Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass style-ratchet wi26-ratchet-20261220T0846Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- pass visual-compare wi26-visualwalk-20261220T0830Z exit=0 payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436
- payload 3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436 base=eed49638bd657d217ef0c1681a4d4f2dc31acc96 paths=["docs/architecture/renderer-markers-and-selectors.md","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi26-terminal-acceptance.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi26-terminal-acceptance-plan.md","docs/testing/e2e-baseline-ledger.md","docs/roadmaps/style-system-refactor-roadmap.md","scripts/__tests__/check-style-system-ratchet.test.ts","scripts/baselines/style-system-ratchet-baseline.json","scripts/baselines/style-system-residual-baseline.json"]

## Execution

- Executor: wi26-executor

### Phase 1 — 终态门禁定义定稿与台账 schema 改写设计（2026-12-20）

- D1/D2/D3 三项裁决按计划"终局裁决"节定稿（implement，不 re-litigate）；证据指针逐项核对：wi19–wi23 audit keep 表（110 waiver 条 = 104 utilities-competition + 4 replication inline-winner + 2 sonner vendor-winner）、wi24 §2/§3/§4（292 消费位 ground truth、(g) plan-475 fallback 契约）、wi25 §2/§4（1841 授权下界）、12-19 16-red + 12-20 增补红登记。Phase 2 走查未推翻任何证据前提（零新增签名、零重基线），falsification halt 条款未触发。
- schemaVersion 2 改写规格（Phase 3 落地）：`categoryLegend` 两类 = `terminal-adjudicated-keep`（含默认拒绝句）+ `normative-approved`（原文保留，Retired 列表追加 `page-skin-approved-waiver` 语义由 legend 结构表达）；20 行映射 = 12 waiver 行 → `terminal-adjudicated-keep`（successor 统一改写 "terminal register row; out-of-register growth is a hard failure; migration requires a new approved plan"，reason 的 WI19–WI23 指针保留）+ 8 normative 行不动；`_header.description` 改写为 "register is the terminal state; any out-of-register value is a hard failure" 终局语义并补 31 条 important 终态分解与 token 终值交叉引用；`scope`/`owner` 同步终态；`audit` → wi26 快照。
- 测试改动面清单：`toHaveLength(20)`/`files: 20` 保留；schemaVersion 断言 2；类别白名单断言（waiver 值出现即 fail）+ 回 waiver 负例；important 分解断言（registered important map 精确相等 7 文件 31 条 = 14+4+9+4，live↔register 同序投影全等 = 分解之外任何 important 即 fail）。
- 规格评审（Proof）：裁决/schema 与 roadmap WI26 Deliverable、M2 裁剪签字 1/3、Guardrail Settlement 既有节逐条对上；偏差（字面 `unlayered=0` vs 登记制零容忍）显式记录，Phase 4 roadmap M2 头部文字已对齐收口、trail 保留。

### Phase 2 — 全页面视觉走查与交互态抽查（2026-12-20）

- Dev server：本 worktree `127.0.0.1:4362`（strictPort，Vite ready + HTTP 200）；runner `node packages/flux-test-server/dist/cli.js` + `--timeout 180000`。
- Visual compare：`style-system-baseline` 33 routes exit 0；notion/landing-bisheng/airtable/linear/deepseek/cal/antdpro visual exit 0；sundial/stripe visual = 既有红同签名；landing 首轮 "six edges should render, got 0"（1.5s 快败）隔离复跑 exit 0 → vite 冷启动瞬态（WI25 scada 先例），未登记新红。**零 tag 变化、零 `--visual write`。**
- Interactions：airtable-interactions / linear-keyboard / complex-pages-replica / replication-mall-distribution / replication-ai-knowledge-chat exit 0；16-red 中 interaction 面 9 spec + replication-5 家族 4 红 + linear-issues-fetch-failure 全部同签名复现（逐签名见审计快照 §4 表）；replication-ai-ticket-console pass（登记 flake pass 先例一致）。deepseek stale-regex 4 例在 playground 单测面同签名复现（`deepseek-harness-console-css.test.ts` 4 failed / 29）。
- pih：无 spec，WI23 §4 adjudicated substitution——HEAD `eed49638b` 未变、pih-replica.css 最后交付 commit `769c12b8a`（M2-WI23），复用 `wi23-after-fin` probe（九态 × wide/narrow 0 差异）。
- 关键帧抽查：sundial-replica-visual / replication-wms-pda-receiving / linear-replica-interactions / notion-replica-interactions / complex-pages-interaction-state 五 spec `--video` 各录 3 帧 CDP JPEG + video.json（gitignored `_tmp/flux-runs/`）；诊断材料非判据；pih bubble-actions hover 以 WI23 probe 记录覆盖。
- 走查结论表：无变化为主、已批准提升 0、回退修复 0、新增签名 0——全部预期满足，无 halt。

### Phase 3 — 终态硬门禁落地（2026-12-20）

- `scripts/baselines/style-system-residual-baseline.json` → schemaVersion 2（按 Phase 1 规格落地）；`categoryLegend` 两类终稿；12 行 category/successor 改写；8 normative 行不动；`audit` → wi26 快照。
- `scripts/__tests__/check-style-system-ratchet.test.ts` 等义更新落地（schemaVersion 2、白名单 + 分解断言 + category-reverted 负例、注释同步 WI26）；套内 31/31 绿。首轮实现两处测试自身缺陷（负例循环误覆盖全部行；live↔register 投影未同序）即时修正，零业务面影响。
- 一次 `--update-baselines --note`（M2-WI26 终局登记语义 + D3 两项 token 终态值入 note）：diff 仅 reRegistrationNotes 追加 + measuredAt/sourceCommit 元数据，七 metric 零变化；gate 前后各 exit 0，`136/18/31/1841/2496/0/0` 精确相等；WI17 指针保留断言在案。
- 负例手验：changed/added/removed/category-reverted 四负例全部失败路径验证（对账测试负例 fixtures），零残留。WI24/WI25 交叉链接落地于 residual `_header.description` + 审计快照 §2 + styling-system.md M2-WI26 bullet（三处可查）。

### Phase 4 — owner docs 终态收口（2026-12-20）

- `styling-system.md`：§ Cascade Layer Contract 两 bullet 改写终态（类别退役、terminal register 语义、31 分解、默认拒绝句 verbatim "no new page-skin waiver will ever be accepted; out-of-register = hard fail; any keep requires a new approved plan"）；Guardrail Settlement 增 M2-WI26 bullet（D1 机械表达 + D2 退役 + D3 token 终值/reopen 记录）；WI24/WI25 register 节导语补 D3 裁决结论。
- `renderer-markers-and-selectors.md`：waiver 句同步同一终态语义 + 同款默认拒绝句 verbatim（原 `:368` 锚点区域）。
- `theme-compatibility.md`：token 契约节增 M2-WI26 terminal freeze 句（M1-WI4 契约不变、(g) fallback 契约指针保留）。
- `docs/testing/e2e-baseline-ledger.md`：2026-12-20 增补节（走查结论 + registered red 同签名逐名对账 + 零重基线声明 + pih substitution + 关键帧清单）。
- roadmap M2 头部："最后更新" 行与"目标终态"块改写为 D1 登记制零容忍表述（偏差 trail 保留）；**WI26 checkbox 未 tick**（coordinator closure 专属）。

### Phase 5 — 终局验证、审计快照与 closure 材料（2026-12-20）

- 全量验证：typecheck / build / lint exit 0（lint 首轮因审计快照尚未落盘 `check:active-doc-code-anchors` 失败，快照落盘后复跑 exit 0——非代码面问题）；`pnpm test:scripts` 380 passed / 2 skipped；playground 795 passed + 4 既有红（deepseek stale-regex 同签名）；`pnpm check` exit 0 零新增红；`plan-status --check` receipt 干净；ratchet gate 精确相等 exit 0。
- 审计快照 `docs/audits/style-system-refactor/wi26-terminal-acceptance.md`（§1–§6）落稿；dev log `docs/logs/2026/12-20.md` 增 WI26 终局条目（closure note 声明终态与 M2 无剩余 work item、roadmap 完结）。
- record-note 评估：无新增 docs/bugs 或 docs/lessons 条目——landing 瞬态与测试投影排序修正均已在审计 §5 记录（WI25 scada 先例同型，不构成新实践规则）。
- 清理：`_tmp/wi26/` 已删除（走查材料以审计 §6 重录说明替代）；dev server 已停；`flux-guide/**`、`logic.ts`、`.zcode/`、`.vitest/` 并发会话内容零波及；未 stage、未 commit；roadmap WI26 未 tick；`## Closure` 未写入。

## Closure

- dispatch audit #audit-wi26-closure-20261220-1c2f88bc to wi26-auditor
- accepted #audit-wi26-closure-20261220-1c2f88bc ownership=whole-files payload=3a8b9c60c3acca8b5182828f781a476644a2cba336770b09f1cfbf1b1c002436: Terminal gate = register-relative zero verified mechanically by the independent auditor: residual baseline at schemaVersion 2 with 20 rows (12 terminal-adjudicated-keep + 8 normative-approved, all 136 rules accounted, important map exact 31=14+4+9+4), ratchet gate exit 0 exact-equal `136/18/31/1841/2496/0/0`, `pnpm test:scripts` 380 passed / 2 skipped with reconciliation/whitelist/breakdown/projection assertions confirmed real and negative fixtures genuinely fail-able; walkthrough spot re-runs at HEAD exit 0 zero tag changes (style-system-baseline warm rerun, airtable-replica-visual, replication-mall-distribution; one cold-start transient same as registered landing precedent), all registered reds same-signature (16-red + replication-5 family + linear-issues-fetch-failure + deepseek stale-regex 4 re-verified 4 failed/29); schemaVersion 2 terminal register with verbatim default-deny sentence in both owner docs, roadmap M2 header register-relative-zero wording with WI26 checkbox unticked, e2e-baseline-ledger entry and dev log closure note declaring terminal state; M2 terminal state reached.

## Deferred But Adjudicated

### dynamic-scale 判据线与 B1 全量 named 化（WI25 移交）

- Classification: `watch-only residual`
- Why Not Blocking Closure: D3 裁决不放宽、不扩档——Tailwind v4 动态 scale 技术等值（`w-[240px]`→`w-60`）按 WI25 计划明示名单 keep；named 化无 metric 收益，非债务。
- Successor Required: `no`（reopen 事件 = 未来档位/主题 token 扩档的显式 owner 线裁决，属新 roadmap）

### ≤2361 起草锚点的剩余差值 trail

- Classification: `watch-only residual`
- Why Not Blocking Closure: D3 选项 (1) 落地——(a)–(h) 永久类即终态豁免；差值 ≈95（292 消费位中 (g)+(h) 部分）为契约要求/规范认可，零视觉变更前提下不可达（wi24 audit §3 receipt）。
- Successor Required: `no`

## Draft Review Record

- dispatch review #review-20261220-m2-wi26-terminal-acceptance-plan-1-6b8d3e21 to wi26-reviewer
- 2026-12-20：iteration 1，共识 changes-required #review-20261220-m2-wi26-terminal-acceptance-plan-1-6b8d3e21
  采纳：D2 provenance 算术修正（110 waiver=104 utilities+4 replication inline+2 sonner vendor；26 normative=13 a+13 b）；important 分解修正 14+4+9+4=31；default-deny 逐字句写入两文档改写要点；tag 计数口径统一 36 tags/33 routes。
- dispatch review #review-20261220-m2-wi26-terminal-acceptance-plan-2-9d5e1f4a to wi26-reviewer
- 2026-12-20：iteration 2，共识 pass #review-20261220-m2-wi26-terminal-acceptance-plan-2-9d5e1f4a
