import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const thisDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(thisDir, '../../../../..');

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function readRepo(rel: string): string {
  return readFileSync(resolve(repoRoot, rel), 'utf8');
}

function findPortalOpeningTags(source: string): string[] {
  const tags: string[] = [];
  const matcher = /<[A-Za-z0-9_]+Primitive\.Portal\b/g;
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(source)) !== null) {
    const end = source.indexOf('>', match.index);
    tags.push(source.slice(match.index, end + 1));
  }
  return tags;
}

function hasBarePortal(source: string): boolean {
  return findPortalOpeningTags(source).some((tag) => !/\bcontainer=/.test(tag));
}

function hasDirectBodyCreatePortal(source: string): boolean {
  const calls = source.match(/createPortal\([^()]*\)/g) ?? [];
  return calls.some((call) => /,\s*document\.body\s*\)$/.test(call));
}

const productSourceFiles = walk(resolve(repoRoot, 'packages')).filter(
  (file) =>
    /\.(ts|tsx)$/.test(file) &&
    !/\.(test|spec)\.tsx?$/.test(file) &&
    !file.includes('/__tests__/') &&
    !file.includes('node_modules'),
);

const portalFiles = productSourceFiles.filter((file) =>
  findPortalOpeningTags(readFileSync(file, 'utf8')).length > 0,
);

describe('portal source contract', () => {
  it('has exactly the registered 12 direct Base UI Portal call-site files', () => {
    const actual = portalFiles
      .map((file) => relative(resolve(repoRoot, 'packages/ui/src/components/ui'), file))
      .sort();
    expect(actual).toEqual(
      [
        'alert-dialog.tsx',
        'combobox.tsx',
        'context-menu.tsx',
        'dialog.tsx',
        'drawer.tsx',
        'dropdown-menu.tsx',
        'hover-card.tsx',
        'navigation-menu.tsx',
        'popover.tsx',
        'select.tsx',
        'sheet.tsx',
        'tooltip.tsx',
      ].sort(),
    );
  });

  it('every Base UI Portal opening tag receives a container and its file consumes the scope hook', () => {
    for (const file of portalFiles) {
      const source = readFileSync(file, 'utf8');
      const tags = findPortalOpeningTags(source);
      expect(tags.length, relative(repoRoot, file)).toBeGreaterThan(0);
      for (const tag of tags) {
        expect(tag, relative(repoRoot, file)).toMatch(/\bcontainer=\{/);
      }
      expect(source, relative(repoRoot, file)).toContain('usePortalContainer');
      expect(source, relative(repoRoot, file)).toMatch(/from '\.\/theme-scope\.js'/);
    }
  });

  it('flags bare portal fixtures as violations', () => {
    const bare = '<PopoverPrimitive.Portal><PopoverPrimitive.Positioner /></PopoverPrimitive.Portal>';
    const wired =
      '<PopoverPrimitive.Portal container={container !== undefined ? container : scopeContainer}>';
    expect(hasBarePortal(bare)).toBe(true);
    expect(hasBarePortal(wired)).toBe(false);
  });

  it('keeps barcode and the ThemeScope opt-in host layer as the only product createPortal call sites', () => {
    const createPortalFiles = productSourceFiles.filter((file) =>
      readFileSync(file, 'utf8').includes('createPortal('),
    );
    expect(
      createPortalFiles.map((file) => relative(repoRoot, file).replaceAll('\\', '/')).sort(),
    ).toEqual(
      [
        'packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx',
        // e2e23-residual-clear Phase 1 (2026-12-30): ThemeScope opt-in
        // `portalHostLayer='document-body'` hoists the portal host out of
        // scroll containers — fixed portal surfaces nested in an in-page host
        // under a scroller are hit-test/paint-clipped to the scroller band.
        // Opt-in per page schema; default behavior unchanged.
        'packages/ui/src/components/ui/theme-scope.tsx',
      ].sort(),
    );
    const barcode = readRepo(
      'packages/flux-renderers-scheduling/src/barcode-input/barcode-scanner-overlay.tsx',
    );
    expect(barcode).toContain('createPortal(overlay, portalContainer ?? document.body)');
    expect(hasDirectBodyCreatePortal(barcode)).toBe(false);
    expect(hasDirectBodyCreatePortal('createPortal(node, document.body)')).toBe(true);
    expect(hasDirectBodyCreatePortal('createPortal(overlay, portalContainer ?? document.body)')).toBe(
      false,
    );
  });

  it('has no unregistered product createPortal(document.body) anywhere', () => {
    // registered exception (e2e23-residual-clear Phase 1, 2026-12-30):
    // ThemeScope opt-in portalHostLayer='document-body' — see the registry
    // assertion above.
    for (const file of productSourceFiles) {
      if (file.endsWith('theme-scope.tsx')) continue;
      const source = readFileSync(file, 'utf8');
      if (hasDirectBodyCreatePortal(source)) {
        throw new Error(`direct document.body createPortal in ${relative(repoRoot, file)}`);
      }
    }
  });
});

describe('owner-doc sync', () => {
  it('documents the portal theme scope API and constraints in theme-compatibility.md', () => {
    const source = readRepo('docs/architecture/theme-compatibility.md');
    expect(source).toContain('## Portal Theme Scope Inheritance (M1-WI6)');
    for (const phrase of [
      'ThemeScope',
      'as="section"',
      'portalScopeRoot',
      'PortalContainerProvider',
      'PortalScopeBridge',
      'usePortalContainer',
      'containerElement',
      'fixed',
      '1999',
      'containing block',
      'ancestor stacking context',
      'WI9',
      'WI14',
    ]) {
      expect(source, phrase).toContain(phrase);
    }
  });

  it('documents the PageRenderer/SchemaRenderer bridge in renderer-runtime.md', () => {
    const source = readRepo('docs/architecture/renderer-runtime.md');
    expect(source).toContain('Portal Theme Scope Inheritance (M1-WI6)');
    for (const phrase of ['PageRenderer', 'SchemaRenderer', 'PortalScopeBridge', 'DialogHost', 'usePortalContainer']) {
      expect(source, phrase).toContain(phrase);
    }
  });

  it('audit snapshot records the portal inventory, Toaster residual and WI14 handoff', () => {
    const source = readRepo('docs/audits/style-system-refactor/wi6-portal-theme-scope.md');
    expect(source).toContain('Portal inventory');
    expect(source).toContain('Toaster');
    expect(source).toContain('WI9');
    expect(source).toContain('WI14');
    expect(source).toContain('1999');
  });
});
