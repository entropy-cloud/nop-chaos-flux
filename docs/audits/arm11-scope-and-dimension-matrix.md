# arm11 审计范围与维度矩阵

> 最后更新：2026-12-10 · 配套路线图：`docs/backlog/audit-remediation-r11-roadmap.md`
> 本文件是 arm11 的诊断依据与范围事实源。所有计数/锚点为拟制时点快照（2026-12-10，WIP 工作树口径），执行 plan 拟制时须对 live 重新枚举。

## 一、增量信号诊断（为什么有 r11）

| 信号                                                    | 证据                                                                                                                                                                                                                                                                                                                  | 本轮对应工作项 |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| r10 收官提交含未审代码面                                | `9d087f987` 新增 `flux-core/src/capability-contract-drift.ts`（+70 行）、`flux-surface-renderers/src/surface-handle-capability-contracts.ts`、修改 `use-surface-renderer.ts`/`code-editor-renderer.tsx`/`render-host.tsx`/2 份 mock backend（mock-backend-repl-doc/mall）/3 份 page-schema/`sundial-replica.css` §15b | MA1.1          |
| arm10 R1–R4 修复未经独立复核                            | arm10-index R1–R4 行 done 于 2026-12-09，MV 复测通过但无 MA1.2 式修复批次复核；R1 另有 MV 残留 mall 单审定点修复                                                                                                                                                                                                      | MA1.2          |
| arm10 Deferred 区存在附配方/附裁决依据的 successor 候选 | P2-MA3.3-004（cal 全族 dark，配方完整）、P2-MA2.2-AR10-01（drawer 栈互破）、P3-MA1.2-003（门禁 regex 绕过）、P1-MA1.3-002（已由 R3 交付待销行）、MA1.1 区 10 条"留 WIP 承接"                                                                                                                                          | MA1.3          |
| 对抗镜头对象域存量未扫                                  | env host 面（fetcher/stream/openSocket/polling）资源生命周期从未做对抗审计（arm8 lifecycle 只扫 R1–R5 diff）；i18n 覆盖缺口与 owner doc 契约漂移从未做对抗取证                                                                                                                                                        | MA2.1/MA2.2    |
| 46 页 UI/UX 首查留下低置信区与 P2 项                    | arm10 MA3.1–MA3.6：P2×14/P3×39（MA3 节逐行可数快照口径，MR1.0 汇总时再对 live 对账）+ 若干 watch；首查镜头以 A–O 广度为主，O 维过程态/H 维弹层单页深度有限                                                                                                                                                            | MA3.1–MA3.3    |
| r10 后门禁基线可能移动                                  | `9d087f987`/`677ed3692` 合入 + 在飞 WIP（16 modified + 12 untracked）                                                                                                                                                                                                                                                 | MR0.1          |

## 二、深度审计维度 × 对象矩阵（MA1/MA2）

| 维度（deep-audit 编号 / 对抗镜头）  | 对象域                                                                                         | 工作项 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | ------ |
| 01/03 结构与 API 面                 | `9d087f987` 新文件与跨包接线                                                                   | MA1.1  |
| 06/19 异步与错误传播                | render-host ValidationError 护栏、mock 回写 then 链                                            | MA1.1  |
| 07/22 生命周期与接线                | surface handle contracts、capability-contract-drift 消费点                                     | MA1.1  |
| 09/10/23 渲染器契约/样式/测试有效性 | sundial-replica.css §15b、三份 page-schema、strict-compile 测试                                | MA1.1  |
| 21–23 修复复核                      | R1–R4 四份修复报告 + live code                                                                 | MA1.2  |
| 裁决                                | arm10-index Deferred successor 候选                                                            | MA1.3  |
| 资源泄漏侦探                        | RendererEnv host 面：fetcher/stream/openSocket/polling 的 abort/dispose/监听器/缓存失效        | MA2.1  |
| 弱网/离线用户                       | 网络退化路径：超时/失败态传播/重试风暴/离线恢复                                                | MA2.1  |
| i18n 本地化用户                     | 用户可见字符串硬编码缺口、`t()`×portal 时序残差（arm10 P3-MA2.2-AR10-03 同族新实例）、key 覆盖 | MA2.2  |
| 文档契约漂移审计员                  | `docs/architecture/` owner doc 声明 vs live code 签名/行为（arm10 未用镜头）                   | MA2.2  |

去重锚点（不再重报）：arm10 MA1.1 P2×3"诊断证据恒真/伪造"主题（WIP 同页面避让）、AR10-01（MA1.3 裁决后按裁决口径）、arm9 adversarial-input 的 strict 开关翻转面、arm8 pipeline 契约考古的 manifest→provider 面。

## 三、历轮对抗镜头登记（差异化依据）

| 轮次                   | 镜头                                     | 对象域                                           |
| ---------------------- | ---------------------------------------- | ------------------------------------------------ |
| arm7 infra-core        | 修复残差+隔离边界                        | gateway/daemon-client/debounce/action-pipeline   |
| arm7 security-smell    | 修复 diff 坏味                           | R1–R6 安全修复                                   |
| arm8 lifecycle         | 生命周期追踪者/异常路径/时序             | R1–R5 修复 diff                                  |
| arm8 pipeline          | 契约考古学家                             | manifest→provider→action-adapter                 |
| arm9 adversarial-input | 恶意输入者+契约考古                      | schema 不可信来源、strict 开关                   |
| arm9 a11y-ext          | 无障碍用户                               | tabIndex/onKeyDown 死代码                        |
| arm10 scale-failure    | 10x 运维者+异常路径侦探                  | 大数据量退化路径与失败态传播                     |
| arm10 combo-deadcode   | 组合爆炸+死代码清道夫                    | 特性互破面 + 无人消费代码面                      |
| **arm11 MA2.1**        | **资源泄漏侦探 + 弱网/离线用户**         | **env host 面资源生命周期 + 网络退化**（未扫过） |
| **arm11 MA2.2**        | **i18n 本地化用户 + 文档契约漂移审计员** | **用户可见字符串 + owner doc vs live**（未扫过） |

## 四、MA3 UI/UX 二轮深走查页面选择规则

选择规则（执行 plan 拟制时对 arm10 MA3.1–MA3.6 六份报告 live 重新枚举）：

1. arm10 46 页首查（MA3.1–MA3.6 六份报告）中命中 **≥1 项 P2** 的页（无条件入选，含真机复评其 P2 项）；
2. 含**弹层 + 拖拽/批量操作**两类高交互面中至少一类、且首查报告有 watch 或 P3 交互项的页（按域限量补足）；
3. 域内同根因页可合并引用既有行（如 5 页 4px 横溢共享根因 P2-MA3.1-002）。

预估 16–20 页，分 3 批：

| 批次  | 域                    | 预估页（快照，执行时重新枚举）                                                                              |
| ----- | --------------------- | ----------------------------------------------------------------------------------------------------------- |
| MA3.1 | CRUD/主子表/表格交互  | advanced-query、master-detail、inline-edit-table、tree-crud、dynamic-tabs、business-document 等             |
| MA3.2 | 表单流/日历/sundial   | form-wizard、complex-form、dashboard、sundial-todo-dialog、cal-confirm/cal-success（P2-MA3.3-004 复评口）等 |
| MA3.3 | 流程/仓储/商城/IoT/AI | doc-hitl-inbox、mall-distribution、mall-sku-picker、iot-telemetry-device、ai-ticket-console 等              |

深镜头：O 维交互过程态全项（V1–V7 读数模板）、H 维弹层全项、B5 双主题平价、窄视口 800×900 复检、arm10 P2 项真机复评升降级。desktop 1280×800；四强制协议全适用。

## 五、验证基线区（M0 实测，拟制时点）

| 命令             | 结果（2026-12-10 快照）                                            |
| ---------------- | ------------------------------------------------------------------ |
| `pnpm typecheck` | 见 `docs/audits/arm11-index.md` §基线区（M0 执行时回填真实退出码） |
| `pnpm build`     | 同上                                                               |
| `pnpm lint`      | 同上                                                               |
| `pnpm test`      | 同上                                                               |

WIP 口径注记：工作树含在飞 dialog-edit-locality WIP（16 modified + 12 untracked；untracked 计数不含 arm11 三件套自身）；基线实测按"含 WIP 工作树"口径记录，非在飞红另行归因。
