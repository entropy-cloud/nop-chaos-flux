# DSH 视觉一致性核对总清单（2026-12-14，四路独立子agent审计）

> 依据：导出 PNG（deepseek-harness-visual 13 张 + ai-capability-m2 8 张）多模态目检 + `~/ai/deepseek-harness` 源码级样式证据（file:line）。
> 结论：**P2×28 + P3×27 = 55 项不匹配**。正面确认：TextShimmer 动画几何逐值一致、stopped 徽标/三态工具行/回合折叠/fork 分隔/审批接管/steer-Stop-Continue/toast 均真实呈现。

## A. Composer/HITL（7 P2 + 7 P3）

P2：

1. Composer 无胶囊卡形态（DSH：radius-panel 单卡含文本+控制行+hairline+软阴影；replica 多行平铺）
2. 斜杠命令 chips 常驻（DSH 仅 "+" 或 `/` 触发菜单）
3. ContextMeter 应为卡片下方小环+百分比（点击弹面板），现为宽 progress 条
4. Stop 应为蓝色圆形+圆角方块 glyph（同发送位），现为红色 destructive 方块
5. 审批卡缺警告条/StateDot/"等待审批"头 + 15px/500 标题 + 13px 代码字体命令块
6. Question 卡缺编号选项 chip/选中高亮/分页器/Skip/最小化关闭
7. Toast 应为顶部居中深色横幅（composer 列锚定），现为右下白色卡

P3：steer 应为发送位 tooltip/label 切换；Continue 应为发送位三角图标；运行期焦点环应去除（蓝色 caret 为信号）；模型/计划应为卡内无标签 chip；Enter/Esc 提示不可见；附件并入 "+" 圆钮；（占位）

## B. 框架/会话列表/右栏（11 P2 + 5 P3）

P2：

1. 层级色调反了（DSH 左栏 bluish-50 灰底、中央白底；replica 相反）
2. 选中会话行应为 6% 深灰 12px 圆角填充（无描边）
3. 会话行：操作图标 hover-only、加 leading 状态点、10px 相对时间
4. 缺 workspace 分组头
5. "+新建会话" 应为全宽 38px 居中条（12px 圆角 hairline）
6. 左栏宽应 280（264–420 clamp）+拖拽手柄
7. 右栏应为帧宽 ~45% 比例 + 拖拽手柄（现固定 320）
8. 会话头缺面包屑链
9. 缺视图 tabs 行
10. 右栏 tab 应为顶部全宽 strip（非右上浮动 pill 组）
11. 终端块应白底 13px label-primary（现灰底 12px）

P3：hairline 应 rgba(0,0,0,0.12)（现偏蓝 #e4e8ef）；多余 frame-top 描边；会话行高 32px/20px；搜索入 section header；头行 ~30px/10px inset。

## C. 消息流（7 P2 + 8 P3）

P2：

1. assistant 应为全宽透明叙述文（14px/24px、块距 16px、无底/边/头像）
2. user 气泡应淡蓝 rgb(237,243,254)+深字（现饱和蓝底白字）
3. user 气泡单表面 radius 20px（现双层卡+hairline 环）
4. reasoning 行应为 24px 左对齐流行（think 图标+点分隔+截断摘要），非居中灰卡
5. 工具行应为 24px 无边框流线（状态靠 glyph/摘要色），展开体行下内联（IN/OUT 卡+4px 缩进）
6. 回合折叠条应为底 hairline 左对齐时长行（tabular 数字+旋转 chevron），非居中标题卡
7. usage 应为透明 ghost pill（图标+consumed N）；时长归回合行、模型仅入弹窗

P3：user 气泡 max-width 70.2%/82% 帽；附件 240×64 文件卡；时长归回合行（reasoning 标题留 think 标签）；展开体去左边框改 22px 缩进；exit 徽标仅失败态内联中性胶囊+红点（去掉成功 exit-0）；inherited 行加 14px branch 图标/13px tertiary/gap 12px/底距 20px；assistant 内距 16px。

## D. M2 能力/token（3 P2 + 7 P3）

P2：

1. shimmer 色过重（DSH light=黑 30% mix、dark=白 45%；replica 0.9 近黑且无暗色覆盖）
2. exit-code 徽标应为中性胶囊+红点、内联摘要后缀（失败态才出现；现绿描边独立行）
3. 聊天态 shimmer 缺 deep-diving 蓝色 override（DSH ChatView 作用域蓝 mix）

P3：stopped 应为无边框 hover-fill 11px quiet tag；turn-error 应粗红标题+副消息两行；max-tokens 应琥珀粗标题+hint；error 语义色应 rgb(236,19,19)（现 red-400）；warning 应 amber-500；diff-totals 应内联 `+N -M`（ASCII 连字符、折叠态 inherit 色）；loading 应加时长时钟（whale tail 可选）。

## 正面确认

TextShimmer 动画几何逐值一致（1.5s/0.3s/steps(48,end)/66.6667%/105deg mask/反向平移/inert 复制层/reduced-motion）；stopped 徽标、三态工具行、回合折叠、fork 分隔、审批接管、steer-Stop-Continue、toast 均真实呈现。

## 真机核对校正（2026-12-15，DSH web 实跑 @ 127.0.0.1:3080）

真机跑起 `pnpm dsh web`（apps/web build 后）并用系统 Chrome 截 1440×900 首页 `_tmp/dsh-ref/dsh-01-home.png`，并排图 `_tmp/side-by-side/01-home.png`。**像素采样校正了 audit 的以下判断**：

- **B-1 层级色调**：✅ 确认——左栏 `(249,250,251)` 灰、中央 `(255,255,255)` 白；audit 对，此前肉眼误判为"双白"。
- **左栏宽**：真机 **280px**（分界 x=279-280，1px 颜色 `(219,220,220)`）；audit 默认 280 ✅。
- **选中会话行**：真机浅灰 `(236,238,240)` 填充圆角，无描边 ✅（audit 对）。
- **Composer**：真机单张圆角卡（y≈440-560），**卡内**底部控制行：左 `+` 圆钮、权限切换「完全权限 ▾」，右模型明文「DeepSeek V4.1 Flash 1017 Default ▾」、浅蓝圆形 ↑ 发送 `(198,214,247)`；卡内无独立输入框边框。audit A 方向 ✅。
- **首页 hero**：真机中央是 **大 logo「探索未至之境」预览版**（不是我们的页面标题"DeepSeek Harness"）。
- **右栏**：真机无右面板时**无 tab 条**；我们的 replica 常驻三 tab。
- **会话列表**：真机是**工作区文件夹分组**（coblab / nop-entropy-… / nop-chaos-flux-master 等，每行文件夹图标+名称，展开后子行含"新会话/未命名"），无每行编辑/× 常驻图标；选中行浅灰。
- **顶部**：真机页面无全局标题栏；左栏顶部是「DSH 本地构建」logo 行 + 折叠按钮。

> 结论：audit 的清单方向基本正确；仅 C-1 assistant 去气泡等需在真机会话态再复核（当前只截到 Home hero，未进入会话）。下一步需在真机进入一个会话截消息流/工具行/审批态才能把 C 路逐项钉死。

### 真机会话态核对（2026-12-15，`_tmp/dsh-ref/dsh-02-sent.png`）

进入会话发一条消息后的真实界面（1440×900）：

- **用户气泡**：淡蓝底 `#EDF3FE`、深字、圆角、右对齐 ✅（C-2 确认）；**时间 `06:37` 在气泡下方右缘**；下方有复制图标。
- **assistant**：全宽透明叙述文、无气泡/头像/底色 ✅（C-1 确认）。
- **头部**：行内「会话标题 + 模式 chip（标准模式）」；下一行 **tabs：对话（下划线选中）/ 轨迹 / …** —— audit B-9「视图 tabs」✅ 且形态为下划线 tab。
- **回合条**：「已完成，用时 4 秒 ⌄」**左对齐灰字**（非标题卡）✅ C-12 确认形态；**无 "thinking + 2 个工具调用" 文案**。
- **用量**：不是 pills——`⛁ 用量 14K tok` 与操作图标行同行（复制/赞/踩/分享/用量/时间）。audit C-13 方向 ✅ 但真机形态是**一个用量项**（非 ghost pill 独立行）。
- **操作图标行**：assistant 消息下方一行（复制/赞/踩/分享/用量/时间）。
- **右栏**：会话态右栏是「**环境**」卡片（`coblab · /Volumes/data/projects`），非 tab 组；有左展开箭头。
- **composer**：单圆角卡（placeholder 居中左「发消息或创建任务, / 调用指令, @ 文件或对话」），卡内底部控制行：左 `+` 圆钮 + 「完全权限 ▾」，右「DeepSeek V4.1 Flash 1017 Default ▾」明文 + 浅蓝圆形 ↑。
- **底部状态行**：`1 轮 1 步 · 100 tok/s` ‖ `14K tok · 缓存命中 0%` ‖ `1%`（context 百分比）——**这是 ContextMeter 的 DSH 真形态**（不是 progress 条、不是环形！audit A-3 说"环形"需修正为**底部状态行内的百分比文本 + tok/s 统计**）。
- 左栏选中会话行：浅灰 `(236,238,240)` 填充、无描边、行内右缘有「刚刚」相对时间。

### 真机工具态核对（2026-12-15，`_tmp/dsh-ref/dsh-03-tool.png`）

让 DSH 执行 `ls`（工具调用）后的真实呈现：

- **工具结果**是**浅灰圆角代码块**（顶部小标签「代码块」+ 右上 ⤢/复制图标），等宽表格式输出——**不是**我们 replica 的「终端块 + 退出码徽标」行；也没有 collapsed 工具行摘要条（因为 DSH 把结果直接以代码块渲染在 assistant 叙述文内）。
- **assistant 尾部操作图标行**：复制 / 赞 / 踩 / 分享 / `⛁ 用量 28.9K tok` / 时间 —— 与 assistant 正文同一行尾。
- **会话行 hover**：出现操作图标（复制、删除…），并弹出悬浮卡（会话名/工作路径/「2 分钟前」/「● 空闲」）；非 hover 只显示标题 + 右缘相对时间（「1 分钟」）。
- **底部状态行**：`1 轮 2 步 · 164 tok/s` ‖ `28.9K tok · 缓存命中 50%` ‖ `1%`。
- **右栏**：环境卡（coblab · /Volumes/data/projects）。

> 对 audit C-9/10/11 的校正：DSH 真机**没有**「工具行 24px 无边框流线」的 collapsed 摘要 + 展开体结构——至少在 `ls` 这类输出上，工具结果是**直接内联渲染为代码块**。audit C-9/10（工具行是否有独立 row 形态）需在真机进一步确认（如 edit/patch 工具是否显示 diff 行）——当前证据只支持「工具结果 = 代码块」。

### 真机思考/长回答态核对（2026-12-15，`_tmp/dsh-ref/dsh-04-thinking.png`、`dsh-05-answer-long.png`）

- **上下文注入行**：会话开始处有 4 条「上下文注入 · AGENTS.md / runtime-context / skill-catalog / time-context」小蓝字行（每行前有文档图标）——DSH 的 context 行形态（单行浅蓝小字，非折叠卡）。
- **运行中**：
  - 蓝色小字「深度求索中，用时 1 秒 …」（带 spinner）位于消息区**底部**（输入上方）；不是 loading 点阵块。
  - 发送位变成**蓝色圆形（实心）Stop**（右下），模型明文仍在。
- **思考行**：`思考 · We need answer in Chinese with reasoning. Classic puzzle: 3 people 3 days do 3 jobs…` —— **单行灰字 + 前缀「思考 ·」+ 截断省略号 + 前图标**（不是 "Thought for 4s" 卡片；无 shimmer 文字可见，但可能有扫光动画）。
- **长回答**：正文 markdown（此例 LaTeX 以 `[...]` 原始文本显示）；「深度求索中，用时 6 秒 …」持续在底部直到完成。
- **底部状态行（完成态）**：`1 轮 2 步 · 164 tok/s` ‖ `28.9K tok · 缓存命中 50%` ‖ `1%`。
- 用户气泡下方右缘时间 `06:42` + 复制图标；assistant 操作行：复制/赞/踩/分享/⛁用量/时间。
- 左栏选中行：浅灰底、行内右缘相对时间「刚刚」；会话行**开始出现「未读」蓝点**（旧会话 未读）。

### 真机 hover 态核对（2026-12-15，`_tmp/dsh-ref/dsh-06-hover-row.png`）

- 会话行 hover 时右侧出现**操作条（⋯ / 复制 / 删除 / 图钉）**；同时弹出**深色悬浮卡**（标题 + 路径 + 「刚刚」 + 「● 未读」状态点）。
- 未 hover 时行内右缘显示相对时间（「4 分钟」「5 分钟」「1 个月」）。
- 选中行左侧有**绿色小点**（未读/状态标记）。
- 新会话按钮：全宽 38px 圆角条，左边「＋ 新会话」居中。
- 左栏「工作区」标题行右侧有 **搜索 / 筛选 / 新建** 三个图标按钮（不是独立搜索框）。

### 并排对照图（AI 目检基线）

- `_tmp/side-by-side/01-home.png`（旧）、`03-home.png`（新）、`04-conversation.png`、`05-tool.png`、`06-thinking.png`、`07-answer-long.png`、`02-conversation.png`
- 每张：左 DSH 真机截图 / 右 replica 对应区（带 label）。
- DSH 参考截图真机：`_tmp/dsh-ref/dsh-01..06`（1440×900）。
