# 34 coexist 迁移必须逐缝验平，宿主注册 prop 要钉在最外层入口

把部分渲染路径迁到新实现、同时保留旧路径（coexist）时，最容易漏的不是主流程，而是**宿主扩展缝**：`contentRenderers`、`toolRenderers`、组件 handle、事件回调。这类缝的既有测试通常只断言**默认配置**的 DOM，所以"churn 测试全绿"根本不是"缝都还通"的证据。

## 为什么这个误判是合理的

- 迁移后主视觉完全正确，快照/顺序/文本断言全绿，看起来迁移成功。
- 宿主注册类 prop 在仓内可能**零生产者**（`grep toolRenderers` 只有渲染器自己的读取点），于是没人踩到断链。
- 修的时候从组件叶子往上补很自然：叶子通了、叶子钉绿了，就觉得修完了。

## 决定性证据（2026-12-14，M2-WI2 closure audit 三轮）

- **第一轮 Major M2**：迁到块投影路径后，`AiBubbleView → AssistantBlockList → ToolCallCard` 少了 `toolRenderers` 传递 → 宿主自定义工具卡在结算 assistant 上永远不显示；而点名的三个 churn 测试（`ai-tool-call-hitl`/`ai-tool-call-result`/`ai-bubble-hitl`）**零修改通过**。
- **第二轮 B1（reject）**：我把 prop 补到叶子和 `AiBubbleView`，叶子钉 + 变异验证都绿了，但 `AiBubbleRenderer`（schema 入口）与 `ai-message-list`（聊天入口）都没 populate、`AiBubbleSchema` 也无该字段 → **没有任何宿主能到达这个缝**。审计用探针证明：schema 宿主传了注册表仍拿 fallback 卡。
- **第三轮 Major 1**：补完 schema/context 两条腿后，删掉 `ai-message-list` 那一行转发，**907 个测试全绿**——第二条腿没有守卫。补入口钉后该变异才变红。

## 决策规则

1. coexist 裁决必须附**逐缝平权矩阵**：列出每一个宿主注册缝（content/tool/action/handle），逐一证明它在**新路径**上可达，而不是"旧路径还通 + 无 churn 测试失败"。
2. 宿主注册类 prop 的钉必须打在**最外层注册入口**（`*Renderer`、message-list、context provider），不能只打叶子组件；叶子钉只能证明链路尾段。
3. **每条 plug-in 腿各做一次变异**：删掉该腿的转发，测试必须变红。某条腿变异后全绿 = 该腿无守卫，比没有测试更危险（误以为有）。
4. schema 侧加字段时必须同时补 slot 声明（`SlotKey satisfies`）——这是让"死 prop"变成编译错误的唯一结构性保证；缺了它，字段能编译、能验证、能渲染、什么都不做。

（M2-WI2 closure audit 三轮沉淀：M2 → B1 → Major 1 是同一病灶的三个深度。）
