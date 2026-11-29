# 21. Tailwind compile() input is real CSS — `//` comments silently void following at-rules

> Date: 2026-11-30
> Severity: silent-failure (build exits 0, feature family absent)

## Scenario

WT5 wired a Tailwind v4 `compile()` pipeline for the console bundle with an `@theme { --color-*: hsl(var(--*)) }` block mapping shadcn semantic tokens. An interim version used a `//` line comment inside the input CSS. Result: `@theme` (and everything after it) was **silently ignored** — `bg-background`/`text-foreground` and the whole token utility family were absent from the generated CSS, the build exited 0 with no warning, and the regression was only noticed because the css artifact size moved 51KB→55KB after switching to `/* */`.

## Root Cause

`compile()` input is parsed as real CSS, where `//` is not a comment; the parser treats the line as garbage and drops the following at-rule block without emitting a diagnostic.

## 正确做法

In any hand-written Tailwind `compile()` input (build-console.mjs, build-report-viewer.mjs, future WT7 pipelines), use only `/* */` comments. Detect success by asserting generated-class presence (e.g. compiled CSS contains `.bg-background`), never by build exit code or artifact existence alone; artifact byte-size deltas are a weak secondary signal.

## 判定规则

Whenever a new `compile()`-based CSS pipeline is introduced or its input CSS edited, add a programmatic check that at least one utility from each `@theme` token family appears in the output. Treat `//` inside `compile()` input CSS as a defect even if the build is green.
