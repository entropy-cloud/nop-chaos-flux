import type { RendererDefinition, RendererEnv } from '@nop-chaos/flux-core';

export function compiledRule(rule: any, path: string, index = 0) {
  return {
    id: `${path}#${index}:${rule.kind}`,
    rule,
    dependencyPaths:
      rule.kind === 'equalsField' ||
      rule.kind === 'notEqualsField' ||
      rule.kind === 'requiredWhen' ||
      rule.kind === 'requiredUnless'
        ? [rule.path]
        : [],
  };
}

export const textRenderer: RendererDefinition = {
  type: 'text',
};

export const pageRenderer: RendererDefinition = {
  type: 'page',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validationDefaults: {
    collectDescendantValidation: true,
  },
};

export const cardRenderer: RendererDefinition = {
  type: 'card',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'region',
      regionKey: 'title',
      valueFallback: true,
    },
  },
};

export const actionButtonRenderer: RendererDefinition = {
  type: 'action-button',
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

export const importHostRenderer: RendererDefinition = {
  type: 'import-host',
};

export const formRenderer: RendererDefinition = {
  type: 'form',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    actions: {
      key: 'actions',
      kind: 'region',
      regionKey: 'actions',
    },
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
  },
  validationDefaults: {
    defaultChildContractMode: 'ignore',
  },
};

export const inputRenderer: RendererDefinition = {
  type: 'input-text',
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

export const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};
