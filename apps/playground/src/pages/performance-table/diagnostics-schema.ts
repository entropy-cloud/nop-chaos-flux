import type { SchemaInput } from '@nop-chaos/flux-core';

export type DiagnosticsProbeSlots = {
  tableTargetRowKey: string;
  tablePrevSiblingRowKey: string;
  tableNextSiblingRowKey: string;
  arrayTargetItemKey: string;
  arrayPrevSiblingItemKey: string;
  arrayNextSiblingItemKey: string;
};

export type DiagnosticsSchemaOptions = {
  diagnosticsEnabled?: boolean;
  probes?: DiagnosticsProbeSlots;
};

function equalsRecordId(rowKey: string): string {
  return '${$slot.record.id === "' + rowKey + '"}';
}

function equalsItemKey(itemKey: string): string {
  return '${$slot.value.itemKey === "' + itemKey + '"}';
}

export function createProfileCellProbes(options: DiagnosticsSchemaOptions): SchemaInput[] {
  const probes = options.probes;
  if (!options.diagnosticsEnabled || !probes) {
    return [];
  }

  return [
    {
      type: 'perf-render-probe',
      probeKey: 'table-target-row',
      testid: 'table-target-row-probe',
      trackedValue: '${$slot.record.username}',
      visible: equalsRecordId(probes.tableTargetRowKey),
    },
    {
      type: 'perf-render-probe',
      probeKey: 'table-prev-sibling-row',
      testid: 'table-prev-sibling-row-probe',
      trackedValue: '${$slot.record.username}',
      visible: equalsRecordId(probes.tablePrevSiblingRowKey),
    },
    {
      type: 'perf-render-probe',
      probeKey: 'table-next-sibling-row',
      testid: 'table-next-sibling-row-probe',
      trackedValue: '${$slot.record.username}',
      visible: equalsRecordId(probes.tableNextSiblingRowKey),
    },
  ];
}

export function createArrayDiagnosticsScenario(options: DiagnosticsSchemaOptions): SchemaInput | null {
  const probes = options.probes;
  if (!options.diagnosticsEnabled || !probes) {
    return null;
  }

  return {
    type: 'container',
    className: 'stack-sm border rounded-lg p-4',
    body: [
      { type: 'text', text: 'Diagnostics Array Scenario', className: 'font-semibold' },
      {
        type: 'text',
        text: 'Object-array locality gate for visible item rerender/remount behavior. Validation and writeback remain index-addressed.',
      },
      {
        type: 'form',
        name: 'perfDiagnosticsForm',
        data: { lineItems: '${lineItems}' },
        body: [
          {
            type: 'perf-form-runtime-probe',
          },
          {
            type: 'array-field',
            name: 'lineItems',
            itemKind: 'object',
            itemKey: 'itemKey',
            addable: false,
            removable: false,
            item: [
              {
                type: 'container',
                className: 'grid gap-3 md:grid-cols-3',
                body: [
                  {
                    type: 'container',
                    className: 'stack-xs',
                    body: [
                      {
                        type: 'perf-render-probe',
                        probeKey: 'array-target-item',
                        testid: 'array-target-item-probe',
                        trackedValue: '${$slot.value.qty}',
                        visible: equalsItemKey(probes.arrayTargetItemKey),
                      },
                      {
                        type: 'perf-render-probe',
                        probeKey: 'array-prev-sibling-item',
                        testid: 'array-prev-sibling-item-probe',
                        trackedValue: '${$slot.value.qty}',
                        visible: equalsItemKey(probes.arrayPrevSiblingItemKey),
                      },
                      {
                        type: 'perf-render-probe',
                        probeKey: 'array-next-sibling-item',
                        testid: 'array-next-sibling-item-probe',
                        trackedValue: '${$slot.value.qty}',
                        visible: equalsItemKey(probes.arrayNextSiblingItemKey),
                      },
                      { type: 'input-text', name: 'sku', label: 'SKU', readOnly: true },
                    ],
                  },
                  { type: 'input-number', name: 'qty', label: 'Qty' },
                  { type: 'textarea', name: 'note', label: 'Note', minRows: 2, maxRows: 3 },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

export function createDialogDiagnosticsScenario(options: DiagnosticsSchemaOptions): SchemaInput | null {
  if (!options.diagnosticsEnabled) {
    return null;
  }

  return {
    type: 'container',
    className: 'stack-sm border rounded-lg p-4',
    body: [
      { type: 'text', text: 'Diagnostics Dialog Scenario', className: 'font-semibold' },
      {
        type: 'text',
        text:
          'Dialog edit locality gate: while the dialog overlay is open, a page-scope write must refresh only its subscribers — the dialog interior and the page-level subscriber probe — across open, edit, and close, and never rerender or remount unrelated page content.',
      },
      {
        type: 'container',
        className: 'hstack-sm items-center',
        body: [
          {
            type: 'perf-render-probe',
            probeKey: 'dialog-page-subscriber',
            testid: 'dialog-page-subscriber-probe',
            trackedValue: '${perfState.dialogDraft}',
          },
          {
            type: 'perf-render-probe',
            probeKey: 'dialog-page-sibling',
            testid: 'dialog-page-sibling-probe',
            trackedValue: '${perfState.pagination.pageSize}',
          },
          {
            type: 'text',
            testid: 'perf-dialog-draft-text',
            text: 'Dialog draft: "${perfState.dialogDraft || "(empty)"}"',
          },
          {
            type: 'button',
            label: 'Open Locality Dialog',
            onClick: {
              action: 'setValue',
              args: { path: 'perfState.dialogOpen', value: true },
            },
          },
        ],
      },
      {
        type: 'dialog',
        id: 'perf-dialog-locality',
        title: 'Locality Dialog',
        open: '${perfState.dialogOpen}',
        body: [
          {
            type: 'container',
            className: 'stack-sm',
            body: [
              {
                type: 'perf-render-probe',
                probeKey: 'dialog-inside',
                testid: 'dialog-inside-probe',
                trackedValue: '${perfState.dialogDraft}',
              },
              {
                type: 'input-text',
                name: 'perfState.dialogDraft',
                label: 'Draft (scope mirror)',
                readOnly: true,
              },
              { type: 'text', text: 'Draft: "${perfState.dialogDraft || "(empty)"}"' },
            ],
          },
        ],
      },
    ],
  };
}

export function createVisibleToggleDiagnosticsScenario(options: DiagnosticsSchemaOptions): SchemaInput | null {
  if (!options.diagnosticsEnabled) {
    return null;
  }

  return {
    type: 'container',
    className: 'stack-sm border rounded-lg p-4',
    body: [
      { type: 'text', text: 'Diagnostics Visible Toggle Scenario', className: 'font-semibold' },
      {
        type: 'text',
        text:
          'Conditional-visibility locality gate: toggling a node visible expression must unmount and remount only the visibility owner subtree across hide, hidden-window writes, and reshow, and never rerender or remount unrelated page content.',
      },
      {
        type: 'container',
        className: 'hstack-sm items-center',
        body: [
          {
            type: 'perf-render-probe',
            probeKey: 'visible-target',
            testid: 'visible-target-probe',
            trackedValue: '${perfState.visibleDraft}',
            visible: '${perfState.visibleOn}',
          },
          {
            type: 'perf-render-probe',
            probeKey: 'visible-subscriber',
            testid: 'visible-subscriber-probe',
            trackedValue: '${perfState.visibleOn ? "shown" : "hidden"}',
          },
          {
            type: 'perf-render-probe',
            probeKey: 'visible-sibling',
            testid: 'visible-sibling-probe',
            trackedValue: '${perfState.pagination.pageSize}',
          },
          {
            type: 'text',
            testid: 'perf-visible-state-text',
            text: 'Visible: ${perfState.visibleOn ? "shown" : "hidden"} | Draft: "${perfState.visibleDraft || "(empty)"}"',
          },
        ],
      },
    ],
  };
}

export function createFieldEditDiagnosticsScenario(options: DiagnosticsSchemaOptions): SchemaInput | null {
  if (!options.diagnosticsEnabled) {
    return null;
  }

  return {
    type: 'container',
    className: 'stack-sm border rounded-lg p-4',
    body: [
      { type: 'text', text: 'Diagnostics Field Edit Scenario', className: 'font-semibold' },
      {
        type: 'text',
        text:
          'Page-level field edit locality gate: a user keystroke into a page-scope input must refresh only its field-local subscriber and never rerender or remount unrelated page content.',
      },
      {
        type: 'container',
        className: 'hstack-sm items-center',
        body: [
          {
            type: 'perf-render-probe',
            probeKey: 'field-edit-subscriber',
            testid: 'field-edit-subscriber-probe',
            trackedValue: '${perfState.fieldEditDraft}',
          },
          {
            type: 'perf-render-probe',
            probeKey: 'field-edit-sibling',
            testid: 'field-edit-sibling-probe',
            trackedValue: '${perfState.pagination.pageSize}',
          },
          {
            type: 'input-text',
            name: 'perfState.fieldEditDraft',
            label: 'Field Edit Draft',
          },
          {
            type: 'text',
            testid: 'perf-field-edit-echo-text',
            text: 'Echo: "${perfState.fieldEditDraft || "(empty)"}"',
          },
        ],
      },
    ],
  };
}
