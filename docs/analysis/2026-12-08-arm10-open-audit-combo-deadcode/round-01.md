# ARM10 MA2.2 · Round 01（组合爆炸测试者 + 死代码清道夫）

执行信息：arm10 工作项 MA2.2（arm10），round 01，2026-12-08，只读审查。
对象域：独立正确特性组合使用时的互破面 + 实际无人消费的代码/导出/配置面。
与既有审查的去重：arm8-pipeline 的组合测试者视角落在 flux-core/action 契约层（AR8-01..08）；本轮落在 **renderer/组件层**（dialog×drawer、table×virtualization×combineNum、i18n×portal）。arm9 R2-1 已报 picker/drawer 面的 `showMask` 死属性，本轮不再报。

## 起步视角

- 组合爆炸测试者：dialog/drawer surface 栈、table 虚拟化×合并单元格、键盘路由×modal。
- 死代码清道夫：deprecated-but-consumed、承诺但未接线、孤儿脚本/模块。

---

## 发现列表

### [MA2.2-AR10-01] Dialog×Drawer 表面栈互破：drawer 不参与 topmost 判定，也不接 shouldClose 抑制——drawer 打开在 dialog 之上时，底层 dialog 的 outside-press / Esc 通道完全裸奔（P2 / 很可能）

**在哪里**

- `packages/flux-react/src/dialog-host.tsx`：`DialogHost` 的 `topmostDialogId` 循环（142–148 行）只在 `kind === 'dialog'` 里找 topmost；`DialogView` 传入 `shouldClose`（353–357 行）抑制非 topmost dialog 的 `outside-press`/`escape-key`；`DrawerView`（395–498 行）**没有任何 isTopmost / shouldClose 概念**，`<Drawer onOpenChange={handleOpenChange}>` 直接透传（463–465 行）。
- `packages/flux-react/src/surface-chrome-shell.tsx`：`shouldClose` 是可选 prop（57 行），drawer 调用点未传。

**是什么**
353 行的 stacked-dialog 修复注释明确写的是"a nested openDialog, a picker, etc."——抑制逻辑只覆盖 dialog×dialog。drawer 是同一 surface 栈里的另一种 kind：

1. dialog A 打开（`modal={isTopmost}`，A 是 topmost dialog），用户在 A 的 body 里触发打开 drawer B（同栈 push）。
2. 点击 drawer B 的 overlay/外部：该 pointerdown 相对 dialog A 的 content 是 outside-press。Base UI 的 outside-press 检测不区分"点击落在另一个 surface 的 overlay 上"。dialog A 的 `shouldClose` 返回 true（A 仍是 topmost **dialog**），`handleSurfaceOpenChange(false)` 执行——受控 dialog 写 `openPath=false` 进页面 scope，非受控 dialog 直接 `setUncontrolledOpen(false)`。**用户只是打开了一个抽屉，底下的对话框被静默关掉。**
3. Esc 同理：drawer 和 dialog 各自注册 escape 处理，一次 Esc 可能同时关两层（或关掉错误的层）。

**为什么关心**
dialog×dialog 情形已经被当作真实 bug 修过（注释里的 stacked-dialog fix），说明这个交互面在生产中确实发生。drawer 是同一交互家族的兄弟路径，修了一份、漏了一份。drawer 常用于"列表页上打开筛选抽屉"场景，此时底层恰是 dialog 的组合（dialog 内表格 + 筛选 drawer）完全合理。

**复现路径**（e2e 可编程验证）：declarative dialog 打开 → component handle 或 action 打开 declarative drawer → `page.mouse.click` drawer overlay 中心 → 断言 dialog 的 `openPath` scope 变量被写成 false / dialog entry 从 surface store 消失。现有测试 `flux-react/src/__tests__/dialog-host.test.tsx` 无 dialog×drawer 栈组合用例。

**信心水平**：很可能（静态读码成立；未实际运行浏览器验证 Base UI 对"外部元素恰是另一个 overlay"是否有豁免，但 stacked-dialog fix 的存在本身就是该豁免不存在的反证）。

---

### [MA2.2-AR10-02] table `combineNum`（合并单元格）× `virtualThreshold` × 分组：三个 schema 特性各自合法，组合时合并被静默关闭，无诊断、无文档交叉说明（P3 / 确定）

**在哪里**

- `packages/flux-renderers-data/src/table-renderer/combine-cells.ts:61-63`：`if (options.virtualEnabled) { return EMPTY_COMBINE_PLAN; }`
- `packages/flux-renderers-data/src/table-renderer/table-virtual-body.tsx:61-70`：`groupedPageItems ? undefined : computeCombinePlan(...)`（分组时也直接放弃合并）
- `packages/flux-renderers-data/src/table-renderer.tsx:458-461`：`virtualEnabled = !paginationEnabled && source.length > virtualThreshold`
- schema 声明：`flux-renderers-data/src/schemas.ts:165,183`；文档：`flux-guide/design-patterns/table.md` §5 只讲虚拟滚动，`combineNum` 段落与虚拟滚动段落互不提及。

**是什么**
`combineNum` 是 amis 奇偶性承诺的 schema 特性；`virtualThreshold` 是本仓新增特性。两者在 schema 层完全独立声明，用户可以同时写。当数据量越过阈值（或表格进入分组视图）时，合并**静默消失**——代码注释（combine-cells.ts 36-39 行）说明了原因（虚拟窗口外的行不渲染，无法跨窗口 span），但：

- 没有任何 authoring/运行时诊断告诉 schema 作者"你的 combineNum 已被忽略"；
- flux-guide table.md 两个章节互不交叉引用；
- 同文件族刚处理过同类问题（crud-schema.ts 里把 dead config 标 `@deprecated` 并发 `unknown-property` 警告），说明项目有"静默降级应显式化"的既定标准，此处未对齐。

**为什么关心**
这正是"两个各自正确的特性组合时互破"的教科书形态：数据量是动态的，同一张表在小数据集合并正常、数据增长越过阈值后合并悄悄消失，呈现为用户可见的回归，而 schema 没变。分组分支（`groupedPageItems`）同样静默。

**信心水平**：确定（代码路径显式）。定级 P3：静默降级有正当的技术理由（rowSpan 跨虚拟窗口确实不可行），缺的是诊断与文档显式化，不是行为本身。

**建议形态**：virtualEnabled && combineNum>0 时发一次 authoring warning（对齐 `unknown-property` 诊断通道），并在 table.md §5 加一行交叉说明。

---

### [MA2.2-AR10-03] module 级 `t()` × portal 渲染的 surface：locale 切换对已打开 dialog/drawer 的 confirm/cancel 按钮不生效（P3 / 很可能，观察项）

**在哪里**

- `packages/flux-react/src/dialog-host.tsx:20,104-106`：`t` 从 `@nop-chaos/ui` 以 module 函数导入，`resolveConfirmButtons` 在 render 中调用 `t('flux.common.confirm')` / `t('flux.common.cancel')`。

**是什么**
`@nop-chaos/flux-i18n` 提供了响应式 `useFluxTranslation`（react-i18next 订阅，locale 变更触发重渲染），但 DialogHost 用的是 module 级非响应式 `t`。DialogHost 自身只在 surface store 变化时重渲染——运行中切换 locale（宿主多语言能力是本项目明示支持的，flux-i18n 的存在即证明），已打开 dialog 底部的 confirm/cancel 按钮保持旧语言，直到下一次 store 写入触发重渲染。项目主题契约（theme-compatibility.md）声明"无 React ThemeProvider、CSS 变量"即"portal/宿主环境下环境态必须自持"，locale 属于同类环境态，此处通过 module 读取打破了自持假设。

**为什么关心**
不是按钮文案错误的极端 bug，而是**模式问题**：它标记了"哪些渲染路径用了非响应式 t"这张清单的整体风险。若宿主 locale 切换是低频（整页刷新）则危害近零；若宿主支持热切换（flux-i18n 的响应式 hook 暗示如此），则所有 module-t 渲染点都在组合面（i18n×任何"打开时不重渲染的宿主 UI"）上。

**信心水平**：很可能（DialogHost 的重渲染触发面已核实为 surface store selector；i18next locale 变更不会触发它）。作为观察项立案，建议先盘点 module-t 在 portal 化组件（DialogHost、ContextMenuSurface 等）中的分布再决定是否统一。

---

## 死代码清道夫本轮核查记录（大部分为负向证明，留档防重复立案）

按 skill 规则，"无发现"的核查也留痕：

1. **flux-renderers-basic/src 下可疑命名模块全部有活消费**：`use-fixed-footer-visual-viewport.ts`（消费方 `page.tsx`）、`structural-loop-scratch.ts`（`loop.tsx`/`recurse.tsx`）、`status-hooks.ts`（2 文件）、`tabs-view-management.ts`、`aux-renderer-definitions.ts`、`surface-renderer-definitions.ts`、`temp/` 目录为空目录（本身可清，价值极低不立案）。
2. **全仓 `@deprecated` 清单（9 处）均已按 deprecated-feature-cleanup 规范登记**：crud-schema 的三个 dead config 字段带 authoring 警告诊断（`data-schema-validation.ts:288-289` 消费链核实）；gantt-store / nop-debugger / flow-designer-core 的 deprecated 均有替代导出且仍被内部消费属向后兼容保留，非语义死代码。
3. **小众渲染器包并非孤儿**：flux-renderers-map/graph/pivot/dashboard/3d、flux-print-_、flux-xlang-_ 均有 playground / flux-bundle / scripts 的活引用（全仓 grep 排除自身后核实）。
4. **孤儿脚本**：root package.json 未引用的 15 个 scripts/\*.mjs 中，`analyze-variant-vocabulary.mjs` 虽无 package.json 接线，但被 `docs/architecture/variant-vocabulary.md` 引用且已登记在 `scripts/baselines/knip-baseline.json`；其余（bench-mes-delivery-tracking 等）有 docs/tools 引用。均在 knip 豁免体系内，不重复报。
5. **keyboard×modal 组合**（组合视角的否定记录）：`flux-react/src/use-keyboard-bindings.ts` 已实现 surface 栈路由（kb-surface-stack：surface 内 binding 存活、page 级 binding 暂停），无互破。

---

## 总评与下一轮切入

本轮最值得关注的是 AR10-01：surface 栈的"topmost 交互抑制"是按 kind 分裂实现的（dialog 有、drawer 无），这类"修复只打了同族的一半"的模式与 arm8 F-03（R2-01 修复只收口 listen() 路径）、arm9 R2-2（methods 数组硬编码 5+ 处）同构——**同一个不变量在多个实现点重复手写，修复覆盖不齐**。若下一轮继续，建议：(a) 以"surface 栈不变量"为轴完整盘点 DialogHost/DrawerView/SurfaceChromeShell/command-palette 四个实现点的语义对齐；(b) 换死代码子域到 schema-definition 级（definitions/\*.ts 中声明了 slot/prop 但 renderer 从不读的字段），本轮只扫到了 renderer schema 层。
