# M2-WI25 审计快照：任意值 utility 收敛（ground-truth 子分类；值等价迁移；冻结实测阈值；WI26 永久类登记）

> Plan: `docs/plans/style-system-refactor/m2-wi25-arbitrary-utility-token-convergence-plan.md`
> Executor: wi25-executor · Ground-truth probe date: 2026-12-20 · Source commit: `a3275ecf855e783516d0dcb57dc1ad407c665f82`
> Method: statement-level recount via the ratchet's own counter primitives (`scripts/style-system-ratchet/source-scan.mjs` private helpers copied verbatim into `_tmp/wi25/classify.mjs`; reconciliation to the live `collectStyleMetrics()` total is the proof of identity). Probe artifacts live in `_tmp/wi25/` (phase1-pre-_.json = pre-edit ground truth re-derived from `git archive HEAD`; phase1-_.json = post-edit) and are deleted at closure per plan Phase 6.

## §1 Ground-truth A/B1/B2/C/D 子分类表（1862 逐 token，取代计划起草期全部数字）

起跑锚点：`node scripts/check-style-system-ratchet.mjs --json` = `136/18/31/1862/2496/0/0`，`arbitraryUtilityTokens` **1862** 与登记基线精确相等（HEAD `a3275ecf8`）。语句级枚举 `totalEnumerated = 1862 = ratchetTotal`，reconciled: true。

| 类                                 | 定义                                                                                                                                           | Ground truth | 起草期启发式     | 顶层分布（top 3）                                                    | 代表文件                                                                                   | 二级划分（可迁移 / 契约豁免）                                                                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** 结构 attribute/selector 变体 | 裸 `[...]`（bracket 体含 `&`/`:`）+ `data-[...]`/`aria-[...]`/`has-[...]`/`group-data-[...]`/`in-[...]`/`peer-data-[...]` 等 variant predicate | **330**      | ≈322             | ui 313 内集中；flux-renderers-data 12；flux-react 2                  | ui/chart.tsx 19、calendar.tsx 9、sidebar-layout.tsx 9、flux-renderers-data/batch-bar.tsx 8 | 可迁移 0；豁免 330（ui 组件选择器表达面 + widget 内部状态选择器，§2 类 A/C）                                                                                                                                  |
| **B1** 语义 token var() 任意值     | bracket 体含 `var(--…)`                                                                                                                        | **556**      | ≈552             | apps/playground 页面 tsx ~330；content/diff-view 18+；word-editor 28 | performance-table-page.tsx 39、home-page.tsx 24、diff-file-list.tsx 18                     | 可迁移 **9**（scheduling calendar/kanban `--color-*` 有 @theme named 映射）；豁免 547（`--nop-*`/`--fd-*` 页面/宿主 scope token、`--space-block-gap`（plan 490 契约形态）、`--crud-toolbar-gap` 等，§2 类 B） |
| **B2** spacing 家族 px 字面量      | w/h/min-_/max-_/p-_/m-_/gap/leading/rounded/tracking/top 等家族的数值字面量                                                                    | **315**      | ≈324             | playground 页面 tsx/JSON ~230；form-advanced 15；flow-designer 10    | debugger-lab-page.tsx 12、sundial-workbench.json 9、value-input.tsx 9                      | 可迁移 **12**（整数 4px 档位 ≤64px 小控件 spacing）；豁免 303（§3 逐组裁决）                                                                                                                                  |
| **C** hex 字面色 utility           | bracket 体为 `#hex`                                                                                                                            | **304**      | ≈304（精确命中） | sundial page-schemas JSON 295；scada/three demo tsx 8                | sundial-settings.json 143、sundial-workbench.json 85、sundial-analytics.json 43            | 可迁移 **0**（theme-tokens 无语义等价 token；不新建全局 token——M1-WI4 禁令）；豁免 304（§2 类 D/E，与 WI24 (c)/(d) 裁决一致）                                                                                 |
| **D** 非 spacing 非色字面量        | transition/grid-cols/z/text-[Npx] 字号/shadow 非 var 等                                                                                        | **357**      | ≈360             | playground 页面 tsx；ui 组件；flux-test-server console               | sidebar-layout.tsx 31、calendar.tsx 23、field.tsx 21                                       | 可迁移 0；豁免 357（一次性设计值 / widget 视觉设计本体 / demo 内容值，§2 类 C/D/E）                                                                                                                           |
| **合计**                           |                                                                                                                                                | **1862**     | 1862             | —                                                                    | —                                                                                          | 可迁移 **21**；豁免 1841                                                                                                                                                                                      |

**Falsification 检查（plan §MANDATORY LESSON (d)）**：未触发。C 类起草期 ≈304 与 ground truth **精确相等**；B1/B2 偏差 +4/−9（<3%）；A/D 偏差 +8/−3，五类的**主要质量**（结构变体 / var() 消费 / spacing 字面量 / hex / 一次性设计值）均与起草判断一致，无"主要质量被证明属不可迁移类"的矛盾。偏差本身按 plan (Decision) 条款不构成 falsification，明细入 §5。

**起草期数字全部标注 superseded**：Current Baseline 中的 per-family/per-file/per-class 数字仅用于起草排序；本表为唯一执行与登记依据。

## §2 永久类认可清单（A–E，WI26 终局门禁输入）

| 类                                                          | 定义                                                                                                                                                       | 为何豁免（契约/视觉论证）                                                                                                                                                                                                                  | 代表证据                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| **(A)** 结构 attribute/selector 变体（330）                 | 裸 `[&>…]:`、`[flux:batch-bar]`、`data-[state=open]:`、`aria-[…]`、`has-[…]` 等 variant predicate                                                          | Tailwind selector/attribute variant 是 ui 组件（shadcn 契约：`data-slot`/`data-*` 状态表达）与 widget 状态机的**选择器表达面**，不是 spacing/设计值；Renderer Styling Contract "Use `data-*`/`aria-*` for state" 的直接实现                | ui/chart.tsx、calendar.tsx、flux-renderers-data/batch-bar.tsx                    |
| **(B)** 语义 token var() 任意值（547）                      | `text-[var(--nop-body-copy)]`、`border-[var(--nav-border)]`、`shadow-[var(--hero-shadow)]`、`gap-[var(--crud-toolbar-gap)]`、`mt-[var(--space-block-gap)]` | 已消费语义 token＝M1-WI4 单一来源契约的合规消费形态；页面/宿主 scope token（`--nop-*`/`--fd-*`）与 plan-490 契约形态（`--space-block-gap` pagination rhythm）是命名化收益为零的表达面。WI26 可裁决是否全量 named 化（metric 中性），非债务 | performance-table-page.tsx 39、home-page.tsx 24、diff-file-list.tsx 18           |
| **(C)** widget/ui 组件内部布局任意值                        | ui 组件与 widget renderer 的 w/h/min-\*/rounded-[2px]/z-[…] 等内部布局                                                                                     | "complete, styled UI controls" 契约：内部布局是视觉设计本体（styling-system.md § Widget Renderer Styling），schema className 是消费者 override 而非主样式机制                                                                              | ui/sidebar-layout.tsx、ui/field.tsx、condition-builder/value-input.tsx           |
| **(D)** schema/页面 JSON 显式布局值（含 C 类 hex 主体 295） | sundial/antdpro/tree-crud 等 page-schemas JSON 中的任意值 className 与 palette hex                                                                         | "styling comes from schema / always explicit at usage site" 契约**正例**；replica 页面主题冻结契约（WI14/WI15，同 WI24 (c)/(d) 裁决）                                                                                                      | sundial-settings.json 162、sundial-workbench.json 101、sundial-analytics.json 54 |
| **(E)** 一次性设计值（含 demo 内容 hex 8）                  | `max-w-[1100px]`、`tracking-[0.16em]`、`h-[70vh]`、scada/three demo `bg-[#0b1220]`                                                                         | demo/replica 内容值（页面主题冻结契约同款论证）或组件一次性设计值；无精确 named/token 等价，强迁即视觉变更或新建全局 token（M1-WI4 禁令）                                                                                                  | debugger-lab-page.tsx、scada-_-demo.tsx、m_-demo.tsx 系列                        |

Phase 2–4 留置位归入：B2 豁免 303 → (C)/(D)/(E)；C 豁免 304 → (D) 295 + (E) 8（scada/three `bg-[#0b1220]`×6、`text-[#e6ecf3]`×2）；B1 豁免 547 → (B)；A 330 → (A)；D 357 → (C)/(E)。

## §3 逐条裁决表（迁 / 留，含等值证据 runId）

**probe runId**：`wi25-computed-probe-2026-12-20T05-42-24-204Z`（真实 Chrome headless CDP + fresh playground dev server :5174 本会话实例；30 比较 = 15 pair × light/dark；**0 差异**；非空验证：临时 fixture `wi25-probe-fixture.ts` 使迁移前后双侧类同时进 Tailwind 编译图，旧类 computed 60px/40px/… 非回退值——fixture 与 main.tsx 临时 import 已在 probe 后移除，工作树零残留）。sourceHash：`a3275ecf8`（pre）/ working tree（post）。hover 采样（WI22 教训）：逐 surface 核对——本 WI 迁移位无一参与 hover-coupled 选择器（kanban 仅 drag-handle hover，calendar 时间冲突点为静态 span），light/dark 双档采样已覆盖。

### B2 迁移（12 条，named utility 整数档位 computed 等值）

| token          | →          | 文件（处数）                                                                                          | 等值证据                                 |
| -------------- | ---------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `min-h-[60px]` | `min-h-15` | flux-renderers-ai/ai-bubble/user-edit.tsx (1)、flux-renderers-scheduling/kanban/kanban-column.tsx (2) | probe min-height 60px = 60px，light+dark |
| `min-h-[40px]` | `min-h-10` | flux-renderers-ai/ai-sender.tsx (2)、rich-text/tiptap-sender-surface.tsx (1)                          | 40px = 40px                              |
| `min-h-[20px]` | `min-h-5`  | apps/playground/src/pages/three-canvas-demo.tsx (1)                                                   | 20px = 20px                              |
| `min-h-[52px]` | `min-h-13` | flow-designer-renderers/designer-toolbar.tsx (1)                                                      | 52px = 52px                              |
| `min-h-[44px]` | `min-h-11` | report-designer-renderers/report-designer-toolbar.tsx (1)                                             | 44px = 44px                              |
| `py-[4px]`     | `py-1`     | flow-designer-renderers/dingflow/dingflow-theme.ts (1)                                                | padding-top/bottom 4px = 4px             |
| `h-[60px]`     | `h-15`     | flux-test-server/src/console/history.tsx (1；console 自有 tailwind 构建管线覆盖)                      | height 60px = 60px                       |
| `gap-[2px]`    | `gap-0.5`  | word-editor-renderers/dialogs/code-dialog.tsx (1)                                                     | gap 2px = 2px                            |

B2 迁移判据说明：仅取 spacing 家族、值命中整数 4px 档位（`N*4px`，N 整数）且 ≤64px 的小控件 spacing——与计划两处明示（`gap-[16px]→gap-4` 允许；`gap-[18px]`、`w-[240px]` 明示不迁）一致的保守线。**记录在案的 live 事实**：Tailwind v4 动态 spacing 使 `w-[240px]`→`w-60`（=15rem=240px）等大宽度档也存在技术等价；按计划明示的非迁移名单执行 keep，判据线（≤64px 小控件 spacing vs 一次性设计宽度）移交 WI26 裁决是否放宽。

### 别名（stack-_/hstack-_）档位迁移：0 条

逐条核对 gap 家族全部 8 个任意值：`gap-[18px]`（计划明示不迁）、`gap-[2px]`（走 named 迁移）、其余 6 个为 `gap-[var(--*)]`（B1）。全树无"flex 容器 gap 命中 4/8/12/16/24px 档位的任意值"位；别名是整组 flex 容器替换而非 drop-in gap 替换，本 WI 无合规别名迁移位。

### B1 迁移（9 条，@theme 39-key 已映射 named utility，metric 中性）

| token                                    | →                         | 文件（处数）                                                 | 等值证据                                                                                                               |
| ---------------------------------------- | ------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `bg-[var(--color-destructive)]`          | `bg-destructive`          | calendar-event-block.tsx (2)                                 | background-color rgb(197,17,17) light / rgb(242,105,105) dark 相等                                                     |
| `border-[var(--color-background)]`       | `border-background`       | calendar-event-block.tsx (2)、kanban-card-tags.tsx (1)       | border-color 相等（light rgb(255,255,255)；dark 经 probe 定位确认 `--color-background` = hsl(var(--background)) 同链） |
| `bg-[var(--color-muted)]`                | `bg-muted`                | calendar-month-view.tsx (1)、calendar-week-grid-view.tsx (1) | 相等（dark rgb(31,42,61)）                                                                                             |
| `bg-[var(--color-primary)]`              | `bg-primary`              | calendar-week-grid-view.tsx (1)                              | 相等（dark rgb(14,101,241)）                                                                                           |
| `text-[var(--color-primary-foreground)]` | `text-primary-foreground` | calendar-week-grid-view.tsx (1)                              | color rgb(255,255,255) 双档相等                                                                                        |

### C 迁移：0 条（不新建全局 token；theme-tokens 无语义等价）

C 类 304 全部登记：295 条 page-schemas JSON hex（(D) 类页面冻结）；8 条 scada/three demo（`bg-[#0b1220]`×6、`text-[#e6ecf3]`×2，(E) 类 demo 内容值）。**dual-metric 记录**：`literalColorTokens` 迁移前后均 2496，零移动——C 类零迁移的直接结果；WI24 冻结的 2496 裁决边界零波及（无翻案、无双 metric 变化需 note）。

### Phase 4 `@layer base` 提升逐组裁决（0 提升，全部三条件核验后留置）

| 组                                              | 规模                                | (1) 包内≥3 同值同角色     | (2) 逐位 probe 不变 | (3) theme-tunable baseline 而非消费位特例                                                                                                                   | 裁决                                              |
| ----------------------------------------------- | ----------------------------------- | ------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| form-advanced condition-builder `min-w-[100px]` | 5（field-select 1 + value-input 4） | ✓                         | 可做                | ✗ —— 条件输入控件最小宽度是 widget 内部密度设计（类 C 豁免面），非包级 theme baseline；base 化即隐藏默认，违反"author 不可见的 implicit layout"反面条款精神 | **留置登记**                                      |
| playground `mb-[18px]` demo 标题节奏            | 20（跨 20 个 demo 页面）            | ✓（apps/playground 单包） | 可做（20 面）       | ✗ —— demo 页 section 标题间距是内容值（类 E），非 theme baseline                                                                                            | **留置登记**                                      |
| flux-renderers-ai `min-h-[40px]` sender 密度    | 3                                   | ✓                         | 已随 named 迁移消解 | ✗（组件特例）                                                                                                                                               | named 迁移后不再是任意值重复；**无 Phase 4 标的** |
| kanban `min-h-[60px]` ×2                        | 2                                   | ✗ <3                      | —                   | —                                                                                                                                                           | named 迁移；**无标的**                            |

单包 2 处/跨包同值组：无满足三条件的组；跨包共享同值（如 `min-w-[168px]` industrial/page-designer 各 1）不构成单包提升标的，别名扩档议题按计划移交 WI26（只记录，不动）。

## §4 剩余终表（family × count × 类别，WI26 终局门禁直接输入）

迁移后 live：`arbitraryUtilityTokens` **1841**（A 330 / B1 547 / B2 303 / C 304 / D 357；reconciled 1841=1841）。与 WI24 审计 §4 交叉引用：C 类 304 与 literalColorTokens 2496 的双重计数面对齐——C 类全部落 (D)/(E) 永久豁免，与 WI24 (c)/(d) 同边界。

| family                                                 | count | 主类别         | 永久豁免 vs 债务                                                                       |
| ------------------------------------------------------ | ----- | -------------- | -------------------------------------------------------------------------------------- |
| `text-[…]`（含 hex ~135、字号 ~200、var() ~104、其他） | 768   | A/B/C/D/E 混合 | hex→(D)/(E) 永久；字号/表情值→(C)/(E) 永久；var()→(B) 永久（named 化为 WI26 可选优化） |
| 裸结构变体 `[…]`                                       | 124   | A              | 永久豁免                                                                               |
| data/aria/has/peer/in variant predicates               | ~206  | A              | 永久豁免                                                                               |
| `bg-[…]`                                               | 140   | B1 主体 + C 8  | var()→(B)；hex 8→(E)                                                                   |
| `border-[…]`                                           | 129   | B1 主体        | (B)                                                                                    |
| `tracking-[…]`                                         | 70    | E              | 永久（一次性字距设计值）                                                               |
| `max-w-[…]`                                            | 47    | C/E            | 永久                                                                                   |
| `rounded-[…]`                                          | 39    | C/D            | 永久（radius 映射 --radius 公式，非 literal 档）                                       |
| `min-w-[…]`                                            | 35    | C/D            | 永久                                                                                   |
| `transition-[…]`                                       | 29    | C              | 永久                                                                                   |
| `w-[…]`/`h-[…]`                                        | 52    | C/D/E          | 永久（≤64px 整数档已迁毕）                                                             |
| `shadow-[…]` 非 var                                    | ~5    | E              | 永久                                                                                   |
| `min-h-[…]`                                            | 11    | C/D            | 永久（整数档已迁毕）                                                                   |
| `mb-[…]`                                               | 20    | E              | 永久（demo 内容值，Phase 4 已裁）                                                      |
| `max-h-[…]`/`mt-[…]`/`grid-cols-[…]`/`z-[…]`/其余零散  | ~90   | C/E            | 永久                                                                                   |

**WI26 判读**：剩余 1841 中，(A)+(B)+(C)+(D) 为主体且为永久豁免；真正的"债务候选"仅剩 (E) 中未来若扩档/新建 token 可收敛的一次性值（`gap-[18px]` 族、`w-[240px]` 族、`tracking-*` 等）——量级与 WI24 "诚实可迁移 2.5%" 同构，本 WI 后无已知零风险免费收敛面。

## §5 与计划期望值的 deviation

1. **A/D 起草计数偏差**（A 322→330、D 360→357、B1 552→556、B2 324→315）：语句级重算修正起草启发式；五类质量未变，非 falsification。计划 §Current Baseline 数字全部标注 superseded。
2. **M = 21**（预期区间 −10 ~ −60 内）：B2 保守判据线（整数 4px 档 ≤64px）+ C 零等价 token + 别名零合规位所致；冻结区间 [1841, 1862]，实测 1841 = 区间下界（= 1862−M，每条迁移全部落地、零回退）。
3. **`w-[240px]` 技术等价事实**：live Tailwind v4 动态 scale 下 `w-60` 与 `w-[240px]` computed 等值，与计划"无 named 等价则不迁"的起草前提不符；按计划明示名单执行 keep 并记录，判据线移交 WI26（Deferred §1 同族）。
4. **probe 险情记录（方法论）**：首次 probe 打到并发会话在 :5173 的**另一 worktree** dev server（旧类 60px/新类 0px 的假 diff）；改用本会话 :5174 实例后得到真值。教训：computed probe 必须锚定本 worktree 自己拉起的 dev server 实例与端口。
5. **literalColorTokens 零移动**（2496 → 2496）：C 类零迁移的自然结果；Phase 6 冻结 note 按计划条款说明双 metric。

## §6 人类走查材料（非判据）

迁移面均为 value-level 等值替换（12 B2 + 9 B1，14 文件），无布局/色彩变化；走查建议以受影响 surface 的既有 visual spec 复核（`--visual compare` 既有 spec 面向 replica 页面，本 WI 迁移位不在任何 replica skin CSS/像素 tag 直接覆盖面；判据以 §3 probe + Phase 6 ratchet/门禁为准）。逐 pair light/dark computed 矩阵见 `_tmp/wi25/probe-final2.json`（关闭前随 `_tmp/wi25/` 删除；重录方法：`_tmp/wi25/computed-probe.mjs` 逻辑已在本快照 §3 描述，可在任意 worktree 复现）。
