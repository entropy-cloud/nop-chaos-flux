# Lesson 29: 字段渲染器的 schema className 落在控件元素本体——复刻页 CSS 后代选择器对裸 input/textarea 从未命中

- Date: 2026-12-09（arm10 R2 / P1-MA3.2-002 真机判别定位的次生根因）
- 关联: `packages/flux-renderers-form/src/renderers/input.tsx:400`（`<Input className={cn(rootMarker, props.meta.className)} />`）· `apps/playground/src/sundial-replica/sundial-replica.css`（§15b 修复）· `docs/bugs/115-*.md`（同轮 en-route）

## 实锤

sundial-todo-dialog 复刻页用 `.sd-input input { background: var(--sd-input-bg) !important; … }` 想给弹层输入框钉 Sundial 视觉，规则写了多年、视觉上"看起来对"——因为 light 下 renderer 默认样式恰好接近。真机探针实测：`.sd-dialog input` 的 computed `background-color` 是 `rgba(0,0,0,0)`、`color` 是 renderer 主题色——**`.sd-input input` 后代规则从未命中**。根因：input-text/textarea 渲染器把 schema `className` 直接放在 `<input>`/`<textarea>` 元素本体（不是 wrapper div），`.sd-input input` 要求 `.sd-input` 是祖先，永远匹配不上。dark 主题切换后 renderer 的 dark token 透到恒白复刻面板上，直接产生 P1（白底近白标题 cr≈1.04）。

## 规则

1. 给复刻页/宿主页面写"钉渲染器控件视觉"的 CSS 前，先用 `getComputedStyle` 探针确认目标元素的**实际 class 落点与当前 computed 值**（本例一次探针就暴露了 transparent bg）——不要凭"规则存在"推断它生效。
2. schema `className` 的落点是渲染器实现细节（有的放 wrapper，如 InputGroup 分支 `<InputGroup className=…>`；有的放控件本体）：跨渲染器写样式时按"控件本体可能携带 className"设计选择器（`.sd-dialog input[type='text']` 直接命中，或给 wrapper 加独立 marker 类）。
3. light 下"碰巧没坏"的样式规则是暗雷：主题翻转（dark/主题变量切换）会立刻暴露从未真正生效的规则——复刻页交付时应含双主题 computed 断言（本轮回归门 `tests/e2e/flux/sundial-overlay-dark.flux-spec.ts` 即此形态）。

## 关联

- `docs/lessons/26-raw-cdp-coordinate-drivers-must-scroll-into-view-and-verify-hit-target.md`（同族方法论：程序化取证优先于目视推断）
- `docs/skills/ui-ux-audit-prompt.md` P-1 computed/DOM 取证协议（本轮即靠该协议定位）
