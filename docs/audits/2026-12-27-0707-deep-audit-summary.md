# Deep Audit 2026-12-27 · 四维深审计汇总（wave-3：SD / PERF / PU / ARCH）

> Status: final
> Date: 2026-12-27
> Method: 4 个独立 fresh 子代理并行审计（SD 坏味道+重复 / PERF 性能 / PU 协议统一 / ARCH 架构合规，全部 READ-ONLY、各自带完整去重上下文）+ 主审逐条读码复核（**7 条 Medium 100% 亲验全部属实**，另亲验 ARCH-05/06 Low；子代理报告正文零路径勘误）+ 主审并行 `pnpm check` 全链基线（干净树 exit 0，43 门禁绿 + scripts 54 文件 / 442 用例绿——同时补上 wave-2 交付时悬置的清树终证义务）
> 分报告：`2026-12-27-0707-deep-audit-smells-duplication.md`（SD 轮）· `2026-12-27-0707-deep-audit-performance.md`（PERF 轮）· `2026-12-27-0707-deep-audit-protocol-unification.md`（PU 轮）· `2026-12-27-0707-deep-audit-architecture-conformance.md`（ARCH 轮）
> 前序链：`deep-audit-2026-10-31/11-01/11-02` → `2026-12-16 code-health wave-1`（已执行）→ `2026-12-20 CSS 终态`（post-terminal plan 所有）→ `2026-12-25 ARCH 轮` + `2026-12-26 四维深审计`（wave-2 已交付 24/26 条）→ **本报告（wave-3 增量 + 全仓复扫）**
> 定位：所有发现均与 scanner 基线、既往审计登记面、followups roadmap 7 WI、fwp1/CSS/fwp 重锚归属面去重后产出；本轮不重复已登记项。

## 1. 发现总账（25 条新发现：High 0 / Medium 7 / Low 12 / Info 6）

| 维度              | 报告                                              | 发现构成                                          | 一句话结论                                                                                                                             |
| ----------------- | ------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 坏味道+重复（SD） | `2026-12-27-0707-...-smells-duplication.md`       | SD-12..21（Medium×3 + Low×5 + Info×2）            | wave-2 兑现诚实无回归；坏味道集中在 isRecord 第二梯队（命名雾复发）、jscpd 漏检窗小函数三胞胎、既往机械波半场残留三类                  |
| 性能（PERF）      | `2026-12-27-0707-...-performance.md`              | PF-07..12（Medium×1 + Low×3 + Info×2）            | wave-2 零性能回退；唯一实质发现是 cards 卡片缺行级 bailout（list 同族先例已有），三条实质发现同属 react19 scanner 的 missing-memo 盲区 |
| 协议统一（PU）    | `2026-12-27-0707-...-protocol-unification.md`     | PU-07..11（Medium×2 + Low×2 + Info×1）            | wave-2 四条协议面本体成立，外围收口边界仍有半套残余（常量家层位/文法未登记/门禁缺包/嵌套不校验），无对外契约破裂                       |
| 架构合规（ARCH）  | `2026-12-27-0707-...-architecture-conformance.md` | ARCH-04..06 + INFO-1（Medium×1 + Low×2 + Info×1） | 无 High 级结构违规；唯一 Medium 是 markers doc 新 guardrail 短语与 live ui ChartStyle 逐实例 `<style>` 的字面冲突（契约文本精度缺口）  |

High 级 0 条说明：本轮无任何结构性/正确性级新发现。wave-2 交付（029884dc6，82 文件）经四维 delta 层复核**零回退、零虚报**；执行期两处披露（PU-01 host 接线落点、ARCH-01 第 4 处追认）经独立复核成立。

## 2. 主审复核记录（2026-12-27 当日）

- Medium 7 条逐一亲验：SD-12（本地谓词定义实测 ≥16 处，超子代理清点，发现成立且偏保守）、SD-13（`computeTotalPages` ×3 + `clampPage` ×2 逐字属实）、SD-14（kernel `deps.includes('*')` 零归一 vs scope-change 根归一 vs hook-subscriptions 全归一，三档并存属实）、PF-07（CardItemView 无 memo / handleSelect 每渲染新闭包 / instancePath 逐项重建，list-renderer.tsx:429-433 ref-stable 先例属实）、PU-07（三处位点逐字属实：node-renderer-utils.ts:58 裸串、round-trip.ts:34 第二常量家、actions-editor.tsx:26 第三家）、PU-09（scanner 正则实测缺 flux-code-editor / page-designer-renderers / flux-print-renderers，与 ARCH-06 的 print-core 缺口合并为同一修复项）、ARCH-04（markers doc :349 禁令短语与 `packages/ui/src/components/ui/chart.tsx:126-155` ChartStyle 逐实例 `<style>` 字面冲突属实）。
- Low/Info 抽验：ARCH-05（renderer-env.md §9 仅枚举 xui:imports 机制属实）、ARCH-06（正则缺 print 家族属实）、PU-11（wizard-renderer.tsx:41 `[flux:wizard]` 存量 1 处属实）。
- 子代理报告正文勘误：0 处（4 份报告 file:line 引用经主审抽验全部成立）。

## 3. 修复归属路由（防双重所有权）

| 路由                                               | 条目                                                                                                                             | 说明                                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **本轮修正计划**（code-health wave 3，零行为变化） | SD-12/13/15/16/17/18/19、PF-07/08/10/12、PU-07/08/09/10/11、ARCH-04/05/06、PF-11、SD-14（Decision 先行）、SD-20/21（登记注记类） | 约 20 条可安全落地部分；详见计划 `docs/plans/2026-12-27-code-health-wave-3-plan.md`                                                      |
| needs-benchmark 登记轨                             | PF-09（TreeNodeRenderer 节点级 bailout）                                                                                         | 修复面较大且量级需 benchmark 证据；与 PF-07 同族（item-family bailout 轨），建议与 followups-WI6 wake 复测同轮采集 cards commit 时长对照 |
| 触达触发登记                                       | SD-20（flux-test-server 两组非登记小克隆对）                                                                                     | 私有基建、无漂移证据；下次触达任一文件时顺带抽共享                                                                                       |
| post-terminal-remediation plan（active）           | ARCH-INFO-1（ColorizeView inline 字面 chrome）                                                                                   | CSS 轮所有，零触碰                                                                                                                       |
| followups-WI6                                      | PF-01/PF-04（机制本体）                                                                                                          | 归属不变，本轮零触碰                                                                                                                     |
| roadmap FW-6                                       | PF-06                                                                                                                            | 归属不变                                                                                                                                 |
| fwp1 plan（draft）                                 | 重写义务归其 owner                                                                                                               | 归属不变                                                                                                                                 |

## 4. 本轮修复计划要点的预裁决（供 draft review 挑战）

- **零行为变化纪律**：SD-12/13/15/16/17/18/19、PF-07/08/10/12、PU-07/10、ARCH-04/05 均为机械等价/语义等价替换或纯文档修订；PF-07 虽引入 memo/useCallback，但为 AGENTS React 19 条的 load-bearing memo 注册家族（list H10 同判据，文件头注释明言先例），渲染输出不变；冻结契约面（kernel 公开签名、`$slot` 字面量值、ERP 红线、`xui:*` 键值）零触碰。
- **需 Decision/纪律的两条**：SD-14（DependencySet 构建器三档）——统一前须逐调用点核对归一保真度契约，若三档均属契约则仅抽 wildcard 尾部共享，禁止机械直换；PU-09（INV-1 扩面）——按 PU-01/lesson 42 纪律先 dry 试跑再扩面（本轮 ARCH/PU 双预检已证 5 包现行零命中，预期零豁免成本），禁止盲扩。
- **基线联动**：SD-12/13/15/16 归并预计收缩 duplicates 基线（567→实测值回写）；PF-07/08 的 memo/useCallback 预计收缩 react19 候选基线（617→实测值回写）；PU-07 常量下沉可能微调 knip 计数；PF-11 bail ledger count 字段修正（4→5，与 live entries 对齐）。全部基线只降不升、实测回写。
- **文法登记三处**：PU-08（definition category 词表文法入 renderer-interfaces.md，含 'Date' ×7 与 'Form Advanced' 家族的登记留痕/迁移裁决）、SD-21（GV-2 重开条款澄清文法：纯属性级触达不触发）、SD-20（触达触发登记注记）。

## 5. 已核干净面摘要（负面结论，全部经子代理亲读/实跑 + 主审抽验）

- **wave-2 delta 四维零回退**：SD-01..11 修复逐文件兑现（stable-shape/use-item-scope-binding/alignment-snap/use-copy-feedback/colorize 单例全在位）；PF-02/03 微修无新开销、通知语义不变（wi12 契约 + S-01..S-15 双后端套件绿）；PU-01 注入协议全仓闭合（core 零 localStorage 直呼、host 惰性 adapter 接线）；ARCH-01 BEM 产品码 grep=0、ARCH-02 单例契约保持。
- **scanner 全对账**：duplicates 567=567（379 对逐族归并，产品码零未归因克隆对）、perf 136=136、reactive-reads 23=23、non-retained 165=165、react19 617=617、as-any 30=30、markers 8=8、styling 191=191、browser-io 扩面绿、print 门禁 17 codes 绿、i18n/console/event-dispatch/widget-vocabulary/metadata 等约 30 项门禁全绿。
- **内核窗口卫生未回退**：flush 重入防护、双侧 unindex、computed 收取、watch 退订清 dependents 全在位；模块级 Map/Set 全仓 fresh 清点零新无界。
- **AGENTS 红线**：无新 BEM / ad-hoc context / store 直呼 / raw-control / ThemeProvider / 深路径 import；react19 面在登记基线内。
- **包边界**：核心链依赖方向零反向边；content→data 单 hook 新边 manifest 声明 + owner doc 登记在稿。

## 6. 与既往轮的关系（含勘误清单）

- 本轮刻意不重复：wave-1 Deferred（DUP-1/6/7、god files、O1/F1-F3/S2）、wave-2 已修 24 条与 Deferred 三件（PF-01/PF-04→WI6、PF-06→FW-6、fwp1 重锚）、CSS 轮 A1..D2、已登记红三类。
- **勘误 ①**（PU-11）：上轮 PU-06 登记时的「冒号形态零违例」负面结论失准——wizard-renderer.tsx:41 `[flux:wizard]` 为 2026-12-06 起在库存量 1 处（存量消化通道适用，文法条款本身不受影响）。
- **勘误 ②**（PERF §0/PF-11）：上轮 bail ledger「4=4」读的是 `_header.count` 元数据；live entries 自 2026-12-24 起即为 5（WI7 增条未 bump count），本轮按 live=5 修正口径，dated 记录不改写。
- **勘正 ③**（PU §3）：wave-2 执行注记称 XUI 常量家在 flux-core constants.ts，实际四键在 `flux-compiler/src/schema-compiler/xui-schema-keys.ts`（PU-07 以此为落点根因）。
- **勘正 ④**（PU-08）：PU-02 修复方向明示的防复发条款（category＝包族名 owner doc 登记）未随 wave-2 文法登记批落地。
- SD-12 是 DUP-3→SD-02 之后的第三级梯队（「按名字归并必须配 predicate-shape grep」机制性结论再证实）；SD-13/15/17/18 分别为 SD-01/SD-03/SD-09/SD-10 的同族新位点或半场残留——既往机械波的收口边界问题成为本轮主要发现形态。

## 7. 后续动作

1. 修正计划：`docs/plans/2026-12-27-code-health-wave-3-plan.md`（独立 draft review 通过后经用户确认激活执行）。
2. PF-09 needs-benchmark 登记轨随计划 Deferred 区落账（promoting trigger 与 WI6 wake 复测联动）。
3. 全部验证纪律与基线回写义务见计划；本轮 5 份报告（4 分报告 + 本汇总）随交付提交一并落档。
