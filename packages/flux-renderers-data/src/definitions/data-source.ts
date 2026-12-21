import type { RendererDefinition } from '@nop-chaos/flux-core';
import { DataSourceRenderer } from '../data-source-renderer.js';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';

const dataSourceRendererDefinition: RendererDefinition = {
      unknownPropPolicy: 'closed',

      type: 'data-source',
      displayName: 'Data Source',
      category: 'logic',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      compilation: {
        artifacts: ['data-source'],
      },
      componentCapabilityContracts: [
        {
          id: 'refresh',
          displayName: 'Refresh',
          description:
            'Trigger a manual refresh. The ActionResult carries `skipped` (boolean) in `data`, reflecting whether the sendOn gate suppressed the request.',
        },
        {
          id: 'cancel',
          displayName: 'Cancel',
          description:
            'Cancel any in-flight request and stop the controller. No-op when no request is active.',
        },
        {
          id: 'start',
          displayName: 'Start',
          description:
            'Start (or resume) the controller. Idempotent: no-op when already started. Used by polling orchestrators (e.g. crud `polling.enabled`) to resume upstream data-source polling.',
        },
      ],
      slots: {
        action: {
          key: 'action',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        args: {
          key: 'args',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        formula: {
          key: 'formula',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        sendOn: {
          key: 'sendOn',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Send On',
            description:
              'Raw boolean expression (no `${}`). When falsy or evaluation throws, the request is skipped.',
            editorType: 'expression',
          },
        },
        initFetch: {
          key: 'initFetch',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Init Fetch',
            description:
              'Whether to automatically fetch on mount. Defaults to true; set to false to require an explicit refresh.',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        interval: {
          key: 'interval',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        stopWhen: {
          key: 'stopWhen',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        silent: {
          key: 'silent',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        mergeToScope: {
          key: 'mergeToScope',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        mergeStrategy: {
          key: 'mergeStrategy',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        mergeKey: {
          key: 'mergeKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dependsOn: {
          key: 'dependsOn',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        initialData: {
          key: 'initialData',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        resultMapping: {
          key: 'resultMapping',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        control: {
          key: 'control',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        retry: {
          key: 'retry',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onSuccess: {
          key: 'onSuccess',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'On Success',
            description:
              'Lifecycle action compiled into the data-source artifact and dispatched by the controller after a successful fetch. Evaluation bindings: ${data}, ${dataUpdatedAt}.',
          },
        },
        onError: {
          key: 'onError',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'On Error',
            description:
              'Lifecycle action compiled into the data-source artifact and dispatched by the controller after a failed fetch. Evaluation bindings: ${error}, ${failureCount}.',
          },
        },
      },
      genericSlots: {
        name: {
          key: 'name',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
};

export const dataSourceRendererBinding: RendererBinding = bindComponent(
  dataSourceRendererDefinition,
  DataSourceRenderer,
);
