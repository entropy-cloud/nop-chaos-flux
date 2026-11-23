import './mmrm1a-probe-stubs';
import { describe, expect, it } from 'vitest';
import { resolveRendererPropContracts, type RendererDefinition } from '@nop-chaos/flux-core';

import { basicRendererDefinitions } from '../../../packages/flux-renderers-basic/src/basic-renderer-definitions';
import { contentRendererDefinitions } from '../../../packages/flux-renderers-content/src/content-renderer-definitions';
import { dataRendererDefinitions } from '../../../packages/flux-renderers-data/src/data-renderer-definitions';
import { w2aDataCompositionDefinitions } from '../../../packages/flux-renderers-data/src/w2a-data-composition-definitions';
import { formRendererDefinitions } from '../../../packages/flux-renderers-form/src/definitions';
import { dateRendererDefinitions } from '../../../packages/flux-renderers-form/src/renderers/date-renderer-definitions';
import { formAtomsRendererDefinitions } from '../../../packages/flux-renderers-form/src/renderers/form-atoms-renderer-definitions';
import { inputRendererDefinitions } from '../../../packages/flux-renderers-form/src/renderers/input';
import { orgSelectRendererDefinitions } from '../../../packages/flux-renderers-form/src/renderers/org/org-renderer-definitions';
import { formAdvancedRendererDefinitions } from '../../../packages/flux-renderers-form-advanced/src/index';
import { treeControlRendererDefinitions } from '../../../packages/flux-renderers-form-advanced/src/tree-controls';
import { layoutRendererDefinitions } from '../../../packages/flux-renderers-layout/src/layout-renderer-definitions';
import { mobileRendererDefinitions } from '../../../packages/flux-renderers-mobile/src/mobile-renderer-definitions';
import { extendedMobileRendererDefinitions } from '../../../packages/flux-renderers-mobile/src/mobile-renderer-definitions-extended';
import { flowDesignerRendererDefinitions } from '../../../packages/flow-designer-renderers/src/renderer-definitions';
import { reportDesignerRendererDefinitions } from '../../../packages/report-designer-renderers/src/renderers';
import { spreadsheetRendererDefinitions } from '../../../packages/spreadsheet-renderers/src/renderers';
import { codeEditorRendererDefinitions } from '../../../packages/flux-code-editor/src/index';

/**
 * M1a Phase 4 equivalence invariant (plan 2026-11-22-mmr-m1a-metamodel-core-plan):
 * `unknownPropPolicy: 'closed'` must be declared explicitly on exactly the
 * renderers whose inline prop contracts are non-empty — the former derived
 * `hasClosedPropModel`. Drift in either direction fails this test.
 *
 * Coverage note: canvas-dependent renderer packages (industrial, map, graph,
 * pivot, ai, scheduling) cannot be imported under the jsdom test environment
 * here; their definitions were migrated by the AST codemod and are exercised
 * through the compiler suites and the flux e2e behaviour net instead.
 */
const GROUPS: Record<string, readonly RendererDefinition[]> = {
  basic: basicRendererDefinitions,
  content: contentRendererDefinitions,
  data: dataRendererDefinitions,
  w2a: w2aDataCompositionDefinitions,
  form: formRendererDefinitions,
  date: dateRendererDefinitions,
  formAtoms: formAtomsRendererDefinitions,
  input: inputRendererDefinitions,
  orgSelect: orgSelectRendererDefinitions,
  formAdvanced: formAdvancedRendererDefinitions,
  treeControl: treeControlRendererDefinitions,
  layout: layoutRendererDefinitions,
  mobile: mobileRendererDefinitions,
  mobileExtended: extendedMobileRendererDefinitions,
  flowDesigner: flowDesignerRendererDefinitions,
  reportDesigner: reportDesignerRendererDefinitions,
  spreadsheet: spreadsheetRendererDefinitions,
  codeEditor: codeEditorRendererDefinitions,
};

describe('unknownPropPolicy ↔ inline prop contracts equivalence (M1a)', () => {
  const report = Object.entries(GROUPS).flatMap(([group, defs]) =>
    defs.map((d) => ({
      group,
      type: d.type,
      hasContracts: Object.keys(resolveRendererPropContracts(d)).length > 0,
      policy: d.unknownPropPolicy,
    })),
  );

  it('every renderer with inline prop contracts declares unknownPropPolicy closed', () => {
    const missing = report.filter((r) => r.hasContracts && r.policy !== 'closed');
    expect(missing).toEqual([]);
  });

  it('no renderer without inline prop contracts declares closed', () => {
    const wrong = report.filter((r) => !r.hasContracts && r.policy === 'closed');
    expect(wrong).toEqual([]);
  });
});
