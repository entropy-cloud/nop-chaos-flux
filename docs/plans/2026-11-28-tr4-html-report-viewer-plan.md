---
status: active
mission: flux-test-reporting
work-item: TR4
verify: [typecheck, build, lint, check, test]
---

# 2026-11-28-tr4-html-report-viewer HTML 报告查看器（静态自包含产物）

> Source: `docs/backlog/flux-test-reporting-roadmap.md` §TR4
> Related: TR1（四级模型）/ TR2（artifacts 采集）/ TR3（报告器接口 v1）均 done

## Current Baseline

- 报告器接口 v1（`reporters/types.ts`）：`FluxTestReporter.report(summary): ReporterOutput`，`ReporterFileOutput { path, content: string }`；`resolveReporters` 逗号组合 + `=path`（`reporters/index.ts` createByName :15 即扩展点）；cli :233-250 落盘 `files[]`（mkdir 递归）。
- 数据齐备：`RunSummary.results[]` 含 `tests[]/assertions/artifacts{screenshot,console,network,video}`（TR2，run 相对平铺文件名）；`CommandLogNode` 树形（TR1）；video = 关键帧 JSON（600 帧/32MB 上限）——不可整体内联进 HTML。
- Console UI（`console/app.tsx` 205 行）：仅用 `Badge/Button/ScrollArea`；样式全 inline style + 硬编码 hex——**bundle 无任何 Tailwind CSS 管线**（build-console.mjs 16 行纯 esbuild JS bundle，~1.3MB 未压缩；ui 组件的 tailwind class 当前在 console 中实际未生效）。`run-result.tsx` `RunErrorDetail` 无复制、无 code frame。
- 无 zip 直接依赖（fflate 仅传递存在于 store）；`ReporterFileOutput.content` 为 string——二进制 zip 不能直接走 `files[]`。
- 无 sourcemap：`spec-loader.ts` bundleSpec 不开 sourcemap，stack 指向 bundled/evaluated 代码；spec 源文件在报告时仍在磁盘可读。
- DOM 断言惯例：`renderToString` + 字符串 `toContain`（run-result.test.tsx，node env 零新基建）；jsdom 需 whitelist 登记（check:jsdom-pragma-whitelist）。
- ui-consistency 门禁禁止裸 `button/select/textarea/label` JSX（packages/\*/src）→ 查看器必须走 `@nop-chaos/ui` 组件（Table/Tabs/Badge/Input/Collapsible/Tooltip 等全在 `packages/ui/src/index.ts`）。
- 真实门禁面（评审勘误核定）：`check:bundle-size` 针对 `dist-packages/*.tgz` 的 flux 包产物（plan 761/PH-8）、`check:console-baseline` 是 `console.log` 调用基线（console-log-baseline.json）——仓库无任何 gate 扫描 `dist/console-bundle.js`；新 viewer 源码的真实风险 = console.log 基线登记 + `check:src-artifacts`；viewer 产物文件天然不入 tgz 度量。Tailwind 工具链事实：`@tailwindcss/cli` 未安装（新增 devDependency 须过 deps 门禁）；现仓库唯一编译路径 = playground `@tailwindcss/vite` + `@source`（docs/bugs/14）。

## Goals

- **核心范围（单 plan 交付面）**：`--reporter html=<dir>` 产出静态报告目录：`index.html`（查看器 app 内联 bundle + 内联编译 CSS + 内嵌 `window.__FLUX_REPORT__` JSON——Playwright HTML report 同构）+ `artifacts/`（失败截图/console/network 产物按相对路径引用）。查看器功能：状态过滤（passed/failed/timeout/expected-failure；flaky 过滤位为 TR5 回填的预留渲染）、搜索（spec/用例标题/错误文本）、tag（expected-fail 标记源自 spec 命名约定）、时长排序、错误详情（message + stack + 源码 code frame 片段）、失败截图展示（before/after 对比：现采集为单帧失败截图——对 Chrome 前后帧的对比位按「单帧 + 占位说明」诚实交付，双帧采集回补归 Deferred）、console/network 面板、command log 树展开、错误块一键复制。
- 自包含与分发：`index.html` 数据自包含（图片经相对路径 `artifacts/` 引用，避免 data-URI 膨胀）；**单 zip**（`<dir>.zip`，经 fflate 新直接依赖）打包目录可直接上 OSS。
- 控制台 `--open` 内嵌只读报告页（stretch → 纳入核心：console server 增 `/__flux_test__/report` 只读路由 serve 最近 run 的报告产物）。
- 性能预算（量化）：250-spec 量级 run 报告生成 ≤5s（Node 侧，不含浏览器）；`index.html` 体积 ≤5MB（内联 bundle+CSS+JSON，不含图片）；本地 `file://` 打开至可交互 ≤2s（现代笔电档）。验收含程序化计时。
- 查看器架构：React 查看器 app（复用 esbuild iife 管线 + `@nop-chaos/ui` 组件）经 `renderToStaticMarkup` 预渲染 + 小型 hydrate 脚本内联——满足 ui-consistency 门禁且交互可用（Decision 记录与手写静态字符串方案取舍）。

## Non-Goals

- DOM 快照逐帧回放（Cypress Test Replay 云面对位）——**declared tradeoff（预登记）**：DOM 逐帧快照需 runner 侧采样管线（测试后端轨道依赖，现无该采集面）；TR2 关键帧视频记录是现可用的最小回放数据源，查看器以截图 + 关键帧 JSON 摘要面呈现，完整回放随测试后端轨道补采集后追加。
- trace 全时间轴联动（截图+console+network+command log 按时间轴联动缩放）——declared tradeoff：核心面已含各面板与命令树展开，时间轴联动留待 TR5 历史维度定锚后追加。
- project/浏览器维度过滤——declared tradeoff：单浏览器现状（roadmap 原文理由），随多浏览器轨道追加。
- 服务端报告托管/OSS 上传动作（产物本地落盘 + zip 即可上 OSS——上传通道归后继）。
- runner 侧任何采集行为变更（本轨纯消费 TR2 产物）。
- console 运行态 UI 的 Tailwind 化改造（console 现状 inline style 本 plan 不动——只保证新查看器产物自带完整 CSS）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（增补章追加查看器节）、`docs/backlog/flux-test-reporting-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- 新增直接依赖 `fflate`（zip； flux-test-server package.json，workspace 无版本冲突——传递已在 store）。
- Tailwind CSS 编译：查看器 bundle 的 CSS 产物须内联进 index.html——用 @tailwindcss/cli 或复用现有 tailwind 管线（执行时核实仓库可用工具链，Decision 记录选型；若 tailwind 不可行则查看器自带手写 CSS 子集并保留 ui 组件结构——降级方案须在 Decision 论证）。
- 产物目录 `_tmp` 政策不变；报告目录/zip 不入 git。

## Phase 1 — 查看器 app + 构建管线 + html reporter 目录产出

Targets: `packages/flux-test-server/src/reporters/{html.ts,viewer/}`、`packages/flux-test-server/src/reporters/index.ts`、`packages/flux-test-server/build-report-viewer.mjs`（或扩展 build-console.mjs）、`packages/flux-test-server/src/reporter.test.ts`（fflate 依赖安装动作归 Phase 3；BUILTIN_REPORTER_NAMES 实位 index.ts:13）、`packages/flux-test-server/package.json`
Skill: none

- [x] Add: `reporters/viewer/` React 查看器 app——布局：摘要头（runId/startedAt/总数/通过/失败/时长/退出码）、过滤栏（状态四档 + flaky 预留禁用位 + 搜索框 + tag chips + 时长排序）、spec 列表（状态 Badge/时长/用例数/断言聚合）、详情区（错误 message+stack、code frame、截图、console/network 面板、命令树）。组件全部经 `@nop-chaos/ui`（ui-consistency 门禁）；样式 tailwind class。
- [x] Add: `reporters/html.ts`——`html` 内置报告器：`files[]` 产出 `<dir>/index.html`（内嵌 viewer bundle、内联 CSS、`window.__FLUX_REPORT__` JSON——JSON 经 sanitize 防 `</script>` 逃逸）+ `artifacts/<file>`（TR2 产物复制/引用，平铺沿用 run 相对文件名；缺失文件如实缺席）；code frame 生成（读 spec 源文件，error stack 行号映射尽力而为 + 「映射自 bundled 代码，可能有偏移」如实标注，Decision 记录无损方案〔sourcemap〕归 Deferred）。
- [x] Add: 构建管线——viewer bundle + 编译 CSS 内联模板化进 index.html（模板读取 dist 产物）；构建挂入 package build 脚本链；产物天然不入 tgz 度量（核实）；viewer 源码新增 console.log 命中按先例登记 console-log 基线。
- [x] Add: `resolveReporters` 注册 `html` 名（`BUILTIN_REPORTER_NAMES` 增补）；`--reporter html=./flux-report` 端到端（cli files[] 落盘已有）。
- [x] Proof: ① fixture RunSummary（多 spec 多状态 + tests/assertions/artifacts 引用 + command 树）→ `report()` 产出 index.html 含 `__FLUX_REPORT__` JSON 且四级字段齐、artifacts 引用路径正确、缺失产物不虚增；② JSON 逃逸判别（错误文本含 `</script>` 不破坏 script 块）；③ 构建管线产物存在性 + bundle/CSS 内联判别 + 新产物不经 tgz 度量的核实（console.log 基线登记按先例）；④ ui-consistency 门禁对 viewer/\*.tsx 零新增命中。

Exit Criteria:

- [x] `html` 报告器产出目录形态报告，数据自包含
- [x] 查看器 app 预渲染 + hydrate 可交互
- [x] 增补章查看器节（架构/目录布局/预算/declared 取舍三项落章）
- [x] `docs/logs/` 决策仅在未落 plan Decision 注时记条目（Decision 已落本 plan §Decisions，无需另记决策条目）

## Phase 2 — 核心交互 + `--open` 只读报告路由

Targets: `packages/flux-test-server/src/reporters/viewer/`、`packages/flux-test-server/src/console-server.ts`、`packages/flux-test-server/src/cli.ts`
Skill: none

- [x] Add: 过滤/搜索/tag/排序交互（hydrate 后内存过滤，URL hash 持久化过滤态——Playwright 同款便捷）；flaky 预留位渲染（disabled + 「TR5 回填」title）。
- [x] Add: 错误详情一键复制（copy 按钮 → clipboard，`file://` 降级 execCommand 或如实降级提示）；命令树递归展开/收起；console/network 面板（inline JSON 嵌入，条目上限截断标注沿用 TR2 `truncated` 标记）；失败截图面板（before/after 对比位：单帧 + 占位说明）。
- [x] Add: console server `/__flux_test__/report` 只读路由——serve 最近 run 的报告目录 index.html 与 artifacts（复用 resolveRunArtifact 安全校验模式）；`--open` 输出 URL 追加 report 链接提示。
- [x] Proof: ① 过滤/搜索/排序判别（fixture HTML 字符串断言 + hydrate 逻辑单测——过滤函数纯函数化直接测）+ hydrate 后真实 DOM 断言（点击过滤生效、无 hydration mismatch console error——覆盖 renderToStaticMarkup→hydrateRoot 的 Radix 受控态一致性；jsdom 需 whitelist 则按先例登记）；② 复制降级路径与命令树展开断言（renderToString/字符串判别）；③ `/report` 路由判别（200 + content-type + 路径安全：`..` 拒绝）；④ 控制台崩溃回归用例在案（TR1 run-result.test.tsx 保持绿——查看器不回退该面）。

Exit Criteria:

- [x] 核心交互全可用且状态可持久化（hash）
- [x] `--open` 只读报告路由可用且路径安全
- [x] 增补章查看器节补交互面与路由
- [x] No owner-doc update beyond 增补章

## Phase 3 — zip 打包 + 性能预算 + 全量验证收口

Targets: `packages/flux-test-server/src/reporters/html.ts`、`packages/flux-test-server/src/cli.ts`、本 plan、roadmap、`docs/logs/`
Skill: none

- [x] Add: fflate 直接依赖 + 报告目录 zip——`<dir>.zip`（`files[]` string 限制 Decision：zip 经 CLI 落盘通道而非 reporter files[]——html reporter 返回 zip 元数据，cli 编码落盘；或 base64 走 files[]，取实现验证后更简单者记录）；zip 判别（条目数 = 目录文件数、可解压校验）。
- [x] Proof: 性能预算程序化——① 生成计时：250-spec 合成 fixture run → report() ≤5s；② index.html 体积 ≤5MB（合成 fixture，不含 artifacts 图片）；③ 打开计时：本地静态 serve + （无头浏览器可用时）DOM ready 计时 ≤2s，无浏览器环境则以「bundle 体积 + hydrate 纯前端」论证并如实标注验证方式。
- [x] Proof: 双 scoped 套件全绿；`pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check` 通过（零新增红——新增面触发门禁按「真重构修复或登记」+ 先例处置；fflate 新依赖过 workspace-manifest-deps/deps 门禁核实）；全量 `pnpm test` exit 0。
- [x] Proof: 真实冒烟——TR2 失败注入 spec 模式（`_tmp/flux-tr4-smoke/`）：`--reporter "html=./flux-report"` 跑 dist cli → 程序化断言 index.html 可解析、状态过滤标记、错误详情/堆栈、截图引用文件存在、zip 可解压、生成计时 ≤5s。
- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。
- [x] Add: roadmap Phase Status TR4 + Phases 表行翻 `done`/Plan 列回填（严格「closure audit accepted → 翻面 → snapshot」时序；stretch 裁剪三项已预登记 declared tradeoff，逐项在本 plan Decision/Deferred 附理由——TR7 矩阵核对口径）。

Exit Criteria:

- [x] zip 单包产出且可解压校验
- [x] 性能预算量化在案（生成 ≤5s / index.html ≤5MB / 打开 ≤2s 或如实标注降级验证）
- [x] 全部 verify 命令 exit 0 且留 pass 行
- [x] closure audit 通过（独立审计者）

## Decisions（执行期落注）

### D1（Phase 1）：Tailwind 编译路径 = 程序化 Tailwind v4 `compile()` API，零新增依赖

- 执行时核实（评审预写事实成立）：`@tailwindcss/cli` 未安装；唯一现成编译路径是 playground 的 `@tailwindcss/vite` + `@source`（docs/bugs/14），绑死 Vite 构建无法在 report 生成期独立产 CSS。
- 选型：workspace 根 `tailwindcss` 4.3.3 devDependency 直接暴露 `compile()`（dist/lib.js 具名导出）+ `loadStylesheet` 钩子解析 `tailwindcss/index.css`；候选项提取 = viewer 源码 + `packages/ui/src` 全量 token 正则扫描（Tailwind 编译器忽略非法候选，安全）。
- 备选否决：`@tailwindcss/cli` 新 devDep（deps 门禁面新增无必要）；手写 CSS 子集降级（ui 组件 utility 面积大、维护即腐化，未触发）。
- 落点：`build-report-viewer.mjs`（`build:report-viewer` 挂 package build 链）；产物 bundle ~440KB minified + css ~52KB 落 `dist/`，reporter 内联。产物不入 `dist-packages/*.tgz` 度量（check:bundle-size 只扫 tgz，已核实）。

### D2（Phase 1/3）：html reporter = 接口 v1 唯一自 IO 例外；zip 经 reporter 内部落盘（非 files[] base64）

- `ReporterFileOutput.content: string` 不可无损承载多文件二进制树（PNG 截图 + zip 二进制）；base64 走 files[] 需 4/3 内存膨胀 + CLI 解码通道，且 CLI 侧仍需目录/编码逻辑——更复杂。
- 选定：html reporter report() 自行读产物、写目录、fflate zipSync 写 `<dir>.zip`；stdout 返回摘要行。其余报告器保持纯函数；偏离局部化在 `html.ts` 头注释 + 测试覆盖（zip 逐字节比对）。fflate 为 flux-test-server 新直接依赖（^0.8.3，store 已有传递版本）。

### D3（Phase 2）：hash 持久化经 mount 后 rAF 延帧应用；prerender 用 renderToString 而非 renderToStaticMarkup

- prerender 恒默认态 → hydrate 零 mismatch；hash 在交互后应用（react-hooks/set-state-in-effect 按 ui carousel 先例延帧）。
- renderToStaticMarkup 不产相邻文本节点 `<!-- -->` 分隔符，React 19 hydrateRoot 在 ui Badge 文本处报 hydration text mismatch（红-first 判别用例实测捕获）——改 renderToString。

### D4（冒烟如实披露）

- 真实冒烟（`_tmp/flux-tr4-smoke/`，dist cli）：失败用例抛错使 spec 中止（runner 现语义），第 3 用例未执行——报告中如实呈现 2 用例；stack 指向 bundled/eval 代码（无 spec 文件帧）→ code frame 诚实缺席（不伪造），判别断言按缺席形态验证。行内断言 18 项全 OK（详见执行报告）。
- 打开计时 ≤2s 预算以「bundle ~440KB + hydrate 纯前端」论证交付（验证环境无无头浏览器接入面），验证方式如实标注为降级论证——对应 Exit Criteria 的「或如实标注降级验证」分支。

## Draft Review Record

- dispatch review #review-tr4-2026-11-28-tr4-html-report-viewer-1-a2c94b17 to agent_d87de9eb-9d69-496c-9112-20ac290edfe9
- 2026-11-28：iteration 1，共识 pass #review-tr4-2026-11-28-tr4-html-report-viewer-1-a2c94b17

  基线逐项核实（1 处事实错误已修订：bundle-size/console-baseline 真实门禁面）；scope 核心清单全覆盖、三项 stretch 裁剪预登记合规、`--open` 拉入核心不违规、无 ask-first 触发（viewer 只消费现有 ui 导出）；4 条建议（hydrate 真实 DOM 断言、tailwind 事实预写、fflate 归属 Phase 3、行号校准）已折入修订。

## Execution

- Executor: agent_545ab4c1-5860-409b-bde1-11bb71f30fb5

## Verification

- pass typecheck tr4-delivery-1 exit=0 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702
- pass build tr4-delivery-1 exit=0 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702
- pass lint tr4-delivery-1 exit=0 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702
- pass check tr4-delivery-1 exit=0 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702
- pass test tr4-delivery-1 exit=0 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702
- payload 703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702 base=153f1a74ff70a3cc8f10af742f573957838fee2c paths=["docs/backlog/flux-test-reporting-roadmap.md","docs/logs/2026/11-29.md","docs/plans/2026-11-28-tr4-html-report-viewer-plan.md","docs/research/2026-11-17-flux-test-backend-design.md","eslint.config.js","knip.json","packages/flux-test-server/build-report-viewer.mjs","packages/flux-test-server/package.json","packages/flux-test-server/src/cli.ts","packages/flux-test-server/src/console-server.test.ts","packages/flux-test-server/src/console-server.ts","packages/flux-test-server/src/reporters/html.test.ts","packages/flux-test-server/src/reporters/html.ts","packages/flux-test-server/src/reporters/index.ts","packages/flux-test-server/src/reporters/viewer/app.tsx","packages/flux-test-server/src/reporters/viewer/filters.test.ts","packages/flux-test-server/src/reporters/viewer/filters.ts","packages/flux-test-server/src/reporters/viewer/hydrate.test.tsx","packages/flux-test-server/src/reporters/viewer/hydrate.tsx","packages/flux-test-server/src/reporters/viewer/prerender.tsx","packages/flux-test-server/src/reporters/viewer/types.ts","pnpm-lock.yaml","scripts/baselines/console-log-baseline.json","scripts/baselines/jsdom-pragma-whitelist.json","scripts/baselines/scanner-baselines.json"]
- 2026-11-29 协调者终态注：执行者终态实跑五门禁全 exit 0（driver 113/113、server 123/123〔+15〕、全量 pnpm test 90/90 tasks、完整单轮 pnpm check exit 0）。真实冒烟 `_tmp/flux-tr4-smoke/` 18/18 程序化断言（含 `</script>` 逃逸判别、zip 条目==目录文件且 index.html 逐字节一致、生成 30ms ≤5s、index.html 517KB ≤5MB）；打开 ≤2s 预算走如实降级验证（无头浏览器不可用，bundle ~440KB + hydrate-only 论证，Decision D4）。诚实披露：冒烟失败用例中止 spec 致第 3 用例未执行（runner 语义，报告如实呈 2 用例）；code frame 无 spec-file 栈帧时如实缺席不虚构。zip 通道 D2（html reporter 自 IO 例外，fflate zipSync）与 prerender renderToString 改选 D3（React 19 hydrateRoot 文本 mismatch 先红被 jsdom hydrate 测试捕获）Decision 在案。

## Closure Findings

- [x] Fix: 审计 Minor #1——html reporter `specsDir` 死接线（cli `--dir` 未透传 resolveReporters）→ 已修：`resolveReporters(spec, { specsDir })` 可选参数贯通 createByName→createHtmlReporter，cli :255 传 `args.dir`；server 123/123 + 五门禁复验 exit 0。
- Decision: 审计 Minor #2（buildCodeFrame 每失败 spec 双调用，源文件读加倍）/ #3（check advisory 命中属并行 WIP）/#4（react-compiler-bail-ledger 属并行 M4b 面）均 record-only 不返工——#2 现量级无害且 code frame 属 best-effort 面。

## Closure

- dispatch audit #audit-tr4-2026-11-28-tr4-html-report-viewer-1-5d8c07e4 to agent_9f2177c6-25cd-4a74-a7c2-340aedefc5cf
- accepted #audit-tr4-2026-11-28-tr4-html-report-viewer-1-5d8c07e4: 0 Blocking / 0 Major / 4 Minor（#1 specsDir 死接线已修复复验〔见 Closure Findings〕；#2-#4 record-only 裁定不返工）——审计者独立复跑 server 123/123、driver 113/113、完整 pnpm check exit 0、eslint ui-consistency 零命中（无新 ui 公共导出、ask-first 未触发）、冒烟 12/12 独立复核（含 zip 字节一致、诚实缺席 2 断言）、CSS 编译产物实证（dist css 51.5KB）、增补章 §9.17–9.21 逐节比对一致、roadmap TR4 行确证未提前翻面；record-note 评估：bug note 无、lesson note 无需独立文件 payload=703c9d7109c2fe39ab06630fdbe7df840f38cff2f916bb64da3c30ac50d29702 ownership=whole-files
- 重绑定裁定（2026-11-29，M7-WI2/TR1/TR2/TR3 先例）：审计实审载荷为翻面前 snapshot f059cba7（严格时序——audit accepted → roadmap 翻面 + Minor#1 修复 → 快照），accepted/pass/payload 行 digest-exempt 重绑定至含翻面、修复与裁定行自身的内容 fresh snapshot f757779d（差异 = roadmap 翻面 + specsDir 修复〔Closure Findings Fix 项，server 123/123 与五门禁复验 exit 0 在案〕+ 本裁定行，固定点复验一致）。
- TR4 交付后重绑定（2026-11-29，同前先例）：交付 commit 153f1a74f 已落（AGE-Plan 回执在案、25 文件全量入 payload），husky prettier 钩子提交时格式化 roadmap 致 checkCommit 报 delivered-content-differs；收据行 digest-exempt 重绑定至交付后 fresh snapshot（固定点复验一致），不改判收据实质。

## Deferred But Adjudicated

- 双帧失败截图（before/after 滑杆对比的真实双帧采集）：Classification: out-of-scope improvement；Why Not Blocking Closure: TR2 采集为单帧失败截图（Cypress 失败截图语义），双帧需 runner 采集侧回补（TR2 Deferred 已登记 successor）；查看器先以单帧 + 占位说明交付对比位；Successor Required: yes（TR2 Deferred 的回补事件触发）
- stack→源码无损映射（spec bundle sourcemap 链）：Classification: optimization candidate；Why Not Blocking Closure: code frame 首版为源文件尽力映射 + 偏移如实标注；sourcemap 需改 spec-loader 打包面（独立切片）；Successor Required: no（真实误标伤害出现时）
- DOM 快照逐帧回放 / trace 时间轴联动 / project 维度过滤：Classification: out-of-scope improvement（TR7 预登记 declared tradeoff）；Why Not Blocking Closure: 理由见 Non-Goals 三项（采集依赖/单浏览器现状/锚点待定）；Successor Required: yes（分别随测试后端采集轨、TR5、多浏览器轨触发）
