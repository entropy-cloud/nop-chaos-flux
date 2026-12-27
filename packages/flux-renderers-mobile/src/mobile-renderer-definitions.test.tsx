import { resolveRendererEventContracts, resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { mobileRendererBindings, mobileRendererDefinitions } from './mobile-renderer-definitions.js';
import { createMockRendererProps } from './test-support.js';
import type { CountdownSchema, NoticeBarSchema } from './schemas.js';

const rulesOf = (definition: RendererDefinition | undefined) =>
  definition ? resolveExplicitFieldRules(definition) : [];

afterEach(() => {
  cleanup();
});

describe('mobileRendererDefinitions', () => {
  it('declares 16 renderer definitions for mobile types', () => {
    const types = mobileRendererDefinitions.map((def) => def.type).sort();
    expect(types).toEqual(['action-sheet', 'countdown', 'floating-bubble', 'floating-panel', 'image-viewer', 'index-bar', 'infinite-scroll', 'notice-bar', 'number-keyboard', 'picker-view', 'pull-refresh', 'swipe-cell', 'wheel-cascader', 'wheel-date-picker', 'wheel-picker', 'wheel-time-picker']);
  });

  it('every definition points at @nop-chaos/flux-renderers-mobile sourcePackage', () => {
    for (const def of mobileRendererDefinitions) {
      expect(def.sourcePackage).toBe('@nop-chaos/flux-renderers-mobile');
    }
  });

  it('every binding pairs its definition with a component', () => {
    for (const binding of mobileRendererBindings) {
      expect(binding.definition.type).toBeTruthy();
      expect(typeof binding.component).toBe('function');
    }
  });

  it('pull-refresh definition declares body region + onRefresh event', () => {
    const pullRefresh = mobileRendererDefinitions.find((d) => d.type === 'pull-refresh');
    expect(pullRefresh ? resolveExplicitFieldRules(pullRefresh).find((f) => f.key === 'body')?.kind : undefined).toBe('region');
    expect(pullRefresh ? resolveExplicitFieldRules(pullRefresh).find((f) => f.key === 'onRefresh')?.kind : undefined).toBe('event');
  });

  it('infinite-scroll definition declares body region + onLoadMore event', () => {
    const infiniteScroll = mobileRendererDefinitions.find((d) => d.type === 'infinite-scroll');
    expect(infiniteScroll ? resolveExplicitFieldRules(infiniteScroll).find((f) => f.key === 'body')?.kind : undefined).toBe('region');
    expect(infiniteScroll ? resolveExplicitFieldRules(infiniteScroll).find((f) => f.key === 'onLoadMore')?.kind : undefined).toBe('event');
  });

  it('swipe-cell definition declares body/left/right regions', () => {
    const swipeCell = mobileRendererDefinitions.find((d) => d.type === 'swipe-cell');
    const regionKeys = rulesOf(swipeCell).filter((f) => f.kind === 'region').map((f) => f.key);
    expect(regionKeys).toEqual(['body', 'left', 'right']);
  });

  it('countdown definition wires CountdownRenderer component', async () => {
    const countdown = mobileRendererDefinitions.find((d) => d.type === 'countdown');
    expect(countdown?.category).toBe('content');
    const props = createMockRendererProps<CountdownSchema>({
      schema: { type: 'countdown' },
      props: { time: 5_000, format: 'ss' },
    });
    const Comp = mobileRendererBindings.find((b) => b.definition.type === 'countdown')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    // 懒边界（FW-4）：首帧 Suspense fallback，实现 chunk 微任务级装载后落 DOM。
    await waitFor(() => expect(view.container.querySelector('[data-slot="countdown"]')).toBeTruthy());
  });

  it('notice-bar definition wires NoticeBarRenderer component', async () => {
    const noticeBar = mobileRendererDefinitions.find((d) => d.type === 'notice-bar');
    expect(noticeBar?.category).toBe('content');
    const props = createMockRendererProps<NoticeBarSchema>({
      schema: { type: 'notice-bar' },
      props: { text: 'Hello' },
    });
    const Comp = mobileRendererBindings.find((b) => b.definition.type === 'notice-bar')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    // 懒边界（FW-4）：首帧 Suspense fallback，实现 chunk 微任务级装载后落 DOM。
    await waitFor(() =>
      expect(view.container.querySelector('[data-slot="notice-bar"]')?.getAttribute('data-variant')).toBe(
        'info',
      ),
    );
  });

  it('pull-refresh declares the onRefresh event contract matching its payload (C7 P1-2)', () => {
    const def = mobileRendererDefinitions.find((d) => d.type === 'pull-refresh');
    const contract = def && resolveRendererEventContracts(def).onRefresh;
    expect(contract).toBeTruthy();
    const fields = (contract?.payload as { fields?: Record<string, unknown> } | undefined)?.fields;
    expect(Object.keys(fields ?? {})).toEqual(['type', 'direction', 'threshold']);
  });

  it('infinite-scroll declares the onLoadMore event contract matching its payload (C7 P1-2)', () => {
    const def = mobileRendererDefinitions.find((d) => d.type === 'infinite-scroll');
    const contract = def && resolveRendererEventContracts(def).onLoadMore;
    expect(contract).toBeTruthy();
    const fields = (contract?.payload as { fields?: Record<string, unknown> } | undefined)?.fields;
    expect(Object.keys(fields ?? {})).toEqual(['type', 'source']);
  });

  it('swipe-cell declares onAction/onOpen/onClose event contracts matching their payloads (C7 P1-2)', () => {
    const def = mobileRendererDefinitions.find((d) => d.type === 'swipe-cell');
    for (const key of ['onAction', 'onOpen', 'onClose'] as const) {
      const contract = def && resolveRendererEventContracts(def)[key];
      expect(contract, `swipe-cell ${key} event contract`).toBeTruthy();
      const fields = (contract?.payload as { fields?: Record<string, unknown> } | undefined)?.fields;
      expect(Object.keys(fields ?? {})).toEqual(['type', 'side']);
    }
  });

  it('countdown declares the onFinish event contract matching its payload (C7 P1-2)', () => {
    const def = mobileRendererDefinitions.find((d) => d.type === 'countdown');
    const contract = def && resolveRendererEventContracts(def).onFinish;
    expect(contract).toBeTruthy();
    const fields = (contract?.payload as { fields?: Record<string, unknown> } | undefined)?.fields;
    expect(Object.keys(fields ?? {})).toEqual(['type']);
  });
});
