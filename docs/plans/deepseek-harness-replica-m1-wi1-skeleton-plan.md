---
status: active
mission: deepseek-harness-replica
work-item: M1-WI1
verify: [typecheck, build, lint, test]
---

# deepseek-harness-replica-m1-wi1-skeleton-plan 页面骨架与静态消息流

> Source: `docs/backlog/deepseek-harness-replica-roadmap.md` M1-WI1；用户要求以 Flux JSON 复刻 deepseek-harness（v0.3.0-rc.1）会话界面
> Related: `docs/components/deepseek-harness-replica/design.md`（唯一要素/转换 owner doc）

## Current Baseline

- playground `complex-pages` 体系成熟：`apps/playground/src/complex-pages/complex-pages-registry.tsx`（registry + host override）、`schema-page.tsx`（`import.meta.glob('./page-schemas/*.json')` + `PAGE_DATA`）、`page-schemas/*.json`。
- `flux-renderers-ai` 已绑定 `ai-chat`/`ai-message-list`/`ai-bubble`/`ai-sender`/`ai-conversations` 等（`packages/flux-renderers-ai/src/definitions/p0-renderer-bindings.ts`）。
- 缺口：无 harness 形态页面；无 `--dsh-repl-*` token 映射层；`ai-bubble` 的 reasoning 折叠/工具行形态未在整页语境组装。

## Goals

- 新增 `deepseek-harness-console` 复杂页面：三栏框架（左会话列表 / 中消息流 / 右面板 tabs）以 Flux JSON schema 表达，静态 mock 渲染 user 气泡、assistant 正文、reasoning 折叠行与 EmptyHero。
- 建立 `--dsh-repl-*` 样式层（harness design token 映射，见 design.md §4），页面 CSS 集中放置。
- 在 complex-pages showcase（category `app-replica`）可见、路由可达。

## Non-Goals

- 工具行三态与六类展开体（→ M1-WI2）；composer 操作面/HITL（→ M1-WI3）；visual e2e spec（→ M1-WI4）。
- 真实 LLM 接入、Lexical 编辑器、右栏真实功能。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/components/deepseek-harness-replica/design.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- No infra prereqs beyond existing baseline（playground dev server；无迁移）。

## Phase 1 — Schema 与数据域

Targets: `apps/playground/src/complex-pages/page-schemas/deepseek-harness-console.json`, `apps/playground/src/complex-pages/page-data.ts`, `apps/playground/src/complex-pages/complex-pages-model.ts`
Skill: none

- [x] Add: `deepseek-harness-console.json` — `page`/`flex` 布局骨架（三栏 + 会话列表卡片 + 右 tabs）+ 静态消息区（`ai-bubble` user 气泡 ×2、assistant 正文、`collapse` reasoning 折叠、EmptyHero 空态（用 `ai-welcome` 渲染器或静态文案承载）），数据走静态 schema/mock 域。
- [x] Add: `page-data.ts` 注册页面 mock 数据（会话列表条目、右面板 tab 内容）。
- [x] Add: `complex-pages-entries.ts` 的 `COMPLEX_PAGE_ENTRIES` 注册 entry（category `app-replica`；generic `SchemaPage` 路径无需改 registry，host override 仅特殊页使用）。

Exit Criteria:

- [x] hash 路由 `#/complex-pages/deepseek-harness-console`（`route-model.ts` `showcase-page` 规则）可达，三栏结构渲染。
- [x] 新 JSON 首日通过 `page-schemas-validation.test.ts`（strict compile 零 diagnostics，自动发现）。
- [x] No owner-doc update required（design.md 已含映射）。
- [x] `docs/logs/` updated — satisfied by decision-bearing entries only; if nothing needs the log, state "No log entry required" rather than writing filler.

## Phase 2 — `--dsh-repl-*` 样式层与视觉对齐

Targets: `apps/playground/src/complex-pages/`（replica 页面 CSS 文件）、schema 中 className 引用
Skill: none

- [x] Add: token 映射 CSS（品牌蓝 `rgb(65,118,230)`、状态绿/红、bluish-neutral 灰阶、0.5px hairline、浅色基线），遵守 Renderer Styling Contract（布局标记类不带视觉样式，视觉集中在 replica CSS）。
- [x] Proof: CSS-source 契约单测（沿 `__tests__/replication-canvas-css.test.ts` 先例：对 replica CSS 文件源码断言 token 变量与关键值存在；jsdom 不应用 stylesheet，不做 getComputedStyle 断言）。

Exit Criteria:

- [x] 视觉对齐可从 CSS 变量层追溯到 harness token 值。
- [x] No owner-doc update required。
- [x] No log entry required。

## Phase 3 — 验证与收尾

Targets: `apps/playground/src/complex-pages/__tests__/`（或页面级 colocated test）
Skill: none

- [x] Proof: 页面渲染单测（三栏存在、消息类型渲染、reasoning 折叠交互、EmptyHero）。
- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` 全绿；`pnpm check` 无新增红（注意 `check:oversized-code-files`：新增测试文件勿超 500 行）。
- [x] Proof: schema 通过 `page-schemas-validation.test.ts`；i18n 键面沿既有 page-schemas 硬编码文案先例。
- [x] Follow-up: M1-WI2 接手工具行三态（promotion trigger: 本 plan closure 后 roadmap 取下一个 todo）——后继归属已在 `docs/backlog/deepseek-harness-replica-roadmap.md` M1-WI2（todo）登记。

Exit Criteria:

- [x] 上述验证命令实测 exit 0 并记录到 `## Verification`。
- [x] No owner-doc update required。
- [x] `docs/logs/` updated（closure 汇总条目）。

## Execution

- Executor: wi1-executor-20261213

## Draft Review Record

- dispatch review #review-fp1-deepseek-harness-replica-m1-wi1-skeleton-plan-1-9b2c41ad to agent_be3bed6e-99b7-4acd-b8d6-e5f8752dd198
- 2026-12-13：iteration 1，共识 pass #review-fp1-deepseek-harness-replica-m1-wi1-skeleton-plan-1-9b2c41ad
  - 评审结论：无 blocking；5 条 should-fix 已回写（路由 `#/complex-pages/<id>`、注册面 `complex-pages-entries.ts`、EmptyHero→`ai-welcome`、CSS-source 契约测试先例、validation/oversized/i18n 门禁点名）。评审者确认 renderer 类型面与测试放置约定核实无误。

## Verification

- pass typecheck wi1-mv-20261213 exit=0
- pass build wi1-mv-20261213 exit=0
- pass lint wi1-mv-20261213 exit=0
- pass test wi1-mv-20261213 exit=0

## Closure

- dispatch audit #audit-fp1-deepseek-harness-replica-m1-wi1-skeleton-plan-1-a3f7c2d1 to agent_2fc85556-1d08-4c07-a245-ddc323a389ec
- accepted #audit-fp1-deepseek-harness-replica-m1-wi1-skeleton-plan-1-a3f7c2d1: 全部退出标准独立复验（页面+CSS 测试 10/10、schema validation 66/66、ledger PASS、scope 干净、design.md 锚点含义保留）——accepted with minors（建议：anchor 门禁无外链白名单一事登记为 lesson 候选，复咬合时升级）

## Deferred But Adjudicated
