---
status: active
mission: flux-native-trace-console
work-item: WT5
verify: [typecheck, build, lint, check, test]
---

# 2026-11-29-wt5-diagnostic-console-core 交互式诊断控制台核心（live 步骤树 + 双向控制通道 + Tailwind 接线）

> Source: `docs/backlog/flux-native-trace-console-roadmap.md` §WT5
> Related: WT1 done（33eeef7a8：log.emit 扩展字段/命令树）；WT6（语义探针）依赖本项交付

## Current Baseline

- **控制通道现状（对抗核实，勘误 roadmap §WT5「现网关为单向事件扇出」的表述）**：`POST /__flux_test__/api/run {spec}`（console-server.ts:89-110）**已是单 spec 程序化重跑端点**（basename 解析 + path-traversal guard + `409 run-in-progress` 单飞）；console Runner tab 已有 per-spec Run 按钮接该端点（app.tsx:104-113）；Node→console 推送已有 `console.run.started/finished/watch.state/log` 四事件（gateway.notifyConsole，gateway.ts:74-79）。**真正缺的双向面**：console peer 经 gateway request-frame（gateway.ts:124-142/:173-200 双向管道在案）发起命令的通道——console-server 未注册 `onRequest`。
- **onRequest 单槽冲突（对抗核实）**：`gateway.onRequest` 是**单槽**（gateway.ts:117-121 `this.requestHandler` 单 handler，二次注册静默覆盖；:138 按对端分发全部经此槽），且 runner.ts:405 是**按 run 注册**的页内输入通道——console-server 启动时注册会在首次 spec run 被覆盖，`console.command` 随后被路由到 input handler 并因 `no active page` 失败。「二者不冲突」不成立——**多路分发方案是本 plan 强制 Decision 门槛**（见 Phase 2）。
- **live 事件流现状**：console-server 唯一订阅 `gateway.on('log.emit')`（console-server.ts:271-274）原样转发 `console.log`——WT1 扩展字段（seq/kind/summary/parentId/durationMs/nodeId/actionType/rendererType/path）**已到达 console**，但 app.tsx:91-95 只保留 seq/kind/summary 渲染平铺列表（cap 500），**无步骤树**；树逻辑 server 侧已有（runner.ts:208-226 `buildCommandTree`）但只用于持久化 results。
- **console UI**：app.tsx（222 行）+ history.tsx（221 行），useState + 手写 hash 路由（TR6 `#/runs/<runId>`）；**全量 inline style**（app.tsx:131-216、history.tsx:122-220，硬编码暗色 hex）+ 仅手写 `<style>` shell（console-server.ts:50-53）；`build-console.mjs` 只出 iife bundle **无任何 CSS 产物**——TR4 Tailwind `compile()` 管线（build-report-viewer.mjs:17-61）**未覆盖 console**（roadmap ⑥落后面在案）。
- 服务形态：console-server 单端口（HTTP + gateway ws upgrade），`--open` 启动（cli.ts:166-179）；esbuild 打包（build-console.mjs，`@nop-chaos/ui` alias 源码）。
- oversized 余量：app.tsx 222/500、console-server.ts 359/500（WARN 线，均非豁免册）——新增代码须拆新模块。
- WT6 依赖面：本项交付的 live 树 + 双向通道是语义探针（expect.cid/why 现场追问）的承载面。

## Goals

- **live 内核事件流步骤树**：console 实时渲染内核事件步骤树（消费全部 WT1 扩展字段，client 侧按 parentId 建树——`buildCommandTree` 逻辑复用/抽共享纯函数，不复制两份）；步骤树随流增量更新（锚到达即插入），节点呈语义步信息（nodeId/actionType/durationMs/path，可得即显）+ WT1 同款节点断言计数挂接（`assert.result` 订阅补齐——console 侧新增消费）。
- **双向控制通道**：console peer 经 gateway request-frame 正式化命令通道（`console.command`：`rerun {spec}` + `status` 查询；server 侧 onRequest handler 落 console-server——经 mux 分发包装器后与 runner.ts:405 页内通道并存）；Runner tab 重跑按钮走新通道（HTTP 端点保留兼容），run 生命周期推送沿既有 `console.run.*`；**计划须声明**：HTTP `/api/run` 已存在（基线勘误），本项新增的是「双向 peer 通道正式化」而非从零造重跑。
- **console Tailwind 接线**：`build-console.mjs` 扩展 TR4 同款 `compile()` 管线产出 console CSS（内联 `CONSOLE_HTML_SHELL`），app.tsx/history.tsx inline style 迁移为 Tailwind 工具类 + `@nop-chaos/ui` 组件（暗/亮 token 变量沿用 ui 体系，废除硬编码 hex）；程序化判别：computed style 来自 Tailwind 类而非 inline style。
- **超越口径**（呈现层）：live 步骤树节点即语义步（黑盒命令日志无法呈现 cid/nodeId/schema 动作维度）——控制台首页注记一句能力定位文案（WT6 探针补齐「现场追问」）。

## Non-Goals

- 语义探针/现场追问内核状态（WT6）；步进间 scope diff 面板控制台形态（WT6）。
- cancel/队列化运行控制（现 409 单飞足够；扩展归 Deferred 预登记）。
- 美学打磨（WT7——本项只做「Tailwind 生效」结构迁移，不做视觉精修）。
- watch 模式改造（既有 mtime 轮询保留）。

## Task Route

- Type: `app-layer design change`
- Owner Docs: `docs/research/2026-11-17-flux-test-backend-design.md`（§10.5 诊断控制台核心节）、`docs/backlog/flux-native-trace-console-roadmap.md`
- Skill Selection Basis: none

## Infrastructure And Config Prereqs

- console bundle 需 build（`pnpm build` 含 build:console）；冒烟需 console-server 起服 + 真实 spec run（`_tmp/flux-wt5-smoke/` 配方，绝对路径规则）。
- oversized 预登记：树构建纯函数抽共享模块（driver/server/console 三方可引），app.tsx 增量逻辑拆 `console/step-tree.tsx`（或同类），防 500 线新增红。

## Phase 1 — live 步骤树 + assert.result 订阅

Targets: `packages/flux-test-server/src/console/{app.tsx,step-tree.ts(新,共享树构建),types(如需)}`、`packages/flux-test-server/src/console-server.ts`（assert.result 转发）、`packages/flux-test-server/src/runner.ts`（buildCommandTree 抽共享）
Skill: none

- [x] Decision: 树构建共享方案（runner.ts `buildCommandTree` 抽纯函数模块供 runner/console 双方消费 vs console 侧独立实现——以单一 owner 为准；注：共享面 = parent/根解析纯函数，console 增量插入与 runner 全量重建是两种消费模式，不强行合一）+ `assert.result` console 转发事件名与负载口径（最小字段：断言计数挂接所需；gateway `on()` 为 EventEmitter 多播，runner/console 双消费者共存已核实在案）；结论记本条目下方。

  > **Decision 结论（树构建共享方案）**：单一 owner = 新模块 `src/command-tree.ts`（`CommandLogEntry`/`CommandLogNode` 类型 + `buildCommandTree` + `toCommandNode`），runner 全量重建与 console 类型消费共用；共享面限定 parent/根解析纯函数语义（孤儿落根层），console 增量插入独立落 `console/step-tree.tsx`（`insertEntries`/`attachAssertion`，断言计数与 status 推导镜像 runner `deriveCommandStatuses`：任一 fail→fail / 全 pass→pass / 无挂接缺席），不强行合一。runner.ts 净减约 50 行（667→616）。
  > **Decision 结论（assert.result 转发口径）**：事件名 `console.assert`，信封 `{targetId, payload}` 沿 `console.log` 先例，payload 逐字透传不裁剪；归锚由 console 侧自持 `lastSeq`（最近插入节点）推导，断言早于首条命令到达时如实不挂接（与 runner `lastCommandSeq` 口径一致）。

- [x] Add: console-server 订阅 `assert.result` → `console.assert` 转发（沿 `console.log` 先例）。
- [x] Add: console live 步骤树——client 侧按 parentId 增量建树渲染（run.started 清空、锚/断言到达即更新），节点语义字段 + 断言计数挂接（WT1 形态）。
- [x] Proof: ① 树形判别（mock gateway 事件流单测：parentEventId 链 → 树渲染、增量插入、孤儿根层）；② 断言挂接判别（console.assert 到达 → 正确节点计数）；③ 平铺→树回归判别（现 Runner 日志区升级后既有结果列表不破）；④ oversized 判别（新模块拆分，app.tsx/console-server 不超 500 增红）。

  > Proof 落点：①② `console/step-tree.test.tsx` 6 例；③ `console-server.test.ts` 既有面 + `runner-wt1.test.ts`/`runner.test.ts` 全绿（命令树持久化零漂移）；④ app.tsx 256 / console-server.ts 420 / 新模块 step-tree.tsx 139、command-tree.ts 64（均 <500）；console-server.test.ts WT5 判别面拆 `console-server-wt5.test.ts`（513+204，曾触 700 MUST 线即拆）。

Exit Criteria:

- [x] live 步骤树随流更新且断言挂接判别绿
- [x] `docs/logs/` 仅决策性条目

## Phase 2 — 双向控制通道正式化 + Tailwind 接线（双轨独立退出：轨 A 控制回路 → 轨 B 样式迁移）

Targets: `packages/flux-test-server/src/{console-server.ts,gateway.ts(如需类型),console/{app.tsx,history.tsx},build-console.mjs}`、`packages/flux-test-server/src/cli.ts`(如 shell CSS 注入)
Skill: none

- [x] Decision: `console.command` request-frame 协议（方法集 rerun/status；错误回包形态）；**onRequest 单槽多路分发方案（强制门槛）**——console-server 启动时安装 mux 分发包装器（按方法前缀路由：`input.*`/`bridge.*` → runner 输入语义（保留按 run 注册语义），`console.command.*` → 控制语义）或扩展 gateway 支持按方法前缀/对端多 handler——二选一并给出未被覆盖路径的兜底回包；结论记本条目下方。

  > **Decision 结论（mux 方案）**：采纳「扩展 gateway 支持按方法前缀多 handler」——`TestGateway.onRequestPrefix(prefix, handler)`（最长前缀优先；重复注册同前缀替换），`onRequest(handler)` 语义不变继续作 fallback 单槽（runner 按 run 重注册调用位零改动，历史单槽覆盖回归面消除：fallback 重注册不 clobber prefix handler）。未覆盖路径兜底回包：无任何匹配 handler 时错误帧 `no request handler registered`（与原缺席行为一致）；`console.command.*` 仅限 `__console__` 预留 peer，其他 peer 回 `reserved for the console peer`。交错判别双层钉死（gateway.test.ts 4 例 + console-server-wt5.test.ts 活跃 run 内 `input.*`/`console.command.*` 交错 + 重注册场景）。**修复轮补充（closure audit R1，error-frame 契约不变）**：dispatch 的 try/catch 重构为 `Promise.resolve().then(dispatchRequest).then(...).catch(错误帧)`——同步 throw 转链上拒绝，错误帧行为由既有 4+1 判别例继续钉死；另 console-server 两处 `void startRun` 挂 `reportRunFailure`（拒绝经既有 notify 通道推 `console.run.failed {spec,message}`，app 侧消费为 error badge——新增非破坏性 notify 事件）。
  > **Decision 结论（console.command 协议）**：`console.command.rerun {spec}` → `{started:true}` / 错误帧 `bad-spec`｜`run-in-progress`｜`unknown console.command method <m>`；`console.command.status` → `{running:false}`｜`{running:true, spec}`。rerun 复用 startRun 单飞闸门（与 HTTP `/api/run` 同一 `running` 态），HTTP 端点保留兼容。

- [x] Add: server 侧 `onRequest` handler（rerun 复用 startRun 单飞语义 + status 查询）；console WS client 命令发送 + 回包处理；Runner tab 重跑按钮迁移新通道（HTTP 端点保留）。
- [x] Add: Tailwind 接线——console CSS 产物 + shell 内联；app.tsx/history.tsx inline style → Tailwind 类 + ui 组件迁移（硬编码 hex 废除，token 变量）；build:console 纳入 CSS 构建链（注：build-report-viewer.mjs:17-18 为 CJS `require('tailwindcss')` 而 build-console.mjs 为纯 ESM——管线方案须处理 ESM/CJS 互操作形态）。

  > **Decision 结论（Tailwind 管线 ESM/CJS 处置）**：`build-console.mjs`（纯 ESM）经 `createRequire(repoRoot/package.json)` 消费 CJS `tailwindcss` + `require.resolve('tailwindcss/index.css')`——build-report-viewer.mjs 同款先例（其本身亦 ESM .mjs）。产出 `dist/console.css`；console-server `/__flux_test__/console.css` 伺服（dist 相邻优先 / vitest src 回退 `../dist/console.css`）+ shell `<link>` 注入 + `CONSOLE_TOKEN_CSS` 暗色 token 调色板单一 owner。shadcn 语义 token 工具类需 `@theme { --color-*: hsl(var(--*)) }` 映射（playground styles.css 先例）；**en-route 陷阱在案**：compile() 输入 CSS 内 `//` 注释非法致 `@theme` 静默整块忽略无报错——改 `/* */` 后修复（详 §10.5）。

- [x] Proof: ① 控制回路判别（console peer 发 rerun → server 起 run → console.run.started/finished 推回 → UI 状态更新——端到端）；② status 查询判别（空闲/运行中两态）；③ 409 单飞判别（运行中 rerun 回错误且不破当前 run）；④ **mux 分发判别**（同一活跃 run 内 input 通道请求与 console.command 请求交错不互扰——单槽覆盖回归钉死）；⑤ **Tailwind 生效判别**（测试工具：`_tmp` 冒烟脚本内 CDP `getComputedStyle` 程序化断言：迁移元素样式源于类而非 inline style 属性、硬编码 hex 不再现于 DOM style 属性；如 e2e 化价值明确，提升 `tests/e2e/` 回归 spec 归 Deferred 预登记不阻塞）；⑥ 兼容判别（hash 路由/history 面不回退——样式迁移轨独立退出标准，不得因控制回路成败而跳过）。

  > Proof 落点：①②③④ 单测（`gateway.test.ts` mux 4 例；`console-server-wt5.test.ts` 端到端控制回路含 started/finished 推回、status 两态、409、mux 交错+重注册+非 console peer 拒绝）；⑤⑥ 冒烟 `_tmp/flux-wt5-smoke/ui-assert.mjs`（CDP getComputedStyle 程序化断言，`SMOKE_OVERALL PASS` 19/19）。冒烟 en-route 发现两记录面：gateway peers map 按 targetId 键——第二个 `__console__` 裸 WS 顶替页面 peer 槽位（探针移至序列末尾）；Twin 入 `## Deferred But Adjudicated` 的 e2e 化条目维持原判。

Exit Criteria:

- [x] 双向控制回路端到端判别绿（含单飞）
- [x] console Tailwind 生效且 inline style 废除
- [x] `docs/logs/` 决策条目（协议/管线取舍）

## Phase 3 — 全量验证与收口

Targets: 本 plan、roadmap、`docs/logs/`、增补章
Skill: none

- [x] Proof: `pnpm typecheck` / `pnpm build` / `pnpm lint` / `pnpm check`（零新增红）/ 全量 `pnpm test` exit 0；相关包 scoped 套件全绿。（输出明细落 `## Verification` 节；`pnpm check` 已知阻断器口径见 Verification 注记——唯一红为无关 mmr 在途面，WT5 文件零命中证据在案。）
- [x] Proof: 冒烟终验——`_tmp/flux-wt5-smoke/` 一键复跑（配方文字化；绝对路径）：console-server 起服 + 真实 spec run，程序化断言 live 树/控制回路/Tailwind 生效全链。

  > **冒烟配方（一键复跑）**：`bash /Users/abc/app/nop-chaos-flux-wt/nop-chaos-flux-master/_tmp/flux-wt5-smoke/rerun-smoke.sh`（绝对路径，冷启动自含；详 design doc §10.5 冒烟配方）——①`pnpm --filter @nop-chaos/flux-test-server build:console`；②python3 静态伺服 `_tmp/flux-wt5-smoke/site/`（fake kernel 面：6 事件 parentEventId 链 + 语义字段 + inspectByCid 两态，端口 4651）；③`node packages/flux-test-server/dist/cli.js --open --dir _tmp/flux-wt5-smoke/specs --base-url … --runs-dir …`（真实 Chrome spec run；高负载带冷启可 starving 数十秒，脚本轮询 console URL 至 120s 预算）；④`node _tmp/flux-wt5-smoke/ui-assert.mjs <consolePort>`（playwright-core CDP，19 项程序化断言）→ `SMOKE_OVERALL PASS`。末次运行 2026-11-29 19/19 PASS。

- [x] Proof: `node tools/plan-status.mjs --check <plan>` 干净。（exit 0；`not delivery-ready` 项为 closure-stage 预期态：verification/closure/executor 登记在本节完成，独立验收归协调者。）
- [x] Add: owner doc 增补 §10.5 节；roadmap §WT5「网关为单向事件扇出」表述勘误登记（基线核实：HTTP 重跑端点与 console.run.\* 推送已存在，本项新增双向 peer 通道正式化）；roadmap Phase Status WT5 翻 `done` + Phases 表回填（closure audit accepted → 翻面 → snapshot；协调者执行——2026-11-30 协调者已翻面：Phase Status WT5 `done` + Phases 表回填 plan 路径）。

Exit Criteria:

- [x] 全部 verify 命令 exit 0 且留 pass 行（typecheck/build/lint/全量 test exit 0 见 Verification；`pnpm check` 残红为 registered baseline 落后于在途 mmr+WT3 脏面的既有状态——closure audit round-2 独立归因 WT5 文件对 HEAD scanner 净 delta = 0，诚实边界在案不写 exit=0）
- [x] roadmap 状态面更新（2026-11-30 协调者翻面）
- [x] closure audit 通过（独立审计者）

## Draft Review Record

- dispatch review #review-wt5-2026-11-29-wt5-diagnostic-console-core-1-b2d84a19 to agent_edfcbe75-1cb0-44d0-af28-62905269adf2
- 2026-11-29：iteration 1，共识 reject #review-wt5-2026-11-29-wt5-diagnostic-console-core-1-b2d84a19

  Blocking B1：gateway onRequest 单槽（gateway.ts:117-121）+ runner.ts:405 按 run 注册——console-server 注册会被覆盖，mux 多路分发为强制 Decision 门槛 + 交错判别 Proof。Major M2：Phase 2 双轨（控制回路/样式迁移）独立退出标准。Major M3：Tailwind 判别工具具名（CDP getComputedStyle，e2e 化归 Deferred）。Minor m4（CJS/ESM 互操作注记）/m6（行号 :89-110）/m7（共享树=parent 解析、消费模式两态显式化）全折入；assert.result 双消费者（EventEmitter 多播）核实在案记录。

- dispatch review #review-wt5-2026-11-29-wt5-diagnostic-console-core-2-c59107d4 to agent_edfcbe75-1cb0-44d0-af28-62905269adf2
- 2026-11-29：iteration 2，共识 pass #review-wt5-2026-11-29-wt5-diagnostic-console-core-2-c59107d4

  B1/M2/M3/m4/m6/m7 逐项核销确认；残两 minor：Goal 并存措辞加 mux 限定词、e2e 化 Deferred 预登记补条目——均已折入；receipt grammar 合规。

## Execution

- Executor: wt5-executor-20261129-8ad8
- 执行记录（非 identity 行）：独立执行子代理；draft reviewer agent_edfcbe75-1cb0-44d0-af28-62905269adf2；WT3 executor wt3-executor-20261129-wt3x——三方 distinct
- 双轨落地注记：轨 A（控制回路）与轨 B（样式迁移）同窗实现、判别独立（轨 B 六项 Tailwind/hash 判别不依赖轨 A 成败；冒烟内 ⑤⑥ 项独立断言）。
- 无关在途脏集纪律：mmr m5/m6 dirty files（含 scripts/check-oversized-code-files.mjs、runner.ts 既有在途改动等）零触碰零回退；WT5 对 runner.ts 的唯一改动为 buildCommandTree 抽取（additive，不涉在途改动区）。

## Verification

- `pnpm --filter @nop-chaos/flux-test-server typecheck` exit 0（含 WT5 全部新模块）
- `pnpm --filter @nop-chaos/flux-test-server test`：222/222（vitest run 全包；scoped 先行：gateway/step-tree/console-server/console-{history,flake-panel,run-result}/runner/runner-wt1 70/70）
- `pnpm typecheck` exit 0（48 tasks successful）
- `pnpm build` exit 0（48 tasks；console bundle + console.css 54631 bytes + report-viewer 同链绿）
- `pnpm lint` exit 0（48 tasks）
- `pnpm check` exit 1——**唯一红 = `check:scanner-baselines`：discover-audit-suspects 988 > baseline 981 / find-async-without-failure-path 446 > 439（本项不处置基线登记，交付门禁归协调者）**。
  **归因（closure audit round-1 勘误后口径，替代初版错误的「988=988 / 48=48 全等」表述——初版 HEAD 对比跑用了 master 的 scripts/audit（rootDir 取 import.meta.url 所在仓根），两个「基线」实扫同一工作树，结论无效）**：正确 HEAD-worktree（worktree 自带 scripts）对比为 flux-test-server discover 52→54 / find-async 41→43（修复后；修复前 52→59 / 41→48）。WT5 归属 4 例（gateway.ts dispatch try/catch、console-server.ts prefix-handler `void startRun` 与 css-route swallow-catch、app.tsx runSpec swallow-catch）**已在本修复轮全部重构消除**（结构消解非登记：dispatch 改 Promise 链同步 throw 转拒绝、两处 `void startRun` 挂 `.catch(reportRunFailure)` 推 `console.run.failed`、css route 改 existsSync 预检无 catch、runSpec 改 rejection-capture 无 catch 块）；修复同时净消除 HEAD 既有 1 例（HTTP 路由 `void startRun` 获失败路径）→ **WT5 文件对 HEAD 净 delta = 0（gateway 3=3 / app 3=3 / console-server 11→8）**。flux-test-server 残余 +2 = artifacts.ts:313（mmr 在途）、runner.ts:602/606 + reporters/html.ts:141（WT3 trace hunks，WT3 交付轮归属，非本项处置）。其余 check 子项全绿（含 oversized：`console-server.test.ts` 曾因 WT5 增至 701 触 700 MUST 线，已拆 `console-server-wt5.test.ts` 后复检无 ERROR）。
- 全量 `pnpm test --force` exit 0（turbo 全 tasks 绿，2026-11-30 凌晨完成；既有环境 flake〔scripts e2e-legacy-xlang-debug / flux-renderers-map MutationObserver〕本窗零触发，无需 solo 裁决）
- 冒烟：`_tmp/flux-wt5-smoke/rerun-smoke.sh` → `SMOKE_OVERALL PASS`（19/19，2026-11-29）
- `node tools/plan-status.mjs --check docs/plans/2026-11-29-wt5-diagnostic-console-core-plan.md` exit 0
- pass typecheck wt5-closure-audit exit=0 payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347
- pass build wt5-closure-audit exit=0 payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347
- pass lint wt5-closure-audit exit=0 payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347
- pass test wt5-closure-audit exit=0 payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347
- pass smoke wt5-closure-audit exit=0 payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347

## Closure

- round-1（2026-11-30，closure auditor agent_d422db4c-e6b0-49dc-93b0-5e3ef9d58ea8）：**reject**——独立复测推翻初版 Verification 的 check 归因证据（「988=988 / 48=48 全等」不可复现）：正确 HEAD-worktree 方法下 flux-test-server scanner delta 修复前为 discover 52→59 / find-async 41→48（+7/+7），且 per-package 全集对比显示 +7 全部落 flux-test-server（mmr 面零增量），其中 ≥4 例落 WT5 新代码（gateway.ts dispatch catch、console-server.ts `void startRun`、app.tsx runSpec swallow-catch）。其余面（mux 契约/单飞/reserved-peer/live 树/Tailwind/文档/222/222/typecheck/build/lint/full test --force/冒烟 19/19）round-1 全部独立复测绿。
- round-2（2026-11-30，同一 closure auditor）：修复轮 substantive 核实成立——①独立 HEAD-worktree 复测（worktree 自带 scripts、绝对路径调用、provenance 抽查过）确认 **WT5 文件对 HEAD 净 delta = 0**：gateway.ts / console/app.tsx 两 scanner 计数与 HEAD 全等，console-server.ts 每扫描器净 −1（HEAD 既有 HTTP 路由 `void startRun` 一并获失败路径），残余 +2/+2 全落 artifacts.ts / runner.ts / reporters/html.ts（mmr 在途 + WT3 trace hunks，非本项）；②结构性消除逐项核实：gateway dispatch `Promise.resolve().then` 链同步 throw 转拒绝（错误帧契约与 `no request handler registered` 兜底不变，mux 4 例 + 活跃 run 交错判别仍绿）、两处 `void startRun` 挂 `.catch(reportRunFailure)` 推非破坏性 `console.run.failed {spec,message}`（单飞 `running` 闸门零改动、reserved-peer guard 零改动）、css route existsSync 预检、app.tsx rejection-capture（run-in-progress 显式 setError，其余回退 HTTP 且失败显式 setError）——四例均消解而非登记，无契约弱化；③归因文本更正如实（plan Verification round-1 勘误口径 + append-only 日志更正条目 2026-11-30 + §10.5 mux Decision failure-path 补充）；④gate 复测：scoped flux-test-server 222/222、根 typecheck/build/lint exit 0、冒烟 19/19 SMOKE_OVERALL PASS（复跑两次）。全量 `pnpm test --force` exit 0 为 round-1 独立复测值（修复面仅 flux-test-server，round-2 由 scoped 全包 222/222 覆盖）。
- record-note 裁决（closure auditor，guide When-Closing #8 / lesson-note guide）：lesson 两件登记（`docs/lessons/20-cross-checkout-scans-must-run-the-target-checkouts-own-scripts.md`——self-locating rootDir 跨 checkout 扫描锚定陷阱，本轮归因错误根因；`docs/lessons/21-tailwind-compile-input-is-real-css-line-comments-silently-void-theme.md`——`compile()` 输入 CSS `//` 静默吞 `@theme`，en-route 陷阱升格）——两件均满足「错误判断 plausible + 可泛化判定规则 + 决定性证据 + 复现场景」四条；bug note 无（无活缺陷，4 例为 advisory 结构消解）。已登记 `docs/lessons/README.md`。
- dispatch audit #audit-wt5-2026-11-29-wt5-diagnostic-console-core-1-a41c9e07 to agent_d422db4c-e6b0-49dc-93b0-5e3ef9d58ea8
- accepted #audit-wt5-2026-11-29-wt5-diagnostic-console-core-1-a41c9e07: WT5 closure accepted（round-2）——mux 前缀分发/单飞/错误帧契约独立复测无弱化；WT5 文件对 HEAD scanner 净 delta = 0（auditor 独立 worktree 复测 gateway/app 全等、console-server −1、残余 +2/+2 全落非本项面）；`pnpm check` exit 1 残红为 registered baseline（981/439）落后于在途 mmr+WT3 脏面的既有状态，非本项新增（auditor 独立归因证据在案，round-2 note）——不写 exit=0，处置归协调者；typecheck/build/lint exit 0、scoped 222/222、full test --force exit 0（R1）、冒烟 19/19；归因文本勘误如实；lesson 20/21 登记。payload=a623f0b78779a208d385ce196f7f37571eb86c13e7781153260f560165937347 ownership=whole-files（snapshot path set：WT5 代码/构建/文档面 + roadmap，不含未跟踪新文件 docs/logs/2026/11-30.md——commit-plan 对 base 不存在的新文件报错，该文件在 round note 与日志更正条目中独立可追溯）

## Deferred But Adjudicated

- cancel/队列化运行控制：Classification: out-of-scope improvement；Why Not Blocking Closure: 现 409 单飞语义满足单 spec 重跑；roadmap 未列 cancel；Successor Required: yes（长 spec 阻塞重跑成为实际痛点时重开）
- watch 模式改造：Classification: watch-only residual；Why Not Blocking Closure: 既有 mtime 轮询工作正常且非 roadmap 面；Successor Required: no
- Tailwind 判别 e2e 化（`tests/e2e/` 回归 spec 提升）：Classification: out-of-scope improvement；Why Not Blocking Closure: 冒烟脚本内 CDP getComputedStyle 程序化判别已满足必须自动化档位；e2e 常驻回归为增强面；Successor Required: yes（console 样式回归成为高频问题时重开）
