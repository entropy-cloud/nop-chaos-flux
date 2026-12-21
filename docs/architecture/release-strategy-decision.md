# Release Strategy Decision

> Status: current decision (plan 776, roadmap PH-12)
> Supersedes: no prior decision (this area was undocumented)
> Revisit when: any condition in "Flip conditions" fires — the implementation work (publishConfig, changesets, CI publish) is a separate plan-first effort.

## A. npm publishing: not now

- Fact: all 45 `packages/*/package.json` are `private: true` with uniform version `0.1.0`, no `publishConfig`, no `.changeset/`, no npm credentials, no CI publish job (live 2026-10-27).
- Decision: the repository does not publish to npm. The only host-facing artifact is the `@nop-chaos/flux` tarball built by `scripts/pack-flux-bundle.mjs` into `dist-packages/`, guarded by `check:flux-bundle-pack` and `check:bundle-size`, and distributed manually to hosts.
- Flip condition: an external host needs registry installation, or independent per-package version cadence becomes necessary. Flipping spawns an implementation plan (publishConfig across packages, changesets, credentials, CI publish) — protected surfaces, human-confirmed.

## B. Changesets: not adopted

- Decision: no changeset tooling until decision A flips. With no publishing channel there is no consumer for changelog entries.
- Flip condition: same as A.

## C. Source maps: ship inside the tarball

- Fact: the tarball contains `dist/index.js.map` (10.3 MB, ~60% of the tarball).
- Decision: keep shipping maps — host-side debuggability outweighs download size while distribution is manual. `check:bundle-size` guards total growth (its `tarballBytes` metric includes the map, noted in the baseline header).
- Flip condition: host feedback on download size, or decision A flips (then maps become a publishing question again).

## D. Credentials channel: none (explicit non-goal)

No registry credentials exist or are stored. Non-goal while A stands.

## E. Offline upgrade assessment before manual distribution

Run the comparison on the exact artifact and host integration for each side, not on equal `package.json` versions. The existing pack check only proves the current tree can produce a facade tarball; it is not release approval. Keep the two preparation trees, lock digests, report and approval evidence in a controlled local directory. Do not copy deployment literals or host evidence into public CI logs.

```bash
node scripts/prepare-flux-delivery-inputs.mjs --baseline baseline.json --candidate candidate.json --out _tmp/delivery-pair
node flux-guide/scripts/compare-delivery.mjs --baseline _tmp/delivery-pair/baseline/lock.json --candidate _tmp/delivery-pair/candidate/lock.json --out _tmp/delivery-report.json
node scripts/check-flux-delivery-release.mjs --baseline _tmp/delivery-pair/baseline/lock.json --candidate _tmp/delivery-pair/candidate/lock.json --report _tmp/delivery-report.json
```

For both latter commands, set `FLUX_BASELINE_LOCK_SHA256` and `FLUX_CANDIDATE_LOCK_SHA256` to the independently reviewed raw lock-file digests. Never compute trust pins from an unverified received lock and then execute it. The preparer accepts trusted local commits only and runs fixed build commands, without a lock-supplied executable. Comparison uses Node 25+ permissions and separate processes (no network, writes, subprocesses or native addons); this is not a sandbox for untrusted compiler code. Do not mutate a prepared tree while assessing it.

- **Preparation specification (v1):** `version: 1`, `role: "baseline" | "candidate"`, `mode: "artifact" | "source-only"`, full `revision` commit ID, `inputs: { assets, registration, imports }` (paths to JSON, relative to the spec), and `distributed: null`. For a previously distributed baseline, `distributed: { tarball, receipt }` requires an original build receipt `{ version, revision, build, facade, ui }` matching the exact historical facade digest, rebuilt compiler inputs, and private UI digest. An engineering tarball rebuilt from source is not proof of what a customer installed.
- **Inputs:** assets are `{ id, schema }[]` with stable IDs for the full selected corpus. Registration is `{ defaults, renderers, plugins }`; `defaults: true` selects the exact installed facade's defaults, not Playground. Additional JSON renderer definitions can carry `hostContract: { family, defaultVersion, capabilityPublication, manifests }` with `manifests` keyed by selector. `plugins` entries pin an **executable** compiler plugin as `{ id, path, hooks, exports? }`: `path` is root-relative (no absolute paths, no `..` segments), `hooks` is a nonempty unique subset of `["beforeCompile", "afterCompile"]`, and `exports` (default `"default"`) names the factory export. The worker reads the pinned source from the locked root, imports it as a data URL (so the offline/fd-read sandbox is untouched), requires the factory to return an object whose `name` matches `id` and to expose every declared hook, and applies `beforeCompile` to each asset schema and `afterCompile` to each compile result. A plugin outside the root, a failing load, an identity mismatch, or a missing hook makes the assessment incomplete (exit 2) — it is never silently treated as compatible. Plugin side effects on host runtime behavior (rendering, actions) remain outside this static comparison. Imports are `{ asset, from, options, resolved, content, staticMeta }[]` for the actual host's pre-resolved import copies (`options` or `staticMeta` can be `null`). No import contents or page actions are executed. `validate-pages` retains its existing exported-page preprocessing; do not use it to create these inputs.
- **Lock (v1):** role, mode, revision, hashes of input JSON, revision lockfile and compiler/core/formula dist trees, plus a matching build receipt. In artifact mode it also pins the facade and private UI tarballs, frozen isolated-host lock and installed/typecheck evidence. Both clean installs use local exact tarballs and the offline store; a missing private `@nop-chaos/ui` must not fall through to a workspace link or registry. Use `source-only` when the older artifact identity cannot be established; a successful source comparison can never open the release gate.
- **Report:** the original corpus is replayed with build-only, contract-only and combined substitutions before validating the full candidate input. Reports distinguish blockers, existing diagnostics, behavior retests and unresolved static effects. Inputs and evidence identify each side; absence of findings is not a behavior-equivalence guarantee. `0` is clear within the printed scope, `1` is blocked, `2` means assessment or evidence is incomplete. The gate replays the locked comparison and rejects source-only, missing, mismatched and truncated reports. For an eligible retest or unknown, both commands can take `--approval path` and an independent `FLUX_DELIVERY_APPROVAL_SHA256` pin. The approval JSON is `{ version: 1, locks, findings }` with entries `{ finding, owner, reason, evidence: { path, sha256 }, expires }`: the named release owner signs off on the nonempty local evidence file and UTC date before expiry. Blockers and incomplete analysis cannot be waived here.
- **Manual release:** only pass the exact gate-checked pair into distribution after the host behavior retest. Retain the full application, Schema and imports, registration and host contract as the rollback unit. Confirm the backend accepts the old contract before relying on rollback. Record actual distributions in the [append-only receipt ledger](../testing/flux-distribution-receipts.md). The CI synthetic gate is not that ledger and cannot create distribution receipts.

## F. Type-level alias/deprecation channel (WI15 decision material)

> Status (2026-12-21): **decision material only — not approved, not implemented; adds no decision and does not modify A–E.** The live fact is that the renderer registry (`packages/flux-core/src/registry.ts`) is an exact `Map` with no type alias resolution, and the existing action `compatibilityAliases` / action-selector alias are not type aliases. The options matrix, facts, and recommendation material live in `docs/references/flux-json-conventions.md` §11 (`Type-level alias channel decision material (WI15)`); family merge decisions and owner pointers live in `docs/components/amis-baseline-matrix.md` (`Merge Decision Record (WI15)`). Any introduction of a type alias/deprecation channel requires the human owner's approval and a separate plan-first implementation.

### Alignment with the existing release decisions

- **A (npm publishing: not now) / B (changesets: not adopted):** any alias metadata, codemod, migration guide, or deprecation notice ships only through the existing manual `@nop-chaos/flux` tarball flow built by `scripts/pack-flux-bundle.mjs` (`dist-packages/`); this material does not create an npm publishing channel or a changeset cadence.
- **C (source maps in tarball) / D (no credentials channel):** unchanged; a type-level channel does not alter artifact contents or introduce a credential/registry channel.
- **E (offline upgrade assessment before manual distribution) / PH-12:** if a breaking type rename or alias/deprecation change is approved, it must be assessed on the exact baseline and candidate artifacts and the actual host integration — not on equal `package.json` versions. Preserve the preparation trees, lock digests, report, approval evidence, and rollback unit; run the existing comparison/gate commands and host behavior retest; record actual distributions in the append-only receipt ledger (`docs/testing/flux-distribution-receipts.md`). A CI synthetic gate is not that ledger and does not create distribution receipts. Release-owner sign-off remains required where the gate allows approval.
- **PH-13 / flux-json-conventions §11:** the current decision not to introduce a global version field stands. Top-level `$schemaVersion` is reserved with no consumer/no validation, and `migrateSchema(input, fromVersion) => SchemaInput` remains a draft compile-entry hook. If a future alias plan needs old-schema acceptance keyed by schema version, that same plan must define and enable the field and the migration hook together; a version field alone is not release evidence and does not replace the exact two-artifact comparison or host retest.

### Constraints if a channel is approved later

- **Deprecation window and old-schema acceptance:** the plan must state the start and end of the deprecation window, which old schemas are accepted during it, the canonical target for every alias, diagnostic severity, and the removal condition. Aliases must be explicit and unique-canonical; they must not silently rename or duplicate registered types, alter the registered type count, or bypass unknown-property/schema diagnostics.
- **Removal and deprecation mechanics reuse existing owners:** removal requires the two-condition cleanup in `docs/skills/deprecated-feature-cleanup.md` (explicit docs record that the item is deprecated/to be removed/replaced, plus repo-wide grep proving no active consumers or that a replacement path exists; otherwise only mark `@deprecated` and record the assessment). Maintain the ledger-row pattern of `docs/references/scheduling-deprecations.md` for every `@deprecated` item; do not create a parallel process.
- **Codemod delivery:** if the chosen option ships a codemod, version it with the artifact and migration guide, make it deterministic/idempotent and dry-runnable, cover host/extension schemas as well as repo fixtures, and pair it with compile diagnostics and host retest evidence.
- **Rollback:** the full application, schemas, imports, registration, and host contract remain the rollback unit. Confirm the backend accepts the old contract before relying on rollback; an alias window does not remove the need for the offline baseline/candidate comparison or rollback rehearsal.
- **Receipt and notification:** record each actual distribution (including old-schema acceptance windows and codemod versions delivered) in the receipt ledger, with release notes/notifications reaching hosts before the window closes.

### Human gate

AI only produced this decision material. Whether to introduce a type-level alias/deprecation channel, and on what schedule, is an explicit human owner decision; until approved, there is no registry, compiler, schema, codemod, or release-tool implementation and no change to `$schemaVersion`/`migrateSchema`.
