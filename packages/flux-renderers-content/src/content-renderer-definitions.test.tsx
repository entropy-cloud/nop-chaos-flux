import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import React from 'react';
import { resolveRendererEventContracts, resolveExplicitFieldRules } from '@nop-chaos/flux-core';
import type { RendererDefinition } from '@nop-chaos/flux-core';
import { contentRendererBindings, contentRendererDefinitions } from './content-renderer-definitions.js';
import { createMockRendererProps } from './test-support.js';
import { createTestRuntime, TestRuntimeProvider } from './test-support-runtime.js';
import type {
  CardSchema,
  EmptySchema,
  HtmlSchema,
  ImageSchema,
  JsonViewSchema,
  LinkSchema,
  MappingSchema,
  MarkdownSchema,
  ProgressSchema,
  SeparatorSchema,
  SpinnerSchema,
  StatusSchema,
} from './schemas.js';

const rulesOf = (definition: RendererDefinition | undefined) =>
  definition ? resolveExplicitFieldRules(definition) : [];

afterEach(() => {
  cleanup();
});

const TYPES = [
  'image-compare',
  'separator',
  'spinner',
  'progress',
  'empty',
  'card',
  'link',
  'image',
  'json-view',
  'markdown',
  'html',
  'cards',
  'alert',
  'amount-in-words',
  'mapping',
  'status',
  'audio',
  'video',
  'carousel',
  'qrcode',
  'diff-view',
  'result',
] as const;

describe('contentRendererDefinitions', () => {
  it('declares 21 renderer definitions for the content family (W1a + W1b + W2a + W3c + W4a + G-A result)', () => {
    expect(contentRendererDefinitions.map((d) => d.type).sort()).toEqual([...TYPES].sort());
  });

  it('every definition points at @nop-chaos/flux-renderers-content sourcePackage', () => {
    for (const def of contentRendererDefinitions) {
      expect(def.sourcePackage).toBe('@nop-chaos/flux-renderers-content');
    }
  });

  it('every binding pairs its definition with a component', () => {
    for (const binding of contentRendererBindings) {
      expect(binding.component).toBeTruthy();
      expect(binding.definition.type).toBeTruthy();
    }
  });

  it('card declares title/header/body/footer/actions regions + onClick event', () => {
    const card = contentRendererDefinitions.find((d) => d.type === 'card');
    const cardRules = card ? resolveExplicitFieldRules(card) : [];
    const regionKeys = cardRules.filter((f) => f.kind === 'region').map((f) => f.key);
    // M1b: card title is a generic key and lands via genericSlots, after the
    // explicit slots entries (resolveDefinitionSlots = slots then genericSlots).
    expect(regionKeys).toEqual(['header', 'body', 'footer', 'actions', 'title']);
    expect(cardRules.find((f) => f.key === 'title')?.kind).toBe('region');
    expect(cardRules.find((f) => f.key === 'onClick')?.kind).toBe('event');
    expect(card?.category).toBe('layout');
  });

  it('empty declares title/description value-or-region + actions region', () => {
    const empty = contentRendererDefinitions.find((d) => d.type === 'empty');
    const emptyRules = empty ? resolveExplicitFieldRules(empty) : [];
    expect(emptyRules.find((f) => f.key === 'title')?.kind).toBe('region');
    expect(emptyRules.find((f) => f.key === 'description')?.kind).toBe('region');
    expect(emptyRules.find((f) => f.key === 'actions')?.kind).toBe('region');
  });

  it('progress declares value/max props + label value-or-region', () => {
    const progress = contentRendererDefinitions.find((d) => d.type === 'progress');
    expect(rulesOf(progress).find((f) => f.key === 'value')?.kind).toBe('prop');
    expect(rulesOf(progress).find((f) => f.key === 'max')?.kind).toBe('prop');
    expect(rulesOf(progress).find((f) => f.key === 'label')?.kind).toBe('region');
  });

  it('separator component renders the nop-separator marker via its definition', () => {
    const props = createMockRendererProps<SeparatorSchema>({ schema: { type: 'separator' } });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'separator')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    expect(view.container.querySelector('[data-slot="separator"]')?.className).toContain(
      'nop-separator',
    );
  });

  it('spinner component renders via its definition', () => {
    const props = createMockRendererProps<SpinnerSchema>({ schema: { type: 'spinner' } });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'spinner')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    expect(view.container.querySelector('[data-slot="spinner"]')).toBeTruthy();
  });

  it('progress component renders via its definition', () => {
    const props = createMockRendererProps<ProgressSchema>({
      schema: { type: 'progress' },
      props: { value: 40 },
    });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'progress')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    expect(view.container.querySelector('[data-slot="progress"]')).toBeTruthy();
  });

  it('empty component renders via its definition', () => {
    const props = createMockRendererProps<EmptySchema>({ schema: { type: 'empty' } });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'empty')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    expect(view.container.querySelector('[data-slot="empty"]')).toBeTruthy();
  });

  it('card component renders all four regions via its definition', () => {
    const props = createMockRendererProps<CardSchema>({
      schema: { type: 'card' },
      props: { title: 'T' },
      regions: {
        header: <i data-testid="h" />,
        body: <i data-testid="b" />,
        footer: <i data-testid="f" />,
        actions: <i data-testid="a" />,
      },
    });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'card')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    const root = view.container.querySelector('[data-slot="card"]') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.querySelector('[data-testid="h"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="b"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="f"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="a"]')).toBeTruthy();
  });

  it('link declares label value-or-region + href/target/rel props + onClick event', () => {
    const link = contentRendererDefinitions.find((d) => d.type === 'link');
    expect(rulesOf(link).find((f) => f.key === 'label')?.kind).toBe('region');
    expect(rulesOf(link).find((f) => f.key === 'href')?.kind).toBe('prop');
    expect(rulesOf(link).find((f) => f.key === 'onClick')?.kind).toBe('event');
  });

  it('image declares src/alt/fit props + onClick/onLoadError events', () => {
    const image = contentRendererDefinitions.find((d) => d.type === 'image');
    expect(rulesOf(image).find((f) => f.key === 'src')?.kind).toBe('prop');
    expect(rulesOf(image).find((f) => f.key === 'lazy')?.kind).toBe('prop');
    expect(rulesOf(image).find((f) => f.key === 'onClick')?.kind).toBe('event');
    expect(rulesOf(image).find((f) => f.key === 'onLoadError')?.kind).toBe('event');
  });

  it('json-view declares value/collapsed/showCopy props + empty value-or-region', () => {
    const json = contentRendererDefinitions.find((d) => d.type === 'json-view');
    expect(rulesOf(json).find((f) => f.key === 'value')?.kind).toBe('prop');
    expect(rulesOf(json).find((f) => f.key === 'empty')?.kind).toBe('region');
  });

  it('markdown/html declare content prop + empty value-or-region + boolean toggle', () => {
    const markdown = contentRendererDefinitions.find((d) => d.type === 'markdown');
    expect(rulesOf(markdown).find((f) => f.key === 'content')?.kind).toBe('prop');
    expect(rulesOf(markdown).find((f) => f.key === 'allowHtml')?.kind).toBe('prop');
    expect(rulesOf(markdown).find((f) => f.key === 'empty')?.kind).toBe('region');
    const html = contentRendererDefinitions.find((d) => d.type === 'html');
    expect(rulesOf(html).find((f) => f.key === 'content')?.kind).toBe('prop');
    expect(rulesOf(html).find((f) => f.key === 'sanitize')?.kind).toBe('prop');
    expect(rulesOf(html).find((f) => f.key === 'empty')?.kind).toBe('region');
  });

  it('link/image/json-view/html components render via their definitions', () => {
    const cases = [
      {
        type: 'link',
        schema: { type: 'link' } as LinkSchema,
        props: { label: 'L', href: '/x' },
        slot: 'link',
        passProps: {} as Record<string, unknown>,
      },
      {
        type: 'image',
        schema: { type: 'image' } as ImageSchema,
        props: { src: '/a.png', alt: 'a' },
        slot: 'image',
        passProps: {} as Record<string, unknown>,
      },
      {
        type: 'json-view',
        schema: { type: 'json-view' } as JsonViewSchema,
        props: { value: { x: 1 } },
        slot: 'json-view',
        passProps: {} as Record<string, unknown>,
      },
      {
        type: 'html',
        schema: { type: 'html' } as HtmlSchema,
        props: { content: '<b>s</b>' },
        slot: 'html',
        passProps: {} as Record<string, unknown>,
      },
    ];
    for (const c of cases) {
      const props = createMockRendererProps<typeof c.schema>({
        schema: c.schema,
        props: c.props,
      });
      const Comp = contentRendererBindings.find((b) => b.definition.type === c.type)?.component as React.ComponentType<typeof props>;
      const view = render(<Comp {...props} />);
      expect(view.container.querySelector(`[data-slot="${c.slot}"]`)).toBeTruthy();
      cleanup();
    }
  });

  it('markdown component renders via its definition', () => {
    const props = createMockRendererProps<MarkdownSchema>({
      schema: { type: 'markdown' },
      props: { content: '## hi' },
    });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'markdown')?.component as React.ComponentType<typeof props>;
    const view = render(
      <TestRuntimeProvider runtime={createTestRuntime()}>
        <Comp {...props} />
      </TestRuntimeProvider>,
    );
    expect(view.container.querySelector('[data-slot="markdown"] h2')).toBeTruthy();
  });

  it('mapping declares value/map/defaultLabel/placeholder props + item region', () => {
    const mapping = contentRendererDefinitions.find((d) => d.type === 'mapping');
    expect(rulesOf(mapping).find((f) => f.key === 'value')?.kind).toBe('prop');
    expect(rulesOf(mapping).find((f) => f.key === 'map')?.kind).toBe('prop');
    expect(rulesOf(mapping).find((f) => f.key === 'defaultLabel')?.kind).toBe('prop');
    expect(rulesOf(mapping).find((f) => f.key === 'placeholder')?.kind).toBe('prop');
    expect(rulesOf(mapping).find((f) => f.key === 'item')?.kind).toBe('region');
    expect(mapping?.category).toBe('content');
  });

  it('status declares value/labelMap/levelMap/iconMap/placeholder props (no events/regions)', () => {
    const status = contentRendererDefinitions.find((d) => d.type === 'status');
    expect(rulesOf(status).find((f) => f.key === 'value')?.kind).toBe('prop');
    expect(rulesOf(status).find((f) => f.key === 'labelMap')?.kind).toBe('prop');
    expect(rulesOf(status).find((f) => f.key === 'levelMap')?.kind).toBe('prop');
    expect(rulesOf(status).find((f) => f.key === 'iconMap')?.kind).toBe('prop');
    expect(rulesOf(status).find((f) => f.key === 'placeholder')?.kind).toBe('prop');
    expect(rulesOf(status).some((f) => f.kind === 'region')).toBe(false);
    expect(rulesOf(status).some((f) => f.kind === 'event')).toBe(false);
    expect(status?.category).toBe('content');
  });

  it('mapping component renders nop-mapping marker via its definition', () => {
    const props = createMockRendererProps<MappingSchema>({
      schema: { type: 'mapping' },
      props: { value: 'active', map: { active: 'Active' } },
    });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'mapping')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    const root = view.container.querySelector('[data-slot="mapping-root"]') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.className).toContain('nop-mapping');
    expect(root.getAttribute('data-state')).toBe('hit');
  });

  it('status component renders nop-status marker via its definition', () => {
    const props = createMockRendererProps<StatusSchema>({
      schema: { type: 'status' },
      props: {
        value: 'ok',
        labelMap: { ok: 'OK' },
        levelMap: { ok: 'success' },
      },
    });
    const Comp = contentRendererBindings.find((b) => b.definition.type === 'status')?.component as React.ComponentType<typeof props>;
    const view = render(<Comp {...props} />);
    const root = view.container.querySelector('[data-slot="status-root"]') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.className).toContain('nop-status');
    expect(root.getAttribute('data-state')).toBe('hit');
    expect(root.getAttribute('data-level')).toBe('success');
    expect(root.querySelector('[data-slot="status-badge"]')).toBeTruthy();
  });

  it('carousel declares the onChange event contract on its fields entry with the canonical activeIndex/item payload', () => {
    // C6.4 P1-1: the carousel dispatches a payload-carrying onChange
    // ({activeIndex, item} — design.md §8 single canonical key) so the
    // definition must declare the event contract (RM-5 fields inline
    // contract) for the editor contract surface (cards/alert/steps family
    // precedent).
    const carousel = contentRendererDefinitions.find((d) => d.type === 'carousel');
    const contracts = carousel ? resolveRendererEventContracts(carousel) : undefined;
    expect(contracts?.onChange).toBeTruthy();
    const payload = contracts?.onChange?.payload;
    expect(payload).toBeTruthy();
    expect(payload && payload.kind === 'object' ? payload : null).toBeTruthy();
    const fields = payload && payload.kind === 'object' ? payload.fields : undefined;
    expect(fields?.activeIndex).toMatchObject({ kind: 'number' });
    expect(fields?.item).toBeTruthy();
    expect(fields && 'index' in fields).toBe(false);
  });

  it('carousel.onChange and alert.onClose declare the runtime type discriminator literal (flux-contract-alignment E9)', () => {
    // The runtimes already carry the discriminator in the dispatched payload
    // (carousel.tsx `type: 'carousel:change'`, alert-renderer.tsx
    // `type: 'alert:close'`); the registry event contracts must declare it.
    const carousel = contentRendererDefinitions.find((d) => d.type === 'carousel');
    const carouselContracts = carousel ? resolveRendererEventContracts(carousel) : undefined;
    const carouselFields =
      carouselContracts?.onChange?.payload?.kind === 'object'
        ? carouselContracts.onChange.payload.fields
        : undefined;
    expect(carouselFields?.type).toEqual({ kind: 'literal', value: 'carousel:change' });

    const alert = contentRendererDefinitions.find((d) => d.type === 'alert');
    const alertContracts = alert ? resolveRendererEventContracts(alert) : undefined;
    const alertFields =
      alertContracts?.onClose?.payload?.kind === 'object'
        ? alertContracts.onClose.payload.fields
        : undefined;
    expect(alertFields?.type).toEqual({ kind: 'literal', value: 'alert:close' });
    expect(alertFields?.level).toMatchObject({ kind: 'string' });
  });

  it('diff-view declares event contracts for onLineClick and onHunkExpand on its fields entries (P1-7)', () => {
    // C6.5 P1-7: onLineClick ({lineNumber, side, type} — design.md §4) and
    // onHunkExpand ({hunkIndex, expanded}) both carry payloads, so the
    // definition must declare the event contracts (RM-5 fields inline
    // contract) for the editor contract surface (carousel/cards/alert family
    // precedent).
    const diffView = contentRendererDefinitions.find((d) => d.type === 'diff-view');
    const contracts = diffView ? resolveRendererEventContracts(diffView) : undefined;
    expect(contracts?.onLineClick).toBeTruthy();
    const clickPayload = contracts?.onLineClick?.payload;
    expect(clickPayload && clickPayload.kind === 'object' ? clickPayload : null).toBeTruthy();
    const clickFields =
      clickPayload && clickPayload.kind === 'object' ? clickPayload.fields : undefined;
    expect(clickFields?.lineNumber).toMatchObject({ kind: 'number' });
    expect(clickFields?.side).toBeTruthy();
    expect(clickFields?.type).toBeTruthy();
    expect(contracts?.onHunkExpand).toBeTruthy();
    const expandPayload = contracts?.onHunkExpand?.payload;
    expect(expandPayload && expandPayload.kind === 'object' ? expandPayload : null).toBeTruthy();
    const expandFields =
      expandPayload && expandPayload.kind === 'object' ? expandPayload.fields : undefined;
    expect(expandFields?.hunkIndex).toMatchObject({ kind: 'number' });
    expect(expandFields?.expanded).toBeTruthy();
  });
});
