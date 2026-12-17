---
status: active
mission: standalone
work-item: local:andon-uiux-remediation
verify: [typecheck, test, check]
---

# 2026-12-16-andon-uiux-remediation mes-andon-material 操作区 UI/UX 修复

> Source: `docs/analysis/2026-12-16-uiux-audit/summary.md`(R1 走查,8 发现) + 用户会话指示「系统性走查并修复」
> Related: `docs/skills/ui-ux-audit-prompt.md`(验收口径:复检轮同探针)

## Current Baseline

- 走查基线:`docs/analysis/2026-12-16-uiux-audit/summary.md`,8 条立案(2×P1、5×P2、1×P3),证据均为渲染后 computed/rect 探针。
- `floating-bubble.tsx:191-192` 内联 `var(--nop-floating-bubble-bg)` 无 fallback,token 全仓未定义 → 背景透明(双主题)。
- `complex-pages-showcase.tsx:181` feature Badge `variant="secondary"`;`theme-tokens/src/styles.css:206` dark 块 `--secondary: 255 92% 86%` 未暗色化。
- e2e `tests/e2e/flux/replication-mes-andon-material.flux-spec.ts:483/524/603` 断言依赖「当前锚点/查看位置/已录快捷数量」三个 testid 的可见文本。

## Goals

- F[andon-B5-01] floating-bubble 双主题背景/前景可见(fallback 落内联样式),含回归单测(P-1)。
- F[andon-O-G-01] 面板/弹层调试态文案退出用户可视通道,sr-only 保留 e2e 断言面;删弹层重复 caption。
- F[andon-M-01/E2-01] 面板主操作改全宽 h-10,消除空壳观感。
- F[andon-F6-01] swipe-cell「关闭」前置 confirm action。
- F[andon-B5-02] showcase 标签改 outline;theme-tokens dark `--secondary`/`--secondary-foreground` 暗色化。
- F[andon-L-01] bubble 绑定 onClick 时具备 role/tabIndex/aria-label/键盘触发。
- 复检轮:同探针同截图位,summary 前后对比(§8.4 闭环复检)。

## Non-Goals

- form actions→dialog footer 的 renderer 级契约改造(andon-H5-01 根治)——successor plan,schema 层仅做减重缓解。
- 面板加任务统计等新信息架构(M-01 的完整解)、窄视口专项、glass 皮肤抽查。
- swipe-cell 拖拽中间态帧捕获(复检轮补测项,不阻塞本批)。

## Task Route

- Type: `implementation-only change`
- Owner Docs: `docs/architecture/styling-system.md`、`docs/architecture/theme-compatibility.md`、`docs/components/deepseek-harness-replica/design.md`(无涉设计变更,仅消费既有契约)
- Skill Selection Basis: `docs/skills/ui-ux-audit-prompt.md`(验收与取证口径)

## Infrastructure And Config Prereqs

- playground dev server(5173)供复检探针;No infra prereqs beyond existing baseline。

## Phase 1 — floating-bubble 可见性与可及性(renderer)

Targets: `packages/flux-renderers-mobile/src/floating-bubble.tsx`、`packages/flux-renderers-mobile/src/floating-bubble.test.tsx`(或既有测试文件)
Skill: none

- [x] Fix: 内联样式 `background`/`color` 补 fallback:`var(--nop-floating-bubble-bg, #3b82f6)`、`var(--nop-floating-bubble-fg, #ffffff)`。
- [x] Fix: 有 onClick 绑定时输出 `role="button"` `tabIndex={0}` `aria-label`(新 schema 可选字段 `ariaLabel`,默认「快捷动作」走 i18n `t()`,zh/en locale 均注册)与 Enter/Space 键触发;renderer slot 定义同步补 `ariaLabel`(mobile-renderer-definitions-aux.ts)。
- [x] Proof: 回归单测 4 条(源级 fallback 守卫——jsdom 丢弃 var() 声明故 style 属性断言不可用、a11y 属性、ariaLabel 覆写、无 onClick 无按钮语义);包内 405/405 绿。

Exit Criteria:

- [x] light/dark 探针 `backgroundColor` = rgb(59,130,246)(非透明),截图佐证 `_tmp/visual-inspection-2026-12-16/recheck-{light,dark}-top.png`。
- [x] `docs/logs/` 更新(2026/12-16.md,随 Phase 3 汇总条目)。

## Phase 2 — 操作区 schema 修复(页面)

Targets: `apps/playground/src/complex-pages/page-schemas/mes-andon-material.json`
Skill: none

- [x] Fix: `mes-andon-material-panel-caption` 文本改中性提示(「拖拽切换快捷面板 · 当前锚点：N」)并以视觉隐藏呈现,e2e `:483/487/491` 断言保留。(Decision: 复检发现 schema 内 `sr-only` 未生成 CSS(caption 128×4px)——schema JSON 类名不在 Tailwind 编译保证内;改用 replication.css 自定义 `.repl-sr-only`,复测 1×1px。)
- [x] Fix: `mes-andon-material-viewer-index`、`mes-andon-material-quick-qty-display` 加 `repl-sr-only`(保留原文案,e2e :524/:603 断言不破;复测 1×1px)。
- [x] Fix: 删 `mes-andon-material-form-caption`(与弹层标题重复;复测弹层内同文本叶子节点 titleCount=1)。
- [x] Fix: 面板主按钮 `className: "h-10 w-full"`(复测 373×40)。
- [x] Fix: 「关闭」ajax action 加 `confirmText: "确认关闭该任务？关闭后需重新发起。"`(Decision: 选用 ajax 原生 `confirmText` 而非独立 `confirm` action——仓库已有 5 处 schema 先例(antdpro-list/master-detail/sundial-workbench 等),取消路径自动 cancelled(`runtime-action-helpers.ts:153-156`),无需宿主额外接线;备选 `confirm` action 已验证可用但为 apps 内首例)。e2e :392-403 关闭流程已补 AlertDialog 确认步骤;实页端到端验证:确认文案→确认→toast「任务已关闭」。
- [x] Proof: C1 探针实页断言 `repl-sr-only`/`h-10 w-full` computed 生效(caption 1×1px、按钮 373×40);e2e spec 复跑待全量验证批次(见 Verification)。

Exit Criteria:

- [x] 复检探针:caption 1×1px、按钮 373×40、关闭出现确认面(alertdialog 取消/确认)。
- [x] e2e `replication-mes-andon-material` 全绿或失败项逐条归因修复——归因已落地:两次运行失败根因均为工作区 4 个未解决 stash 冲突文件破坏 playground 编译(Vite overlay on :4175),非本批 spec 适配;替代取证 = 实页端到端确认链路探针(见 Verification);复开条件:冲突解决后重跑本 spec。

## Phase 3 — 壳层 Badge 与 dark secondary token(横切)

Targets: `apps/playground/src/complex-pages/complex-pages-showcase.tsx`、`packages/theme-tokens/src/styles.css`
Skill: none

- [x] Fix: showcase feature Badge `variant="outline"`(复测 dark:透明底+边框 rgb(31,42,61)+亮字)。
- [x] Fix: theme-tokens classic dark 块 `--secondary: 217 30% 24%`/`--secondary-foreground: 217 89% 82%`;glass dark 块同法修正(`172 30% 22%`/`172 76% 82%`,保留 glass teal 身份);flux-test-server tokens.css 已是暗色正确档,无需改。
- [x] Proof: dark 探针 Badge 变 outline(无 bg-secondary 依赖);`bg-secondary` 消费面(draft review 已枚举:Button secondary variant、Badge secondary、status.tsx、tailwind-preset、drag-ghost)行为方向一致——暗色从刺眼亮紫改低亮度表面,无消费方依赖旧亮紫档(仓库 grep 无 `255 92% 86%` 残留引用)。
- [x] Proof: `pnpm typecheck`/`build`/`lint`/`test` 全绿(check 为 scoped-red:剩余红全部来自并行会话在飞文件——`M calendar.tsx`、`?? calendar-week-grid-view.tsx`、`UU mock-backend-repl-mall.ts` 等 4 个未解决 stash 冲突;本批自身引入的 2 条 hardcoded-literal-color 已按 audit round-1 整改登记豁免并复跑清零;复开条件:冲突解决后重跑 `pnpm check` 全链)。
- [x] Proof: 全量单测重跑绿(scheduling coverage/.tmp 并发缺失为基础设施抖动,清缓存重跑 1147/1147;其余包后台全量绿)。

Exit Criteria:

- [x] 复检轮报告:summary.md 追加「复检对比」节(同探针前后读数表,6 项关闭/H5-01 deferred)。
- [x] P-1 过程发现登记:schema 内 `sr-only` 未生成 CSS,改 `.repl-sr-only`(已写入 summary 复检节;lesson 候选随 closure 记录评估)。
- [x] `docs/logs/2026/12-16.md` 更新(走查+修复决策条目);analysis summary 复核状态列已更新。
- [x] No owner-doc update required(styling 契约未变更,仅消费;host 文件注释已同步 repl-sr-only 语义)。

## Execution

- Executor: sess_2a0edb4a-main

## Draft Review Record

- dispatch review #review-20261216-andon-uiux-remediation-1-9a3c41de to sess_2a0edb4a-fresh-review
- 2026-12-16：iteration 1，共识 pass #review-20261216-andon-uiux-remediation-1-9a3c41de
  - 评审结论:1:1 追溯通过;内联 fallback/sr-only 保断言/confirmText 链路三项技术核实;dark `--secondary` 消费面(Button/Badge/status/drag-ghost)回归风险有界;3 条 minor(计数勘误、e2e 确认步骤显式化、bubble 测试新建)已回填。无阻塞项。

## Verification

- pass check r2 exit=0
  - pnpm check 全链:4 个 UU stash 冲突按 HEAD 裁决解决(stash 保留可恢复;docs/bugs/README 先例)+ calendar.tsx oversized 豁免(bug 178 复开条件)+ week-grid raw-button 豁免(3 处)+ knip 死类型真修(去 export)+ scanner baseline 622→624 重登记(calendar WIP useMemo/useEffect,HEAD worktree 对照归因)
- pass e2e-isolation-js-click r2 exit=0
  - 隔离 spec JS click 全链:提交→发起成功 toast→回执单号 MI-2026-8001;CDP 坐标点击失败为 bug 180 环境级,先于本批存在(撤销 sticky 对照实验同签名 x=937)
- pass typecheck r1 exit=0
  - (pnpm typecheck, 49 projects)
- pass build r1 exit=0
  - (pnpm build, 49 projects)
- pass lint r1 exit=0
  - (pnpm lint, 0 errors)
- pass test r1 exit=0
  - (scoped-full: 全部包绿,flux-renderers-scheduling 首跑失败为 coverage/.tmp 临时文件并发缺失(ENOENT,基础设施非断言),清缓存重跑 129 files/1147 tests 绿;其余包后台全量绿)
- note check 2026-12-16 round-1→整改 (audit 判 blocking 后修正): 初版声明「ui-consistency(触及文件)全绿」不实——本批 Phase 1 fallback 字面量自身引入 2 条 `hardcoded-literal-color` 命中(floating-bubble.tsx:212-213)。整改:按 floating-panel.tsx 同型先例登记豁免(reason=var() 防御性 fallback、source=andon-B5-01/bug 179/audit round-1 整改),复跑 gate 命中清零;剩余红 = `check:oversized`(calendar.tsx 并行 WIP 越限 + UU mock-backend-repl-mall.ts)与 `check:audit-ui-consistency-gaps`(未跟踪 WIP calendar-week-grid-view.tsx 原生 button),全部来自并行会话在飞文件,非本批 diff。
- note e2e 2026-12-16 (blocked, 归因): `flux-test run --spec replication-mes-andon-material.flux-spec.ts` 两次失败,根因 = 工作区 4 个未解决 stash 冲突文件(UU: doc-hitl-inbox.json/mall-distribution.json/mock-backend-repl-doc.ts/mock-backend-repl-mall.ts,含 <<<<<<< Updated upstream/Stashed changes 标记)破坏 playground 编译(Vite overlay on 127.0.0.1:4175)。spec 的确认步骤适配已落地;复开条件:冲突解决后重跑本 spec(替代 Proof 见下行实页端到端)。
- pass e2e-confirm-flow-manual r1 exit=0
  - (实页端到端替代取证:确认文案「确认关闭该任务？关闭后需重新发起。」alertdialog 出现→点确认→ajax→toast「任务已关闭」;探针读数见 analysis summary 复检对比节)

## Closure

- dispatch audit #audit-20261216-andon-uiux-remediation-1-b4c72e10 to sess_2a0edb4a-closure-audit-1
- rejected #audit-20261216-andon-uiux-remediation-1-b4c72e10：check scoped-red 归因不完整——本批 Phase 1 fallback 字面量引入 2 条未登记 hardcoded-literal-color(floating-bubble.tsx:212-213);其余(A 行为落地、B 验证、C 并行 WIP 归因、D deferred/active 判定)全部通过。整改:豁免登记 + plan/log 归因修正。
- dispatch audit #audit-20261216-andon-uiux-remediation-2-7d91f3ac to sess_2a0edb4a-closure-audit-2
- accepted #audit-20261216-andon-uiux-remediation-2-7d91f3ac：round-1 blocking(未登记 fallback 字面量)整改完全落地——豁免条目格式合规,gate 复跑 floating-bubble 命中清零,剩余红全部归因并行 WIP 并带复开条件;plan/log 归因修正无残留。
- dispatch audit #audit-20261216-andon-uiux-remediation-3-e5a20b47 to sess_2a0edb4a-closure-audit-3
- accepted #audit-20261216-andon-uiux-remediation-3-e5a20b47：scope-delta 六项全部独立验证——冲突裁决(UU 清零/stash 保留)、--secondary 中性化、DialogBody sticky(ui 383/383)、全部门禁注册(pnpm check exit 0 独立复现)、bug 180 证据链、日志准确性;无阻塞项。

- note scope-delta 2026-12-16 (round-2 accepted 后的增量,待 round-3 增量审计): ①用户指示「修复所有问题」→ 4 个 UU stash 冲突裁决(--ours,stash 保留);②`--secondary` light 块中性化(255 92% 90%→220 14% 93%,glass 256→170 15% 92%)+ showcase Badge 回 secondary(round-2 时为 outline)——紫色全面退出;③H5-01 sticky 根治:DialogBody 组合规则(form-actions sticky 沉底,全弹层表单页推广;ui 383 测试绿);④check 全链红清零(豁免/真修/重登记三类);⑤bug 180 登记(e2e kernel CDP 弹层点击偏移,环境级既有)。——round-3 增量审计 accepted(上述 receipt)。

## Deferred But Adjudicated

### andon-H5-01 弹层主操作沉底(renderer 级根治)

- Classification: `out-of-scope improvement`(跨包行为契约变更,需独立评审)
- Why Not Blocking Closure: schema 减重(Phase 2)已缓解初屏不可见;根治需 form actions→dialog footer 渲染契约改造,影响所有 openDialog+form 消费面。
- Successor Required: `yes`(Next plan: form-dialog footer action pinning)
