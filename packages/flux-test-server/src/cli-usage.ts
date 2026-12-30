/** CLI usage text for `--help` / `-h` (2026-12-30 e2e23 Phase 2 footgun fix). */
const USAGE_LINES: string[] = [
  'flux-test — self-hosted e2e runner (real Chrome + in-page kernel driver)',
  '',
  'Usage: flux-test [flags]                      # full suite over --dir (default tests/e2e/flux)',
  '       flux-test --spec <path> [--spec <path>...]   # one or more specs',
  '       flux-test --dir <dir>                  # every *.flux-spec.ts under dir',
  '       flux-test daemon status|stop           # daemon control (position-0 subcommand only)',
  '',
  'Common flags:',
  '  --spec <path> (repeatable)  run specific spec files',
  '  --dir <dir>                 run every *.flux-spec.ts under a directory',
  '  --base-url <url>            playground base url (default: worktree-derived port)',
  '  --timeout <ms>              per-case timeout (default 30000)',
  '  --workers <n> / --serial    parallelism control',
  '  --report <path> / --reporter <spec>  run report output',
  '  --help / -h                 this usage text',
  '',
  'No positional arguments: a bare `cli.js <spec>` or `run` is rejected — specs need --spec.',
];

/** Nearest-flag hint for a rejected positional (fail-loud replacement for the
 * old silent-ignore behavior that made `cli.js <spec>` / `run` start a full
 * 259-spec suite). */
function suggestFlagFor(positional: string): string {
  if (positional === 'run' || positional === 'start') {
    return `'${positional}' is not a command — flux-test has no subcommands; pass specs with --spec <path>`;
  }
  if (/\.flux-spec\.ts$/.test(positional) || positional.includes('/')) {
    return `to run one spec use --spec ${positional}`;
  }
  if (positional === 'help') {
    return 'to print usage use --help';
  }
  return `no positional arguments are accepted — flags like --spec <path> / --dir <dir> carry the values`;
}

/** Print the `--help` usage text (CLI 本职：向终端输出用法). */
export function printUsage(): void {
  for (const line of USAGE_LINES) {
    // eslint-disable-next-line no-console -- CLI 的本职就是输出用法说明
    console.log(line);
  }
}

/** Stderr report for rejected positionals; returns true when any were found. */
export function reportUnexpectedPositionals(positionals: string[]): boolean {
  if (positionals.length === 0) return false;
  console.error(
    `flux-test: unexpected positional argument(s): ${positionals.map((p) => `'${p}'`).join(', ')}`,
  );
  for (const positional of positionals.slice(0, 5)) {
    console.error(`flux-test: ${suggestFlagFor(positional)}`);
  }
  console.error('flux-test: usage: flux-test [--spec <path>...] [--dir <dir>] [--base-url <url>] --help for all flags');
  return true;
}
