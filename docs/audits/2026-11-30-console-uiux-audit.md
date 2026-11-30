# Flux 测试控制台 UI/UX 审计（2026-11-30）

- **审计面**: `http://127.0.0.1:55158/__flux_test__`（`packages/flux-test-server/src/console/`）
- **方法基线**: `docs/skills/ui-ux-audit-prompt.md`（阶段 0 Pre-flight → R1 广扫 → R2 定向深挖 → 复核分层 → 汇总；四协议 P-1 至 P-4）
- **执行方式**: 真实浏览器驱动（Playwright headless Chrome + IAB 交叉验证），截图与程序化探针双轨；探针 JSON 落 `_tmp/console-uiux-audit/evidence*.json`，截图落 `_tmp/console-uiux-audit/matrix/`（均 gitignored）
- **审计页清单（surface annex）**:

| 域     | 页面/视图                                                                       | 检查重点                               |
| ------ | ------------------------------------------------------------------------------- | -------------------------------------- |
| Runner | 侧栏 spec 列表 + Results + Command Log 步骤树 + 语义探针面板                    | 交互态、步骤树呈现、探针卡、主题平价   |
| 诊断   | 历史 Run 列表 + Flake 与趋势统计 + 失败 spec 明细 + scope diff + 视觉 diff 画廊 | 表格密度、状态语义色、空态、scope diff |

- **主题/状态切换方式**: 根节点 `data-mode`（应用自带 toggle，`aria-pressed` 同步已验证）；每图显式设定并回读（P-2），未使用 `.dark` 注入
- **WT11 冲突回避**: 只读审计，未改动 `packages/flux-test-server` 下任何文件

---

## 方法与环境备注（影响取证口径）

**[env-note] IAB 截图面存在强制暗色画布伪影，不作为颜色证据。** 对照实验：同一 IAB 标签页打开无 CSS 的 `/api/specs` JSON 页（默认应为白底），截图画布为纯黑（`_tmp/console-uiux-audit/pipeline-check-api-json.png`）；同时 `getComputedStyle` 读数为正常浅色值。证明 IAB 截图管线在 paint 层将默认画布暗化，dark/light 主题判断一律以 **headless Chrome 截图 + 像素采样（PNG 解码，colorType=2 bpp=3）+ computed style** 三重取证为准。主题切换链路复验通过：boot=dark(bodyBg rgb(8,9,10))、light(rgb(246,247,249))、dark 复切均正确（`probe-dark.mjs` 输出）。

## 复核说明（阶段 3）

事实复核：全部发现均有可重跑探针脚本与 JSON 输出佐证（非 jsdom className 断言，符合 P-1）。判级复核：逐条按 §8.2 升降级规则过一遍（见各条"判级理由"）。**局限**：本审计为单会话执行，`docs/skills/ui-ux-audit-prompt.md` 阶段 3 要求的 fresh-session 独立复核 agent 未运行——汇总结论建议由协调者另行指派独立复核后方可关闭；美学类条目（标注"待盲评"）未执行 P-4 盲评，不构成对照结论。

---

## 发现条目（按判级排序）

### [RUN-C2/O-01] Command Log 步骤树溢出 ScrollArea 边界，叠印语义探针面板（P1）

- **页面/路由**: `/__flux_test__` Runner 页，运行任一产生内核事件的 spec（如 `a11y-axe-baseline.flux-spec.ts`）后
- **主题/视口/状态**: dark + light 双主题复现 / 1280×800 / run 进行中与结束后
- **截图**: `_tmp/console-uiux-audit/matrix/step-tree-overlap-live-dark.png`、`step-tree-after-run-dark.png`（步骤树文本直接压在探针面板 cid/expression 输入框与说明文字上）
- **目视描述**: 步骤树行（`[compile:start] compile start (button)` 等）越过 Command Log 区域的分割线，直接叠印在"语义探针"标题、输入框与按钮之上，两块内容均不可读。
- **程序化证据**:
  - 探针: `overlap-live2.mjs`（运行中每 500ms 采样 root/viewport/最后步骤行/探针面板几何）
  - 输出（`_tmp/console-uiux-audit/evidence-overlap-live.json`）:
    ```
    root(max-h-[35vh]): { top:234, bottom:514, h:280, overflow:"visible", scrollH:417, clientH:280 }
    viewport:           { h:417, clientH:417, scrollH:417, overflowY:"scroll" }
    lastNodeBottom: 651, probeTop: 531, overlapPx: 120
    ```
  - 根因链：`packages/ui/src/components/ui/scroll-area.tsx:10` 根节点仅挂 `nop-scroll-area relative`（该类**全仓无 CSS 定义**，`grep -rn nop-scroll-area packages --include="*.css"` 零命中）；Base UI ScrollArea Root 不自带 `overflow:hidden`。根节点被 `max-h-[35vh]` 截为 280px 盒子但 `overflow: visible`，内部 Viewport `size-full` 解析为 417px 高（clientH=scrollH=417 → 内部滚动永不触发），内容整体溢出根盒 137px，压到下方面板。
- **对照基准**: C2 无意外重叠 / C7 滚动容器行为 / 维度 O-B 控件锚定 / shadcn・Radix ScrollArea Root 惯例（`overflow:hidden` 于 root）
- **严重程度**: P1（等效 HIGH）——运行态高频路径，步骤树与探针同时不可读、溢出内容不可达（无任何滚动途径看到树尾部）
- **判级理由**: 高频主路径的功能可读性受损，非纯视觉瑕疵；同一根因已产生第二条缺陷（见 RUN-C7-08 死滚动区），系统性发现合并立案
- **用户影响**: 运行 spec 后，Command Log 超过 35vh 的部分叠在探针面板上，用户既读不到日志尾部也用不了探针；窗口高度越小时越严重
- **修复方向**: `packages/ui/src/components/ui/scroll-area.tsx` Root 类补 `overflow-hidden`（与 Radix 对齐），或将 Viewport 改为 `absolute inset-0` 使其不参与根盒高度解析；修复后同探针复测 runner 页两处 ScrollArea + playground 等其他消费方
- **复核状态**: 事实复核通过（探针可重跑）；fresh-session 判级复核待指派

### [RUN-C1/C4-02] 窄视口 800px 下工具栏与探针按钮行溢出被裁切（P2）

- **页面/路由**: `/__flux_test__` Runner 页顶栏（Runner/诊断 tab chips）与探针按钮行
- **主题/视口/状态**: dark+light / 800×800（窄视口必查项）/ 默认态
- **截图**: `_tmp/console-uiux-audit/matrix/runner-narrow-800-light.png`、`runner-narrow-800-dark.png`（右上"Runner"chip 裁剩"Runn"，探针按钮行 `dependencyImpact` 被切出视口）
- **目视描述**: 800px 视口时侧栏占 300px，主区工具栏右侧的 tab chips 被视口裁切；探针 6 按钮一行不换行，`dependencyImpact` 不可见不可点。
- **程序化证据**:
  - 探针: `evidence.mjs` §3 溢出扫描在 1280 下为空；窄视口判定由截图 + `app.tsx` 代码定位坐实
  - 代码证据: `app.tsx:230-231` tab chips 所在行 `flex items-center gap-2` 无 `flex-wrap`；`probe-panel.tsx:73` 按钮行 `<div className="flex gap-1.5">` 无 `flex-wrap`（探针输入行 63 行有 `flex-wrap`，同面板两行行为不一致）
  - 输出: 窄视口截图目测 + 宽视口 overflow 扫描 `[]`（仅窄视口触发）
- **对照基准**: C4 视口弹性（~800px 不塌不挤）/ WCAG 2.5.8 可达性（被裁按钮不可点击）
- **严重程度**: P2
- **判级理由**: 明显布局缺陷但仅窄视口触发；控制台主用视口为桌面宽屏，不升 P1
- **用户影响**: 分屏/半屏使用控制台时，"诊断"tab 与 `dependencyImpact` 探针完全不可达
- **修复方向**: `app.tsx:213` 工具栏行与 `probe-panel.tsx:73` 按钮行补 `flex-wrap`；与同文件已 wrap 的输入行对齐
- **复核状态**: 事实复核通过；判级复核待指派

### [RUN-H6?/INFO-03] 错误信息用 destructive Badge 呈现，长文本被 nowrap+overflow-hidden 静默截断（P2）

- **页面/路由**: `/__flux_test__` Runner 页顶栏错误条（`app.tsx:212` `<Badge variant="destructive">{error}</Badge>`）
- **主题/视口/状态**: 双主题均可触发 / run 启动失败、HTTP 失败、run-in-progress 三条错误路径
- **截图**: 未捕获到实触发帧（错误路径需 run-in-progress 竞态或 HTTP 失败，UI 内 Run 按钮在途时全部 disabled，无法从 UI 第二次点击触发；run-in-progress 路径在 WS 未就绪回退 HTTP 时可达）
- **目视描述**: （代码与组件取证）Badge 组件为 `h-5 w-fit whitespace-nowrap overflow-hidden` 单行胶囊，长错误文本被硬截断且无 title/tooltip/展开途径。
- **程序化证据**:
  - 组件证据: `packages/ui/src/components/ui/badge.tsx:8` 类串含 `h-5 w-fit shrink-0 overflow-hidden ... whitespace-nowrap`
  - DOM 读数（`evidence-final.json` badgeGeo）: 顶栏 Badge `whiteSpace: "nowrap", overflow: "hidden", h: 20`
  - 消费证据: `app.tsx:153-154、170、187` 三处 `setError(长字符串)`（含英文 HTTP 状态、run-in-progress 语义、watch 失败原因），均直接喂给 Badge
- **对照基准**: B.1 行业基准（错误提示应完整可读，长文本用 Alert/banner + 换行，非 Badge 胶囊）/ 维度 M 关键信息不可埋没
- **严重程度**: P2
- **判级理由**: 错误信息是失败排查的关键信息，静默截断等于信息丢失；但触发频率低（错误路径），不升 P1
- **用户影响**: run 启动失败时用户只能看到错误的前几十个字符，原因（如具体 HTTP 状态/超时）不可见
- **修复方向**: `app.tsx:212` 改用 `Alert variant="destructive"`（`packages/ui` 已有）或 `text-destructive text-xs` 多行文本块；保留 Badge 仅用于短状态
- **复核状态**: 事实复核通过（组件级证据确凿，页面级实触发帧缺位已如实标注）；判级复核待指派

### [DIAG-D4-04] Flake 表与失败 Top 表 th/td 零水平 padding，表头文本粘连（P3）

- **页面/路由**: `/__flux_test__` 诊断页 Flake 分类表、失败 Top 列表
- **主题/视口/状态**: light+dark / 1280 / 默认态
- **截图**: `_tmp/console-uiux-audit/matrix/diagnostics-light.png`（表头一行读作"flake 率失败/总计 切换"，三列文字粘连）
- **目视描述**: "flake 率""失败/总计""切换"三列头文本首尾相接，无列间呼吸感。
- **程序化证据**:
  - 探针: `evidence.mjs`/`run-fail.mjs` flakeGeo
  - 输出: `thPad: ["0px","0px"], tdPad: ["0px","0px"]`；表头宽度 `spec:301 分类:107 flake率:61 失败/总计:73 切换:34`
  - 根因: `packages/ui/src/components/ui/table.tsx:52-67` TableHead/TableCell 有意不带 padding（padding 交消费方），`flake-panel.tsx:67-91、125-145` 两个 `<Table>` 消费方均未补 `px-2` 类
- **对照基准**: D4 表格密度/列 gutter 惯例（shadcn Table 演示默认 `px-2 whitespace-nowrap`）
- **严重程度**: P3
- **判级理由**: 信息仍可读（列宽 + 文字左对齐可分辨），仅密度观感受损
- **用户影响**: 阅读表头与行数据时列边界靠字形切换辨认，扫读成本增加
- **修复方向**: `flake-panel.tsx` 两处 Table 的 TableHead/TableCell 补 `px-2`（或 `px-2 first:pl-0` 对齐表格左缘）
- **复核状态**: 事实复核通过；判级复核待指派

### [RUN-A5/F3-05] Loading 指示三处三样：无 Spinner、纯文本/脉冲文本混用（P3）

- **页面/路由**: Runner 页（Run 按钮 Running 态、scope-diff "读取中…"）与诊断页（flake 面板加载态）
- **主题/视口/状态**: 双主题 / 默认
- **截图**: `_tmp/console-uiux-audit/matrix/step-tree-after-run-dark.png`（Running 按钮纯文本）、`run-detail-failed-dark.png`（scope diff 加载态）
- **目视描述**: 运行中 spec 的 Run 按钮仅文字变"Running"无 spinner；scope-diff 加载态为纯文本"读取中…"；flake 面板为 `animate-pulse` 文本——同页三种模式。
- **程序化证据**:
  - 代码: `app.tsx:204`（`{runningSpec === spec ? 'Running' : ...}` 无 Spinner）；`scope-diff.tsx:83`（`读取中…` 纯文本）；`flake-panel.tsx:43`（`animate-pulse` 文本）
  - 编译 CSS: `animate-spin` 规则存在（3 处，Spinner 可用），未被消费
  - 长任务读数: a11y-axe-baseline 实跑 14.9s，期间无任何 Spinner（`evidence-run.json` resultsArea）
- **对照基准**: A5 耗时>2s 必须有指示（有文本但无 Spinner）/ B.1 行业基准（Loading = Spinner 组件 + 可选文本）/ F3 同类加载态跨页同模式
- **严重程度**: P3
- **判级理由**: 反馈存在（文本+run-state Badge），缺的是组件级 Spinner 与跨组件一致；不影响任务
- **用户影响**: 14 秒级长跑只靠文字区分 Running/idle，扫视效率低
- **修复方向**: 三处统一为 `Spinner` + 文本（`packages/ui` 已有 Spinner）；Run 按钮 `Running` 态加 `<Spinner className="size-3" />`，scope-diff 加载态复用 flake 面板的 pulse 模式或直接 Spinner
- **复核状态**: 事实复核通过；判级复核待指派

### [RUN-C7-06] 空态 Command Log ScrollArea 为 16px 死滚动区（P3，与 RUN-C2/O-01 同根因）

- **页面/路由**: `/__flux_test__` Runner 页空态（未运行任何 spec）
- **主题/视口/状态**: 双主题 / 默认
- **截图**: `_tmp/console-uiux-audit/matrix/runner-empty-dark.png`（"运行 spec 后此处显示…"文字位于 16px 视口之外）
- **目视描述**: 空态时 Command Log 区域出现一个声明了 `overflow-y: scroll` 但高度仅 16px、无内容可滚的视口；空态提示文本渲染在 ScrollArea 盒外。
- **程序化证据**:
  - 探针: `scroll-verify.mjs` scrollables 枚举
  - 输出: `{ dataSlot:"scroll-area-viewport", overflowY:"scroll", clientH:16, scrollH:16, dead:true, overscroll:"auto" }`（第二处 viewport，y=234 即 Command Log 区）
  - 根因: 与 RUN-C2/O-01 同一根因链（Root 无 overflow-hidden + Viewport 高度解析失效）
- **对照基准**: C7 嵌套滚动行为 / O-D 实体可辨（声明滚动却不可滚）
- **严重程度**: P3（单独看）；随 RUN-C2/O-01 一并修复
- **判级理由**: 空态下的死滚动区不影响任务，但同根因、一次修复收两症
- **用户影响**: 键盘/滚轮用户在空态会聚焦到 16px 可滚动区，Tab 序列出现无意义停点
- **修复方向**: 同 RUN-C2/O-01；另建议空态提示（`app.tsx:292`）移出 ScrollArea 或 ScrollArea 空态时不渲染
- **复核状态**: 事实复核通过（独立复现协调者提交的发现 1，判级一致）

### [SCROLL-C5-07] 三处 vh 硬上限滚动区未配 overscroll-behavior（P3，协调者发现 2 部分复核降级）

- **页面/路由**: Runner 页 run 列表（`app.tsx:196` `max-h-[70vh]`）、Command Log（`:290` `max-h-[35vh]`）、探针应答卡（`probe-panel.tsx:88` `max-h-[30vh]`）
- **主题/视口/状态**: 双主题 / 1280×800 与 1280×600 双高度
- **截图**: `runner-empty-dark.png`（常规）、`scroll-verify.mjs` 600px 读数
- **目视描述**: （结构性）滚动区高度封顶于窗口高度百分比而非 flex 剩余空间。
- **程序化证据**:
  - 探针: `scroll-verify.mjs` shortViewport
  - 输出: 600px 高视口下 `winScroll: false, docScrollH: 600` —— **未复现"矮窗口出双滚动条"**（页面无外层滚动，html/body 不溢出）；三处 viewport `overscroll: "auto"`（未 contain）
- **对照基准**: C7 嵌套滚动 / 协调者提交的发现 2
- **严重程度**: P3（较协调者预判降级）
- **判级理由**: "矮窗口双滚动条"未复现（页面根层无滚动面）；`overscroll-behavior:auto` 的链条滚动因无外层滚动面而影响有限；vh 上限使滚动区高度不随窗口高度合理伸缩（600px 高时 70vh=420px 仍可用）。结构性优化价值成立但用户影响低。
- **用户影响**: 极矮窗口下 run 列表占比失调；滚轮在滚动区边界行为未声明
- **修复方向**: 随 RUN-C2/O-01 修 ScrollArea 时一并：根布局改 flex `min-h-0`/`flex-1` 自适应形态 + viewport `overscroll-behavior: contain`
- **复核状态**: 事实复核通过（双高度实测）；判级复核通过（降级 P2→P3 依据：双滚动条未复现）

### [RUN-F4-08] 中英混排术语与双语标签并存（P3）

- **页面/路由**: 全 console
- **主题/视口/状态**: 双主题 / 全局
- **截图**: `runner-empty-dark.png`、`diagnostics-dark.png`
- **目视描述**: tab 对为"Runner / 诊断"（一英一中）、"Watch: on/off" 英文、"主题：暗/亮" 中文、结果徽标 "passed/failed" 英文、区块标题"Results / Command Log / 历史 Run / 失败 spec 明细"中英混合。
- **程序化证据**:
  - 代码: `app.tsx:230-231`（Runner/诊断）、`:214`（Runner · idle）、`:217`（Watch）、`history.tsx:126、162、182`（中文标题）、`app.tsx:248`（passed/failed Badge）
  - 探针: `evidence.json` themeToggle/watchToggle 文案读数
- **对照基准**: F4 术语与文案一致（同一概念不混用两种叫法；面向用户的语言统一）
- **严重程度**: P3
- **判级理由**: 开发者工具双语混排常见，无理解障碍；登记为一致性债
- **用户影响**: 中英切换的扫读成本；无功能影响
- **修复方向**: 择一语言基线（建议 tab 改"运行器/诊断"或"Runner/Docs"成对统一；状态徽标保留英文惯例 passed/failed 可接受，区块标题统一中英一侧）
- **复核状态**: 事实复核通过；判级复核通过

### [DIA-B3-09] 时长序列条语义色：failed=红 / passed=蓝主色（P3，观感疑点·待盲评）

- **页面/路由**: 诊断页"时长序列"
- **主题/视口/状态**: light+dark / 1280
- **截图**: `diagnostics-light.png`、`diagnostics-dark.png`（红色条与蓝色条混排）
- **目视描述**: 时长条按 failed/destructive 红、passed/primary 蓝着色；同屏多根蓝条红条交替，红色在"时长序列"语境下语义略超载（时长图非失败图）。
- **程序化证据**:
  - 代码: `flake-panel.tsx:108`（`point.failed > 0 ? 'bg-destructive' : 'bg-primary'`）
  - 探针: `evidence.json` trendBars 宽度读数（`4%/4%/15%/42%/15%`，`Math.max(4,…)` 最小宽度正常）
- **对照基准**: B3/B6 颜色语义（红=破坏性；此处红=该 run 含失败 spec，语义成立但与 R4b"时长条中性化"裁决方向相反）
- **严重程度**: P3
- **判级理由**: 语义可辩护（红确实标记含失败 run）；与报告面 R4b 已修的"时长条中性化"存在跨面不一致——控制台同款组件需复核是否同步（任务背景指定复核项，复核结论：**未同步**）
- **用户影响**: 扫读时长趋势时红色条吸引注意力到失败而非时长本身
- **修复方向**: 与 R4b 报告面裁决对齐：时长条改中性色（`bg-muted-foreground/60` 类），失败标记用徽标或条尾圆点，不整条染红
- **复核状态**: 事实复核通过；美学部分待盲评（P-4 未执行）

### [EMPTY-E6-10] 空态页面下部约 500px 空置，视觉重心偏上（P3，观感疑点·待盲评）

- **页面/路由**: Runner 页空态
- **主题/视口/状态**: 双主题 / 1280×800
- **截图**: `_tmp/console-uiux-audit-scroll-probe.png`（协调者提供）、`runner-empty-dark.png`
- **目视描述**: "尚无结果"与探针面板之间、探针面板之下均为空置区；内容全部压在页面上部 ~380px。
- **程序化证据**:
  - 探针: `scroll-verify.mjs` emptyGap
  - 输出: `probeBottom: 386`（内容底）vs 视口 800——下部约 414px 空置。**复核修正协调者读数**：其"Command Log 与探针面板之间留白过大"实为 flex-1 section 空置（gap=-517 为 section 全高），两者之间实际为 `mt-2 pt-2 border-t` 分隔（间距 6+8px，正常）；留白主体在探针面板之下，非两块之间断裂
- **对照基准**: E6 空态任务引导 / 维度 D 视觉重心
- **严重程度**: P3
- **判级理由**: 空置是 flex-1 未填充的自然结果，非间隔缺陷；作为观感疑点登记，是否补空态插画/引导卡待盲评裁决
- **用户影响**: 首屏 3 秒可答三问（E1 通过），但空态观感偏"半成品"
- **修复方向**: 可选：空态时在 Results/Command Log 区补一张轻量引导卡（示例 spec 快跑入口）；或维持现状（工具型页面可接受）
- **复核状态**: 事实复核通过（含对协调者读数的修正）；美学待盲评

---

## 误报排除记录（不复立案）

| 疑点                                           | 排除依据                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| "light 主题切换后页面仍是暗色"（IAB 会话初见） | IAB 截图面强制暗色画布伪影（见 env-note）；headless Chrome 像素采样 light=rgb(255,255,255)、dark=rgb(11,12,14)，主题切换链路正确                 |
| "Run 按钮 hover 无反馈"                        | hover probe 落在 disabled 按钮（运行中）无效；`hover:bg-primary` 编译规则存在于 console.css（2 处），shadcn hover 链路完整，不改判               |
| "dark 下正文不可读"                            | 全要素对比度抽样（标题/正文/muted/徽标/禁用，双主题）最低 7.24:1，全部 ≥4.5:1（`evidence.json` contrastLight/contrastDark）                      |
| "可点击目标 <24px"                             | 全按钮扫描 `targetSizes: []`（`evidence.json` §2）                                                                                               |
| "1280 下横向溢出"                              | 全页 scrollWidth 扫描空（`evidence.json` §3）                                                                                                    |
| "focus 不可见"                                 | 三类控件 focus 后 outline 1–2px 有色（`evidence.json` focusLight/focusDark；dark 诊断 chip outline rgb(153,166,180) 对深底 ≥7:1）                |
| "主题 toggle aria 状态失真"                    | `aria-pressed=true` 与 `data-mode=dark`、文案"主题：暗"三者同步（`evidence.json` themeToggle）                                                   |
| "watch 切换无反馈"                             | 点击后文案 `Watch: off → Watch: on` 且 variant default/outline 切换（`evidence.json` watchToggle）                                               |
| "run 详情打不开"                               | 详情打开正常：`失败 spec 明细`、"该 run 无失败 spec"、Escape-able drawer（tabIndex=0 + aria-label + onKeyDown，`run-fail.mjs` failDetail）       |
| "run-in-progress 双击报错不可达"               | Run 按钮在途时全部 disabled（`evidence-final.json` runButtonsWhileRunning），该错误路径实际不可由 UI 双击触发（ Badge 截断风险仍立案于 INFO-03） |

## 既有台账复核（任务背景指定）

- **R2 已修（探针面板 opacity-55 提示、状态图标）**: 复验通过——probe hint computed contrast 7.46:1（light）/7.24:1（dark）；探针卡三态图标（Check/CircleX/Clock+animate-pulse）与 Badge 状态并存（`probe-cards-verified-dark.png`）。未复发。
- **R4b/R5 已修（chip 徽标对比、搜索框重叠、时长条中性化）**: chip 徽标与搜索框在控制台无同款组件（无搜索框）；**时长条未同步中性化**（见 DIA-B3-09），已登记。

---

## 评分卡（scene × state 矩阵）

| 页面/场景                   | A 交互         | B 颜色                     | C 布局                  | D 间隔            | E 排布 | F 一致性      | G 设计器 | H 弹层 | I–O                   | 总评       |
| --------------------------- | -------------- | -------------------------- | ----------------------- | ----------------- | ------ | ------------- | -------- | ------ | --------------------- | ---------- |
| Runner（空态）              | pass           | pass                       | warn(C7 死滚动区)       | pass              | pass   | warn(F4 混排) | —        | —      | warn(A5)              | 有小风险   |
| Runner（运行态）            | pass           | pass                       | **fail(C2 步骤树叠印)** | pass              | pass   | warn(F4)      | —        | —      | warn(A5 Running)      | **有风险** |
| Runner（窄视口 800）        | fail(按钮被裁) | pass                       | fail(C4 溢出)           | pass              | pass   | warn          | —        | —      | pass                  | 有风险     |
| 诊断（列表+统计）           | pass           | warn(B3 时长条语义·待盲评) | pass                    | fail(D4 表头粘连) | pass   | warn(F4)      | —        | —      | pass                  | 有小风险   |
| 诊断（失败明细+scope diff） | pass           | pass                       | pass                    | pass              | pass   | pass          | —        | —      | warn(A5 读取中纯文本) | pass       |

维度计分口径：pass=无 P0–P2 发现；warn=仅 P3；fail=存在 P0–P2；不适用标 —。

## Top 缺陷清单

1. **RUN-C2/O-01（P1）**: 步骤树溢出叠印探针面板 + 内部滚动失效（根因：ui ScrollArea Root 无 overflow-hidden）
2. **RUN-C1/C4-02（P2）**: 窄视口工具栏/探针按钮行溢出被裁
3. **INFO-03（P2）**: 错误信息 Badge 静默截断
4. **DIAG-D4-04（P3）**: 表格零 padding 表头粘连
5. **RUN-A5/F3-05（P3）**: loading 三处三样无 Spinner

## 建议修复批次

- **批次 1（P1，随 ui 组件修复全仓受益）**: `packages/ui/src/components/ui/scroll-area.tsx` Root 补 `overflow-hidden`（或 Viewport `absolute inset-0`）→ 同时收掉 RUN-C2/O-01 与 RUN-C7-06；修复后按 B.6 同探针复测 runner 页（空态死滚动区消失、运行态无叠印、35vh 内部可滚）+ 类扫描其他 ScrollArea 消费方
- **批次 2（P2）**: ① `app.tsx:213` 工具栏 + `probe-panel.tsx:73` 按钮行补 `flex-wrap`；② `app.tsx:212` 错误条改 Alert/多行文本
- **批次 3（P3，quick wins）**: ① flake 两表补 `px-2`；② 三处 loading 统一 Spinner；③ 时长条中性化对齐 R4b；④ 术语统一；⑤ 空态引导卡（待盲评后定）
- **批次 4（流程）**: 本报告经 fresh-session 独立复核 + 美学条目 P-4 盲评后，将批次 1–3 登记入 `docs/backlog/` 或 roadmap

## 附：产出物索引

- 截图（light+dark × 状态矩阵）: `_tmp/console-uiux-audit/matrix/`（runner-empty / diagnostics / run-detail / probe-cards / runner-narrow-800 / step-tree-overlap-live / result-detail-failed，双主题齐备）
- 探针脚本: `_tmp/console-uiux-audit/{shoot,probe-dark,evidence,run-matrix,run-fail,scroll-verify,final-probe,overlap-live,overlap-live2}.mjs`
- 探针输出: `_tmp/console-uiux-audit/{evidence,evidence-run,evidence-scroll,evidence-final,evidence-overlap-live}.json`
- 协调者提交探针图（已复验）: `_tmp/console-uiux-audit-scroll-probe.png`

---

## 修复登记（2026-11-30 追加）

执行方式：独立执行子代理按本报告为唯一修复依据；修复前后均为真实 Chrome 程序化取证（`data-mode` 显式设定回读，无 `.dark` 注入）；修复后材料 `_tmp/console-uiux-fixes/`（`evidence-fixes.json` + `matrix/` light+dark × 空态/步骤树/诊断/窄视口/错误横幅），供 fresh 复核与盲评。

| 条目                          | 判级           | 处置                                                                                                                                                                                                                                                                        | 提交                  | 修复后读数（vs 修复前）                                                                                                                    |
| ----------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| RUN-C2/O-01 步骤树溢出叠印    | P1             | ui `scroll-area.tsx`: Root 补 `overflow-hidden`（退役死类 `nop-scroll-area`）+ Root `flex flex-col` + Viewport `min-h-0 flex-1`（仅 overflow-hidden 不够：`height:100%` 在 max-h 截断的 auto 父级不解析，真机实测 viewport 820 vs root 280）+ Viewport `overscroll-contain` | 4d982ef37             | overlapPx 120→**0**；rootH=280=viewportH；内部可滚、底部可达；末行不越界（dark+light 同读数）                                              |
| RUN-C7-06 空态 16px 死滚动区  | P3（同根因）   | 同上 + `app.tsx` 空态提示移出 ScrollArea（空态不渲染 ScrollArea）                                                                                                                                                                                                           | 4d982ef37 + cfa53eca9 | deadViewports **1→0**；`hintInsideScrollArea=false`                                                                                        |
| RUN-C1/C4-02 窄视口控件被裁   | P2             | `app.tsx` 工具栏行 + `probe-panel.tsx` 按钮行补 `flex-wrap`                                                                                                                                                                                                                 | cfa53eca9             | 800/600 宽 clippedButtons **6→0**；两行 computed `flex-wrap: wrap`；400 宽因 300px 固定侧栏仍有裁切（audit 范围为 800，如实登记不扩scope） |
| INFO-03 错误 Badge 静默截断   | P2             | `app.tsx` 错误条改 `role=alert` + `whitespace-pre-wrap break-words` 可换行横幅 + 关闭按钮；走 WS 回退双 POST 409 真实路径触发取证                                                                                                                                           | cfa53eca9             | `truncated=false`、overflowX visible、全文渲染（"已有运行在途（run-in-progress）"）                                                        |
| DIAG-D4-04 表头粘连           | P3             | `flake-panel.tsx` 两表 th/td 补 `px-2`                                                                                                                                                                                                                                      | 7d8f4b40e             | thPad/tdPad **0px→8px**（两表）                                                                                                            |
| RUN-A5/F3-05 loading 三处三样 | P3             | Run 按钮 Running 态、run-state Badge、flake 面板、scope-diff 统一 `Spinner`+文本                                                                                                                                                                                            | cfa53eca9 + 7d8f4b40e | 延迟路由实捕两处加载态 `hasSpinner=true`（`animate-spin size-3` + aria-label）                                                             |
| DIA-B3-09 时长条语义色        | P3（待盲评）   | 对齐 R4b：条改 `bg-muted-foreground/60`，failed 用条尾 destructive 圆点 + title                                                                                                                                                                                             | 7d8f4b40e             | barClass 全量中性色、failedDot 与 failed run 一一对应；盲评材料 `matrix/diagnostics-{dark,light}.png`                                      |
| RUN-F4-08 中英混排            | P3             | tab Runner→运行器；Results→结果；Command Log→命令日志；历史 Run→历史运行；Watch→监视：开/关；状态徽标保留 passed/failed 英文惯例                                                                                                                                            | cfa53eca9 + 7d8f4b40e | 面内标题/tab 文案单一化（terms 读数在 evidence-fixes.json）                                                                                |
| SCROLL-C5-07 vh 硬上限        | P3（复核降级） | 按 audit 复核结论取舍：双滚动条未复现、600px 高可用 → 维持 vh 上限不做 flex 重构，仅组件级 `overscroll-behavior: contain`                                                                                                                                                   | 4d982ef37             | 全部 viewport `overscroll: contain`                                                                                                        |
| EMPTY-E6-10 空态下部空置      | P3（待盲评）   | 维持现状（audit：flex-1 未填充自然结果，工具页可接受；引导卡待盲评裁决）                                                                                                                                                                                                    | —                     | 盲评材料 `matrix/empty-{dark,light}.png`                                                                                                   |

回归：flux-test-server **288/288**（基线保持）、ui 374/374、ScrollArea 其余消费包（flux-code-editor 121 / flux-renderers-data 1186 / word-editor-renderers 166）typecheck+test 全绿；affected 包 lint/build exit 0；`pnpm check` 残红经 HEAD stash 对照归因 = HEAD 自身既有（mmr 在途工作面），本批零新增命中。reporter/viewer 面未触碰；mmr 在途脏文件零接触。fresh-session 独立复核与 P-4 盲评仍待协调者指派。

---

## 独立复核（2026-11-30 fresh-session 追加）

方法：只读本审计报告 + 修复登记章，live repo 独立探针取证（真实 headless Chrome，data-mode 显式设定回读，无 `.dark` 注入），不采信登记章自报读数。材料 `_tmp/console-uiux-verify/`（probe1*.json / probe2.json / probe3*.json / probe4.json + matrix/ 截图）。探针读数（fix commit 4d982ef37 / cfa53eca9 / 7d8f4b40e 均在 HEAD）：

- **P1 RUN-C2/O-01 + RUN-C7-06**：a11y-axe-baseline 运行态全程采样（n=21），clip-aware 视觉叠印 **0px**、elementFromPoint 探针面板无步骤树遮挡（layout rect 未裁剪读数 120px 系 getBoundingClientRect 不反映 overflow 裁剪，非视觉叠印）；root overflow=hidden、viewport 280/417 内部可滚、scrollTop 触底可达；空态死滚动区 **0**、空态提示 `hintInsideScrollArea=false`、全部 viewport `overscroll: contain`。
- **P2 RUN-C1/C4-02 + INFO-03**：800×800 / 800×600 不可达裁切控件 **0**（400px 仍有 6 个被裁 = 登记章如实）；探针按钮行 6 按钮 `flex-wrap: wrap`；409 错误横幅 `role=alert` + `pre-wrap` + `break-words` + `overflowX: visible`、h=42 多行全文、关闭按钮在位。
- **P3 抽验**：诊断页 th/td padding **8px**（9 列两表）；`/api/flakes` 延迟路由实捕加载态 `animate-spin` + aria-label（flake 面板/app.tsx 三处源码级统一）；时长条 20 根全量 `bg-muted-foreground/60`、destructive 整条 **0**，failed 圆点 3 枚带 title 一一对应；术语面内统一（运行器/诊断/监视：开/关/结果/命令日志）。
- **共享组件回归**：playground #code-editor 变量面板 ScrollArea 消费面 root `flex flex-col overflow-hidden` + viewport `min-h-0 flex-1 overscroll-contain`，内容适配无死区无溢出；`nop-scroll-area` 死类全仓零残留。
- **遗留裁决**：EMPTY-E6-10 维持现状可接受（实测 probeBottom=412 / 800，下部 ~388px 空置与登记一致，flex-1 自然结果）；SCROLL-C5-07 维持 vh 上限可接受（600px 高视口实测无窗口级滚动、无双滚动条）。
- **抽验测试**：flux-test-server **288/288**、ui **374/374** 本机复跑通过。

**复核结论：closed**（P1/P2/P3 全部核销，遗留裁决合理、400px 裁切登记如实；美学条目 P-4 盲评不在本次范围）。

---

## 后续追修索引（2026-12-01 滚动条设计全面修正）

需求方第三轮实机复看指出滚动条自身设计问题（诊断页三滚动条 + 历史列表 200 条 21px thumb 不可拖、sticky 组头遮挡 thumb、`bg-border` 过重常驻、原生滚动条风格割裂），已在独立台账 [`docs/audits/2026-12-01-scrollbar-design-fix.md`](./2026-12-01-scrollbar-design-fix.md) 完成 Console + Report Viewer 全量 17 滚动面排查与修复（`ScrollArea` 组件契约升级 + 诊断页历史分页 20/页 + `tokens.css` 原生滚动条对齐，CDP 双主题 72/72 断言通过）。
