# ConditionBuilder 条件构建器

> FRM-07 · 表单 · 平台 W · kind composite · valueKind record · a11y `group + list`
> 继承：BaseProps、FieldProps、A11yProps

## 用途

可视化编辑规则树：查询条件、折扣规则、风控规则、权限策略、审批分支。它输出结构化 AST，不是字符串查询。

## 值模型

```ts
type Condition = ConditionGroup | ConditionRule;

interface ConditionGroup {
  kind: 'group';
  id: string;
  logic: 'and' | 'or';
  not?: boolean;
  children: Condition[];
}

interface ConditionRule {
  kind: 'rule';
  id: string;
  field: string;
  operator: string;
  value?: unknown;
}
```

空值 `{ kind: 'group', logic: 'and', children: [] }`。

## 属性

### 继承

- `FieldProps`。

### 专有

| 属性           | 类型                             | 默认    | 说明                   |
| -------------- | -------------------------------- | ------- | ---------------------- |
| `fields`       | `ConditionField[]`               | `*`     | 可选字段与类型。       |
| `operators`    | `OperatorDef[]`                  | 内建    | 运算符注册表。         |
| `maxDepth`     | `number`                         | `5`     | 最大嵌套。             |
| `allowGroups`  | `boolean`                        | `true`  | 允许分组。             |
| `allowNot`     | `boolean`                        | `true`  | 允许取反。             |
| `defaultLogic` | `'and' \| 'or'`                  | `'and'` | 新组默认。             |
| `onChange`     | `(condition: Condition) => void` | —       | 变化。                 |
| `valueEditor`  | `Record<string, ComponentType>`  | 内建    | 按字段类型定制值编辑。 |
| `empty`        | `ReactNode`                      | i18n    | 空态。                 |
| `readonly`     | `boolean`                        | `false` | 只读。                 |

```ts
interface ConditionField {
  name: string;
  label: ReactNode;
  type: 'string' | 'number' | 'decimal' | 'date' | 'boolean' | 'enum' | 'entity';
  operators?: string[];
  options?: Option[];
  defaultOperator?: string;
}
```

## 事件

`onChange`、`onFieldChange(rule)`, `onOperatorChange(rule)`, `onValueChange(rule)`。

## 插槽

`rule`、`groupHeader`、`valueEditor`、`addButton`、`empty`、`error`。

## 状态与变体

`empty`、`editing`、`invalid`、`readOnly`、`disabled`、`nested`。

## 键盘与可访问性

- 组是嵌套的 `group`，逻辑是与/或用单选组；规则是列表项。
- 每行字段选择、运算符、值输入都有标签“字段/运算符/值”。
- 添加规则、添加组、删除、取反按钮可聚焦；删除后焦点移到相邻规则。
- 结构变化用 `aria-live` 播报；深度限制有提示。
- AST 错误逐条显示，并汇总到字段。

## 平台适配

- 移动端：规则卡片化，运算符与值在底部 sheet 选择；分组缩进减小。
- 触控目标 ≥ 44×44。
- 极深规则可折叠。

## 组合与相关控件

- 查询表单 → `SearchForm`。
- 表达式编辑器 → `CodeEditor(language='formula')`。
- 权限策略 → `PermissionTree` + `ConditionBuilder`。

## 反例与边界

- 不把字符串查询作为值。
- 不在字段类型变化时保留不兼容的旧值。
- 不无限嵌套；`maxDepth` 必须生效。
- 不隐藏空组；显示“还没有条件”。
