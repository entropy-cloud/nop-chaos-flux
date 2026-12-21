# 自定义扩展

> 三种最小可用的宿主扩展：自定义渲染器、自定义表单项、自定义动作（命名空间）。类型与 Hooks 全量速查见 `../10-react-integration.md`；渲染器契约面（slots/unknownPropPolicy/validation）见 `docs/references/quick-reference.md` §RendererDefinition。

## 注册自定义渲染器

`RendererDefinition`（JSON 语义，core 层）+ `bindComponent`（React 组件）配对，经 `installBindings` 装入注册表：

```ts
import { createRendererRegistry, type BaseSchema, type RendererDefinition } from '@nop-chaos/flux-core';
import { bindComponent, installBindings, useRendererRuntime, useRenderScope } from '@nop-chaos/flux-react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';

interface MySchema extends BaseSchema {
  type: 'my-component';
  msg?: string;
}

const myDefinition: RendererDefinition<MySchema> = {
  type: 'my-component',
  displayName: 'My Component',
  unknownPropPolicy: 'open', // 专有 props（msg 等）走通用 prop 通道，无需逐个声明 slots
  slots: {
    // region 子区域必须在 slots 里声明，编译器才会把它抽成 props.regions[...] 句柄
    body: { key: 'body', kind: 'region' },
  },
};

function MyRenderer(props: RendererComponentProps<MySchema>) {
  const { props: resolved, meta, regions } = props;
  const runtime = useRendererRuntime();
  const scope = useRenderScope();

  if (!meta.visible) return null;

  return (
    <div data-testid={meta.testid} className={meta.className}>
      {resolved.msg}
      {regions.body?.render()}
    </div>
  );
}

export const myBindings = [bindComponent(myDefinition, MyRenderer)];

// 装入注册表（配合 createSchemaRenderer 的 registry prop 或 @nop-chaos/flux 的
// createFluxSchemaRendererWithRegistry）
const registry = createRendererRegistry();
installBindings(registry, myBindings);
```

```jsonc
{ "type": "my-component", "msg": "hello", "body": [{ "type": "text", "text": "子内容" }] }
```

## 注册自定义表单项

表单项 = 渲染器 + `validation.kind: 'field'`（声明值绑定与校验规则收集）+（可选）`wrap: true`（由框架 FieldFrame 注入 label/描述/错误呈现与 `data-renderer` 锚点）。值读写走表单 Hooks，不直接改 scope：

```ts
import { createRendererRegistry, type BaseSchema, type RendererDefinition, type ValidationRule } from '@nop-chaos/flux-core';
import { bindComponent, installBindings, useCurrentForm, useCurrentFormState } from '@nop-chaos/flux-react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';

interface MyInputSchema extends BaseSchema {
  type: 'my-input';
  required?: boolean | string; // name / label 等通用字段来自 BaseSchema
}

const myInputDefinition: RendererDefinition<MyInputSchema> = {
  type: 'my-input',
  displayName: 'My Input',
  wrap: true, // FieldFrame 接管 label / description / 错误展示
  validation: {
    kind: 'field',
    valueKind: 'scalar',
    getFieldPath: (schema) => schema.name,
    collectRules: (schema) => {
      const rules: ValidationRule[] = [];
      if (schema.required === true || schema.required === 'true') {
        rules.push({ kind: 'required', message: `${schema.label ?? schema.name} is required` });
      }
      return rules;
    },
  },
};

function MyInput(props: RendererComponentProps<MyInputSchema>) {
  const { props: resolved, meta, events } = props;
  const form = useCurrentForm();
  const value = useCurrentFormState((s) => s.values[resolved.name]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    form?.setValue(resolved.name, e.target.value);
    void events.onChange?.(e);
  };

  return <input value={value ?? ''} onChange={handleChange} disabled={meta.disabled} />;
}

const registry = createRendererRegistry();
installBindings(registry, [bindComponent(myInputDefinition, MyInput)]);
```

```jsonc
{ "type": "my-input", "name": "f1", "label": "自定义", "required": true }
```

## 注册自定义动作（命名空间）

命名空间动作 `ns:method` 经 `ActionScope.registerNamespace` 注册（词法作用域，非全局）。两种入口：

1. **宿主动作作用域**：`createActionScope({ id })`（`@nop-chaos/flux-runtime`）创建后经 SchemaRenderer 的 `actionScope` prop 挂入；
2. **渲染树内部**：`useRendererRuntime().createActionScope({ id, parent })`。

```ts
import { createActionScope } from '@nop-chaos/flux-runtime';

const actionScope = createActionScope({ id: 'host-actions' });

actionScope.registerNamespace('myActions', {
  kind: 'host',
  listMethods: () => ['hello'],
  async invoke(method, payload, ctx) {
    if (method !== 'hello') {
      return { ok: false, error: new Error(`Unknown myActions method: ${method}`) };
    }
    ctx.runtime.env.notify('success', `Hello ${payload?.name ?? 'world'}!`);
    return { ok: true, data: payload };
  },
});
```

```jsonc
{
  "type": "button",
  "label": "打招呼",
  "onClick": { "action": "myActions:hello", "args": { "name": "World" } },
}
```

> schema 子树级的能力导入（`xui:imports` → `ns:method` / `$ns.fn`）走 `env.importLoader`，见 `../11-host-integration.md`。
