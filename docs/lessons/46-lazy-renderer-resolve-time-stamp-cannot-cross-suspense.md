# 46 懒渲染边界的 resolve-time clone-stamp 无法穿越 Suspense——registry 路径 DOM 契约测试必须 waitFor 懒边界

- Date: 2026-12-28
- Source: FW-4（plan docs/plans/2026-12-28-fw4-bundle-main-entry-lazy-plan.md）mobile/scheduling 懒化实测：bindComponent 的 binding 层 resolve-time `data-renderer` clone-stamp 落在 Suspense fallback 边界上，永远到不了懒实现组件的真实根——该缺口对包括 3D 在内的所有懒 renderer 普遍存在，此前无任何测试覆盖（lazy 路径的 DOM 根锚契约静默失效）

## Rule

`createLazyRendererComponent`（React.lazy + Suspense）把组件解析推迟到首渲染之后，而 binding 层的 clone-stamp 发生在 resolve 时刻——**resolve 时刻看到的根不是最终渲染的根**。因此：

1. 任何「同步 bind 组件 → 懒边界组件」的改造，必须同步给 lazy 机制传入 renderer 身份（`rendererType` 选项，解析后对实现输出根补 stamp），否则 registry 路径的 DOM 根锚契约（`data-renderer` 标记）对所有懒 renderer 失效——且不会红：既有测试从不经 registry 路径渲染懒组件。FW-4 已修机制并让全部 20 个新 lazy 调用点传 `rendererType`；**后续新增懒 renderer（含 3D 回填）一律带 `rendererType`，不带即回归**。
2. registry 路径渲染懒 renderer 的测试必须 `waitFor` 懒边界（同步 DOM 断言只会看到 Spinner fallback）——写这类测试时把 waitFor 视为契约的一部分，不是可选等待。
3. 普适化：**resolve-time 副作用无法绑定 lazy 解析后的产物**——凡「在解析点做标记/注入，标记目标在解析后才物化」的机制，都要把副作用的落点推迟到物化之后（或在懒机制内显式补做），并让守卫测试覆盖 registry 路径。新增懒加载机制时先问：resolve 时打的标，落在最终树上的哪里？
