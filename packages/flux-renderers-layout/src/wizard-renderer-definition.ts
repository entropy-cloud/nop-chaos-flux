import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { WizardRenderer } from './wizard-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { WizardSchema } from './schemas.js';
// RM-4 (plan 606) sibling-extraction precedent (process-display-definitions /
// resizable-renderer-definition): the wizard definition's absorbed contracts
// pushed `layout-renderer-definitions.ts` past the 710-line lint ceiling.
export const wizardRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'wizard',
  displayName: 'Wizard',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-layout',
  slots: {
    steps: {
      key: 'steps',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            title: {
              kind: 'region',
              regionKey: 'titleRegionKey',
              params: ['step', 'index', 'key'],
              isolate: false,
            },
            description: {
              kind: 'region',
              regionKey: 'descriptionRegionKey',
              params: ['step', 'index', 'key'],
              isolate: false,
            },
            body: {
              kind: 'region',
              regionKey: 'bodyRegionKey',
              params: ['step', 'index', 'key'],
              isolate: false,
            },
            actions: {
              kind: 'region',
              regionKey: 'actionsRegionKey',
              params: ['step', 'index', 'key'],
              isolate: false,
            },
            disabled: 'literal',
            beforeEnter: 'event',
            beforeLeave: 'event',
          },
        },
      },
      authoring: {
        displayName: 'Steps',
        description:
          'Renderer-owned structured step list. Declaration order = navigation order. Each step carries title/body/actions regions + visible/disabled flags.',
        editorType: 'object-array',
      },
    },
    value: {
      key: 'value',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      authoring: {
        displayName: 'Value',
        description:
          'Initial step key or index (0-based index when numeric and no matching key). Seed only — step navigation is local controlled state (non-reactive to runtime value changes).',
        editorType: 'expression',
      },
    },
    defaultValue: {
      key: 'defaultValue',
      kind: 'prop',
      shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      authoring: {
        displayName: 'Default Value',
        description: 'Initial current step when value is not provided. Seed only (non-reactive).',
        editorType: 'expression',
      },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Status Path',
        description:
          'Publishes a read-only wizard summary: { currentStepKey, currentStepIndex, stepCount, canGoNext, canGoPrev, committing, validating, lastCommitStatus, stepError? }. Interaction state and lifecycle state are kept separate per design §6.',
        editorType: 'expression',
      },
    },
    mode: {
      key: 'mode',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'vertical' },
          { kind: 'literal', value: 'horizontal' },
        ],
      },
      authoring: {
        displayName: 'Mode',
        description: 'Layout orientation of the step indicator. Defaults to horizontal.',
        editorType: 'select',
        defaultValue: 'horizontal',
      },
    },
    linear: {
      key: 'linear',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Linear',
        description:
          'Default true. When true, uncommitted steps cannot be jumped to unless allowStepJump is set.',
        editorType: 'switch',
        defaultValue: true,
      },
    },
    allowStepJump: {
      key: 'allowStepJump',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Allow Step Jump',
        description: 'Allow non-linear step jumping even when linear=true.',
        editorType: 'switch',
        defaultValue: false,
      },
    },
    mountOnEnter: {
      key: 'mountOnEnter',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Mount On Enter',
        description:
          'Mount step body on first enter (keep mounted after). Defaults to true: visited steps stay mounted (back preserves values) unless unmountOnExit opts out.',
        editorType: 'switch',
        defaultValue: true,
      },
    },
    unmountOnExit: {
      key: 'unmountOnExit',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Unmount On Exit',
        description: 'Unmount step body when it exits.',
        editorType: 'switch',
        defaultValue: false,
      },
    },
    actionFinishLabel: {
      key: 'actionFinishLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    actionNextLabel: {
      key: 'actionNextLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    actionPrevLabel: {
      key: 'actionPrevLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    onChange: {
      key: 'onChange',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentStepKey: { kind: 'unknown' },
          currentStepIndex: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'On Change',
        description:
          'Navigation event (interaction layer). Dispatched when currentStepIndex changes via Next/Prev/step-click. Payload: { currentStepKey, currentStepIndex }.',
      },
    },
    onStepCommit: {
      key: 'onStepCommit',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentStepKey: { kind: 'unknown' },
          currentStepIndex: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'On Step Commit',
        description:
          'Semantic step-commit event (lifecycle layer). Dispatched when Next is clicked, BEFORE advancing. May validate or submit; failures surface as lastCommitStatus=error and prevent advancement.',
      },
    },
    onComplete: {
      key: 'onComplete',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentStepKey: { kind: 'unknown' },
          currentStepIndex: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'On Complete',
        description:
          'Lifecycle event dispatched when the final step is committed successfully. Payload: { currentStepKey, currentStepIndex }.',
      },
    },
    onStepError: {
      key: 'onStepError',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          currentStepKey: { kind: 'unknown' },
          currentStepIndex: { kind: 'number' },
          reason: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'On Step Error',
        description:
          'Lifecycle event dispatched when step commit fails or throws. Payload: { currentStepKey, currentStepIndex, reason, error? }.',
      },
    },
  } satisfies Record<SlotKey<WizardSchema>, Slot>,
};

export const wizardRendererBinding: RendererBinding = bindComponent(
  wizardRendererDefinition,
  WizardRenderer,
);
