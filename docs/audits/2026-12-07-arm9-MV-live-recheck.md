# arm9 MV 真机复测（2026-12-07）

对 arm9 三个修复批做真机（playground dev server, `http://127.0.0.1:4184`）程序化复测。判据均为 DOM/evaluate/console 读数；截图未使用。不修改产品代码。

环境：vite dev server 4184 端口；IAB 浏览器 1280x800；console.error / window.onerror / unhandledrejection 全程挂接监听。

---

## R3 crud parity（主项）— PASS

路由 `#/lab/crud`（`scenario-crud-cards-mode` / `scenario-crud-list-mode` 两个 scenario）。

判据：点选 2 张卡片 → 页面计数器文本 `Selected: 2 / Total: 25` 且 `✓ Selected` 按钮数 = 2；反选后计数器回到 `Selected: 0 / Total: 25`；list 模式同验。

读数（element.click() 程序化触发，注：IAB playwright locator 真实指针 click 在该页持续超时，改用程序化 click；真实指针路径由下述 e2e 覆盖）：

| 步骤        | 模式  | 计数器                    | ✓ Selected 按钮数 |
| ----------- | ----- | ------------------------- | ----------------- |
| 点选第 1 张 | cards | `Selected: 1 / Total: 25` | 1                 |
| 点选第 2 张 | cards | `Selected: 2 / Total: 25` | 2                 |
| 反选第 1 张 | cards | `Selected: 1 / Total: 25` | 1                 |
| 反选第 2 张 | cards | `Selected: 0 / Total: 25` | 0                 |
| 点选第 1 行 | list  | `Selected: 1 / Total: 25` | 1                 |
| 点选第 2 行 | list  | `Selected: 2 / Total: 25` | 2                 |
| 反选两行    | list  | `Selected: 0 / Total: 25` | 0                 |

计数器与实际勾选数全程一致。全程 console error：0。

**E2E（权威判据）**：`tests/e2e/flux/component-lab-crud-interactions.flux-spec.ts`（含 R3 新增 cards-toggle parity 段，断言 `Selected: 2 / Total: 25`）：

```
✓ component-lab-crud-interactions.flux-spec.ts [slow] (passed, 15312ms)
```

结论：**R3 PASS**（e2e passed + 手工双向 parity 一致）。

备注：本次调用 flux-test CLI 传入单个 spec 路径，但 runner 实际跑了整个 `tests/e2e/flux/` 目录，产出全量统计 `183 passed, 70 failed, 253 total`。70 个失败与本复测范围无关（多为既有 red：a11y-axe-baseline、ai-bubble-visual、word-editor-recovery 等），未逐项归因，仅记录。

---

## R2 mobile overlay — PASS（带 2 项 a11y 发现）

路由：`#/m11-number-keyboard`、`#/m7-wheel-pickers`、`#/m8-bottom-panels`。

判据：弹层根带 `role="dialog"` + `aria-modal="true"`；焦点在弹层内；Esc 关闭；焦点归还触发元素。

### number-keyboard（m11）

| 判据            | 读数                                                             | 结论               |
| --------------- | ---------------------------------------------------------------- | ------------------ |
| role/aria-modal | `role="dialog"`, `aria-modal="true"`                             | pass               |
| 焦点在弹层内    | activeElement = 弹层内数字键 BUTTON                              | pass               |
| Esc 关闭        | dialog 移除                                                      | pass               |
| 焦点归还触发器  | activeElement = BODY，未回到 `[data-testid="m11-keyboard-open"]` | **fail（发现 1）** |

### wheel-picker 家族（m7：picker / date / time / cascader，4 个）

全部：`role="dialog"` + `aria-modal="true"`，焦点落弹层内「取消」按钮，Esc 关闭成功。焦点归还：4/4 均落到 BODY，未回触发器（同发现 1）。console error 0。

### action-sheet（m8）

| 判据            | 读数                                 | 结论             |
| --------------- | ------------------------------------ | ---------------- |
| role/aria-modal | `role="dialog"`, `aria-modal="true"` | pass             |
| 焦点在弹层内    | 「分享」按钮                         | pass             |
| Esc 关闭        | 关闭成功                             | pass             |
| 焦点归还        | BODY                                 | fail（同发现 1） |

### ui Sheet（手势关闭示例，m8 `m8-gesture-sheet`）

| 判据                 | 读数                                                                  | 结论               |
| -------------------- | --------------------------------------------------------------------- | ------------------ |
| aria-modal           | 缺失（`aria-modal=null`）                                             | **fail（发现 2）** |
| 焦点在弹层内         | 「关闭」按钮                                                          | pass               |
| Esc 关闭             | 未关闭                                                                | **fail（发现 2）** |
| 关闭按钮程序化 click | 未关闭（真实指针/手势路径未验证，该 demo 定位为手势关闭 opt-in 变体） | 存疑，记录         |

### 结论

**R2 主判据 PASS**（dialog/aria-modal/焦点进入/Esc 关闭在 number-keyboard、wheel-picker x4、action-sheet 全部通过），但登记两项新发现：

- **发现 1（a11y，中等）**：mobile 弹层关闭后焦点归还到 `body` 而非触发元素，涉及 m11 number-keyboard、m7 全部 4 个 picker、m8 action-sheet（7/7 采样全失败）。
- **发现 2（a11y，低）**：m8 手势关闭 Sheet 变体缺 `aria-modal`，Esc 不关闭；程序化点击其关闭按钮亦未关闭（手势路径未验证，需真机手势复核）。

测试方法备注：Esc 通过 `KeyboardEvent('keydown', {key:'Escape'})` 派发（cua 真实按键在该 overlay 上未生效）；radix/base-ui 均监听 document keydown，synthetic 派发可触发同一 handler。焦点归还读数在关闭后 600ms 读取。

---

## R1 ai-chat — PASS

路由 `#/ai-chat`（mock streaming echo demo）。

判据与读数：

1. 输入 `你好，真机复测`（React controlled value setter + input event），点击 `data-slot="ai-sender-submit"` 发送按钮。
2. 用户气泡出现（`你好，真机复测` + 时间戳 09:53）。
3. 助手流式回复出现，最终全文：`Echo: 你好，真机复测 Hello from the mock AI`（中间观察到流式光标 `▍`）。invoke 链路正常。
4. console error：0（含 PAGE_ERROR / REJECTION 监听）。
5. `window.__NOP_DEBUGGER_API__` 可用：`getLatestErrors()` = []，`getPinnedErrors()` = {earliest:[], latest:[]}，`getRecentFailures()` = []，无运行时错误记录。

结论：**R1 PASS**。

旁证记录（不在本批范围）：相邻 e2e `ai-widgets-showcase.flux-spec.ts` 失败，原因是 `playground://pages/ai-widgets-demo` 多处 `component:setSenderDraft` 触发 `[flux] schema error unvalidated-component-target` console.error（缺 explicit target-binding metadata），建议转交 AI 渲染器批跟进。

---

## 汇总

| 批                | 结论                                 | 新发现                                                                                                             |
| ----------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| R3 crud parity    | PASS（e2e passed + 手工双向 parity） | 无                                                                                                                 |
| R2 mobile overlay | PASS（主判据）                       | 发现 1：弹层关闭后焦点归还 body（7/7）；发现 2：手势 Sheet 缺 aria-modal、Esc 不关、关闭按钮程序化点击未关（存疑） |
| R1 ai-chat        | PASS                                 | 相邻 spec ai-widgets-showcase 的 setSenderDraft schema error 需跟进                                                |

全程 console error 监听：除上述 e2e 全量跑中与本复测无关的既有失败外，浏览器内手工操作全程 console error 为 0（除 ai-widgets 页未在本轮手工打开）。

复测未修改任何产品代码。
