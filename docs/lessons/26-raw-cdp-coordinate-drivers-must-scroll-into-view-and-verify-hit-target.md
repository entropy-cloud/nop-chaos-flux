# Lesson 26: 裸 CDP 坐标点击驱动必须在取框前 scrollIntoView 并做命中校验

## 背景

arm5 复杂页 UI/UX 修复后，`e2e-legacy-xlang-debug.harness.test.ts` 完整链路（断点→求值→放行）在真实 Chrome 中稳定失败：`debugger.getExprValue` 帧 0 次。二分定位到 arm5 新增 CSS 使调试面板增高，把求值输入行推到 headless 默认 800×600 视口折叠线以下；`clickNthCenter` 用 `getBoundingClientRect` 取框后直接按坐标派发 CDP 鼠标事件——**不做 scroll-into-view、不做命中校验**。`elementFromPoint(中心点)` 返回 `null`（视口外），点击/选全/逐键输入全部静默落空，测试在数百毫秒后于无关断言处超时，极具迷惑性。

## 规则

1. 裸 CDP 坐标驱动的 `click/fill` 助手在取框前必须 `el.scrollIntoView({ block: 'center', behavior: 'instant' })`（与真实用户行为对齐；`scripts/__tests__/lib/legacy-e2e-browser.ts nthBox` 为修复先例）。
2. 诊断此类「无声失败」的通用探针：在点击后断言前读取 `document.activeElement`、输入框 `value`、以及 `document.elementFromPoint(box 中心)` 三元组——`hitTag: null` 即视口外/裁剪，`activeEl: BODY` 即点击未命中，`inputValue: ''` 即键入未达。
3. 布局增高类 CSS 改动（新增 flex 行/padding/换行）在真机 harness（固定小视口）下天然会把低处控件推出视口——修复优先落在驱动侧 scroll-into-view，而不是为测试改产品布局。

## 关联

- `docs/lessons/22-cdp-method-existence-must-be-probed-against-real-chrome-before-plan-wiring.md`（CDP 探针须对真 Chrome 验证，同家族）
- 事故取证：`docs/audits/2026-12-03-arm5-closure-audit.md` Honesty check (a)；修复先例 `scripts/__tests__/lib/legacy-e2e-browser.ts:202-214`
