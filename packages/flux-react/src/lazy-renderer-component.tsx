import { lazy, Suspense, type ReactNode, type ReactElement } from 'react';
import type { BaseSchema, RendererComponentProps, RendererResolvedProps } from '@nop-chaos/flux-core';
import { Spinner } from '@nop-chaos/ui';
import { SuspenseStabilityFallback } from './suspense-stability.js';
import { stampRendererRootElement } from '@nop-chaos/flux-react-bindings';

export interface LazyRendererOptions {
  fallback?: ReactNode;
  /**
   * FW-4 lazy plan: schema renderer type of the wrapped implementation.
   * Required for lazy-bound renderers so the universal `data-renderer` root
   * anchor still lands after the chunk resolves — the resolve-time
   * clone-stamp on the binding layer cannot reach through the Suspense
   * boundary, so the resolved component's output root is stamped here.
   */
  rendererType?: string;
}

const defaultFallback = (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '48px',
      padding: '12px',
    }}
  >
    <Spinner className="size-5" />
  </div>
);

export function createLazyRendererComponent<
  S extends BaseSchema = BaseSchema,
  P extends Record<string, unknown> = RendererResolvedProps<S>,
>(
  load: () => Promise<
    (props: RendererComponentProps<S, P>) => ReactElement | null
  >,
  options?: LazyRendererOptions,
): (props: RendererComponentProps<S, P>) => ReactElement | null {
  const LazyComp = lazy(() =>
    // Errors routed through error boundary — component load failure is caught by React error boundary
    load().then((comp) => ({
      default: options?.rendererType
        ? (innerProps: RendererComponentProps<S, P>) => {
            const output = comp(innerProps);
            return output ? stampRendererRootElement(output, options.rendererType!) : output;
          }
        : comp,
    })),
  );

  const fallback = options?.fallback ?? defaultFallback;

  return function LazyRendererComponent(
    props: RendererComponentProps<S, P>,
  ) {
    return (
      <Suspense fallback={<SuspenseStabilityFallback>{fallback}</SuspenseStabilityFallback>}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}
