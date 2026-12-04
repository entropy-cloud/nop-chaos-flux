---
status: active
mission: standalone
work-item: local:flux-share-evidence
verify: [share-tests, typecheck, build, lint, test, check]
---

> Status 注（2026-12-04 对抗性审查共识）：实现面已于 2026-12-01/12-02 落地（见 docs/logs/2026/12-01.md、12-02.md 与在飞检查点提交 a6543970b）；本计划保持 active，收口前尚欠全仓最终 verify + **独立 fresh 子代理 closure audit**——不可翻 completed。
>
> **Closure audit 裁决（2026-12-04，独立 fresh 子代理）：`pass-with-minors`** —— share-evidence 契约测 4 文件 9/9 + staging 5/5 实跑绿，架构文档 `docs/architecture/debugger-share-evidence.md` 与计划表逐条一致。minors：`pnpm test` word-editor-core 阻塞与 scanner 残红属全仓既存治理债，不属本轨。**可翻 completed**。

# 2026-12-01 诊断外发：单一受控出口

> Source: [设计审计 §2](../../analysis/2026-12-01-flux-design-completion-and-validation.md)。交付给 [MES 联合验收](2026-12-01-flux-delivery-hardening-plan.md)。

## Current Baseline

- `exportSession` 的错误摘要、置顶错误与事件副本未被同一裁剪/脱敏约束；按键遮罩不能安全处理已序列化的 schema、URL、错误正文、截图或 CDP 补帧。V1 诊断包仍是本地回放格式。
- `spec-replay` 的失败捕获会调用 replay 并有原会话返回路径；HTML 报表可把原始 artifacts 打入 ZIP。AI 有逐工具投影，但实发工具结果、错误和节点上下文必须分别验证；既有 M7 上传使 debugger 网关及其重试队列也成为外发边界。

## Goals

- 一个版本化的分享契约适用于运行报告、支持、CI、AI 的自动取证和 debugger 网关；只允许规范投影或禁用外送，不允许回退至原始产物。保留显式、隔离的本地 V1 回放。

## Non-Goals

- 不改宿主账户/授权，不连接真实网关或模型，不收集额外正文/附件，不做通用敏感词扫描器。人工主动提供的聊天文本不在自动取证保证内。

## Task Route

- Type: 安全与公共契约变更。读 [debugger runtime](../../architecture/debugger-runtime.md)、[debugger AI](../../architecture/nop-debugger-ai.md)、[安全要求](../../architecture/security-design-requirements.md) 和 [既有 M7 上传计划](../2026-11-28-m7-wi2-diagnostic-upload-cdp-channel-plan.md)；按自主权政策取得保护区与 public export 的明确批准。实现与其他 runner/viewer 活跃计划协调归属；`nop-debugger` 不反向依赖 AI 或 runner。

## Test Strategy

**Must automate.** 真实公开出口最终 payload 的正例、负例、预算及零副作用全部先写会失败的行为断言；使用合成哨兵，不用真实敏感数据。

## Infrastructure And Config Prereqs

- 先满足总计划 Phase 1 的 debugger 入口/依赖构建前置，不依赖旧 MES 浏览器绿；gateway、connector、宿主均用 in-process mock。`share-tests = pnpm exec vitest run flux-share-evidence --cache=false`，必须实际执行 core、gateway、runner/reporters、AI connector 四份同名契约测试（按项目记录结果）；另用 `pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-share-staging.test.ts` 验证 CI staging。其他 verify 键沿用总计划的同名全仓命令。

| 目的地                                                                   | 强制处置                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 本地 runner raw JSON、控制台、会话与本地 V1 读取                         | 只能本地；不进入分享目录，公开接口 `replaySession`、`replayDiagnosticBundle` 都须显式选择经宿主可信工厂注册的隔离/mock target，缺目标或当前 live runtime 一律拒绝，未知/畸形 V1 或 share 格式均拒绝。                                                                                                                                                                                                                                               |
| CLI 分享、CI 与支持 ZIP/HTML/JSON                                        | 公开生产命令 `pnpm test:flux -- --spec <spec> --runs-dir <local-only-dir> --share-out <new-projected-dir>`：runner 在真实失败采集后写只含 share 结构的产物和本次 run 状态；该模式的标准输出/错误只打规范状态、计数及错误码，不回显 raw 错误。`node scripts/stage-flux-share-evidence.mjs --input <new-projected-dir> --out <new-share-dir>` 校验后写 ZIP/HTML/JSON，拒绝 raw 或非空目录。CI 只交接 `_tmp/flux-share-staging/`，不新建远程上传服务。 |
| debugger gateway `capture.upload`（含重试/恢复/通用 media）与 `log.emit` | 只发送投影诊断包；在每次实际 `client.rpc` 前检查内容与格式，已有队列未经验证不重传。默认禁用诊断原始事件镜像和通用媒体发送；接收通道和用户显式非诊断 RPC 不混入诊断外发证明。                                                                                                                                                                                                                                                                       |
| 外部 AI connector                                                        | 实际 request 边界验证工具结果、异常、自动节点上下文和后续含工具历史的轮次；未知投影不传，不能依赖上游错误不会被包装成文本。                                                                                                                                                                                                                                                                                                                         |

来源反查由宿主注入私有、本地受限 store，按包身份与加密随机引用查询，并逐次执行宿主授权检查后才读匹配修订；不以知道包 ID、路径或目录被 gitignore 作为授权。未注入授权器即禁用反查。

CI 保存 runner 退出码，再执行 staging，不因 `set -e` 跳过失败证据，也不因 staging 成功改写 runner 的非零码。runner 成功而无诊断时产物状态 `no-failures`（staging 无文件也成功）；失败有合规包时为 `shared`（stage 后仍返回原 runner 失败）；失败无合规包、丢失状态或格式无效时为 `no-compliant-evidence`（无原始回退，保留原失败；runner 本来成功而 staging 格式出错则 CI 失败）。不用预先生成投影文件冒充 runner 输出。从 Vitest 启动公开 CLI 子进程时删除继承的 `VITEST` 环境变量，确保入口实际执行。

## Phase 1 — 证明旧路径不满足新契约，完成共享投影

Targets: `packages/nop-debugger/src/diagnostics-failures.ts`、`packages/nop-debugger/src/diagnostic-bundle.ts`、`packages/nop-debugger/src/session-bridge.ts`、分享契约同包新模块。
Skill: none

- [x] Proof: 捕获主事件、嵌套副本、置顶摘要、已字符串化 schema、URL/日志、开关和附件的现状，证明单次遮罩/`eventLimit: 0` 不覆盖整个产物；补本地 V1 读取和隔离回放的正对照。
- [x] Fix: 规范封闭的分享格式和 reader。先裁剪再派生所有摘要/索引；稳定枚举替代自由文本，默认无媒体和正文。ID 按包替换；映射只存本地，精确匹配包与资产修订，字段未知/引用已移除时不泄漏、不自动取 URL。明确每种出口的事件数、深度和最终 UTF-8/归档大小限制、去除顺序及错误码，写进 owner 文档并由测试固定上限。旧本地 V1 可读但绝不自动分享。

Exit Criteria:

- [x] 正常投影可消费，未知版本/超预算无法安全裁剪/缺授权均不产出原数据；摘要、副本、落盘/序列化底层一致，`eventLimit: 0` 所有事件派生面皆空。

## Phase 2 — 所有目的地执行同一边界并移除自动 replay

Targets: `packages/nop-debugger/src/gateway-controller.ts`、`packages/nop-debugger/src/capture-uploader.ts`、`packages/flux-test-server/src/spec-replay.ts`、`packages/flux-test-server/src/reporters/html.ts`、`packages/nop-debugger-ai/src`、`.github/workflows` 的相关 CI 步骤。
Skill: none

- [x] Proof: 进程级测试实际运行 runner `--share-out` → staging → 最终 JSON、HTML 和全部解包 ZIP 条目；覆盖正常无诊断、真实错误有证据和失败无合规证据，断言退出码不被包装、stderr/stdout 安全。mock gateway/connector 捕获最终请求，含失败、超限、重试恢复、旧队列和二轮工具历史。向每条旧路径和节点上下文注入哨兵，断言不外发。捕获、预览、分享及失败路径均 **零** replay、额外 dispatch、宿主写入；两个 replay 入口在缺隔离目标、live 目标、畸形 V1 或分享格式时零写，合法 V1 回放只让 mock 目标产生实际 dispatch。
- [x] Fix: 移除 runner 失败捕获的自动 replay，调整旧测试以验证无副作用且保留显式回放用例。写出/上传按目的地执行同一投影或关闭不受支持的路径，不从原失败目录创建共享 ZIP。网关旧队列重试同样须过验证，旧格式留本地；外部 AI 工具、节点卡片和错误不得旁路，未投影的工具不上线。未配置共享出口或格式验证失败时本地保留，CI 只报规范错误码。
- [ ] Proof: 运行所有 `verify`，更新 owner 文档、当日日志和缺陷/经验评估；独立闭环审计必须检查实际出口清单、最终载荷与副作用计数，不仅看 helper 单测。

Exit Criteria:

- [x] 出站清单每条有最终载荷证据或可机械验证的禁用；本地 V1 显式隔离回放仍通过，任何外发或捕获失败不触发动作。

## Draft Review Record

- dispatch review #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-1-4ad03b12 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 1，共识 revised #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-1-4ad03b12
  补所有出站目的地、最终 RPC/connector/send 级验证、CI staging、公开 replay 隔离和私有反查授权。
- dispatch review #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-2-dd1c0c12 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 2，共识 revised #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-2-dd1c0c12
  补真实 runner `--share-out` 生产端、staging/CI 的退出码传递、干净/失败无证据区别及进程级连通测试。
- dispatch review #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-3-897cd712 to ses_dcfc63eb7ffeBrN6j78tQh4jHd
- 2026-12-01：iteration 3，共识 pass #review-delivery-20261201-2026-12-01-flux-share-evidence-plan-3-897cd712
  确认 runner 到 staging 的真实进程级交接及退出码规则；实施时清理子进程的 `VITEST`。

## Execution

- Executor: ses_dcf9c2168ffeIpLkOTTeDiTFLZ

## Verification

- 2026-12-01 总计划的 debugger 入口回归与依赖构建前置已复验通过，启动本计划；未把该前置当作外发验收。
- 先红：debugger 切片 3/3 失败（零事件预算仍有副本、无目标 replay 派发、本地导出自由文本）；gateway mock 捕获 6 条旧外发请求；runner 页面表达式实跑返回 replay 计数 1；AI 真实 mock connector 请求发现合成哨兵。未使用远程网关或模型。
- `pnpm exec vitest run flux-share-evidence --cache=false`：4 份契约文件 9/9（core 6、gateway transport 1、runner 1、AI connector 1）。`pnpm exec vitest run --config vitest.scripts.config.ts scripts/__tests__/flux-share-staging.test.ts`：5/5，实际子进程加载生产 CLI、运行离线页面 mock 内的 spec，验证三种状态、包装器保留退出码，逐项对比解包内容；`VITEST` 未继承。Chrome 初步实测三状态也得到预期状态和退出码；并行执行时 Chrome 有启动超时，正式门禁固定离线 launcher mock，不将该结果标为浏览器 e2e 全绿。
- 文档：[分享 owner 契约](../../architecture/debugger-share-evidence.md)和[缺陷记录](../../bugs/2026-12-01-diagnostic-export-detached-boundaries.md)已落。单独提供 `scripts/verify-flux-share-ci.mjs`；并行 Upgrade 更改 `ci.yml`，未修改共享工作流。实际 CI 接线时只能交接分享 staging，保留 runner 出错退出码。
- scoped build（debugger、server、AI 及依赖）18/18；三包 typecheck 和 lint 通过。全仓 typecheck/lint 均曾通过 48/48；后续变更按最终复验记录。`pnpm check` 默认 Windows Git tar 无法解析 `C:`（`check:flux-bundle-pack`），以系统 tar 复跑另记；默认 `pnpm test` 在未改动的 `word-editor-core` 的 localStorage 安装前置失败（Node 26，与仓库 `.nvmrc` 的 25 不同）。不记 full-green。
- pass share-tests share-offline-20261201 exit=0
- 全仓 `pnpm build` 48/48（含 playground）；后续收敛对三包执行 `pnpm exec turbo run typecheck lint build --filter=@nop-chaos/nop-debugger --filter=@nop-chaos/nop-debugger-ai --filter=@nop-chaos/flux-test-server --output-logs=errors-only`：24/24。`pnpm check:workspace-manifest-deps` 通过。Share CLI 与构建后 staging 为真实 entry，Knip 通过精确入口配置识别；Knip 全仓仍有非 Share 条目。
- 系统 tar 越过 Windows 路径问题后，`pnpm check` 在 `check:scanner-baselines` 停止。对 Share 独有 package 文件做 Git index/working copy 隔离扫描，标记应有的 fail-closed 分支 / canonical 序列化启发式净增为 discover +14、async +8、performance +6，仅手工登记本切片增量。没有吸收其它工作流的超基线项。`pnpm test` 加 `NODE_OPTIONS=--no-webstorage` 仍在同一个 `word-editor-core` 用例失败；未修改该包，也没有降低 debugger AI 边界验证。
- 最终定向复验：runner / reporter / capture 4 files／48 tests；debugger gateway / core 4 files／25 tests；三包 build + typecheck + lint（含依赖构建）24/24。最后一次 staging 5/5，使用重新构建的 CLI，3.06 秒。共享工作流和独立审计仍由协调方安排。
- 最终 `share-tests` 主命令复验 4 files／9 tests；全仓 typecheck、build 和 lint 复验均为 48/48。登记 Share 增量后的 scanner 复验仍有剩余：discover 1013 对 995，async 461 对 447，performance 133 对 129，non-retained 164 对 162；不扩大登记，不写 `check` 通过收据。全仓 `test` 的 word-editor-core 阻塞和独立闭环审计均保留。
- pass typecheck share-final-20261201 exit=0
- pass build share-final-20261201 exit=0
- pass lint share-final-20261201 exit=0

## Closure

## Deferred But Adjudicated

- 特批媒体分享：`out-of-scope improvement`；CDP、截图、DOM 及裸正文默认不分享，本地能力保留。只有明确业务批准及独立安全审查才重开。Successor Required: no。
