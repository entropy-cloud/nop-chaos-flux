import type { FtGlobal } from '@nop-chaos/flux-test-driver';
import { expectNoPageErrors } from '@nop-chaos/flux-test-driver';

/**
 * W3d upload family — input-file / input-image:
 * input-file dispatches uploadAction and writes back the url on success;
 * input-image renders a thumbnail preview after upload.
 *
 * Migrated from tests/e2e/w3d-upload-family.spec.ts (E3 batch 1, engine swap +
 * Playwright setInputFiles replaced by an in-page DataTransfer dispatch (the
 * driver has no file-picker bridge); visibility/text waits upgraded to
 * expectWeb retry-polling).
 *
 * E5 T4 Wave 2 semantic rewrite: the input-image thumbnail arrival gate
 * travels the kernel semantic face (`ft.expect.cid('nop-input-image-thumbnail')
 * .visible()` retry). Residuals kept by adjudication: the page heading gate
 * (heading role locator has no kernel cid), the done-item gate (compound
 * `[data-testid][data-item-status]` + .first() — a bare-cid lookup would drop
 * the status filter and weaken the assertion), the report text/attribute
 * expectations (text and attribute assertions have no kernel semantic
 * equivalent — Phase 3 terminal adjudication), and the DataTransfer
 * setInputFiles dispatch evaluate (pre-registered migrate-debt fallback).
 */

async function waitSemanticallyVisible(ft: FtGlobal, cid: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const check = await ft.expect.cid(cid).visible();
    if (check.passed) return;
    if (Date.now() > deadline) throw new Error(`semantic visible gate failed for ${cid}: ${check.because}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

async function openW3d(ft: FtGlobal): Promise<void> {
  await ft.goto('#/w3d-advanced-input-family');
  await ft.expectWeb(
    ft.getByRole('heading', {
      name: '高级输入族 — period / markdown-editor / upload / editor',
      level: 1,
    }),
  ).toBeVisible({ timeoutMs: 20_000 });
}

// TODO(migrate-debt): evaluate fallback (driver has no setInputFiles/file-picker
// bridge; synthesize a File onto the hidden <input type="file"> via DataTransfer,
// mirroring the renderer contract the old spec documented).
async function setInputFilesViaEvaluate(ft: FtGlobal, testId: string, name: string, mimeType: string, bytes: string): Promise<void> {
  const ok = await ft.evaluate(
    `(() => {
      const input = document.querySelector('input[data-testid="${testId}"]');
      if (!input) return false;
      const file = new File(['${bytes}'], '${name}', { type: '${mimeType}' });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`,
  );
  if (ok !== true) throw new Error(`file input [${testId}] not found for DataTransfer dispatch`);
}

async function caseInputFileUpload(ft: FtGlobal): Promise<void> {
  await openW3d(ft);

  const report = ft.locator('[data-testid="file-report"]');
  await ft.expectWeb(report).toContainText('file:—');

  await setInputFilesViaEvaluate(ft, 'nop-input-file-input', 'contract.pdf', 'application/pdf', 'fake-pdf-bytes');

  // Upload resolves → a done item appears in the file list.
  await ft.expectWeb(
    ft.locator('[data-testid="nop-input-file-item"][data-item-status="done"]').first(),
  ).toBeVisible({ timeoutMs: 10_000 });
  await ft.expectWeb(report).toHaveText('file:https://cdn.example.com/contract.pdf', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w3d-upload-family: input-file');
}

async function caseInputImageThumbnail(ft: FtGlobal): Promise<void> {
  await openW3d(ft);

  await setInputFilesViaEvaluate(ft, 'nop-input-image-input', 'avatar.png', 'image/png', 'fake-png-bytes');

  await waitSemanticallyVisible(ft, 'nop-input-image-thumbnail', 10_000);
  const thumb = ft.locator('[data-testid="nop-input-image-thumbnail"]').first();
  await ft.expectWeb(thumb).toHaveAttribute('src', 'https://cdn.example.com/avatar.png');

  const report = ft.locator('[data-testid="image-report"]');
  await ft.expectWeb(report).toHaveText('image:https://cdn.example.com/avatar.png', { timeoutMs: 10_000 });
  await expectNoPageErrors(ft, 'w3d-upload-family: input-image');
}

export default async function w3dUploadFamilySpec(ft: FtGlobal): Promise<{ cases: number }> {
  await caseInputFileUpload(ft);
  await caseInputImageThumbnail(ft);
  return { cases: 2 };
}
