# arm9 open-audit adversarial-input — 执行汇总

- 日期：2026-12-07
- 视角：恶意输入者（schema 不可信来源下的校验/编译边界）+ 契约考古学家（接口/文档承诺 vs 实现）
- 与并发 arm 显式错开：arm7（infra-core / security-smell）、arm8（pipeline 组合爆炸 / lifecycle 时序）
- 结果目录：`docs/analysis/2026-12-07-arm9-open-audit-adversarial-input/`（round-01 ~ round-04）
- 汇总报告：`docs/audits/2026-12-07-arm9-MA2.1-schema-input-adversarial.md`
- 只读审计：未修改任何代码

## 去重声明

已扫 arm5 core / arm6 infra-core + renderers-security / arm7 infra-core + security-smell / arm8 pipeline + lifecycle 全部轮次与 `docs/references/reopened-design-decisions-and-audit-adjudications.md`。与 AR8-01（type 劫持）、AR8-02（result shape 死契约）、AR8-03（evaluationBindings 回落）同族但不同实例/不同根因的条目均已在各 round 标注；无 reopen 表命中。

## 评分卡

| 级别 | 计数 | 发现                                           |
| ---- | ---- | ---------------------------------------------- |
| P0   | 0    | —                                              |
| P1   | 0    | —                                              |
| P2   | 3    | AR9-01、AR9-04、AR9-08                         |
| P3   | 6    | AR9-02、AR9-03、AR9-05、AR9-06、AR9-07、AR9-09 |

## 发现索引

- **AR9-01（P2/确定）** schema 校验严格性可被 URL 参数 `?strictValidation=`/localStorage 翻转；compiler core 读取 ambient 全局，直接违反 schema-file-validator.md "Do Not Use Global Switches" 主规则。
- **AR9-02（P3/很可能）** `matchesValueShape` 无递归深度上限，`validateHostMethodPayload` 位于 `createHostActionProvider.invoke` try 之外——深嵌套 payload 绕过统一错误归一化。
- **AR9-03（P3/确定）** `schema-definition` ValueShape 分支无 unknownKeys 概念，"契约校验"对该形状是纯形状检查，命名给人 sanitize 错觉。
- **AR9-04（P2/确定）** schema-file-validator.md:309 承诺的 "payload 字段可写 action 顶层（args 省略时）" 兼容规则在 compiler/runtime/校验三条链路均不存在，顶层字段静默丢弃且零诊断。
- **AR9-05（P3/确定）** word-editor bespoke provider 契约执行不对称：insertField 手写检查副本、save/undo/redo 从不校验 payload。
- **AR9-06（P3/确定）** 事件规范化族 spread 顺序两向并存（`{type,...payload}` ×4 劫持向 / `{...payload,type}` ×4 安全向），AR8-01 反模式在事件通道仍是活模板。
- **AR9-07（P3/确定）** `unknownKeys:'reject'` 覆盖率：spreadsheet-core 7/33、report-designer 0、word-editor 2、flow-designer 1——AR8-01 根因未机制性关闭。
- **AR9-08（P2/确定）** manifest.ts:214 承诺 capabilityPublication 省略则不执行 host 校验，实现默认 whole-owner 全树校验——soundness 门控被反向默认（dashboard/scada 实际走此回退）。
- **AR9-09（P3/很可能）** schema 可用 `xui:version` 指向不支持版本使其子树退出 host 校验（error 诊断在非严格宿主仅打印，lowering/运行时不受影响）。

## 总评（1-3 方向）

1. **校验边界没有被当作对抗面设计**：AR9-01/08/09 同根因——"何时校验"由环境全局、可选字段反向默认、schema 自带版本选择器三个未对齐开关决定；运行时 namespace scope 门禁（actionScope.resolve）是唯一可靠的闸门，编译期校验应明确定位为诊断而非边界。
2. **文档-实现方向性背离成簇**：AR9-01（禁止全局开关 vs 三层 ambient 回退）、AR9-04（承诺的兼容规则不存在）、AR9-08（禁止的默认值恰是默认值）——schema-file-validator.md 与 manifest.ts 两份文档的可信度需要一次系统校准。
3. **R2 类点修复缺少类级收口**：AR9-06/07 显示 type 劫持的修复没有沉淀为 spread 顺序约定、unknownKeys 门禁或 lint，同构反模式仍可被复制。

## 盲区自评

本轮未覆盖：schema import 链路（importLoader/resolveImportUrl 的 URL 处理）、flux-xlang 面的 schema 边界、form validation-model（form-validation.md 域）、CI 门禁脚本（check-designer-conformance 等）对上述发现的覆盖能力。下一轮最佳切入：schema import 链路与 check-\* 门禁对 AR9-07 类覆盖率退化的检测能力。
