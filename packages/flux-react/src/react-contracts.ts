import type { ReactElement } from 'react';
import type {
  BaseSchema,
  RenderRegionHandle as CoreRenderRegionHandle,
  RendererComponentProps,
  RendererDefinition as CoreRendererDefinition,
  RendererHelpers as CoreRendererHelpers,
  RendererRenderOutput,
  RendererResolvedProps,
  SchemaRendererProps,
  StructuralLoopRenderContext as CoreStructuralLoopRenderContext,
} from '@nop-chaos/flux-core';

export type RendererHelpers = CoreRendererHelpers;
export type RenderOutput = ReactElement | null;
export type RenderRegionHandle = CoreRenderRegionHandle<RenderOutput>;
export type StructuralLoopRenderContext = CoreStructuralLoopRenderContext;

type BivariantRendererComponent<
  S extends BaseSchema = BaseSchema,
  P extends Record<string, unknown> = RendererResolvedProps<S>,
> = {
  bivarianceHack(props: RendererComponentProps<S, P>): RendererRenderOutput;
}['bivarianceHack'];

/**
 * The React declaration of a renderer: receives the full
 * `RendererComponentProps` channel bag (props/regions/events/reactions/helpers)
 * and returns `RendererRenderOutput` (React-agnostic renderable output). This
 * is the only React-aware layer. The bivariance hack mirrors core's former
 * `BivariantCallback` registration invariant so plain function components
 * (and the many renderers typed to return `RendererRenderOutput`) assign
 * without casts.
 */
export type RendererComponent<
  S extends BaseSchema = BaseSchema,
  P extends Record<string, unknown> = RendererResolvedProps<S>,
> = BivariantRendererComponent<S, P>;

/**
 * Pairs a React-agnostic `RendererDefinition` with its component. The
 * definition comes from core and carries the JSON semantics; the binding adds
 * the only thing core cannot know about — how to render.
 *
 * M1a (plan 2026-11-22-mmr-m1a-metamodel-core-plan) merged the former
 * `RegisteredRendererDefinition` / flux-react `RendererDefinition` /
 * `reactComponent` trio into this pair.
 */
export interface RendererBinding<
  S extends BaseSchema = BaseSchema,
  P extends Record<string, unknown> = RendererResolvedProps<S>,
> {
  definition: CoreRendererDefinition<S>;
  component: RendererComponent<S, P>;
}

export type SchemaRendererComponent = (props: SchemaRendererProps) => ReactElement | null;
