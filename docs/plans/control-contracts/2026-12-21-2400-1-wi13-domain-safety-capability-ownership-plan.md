---
status: active
mission: control-contracts
work-item: M4-WI13
verify: [anchors, guide, docs, format]
---

# 2026-12-21 WI13 领域安全能力归属裁定计划

> Source: `docs/roadmaps/control-contracts-roadmap.md` M4-WI13
> Related: `docs/architecture/security-design-requirements.md`、`docs/analysis/2026-12-20-widget-system/flux-comparison-plan.md` §4.5/§7、`docs/analysis/2026-12-20-widget-system/01-foundations.md` §权限/安全

## Current Baseline

- **四能力均不存在于 flux**：`DocumentViewer`、`MediaCapture`、`SensitiveValue`、`SecureInput` 没有注册 type/实现/owner component design.md；不得新建假实现或声称已落地。它们来自 `docs/analysis/2026-12-20-widget-system/` 提案（`controls/dsp/DocumentViewer.md`、`controls/med/MediaCapture.md`、`controls/dsp/SensitiveValue.md`、`controls/inp/SecureInput.md`），该分析是依据非 owner。
- **既定架构边界（不可重开）**：`docs/architecture/security-design-requirements.md` R1 禁止新增运行时权限语义/权限策略字段，输入 schema 预期由上游预剪枝；Security Boundary Principles §1–2 规定平台层负责权限裁剪、runtime 不评估权限；“以 UI 隐藏充当安全（render-and-hide）”列在 Prohibited Patterns；R3 fail-closed 只适用于不可避免的 runtime security gates；`docs/references/widget-vocabulary.md` 无 permission/redaction/audit/policy 作者词汇。
- **2026-12-20 核对结论（依据，待写入 owner doc）**：`flux-comparison-plan.md:226-229,255,272`：
  - `SensitiveValue` = 领域展示策略/宿主适配器；掩码是 UX 不是安全边界，未授权明文由服务端不下发；
  - `SecureInput` = 领域适配器（银行/柜面）；现有 `input-password`（`revealPassword`/`showStrength`）只是普通密码 UX；
  - `DocumentViewer` = 领域适配器；打印/下载权限由宿主与平台执行；现有 `flux-print-core` 有打印/PDF 导出与装饰性水印，无文档查看；
  - `MediaCapture` = 领域适配器；采集权限/证据留存与 Upload 不同；现有 `barcode-input` 摄像头扫码、`input-file`/`input-image` 上传、`ai-voice-input` 语音、`input-signature` 签名是相邻原语。
- **已有相邻原语（必须引用而非重造）**：
  - `input-password` (`docs/components/input-password/design.md:22-26,77-80`)：原生 `<input type=password>`、`revealPassword` reveal toggle（`aria-pressed`/`aria-label`）、`showStrength` `role=meter`、仅 UX；无防截屏/安全键盘/设备绑定。
  - `barcode-input` (`docs/components/barcode-input/design.md:136-165`)：摄像头 `getUserMedia` 扫码 overlay、相机生命周期/权限失败状态；与通用媒体采集/录像/录音/活体不同。
  - `ai-voice-input`（`docs/components/flux-renderers-ai/design.md`/`improvement-analysis`）：Web Speech API 语音输入（单能力）；非通用录音。
  - `input-signature`（`docs/components/input-signature/design.md`）：canvas 手写签名与导出；不是身份/活体/证据链。
  - `input-file`/`input-image` 上传原语、`image-viewer` 受控图片预览、`flux-print-core` 打印/PDF 导出+装饰水印、`nop-debugger` redaction（调试面板局部脱敏）——均不可包装成四个领域能力的完整实现。
- **授权/人工 gate**：roadmap Authorisation 标注 Auth/security boundaries `ask-first` 与 M4 人工裁定 gate（AI 只产出裁定材料、不自行裁决）；本 WI 是 docs-only 归属裁定材料，不写任何 runtime/enforcement 代码/字段；任何未来实现须独立人工批准计划。根用户直接目标“执行 control-contracts-roadmap.md 直到彻底完成”明确授权按 roadmap 完成本 WI 的文档交付范围（裁定材料/owner 文档），不构成 runtime 安全实现或跨域业务范围变更授权。
- 环境：工作树有并发 dirty flux-guide 文件，本 WI 不触碰；security-design-requirements.md 当前无跳转新节。

## Goals

- 在 `docs/architecture/security-design-requirements.md` 新增权威节 `## Domain Safety Capability Ownership Adjudication`（owner doc；不另建竞争文档）：对 `DocumentViewer`/`MediaCapture`/`SensitiveValue`/`SecureInput` 四能力逐一记录归属裁定材料：
  - 统一原则：全部不是 Flux runtime/core 安全组件；不新增注册 type、不新增 `permission`/`redaction`/`audit`/`policy` 等运行时权限/策略 schema 字段（R1）；enforcement/明文/打印/下载/存储权限在服务端与宿主；前端掩码/水印/揭示只是展示策略；不采用 render-and-hide 安全假设；所有宿主 IO 经既有 `RendererEnv`/action/import 机制，不引入浏览器直连敏感数据/凭据/直存。
  - 四能力逐项归属表（推荐/裁定材料）：`DocumentViewer` → 宿主/独立领域适配器能力（demand-gated PDF/Office；复用 flux-print-core 打印/水印/image-viewer 仅图片；协议边界：服务端授权与预脱敏/水印，客户端不做安全判决；不新增 core viewer）；`MediaCapture` → 宿主/独立领域适配器（拍照/录像/录音/活体/条码；相邻 `barcode-input`/`input-file`/`input-image`/`ai-voice-input`/`input-signature` 只复用，不合并；权限/采集生命周期/证据留存由宿主/服务端）；`SensitiveValue` → 宿主/独立展示适配器或宿主注入展示策略（掩码/揭示/水印/复制导出/审计由宿主 policy，明文是否下发由服务端；`nop-debugger` redaction 非通用实现；无 runtime permission field）；`SecureInput` → 宿主/独立领域适配器（PIN/支付密码/密钥/防截屏/随机键盘/粘贴策略由银行/柜面宿主/OS 输入面；现有 input-password 仅普通密码 UX，不得声称安全输入；不新增 core 安全输入类型）。
  - 每个能力明列：`Decision (adjudication material)` / `Ownership` / `Existing primitives to reuse` / `Forbidden in Flux core (R1/R3/prohibited)` / `Host/server enforcement boundary` / `Future implementation trigger & approval gate`（任何实现另立人工批准 plan；本 WI 不实现）。
  - 记录“提案中的 `PermissionProps`（permission/redaction/audit/policy）不采纳为作者 schema 字段；如宿主适配器需要配置，留在 host capability/config 层而非 Flux schema”。
  - 记录“demand-gated PDF/Office 预览 L7.4 仍为 demand-gated、无新增实现；不把未批准需求当作已交付”。
  - 明确“本裁定为 docs-only 归属材料，不修改 `RendererDefinition`/env/renderer/runtime；未来如果 AI/业务要引入独立领域包，必须先经人工批准 + plan-first，遵守 R1/R3/R4/R5”。
- 可同步短指针（不重复正文）到既有相邻原语 owner docs？本 WI 范围限定 security-design-requirements.md（+日志/计划）；如需在 `docs/components/input-password/design.md`/`barcode-input` 等加指针会扩大交付面，Non-Goal。
- 记录聚合日志并通过文档校验；不改代码/门禁。

## Non-Goals

- 不实现 `DocumentViewer`/`MediaCapture`/`SensitiveValue`/`SecureInput` 的 renderer、组件、packages、schema 字段、adapter 接口实现或测试。
- 不新增 `permission`/`redaction`/`audit`/`policy`/`PermissionProps` 等 runtime schema/权限字段（R1），不引入 render-and-hide 安全边界。
- 不新建 flux package/注册 type/owner component design.md（四能力未实现，无 `docs/components/<type>/design.md`）；不把 demand-gated `pdf-viewer`/Office 预览实现掉。
- 不修改 `RendererEnv`/`RendererDefinition`/`flux-core`/任何 renderer 代码或既有 `input-password`/`barcode-input`/`input-file`/`input-image`/`ai-voice-input`/`input-signature`/`image-viewer`/`flux-print-core`/`nop-debugger` 行为。
- 不做业务范围拍板：本 WI 产出归属裁定材料/owner doc，未来是否交付领域适配器/独立领域包及其接口（host adapter contract）需人工裁定与独立 plan；不把未来实现伪装成已批准。
- 不修改 docs/analysis（依据）、并发 dirty flux-guide 文件与不相关文档。

## Test Strategy

- Tier: **Not applicable** — docs-only adjudication material and owner documentation; no runtime behavior/code/gate changes.
- Verification: `anchors`（`node scripts/check-active-doc-code-anchors.mjs`）、`guide`（`pnpm --dir flux-guide run audit`）、`docs`（`node scripts/check-docs-garbled.mjs`）、`format`（scoped prettier --check all changed files）；人工 proof grep 四能力/边界/相邻原语都出现且无未批准实现声称。

## Human Approval Gate (ask-first / M4 人工裁定)

- 授权来源：根用户直接目标指令“执行 control-contracts-roadmap.md 直到彻底完成”（本会话）；范围严格限定为 roadmap WI13 的 **docs-only 归属裁定材料 + owner 文档**，不授权任何 runtime/security enforcement 实现、新组件/包/type 或 `PermissionProps` schema。未来任何实现/接口冻结需重新人工批准（ask-first）并另立 plan；本 WI 的裁定材料在 owner doc 内标注是否需要人工确认后实施。

## Task Route

- Type: `verification or audit work`（安全领域能力归属裁定材料与 owner 文档，docs-only）
- Owner Docs: `docs/architecture/security-design-requirements.md`
- Skill Selection Basis: 无适用 skill；按 `docs/age-guides/plan-authoring-and-execution.md` 与 `docs/context/ai-autonomy-policy.md`（Auth/security ask-first，docs-only scope）执行。

## Infrastructure And Config Prereqs

- 无 infra prereqs；无依赖变更。
- 验证命令（`verify` 键对应）：
  - `anchors`: `node scripts/check-active-doc-code-anchors.mjs`
  - `guide`: `pnpm --dir flux-guide run audit`
  - `docs`: `node scripts/check-docs-garbled.mjs`
  - `format`: `pnpm exec prettier --check docs/plans/control-contracts/2026-12-21-2400-1-wi13-domain-safety-capability-ownership-plan.md docs/architecture/security-design-requirements.md docs/logs/2026/12-21.md`
- docs-only，不运行 typecheck/build/test/check 全链，不声称 full-green。

## Phase 1 — 证据盘点、归属裁定材料与 owner doc 落位

Targets: `docs/architecture/security-design-requirements.md`
Skill: none

- [x] Proof: 先核对 live 依据：阅读 security-design-requirements.md R1/R3/R4/R5/Principles/Prohibited Patterns，analysis flux-comparison-plan §4.5/§7及四个 controls 文件，相邻原语 docs（input-password、barcode-input、ai-voice-input、input-signature、image-viewer、input-file/input-image、flux-print-core、nop-debugger redaction）；记录可用现有路径/行与无实现事实（四能力无 type、无 renderer、无 component design.md）。
- [x] Decision: 在 security-design-requirements.md 写入 `## Domain Safety Capability Ownership Adjudication`：统一原则（非 Flux runtime 安全组件、R1 禁止运行时权限字段、服务端/宿主 enforcement、掩码/水印/揭示仅展示策略、不 render-and-hide、所有 IO 经既有 host 机制）；明确分析中 `PermissionProps` 不采纳为 Flux schema 字段，host 配置留在适配器/宿主层；demand-gated L7.4 不实现。
- [x] Add: 同节写入四能力逐项归属裁定材料表/小节（DocumentViewer/MediaCapture/SensitiveValue/SecureInput），每项写清 Ownership（宿主/独立领域适配器，不是 core renderer）、可复用相邻原语（引用 owner docs，不重造）、Flux core 禁止项（R1/R3/UI隐藏安全）、Server/host enforcement boundary、Future implementation trigger + 人工批准 gate（本 WI 不实现、不新增 type/schema）。
- [x] Proof: `grep` 四能力名称 + `PermissionProps`/R1/R3/render-and-hide + 相邻原语路径均在新节出现且引用路径真实；运行 `anchors`/`docs`/`format`。

Exit Criteria:

- [x] `security-design-requirements.md` 有完整权威 section：四能力归属裁定材料、统一边界、相邻原语复用/不重造、R1/安全禁止项、未来人工 gate。
- [x] 未新增组件/type/字段/实现/竞争 owner 文档；未声称四能力已实现或安全强制层由 UI 承担。
- [x] 无日志条目（聚合在 Phase 2）。

## Phase 2 — 日志与最终验证

Targets: `docs/logs/2026/12-21.md`
Skill: none

- [x] Add: 在 `docs/logs/2026/12-21.md` 顶部追加 WI13 聚合收口记录（四能力归属材料、R1/enforcement 边界、相邻原语引用、未实现/人工 gate、验证结论）。
- [x] Proof: 运行 `anchors`、`guide`、`docs`、`format` 全部 exit 0，记录四条 pass 行（带 payload）；`git status` 确认仅交付路径改动，未触碰 docs/analysis 与并发 dirty flux-guide 文件；`node tools/plan-status.mjs --check docs/plans/control-contracts/2026-12-21-2400-1-wi13-domain-safety-capability-ownership-plan.md` 通过。

Exit Criteria:

- [x] 日志更新；四项验证 pass 并记录；无 full-green 声称；无代码/门禁/实现变更。

## Delivery Paths

- `docs/plans/control-contracts/2026-12-21-2400-1-wi13-domain-safety-capability-ownership-plan.md`
- `docs/architecture/security-design-requirements.md`
- `docs/logs/2026/12-21.md`
- `docs/roadmaps/control-contracts-roadmap.md`（仅 WI13 复选框 tick；由协调者在 closure audit 通过后写入，tick 不参与 payload digest）

## Draft Review Record

- dispatch review #review-ccwi13-20261221-1-13b3527a to wi13reviewer
- 2026-12-21：iteration 1，共识 accepted #review-ccwi13-20261221-1-13b3527a
  - 独立复审接受；执行时采纳 minor 引用精度：barcode permission-denied 引用 :120/:311-314；ai-voice-input 用完整 .md 路径；L7.4 引 `docs/backlog/missing-components-and-designer-roadmap.md:177`。

## Closure Findings

## Verification

- payload 7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f base=c18d3b6385cad779a3fea104c7e53886ebdbbb49 paths=["docs/architecture/security-design-requirements.md","docs/logs/2026/12-21.md","docs/plans/control-contracts/2026-12-21-2400-1-wi13-domain-safety-capability-ownership-plan.md","docs/roadmaps/control-contracts-roadmap.md"]
- pass anchors ccwi13-20261221-anchors exit=0 payload=7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f
- pass guide ccwi13-20261221-guide exit=0 payload=7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f
- pass docs ccwi13-20261221-docs exit=0 payload=7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f
- pass format ccwi13-20261221-format exit=0 payload=7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f

## Execution

- Executor: wi13executor

## Closure

- dispatch audit #audit-ccwi13-20261221-1-8f5ec9bc to wi13auditor
- accepted #audit-ccwi13-20261221-1-8f5ec9bc: independent closure audit accepted — docs-only adjudication material verified: all Phase/Exit boxes checked, four capabilities confirmed absent, unified R1/R3/host-enforcement/render-and-hide principles and per-capability ownership/reuse/forbidden/enforcement/approval gates present in the owner doc, cited adjacent primitives and L7.4 demand-gate verified against live files, anchors/guide/docs/scoped-prettier all exit 0, payload fixed point unchanged, roadmap left unticked by instruction payload=7d6b9b45aaf93eaee47ef80032c803ddb2a9cacb2a48c57a160b643f02f6355f ownership=whole-files

## Deferred But Adjudicated

### 四能力未来实现（DocumentViewer/MediaCapture/SensitiveValue/SecureInput 领域适配器或独立领域包）

- Classification: `out-of-scope improvement`（人工裁定 gate / Auth/security ask-first）
- Why Not Blocking Closure: WI13 交付物为归属裁定材料/owner 文档（docs-only），不写运行时权限/安全实现；任何未来实现须先人工批准归属与接口、另立 plan-first；本 WI 已写清 R1/R3/enforcement 边界与可复用原语，避免核心污染。
- Successor Required: `yes` — 若业务/安全 owner 批准实施，先完成人工裁定（host adapter contract 或独立包/仅文档化选择）再开独立实现 plan；本 WI 不预设实现。
