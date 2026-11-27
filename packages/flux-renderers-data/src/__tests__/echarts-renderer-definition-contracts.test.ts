import { resolveRendererEventContracts, resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import { describe, expect, it } from 'vitest';
import { resolveRendererPropContracts } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import {
  dataRendererDefinitions,
  echartsRendererDefinition,
  registerDataRenderers,
} from '../index.js';
import { validateEChartsSchema } from '../echarts-schema-validation.js';

describe('echarts renderer definition contracts', () => {
  it('registers an echarts renderer that coexists with chart', () => {
    const registry = createRendererRegistry();
    registerDataRenderers(registry);
    expect(typeof registry.get?.('echarts')).not.toBe('undefined');
    expect(typeof registry.get?.('chart')).not.toBe('undefined');
  });

  it('is part of the exported data renderer definitions', () => {
    expect(dataRendererDefinitions.some((def) => def.type === 'echarts')).toBe(true);
  });

  it('declares skeleton fields plus E2.1 events/empty channels', () => {
    const fieldKinds = Object.fromEntries(
      resolveExplicitFieldRules(echartsRendererDefinition).map((field) => [field.key, field.kind]),
    );
    for (const key of [
      'option',
      'dataset',
      'renderer',
      'initOptions',
      'theme',
      'notMerge',
      'lazyUpdate',
      'height',
      'componentId',
    ]) {
      expect(fieldKinds[key]).toBe('prop');
    }
    // M3 (plan 2026-11-27-mmr-m3 Phase 3): the events slot migrated from
    // kind:'raw' (runtime props.schema read) to a prop with a verbatim
    // compile-time capture hook — the compiled props channel carries the
    // event map to the renderer (see the dedicated test below).
    expect(
      resolveExplicitFieldRules(echartsRendererDefinition).find((field) => field.key === 'events')
        ?.kind,
    ).toBe('prop');
    expect(fieldKinds.empty).toBe('region');
  });

  it('captures events verbatim at compile time so arg templates survive to dispatch-time evaluation', () => {
    // events 若走普通 prop 深求值，args 模板会在渲染期被求值，而 event 上下文
    // 此时不存在（E5.1 e2e 实证的 console.error 风暴）。M3 裁定通道：definition 的
    // `compile` 钩子在编译期 captureVerbatimValue 整图捕获（静态运行时值、按引用
    // 返回），`${event.*}` 模板原样保留到 dispatch 期求值（对齐 button onClick 语义），
    // 运行时经 props.props.events 读取、不再触碰 raw schema。
    const rule = resolveExplicitFieldRules(echartsRendererDefinition).find(
      (f) => f.key === 'events',
    );
    expect(rule?.kind).toBe('prop');
    expect(typeof rule?.compile).toBe('function');
    const captured = rule?.compile?.(
      { onClick: { action: 'showToast', args: { message: 'clicked: ${event.name}' } } },
      {} as never,
    ) as { kind?: string; value?: unknown };
    expect(captured?.kind).toBe('static');
    expect(captured?.value).toEqual({
      onClick: { action: 'showToast', args: { message: 'clicked: ${event.name}' } },
    });
  });

  it('publishes event contracts for the nine native echarts event keys', () => {
    // RM-5 (plan 607): the event-contract view derives from the fields
    // kind:'event' entries.
    const contracts = resolveRendererEventContracts(echartsRendererDefinition);
    const expected = [
      'onClick',
      'onDblClick',
      'onMouseOver',
      'onMouseOut',
      'onMouseDown',
      'onMouseUp',
      'onContextMenu',
      'onDataZoom',
      'onLegendSelectChanged',
    ];
    expect(Object.keys(contracts).sort()).toEqual([...expected].sort());
    for (const key of expected) {
      expect((contracts as Record<string, { payload?: unknown }>)[key]?.payload).toEqual({
        kind: 'unknown',
      });
    }
  });

  it('publishes the resize capability and enum/boolean prop contracts', () => {
    expect(echartsRendererDefinition.componentCapabilityContracts?.map((c) => c.id)).toEqual([
      'resize',
    ]);
    // RM-4 (plan 606): prop contracts live on the fields entries now — read
    // through the centralized dual-read helper.
    const resolved = resolveRendererPropContracts(echartsRendererDefinition);
    expect(resolved.renderer?.shape).toMatchObject({
      kind: 'union',
    });
    expect(resolved.notMerge?.shape).toMatchObject({
      kind: 'boolean',
    });
    expect(resolved.lazyUpdate?.shape).toMatchObject({
      kind: 'boolean',
    });
  });

  it('wires the schema validator so malformed echarts schemas emit diagnostics', () => {
    expect(typeof echartsRendererDefinition.schemaValidator).toBe('function');

    const diagnostics: Array<{ code: string }> = [];
    const context = {
      schema: { type: 'echarts', option: 42 },
      path: '$',
      emit: (diagnostic: { code: string }) => {
        diagnostics.push(diagnostic);
      },
    } as unknown as Parameters<NonNullable<typeof echartsRendererDefinition.schemaValidator>>[0];
    validateEChartsSchema(context);
    expect(diagnostics.map((d) => d.code)).toContain('invalid-property-shape');
  });
});
