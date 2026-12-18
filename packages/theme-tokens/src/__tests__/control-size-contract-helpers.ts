// Pure helpers for the M1-WI5 control size / density / field typography contract test
// (kept out of the test file for the 500-line budget).

export const CONTROL_TOKEN_FAMILY =
  /^--(?:control|field|fieldset|selection|switch|radio)-[a-z0-9-]+$/;
const GENERIC_SCALE_TOKEN = /^--(?:padding|gap|text)-\d+$/;

export const EXPECTED_CONTROL_TOKENS: Readonly<Record<string, string>> = {
  '--control-height-xs': '1.5rem',
  '--control-height-sm': '1.75rem',
  '--control-height-md': '2rem',
  '--control-height-lg': '2.25rem',
  '--field-textarea-min-height': '4rem',
  '--control-padding-x': '0.625rem',
  '--control-padding-x-compact': '0.5rem',
  '--field-padding-x': '0.75rem',
  '--control-icon-size-xs': '0.75rem',
  '--control-icon-size-sm': '0.875rem',
  '--control-icon-size-md': '1rem',
  '--control-gap-xs': '0.25rem',
  '--control-gap-md': '0.375rem',
  '--control-font-size-xs': '0.75rem',
  '--control-font-size-sm': '0.875rem',
  '--control-font-size-base': '1rem',
  '--control-font-size-compact': '0.8rem',
  '--control-line-height-xs': 'calc(1 / 0.75)',
  '--control-line-height-sm': 'calc(1.25 / 0.875)',
  '--control-line-height-base': 'calc(1.5 / 1)',
  '--control-font-weight': '500',
  '--field-label-font-size': '13px',
  '--field-label-line-height': '1.4',
  '--field-label-font-weight': '500',
  '--field-label-padding-top': '6px',
  '--field-message-font-size': '12px',
  '--field-message-line-height': '1.4',
  '--field-remark-font-size': '11px',
  '--fieldset-legend-font-size': '0.875rem',
  '--fieldset-legend-font-weight': '500',
  '--control-border-width': '1px',
  '--control-ring-width': '3px',
  '--control-disabled-opacity': '0.5',
  '--control-radius': 'var(--radius)',
  '--control-radius-compact': 'min(var(--radius-md), 10px)',
  '--selection-control-size': '1rem',
  '--selection-control-radius': '4px',
  '--selection-control-indicator-size': '0.875rem',
  '--radio-indicator-size': '0.5rem',
  '--switch-width-sm': '24px',
  '--switch-height-sm': '14px',
  '--switch-width-md': '32px',
  '--switch-height-md': '18.4px',
  '--switch-thumb-size-sm': '0.75rem',
  '--switch-thumb-size-md': '1rem',
};

export interface ControlTokenDeclaration {
  name: string;
  value: string;
  scope: string;
}

export function listTokenDeclarations(maskedBody: string): Array<{ name: string; value: string }> {
  const declarations: Array<{ name: string; value: string }> = [];
  let depth = 0;
  let current = '';
  const flush = (): void => {
    const colon = current.indexOf(':');
    if (colon >= 0) {
      const name = current.slice(0, colon).trim();
      if (/^--[a-z0-9-]+$/i.test(name)) {
        declarations.push({ name, value: current.slice(colon + 1).trim() });
      }
    }
    current = '';
  };
  for (const char of maskedBody) {
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    if (char === ';' && depth === 0) flush();
    else current += char;
  }
  flush();
  return declarations;
}

const ALLOWED_VAR_REFERENCES = new Set(['--radius', '--radius-md']);
const TOKEN_REFERENCE = /var\(\s*(--[a-z0-9-]+)\s*\)/gi;

export function validateControlTokenRegistry(
  declarations: readonly ControlTokenDeclaration[],
): string[] {
  const issues: string[] = [];
  const familyDeclarations: ControlTokenDeclaration[] = [];
  for (const declaration of declarations) {
    if (GENERIC_SCALE_TOKEN.test(declaration.name)) {
      issues.push(`generic numeric scale token ${declaration.name} is forbidden`);
      continue;
    }
    if (!CONTROL_TOKEN_FAMILY.test(declaration.name)) continue;
    familyDeclarations.push(declaration);
    if (declaration.name === '--selection-control-border-width') {
      issues.push(
        '--selection-control-border-width duplicates --control-border-width and must not be declared',
      );
    }
    if (/!important/i.test(declaration.value)) {
      issues.push(`${declaration.name} must not use !important`);
    }
    for (const match of declaration.value.matchAll(TOKEN_REFERENCE)) {
      if (!ALLOWED_VAR_REFERENCES.has(match[1]!)) {
        issues.push(`${declaration.name} must not reference scale/shared token ${match[1]}`);
      }
    }
    if (!(declaration.name in EXPECTED_CONTROL_TOKENS)) {
      issues.push(`unexpected control-family token ${declaration.name}`);
    }
  }

  for (const [name, expectedValue] of Object.entries(EXPECTED_CONTROL_TOKENS)) {
    const matches = familyDeclarations.filter((declaration) => declaration.name === name);
    if (matches.length === 0) {
      issues.push(`missing control token ${name}`);
      continue;
    }
    if (matches.length > 1) {
      const scopes = [...new Set(matches.map((declaration) => declaration.scope))].join(', ');
      issues.push(`duplicate control token ${name} declared ${matches.length} times (${scopes})`);
    }
    for (const declaration of matches) {
      if (declaration.scope !== 'bare-root') {
        issues.push(`${name} must be declared only in bare :root (found in ${declaration.scope})`);
      }
      if (declaration.value !== expectedValue) {
        issues.push(`${name} expected ${expectedValue} but found ${declaration.value}`);
      }
    }
  }
  return issues;
}

function tokenReference(token: string): RegExp {
  return new RegExp(`var\\(\\s*${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\)`);
}

function hasLiteralOrToken(source: string, literal: string, token: string): boolean {
  return source.includes(literal) || tokenReference(token).test(source);
}

function hasLiteralOrTypography(
  source: string,
  literal: string,
  sizeToken: string,
  lineHeightToken: string,
): boolean {
  return (
    source.includes(literal) ||
    (tokenReference(sizeToken).test(source) && tokenReference(lineHeightToken).test(source))
  );
}

/**
 * M1-WI10: the live field CSS consumes the WI5 token by exact name. Literal
 * tolerance is gone on purpose — the migration is only done when the
 * declaration reads `var(--token)`, not when it still repeats the frozen value.
 */
export function hasCssToken(maskedBody: string, property: string, token: string): boolean {
  const match = new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+);`).exec(maskedBody);
  const value = match?.[1]?.trim();
  return value === `var(${token})`;
}

type ControlSourceKey =
  | 'badge'
  | 'button'
  | 'checkbox'
  | 'field'
  | 'input'
  | 'label'
  | 'nativeSelect'
  | 'radioGroup'
  | 'select'
  | 'switch'
  | 'tabs'
  | 'textarea'
  | 'toggle';
type ControlSources = Record<ControlSourceKey, string>;

function requireLiteralOrToken(
  issues: string[],
  sources: ControlSources,
  key: ControlSourceKey,
  literal: string,
  token: string,
): void {
  if (!hasLiteralOrToken(sources[key], literal, token)) {
    issues.push(`${key}: expected literal "${literal}" or var(${token})`);
  }
}

function requireTypography(
  issues: string[],
  sources: ControlSources,
  key: ControlSourceKey,
  literal: string,
  sizeToken: string,
  lineHeightToken: string,
): void {
  if (!hasLiteralOrTypography(sources[key], literal, sizeToken, lineHeightToken)) {
    issues.push(
      `${key}: expected literal "${literal}" or var(${sizeToken}) + var(${lineHeightToken})`,
    );
  }
}

function requireLiteral(
  issues: string[],
  sources: ControlSources,
  key: ControlSourceKey,
  literal: string,
): void {
  if (!sources[key].includes(literal)) {
    issues.push(`${key}: expected literal "${literal}"`);
  }
}

export function heightCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  for (const [literal, token] of [
    ['h-6', '--control-height-xs'],
    ['h-7', '--control-height-sm'],
    ['h-8', '--control-height-md'],
    ['h-9', '--control-height-lg'],
  ]) {
    requireLiteralOrToken(issues, sources, 'button', literal!, token!);
  }
  for (const [literal, token] of [
    ['h-7', '--control-height-sm'],
    ['h-8', '--control-height-md'],
  ]) {
    requireLiteralOrToken(issues, sources, 'input', literal!, token!);
  }
  for (const [literal, token] of [
    ['h-7', '--control-height-sm'],
    ['h-8', '--control-height-md'],
    ['h-9', '--control-height-lg'],
  ]) {
    requireLiteralOrToken(issues, sources, 'toggle', literal!, token!);
  }
  requireLiteralOrToken(issues, sources, 'select', 'h-7', '--control-height-sm');
  requireLiteralOrToken(issues, sources, 'select', 'h-8', '--control-height-md');
  requireLiteralOrToken(issues, sources, 'nativeSelect', 'h-8', '--control-height-md');
  requireLiteralOrToken(issues, sources, 'tabs', 'h-8', '--control-height-md');
  requireLiteralOrToken(issues, sources, 'textarea', 'min-h-16', '--field-textarea-min-height');

  for (const [literal, token] of [
    ['size-6', '--control-height-xs'],
    ['size-7', '--control-height-sm'],
    ['size-8', '--control-height-md'],
    ['size-9', '--control-height-lg'],
  ]) {
    requireLiteralOrToken(issues, sources, 'button', literal!, token!);
  }
  for (const [literal, token] of [
    ['min-w-7', '--control-height-sm'],
    ['min-w-8', '--control-height-md'],
    ['min-w-9', '--control-height-lg'],
  ]) {
    requireLiteralOrToken(issues, sources, 'toggle', literal!, token!);
  }
  requireLiteralOrToken(issues, sources, 'input', 'file:h-6', '--control-height-xs');
  return issues;
}

export function paddingCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  requireLiteralOrToken(issues, sources, 'button', 'px-2', '--control-padding-x-compact');
  requireLiteralOrToken(issues, sources, 'button', 'px-2.5', '--control-padding-x');
  requireLiteralOrToken(issues, sources, 'toggle', 'px-2.5', '--control-padding-x');
  requireLiteralOrToken(issues, sources, 'select', 'pl-2.5', '--control-padding-x');
  requireLiteralOrToken(issues, sources, 'nativeSelect', 'pl-2.5', '--control-padding-x');
  requireLiteralOrToken(issues, sources, 'textarea', 'px-2.5', '--control-padding-x');
  requireLiteralOrToken(issues, sources, 'input', 'px-2', '--control-padding-x-compact');
  requireLiteralOrToken(issues, sources, 'input', 'px-3', '--field-padding-x');

  for (const fragment of [
    'has-data-[icon=inline-end]:pr-2',
    'has-data-[icon=inline-start]:pl-2',
    'has-data-[icon=inline-end]:pr-1.5',
    'has-data-[icon=inline-start]:pl-1.5',
  ]) {
    requireLiteral(issues, sources, 'button', fragment);
    requireLiteral(issues, sources, 'toggle', fragment);
  }
  requireLiteral(issues, sources, 'select', 'pr-2');
  // M1-WI7: the shared 10px start padding moved to the token form in the
  // components layer (same 0.625rem value as the old pl-2.5 literal).
  requireLiteralOrToken(issues, sources, 'select', 'pl-2.5', '--control-padding-x');
  requireLiteral(issues, sources, 'nativeSelect', 'pr-8');
  requireLiteral(issues, sources, 'tabs', 'pr-1');
  requireLiteral(issues, sources, 'tabs', 'pl-1');
  requireLiteral(issues, sources, 'input', 'file:h-6');
  return issues;
}

export function chromeCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  for (const [literal, token] of [
    ['size-3', '--control-icon-size-xs'],
    ['size-3.5', '--control-icon-size-sm'],
    ['size-4', '--control-icon-size-md'],
  ]) {
    requireLiteralOrToken(issues, sources, 'button', literal!, token!);
  }
  // Toggle has no xs icon tier (default/sm/lg only): sm is 3.5, base is 4.
  for (const [literal, token] of [
    ['size-3.5', '--control-icon-size-sm'],
    ['size-4', '--control-icon-size-md'],
  ]) {
    requireLiteralOrToken(issues, sources, 'toggle', literal!, token!);
  }
  requireLiteralOrToken(issues, sources, 'button', 'gap-1', '--control-gap-xs');
  requireLiteralOrToken(issues, sources, 'button', 'gap-1.5', '--control-gap-md');
  requireLiteralOrToken(issues, sources, 'toggle', 'gap-1', '--control-gap-xs');
  requireLiteralOrToken(issues, sources, 'select', 'gap-1.5', '--control-gap-md');
  requireLiteralOrToken(issues, sources, 'tabs', 'gap-1.5', '--control-gap-md');

  for (const key of [
    'button',
    'input',
    'textarea',
    'select',
    'nativeSelect',
    'toggle',
    'tabs',
  ] as const) {
    requireLiteralOrToken(issues, sources, key, 'rounded-lg', '--control-radius');
  }
  requireLiteralOrToken(
    issues,
    sources,
    'button',
    'border border-transparent',
    '--control-border-width',
  );
  for (const key of [
    'input',
    'textarea',
    'select',
    'nativeSelect',
    'checkbox',
    'radioGroup',
  ] as const) {
    requireLiteralOrToken(issues, sources, key, 'border border-input', '--control-border-width');
  }
  requireLiteralOrToken(issues, sources, 'button', 'focus-visible:ring-3', '--control-ring-width');
  for (const key of ['toggle', 'tabs', 'badge'] as const) {
    requireLiteralOrToken(issues, sources, key, 'focus-visible:ring-[3px]', '--control-ring-width');
  }
  for (const key of ['button', 'input', 'toggle', 'tabs', 'checkbox', 'radioGroup'] as const) {
    requireLiteralOrToken(
      issues,
      sources,
      key,
      'disabled:opacity-50',
      '--control-disabled-opacity',
    );
  }
  requireLiteralOrToken(
    issues,
    sources,
    'switch',
    'data-disabled:opacity-50',
    '--control-disabled-opacity',
  );
  return issues;
}

export function radiusCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  for (const key of ['button', 'select', 'nativeSelect'] as const) {
    requireLiteralOrToken(
      issues,
      sources,
      key,
      'rounded-[min(var(--radius-md),10px)]',
      '--control-radius-compact',
    );
  }
  requireLiteral(issues, sources, 'button', 'rounded-[min(var(--radius-md),12px)]');
  requireLiteral(issues, sources, 'toggle', 'rounded-[min(var(--radius-md),12px)]');
  // M1-WI7: the NativeSelect xs tier keeps the rounded-md preset formula
  // (calc(var(--radius) - 2px) = 10px) as a literal inside the carrier CSS;
  // the old utility spelling data-[size=xs]:rounded-md is the same value.
  const nativeSelectXs =
    sources.nativeSelect.includes('data-[size=xs]:rounded-md') ||
    (sources.nativeSelect.includes('rounded-[calc(var(--radius)-2px)]') &&
      sources.nativeSelect.includes("[data-size='xs']"));
  if (!nativeSelectXs) {
    issues.push('nativeSelect: expected literal "data-[size=xs]:rounded-md"');
  }
  // M1-WI8: TabsTrigger's `rounded-md` moved into the carrier as the explicit
  // preset formula (calc(var(--radius) - 2px)); the bare utility is no longer
  // an acceptable expectation.
  if (!sources.tabs.includes('rounded-[calc(var(--radius)-2px)]')) {
    issues.push('tabs: expected explicit "rounded-[calc(var(--radius)-2px)]"');
  }
  return issues;
}

export function selectionSwitchCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  requireLiteralOrToken(issues, sources, 'checkbox', 'size-4', '--selection-control-size');
  requireLiteralOrToken(issues, sources, 'radioGroup', 'size-4', '--selection-control-size');
  requireLiteralOrToken(
    issues,
    sources,
    'checkbox',
    '[&>svg]:size-3.5',
    '--selection-control-indicator-size',
  );
  requireLiteralOrToken(issues, sources, 'checkbox', 'size-2', '--radio-indicator-size');
  requireLiteralOrToken(issues, sources, 'radioGroup', 'size-2', '--radio-indicator-size');
  requireLiteralOrToken(issues, sources, 'checkbox', 'rounded-[4px]', '--selection-control-radius');
  requireLiteral(issues, sources, 'checkbox', 'rounded-full');
  requireLiteral(issues, sources, 'radioGroup', 'rounded-full');
  requireLiteralOrToken(
    issues,
    sources,
    'switch',
    'data-[size=default]:w-[32px]',
    '--switch-width-md',
  );
  requireLiteralOrToken(
    issues,
    sources,
    'switch',
    'data-[size=default]:h-[18.4px]',
    '--switch-height-md',
  );
  requireLiteralOrToken(issues, sources, 'switch', 'data-[size=sm]:w-[24px]', '--switch-width-sm');
  requireLiteralOrToken(issues, sources, 'switch', 'data-[size=sm]:h-[14px]', '--switch-height-sm');
  requireLiteralOrToken(
    issues,
    sources,
    'switch',
    'group-data-[size=default]/switch:size-4',
    '--switch-thumb-size-md',
  );
  requireLiteralOrToken(
    issues,
    sources,
    'switch',
    'group-data-[size=sm]/switch:size-3',
    '--switch-thumb-size-sm',
  );
  return issues;
}

export function typographyCompatibilityIssues(sources: ControlSources): string[] {
  const issues: string[] = [];
  requireTypography(
    issues,
    sources,
    'button',
    'text-xs',
    '--control-font-size-xs',
    '--control-line-height-xs',
  );
  for (const key of ['button', 'toggle', 'select', 'nativeSelect', 'input', 'textarea'] as const) {
    requireTypography(
      issues,
      sources,
      key,
      'text-sm',
      '--control-font-size-sm',
      '--control-line-height-sm',
    );
  }
  requireTypography(
    issues,
    sources,
    'tabs',
    'text-sm',
    '--control-font-size-sm',
    '--control-line-height-sm',
  );
  for (const key of ['input', 'textarea'] as const) {
    requireTypography(
      issues,
      sources,
      key,
      'text-base',
      '--control-font-size-base',
      '--control-line-height-base',
    );
    requireTypography(
      issues,
      sources,
      key,
      'md:text-sm',
      '--control-font-size-sm',
      '--control-line-height-sm',
    );
  }
  requireTypography(
    issues,
    sources,
    'nativeSelect',
    'data-[size=xs]:text-xs',
    '--control-font-size-xs',
    '--control-line-height-xs',
  );
  requireLiteralOrToken(issues, sources, 'button', 'text-[0.8rem]', '--control-font-size-compact');
  requireLiteralOrToken(issues, sources, 'toggle', 'text-[0.8rem]', '--control-font-size-compact');
  for (const key of ['button', 'toggle', 'tabs'] as const) {
    requireLiteralOrToken(issues, sources, key, 'font-medium', '--control-font-weight');
  }
  return issues;
}
