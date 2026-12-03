# 100 Daemon Client Undici Default headersTimeout Kills Long Runs

## Problem

Running the full 249-spec `--dir` batch through the flux-test daemon
(`runViaDaemon` → `POST /run`) aborted client-side with exit=2 and an empty
report whenever the run exceeded ~5 minutes, while the daemon kept executing
the batch to completion as an orphan. This made the daemon's core value
(long-batch browser reuse) unusable in exactly its target scenario.

## Reproduction

- Strict Vite dev server on `14275`, daemon enabled (default `--reuse-browser`).
- `node packages/flux-test-server/dist/cli.js --dir tests/e2e/flux --base-url http://127.0.0.1:14275 --report <out>.json` with a total runtime > 300s.
- Observed: CLI exits 2 at ~300s with `UNDEF_HEADERS_TIMEOUT` /
  `HeadersTimeoutError`, daemon continues and finishes the run orphaned.

## Diagnostic Method

- B1.1 measurement run (plan `2026-12-03-fcb1-1`) surfaced the failure: full
  suite wall exceeded 5 min and the CLI died at a suspiciously constant ~300s
  mark while the daemon child kept logging results.
- First hypotheses (rejected): browser/CDP crash, dev server restart,
  daemon idle-timeout reaping the run. All rejected because the daemon's
  in-flight run continued uninterrupted past the CLI death.
- The constant 300s ceiling matched undici's default `headersTimeout`
  (300_000ms) applied by the bare global `fetch` in `daemon-client.ts` —
  Node's global fetch sits on undici, so the limit is invisible in the
  source (no explicit timeout config anywhere in the call).
- Direct evidence: removing the ceiling with a `--import` preload patch
  (`node:http` timeout=0, kept under `_tmp/` as
  `daemon-fetch-no-timeout.mjs`) let the identical >5-min run complete with
  exit 0.

## Root Cause

- `daemon-client.ts` used the bare global `fetch` for daemon `POST /run`
  with no dispatcher; undici's default `headersTimeout = 300_000ms`
  (and `bodyTimeout`) silently applies to every request.
- The daemon response intentionally stays open until the whole batch
  finishes, so any run > 5 min trips the client-side headers deadline and
  aborts the CLI while the daemon side is unaffected — an asymmetric
  timeout on a deliberately long-lived response.

## Fix

- All daemon HTTP calls in `daemon-client.ts` (`/health`, `/run`,
  `/shutdown`) now pass a shared undici `Agent` dispatcher constructed with
  `headersTimeout: 0, bodyTimeout: 0` (disabled; request scopes still bound
  by explicit `AbortSignal.timeout` where a real deadline is wanted).
- `daemon-server.ts` checked for symmetric issues: Node `http.Server`
  defaults (`requestTimeout`/`headersTimeout`) only bound request receipt
  (small JSON body, immediate headers), and response sending has no
  server-side timeout — no change needed.

## Tests

- `packages/flux-test-server/src/daemon-client.test.ts` (unit, vitest):
  - exported `daemonDispatcherOptions` must equal
    `{ headersTimeout: 0, bodyTimeout: 0 }`;
  - `POST /run`, `/health`, `/shutdown` fetch inits must carry the shared
    long-run-safe dispatcher (mocked `fetch` captures the init);
  - source-level assertion that every daemon `fetch(` passes
    `dispatcher: getDaemonDispatcher()`.

## Affected Artifacts

- `packages/flux-test-server/src/daemon-client.ts:19-32` — Agent dispatcher
  config + shared singleton.
- `packages/flux-test-server/src/daemon-client.ts` — `/health`, `/shutdown`,
  `/run` fetch calls pass the dispatcher.
- `packages/flux-test-server/src/daemon-client.test.ts` — regression tests.
- `packages/flux-test-server/package.json` — `undici` pinned as a direct
  dependency (was only transitive).

## Notes For Future Refactors

- Any new daemon HTTP call must pass `dispatcher: getDaemonDispatcher()`; a
  bare `fetch` reintroduces the hidden 300s undici ceiling. The
  source-level test above fails if a daemon `fetch(` call omits it.
- The same trap exists for any other long-lived HTTP client in the repo
  (e.g. streaming/polling endpoints): undici defaults are invisible in
  source — configure an `Agent` explicitly whenever a response may exceed
  ~5 minutes.

## Prevention Gap

- No test previously exercised the >5-min request path (unit tests used
  instant responses), so the default-timeout behavior was never observed.
  The dispatcher-presence assertion now guards the configuration without
  needing to wait 300s.
