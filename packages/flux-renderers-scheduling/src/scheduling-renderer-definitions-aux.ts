import type { Slot } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { Calendar } from './calendar/calendar.js';
import { BarcodeInputRenderer } from './barcode-input/barcode-input.js';
import {
  barcodeInputFieldRules,
  createBarcodeInputFieldValidation,
} from './barcode-input/barcode-input-schemas.js';

export const schedulingAuxRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'calendar',
      displayName: 'Calendar',
      category: 'scheduling',
      sourcePackage: '@nop-chaos/flux-renderers-scheduling',
      defaultSchema: { type: 'calendar', view: 'month' },

      // P1-MA9.2-001 (plan 748): capability declarations aligned with useImperativeHandle.
      componentCapabilityContracts: [
        { id: 'goNext', displayName: 'Next', description: 'Navigate to the next period.' },
        { id: 'goPrev', displayName: 'Previous', description: 'Navigate to the previous period.' },
        { id: 'goToday', displayName: 'Today', description: 'Navigate to today.' },
        {
          id: 'setView',
          displayName: 'Set View',
          description: 'Switch the calendar view (month/week/day).',
        },
        {
          id: 'scrollToDate',
          displayName: 'Scroll To Date',
          description: 'Scroll the calendar to the given date.',
        },
        {
          id: 'exportToPNG',
          displayName: 'Export PNG',
          description: 'Export the calendar as a PNG image.',
        },
        {
          id: 'exportToPrint',
          displayName: 'Export Print',
          description: 'Export the calendar for printing.',
        },
      ],
      slots: {
        view: {
          key: 'view',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['month', 'week', 'day'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'View',
            editorType: 'select',
            defaultValue: 'month',
          },
        },
        date: {
          key: 'date',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        events: {
          key: 'events',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        resources: {
          key: 'resources',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        firstDayOfWeek: {
          key: 'firstDayOfWeek',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 0 },
              { kind: 'literal', value: 1 },
            ],
          },
          authoring: {
            displayName: 'First Day Of Week',
            editorType: 'select',
            defaultValue: 0,
          },
        },
        monthShape: {
          key: 'monthShape',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['resource', 'grid'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Month Shape',
            editorType: 'select',
            defaultValue: 'resource',
          },
        },
        showWeekends: {
          key: 'showWeekends',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Show Weekends' },
        },
        maxConcurrent: {
          key: 'maxConcurrent',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        confirmOnDrop: {
          key: 'confirmOnDrop',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Confirm On Drop', defaultValue: false },
        },
        eventTemplate: {
          key: 'eventTemplate',
          kind: 'region',
          regionKey: 'eventTemplate',
        },
        loading: {
          key: 'loading',
          kind: 'region',
          regionKey: 'loading',
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        headerClassName: {
          key: 'headerClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        eventClassName: {
          key: 'eventClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        emptyClassName: {
          key: 'emptyClassName',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onEventClick: {
          key: 'onEventClick',
          kind: 'event',
        },
        onDateChange: {
          key: 'onDateChange',
          kind: 'event',
        },
        onDateSelect: {
          key: 'onDateSelect',
          kind: 'event',
        },
        onViewChange: {
          key: 'onViewChange',
          kind: 'event',
        },
        onEventChange: {
          key: 'onEventChange',
          kind: 'event',
        },
        onEventCreate: {
          key: 'onEventCreate',
          kind: 'event',
        },
        onBatchSchedule: {
          key: 'onBatchSchedule',
          kind: 'event',
        },
        onImport: {
          key: 'onImport',
          kind: 'event',
        },
        onImportError: {
          key: 'onImportError',
          kind: 'event',
        },
        onTimezoneChange: {
          key: 'onTimezoneChange',
          kind: 'event',
        },
        onGroupToggle: {
          key: 'onGroupToggle',
          kind: 'event',
        },
        showCrossDayLines: {
          key: 'showCrossDayLines',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Show Cross Day Lines' },
        },
        timezoneSelector: {
          key: 'timezoneSelector',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Timezone Selector' },
        },
        batchScheduling: {
          key: 'batchScheduling',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Batch Scheduling' },
        },
        'resources[].resources': {
          key: 'resources[].resources',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        'resources[].open': {
          key: 'resources[].open',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        viewOwnership: {
          key: 'viewOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'View Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        viewStatePath: {
          key: 'viewStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dateOwnership: {
          key: 'dateOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['local', 'controlled', 'scope'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Date Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        dateStatePath: {
          key: 'dateStatePath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        locale: {
          key: 'locale',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loadAction: {
          key: 'loadAction',
          kind: 'event',
        },
        print: {
          key: 'print',
          kind: 'reaction',
        },
        exportPNG: {
          key: 'exportPNG',
          kind: 'reaction',
        },
        importICal: {
          key: 'importICal',
          kind: 'reaction',
        },
        exportToICal: {
          key: 'exportToICal',
          kind: 'reaction',
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        onMount: {
          key: 'onMount',
          kind: 'event',
        },
        onUnmount: {
          key: 'onUnmount',
          kind: 'event',
        },
      },
    },
    Calendar,
  ),
  bindComponent(
    {
      type: 'barcode-input',
      displayName: 'Barcode Input',
      category: 'scheduling',
      // verified: sourcePackage aligns with scheduling package per B-CD-01
      sourcePackage: '@nop-chaos/flux-renderers-scheduling',
      defaultSchema: { type: 'barcode-input', name: 'barcode' },

      // P1-MA9.2-001 (plan 748): capability declarations aligned with barcode-input handle methods.
      componentCapabilityContracts: [
        { id: 'clear', displayName: 'Clear', description: 'Clear the current barcode value.' },
        {
          id: 'reset',
          displayName: 'Reset',
          description: 'Reset the scanner to its initial state.',
        },
        { id: 'focus', displayName: 'Focus', description: 'Focus the barcode input.' },
        {
          id: 'scanNow',
          displayName: 'Scan Now',
          description: 'Trigger an immediate barcode scan.',
        },
        { id: 'stopScan', displayName: 'Stop Scan', description: 'Stop the active barcode scan.' },
        {
          id: 'resetWasmPromise',
          displayName: 'Reset WASM',
          description: 'Reset the WASM barcode detector promise.',
        },
      ],
      slots: barcodeInputFieldRules,
      validation: createBarcodeInputFieldValidation(),
      wrap: false,
    },
    BarcodeInputRenderer,
  ),
];
