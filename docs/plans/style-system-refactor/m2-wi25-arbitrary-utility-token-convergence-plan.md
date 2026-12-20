---
status: active
mission: style-system-refactor
work-item: M2-WI25
verify:
  [plan-status, typecheck, build, lint, test-scripts, affected-tests, style-ratchet, visual-compare]
---

# M2-WI25 任意值 utility 收敛（ground-truth 子分类；值等价迁移；冻结实测阈值；WI26 永久类登记）

> Source: `docs/roadmaps/style-system-refactor-roadmap.md` M2-WI25（scope: `arbitraryUtilityTokens` 1862 → `stack-*`/`hstack-*` 别名、语义 token 或包内 `@layer base` 默认; Deliverable: 同 WI24——ratchet 阈值显著下降并在计划中冻结新阈值; deps WI20–WI23 全部已关闭）
> Related: WI24 先例与教训（`docs/plans/style-system-refactor/m2-wi24-literal-color-token-convergence-plan.md` + 审计快照 `docs/audits/style-system-refactor/wi24-literal-color-token-convergence.md` §3 falsification receipt——起草期算术锚点被 ground truth 证伪，本计划全文贯彻该教训）；M1-WI2 ratchet 契约（`docs/architecture/styling-system.md` § Guardrail Settlement :872-880）；Renderer Styling Contract 与 `stack-*`/`hstack-*` 别名契约（`styling-system.md` § Renderer Styling Contract / § Recommended classAlias Patterns）；M1-WI4 token 单一来源契约（`docs/architecture/theme-compatibility.md`）

## **MANDATORY LESSON (WI24, binding)**

WI24 的 falsification receipt（审计快照 §3）证明：**起草期算术锚点大概率是错的**（WI24 的 ≤2361 被 Phase 1 语句级 ground truth 推翻——消费位实测 292 非 ~333）。本计划因此：

- (a) **起草期计数一律是启发式**：本文件 Current Baseline 的子分类数字来自 drafter 的 live probe（与 `collectStyleMetrics()` 总数 1862 精确相等），但**只用于排序与起草，不作为任何 phase 的执行依据**。
- (b) **Phase 1 是强制性的语句级 ground-truth 重算 + 子分类**（对齐 WI24 的 F1/F2/D/S 分类方法），在任何编辑之前完成；Phase 2 起一律以 Phase 1 表为准，**禁止引用本文件起草期数字当实况**。
- (c) **冻结阈值目标 = live 实测值**，预期区间由 Phase 1 可验证上界推导（见 Goals §冻结条款），**不是硬算术门**——不在执行中途触发失败；live 实测 governs。
- (d) **falsification 条款（不可静默放宽）**：若 Phase 1 ground truth 与本计划预期的可迁移构成矛盾（例如诚实可迁移集远小于预期、或主要质量被证明属契约豁免类），executor **必须 halt 并将分类表提交 coordinator 重新裁决范围**（WI24 re-adjudication 先例：改判范围 + 志向移交 WI26），不得静默缩表关闭、不得静默放宽冻结条款。

## Current Baseline

- WI24 关闭于 commit `a3275ecf8`；WI2 ratchet 实测/登记 **`136/18/31/1862/2496/0/0`**（本计划针对第 4 位 `arbitraryUtilityTokens` 1862），residual 台账 20 行，WI24 永久类 (a)–(h) 已登记待 WI26。
- **metric 精确定义**（`scripts/style-system-ratchet/collect.mjs` + `source-scan.mjs`，styling-system.md :879-880）：扫 `packages/` + `apps/` 非测试文件（`.ts/.tsx/.js/.jsx/.mjs/.json`；CSS 文件不产 arbitrary 计数）；计数对象 = TS parser 字符串字面量与 JSON 字符串值中的 **Tailwind 任意值 utility token**——`<utility>-[...]` 形式（bracket/quote 感知的空白与冒号分段，含 variant 前缀如 `hover:`、`data-[...]`；裸 `[...]` 仅在 bracket 体含 `&`/`:` 结构标记时计入，即 attribute/selector 变体）。`collectStyleMetrics()` 实跑 = 1862，与登记基线精确相等（drafter probe `2026-12-20`，HEAD `a3275ecf8`）。
- **起草期 per-family breakdown**（live `collectStyleMetrics().byFile`，启发式，Phase 1 重算为准）：
  - **按扩展名**：.tsx 1437 / .json 384 / .ts 40 / .mjs 1。
  - **按顶层目录**：apps/playground 1106（page-schemas JSON ~370 + demo/page tsx ~740）、packages/ui 313、flux-test-server 78、word-editor-renderers 76、page-designer-renderers 54、flux-renderers-scheduling 39、flux-renderers-data 36、flow-designer-renderers 31、flux-renderers-form-advanced 27、nop-debugger 27、flux-renderers-content 24、flux-renderers-ai 15、flux-react 14、industrial 6、form 5、basic 4、layout 3、dashboard 2、report-designer-renderers 2。
  - **Top files**：sundial-settings.json 162、sundial-workbench.json 101、sundial-analytics.json 54、performance-table-page.tsx 46、ui/sidebar-layout.tsx 45、home-page.tsx 39、flux-basic-page.tsx 37、debugger-lab-page.tsx 36、ui/calendar.tsx 32、component-lab-page.tsx 31、ui/field.tsx 29、ui/sidebar-menu.tsx 28。
  - **按 utility 家族**（prefix 分类，`[structural]` = 裸 attribute/selector 变体）：text 777（其中 `text-[#hex]` ~135、`text-[10px/11px/12px…]` 字号 ~200+、`text-[var(--nop-*)]` ~104）、`[structural]` 322、bg 159（多为 `bg-[var(--nop-*)]`）、border 158（多为 `border-[var(--nop-nav-*)]`）、tracking 70、shadow 50（多为 `shadow-[var(--nop-*)]`）、max-w 47、rounded 39、min-w 35、w 30、transition 29、h 26、min-h 20、mb 20、max-h 17、grid-cols 17、gap 8、z 7、mt 5、ring 4、p 3、其余零散（flex/leading/ease/grid-rows/pl/border-l/top/px/py/ml/mr/left/right）≤2 各。
- **起草期值型子分类**（drafter probe，启发式）：
  - **B1 var() 引用型 ≈552**（541 非 spacing + 11 spacing）：`text-[var(--nop-body-copy)]`、`border-[var(--nop-nav-border)]`、`shadow-[var(--nop-hero-shadow)]`、`gap-[var(--crud-toolbar-gap)]` 等——**已经消费语义 token**，是 M1-WI4 单一来源契约的合规形态。
  - **B2 spacing 家族 px 字面量 ≈324**：w/h/min-_/max-_/p-_/m-_/gap/leading/rounded/tracking/top 等家族的 `[Npx]/[Nrem]/[N%]` 字面量——`stack-*`/`hstack-*` 别名与 `@layer base` 默认的候选面。
  - **C hex 字面色 utility ≈304**：`text-[#636363]`、`bg-[#ffffff]`、`border-[#d9d9d9]` 等——**与 `literalColorTokens` metric 双重计数**（同一 hex 同时被两个 counter 命中），WI24 已裁决其大部分（page-schemas JSON palette、demo 内容色）为规范认可类 (c)/(d)。
  - **A 结构 attribute/selector 变体 ≈322**：`[flux:batch-bar]`、`[&>svg]:size-4`、`[&_svg:not([class*='size-'])]:size-4` 等——ui 组件 data-attribute 选择器与 Tailwind selector 变体，**不是 spacing/任意设计值**。
  - **D 非 spacing 非色字面量 ≈360**：`max-w-[1100px]`、`rounded-[20px]`、`tracking-[0.16em]`、`transition-[transform,box-shadow,border-color]`、`grid-cols-[repeat(auto-fill,minmax(240px,1fr))]`、`z-[100]` 等——一次性设计值 / 组件 API 表达面。
- **契约豁免面（起草期判断，Phase 1 逐类确认）**：(1) **Widget renderer / ui 组件内部布局**是"complete, styled UI controls"契约的一部分（styling-system.md § Widget Renderer Styling）——ui 313 + 各 widget 包的内部 Tailwind 类属视觉设计本体；(2) **schema/页面 JSON 中的任意值 className**是"styling comes from schema / always explicit at usage site"契约的**正例**（作者在消费位显式声明布局，契约禁止的是 renderer 代码硬编码）——playground page-schemas JSON ~370 条属此；(3) `text-[var(--*)]`/`bg-[var(--*)]` 等 B1 已是语义 token 消费。**诚实可迁移面只剩**：有精确等价 named utility / 别名 / 语义 token 映射的位、包内重复值可提升为 `@layer base` 默认的位——这与 WI24 "诚实可迁移交付 −65（上限 −75）/ 2.5%" 的量级判断一致（见 Goals §Deliverable 诚实性）。
- **别名契约事实**（styling-system.md § Recommended classAlias Patterns）：`stack-xs/sm/md/lg` = flex-col + gap 4/8/16/24px；`hstack-xs/sm/md/lg` = flex-row items-center + gap 4/8/12/16px。**别名是整组 flex 容器替换，不是纯 gap 替换**；`gap-[18px]` 等非档位值**没有**精确别名等价，强迁即视觉变更。

## Goals

- **Ground-truth 子分类表（Phase 1 交付物，WI26 输入的一半）**：对全部 1862 条做语句级（每 token 计一次，ratchet 自身 `countArbitraryUtilityTokens` 对账回 1862）重算，按 **A / B1 / B2 / C / D** 五类落盘审计快照 §1，并给出每类的"可迁移 / 契约豁免"二级划分与逐文件证据。
- **诚实可迁移集收敛（范围 = Phase 1 表确认的集合）**：
  - B2 中与 named utility / `stack-*`/`hstack-*` 别名档位**精确等值**的位（如 `gap-[16px]` 且语义确为 flex-col 容器 → `stack-lg`；`w-[240px]` 无 named 等价则不迁）；
  - C 中有 theme-tokens 语义等价 token 的 hex 位（`text-[#636363]` → 既有语义 utility / `text-[var(--token)]`；无等价 token 不新建全局 token——M1-WI4 禁令）；
  - B1 中主题已映射 named utility 的位可选迁移（如 `text-[var(--primary)]` → `text-primary`——metric 中性降低认知负担，逐条裁决记录）；
  - 包内 ≥3 处重复同值 spacing 的 renderer 包位，提升为包内 `@layer base` 默认（契约允许的"package CSS baseline"，删除 N 处 utility 新增 ≤1 条 base 规则，需逐条 probe）。
  - **每处迁移必须值等价证据**：任意值 utility 是**视觉（布局）变更面**——迁移前后 computed 值必须逐属性相等（真实 Chrome `getComputedStyle` probe；覆盖面有 visual spec 的 surface 加 `--visual compare` 复核）。值不等即回退走登记，不迁。
- **冻结新阈值（Deliverable，非硬算术门）**：Phase 6 以关闭时 live `collectStyleMetrics()` 实测值一次 `--update-baselines --note` 冻结。**冻结值 = live 实测；预期区间 = [1862 − M, 1862 − 0]**，其中 M = Phase 1 表确认的诚实可迁移集大小（WI24 先例：诚实净减 −65/2561 ≈ 2.5%；本面 1862 的同量级诚实预期 ≈ −10 ~ −60，**区间下界即 1862−M、上界 1862——区间内任何实测值都合法关闭**）。**不存在执行中途可触发的算术失败条件**；唯一 halt 条件是 §MANDATORY LESSON (d) 的 falsification 触发。
- **Deliverable 诚实性（"同 WI24"）**：WI24 实际交付 = −65/2561（2.5%）+ ground-truth 分类 + 永久类登记移交 WI26，而非其起草期锚点。本 WI 预期同构：**deliverable 是 ground-truth 分类 + 诚实收敛 + 冻结实测阈值 + WI26-ready 永久类登记，不是大数字**；若实测净减远小于 roadmap "显著下降" 字面，closure 时由 coordinator 按 WI24 先例做 roadmap 措辞对齐（保留 trail，不改边界、不放宽语义）。
- **永久类登记（WI26 交接物）**：审计快照 §2 + `styling-system.md` 新节落地 arbitrary-utility 规范认可清单（草案五类，Phase 1 定稿）：(A) 结构 attribute/selector 变体（ui 组件选择器表达面）；(B) 语义 token var() 任意值（B1 契约合规形态——WI26 可裁决是否要求 named 化，但非债务）；(C) widget/ui 组件内部布局任意值（视觉设计本体）；(D) schema/页面 JSON 显式布局值（"styling comes from schema" 正例）；(E) 一次性设计值 D 类（demo/replica/demo tsx 内容值，页面主题冻结契约同款论证）。WI26 终局门禁据此知道哪些任意值**永久豁免** vs 债务。

## Non-Goals

- 不承接 WI26 终局事项（终态硬门禁改写、`page-skin-approved-waiver` 退役、`unlayered=0` / `非规范认可 important=0` 条款）；本计划登记表是 WI26 **输入**。
- 不改 `check-style-system-ratchet.mjs` metric 定义、扫描范围、排除规则；不把任何类别从计数中剔除；不"修" scanner 启发式。
- 不动 WI24 已冻结的 `literalColorTokens` 2496 的裁决边界（C 类 hex 迁移会**顺带降低** literalColorTokens——双重计数的自然结果，冻结时以 live 双 metric 实测为准并 note 说明，不构成对 WI24 裁决的翻案）。
- 不做全局 `:root` 新增 token（M1-WI4 禁令）；不重定义 theme-tokens 已有名字；不改 `@theme` 39-key 映射；不为迁移新建全局语义 token。
- 不给 `stack-*`/`hstack-*` 别名表新增档位（如 `stack-18px`）——别名表是 owner-doc 契约面，扩档属 WI26/owner 线裁决；非档位值本计划一律登记不迁。
- 不动 replica 页面 page-schemas JSON 的 palette/布局值（规范认可 (D) 类——页面主题冻结契约）；不动 demo/mock-backend 内容值；不动画布/绘图内核（industrial symbols、spreadsheet、echarts、three/leafer/scada）。
- 不新增 React 控件；不改 e2e 阈值、不重基线 PNG。

## Task Route

- Type: `implementation-only change`（className/token 改写 + 基线/测试/契约同步）
- Owner Docs: `docs/architecture/styling-system.md`（§ Renderer Styling Contract / § Recommended classAlias Patterns / § Guardrail Settlement + 新增 arbitrary-utility 认可清单节）、`docs/architecture/theme-compatibility.md`（§ Theme Token Single Source——语义 token 消费形态依据）
- Skill Selection Basis: `Skill: none`（迁移方法由 styling 契约与 WI19–WI24 probe 先例固定）

## Infrastructure And Config Prereqs

- verify 命令键绑定：`plan-status` = `node tools/plan-status.mjs --check <本计划>`；`typecheck`/`build`/`lint` = `pnpm typecheck` / `pnpm build` / `pnpm lint`；`test-scripts` = `pnpm test:scripts`；`affected-tests` = 受影响包 `pnpm --filter <pkg> test`（playground 为主）；`style-ratchet` = `node scripts/check-style-system-ratchet.mjs`；`visual-compare` = 受影响 surface 的既有 visual spec `--visual compare`（本 WI 不新增 spec）。
- computed probe 需真实 Chrome（flux-test-server CDP headless）+ fresh dev server（先例端口 43xx）；probe/临时脚本只写 `_tmp/wi25/`（不交付，关闭前删除）。
- 回滚策略：纯 className 字符串/文档/基线 JSON 编辑；回滚 = 还原对应文件，无数据迁移。
- **并发工作树纪律（executor 必须遵守）**：`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 是并发会话内容，禁止触碰；收尾确认零波及。
- **零重排纪律**：className 改写仅限等值 token 替换；**禁止 re-indentation / 格式化 churn**；diff 必须可逐行 review。
- **registered-red 纪律**：playground 4 条既有红（`deepseek-harness-console-css.test.ts`，12-19/12-20 已登记）、16-red e2e 清单与 replication 5-spec family——前后同签名复现即登记既有红，不修不扩；新失败签名按 WI21–WI23 先例报 coordinator 裁决，不静默忽略。
- screenshots 永不是 pass/fail 判据；判据一律 `getComputedStyle`/ratchet exit code。

## Phase 1 — 语句级 ground-truth 重算 + A/B1/B2/C/D 子分类（强制，先于一切编辑）

Targets: `docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md`（新审计快照骨架）、`_tmp/wi25/`
Skill: none

- [x] (Proof) 起跑锚点：live `node scripts/check-style-system-ratchet.mjs --json` 输出 `arbitraryUtilityTokens` **1862** 与登记基线精确相等；不一致即 halt（环境漂移，报 coordinator）。
- [x] (Fix) **语句级重算与子分类**：以 ratchet 自身 `countArbitraryUtilityTokens`（每 token 计一次，逐 occurrence 与 byFile 对账回 1862）重跑全量，按 A/B1/B2/C/D 五类落盘审计快照 §1 ground-truth 表（每类：count / 顶层分布 / 代表文件 / "可迁移 vs 契约豁免"二级划分 / 证据）。**本表取代 Current Baseline 全部起草期数字**；预期（B1≈552、B2≈324、C≈304、A≈322、D≈360）若被推翻即触发 falsification 条款（halt + coordinator 裁决），不静默继续。
- [x] (Decision) 诚实可迁移集 M 定稿：Phase 1 表中逐类圈定"精确等值可迁移"清单（named utility 等值映射表、别名档位等值表、语义 token 等值表、包内重复值 `@layer base` 候选表），每条附等值论证（computed 值 + 语义角色）；圈定结果写入审计快照 §3，**推导冻结预期区间 [1862−M, 1862−0]**。M 与起草期预期的偏差本身不触发 falsification——只有"主要质量被证明属不可迁移类"才触发。
- [x] (Proof) 子分类 probe 脚本与 runId/sourceHash 落盘 `_tmp/wi25/`；ratchet 门禁仍绿（Phase 1 零代码改动，`pass style-ratchet <runId> exit=0`）。

Exit Criteria:

- [x] 审计快照 §1 ground-truth 表 + §3 可迁移集 M 与冻结区间落盘；起草期数字全部标注 superseded
- [x] ratchet 门禁绿（零代码改动）
- [x] No log entry required（决策并入计划与 Phase 6 统一日志；若 falsification 触发则另有裁决记录）

## Phase 2 — B2 spacing 家族收敛（别名 / named utility 精确等值迁移）

Targets: Phase 1 表 B2 可迁移清单所在文件（预期散布于 playground 页面 tsx、renderer 包 tsx；Phase 1 为准）
Skill: none

- [x] (Fix) 逐条迁移 B2 清单：仅当 (1) named utility 与任意值**computed 等值**（如 `gap-[16px]`→`gap-4`、`max-w-[1100px]` 若 Tailwind scale 有等值档），或 (2) 语义确为 flex 容器且 gap 值命中 `stack-*`/`hstack-*` 档位（4/8/12/16/24px），方可替换；**非档位值（`gap-[18px]`、`w-[240px]` 等）一律留 D/E 类登记不迁、不为迁而扩别名表**。
- [x] (Decision) 每条"迁 / 留"裁决逐条记录（审计快照 §3 表：token/文件/裁决/等值证据 runId）；迁移前后 computed probe 逐属性相等，不等即回退登记。
- [x] (Proof) before/after computed probe（真实 Chrome，`_tmp/wi25/`，runId + sourceHash）：受影响面 light/dark（hover 面按 WI22 教训采样）0 未批准差异；`arbitraryUtilityTokens` 按 live 实测下降；受影响包 + playground 测试绿；有 visual spec 的 surface `--visual compare` 零 tag 变化。

Exit Criteria:

- [x] B2 清单逐条落地（迁/留各有等值证据，零静默）；probe 0 未批准差异
- [x] 受影响包测试绿；ratchet 按实测下降
- [x] No owner-doc update required（Phase 6 统一同步）

## Phase 3 — C hex 色位 + B1 语义 token 映射收敛

Targets: Phase 1 表 C 可迁移清单 + B1 named-mapping 候选清单所在文件
Skill: none

- [x] (Fix) C 类：仅当 theme-tokens 已有语义等价 token（或既有页/包 scope token，M1-WI4 契约）时迁移 `text-[#hex]`→`text-[var(--token)]`/既有语义 utility；无等价 token 一律登记（多数属 (c)/(d) 页面冻结/Demo 类，与 WI24 裁决一致）。**不新建全局 token**。
- [x] (Fix) B1 类：主题已映射 named utility 的位（`text-[var(--primary)]`→`text-primary` 形态）逐条裁决迁移——metric 中性，纯认知负担下降；无映射位登记 (B) 类。
- [x] (Proof) 每处迁移 computed probe 逐属性相等（色值迁移 = 视觉变更面）；若 literalColorTokens 因 C 迁移顺带下降，live 双 metric 记录在案（Phase 6 冻结 note 覆盖）；受影响包 + playground 测试绿。

Exit Criteria:

- [x] C/B1 清单逐条落地（迁/留各有证据）；probe 0 未批准差异
- [x] 受影响包测试全绿；双 metric live 实测记录在案
- [x] No owner-doc update required

## Phase 4 — 包内 `@layer base` 默认提升（重复值）+ D 类重复位去重裁决

Targets: Phase 1 表圈定的 renderer 包内 ≥3 处同值 spacing 重复面（Phase 1 为准）
Skill: none

- [x] (Fix) 满足**全部**条件方可提升包内 `@layer base` 默认：(1) 同一 renderer 包内 ≥3 处同值同角色 spacing；(2) 默认化后各消费位删除该 utility、渲染输出逐属性不变（base 层可被 utilities 覆盖，契约 § Rule: No Hardcoded Layout Styles 的合法形态）；(3) 该默认是"theme-tunable baseline"而非消费位特例（消费位特例 = 留 (D)/(E) 登记）。每处提升前 computed probe before/after 0 差异。
- [x] (Decision) 不满足条件的重复位逐组裁决：多包共享同值 → 是否属 owner-doc 档位扩展议题（只记录移交 WI26，本计划不动）；单包 2 处 → net < 0 不划算，登记。
- [x] (Proof) 提升面 computed probe（light/dark）0 差异；`arbitraryUtilityTokens` 净减 = 删除 N −（新增 base 规则不产 arbitrary 计数，即全为净减，live 为准）；受影响包测试 + `default-spacing` 相关契约测试绿。

Exit Criteria:

- [x] 提升清单逐条落地（全部三条件证据在案）；不满足者登记零静默
- [x] probe 0 差异；受影响包测试绿
- [x] No owner-doc update required

## Phase 5 — 永久类登记定稿与剩余终表（WI26 交接物）

Targets: `docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md`（§2/§4 终稿）
Skill: none

- [x] (Decision) 五类认可清单定稿（审计快照 §2）：(A) 结构 attribute/selector 变体、(B) 语义 token var() 任意值、(C) widget/ui 内部布局任意值、(D) schema/页面 JSON 显式布局值、(E) 一次性设计值——每类附"为何豁免"一句（契约/视觉论证 + 代表文件证据）；Phase 2–4 留置位逐条归入对应类。
- [x] (Proof) 剩余终表（审计快照 §4）：本计划后 `arbitraryUtilityTokens` 的 family × count × 类别分布终表 = **WI26 终局门禁的直接输入**（永久豁免 vs 债务）；与 WI24 审计 §4 终表交叉引用（C 类 hex 双计数面对齐）。

Exit Criteria:

- [x] 五类登记定稿 + 剩余终表落盘
- [x] No owner-doc update required（Phase 6 统一同步）

## Phase 6 — 阈值冻结、台账/文档同步、审计与验证收口

Targets: `scripts/baselines/style-system-ratchet-baseline.json`、`scripts/__tests__/check-style-system-ratchet.test.ts`、`docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md`、`docs/logs/2026/`、`_tmp/wi25/`（删除）
Skill: none

- [x] (Fix) WI2 ratchet 基线**一次** `node scripts/check-style-system-ratchet.mjs --update-baselines --note`（UTC 日期 + 实测 `136/18/31/1862/2496/0/0 → <实测新值>/…` + M2-WI25 理由含子分类与迁移面摘要），保留 `reRegistrationNotes` 既有审计指针。**冻结值 = 关闭时 live 实测值（预期区间 [1862−M, 1862]，M = Phase 1 定稿的诚实可迁移集；live governs，无硬性下限门）**；若 literalColorTokens 因 C 类迁移顺带移动，同一次 note 说明双 metric 变化；只收紧一次。
- [x] (Fix) `check-style-system-ratchet.test.ts` 若有 metric 字面量断言需等义更新（对账测试以 live 为准，负例 fixtures 保持有效）。
- [x] (Fix) owner docs 同步：`styling-system.md` Guardrail Settlement 节新增"任意值 utility 规范认可清单（M2-WI25）"小节（A–E 五类定义 + 剩余终表指针 + WI26 裁决输入条款）；`theme-compatibility.md` token 契约节补 B1/C 迁移先例句（M1-WI4 契约不变）。
- [x] (Add) 审计快照终稿：§1 ground-truth 子分类表、§2 A–E 认可清单、§3 逐条裁决表（含 falsification receipt——若触发）、§4 剩余终表、§5 与计划期望值 deviation、§6 人类走查材料（迁移面 wide/narrow × light/dark 对比，非判据）。
- [x] (Proof) 全量验证：`pnpm typecheck`、`pnpm build`、`pnpm lint`、`pnpm test:scripts`、受影响包测试、`pnpm check`（零新增红，既有登记红同签名）；`node tools/plan-status.mjs --check` 干净；`node scripts/check-style-system-ratchet.mjs` 输出与冻结基线精确相等；受影响 surface `--visual compare` exit 0 零 tag 变化；`_tmp/wi25/` 删除；工作树零波及并发会话文件。
- [x] (Proof) record-note 评估：是否需要 `docs/bugs/`/`docs/lessons/` 条目，结论记入 closure 日志条目；`docs/logs/` M2-WI25 聚合条目。

Exit Criteria:

- [x] 冻结阈值 = live 实测（区间 [1862−M, 1862] 内）且基线/对账测试/门禁三者一致全绿
- [x] owner docs/审计快照/日志落盘；`_tmp/wi25/` 已删
- [x] 全量验证命令 exit 0；`plan-status --check` 干净

## Test Strategy

- Tier: **Should have tests**（className/token 改写，无新业务逻辑；行为判据以既有门禁 + computed probe 为主）。
- Surfaces: (1) `scripts/__tests__/check-style-system-ratchet.test.ts` live 树 + 对账用例（基线冻结后 live 精确相等）；(2) 真实 Chrome computed probe：每 phase 目标面 before/after 全属性矩阵（light/dark，hover 采样按 WI22 教训），0 未批准差异——**任意值 utility 迁移是视觉（布局）变更面，值等价 probe 是行为判据**；(3) `@layer base` 提升面的 utilities-over-base 覆盖语义 probe（默认可被 schema className 覆盖的契约行为）；(4) 受影响包单测 + playground 测试（既有登记红前后同签名）；(5) `--visual compare` 作既有 spec 的等价复核（本 WI 不新增 spec）；截图永不是判据。

## Closure Process

- (Decision) 执行：独立 executor subagent 冷启动读本计划 + owner docs 实施，逐 phase 勾选，不自审自批。
- (Decision) 收口：独立 closure auditor subagent（≠ executor、≠ drafter）按 Fresh Context 三件套（计划 + diff 摘要 + 验证输出）审计至 pass，写 `## Closure` dispatch/accepted 收据；`node tools/plan-status.mjs --check` 干净后方可交付（`tools/commit-plan.mjs` 由 coordinator 显式触发）。
- (Decision) coordinator 收口注记：audit 通过后 tick roadmap WI25（唯一 roadmap 写入）；**对齐 WI26 行计数文本**（WI25 交付后 roadmap 头部 arbitraryUtilityTokens 现值、"最后更新"行按实测同步，不改边界）；WI26 起草输入 = 本计划审计快照 §2/§4（永久豁免 vs 债务终表）+ WI24 §4 交叉引用。
- (Decision) **roadmap 措辞对齐（预期 closure note）**：roadmap WI25 行 "Deliverable: 同 WI24" 的诚实兑现 = ground-truth 分类 + 诚实收敛（WI24 量级 ≈ −2.5%）+ 冻结实测阈值 + 永久类登记；若实测净减与"显著下降"字面差距大，按 WI24 先例文字对齐（trail 保留在本计划与审计快照 §3，不改边界、不放宽语义）。

## Deferred But Adjudicated

### 非档位 spacing 值与别名表扩档议题（`gap-[18px]` 族）

- Classification: `out-of-scope improvement`（别名表是 owner-doc 契约面，扩档 = 新契约决定）
- Why Not Blocking Closure: 别名档位（4/8/12/16/24px）之外的值无精确等价，强迁即视觉变更；登记为 (E) 类留 WI26。
- Successor Required: `yes`（reopen trigger = WI26 终局裁决是否扩档或要求 token 化）

### B1 语义 token 任意值的 named 化终态（`text-[var(--primary)]` → `text-primary` 全量裁决）

- Classification: `optimization candidate`（metric 中性，纯表达面收敛）
- Why Not Blocking Closure: 本计划只迁 Phase 1 圈定的有映射子集；全量 named 化无 metric 收益，属 WI26 表达面终态裁决输入。
- Successor Required: `yes`（reopen trigger = WI26 起草）

## Verification

- pass plan-status 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass typecheck 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass build 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass lint 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass test-scripts 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass affected-tests 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass style-ratchet 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- pass visual-compare 20261220T075616Z exit=0 payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f
- payload 1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f base=a3275ecf855e783516d0dcb57dc1ad407c665f82 paths=["apps/playground/src/pages/three-canvas-demo.tsx","docs/architecture/styling-system.md","docs/architecture/theme-compatibility.md","docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md","docs/logs/2026/12-20.md","docs/plans/style-system-refactor/m2-wi25-arbitrary-utility-token-convergence-plan.md","docs/roadmaps/style-system-refactor-roadmap.md","packages/flow-designer-renderers/src/designer-toolbar.tsx","packages/flow-designer-renderers/src/dingflow/dingflow-theme.ts","packages/flux-renderers-ai/src/renderers/ai-bubble/user-edit.tsx","packages/flux-renderers-ai/src/renderers/ai-sender.tsx","packages/flux-renderers-ai/src/rich-text/components/tiptap-sender-surface.tsx","packages/flux-renderers-scheduling/src/calendar/components/calendar-event-block.tsx","packages/flux-renderers-scheduling/src/calendar/components/calendar-month-view.tsx","packages/flux-renderers-scheduling/src/calendar/components/calendar-week-grid-view.tsx","packages/flux-renderers-scheduling/src/kanban/components/kanban-card-tags.tsx","packages/flux-renderers-scheduling/src/kanban/kanban-column.tsx","packages/flux-test-server/src/console/history.tsx","packages/report-designer-renderers/src/report-designer-toolbar.tsx","packages/word-editor-renderers/src/dialogs/code-dialog.tsx","scripts/baselines/style-system-ratchet-baseline.json"]

## Execution

- Executor: wi25-executor
- 2026-12-20: Phase 1 完成。起跑锚点 `node scripts/check-style-system-ratchet.mjs --json` = `136/18/31/1862/2496/0/0`，`arbitraryUtilityTokens` **1862** 与登记基线精确相等（HEAD `a3275ecf8`）。语句级 ground-truth 重算（`_tmp/wi25/classify.mjs`，逐 token 复制 ratchet `source-scan.mjs` 私有计数原语，reconciled 1862=1862）落盘审计快照 §1：**A 结构 attribute/selector 变体 330 / B1 语义 token var() 556 / B2 spacing 字面量 315 / C hex 304（起草期精确命中）/ D 一次性设计值 357**。falsification 条款未触发：五类主要质量与起草判断一致，起草期数字全部标注 superseded（偏差明细入审计快照 §5，其中 A/D 偏差系 drafter 对 variant-predicate 的宽窄计数差异，非质量矛盾）。审计快照 `docs/audits/style-system-refactor/wi25-arbitrary-utility-token-convergence.md` §1/§3 落盘；pre-edit 证据由 `git archive HEAD` 重算落盘 `_tmp/wi25/phase1-pre-*.json`；`pass style-ratchet`（Phase 1 零代码改动）。
- 2026-12-20（续）：Phase 2–4 执行完毕，诚实可迁移集 **M = 21 全部落地、零回退**，live 实测 **1862 → 1841 = 区间下界 [1841, 1862]**。**Phase 2（B2，12 条）**：仅取 spacing 家族整数 4px 档位 ≤64px 小控件 spacing → named utility（`min-h-[60px]`→`min-h-15` ×3、`min-h-[40px]`→`min-h-10` ×3、`min-h-[20px]`→`min-h-5`、`min-h-[52px]`→`min-h-13`、`min-h-[44px]`→`min-h-11`、`py-[4px]`→`py-1`、`h-[60px]`→`h-15`、`gap-[2px]`→`gap-0.5`；文件：ai user-edit/ai-sender/tiptap-sender-surface、scheduling kanban-column、three-canvas-demo、flow-designer designer-toolbar、dingflow-theme、report-designer-toolbar、flux-test-server console/history、word-editor code-dialog）。**别名（stack-_/hstack-_）迁移 0 条**：逐条核对 gap 家族全部 8 个任意值——`gap-[18px]` 计划明示不迁、`gap-[2px]` 走 named、其余 6 个为 `var()`（B1）；全树无"flex 容器 gap 命中档位"的合规别名迁移位。**记录在案的 live 事实**：Tailwind v4 动态 scale 下 `w-[240px]`→`w-60` 技术等值存在，与计划"无 named 等价"起草前提不符；按计划明示名单 keep 并移交 WI26 判据线（审计 §5.3）。**Phase 3（B1 9 条 / C 0 条）**：scheduling calendar/kanban 的 `--color-*` 任意值迁 39-key 语义 utility（bg-destructive ×2、border-background ×3、bg-muted ×2、bg-primary、text-primary-foreground）；C 类 304 全部登记（295 page-schemas JSON (D) + 8 scada/three demo (E)），**不新建全局 token**，`literalColorTokens` 2496 零移动（dual-metric 记录在案，WI24 边界零波及）。**Phase 4（0 提升）**：候选逐组三条件裁决全部留置登记——form-advanced condition-builder `min-w-[100px]` ×5（条件 3 失败：widget 内部密度非 theme baseline）、playground `mb-[18px]` ×20（条件 3 失败：demo 内容值）、ai `min-h-[40px]` ×3（named 迁移后非任意值标的）；零静默，逐组理由入审计快照 §3。
- 2026-12-20（续）：Phase 5–6 收口。**Phase 5**：A–E 五类永久登记定稿 + family × count 剩余终表落盘审计快照 §2/§4（WI26 终局门禁直接输入；C 类 hex 双计数面与 WI24 §4 交叉对齐——295 落 (D)、8 落 (E)，与 WI24 (c)/(d) 同边界）。**Phase 6**：基线**一次** `--update-baselines --note` 冻结 **`136/18/31/1841/2496/0/0`**（= 1862−M，区间下界，live 精确相等，后续门禁 exit 0；note 含子分类与迁移面摘要 + dual-metric 说明，`reRegistrationNotes` WI17 指针保留由脚本保证）；`check-style-system-ratchet.test.ts` 为 fixture 级断言、无 live 值字面量需更新（29/29 绿，冻结前唯一红为 live-tree tighten-hint stderr 断言，冻结后消除）；owner docs 同步：styling-system.md 新增 "Arbitrary-Utility Sanctioned-Classes Register (M2-WI25)" 节（A–E 定义 + 审计指针 + WI26 裁决输入条款）、theme-compatibility.md token 契约节新增 M2-WI25 arbitrary-utility 消费先例句。**行为判据**：真实 Chrome computed probe（headless CDP + 本会话 :5174 fresh dev server；runId `wi25-computed-probe-2026-12-20T05-42-24-204Z`）15 pair × light/dark = 30 比较 **0 差异**，非空验证经临时 fixture 使迁移前后双侧类同时进 Tailwind 编译图（旧类 computed 60px/40px/… 非回退值；fixture 与 main.tsx 临时 import 已移除零残留）；hover 采样核对——迁移位无一参与 hover-coupled 选择器，light/dark 双档覆盖。**visual-compare**：`style-system-baseline` 33-tag `--visual compare` **连续两次 exit 0、零 tag 变化、零重基线**（首轮 scada-demo transient 失败为 leafer canvas 初始化饥饿——机器休眠 1h30 后首跑，actual 显示空白画布而非样式差异，复测两次干净通过，非本计划改动签名）。**全量验证**：typecheck/build/lint exit 0；`pnpm test:scripts` 378 passed / 2 skipped exit 0；受影响包测试全绿（scheduling 1135、ai 983、flow-designer 329、report-designer 224、word-editor 173、flux-test-server 456）；playground 795 passed + **4 既有 registered red（deepseek-harness-console-css stale-regex，12-20 已登记）同签名复现**，零新增红；`pnpm check` exit 0 零新增红（一次 self-inflicted 并发竞态——check 与 test:scripts 同 suite 并行跑导致 live-capture 冲突——串行复跑干净，已记录为教训非登记红）；`plan-status --check` exit 0（receipt integrity PASS）。record-note 评估：**无新增 docs/bugs/ 或 docs/lessons/ 条目**——WI24 falsification 纪律已录，probe 必须锚定本 worktree 自有 dev-server 端口（首 probe 误打并发会话 :5173 另一 worktree server 的假 diff）与并发 check/test:scripts 竞态两条方法论修正已作为 deviation/方法记录写入审计快照 §5 与本条，不构成跨会话实践规则。`_tmp/wi25/` 已删除；`flux-guide/**`、`packages/flux-renderers-basic/src/definitions/logic.ts`、`.zcode/`、`packages/flux-test-server/.vitest/` 为并发会话内容零波及（本计划 diff 仅 14 个 className 等值替换文件 + 基线/owner docs/审计/日志）；未 stage/commit；roadmap WI25 未 tick；`## Closure` 未写入。

## Closure

- dispatch audit #audit-wi25-closure-20261220-3b91e4d7 to wi25-auditor
- accepted #audit-wi25-closure-20261220-3b91e4d7 ownership=whole-files payload=1c95f4ed1b03d5e6b9860403f28ca19db5fd3bda7ff862153ca463aec214f14f: Independent closure audit pass. Ratchet re-run by auditor exit 0 exact-equal 136/18/31/1841/2496/0/0 (single --note baseline update, 1841 = 1862−M at the sanctioned lower bound of the frozen interval [1841,1862]); live diff re-verified value-equivalent for all 21 migrations across 14 files (12 B2 integer-4px-scale ≤64px spacing → named utilities confirmed equal against Tailwind v4 dynamic spacing `--spacing` default 0.25rem: min-h-15=60px/min-h-13=52px/min-h-11=44px/min-h-10=40px/min-h-5=20px/py-1=4px/h-15=60px/gap-0.5=2px, zero alias migrations; 9 B1 `--color-*` → 39-key semantic utilities confirmed equal via canonical `@theme` mapping in packages/theme-tokens), no selector/structure churn; register A–E + §4 final table arithmetic reconcile 1841=330+547+303+304+357 and are WI26-ready incl. the dynamic-scale adjudication line (w-[240px]→w-60 kept per plan keep-list); pnpm test:scripts 378/2 exit 0, playground 795 passed + exactly the 4 registered deepseek stale-regex reds, pnpm check exit 0, plan-status --check exit 0 (failures only pending closure acceptance), \_tmp/wi25 absent, concurrent-session files untouched, roadmap WI25 unticked, worktree unstaged.

## Draft Review Record

- dispatch review #review-20261220-m2-wi25-arbitrary-utility-token-convergence-plan-1-f3a7c2e8 to wi25-reviewer
- 2026-12-20：iteration 1，共识 pass #review-20261220-m2-wi25-arbitrary-utility-token-convergence-plan-1-f3a7c2e8
  附注（已采纳 nit 1）：WI24 引用改为 "交付 −65（上限 −75）/2.5%"；nit 2 由 Phase 1 (Decision) 既有措辞覆盖。
