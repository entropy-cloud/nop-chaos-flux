# 37 滚动容器兼 flex 列必须显式 flex-shrink:0，否则子项被压缩成叠压而非滚动溢出

一个既是 `overflow-y: auto` 滚动容器又是 `flex-direction: column` 的容器（如消息流面板），当列高被兄弟区块（header/composer）挤压时，子项默认 `flex-shrink: 1` 会被**压缩到各自 min-height**——内容以 `overflow: visible` 形式溢出盒子、与相邻子项互相叠压，而容器本身因子项"变矮"**不产生滚动条**。表现为展开体/长文本在行间互相穿插的"布局混乱"，且没有任何报错。

## 为什么这个误判是合理的

- 各子项自身 CSS 一切正常（min-height、无 max-height、无 overflow hidden），单看 DOM/computed style 都"对"。
- e2e 的 `pollVisible`/`waitForText` 类**可见性断言检测不到**：元素仍在 DOM、display 正常、只是几何被压；region 截图又恰好取在容器未被挤压的视口。
- 回归只在"内容总量 > 容器可视高"时显形，mock 页与短内容下永远复现不了。

## 决定性证据

- deepseek-harness-console 实机反馈（2026-12-16）：`.dsh-flow` 高被压到 177px，工具行展开体 270px 全部溢出叠压；`computed height: 24px`（= min-height）但子项 336px。
- 修复 = `.dsh-flow > * { flex-shrink: 0 }`（子项保持自然高度，容器正常产生滚动溢出），一行生效，两端口渲染一致恢复。

## 决策规则

- **滚动容器兼 flex 列时，子项一律显式 `flex-shrink: 0`**（或至少对可变高子项）。
- 目检/截图验收要覆盖"滚动到挤压态"（长内容 + 小视口），不能只拍首屏。
- 可见性断言（pollVisible）对几何压缩回归无效；关键区域应加几何断言（如子项 offsetHeight ≥ 触发体高度）。

（2026-12-16 deepseek-harness-console M3 目检后续；`docs/lessons/` 第 37 条。）
