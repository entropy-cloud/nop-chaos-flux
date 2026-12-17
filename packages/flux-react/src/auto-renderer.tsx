import React from 'react';
import type {
  BaseSchema,
  RendererComponentProps,
  RendererResolvedProps,
} from '@nop-chaos/flux-core';

/**
 * Independent factory (M1a Phase 2): bridges a plain React component into the
 * renderer-component contract by forwarding resolved props, wired events, and
 * the anchor/debug props. Definition/component pairing and root stamping live
 * in `@nop-chaos/flux-react-bindings` (`renderer-binding.ts`) — this factory
 * only builds the bridging component.
 */
export function createAutoRendererComponent<
  S extends BaseSchema = BaseSchema,
  P extends Record<string, unknown> = RendererResolvedProps<S>,
>(
  ReactComponent: React.ComponentType<Readonly<P>>,
  options?: { rendererType?: string },
): (props: RendererComponentProps<S, P>) => React.ReactElement | null {
  return function AutoRenderer(props: RendererComponentProps<S, P>) {
    const uiProps: Record<string, unknown> = { ...props.props };

    for (const [key, handler] of Object.entries(props.events)) {
      if (handler) {
        uiProps[key] = (event: unknown) => handler(event);
      }
    }

    return React.createElement(ReactComponent, {
      ...(uiProps as P),
      disabled: props.props.disabled,
      className: props.props.className,
      'data-testid': props.props.testid || undefined,
      'data-cid': props.props.cid || undefined,
      'data-renderer': options?.rendererType || undefined,
    } as P);
  };
}
