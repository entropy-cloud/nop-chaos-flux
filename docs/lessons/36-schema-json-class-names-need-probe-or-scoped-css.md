# 36 Schema JSON 类名不在 Tailwind 编译保证内：视觉意图必须 computed-style 探针守卫

Schema JSON(`page-schemas/*.json`)里 `className` 写的工具类**不保证**出现在编译产物 CSS。2026-12-16 andon 走查复检实测:schema 写 `sr-only` 后元素 computed 128×4px——`sr-only` 虽在 playground tsx 源中另有使用,但该批编译产物里没有对应规则;换 replication.css 自定义 `.repl-sr-only`(scoped 手写 CSS,不依赖工具类扫描)后 1×1px 生效。

## 为什么这个误判是合理的

- P-1(WT10)教训本已针对 tsx 源的工具类(候选提取正则/扫描范围),自然外推以为「源码里出现过的类就会生成」;但 schema JSON 是运行时字符串,不参与任何编译期类名收集,同一类在 tsx 源的使用也可能随后续重构消失,两处任何一处断链都让意图静默落空。
- 类名在 DOM 上可见(jsdom 断言可绿),恰是 P-1 点名的假证据模式。

## 决定性证据

- `docs/analysis/2026-12-16-uiux-audit/summary.md` 复检对比节 P-1 过程记录:首次复检 caption 128×4px(sr-only 未生效)→ `.repl-sr-only` 1×1px。
- 同日 `pnpm check:oversized` 对 schema 侧无告警——该盲区无门禁覆盖,只能靠运行时探针。

## 决策规则

- schema JSON 的 `className` 承载**视觉意图**(隐藏/几何/定位)时,二选一:①用仓库既有 scoped 手写 CSS(`replication.css` 的 `repl-*` 族);②落地后必须跑真实浏览器 `getComputedStyle` 探针(AGENTS.md 2026-08-28 快照政策),不得以类名存在为凭。
- 纯语义 marker 类(`data-slot`/`nop-*`)不受此限(不走 Tailwind 扫描)。

（2026-12-16,plan 2026-12-16-andon-uiux-remediation Phase 2 复检发现）
