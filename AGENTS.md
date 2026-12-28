# AGENTS.md

## Project Overview

`nop-chaos-flux` is a modern rewrite of the AMIS low-code renderer.

**Tech Stack**: React 19, Zustand, TypeScript 6.0, Vite 8, Vitest, pnpm workspace.

Packages live under `packages/` as `@nop-chaos/<name>`. Use `ls packages/` and read individual `package.json` for the full list and dependency graph. Key layers: `flux-core` → `flux-formula` → `flux-compiler` → `flux-action-core` → `flux-runtime` → `flux-react` → `flux-renderers-*`. Renderer packages: `flux-renderers-basic` (stable structural/display), `flux-renderers-form` (stable form fields), `flux-renderers-form-advanced` (stable composite fields), `flux-renderers-data` (stable data display), `flux-renderers-mobile` (mobile-native interaction: pull-refresh, infinite-scroll, swipe-cell, countdown, notice-bar), `flux-renderers-content` (NEW — content/feedback/media, app-level), `flux-renderers-layout` (NEW — layout/flow/actions, app-level), `flux-renderers-scheduling` (enterprise scheduling: Gantt, Kanban, Calendar, BarcodeInput), `flux-renderers-ai` (AI conversation renderer family: message bubble, streaming output, conversation management, tool calls, HITL, plus the framework-agnostic message engine + React adapter). See `docs/components/package-reorganization-analysis.md` for the package assignment rationale.

**Before reading source files for type signatures or hook APIs**, check `docs/handbook/quick-reference.md` first — it compresses the most-frequently-needed types, hooks, and renderer patterns into a single file, replacing the need to read `renderer-core.ts`, `runtime.ts`, `hooks.ts`, `schema.ts`, `actions.ts`, etc.

**Before changing product behavior**, check `docs/context/` first — `docs/context/project-context.md` is the current snapshot (active work, AI autonomy, documentation freshness, blockers); `docs/context/ai-autonomy-policy.md` defines when you may proceed vs. must stop (protected areas, autonomy levels); `docs/context/source-of-truth-and-precedence.md` decides which artifact wins on conflict. If documentation freshness is `stale`/`unknown`, or AI autonomy is not `implement`, restrict to research/plan-first per that policy.

---

## Commands

```bash
pnpm install                # install deps
pnpm dev                    # starts playground
pnpm typecheck              # all packages
pnpm build                  # all packages
pnpm test                   # all packages
pnpm lint                   # all packages
pnpm check                  # repo-wide static checks (see note below)
pnpm verify                 # full gate: typecheck → build → lint → test → check
pnpm --filter @nop-chaos/flux-runtime typecheck   # per package
```

`pnpm check` runs the repository's static-check chain (workspace-manifest-deps, oversized-code-files, i18n keys, etc.). Treat it as part of the verification checklist: **zero new hits beyond the registered pre-existing red list** (the registered list lives in `docs/logs/` — e.g. `check:oversized-code-files` pre-existing over-limit files that are registered governance debt). If your change adds a new hit, split/register it before finishing; do not claim "full-green" while `pnpm check` reports unregistered red.

`pnpm verify` runs all five gates in order and stops at the first failure. In plan frontmatter use the single aggregate key `verify: [verify]` and record one `pass verify <runId> exit=0 payload=<hash>` line; do not split the five commands into five verify keys. The individual commands above remain available for focused iteration.

Always run `typecheck`, `build`, and `lint` after making **CODE** changes. Run tests when relevant.

### Test Execution Strategy

1. Run full test suite once to identify failures.
2. Fix individually: single e2e spec via flux-test runner (e.g. `pnpm --filter @nop-chaos/flux-test-server exec flux-test run tests/e2e/flux/<spec>.flux-spec.ts`) or unit test via `pnpm --filter @nop-chaos/flux-runtime test -- --grep "test name"`. Playwright was fully removed from the repo (E-track E4, 2026-11); e2e runs on the self-hosted flux-test-server (real Chrome + in-page kernel driver).
3. Run full suite after all fixes pass.

**UI failure diagnosis may use page snapshots/screenshots for visual review** — multimodal models can read snapshot images directly（原 ui-review mission 政策，2026-08-28；mission-driver 已退役，政策保留）. Pass/fail verification MUST still be programmatic: `page.evaluate()`, `page.locator().innerHTML()`, `getComputedStyle()`. A screenshot alone is never test proof. Pass/fail verification MUST still be programmatic: `page.evaluate()`, `page.locator().innerHTML()`, `getComputedStyle()`. A screenshot alone is never test proof.

### Temporary Debug Artifacts

When you produce side artifacts during testing/debugging — e2e screenshots/CDP frame captures, dumpPageSchemaToFile HTML/JSON dumps, `inspect*.mjs` probe scripts, copied DOM fragments, captured network traces — write them under `<repo>/_tmp/`, **never** under `/tmp/`, `tests/e2e/`, `scripts/`, or any tracked directory. `_tmp/` is `.gitignore`d (line 19). Naming convention: `<topic>-inspect*.{mjs,png,html,json}` or `<topic>-<date>/`. Before finishing a task, delete artifacts that no longer have a purpose; keep the directory itself. If a probe script is worth keeping as regression coverage, promote it into `tests/e2e/` or `scripts/__tests__/` with proper review — do not leave it under `_tmp/`.

### Generated Visual Regression Artifacts

The `*-visual.flux-spec.ts` files under `tests/e2e/flux/` (e.g. `airtable-replica-visual`, `notion-replica-visual`, `sundial-replica-visual`, etc.) do NOT write PNG snapshots to disk: visual specs capture screenshots through the kernel `ft.screenshot` diagnostic channel (tagged into the run trace, fire-and-forget), and the only files the runner ever lands under `tests/e2e/artifacts/` are failure captures (`*.failed.png`, `packages/flux-test-server/src/artifacts.ts`). **Anything that does land there is a generated artifact, not source — it MUST NEVER be committed.**

Rationale:

- They are regenerated on every `pnpm test:e2e` run, so committing them only adds noise.
- Each replica subdirectory easily grows to several MB of binary data. The historical incident on 2026-09-01 showed 83 PNGs in `tests/e2e/artifacts/` totaling ~25 MB, which inflated a single diff against `origin/master` to 30+ MB and broke the export workflow.
- Binary diffs are not reviewable; reviewers cannot tell from a PR whether a screenshot change is intentional without opening the image.

Required behavior:

1. `tests/e2e/artifacts/` is `.gitignore`d (top-level `.gitignore`). Treat any attempt to `git add` files inside that directory as a mistake — abort the add, do not bypass with `git add -f`.
2. If a spec legitimately needs a baseline image for `toHaveScreenshot()` / `toMatchSnapshot()` style comparison, put the baseline under `tests/e2e/__snapshots__/` (which itself stays in `.gitignore`) or under `_tmp/baselines/` for ad-hoc local work, and configure the visual spec to regenerate baselines on demand.
   **Sole exception — opt-in visual snapshot baselines (2026-12-16 e2e visual snapshot plan)**: `tests/e2e/__snapshots__/visual/` IS committed to git (`.gitignore` re-includes it). These baselines are the "snapshot of a source-code version" consumed by `flux-test --visual compare` via `ft.expectVisualSnapshot(tag)`:
   - Baselines are updated only by explicitly re-recording: run `flux-test --visual write --spec <spec>` (or `FTS_VISUAL=write`), then commit the regenerated PNGs together with the code change that justifies them. `compare` never auto-writes a missing baseline — it fails and points at `--visual write`.
   - "Compare against a historical source version" = `git checkout <target-version>` → run the spec with `--visual write` to (re)record the baseline → return to your branch → run with `--visual compare`. A baseline is therefore version-pinned evidence, not a moving target.
   - Per-call `--visual-threshold` (YIQ per-pixel delta, default 0.1) and per-assertion `maxDiffRatio` / `ignoreRegions` (see `docs/handbook/e2e-test-diagnostic-guide.md` § Visual Snapshot Compare) control flake tolerance.
   - The failure boundary is unchanged: on a compare mismatch the runner writes `<spec>.visual-<tag>.actual.png` / `.diff.png` into `tests/e2e/artifacts/` — those stay generated artifacts and remain banned from commits.
3. If a screenshot needs to be shared with a reviewer or a downstream consumer, upload it to the team object store / OSS bucket and reference the URL in the PR description — do not paste binary files into the commit.
4. Pre-commit hygiene: before `git commit`, run `git status -s tests/e2e/artifacts/` and confirm there are no `A` / `M` entries. If there are, either delete the local file (preferred) or move it under `_tmp/`.
5. If you discover historically committed PNGs under `tests/e2e/artifacts/` (e.g. from a previous session that bypassed `.gitignore`), untrack them with `git rm -r --cached tests/e2e/artifacts/` AND delete the files from disk (`rm -rf tests/e2e/artifacts/`) — the visual specs will regenerate the PNGs on their next run, so leaving them on disk serves no purpose. Commit the untrack + deletion as a forward-only commit. Do **not** rewrite history with `git filter-repo` / BFG / interactive rebase unless the affected commits are still local-only (i.e., never pushed to `origin`), and even then prefer the forward-only untrack approach to avoid disrupting other contributors who may already have those commits locally.

Whenever e2e tests and unit tests both pass completely (full green), you MUST record this in the daily dev log at `docs/logs/{year}/{month}-{day}.md` with test counts/package summary, include that full-green verification status explicitly in the git commit message, and then commit all in-scope changes per `docs/age-guides/roadmap-goal-execution.md` (do not sweep unrelated work into the delivery commit). This provides reliable "known-good" baselines for future debugging.

---

## Docs Maintenance

**Docs live in `docs/`** and are the primary source of project knowledge. Always consult `docs/index.md` first for navigation. See `docs/logs/00-log-writing-guide.md` for log writing conventions and `docs/index.md` for directory roles.

### Mandatory Updates

After completing any significant **CODE CHANGE**, you MUST:

1. **Update the daily dev log** at `docs/logs/{year}/{month}-{day}.md` (reverse chronological, see `docs/logs/00-log-writing-guide.md` for format).
2. **Update relevant architecture docs** when changing:
   - Package boundaries or ownership → `docs/architecture/flux-runtime-module-boundaries.md`
   - Form/validation logic → `docs/architecture/form-validation.md`
   - Renderer props/hooks/React integration → `docs/architecture/renderer-runtime.md`
   - Slot/field metadata patterns → `docs/architecture/field-metadata-slot-modeling.md`
   - General architecture → `docs/architecture/flux-core.md`

### Plan Authoring And Execution

When creating, revising, executing, or auditing a file under `docs/plans/`, you MUST read `docs/age-guides/plan-authoring-and-execution.md` first. Plans are execution docs with explicit status, scope, exit criteria, and validation checklists. Re-audit the live repo before claiming completion.

---

## Documentation Map

| Path                                                                                                       | Owns                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/index.md`                                                                                            | authoritative docs navigation baseline                                                                                                                             |
| `docs/context/`                                                                                            | project context · autonomy policy · source-of-truth precedence · codebase map                                                                                      |
| `docs/architecture/` · `docs/components/`                                                                  | technical owner docs · component contracts                                                                                                                         |
| `docs/references/` · `flux-guide/`                                                                         | 外部收集的参考资料（转录/语料与厂商调研）与 quick/lookup references · flux-guide/ = 消费者教程/AI-facing Flux guide set（含操作型教程 theming-and-skins-tutorial） |
| `docs/plans/` · `docs/backlog/`                                                                            | accepted-plan execution · roadmaps and work-item status                                                                                                            |
| `docs/audits/` · `docs/analysis/` · `docs/lessons/` · `docs/bugs/` · `docs/testing/` · `docs/logs/{year}/` | audits · tradeoffs · lessons · regressions · proof · append-only dev log                                                                                           |
| `docs/skills/` · `.agents/skills/`                                                                         | prompt accumulation · operational skills                                                                                                                           |
| `docs/plans/` · `docs/backlog/` · `docs/age-guides/`                                                       | accepted-plan execution · roadmaps · AGE workflow guides                                                                                                           |
| on-demand: `docs/discussions/` · `docs/examples/` · `docs/archive/`                                        | clarifications · skeletons · archived history                                                                                                                      |

## Task Routing

Classify the task before acting; then read the matching guide/owner doc first. The detailed `By Task` table below remains the authoritative high-frequency route list.

| You are about to...                                  | Read first                                                                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| follow the default workflow or a dated record        | `docs/index.md` §Recommended Default Path · `docs/logs/00-log-writing-guide.md`                                                                                                                                           |
| draft, execute, or close a plan                      | `docs/age-guides/plan-authoring-and-execution.md`（含 Local Additions）· `docs/backlog/00-roadmap-authoring-guide.md` · `docs/age-guides/roadmap-goal-execution.md` · `tools/commit-plan.mjs` · latest `docs/logs/` entry |
| run roadmap execution in explicit fast/parallel mode | `docs/age-guides/parallel-roadmap-execution.md` + `docs/age-guides/roadmap-goal-execution.md`                                                                                                                             |
| clarify a fuzzy requirement                          | `.agents/skills/nop-grillme/SKILL.md`                                                                                                                                                                                     |
| commit, rebase, search history                       | `.agents/skills/nop-git/SKILL.md`                                                                                                                                                                                         |
| place or name any document                           | `docs/age-guides/doc-organization.md`                                                                                                                                                                                     |
| record or triage an unresolved issue                 | `docs/age-guides/issue-writing.md`                                                                                                                                                                                        |
| review or audit a slice                              | `docs/audits/00-audit-execution-guide.md` · `docs/skills/README.md`                                                                                                                                                       |
| find a how-to guide                                  | `docs/index.md`                                                                                                                                                                                                           |
| understand docs ownership or routing                 | `docs/index.md` · `docs/context/source-of-truth-and-precedence.md`                                                                                                                                                        |

## Documentation Routing

**`docs/index.md` is the authoritative docs navigation baseline.** The tables below cover only the most frequent agent workflows.

### By Task

| Task                                                                                  | Read first                                                                  | Then read                                                                                                                               |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Introduce a new renderer or new renderer package**                                  | `docs/references/new-renderer-introduction-audit.md`                        | `docs/references/complex-component-design-process.md`, `docs/references/renderer-implementation-guidelines.md`                          |
| Look up types, hooks, store APIs, or renderer patterns                                | `docs/handbook/quick-reference.md`                                          | Source files only if quick-reference lacks the detail                                                                                   |
| Modify any renderer component (JSX, props, hooks)                                     | `docs/handbook/quick-reference.md`, `docs/architecture/renderer-runtime.md` | `docs/references/renderer-interfaces.md`                                                                                                |
| Add or change a renderer's styling, className, or layout                              | `docs/architecture/styling-system.md`                                       | `docs/architecture/theme-compatibility.md`                                                                                              |
| Choose the right layout component (page vs container vs flex)                         | `docs/architecture/layout-selection-guide.md`                               | `docs/components/page/design.md`, `docs/components/container/design.md`                                                                 |
| Change CSS, Tailwind utilities, or design tokens                                      | `docs/architecture/styling-system.md` → "Renderer Styling Contract" section | `docs/architecture/renderer-markers-and-selectors.md`                                                                                   |
| Work on Flow Designer canvas, nodes, edges, or interactions                           | `docs/architecture/flow-designer/design.md`                                 | `docs/architecture/flow-designer/collaboration.md`, `docs/architecture/flow-designer/canvas-adapters.md`                                |
| Work on Report Designer or Spreadsheet Editor                                         | `docs/architecture/report-designer/design.md`                               | `docs/architecture/report-designer/config-schema.md`, `docs/architecture/report-designer/inspector-design.md`                           |
| Draft, execute, or audit a plan under `docs/plans/`                                   | `docs/age-guides/plan-authoring-and-execution.md`                           | `docs/age-guides/log-writing.md`                                                                                                        |
| Change form validation, error display, or field participation                         | `docs/architecture/form-validation.md`                                      | `docs/architecture/flux-runtime-module-boundaries.md`                                                                                   |
| Add new actions, event handlers, or `xui:import` usage                                | `docs/architecture/action-scope-and-imports.md`                             | `docs/architecture/renderer-runtime.md`                                                                                                 |
| Change package boundaries, create a new package, or move code                         | `docs/architecture/flux-runtime-module-boundaries.md`                       | `docs/architecture/frontend-baseline.md`                                                                                                |
| Change core architecture (compilation, scope, expressions)                            | `docs/architecture/flux-core.md`                                            | `docs/references/terminology.md`                                                                                                        |
| **Extend `RendererEnv` / add new IO type / implement host fetcher/stream/openSocket** | `docs/architecture/renderer-env.md`                                         | `docs/references/new-renderer-introduction-audit.md` (INV-1/INV-2), `docs/discussions/2026-07-21-env-stream-and-websocket-extension.md` |
| Write Flux JSON schema or look up component JSON fields                               | `flux-guide/README.md`                                                      | `flux-guide/01-quickstart.md`, or the topic file under `flux-guide/` matching the component type                                        |
| Run or debug e2e tests (flux-test runner, real Chrome)                                | `docs/handbook/e2e-test-diagnostic-guide.md`                                | `packages/flux-test-server/`（Playwright 已于 E4 移除，`playwright.config.ts` 不存在）                                                  |
| Debug a CSS class not being generated in a monorepo package                           | `docs/bugs/14-tailwind-v4-monorepo-content-scan-canvas-invisible-fix.md`    | `apps/playground/src/styles.css` (check `@source` directive)                                                                            |

### By Code Location

| When touching this code                                            | Read this                                                                                                                     |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `packages/flux-core/src/`                                          | `docs/architecture/flux-core.md`, `docs/references/terminology.md`                                                            |
| `packages/flux-runtime/src/`                                       | `docs/architecture/flux-runtime-module-boundaries.md`, `docs/architecture/form-validation.md`                                 |
| `packages/flux-react/src/`                                         | `docs/architecture/renderer-runtime.md`, `docs/architecture/field-metadata-slot-modeling.md`                                  |
| `packages/flux-renderers-*/src/`                                   | `docs/architecture/styling-system.md`, `docs/architecture/renderer-runtime.md`, `docs/architecture/layout-selection-guide.md` |
| `packages/ui/src/`                                                 | `docs/architecture/styling-system.md`, `docs/architecture/renderer-markers-and-selectors.md`                                  |
| `packages/flow-designer-*/src/`                                    | `docs/architecture/flow-designer/` (start with `design.md`)                                                                   |
| `packages/spreadsheet-*/src/` or `packages/report-designer-*/src/` | `docs/architecture/report-designer/` (start with `design.md`)                                                                 |
| `apps/playground/src/`                                             | `docs/architecture/playground-experience.md`                                                                                  |

### Key Principles

- **Renderer Styling Contract**: Layout renderers emit marker classes only; widget renderers are self-styled UI controls. → `docs/architecture/styling-system.md`
- **Spacing**: Use `stack-*`/`hstack-*` aliases, always explicit at usage site. → `docs/architecture/styling-system.md`
- **No BEM**: Use shadcn `data-slot`, flux semantic markers, and Tailwind visual classes. → `docs/architecture/renderer-markers-and-selectors.md`
- **Theme Independence**: No React ThemeProvider; CSS variables and stable class names. → `docs/architecture/theme-compatibility.md`
- **Tailwind v4 monorepo**: `@source "../../../packages"` in `styles.css`. → `docs/bugs/14-*.md`

---

## Code Conventions

### MANDATORY: UI Component Usage

**NEVER use raw HTML elements when `@nop-chaos/ui` provides a component.** This is mechanically enforced: `pnpm check:audit-ui-consistency-gaps` rule `raw-control-element` fails on any raw `<button|select|textarea|label>` JSX in `packages/*/src` non-test tsx; pre-existing adjudicated instances are registered as per-file `count` exemptions in `scripts/audit/ui-consistency-exemptions.mjs` (reason + source required) — growing a file beyond its registered count fails the gate, so new instances require either migrating to a ui component or registering an exemption through a plan.

Check `packages/ui/src/index.ts` for available components before writing JSX. If a needed component is missing, add it following shadcn/ui conventions (see `docs/architecture/styling-system.md`).

Available components (non-exhaustive — check `packages/ui/src/index.ts` for the full barrel): `Accordion`, `Alert`, `AlertDialog`, `AspectRatio`, `Avatar`, `Badge`, `Breadcrumb`, `Button`, `ButtonGroup`, `Calendar`, `Card`/`CardHeader`/`CardContent`/`CardFooter`, `Carousel`, `Checkbox`, `Collapsible`, `ColorPicker`, `Combobox`, `Command`, `ContextMenu`, `Dialog`/`Sheet`/`Drawer`, `DropdownMenu`, `Empty`, `Field`, `HoverCard`, `Input`, `InputGroup`, `InputOTP`, `Item`, `JsonViewer`, `Kbd`, `Label`, `Menubar`, `NavigationMenu`, `Pagination`, `Popover`, `Progress`, `RadioGroup`+`RadioGroupItem`, `Rating`, `ResizablePanelGroup`/`ResizablePanel`/`ResizableHandle`, `ScrollArea`, `Select`/`NativeSelect`, `Separator`, `Sidebar`, `Skeleton`, `Slider`, `Spinner`, `Switch`, `Table`/`TableHeader`/`TableBody`/`TableRow`/`TableHead`/`TableCell`, `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent`, `Textarea`, `Toaster`+`toast()`, `Toggle`, `ToggleGroup`, `Tooltip`. (List regenerated 2026-11-05, plan 857; note: `components/toolbar/` in the barrel exports `TextFormatControls`/`AlignmentControls`/`ClipboardControls`/`UndoRedoControls` — there is no `Toolbar` symbol.)

```tsx
import { Button, Input, Dialog, cn } from '@nop-chaos/ui';
```

### MANDATORY: Renderer Component Contract

All renderer components MUST follow the `RendererComponentProps` pattern. Read data from:

| Source          | What it provides                                         | When to use                               |
| --------------- | -------------------------------------------------------- | ----------------------------------------- |
| `props.props`   | Resolved runtime values (label, variant, placeholder...) | Reading schema-driven values              |
| `props.meta`    | Resolved meta (disabled, visible, className, testid)     | Checking control state                    |
| `props.regions` | Precompiled child render handles                         | Rendering child fragments via `.render()` |
| `props.events`  | Runtime event handlers from schema                       | Attaching click/change/submit handlers    |
| `props.helpers` | Stable runtime helpers                                   | render, evaluate, dispatch                |

**NEVER** access stores directly in renderers. Use the standard hooks:

| Need                   | Hook                         | Package                 |
| ---------------------- | ---------------------------- | ----------------------- |
| Runtime instance       | `useRendererRuntime()`       | `@nop-chaos/flux-react` |
| Current scope ref      | `useRenderScope()`           | `@nop-chaos/flux-react` |
| Reactive scope data    | `useScopeSelector(selector)` | `@nop-chaos/flux-react` |
| Action dispatch        | `useActionDispatcher()`      | `@nop-chaos/flux-react` |
| Current form           | `useCurrentForm()`           | `@nop-chaos/flux-react` |
| Current page           | `useCurrentPage()`           | `@nop-chaos/flux-react` |
| Render ad-hoc fragment | `useRenderFragment()`        | `@nop-chaos/flux-react` |
| Current node meta      | `useCurrentNodeMeta()`       | `@nop-chaos/flux-react` |

**NEVER** create ad-hoc React contexts or prop-drilling chains for data these hooks already provide.

### MANDATORY: React 19 Best Practices

- React 19 + React Compiler are the workspace baseline.
- Prefer plain render logic first. Do **not** add `useCallback` or `useMemo` by default.
- Prefer render-time derivation over `useEffect` + `setState` mirrors. Use `useEffect` only for external synchronization.
- `useEffectEvent`, `startTransition`, and `useDeferredValue` are not mandatory syntax migrations; use them only when they solve a concrete problem.

### MANDATORY: Styling Rules

1. **Layout renderers** (container, flex, page, panel) emit **marker classes ONLY**. No hardcoded `gap-4`, `flex`, `p-4`, or `grid`; styling comes from schema.
2. **Widget renderers** (table, condition-builder, etc.) are complete, styled UI controls. Internal layout classes are part of the visual design.
3. Use `cn()` from `@nop-chaos/ui` for class merging.
4. Use `stack-*`/`hstack-*` aliases for layout in schema.
5. See `docs/architecture/styling-system.md` for the full contract.

### General

- UTF-8 without BOM, ESM-first (`"type": "module"`), TypeScript strict mode.
- Default to no comments. Add one only after repeated debugging shows a constraint is easy to misread.
- Follow existing code style in each file.
- When a referenced file is not found at its expected path, check `docs/archive/` before concluding it does not exist.
- Docs should stay under 40 KB; split at 50 KB.
- Files over 500 lines should be evaluated for extraction. Split by responsibility into dedicated modules.
- When refactoring large files: create new files first → verify → replace original. See `docs/architecture/flux-core.md` for detailed steps.

### Build Artifacts

- **NEVER** emit `.js`, `.d.ts`, or `.js.map` into `packages/*/src/`. Build output goes to `dist/` only.
- Each `tsconfig.json` must use `noEmit: true` or specify `outDir` explicitly.
- `.gitignore` already excludes stray artifacts; delete and investigate if they appear.

### Package Structure and Imports

- Each package must expose a single source entry under `src/` such as `src/index.ts` or `src/index.tsx`, plus package config files like `tsconfig.json`, `tsconfig.build.json`, and `package.json`.
- Tests may be colocated as `*.test.ts` / `*.test.tsx` or grouped under `src/__tests__/`; do not assume a single `index.test.ts` layout.
- Use workspace protocol: `"@nop-chaos/flux-core": "workspace:*"`.
- Internal imports use relative paths within the same package.

### State Management and Testing

- Zustand vanilla stores (not React context stores). Use `use-sync-external-store` for React subscriptions.
- Vitest. Test files: `*.test.ts` or `*.test.tsx`, colocated or in `__tests__/`.

---

## Adding New Packages

Copy an existing package as template. Steps: create `packages/<name>/` → add `tsconfig.json` extending `../../tsconfig.base.json` → add alias in `vite.workspace-alias.ts` → add to root `tsconfig.json` project references → update `docs/logs/`.

---

## Commit Message Style

- Imperative mood: "Add feature" not "Added feature"
- Reference doc paths when relevant
- Keep messages concise and descriptive
- When a commit records a full-green state where unit tests and e2e both passed completely, the commit title/subject itself MUST explicitly mention `full-green verification` rather than leaving that status only in the commit body.

---

## Feature Deprecation

Follow `docs/skills/deprecated-feature-cleanup.md`. Core rule: code `@deprecated` + docs record before any removal.

---

## Test Strategy Tiers

When writing a plan under `docs/plans/`, declare a test strategy tier in the `## Test Strategy` section:

| Tier                  | When                                                                       | Expectation                                                                                       |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Must automate**     | Auth, public API contracts, streaming back-pressure, core regression paths | Write a failing test first, then implement. Proof items must precede Fix items in Execution Plan. |
| **Should have tests** | General features, non-critical paths                                       | Add tests in same PR; verify with commands + manual review.                                       |
| **Not applicable**    | Pure docs, comments, no behavioral change                                  | State reason in one line.                                                                         |

Changing external API, routing, or auth logic **must not** use "Not applicable".

## Verification Checklist

Before finishing any task:

- [ ] `pnpm verify` passes (typecheck → build → lint → test → check; stops at first failure)
- [ ] `pnpm typecheck` passes
- [ ] `pnpm build` passes
- [ ] `pnpm lint` passes (if applicable)
- [ ] `pnpm test` passes (if applicable)
- [ ] `pnpm check` passes — zero new hits beyond the registered pre-existing red list (see Commands section)
- [ ] Formatting handled by Husky pre-commit hook (no manual `format:check` needed)
- [ ] `docs/logs/` updated (for significant changes)
- [ ] Relevant architecture docs updated (if design changed)

## Collaboration Discipline

Default path: **one task → one agent conversation → one review-and-close chain → one PR**.

- The same conversation may chain through plan → review → implement → self-check → sign-off → archive. Switch "hats" between stages (see Fresh Context below).
- **Fresh Context**: When doing plan audit, closure audit, or independent re-review, input only the three-piece set: **task plan + diff summary + verification output**. Do not paste the full implementation process history.
- **Human gates**: Agent MUST NOT self-approve plan creation, closure, or merge. Ad-hoc commits still require an explicit ask; the one exception is the accepted-plan delivery commit via `tools/commit-plan.mjs --commit` (`docs/age-guides/roadmap-goal-execution.md`). This section makes the gate explicit for plans and audits too. Closure audit in particular MUST NOT run in the execution session: the executor must not self-audit, must not tick the closure-audit gate, and must not leave it `[ ]` as a "human gate" placeholder. The executor must spawn a fresh sub-agent session to audit until pass; if no independent agent is available, the plan stays open.
- **Chain vs gate**: Small bug fixes, docs, single-file changes may chain (implement → self-check → prepare review materials). Cross-module, contract, or architecture changes require explicit human gates between stages.
- Avoid opening multiple conversations for the same task — context splits make closure and accountability harder to align.

## Bug Fix Test Coverage Rule

After fixing any non-trivial bug, you MUST:

1. **Evaluate whether regression tests are needed.** If the bug had a non-obvious root cause, could be reintroduced by refactoring, or crossed package boundaries, add a test.
2. **Add tests that verify the correct result**, not just the absence of an error.
3. **Prefer adding new regression tests instead of rewriting or weakening existing ones.** Preserve prior coverage whenever possible.
4. **Record complex bugs** in `docs/bugs/` following `docs/age-guides/bug-fix-note.md`.
5. **Re-run the full test suite** after adding new tests to confirm nothing is broken.
