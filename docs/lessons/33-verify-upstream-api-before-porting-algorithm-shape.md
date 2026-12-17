# 33 移植设计前先验证上游 API 能力，不要照搬参照实现的算法形状

移植外部系统的算法（增量解析、分区渲染、事件状态机）时，最容易犯的错是**照抄算法形状而不验证目标栈的上游 API 能否承载它**。形状对了、命名对了、看着很像参照实现，但落地时要么产出死代码，要么测试钉的是虚构场景。

## 为什么这个误判是合理的

- 参照实现（如 DSH）的算法文档化程度高（frozen/tail blocks、绝对偏移 key、preparing→start→result 三态），读起来像"接口契约"，自然被当成可直接移植的规格。
- 项目内既有代码看起来"已经支持"：`props.regions` 确实存在（但只在三个渲染器里被读）、`state.result` 有 `JSON.stringify` 分支（其实是死代码）、`metadata` 有开放索引签名（任何 key 都能编译，零校验）。
- 名字相似加剧误判：`streaming`、`result`、`metadata`、`region` 在两侧都存在，但语义承载面完全不同。

## 决定性证据（2026-12-14，M2-WI3/WI4 两轮 draft review reject）

- **WI3**：plan 照搬 DSH 的"冻结区+尾区+绝对偏移 key"。实测 upstream 是 `react-markdown@10` 吃累计整串、内部 `parse+runSync` 产出单一元素、**不暴露 mdast 位置**；且上游 `safeMarkdownSlice` 对未闭合围栏是**截断丢弃**，plan 假设的"开栏期间尾区重解析"这个代码路径根本不存在。
- **WI4**：三处同型。① plan 要在 `schemas.ts` 加 `body` 字段造 region——但 slot 实际由 `definitions/registry-renderer-bindings.ts` 的 `SlotKey satisfies` 声明，且该渲染器无 `unknownPropPolicy:'closed'`，结果是一个**能编译、能验证、能渲染、什么都不做**的死 prop；② plan 要加宽 `state.result` 为 union——`result` 今日恒为 string，加宽会悄然重解既有字符串载荷且无编译错误（可选字段），而结构化摘要**没有生产者**；③ plan 要渲染 model-retry 倒计时行——flux 引擎**根本没有 retry 事件词汇**。

## 决策规则

1. 移植算法前，先读**目标栈的上游实现**（不是它自己的封装层），确认存在可挂载的 API 点：能否分区、能否拿到位置信息、能否注入 key。拿不到就改设计，不要改措辞硬凑。
2. 声明"既有能力已具备"前，用 `grep` 证明**消费侧**真的在读它（`props.regions` 被读取的文件清单、`result` 的实际写入类型）。存在符号 ≠ 存在通路。
3. 声明"扩展某字段"前，先找**生产者**。没有写入方的字段扩展等于交付一个永远为空的分支；没有事件词汇的状态行等于测试虚构场景。
4. 加宽既有字段类型前，评估消费面：可选字段的 union 加宽不会产生编译错误，只会产生**静默的行为重解**——优先新增兄弟字段（`resultSummary?`）而非改动既有字段（`result`）。
5. 影响 schema/renderer 契约的 plan，`verify` 必须含 `pnpm check`（schema-prop-coverage / i18n / oversized / ui-consistency 四关都会咬）。

### 追加实例（M2-WI3 iteration 2 reject，同一规则另三面）

- **纯函数不变量必须对照上游的真实单调性**：`safeMarkdownSlice` 在"追加开围栏"时**截断**，在"追加闭关围栏"时**重新纳入**此前被截掉的内容——safe 前缀**非单调**。据此设计的 `reuse:true` 会跳过本就该渲染的内容。正确不变量只能是对 safe 切片本身做相等/前缀比较，不能只对 raw 输入做 `startsWith`。
- **`useMemo` 不等于"跳过子树渲染"**：memo 只缓存值；若被缓存的是元素，React 仍会重渲染该元素。要真正跳过重活，必须 memo 住**产出结果**（post-markdown 子树），并 hoist 每次重建的 props 对象（components/plugins 数组），否则 memo 恒失效。
- **不要拿"命名导出的 mock 先例"论证"默认导出组件探针"可行**：`vi.mock('pkg', () => ({ default: probe }))` 能拦默认导入，但与既有 `vi.mock` 命名辅助函数的先例不是同一件事；计数探针的有效性取决于上一条 memo 落点，二者必须一起设计。
- **compiler-free 测试环境**：`packages/flux-renderers-ai/vitest.config.ts` 未装 React Compiler preset（仅 playground vite 有），因此"编译器会自动 memo"的假设在单测里不成立——memo 必须显式写出，探针才可能观察到差异。

（M2-WI3 / M2-WI4 draft review iteration 1–2 多次 reject 沉淀；相关 plan 均按此规则重写。）
