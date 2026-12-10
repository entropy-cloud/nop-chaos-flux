# ARM7 MA2.1 — Round 02：console Origin posture 绕过 / spec-window 帧框架化残差

- **Date**: 2026-12-05
- **Method**: 信号驱动。本轮信号：round-01 的 01/05 同根追问"Origin==Host 校验是否等价于 loopback 白名单"；测试结果窗口对异常帧序的容忍度。
- **Dedup**: 对照 arm6 MA2.1 全部 16 项与 round-01 六项；无重复。
- **Read-only**；本轮无探针。

### [MA2.1R2-07] `attachToServer`（console 路径）Origin 校验是 host 相等而非 loopback 白名单：DNS rebinding 完全绕过

- **文件**: `packages/flux-test-server/src/gateway.ts:89-105`
- **证据片段**:
  ```ts
  // P1-MA1.5-003: browser-initiated upgrades carry an Origin header; a
  // malicious web page's origin will not match the server's own host.
  // Non-browser clients (CLI, tests) send no Origin and are allowed.
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers.host ?? '127.0.0.1';
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = '\u0000-invalid';
    }
    if (originHost !== host) {
      (socket as { destroy?: () => void }).destroy?.();
      return;
    }
  }
  ```
- **严重程度**: P2
- **现状**: 同一个类里两条入口的安全姿态不一致：`listen()`（daemon 主路径，R1 修复）用 `isLoopbackOrigin` 白名单；`attachToServer`（console 路径，P1-MA1.5-003 修复）只比较 `Origin` 与 `Host` 头相等。而 DNS rebinding 攻击恰恰让这两者相等：攻击者域名 `evil.com` 解析到 `127.0.0.1`，受害浏览器访问 `http://evil.com:<consolePort>` 时，页面发起的 WS 握手 Origin=`http://evil.com:<port>`、Host=`evil.com:<port>`，两者相等 → 校验通过。
- **风险**: 绕过后攻击页面可 (a) 以 `targetId=__console__` 注册顶替真 console peer（round-01 05 的保留名缺口在此路径同样成立，且 Origin 校验不再拦截）；(b) 经 `console.command.*`（console-server.ts:427-428，仅校验 `targetId === CONSOLE_PEER_ID`）驱动被测浏览器执行 trusted OS 级输入（`input.click`/`input.key`），与 arm6 P1-MA2.1-001 描述的威胁同模型。前提是用户在跑 console 时浏览了攻击者页面且 rebinding 生效——本地开发工具的典型暴露窗口。
- **建议**: `attachToServer` 的 Origin 分支改为与 `listen()` 一致的 `isLoopbackOrigin` 判定（Origin host 必须是 loopback，且与 Host 头 host 部分一致），或两条路径统一抽成一个 `verifyGatewayUpgrade(origin, host)`。
- **误报排除**: 与 arm6 P1-MA1.5-003 同一修复位但为**修复姿态不完整**的新残差（host 相等 ≠ 防 rebinding）；与 round-01 01 不同路径（console vs daemon）、不同根因（host 相等策略 vs loopback 白名单含攻击者）。
- **Confidence**: 确定（校验逻辑直证；rebinding 为公知浏览器行为，Chrome 的 private network access 提示不覆盖 WS 到 loopback 的 rebinding 场景的全部版本）。

### [MA2.1R2-08] spec-window 测试帧框架化不校验标题相关性：重复 `start` 静默丢弃在飞窗口、`end` 可错误归属到未配对的 start

- **文件**: `packages/flux-test-server/src/spec-context.ts:144-190`（routeGatewayEvent）
- **证据片段**:
  ```ts
  if (frame?.phase === 'start' && typeof frame.title === 'string') {
    window.usedFtTest = true;
    window.open = {            // 旧 window.open（含已收 assertions）被直接覆盖丢弃
      title: frame.title,
      startedAt: Date.now(),
      seqStart: window.maxSeq,
      assertions: [],
    };
    return;
  }
  if (frame?.phase === 'end' && window.open && typeof frame.title === 'string') {
    const open = window.open;
    window.tests.push(withCommandStatuses({
      title: open.title,       // ← 记录用 open.title，与 frame.title 无相关性校验
      status: frame.status === 'failed' ? 'failed' : 'passed',
      ...
  ```
- **严重程度**: P3
- **现状**: `start`/`end` 帧之间没有任何配对机制：`start` 在已有 `window.open` 时无条件覆盖（上一个 in-flight test 的 assertions 与命令归属整体蒸发，且不计入 `dropped`）；`end` 只要求 `window.open` 非空，不比较 `frame.title` 与 `open.title`。
- **风险**: 三个触发面：(a) kernel 重连重放 attach/start（`connectGateway` 的 open handler 每次连接都重发 `test.result phase:'attach'`，retry 场景 start 重放同理）；(b) 页内代码伪造/注入帧（round-01 01 的劫持原语在此处兑现为"把失败测试记成 passed"不需要等到 end——直接覆盖 open 后再 end 即可）；(c) kernel 端并发双测试。结果是报告里的 tests[] 与真实执行不一致且无任何 dropped 标记，审计证据链断裂。
- **建议**: `start` 时若 `window.open` 非空，将旧窗口以 `status:'failed', error:'unpaired start'` 落入 `window.tests` 并计 dropped；`end` 校验 `frame.title === open.title`，不匹配时按孤儿 end 丢弃并计数。
- **误报排除**: WT1 的 `kernelAttach` 只记录 attach 布尔，不含 start/end 配对；arm6 未触及本文件此函数。
- **Confidence**: 确定（逻辑直证）；实际触发概率中低，故 P3。

## 本轮未报（已核查排除/自我否定）

- **runner 非复用路径 + `overrides.gateway` 双重 wireGatewayContexts**（runner.ts:248-271 vs gateway.ts:202-204 单槽 fallback）：代码层缺陷存在，但 live 路径穷举后无可达组合——daemon 强制 `reuseBrowser:true`（daemon-server.ts:177）、console 默认 true、`--no-reuse-browser` 仅直跑 CLI（不传 overrides.gateway）。按"低价值凑数禁止"口径不报，留作公开契约陷阱注记：`wireGatewayContexts` 的文档应注明"同一 gateway 只能 wire 一次"。
- `parsePath` 共享缓存数组的 mutation 面：全仓 19 个消费点逐一核查，无 mutator，plan 2026-09-28-6 的不变量仍成立。
- `withRetry`/`withTimeout` 的 abort 交错：`waitWithAbort`/`throwIfAborted`/parent-abort 三条路径完整，late-result 有 settled 标记 + provenance 对冲，无新洞。
- flux-formula compile cache（epoch/symbolTable/reporter 键成员）：键语义自洽；`reportDiagnostic` 按身份参与键是 replay 语义的必要设计，非缺陷。
- daemon state 文件原子性：tmp+rename + 0o600/0o700，无 torn read 面（arm6 013 的目录权限部分已随此修复）。
- `getBindingValue` 嵌套段经 `getIn` 可读继承属性（如 `a.toString`）：与已 deferred 的 P2-MA2.1-011（`in` 判存）同族同文件，按"不重报已登记问题"不报。

## 下一轮切入

CDP 隔离面还剩 download-router / bridges（upload/download 临时目录与 target 生命周期）、flake-stats/run-history 持久化并发写（arm6 盲区自评点名）；以及 flux-react 侧 dispatcher dispose 与节点级 abort 的交错。若均无新高价值发现则收敛。
