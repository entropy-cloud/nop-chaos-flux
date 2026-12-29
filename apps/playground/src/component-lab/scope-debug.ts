import type { BaseSchema, RendererRegistry } from '@nop-chaos/flux-core';

export const COMPONENT_LAB_SCOPE_DEBUG_RENDERER_ID = 'scope-debug';

export function createScopeDebugNode(title: string): BaseSchema {
  return {
    type: COMPONENT_LAB_SCOPE_DEBUG_RENDERER_ID,
    title,
    defaultExpand: true,
    testid: `scope-debug-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  } as BaseSchema;
}

/**
 * Whether the renderer type accepts a top-level `body` region. Only inject the
 * scope-debug node into schemas whose definition actually declares a `body`
 * region slot — blind attachment produces `unknown-property /body` schema
 * warnings on renderers like kanban/table/button (closed prop model).
 */
export function supportsTopLevelBody(schema: BaseSchema, registry?: RendererRegistry): boolean {
  if (!registry) return true;
  const definition = registry.get(schema.type);
  if (!definition) return true;
  return definition.slots?.body?.kind === 'region';
}

export function attachScopeDebugToSchema(
  schema: BaseSchema,
  title: string,
  registry?: RendererRegistry,
): BaseSchema {
  if (schema.type === 'form') {
    const formBody = Array.isArray((schema as { body?: BaseSchema[] }).body)
      ? [...((schema as { body?: BaseSchema[] }).body ?? [])]
      : [];

    return {
      ...schema,
      body: [...formBody, createScopeDebugNode(title)],
    } as BaseSchema;
  }

  const pageBody = Array.isArray((schema as { body?: BaseSchema[] }).body)
    ? [...((schema as { body?: BaseSchema[] }).body ?? [])]
    : [];

  const firstFormIndex = pageBody.findIndex((node) => node?.type === 'form');

  if (firstFormIndex >= 0) {
    const targetForm = pageBody[firstFormIndex] as BaseSchema & { body?: BaseSchema[] };
    const targetFormBody = Array.isArray(targetForm.body) ? [...targetForm.body] : [];

    pageBody[firstFormIndex] = {
      ...targetForm,
      body: [...targetFormBody, createScopeDebugNode(title)],
    };

    return {
      ...schema,
      body: pageBody,
    } as BaseSchema;
  }

  const body = Array.isArray((schema as { body?: BaseSchema[] }).body)
    ? [...((schema as { body?: BaseSchema[] }).body ?? [])]
    : [];

  if (!supportsTopLevelBody(schema, registry)) {
    return schema;
  }

  return {
    ...schema,
    body: [...body, createScopeDebugNode(title)],
  } as BaseSchema;
}
