import React, { useMemo } from 'react';
import type {
  ActionScope,
  ComponentHandleRegistry,
  ImportFrame,
  NodeInstance,
  ScopeRef,
  TemplateNode,
} from '@nop-chaos/flux-core';
import {
  ActionScopeContext,
  ClassAliasesContext,
  ComponentRegistryContext,
  ImportFrameContext,
  NodeMetaContext,
  ScopeContext,
} from './contexts.js';

type TemplateNodeWithProviderPlan = TemplateNode & {
  providerPlan?: {
    actionScope: boolean;
    componentRegistry: boolean;
    classAliases: boolean;
  };
  providerWrap?: (
    wrapProvider: (kind: string, value: unknown, children: unknown) => unknown,
    values: Record<string, unknown>,
    children: unknown,
  ) => unknown;
};

export function NodeRendererProviders(
  props: React.PropsWithChildren<{
    templateNode: TemplateNode;
    nodeInstance: NodeInstance;
    actionScope?: ActionScope;
    provideActionScope?: boolean;
    componentRegistry?: ComponentHandleRegistry;
    importFrame?: ImportFrame;
    scope: ScopeRef;
    classAliases?: Record<string, string>;
  }>,
) {
  const providerWrap = (props.templateNode as TemplateNodeWithProviderPlan).providerWrap;
  const wrappedChildren = providerWrap
    ? providerWrap(
        (kind, value, nestedChildren) => {
          if (kind === 'actionScope') {
            return (
              <ActionScopeContext value={value as ActionScope | undefined}>
                {nestedChildren as React.ReactNode}
              </ActionScopeContext>
            );
          }

          if (kind === 'componentRegistry') {
            return (
              <ComponentRegistryContext
                value={value as ComponentHandleRegistry | undefined}
              >
                {nestedChildren as React.ReactNode}
              </ComponentRegistryContext>
            );
          }

          if (kind === 'classAliases') {
            return (
              <ClassAliasesContext value={value as Record<string, string> | undefined}>
                {nestedChildren as React.ReactNode}
              </ClassAliasesContext>
            );
          }

          return nestedChildren;
        },
        {
          actionScope: props.actionScope,
          componentRegistry: props.componentRegistry,
          classAliases: props.classAliases,
        },
        props.children,
      )
    : props.children;

  const children = props.provideActionScope ? (
    <ActionScopeContext value={props.actionScope}>
      {wrappedChildren as React.ReactNode}
    </ActionScopeContext>
  ) : (
    wrappedChildren
  );

  return (
    <NodeMetaContext
      value={useMemo(
        () => ({
          id: props.templateNode.id,
          path: props.templateNode.templatePath,
          type: props.templateNode.rendererType,
          cid: props.nodeInstance.cid,
          templateNode: props.templateNode,
          node: props.nodeInstance,
        }),
        [props.templateNode, props.nodeInstance],
      )}
    >
      <ImportFrameContext value={props.importFrame}>
        <ComponentRegistryContext value={props.componentRegistry}>
          <ScopeContext value={props.scope}>
            {children as React.ReactNode}
          </ScopeContext>
        </ComponentRegistryContext>
      </ImportFrameContext>
    </NodeMetaContext>
  );
}
