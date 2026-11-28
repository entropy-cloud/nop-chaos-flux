# 内核 cid ≠ DOM data-cid 属性：`ft.expect.cid` 字符串必须走 testid→kernel element face（数值 data-cid 实测 kernel-not-attached）

## Problem Context

E5 T4 Phase 2 批量语义改写（plan `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md`，Wave 8–13，2026-11-27/28）把 `tests/e2e/flux/*.flux-spec.ts` 的到达/可见门从 `ft.getByTestId(...).toBeVisible()` 改写为内核语义面 `ft.expect.cid('<id>').visible()` 重试。改写时自然假设：DOM 探针看到的 `data-cid` 属性值（如 `"1"`、`"6"`）就是内核 cid，直接 `ft.expect.cid('1')` 即可。

## Initial Judgment

"live 探针已钉定元素自身 `data-cid=1` 非空（selfCid 非空即可转的 Wave 8 规则），把探针读到的属性值塞进 `ft.expect.cid(...)` 就是语义化改写。"

## Why It Looked Plausible

- 探针证据链完整：`document.querySelector('[data-testid=X]').getAttribute('data-cid')` 实测非空，元素确实是 flux 节点；
- driver `expect.ts` 源码面 `resolveBySelector` 确实先查 `[data-cid="id"]` 再查 `[data-testid="id"]`，看起来两条路等价；
- WI2 pilot（boolean-control-value-contract）用 `ft.expect.cid(...)` 语义面全绿，没有暴露数值/字符串分支差异。

## Why It Was Wrong

- **运行时实测恰红**：`ft.expect.cid('1').visible()` 抛 `kernel-not-attached: cannot resolve cid "1"`（landing-bisheng-replica 单飞，Wave 10）。根因在 `packages/flux-test-driver/src/expect.ts` 的解析分派：
  - `typeof id === 'number'` → 走 `api.inspectByCid(id)`（内核注册表查键）；
  - 字符串且**纯数字**（`/^\d+$/`，`:315`）→ **同样走 `inspectByCid(Number(id))`**；
  - 非数字字符串 → DOM `querySelector('[data-cid]/[data-testid]')` + `api.inspectByElement(element)`（内核元素面）。
- DOM `data-cid` 属性值是渲染 enrich 的序号，**不是 `inspectByCid` 注册表的键**——数值路径查表失败即抛 kernel-not-attached；而 testid 字符串走 `inspectByElement`，内核从 live 元素反查，必然命中（元素就是探针钉定的那个）。
- Wave 8 既有改写全部用 testid 字符串（`'demo-pagination'` 等），所以从未踩中；第一个用数值属性的改写（landing-bisheng `data-cid=1`）才暴露。

## Decisive Evidence

- 恰红记录：`pnpm test:flux -- --spec tests/e2e/flux/landing-bisheng-replica.flux-spec.ts` → `semantic visible gate failed for 1: kernel-not-attached: cannot resolve cid "1"`（Wave 10，2026-11-28）；
- 修一版（只改 `expect.cid('1')` 调用点、helper 入参仍传 `'1'`）仍红——因为 `waitSemanticallyVisible(ft, '1', …)` 的实参才是值源，证明错在值语义而非单点调用；
- 改为 `waitSemanticallyVisible(ft, 'bisheng-build-page', …)` 后单飞绿 3.3s；同批 iot-geofence（`'6'`→`'iot-geofence-videowall-root'`，绿 10.4s）、itam（`'7'`→`'itam-depreciation-dashboard-root'`，绿 13.3s）同修同绿；
- 工艺勘误已入 plan Wave 10 注记与 `docs/logs/2026/11-28.md`："cid 字符串走 testid→kernel element face，数值 data-cid 属性不是 kernel cid"。

## Correct Decision Rule

**`ft.expect.cid(<id>)` 一律传 data-testid 字符串**（内核经 `inspectByElement` 反查），不要传 DOM 探针读到的 `data-cid` 数值——后者既不是 `inspectByCid` 的键，纯数字字符串还会被 `/^\d+$/` 分派强制送进查表路径。改写前探针只需回答"元素自身是否为 flux 节点（selfCid 非空）"，不需要把属性值带进断言。

## Preventive Checklist

- 语义改写新模板一律以 testid 为 cid 实参；code review / closure audit 遇 `expect.cid('<纯数字>')` 直接打回；
- 若未来确需数值 cid 路径（如无 testid 的纯内核节点），先在 driver 单测钉定 `inspectByCid` 键语义再使用，并以负断言锁定"数值 data-cid 属性值 ≠ kernel cid"；
- WI4 前端 GatewayClient 接入消费 cid 面时同规则适用。

## Related

- `docs/plans/2026-11-26-e5-t4-semantic-zero-plan.md` Wave 8/10 注记（gate-vs-handle 二分规则 + 本条工艺勘误）；
- `docs/logs/2026/11-28.md` Wave 10/11 节；
- lesson 02（单测绿但真浏览器坏的同族：证据面与运行时语义错位）。
