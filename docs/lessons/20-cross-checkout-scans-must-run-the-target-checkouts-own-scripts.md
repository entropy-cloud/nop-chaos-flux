# 20. Cross-checkout scans must run the target checkout's own scripts

> Date: 2026-11-30
> Severity: verification-evidence (can silently invalidate HEAD/baseline comparisons)

## Scenario

WT5 closure verification compared advisory-scanner output between a HEAD worktree and the working tree. The comparison was executed by invoking the **master checkout's** `scripts/audit/*.mjs` while working "in" the HEAD worktree. Result: both scans measured the same tree; the recorded "HEAD == working tree, 48=48 全等" evidence was invalid, and a real +7/+7 scanner delta (partly from the delivering work item's own files) was mis-attributed to unrelated in-flight work.

## Root Cause

`scripts/audit/shared.mjs` anchors `rootDir = path.join(__dirname, '..', '..')` — the scanner always scans the repo root that **contains the script file**, not `process.cwd()`. Running checkout A's script from checkout B's directory silently measures A.

## 正确做法

For any HEAD/baseline vs working-tree comparison of self-locating tools, create a throwaway worktree of the base commit (`git worktree add <tmp> <base> --detach`), run **each checkout's own copy** of the script (`node /abs/path/<checkout>/scripts/...`), diff the outputs, then remove the worktree. Sanity-check provenance before trusting a diff: the base scan must not contain symbols that only exist in the working tree (new modules, renamed files).

## 判定规则

Before citing a cross-checkout scan delta as evidence, verify the script you ran lives in the checkout it measured: check the tool for `__dirname`/`import.meta.url`-anchored roots first; if present, one script per checkout, invoked by absolute path. A provenance spot-check (base output must lack working-tree-only symbols) is mandatory before the delta is recorded in a plan/log.
