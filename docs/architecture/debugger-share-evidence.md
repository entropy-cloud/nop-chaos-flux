# Debugger Share Evidence

## Contract and trust boundary

`exportSession`, DevSession V1, diagnostic bundle V1, runner result/history JSON, and the rich HTML viewer are **local only**. Local captures can include business data even when key masking is on. The local HTML reporter does not create an archive. Diagnostic capture must not replay a page, dispatch an action, or apply a schema patch.

[`share-evidence.ts`](../../packages/nop-debugger/src/share-evidence.ts) owns the closed `flux-share-evidence` V1 projection and reader. Only the format/version, a randomly generated package UUID, a bounded event list, and its derived summary are emitted. Event fields are package-local ordinal ID, fixed kind and level enums, a fixed code or `null`, duration rounded to integer milliseconds and capped at 3,600,000, a parent ordinal/`omitted`/`null`, and an optional opaque source UUID. No original runtime identity, title, schema fragment, path, URL, log text, stack, body, screenshot, DOM, or CDP frame is part of this format. Disabled local masking and unrecognized fields never enlarge the share schema.

The producer first drops unknown kinds and levels, keeps the newest recognized entries within the count limit, then drops the oldest entries until the serialized package fits. It derives ordinals, parent links, first/last error references and counts **only** from the final list; `eventLimit: 0` has no event-derived links or errors. `omitted` counts all excluded input entries. The reader accepts only compact JSON with the fixed field sets, depth (root → list/summary → event → scalar), type/enum constraints, and coherent references and counts. Consumers never fall back to a raw object. Failure codes are `share-invalid`, `share-budget`, and `share-unavailable`.

| Destination        | Package limit                              | Final boundary                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CLI / CI / support | 128 events, 24,576 bytes UTF-8 per package | Up to 16 packages and 262,144 bytes per run; staging permits only the run JSON and renders a static HTML view. Both uncompressed entry total and ZIP are capped at 524,288 bytes.                                 |
| Debugger gateway   | 64 events, 8,192 bytes UTF-8 per package   | `capture.upload` requires a canonical share package inside base64, at most 10,924 encoded bytes; only generated package identity is used for capture ID and reference. General media and `log.emit` are disabled. |
| AI extension       | 24 events, 4,096 bytes UTF-8 per package   | At most 8,192 UTF-8 bytes of validated tool evidence per request, newest first. Historical evidence over budget becomes an unavailable code. Typed human text is outside this automatic evidence budget.          |

## Private source lookup

Source lookup is disabled by default. A local host may inject a private, access-restricted `ShareSourceStore` and resolve a source only by package UUID plus generated reference. Every lookup must receive explicit host authorization for the requested revision before the store reads, and the store must return exactly the requested revision for the package/reference pair. An absent mapping, wrong revision, omitted reference, or missing/denied authorization is unresolved. The share consumer does not fetch files or URLs, infer identity from a directory, or fall back to the currently loaded revision.

## Local replay

Valid local V1 sessions and historical V1 bundles remain readable. The trusted controller host registers a factory with `registerReplayTarget`, then explicitly passes the resulting opaque ID to `replaySession` or `replayDiagnosticBundle`. It owns any isolated clock, fixtures and mocked I/O. Live runtime identity, an absent or revoked target, malformed V1 and share evidence are all rejected. A dispatch check is repeated for each step; the factory and its target must never delegate to the live host, even indirectly. The runner's diagnostic capture does not call either replay entry.

## Runner, support and CI

Use the public CLI with a separate local results directory and a fresh projected directory:

```bash
pnpm test:flux -- --spec <spec> --runs-dir <local-only-dir> --share-out <new-projected-dir>
node scripts/stage-flux-share-evidence.mjs --input <new-projected-dir> --out <new-share-dir>
```

The runner captures projected evidence while a failed page is alive. In share mode, the CLI emits fixed status/counts or a fixed error code, not raw reports. It rejects alternate report destinations in this mode. Staging starts from a directory containing only the runner's validated run JSON and requires a new output directory. With `shared` it writes `run.json`, `index.html`, and `flux-share.zip`; the archive contains exactly the same JSON and HTML. `no-failures` and valid `no-compliant-evidence` stages contain no files. Missing or invalid input yields `no-compliant-evidence` with `share-staging` and nonzero exit; no raw artifact is copied.

After the runner dependency build, `node scripts/verify-flux-share-ci.mjs --spec <spec> ...` runs both processes (including staging after a nonzero runner exit). The runner's nonzero exit wins; otherwise the staging failure wins. A workflow must hand off only the share staging directory, never the local results or intermediate directory. This script does not upload data.

## Gateway and external model

The gateway can collect local V1 without exposing it. Opt-in diagnostic upload projects independently from the local event list. The gateway checks at producer ingress, on queue restoration and on every attempt, and again before transport send. Stale or malformed queue JSON is not retransmitted. Explicit non-diagnostic RPCs are not part of this evidence contract.

The debugger AI extension projects the `query_events` tool, limits automatic node context to a selection-present enum, and gives stage-only schema proposals a fixed result code. Other local diagnostic tools are not advertised or executed by the external extension; arbitrary tool errors, unknown results, call IDs/arguments, private message state, and detailed node cards do not reach the injected connector. Both streaming and non-streaming requests rebuild diagnostic history from the same boundary. Human-entered chat text remains intentionally outside this guarantee; see [Debugger AI](nop-debugger-ai.md) for role and adoption rules.
