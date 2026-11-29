import React from 'react';
import type {
  ActionScope,
  ComponentHandleRegistry,
  NodeInstance,
  RenderNodeInput,
  ScopeRef,
  SurfaceRuntime,
  TemplateNode,
  ValidationScopeRuntime,
} from '@nop-chaos/flux-core';
import { getIn, isSchema, isSchemaArray, isTemplateNode, shallowEqual } from '@nop-chaos/flux-core';
import {
  ActionScopeContext,
  ComponentRegistryContext,
  ScopeContext,
  SurfaceContext,
  ValidationContext,
} from './contexts.js';
import { RenderNodes } from './render-nodes.js';
import { PageAmbientProvider } from './page-ambient-provider.js';
import { useSyncExternalStoreWithSelector } from './use-sync-external-store-with-selector.js';

export interface SurfaceRenderContext {
  scope: ScopeRef;
  validationOwner?: ValidationScopeRuntime;
  actionScope?: ActionScope;
  componentRegistry?: ComponentHandleRegistry;
  ownerNodeInstance?: NodeInstance;
  surfaceRuntime?: SurfaceRuntime;
}

function isTemplateNodeArray(input: unknown): input is TemplateNode[] {
  return Array.isArray(input) && input.every((item) => isTemplateNode(item));
}

export function useSurfaceScopeSnapshot(scope: ScopeRef, paths?: string[]) {
  return useSyncExternalStoreWithSelector(
    scope.store?.subscribe ?? (() => () => undefined),
    () => scope.readVisible(),
    () => scope.readVisible(),
    (state: unknown) => {
      if (!paths || paths.length === 0) {
        return state;
      }
      const record = state as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      for (const p of paths) {
        result[p] = getIn(record, p);
      }
      return result;
    },
    (a: unknown, b: unknown) => {
      if (!paths || paths.length === 0) {
        return Object.is(a, b);
      }
      return shallowEqual(a, b);
    },
  );
}

export function SurfaceScopeProviders(props: React.PropsWithChildren<SurfaceRenderContext>) {
  return (
    <ActionScopeContext value={props.actionScope}>
      <ComponentRegistryContext value={props.componentRegistry}>
        <ScopeContext value={props.scope}>
          <SurfaceContext value={props.surfaceRuntime}>
            <ValidationContext value={props.validationOwner}>
              <PageAmbientProvider surfaceRuntime={props.surfaceRuntime}>
                {props.children}
              </PageAmbientProvider>
            </ValidationContext>
          </SurfaceContext>
        </ScopeContext>
      </ComponentRegistryContext>
    </ActionScopeContext>
  );
}

export function renderSurfaceNode(node: unknown, context: SurfaceRenderContext): React.ReactNode {
  if (node == null) {
    return null;
  }

  if (typeof node === 'string') {
    return node;
  }

  if (
    isTemplateNode(node) ||
    isTemplateNodeArray(node) ||
    isSchema(node) ||
    isSchemaArray(node as unknown[])
  ) {
    return (
      <RenderNodes
        input={node as unknown as RenderNodeInput}
        options={{
          scope: context.scope,
          actionScope: context.actionScope,
          componentRegistry: context.componentRegistry,
          ownerNodeInstance: context.ownerNodeInstance,
        }}
      />
    );
  }

  return null;
}
