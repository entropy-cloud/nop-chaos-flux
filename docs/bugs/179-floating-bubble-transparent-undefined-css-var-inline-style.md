# 179 floating-bubble 双主题全透明:内联样式 var() 无 fallback + token 全仓未定义

## 1. Problem

floating-bubble(快捷气泡,mes-andon-material 等 mobile 页)默认配置下**不可见**:双主题 computed `backgroundColor: rgba(0,0,0,0)`,仅剩投影,light 下几乎无法发现(48px 白圈),dark 下也只是暗圈。功能入口丢失级(P1)。

## 2. Root Cause

三层叠加,每层单独看都"没问题":

1. `floating-bubble.tsx:191-192` 用**内联 style** `background: 'var(--nop-floating-bubble-bg)'`——无 fallback;
2. `--nop-floating-bubble-bg`/`-fg` **任何主题块都未定义**(grep 全仓仅 `flux-renderers-mobile/src/styles.css:129` 的 CSS 规则带 fallback `#3b82f6`);
3. 内联 style 优先级恒高于样式表规则 → styles.css 里的 fallback 永远不生效。

未定义的 `var()` 无 fallback = 声明 invalid-at-computed-value → background 回落 initial(透明)。姊妹组件 floating-panel 的 `--nop-floating-panel-bg` 有定义(replication.css:68/74),所以只有 bubble 中招——"同族组件都这么写"的直觉掩盖了 token 缺定义。

## 3. Fix

- 内联样式补 fallback:`var(--nop-floating-bubble-bg, #3b82f6)` / `var(--nop-floating-bubble-fg, #ffffff)`(plan 2026-12-16-andon-uiux-remediation Phase 1);
- 源级回归守卫(jsdom 会丢弃 var() 声明,style 属性断言不可用):`bottom-panels.test.tsx` 对源文件断言 fallback 字面量;运行时 computed 值由真实浏览器复检探针背书(复检读数 `rgb(59,130,246)`);
- 顺带补 a11y:onClick 绑定时 role=button/tabIndex/aria-label(新 `ariaLabel` schema 字段 + slot 定义 + i18n 键)+ Enter/Space 触发。

## 4. Regression Protection

- 源级 fallback 守卫单测(修复前必红);
- 复检探针(computed backgroundColor 非透明)固化在 `docs/analysis/2026-12-16-uiux-audit/summary.md` 复检对比节;
- 新增 token 时对照检查同族消费方(floating-panel/bubble/action-sheet)是否定义+是否有 fallback。

## 5. Lesson

样式类断言(jsdom className/内联样式存在)不构成样式证据——`var()` 无 fallback + token 未定义是静默透明,读代码全对、看 computed 才露馅;与 `docs/lessons/36` 的 schema 类名盲区同族。
