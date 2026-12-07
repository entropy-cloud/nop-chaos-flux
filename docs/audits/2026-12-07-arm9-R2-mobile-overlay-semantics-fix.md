# arm9 R2 — P1-MA2.2-001 mobile 弹层遮罩"死键盘"惯用法修复

- **日期**：2026-12-07
- **对象**：`docs/audits/2026-12-07-arm9-MA2.2-a11y-extensibility-adversarial.md` P1-MA2.2-001（arm5 P1-MA3.4-002 image-viewer 单点裁决的同族未扫净 residual）
- **roadmap**：`docs/backlog/audit-remediation-r9-roadmap.md` R2 行
- **状态**：done（先红后绿；同族清扫完成；配套静态门禁落地）

## 一、修复内容

### 1. 共享 overlay 语义 hook（新）

`packages/flux-renderers-mobile/src/hooks/use-overlay-semantics.ts`

`useOverlaySemantics({ open, onClose, escape? })` 返回 `{ overlayRef, overlayProps }`，`overlayProps` 展开到弹层根元素：`role="dialog"` + `aria-modal="true"` + `tabIndex={-1}`（可聚焦容器），并提供：

- 进入弹层时 focus 首个可聚焦后代（无则聚焦容器本体）；
- 容器级 Tab 循环（focus trap，shift+Tab 首→尾、Tab 尾→首；选择器与 `flux-renderers-scheduling` 的 `use-focus-trap` 一致）;
- window 级 Esc → `onClose`（`escape: false` 可关闭，供宿主自持 Esc 的站点）;
- 关闭/卸载时焦点归还 `previouslyFocused`。
- `onClose` 经 ref 同步（`useEffect`，不违反 React Compiler 的 render-phase ref 读取禁令）。

与 `packages/ui` Dialog/Sheet 的 radix 语义体验对齐（dialog + modal + Esc 关闭 + 焦点归还），遵循 styling-system 契约：未新增视觉类，仅语义属性。

### 2. 三处 live 位置接入（先红后绿）

| 位置                                  | 修复                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `number-keyboard.tsx`（原 :120-130）  | 根元素接 `overlayProps`（dialog 语义）；遮罩去掉 `role="button"`/`aria-label`/`tabIndex={-1}`/`onKeyDown` 死代码，保留 pointer-only mask click |
| `wheel-picker-popup.tsx`（原 :33-39） | 同上（backdrop 同型处理）                                                                                                                      |
| `action-sheet.tsx`（原 :110-118）     | 同上；`closeOnMask: false` 时 `escape: false`——Esc 不关闭，语义与 mask click 门控一致                                                          |

**先红**：新增 `packages/flux-renderers-mobile/src/overlay-semantics.test.tsx` ×5（三弹层 dialog/aria-modal/遮罩惯用法清除/焦点进入 + window Esc 关闭 + 焦点归还；closeOnMask=false Esc 抑制；Tab trap 首位回绕）。接入前 5 failed（38 文件其余 396 全绿），接入后 **mobile 39 files / 401 tests 全绿**。

### 3. 同族类别清扫（强制 grep `tabIndex={-1}` 遮罩惯用法，全仓）

| 实例                                                                                                                   | 处置                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flux-renderers-mobile/src/image-viewer.tsx`（原 :268-278，arm5 P1-MA3.4-002 已修点复验）                              | 已有 dialog role + aria-modal + window Esc（含方向键翻页）；本次补齐 hook（`escape: false`，Esc 归宿主 window 监听）提供 focus-in / Tab trap / 焦点归还；遮罩死键盘惯用法移除 |
| `flux-renderers-form/src/renderers/org/region-renderer.tsx`（原 :146-158，desktop region popover backdrop 同型死代码） | 遮罩改 pointer-only + window 级 Esc（`panelOpen && !isMobile` 门控）；非模态 popover 故不套 dialog/focus trap（radix popover 同语义），死键盘路径消除                         |

**登记不接入理由（逐条）**：grep 命中的其余 `tabIndex={-1}` 均非遮罩/overlay 惯用法——`flux-renderers-ai/suggestion-popup.tsx:69`（sr-only 关闭钮，无 onKeyDown）、`flux-renderers-data/tree-renderer.tsx:250`（roving tabindex 树展开钮，键盘由节点行持有）、`flux-renderers-form-advanced/upload-field.tsx:529`（sr-only file input）、`tree-option-list.tsx:111`（aria-hidden 装饰钮）、`flux-renderers-form/input-suggest.tsx:329`（`role="option"` combobox roving 模式，激活键由 input 持有）、`spreadsheet-renderers/default-page-body.tsx:146` 与 `report-designer-renderers/report-spreadsheet-canvas.tsx:260`（`role="region"` 画布程序化聚焦点，无 onKeyDown）、`ui/sidebar-layout.tsx:152`（rail 点击区，键盘由真实 toggle 按钮持有）、`ui/rating.tsx:135`（roving 星级钮，radio 组键盘由容器持有）。无一具备"遮罩 + `role="button"` + `tabIndex={-1}` + onKeyDown"组合。

### 4. 配套静态门禁（roadmap R2 行要求）

`scripts/check-overlay-mask-keyboard-idiom.mjs` + `check:overlay-mask-keyboard-idiom`（已接入 `pnpm check` 主链，e2e-dom-assertion-gate 之后）：禁止同一元素出现 `role="button"` + `tabIndex={-1}` + `onKeyDown`（含字符串/嵌套花括号感知的开标签扫描）。红绿验证：构造样例 → exit 1 并定位行号；live 仓 → ok。

### 5. 顺带文档项（P3-MA1.1-008）

`docs/skills/README.md` 失败模式 2 'use no memo' 清单校准：本任务先以 grep 全量 6 处起草，随后发现并行 R4 批已按"pragma 指令本体"口径完成更精确校准（live 指令 4 处：designer-toolbar.tsx:1 / use-table-row-scope-cache.ts:7 / render-nodes.tsx:346 函数级 / dynamic-renderer.tsx:69；其余 2 处 grep 命中为注释提及，非指令）。**维持 R4 版本为准，本任务不重复回写**，仅在此登记口径差异以供追溯。

## 二、验证

- `pnpm --filter @nop-chaos/flux-renderers-mobile test`：39 files / **401 tests 全绿**（含新增 overlay-semantics ×5）
- `pnpm --filter @nop-chaos/flux-renderers-form test`：134 files / **1139 passed + 1 skipped**（region-renderer 改动回归）
- `pnpm --filter @nop-chaos/flux-renderers-mobile {typecheck,lint,build}` 与 `flux-renderers-form` 同三项：全绿
- `pnpm check`：本任务零新增命中。新增 `check:overlay-mask-keyboard-idiom` ok；knip 初跑命中新 hook 导出类型 2 条（改为包内非导出后 ok）。**非本任务在飞瞬态**：`check:console-baseline` 报 `flux-compiler` `action-selector-validation.ts` / `shape-validation-traversal.ts` `[R07-DEBUG]` console.log——属并行 R3 批未提交 WIP，未处置（不越权登记/删除他批产物）。

## 三、遗留 / successor

- eslint 原生规则未替换（采用自研 check 脚本，与仓内 `check:*` 家族形态一致）；jsx-a11y `click-events-have-key-events`/`no-static-element-interactions` 对 4 处 pointer-only mask 以 disable-next-line + 理由注释放行（键盘可达性由 dialog 根的 hook 承担）。
- P3-MA2.2-006（同根因 mobile overlay/pointer 族，如 floating-bubble P2-MA2.2-003）留原 Deferred/Deep 区，未在本批扩scope。
