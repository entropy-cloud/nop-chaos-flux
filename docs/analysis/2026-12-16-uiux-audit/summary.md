# UI/UX 走查 — mes-andon-material(R1,2026-12-16)

> Skill: `docs/skills/ui-ux-audit-prompt.md`。范围:mes-andon-material 页,**聚焦主内容操作区**(floating-panel 快捷面板、floating-bubble、发起表单弹层、swipe-cell 行内操作)+ 上一会话已立案的壳层 Badge 配色。执行:主会话(agent),截图落 `_tmp/visual-inspection-2026-12-16/`。

## Surface Annex

- 入口: `pnpm dev` → `http://localhost:5173/#/complex-pages/mes-andon-material`
- 主题切换: 根节点 `data-mode`（探针显式设置并回读,P-2）
- 状态矩阵覆盖: dark(必查)+light(必查)@1280;弹层打开态;操作区几何探针。未覆盖: 窄视口专项、swipe-cell 拖拽中间态帧捕获(列为复检轮补测)。

## 评分卡

| 页面                      | A 交互 | B 颜色      | C 布局 | D 间隔 | E 排布      | F 一致性 | H 弹层      | I–O           | 总评   |
| ------------------------- | ------ | ----------- | ------ | ------ | ----------- | -------- | ----------- | ------------- | ------ |
| mes-andon-material        | pass   | fail(B5,F7) | pass   | pass   | fail(E2,F3) | fail(F6) | fail(H3/H5) | fail(O-G,M,N) | 有风险 |
| playground 复杂页壳(横切) | pass   | fail(B5)    | pass   | pass   | pass        | pass     | —           | —             | 有风险 |

## 发现清单

### [andon-O-G-01] 操作区调试态文案直出（反馈通道污染）

- **页面/路由**: `/#/complex-pages/mes-andon-material`
- **主题/视口/状态**: dark+light / 1280 / 默认态与弹层态
- **截图**: `_tmp/visual-inspection-2026-12-16/operation-area-dark.png`、`form-dialog-dark.png`
- **目视描述**: 面板左上角灰字「当前锚点：0」;弹层内「查看位置：0」「已录快捷数量：」均为内部状态直出给用户。
- **程序化证据**:
  - 探针: `document.querySelector('[data-testid="mes-andon-material-panel-caption"]').textContent`
  - 输出: `"当前锚点：0"`;同法取到 `"查看位置：0"`、`"已录快捷数量："`,弹层标题「发起异常/叫料」与表单 caption 完全重复(titleText===caption==="发起异常/叫料")。
- **对照基准**: skill 维度 O-G 类(反馈通道污染:「没承诺但弹出来了」)/维度 M(调试文案当任务引导);NN/g 界面文案应面向任务而非实现状态。
- **严重程度**: P2
- **用户影响**: 用户看到的是实现状态 dump 而非任务信息,面板首行被无任务价值的文案占据。
- **修复方向**: schema 改造——三处状态读数改 `sr-only`(保留 testid 供 e2e 断言,`replication-mes-andon-material.flux-spec.ts:483/524/603` 依赖);删除与弹层标题重复的 form caption。
- **复核状态**: 未复核

### [andon-M-01] floating-panel 空壳:220px 高度仅承载一个按钮

- **页面/路由**: 同上
- **主题/视口/状态**: dark / 1280 / 面板 anchor=220
- **截图**: `operation-area-dark.png`
- **目视描述**: 面板 220px 高,内容仅拖拽把手(24px)+caption(18px)+一个 32px 按钮,约 140px 纯空白。
- **程序化证据**:
  - 探针: 面板 rect(373×220)× 子元素高度序列
  - 输出: `handle h=24, handle-bar h=4, content h=196(内含 caption 18 + button 32)`,内容占空比 <25%。
- **对照基准**: 维度 M(产品完成度:空壳)/维度 E6(首屏任务引导);行业惯例(上游 MES 底部操作条:快捷动作 + 主操作组合)。
- **严重程度**: P2
- **用户影响**: 用户需到画布列表找操作,面板唯一功能(发起异常/叫料)淹没在空白里,不像操作区像占位块。
- **修复方向**: schema——主按钮改全宽(h-10、w-full),caption 移除后面板以按钮+把手构成紧凑操作条;后续可加未关闭任务统计等真实任务信息(不在本批)。
- **复核状态**: 未复核

### [andon-E2-01] 面板主操作按钮权重不足（110×32 右浮小按钮）

- **页面/路由**: 同上
- **主题/视口/状态**: dark+light / 1280 / 面板默认
- **截图**: `operation-area-dark.png`、`operation-area-light.png`
- **目视描述**: 「发起异常/叫料」primary 按钮仅 110×32px,与调试文案同行右浮。
- **程序化证据**:
  - 探针: `btnRect = {w:110.9, h:32}`;padding `0px 10px`
  - 输出: 高 32px < 移动触控建议 44px(skill B.1 触摸目标行;WCAG 2.5.8 下限 24 达标)。
- **对照基准**: skill 附录 B.1(触摸目标 icon-only≥32、建议 44;移动底部主操作全宽惯例 shadcn mobile 模式);维度 E2(主操作视觉权重)。
- **严重程度**: P2
- **用户影响**: 页面最高频操作是面板上视觉权重最低的元素之一,误触率与可发现性双差。
- **修复方向**: schema——按钮 `className: "h-10 w-full"`(高度 40px、全宽)。
- **复核状态**: 未复核

### [andon-B5-01] floating-bubble 背景透明,light 下几乎不可见

- **页面/路由**: 同上
- **主题/视口/状态**: light(主证据)+dark / 1280
- **截图**: `operation-area-light.png`(右缘 48px 白圈)
- **目视描述**: light 态气泡与背景融为一体,仅剩投影;dark 态也只是暗圈。
- **程序化证据**:
  - 探针: `getComputedStyle(bubble).backgroundColor`
  - 输出: `rgba(0, 0, 0, 0)`(双主题同);根因链——`floating-bubble.tsx:191` 内联 `background: 'var(--nop-floating-bubble-bg)'` **无 fallback**,而该 token 全仓未定义(grep 仅 `styles.css:129` 的 CSS 规则带 fallback,被内联样式覆盖)。`--nop-floating-panel-bg` 有定义(replication.css:68/74),bubble 没有。
- **对照基准**: WCAG 1.4.11(非文本对比 ≥3:1);维度 B5(dark 平价反向:双主题皆缺陷)/V6 实体可辨;styling-system.md 令牌契约。
- **严重程度**: P1(功能入口默认不可见)
- **用户影响**: 快捷动作入口默认配置下用户找不到——"无法完成任务"级入口丢失,降 P1 因列表操作仍可达。
- **修复方向**: renderer Fix——`floating-bubble.tsx` 内联样式补 fallback `var(--nop-floating-bubble-bg, #3b82f6)`(fg 同理 `#ffffff`);加回归单测断言内联样式含 fallback(dist CSS 选择器守卫按 P-1)。
- **复核状态**: 未复核

### [andon-H5-01] 弹层主操作「提交发起」沉底,初屏不可见

- **页面/路由**: 同上(发起异常/叫料弹层)
- **主题/视口/状态**: dark / 1280×720 / 弹层打开
- **截图**: `form-dialog-dark.png`
- **目视描述**: 弹层 688px 高超出 720 视口,body 内部滚动(sh=791/ch=658),提交按钮初屏在视口外(bottom=865>720)。
- **程序化证据**:
  - 探针: submit rect + 可滚动祖先链
  - 输出: `{scrollChain: [{slot: "dialog-body", sh: 791, ch: 658, oy: "auto"}], submitBottom: 865.4, submitInViewport: false}`
- **对照基准**: 维度 H3(高度 ≤ 视口)/H5(footer 主操作右对齐可见)/H8(滚动发生在 body、footer 固定);表单 actions 渲染在 body 滚动流内而非 footer 是 renderer 级契约缺口。
- **严重程度**: P1(高频主路径:发起异常/叫料必经提交;按升降级规则 P2 高频主路径升 P1)
- **用户影响**: 长表单(拍照/明细行/键盘录入)填完后找不到提交按钮,必须继续滚动才能发现。
- **修复方向**: 本批不做 renderer 契约改造(form actions→dialog footer 固定属跨包行为变更)——schema 层减重(删重复 caption、紧凑布局)缓解;renderer 级修复入 successor plan。
- **复核状态**: 未复核

### [andon-F6-01] swipe-cell「关闭」destructive 无确认链路

- **页面/路由**: 同上
- **主题/视口/状态**: dark / 1280 / 行内操作
- **目视描述**: 左滑行「关闭」为 destructive variant,直接 ajax close,仅成功 toast,无确认无撤销。
- **程序化证据**:
  - 探针: schema 代码证据 `page-schemas/mes-andon-material.json:175-194`(onClick 直连 ajax,无 confirm)
  - 输出: `built-in-actions.ts:196` 存在 `confirm` action 可用未用。
- **对照基准**: skill F6(行级危险操作=至少确认或 toast 撤销;批量/危险=确认对话框);B.1 删除确认行。
- **严重程度**: P2
- **用户影响**: 误滑误点直接关闭任务,不可逆(需重新发起),现场高频误触场景。
- **修复方向**: schema——「关闭」onClick 前置 `confirm` action。
- **复核状态**: 未复核

### [andon-B5-02] 壳层 feature Badge 亮紫底深色字,dark 未反转（系统性）

- **页面/路由**: `/#/complex-pages/*` 全部复杂页(横切)
- **主题/视口/状态**: dark / 1280
- **截图**: `page-top-dark.png`
- **目视描述**: 顶部 feature 标签(notion-bar 播报等)亮紫底+近黑字,与暗色壳强烈冲突。
- **程序化证据**:
  - 探针: token 追溯——Badge secondary=`bg-secondary text-secondary-foreground`;`theme-tokens/src/styles.css:142` light `--secondary: 255 92% 90%`、`:206` dark `--secondary: 255 92% 86%`(未反转),foreground 两侧均深色(222 72% 24% / 217 89% 26%)。
  - 输出: dark 下 bg 亮度 86%、fg 亮度 ~26%,对比刺眼且语义错位(secondary 本应是低强调表面)。
- **对照基准**: 维度 B5(dark 专有缺陷)/B3(语义);theme-tokens dark 块自身惯例(参照 `--secondary-surface: 217 30% 20%` 已做暗色化)。
- **严重程度**: P2(系统性:所有 `bg-secondary` 消费方)
- **用户影响**: 每个复杂页顶部一排高突兀色块,视觉权重压过页面标题。
- **修复方向**: 双管——①showcase 标签 Badge `variant="secondary"→"outline"`(`complex-pages-showcase.tsx:181`);②theme-tokens dark 块 `--secondary` 改低亮度表面档(如 `217 30% 24%`)、`--secondary-foreground` 改亮字档,修复后全仓 `bg-secondary` 消费面同探针复检。
- **复核状态**: 未复核

### [andon-L-01] floating-bubble 无 role/aria-label

- **页面/路由**: 同上
- **程序化证据**:
  - 探针: `floating-bubble.tsx:172-205`——可点击拖拽 div,无 `role`、无 `aria-label`、无 `tabIndex`。
  - 输出: 键盘/读屏用户不可达。
- **对照基准**: 维度 L(icon-only 可交互元素必须有有意义 aria-label);WCAG 2.1.1。
- **严重程度**: P3(与 B5-01 同根修复面)
- **修复方向**: renderer Fix——绑定 onClick 时 `role="button"` + `tabIndex={0}` + `aria-label`(schema 可传,默认「快捷动作」);Enter/Space 触发 onClick。
- **复核状态**: 未复核

## 误报排除记录

- notice-bar warning 琥珀配色:渲染正常(B3 语义正确),用户第一轮反馈的"紫色黑字"实为壳层 Badge(andon-B5-02),非 notice-bar。
- swipe-cell 右侧按钮 rect 越画布(x>940):滑出隐藏态的常态位置,非缺陷。
- 弹层宽 560px 在移动复刻页:playground 桌面宿主形态,H9 窄视口留复检轮。
- 面板覆盖列表末行:replication.css:178 有意 `padding-bottom: 224px` 补偿,白名单。

## Quick Wins(本批即修)

andon-B5-01(1 行 fallback+测试)、andon-B5-02①(1 个 variant 改动)、andon-F6-01(schema confirm)。

## 复检对比(2026-12-16 修复后,同探针)

| 发现                      | 修复前读数                                              | 修复后读数                                                                                                                         | 判定                |
| ------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| andon-B5-01 bubble 透明   | `backgroundColor: rgba(0,0,0,0)`(双主题)、无 role/label | `rgb(59,130,246)`(light+dark)、`role=button`+`aria-label=快捷动作`+`tabindex=0`                                                    | ✅ 关闭             |
| andon-O-G-01 调试文案     | caption 可见 18px 文本「当前锚点：0」                   | panel caption `repl-sr-only` 1×1px、viewer-index/quick-qty 1×1px(文本保留供 e2e)、form caption 节点删除(标题唯一化,`titleCount:1`) | ✅ 关闭             |
| andon-M-01/E2-01 面板按钮 | 110×32 右浮小按钮                                       | 373×40 全宽                                                                                                                        | ✅ 关闭             |
| andon-F6-01 关闭无确认    | 点击直接 ajax                                           | `[role=alertdialog]`「确认关闭该任务？关闭后需重新发起。」(取消/确认),确认后 toast「任务已关闭」                                   | ✅ 关闭(实页端到端) |
| andon-B5-02 Badge 紫色    | `rgb(203,186,252)` 亮紫底+深字                          | `rgba(0,0,0,0)`+outline 边框 `rgb(31,42,61)`+亮字(dark)                                                                            | ✅ 关闭             |
| andon-H5-01 提交沉底      | submit 初屏不可见                                       | 未变(deferred,见 plan Deferred But Adjudicated;schema 减重已降低滚动距离)                                                          | ⏸ successor         |
| andon-L-01 bubble a11y    | 无 role/label                                           | role/tabIndex/aria-label/键盘触发(单测钉住)                                                                                        | ✅ 关闭             |

**P-1 过程记录**:首次复检发现 schema 内 `sr-only` 未生成 CSS(caption 128×4px)——schema JSON 类名不在 Tailwind 编译保证内;改用 replication.css 自定义 `.repl-sr-only` 后复测 1×1px。教训:schema 类名落 CSS 必须以 computed style 探针守卫,不得以类名存在为凭。

**环境备注(env-note)**:Vite dev server 对经符号路径写入的 JSON 变更不失效 transform 缓存,复检前需重启 dev server;两轮复检数据均取自重启后的新鲜构建。

复核状态:以上 6 项已由实现者自证(实页探针);按 §⑦ 阶段 3 须独立复核 agent 复核后收口(见 plan closure audit)。

## 台账去重对照

- 与 `docs/backlog/` 既有 interaction-state-quality-roadmap 无同根因在案行(G 类为本页新增)。
- `--secondary` dark 未反转未在既有 bugs/lessons 登记,新案。
