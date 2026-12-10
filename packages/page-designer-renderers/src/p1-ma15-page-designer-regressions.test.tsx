import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as inspectorFieldModel from './inspector-field-model.js';
import { PageDesigner } from './page-designer-page.js';

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

async function openDesigner() {
  const view = render(<PageDesigner />);
  await waitFor(() => expect(view.getByTestId('page-designer-canvas')).toBeTruthy());
  await waitFor(() => expect(document.querySelector('[data-psid]')).toBeTruthy());
  return view;
}

function getExportedDoc(): { body?: Array<{ type?: string; text?: string; value?: string; label?: string }> } {
  const ta = screen.getByTestId('page-designer-source-textarea') as HTMLTextAreaElement;
  return JSON.parse(ta.value);
}

async function openSourceTab() {
  fireEvent.click(screen.getByText('JSON 源码'));
  await waitFor(() => expect(screen.getByTestId('page-designer-source-textarea')).toBeTruthy());
}

async function openStructureTab() {
  fireEvent.click(screen.getByText('大纲树'));
  await waitFor(() => expect(screen.getByTestId('page-designer-structure-tree')).toBeTruthy());
}

async function openPaletteTab() {
  fireEvent.click(screen.getByText('组件库'));
  await waitFor(() => expect(screen.getByTestId('page-designer-palette')).toBeTruthy());
}

function structureNodes(): HTMLElement[] {
  return [...document.querySelectorAll('[data-tree-node-type]')] as HTMLElement[];
}

function findChildAnchors(): HTMLElement[] {
  const all = [...document.querySelectorAll('[data-psid]')] as HTMLElement[];
  return all.slice(1);
}

describe('P1-MA1.5-005: Context menu Delete & Duplicate act on right-clicked nodeId', () => {
  it('right-clicking Node B while Node A is selected deletes Node B (not Node A)', async () => {
    await openDesigner();
    // Insert a text node (Node A) and a button node (Node B)
    fireEvent.click(document.querySelector('[data-palette-item="text"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    // Re-select root so next palette click inserts into page body as sibling
    await openStructureTab();
    await waitFor(() => expect(structureNodes().length).toBeGreaterThanOrEqual(2));
    fireEvent.click(structureNodes()[0]!);
    await openPaletteTab();
    fireEvent.click(document.querySelector('[data-palette-item="button"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(2));

    // Select Node A (first child, text) via StructureTree
    await openStructureTab();
    fireEvent.click(structureNodes()[1]!);

    // Right-click Node B (second child, button) on the canvas
    const [, buttonAnchor] = findChildAnchors();
    fireEvent.contextMenu(buttonAnchor!, { clientX: 100, clientY: 100 });
    await waitFor(() => expect(screen.getByTestId('page-designer-context-delete')).toBeTruthy());
    fireEvent.click(screen.getByTestId('page-designer-context-delete'));

    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    await openSourceTab();
    const doc = getExportedDoc();
    expect(doc.body).toHaveLength(1);
    expect(doc.body?.[0]?.type).toBe('text');
  });

  it('right-clicking Node B while Node A is selected duplicates Node B (not Node A)', async () => {
    await openDesigner();
    fireEvent.click(document.querySelector('[data-palette-item="text"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    await openStructureTab();
    fireEvent.click(structureNodes()[0]!);
    await openPaletteTab();
    fireEvent.click(document.querySelector('[data-palette-item="button"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(2));

    // Select Node A (text)
    await openStructureTab();
    fireEvent.click(structureNodes()[1]!);

    // Right-click Node B (button) and click Duplicate
    const [, buttonAnchor] = findChildAnchors();
    fireEvent.contextMenu(buttonAnchor!, { clientX: 100, clientY: 100 });
    await waitFor(() => expect(screen.getByTestId('page-designer-context-duplicate')).toBeTruthy());
    fireEvent.click(screen.getByTestId('page-designer-context-duplicate'));

    await waitFor(() => expect(findChildAnchors()).toHaveLength(3));

    await openSourceTab();
    const doc = getExportedDoc();
    expect(doc.body?.map((n) => n.type)).toEqual(['text', 'button', 'button']);
  });
});

describe('P1-MA1.5-006: Active Inspector transaction closes before Undo/Redo/StructureTree/Import', () => {
  it('closes active Inspector transaction when clicking toolbar Undo without blurring input', async () => {
    await openDesigner();
    fireEvent.click(document.querySelector('[data-palette-item="button"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    await waitFor(() => expect(document.querySelector('[data-inspector-field="label"] input')).toBeTruthy());
    const labelInput = document.querySelector('[data-inspector-field="label"] input') as HTMLInputElement;
    const originalLabel = labelInput.value;

    // Type into Inspector label input (opens active transaction without firing blur/commit)
    fireEvent.change(labelInput, { target: { value: 'Transient Uncommitted Label' } });

    // Click Undo button directly while Inspector transaction is still active
    const undoBtn = screen.getByTestId('page-designer-undo');
    expect(undoBtn.hasAttribute('disabled')).toBe(false);
    fireEvent.click(undoBtn);

    // The transient edit (1 undo step) is undone while the button node stays intact
    await openSourceTab();
    const doc = getExportedDoc();
    expect(doc.body).toHaveLength(1);
    expect(doc.body?.[0]?.type).toBe('button');
    expect(doc.body?.[0]?.label ?? '').toBe(originalLabel);
  });

  it('closes active Inspector transaction on StructureTree select so Ctrl+Z Undo reverts the prior edit', async () => {
    await openDesigner();
    fireEvent.click(document.querySelector('[data-palette-item="button"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    await waitFor(() => expect(document.querySelector('[data-inspector-field="label"] input')).toBeTruthy());
    const labelInput = document.querySelector('[data-inspector-field="label"] input') as HTMLInputElement;
    const originalLabel = labelInput.value;

    fireEvent.change(labelInput, { target: { value: 'Edited Before Tree Click' } });

    // Select root in StructureTree without blurring inspector input
    await openStructureTab();
    fireEvent.click(structureNodes()[0]!);

    // Undo via Ctrl+Z must work (not blocked by unclosed Inspector transaction)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });

    await openSourceTab();
    const doc = getExportedDoc();
    expect(doc.body).toHaveLength(1);
    expect(doc.body?.[0]?.label ?? '').toBe(originalLabel);

    // Ensure Redo also works cleanly
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    await waitFor(() => {
      const redone = getExportedDoc();
      expect(redone.body?.[0]?.label).toBe('Edited Before Tree Click');
    });
  });

  it('persists Inspector Raw JSON commit mutations onto the selected node (arm6 P0-MA1.5-002)', async () => {
    const origBuild = inspectorFieldModel.buildInspectorPanelModel;
    vi.spyOn(inspectorFieldModel, 'buildInspectorPanelModel').mockImplementation((input) => {
      const real = origBuild(input);
      if (real.hasTarget && real.rendererType === 'button') {
        return { ...real, hasContract: false, fields: [] };
      }
      return real;
    });

    await openDesigner();
    fireEvent.click(document.querySelector('[data-palette-item="button"]')!);
    await waitFor(() => expect(findChildAnchors()).toHaveLength(1));

    const rawArea = await waitFor(
      () => document.getElementById('page-designer-inspector-raw-json') as HTMLTextAreaElement,
    );
    expect(rawArea).toBeTruthy();
    const parsed = JSON.parse(rawArea.value) as Record<string, unknown>;
    parsed.label = 'Raw JSON Persisted Label';
    const nextJson = JSON.stringify(parsed, null, 2);
    fireEvent.change(rawArea, { target: { value: nextJson } });
    fireEvent.blur(rawArea, { target: { value: nextJson } });

    await openSourceTab();
    const doc = getExportedDoc();
    expect(doc.body?.[0]?.label).toBe('Raw JSON Persisted Label');
  });
});
