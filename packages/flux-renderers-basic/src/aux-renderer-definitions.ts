import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { DynamicRenderer } from './dynamic-renderer.js';
import { ReactionRenderer } from './reaction.js';
import { ScopeDebugRenderer } from './scope-debug.js';
import type { ScopeDebugSchema } from './schemas.js';

/**
 * Auxiliary basic-package definitions (scope-debug / dynamic-renderer /
 * reaction) — extracted from `basic-renderer-definitions.ts` when the
 * slots-Record migration outgrew the 710-line lint ceiling (M1b Phase 2).
 */
export const auxRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'scope-debug',
      displayName: 'Scope Debug',
      category: 'advanced',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'scope-debug', title: 'Scope Debug', defaultExpand: false },
      slots: {
        defaultExpand: { key: 'defaultExpand', kind: 'prop', shape: { kind: 'unknown' } },
        dataPaths: { key: 'dataPaths', kind: 'prop', shape: { kind: 'unknown' } },
      } satisfies Record<SlotKey<ScopeDebugSchema>, Slot>,
      genericSlots: {
        title: { key: 'title', kind: 'prop', shape: { kind: 'unknown' } },
      },
    },
    ScopeDebugRenderer,
  ),
  bindComponent(
    {
      type: 'dynamic-renderer',
      displayName: 'Dynamic Renderer',
      category: 'advanced',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'dynamic-renderer', autoLoad: true },
      schemaValidator({ schema, emit }) {
        const loadAction = schema.loadAction;
        if (loadAction === undefined) {
          return;
        }

        if (!loadAction || typeof loadAction !== 'object' || Array.isArray(loadAction)) {
          emit({
            code: 'invalid-action-shape',
            path: '/loadAction',
            message: 'Action entries must be objects.',
          });
          return;
        }

        const action = loadAction as Record<string, unknown>;
        if (typeof action.action !== 'string' || action.action.length === 0) {
          emit({
            code: 'invalid-action-shape',
            path: '/loadAction/action',
            message: 'Action objects require a non-empty action field.',
          });
        }

        if (
          action.args !== undefined &&
          (!action.args || typeof action.args !== 'object' || Array.isArray(action.args))
        ) {
          emit({
            code: 'invalid-action-shape',
            path: '/loadAction/args',
            message: 'Action args must be an object when provided.',
          });
        }
      },
      componentCapabilityContracts: [
        {
          id: 'refresh',
          displayName: 'Refresh',
          description:
            'Re-evaluate loadAction and reload the dynamic schema. Aborts any in-flight request and returns {ok:true} on success or {ok:false, error} when loadAction is missing or evaluation throws.',
        },
      ],
      slots: {
        loadAction: { key: 'loadAction', kind: 'prop', shape: { kind: 'unknown' } },
        autoLoad: { key: 'autoLoad', kind: 'prop', shape: { kind: 'boolean' } },
        body: { key: 'body', kind: 'region', regionKey: 'body' },
      },
    },
    DynamicRenderer,
  ),
  bindComponent(
    {
      type: 'reaction',
      displayName: 'Reaction',
      category: 'logic',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'reaction', watch: '', actions: [] },
      compilation: {
        artifacts: ['reaction'],
      },
      slots: {
        watch: { key: 'watch', kind: 'prop', shape: { kind: 'unknown' } },
        dependsOn: { key: 'dependsOn', kind: 'prop', shape: { kind: 'unknown' } },
        immediate: { key: 'immediate', kind: 'prop', shape: { kind: 'unknown' } },
        debounce: { key: 'debounce', kind: 'prop', shape: { kind: 'unknown' } },
        once: { key: 'once', kind: 'prop', shape: { kind: 'unknown' } },
        actions: { key: 'actions', kind: 'prop', shape: { kind: 'unknown' } },
      },
      genericSlots: {
        when: { key: 'when', kind: 'prop', shape: { kind: 'unknown' } },
      },
    },
    ReactionRenderer,
  ),
];
