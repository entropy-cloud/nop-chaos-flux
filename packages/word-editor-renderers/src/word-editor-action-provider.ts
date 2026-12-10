import { createHostMethodValidator } from '@nop-chaos/flux-core';
import type {
  ActionContext,
  ActionNamespaceProvider,
  ActionResult,
  HostCapabilityContract,
} from '@nop-chaos/flux-core';
import type {
  CanvasEditorBridge,
  DatasetStoreApi,
  DocChart,
  DocCode,
  EditorStoreApi,
  PaperSettings,
  WordDocument,
  SavedDocumentData,
} from '@nop-chaos/word-editor-core';
import {
  captureDocumentSnapshot,
  persistSavedDocument,
  saveDatasets,
  validateDocChart,
  validateDocCode,
} from '@nop-chaos/word-editor-core';
import { WORD_EDITOR_HOST_METHOD_CONTRACTS } from './word-editor-manifest.js';

const validateMethodPayload = createHostMethodValidator(
  'word-editor',
  WORD_EDITOR_HOST_METHOD_CONTRACTS as HostCapabilityContract['methods'],
);

/** arm6 P1-MA1.5-010: methods that mutate the document or persist to the host. */
const MUTATING_METHODS: ReadonlySet<string> = new Set([
  'save',
  'insertField',
  'insertChart',
  'insertCode',
  'undo',
  'redo',
]);

function ok(data?: unknown): ActionResult {
  return data === undefined ? { ok: true } : { ok: true, data };
}

function fail(message: string): ActionResult {
  return { ok: false, error: new Error(message) };
}

function failWithError(error: Error): ActionResult {
  return { ok: false, error };
}

// Deliberately NOT flux-core's toHostActionError: this simplified variant
// stringifies every non-Error/non-string value (no message/code extraction,
// null -> Error('null')) — word editor error surfacing depends on it
// (cq-2 Phase 2b annotation).
function toActionError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  if (typeof error === 'string' && error.length > 0) {
    return new Error(error);
  }

  return new Error(String(error), { cause: error });
}

function toAbortError(reason: unknown, message: string): Error {
  if (reason instanceof Error) {
    return reason;
  }

  if (reason === undefined) {
    const error = new Error(message);
    error.name = 'AbortError';
    return error;
  }

  const error = new Error(message, { cause: reason });
  error.name = 'AbortError';
  return error;
}

export function createWordEditorActionProvider(input: {
  bridge: CanvasEditorBridge;
  editorStore: EditorStoreApi;
  datasetStore: DatasetStoreApi;
  getPaperSettings(): PaperSettings;
  saveEvent?:
    | ((
        event?: {
          /** Serialized document JSON（P3.2 裁决③ primary）。 */
          serialized: string;
          data: WordDocument;
          paperSettings: PaperSettings;
          savedAt: string;
        },
        ctx?: Partial<ActionContext>,
      ) => Promise<ActionResult>)
    | undefined;
  onDocumentSaved?: (saved: SavedDocumentData) => void;
}): ActionNamespaceProvider {
  return {
    kind: 'host',
    listMethods() {
      return ['save', 'insertField', 'insertChart', 'insertCode', 'undo', 'redo'];
    },
    async invoke(method, payload, ctx) {
      try {
        // arm6 P1-MA1.5-010: readonly boundary for the whole host action
        // namespace — save must not fire saveEvent / persist localStorage, and
        // mutation methods must not falsely report success while the bridge
        // silently no-ops.
        if (MUTATING_METHODS.has(method) && input.bridge.isReadonly) {
          return fail('Document is readonly');
        }
        switch (method) {
          case 'save': {
            let saved: SavedDocumentData;
            try {
              saved = captureDocumentSnapshot(input.bridge, {
                paperSettings: input.getPaperSettings(),
              });
            } catch (error) {
              const normalizedError =
                error instanceof Error ? error : new Error(String(error), { cause: error });
              return failWithError(
                new Error('Unable to save word document.', {
                  cause: normalizedError,
                }),
              );
            }
            if (input.saveEvent) {
              // P3.2（plan 553，裁决③）：save payload 统一 `{ serialized }` primary；
              // 旧 SavedDocumentData 三顶层键（data/paperSettings/savedAt）逐一保留一版兼容读。
              const payload = {
                serialized: JSON.stringify(saved.data),
                data: saved.data,
                paperSettings: saved.paperSettings,
                savedAt: saved.savedAt,
              };
              const result = await input.saveEvent(payload, ctx);
              if (!result.ok) {
                return result;
              }
            }
            if (ctx.signal?.aborted) {
              return {
                ok: false,
                cancelled: true,
                error: toAbortError(ctx.signal.reason, 'Word document save was aborted.'),
              };
            }
            try {
              persistSavedDocument(saved);
              saveDatasets(input.datasetStore.getAll());
            } catch (error) {
              const normalizedError =
                error instanceof Error ? error : new Error(String(error), { cause: error });
              return failWithError(
                new Error('Unable to save word document.', {
                  cause: normalizedError,
                }),
              );
            }
            input.editorStore.setDirty(false);
            input.onDocumentSaved?.(saved);
            return ok({ saved: true });
          }
          case 'insertField': {
            if (typeof payload?.datasetName !== 'string' || typeof payload?.fieldName !== 'string') {
              return fail('insertField requires datasetName and fieldName.');
            }
            input.bridge.insertFieldExpression(payload.datasetName, payload.fieldName);
            return ok();
          }
          case 'insertChart': {
            const payloadValidation = validateMethodPayload(method, payload);
            if (!payloadValidation.ok) {
              return { ok: false, error: payloadValidation.error };
            }
            const chart = payloadValidation.args as unknown as DocChart;
            const domainValidation = validateDocChart(chart ?? {});
            if (!chart?.id || !domainValidation.valid) {
              return fail('insertChart requires a complete chart payload.');
            }
            input.bridge.insertChart(chart);
            return ok({ chartId: chart.id });
          }
          case 'insertCode': {
            const payloadValidation = validateMethodPayload(method, payload);
            if (!payloadValidation.ok) {
              return { ok: false, error: payloadValidation.error };
            }
            const code = payloadValidation.args as unknown as DocCode;
            const domainValidation = validateDocCode(code ?? {});
            if (!code?.id || !domainValidation.valid) {
              return fail('insertCode requires a complete code payload.');
            }
            input.bridge.insertCode(code);
            return ok({ codeId: code.id });
          }
          case 'undo': {
            input.bridge.undo();
            return ok();
          }
          case 'redo': {
            input.bridge.redo();
            return ok();
          }
          default:
            return fail(`Unknown word-editor method: ${method}`);
        }
      } catch (error) {
        return {
          ok: false,
          error: toActionError(error),
          cause: error,
        } satisfies ActionResult;
      }
    },
  };
}
