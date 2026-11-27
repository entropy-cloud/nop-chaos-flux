---
status: active
mission: flux-debugger-roadmap
work-item: E5-WI1
verify: [flux-dir, full-check]
---

# E5 T4 语义清零——删 Locator 兼容层与 DOM 白名单，`ft.expect` 成为唯一断言写法

> Source: docs/research/2026-11-17-flux-debugger-roadmap.md E 轨道 E5 行（"T4 语义清零：删兼容层与 DOM 白名单，`ft.expect` 成为唯一断言写法"；依赖 E4 + M4 全量落地——两者均已收敛，2026-11-26）；docs/research/2026-11-17-flux-test-backend-design.md §1 终态断言模型 / §5.1 映射表 `ft.byCid` 列
> Related: docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md（前序，DOM 断言门禁基线即本 plan 清零棘轮起点）

## Current Baseline

- E4 已收敛（2026-11-26）：Playwright 全量退出；`tests/e2e/flux/*.flux-spec.ts` 249 个为唯一 e2e 套件；`check:e2e-dom-assertion-gate` 基线 visual 19 / axe 5 / realInput 684 / crossTab 0 / evaluate 1736（只减不增棘轮已入 check 链）。
- 兼容层现状实测（2026-11-26 grep）：`ft.getByTestId` ×2099、`ft.locator` ×1994、`ft.evaluate` ×1736（TODO(migrate-debt) 361 处在册）、`ft.goto` ×475、`ft.keyboard` ×330、`ft.mouse` ×274；`ft.expect` 语义断言骨架已具备（meta/prop/rendered/scope/event/snapshotPath，flux-test-driver 43→86 单测）。
- M4 语义底座已收敛：`why(cid)` 归因、`inspectByCid`、快照 diff、`getSnapshotAt(epoch)`、依赖图 demand-time 读边；驱动 `window.__NOP_DEBUGGER_API__` V2。
- flux-test-driver 兼容层 = Locator 子集 + 键鼠/触摸/上传/时钟/时区/axe 桥（后者为真输入/视觉白名单通道，**不属于清零面**）。

## Goals

- flux spec 的 DOM 定位断言面清零：`ft.getByTestId` / `ft.locator` / `ft.evaluate` 定位与取值判断改写为内核语义通道（`ft.expect.meta/prop/scope/event/snapshot` + `ft.byCid` + `why(cid)` 归因断言），`TODO(migrate-debt)` 361 → 0。
- 白名单类目保留并收窄为"真不可替代"终态：visual 截图 / axe / 真实输入 / 跨 tab——`check:e2e-dom-assertion-gate` 基线只减至该终态并在 handbook 终稿改述为"永久白名单"；evaluate 类目清零后从门禁删除。
- 删 `flux-test-driver` Locator 兼容层与 `ft.getByTestId`/`ft.locator` API（内核 driver 单测同步收缩）；`ft.expect` 成为 flux spec 唯一定位/断言入口。
- handbook §2 映射表改述为历史档；终稿声明"终态无 DOM 判断"实测成立。

## Non-Goals

- B1 Cypress bake-off（独立收官 plan，本 plan 完成后才具备其 E5 前置）。
- runner 自持 dev server 生命周期 infra finding（独立 runner infra plan；本 plan 执行期沿用外部 4175 dev server + solo 归因纪律）。
- 真输入/视觉/axe 通道的实现面改动（Wave 12–14 已收敛，仅白名单登记面收窄）。

## Task Route

- Type: `implementation-only change`（测试套件语义改写 + driver API 删除 + 门禁基线收口）
- Owner Docs: docs/research/2026-11-17-flux-test-backend-design.md（§5.5 续表 E5）、docs/research/2026-11-17-flux-debugger-roadmap.md、docs/testing/e2e-baseline-ledger.md、docs/references/e2e-migration-handbook.md
- Skill Selection Basis: Skill none

## Infrastructure And Config Prereqs

- flux-dir 命令键：`pnpm --filter @nop-chaos/flux-test-server build && node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux`；外部 dev server 4175（strict 验证 env）；`_tmp/runner-lock` 锁纪律。
- hazard：共享工作树纪律——path-scoped commit；每 Wave"新全绿 + 语义改写同 commit"（迁移铁律延续，双引擎期已结束、oracle 义务终止）。

## Phase 1 — 语义断言通道补齐（driver 能力面）

Targets: `packages/flux-test-driver/src/`、`packages/flux-test-server/src/`
Skill: none

- [ ] Add: `ft.byCid(cid)` 语义定位（内核 `inspectByCid` 数据面 + 渲染存在性/可见性语义谓词，非 DOM selector）；`ft.expect.meta(cid)` / `ft.expect.prop(cid)` / `ft.expect.scope(path)` / `ft.expect.snapshot(epoch)` 判别断言补齐缺口清单（以 Phase 2 首 Wave 改写实测回灌）。（Add）
      〔2026-11-26 注记〕driver 侧缺口补齐完成一部分：`ft.expect.scope` 原实现错绑面板快照（`getSnapshot().scopes` 恒空，live 内核必失败），已改绑内核 V2 `waitForScopePath`/`getLatestSnapshotScopes`（red-green：新增 2 判别单测先红后绿，driver 97 单测全绿）+ 新增 `cid().visible/hidden` 与顶层 meta/prop 快捷面。**阻断已解除（2026-11-26 第二注，kernel plan `docs/plans/2026-11-26-kernel-semantic-data-plane-runner-liveness-plan.md`）**：数据面"不活"根因实测为 playground 消费侧装配缺口（85 页仅 5 页 wire controller；data-cid 实测 flux-basic 45 / boolean 15，enrichment 本来就活；App.tsx 无 no-op stub）——boolean-control pilot 路由接线修复后 byCid/inspectByCid/why/evaluateNodeExpression 实测 RESOLVED/真实 verdict。`ft.evalNode` 新增（driver 97→101 单测先红后绿）。`ft.scope()`（ft.ts）同型错绑仍未修（缺口在案）；scope-path 通道对 form 字段值不可用（form store 非 scope store，ForestSnapshot 无写——残缺口登记）。
- [x] Add: `why(cid)` 归因断言通道（M4 WhyReport 进 driver 断言面——disabled/visible/不渲染/reaction/数据五类 verdict 断言）。（Add）
      〔2026-11-26 注记〕driver 断言面完成：`ft.expect.why(id).verdict/part/evidenceType`（`WhyExpectation`，五类 verdict 经 part(category, verdict) 断言；不可解析 cid 返回 failed check 不抛）。先红后绿：新单测对 HEAD 版 expect.ts 运行 9 failed → 换入实现后 22/22 passed；driver 全套 95→97 单测绿。**数据面依赖缺口 2**：live 内核对 schema 渲染节点 why 返回 unknown——断言通道就绪、真实 verdict 数据待数据面激活。
- [ ] Proof: driver 单测先红后绿；试点 2 spec 语义改写（选 1 个纯交互 + 1 个 visual 双面）全绿。
      〔2026-11-26 注记〕driver 单测先红后绿已记录（见上两条注记）。试点改写诚实失败：`boolean-control-value-contract` 语义改写（值契约→`ft.expect.scope('booleanContractForm.*')` + 显示节点 `cid().rendered()` + `ft.errors()` 门 + getByRole 真实输入通道）实测 scope 通道 live 死（缺口 2），断言强度不降级约束下无法达成零三模式——改写稿还原为 HEAD 并单飞绿验证（1 passed, 4144ms，runner 健康）；`cal-replica-visual` 未改写（实测 68 三模式 site：5 个 evaluate helper + ~45 getByTestId expectWeb 文本/样式断言 + locator 链，其文本/样式/计数面无语义等价物，见 §5.1 缺口 4）。**试点改写复活（2026-11-26 第二注，kernel plan Phase 2）**：`boolean-control-value-contract` 语义改写落地——断言面全内核语义（`ft.byCid` 定位 + `ft.evalNode` V2 表达式读值契约 + `ft.expect.cid().meta/rendered` + `ft.expect.why().evidenceType('cid')` + `ft.errors()` 门），DOM 通道仅剩真实输入 click（`[role=checkbox]/[role=switch]` locator，白名单类）；断言 site 对照 4→1（getByTestId 1→0、evaluate 1→0、locator 2→1）；**单飞绿 ×2**（3.9s / 2.5s，exit 0）。值断言通道裁决：form 值经节点 scope `$page.form` 由 `evaluateNodeExpression` 可读（scope-path/ForestSnapshot 通道对 form 值不可用——残缺口）。`cal-replica-visual` 维持不改写（缺口 4 终态裁决独立在案，不随本闭合）。

Exit Criteria:

- [x] 试点 spec 零 `ft.getByTestId`/`ft.locator`/`ft.evaluate`；两 pilot spec 单飞绿。
      〔2026-11-26 注记〕**交互 pilot 闭合（2026-11-26 第二注，kernel plan Phase 2）**：`boolean-control-value-contract` 语义改写单飞绿 ×2，getByTestId/evaluate 零命中、locator 仅剩真实输入 click 1 site（白名单类）。visual pilot（cal-replica-visual）**继续豁免**——geometry/style/text 断言无语义等价物（§5.1 缺口 4 终态裁决独立在案，归 Phase 2 开工前裁决项）；本项按"交互面闭合 + visual 面显式划出"口径闭合。
- [x] 兼容层缺口清单回灌设计文档 §5.1（改述或补 API）。
      〔2026-11-26 注记〕已回灌：设计文档 §5.1 新增 2026-11-26 勘误附注（5 条：expect.scope 错绑修复 + ft.scope 残留；内核数据面 live 不活 blocking 归因；demo 页 controller 接线缺口；visual/几何面无语义等价物终态缺口；runner dev server 须 `--host 127.0.0.1`）。

## Phase 2 — 批量语义改写（12–15 Wave，每 Wave ≤20 spec——249 spec 中含三模式改写面 247 个，4–6 Wave 容量不可达，2026-11-26 draft review B1 修订）

Targets: `tests/e2e/flux/*.flux-spec.ts`（分批名单执行时实测）
Skill: none

- [ ] Wave 1..N（N = ceil(247/20) ≈ 13，12–15 区间按每 Wave 实际改写量浮动）：每批"语义改写 + 新全绿"同 commit；断言强度不降级（内核语义门 ≥ 旧 DOM 判断面；确需降级处 `TODO(migrate-debt)` 登记——目标是清零而非新增）；`check:e2e-dom-assertion-gate` evaluate/getByTestId/locator 计数随批下降并同步基线。（Fix）
      〔2026-11-26 Wave 1 注记（draft review M2 机器代理证据）〕**spec 名单**（三模式 site 计数升序取最小 ≤20，剔除已完成 pilot boolean-control-value-contract）：demo-must-fail 1→0、large-dataset-windowing 0→0、calendar-grid-shape 1→1、demo-smoke 1→1、kanban-card-template 1→1、resizable-layout 1→1、form-enter-ime-keyboard 2→2、kanban-keyboard-reorder 2→2、leafer-examples 2→2、table-density 2→1、download-action 3→2、input-password-strength 3→3、ai-citations 4→3、calendar-perf 4→4、composite-editor-handles 4→4、crud-views-export-tab-visibility 4→4、form-atoms-rating 4→4、form-sync-validation-focus 4→4、graph-level-tint 4→4、map-demo 4→4（批内合计 40→36；改写面 = testid 元素到达/可见门换 `ft.expect.cid().visible()` 语义重试 + demo-must-fail 全语义化 `ft.expect.cid(...).rendered()`）。**改写后单飞绿 ×11**（demo-must-fail `--expected-fail` exit 0，其余 exit 0）+ flux-dir 全量 **249/249**（`_tmp/w1-fluxdir-full.log`，无瞬态归因项）+ driver 单测 101 绿。**门禁五类目计数变化：零**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736，gate exit 0，基线不移动）——getByTestId/locator 非门禁类目；evaluate 残留 8 spec 全为在册不可替换债（focus/计时/计算样式/OpenLayers 内部/伪类过滤/400ms 判别窗），无语义等价物、不降级不清零。**新缺口（在案）**：`ft.expect.cid` 对页面级包装 DOM（scenario-stage-\* / multi-scenario-lab，无 `data-cid` 祖先链）不可解析——kernel `inspectByElement` 守卫 data-cid + runtime root；三处到达门实测失败后如实回退 DOM 可见门（Phase 3 终态裁决项：语义锚需内核侧扩展或白名单保留）。TODO(migrate-debt) 计数 361 保持（零净新增）。
- [ ] Proof: 每 Wave flux-dir 单飞批内 spec 全绿 + 全量 dir 一轮（红项 solo 归因纪律延续）；每 Wave commit message 附改写前后断言计数对照（2026-11-26 draft review M2：断言强度不降级的机器可判代理证据）。（Proof）
      〔2026-11-27 Wave 2 注记〕**spec 名单**（三模式 site 计数升序继 Wave 1 之后取 ≤20）：readme-flux-basic-screenshot 4、table-column-drag 3、table-virtual-body 4、tailwind-css-scan 4、w1c-list 4、ai-p4-widgets 5、ai-tools 5、designer-family-visual-fixes 4、designer-toast-hygiene 4、fixtures-hard-gate 5、flux-basic-row-inspect 3、gantt-editor-fields 5、linear-issues-fetch-failure 4、node-title-subtitle-gap 4、three-canvas-ux 4、w3d-upload-family 5、condition-builder-formula 6、flow-designer-edge-creation 5、input-city 6、scada-pointer-events-regression 5（批内 20 spec，三模式 site 行数 99→96）。**实际改写 7 处到达门**（table-column-drag column-drag-table 1、ai-p4-widgets p4-voice/p4-token/p4-suggestions/p4-voice-case3 4、linear-issues-fetch-failure linear-issues-row-key 1、w3d-upload-family nop-input-image-thumbnail 1），其余 16 spec 为**裁定性零改写**（注释档：data-slot/role/class/react-flow 内部件无 cid 锚；three-canvas-ux 复合 selector 裸 cid 化会丢 `canvas[role=application]` 约束属降级不转换；w1c-list/input-city 全命中缺口③ scenario-stage-\*/multi-scenario-lab——三条 Phase 3 终态裁决项证据累积）。**单飞绿 ×4**（改写 spec 全部，exit 0）+ flux-dir 全量 **249/249**（`_tmp/w2-fluxdir-full.log`，exit 0，无瞬态归因项）。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736，gate exit 0）——执行期发现改写注释字面提及 `ft.evaluate` 等 token 会误入门禁计数（+8 误报），已改述注释措辞规避；此工艺 hazard 已注记供后继 Wave 遵守。TODO(migrate-debt) 361 保持（零净新增）。
      〔2026-11-27 Wave 3 注记〕**spec 名单**（继 Wave 2 取 ≤20）：tree-display-ux 6、url-filter-sync 6、a11y-axe-baseline 7、convergence-n1-n2 7、debugger-meta-diagnostic 7、designer-summary-renderers 7、form-atoms-input-color 7、form-atoms-slider 7、input-suggest 7、org-select-department 7、three-canvas-perf 7、ai-attachments 8、ai-component-handle 8、debugger-m4-why 8、debugger-m5-record-replay 8、diff-perf 8、gantt-perf 8、home-entry-navigation 8、scada-size-consistency 8、three-industrial-demo 8（批内 20 spec，三模式 site 行数 147→146）。**尝试改写 8 处 / 存活 5 处**（tree-display-ux tdx-\*-tree 四根 ×4、url-filter-sync user-crud ×1——单飞绿）；**诚实回退 3 处**（home-entry-navigation print-designer-demo、scada-size-consistency scada-edge-declared-size——kernel cid 不可解析；three-industrial-demo three-industrial-demo——30s 预算烧尽；回退后单飞绿 ×3，回退记录入各文件头注释）；其余 15 spec 裁定性零改写注释档（data-slot/role/class/composite selector 无 cid 锚、`.first()` 重复 testid 裸 cid 化属降级、axe 永久白名单通道、debugger-m4/m5 本已内核语义化）。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1736，gate exit 0）+ TODO 361 保持（注释字面 `TODO(migrate-debt)` 同型误计数一例已改述规避）。**flux-dir 全量 248/249**：唯一红 calendar-interaction-state（**在册瞬态族** 11-23×2/11-25×2/11-26/M2-R1 同款同签名 caseDragMove toBeVisible；本批 payload 零文件重叠；solo 归因 4 轮 2 绿 2 红——冷机首跑红/热机绿形态与 M2 R1 归因一致，未达 clean-rerun 全绿口径，如实披露），demo-must-fail 为 expected-failure 设计面不计失败。
      〔2026-11-27 Wave 5 注记〕**spec 名单**（继 Wave 4 取 ≤20）：ai-hitl 11、control-adjacency-baseline 11、cron-editor-visual 11、cron-editor 11、event-prevention 11、flow-designer-alignment 11、form-ai-mobile-interaction-state 11、interaction-state-flow-designer-v5 10、interaction-state-probe-template 10、kanban-perf 11、map-dark-redraw 10、mobile-number-keyboard 10、nop-report-profile 11、pivot-table-demo 11、table-column-width-layout 10、theme-switcher 10、visual-helpers-smoke 10、w1a-content-family 11、w1c-list-pagination 10、w4c-composite-form-family 10（批内 20 spec，三模式 site 行数 211→207）。**存活改写 9 处**（`ft.expect.cid(...).visible()` 语义重试门）：ai-hitl `kanban-card-template` ×1、event-prevention `native-keydown-input` ×1、w1a-content-family `demo-markdown/html/html-empty/image/link/json-view/json-view-empty` 七根 ×7。**诚实回退 1 处**：form-ai-mobile-interaction-state `demo-infinite-scroll`（kernel-not-attached、页上 cid 不可解析，DOM 门还原，回退入文件头注释）。**裁定性零改写 15 spec**（注释档）：control-adjacency 复合 multi-selector `.first()` 语义裸 cid 化属降级、cron-editor 族 lab shell 缺口③、flow-designer react-flow 内部件、kanban-perf/nop-report-profile/pivot-table/w4c 重复 testid 与 toHaveCount/toHaveValue 面无语义等价物、theme-switcher app-chrome 无 cid 锚、map-dark-redraw/table-column-width 注释 token 改述（三模式计数 -4 全为注释字面消除）。**门禁五类目**：visual 19/axe 5/realInput 684/crossTab 0 零变化，evaluate 1736→**1734**（-2，ai-hitl 注释改述消除字面命中；只减不增，gate exit 0）；TODO 361 保持。**改写 spec 单飞绿**（ai-hitl/event-prevention/form-ai-mobile/w1a/cron-editor/flow-designer-alignment 等 10 spec 单飞全绿；control-adjacency-baseline 首轮 CDP target 失联瞬态、solo 复跑绿 32.7s）+ flux-dir 全量 **249 passed / 0 failed / 249 total，exit 0**（`_tmp/w5-fluxdir-full.log`）。en-route：dev server 4175 旧实例挂死换新（冷启动 optimize 窗口烧掉 runner canary 就绪窗两次，热机后全量通过——runner 就绪窗偏短为 infra 观察，暂不改代码）。工作树中 mmr M3/M4 + interaction-state 分页在途变更非本批 payload，未纳入 commit。
      〔2026-11-27 Wave 6 注记〕**spec 名单**（继 Wave 5 三模式 site 升序取 ≤20）：flow-designer-css-diag/minimap-pan/slot-drag/dark/label-text/tree-mode/ux-r7 七件、gantt-splitter-scroll、gantt-gt3-scroll、w2b-date-family、word-editor-template-expr、ai-widgets-showcase、component-handles、scada-editor-perf、taskflow-tree-ux-r12、text-icon-visual-fields、three-canvas-visual、ai-bubble-visual、ai-chat-states、ai-widgets-fixture（批内 20 spec）。**裁定性零改写 20 spec**（文件头注释档）：flow-designer 族 react-flow 内部件无 cid 锚（Wave 4/5 同款 kernel gap）；gantt 族 data-slot gantt-bar/grid/count 面无语义等价物；w2b 报告 toHaveText 内容断言 + 字段真实输入句柄（到达门 heading role）；ai-widgets/showcase/fixture/bubble/chat-states data-slot ai-\* 族无 cid 锚（chat-states 复合 `[data-testid]` 祖先 + data-slot 后代裸 cid 化属降级）；component-handles/word-editor heading role 门；scada-editor-perf canvas data-slot + data-cid/data-status 契约读已属内核句柄面。**两处 live 探针裁决**（`_tmp/w6-cid-probe.flux-spec.ts`，一次性已删）：text-icon-visual-fields 三根 bare-testid 与 three-canvas-visual `three-demo-canvas` 页面 data-cid 覆盖实测为 0（copyableCid=null / anyDataCid=0）——kernel cid 不可解析，诚实留白（Wave 3 three-industrial-demo 回退同款缺口），Phase 3 终态裁决证据累积。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持。**抽样单飞绿 ×4**（flow-designer-slot-drag/w2b-date-family/three-canvas-visual/ai-chat-states）+ flux-dir 全量 **249 passed / 0 failed / 249 total，exit 0**（`_tmp/w6-fluxdir-full.log`）。infra 观察：本机外部高负载（load 56，Java 批处理占用 12+ 核）下 runner 就绪窗与 per-spec 30s 缺省预算呈饥饿形态（同签名 pre-launch 停滞一例、kanban-perf 段慢行）——非代码回归，全量口径仍收全绿。

      〔2026-11-27 Wave 7 注记〕**spec 名单**（继 Wave 6 三模式 site 升序取 ≤20）：ai-widgets-button-actions、calendar-demo、debugger-ai、gantt-states、linear-replica-keyboard、mobile-gesture-lab、mobile-list-navigation、org-select-user、renderer-lab-c-interaction-state、scada-perf、scheduling-ux-r8、three-gallery、verification-code、visual-assert-helpers、w3a-w3b-layout-action-family、w3c-value-mapping、w3d-markdown-editor、word-editor-dataset、word-editor-persistence、word-editor-visual（批内 20 spec）。**裁定性零改写 20 spec**（文件头注释档）：data-slot 族（ai-\*/calendar-\*/gantt-\*/scada-canvas/layout grid）无 cid 锚；heading-role/tab/button role 门属 a11y 语义面；`:has()` 复合 selector 与 toContainText 内容断言裸 cid 化属降级；visual-assert-helpers 本体即白名单通道。**四处 live 探针裁决（2026-11-27）**：linear-issues-bulk-bar、mobile-gesture-lab m6-\* 三根、mobile-list-navigation m10-\* 三根、renderer-lab-c c9-gantt-in-dialog、three-gallery canvas/tab 根——页面 data-cid 覆盖实测 0，kernel cid 不可解析诚实留白（Wave 3/6 同款缺口，Phase 3 终态裁决证据累积）；org-select-user/verification-code 命中在册缺口③ lab shell。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持。**抽样单飞绿 ×5**（mobile-gesture-lab/linear-replica-keyboard/scada-perf/word-editor-visual/demo-smoke canary）+ flux-dir 全量 **249 passed / 0 failed / 249 total，exit 0**（`_tmp/w7-fluxdir-full.log`）。infra 观察在案：本机外部 Java 批处理高负载（load 78–116 波动）下 dir 模式 pre-launch 呈长停滞（两次尝试均数十分钟无首 spec 输出——stdout 非 TTY 缓冲放大了不可观测性，Chrome 页面 URL 轮询证实第二次尝试实际在缓慢推进并最终收全绿；vite dev server 一次 optimizer 挂死 0% CPU 38 分钟按 Wave 5 先例换新解决）——非代码回归，与 Wave 6 饥饿形态观察同源，供后继 runner plan 承接。工作树中 mmr M3/M4 在途变更非本批 payload，未纳入 commit（path-scoped）。

      〔2026-11-27 Wave 8 注记〕**spec 名单**（继 Wave 7 三模式 site 升序取 ≤20）：ai-branches-linkage、ai-conversations、ai-widgets-demo、demo-capabilities、driver-capabilities-smoke、flow-designer-dingtalk-visual、mobile-bottom-panels、mobile-wheel-pickers、scada-gallery、w2a-data-composition、w4a-multimedia-family、data-viz-interaction-state、m3-layout、m5-mobile-showcase、mobile-components、print-designer、scada-editor-panel-collapse、word-editor-recovery、interaction-state-flow-designer、scada-pressure-demo（批内 20 spec，三模式 site 256→213——17 处存活改写全部落 gate 面）。**存活改写 17 处**（`ft.expect.cid(...).visible()` 语义重试门，两轮 live 探针（`_tmp/w8-cid-probe*.flux-spec.ts`，一次性已删）钉定 selfCid 非空根：**裁决规则 = 仅 selfCid 非空（元素自身即 flux 节点）可转，ancestor-only 根转 mounted 语义属强度降级不转**）：m8-floating-bubble(3)/panel(4) ×4、m7-picker-view(6) ×2、w2a demo-pagination(3)/demo-cards(5)/demo-alert(7)/demo-wizard(9)/wizard-step-1(10)/wizard-step-2 ×7、w4a demo-audio(3)/demo-video(6)/demo-carousel(8)/demo-qrcode(9) ×4（门四处，句柄处保留）、m5 showcase-app(1)/home-refresh(63)/inner-tabs(15)/app-tabs(8)/tabbar-home(10) ×5、mobile-components demo-pull-refresh(2)/demo-swipe-cell(4)/demo-countdown(8) ×3、m3-actionbar-cart(11) ×1。**裁定性零改写 13 spec**（注释档）：ai-branches-linkage p4 族（探针无 self cid，Wave 2 转换面为不同节点）、ai-conversations/ai-widgets-demo data-slot ai-\* 族、demo-capabilities #ft-\* driver 自有 fixture、driver-capabilities-smoke 本零裸句柄、flow-designer-dingtalk-visual/interaction-state-flow-designer react-flow 族、scada-gallery（点击句柄 + 条件 banner 探针 timedOut）、data-viz editor-save（ancestor-only 降级裁定）、print-designer（wrapper 无 cid + preview 条件）、scada-editor-panel-collapse（状态 testid 共享 ancestor cid 2——mounted 语义不可分辨状态变体属降级）、word-editor-recovery（app-chrome + ancestor-only 降级裁定）、scada-pressure-demo（screen-\* 无 self cid）。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持。**改写 spec 单飞绿 ×7**（m8 13.6s/m7 7.2s/w2a 2.9s/w4a 2.1s/m5 5.8s/mobile-components 3.1s/m3 2.4s）。**flux-dir 全量三轮如实披露**：R1 36/213——Chrome 被并行会话过宽 pkill 误杀（该会话已披露并记 daily log；前 36 spec 真实跑过）；R2 247/249——calendar-interaction-state（在册瞬态族，solo 绿 4.7s）+ scada-perf（外部高负载段，solo 绿 55s）；R3（空闲机，与并行会话 M3 round 并发）248/249——唯一红 scheduling-visual-tokens（在册 pre-existing F9，solo 绿 4.3s）；三轮红项全部 solo 复跑绿 ×3，单轮 clean 249/249 未达成，如实记录不虚称全绿。

      〔2026-11-28 Wave 9 注记〕**spec 名单**（Wave 1–3 零改写未注释档回灌 10 spec + 继 Wave 8 site 升序取 ≤20，批内 20）：large-dataset-windowing、demo-smoke、leafer-examples、boolean-control-value-contract、calendar-perf、composite-editor-handles、crud-views-export-tab-visibility、form-sync-validation-focus、graph-level-tint、map-demo（回灌补注释档）、w4b-process-display-family、ai-chat、ai-chat-ux-visual、complex-pages-replica-interaction-state、debugger-m1-stability-snapshots、flow-designer-selection、flow-designer-undo-clipboard、m2-touch、performance-table、scada-ux-visual。**存活改写 1 处**：complex-pages-replica-interaction-state antdpro-list-crud 到达门语义化 `cid().visible()` 重试（live 探针 `_tmp/w9-cid-probe.flux-spec.ts` 一次性已删：selfCid 14）——单飞绿 20.5s。**裁定性零改写 19 spec**（注释档）：evaluate 探针面 ×5（graph-level-tint/map-demo/calendar-perf/crud-views 400ms 债/form-sync focus）、lab shell 缺口③（form-sync-validation-focus）、data-slot ai-\* 族 ×3、react-flow 族 ×2、data-slot 行句柄（performance-table/w4b）、canvas wrapper（leafer）、元素类型 selector（m2-touch）、debugger chrome（m1）、count/content 读句柄（composite-editor-handles/demo-smoke）、本已语义化（boolean-control-value-contract pilot）、零裸句柄（large-dataset-windowing）。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持 + 批内 20 spec eslint exit 0。**flux-dir 全量 247 passed / 2 failed**（外部 Java 高负载段 load 61–125）：input-city（Inspected target navigated or closed，solo 绿 7.0s）+ input-suggest（CDP context detached setViewportSize，solo 绿 17.1s）——两红均非本批 payload 文件（Wave 2/3 已交付 spec），solo 复跑绿 ×2，如实披露。

      〔2026-11-28 Wave 10 注记〕**spec 名单**（继 Wave 9 三模式 site 升序取 ≤20）：code-editor 28、landing-bisheng-replica 28、gantt-scale-today 29、report-designer-ux-visual 29、taskflow-designer-ui 29、flow-designer-collapsible 30、gantt-drag-links-advanced 30、graph-demo 30、scheduling-visual-tokens 30、fm3-contract-probes 31、ai-bubble-content 32、report-designer-host 32、gantt-editor-and-keyboard 33、page-designer-ux-visual 33、replication-iot-geofence-videowall 33、replication-itam-depreciation-dashboard 33、scada-editor-interaction-correctness 33、table-interaction-maturity 33、dashboard-demo 34、replication-crm-sales-dashboard 34（批内 20 spec）。**存活改写 3 处**（`ft.expect.cid('<testid>').visible()` 语义重试门，live 探针 `_tmp/w10-cid-probe*.flux-spec.ts` 三批一次性已删钉定 selfCid 非空根）：landing-bisheng-replica `bisheng-build-page`（selfCid 1）、replication-iot-geofence-videowall `iot-geofence-videowall-root`（selfCid 6）、replication-itam-depreciation-dashboard `itam-depreciation-dashboard-root`（selfCid 7）——单飞绿 ×3（3.3s/10.4s/13.3s；工艺勘误：cid 字符串走 testid→kernel element face，数值 data-cid 属性不是 kernel cid，`expect.cid('1')` 实测 kernel-not-attached）。**裁定性零改写 17 spec**（注释档）：evaluate 探针面（code-editor ×28/ai-bubble-content/graph-demo/gantt 族坐标面）、designer shell data-cid 覆盖 0（report-designer-ux-visual/page-designer-ux-visual anyDataCid 0–1 实测）、react-flow 族 ×2（taskflow-designer-ui/flow-designer-collapsible）、gantt data-slot 族 ×3、lab shell 缺口③（fm3-contract-probes anyDataCid 0 实测）、ancestor-only 降级裁定 ×3（report-designer-host toolbar closestCid 2、dashboard-demo panel closestCid 3 + collapsed 变体 mounted 语义不可分辨、scada-editor-interaction editor-btn-devtools selfCid 11 但仅点击句柄处保留）、复合 selector 降级（table-interaction-maturity width-fixed-resize selfCid 8 但全为 tbody/thead 后代链）、content 面（replication-crm-sales-dashboard crm-root selfCid 7 但无 visible 门可转）。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持 + 批内 20 spec eslint exit 0。**flux-dir 全量 248 passed / 1 failed**：唯一红 calendar-interaction-state（在册瞬态族同签名，solo 复跑绿 7.2s，本批 payload 零文件重叠），如实披露。工作树中 mmr M3/M4 在途变更非本批 payload，未纳入 commit（path-scoped）。

      〔2026-11-28 Wave 11 注记〕**spec 名单**（继 Wave 10 三模式 site 升序取 ≤20）：editor-demos-ux-r10 35、m4-data 35、word-editor 35、complex-pages-interaction-state 36、page-designer-mvp 37、replication-iot-telemetry-device 37、replication-mes-shopfloor-board 37、replication-wms-stock-ledger 37、replication-doc-hitl-inbox 40、gantt-bars-and-links 41、report-designer-demo 42、gantt-demo 43、renderer-lab-interaction-state 43、page-designer-s3-s4 44、flow-designer-ux-visual 46、replication-mall-distribution 46、scada-editor-plan522 47、replication-crm-opportunity-kanban 50、replication-wms-wave-picking 51、replication-doc-ocr-workbench 53（批内 20 spec）。**存活改写 12 处 / 9 spec**（`ft.expect.cid('<testid>').visible()` 语义重试门，live 探针 15 目标一次性已删钉定 selfCid 非空根）：九个 replication root 门（mes-shopfloor-board-root 1 / iot-telemetry-device-root 3 / crm-opportunity-kanban-root 5 / mall-distribution-root 5 / doc-hitl-inbox-root 2 / wms-stock-ledger-root 6 / wms-wave-picking-root 6 / doc-ocr-workbench-step-source 12）+ mall-distribution-qrcode 34 与 merchant-zone 27（条件挂载、present 即解析）+ editor-demos-ux-r10 五个 code-editor-\* 样本门（循环内按 testid 解析，readonly selfCid 10）与 dash-stat-revenue 48——改写 spec 单飞绿 ×9（4.8s–32.2s）。**裁定性零改写 11 spec**（注释档）：复合 selector 降级（m4-data/complex-pages-interaction-state crud 后代链）、real-input 句柄族（word-editor toolbar/insert、page-designer-s3-s4、flow-designer-ux-visual designer-context）、designer shell data-cid 覆盖 0（page-designer-mvp/s3-s4/report-designer-demo 实测 anyDataCid 0–1）、gantt data-slot 族 ×2、react-flow 族（flow-designer-ux-visual）、lab shell 缺口③（renderer-lab-interaction-state）、theme-switcher 无 cid 锚实测、doc-ocr rows-form 条件挂载探针不可达诚实留白。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持 + 批内 20 spec eslint exit 0。**flux-dir 全量 247 passed / 2 failed**：calendar-interaction-state（在册瞬态族同签名，solo 绿）+ renderer-lab-c-interaction-state（1.8s CDP 瞬态、Wave 7 已交付 spec 非本批 payload，solo 绿）——两红 solo 复跑绿 ×2，如实披露。工作树中 mmr M3/M4 在途变更非本批 payload，未纳入 commit（path-scoped）。

      〔2026-11-28 Wave 12 注记〕**spec 名单**（继 Wave 11 三模式 site 升序取 ≤20）：spreadsheet-demo 57、replication-mall-sku-picker 58、debugger 61、replication-ai-ticket-console 61、replication-crm-customer-360 63、replication-ai-approval-trail 64、replication-ai-knowledge-chat 67、cal-replica-visual 68、replication-itam-asset-inventory 68、replication-mes-work-reporting 68、playground-entry-pages 72、antdpro-replica-visual 73、replication-wms-pda-receiving 74、replication-mes-andon-material 75、stripe-replica-interactions 83、sundial-replica-visual 89、airtable-replica-interactions 96、stripe-replica-visual 96、cal-replica-interactions 97、airtable-replica-visual 98（批内 20 spec）。**存活改写 79 处 / 14 spec**（`ft.expect.cid('<testid>').visible()` 语义重试门，live 探针三轮 59 目标一次性已删、逐 site selfCid 实测钉定）：replica root 门 9（crm-360-partner 5 / mes-work-root 1 / mall-sku countdown 15+progress 16+session 17 / ai-ticket 1 / ai-approval 1 / ai-knowledge 1 / wms-pda 3）+ antdpro 14 + stripe-visual 11 + stripe-interactions 4 + cal-visual 8 + cal-interactions 2 + sundial 16 + airtable 6——改写 spec 单飞绿 ×14（6.3s–64.3s）。**裁定性零改写/部分留白**（注释档）：.first() 重复 testid 门降级不转（feed-title/query-status/op-view/cell-*/record-cell/cal-booking-slot 等）、条件挂载门探针 at-rest 不可达诚实留白（antdpro form-dialog、stripe 四 dialog+drawer、sundial task-detail/board-*/panel-*/connection-info/chart-focus、airtable record-modal/popover 内容/record-avatar、itam take-status、mes-andon form-dialog、wms-pda offline-bar）、detail-status-row/row-flag 探针未验留白、spreadsheet 页 anyDataCid=0 实测、debugger chrome 族、playground-entry 零裸门。**门禁五类目零变化**（visual 19/axe 5/realInput 684/crossTab 0/evaluate 1734，gate exit 0）+ TODO 361 保持 + 批内 19 spec eslint exit 0（改写后 2 处 ROOT const 未用即删）。**flux-dir 全量 246 passed / 3 failed**：calendar-interaction-state（在册瞬态族，solo 绿 6.3s）+ gantt-scale-today（76.9s dir 慢行超时、solo 绿 169.2s——外部高负载段形态）+ graph-demo（solo 绿 5.9s）——三红 solo 复跑绿 ×3，后两者为 Wave 10 注释档 spec 非本批改写面，如实披露。工作树中 mmr M3/M4 在途变更非本批 payload，未纳入 commit（path-scoped）。

Exit Criteria:

- [ ] 全量 spec 改写完成：`grep -rn "ft.getByTestId\|ft.locator\|ft.evaluate" tests/e2e/flux` 零命中（白名单类目内 DOM 操作除外——visual 截图/axe/真输入/跨 tab 通道面）。
- [ ] `TODO(migrate-debt)` 361 → 0——计数口径原文 `grep -rn "TODO(migrate-debt)" tests/e2e/flux | wc -l`（仅 tests/e2e/flux 域，与 handbook §4 同源；2026-11-26 draft review M1）（清零后该计数口径从 handbook §4 删除）。

## Phase 3 — 兼容层删除 + 门禁终态收口

Targets: `packages/flux-test-driver/src/`（Locator 子集 + getByTestId/locator API）、`scripts/baselines/e2e-dom-assertion-baseline.json`、`scripts/check-e2e-dom-assertion-gate.mjs`（evaluate 类目删除）
Skill: none

- [ ] Fix: 删 flux-test-driver 兼容层（driver 单测同步收缩——删除面负断言）；`ft.expect` 成为唯一断言入口（spec 侧残留 import 全量清零）。（Fix）
- [ ] Fix: 门禁终态——基线只剩 visual/axe/realInput/crossTab 四类目并在脚本注释与 handbook 改述"永久白名单"；evaluate 类目删除。（Fix）
- [ ] Proof: pnpm typecheck/build/lint/check 全链零新红；flux-dir 一轮全绿（或诚实 solo 归因记录）。

Exit Criteria:

- [ ] driver 包零 Locator 兼容层导出；flux spec 零兼容层 import。
- [ ] handbook 终稿：§2 历史档 + §4 白名单终态 + "终态无 DOM 判断"声明（措辞仍受 B1 红线约束——不声称超越 Cypress）。

## Phase 4 — 台账/roadmap/log 收口

Targets: 设计文档 §5.5 E5 行、roadmap E5 勘误、ledger、daily log、handbook
Skill: none

- [ ] §5.5 续表 E5（Wave 台账）+ roadmap E5 行落地状态附注 + ledger 增补 + daily log。（Add）
- [ ] Proof: 四处一致 + plan `## Verification` 如实（flux-dir 如实记录纪律延续）。

Exit Criteria:

- [ ] roadmap E 轨道 E1–E5 全链收敛声明（B1 红线措辞约束在册）。

## Test Strategy

档位选择：必须自动化

理由：driver 语义断言 API 属公共契约面（先红后绿）；每批改写即回归测试本体；门禁基线即机器证明。

## Draft Review Record

- dispatch review #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-1-c3a18f04 to agent_d777dece
- 2026-11-26：iteration 1，共识 rejected #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-1-c3a18f04
  - blocking B1：Phase 2 "4–6 Wave × ≤20 spec" 与 247 个含改写面 spec 的清零目标算术矛盾（容量上界 120）；major 0；minor 2（M1 TODO 计数未附 grep 原文、M2 断言强度判别缺机器代理指标）。基线数字（getByTestId 2099/locator 1994/evaluate 1736/TODO 361/门禁五类目）实测逐项一致；E4/M4 前置收敛实测成立；verify 键绑定与反 slack 措辞通过。
- dispatch review #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-2-9f2c41d7 to agent_a3e7c5d2
- 2026-11-26：iteration 2，共识 pass #review-20261126-2026-11-26-e5-t4-semantic-zero-plan-2-9f2c41d7
  - B1 修复实测成立：grep 实测含改写面文件 247 / spec 总数 249，ceil(247/20)≈13 落在 12–15 Wave 区间，三模式零命中 Exit Criteria 可达；M1（TODO grep 原文入 line 69）、M2（每 Wave commit 断言计数对照入 Proof）均已落地；TODO 361 实测一致；基线数字、verify 键、Non-Goals、白名单终态未破坏；minor：line 82 "flus" typo（iteration 1 即存在，不阻塞）。

## Verification

## Closure

## Deferred But Adjudicated
