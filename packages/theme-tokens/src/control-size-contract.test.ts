/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  CONTROL_TOKEN_FAMILY,
  EXPECTED_CONTROL_TOKENS,
  chromeCompatibilityIssues,
  hasCssToken,
  heightCompatibilityIssues,
  listTokenDeclarations,
  paddingCompatibilityIssues,
  radiusCompatibilityIssues,
  selectionSwitchCompatibilityIssues,
  typographyCompatibilityIssues,
  validateControlTokenRegistry,
  type ControlTokenDeclaration,
} from './__tests__/control-size-contract-helpers';
import {
  scanCssBlocks,
  THEME_SELECTORS,
  validatePageSkinDeclaration,
} from './__tests__/token-contract-helpers';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const readSource = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const EXPECTED_SPACE_TOKENS = [
  '--space-page-body',
  '--space-section-gap',
  '--space-block-gap',
  '--space-form-item-gap',
  '--space-fieldset-body-gap',
  '--space-form-actions-gap',
  '--space-form-body-to-actions',
  '--space-field-internal',
  '--space-field-label-gap',
  '--space-field-label-h-gap',
  '--space-tabs-content-gap',
];

const STYLES_RAW = readSource('packages/theme-tokens/src/styles.css');
// M2-WI18: the token :root blocks live inside the file's single @layer base
// block (WI3 contract). Unwrap that layer wrapper for the block scanner so the
// per-block scope semantics stay identical; the layer placement itself is
// asserted separately in the cascade-layer contract test.
const LAYER_WRAPPED = STYLES_RAW.match(/[\s\S]*^@layer base \{([\s\S]*)^}\n/m);
if (!LAYER_WRAPPED) throw new Error('styles.css must carry the M2-WI18 @layer base token wrapper');
const STYLES = LAYER_WRAPPED![1].replace(/^ {2}/gm, '');
const blocks = scanCssBlocks(STYLES);
const declarations: ControlTokenDeclaration[] = blocks.flatMap((block) => {
  const prelude = block.maskedPrelude.trim();
  const scope = prelude === ':root' ? 'bare-root' : prelude.slice(0, 80);
  return listTokenDeclarations(block.maskedBody).map(({ name, value }) => ({ name, value, scope }));
});
const rootDeclarations = listTokenDeclarations(
  blocks.find((block) => block.maskedPrelude.trim() === ':root')?.maskedBody ?? '',
);

// M1-WI7: Button/Input/Textarea/Select/NativeSelect/Toggle default skins moved
// into the components layer. Compatibility is checked against the carrier CSS
// with the @apply `-(--token)` shorthand normalized to the explicit
// `var(--token)` form the compatibility checkers match on.
const componentsCss = readSource('packages/ui/src/styles/components.css').replace(
  /-\((--(?:control|field|fieldset|selection|switch|radio)[a-z0-9-]+)\)/g,
  ' var($1) ',
);
// M1-WI7: slice the carrier per component family so one control's rule cannot
// satisfy another control's compatibility check.
function carrierFamilyRules(prefixes: string[]): string {
  // Strip comments so a leading comment cannot hide the selector token.
  const css = componentsCss.replace(/\/\*[\s\S]*?\*\//g, ' ');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) =>
      selector
        .split(',')
        .map((part) => part.trim())
        .some((part) =>
          prefixes.some(
            (prefix) =>
              part === prefix ||
              part.startsWith(`${prefix}[`) ||
              part.startsWith(`${prefix}:`) ||
              part.startsWith(`${prefix}.`) ||
              part.startsWith(`${prefix} `) ||
              part.startsWith(`${prefix}-`),
          ),
        ),
    )
    .map(([block]) => block)
    .join('\n');
}

const button =
  readSource('packages/ui/src/components/ui/button.tsx') + carrierFamilyRules(['.nop-button']);
const input =
  readSource('packages/ui/src/components/ui/input.tsx') + carrierFamilyRules(['.nop-input']);
const textarea =
  readSource('packages/ui/src/components/ui/textarea.tsx') + carrierFamilyRules(['.nop-textarea']);
const select =
  readSource('packages/ui/src/components/ui/select.tsx') + carrierFamilyRules(['.nop-select']);
const nativeSelect =
  readSource('packages/ui/src/components/ui/native-select.tsx') +
  carrierFamilyRules(['.nop-native-select']);
const toggle =
  readSource('packages/ui/src/components/ui/toggle.tsx') + carrierFamilyRules(['.nop-toggle']);
// M1-WI8: Checkbox/RadioGroup/Switch/Tabs/Badge default skins moved into the
// components layer too; each family is sliced so one control's rule cannot
// satisfy another control's compatibility check.
const tabs =
  readSource('packages/ui/src/components/ui/tabs.tsx') + carrierFamilyRules(['.nop-ui-tabs']);
const checkbox =
  readSource('packages/ui/src/components/ui/checkbox.tsx') +
  carrierFamilyRules(['.nop-ui-checkbox']);
const radioGroup =
  readSource('packages/ui/src/components/ui/radio-group.tsx') +
  carrierFamilyRules(['.nop-ui-radio-group']);
const switchSource =
  readSource('packages/ui/src/components/ui/switch.tsx') +
  carrierFamilyRules(['.nop-ui-switch']);
const badge =
  readSource('packages/ui/src/components/ui/badge.tsx') + carrierFamilyRules(['.nop-ui-badge']);
const label = readSource('packages/ui/src/components/ui/label.tsx');
const field = readSource('packages/ui/src/components/ui/field.tsx');
const sources = {
  badge,
  button,
  checkbox,
  field,
  input,
  label,
  nativeSelect,
  radioGroup,
  select,
  switch: switchSource,
  tabs,
  textarea,
  toggle,
};

const stylingSystem = readSource('docs/architecture/styling-system.md');
const containerSpacing = readSource('docs/architecture/container-spacing-design.md');
const themeCompatibility = readSource('docs/architecture/theme-compatibility.md');
const audit = readSource('docs/audits/style-system-refactor/wi5-control-density-contract.md');

function cssBlock(selector: string, bodyFragment?: string) {
  const block = scanCssBlocks(readSource('packages/flux-react/src/default-spacing.css')).find(
    (candidate) =>
      candidate.prelude.includes(selector) &&
      (bodyFragment === undefined || candidate.maskedBody.includes(bodyFragment)),
  );
  expect(block, `missing default-spacing.css block ${selector}`).toBeTruthy();
  return block!;
}

describe('@nop-chaos/theme-tokens M1-WI5 control token registry', () => {
  it('locks the exact token map, values and bare :root single source', () => {
    expect(EXPECTED_CONTROL_TOKENS).toHaveProperty('--control-height-md', '2rem');
    expect(EXPECTED_CONTROL_TOKENS).toHaveProperty('--control-font-size-base', '1rem');
    expect(EXPECTED_CONTROL_TOKENS).toHaveProperty('--control-line-height-base', 'calc(1.5 / 1)');
    expect(validateControlTokenRegistry(declarations)).toEqual([]);
    const family = declarations.filter((declaration) =>
      CONTROL_TOKEN_FAMILY.test(declaration.name),
    );
    expect(family).toHaveLength(Object.keys(EXPECTED_CONTROL_TOKENS).length);
    expect(new Set(family.map((declaration) => declaration.name))).toEqual(
      new Set(Object.keys(EXPECTED_CONTROL_TOKENS)),
    );
    expect(family.every((declaration) => declaration.scope === 'bare-root')).toBe(true);

    for (const selector of THEME_SELECTORS) {
      const theme = blocks.find((block) => block.prelude.trim() === selector);
      expect(theme, `missing theme block ${selector}`).toBeTruthy();
      expect(
        listTokenDeclarations(theme!.maskedBody).filter((declaration) =>
          CONTROL_TOKEN_FAMILY.test(declaration.name),
        ),
      ).toEqual([]);
    }

    expect(STYLES).not.toContain('!important');
    expect(STYLES).not.toContain('--selection-control-border-width');
    expect(STYLES).not.toContain('--control-line-height-compact');
    expect(STYLES).not.toMatch(/var\(--(?:spacing|text|font)-/);
    expect(
      declarations.filter((declaration) => /^--(?:padding|gap|text)-\d+$/.test(declaration.name)),
    ).toEqual([]);
  });

  it('keeps unitless line-height ratios and rem thumb sizes per the plan', () => {
    for (const token of [
      '--control-line-height-xs',
      '--control-line-height-sm',
      '--control-line-height-base',
    ]) {
      expect(EXPECTED_CONTROL_TOKENS[token]).toMatch(/^calc\(/);
      expect(EXPECTED_CONTROL_TOKENS[token]).not.toMatch(/rem|px/);
    }
    expect(EXPECTED_CONTROL_TOKENS['--control-line-height-xs']).toBe('calc(1 / 0.75)');
    expect(EXPECTED_CONTROL_TOKENS['--control-line-height-sm']).toBe('calc(1.25 / 0.875)');
    expect(EXPECTED_CONTROL_TOKENS['--control-line-height-base']).toBe('calc(1.5 / 1)');
    expect(EXPECTED_CONTROL_TOKENS['--switch-thumb-size-sm']).toMatch(/rem$/);
    expect(EXPECTED_CONTROL_TOKENS['--switch-thumb-size-md']).toMatch(/rem$/);
    expect(EXPECTED_CONTROL_TOKENS['--control-radius']).toBe('var(--radius)');
    expect(EXPECTED_CONTROL_TOKENS['--control-radius-compact']).toBe('min(var(--radius-md), 10px)');
  });

  it('keeps the existing 11 --space-* layout tokens unchanged including --space-block-gap', () => {
    const spaceDeclarations = rootDeclarations.filter((declaration) =>
      declaration.name.startsWith('--space-'),
    );
    expect(spaceDeclarations).toHaveLength(11);
    expect(spaceDeclarations.map((declaration) => declaration.name).sort()).toEqual(
      [...EXPECTED_SPACE_TOKENS].sort(),
    );
    expect(spaceDeclarations.map((declaration) => declaration.name)).toContain('--space-block-gap');
    expect(EXPECTED_SPACE_TOKENS).toHaveLength(11);
  });

  it('rejects changed, missing, duplicate, generic-scale and global override fixtures', () => {
    const baseline: ControlTokenDeclaration[] = Object.entries(EXPECTED_CONTROL_TOKENS).map(
      ([name, value]) => ({ name, value, scope: 'bare-root' }),
    );
    expect(validateControlTokenRegistry(baseline)).toEqual([]);

    const changed = baseline.map((declaration) =>
      declaration.name === '--control-height-md'
        ? { ...declaration, value: '1.75rem' }
        : declaration,
    );
    expect(validateControlTokenRegistry(changed).join('\n')).toMatch(
      /--control-height-md expected 2rem but found 1.75rem/,
    );

    const missing = baseline.filter((declaration) => declaration.name !== '--switch-height-md');
    expect(validateControlTokenRegistry(missing).join('\n')).toMatch(
      /missing control token --switch-height-md/,
    );

    const duplicate = [
      ...baseline,
      { name: '--control-height-md', value: '2rem', scope: 'bare-root' },
    ];
    expect(validateControlTokenRegistry(duplicate).join('\n')).toMatch(
      /duplicate control token --control-height-md/,
    );

    const themeDuplicate = [
      ...baseline,
      {
        name: '--control-height-md',
        value: '2rem',
        scope: ":root[data-theme='classic'][data-mode='dark']",
      },
    ];
    expect(validateControlTokenRegistry(themeDuplicate).join('\n')).toMatch(
      /must be declared only in bare :root/,
    );

    const generic = [...baseline, { name: '--padding-4', value: '1rem', scope: 'bare-root' }];
    expect(validateControlTokenRegistry(generic).join('\n')).toMatch(
      /generic numeric scale token --padding-4/,
    );

    const scaleReference = baseline.map((declaration) =>
      declaration.name === '--control-gap-md'
        ? { ...declaration, value: 'var(--spacing-4)' }
        : declaration,
    );
    expect(validateControlTokenRegistry(scaleReference).join('\n')).toMatch(
      /must not reference scale\/shared token --spacing-4/,
    );

    const important = baseline.map((declaration) =>
      declaration.name === '--control-ring-width'
        ? { ...declaration, value: '3px !important' }
        : declaration,
    );
    expect(validateControlTokenRegistry(important).join('\n')).toMatch(/must not use !important/);

    const duplicateBorder = [
      ...baseline,
      { name: '--selection-control-border-width', value: '1px', scope: 'bare-root' },
    ];
    expect(validateControlTokenRegistry(duplicateBorder).join('\n')).toMatch(
      /--selection-control-border-width duplicates/,
    );

    expect(
      validatePageSkinDeclaration(':root', { '--control-height-md': '1.75rem' }).join('\n'),
    ).toMatch(/must be scoped/);
    expect(validatePageSkinDeclaration('.at-root', { '--control-height-md': '1.75rem' })).toEqual(
      [],
    );
    expect(
      validatePageSkinDeclaration('.at-root', { '--background': '0 0% 50%' }).join('\n'),
    ).toMatch(/shared theme-tokens-owned token/);
  });
});

describe('@nop-chaos/theme-tokens M1-WI5 geometry compatibility', () => {
  it('maps the height ladder, derived geometry and component-private paddings/platform notes', () => {
    expect(heightCompatibilityIssues(sources)).toEqual([]);
    expect(paddingCompatibilityIssues(sources)).toEqual([]);
    // M1-WI7: migrated controls keep their component-private vertical paddings
    // as literals inside the carrier CSS (tabs stays in TSX — WI8 scope).
    expect(input).toContain('py-1');
    expect(textarea).toContain('py-2');
    expect(select).toContain('py-2');
    expect(nativeSelect).toContain('py-1');
    expect(nativeSelect).toMatch(/\[data-size='sm'\] \{[^}]*py-0\.5/);
    expect(nativeSelect).toMatch(/\[data-size='xs'\] \{[^}]*py-0/);
    expect(tabs).toContain('py-0.5');
    expect(heightCompatibilityIssues({ ...sources, button: '' }).length).toBeGreaterThan(0);
    expect(paddingCompatibilityIssues({ ...sources, input: '' }).length).toBeGreaterThan(0);
  });

  it('maps icons/gaps, shared border/focus/disabled values and radius exceptions', () => {
    expect(chromeCompatibilityIssues(sources)).toEqual([]);
    expect(radiusCompatibilityIssues(sources)).toEqual([]);
    expect(readSource('packages/tailwind-preset/src/index.ts')).toContain(
      "md: 'calc(var(--radius) - 2px)'",
    );
  });

  it('maps selection controls and switch tracks/thumbs without duplicating border width', () => {
    expect(selectionSwitchCompatibilityIssues(sources)).toEqual([]);
    expect(STYLES).not.toContain('--selection-control-border-width');
  });
});

describe('@nop-chaos/theme-tokens M1-WI5 typography compatibility', () => {
  it('maps control font sizes, unitless ratios and the 500 weight token', () => {
    expect(typographyCompatibilityIssues(sources)).toEqual([]);
    expect(typographyCompatibilityIssues({ ...sources, nativeSelect: '' }).length).toBeGreaterThan(
      0,
    );
    expect(EXPECTED_CONTROL_TOKENS['--control-font-size-compact']).toBe('0.8rem');
    expect(EXPECTED_CONTROL_TOKENS['--control-font-weight']).toBe('500');
    expect(EXPECTED_CONTROL_TOKENS['--control-line-height-compact']).toBeUndefined();
    expect(STYLES).not.toContain('--control-line-height-compact');
  });

  it('records compact/remark line-height inheritance and out-of-contract UI/Badge separations', () => {
    expect(cssBlock("[data-slot='field-remark']", 'font-size').maskedBody).not.toMatch(
      /line-height\s*:/,
    );
    expect(label).toContain('text-sm leading-none font-medium');
    expect(field).toContain('leading-snug');
    expect(field).toContain('text-sm leading-snug font-medium');
    expect(field).toContain('data-[variant=label]:text-sm data-[variant=legend]:text-base');
    expect(field).toContain('text-sm leading-normal font-normal');
    for (const fragment of [
      'h-5',
      'rounded-4xl',
      'px-2',
      'gap-1',
      'text-xs',
      'size-3',
      'ring-[3px]',
    ]) {
      expect(badge).toContain(fragment);
    }
  });
});

describe('@nop-chaos/theme-tokens M1-WI10 field CSS token consumption', () => {
  it('requires default-spacing.css to consume the exact field tokens for label/message/remark/legend', () => {
    const fieldLabel = cssBlock(".nop-field [data-slot='field-label']");
    expect(hasCssToken(fieldLabel.maskedBody, 'font-size', '--field-label-font-size')).toBe(true);
    expect(hasCssToken(fieldLabel.maskedBody, 'line-height', '--field-label-line-height')).toBe(
      true,
    );
    expect(hasCssToken(fieldLabel.maskedBody, 'font-weight', '--field-label-font-weight')).toBe(
      true,
    );
    // Negative: a wrong token (or the frozen literal) is not accepted.
    expect(hasCssToken(fieldLabel.maskedBody, 'font-size', '--field-message-font-size')).toBe(
      false,
    );
    expect(fieldLabel.maskedBody).not.toContain('13px');
    expect(fieldLabel.maskedBody).not.toMatch(/line-height\s*:\s*1\.4\b/);

    const fieldLabelLeft = cssBlock(
      "[data-label-align='left'] [data-slot='field-label']",
      'padding-top',
    );
    expect(
      hasCssToken(fieldLabelLeft.maskedBody, 'padding-top', '--field-label-padding-top'),
    ).toBe(true);
    expect(fieldLabelLeft.maskedBody).not.toContain('padding-top: 6px');

    const fieldError = cssBlock(".nop-field [data-slot='field-error']");
    expect(hasCssToken(fieldError.maskedBody, 'font-size', '--field-message-font-size')).toBe(true);
    expect(hasCssToken(fieldError.maskedBody, 'line-height', '--field-message-line-height')).toBe(
      true,
    );
    expect(fieldError.maskedBody).not.toContain('12px');

    const fieldMessages = cssBlock("[data-slot='field-hint'],");
    expect(fieldMessages.prelude).toContain("[data-slot='field-hint']");
    expect(fieldMessages.prelude).toContain("[data-slot='field-description']");
    expect(
      hasCssToken(fieldMessages.maskedBody, 'font-size', '--field-message-font-size'),
    ).toBe(true);
    expect(
      hasCssToken(fieldMessages.maskedBody, 'line-height', '--field-message-line-height'),
    ).toBe(true);
    expect(fieldMessages.maskedBody).not.toContain('12px');

    const remark = cssBlock("[data-slot='field-remark']");
    expect(remark.prelude).toContain("[data-slot='field-label-remark']");
    expect(hasCssToken(remark.maskedBody, 'font-size', '--field-remark-font-size')).toBe(true);
    expect(remark.maskedBody).not.toContain('11px');
    expect(remark.maskedBody).not.toMatch(/line-height\s*:/);

    const legend = cssBlock('.nop-fieldset legend');
    expect(hasCssToken(legend.maskedBody, 'font-size', '--fieldset-legend-font-size')).toBe(true);
    expect(hasCssToken(legend.maskedBody, 'font-weight', '--fieldset-legend-font-weight')).toBe(
      true,
    );
    expect(legend.maskedBody).not.toContain('0.875rem');

    expect(EXPECTED_CONTROL_TOKENS['--field-label-font-size']).toBe('13px');
    expect(EXPECTED_CONTROL_TOKENS['--field-label-line-height']).toBe('1.4');
    expect(EXPECTED_CONTROL_TOKENS['--field-label-font-weight']).toBe('500');
    expect(EXPECTED_CONTROL_TOKENS['--field-label-padding-top']).toBe('6px');
    expect(EXPECTED_CONTROL_TOKENS['--field-message-font-size']).toBe('12px');
    expect(EXPECTED_CONTROL_TOKENS['--field-message-line-height']).toBe('1.4');
    expect(EXPECTED_CONTROL_TOKENS['--field-remark-font-size']).toBe('11px');
    expect(EXPECTED_CONTROL_TOKENS['--fieldset-legend-font-size']).toBe('0.875rem');
    expect(EXPECTED_CONTROL_TOKENS['--fieldset-legend-font-weight']).toBe('500');
  });
});

describe('@nop-chaos/theme-tokens M1-WI5 owner doc and drift sync', () => {
  const REQUIRED_DRIFT_RECORDS = [
    'Button/Toggle sm 0.8rem',
    'Input/Select/NativeSelect sm text-sm',
    'Input sm 8px vs Button/Toggle/Select sm 10px',
    'Input default 12px vs Button/Toggle/Select default 10px',
    'Select xs text-sm vs NativeSelect xs text-xs',
    'Button xs 10px',
    'Button sm / Toggle sm 12px',
    'rounded-md calc(var(--radius) - 2px)',
    'Input/Textarea mobile text-base vs md:text-sm',
    'vertical padding',
    'compact and remark line-height inherit',
    'component-private',
    'min-w-7/8/9',
    'icon-only size-6/7/8/9',
    'file:h-6',
    'Badge geometry',
    'h-5',
    'rounded-4xl',
    'ring-[3px]',
    'WI8',
    'WI10',
    'Label text-sm leading-none font-medium',
    'FieldLabel leading-snug',
    'FieldTitle text-sm leading-snug font-medium',
    'FieldLegend legend text-base / label text-sm / font-medium',
    'FieldDescription text-sm leading-normal font-normal',
    'out-of-M1-WI5-contract',
  ];

  it('documents the contract in styling-system, container-spacing and theme-compatibility', () => {
    expect(stylingSystem).toContain(
      '## Control Size, Density And Field Typography Contract (M1-WI5)',
    );
    expect(stylingSystem).toContain('--control-height-md');
    expect(stylingSystem).toContain('--field-label-font-size');
    expect(stylingSystem).toContain('--control-line-height-xs');
    expect(stylingSystem).toContain('--control-font-size-compact');
    expect(stylingSystem).toMatch(/non-global host\/page scope/i);
    expect(stylingSystem).toContain('--control-line-height-compact');
    expect(stylingSystem).toContain('--space-*');

    expect(containerSpacing).toContain('## Field Typography Tokens (M1-WI5)');
    for (const token of [
      '--field-label-font-size',
      '--field-message-font-size',
      '--field-remark-font-size',
      '--fieldset-legend-font-size',
    ]) {
      expect(containerSpacing).toContain(token);
    }
    expect(containerSpacing).toContain('| `--space-block-gap`');

    expect(themeCompatibility).toContain('Sanctioned control-token scope overrides (M1-WI5)');
    expect(themeCompatibility).toContain('--control-*');
    expect(themeCompatibility).toContain('--field-*');
    expect(themeCompatibility).toContain('--selection-*');
    expect(themeCompatibility).toContain('--switch-*');
    expect(themeCompatibility).toMatch(/non-global/);
  });

  it('registers every drift/outlier and successor in both the owner doc and audit snapshot', () => {
    for (const phrase of REQUIRED_DRIFT_RECORDS) {
      expect(stylingSystem, `styling-system.md missing drift record: ${phrase}`).toContain(phrase);
      expect(audit, `WI5 audit missing drift record: ${phrase}`).toContain(phrase);
    }
    expect(audit).toContain('# M1-WI5');
    expect(audit).toContain('2465/46/93/2375/2602/0/0');
    expect(audit).toContain('style-system-baseline');
    expect(audit).toContain('airtable-replica-visual');
    expect(audit).toContain('--control-height-md');
  });

  it('keeps the audit registry values identical to the live token source', () => {
    const auditRows = new Set(audit.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()));
    for (const [name, value] of Object.entries(EXPECTED_CONTROL_TOKENS)) {
      expect(
        auditRows.has(`| \`${name}\` | \`${value}\` |`),
        `audit snapshot missing ${name}`,
      ).toBe(true);
    }
  });
});
