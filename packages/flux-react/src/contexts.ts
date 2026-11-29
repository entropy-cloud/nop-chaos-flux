import { createContext, useContext } from 'react';
import type { Context } from 'react';
import type {
  ActionContextPicker,
  ActionScope,
  ComponentHandleRegistry,
  ImportFrame,
  FormRuntime,
  InstanceFrame,
  PageRuntime,
  StructuralLoopRenderContext,
  SurfaceRuntime,
  RenderNodeMeta,
  RendererMonitor,
  RendererRuntime,
  ScopeRef,
  ValidationScopeRuntime,
} from '@nop-chaos/flux-core';

export interface FormLayoutContextValue {
  mode?: 'normal' | 'horizontal' | 'inline';
  labelAlign?: 'top' | 'left' | 'right';
  labelWidth?: string | number;
  columnCount?: number;
  staticReadOnly?: boolean;
}

export const NO_VALIDATION_OWNER = Symbol('NO_VALIDATION_OWNER');
export type ValidationContextValue =
  | ValidationScopeRuntime
  | typeof NO_VALIDATION_OWNER
  | undefined;

export const RuntimeContext = createContext<RendererRuntime | null>(null);
export const RenderInstancePathContext = createContext<readonly InstanceFrame[] | undefined>(
  undefined,
);
export const ScopeContext = createContext<ScopeRef | null>(null);
export const ActionScopeContext = createContext<ActionScope | undefined>(undefined);
export const MonitorContext = createContext<RendererMonitor | undefined>(undefined);
export const ComponentRegistryContext = createContext<ComponentHandleRegistry | undefined>(
  undefined,
);
export const ImportFrameContext = createContext<ImportFrame | undefined>(undefined);
export const FormContext = createContext<FormRuntime | undefined>(undefined);
export const PickerRuntimeContext = createContext<ActionContextPicker | undefined>(undefined);
export const ValidationContext = createContext<ValidationContextValue>(undefined);
export const PageContext = createContext<PageRuntime | undefined>(undefined);
export const SurfaceContext = createContext<SurfaceRuntime | undefined>(undefined);
export const NodeMetaContext = createContext<RenderNodeMeta | null>(null);
export const ClassAliasesContext = createContext<Record<string, string> | undefined>(undefined);
export const StructuralLoopContext = createContext<StructuralLoopRenderContext | undefined>(
  undefined,
);
export const FormLayoutContext = createContext<FormLayoutContextValue | undefined>(undefined);

/**
 * mmr M4b (plan 2026-11-28-mmr-m4b-context-convergence-plan): single aggregate
 * read for the page-stable ambient channels (runtime / page / surfaceRuntime).
 * Members carry the nearest-boundary value via layered merge in
 * `PageAmbientProvider`; channels re-provided at renderer-node boundaries
 * (form, picker, validation scope) and the deep per-node channels
 * (instancePath, classAliases) deliberately stay granular.
 */
export interface PageAmbientContextsValue {
  runtime: RendererRuntime | undefined;
  page: PageRuntime | undefined;
  surfaceRuntime: SurfaceRuntime | undefined;
}

export const PageAmbientContext = createContext<PageAmbientContextsValue | null>(null);

export function useRequiredContext<T>(context: Context<T | null>, label: string): T {
  const value = useContext(context);

  if (!value) {
    throw new Error(`${label} is unavailable outside SchemaRenderer.`);
  }

  return value;
}
