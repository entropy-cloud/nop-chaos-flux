# Bug 100 — sanitizeHtml 的 DOM round-trip 在真实 Chrome 中 entity-escape 代码围栏内容（mermaid `-->` 词法失败 + 围栏字面量显示转义实体）

## Problem

AI 聊天气泡（`ai-bubble` markdown 管线）里的 fenced code block 在真实 Chrome 中显示为 entity-escape 字面量：`a && b < c > d` 渲染成 `a &amp;&amp; b &lt; c &gt; d`；新增的 mermaid 围栏则因图源里的 `-->` 被转义为 `--&gt;`，在 mermaid v11 jison 词法层直接报 `Lexical error … Unrecognized text`，图表永远退回代码块（M2-WI2 e2e 首次接入真实 mermaid 渲染时暴露）。影响面：所有 agent chat（ai-chat demo、dsh 复刻页、replication 聊天）中含 `&`/`<`/`>` 的全部代码围栏与行内代码——jsdom 单测环境不可见（见诊断节）。

## Reproduction

真实 Chrome（非 jsdom）打开任意带围栏 `​```text\na && b < c > d\n```​` 的 `ai-bubble` 消息（如 `#/complex-pages/deepseek-harness-console` 富内容消息），围栏文本显示为转义实体；或打开 mermaid 围栏 `​```mermaid\nflowchart LR\n  A --> B\n```​`，图表退回代码块，`mermaid.render` 收到的首参源码为 `A --&gt; B`。

## Diagnostic Method

e2e 首跑报「mermaid diagram svg never rendered」但 chunk 已 200 加载、无 console 错误——失败被组件 catch 静默退回代码块，且 jsdom 单测全绿，两处信号矛盾。逐层二分：管线函数级（`safeMarkdownSlice`/`preprocessMathDelimiters`/`sanitizeHtml`）在 jsdom 下输出完整无损 → 排除管线函数；live 页（浏览器内 evaluate）复现 loading→fallback → 定位在 Chrome 环境差异；给 `mermaid.render` 打运行时补丁（SPA 重挂载保持 patch）捕获组件真实入参，得到带 `--&gt;` 的图源——直接证据。曾被否掉的假设：mermaid render 挂起（手动同图源 49ms 成功）、并发渲染冲突（干净复载 6s 内自行失败）、图表语法（完整图源手动渲染成功）。难点在于 jsdom 与 Chrome 的序列化差异（Chrome innerHTML 序列化 text 节点转义 `>`，jsdom 不转义），单测层完全不可见。

## Root Cause

- `MarkdownContentRenderer` 把整段 markdown **源字符串**交给 `sanitizeHtml`（DOMPurify）做 XSS 门禁；DOMPurify 的 parse→serialize round-trip 对 text 节点做 HTML 实体转义（真实 Chrome 转 `&`/`<`/`>`）。
- CommonMark 规定 code fence/span 内**不解码字符引用**——转义后的 `--&gt;`/`&amp;` 作为字面量一路到达渲染层（代码显示）与 `mermaid.render`（词法解析失败）。
- 该缺陷是 M2-WI2 之前就存在的潜伏缺陷（任何含 `&`/`<`/`>` 的围栏均受影响），此前 fixture 恰好不含这些字符，且 jsdom 单测无法暴露。

## Fix

`markdown-buffer.ts` 新增 `withCodeRegionsPreserved(text, transform)`：复用唯一的 code 区域定义 `computeCodeRegionMask`（fenced + inline span），用 ASCII 哨兵 `@@FLUXCODEPRSV<n>@@` 把代码区域提出字符串层 sanitize（DOMPurify 只见无特殊字符的哨兵），序列化后按哨兵回填原始字节。`markdown.tsx` 的 sanitize 调用包一层。安全性不变：代码区域渲染为 React text 节点、永不成为 markup；rehype 后的 `rehypeStripUnsafeHtml` 树级 strip 仍全程在位。

## Tests

- `packages/flux-renderers-ai/src/renderers/ai-bubble/__tests__/markdown-rich-embed.test.tsx`：围栏 `<`/`>`/`&` 逐字渲染（非转义）、行内 code span `&` 逐字、`mermaid.render` 收到未转义图源（3 条，jsdom 环境；先红后绿）。
- 真实 Chrome 端到端：`tests/e2e/flux/deepseek-rich-content-visual.flux-spec.ts`（mermaid svg poll + 像素基线，4 连绿）覆盖 jsdom 无法覆盖的序列化差异维度。

## 6. Affected Artifacts

- `packages/flux-renderers-ai/src/renderers/ai-bubble/markdown-buffer.ts` — `withCodeRegionsPreserved`（修复本体，消费 `computeCodeRegionMask`）。
- `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/markdown.tsx` — sanitize 调用包一层（唯一接线点）。
- `packages/flux-renderers-content/src/sanitize.ts` — 行为未改（本缺陷暴露其对整段 markdown 源做 HTML round-trip 的语义），仅 M2-WI2 的 allowSvg 选项族在同一提交落地。
- 相关契约文档：`docs/architecture/security-design-requirements.md` R8、`docs/components/flux-renderers-ai/design.md` §10.4/§5.2。

## 7. Notes For Future Refactors

- `computeCodeRegionMask` 是「什么算代码区域」的唯一定义点（fenced + inline span），`safeMarkdownSlice` 截断层、math 预处理、本修复的 `withCodeRegionsPreserved` 三方共享——不要在修复里自建第二套围栏扫描。
- 哨兵 `@@FLUXCODEPRSV<n>-<nonce>@@` 的 nonce 是每次调用随机生成的：伪造哨兵需要预知本次调用的 nonce，实践上不可行；nonce 绝不落渲染输出（restore 在 render 前）。
- 不要把 sanitize 挪到 mask 之前、或改为「sanitize 后再抽围栏」——顺序颠倒会让围栏内容先被转义再提取，等于回退到缺陷态；若重排，必须重derive 区域提取的时点假设。
- 数学区域（`$$…$$`/`$…$`）不在 code 掩码内：含 `&`/`<` 的公式今天仍会被 round-trip 转义（KaTeX 收到 `&lt;`）——本修复刻意未扩（见 plan M2-WI2 的 scope 记录），如需修复应给 math 区域建立同型 mask，而不是放宽 DOMPurify。
