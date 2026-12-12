# arm11 R6 — 测试-only 修复批报告（calendar day-click 钉 / drift 常量本体快照 / crud 家族 drift 钉）

- 日期：2026-12-10
- 授权：`docs/audits/2026-12-10-arm11-MR1.0-adjudication.md` §二 R6 行（测试-only 批，不改产品代码，不 git commit）
- 范围：三项测试钉 + 全量验证。**未改任何产品代码**（`packages/*/src` 仅新增/修改测试文件；`packages/ui/vitest.config.ts` 为测试管线配置，见 §一.3）。

---

## 〇、重要发现：IS-w2b（calendar components 身份 churn）当前为活体回归（P1 级，建议立即裁决）

R6 第一项在落钉过程中证实：**IS-w2b-date-family-001 的根因本体在当前树上重新成立**。

证据链：

1. `packages/ui/src/components/ui/calendar.tsx` 在 3a042c7bf（2026-12-07，perf-diagnostics 批）中被去掉手动 `useCallback`/`useMemo`，commit 声称"per React 19 + React Compiler baseline"。但该 commit 自记 **"e2e not rerun in this session"**。
2. React Compiler 实际对 `Calendar` 组件**编译 bail**：`String.raw` 标签模板（`rtl:**:[.rdp-button\_next>svg]:rotate-180`，cooked ≠ raw）触发 `babel-plugin-react-compiler` 的 `CompileError (Todo: BuildHIR::lowerExpression — Handle tagged template where cooked value is different from raw value)`；只有内层 `CalendarDayButton` 被编译成功（编译产物 `_c()` 调用仅出现在 `CalendarDayButton`，`mergedComponents` 为纯字面量）。证据：`_tmp/arm11-r6/red-react-compiler-bail-calendar.txt`。
3. 该 bail 与 playground 产品构建同源（同一 `reactCompilerPreset`），即**产品运行时 `mergedComponents` 同样每次渲染更换身份** → RDP 按 components 身份 remount 日树 → 原始缺陷链（真实 pointerdown 焦点冒泡重渲染 → mid-click 重挂载 → 日选静默丢失）复活。
4. 单测重放证实：宿主重渲染后原 day button DOM 节点被替换（`isConnected === false`），真实 pointer 序列（pointerdown → focusin 重渲染 → mouseup → click）零提交（`_tmp/arm11-r6/red-calendar-dayclick-current-tree.txt`）。

**授权边界**：R6 为测试-only 批，缺陷修复（恢复 identity-stable components，或消除 String.raw bail）属产品代码变更，不在本批授权内。钉以 `it.skip` 落盘（见 §一），修复落地后去 `.skip` 即转正。**建议将本发现按 P1 级立即立项修复批。**

---

## 一、calendar day-click 回归钉（P3-MA1.1-009 / 根因 IS-w2b）

### 根因考据

可考（未降格）：IS-w2b-date-family-001 根因本体完整记录于 `docs/audits/interaction-state/ledger.md:375`、`docs/audits/interaction-state/is6-form-ai-mobile/findings.md`（含判别证据：合成 .click() 可提交、焦点单独复现重挂载、修复经 react-day-picker 9.14 dist 代码级证实）。落点为 `packages/ui` 的 Calendar（date family 的 4 个控件消费它，位于 flux-renderers-form，但根因本体在 ui Calendar 的 components 身份稳定性），故钉落 `packages/ui`（与 MA1.3 裁决口径一致："grep packages/ui 测试面 day-click/calendar 回归断言零命中"）。

### 落盘

- **钉**：`packages/ui/src/__tests__/calendar-day-click-remount-pin.test.tsx`（2 用例，按根因本体断言，非快照）：
  1. day button DOM 节点在宿主重渲染后保持身份（`isConnected`）——直接断言"无 mid-click 重挂载"；
  2. 真实指针序列（pointerdown → focusin 触发宿主重渲染 → mouseup → click）提交选择——复刻 ledger 判别证据的真实序列面（合成 `.click()` 在缺陷变体下也能过，故不采用）。
- **测试管线配置**：`packages/ui/vitest.config.ts` 新增 scoped React Compiler babel 变换（仅 `components/ui/calendar.tsx`）。原因：3a042c7bf 去手动 memo 后，components 身份稳定性由产品链的 React Compiler 承担，而 ui 包单测管线此前无编译器——单测环境与产品基线漂移（探针证实无编译器时重渲染必重挂载）。该变换使单测环境按产品基线编译 calendar.tsx（含 bail，见 §〇）。

### 红证据（缺陷重放变体）

`_tmp/arm11-r6/red-calendar-dayclick-current-tree.txt`：**对当前树 2/2 红**（含 React Compiler 变换启用时同样红，因为 Calendar bail，见 §〇）。变异点＝现状本身（去 memo 且编译器 bail 即缺陷变体）。辅助证据：`red-react-compiler-bail-calendar.txt`（bail 事件序列）、`calendar-compiled-out.tsx`（编译产物，`mergedComponents` 无 memo）。

### 绿证据

**不可达成（测试-only 授权内）**：修复需产品代码变更。钉当前以 `it.skip` 形式落盘并保持 ui 包套件绿（2 skipped）；文件头注释写明转正条件。vitest.config.ts 变换保留——产品修复后钉直接转绿。

### 文件清单

- 新增 `packages/ui/src/__tests__/calendar-day-click-remount-pin.test.tsx`（skip 状态，附转正说明）
- 修改 `packages/ui/vitest.config.ts`（scoped React Compiler 变换，注释说明）

---

## 二、drift 钉单边删除不设防补快照（MA1.2 P3-MA1.2-004）

### 落点说明（与裁决卡措辞的差异，如实登记）

裁决卡措辞"在 flux-core capability-contract-drift 测试中补快照断言"：flux-core 测试只能触达合成 fixture（五枚 R4 钉所锁的共享常量物理上位于五个 renderer 包，flux-core 不可反向导入）。故 X1 式字面量快照落在**五枚 R4 drift 钉所在文件**（每枚钉一个新用例），语义等价：常量本体被单边删除条目时立即红。

### 落盘（5 站点，每处 +1 用例 "capability face membership is locked (X1-style literal snapshot)"）

| 常量模块                                                                            | 快照                                                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `flux-renderers-form/src/renderers/cron-editor-capability-contracts.ts`             | `['clear','reset','focus']`                                                   |
| `flux-renderers-form-advanced/src/picker-capability-contracts.ts`                   | `['open','clear']`                                                            |
| `flux-renderers-basic/src/surface-handle-capability-contracts.ts`                   | `['open','close','toggle']`                                                   |
| `flux-renderers-scheduling/src/barcode-input/barcode-input-capability-contracts.ts` | `['clear','reset','focus','scanNow','stopScan','resetWasmPromise']`           |
| `flux-code-editor`（`SUPPORTED_METHODS` + 契约面）                                  | `['clear','reset','focus','getEditorView']`（该站点两面非派生关系，双向快照） |

### 红证据（缺陷重放变体）

`_tmp/arm11-r6/red-barcode-constant-entry-deletion.txt`：临场变异 P3-MA1.2-004 的原始变体——从 `BARCODE_INPUT_CAPABILITY_CONTRACTS` 删除 `focus` 条目（临时改动，落盘前已还原，`git diff` 零残留）：**新快照用例红**，同时 **R4 既有 3 枚对齐钉全绿**——精确复现了 P3-MA1.2-004 指认的"变异常量本身钉仍绿"缺口，并证明补钉封堵了该路径。

### 绿证据

还原常量后 `barcode-input-handle-drift.test.ts` 4/4 绿；五站点钉全绿（见 §四）。

### 文件清单

- 修改 5 个 drift 钉测试文件（上述表格对应包的 `*-handle-drift.test.ts`），各 +1 用例。

---

## 三、crud 家族 drift 钉评估 + 落地（MA1.1 P3-MA1.1-002）

### helper 适用性评估

**适用**。`collectCapabilityContractDrift` 对 crud 的静态形态可用：声明面 `crud-definition/contracts.ts`（8 条契约）与分发面 `crud-renderer-state.ts:433-437`（手工 methods 字面量 + 3 条条件 push）两 faces 的成员集合可比对。两点形态差异（如实登记）：

1. 分发面未导出（useEffect 内局部字面量）——比照 X1 先例（`component-handle-contracts.test.ts` "声明面 vs 字面量期望"），钉从**源文件直接抽取字面量**（`const methods = [...]` 基础表 + `methods.push('...')` 条件表），使钉锚定真实分发面而非测试副本。
2. **顺序语义**：crud 两面为独立排序字面量，能力语义无序（`hasMethod` 用成员判断）——helper 的 `order-mismatch` 分型对 live 树即红（实测：契约序 refresh/querySubmit/queryReset/… vs 分发序 refresh/getSelection/…），故 helper 以双方排序后调用，钉成员漂移（missing/extra-contract）不钉顺序；原始顺序比对未纳入钉（避免测试-only 授权内无法转绿的假红）。`order-mismatch` 对 crud 形态的适用性局限随本报告登记。

另：运行时条件 push（setSelection/querySubmit/queryReset 按 handler 存在性注册）是能力面按需收缩的设计语义，静态钉对齐的是**源面全集**，与运行时收缩正交。

### 落盘

新增 `packages/flux-renderers-data/src/__tests__/crud-capability-drift.test.ts`（4 用例）：

1. 声明面成员 X1 字面量快照（8 id 全序锁定——`contracts.ts` 本体被单边删条目即红，衔接 §二同一缺口）；
2. `crudRendererDefinition.componentCapabilityContracts` toBe 引用同一性（照 surface 钉形态）；
3. 分发面源抽取字面量 ≡ 声明面集合（set 相等）；
4. 分发面过 arm10 R4 helper（排序后 `collectCapabilityContractDrift` ≡ []）。

### 红证据（缺陷重放变体）

`_tmp/arm11-r6/red-crud-dispatch-literal-drift.txt`：临场从 `crud-renderer-state.ts` 分发面基础字面量删除 `'loadMore'`（临时改动，已还原，`git diff` 零残留）：用例 3、4 双红（`missing-contract`）。

### 绿证据

还原后 4/4 绿。

### 文件清单

- 新增 `packages/flux-renderers-data/src/__tests__/crud-capability-drift.test.ts`

---

## 四、验证

- `pnpm typecheck` 全仓：**过**（48/48；中途 data 包测试的 node types 报错已改用 `import.meta.dirname` 修复）。
- 涉及包全量单测（vitest，exit 0）：ui 78 files（77 passed + 1 skipped＝本批钉）、flux-core 62、form 135、form-advanced 176、basic 71、scheduling 127、data 198、code-editor 22 —— **全绿**。
- `pnpm lint`：ui 0 error（0 warning，一个误留探针文件已删除）；其余涉及包 0 error、仅产品文件既有 `react-compiler/incompatible-library` warning（与本期改动无关，`use-list-windowing.ts` 等预存）。
- 产品代码零改动：`git diff` 产品文件零残留（barcode 常量、crud-renderer-state.ts 均已还原核验）。
- 未 git commit（按授权）。

## 五、遗留与登记

1. **§〇 活体回归**：建议 MR1.0 层面追加裁决（P1 级修复批：恢复 calendar.tsx components 身份稳定——注意恢复方式必须对 React Compiler bail 免疫，或同时消除 String.raw bail；修复后 ui 钉去 `.skip` 转正，并应复跑 e2e form-ai-mobile-interaction-state）。
2. helper `order-mismatch` 分型对 crud 形态（无序双字面量）不适用，已按排序规避并登记；arm10 R4 报告 §7 "form/form-advanced 逐对钉未迁" watch 不变。
3. 不碰面遵守：roadmap / arm11-index / WIP 面零改动。
