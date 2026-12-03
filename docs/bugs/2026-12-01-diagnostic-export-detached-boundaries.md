# Diagnostic export used different boundaries for event copies and replay

## Problem and reproduction

In a debugger with a synthetic error event, exporting with `eventLimit: 0` emptied the primary list but retained data in the nested snapshot and error summaries. A locally collected V1 session could also execute against the attached runtime when replay was requested without a target. The runner invoked this replay automatically while capturing a failed spec.

## Diagnostic method

The red-first tests compared the entire serialized `exportSession` output rather than the primary list, and counted dispatches on a fake attached runtime. They showed the event copies were not generated from the same clipped list and ruled out a storage-only discrepancy. A failed-spec expression test used a mock recorder to distinguish reading a local session from requesting a second execution.

## Diagnosis and fix

The overview and pinned errors were built from separate raw inputs. Key masking could not make free text or encoded media shareable. The runner treated an execution path as part of failure capture. The [share evidence contract](../architecture/debugger-share-evidence.md) establishes a closed projection with indexes derived after trimming, and splits local V1 retention from explicit factory-registered isolated replay.

## Tests and affected surfaces

- [Public debugger export and replay](../../packages/nop-debugger/src/flux-share-evidence.test.ts): whole-output, cap, target and dispatch tests.
- [Gateway transport](../../packages/nop-debugger/src/flux-share-evidence-gateway.test.ts) and [AI connector](../../packages/nop-debugger-ai/src/__tests__/flux-share-evidence.test.tsx): captured final outbound shapes, not helper return values alone.
- [Runner handoff](../../packages/flux-test-server/src/flux-share-evidence.test.ts) and [staging processes](../../scripts/__tests__/flux-share-staging.test.ts): failure capture without replay and projected output only, including archive contents and nonzero run status.

## Note for future refactors

When adding an outbound producer, validate at its final sink, not just where the original event is collected. Do not copy raw reports or substitute local artifacts for absent compliant evidence.
