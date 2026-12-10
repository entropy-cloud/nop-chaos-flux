# arm8 R1 修复批次：冻结协议双声明漂移（F-01 / F-02 + 同族 P2）

- 日期：2026-12-06
- 修复对象：`docs/audits/2026-12-06-arm8-MA2.2-lifecycle-adversarial.md` F-01（P1）、F-02（P1）；`docs/audits/2026-12-06-arm8-MA1.1-post-r7-increments-deep.md` MA1.1r7-001（≡F-01）、MA1.1r7-002、MA1.1r7-003、MA1.1r7-004
- 纪律：先红后绿；并行会话 WIP（kanban/calendar/spreadsheet/table 未提交修改）未触碰；保护区（flux-core/src、ui/src/index.ts）未触碰
- 提交锚：漂移引入于 `e8083d11c`（record.resume v1.1，只改了 protocol JSON 面、未同步 flux TS 消费面）

## 修复面清单（8 文件）

| 文件                                                              | 变更                                                                                                                                                                                                                                                                                | 对应 finding             |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `packages/nop-debugger/src/protocol/methods.ts`                   | `PROTOCOL_METHODS` 17→18（补 `record.resume`）；`ProtocolMethodMap` 补条目；import `RecordResumeParams/Result`                                                                                                                                                                      | MA1.1r7-001 / F-01       |
| `packages/nop-debugger/src/protocol/types.ts`                     | 新增 `RecordResumeParams`、`RecordResumeResult`（`resumed: true; state: RecordingState`）；`RecordingState` 联合补 `'GRACE'`                                                                                                                                                        | MA1.1r7-001、MA1.1r7-003 |
| `packages/nop-debugger/src/protocol/codec.ts`                     | 错误文案去掉失真的"frozen v1"口径（`is not in the frozen protocol method registry`）                                                                                                                                                                                                | MA1.1r7-001（顺带）      |
| `packages/nop-debugger/protocol/methods.schema.json`              | `recordStatusResult.state` enum 补 `GRACE`；`recordResumeResult.state` 由自由 `string` 收敛为与 `recordStatusResult.state` 相同的枚举联合（含 `GRACE`）                                                                                                                             | F-02 / MA1.1r7-003       |
| `packages/nop-debugger/protocol/fixtures.json`                    | 新增 `record-resume`（params）与 `record-resume-result` 样例组（valid 2 + invalid 3 / valid 2 + invalid 3）                                                                                                                                                                         | MA1.1r7-004              |
| `packages/nop-debugger/protocol/README.md`                        | 标题/状态行改为 v1.1（注明 commit `e8083d11c`、version 常量仍为 1 的主版本内演进口径）；文件表"17 个方法"→"v1.1（18 个方法）"；方法清单补 `record.resume`（GRACE→ACTIVE 语义 + state 枚举说明）；清单标题改 v1.1                                                                    | MA1.1r7-002              |
| `packages/nop-debugger/src/protocol/protocol-conformance.test.ts` | ① 新增机械对账门禁测试（schema methods enum ↔ `PROTOCOL_METHODS` 集合相等 + minItems 一致）；② registry 断言 17→18、标题改 frozen v1.1；③ 新增 `record.resume` codec 往返 + schema 校验测试；④ 新增 resume result 未知 state 拒绝测试；⑤ 新增 `recordStatusResult` GRACE 可观测测试 | F-01 门禁 + 全部         |

## 先红后绿证据

**Red（修复前，仅新增测试）**：`pnpm --filter @nop-chaos/nop-debugger test` → `protocol-conformance.test.ts (59 tests | 5 failed)`：

```
× reconciles schema methods enum with TS PROTOCOL_METHODS (drift gate)
× declares the frozen v1.1 method registry (18 methods)
× round-trips record.resume against methods.schema.json shapes
× rejects record.resume result with a state outside the recordStatus enum
× accepts GRACE in recordStatusResult.state (detach grace is observable)
```

5 个红测试分别复现：17≠18 漂移（①②）、codec 拒绝协议明文允许的 `record.resume`（③）、`recordResumeResult.state` 自由字符串不设防（④）、status enum 报不出 GRACE（⑤）。

**Green（修复后）**：同一命令 → `src/protocol/protocol-conformance.test.ts (63 tests)`，包级全绿 `Test Files 55 passed (55) / Tests 399 passed (399)`。

## 机械对账门禁（F-01 机制性修复）

以测试形式接入（`protocol-conformance.test.ts` 的 `reconciles schema methods enum with TS PROTOCOL_METHODS (drift gate)`）：从 `methods.schema.json` 读 `properties.methods.items.enum` 与 `minItems`，断言与 `PROTOCOL_METHODS` 集合相等、长度一致。选择测试而非独立 check 脚本的理由：conformance 测试已是协议红线指定的门禁入口（README §演进规则），复用该通道无需新增 scanner baseline/knip 登记；且它随 `pnpm --filter @nop-chaos/nop-debugger test` 与 CI 同步执行。先红验证：该测试在修复前如实捕获本次 17≠18 漂移（见上 Red 输出第一条）。

## F-02 裁定依据（GRACE）

- 活代码事实：全仓 `grep -rn GRACE packages/nop-debugger` 修复前零命中；本仓无任何状态机会产生 GRACE（GRACE 由 Java nop-devtools-gateway 的 detach 宽限产生，超出本仓可见范围，MA2.2 盲区自评已注明）。
- 但 `e8083d11c` 的协议语义（commit message + README v1.1 口径）明确宣告了 GRACE 态的存在：宽限期内 `record.status` 必须能上报 GRACE，否则 resume 的前置条件在协议层不可观测（F-02 的核心关切），网关将被迫谎报。
- **裁定**：采取"TS 侧补 GRACE + schema enum 对齐"方向——`recordStatusResult.state` enum 补 `GRACE`（6→7 值）；`recordResumeResult.state` 收敛为同一枚举联合（含 `GRACE`，含 description 注明来源）；TS `RecordingState` 联合补 `'GRACE'`。**不收窄** schema enum（收窄到"无 GRACE"会让协议语义倒退回 v1，与 e8083d11c 矛盾）。
- `recordStopResult.state` 保持 6 值不变（F-02 未涉及其面；stop 在宽限期的行为无 live 语义依据，不随本次扩大改动面）。若 Java 侧联调（M6 跨端 fixture 验证，MA2.2 建议项）发现 stop 也可报 GRACE，再走协议演进规则增补。
- fixtures `record-resume-result` 的 valid 样例含 `state: "GRACE"`（宽限内立即 resume 前 status 的观测形态）与 `"ACTIVE"`（resume 后常态），invalid 含 `SUSPENDED`（锁定枚举联合）。

## 同族清扫结果

`grep -rn "17 个方法|17 methods|toHaveLength(17)|frozen v1 method registry"` 全仓扫描：协议声明面（schema/fixtures/methods.ts/types.ts/codec/README/conformance 测试）已全部收口到 18 方法 / v1.1 口径，无残留。其余命中均为无关内容（包数量统计、历史审计/日志文档），历史审计文档按 append-only 惯例不回写。

## 验证命令输出

```
pnpm --filter @nop-chaos/nop-debugger test
  → Test Files 55 passed (55); Tests 399 passed (399)

pnpm typecheck
  → Tasks: 48 successful, 48 total; exit 0

pnpm --filter @nop-chaos/nop-debugger build
  → tsc -p tsconfig.build.json（exit 0）
```

## 遗留 / 上报点

无阻塞性遗留。两点记录：(1) `recordStopResult.state` 是否需要 GRACE 待 M6 跨端联调裁定（见上）；(2) MA2.2 建议的跨端（Java↔flux）fixture 级 GRACE/resume 验证超出本仓可见范围，建议在协议收口 plan 中执行。
