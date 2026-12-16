# 35 携带 live messages 数组的引擎快照会让 setState 触发 React bail-out

写 abort/stopped 类 fixture 时，让引擎在异步回调里 `setState(engine.getState())` 推送最终状态——如果快照里携带**同一个 live `messages` 数组引用**，React 会把这次 setState 判为 no-change 而 **bail-out**，最终一次重渲染被静默跳过：断言的目标（如 stopped 徽标）永远不出现，且没有任何报错。

## 为什么这个误判是合理的

- 引擎的 `getState()` 语义就是"取当前快照"，调用方自然假设它返回可安全持有的数据。
- 中间状态的 setState 都正常触发重渲染（数组引用在变），只有**最后一次**（数组引用不再变）被吞——现象是"其他断言都绿、就差最后一步"，极易误判为渲染器 bug。

## 决定性证据

- `ai-bubble-stopped.test.tsx`（M2-WI3，2026-12-14）：部分内容后 abort 的 fixture 首版不稳定；改为**克隆行对象**（`messages: rows.map(r => ({...r}))`）后稳定，且变异验证确认克隆是承重的（去掉负控 fixture 后它对同一克隆依然通过）。
- closure audit 独立复跑 113 files / 925 tests 确认。

## 决策规则

- 测试 harness 中对引擎快照做 setState 时，**克隆要断言的行**（至少最后一条 assistant），不要把 live 数组原样塞回去。
- 或者改用 `useSyncExternalStore` 风格的订阅让引擎自己驱动渲染，而不是手动 setState。

（M2-WI3 closure audit 建议；`docs/lessons/` 目录第 35 条。）
