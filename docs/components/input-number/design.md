# Input Number 组件设计

## 1. 组件定位

- `input-number` 是标准数字字段 renderer。
- 它承接数值输入、步进、范围约束与精度控制，不把货币、百分比、滑块等专门语义混进一个通用字段。

## 2. Flux 决策表（X5 扩展，E3）

- 对应 AMIS `input-number`，并吸收 `native-number` 这类宿主原生变体为同一 canonical family。
- Flux 正式契约优先对齐当前 field 体系与 UI primitive 命名，不保留历史 `readOnlyMode` 一类兼容噪音作为首版主轴。
- 列主语为 Flux 自身能力（不以 AMIS 为标尺），裁决记入下表。

| 能力                                                     | 首版决定        | 理由                                                                                                                                                  |
| -------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `min` / `max`                                            | **实现**        | 数字字段标配范围约束。                                                                                                                                |
| `step`                                                   | **实现**        | 步进器标配。                                                                                                                                          |
| `precision`                                              | **实现**        | 控制小数精度，数值字段必备。                                                                                                                          |
| `precisionMode: round\|truncate\|ceil\|floor`            | **实现**（I10） | 控制精度舍入模式：`round`（默认，四舍五入）、`truncate`（向零截断）、`ceil`（向上取整）、`floor`（向下取整）。默认 `round` 向后兼容。                 |
| `showStepper`（AMIS `showSteps`）                        | **实现**        | 步进按钮开关；命名对齐 shadcn/ui 风格（`showStepper` 而非 `showSteps`）。                                                                             |
| `prefix` / `suffix`                                      | **实现**        | 单位展示（如 "¥"、"$"、"%"、"px"）。                                                                                                                  |
| `keyboard`                                               | **实现**        | 键盘上下键单步，交互标配。                                                                                                                            |
| `placeholder`                                            | **实现**        | 继承自通用字段行为。                                                                                                                                  |
| `readOnly`                                               | **实现**        | 继承自 `BoundFieldSchemaBase`。                                                                                                                       |
| **长按连续步进**（stepper 按钮按住不放 → 连续递增/递减） | **实现**（E3）  | 数字输入刚需；amis `rc-input-number` 内建能力。复用 `handleStep` 的 clamp+precision，不绕过 min/max。时序见下方 Decision。                            |
| `borderMode`                                             | 不采纳          | AMIS 皮肤变体，与 shadcn/ui 风格不匹配。                                                                                                              |
| `unitOptions`                                            | 不采纳          | 单位选择复杂，与 select 组件重叠，可用 `suffix` + `select` 组合替代。                                                                                 |
| `big`                                                    | 不采纳          | JS BigInt 场景窄；Flux 数值字段以 `number` 为契约，需 BigInt 时另立 `input-big` renderer，不在本字段透传。后续按需加。                                |
| `kilobitSeparator`                                       | 不采纳          | 千分位格式化属于 formatter 层，可由表达式或后处理完成；混入会破坏 `number` 值契约。                                                                   |
| `displayMode`（AMIS `'enhance'` 增强视觉）               | 不采纳          | AMIS 特有增强视觉风格，与 shadcn/ui 美学冲突。                                                                                                        |
| `showAsPercent`                                          | 不采纳          | 百分比是 `suffix` 的特化形式，用 `suffix: "%"` 替代；不引入平行字段以避免双真值源。                                                                   |
| `clearValueOnEmpty`                                      | 不采纳          | 通用字段行为，由 form 层统一处理（空输入统一归一为 `undefined`）。                                                                                    |
| `formatter` / `parser`                                   | 不采纳（后续）  | 自定义格式化/解析会引入 display value 与 form value 双轨，需独立 adapter 协议；当前 `number` + `precision` 已覆盖数值字段核心，formatter 归后续评估。 |

**Decision（长按连续步进时序，E3）**：stepper 按钮 `onPointerDown` → 启动**初始延迟 `400ms`** timer → 延迟到达后切换为**重复间隔 `80ms`** 的间隔 timer，每次复用 `handleStep(direction)`（含 clamp+precision，不绕过 min/max）；越界（clamp 到 min/max）后**立即停止连续步进**（不溢出，Failure Path `longpress-clamp`）。取消路径：`onPointerUp` / `onPointerLeave` / `onBlur` / `ESC` 清理 timer（Failure Path `longpress-cancel`）。短按（pointer-up 在初始延迟内）保持 `onClick` 单步兼容；若 pointer-up 发生在连续步进已启动之后，用 `steppedViaLongPressRef` 守卫抑制后续 `onClick` 的多余单步。`onPointerDown` 调 `event.preventDefault()` 避免 text selection。时序常数（400ms/80ms）参考业界 input-number 控件默认值（amis/antd 一致区间），可在不破坏契约前提下调整。

## 2.1 money format 显示协议（DESIGN-ACK-NOT-IMPL——协议已裁决，实现待 host demand；missing-components L2.5）

**schema 字段（命名经 naming pass，沿用 AMIS 源 `format: 'currency'`）**——注意这是**已裁决未实现**的目标协议（DESIGN-ACK-NOT-IMPL），非当前可运行 schema：当前 `input-number.format` 仅接受 `'email' | 'url' | 'integer'`：

```text
{
  "type": "input-number",
  "name": "amount",
  "label": "金额",
  "format": "currency"
}
```

- **currency 显示三要素**：货币符号（如 ¥/$）、千分位分隔、精度展示——均为**显示层**渲染。
- **值契约不变**：form value 恒为 `number`（`format` 只影响显示与输入呈现，不进入提交值）——与 §2 `kilobitSeparator`「不破坏 `number` 值契约」的关注点一致：千分位纳入显示层不是对该裁决的推翻，而是把显示职责收敛进协议化的单一 prop（`format`），替代散落的 display 字段。
- **与 §2 既有裁决的和解**：
  - `formatter`/`parser`「不采纳（后续）」所预告的「独立 adapter 协议」即本协议——money format 是该后续 adapter 的第一个具体实例（单格式内建，不开放任意 formatter 表达式）；通用 formatter/parser 是否开放维持不采纳，另行评估。
  - `prefix`/`suffix`（已实现，覆盖 ¥/$ 等单位展示）与 `format: 'currency'` **共存不取代**：currency 符号由 `format` 协议内建（含本地化），`prefix`/`suffix` 继续承载非货币前/后缀；host 若同时设置货币符号与 prefix，显示层以 `format` 优先（避免双真值源）。
- **与既有 `precision` 的关系**：`precision` 管束 form 值的数值精度（提交前的数值舍入），money 显示精度管束展示层小数位；两者**独立共存**——display 层小数位以 `format` 协议为准，提交值仍经 `precision` 归一；若 host 要求「显示精度 = 提交精度」，在实现 plan 中裁决显式联动，协议不预设。
- **实现前置条件**：display value 与 form value 双轨需要 display↔number 双向 adapter（输入含千分位/符号的文本 → 解析回 number；焦点/失焦切换编辑态与展示态）——即 §2 预告的 adapter 协议本体。
- **实现触发条件**：host 出现真实货币输入 demand 且裁决「校验器读 number」的显示/校验分歧后，立实现小 plan 消费本节（missing-components L2.5 Deferred 登记）。

## 2.2 数值精度契约与已知限制

### 值契约（binary64，不引入 Decimal）

- `input-number` 的 form value 契约恒为 JavaScript `number`（IEEE-754 binary64）。`numberAdapter`（`packages/flux-core/src/value-adapter.ts:235-250`）只做归属与 `Number(...)` 解析：`in` 把 `null`/`undefined`/`''`、NaN number 与 NaN 字符串归一为 `undefined`；`out` 把 `null`/`undefined`/`''` 归一为 `undefined`，`number` 原样透传，其余值按 `Number(...)` 解析、NaN 时返回 `undefined`。控件不产生 Decimal/BigInt 或字符串数值。
- 本 WI 裁定**不引入 Decimal/BigInt 值类型**：依据 §2 `big` 不采纳（需 BigInt 时另立 `input-big` renderer）与 plan 509 的 `format: 'currency'` 值契约（form value 恒为 `number`）。若未来引入 Decimal 值类型，会改变 plan 509 与本节的值契约，必须先记录为对 plan 509 的 **supersede** 并走**人工裁定**，不能作为普通实现改动；本 WI 不提出该 supersede。
- 需要精确十进制/大金额账务的宿主必须使用整数最小单位（分）或在服务端/领域 adapter 计算，不得依赖本控件保证十进制算术精确。
- §2.1 的 `format: 'currency'` 仍是**已裁决未实现**（DESIGN-ACK-NOT-IMPL）的目标协议；`format` 只影响显示与输入呈现，form value 恒为 `number`。`precision` 管束 form 值数值精度，money 显示精度管束展示层小数位，两者**独立共存**，不因本节改变。

### `precision` / `precisionMode` 的实际实现

- 实现在 `packages/flux-renderers-form/src/renderers/input-number-renderer.tsx:25-46` 的 `applyPrecision`：`precision === undefined || precision < 0` 时原样返回；否则 `factor = Math.pow(10, precision)`、`scaled = value * factor`，按 `precisionMode` 取整后再 `rounded / factor`。
- `precisionMode` 取值：`round`（默认，`Math.round`）、`truncate`（向零：负数 `Math.ceil`、非负数 `Math.floor`）、`ceil`（`Math.ceil`）、`floor`（`Math.floor`）。
- 调用点只有 blur 与步进写回：blur（`:125-136`）先 `clamp(numericValue, min, max)` 再 `applyPrecision`，值变化时 `handlers.onChange`；步进（`:138-156`）按当前值加/减 `step`、clamp、再 `applyPrecision`。**不是每次按键都舍入**。
- 输入中（draft）：保留用户原始文本；`raw === ''` 且非 `badInput` 提交 `undefined` 清空；否则 `Number(raw)` 非 NaN 即立即写回 form value（`:271-290`），blur 时再 clamp + precision。`badInput` 中间态（如 `12e`、单独的 `-`）不抹存储值（见 V12b 行为契约补记）。

### 已知限制

- IEEE-754 binary64 表示误差：`0.1 + 0.2 !== 0.3`；值在进入 `precision` 处理前就可能带表示误差，缩放 `value * factor` 与除法 `rounded / factor` 也可能引入额外误差（如 `1.005` 类十进制小数在缩放后出现非预期舍入）。
- 超过 `Number.MAX_SAFE_INTEGER`（2^53 − 1）的整数无法精确表示；超大数值或过大的 `precision` 还可能导致 `Math.pow(10, precision)` 溢出为 `Infinity`，进而得到 `NaN`/丢失数值。input-number 没有等价 `Number.isSafeInteger` 范围守卫。
- `numberAdapter` 只对 NaN 做空值化，不保证有限数校验；`±Infinity` 不经 `applyPrecision` 的有限性保护。
- `precision` 不保证十进制精确；它只是上述 binary64 缩放取整，不是 `toFixed` 字符串格式化，也不是 Decimal 算术。

## 3. Flux 中的 renderer/type 定义

- `type: 'input-number'`
- 归属 `@nop-chaos/flux-renderers-form`
- `wrap: true`

## 4. Schema 设计

```typescript
interface InputNumberSchema extends BoundFieldSchemaBase {
  type: 'input-number';
  placeholder?: string;
  inputMode?: string;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  precisionMode?: 'round' | 'truncate' | 'ceil' | 'floor';
  prefix?: string;
  suffix?: string;
  showStepper?: boolean;
  keyboard?: boolean;
  validate?: {
    action?: ActionSchema;
    debounce?: number;
    message?: string;
  };
  hiddenFieldPolicy?: HiddenFieldPolicy;
}
```

### 字段默认值

| 字段          | 默认值    | 说明                                                    |
| ------------- | --------- | ------------------------------------------------------- |
| `step`        | `1`       | 步长默认为 1                                            |
| `precision`   | 不限      | undefined 表示不限制小数位数                            |
| `showStepper` | `true`    | 默认显示步进按钮                                        |
| `keyboard`    | `true`    | 默认启用键盘上下键步进                                  |
| `inputMode`   | `decimal` | 默认移动端小数键盘；schema 声明可覆盖（如 `'numeric'`） |

## 5. 字段分类

- `label`: `value-or-region`
- `name`、`placeholder`、`min`、`max`、`step`、`precision`、`prefix`、`suffix`、`showStepper`、`keyboard`、`required`: `value`
- `validate`: `value`
- `onChange`: `event`

## 6. ValueAdapter 设计

### numberAdapter

需要一个 `numberAdapter` 负责表单值与渲染值之间的类型转换：

- `in(external)`: `null`/`undefined` → `undefined`（渲染层用 undefined 表示空）；`string` → `Number(string)` 或 `undefined`（无效字符串）；`number` → 原值
- `out(internal)`: `undefined`/`null`/`''` → `undefined`（清空表单值）；`number` → 原值
- `validate`: 检查值是否为有效数字（非 NaN）

### min/max/step 约束

min/max 约束不放在 adapter 的 validate 中，而是放在渲染器内部的 clamp 逻辑中：

- 用户输入时，将值 clamp 到 `[min, max]` 范围
- 步进时（点击按钮或键盘），值在 `[min, max]` 范围内按 step 步进
- precision 控制输出值的小数位数：blur/步进写回时经 `applyPrecision` 以 `Math.pow(10, precision)` 缩放、按 `precisionMode` 取整再除以 factor；`precision` 为 undefined 或 `<0` 时原样返回（不是 `toFixed` 处理）。详见 §2.2 数值精度契约与已知限制。

## 7. regions 与 slot 约定

- `label` 继续复用统一 field frame 语义。
- `input-number` 不额外开放自由 regions。

## 8. 运行期状态归属

- 值、错误、dirty、touched、validating 继续归最近的 `FormRuntime`。
- 无 form 时退回当前 scope owner。

## 9. 事件、动作与组件句柄能力

- 数值变化继续通过标准字段写回路径完成。
- X1 起落地 `component:clear`/`reset`/`focus` handle。renderer definition 已发布 `componentCapabilityContracts`：
  - `clear`：清空数值到 `undefined`。
  - `reset`：还原到 mount 时捕获的 initial value（无 initial 时 `{ok:true, fellBackToDefault:true}`）。
  - `focus`：focus 底层 `<input type="number">`。
- 详见 `docs/references/component-handle-vocabulary.md`。

## 10. 数据源、表达式、导入能力接入点

- `placeholder`、`min`、`max`、`disabled` 等字段可由表达式求值。
- 绑定入口仍是 `name`，不新增平行 `valueSource` 协议。

## 11. 样式与 DOM marker 约定

- 根节点输出 `nop-input-number` marker。
- 根节点被 FieldFrame 包裹：`data-slot="field-control"` 由 FieldFrame 输出，根节点不再重复。
- 步进按钮区域输出 `data-slot="stepper"` marker。
- 步进减按钮输出 `data-slot="stepper-decrease"` marker。
- 步进加按钮输出 `data-slot="stepper-increase"` marker。
- 前缀区域输出 `data-slot="prefix"` marker。
- 后缀区域输出 `data-slot="suffix"` marker。
- 视觉层应复用 `@nop-chaos/ui` Input 组件组合。
- 长按连续步进（E3）：stepper 按钮 `onPointerDown` 启动初始延迟 `400ms` + 重复间隔 `80ms`；`onPointerUp`/`onPointerLeave`/`onBlur` 取消；越界 clamp 后停止。短按保持 `onClick` 单步；长按释放后用 `steppedViaLongPressRef` 守卫抑制多余 `onClick` 单步。

## 12. 实现拆分建议

- 通用字段值读写与校验继续放在共享 field utils。
- `numberAdapter` 放在 `flux-core/src/value-adapter.ts`，与 `stringAdapter`/`booleanStringAdapter` 并列。
- 数值 clamp 和 precision 格式化工具函数放在渲染器内部。

## 13. 风险、取舍与后续阶段

- **字段写同步、无 write-debounce、故无 flush 契约（B4.1 / I2+I5）**：与 input-text 一致，input-number 的字段写同步（`onChange`→`setValue` 同步入 store，无 debounced field-write）。`form.reset()`/`component:reset` 后 DOM `input.value` 经 `useBoundFieldValue` 订阅同步跟随 runtime 值，无需 flush。`numberAdapter.out`（`value-adapter.ts:234`）把空输入归一为 `undefined`（清空表单值），故 clear→submit 序列化无该数值字段。刻意不引入 debounced write（同 input-text）。回归锚见 `input-reset-resync.test.tsx`、`input-controlled-value.test.tsx`。
- 主要风险是把 `input-number` 再次做成"所有数值场景"的大一统字段，导致 slider、currency、rating 等边界再次模糊。
- 首版明确不包含 unitOptions、big、kilobitSeparator、displayMode、showAsPercent。

## 14. 测试覆盖计划

每个特性对应至少一个测试用例：

| 特性              | 测试用例                                  |
| ----------------- | ----------------------------------------- |
| 基础渲染          | 渲染 type=number 的 Input，初始值正确显示 |
| 空值处理          | undefined/null/空字符串均显示为空输入框   |
| 值绑定            | 输入数字后表单值正确更新为 number 类型    |
| 非数字输入        | 输入非数字字符时不更新表单值              |
| min 约束          | 步进/输入低于 min 时 clamp 到 min         |
| max 约束          | 步进/输入高于 max 时 clamp 到 max         |
| step 步进         | 步进按钮按 step 值递增/递减               |
| precision 精度    | 输出值按 precision 截断小数位             |
| showStepper=false | 不渲染步进按钮                            |
| prefix 显示       | 前缀文本正确渲染在输入框内                |
| suffix 显示       | 后缀文本正确渲染在输入框内                |
| keyboard=false    | 键盘上下键不触发步进                      |
| disabled          | 禁用状态下不可输入、不可步进              |
| readOnly          | 只读状态下显示值但不可编辑                |
| placeholder       | 空值时显示 placeholder                    |
| required 校验     | 必填时提交前校验错误显示                  |

## 15. 响应式行为

引用 `docs/architecture/mobile-responsive-baseline.md`（M0 基线 §3 触摸目标、§6 软键盘视口处理）。

| 断点              | 行为                                                                                                                 | 实现方式                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| < 768px (mobile)  | font-size ≥ 16px（防 iOS Safari focus 自动缩放）；focus 时 `scrollIntoView({ block: 'center', behavior: 'smooth' })` | font-size 由 `@nop-chaos/ui` `Input` 基础类 `text-base md:text-sm` 提供；scrollIntoView 由 renderer 内 `useIsMobile()` 分支 onFocus 触发 |
| ≥ 768px (desktop) | font-size 14px（text-sm），focus 不强制滚动（行为不变）                                                              | 同上基础类 + 仅 mobile 启用 scrollIntoView                                                                                               |

### 触摸适配

- **inputmode**：默认 `<input inputmode="decimal">`（移动端弹出含小数点的数字键盘）；schema `inputMode` prop 可覆盖（如 `'numeric'`）。
- **stepper 触摸目标**：stepper +/- 按钮在桌面为小尺寸（`h-4 w-6`），mobile 长按连续步进（LONG_PRESS）已支持；icon-only hit area 增强归 Non-Blocking Follow-up。
- **软键盘**：focus 时 scrollIntoView 保证当前 input 不被软键盘遮挡（mobile only）；iOS 缩放由 font-size ≥ 16px 防止。
- **无新 schema surface / 无 mobileUI 标志位**：mobile 分支完全在 renderer 内部，由 `useIsMobile()` 决定。

## V12b 行为契约补记（plan 485）

- 显示/提交解耦（P2-15）：输入中 draft 原样可见（含 '12e' 等 badInput 中间态，不回弹、不抹存储值）；仅合法解析或显式清空（'' 且非 badInput）提交。pin 测试 `input-number-badinput-decoupling.test.tsx`。
