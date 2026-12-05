import type { RendererDefinition, SchemaValue } from '@nop-chaos/flux-core';

export const formRenderer: RendererDefinition = {
  type: 'form',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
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

export const arrayInputRenderer: RendererDefinition = {
  type: 'array-input',
  validation: {
    kind: 'field',
    valueKind: 'array',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return undefined;
    },
  },
};

export const objectInputRenderer: RendererDefinition = {
  type: 'object-input',
  validation: {
    kind: 'field',
    valueKind: 'object',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

export const blockingInputRenderer: RendererDefinition = {
  type: 'blocking-input',
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return false;
    },
  },
};

export const childPrefixRenderer: RendererDefinition = {
  type: 'prefix-input',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validation: {
    kind: 'field',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix() {
      return 'items';
    },
  },
};

export const containerRenderer: RendererDefinition = {
  type: 'container',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  validation: {
    kind: 'container',
  },
};

export function createContainerBranch(depth: number, breadth: number, prefix: string): SchemaValue {
  if (depth === 0) {
    return {
      type: 'input-text',
      name: `${prefix}.value`,
    };
  }

  return {
    type: 'container',
    body: Array.from({ length: breadth }, (_, index) =>
      createContainerBranch(depth - 1, breadth, `${prefix}.${index}`),
    ),
  };
}

export const pageRendererCollector: RendererDefinition = {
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

export const containerWithoutCollect: RendererDefinition = {
  type: 'container',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

export const detailRenderer: RendererDefinition = {
  type: 'detail-view',
  slots: {
    content: {
      key: 'content',
      kind: 'region',
      regionKey: 'content',
    },
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
    ownerResolution: 'create-owner',
    childContractMode: 'summary-gate',
  },
};

export const nonFieldRenderer: RendererDefinition = {
  type: 'display',
  validation: {
    kind: 'container',
  },
};

export const nestedFormRenderer: RendererDefinition = {
  type: 'nested-form',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
  },
};
