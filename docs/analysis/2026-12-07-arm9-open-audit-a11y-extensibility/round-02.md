# arm9 MA2.2 开放式对抗审查 — Round 02（未来破坏者视角：下一合理需求迫使的 hack）

> 执行：2026-12-07 · 视角：未来破坏者（下一个合理需求到来时哪里会迫使写 hack / abstract 泄漏 / 硬编码假设 / 扩展点缺失）。
> 去重：round-01 四条不再重复。arm8 MA2.2 F-01（协议双声明漂移）已裁为 P1——本轮 R2-1/R2-2 是该"声明↔消费面漂移"模式在**渲染器 prop/能力链**上的新实例面，非重开。

---

## R2-1（P2）：`showMask` 是 schema→renderer→组件全链路接通的死属性——声明、传递、然后被静默丢弃

- **在哪里**：`packages/flux-renderers-form-advanced/src/picker-dropdown.tsx:20`（`showMask?: boolean` 声明）→ `picker-renderer.tsx:92`（schema 类型声明）→ `picker-renderer.tsx:673`（`showMask={popupConfig.showMask}` 传递）；PickerDropdown 函数体（60-123 行）三个分支（drawer/popover/dialog）均**从未读取**该属性。
- **是什么**：schema 作者写 `showMask: false`，属性经过编译、props 解析、组件传递三层，最终在渲染层无声消失——dialog 永远有遮罩，popover 从来没有。没有任何告警、校验或文档标注"未实现"。这是契约诚实性（contract-honesty）缺口：声明面承诺了一个它不兑现的旋钮。
- **为什么值得关心**：它与 arm8 F-01（record.resume schema 已入但 codec 拒收）同属"声明↔消费漂移"家族，但位置更隐蔽：F-01 在运行时抛错（能被发现），本例静默吞掉（永不能被发现，只能靠用户报"为什么 mask 关不掉"）。arm8 R1 为协议面补了 drift-gate conformance 测试；渲染器 prop→组件链没有任何等价机制（无"props 接口成员必须被读取"的静态门禁，`pnpm check` 家族也不覆盖）。下一个类似需求（例如给 picker 加 `placement` 微调、`maskClosable`）会照同样路径再接一根死线。机制缺口：可在 `check:*` 家族加一条轻量静态规则——renderer 组件 props 接口的成员在其实现文件内必须出现至少一次读取（setter/透传除外需显式豁免）。
- **信心**：确定（直接读码可验：三个分支无 `showMask` 引用）。

## R2-2（P2）：ComponentHandle `methods: [...]` 能力数组硬编码于 5+ 处——arm9 预登记 P1-MA9.2-001 的同族实例面比已登记的一个文件宽得多

- **在哪里**：`packages/flux-renderers-basic/src/use-surface-renderer.ts:482`（`['open','close','toggle']`）、`flux-renderers-form-advanced/src/picker-renderer.tsx:485`（`['open','clear']`）、`flux-renderers-form/src/renderers/cron-editor-renderer.tsx:115`（`['clear','reset','focus']`）、`flux-renderers-scheduling/src/barcode-input/barcode-input.tsx:234`（6 方法）等；加上 arm9 预登记的 `flux-renderers-ai` ai-chat capability 漂移（P1-MA9.2-001）。
- **是什么**：`useSurfaceComponentHandle` / ComponentHandle 的能力清单以字符串数组形式散落在每个 renderer 内部，与 schema 契约面、TS 消费面三方平行维护。arm8 R1 已为此模式付过一次修复成本（协议面 methods/map/types/codec 四点同步 + drift-gate 测试），arm9 又预登记了 ai-chat 的能力漂移——说明这不是孤例而是**结构性模式**，而 arm8 的 drift-gate 只覆盖了 record 协议，未覆盖 renderer ComponentHandle 面。
- **为什么值得关心**：未来破坏者视角下，每个"给 X renderer 增加 handle 方法"的合理需求都要改 N 处且无门禁拦漂移——ai-chat 已经实际漂移（预登记 P1），surface/picker/cron/barcode 是尚未漂移的同族待爆面。修复方向明确：drift-gate 思路平移（从 `useSurfaceComponentHandle` 调用点静态提取 methods 清单，与 schema/handle 类型对账），一次机制投入收全族。
- **信心**：确定（调用点 grep 可验；与 P1-MA9.2-001 的同族关系为模式判断）。

## R2-3（P3）：PickerDropdown 的 6×3 surface 矩阵存在静默降级区——`surfaceSize` 对 drawer/popover 无效，`full` 靠内联 100vw hack

- **在哪里**：`packages/flux-renderers-form-advanced/src/picker-dropdown.tsx:32-39, 86-103, 105-122`。
- **是什么**：`PickerPopupSize` 声明 6 档、`PickerSurfaceType` 声明 3 面，隐含 18 种组合；实际 `surfaceSize` 只在 dialog 分支消费（经 `SIZE_TO_DIALOG_SIZE` 映射，其中 `full→xl` 再叠加 `style={{width:'100vw', maxWidth:'100vw', height:'100vh'}}` 内联覆盖），drawer 分支只认 `width` 覆盖，popover 分支连高度都不接。`'full'` 的实现不是一个尺寸档而是一个样式 hack（靠内联 style 压过组件 size 体系）。drawer 全屏需求到来时没有可复用路径——只能再写一份 100vw/100vh 内联。
- **为什么值得关心**：abstract 泄漏：schema 面呈现的是正交维度（面型 × 尺寸），实现面是"仅 dialog 支持尺寸 + full 是特例"。下一个合理需求（"全屏抽屉表单"，移动端 picker 的常见形态）会迫使在 drawer 分支复制 hack，且第 4 个 surface type（如 sheet）加入时矩阵的静默降级区继续扩大。低成本改法：surfaceSize 在非 dialog 分支显式 `console.warn` 或 contract test 枚举 18 组合断言行为。
- **信心**：确定（读码可验）；定级 P3（功能可用，只是矩阵语义不诚实）。

## R2-4（P3）：swipe-cell 交互元素白名单选择器同文件重复两份，扩展需双点同步

- **在哪里**：`packages/flux-renderers-mobile/src/swipe-cell.tsx:21` 与 `:288`（同字符串 `'button, a, [role="button"], input, select, textarea'`）。
- **是什么**：判定"子元素是交互元素、手势要为它让路"的 CSS 选择器白名单在文件内复制了两处（一处模块级常量、一处内联），无单一事实源。下次有人需要让 `[role="switch"]` 或 `[contenteditable]` 获得手势豁免，改一处漏一处的概率是默认结局；且白名单本身是硬编码假设——ui 包新增组件（如 Switch 内部渲染 `<button role="switch">` 尚可命中，但任何非标准 role 的复合控件将静默失去点击能力，被滑动手势吞掉 tap）。
- **为什么值得关心**：这是"组合爆炸测试者"式的边界：swipe-cell（手势容器）× 任意新 widget（交互子元素）的组合，正确性取决于一份既不导出、也无测试锚定失败模式的选择器字符串。至少应提为单一导出常量 + 一条"新 ui 组件 role 需登记"的约定注记。
- **信心**：确定（读码可验）；定级 P3。
