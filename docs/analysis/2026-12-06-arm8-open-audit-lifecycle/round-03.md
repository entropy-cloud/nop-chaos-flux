# arm8 MA2.2 开放式对抗审计 — Round 03

- **日期**: 2026-12-06 · 收敛前最后一轮定向取证：守卫可观测性（W4）、新增量 catch 面扫查。
- 前两轮 11 项不再重报。

## 发现清单（本轮 1 项：P3×1）

### F-12 [P3] org-data-protocol 危险键守卫触发完全不可观测（W4）

- **位置**: `packages/flux-renderers-form/src/renderers/org/org-data-protocol.ts:60-73`（`1cbc8e1e9` R2 新增）
- **是什么**: 修复在 `extra` 两条拷贝路径上静默跳过 `DANGEROUS_PATH_SEGMENTS` 命中键，无任何日志/断言/上报。仓库口径（workaround-audit §2 B 类误报排除）允许"跨信任边界的显式校验与降级"，但要求"降级路径有观测"；本守卫被触发即证明上游数据源含敌意/异常键，现状是没人能知道守卫曾经生效，也无法统计命中频率来评估真实威胁。
- **为什么值得关心**: 该守卫是安全修复，其有效性永远无法从运行时验证（只能靠单测造数据）。同类守卫在 flux-core `json-merge/merge-json.ts` 同样静默——若要建立"守卫命中"的观测约定，这是一对同族站点，宜一并定约定（如 dev 模式 `console.warn` 一次或计数进诊断快照）。
- **信心**: 确定（代码直证）；风险等级低（缺的是观测不是防护）。
- **发现来源视角**: 异常路径侦探 + workaround-audit W4 取证协议。

## 未报候选（主动排除）

- `gateway-controller.ts:303` catch：有结构化状态路由（`diagUpload.status='failed-local'` + publish），符合仓库防御口径。
- `gateway-failure-attribution.tsx / gateway-lanes.tsx` catch→setResult(null)：静默降级本身已被 round-01 F-05 以"单发快照 + 不再重试"的合并效应立案，catch 面本身不重复立案。
- protocol codec / conformance 测试面：F-01 已覆盖，无新增。

## 收敛声明

本轮仅 1 项 P3（观测性建议，非缺陷）。三轮累计：P1×2、P2×4（F-03/F-04/F-05/F-08）、P3×5。高价值矿脉（协议双声明、gateway 凭据路径、发布粒度不变量）已挖透，兄弟追踪闭环，**round-04 预期为零发现收敛轮**。
