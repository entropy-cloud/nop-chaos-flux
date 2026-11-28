import { createGithubReporter } from './github.js';
import { createHtmlReporter } from './html.js';
import { createJsonReporter } from './json.js';
import { createJunitReporter } from './junit.js';
import { createTerminalReporter } from './terminal.js';
import type { FluxTestReporter } from './types.js';

export type { FluxTestReporter, ReporterFileOutput, ReporterOutput } from './types.js';
export { renderTerminal } from './terminal.js';
export { renderJsonV2 } from './json.js';
export { renderJunitXml, escapeXml, cdata } from './junit.js';
export { renderGithubAnnotations, repoRelativeSpecPath } from './github.js';

export const BUILTIN_REPORTER_NAMES = ['list', 'json', 'junit', 'github', 'html'] as const;

function createByName(name: string, arg?: string, specsDir?: string): FluxTestReporter {
  switch (name) {
    case 'list':
      return createTerminalReporter();
    case 'json':
      return createJsonReporter(arg ? { path: arg } : {});
    case 'junit':
      return createJunitReporter(arg ? { path: arg } : {});
    case 'github':
      return createGithubReporter();
    case 'html':
      if (!arg) throw new Error("flux-test: the html reporter requires an output dir ('--reporter html=./flux-report')");
      return createHtmlReporter({ dir: arg, specsDir });
    default:
      throw new Error(`flux-test: unknown reporter '${name}' (available: ${BUILTIN_REPORTER_NAMES.join(', ')})`);
  }
}

/**
 * Parse a `--reporter` combo like `list,junit=./report.xml,github` into
 * reporter instances. No IO here — file outputs are returned via
 * `ReporterOutput.files[]` for the caller (CLI) to write.
 */
export function resolveReporters(spec: string, options?: { specsDir?: string }): FluxTestReporter[] {
  const reporters: FluxTestReporter[] = [];
  for (const entry of spec.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    const name = eq >= 0 ? trimmed.slice(0, eq) : trimmed;
    const arg = eq >= 0 ? trimmed.slice(eq + 1) : undefined;
    reporters.push(createByName(name, arg || undefined, options?.specsDir));
  }
  if (reporters.length === 0) throw new Error(`flux-test: no reporter in '--reporter ${spec}' (available: ${BUILTIN_REPORTER_NAMES.join(', ')})`);
  return reporters;
}
