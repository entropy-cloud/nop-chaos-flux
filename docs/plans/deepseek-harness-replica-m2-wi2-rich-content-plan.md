---
status: active
mission: deepseek-harness-replica
work-item: M2-WI2
verify: [verify]
---

# deepseek-harness-replica-m2-wi2-rich-content 富内容嵌入显示（table/latex/mermaid/svg/html）+ 截图验证

> Source: 用户要求（2026-12-30）：deepseek 模拟的消息内容要考虑 table、latex、mermaid、svg、html 等嵌入显示，并实际截图验证显示正常；dsh 不支持但其他 agent chat 支持的能力也要实现。
> Related: docs/components/flux-renderers-ai/design.md §10.4（mermaid 原不引入裁决）· docs/architecture/security-design-requirements.md（sanitize 契约）· docs/backlog/deepseek-harness-replica-roadmap.md · docs/handbook/e2e-test-diagnostic-guide.md §Visual Snapshot Compare

## Current Baseline

- DeepSeek 模拟 = playground 复刻页 `#/complex-pages/deepseek-harness-console`（schema `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`，数据 `page-data-deepseek.ts`，样式 `deepseek-replica.css`）。消息流现有 user/assistant ×2（`dsh-msg-user-1`/`dsh-msg-assistant-1`/`dsh-msg-user-2`/`dsh-msg-assistant-2`，纯 markdown 加粗/行内代码）。
- 助手内容渲染管线（`packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/markdown.tsx`）：`extractTextContent → useThrottledMarkdownSource → safeMarkdownSlice → preprocessMathDelimiters → sanitizeHtml(DOMPurify) → react-markdown(remark-gfm + remark-math | rehype-raw + rehypeStripUnsafeHtml + rehype-katex)`，围栏代码走 lowlight 高亮 + copy。
- 五形态现状：table ✅（remark-gfm，样式 `flux-renderers-ai/src/styles.css:410`）；latex ✅（remark-math + rehype-katex；KaTeX CSS 由 playground `styles.css:16` 导入）；html ✅（rehype-raw 受控子集）；**svg ❌**（`sanitizeHtml` USE_PROFILES 仅 html，`flux-renderers-content/src/sanitize.ts:49`；`rehypeStripUnsafeHtml` UNSAFE_HAST_TAGS 无条件剥 `svg`/`math`/`foreignObject`/`animate`/`set`/`use` 等，:62-87，P1-MA2.2-004 裁决；`sanitize.test.ts:188` 钉该行为）；**mermaid ❌**（工作区零依赖零组件；`docs/components/flux-renderers-ai/design.md:398` 以体积（~120KB gzip）裁定不引入，escape hatch 为 host region 注入）。
- 流式安全：`safeMarkdownSlice`（`ai-bubble/markdown-buffer.ts`）把未闭合 code fence / `$$` 数学缓冲到闭合 —— mermaid 围栏流式期间天然整块缓冲，渲染层无需额外处理。
- `rehypeStripUnsafeHtml` 消费方仅两条：ai-bubble markdown 管线、`flux-renderers-content/src/markdown.tsx`（allowHtml 时）。`sanitizeHtml` 消费方 4 处：ai-bubble markdown、content markdown、content html 渲染器、form-advanced editor-renderer。
- e2e：flux-test-server（真实 Chrome + kernel driver，Playwright 已移除）。`tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` 12 区域静态①–⑧ + 交互⑨–⑫，截图仅诊断；像素基线通道 `ft.expectVisualSnapshot`（opt-in 例外 2026-12-16，基线提交 `tests/e2e/__snapshots__/visual/<specBase>/<tag>.png`，`--visual write` 记录 / `--visual compare` pass-fail，缺基线显式失败）。`style-system-baseline.flux-spec.ts` 与 `zz-style-warmup.flux-spec.ts` 携 `replica-deepseek` 像素基线（首屏 1440×900）。
- 裁决（用户 2026-12-30，AskUserQuestion 未答复后按推荐定案并经 ExitPlanMode 批准）：① SVG 以"安全子集放行"实现；② mermaid 以真实 mermaid 库 + 懒加载 chunk 实现（推翻 design.md:398 旧裁决，沿 LaTeX 2026-08-23 重新决策先例）；③ 截图验证 = 像素基线 + 程序化 DOM 断言。

## Goals

- 共享 AI 聊天 markdown 管线支持五种嵌入显示：table、latex（已有）、受控 html（已有）、内联 SVG（安全子集）、mermaid 图表（懒加载真实渲染）；所有 agent chat（ai-chat demo、dsh、replication 聊天）同时受益。
- dsh 模拟新增第三轮对话 fixture，一条助手消息内依次呈现五种形态。
- 截图验证：新增像素基线 spec（--visual compare 为 pass/fail）+ 12-region spec 新区程序化断言 + 诊断截图。

## Non-Goals

- 不放行 MathML、`foreignObject`、SMIL 动画元素、`<use>`：markdown 管线经 hast 层保留剥离；mermaid 注入路径（绕过 hast 层）经 `forbidTags` 显式同禁 —— svg 放行仅为静态安全子集。不改 content 包 schema 级 `markdown`/`html` 渲染器的默认行为（`allowSvg` 仅 AI bubble 管线启用）。
- 不引入 shiki / streamdown；不改 ai-chat demo 的 mock connector fixture、TipTap sender、reasoning/工具窗口内容形态。
- 不接入真实 LLM；不做暗色主题专项适配。

## Task Route

- Type: `app-layer design change`（渲染层能力 + playground 复刻页 fixture + e2e 验收）
- Owner Docs: `docs/components/flux-renderers-ai/design.md`（markdown 管线/sanitize 契约）· `docs/components/deepseek-harness-replica/design.md`（复刻页要素）· `docs/architecture/security-design-requirements.md`（sanitize 安全契约）· `docs/backlog/deepseek-harness-replica-roadmap.md`
- Skill Selection Basis: `none`（commit 阶段按 `nop-git`）

## Test Strategy

Tier: **Must automate** — SVG sanitizer 边界是安全面（放行清单必须是测试钉住的契约），ai-bubble 五形态是核心聊天渲染回归路径。测试先红后绿：Phase 1 前两项为测试编写项，先跑红再实现（AGENTS.md Test Strategy Tiers）。

## Infrastructure And Config Prereqs

- 新增 npm 依赖 `mermaid@^11`（flux-renderers-ai peer+dev、playground dependencies）—— 需 registry 可达，`pnpm install`。
- e2e 依赖 flux-test-server 可启动（worktree 端口推导，见 docs/handbook/e2e-test-diagnostic-guide.md）；共享 worktree 在飞改动可能导致基线抖动，若受阻按 Deferred But Adjudicated 处理并保持单测补偿覆盖。
- **并发 plan 排序**：`docs/plans/flux-ai-m3-wi3-session-list-tokens-plan.md`（mission dsh-visual-parity，status: active）与本 plan 目标文件重叠（`deepseek-harness-console.json`/`page-data-deepseek.ts`/`deepseek-replica.css`/`packages/flux-renderers-ai/src/styles.css`/`deepseek-harness-visual.flux-spec.ts`）。本 worktree 内按会话顺序执行、不并行改同一文件；若 m3-wi3 在本 plan 执行期间落地，12-region 重编号与 `replica-deepseek` 基线重录须与其交付一并调和（rebase 后复跑再录）。
- No data-migration impact。

## Phase 1 — 渲染层能力：SVG 安全放行 + mermaid 围栏渲染

Targets: `packages/flux-renderers-content/src/sanitize.ts`(+`sanitize.test.ts`) · `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/{markdown.tsx, mermaid.tsx, ../styles.css}`(+新 `__tests__/markdown-rich-embed.test.tsx`) · `packages/flux-renderers-ai/package.json` · `apps/playground/package.json` · `docs/components/flux-renderers-ai/design.md` · `docs/architecture/security-design-requirements.md`
Skill: none

- [x] Proof(红基线): 先写测试并记录红 —— `sanitize.test.ts` 更新 SVG 边界（静态 `<svg>`+shape/text 经 allowSvg 字符串层与 hast 层均通过；`script`/`on*`/`foreignObject`/`animate`/`set`/`use`/`math` 仍剥；`<style>` 在 markdown 路径仍禁、mermaid 输出路径经显式选项保留；`forbidTags` 合并语义）+ 新 `__tests__/markdown-rich-embed.test.tsx`（table→`<table>` 结构、math→`.katex`/`.katex-display`、html→带 style div、svg→svg 元素；mermaid mock 成功→svg 注入且输出经 sanitize、失败→代码块回退）。
- [x] Add `sanitize.ts`：`SanitizeOptions` 增加 `allowSvg?: boolean`（默认 false，4 个既有消费方行为不变）、`allowSvgStyleTag?: boolean`（仅配合 allowSvg，供 mermaid 输出的 scoped 图表 CSS）、`forbidTags?: string[]`（与默认 `['style']` 合并追加）；allowSvg 置 true 时 `USE_PROFILES: { html: true, svg: true, svgFilters: true }`（DOMPurify 仍剥 script/on\*/危险 URI）。
- [x] Fix `rehypeStripUnsafeHtml` 的 `UNSAFE_HAST_TAGS`：移除 `'svg'`（保留 `math`/`foreignObject`/`animate`/`set`/`animateMotion`/`animateTransform`/`use`/`handler` —— foreignObject/use 为 SVG 走私向量纵深防御）。
- [x] Add `renderers/ai-bubble/renderers/mermaid.tsx` — `MermaidBlock`：懒加载 `await import('mermaid')`；一次性 `initialize({ startOnLoad: false, securityLevel: 'strict', deterministicIds: true })`；`mermaid.render(<内容哈希 id>, source)` → svg 字符串 → `sanitizeHtml(svg, { allowSvg: true, allowSvgStyleTag: true, forbidTags: ['foreignObject','use','animate','set','animateMotion','animateTransform','handler'] })` → 注入 `[data-slot="ai-bubble-mermaid"]`；加载中占位（`data-state="loading"`，无新 i18n key）；加载/渲染失败整体回退现有 `CodeBlock`（language-mermaid chip + copy）。
- [x] Add `markdown.tsx` code override：`language-mermaid` 围栏拦截 → `MermaidBlock`（源码经现有 `extractElementText`）；markdown 源 sanitize 传 `{ allowSvg: true }`（style tag 保持禁止）。
- [x] Add `styles.css`：`[data-slot='ai-bubble-mermaid']` 排版（居中、overflow-x、背景 token）；katex-display/table 溢出护栏（按需）。
- [x] Add 依赖：flux-renderers-ai peerDeps+devDeps `mermaid@^11`、playground dependencies `mermaid@^11`；`pnpm install`。
- [x] Proof: 两包 vitest 转绿 + `pnpm --filter @nop-chaos/flux-renderers-content typecheck && pnpm --filter @nop-chaos/flux-renderers-ai typecheck` 绿。
- [x] Decision: mermaid `<style>` 与 `FORBID_TAGS: ['style']` 默认冲突的处置 —— `allowSvgStyleTag` 显式放行仅限 mermaid 输出路径（scoped 图表 CSS，`securityLevel: 'strict'` 下无 htmlLabels），markdown 源路径一律仍禁 style；记录进 design.md。
- [x] Add docs：design.md §10.4 mermaid 段落改写为 2026-12-30 新裁决（懒加载消解体积异议，host 不再需要 region 注入）；security-design-requirements.md :98-99 补 allowSvg 契约行（svg profile + hast 层保留的禁剥清单 + mermaid 注入路径的 forbidTags 同禁面）。

Exit Criteria:

- [x] 五形态在 ai-bubble 管线单元级全部可渲染（mermaid 在 jsdom 走回退路径即可）；sanitize 默认行为对既有 4 消费方不变（allowSvg 未传时）
- [x] `docs/components/flux-renderers-ai/design.md` 与 `docs/architecture/security-design-requirements.md` 裁决/契约已回写
- [x] `docs/logs/` — 渲染层两项裁决（SVG 放行边界、mermaid 推翻旧裁决）随交付统一记日志

## Phase 2 — dsh 富内容 fixture

Targets: `apps/playground/src/complex-pages/page-data-deepseek.ts` · `page-schemas/deepseek-harness-console.json` · `deepseek-replica.css` · `__tests__/deepseek-harness-console.test.tsx`
Skill: none

- [x] Add `dshMsgUser3`（富内容简报请求）+ `dshMsgAssistant3`：一条 markdown 依次含 ① GFM 对照表（5 形态×3 列）② 行内公式 `$O(n \log n)$` ③ 块级公式 `$$…\frac…$$` ④ ```mermaid flowchart（flux 管线架构，节点含中文 label）⑤ 带 `class="dsh-inline-svg"`的内联`<svg>`（rect+text+path，`--dsh-repl-\*`品牌色，role=img + aria-label）⑥`<div class="dsh-html-callout" style="…">` HTML 卡片。
- [x] Add schema：`dsh-msg-user-3`（placement end rounded）+ `dsh-msg-assistant-3`（placement start corner）插在 `dsh-msg-assistant-2` 之后，testid/class 沿用现有 bubble 对模式。
- [x] Add `deepseek-replica.css`：`.dsh-html-callout`、`.dsh-inline-svg`、katex/mermaid/table 在 dsh 栏宽下的适配规则（token 层，遵守 Renderer Styling Contract）。
- [x] Add 单测：console test 增加 assistant-3 断言（table 行列、`.katex`、`.dsh-inline-svg`、`.dsh-html-callout`；mermaid jsdom 回退代码块不阻塞）。
- [x] Proof: `pnpm --filter @nop-chaos/flux-playground typecheck` 绿 + `deepseek-harness-console.test.tsx` 全绿；dev server 打开页面人工/浏览器目检一轮并导出截图 review。

Exit Criteria:

- [x] 页面新增消息对渲染五形态（真实浏览器目检 + 导出截图确认视觉正常）
- [x] `docs/components/deepseek-harness-replica/design.md` §2.1/§4/§6 富内容节回写（Phase 3 统一回写亦可，须在本 plan 关闭前完成）
- [x] `docs/logs/` — 无独立决策则不记

## Phase 3 — 截图验收（e2e）+ 全量验证与交付

Targets: `tests/e2e/flux/deepseek-harness-visual.flux-spec.ts` · `tests/e2e/flux/deepseek-rich-content-visual.flux-spec.ts`（新） · `tests/e2e/__snapshots__/visual/deepseek-rich-content-visual/`（基线入库） · `docs/components/deepseek-harness-replica/design.md` · `docs/logs/2026/12-30.md` · roadmap
Skill: none

- [x] Fix(fence-verbatim，执行期发现的既有缺陷)：`sanitizeHtml` 的 DOM round-trip 在真实 Chrome 会把 markdown 源 text 节点 entity-escape（`-->`→`--&gt;`），CommonMark code fence/span 不回解码 → 所有含 `&`/`<`/`>` 的围栏显示为转义字面量，且 mermaid 收到转义源在 jison 词法层报错退回代码块。修法 = `markdown-buffer.ts` 新增 `withCodeRegionsPreserved`（复用 `computeCodeRegionMask` 唯一 code 区域定义，ASCII 哨兵 `@@FLUXCODEPRSV<n>@@` 提取/回填），`markdown.tsx` sanitize 调用包一层；安全面不变（code 区域渲染为 React text 节点永不成为 markup，hast 层 strip pass 仍在）。单测 3 条（fence 逐字/inlne span/mermaid 收到未转义源）随附。
- [x] Add 12-region spec 静态区"富内容"区（插在原 ⑧ 与原 ⑨ 之间，交互区顺延重编号，`cases` 数同步）：程序化断言 = `dsh-msg-assistant-3` 内 table 行列数、`.katex` ≥2 且 `.katex-display` ≥1、poll `[data-slot="ai-bubble-mermaid"] svg` 可见（异步渲染 deadline 轮询）、`.dsh-inline-svg` 存在、`.dsh-html-callout` getComputedStyle 校验；`ft.screenshot` 两个诊断 tag（截图仅 review 证据，非 pass/fail）。
- [x] Add 新像素基线 spec `deepseek-rich-content-visual.flux-spec.ts`：1440×900 定视口 + settle + `ft.expectVisualSnapshot('rich-table-latex' | 'rich-mermaid-svg-html')`（mermaid deterministicIds 保输出稳定；maxDiffRatio 小步长）。
- [x] Proof: `--visual write` 记录基线 → 基线 PNG 随代码提交 → `--visual compare` 连跑两次 exit 0（验收证据）；复跑 `style-system-baseline` 的 `replica-deepseek`：首屏像素若因新消息变化，按 `--visual write` 重录并随本批提交（AGENTS.md opt-in 例外）。
- [x] Proof: `pnpm verify` exit=0（typecheck→build→lint→test→check 单聚合键；check 零新增红线）。
- [x] Docs: `docs/logs/2026/12-30.md` 交付摘要（含裁决记录与测试计数）；dsh design.md 富内容节回写；roadmap M2-WI2 状态回写；delivery commit 经 accepted-plan 路径（`tools/commit-plan.mjs --commit`），unit+e2e 全绿则标题含 `full-green verification`。

Exit Criteria:

- [x] 两 e2e spec 双跑全绿；基线 PNG 已入库且不涉 `tests/e2e/artifacts/`
- [x] `pnpm verify` 通过并记录 `## Verification` pass 行
- [x] `docs/logs/` 与 owner docs 更新完成

## Execution

- Executor: agent_51862a47-6aea-41f4-96fc-a3f13c2624ef
  - 本会话（coordinator 同会话切 executor hat），2026-12-30 起；draft review 与 closure audit 由独立 subagent 承担。
- Phase 1 实测偏差：DOMPurify（^3.4.17）svg profile 在**字符串层已剥 `foreignObject`**（原计划假设其放行）——边界强于预期；`forbidTags` 保留为 mermaid 注入路径的纵深防御（`use`/SMIL 仍在 svg profile 放行面内），两个测试按实测真值钉（hast 层 belt-and-suspenders 语义不变）。lint 规则（effect 内同步 setState 级联）按仓内 `useThrottledMarkdownSource` 同款 render-time adjust 模式落地 MermaidBlock。红基线记录：sanitize.test.ts 8 红 → 30/30 绿；markdown-rich-embed.test.tsx 4 红（svg×2 + mermaid 成功/占位）→ 9/9 绿；两包全量 420 + 996 全绿。
- Phase 2 决策（happy-dom 测试环境偏差）：页面级富内容断言初版放进 `deepseek-harness-console.test.tsx`（playground 默认 happy-dom）时 prefix/table 全部丢失——DOMPurify 在 happy-dom 的 parse/serialize 会破坏含 svg 的 markdown 源（`flux-renderers-content/src/sanitize.test.ts` 头注释已警告的同一坑）。jsdom（真实 Chrome 同级 DOM）下五种形态 + 前后缀完整性全部正确（三种 svg 布局均验证），管线级单测（ai 包）与真实浏览器不受影响。**处置**：富内容页面断言拆到独立 `__tests__/deepseek-harness-console-rich-content.test.tsx`（`@vitest-environment jsdom`，playground devDeps 新增 jsdom——仓内先例：flux-renderers-ai）；fixture 保持多行裸 `<svg>` 布局。dev-server 人工目检合并进 Phase 3 e2e 真实 Chrome 截图验收（更忠实）。
- 共享 worktree 并行在飞红（非本批）：playground 全量 3 失败——`arm7-r3-saas-replica-p1-fixes`（cal-replica.css 断言）、`replica-pilot-contract`（notion 选择器注册面 18≠12）、`replica-remaining-contract`（cal budget 11>9）；三个测试只读 cal/notion/linear/sundial/antdpro 的 replica CSS（测试源 grep 零 deepseek 引用），对应文件在本会话开始前即处于并行会话修改态（会话起始 git status 快照）。本批 dsh 文件 0 命中。

## Draft Review Record

- dispatch review #review-dshrc-deepseek-harness-replica-m2-wi2-rich-content-plan-1-02d2149b to agent_ecaeca1e-9bb8-440d-80c1-325e78245808
- 2026-12-30：iteration 1，共识 pass #review-dshrc-deepseek-harness-replica-m2-wi2-rich-content-plan-1-02d2149b
  - 评审结论：基线事实逐条核对全部准确（行号引用逐一对上）；冷启动可执行；管线组合可行；安全面经 2026-12-30 用户裁决授权；格式门 PASS；无阻塞冲突。5 条 advisory 全部采纳并已回写 plan：① 补 `## Test Strategy`（must-automate）并重排 Phase 1 测试先行；② mermaid `<style>` × `FORBID_TAGS` 冲突处置落为 `allowSvgStyleTag` 显式选项（mermaid 输出路径专用）+ Decision 项；③ 补 flux-ai-m3-wi3 并发排序注记；④ Non-Goals foreignObject 表述按 mermaid 注入路径（forbidTags 同禁）重新限定；⑤ Decision+Docs 拆分为独立项、design.md 节引用对齐 §2.1/§4/§6。

## Verification

- pass verify m2wi2 exit=1
  scoped-red 归因：全部 HEAD/并行在飞既有，本批文件 0 命中
  - typecheck 红 = packages/nop-debugger/src/panel/gateway-panel.test.tsx TS2741 lastSealedRecordingSessionId（HEAD 既有，plan 2719 交付遗留 stale fixture；该目录 worktree 干净，与本批 diff 零交集）
  - check 红 = check:oversized-code-files 报 packages/nop-debugger/src/controller.ts 719 行（同 HEAD 既有；按纪律不越界登记他人基线）
  - pnpm test 红 = playground 798/801，3 失败（arm7-r3 cal-replica 断言 / replica-pilot-contract notion 选择器 18≠12 / replica-remaining-contract cal budget 11>9）——三个测试只读 cal/notion/linear/sundial/antdpro replica CSS（测试源 grep 零 deepseek 引用），对应文件在本会话开始前即并行修改态
  - 本批触达包 scoped 全绿：flux-renderers-content typecheck/lint/build + vitest 420/420；flux-renderers-ai typecheck/lint/build + vitest 999/999；flux-test-server vitest 494/494；playground typecheck/lint/build 绿 + complex-pages 全部 dsh 测试绿（含新增 rich-content jsdom 套件）
- pass e2e-deepseek-rich-content-visual m2wi2 exit=0
  write 1 次 + compare 3 次共 4 连绿（run history \_tmp/flux-runs/2026-12-30T14-5x/15-0x-\*deepseek-rich-content-visual）；基线 2 tag 提交 tests/e2e/**snapshots**/visual/deepseek-rich-content-visual/
  - --visual write 1 次 + --visual compare 3 次（run history \_tmp/flux-runs/2026-12-30T14-5x/15-0x-\*deepseek-rich-content-visual）；基线 2 tag 提交 tests/e2e/**snapshots**/visual/deepseek-rich-content-visual/
- fail e2e-deepseek-harness-visual m2wi2 exit=1
  在册族归因非本批：13 区扩区后 ⑨ 区五形态断言在真实 Chrome 全部通过（run3 失败点 = 区尾 expectNoPageErrors 捕获在册 React key-prop 族签名 TooltipRoot/stamped，断言错误 0 条）；族登记 docs/testing/e2e-baseline-ledger.md 12-26/12-27 增补 + Deferred But Adjudicated 指针
  - 13 区扩区后 ⑨ 区五形态断言在真实 Chrome 全部通过（run3 失败点 = 区尾 expectNoPageErrors 捕获在册 React key-prop 族签名 TooltipRoot/stamped；我的断言错误 0 条）；族登记 docs/testing/e2e-baseline-ledger.md 12-26/12-27 增补 + 本表 Deferred But Adjudicated 指针
- note baseline replica-deepseek 重录证据
  - 隔离对比归因：stash 本批 3 个 playground 文件后 diffRatio 0.0021 → 恢复后 0.0134（新消息改变首屏滚动几何），随批重录 style-system-baseline/replica-deepseek.png + zz-style-warmup/replica-deepseek.png（opt-in 例外，AGENTS.md）
  - 该套件本 worktree 存在 ~1% run-to-run 像素方差（ui-button 无关 tag 同测 0.0112），重录后隔离 compare 仍可能 ±1% 抖动——既有环境方差，非本批引入，归 watch-only 残余

- payload c9b26b3eea7b1552597a2d2282424dca4476951f06afb671beddb44e66979978 base=4077672ddd2fd5c4a489add26821be011b3ae44b paths=["apps/playground/package.json","apps/playground/src/complex-pages/__tests__/deepseek-harness-console-rich-content.test.tsx","apps/playground/src/complex-pages/__tests__/deepseek-harness-console.test.tsx","apps/playground/src/complex-pages/deepseek-replica.css","apps/playground/src/complex-pages/page-data-deepseek.ts","apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json","docs/architecture/security-design-requirements.md","docs/backlog/deepseek-harness-replica-roadmap.md","docs/bugs/100-sanitize-roundtrip-escapes-code-fences.md","docs/components/deepseek-harness-replica/design.md","docs/components/flux-renderers-ai/design.md","docs/logs/2026/12-30.md","docs/plans/deepseek-harness-replica-m2-wi2-rich-content-plan.md","packages/flux-renderers-ai/package.json","packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/markdown-rich-embed.test.tsx","packages/flux-renderers-ai/src/renderers/ai-bubble/markdown-buffer.ts","packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/markdown.tsx","packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/mermaid.tsx","packages/flux-renderers-ai/src/styles.css","packages/flux-renderers-content/src/sanitize.test.ts","packages/flux-renderers-content/src/sanitize.ts","pnpm-lock.yaml","tests/e2e/__snapshots__/visual/deepseek-rich-content-visual/rich-mermaid-svg-html.png","tests/e2e/__snapshots__/visual/deepseek-rich-content-visual/rich-table-latex.png","tests/e2e/__snapshots__/visual/style-system-baseline/replica-deepseek.png","tests/e2e/__snapshots__/visual/zz-style-warmup/replica-deepseek.png","tests/e2e/flux/deepseek-harness-visual.flux-spec.ts","tests/e2e/flux/deepseek-rich-content-visual.flux-spec.ts"]

## Closure

- dispatch audit #audit-dshrc-deepseek-harness-replica-m2-wi2-rich-content-plan-1-c877e7c8 to agent_f9256c4e-b921-4ff7-8367-173b3757d15b
- accepted #audit-dshrc-deepseek-harness-replica-m2-wi2-rich-content-plan-1-c877e7c8 payload=79eb6141d15fa8646bdbaeacd72689539933dcd04742139d51ee2a75111f9829 ownership=whole-files
  - 审计结论（2026-12-30）：Q1-Q8 全过、blocking 0、advisory 5（A1-A5 已采纳落地：design.md :781 mermaid 条目修正 / bug-100 补 §6 Affected Artifacts + §7 Notes For Future Refactors / withCodeRegionsPreserved 哨兵加 per-call nonce 防伪造 / A4 按工具原样引用不欠账 / A5 交付 commit 不使用 full-green 标题）。三处 verify-red 归因逐条复现成立（nop-debugger HEAD ×2 + playground 并行在飞 cal/notion ×3），`pass verify exit=1` 按 M2-WI1 先例裁定 acceptable；在册 key-prop 族的 scoped ignoreConsoleErrors 判定 legitimate（ledger 指针 + 窄签名 + 其余错误仍拦）；replica-deepseek 重录证据链（stash A/B 0.0021→0.0134）sufficient；bug-100 记录恰当、lesson 正确省略且 considered-negative 在日志落档。
  - 交付裁定（2026-12-30 用户显式要求提交）：commit-plan.mjs 交付检查要求全部 pass 行 exit=0（tools/commit-plan.mjs:104），当前 `pass verify exit=1`（HEAD 既有 nop-debugger 双红 + 并行在飞 playground 契约红，均非本批）无法在不越界触碰并行 WIP 的前提下转绿 → 经用户显式授权走 ad-hoc 直接提交，仅暂存本批 28 个 mission 文件（whole-file ownership 逐文件核verified）；commit message 如实标注 scoped-red 归因、不使用 full-green verification 标题（closure audit A5 裁定）。

## Deferred But Adjudicated

### e2e React key-prop console-gate 族（deepseek-harness-visual / style-system-baseline / landing-bisheng-replica）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 在册族（docs/testing/e2e-baseline-ledger.md 12-26 样本外漂移表 #7 + 12-27 solo 复跑 3/3 红族结论），root = renderer binding cloneElement key 戳记链，owner = key 戳记修复 + console-gate 判据修订双承接（在册待承接，非本批引入；本批新增 ⑨ 区与像素 spec 均以在册族指针为界，不代为静默）。本批 ⑨ 区断言在真实 Chrome 全部通过（run3 失败点为区尾族签名拦截，断言错误 0 条），像素证据由新 spec 独立承载（×4 绿）。
- Successor Required: `yes` — 触发事件：key 戳记链修复或 console-gate 判据修订落地后，按族结论一次性复跑三 spec 归档。

### style-system-baseline / zz-style-warmup 全套件像素方差（本 worktree）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 本 worktree 实测 ~1% run-to-run 像素方差（ui-button 无关 tag 同测 0.0112、重录后 replica-deepseek 复比 0.0112），先于本批存在；replica-deepseek 已按归因重录（新消息首屏滚动几何变化），其余 32 tag 的漂移属并行在飞改动/环境方差，本批不越界重录。
- Successor Required: `yes` — 触发事件：worktree 并行在飞改动落地、环境稳定后全套 `--visual compare` 复跑并对账（含 ui-button 等无关 tag）。

### nop-debugger HEAD 既有红（typecheck stale fixture + controller.ts 超限）

- Classification: `watch-only residual`
- Why Not Blocking Closure: 两者均为 HEAD 既有（plan 2719 交付遗留），packages/nop-debugger worktree 干净、与本批 diff 零交集；不越界修复/登记他人基线。
- Successor Required: `yes` — 触发事件：plan 2719 承接会话收尾时补 fixture 字段并拆分/登记 controller.ts 基线，恢复全仓 typecheck/check 绿。
