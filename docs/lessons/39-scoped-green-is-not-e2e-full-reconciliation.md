# 39 scoped-green ≠ e2e 全量对账：验收计划的 scoped e2e 必须配全量测量记录 + 逐红归因 + Follow-up 归属

- Date: 2026-12-25
- Source: state-management-kernel roadmap WI8 Stage-A 验收（`docs/plans/state-management-kernel/2026-12-24-0600-1-wi8-stage-a-acceptance-plan.md` r1/r2）

## Rule

验收计划走 scoped e2e（fresh-browser 逐 spec + 范围披露）时，scoped pass **不得**记为 full green；必须同时交付三件套才算验收证据完整：

1. **全量测量记录**（哪怕只作 measurement-not-acceptance——WI8 实测 259 spec ≈10min，成本远低于假设）；
2. **逐红归因**（每个红 spec 单独 A/B 到 pre-kernel/ledger 既有/外部噪音，禁止"一批红"打包归因）；
3. **Follow-up 具名归属**（未清红的 ledger 登记/对账归属到具名 successor 计划 + 触发条件）。

## Why

r1 全量测量揭示了 scoped 集合永远不会撞到的失败面（batch 污染、visual 基线漂移签名）；逐红归因把 6 个残留红全部钉死为 pre-kernel/ledger 既有，才使闭包审计接受"scoped-with-disclosure 满足验收意图、字面全绿推迟到 WI10"的裁定。缺任何一件，"scoped 全绿"就是不可审计的口头结论。
