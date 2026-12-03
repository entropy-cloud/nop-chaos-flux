# 2026-12-01 Debugger 恢复日志

### 2026-12-01 保留浏览器启动失败的真实原因

- 隔离静态页面的 CDP 探针通过。MES 浏览器预检则暴露 Windows 的临时 profile 清理覆盖超时异常；修复只保留原始启动错误，不放宽超时或业务验收条件。见 [故障记录](../../bugs/2026-12-01-flux-chrome-launch-timeout-profile-cleanup.md)。

### 2026-12-01 恢复漏交付的两个 debugger 源文件

- 用户授权直接恢复，不等待原工作流。快照沿用历史 inline 实现，静态依赖按已记录契约在首次查询接入现有有界图；不改图算法、外发策略或编译端投影。
- Windows 复验时测试扫描器把自身算作 AI 依赖；原定的两个自排除项改由平台路径 API 构建，不扩大排除集合，不改变扫描规则。
- 验证和边界记录见 [Flux 交付加固总计划](../../plans/flux-delivery-hardening/2026-12-01-flux-delivery-hardening-plan.md)；[Debugger runtime](../../architecture/debugger-runtime.md) 说明恢复的本地观测语义。
