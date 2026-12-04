# arm7 MA2.2 · Round 01：R1–R6 修复 diff 审视 + 补丁坏味兄弟追踪

> 日期：2026-12-05 · 审计对象：`git show 47d5cbdde`（arm6 R0–R6 交付提交）中安全面修复 hunks
> 方法：`docs/skills/open-ended-adversarial-review-prompt.md` + `docs/skills/workaround-code-smell-audit-prompt.md`
> 去重基线：arm6 MA2.2（P0×2 / P1×12 / P2×8 已登记）、`security-design-requirements.md` R6–R10、calibration / reopened 裁定文档。严格只读。

## 修复面总体裁定（先说不是问题的）

对 47d5cbdde 逐个审视了安全面修复 hunks，以下修复均为**根因修复**（指认了机制、附回归测试、无魔法阈值、无静默兜底），不立案：

- `scene-manager.ts` 原型污染守卫：拒绝 `__proto__`/`constructor`/`prototype` 段 + 排除 `Map`/`WeakMap` `.set()`，符合 R6 语义（质量注记见 F-1-3）。
- `sanitize.ts` SSR 降级循环剥离至不动点 + 转义残余 `<`/`>`：真正 fail-closed（修复后探测 `<<script>script>` 类载荷已失效）；SVG/SMIL 标签集扩充经实测有效（见 round-02 探测）。
- `map-layer-manager.ts` attribution 转义、`shell-commands.ts` try/catch 回滚事务、`create-engine.ts` abort 检查补齐 + 控制器身份守卫、`wizard-renderer.tsx` 同步 `committingRef`/`transitionSeqRef`（全部退出路径含 catch 均复位，live 复核 397/438/459/492 四处复位齐全）、`print-inspector`/`designer-inspector` 切换目标先同步 flush、`index-bar` try/catch fail-safe、`calendar` 改存 `{date, resource}` 对象 + `escapeCssAttrValue`、`tree-patch` `key in obj` → `Object.hasOwn`、`form-store-value-diff` parsePath 归一化、`debounce` AbortSignal 接入——均不构成 workaround。
- 硬门禁区复核（不重复报告）：R7 四类 sink（validation `validators.ts:197`、barcode `barcode-input.tsx:152`、spreadsheet `search-operations.ts:11`、debugger `panel-search.ts:12`）live 均有 `isBacktrackingSafePattern` 前置且含 fallback 路径；R9 打印 frame sandbox（`allow-same-origin allow-modals`）/预览（`allow-same-origin`）live 与文档一致；R10 四类导航 sink（link/button/page/navigate action）live 均过 `isSafeNavigationUrl`。**PASS，无发现。**

## 发现

### [F-1-1][H 类] arm6 安全修复自身新造了 4 份本地危险键集合副本，未收敛到 flux-core 单源

- **位置**：
  1. `packages/flux-renderers-3d/src/engine/scene-manager.ts:452-462`（内联字符串比较，非 Set）
  2. `packages/flux-renderers-pivot/src/pivot-option.ts:438`（`DANGEROUS_PATH_SEGMENTS` 本地重声明）
  3. `packages/report-designer-core/src/types.ts:213`（`DANGEROUS_MERGE_KEYS` 本地重声明）
  4. `packages/flux-renderers-industrial/src/symbols/compound.ts:42`（`DANGEROUS_PATH_SEGMENTS` 本地重声明）
- **严重度**: P2
- **现状**: 单例（canonical）已是 `packages/flux-core/src/utils/path.ts:4` 的 `export const DANGEROUS_PATH_SEGMENTS`，且 `flux-core/src/json-merge/merge-json.ts:2` 已示范直接 import。47d5cbdde 的三个 P1-MA2.2-005 深合并修复 + P0-MA2.2-001 修复各自重新手写了一份危险键集合/比较逻辑，而不是 import flux-core 单源。
- **按住的根因**: R6 违规站点的清理需求；根因（危险键守卫无单源、无静态规则守新调用点）未被消除——arm6 MA2.2 总评方向 1 已明确建议"统一下沉 `@nop-chaos/flux-core` 并以静态规则守住新调用点"，但修复按包各自手写。
- **违约基准**: W3（单一事实来源——新增守卫站点需要 N 处同步修）、W2（无登记出口收敛该重复）。
- **风险**: 下一个包再遇 R6 站点时复制粘贴继续增殖（本次交付即增殖了 4 份）；集合语义若将来扩展（如 `__defineGetter__` 或大小写变体）需 8+ 处同步。
- **重构方向**: 四处改为 import `DANGEROUS_PATH_SEGMENTS` from `@nop-chaos/flux-core`；回归测试为现有 `compound-security.test.ts` 等已覆盖，重构后跑包级测试即可。
- **重复组**: 8 份危险键声明全仓分布（canonical 1 + flux-formula 2 + flux-react 1 + ai 1 + condition-builder 1 + 本次新造 4，见 `grep "'__proto__'"` 读数）；其中本次新造 4 份为活跃修改期新增。
- **ROI 裁定**: 排期进 plan（挂在 arm7 修复轨道）。
- **误报排除复核**: 不是"动态边界合理收窄"——这些是纯常量集合，flux-core 已导出同名原语且 merge-json 已示范跨包 import 可行。

### [F-1-2][H 类] CSS 转义辅助三份手写副本，其中两份为本次修复新造且 fallback 语义已漂移

- **位置**：
  1. `packages/flux-renderers-scheduling/src/shared/css-escape.ts:1-5`（`escapeCssAttrValue`，`a${value}`+slice 技巧，fallback 仅转义 `["\\\n\r\f]`）
  2. `packages/flux-renderers-mobile/src/index-bar.tsx:6-11`（`escapeCssValue`，与 1 **逐字节相同**、不同名字、不同包）
  3. `packages/flux-test-driver/src/escape-attr.ts:2`（`escapeAttr`，fallback 仅转义 `["\\]`，与 1/2 语义不同——不转义换行）
- **严重度**: P2
- **现状**: P1-MA2.2-013 修复建议是"统一使用 CSS.escape（含 jsdom 回退辅助）"，落地时 scheduling 建了包内 shared，mobile 复制了一份改名字，flux-test-driver 早有一份语义更弱的第三副本。
- **按住的根因**: 属性选择器插值需要统一的转义原语；根因（无共享原语、按包手写）未消除。
- **违约基准**: W3、W5（"为什么 mobile 不能用 scheduling 的 helper"——包边界，正确解法是下沉 flux-core/ui，而非复制）。
- **风险**: 已漂移证据在手：副本 3 的 fallback 不转义 `\n`，jsdom/非浏览器环境下换行 id 会产生与浏览器不同的匹配行为；三副本未来对 CSS.escape 缺失环境的处理会继续分叉。
- **重构方向**: 下沉为 `@nop-chaos/flux-core`（或 ui）单一 `escapeCssAttrValue`；三处替换。
- **重复组**: 3 份，总冗余约 20 行，漂移证据见上。
- **ROI 裁定**: 排期进 plan。
- **误报排除复核**: 非"两份稳定双份"——已是 3 份且本次交付仍在增殖，活跃期。

### [F-1-3][P3 质量注记] scene-manager 修复的三重复制防御与死分支

- **位置**: `packages/flux-renderers-3d/src/engine/scene-manager.ts:450-462, 465-467, 469-476`
- **严重度**: P3
- **现状**: `target === Object.prototype || target === Function.prototype || target === globalThis` 同一三元组合在循环内、循环后、leaf 前共写了 3 遍；`parts.length === 0` 检查为死分支（`String.prototype.split('.')` 恒返回至少 1 元素）。
- **按住的根因**: 修复时未提取局部守卫函数；非临时方案（守卫语义正确），属修复质量问题。
- **违约基准**: W3（弱）。
- **风险**: 仅维护成本；正确性无虞。
- **ROI 裁定**: 挂账观察（随 F-1-1 统一重构一并收敛即可）。
- **误报排除复核**: 双重防御本身是 R6 fail-closed 正确用法，不立案为坏味道；只立案重复与死分支。

### [F-1-4][P3] P1-MA2.2-013 家族在 nop-debugger 面板的未修兄弟（开发工具面）

- **位置**: `packages/nop-debugger/src/selector-suggest.ts:53`、`packages/nop-debugger/src/assertion-bridge.ts:92`、`packages/nop-debugger/src/panel/use-inspect-mode.ts:13`、`packages/nop-debugger/src/controller-component-inspector.ts:232`
- **证据片段**:
  ```ts
  // selector-suggest.ts:53
  const element = document.querySelector(`[data-cid="${cid}"]`);
  ```
- **严重度**: P3
- **现状**: 与 P1-MA2.2-013 同型的未转义属性选择器插值，但位于 nop-debugger（开发时面板）；`cid`/`runtimeId` 为内核生成的内部 id，含 `"`/`]` 时 `querySelector` 抛 `SyntaxError` 使面板功能失效，不构成安全注入面。
- **按住的根因**: 同 013（无共享转义原语），修复批次按"渲染器包"划界未覆盖调试面板。
- **违约基准**: W3。
- **风险**: 调试体验回归；非安全面。
- **重构方向**: 随 F-1-2 下沉的共享 helper 一并替换。
- **ROI 裁定**: 挂账观察。
- **误报排除复核**: dev-only 工具面、id 内部生成，故 P3 而非 P1；与 013 的判别在于无外部数据可达。

## Round 01 误报排除（核对过但裁定不立案）

- `sanitize.ts` `xLinkHref` 大小写：核对 `property-information@7.2.0 lib/xlink.js`，hast 属性名确为 `xLinkHref`（大写 L），URL 属性集正确——**驳回候选**。
- `ai-tool-call.tsx` `highlightJson`：token 逐一 `escapeHtml` 后输出，上下文为元素内容（非属性），未转义 `'` 在该上下文安全——**驳回候选**。
- `diff-view` `dangerouslySetInnerHTML`：live 核对 `syntax-highlight.ts` serializeHastNodes 对 text 节点 `escapeHtml`、lowlight 输出本身转义，注释承诺兑现——**驳回候选**。
- `render-html.ts` `cssSafe` 允许 `url(...)`：即已登记的 `P2-MA2.2-015`（deferred），不重复立案。
