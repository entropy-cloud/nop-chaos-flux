import type {
  CapabilityPublicationAttribution,
  ValueShape,
  HostCapabilityContract,
  HostCapabilityProjectionManifest,
  HostProjectionContract,
  RendererHostContract,
} from '@nop-chaos/flux-core';

const metadataBagShape: ValueShape = {
  kind: 'object',
  fields: {},
  description: 'Report designer metadata bag.',
  unknownKeys: 'allow',
};

const selectionTargetShape: ValueShape = {
  kind: 'union',
  anyOf: [
    { kind: 'null' },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'workbook' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'sheet' },
        sheetId: { kind: 'string' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'row' },
        sheetId: { kind: 'string' },
        row: { kind: 'number' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'column' },
        sheetId: { kind: 'string' },
        col: { kind: 'number' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'cell' },
        cell: {
          kind: 'object',
          fields: {
            sheetId: { kind: 'string' },
            address: { kind: 'string' },
            row: { kind: 'number' },
            col: { kind: 'number' },
          },
        },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'range' },
        range: {
          kind: 'object',
          fields: {
            sheetId: { kind: 'string' },
            startRow: { kind: 'number' },
            startCol: { kind: 'number' },
            endRow: { kind: 'number' },
            endCol: { kind: 'number' },
          },
        },
      },
    },
  ],
};

const spreadsheetSelectionShape: ValueShape = {
  kind: 'union',
  anyOf: [
    { kind: 'null' },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'sheet' },
        sheetId: { kind: 'string' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'row' },
        sheetId: { kind: 'string' },
        rows: { kind: 'array', item: { kind: 'number' } },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'column' },
        sheetId: { kind: 'string' },
        columns: { kind: 'array', item: { kind: 'number' } },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'cell' },
        sheetId: { kind: 'string' },
        address: { kind: 'string' },
        row: { kind: 'number' },
        col: { kind: 'number' },
      },
    },
    {
      kind: 'object',
      fields: {
        kind: { kind: 'literal', value: 'range' },
        sheetId: { kind: 'string' },
        startRow: { kind: 'number' },
        startCol: { kind: 'number' },
        endRow: { kind: 'number' },
        endCol: { kind: 'number' },
      },
    },
  ],
};

const fieldDragPayloadShape: ValueShape = {
  kind: 'object',
  fields: {
    type: { kind: 'string' },
    sourceId: { kind: 'string' },
    fieldId: { kind: 'string' },
    data: { kind: 'object', fields: {} },
  },
};

const cellOrRangeTargetShape: ValueShape = {
  kind: 'union',
  anyOf: selectionTargetShape.anyOf.filter(
    (variant) =>
      variant.kind === 'object' &&
      (variant.fields.kind.kind !== 'literal' ||
        variant.fields.kind.value === 'cell' ||
        variant.fields.kind.value === 'range'),
  ),
};

const reportDesignerResultEnvelopeShape: ValueShape = {
  kind: 'object',
  fields: {
    ok: { kind: 'boolean' },
    cancelled: { kind: 'boolean' },
    changed: { kind: 'boolean' },
    error: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'string' }] },
    data: { kind: 'unknown' },
  },
  optional: ['cancelled', 'changed', 'error', 'data'],
  description: 'Discriminated envelope for report-designer action results.',
};

const previewResultEnvelopeShape: ValueShape = {
  kind: 'object',
  fields: {
    ok: { kind: 'boolean' },
    cancelled: { kind: 'boolean' },
    changed: { kind: 'boolean' },
    error: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'string' }] },
    data: {
      kind: 'union',
      anyOf: [
        { kind: 'null' },
        {
          kind: 'object',
          fields: {
            mode: { kind: 'string' },
            output: { kind: 'unknown' },
          },
          optional: ['output'],
        },
      ],
    },
  },
  optional: ['cancelled', 'changed', 'error', 'data'],
  description: 'Discriminated envelope for report-designer:preview results.',
};

const exportTemplateResultEnvelopeShape: ValueShape = {
  kind: 'object',
  fields: {
    ok: { kind: 'boolean' },
    cancelled: { kind: 'boolean' },
    changed: { kind: 'boolean' },
    error: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'string' }] },
    data: {
      kind: 'union',
      anyOf: [
        { kind: 'null' },
        {
          kind: 'object',
          fields: {
            format: { kind: 'string' },
            content: { kind: 'unknown' },
          },
          optional: ['content'],
        },
      ],
    },
  },
  optional: ['cancelled', 'changed', 'error', 'data'],
  description: 'Discriminated envelope for report-designer:exportTemplate results.',
};

const fieldSourcesShape: ValueShape = {
  kind: 'array',
  item: {
    kind: 'object',
    fields: {
      id: { kind: 'string' },
      label: { kind: 'string' },
      groups: { kind: 'array', item: { kind: 'object', fields: {} } },
    },
  },
};

const inspectorShape: ValueShape = {
  kind: 'object',
  fields: {
    open: { kind: 'boolean' },
    mode: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'null' }] },
    resolvedSchema: { kind: 'unknown' },
    loading: { kind: 'boolean' },
    error: { kind: 'unknown' },
  },
  optional: ['mode', 'resolvedSchema', 'error'],
};

const previewShape: ValueShape = {
  kind: 'object',
  fields: {
    running: { kind: 'boolean' },
    mode: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'null' }] },
    lastResult: { kind: 'unknown' },
  },
  optional: ['mode', 'lastResult'],
};

const runtimeShape: ValueShape = {
  kind: 'object',
  fields: {
    canUndo: { kind: 'boolean' },
    canRedo: { kind: 'boolean' },
    previewRunning: { kind: 'boolean' },
    previewMode: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'null' }] },
    dirty: { kind: 'boolean' },
  },
  optional: ['previewMode'],
};

const spreadsheetShape: ValueShape = {
  kind: 'object',
  fields: {
    workbook: { kind: 'object', fields: {} },
    activeSheet: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
    selection: spreadsheetSelectionShape,
    activeCell: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
    activeRange: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
    runtime: {
      kind: 'object',
      fields: {
        canUndo: { kind: 'boolean' },
        canRedo: { kind: 'boolean' },
        readonly: { kind: 'boolean' },
        dirty: { kind: 'boolean' },
        zoom: { kind: 'number' },
      },
    },
  },
};

const reportDesignerProjection: HostProjectionContract = {
  fields: {
    designer: {
      schema: {
        kind: 'object',
        fields: {
          kind: { kind: 'string' },
          dirty: { kind: 'boolean' },
          documentId: { kind: 'string' },
          documentName: { kind: 'string' },
          selectionTarget: selectionTargetShape,
          selectionKind: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'null' }] },
          inspector: inspectorShape,
          inspectorPanels: {
            kind: 'union',
            anyOf: [{ kind: 'unknown' }, { kind: 'null' }],
          },
          fieldDrag: { kind: 'object', fields: {} },
          preview: previewShape,
          activeMeta: { kind: 'unknown' },
          canUndo: { kind: 'boolean' },
          canRedo: { kind: 'boolean' },
          fieldSources: fieldSourcesShape,
          fieldSourceCount: { kind: 'number' },
          fieldCount: { kind: 'number' },
        },
        optional: ['selectionTarget', 'selectionKind', 'activeMeta', 'inspectorPanels'],
      },
      description: 'Primary report-designer host projection.',
    },
    runtime: {
      schema: runtimeShape,
      description: 'Readonly report-designer runtime summary.',
    },
    spreadsheet: {
      schema: {
        kind: 'union',
        anyOf: [{ kind: 'null' }, spreadsheetShape],
      },
      description: 'Nested spreadsheet projection exposed inside report designer.',
    },
    inspector: {
      schema: inspectorShape,
      description: 'Inspector runtime state.',
    },
    inspectorPanels: {
      schema: {
        kind: 'union',
        anyOf: [{ kind: 'unknown' }, { kind: 'null' }],
      },
      description: 'Resolved inspector schema for the current target.',
    },
    meta: {
      schema: {
        kind: 'union',
        anyOf: [{ kind: 'null' }, metadataBagShape],
      },
      description: 'Current active metadata bag.',
      deprecated: false,
    },
    selectionTarget: {
      schema: selectionTargetShape,
      description: 'Canonical current selection target.',
    },
    workbook: {
      schema: { kind: 'object', fields: {} },
      description: 'Current workbook document.',
    },
    activeSheet: {
      schema: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
      description: 'Current active sheet.',
    },
    activeCell: {
      schema: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
      description: 'Current active cell.',
    },
    activeRange: {
      schema: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
      description: 'Current active range.',
    },
    documentName: {
      schema: { kind: 'string' },
      description: 'Current document name.',
    },
    fieldSources: {
      schema: fieldSourcesShape,
      description: 'Resolved field source snapshots.',
    },
    fieldCount: {
      schema: { kind: 'number' },
      description: 'Resolved field count.',
    },
    preview: {
      schema: previewShape,
      description: 'Preview execution status.',
    },
    reportDocument: {
      schema: { kind: 'object', fields: {} },
      description: 'Current report template document.',
    },
  },
};

const reportDesignerCapabilities = {
  namespace: 'report-designer',
  methods: {
    dropFieldToTarget: {
      args: {
        kind: 'object',
        fields: {
          field: fieldDragPayloadShape,
          target: cellOrRangeTargetShape,
        },
      },
      description: 'Drop a field onto a report target.',
    },
    updateMeta: {
      args: {
        kind: 'object',
        fields: {
          target: selectionTargetShape,
          patch: metadataBagShape,
        },
        optional: ['target'],
      },
      description:
        'Patch metadata for the current selection target (target defaults to the live selection).',
    },
    replaceMeta: {
      args: {
        kind: 'object',
        fields: {
          target: selectionTargetShape,
          nextMeta: metadataBagShape,
        },
      },
      description: 'Replace metadata for the current selection target.',
    },
    openInspector: {
      args: {
        kind: 'object',
        fields: {
          target: selectionTargetShape,
        },
        optional: ['target'],
      },
      description: 'Open the inspector for a target.',
    },
    closeInspector: {
      description: 'Close the inspector.',
    },
    preview: {
      args: {
        kind: 'object',
        fields: {
          mode: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'inline' },
              { kind: 'literal', value: 'dialog' },
              { kind: 'literal', value: 'replace-page' },
              { kind: 'literal', value: 'download' },
            ],
          },
          args: { kind: 'object', fields: {} },
        },
        optional: ['mode', 'args'],
      },
      result: previewResultEnvelopeShape,
      description: 'Run report preview.',
    },
    stopPreview: {
      description: 'Stop report preview.',
    },
    undo: {
      description: 'Undo last report-designer change.',
    },
    redo: {
      description: 'Redo last report-designer change.',
    },
    save: {
      result: reportDesignerResultEnvelopeShape,
      description: 'Persist the report template.',
    },
    importTemplate: {
      args: {
        kind: 'object',
        fields: {
          payload: { kind: 'unknown' },
        },
      },
      description: 'Import a report template payload.',
    },
    exportTemplate: {
      args: {
        kind: 'object',
        fields: {
          format: { kind: 'string' },
        },
        optional: ['format'],
      },
      result: exportTemplateResultEnvelopeShape,
      description: 'Export the report template.',
    },
  },
} satisfies HostCapabilityContract;

export const REPORT_DESIGNER_HOST_METHOD_CONTRACTS = reportDesignerCapabilities.methods;

export const REPORT_DESIGNER_MANIFEST_V1: HostCapabilityProjectionManifest = {
  family: 'report-designer',
  version: '1.0',
  projection: reportDesignerProjection,
  capabilities: reportDesignerCapabilities,
  metadata: {
    title: 'Report Designer Host',
    description: 'Report designer workbench capability contract.',
    docsPath: 'docs/components/report-designer-page/design.md',
  },
};

const manifestVersions = new Map<string, HostCapabilityProjectionManifest>([
  ['1.0', REPORT_DESIGNER_MANIFEST_V1],
  ['1', REPORT_DESIGNER_MANIFEST_V1],
  ['latest', REPORT_DESIGNER_MANIFEST_V1],
]);

export function resolveReportDesignerManifest(
  versionSelector: string,
): HostCapabilityProjectionManifest | undefined {
  return manifestVersions.get(versionSelector);
}

export const REPORT_DESIGNER_CAPABILITY_PUBLICATION: CapabilityPublicationAttribution = {
  mode: 'region-scoped',
  capableRegions: ['toolbar', 'fieldPanel', 'inspector', 'dialogs', 'body'],
  transitiveInheritance: true,
};

export const reportDesignerHostContract: RendererHostContract = {
  family: 'report-designer',
  defaultVersion: '1.0',
  resolveManifest: resolveReportDesignerManifest,
  capabilityPublication: REPORT_DESIGNER_CAPABILITY_PUBLICATION,
};
