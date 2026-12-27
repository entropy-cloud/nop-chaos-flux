# Deep Audit 2026-12-27 · 架构合规（ARCH 轮）

> Status: final
> Date: 2026-12-27
> Method: 独立 fresh 子代理双层审计（A. wave-2 delta 层逐文件核读 + B. 全仓契约 fresh 巡检）+ 只读门禁实跑 20 项 + scanner 基线对账
> 范围：交付提交 `029884dc6`（父 `bc4c0610f`，payload 87 文件与 plan `docs/plans/2026-12-26-code-health-wave-2-plan.md` Verification 区 paths 清单逐项吻合）全量 delta；AGENTS.md MANDATORY 四节（RendererComponentProps / hooks 表 / styling 规则 / react19）+ 包结构约定对 `packages/flux-renderers-*/src`、`packages/flux-react/src`、designer/renderer 家族的全量 grep 与抽样读码
> 准绳 owner docs：`styling-system.md` / `renderer-markers-and-selectors.md` / `flux-runtime-module-boundaries.md` / `renderer-env.md`（INV-1/§9）/ `theme-compatibility.md`（§2a）/ `word-editor/design.md` / `flux-core.md` + `docs/lessons/42`
> 去重声明：本轮不重复上报 ARCH-01/02/03（已修，本轮验证其修复保持）；不重复已登记红（playground vite.config.ts TS5097 ×2、crud-selection-parity 1 例、ui-consistency 豁免注册表在册豁免、graph xyflow store 等既往已裁定面）；CSS 轮（post-terminal-remediation plan）所有面零触碰零重报。发现编号自 ARCH-04 起延续。

## 0. 基线对账（scanner 实测 vs 登记）

本轮只读实跑（全部 exit 0，工作树 clean，HEAD = `029884dc6`）：

| 门禁 / scanner                                     | 实测                                                                               | 登记（`scripts/baselines/scanner-baselines.json`） | 结论 |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------- | ---- |
| `check-scanner-baselines`（14 scanner 聚合）       | within baseline                                                                    | 14 项现值                                          | ✓    |
| `find-renderer-browser-io`（PU-01 扩面后新包集合） | "No direct browser IO in renderer packages"                                        | exit 0（wave-2 终态）                              | ✓    |
| `find-missing-renderer-markers`                    | 8                                                                                  | 8                                                  | ✓    |
| `find-styling-suspects`                            | 191                                                                                | 191                                                | ✓    |
| `find-react19-optimization-candidates`             | 617                                                                                | 617                                                | ✓    |
| `find-as-any-casts`                                | 30                                                                                 | 30                                                 | ✓    |
| `check-duplicates`                                 | 567 clones / 2.27%                                                                 | 567（threshold 3%）                                | ✓    |
| `find-ui-consistency-gaps`                         | "No new unregistered"（raw-control 全部在册豁免）                                  | exit 0                                             | ✓    |
| `check-renderer-definition-fields-only`            | slots-only guard passed                                                            | exit 0                                             | ✓    |
| `check-renderer-definition-metadata`               | missing 0 / duplicates 0                                                           | exit 0                                             | ✓    |
| `check-workspace-manifest-deps`                    | 全部 manifest 声明一致、零跨包相对 src import                                      | exit 0                                             | ✓    |
| `check-owner-doc-semantics`                        | module-boundaries 10 注册面 + 30 symbol anchor 全符                                | exit 0                                             | ✓    |
| `check-active-doc-code-anchors`                    | 387 active docs / 1 whitelisted residual                                           | exit 0                                             | ✓    |
| `check-style-system-ratchet`                       | `136/18/27/1841/2484/0/0` 精确吻合                                                 | 终态冻结值                                         | ✓    |
| `check-print-diagnostic-locales`（wave-2 新门禁）  | 17 codes × 2 locale 双向对账                                                       | exit 0                                             | ✓    |
| `check-i18n-keys`                                  | pass                                                                               | exit 0                                             | ✓    |
| `find-event-dispatch-without-ctx`                  | 零命中（allowlist 0）                                                              | exit 0                                             | ✓    |
| `check-react19`（legacy API）                      | 零违规（唯一报告项为门禁自持红路探针 `__p767_react19_red_path.mjs`，门禁自身判绿） | exit 0                                             | ✓    |
| `check-widget-vocabulary`                          | ok（16 options / 13 valid）                                                        | exit 0                                             | ✓    |

react19 登记值核对：任务书所述「登记 617」与 `scanner-baselines.json:78` 现值一致（wave-2 已从 620 收缩至 617 并落注记）；本轮实测 617 = 617，零漂移。markers 承载 GV-3 满足保持经 `marker-rules.mjs` 任意 `nop-` 前缀 literal 匹配确认（改名后 8=8，基线数据未编辑，与 plan 执行注记一致）。

## 1. 发现总账（本轮 4 条：High 0 / Medium 1 / Low 2 / Info 1）

### ARCH-04（Medium）markers doc 新登记 guardrail 短语与 live 逐实例 `<style>` 发射面（ui ChartStyle）存在字面冲突

- **违反的规则**：`docs/architecture/renderer-markers-and-selectors.md:349`（§Additional package-CSS guardrails，wave-2 ARCH-02 登记）末句 "Per-instance inline `<style>` emission is banned."
- **证据（file:line + 机制）**：`packages/ui/src/components/ui/chart.tsx:126-155` `ChartStyle` 组件——每个 `ChartContainer` 实例在 `:113` 渲染一个专属 `<style dangerouslySetInnerHTML>` 元素（React JSX 树内、随实例卸载移除），选择器锚定 `[data-chart=<id>]`，内容为该实例 `config` 派生的 `--color-<key>` CSS 自定义属性（light/dark 双主题前缀块）。config 含 color/theme 时即为逐实例发射（内容随实例不同，无法去重）。该组件在渲染器路径上被消费：`packages/flux-renderers-data/src/chart-renderer.tsx`（schema `chart` 渲染器 → ui ChartContainer）与 `packages/word-editor-renderers/src/dialogs/chart-dialog.tsx`。这正是 guardrail 所禁形态的原样（ARCH-02 修复前的 ColorizeView 即 JSX 逐实例 `<style>{cssRules}</style>`）；且该门禁只扫 `.css` 文件、对 JSX 注入不可见（ARCH-02 原发现已指明），故无门禁拦截。
- **性质判定**：非结构性违规——与 ARCH-02 的 lezer **框架自有**高亮规则不同，ChartStyle 载荷是**消费方 config 显式声明的逐实例颜色值**（shadcn 上游原样模式，实质等价于 inline style attribute 携带 CSS 变量的多主题扩展，而 schema 显式值按 `styling-system.md` §Exception 明确合法；去重在此不适用也不必要）。缺口在**契约文本精度**：guardrail 短语无范围限定词，字面读将 ui ChartStyle 判死，下一个 grep `<style>` 的人会得到矛盾结论。与 ARCH-01/02 同类（「owner doc 契约 vs live 基线」缺口），故评 Medium。
- **修复建议**：在 `:349` 同一 bullet 内补范围 carve-out（一行即可）：禁令针对**框架自有样式规则的运行期投递**（lezer highlight、包级 CSS 基线）；**消费方 config 键控的逐实例 CSS 自定义属性、锚定实例自身 `data-*` 属性、由 React 生命周期持有**的形态为 sanctioned family（与 inline style attribute 同族），并以 `chart.tsx` ChartStyle 为例证登记。无需改码。
- **路由**：markers doc owner（文档一行修订；如需判别测试可挂 `packages/ui` 既有契约套件，非必须）。

### ARCH-05（Low）`renderer-env.md` §9 B档机制枚举在 PU-01 后变为非穷尽，与 `word-editor/design.md` 的 defer 声明形成轻度失真

- **违反的规则**：owner doc 一致性——`docs/architecture/renderer-env.md:347`（§9 本地持久化 B档）："当前由 host 经 `xui:imports` 注入 storage adapter（B 档）；不扩 env"。
- **证据（file:line + 机制）**：wave-2 PU-01 为 word-editor 家族落地的注入机制是**包内模块级 setter 槽位**而非 `xui:imports`：`packages/word-editor-core/src/document-io.ts:44` `setDocumentStorage(adapter | null)` + `:100` `getStorage()` 纯读槽位，宿主接线在 `apps/playground/src/pages/word-editor-page.tsx:15-20`（模块级惰性委托 adapter）。同时 `docs/architecture/word-editor/design.md:204` 显式声明 "defers to that doc（renderer-env.md §9）as the storage-protocol owner"，而 §9 只枚举了 `xui:imports` 一种机制。AI 家族确走 xui:imports/prop 解析路（`packages/flux-renderers-ai/src/adapters/ai-conversation-controller.ts:14` "typically resolved from an `xui:imports`"），故 §9 对 AI 族仍准确，但对 word-editor 族已不准确。教义层（host 注入 adapter、不扩 env、INV-1 合规）两边一致，失真仅在机制枚举。
- **修复建议**：§9:347 补一枚举子句：「机制二：包内注入槽位（如 word-editor-core `setDocumentStorage`，宿主 app 接线，PU-01 终选案）」；或在 design.md defer 句中注明「§9 枚举 xui:imports 机制，本家族经包内 setter 槽位实现同一 B档教义」。
- **路由**：renderer-env.md owner（一行文档修订）。

### ARCH-06（Low）INV-1 门禁扩面清单漏掉 print 家族（`flux-print-core` + `flux-print-renderers` 均不在扫描集），与 lesson 42 原则存在前瞻性盲区

- **违反的规则**：`docs/lessons/42-renderer-io-gate-scope-must-include-core-delegation-packages.md`——"renderer 面门禁的包集合须覆盖被委托的 `*-core` 包"。
- **证据（file:line + 机制）**：`scripts/audit/find-renderer-browser-io.mjs:152` 扩面正则覆盖 word-editor/flow-designer/spreadsheet/report-designer/page-designer/editor 六个 `*-core` + 四个 designer-renderers + word-editor-renderers + `flux-renderers-*` 前缀族；`flux-print-core`（`flux-print-renderers` 的被委托核，计划执行注记自述「flux-print-core 等非列名 core 不扩」）与 `flux-print-renderers`（无任何规则命中路径）均不在集合内。本轮以现行 10 条 RULE 全模式 grep 实测两包产品码（`packages/flux-print-core/src` + `packages/flux-print-renderers/src`，剔测试）：**零命中**（print-core 现有的 `document.createElementNS/createElement/document.body.appendChild`（barcode.ts:14 / export-pdf.ts:15,18）属 DOM 挂载族，不在门禁 10 规则的 IO 面）。故为**纯前瞻盲区**（正是 lesson 42 针对的场景形态：被委托 core 未来引入 fetch/storage 直呼时门禁不报），非现行漏报。
- **修复建议**：将 `flux-print-core`（以及 `flux-print-renderers` 本体，与其它 designer-renderers 同族对齐）加入 `:152` 正则 + `scripts/__tests__/find-renderer-browser-io.test.ts` 各补一 fixture 用例；按 PU-01 先例 dry 试跑后裁决（本轮预检已证零现行命中，落地零豁免成本）。
- **路由**：scripts browser-io 门禁 owner（followup 级；wave-2 扩面清单为协调者列名的有意裁决，故不追溯为 wave-2 缺陷，仅登记盲区）。

### ARCH-INFO-1（Info）`code-editor-renderer.tsx` ColorizeView 容器 inline 字面 chrome 与 theme-compatibility §2a「稳定 chrome 必须 token 化」契约的新增反例观察

- **证据**：`packages/flux-code-editor/src/code-editor-renderer.tsx:253-262`——ColorizeView 以 inline literal 传 `style={{ margin: 0, padding: '8px 12px', fontFamily: "'JetBrains Mono', …", fontSize: '13px' }}`（色值已于 plan 500 R2-4 改派共享 token，:408 登记；余下为几何/字体字面）。契约文本：`docs/architecture/theme-compatibility.md:450-458`（post-terminal C1③ 新增）"stable chrome must be written as a token-consumption inline … never a literal … Anything outside these categories that is written inline **and needs host theming** is a defect"。
- **判定与路由**：不计为本轮新发现——①该代码先于 wave-2（不在 delta 内）；②inline-style chrome tokenization 域归 CSS 轮（post-terminal-remediation plan）所有，本轮零触碰零重报；③字面项是否「需要 host theming」存在解释空间（colorize 预览面为 editorTheme 自控的固定等宽显示常数，同 §2a 既列「chart heights」显示常数豁免族）。仅作观察登记：若未来该面需要宿主字体/密度主题化，按 C1 手法 token 化（`--nop-code-editor-<prop>` 族）。
- **路由**：styling/theme-compat owner（随 post-terminal plan 后续轮处置）。

## 2. 已核干净面（负面结论，均经本轮实跑/实读）

- **A. ARCH-01 BEM 清零保持**：产品码 `nop-[a-z]*__` grep（`packages/*/src apps/*/src`，剔测试）= 0；唯一命中为四个契约测试内的 `toBeNull` **负向断言**与一条 C-06 历史注释（合法）。四处改名承载在新位（`table-body-row-rendering.tsx:272` `nop-table-row`、`table-cell-chrome.tsx:46` `nop-table-cell-chrome`、`table-column-settings.tsx:238` `nop-table-column-settings`、`input-table-row.tsx:214` `nop-input-table-row`）；`--` modifier 形态全仓亦零命中。无新 BEM 引入。
- **B. ARCH-02 单例契约保持**：`colorize.tsx:73-107` 内容键控 Map 单例 + djb2 短键 `data-colorize-rules` + SSR guard + `isConnected` 自愈 + 单调不摘除，与 markers doc :349 登记裁定逐点吻合；消费方 `markdown-code-highlight.tsx`（content，LazyColorizeView）与 `code-editor-renderer.tsx:253` 均无逐实例 style 回潮。全仓 `<style>` 注入面盘点 5 处全判定：colorize（已裁定单例）/ nop-debugger styles.ts:12（在册 live baseline）/ flux-print-core render-html.ts:168（**生成的导出 HTML 文档模板**，非 app DOM 注入）/ flux-test-server ×2（私有测试基建）。
- **C. SD-03 落点守界**：`use-item-scope-binding.ts` 落 data 包与 `item-scope.ts` adapter 同居；内部仅用标准 hooks（`useRenderScope`）+ data 本地 `createItemScopeOn`，无 flux-runtime 深路径、无 store 直呼；content 侧 `cards-renderer.tsx:13` 单符号 barrel 消费且 accept-and-annotate 注记在位（照 table-cell-chrome 形态）；`list-item-view.tsx:5,91` 双侧消费；`content/package.json` workspace 依赖一行；`flux-runtime-module-boundaries.md:487` 边登记在稿；reactive 读走标准 `useScopeSelector`（cards-renderer.tsx:227 / list-renderer.tsx:162）。
- **D. PU-01 注入链守 INV-1**：core 零 `localStorage` 直呼（全部经 `getStorage()?.`，:407/:431/:476/:480/:533）；宿主 app 惰性 adapter 接线；word-editor-renderers 零 storage 直呼（`window.__NOP_WORD_EDITOR_PROBE__` 为测试句柄族、`document.addEventListener` 为快捷键事件接线，均非门禁 IO 面）；扩面后 `find-renderer-browser-io` 实跑 exit 0；`word-editor/design.md:204` 契约文本与 live 逐点吻合（fallback null/[]、throw `SaveDocumentError` 两 code、host 接线位、AI 先例引用）。
- **E. store 直呼 sweep（全 renderer 家族 + flux-react）**：`zustand` 引用仅 5 文件，逐一判定非 flux scope/form store——`flux-renderers-graph/graph-renderer.tsx` + `graph-store.ts`（xyflow 第三方引擎 store，既往已裁定、followups-WI4 登记）；`flux-renderers-scheduling/gantt/gantt-store.ts`（组件本地 vanilla 视图状态，既往已裁定）；`barcode-input/utils/barcode-queue-utils.ts:1,10`（`createBarcodeQueueStore()` 工厂产组件本地 vanilla store——AGENTS 明示 zustand vanilla 为仓内 blessed 状态管理形态，非违规）；`page-designer-renderers/use-designer-session.ts`（designer 工具会话状态，`useSyncExternalStore` 订阅纪律）。`createFormStore/createScopeStore` 等框架 store 在 renderers 产品码零直呼。
- **F. ad-hoc createContext**：渲染器产品码仍仅 2 处既往已裁定位（`ai-chat-context.tsx:166`、`use-row-quick-edit-draft.tsx:31`），零新增。
- **G. 深路径 import**：`@nop-chaos/{flux-core,flux-runtime,flux-react}/src/` 深路径 import 全仓产品码 0（唯一命中为 page-designer-core 注释文本）。
- **H. layout 渲染器视觉类**：`container/flex/page` 零硬编码 `gap-N/p-N/items-/justify-`；`grid-renderer.tsx:110` 仅 `nop-grid` marker + schema 派生 `gapResult.className` + `meta.className`（semantic props explicit 豁免族，合法）。
- **I. ARCH-03 修复保持且无新违例**：五槽位直透在位（`input-choice-renderers.tsx:98,117,118,123`、`button-group-select-renderer.tsx:36`）；全仓残余 `Boolean(props.props…)` 仅 `tree-control-pipeline.tsx:114,115` 两处，实读为 `searchSource`/`childrenSource` **source 对象存在性判断**（既往裁定不属 boolean-like，不违规）；同文件 `searchable === true` 为严格比较，契约正确。
- **J. 包边界依赖方向**：核心链 `flux-core`(0 deps) → formula → compiler(+formula) → action-core(**仅 core**，无 compiler 直依——注入契约成立) → runtime(+action-core/compiler/i18n) → react(+runtime/ui) 零反向边；content→data 单 hook 新边经 manifest 声明（workspace:\*）+ gate 绿 + owner doc 登记；`check:workspace-manifest-deps` 实跑绿。
- **K. 导出面纪律**：wave-2 五处 barrel diff（flux-core +hasOwnSegments/+computeAlignmentSnap 族、basic +useCopyFeedback 族、data +useItemScopeBinding 族、word-editor-core +setDocumentStorage 族）全部为计划列名符号；ui barrel 零触碰。
- **L. owner doc 锚点 7 处与 live 一致**：markers doc :349（ARCH-02 裁定）；module-boundaries :487（content→data 边）且 `check:owner-doc-semantics` 实跑绿；flux-core.md :527（hasOwnSegments）/:530（computeAlignmentSnap）证据链；word-editor/design.md :204（PU-01 改写）；renderer-env.md :347（B档在稿，枚举缺口见 ARCH-05）；quick-reference :169（PU-05 Event payload conventions）；e2e-test-diagnostic-guide :39（PU-06 Console tag grammar）。PU-05 文法与 live 例证吻合（cards-renderer `type: 'cards:item-click'` namespaced 形态）。
- **M. ThemeProvider / CSS-in-JS**：全仓产品码零命中。
- **N. react19 面**：617 = 617 零新增；wave-2 两个新 hook（`use-copy-feedback.ts`：timer 外部同步 effect + 卸载清理；`use-item-scope-binding.ts`：merge/release 双 effect 为 scope 外部同步非 state 镜像）均非 derived-state-mirror 形态；`check:react19` legacy API 零违规。
- **O. raw-control**：`find-ui-consistency-gaps` 实跑 "No new unregistered"，全部 raw-control-element 命中均在册豁免（已登记红，不重复上报）。
- **P. SD-04/SLOT_LOCALS_KEY/stable-shape**：两薄壳消费在位（use-alignment-guides.ts:3,43 / transform-snap.ts:12-15,38-39，阈值 6/8 原位保留）；`SLOT_LOCALS_KEY` 经 slot-frame.ts:4 改引（值不变）；`stable-shape.ts` 为 state-kernel 包内私有（仅 locals.ts:26 / projected-scope.ts:17 引用，flux-runtime barrel 零导出）。
- **Q. definition 契约**：`check-renderer-definition-fields-only` / `check-renderer-definition-metadata` 实跑双绿（gantt `category: 'scheduling'` :12 在位，第 4 点同族对齐）；XUI_VERSION_KEY/XUI_SID_KEY 常量在 `xui-schema-keys.ts:7,9`。
- **R. wave-2 新门禁自证**：`check-print-diagnostic-locales`（17 codes 双向对账）与 `find-renderer-browser-io` 扩面（regex :152 六 core + 门禁测试同步）实跑绿。

## 3. 与既往轮的关系

- **对 ARCH-01/02/03（2026-12-25 轮）的关闭验证**：三条全部在本轮 delta 层验证修复保持（§2.A/B/I）——BEM 四处改名（含 live grep 追认的第 4 处 `nop-input-table__row`，上轮审计确有漏计，wave-2 已在执行注记中追认）、colorize 单例化 + markers doc 登记裁定 + 判别测试、Boolean() 五槽位直透。上轮轮的「已核干净面」A–I 各线本轮全部重验保持，仅 E 线新增两处 zustand 引用位（barcode-queue-utils / use-designer-session）经实读判定为既有合法家族（AGENTS vanilla store 形态 / designer 工具层），非回归。
- **对 wave-2（`029884dc6`）的 delta 审计结论**：24 条修复的 ARCH 相关子集（ARCH-01/02/03、SD-03/04/07/08/09、PU-01/02/04、SD-02 边界面）落地形态与 plan 执行注记逐点一致，未发现虚报；执行期两处披露（PU-01 接线落点偏差落 host app、ARCH-01 第 4 处追认）经独立复核成立且处置正确。delta 层产出两条新发现（ARCH-05 文档枚举失真、ARCH-06 门禁盲区）均为 wave-2 落地的**次生文档/门禁精度缺口**，非行为缺陷。
- **不重复面**：CSS 轮（post-terminal-remediation）A1–D2 全部（含 inline-style chrome tokenization 域，本轮仅 Info 级观察路由）；SD/PERF/PU 三轮各自的非 ARCH 发现；followups-WI6 / FW-6 / fwp1 归属面；已登记红三类（TS5097 ×2 / crud-selection-parity / ui-consistency 在册豁免）。
- **累计 ARCH 维度态势**：四轮累计（12-25 ARCH 轮 3 条 → 本轮 4 条）无 High 级结构违规记录在案；两条 Medium（ARCH-01/02）已闭合，本轮新增 Medium 一条为纯文档精度缺口（一行修订可闭合）。
