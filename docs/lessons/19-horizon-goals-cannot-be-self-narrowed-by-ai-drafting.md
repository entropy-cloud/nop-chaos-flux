# 19 「彻底超越」级需求不得由 AI 起草时单方降维裁剪——declared tradeoff 须需求方签字、人工验收点前移

> Date: 2026-11-29 · Source: flux-test-reporting 轨道 TR1–TR8 全绿后仍需新增 flux-native-trace-console-roadmap 补充轨道的根因分析（需求方 2026-11-29 质询「从第一天开始要求就没变，为什么多个 roadmap 补充还是存在这种问题」）

## Problem Context

原始需求（2026-11-28，自始未变）：报告能力**彻底对齐并超越** Cypress，以 Playwright 为工程参照。交付链 TR1–TR8 全部按流程合规走完：独立评审、两轮 closure audit、冻结清单门禁、程序化实测对比——全绿。但需求方要求真实截屏对比后，暴露 flux 在 trace viewer/DOM 回放、命令树、code frame、交互 runner、界面打磨上明显落后，差距量级足以构成一条新轨道（WT1–WT8）。

## Why The Wrong Judgment Was Plausible

每一步都有流程依据：TR4 把 trace/DOM 回放/交互 runner 列为「stretch 可裁剪项」并预登记 declared tradeoff（附理由、TR7 核对）；TR7 冻结清单经独立枚举防遗漏；TR8 程序化门禁实测通过。**没有任何一步违反当时已建立的纪律**——问题在纪律本身：①「什么算必须有」的清单由实现者视角起草与裁决，把难做的面预先合法裁窄，再用门禁证明对齐了这份自裁窄的清单（自建考卷自批卷）；②declared tradeoff 有理由+successor 纪律但**无 reopening deadline、无需求方签字点**，成为无到期日的合法延期通道；③真正的需求方视角验收（人工双盲门禁）被排在流程最末，从未执行——红线机制让每次交付都能诚实地说「未声称超越」，却没有机制强制「未达标项必须进轨道」。

## Decisive Evidence

- TR4 Deferred「DOM 快照逐帧回放」declared cut（anchor 在案）→ 2026-11-29 截屏对比判为「最大单点差距」（对比报告 §5）。
- TR8 程序化门禁 PASS（13/13、junit 0.88×）与同日 UI/UX 对比「trace viewer 落后、命令树空、无 code frame」并存——程序化全绿与体验落后不矛盾地同时成立。
- 新 roadmap iteration 1 双审查员仍抓到同族问题（cid→schema 单向映射被当现成能力、realInput 覆盖未验证即声称缓解）——「声称既有能力/掩盖缺口」倾向在草案层靠外部审查纠出，非自查自纠。

## Decision Rule

1. **「彻底超越/全面领先」级需求（horizon goal）下，stretch 裁剪与 declared tradeoff 不得由 AI 单方裁决生效**——裁剪清单须在草案期提交需求方签字；无签字的裁剪按「未达标项」进轨道，不得以 declared 状态出计划。
2. **人工验收点前移**：需求方视角的验收（截屏/实测对比、双盲任务）至少一个落在草案期（作为清单裁决输入），不得只放在交付链收尾。
3. **程序化门禁不能替代体验维度验收**：凡需求含 UI/UX/交互维度，门禁必须含真实渲染对比证据（截屏+程序化探针），清单推断不算数。
4. 每个交付轮的自查问题加一条：「本轮是否把需求方的目标词（彻底/全面/超越）降维成了可门禁的代理指标？」降维必须显式提交需求方确认。
