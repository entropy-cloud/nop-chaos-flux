# 32 Schema action 链异步解析：页面测试的点击后断言必须包 waitFor

Schema action 数组/`then` 链的提交语义是**异步的**：第一个 action 同步落地，后续 action 在后续 microtask/macrotask 中陆续生效。页面行为在真实应用中完全正确，但 vitest 里 `fireEvent.click(...)` 之后**同步**断言会观察到链中态（部分字段已更新、部分未更新），表现为间歇性失败或"看似没生效"。

## 为什么这个误判是合理的

- 直觉上"一次点击触发一组 action"读作原子事务；`action-system` 文档描述的是动作序列而非时序契约。
- 单 action 场景（本仓库绝大多数既有测试）同步断言一直通过，掩盖了链式场景的差异。

## 决定性证据

- `deepseek-harness-composer-hitl.test.tsx`（plan `deepseek-harness-replica-m1-wi3-composer-hitl-plan`，2026-12-13）：三发送分支/接管恢复等多 action 链用例，同步断言全部观察到链中态；全部改用 `waitFor` 后 13/13 绿（closure audit 独立复跑 85/85）。
- executor 将其登记为 key finding；closure audit 判定为引擎契约（coherent），非缺陷。

## 决策规则

- 页面级 schema-action 测试中，点击/提交后的**任何**跨 action 链状态断言必须包 `waitFor`（或轮询），不得同步断言。
- 写 schema 文档/quick-reference 时应把"action 链异步解析"作为显式时序契约说明（候选补 `docs/references/quick-reference.md` § testing）。

（2026-12-13，deepseek-harness-replica M1-WI3 closure audit 建议）
