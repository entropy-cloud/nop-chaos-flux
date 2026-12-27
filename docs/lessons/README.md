# Lessons Index

## Purpose

Writing convention and structure: follow `docs/age-guides/lesson-note.md`.

This directory records detailed development lessons that are worth preserving beyond a daily log.

Use it for cases where the durable value is the full engineering path, including:

- an initial wrong judgment or diagnostic path
- a correct practice that should be repeated
- why a choice looked plausible at first
- what concrete evidence changed the decision
- how to recognize the same pattern next time

These notes are more detailed than `docs/logs/` and more practice-oriented than ordinary reference docs.

## Scope Boundary

- `docs/architecture/` describes the current intended system design
- `docs/bugs/` records important live product defects and fixes
- `docs/plans/` records execution ownership and closure
- `docs/lessons/` records reusable development lessons, including both wrong turns and good practices

## File Naming Rule

Use numbered filenames, similar to `docs/bugs/`:

- `01-...`
- `02-...`
- `03-...`

Examples:

- `01-over-abstracted-compiler-fix-before-minimal-branch-point-check.md`
- `02-start-from-live-failing-symptom-before-generalizing-the-model.md`

## Recommended Sections

See `docs/age-guides/lesson-note.md` for the full writing guide (value criteria, the detailed and compact registers, promotion ladder, anti-patterns). The common section spine of the detailed register: Problem Context / Initial Judgment / Why It Looked Plausible / Why It Was Wrong / Decisive Evidence / Correct Decision Rule / Preventive Checklist / Related Files / Docs — pick the sections that fit the case.

## Index

- [01 Over-Abstracted Compiler Fix Before Minimal Branch-Point Check](01-over-abstracted-compiler-fix-before-minimal-branch-point-check.md)
- [02 Unit-Green But Real-Browser Broken (bug 73 模式)](02-unit-green-but-real-browser-broken-bug-73-pattern.md)
- [03 Schema Event Dispatch Requires `{ event, evaluationBindings, scope }` Ctx](03-schema-event-dispatch-requires-event-evaluation-bindings-scope-ctx.md)
- [04 Surface Args With Embedded Schema Body Get Eagerly Evaluated (CX-11)](04-surface-args-embedded-schema-body-eager-evaluation-cx-11.md)
- [05 `kind:'reaction'` Fields Must Be Wired: ready() + ComponentHandle](05-reaction-field-wiring-requires-ready-and-component-handle.md)
- [06 Audit Closure Only Guarantees "No Known Issues This Round"（审计必漏定律）](06-audit-closure-only-guarantees-no-known-issues.md)
- [07 Tool-Gate Sedimentation With Committed Regression Tests（工具门禁沉淀法）](07-tool-gate-sedimentation-with-committed-regression-tests.md)
- [08 Ghost Contract: Declaration Is Contract, Two-Way Verification（声明即契约检测法）](08-ghost-contract-declaration-is-contract-detection.md)
- [09 Host 大面审计模板方法：18 维降维 + H1–H7 + 每面 ≥1 真实浏览器宿主场景](09-host-surface-audit-template-and-host-scene-discipline.md)
- [10 模式族回扫方法 + 门禁盲区教训：扫描器正则覆盖范围必须含 host 包](10-pattern-family-rescan-scan-scope-must-cover-host-packages.md)
- [11 扫描器假阳性盲区类：注释/字符串剥离 + 命中面校准（全绿输出仍可能命中非代码文本）](11-scanner-false-positive-comment-string-stripping.md)
- [12 单帧观察不能定性框架语义：in-form tpl 响应式误判 + pushDefaultValue 首帧通知 gap](12-single-frame-observation-cannot-adjudicate-framework-semantics.md)

---

## Component-Audit Lessons (CG)

The following entries were extracted from the component-audit mission (C0–C9 + CX-1..CX-12, 2026-08-02..08-06) closure during the CG (Guard Sedimentation) work item. Each describes a repeatable failure pattern found across families, how it was detected, and what guard prevents it going forward.

- **02** — 单测绿但真实浏览器失败（bug 73 模式）：单元测试证明逻辑正确性的一半；渲染/布局/环境 API/StrictMode 面必须由真实浏览器 programmatic 断言兜底（每卡必检 host 场景）。
- **03** — schema 事件派发必须携带 `{ event, evaluationBindings, scope }` ctx：runtime args 求值只合并 evaluationBindings + scope，单参派发 = 模板键静默空值（CX-10/CX-12 家族）。
- **04** — surface args 内嵌 schema body 急切求值（CX-11）：isSchema 顶层 arg 必须经 `__nopPreserveLiteral` envelope 静态化，否则成员访问模板抛错导致 dialog/drawer 静默打不开。
- **05** — `kind:'reaction'` 字段必须三件套接线（reactionsRef 捕获 + ready() 激活 + ComponentHandle 注册），否则 force() 结果被吞、`component:*` 不可解析（CX-9/CX-12）。

---

## Audit-Remediation Lessons (MR1–MR3)

The following entries were extracted from the MR1–MR3 closure plans during the MG (Guard Activation) milestone. Each describes a repeatable failure pattern, how it was detected, how it was fixed, and what guard would prevent it going forward.

### 02 BEM naming drift in CSS class selectors

- **Pattern**: BEM-style `--` modifier naming (`nop-hairline--*`) introduced in CSS despite the project's no-BEM policy (see `docs/architecture/styling-system.md`). The double-dash modifier looked like a standard CSS convention but violated the established contract that layout renderers emit marker classes only, and widget renderers use self-styled shadcn/Tailwind patterns without modifier suffixes.
- **Detected**: MA1 structure audit (`arm-MA1-basic-structure.md`, finding MA1-P1-002). Manual code review and grep for `--` in CSS class strings.
- **Fix (MR1 R1.2)**: Globally renamed `nop-hairline--*` to `nop-hairline-*` across `packages/ui/src/styles/mobile.css`, 4 renderer files, 5 test files, and 2 playground demos.
- **Prevention guard**: Enforce CSS class naming via lint rules or review checklist: no `--` modifier suffixes in class names. The `check:audit-styling-suspects` script can flag bare `[data-slot]` selectors and related style anti-patterns.

### 03 Async void-promise without structured error routing

- **Pattern**: Fire-and-forget `async` calls using `void` operator without any structured error routing annotation. 35 occurrences found across core and runtime packages (`flux-core`, `flux-compiler`, `flux-action-core`, `flux-formula`, `flux-runtime`, `flux-react`). Each was intentional (not a bug) but gave no clue to future maintainers about where errors would surface.
- **Detected**: MA2 runtime audit (`arm-MA2-core-schema-dispatch.md`, finding MA2-CORE-F03; `arm-MA2-runtime-raw-async-fieldframe.md`, finding MA2-RT-F01). Systematic grep for `void ` patterns in async contexts.
- **Fix (MR1 R1.9, R1.10)**: Annotated all 35 locations with structured error routing comments in the format `// Errors routed through <mechanism> — <rationale>`.
- **Prevention guard**: Require structured error routing annotation for every `void`-prefixed async call. The `check:audit-async-failure-paths` script already exists; extend its scope or add a dedicated `check:audit-void-promises` rule.

### 04 Empty or silent catch blocks

- **Pattern**: Empty `catch` blocks that silently swallow exceptions. Found in `container-hooks.ts:87` where `componentRegistry.resolve()` could fail but the error was completely discarded with an empty `catch {}`.
- **Detected**: MA3 code quality audit (`arm-MA3-core-runtime-code-quality.md`, finding MA3-F01). Manual review of catch blocks and linting for empty catch clauses.
- **Fix (MR2 R2.1)**: Added `console.warn` with structured error information.
- **Prevention guard**: ESLint rule `no-empty` (or similar) configured with `allowEmptyCatch: false` for all catch blocks. Code review checklist item: "every catch block must either handle, rethrow, or log."

### 05 Documentation contract drift from live code

- **Pattern**: Architecture docs (`field-frame.md`, `form-validation.md`, `object-field.md`, `array-field.md`, `module-cache-and-import-stack.md`, `action-scope-and-imports.md`, `quick-reference.md`, `terminology.md`) contained stale API names, incorrect type references, or behavior claims that no longer matched live code. This misled both humans and AI agents relying on those docs as source of truth.
- **Detected**: MA6 doc consistency audit (`arm-MA6-doc-contract.md`, findings MA6-P1-001 through MA6-P1-008). Cross-referenced each doc claim against live codebase via grep, import tracing, and runtime behavior verification.
- **Fix (MR3 R3.9–R3.16)**: Corrected all 8 doc files to match live code signatures, types, and behavior.
- **Prevention guard**: Architecture docs must be verified against live code as part of any code change that touches the documented API surface. Add a doc-review step to the PR checklist: "if you changed a public API or renderer behavior, update the corresponding `docs/architecture/` doc in the same PR." The `implementation-contract-review-prompt.md` skill can be used to catch drift during plan review.

- [13 flex 容器包装链上的 height:100% 静默塌陷（mobile 画布布局教训）](13-flex-wrapper-chain-height-100-collapse.md)——height:100% 链须逐层落高度；sticky 悄悄换锚；IAB 长 clip 截图底部合成伪影

- [14 多会话共享工作树的遗弃冲突解除纪律](14-multi-session-shared-worktree-conflict-unwind-policy.md)——所有权/可逆性/遗弃三判据齐才允许内容级回退；stash 留存即零损失；path-scoped commit + 树面异动暂停证据轮；绝不代笔语义合并

- [15 内核 cid ≠ DOM data-cid 属性](15-kernel-cid-is-not-dom-data-cid.md)——`ft.expect.cid` 传 testid 字符串走 inspectByElement；纯数字字符串被强制送 inspectByCid 查表（data-cid 属性值不是键）实测 kernel-not-attached

- [16 注释文本内 `*/` 序列终止块注释](16-comment-text-can-terminate-block-comments.md)——注释档里 `cell-*/gallery-*` 通配符描述让 esbuild 恰红；族群描述用顿号改述，落笔自查首个 `*/` 即注释闭合

- [17 扫描器增量归因必须全列表对比](17-scan-delta-attribution-needs-full-clone-list.md)——scoped 扫描只能辅助、不得作为归因结论唯一依据；矛盾归因以能展示逐条目差集方为准；登记后勘误须写明修正动作（2026-11-29）

- [18 交付快照前先对 payload 跑 prettier](18-format-payload-files-before-delivery-snapshot.md)——husky 钩子 commit 时格式化 payload 必然致 digest 漂移；快照前预格式化使钩子 no-op；已落 commit 按 commit-exists-stop-and-reconcile 重绑定，不 amend（2026-11-29）

- [19 「彻底超越」级需求不得由 AI 起草单方降维裁剪](19-horizon-goals-cannot-be-self-narrowed-by-ai-drafting.md)——horizon goal 下 stretch 裁剪须需求方草案期签字；人工验收点前移；程序化门禁不能替代体验维度验收；自查加「目标词降维」问句（2026-11-29）

- [20 跨 checkout 扫描必须用目标 checkout 自带脚本](20-cross-checkout-scans-must-run-the-target-checkouts-own-scripts.md)——self-locating rootDir（\_\_dirname/import.meta.url 锚定）会把扫描锚回脚本所在仓；HEAD/基线对比逐 checkout 绝对路径跑各自脚本，采信前做 provenance 抽查（2026-11-30）

- [21 Tailwind compile() 输入是真 CSS——`//` 注释静默吞掉后续 at-rule](21-tailwind-compile-input-is-real-css-line-comments-silently-void-theme.md)——`//` 致 `@theme` 整块静默忽略零报错；输入 CSS 只用 `/* */`，以生成类存在性断言判成功、不以构建退出码为准（2026-11-30）

- [22 CDP method 必须先对真 Chrome 探测存在性再入 plan wire](22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md)——`DOM.captureSnapshot` 在 Chrome 不存在，序列化文档真身是 `Page.captureSnapshot`（mhtml）；plan Decision 引 vendor 协议面须附 client.send 探测回执（逐字输出），文档转述的 API 名不作证据（2026-11-30）

- [23 React Compiler 缓存使"mock 链单测绿 + 浏览器红"成为默认分裂](23-react-compiler-cache-renders-mock-chain-tests-blind-to-live-reactivity.md)——订阅值不流入缓存表达式依赖面时渲染体不重执行（'use no memo' + ledger 登记）；响应式回归测试最低标准 = 真实 SchemaRenderer + StrictMode + 先红后绿变异验证（2026-12-01）

- [24 flux-test 批量 runner 无过程可观测面——"卡死"判定必须先有 tab 轨迹证据](24-flux-test-batch-runner-has-no-mid-run-progress-face-diagnose-via-cdp-tab-poll.md)——`ps pcpu` 是生命周期均值、批量 run dir 整批共享、stdout 全缓冲三重盲区；kill 前必须有 Chrome DevTools `/json` tab URL 连续采样证据，单点静止读数不构成终止依据（2026-12-02）

- [25 结构抽取/重构批次必须在收口前重跑按文件归属与导出面判定的静态门禁](25-extraction-batches-must-rerun-file-attribution-and-export-surface-gates.md)——抽取会让 knip 死导出 / ui-consistency 豁免归属静默回红；「我抽了个组件到新文件」⇒ 立即跑 knip + ui-consistency + duplicates，豁免迁移同步改登记条目并声明「实例迁移总量不变」（2026-12-03）

- [26 裸 CDP 坐标点击驱动必须在取框前 scrollIntoView 并做命中校验](26-raw-cdp-coordinate-drivers-must-scroll-into-view-and-verify-hit-target.md)——headless 默认 800×600 下布局增高类 CSS 把低处控件推出视口，坐标点击/键入静默落空；诊断三元组探针 = activeElement + input.value + elementFromPoint(中心)，`hitTag: null` 即视口外（2026-12-03）

- [27 模板 slot 内 setValue 写页面级 scope 结构性不同源——选择/计数类状态必须单 owner](27-template-slot-setvalue-page-scope-divergence.md)——setValue 写 item 子 scope own store 无向上写；一致态集合/计数只允许一个 owner 写入口（component:\* 语义目标或 selectionStatePath），strict 误报修编译通道不退回 setValue（2026-12-07）

- [28 清单/锚点类静态门禁双漂移：grep 命中≠指令本体、路径+regex 锚随拆分批量过期](28-static-gate-list-and-anchor-drift.md)——存在性清单以指令本体为准逐条回读；静态门禁优先锚稳定符号，声明表/组件拆分 plan 必须列路径锚门禁为受影响面并随波次重锚（2026-12-07）
- [29 字段渲染器的 schema className 落在控件元素本体](29-schema-classname-lands-on-the-control-element-not-a-wrapper.md)——复刻页 CSS 后代选择器对裸 input/textarea 从未命中（light 下碰巧没坏=暗雷）；钉渲染器控件视觉前先 getComputedStyle 探针确认 class 落点与 computed 值，双主题 computed 断言随交付（2026-12-09）
- [30 共享取证环境下 P1 级 UI/UX 发现必须独占环境复现 ≥2 次](30-shared-env-p1-findings-need-isolated-repro.md)——HMR 重载/transition-colors 滞留帧/gateway 远程驱动三类噪声伪造崩坏读数；对比度结论需静置+回读+双源一致；验证命令失败先做并发伪红归因（2026-12-09）
- [31 删除手动 memo 前必须核实 React Compiler 对该组件真实编译成功](31-verify-compiler-coverage-before-stripping-manual-memo.md)——"无 'use no memo'"≠"Compiler 已覆盖"：String.raw 标签模板被动 bail 静默使组件回到未记忆化基线（IS-w2b 日选全灭复活，arm11 R7 恢复 4+1 memo 位点并登记 bail 宿主必要例外；react-compiler-bail-ledger 门禁只测显式指令的缺口已登记）（2026-12-12）
- [32 Schema action 链异步解析：页面测试的点击后断言必须包 waitFor](32-schema-action-chains-resolve-async-wrap-assertions-in-waitfor.md)——首个 action 同步落地、后续跨 microtask；同步断言观察到链中态（WI3 composer/HITL 13 用例全数中招，waitFor 后全绿）（2026-12-13）
- [33 移植设计前先验证上游 API 能力，不要照搬参照实现的算法形状](33-verify-upstream-api-before-porting-algorithm-shape.md)——`props.regions` 存在≠有通路、`state.result` 的 stringify 分支是死代码、metadata 开放索引让任意 key 零校验通过；没有生产者就不扩字段（2026-12-14）
- [34 coexist 迁移必须逐缝验平，宿主注册 prop 要钉在最外层入口](34-coexist-migration-needs-per-seam-parity-and-outermost-entry-pins.md)——"churn 测试全绿"不是缝合的证据；叶子钉通过≠根已接线，每条宿主 plug-in 点各要一枚变异可红的入口钉（2026-12-14）
- [35 携带 live messages 数组的引擎快照会让 setState 触发 React bail-out](35-live-snapshot-array-bailout.md)——最后一次 setState 因引用不变被静默吞掉；fixture 断言目标永不出现且无报错，克隆行对象可解（2026-12-14）
- [37 滚动容器兼 flex 列必须显式 flex-shrink:0](37-scroll-container-flex-column-shrink.md)——容器被挤压后子项压缩成叠压而非滚动溢出；可见性断言检测不到，目检须覆盖滚动挤压态（2026-12-16）
- [36 Schema JSON 类名不在 Tailwind 编译保证内：视觉意图必须 computed-style 探针守卫](36-schema-json-class-names-need-probe-or-scoped-css.md)——schema `className` 是运行时字符串不参与类名收集，`sr-only` 实测 128×4px 未生效；视觉意图走 `repl-*` scoped 手写 CSS 或落地后 getComputedStyle 探针（2026-12-16）
- [38 跨计划共享 worktree：基础设施激活切片必须排序在依赖订阅语义的计划落地之后](38-cross-plan-shared-worktree-infrastructure-activation-needs-subscription-landing-order.md)——WI5 LocalCell×WI7 watch 订阅交错破坏 picker 流；激活切片声明语义依赖面，infra+测试锁定先行、Deferred named-replay、parity 红即回退（2026-12-24）
- [39 scoped-green ≠ e2e 全量对账](39-scoped-green-is-not-e2e-full-reconciliation.md)——验收 scoped e2e 必须配全量测量记录 + 逐红归因 + Follow-up 具名归属三件套，否则不可审计（WI8 验收，2026-12-25）
- [40 错误消息字符串进入 style-ratchet 扫描面](40-error-string-shapes-enter-style-ratchet-scan.md)——避免 `[x:y]` 形态标签串被计为 Tailwind arbitrary token（假阳性 +1 并级联 test:scripts；改字符串不改 ratchet）（2026-12-25）
- [41 dist chunk 外部导入对 src 视图依赖门禁不可见](41-dist-chunk-external-imports-are-invisible-to-src-view-dependency-gates.md)——flux-bundle dist 捆绑 xlang-debug chunk（host-owned-external import zustand）使 knip shrink 建议不可信；移除 peer 前必须扫 dist 产物导入（WI11 闭包审计，2026-12-25）
- [42 renderer 面门禁的包集合必须覆盖被委托的 `*-core` 包](42-renderer-io-gate-scope-must-include-core-delegation-packages.md)——INV-1 browser-IO 门禁常绿而 word-editor-core 直读 localStorage：白名单门禁的绿只覆盖白名单，包集合须等于行为可达的包集合；扩门前 dry-run 逐条裁决（code-health wave-2 PU-01，2026-12-26）
- [43 交付 payload 触及 chained-gates 改写靶文件时，提交前的 `pnpm check` 到不了 exit 0](43-pre-commit-check-cannot-reach-exit-0-when-payload-touches-chained-gates-targets.md)——脏树守卫是保护性拒跑非门禁红；快照工作树验证被拒套件 + receipt 标注 scope limited + 提交后清树终证（code-health wave-2 收口，2026-12-26）
- [44 建模形态收益数字不可跨键控粒度外推——活体复测是唯一裁决](44-modeling-shape-gains-do-not-extrapolate-across-keying-granularity.md)——root-granular 键控下图式轨 wake-ups 99=99 持平，收益面=判定成本非通知面；收益判据与粒度变更绑定申报，先活体协议复测再宣称（WI6 负结果 + WI7 收口，2026-12-27）
- [45 load-bearing memoization 本身就是 scanner 计数对象](45-load-bearing-memoization-is-itself-a-scanner-counted-pattern.md)——补 memo/useCallback 的性能修复必然计入 react19 候选面；基线预期 = 机械推演门禁规则（裁决性上升 + 逐命中归因 + 同桶先例），不是直觉（code-health wave-3 PF-07/08，2026-12-27）
