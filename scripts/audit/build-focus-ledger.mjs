import { readdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Focus-management ledger (plan 782, roadmap PH-18). Mechanically classifies
// every non-test component file in packages/ui/src/components/ui:
//   base-ui        — imports a focus-managing primitive from @base-ui/react
//                    (utility modules — merge-props / use-render /
//                    direction-provider / use-* — do NOT count)
//   focus-visible  — carries a focus-visible style hook
//   programmatic   — calls .focus( directly
//   non-interactive — none of the above
// A file can carry several tags; the primary tag precedence is
// base-ui > programmatic > focus-visible > non-interactive.
// The generated table is wrapped in a fenced code block so prettier (lint-staged)
// cannot reformat it — keeps --check deterministic across commits.

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.join(__dirname, '..', '..');
const DEFAULT_COMPONENTS_DIR = path.join(rootDir, 'packages', 'ui', 'src', 'components', 'ui');
const DEFAULT_LEDGER = path.join(rootDir, 'docs', 'testing', 'focus-management-ledger.md');
const BEGIN =
  '<!-- BEGIN GENERATED:focus-ledger (regenerate with --update; hand edits fail check:focus-ledger) -->';
const END = '<!-- END GENERATED:focus-ledger -->';
const BASE_UI_UTILITY_SUBPATHS = new Set(['merge-props', 'use-render', 'direction-provider']);

function parseArgs(argv) {
  const get = (flag) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  return {
    componentsDir: get('--components-dir') ?? DEFAULT_COMPONENTS_DIR,
    ledger: get('--ledger') ?? DEFAULT_LEDGER,
    update: argv.includes('--update'),
  };
}

// M1-WI7/WI8: control default skins (including focus-visible states) moved
// from the TSX class tables into the components carrier. The ledger stays
// honest by scanning the carrier for the migrated component's marker family
// too. WI8 uses the UI-only `nop-ui-*` namespace so renderer markers keep
// their own meaning.
const CONTROL_CARRIER_MARKERS = {
  'button.tsx': ['.nop-button'],
  'button-group.tsx': ['.nop-button-group'],
  'input.tsx': ['.nop-input'],
  'textarea.tsx': ['.nop-textarea'],
  'input-group.tsx': ['.nop-input-group-addon'],
  'select.tsx': ['.nop-select-trigger'],
  'native-select.tsx': ['.nop-native-select'],
  'toggle.tsx': ['.nop-toggle'],
  'toggle-group.tsx': ['.nop-toggle-group-item'],
  'checkbox.tsx': ['.nop-ui-checkbox'],
  'radio-group.tsx': ['.nop-ui-radio-group-item'],
  'switch.tsx': ['.nop-ui-switch'],
  'tabs.tsx': ['.nop-ui-tabs-trigger'],
  'badge.tsx': ['.nop-ui-badge'],
  'card.tsx': ['.nop-ui-card'],
  'dropdown-menu.tsx': ['.nop-ui-dropdown-menu-item'],
  'context-menu.tsx': ['.nop-ui-context-menu-item'],
  'menubar.tsx': ['.nop-ui-menubar-trigger'],
  'command.tsx': ['.nop-ui-command-input'],
  // M1-WI9: overlay family focus-visible hooks now live in the carrier.
  'dialog.tsx': ['.nop-ui-dialog-header'],
  'sheet.tsx': ['.nop-ui-sheet-content'],
  'drawer.tsx': ['.nop-ui-drawer-resize-handle'],
  'alert-dialog.tsx': ['.nop-ui-alert-dialog-content'],
  'popover.tsx': ['.nop-ui-popover-content'],
  'hover-card.tsx': ['.nop-ui-hover-card-content'],
  'tooltip.tsx': ['.nop-ui-tooltip-content'],
  'navigation-menu.tsx': ['.nop-ui-navigation-menu-trigger'],
};

function carrierHasFocusVisible(carrierCss, markers) {
  if (!carrierCss || markers.length === 0) return false;
  for (const match of carrierCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1];
    const body = match[2];
    if (!body.includes('focus-visible')) continue;
    if (markers.some((marker) => selector.includes(marker))) return true;
  }
  return false;
}

function classify(source, name, carrierCss) {
  const tags = [];
  // Bare-root imports (`from '@base-ui/react'`) are primitive imports in this
  // package's convention (e.g. combobox.tsx); subpath imports are checked
  // against the utility denylist.
  const baseUiPrimitive =
    /from '@base-ui\/react';/.test(source) ||
    [...source.matchAll(/from '@base-ui\/react\/([\w-]+)'/g)]
      .map((match) => match[1])
      .some((sub) => !BASE_UI_UTILITY_SUBPATHS.has(sub));
  if (baseUiPrimitive) tags.push('base-ui');
  if (
    /focus-visible/.test(source) ||
    carrierHasFocusVisible(carrierCss, CONTROL_CARRIER_MARKERS[name] ?? [])
  ) {
    tags.push('focus-visible');
  }
  if (/\.focus\s*\(/.test(source)) tags.push('programmatic');
  if (tags.length === 0) tags.push('non-interactive');
  return tags;
}

function primaryTag(tags) {
  for (const tag of ['base-ui', 'programmatic', 'focus-visible', 'non-interactive']) {
    if (tags.includes(tag)) return tag;
  }
  return 'non-interactive';
}

export function buildRows(componentsDir) {
  const rows = [];
  const carrierPath = path.join(rootDir, 'packages', 'ui', 'src', 'styles', 'components.css');
  let carrierCss = '';
  try {
    carrierCss = readFileSync(carrierPath, 'utf8');
  } catch {
    // Carrier is optional for isolated helper tests.
  }
  for (const name of readdirSync(componentsDir).sort()) {
    if (!name.endsWith('.ts') && !name.endsWith('.tsx')) continue;
    if (/\.test\./.test(name)) continue;
    const source = readFileSync(path.join(componentsDir, name), 'utf8');
    const tags = classify(source, name, carrierCss);
    rows.push({ file: name.replace(/\.tsx?$/, ''), tags, primary: primaryTag(tags) });
  }
  if (rows.length === 0) throw new Error(`no component files found under ${componentsDir}`);
  return rows;
}

export function renderRegion(rows) {
  const lines = [BEGIN, '', '```txt', '| 文件 | 主标签 | 全部标签 |', '| --- | --- | --- |'];
  for (const row of rows) {
    lines.push(`| ${row.file} | ${row.primary} | ${row.tags.join(', ')} |`);
  }
  lines.push('```', '', END, '');
  return lines.join('\n');
}

export function regenerateLedger(ledgerText, rows) {
  const beginIndex = ledgerText.indexOf(BEGIN);
  const endIndex = ledgerText.indexOf(END);
  if (beginIndex < 0 || endIndex < 0) {
    return ledgerText.trimEnd() + '\n\n' + renderRegion(rows);
  }
  return (
    ledgerText.slice(0, beginIndex) + renderRegion(rows) + ledgerText.slice(endIndex + END.length)
  );
}

function main() {
  const { componentsDir, ledger, update } = parseArgs(process.argv.slice(2));
  const rows = buildRows(componentsDir);
  let ledgerText = '';
  try {
    ledgerText = readFileSync(path.resolve(ledger), 'utf8');
  } catch {
    ledgerText = '';
  }
  const regenerated = regenerateLedger(ledgerText, rows);
  if (update || !ledgerText) {
    writeFileSync(path.resolve(ledger), regenerated);
    console.log(
      `[check:focus-ledger] ledger ${update ? 'updated' : 'created'}: ${rows.length} ui component files classified`,
    );
    return;
  }
  if (regenerated.trimEnd() !== ledgerText.trimEnd()) {
    console.error(
      `[check:focus-ledger] STALE: ${ledger} does not match a fresh generation (ui primitives changed, or the generated region was hand-edited). Run: node scripts/audit/build-focus-ledger.mjs --update`,
    );
    process.exit(1);
  }
  console.log(`[check:focus-ledger] ledger in sync (${rows.length} ui component files)`);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main();
}
