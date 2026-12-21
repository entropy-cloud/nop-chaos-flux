import React from 'react';
import { describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import type {
  BaseSchema,
  RendererComponentProps,
} from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import {
  installBindings,
  resolveRendererComponent,
  toRendererBindings,
  type RendererBindingInput,
} from '@nop-chaos/flux-react-bindings';

afterEach(cleanup);

function renderDefinition(input: RendererBindingInput, meta: Record<string, unknown> = {}) {
  const [binding] = toRendererBindings([input]);
  installBindings(createRendererRegistry(), [binding]);
  const Comp = resolveRendererComponent(binding.definition) as unknown as React.ComponentType<
    Record<string, unknown>
  >;
  render(
    <Comp
      id="n"
      path="$"
      props={{}}
      schema={{ type: binding.definition.type } as BaseSchema}
      meta={meta}
      events={{} as RendererComponentProps['events']}
      helpers={{} as never}
      regions={{}}
      reactions={{}}
      templateNode={{} as never}
      node={{} as never}
    />,
  );
  return binding;
}

describe('auto-renderer root stamping (plan 528/529 channel contract)', () => {
  it('stamps data-renderer onto custom component output roots', () => {
    function DemoWidget() {
      return <section className="nop-demo-widget" data-testid="demo-root" />;
    }
    renderDefinition({ type: 'demo-widget', component: DemoWidget },
      { testid: 'demo-root', cid: 'cid-9' },
    );
    const root = screen.getByTestId('demo-root');
    expect(root.getAttribute('data-renderer')).toBe('demo-widget');
  });

  it('does not overwrite data-renderer already present on the root', () => {
    function DemoWidget() {
      return <section data-testid="demo-root" data-renderer="manual" />;
    }
    renderDefinition({ type: 'demo-widget', component: DemoWidget },
      {},
    );
    expect(screen.getByTestId('demo-root').getAttribute('data-renderer')).toBe('manual');
  });

  it('stamps forwardRef-style exotic components via their render entry', () => {
    const Exotic = React.forwardRef(function Exotic() {
      return <div className="nop-exotic" data-testid="exotic-root" />;
    });
    renderDefinition(
      { type: 'exotic', component: Exotic as never },
      { testid: 'exotic-root', cid: 'cid-e' },
    );
    const root = screen.getByTestId('exotic-root');
    expect(root.getAttribute('data-renderer')).toBe('exotic');
    // data-cid 不由 stamp 补（field-frame 唯一性契约），由既有通道提供。
    expect(root.getAttribute('data-cid')).toBeNull();
  });

  it('leaves fragment output untouched (structural renderers)', () => {
    function FragmentWidget() {
      return (
        <React.Fragment>
          <span data-testid="frag-child">x</span>
        </React.Fragment>
      );
    }
    renderDefinition(
      { type: 'frag', component: FragmentWidget },
      {},
    );
    expect(screen.getByTestId('frag-child')).toBeTruthy();
  });

  it('passes through null output (null-render renderers)', () => {
    function NullWidget() {
      return null;
    }
    const binding = renderDefinition(
      { type: 'nullish', component: NullWidget },
      {},
    );
    expect(binding.component).toBeTruthy();
  });

  it('descends context-provider chains to stamp the host root (owner renderers)', () => {
    const FormContext = React.createContext<unknown>(undefined);
    function OwnerWidget() {
      return (
        <FormContext.Provider value={1}>
          <ScopeContext.Provider value={2}>
            <section className="nop-owner" data-testid="owner-root" />
          </ScopeContext.Provider>
        </FormContext.Provider>
      );
    }
    const ScopeContext = FormContext;
    renderDefinition(
      { type: 'owner', component: OwnerWidget },
      { testid: 'owner-root', cid: 'cid-o' },
    );
    const root = screen.getByTestId('owner-root');
    expect(root.getAttribute('data-renderer')).toBe('owner');
  });

  it('skips stamping for wrap:true field-family definitions (frame root owns anchors)', () => {
    function FieldWidget() {
      return <input data-slot="input" className="nop-field-widget" data-testid="field-input" />;
    }
    renderDefinition(
      {
        type: 'field-widget',
        wrap: true,
        component: FieldWidget,
      },
      { testid: 'field-input' },
    );
    const input = screen.getByTestId('field-input');
    expect(input.getAttribute('data-renderer')).toBeNull();
  });

  // Post-terminal audit B2: a component root that swallows the stamp (no
  // props forwarding) delegates its visible root through `props.render` —
  // the stamp drills that chain so the anchor still reaches the DOM.
  it('drills the render-prop delegation chain when the component root swallows the stamp', () => {
    function TriggerHost({ render: delegated }: { render?: React.ReactElement }) {
      return delegated ?? <span data-testid="fallback-trigger" />;
    }
    function TooltipishWidget() {
      return <TriggerHost render={<button type="button" data-testid="tooltip-button" />} />;
    }
    renderDefinition(
      { type: 'tooltipish', component: TooltipishWidget },
      { testid: 'tooltip-button', cid: 'cid-t' },
    );
    expect(screen.getByTestId('tooltip-button').getAttribute('data-renderer')).toBe('tooltipish');
  });

  it('drills Tooltip.Root → TooltipTrigger render={…} but never stamps content children', () => {
    function FakeTrigger({ render: delegated }: { render?: React.ReactElement }) {
      return delegated ?? <span data-testid="fallback-trigger" />;
    }
    function FakeRoot({ children }: { children?: React.ReactNode }) {
      return <div data-testid="fake-root">{children}</div>;
    }
    function FakePanel() {
      return <div data-testid="fake-panel">tooltip content</div>;
    }
    function TooltipWidget() {
      return (
        <FakeRoot>
          <FakeTrigger render={<button type="button" data-testid="tooltip-button" />} />
          <FakePanel />
        </FakeRoot>
      );
    }
    renderDefinition(
      { type: 'tooltip', component: TooltipWidget },
      { testid: 'tooltip-button', cid: 'cid-t2' },
    );
    expect(screen.getByTestId('tooltip-button').getAttribute('data-renderer')).toBe('tooltip');
    // Content children (no render prop) must not become fake renderer roots,
    // and the non-forwarding root itself stays unstamped on the DOM — the
    // drill rescued the anchor onto the delegated trigger element.
    expect(screen.getByTestId('fake-panel').getAttribute('data-renderer')).toBeNull();
    expect(screen.getByTestId('fake-root').getAttribute('data-renderer')).toBeNull();
  });

  it('does not stamp plain content children of a pass-through component root', () => {
    function PassthroughWidget({
      children,
      ...rest
    }: { children?: React.ReactNode } & Record<string, unknown>) {
      return (
        <section data-testid="passthrough-root" {...rest}>
          {children}
        </section>
      );
    }
    function ContentWidget() {
      return (
        <PassthroughWidget>
          <span data-testid="plain-content">label</span>
        </PassthroughWidget>
      );
    }
    renderDefinition(
      { type: 'contentish', component: ContentWidget },
      { testid: 'passthrough-root' },
    );
    expect(screen.getByTestId('passthrough-root').getAttribute('data-renderer')).toBe('contentish');
    expect(screen.getByTestId('plain-content').getAttribute('data-renderer')).toBeNull();
  });
});
