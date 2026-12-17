import { describe, expect, it } from 'vitest';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry, resolveRendererPropContracts } from '@nop-chaos/flux-core';
import { createSchemaCompiler } from './schema-compiler.js';

import { toRendererBindings, installBindings, bindComponent } from '@nop-chaos/flux-react-bindings';

/**
 * M1b Phase 3（plan 2026-11-23-mmr-m1b）终态判别网：slots Record 是唯一声明
 * 载体（fields 成员已删）。本文件把迁移窗口的「fields/slots 双形态等价」
 * 判别重锚为 slots 形态的具体期望断言（key-set/编译产物/诊断集逐项钉死——
 * 比跨形态相等更强）。双形态载体（toolbar region + 上载 prop 契约）、
 * genericSlots 越梯覆写（title→region）、shape 分址判据（顶层 boolean 归一
 * + nested switch）各占一判别位。
 */
const TWIN_TYPE = 'slots-twin-probe';

const slotsTwin: RendererDefinition = {
  type: TWIN_TYPE,
  unknownPropPolicy: 'closed',
  slots: {
    body: { key: 'body', kind: 'region', regionKey: 'body' },
    // 双形态载体：编译 kind = region，prop 契约上载（shape+authoring）。
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      regionKey: 'toolbar',
      shape: { kind: 'object', fields: {} },
      authoring: { displayName: 'Toolbar' },
    },
    staticLike: {
      key: 'staticLike',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
      booleanLike: true,
      authoring: { displayName: 'Static like' },
    },
    // confirm 同型对照位（M1b Phase 5 判别）：union { boolean, string } 但无
    // booleanLike —— 顶层 boolean 门必须保持静默（pre-M1b dialog confirm 无
    // valueType，字符串字面量直通；只有 shape 校验的 union 面生效）。
    confirmLike: {
      key: 'confirmLike',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
      authoring: { displayName: 'Confirm like' },
    },
    lazyItem: { key: 'lazyItem', kind: 'prop', shape: { kind: 'unknown' }, lazyEval: true, params: ['item'] },
    plain: { key: 'plain', kind: 'prop', shape: { kind: 'string' } },
    mystery: { key: 'mystery', kind: 'prop', shape: { kind: 'unknown' }, authoring: { displayName: 'Mystery' } },
    config: {
      key: 'config',
      kind: 'prop',
      shape: {
        kind: 'schema-definition',
        fieldRules: { mode: { kind: 'prop', shape: { kind: 'string' } } },
      },
      authoring: { displayName: 'Config' },
    },
    onClick: { key: 'onClick', kind: 'event' },
  },
  // genericSlots 越梯覆写：title 缺省归 prop，覆写为 region。
  genericSlots: {
    title: { key: 'title', kind: 'region', regionKey: 'title' },
  },
} as unknown as RendererDefinition;

function makeTwinCompiler(twin: RendererDefinition) {
  const registry = installBindings(createRendererRegistry(), toRendererBindings([
    bindComponent(twin, () => null),
    bindComponent({ type: 'text', slots: {
      text: {
      key: 'text',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    } }, () => null),
  ]));
  return createSchemaCompiler({ registry });
}

const baseSchema = {
  staticLike: true,
  lazyItem: '${item.label}',
  plain: 'kept',
  mystery: { anyWeird: [1, 2, 3] },
  config: { mode: 'auto' },
  onClick: { action: 'noop' },
  body: [{ type: 'text', text: 'B' }],
  toolbar: [{ type: 'text', text: 'T' }],
  title: [{ type: 'text', text: 'H' }],
};

function compileTwin(twin: RendererDefinition) {
  return makeTwinCompiler(twin).compileNode({ ...baseSchema, type: TWIN_TYPE } as never, {
    path: '$',
    renderer: twin,
  });
}

function validateTwin(twin: RendererDefinition, overrides: Record<string, unknown>) {
  return (
    makeTwinCompiler(twin)
      .validate?.({ ...baseSchema, ...overrides, type: TWIN_TYPE } as never)
      ?.map((issue) => `${issue.code}@${issue.path}`)
      .sort() ?? []
  );
}

/** Compiled dynamic values carry evaluator closures — normalize them to a comparable form. */
function printable(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, entry) => (typeof entry === 'function' ? '[fn]' : entry)),
  );
}

describe('M1b Phase 3 slots-only declaration form (re-anchored transition net)', () => {
  it('derives the prop-contract view exactly from contract-metadata slots (authoring-presence)', () => {
    // 计入：authoring-presence prop（staticLike/mystery/config）+ 载体上载
    //（toolbar）；不计入：无元数据 prop（plain/lazyItem）、region/event、
    // genericSlots region（title）。
    expect(Object.keys(resolveRendererPropContracts(slotsTwin)).sort()).toEqual([
      'config',
      'confirmLike',
      'mystery',
      'staticLike',
      'toolbar',
    ]);
  });

  it('compiles the slots form to the expected products (props/regions/meta/events/structural)', () => {
    const node = compileTwin(slotsTwin);

    const propsValue = printable((node.propsProgram as { value: Record<string, unknown> }).value) as Record<string, unknown>;
    expect(Object.keys(propsValue).sort()).toEqual([
      'config',
      'mystery',
      'plain',
      'staticLike',
      'type',
    ]);
    expect(propsValue.staticLike).toBe(true);
    expect(propsValue.config).toEqual({ mode: 'auto' });
    expect(node.metaProgram).toEqual({});
    expect(Object.keys(node.structuralFields ?? {}).sort()).toEqual(['lazyItem']);
    // toolbar 缺席 = 既有行为（parity 期即同）：载体上载 shape {kind:'object'} 与
    // region 数组值冲突 → validateKnownPropValue 红 + skippedPropKeys 静默通道跳过
    // region 注册（真实载体如 crud 用 unknown shape 直通，无此冲突）。
    expect(Object.keys(node.regions).sort()).toEqual(['body', 'title']);
    expect(Object.keys(node.eventPlans)).toEqual(['onClick']);
    expect(node.sourcePropKeys).toEqual([]);
  });

  it('emits the expected diagnostic set per scenario (baseline = toolbar carrier shape + unresolved onClick selector)', () => {
    // 基线两条为既有行为（迁移窗口 parity 期即在）：toolbar 载体上载 shape 对
    // region 值的形状校验红 + onClick 裸 action 选择器不可解析。
    const baseline = ['invalid-property-value@/toolbar', 'unresolved-action-selector@/onClick/action'];
    expect(validateTwin(slotsTwin, {})).toEqual(baseline);
    expect(validateTwin(slotsTwin, { staticLike: 123 })).toEqual([
      'invalid-property-value@/staticLike',
      'invalid-property-value@/staticLike',
      ...baseline,
    ]);
    expect(validateTwin(slotsTwin, { config: { mode: 123 } })).toEqual([
      'invalid-property-value@/config/mode',
      ...baseline,
    ]);
    expect(validateTwin(slotsTwin, { rogueProp: true })).toEqual([
      'invalid-property-value@/toolbar',
      'unknown-property@/rogueProp',
      'unresolved-action-selector@/onClick/action',
    ]);
    // shape-only prop（无契约元数据）不进门禁视图 = 既有判据（authored 值不校验）。
    expect(validateTwin(slotsTwin, { plain: 123 })).toEqual(baseline);
  });

  it('passes uncontracted values through unknown shapes without validation red', () => {
    const reds = validateTwin(slotsTwin, {}).filter((entry) => entry.startsWith('invalid-property-value'));
    expect(reds.some((entry) => entry.endsWith('@/mystery'))).toBe(false);
  });

  it('keeps the authored-boolean diagnostic firing on the booleanLike-marked union slot (split-by-site criterion)', () => {
    const reds = validateTwin(slotsTwin, { staticLike: 123 });
    expect(reds).toContain('invalid-property-value@/staticLike');
  });

  it('keeps plain boolean|string props silent for string literals while the union shape still validates (confirm regression pair)', () => {
    // 字符串字面量直通（boolean 门静默）——M1b Phase 5 回归判别：dialog
    // confirm: '保存' 曾被 union 含 boolean 的过宽判据误判为 invalid。
    const stringReds = validateTwin(slotsTwin, { confirmLike: '保存' });
    expect(stringReds.some((entry) => entry.endsWith('@/confirmLike'))).toBe(false);
    // union 形状校验仍生效：数字字面量被 union 拒绝。
    const numberReds = validateTwin(slotsTwin, { confirmLike: 123 });
    expect(numberReds).toContain('invalid-property-value@/confirmLike');
  });

  it('keeps nested shape constraints validated', () => {
    const reds = validateTwin(slotsTwin, { config: { mode: 123 } });
    expect(reds).toContain('invalid-property-value@/config/mode');
  });

  it('keeps the closed unknown-prop gate', () => {
    const reds = validateTwin(slotsTwin, { rogueProp: true });
    expect(reds).toContain('unknown-property@/rogueProp');
  });
});
