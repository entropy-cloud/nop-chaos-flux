import type { ActionScope } from './actions.js';
import type { CompiledSchema } from './node-identity.js';
import type { InstanceFrame, NodeInstance, TemplateNode } from './node-identity.js';
import type { ComponentHandleRegistryCore } from './component-handle-core.js';
import type { CompileSchemaOptions } from './renderer-compiler.js';
import type { SchemaInput, SchemaPath } from './schema.js';
import type { ScopeRef } from './scope.js';

export interface RenderFragmentOptions {
  bindings?: Record<string, unknown>;
  scope?: ScopeRef;
  instancePath?: readonly InstanceFrame[];
  scopeKey?: string;
  isolate?: boolean;
  pathSuffix?: string;
  actionScope?: ActionScope;
  componentRegistry?: ComponentHandleRegistryCore;
  ownerNodeInstance?: NodeInstance;
  /**
   * Extra compile options merged into the fragment's own compile call (e.g.
   * basePath adjustments or diagnostics policy for derived sub-schemas).
   * Derived carriers assembled from root-validated region templates may opt
   * out of the duplicate diagnostics pass: the root pass already validated
   * the subtree with full compile context (component target contracts,
   * symbol tables) that a region re-compile cannot see.
   */
  compileOptions?: CompileSchemaOptions;
}

export interface RenderRegionHandle<R = unknown> {
  key: string;
  templateNode: TemplateNode | readonly TemplateNode[] | null;
  params?: readonly string[];
  render(options?: {
    scope?: ScopeRef;
    bindings?: Record<string, unknown>;
    instancePath?: readonly InstanceFrame[];
    scopeKey?: string;
    isolate?: boolean;
    pathSuffix?: string;
    actionScope?: ActionScope;
    componentRegistry?: ComponentHandleRegistryCore;
    ownerNodeInstance?: NodeInstance;
  }): R;
}

export type RenderNodeInput =
  | SchemaInput
  | TemplateNode
  | readonly TemplateNode[]
  | CompiledSchema
  | null
  | undefined;

export interface RenderNodeMeta {
  id: string;
  path: SchemaPath;
  type: string;
  cid?: number;
  templateNode: TemplateNode;
  node: NodeInstance;
}
