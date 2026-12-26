# Deep Audit 2026-12-26 · 四维深审计汇总（SD / PERF / PU / ARCH 继承轮）

> Status: final
> Date: 2026-12-26
> Method: 3 个独立 fresh 子代理并行审计（设计坏味道+代码重复 / 性能 / 协议统一）+ 主审逐条读码复核（High/Medium 级 100% 亲验，含 3 处子代理引用路径修正）+ ARCH 轮（2026-12-25）继承并当日重验
> 分报告：`2026-12-26-1327-deep-audit-smells-duplication.md`（SD 轮）· `2026-12-26-1328-deep-audit-performance.md`（PERF 轮）· `2026-12-26-1331-deep-audit-protocol-unification.md`（PU 轮）· `2026-12-25-2246-deep-audit-architecture-conformance.md`（ARCH 轮，继承）
> 前序链：`deep-audit-2026-10-31.md`（卫生/供应链，820-825 收口）→ `deep-audit-2026-11-01.md`（语义层，830-836 收口）→ `deep-audit-2026-11-02.md`（漂移与治理）→ `2026-12-16 code-health`（wave-1 已执行，Deferred 在册）→ `2026-12-20 CSS 终态`（修复归 post-terminal-remediation active plan）→ 2026-12-25 四维深审计（仅 ARCH 一维完成）→ **本报告补齐其余三维并汇总**
> 定位：所有发现均与 scanner 基线、既往审计登记面、followups roadmap 7 WI 去重后产出；本轮不重复已登记项。

## 1. 发现总账（26 条新发现：High 2 / Medium 7 / Low 14 / Info 1 / 前提复核 2）

| 维度                           | 报告              | 发现构成                                                                                   | 一句话结论                                                                                                             |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 架构符合度（ARCH，继承 12-25） | `2026-12-25-2246` | ARCH-01/02/03（Medium×2 + Low×1），当日亲验仍 live                                         | 无 High 级结构违规；两条 Medium 均为「文档契约 vs 已登记 scanner 基线」缺口                                            |
| 坏味道+重复（SD）              | `2026-12-26-1327` | SD-01..11（Medium×4 + Low×7，0 High）                                                      | 内核 roadmap 全新代码总体质量高；坏味道集中在内核内小工具三胞胎与跨包采纳 twins 两类新位点                             |
| 性能（PERF）                   | `2026-12-26-1328` | PF-01..06（High×2〔1 结构性 + 1 前提级〕+ Medium×3 + Low-Med×1）+ fwp1 needs-revision 判定 | 内核切换未产生新结构性坏点；M5 wake 65→99 的机制归因完成（wildcard 全量重检 + 单格急切重算）；4 个 perf scanner 零新增 |
| 协议统一（PU）                 | `2026-12-26-1331` | PU-01..06（Medium×1 + Low×4 + Info×1）                                                     | 九条对外协议线统一健康；唯一 Medium 是「owner doc 打架 + 扫描器包集合盲区」组合缺口                                    |

High 级 2 条说明：PF-01（store 订阅通道整体位于 WI13 根桶索引之外，D-5 设计代价的构成面，归属 followups-WI6/fwp1 残段，**不在本轮修复**）与 PF-04（单 'snapshot' 内核格 + computed push-eager 急切重算，前提复核级，归属 followups-WI6）。两者均为已登记设计代价的机制归因，非未登记回归。

## 2. 修复归属路由（防双重所有权）

| 路由                                               | 条目                                                               | 说明                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **本轮修正计划**（code-health wave 2，零行为变化） | ARCH-01/02/03、SD-01..11、PU-01..06、PF-02、PF-03、PF-05（流程项） | 24 条中可安全落地部分；详见计划 `docs/plans/2026-12-26-code-health-wave-2-plan.md` |
| followups-WI6（alien-signals 图式轨）              | PF-01、PF-04                                                       | PERF 轮完成机制归因并建议 WI6 把「失效惰性化」列为显式设计选项；不提前实施         |
| roadmap FW-6                                       | PF-06（setValues 无 batch）                                        | 前提复核成立且收益加强，登记归属不变                                               |
| roadmap FW-3/FW-4                                  | —（前提逐字有效）                                                  | PERF §1.1 复核通过                                                                 |
| fwp1 plan（draft，FW-1/FW-2）                      | needs-revision                                                     | Baseline/机制/行号须按 PERF §3 重锚表重写后才能执行；重锚义务归其 owner            |
| post-terminal-remediation plan（active）           | CSS 轮 A1..D2 全部                                                 | 既有 active plan 所有，本轮零触碰                                                  |

## 3. 本轮修复计划要点的预裁决（供 draft review 挑战）

- **零行为变化纪律**：SD-01/02/03/05/06/07/08/10、PU-02/04、ARCH-01/03、PF-02/03 均为机械等价或语义等价替换；SD-09（`$slot` 常量化）、SD-11（i18n 桥契约测试）值不变/纯测试；frozen 契约面（kernel 公开签名、`$slot` 字面量值、ERP 红线）零触碰。
- **需 Decision 的三条**：ARCH-02（colorize 注入收敛为单 id 去重 + 登记裁定 vs 构建期预生成 CSS）、PU-01（word-editor storage 改 host 注入 adapter vs 评审登记豁免——倾向 adapter，行为保持）、SD-03 落点（useItemScopeBinding 归 flux-react vs data 包）。SD-04 共享核落点（倾向 flux-core utils，两消费包零新增包间边）。
- **基线联动**：ARCH-01 改名需同步 scanner-baselines 承载 literal（否则 +3 新红）；SD-03/04 落地按 duplicates-baseline 手工收缩流程回写；PF-05 需生产 pack 复测 bundle-size（可能触发 dated-note 登记）。
- **门禁盲区修复**：PU-01 的 `find-renderer-browser-io.mjs:152` 包集合扩 `*-core` 会引入新命中面——落地前先跑扫描并对新命中逐条裁决，禁止盲扩。

## 4. 已核干净面摘要（负面结论，全部经子代理亲读 + 主审抽验）

- **内核窗口代码卫生**：订阅/清理无泄漏（flush 重入防护、双侧 unindex、dispose 收 entry）、22 处模块级 Map 零无界、公式编译缓存/parsePath LRU 完好、Object.is 写跳过语义正确。
- **协议九线**：定义元数据（169 defs 0 missing）、widget 词表、type kebab-case、arm8-R1/R2 无回归、env IO 渲染器面、testid 唯一拼写、注册面 15 包统一、barrel/test-support、错误对象形状——全绿。
- **分发面**：bundle 懒边界健康（重族独立 chunk、graph/map/pivot/industrial 不在入口、无双 React）；zustand 产品码残留仅 graph 渲染器（followups-WI4 前提成立且零风险）；CF-1 同族模式 playground 4 处全 memo、无 startTransition 包内核写复发。
- **AGENTS 红线**：窗口代码无新 BEM / ad-hoc context / store 直呼 / raw-control；react19 面在登记基线内（619<620）。
- **扫描器对账**：perf 4 scanner 零新增；duplicates live 577<578 且 385 对中除 3 新族外全部归因在册；oversized 无未登记 god file；renderer-metadata / widget-vocabulary / i18n-keys / console-baseline 等 check 系全绿（PU 轮实测）。

## 5. 与既往轮的关系

- 本轮刻意不重复：wave-1 Deferred（DUP-1/6/7、god files、O1/F1-F3/S2）、ARCH-01..03 之外已核干净面、CSS 轮全部、followups roadmap 7 WI、plan 596 context-menu 裁定、plan-512 clipboard 迁移债。
- 对 12-16 审计的两处勘误/更正：react19 登记值应为 620（本轮实测 619<620，PERF §0）；wave-1 DUP-3「isPlainRecord 归并」未竟半场即 SD-02（8 个新位点 + 命名雾），是其自然续场。
- M5 wake 65→99（T4-4 输入）的机制归因由 PERF 轮补齐（PF-01+PF-04），followups-WI6 的输入证据链就此完整。

## 6. 后续动作

1. 修正计划：`docs/plans/2026-12-26-code-health-wave-2-plan.md`（独立 draft review 通过后执行）。
2. fwp1 owner 按 PERF §3 重锚表修订该 plan（本会话仅落注记，不代写重写）。
3. followups-WI6 / FW-6 归属面登记注记随本轮 log 落账。
