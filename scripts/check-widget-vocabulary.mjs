import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = path.join(__dirname, '..');
const defaultBaselineRel = 'scripts/baselines/schema-vocabulary-baseline.json';
const BASELINE_SCHEMA_VERSION = 1;
const BASELINE_HEADER_DESCRIPTION =
  'Registered-red baseline for the widget schema vocabulary gate (M2-WI9). Entries are exact pre-existing frozen/legacy schema-property hits; any unregistered hit fails. Identity is rule+file+interface+property; type is diagnostic only.';
const BASELINE_HEADER_SCOPE =
  'packages/*/src/**/*.{ts,tsx} reachable from interface/type-alias roots named *Schema or *SchemaInput (excludes tests, dist, node_modules, test-support and unreachable helper declarations).';

export const RULE_IDS = [
  'amis-blacklist',
  'positive-boolean',
  'ownership-pattern',
  'options-standard',
  'helper-text-vocabulary',
  'format-vocabulary',
];

export const AMIS_BLACKLIST = new Set([
  'actionType',
  'borderMode',
  'visibleOn',
  'hiddenOn',
  'disabledOn',
  'simpleValue',
  'themeCss',
  'wrapperCustomStyle',
  'CustomStyle',
  'dataProvider',
  'str2AsyncFunction',
  'mobileUI',
  'notEnabled',
  'notEditable',
  'joinValues',
  'extractValue',
  'valueField',
  'labelField',
  'valueKey',
  'labelKey',
  'delimiter',
  'rowKey',
]);

export const OWNERSHIP_AXES = new Set([
  'value',
  'items',
  'pagination',
  'selection',
  'sort',
  'filter',
  'order',
  'columnWidths',
  'collapsed',
  'view',
  'date',
  'board',
]);

export const OPTION_ALIASES = new Set([
  'optionList',
  'optionsList',
  'optionsData',
  'optionsMap',
  'rowOptions',
  'selectOptions',
  'choices',
]);

const LEGACY_OPTION_MAPPING_FIELDS = new Set([
  'valueField',
  'labelField',
  'joinValues',
  'extractValue',
  'delimiter',
  'valueKey',
  'labelKey',
  'simpleValue',
]);

function isTestLike(name) {
  return (
    /\.test\./.test(name) ||
    /\.spec\./.test(name) ||
    name.startsWith('test-support') ||
    name.includes('test-support')
  );
}

function collectSourceFiles(dir, files) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '__tests__' ||
        entry.name.startsWith('test-support')
      ) {
        continue;
      }
      collectSourceFiles(abs, files);
    } else if (entry.isFile()) {
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      if (entry.name.endsWith('.d.ts')) continue;
      if (isTestLike(entry.name)) continue;
      files.push(abs);
    }
  }
}

function propertyNameText(name) {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name))
    return name.text;
  if (ts.isNoSubstitutionTemplateLiteral(name)) return name.text;
  return undefined;
}

function normalizeTypeText(node, sf) {
  if (!node) return 'any';
  return node.getText(sf).replace(/\s+/g, ' ').trim();
}

function stripParens(node) {
  let current = node;
  while (current && ts.isParenthesizedTypeNode(current)) current = current.type;
  return current;
}

function isUndefinedLike(node) {
  if (!node) return false;
  const stripped = stripParens(node);
  return (
    stripped.kind === ts.SyntaxKind.UndefinedKeyword ||
    stripped.kind === ts.SyntaxKind.NullKeyword ||
    stripped.kind === ts.SyntaxKind.VoidKeyword ||
    (ts.isLiteralTypeNode(stripped) && stripped.literal.kind === ts.SyntaxKind.NullKeyword)
  );
}

export function scanWidgetVocabulary({ root }) {
  const resolvedRoot = path.resolve(root);
  const packages = [];
  const modules = new Map();
  const sourceFiles = [];
  const packagesDir = path.join(resolvedRoot, 'packages');

  let packageDirs = [];
  try {
    packageDirs = readdirSync(packagesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    packageDirs = [];
  }

  for (const dirName of packageDirs) {
    const pkgDir = path.join(packagesDir, dirName);
    const srcDir = path.join(pkgDir, 'src');
    if (!existsSync(srcDir) || !statSync(srcDir).isDirectory()) continue;
    let name = `@nop-chaos/${dirName}`;
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (existsSync(pkgJsonPath)) {
      try {
        const parsed = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
        if (typeof parsed.name === 'string' && parsed.name) name = parsed.name;
      } catch {
        // invalid fixture package.json: keep directory-derived name
      }
    }
    const pkg = { dirName, pkgDir, srcDir, name };
    packages.push(pkg);
    const files = [];
    collectSourceFiles(srcDir, files);
    for (const abs of files) sourceFiles.push({ abs, pkg });
  }

  const toPosix = (value) => value.split(path.sep).join('/');
  const fileRel = (abs) => toPosix(path.relative(resolvedRoot, abs));

  for (const { abs, pkg } of sourceFiles) {
    const text = readFileSync(abs, 'utf8');
    const kind = abs.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true, kind);
    const mod = {
      abs,
      rel: fileRel(abs),
      pkg,
      sf,
      decls: new Map(),
      imports: new Map(),
      namedReExports: [],
      exportAll: [],
      localExports: new Map(),
    };
    for (const stmt of sf.statements) {
      if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) {
        const name = stmt.name.text;
        const decl = {
          kind: ts.isInterfaceDeclaration(stmt) ? 'interface' : 'alias',
          name,
          node: stmt,
          file: mod,
        };
        const list = mod.decls.get(name) ?? [];
        list.push(decl);
        mod.decls.set(name, list);
      } else if (
        ts.isImportDeclaration(stmt) &&
        stmt.importClause &&
        ts.isStringLiteral(stmt.moduleSpecifier)
      ) {
        const specifier = stmt.moduleSpecifier.text;
        const clause = stmt.importClause;
        if (clause.name) {
          mod.imports.set(clause.name.text, { kind: 'named', specifier, importedName: 'default' });
        }
        if (clause.namedBindings) {
          if (ts.isNamespaceImport(clause.namedBindings)) {
            mod.imports.set(clause.namedBindings.name.text, { kind: 'namespace', specifier });
          } else {
            for (const element of clause.namedBindings.elements) {
              mod.imports.set(element.name.text, {
                kind: 'named',
                specifier,
                importedName: element.propertyName ? element.propertyName.text : element.name.text,
              });
            }
          }
        }
      } else if (ts.isExportDeclaration(stmt)) {
        const specifier =
          stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
            ? stmt.moduleSpecifier.text
            : undefined;
        if (!specifier) {
          if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
            for (const element of stmt.exportClause.elements) {
              mod.localExports.set(
                element.name.text,
                element.propertyName ? element.propertyName.text : element.name.text,
              );
            }
          }
        } else if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
          const entries = stmt.exportClause.elements.map((element) => ({
            exported: element.name.text,
            imported: element.propertyName ? element.propertyName.text : element.name.text,
          }));
          mod.namedReExports.push({ specifier, entries });
        } else if (!stmt.exportClause) {
          mod.exportAll.push(specifier);
        }
      }
    }
    modules.set(abs, mod);
  }

  function candidateFiles(base) {
    const candidates = [];
    if (base.endsWith('.js')) {
      const stem = base.slice(0, -3);
      candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.d.ts`);
    } else if (base.endsWith('.mjs')) {
      const stem = base.slice(0, -4);
      candidates.push(`${stem}.mts`, `${stem}.ts`);
    }
    candidates.push(
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.d.ts`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
    );
    return candidates;
  }

  function resolveModuleSpecifier(specifier, fromAbs) {
    if (!specifier) return undefined;
    const fromDir = path.dirname(fromAbs);
    if (specifier.startsWith('.')) {
      const base = path.resolve(fromDir, specifier);
      for (const candidate of candidateFiles(base)) {
        if (modules.has(candidate)) return candidate;
      }
      return undefined;
    }
    for (const pkg of packages) {
      if (specifier === pkg.name) {
        for (const entry of ['src/index.ts', 'src/index.tsx']) {
          const abs = path.join(pkg.pkgDir, entry);
          if (modules.has(abs)) return abs;
        }
        return undefined;
      }
      if (specifier.startsWith(`${pkg.name}/`)) {
        const sub = specifier.slice(pkg.name.length + 1);
        const bases = [path.join(pkg.pkgDir, sub), path.join(pkg.srcDir, sub)];
        for (const base of bases) {
          for (const candidate of candidateFiles(base)) {
            if (modules.has(candidate)) return candidate;
          }
        }
        return undefined;
      }
    }
    return undefined;
  }

  function resolveExportFromFile(abs, name, seen = new Set()) {
    if (!abs || !name) return [];
    const key = `${abs}#${name}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const mod = modules.get(abs);
    if (!mod) return [];
    const results = [];
    if (mod.decls.has(name)) results.push(...mod.decls.get(name));
    if (results.length === 0 && mod.localExports.has(name)) {
      results.push(...resolveLocalName(abs, mod.localExports.get(name), seen));
    }
    if (results.length === 0) {
      for (const reExport of mod.namedReExports) {
        for (const entry of reExport.entries) {
          if (entry.exported !== name) continue;
          const target = resolveModuleSpecifier(reExport.specifier, abs);
          results.push(...resolveExportFromFile(target, entry.imported, seen));
        }
      }
    }
    if (results.length === 0) {
      for (const specifier of mod.exportAll) {
        const target = resolveModuleSpecifier(specifier, abs);
        results.push(...resolveExportFromFile(target, name, seen));
      }
    }
    return uniqueDecls(results);
  }

  function resolveLocalName(abs, name, seen = new Set()) {
    const mod = modules.get(abs);
    if (!mod) return [];
    if (mod.decls.has(name)) return mod.decls.get(name);
    const binding = mod.imports.get(name);
    if (!binding) return [];
    if (binding.kind === 'named') {
      const target = resolveModuleSpecifier(binding.specifier, abs);
      return resolveExportFromFile(target, binding.importedName, seen);
    }
    return [];
  }

  function uniqueDecls(decls) {
    const seen = new Set();
    const out = [];
    for (const decl of decls) {
      if (!decl || seen.has(decl.node)) continue;
      seen.add(decl.node);
      out.push(decl);
    }
    return out;
  }

  function rightmostEntityName(name) {
    if (!name) return undefined;
    if (ts.isIdentifier(name)) return name.text;
    if (ts.isQualifiedName(name)) return name.right.text;
    return undefined;
  }

  function resolveTypeName(typeName, abs) {
    const mod = modules.get(abs);
    if (!mod || !typeName) return [];
    if (ts.isIdentifier(typeName)) {
      return resolveLocalName(abs, typeName.text);
    }
    if (ts.isQualifiedName(typeName)) {
      let left = typeName.left;
      while (ts.isQualifiedName(left)) left = left.left;
      if (ts.isIdentifier(left)) {
        const binding = mod.imports.get(left.text);
        if (binding && binding.kind === 'namespace') {
          const target = resolveModuleSpecifier(binding.specifier, abs);
          return resolveExportFromFile(target, typeName.right.text);
        }
        if (!binding) {
          const local = mod.decls.get(left.text);
          if (local) return [];
        }
      }
    }
    return [];
  }

  function resolveTypeReferenceNode(node, mod) {
    const name = node.typeName;
    if (ts.isIdentifier(name)) {
      const text = name.text;
      if (text === 'OwnershipMode') return [];
      if (text === 'SourceSchema') return [];
      return resolveLocalName(mod.abs, text);
    }
    if (ts.isQualifiedName(name)) {
      const last = rightmostEntityName(name);
      if (last === 'OwnershipMode' || last === 'SourceSchema') return [];
      return resolveTypeName(name, mod.abs);
    }
    return [];
  }

  const visitedDecls = new Set();
  const findingsMap = new Map();
  const stats = {
    filesScanned: modules.size,
    roots: 0,
    reachableDeclarations: 0,
    checkedProperties: 0,
    skippedOptionsTypes: 0,
    skippedOptionRecords: 0,
    sourceOptionBranches: 0,
    optionsChecked: 0,
    optionsValid: 0,
    optionsInvalid: 0,
  };

  function addFinding(rule, file, interfaceName, property, type, message) {
    const key = `${rule}|${file}|${interfaceName}|${property}`;
    if (findingsMap.has(key)) return;
    findingsMap.set(key, { rule, file, interface: interfaceName, property, type, message });
  }

  function isBooleanType(typeNode, mod, seen = new Set()) {
    if (!typeNode) return false;
    const node = stripParens(typeNode);
    if (node.kind === ts.SyntaxKind.BooleanKeyword) return true;
    if (
      ts.isLiteralTypeNode(node) &&
      (node.literal.kind === ts.SyntaxKind.TrueKeyword ||
        node.literal.kind === ts.SyntaxKind.FalseKeyword)
    ) {
      return true;
    }
    if (ts.isUnionTypeNode(node)) {
      const branches = node.types.filter((branch) => !isUndefinedLike(branch));
      return branches.length > 0 && branches.every((branch) => isBooleanType(branch, mod, seen));
    }
    if (ts.isTypeReferenceNode(node)) {
      const decls = resolveTypeReferenceNode(node, mod);
      for (const decl of decls) {
        if (decl.kind !== 'alias' || seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (isBooleanType(decl.node.type, decl.file, seen)) return true;
      }
    }
    return false;
  }

  function isStringType(typeNode, mod, seen = new Set()) {
    if (!typeNode) return false;
    const node = stripParens(typeNode);
    if (node.kind === ts.SyntaxKind.StringKeyword) return true;
    if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) return true;
    if (ts.isUnionTypeNode(node)) {
      const branches = node.types.filter((branch) => !isUndefinedLike(branch));
      return branches.length > 0 && branches.every((branch) => isStringType(branch, mod, seen));
    }
    if (ts.isTypeReferenceNode(node)) {
      const decls = resolveTypeReferenceNode(node, mod);
      for (const decl of decls) {
        if (decl.kind !== 'alias' || seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (isStringType(decl.node.type, decl.file, seen)) return true;
      }
    }
    return false;
  }

  function isStandardOptionValueType(typeNode, mod, seen = new Set()) {
    if (!typeNode) return false;
    const node = stripParens(typeNode);
    if (
      node.kind === ts.SyntaxKind.StringKeyword ||
      node.kind === ts.SyntaxKind.NumberKeyword ||
      node.kind === ts.SyntaxKind.BooleanKeyword
    ) {
      return true;
    }
    if (ts.isLiteralTypeNode(node)) {
      return (
        ts.isStringLiteral(node.literal) ||
        ts.isNumericLiteral(node.literal) ||
        node.literal.kind === ts.SyntaxKind.TrueKeyword ||
        node.literal.kind === ts.SyntaxKind.FalseKeyword
      );
    }
    if (ts.isUnionTypeNode(node)) {
      const branches = node.types.filter((branch) => !isUndefinedLike(branch));
      return (
        branches.length > 0 &&
        branches.every((branch) => isStandardOptionValueType(branch, mod, seen))
      );
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = rightmostEntityName(node.typeName);
      if (name === 'SchemaValue') return false;
      const decls = resolveTypeReferenceNode(node, mod);
      for (const decl of decls) {
        if (decl.kind !== 'alias' || seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (isStandardOptionValueType(decl.node.type, decl.file, seen)) return true;
      }
    }
    return false;
  }

  function isOwnershipModeType(typeNode, mod) {
    if (!typeNode) return false;
    const node = stripParens(typeNode);
    if (ts.isUnionTypeNode(node)) {
      const branches = node.types.filter((branch) => !isUndefinedLike(branch));
      return branches.length > 0 && branches.every((branch) => isOwnershipModeType(branch, mod));
    }
    if (ts.isTypeReferenceNode(node)) {
      return rightmostEntityName(node.typeName) === 'OwnershipMode';
    }
    return false;
  }

  function collectLiteralKeys(typeNode, mod, seen = new Set()) {
    const keys = [];
    if (!typeNode) return keys;
    const node = stripParens(typeNode);
    if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) {
      keys.push(node.literal.text);
    } else if (ts.isUnionTypeNode(node)) {
      for (const branch of node.types) keys.push(...collectLiteralKeys(branch, mod, seen));
    } else if (ts.isTypeReferenceNode(node)) {
      const decls = resolveTypeReferenceNode(node, mod);
      for (const decl of decls) {
        if (decl.kind !== 'alias' || seen.has(decl.node)) continue;
        seen.add(decl.node);
        keys.push(...collectLiteralKeys(decl.node.type, decl.file, seen));
      }
    }
    return keys;
  }

  function collectShape(node, mod, seen = new Set()) {
    const shape = { props: new Map(), indexSignature: false, opaque: false };
    if (!node) {
      shape.opaque = true;
      return shape;
    }
    node = stripParens(node);
    if (ts.isTypeLiteralNode(node)) {
      for (const member of node.members) {
        if (ts.isPropertySignature(member)) {
          const name = propertyNameText(member.name);
          if (!name) continue;
          shape.props.set(name, {
            typeNode: member.type,
            optional: !!member.questionToken,
            mod,
          });
        } else if (ts.isIndexSignatureDeclaration(member)) {
          shape.indexSignature = true;
        }
      }
      return shape;
    }
    if (ts.isIntersectionTypeNode(node)) {
      for (const member of node.types) {
        const sub = collectShape(member, mod, seen);
        if (sub.opaque) shape.opaque = true;
        if (sub.indexSignature) shape.indexSignature = true;
        for (const [name, prop] of sub.props) shape.props.set(name, prop);
      }
      return shape;
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = rightmostEntityName(node.typeName);
      if (name === 'SchemaObject') {
        shape.indexSignature = true;
        return shape;
      }
      if (
        name === 'SchemaValue' ||
        name === 'unknown' ||
        name === 'any' ||
        name === 'Record' ||
        name === 'Array' ||
        name === 'ReadonlyArray'
      ) {
        shape.opaque = true;
        return shape;
      }
      if (
        name === 'Pick' ||
        name === 'Omit' ||
        name === 'Partial' ||
        name === 'Required' ||
        name === 'Readonly' ||
        name === 'NonNullable'
      ) {
        const arg0 = node.typeArguments?.[0];
        const arg1 = node.typeArguments?.[1];
        const base = collectShape(arg0, mod, seen);
        shape.indexSignature = base.indexSignature;
        shape.opaque = base.opaque;
        let keys;
        if (name === 'Pick' || name === 'Omit') keys = new Set(collectLiteralKeys(arg1, mod));
        for (const [propName, prop] of base.props) {
          if (name === 'Pick' && !keys.has(propName)) continue;
          if (name === 'Omit' && keys.has(propName)) continue;
          let next = prop;
          if (name === 'Partial') next = { ...prop, optional: true };
          if (name === 'Required') next = { ...prop, optional: false };
          shape.props.set(propName, next);
        }
        return shape;
      }
      const decls = resolveTypeReferenceNode(node, mod);
      if (decls.length === 0) {
        shape.opaque = true;
        return shape;
      }
      for (const decl of decls) {
        if (seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (decl.kind === 'alias') {
          const sub = collectShape(decl.node.type, decl.file, seen);
          if (sub.opaque) shape.opaque = true;
          if (sub.indexSignature) shape.indexSignature = true;
          for (const [name2, prop] of sub.props) shape.props.set(name2, prop);
        } else {
          for (const member of decl.node.members) {
            if (ts.isPropertySignature(member)) {
              const propName = propertyNameText(member.name);
              if (!propName) continue;
              shape.props.set(propName, {
                typeNode: member.type,
                optional: !!member.questionToken,
                mod: decl.file,
              });
            } else if (ts.isIndexSignatureDeclaration(member)) {
              shape.indexSignature = true;
            }
          }
          for (const clause of decl.node.heritageClauses ?? []) {
            for (const heritageType of clause.types) {
              const baseDecls = resolveTypeName(heritageType.expression, decl.file.abs);
              for (const baseDecl of baseDecls) {
                if (seen.has(baseDecl.node)) continue;
                const synthetic =
                  baseDecl.kind === 'alias'
                    ? baseDecl.node.type
                    : ts.factory.createTypeReferenceNode(baseDecl.name);
                const sub = collectShape(synthetic, baseDecl.file, seen);
                if (sub.opaque) shape.opaque = true;
                if (sub.indexSignature) shape.indexSignature = true;
                for (const [name2, prop] of sub.props) shape.props.set(name2, prop);
              }
            }
          }
        }
      }
      return shape;
    }
    if (ts.isImportTypeNode(node)) {
      const resolved = resolveImportType(node, mod);
      if (resolved.decls.length === 0) {
        shape.opaque = true;
        return shape;
      }
      const name = resolved.name;
      if (name === 'SchemaObject') {
        shape.indexSignature = true;
        return shape;
      }
      if (name === 'SchemaValue' || name === 'unknown' || name === 'any' || name === 'Record') {
        shape.opaque = true;
        return shape;
      }
      for (const decl of resolved.decls) {
        if (seen.has(decl.node)) continue;
        seen.add(decl.node);
        const sub = collectShape(
          decl.kind === 'alias' ? decl.node.type : ts.factory.createTypeReferenceNode(decl.name),
          decl.file,
          seen,
        );
        if (sub.opaque) shape.opaque = true;
        if (sub.indexSignature) shape.indexSignature = true;
        for (const [name2, prop] of sub.props) shape.props.set(name2, prop);
      }
      return shape;
    }
    shape.opaque = true;
    return shape;
  }

  function expandElementBranches(node, mod, seen = new Set()) {
    if (!node) return [];
    node = stripParens(node);
    if (isUndefinedLike(node)) return [];
    if (ts.isUnionTypeNode(node)) {
      return node.types.flatMap((branch) => expandElementBranches(branch, mod, seen));
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = rightmostEntityName(node.typeName);
      if (
        name === 'Partial' ||
        name === 'Required' ||
        name === 'Readonly' ||
        name === 'NonNullable' ||
        name === 'Pick' ||
        name === 'Omit'
      ) {
        return [node];
      }
      const decls = resolveTypeReferenceNode(node, mod);
      if (decls.length > 0 && decls.every((decl) => decl.kind === 'alias')) {
        const out = [];
        for (const decl of decls) {
          if (seen.has(decl.node)) continue;
          seen.add(decl.node);
          out.push(...expandElementBranches(decl.node.type, decl.file, seen));
        }
        return out;
      }
    }
    return [node];
  }

  function validateOptionElement(elementNode, mod, state) {
    const branches = expandElementBranches(elementNode, mod);
    if (branches.length === 0) return;
    for (const branch of branches) {
      const shape = collectShape(branch, mod);
      if (shape.opaque) {
        stats.skippedOptionsTypes += 1;
        continue;
      }
      const label = shape.props.get('label');
      const value = shape.props.get('value');
      if (!label) state.reasons.push('missing-label');
      else {
        if (label.optional) state.reasons.push('optional-label');
        if (!isStringType(label.typeNode, label.mod)) state.reasons.push('label-type');
      }
      if (!value) state.reasons.push('missing-value');
      else {
        if (value.optional) state.reasons.push('optional-value');
        if (!isStandardOptionValueType(value.typeNode, value.mod)) state.reasons.push('value-type');
      }
      const disabled = shape.props.get('disabled');
      if (disabled && !isBooleanType(disabled.typeNode, disabled.mod))
        state.reasons.push('disabled-type');
      const disabledTip = shape.props.get('disabledTip');
      if (disabledTip && !isStringType(disabledTip.typeNode, disabledTip.mod)) {
        state.reasons.push('disabledTip-type');
      }
      for (const propName of shape.props.keys()) {
        if (LEGACY_OPTION_MAPPING_FIELDS.has(propName)) {
          state.reasons.push(`legacy-option-mapping:${propName}`);
        }
      }
    }
  }

  function resolveImportType(node, mod) {
    if (
      !node.argument ||
      !ts.isLiteralTypeNode(node.argument) ||
      !ts.isStringLiteral(node.argument.literal)
    ) {
      return { name: undefined, decls: [] };
    }
    const target = resolveModuleSpecifier(node.argument.literal.text, mod.abs);
    let name;
    if (node.qualifier) {
      name = rightmostEntityName(node.qualifier);
    }
    const decls = name ? resolveExportFromFile(target, name) : [];
    return { name, decls };
  }

  function analyzeOptionsType(typeNode, mod, state, seen = new Set()) {
    if (!typeNode) {
      stats.skippedOptionsTypes += 1;
      return;
    }
    const node = stripParens(typeNode);
    if (isUndefinedLike(node)) return;
    if (node.kind === ts.SyntaxKind.UnknownKeyword || node.kind === ts.SyntaxKind.AnyKeyword) {
      stats.skippedOptionsTypes += 1;
      return;
    }
    if (
      node.kind === ts.SyntaxKind.StringKeyword ||
      node.kind === ts.SyntaxKind.NumberKeyword ||
      node.kind === ts.SyntaxKind.BooleanKeyword
    ) {
      state.reasons.push('non-array-options');
      return;
    }
    if (ts.isUnionTypeNode(node)) {
      for (const branch of node.types) analyzeOptionsType(branch, mod, state, new Set(seen));
      return;
    }
    if (ts.isIntersectionTypeNode(node)) {
      for (const branch of node.types) analyzeOptionsType(branch, mod, state, new Set(seen));
      return;
    }
    if (ts.isParenthesizedTypeNode(node)) {
      analyzeOptionsType(node.type, mod, state, seen);
      return;
    }
    if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword) {
      analyzeOptionsType(node.type, mod, state, seen);
      return;
    }
    if (ts.isArrayTypeNode(node)) {
      validateOptionElement(node.elementType, mod, state);
      return;
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = rightmostEntityName(node.typeName);
      if (name === 'Array' || name === 'ReadonlyArray') {
        const arg = node.typeArguments?.[0];
        if (arg) validateOptionElement(arg, mod, state);
        else stats.skippedOptionsTypes += 1;
        return;
      }
      if (name === 'Record') {
        stats.skippedOptionRecords += 1;
        return;
      }
      if (name === 'Readonly' || name === 'Partial' || name === 'NonNullable') {
        const arg = node.typeArguments?.[0];
        if (arg) analyzeOptionsType(arg, mod, state, seen);
        else stats.skippedOptionsTypes += 1;
        return;
      }
      if (
        name === 'SchemaValue' ||
        name === 'SchemaObject' ||
        name === 'unknown' ||
        name === 'any'
      ) {
        stats.skippedOptionsTypes += 1;
        return;
      }
      if (name === 'SourceSchema') {
        stats.sourceOptionBranches += 1;
        return;
      }
      const decls = resolveTypeReferenceNode(node, mod);
      if (decls.length === 0) {
        stats.skippedOptionsTypes += 1;
        return;
      }
      for (const decl of decls) {
        if (seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (decl.kind === 'alias') {
          analyzeOptionsType(decl.node.type, decl.file, state, seen);
        } else if (decl.name === 'SourceSchema') {
          stats.sourceOptionBranches += 1;
        } else {
          stats.skippedOptionsTypes += 1;
        }
      }
      return;
    }
    if (ts.isImportTypeNode(node)) {
      const resolved = resolveImportType(node, mod);
      if (resolved.name === 'Record') {
        stats.skippedOptionRecords += 1;
        return;
      }
      if (resolved.name === 'SourceSchema') {
        stats.sourceOptionBranches += 1;
        return;
      }
      if (
        resolved.name === 'SchemaValue' ||
        resolved.name === 'unknown' ||
        resolved.name === 'any' ||
        resolved.name === 'SchemaObject'
      ) {
        stats.skippedOptionsTypes += 1;
        return;
      }
      if (resolved.decls.length === 0) {
        stats.skippedOptionsTypes += 1;
        return;
      }
      for (const decl of resolved.decls) {
        if (seen.has(decl.node)) continue;
        seen.add(decl.node);
        if (decl.kind === 'alias') analyzeOptionsType(decl.node.type, decl.file, state, seen);
        else stats.skippedOptionsTypes += 1;
      }
      return;
    }
    if (ts.isTypeLiteralNode(node)) {
      const isMapLike = node.members.some((member) => ts.isIndexSignatureDeclaration(member));
      if (isMapLike) stats.skippedOptionRecords += 1;
      else stats.skippedOptionsTypes += 1;
      return;
    }
    stats.skippedOptionsTypes += 1;
  }

  function inspectProperty(name, member, owner, mod) {
    stats.checkedProperties += 1;
    const typeNode = member.type;
    const typeText = normalizeTypeText(typeNode, mod.sf);
    if (AMIS_BLACKLIST.has(name)) {
      addFinding('amis-blacklist', mod.rel, owner, name, typeText, 'amis/frozen legacy field name');
    }
    if (/(?:not|no|non|un)[A-Z]/.test(name) && isBooleanType(typeNode, mod)) {
      addFinding(
        'positive-boolean',
        mod.rel,
        owner,
        name,
        typeText,
        'prefer positive boolean naming',
      );
    }
    if (name.endsWith('Ownership')) {
      const axis = name.slice(0, -'Ownership'.length);
      if (!OWNERSHIP_AXES.has(axis)) {
        addFinding(
          'ownership-pattern',
          mod.rel,
          owner,
          name,
          typeText,
          `ownership axis "${axis}" is not allowlisted`,
        );
      }
      if (!isOwnershipModeType(typeNode, mod)) {
        addFinding(
          'ownership-pattern',
          mod.rel,
          owner,
          name,
          typeText,
          'ownership field must reference OwnershipMode',
        );
      }
    } else if (name.endsWith('StatePath')) {
      if (!isStringType(typeNode, mod)) {
        addFinding(
          'ownership-pattern',
          mod.rel,
          owner,
          name,
          typeText,
          'StatePath field must be string',
        );
      }
    }
    if (OPTION_ALIASES.has(name)) {
      addFinding(
        'options-standard',
        mod.rel,
        owner,
        name,
        typeText,
        'option collection alias is not allowed',
      );
    }
    if (name === 'options') {
      stats.optionsChecked += 1;
      const state = { reasons: [] };
      analyzeOptionsType(typeNode, mod, state, new Set());
      if (state.reasons.length > 0) {
        stats.optionsInvalid += 1;
        addFinding(
          'options-standard',
          mod.rel,
          owner,
          name,
          typeText,
          `non-standard options shape: ${[...new Set(state.reasons)].join(', ')}`,
        );
      } else {
        stats.optionsValid += 1;
      }
    }
    if (name === 'remark' || name === 'labelRemark' || name.endsWith('Remark')) {
      addFinding(
        'helper-text-vocabulary',
        mod.rel,
        owner,
        name,
        typeText,
        'use hint/description; remark/labelRemark are baseline legacy',
      );
    }
    if (name === 'format') {
      if (!(owner === 'BoundFieldSchemaBase')) {
        addFinding(
          'format-vocabulary',
          mod.rel,
          owner,
          name,
          typeText,
          'format validation is reserved for BoundFieldSchemaBase.format; use valueFormat/displayFormat',
        );
      }
    }
  }

  function inspectMembers(members, owner, mod, rootName) {
    for (const member of members) {
      if (ts.isPropertySignature(member)) {
        const name = propertyNameText(member.name);
        if (!name) continue;
        inspectProperty(name, member, owner, mod);
        if (member.type) {
          visitType(member.type, { owner: `${owner}.${name}`, mod, rootName });
        }
      } else if (ts.isIndexSignatureDeclaration(member)) {
        // Index signatures intentionally permit extra option metadata.
      }
    }
  }

  function visitHeritage(heritageType, mod, rootName) {
    const decls = resolveTypeName(heritageType.expression, mod.abs);
    for (const decl of decls) visitDecl(decl, rootName);
    for (const arg of heritageType.typeArguments ?? []) {
      visitType(arg, { owner: rootName, mod, rootName });
    }
  }

  function visitDecl(decl, rootName) {
    if (visitedDecls.has(decl.node)) return;
    visitedDecls.add(decl.node);
    stats.reachableDeclarations += 1;
    if (decl.kind === 'interface') {
      inspectMembers(decl.node.members, decl.name, decl.file, rootName);
      for (const clause of decl.node.heritageClauses ?? []) {
        for (const heritageType of clause.types) visitHeritage(heritageType, decl.file, rootName);
      }
    } else {
      visitType(decl.node.type, { owner: decl.name, mod: decl.file, rootName });
    }
  }

  function visitType(typeNode, ctx) {
    if (!typeNode) return;
    const node = stripParens(typeNode);
    const mod = ctx.mod;
    if (ts.isTypeLiteralNode(node)) {
      inspectMembers(node.members, ctx.owner, mod, ctx.rootName);
      return;
    }
    if (ts.isArrayTypeNode(node)) {
      visitType(node.elementType, ctx);
      return;
    }
    if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) {
      for (const branch of node.types) visitType(branch, ctx);
      return;
    }
    if (ts.isTypeOperatorNode(node)) {
      if (node.operator === ts.SyntaxKind.ReadonlyKeyword) visitType(node.type, ctx);
      return;
    }
    if (ts.isOptionalTypeNode(node) || ts.isRestTypeNode(node)) {
      visitType(node.type, ctx);
      return;
    }
    if (ts.isTypeReferenceNode(node)) {
      const name = rightmostEntityName(node.typeName);
      if (name === 'Record') {
        const valueArg = node.typeArguments?.[1];
        if (valueArg) visitType(valueArg, ctx);
        return;
      }
      if (
        name === 'Array' ||
        name === 'ReadonlyArray' ||
        name === 'Readonly' ||
        name === 'Promise' ||
        name === 'Partial' ||
        name === 'Required' ||
        name === 'NonNullable' ||
        name === 'Omit' ||
        name === 'Pick' ||
        name === 'Exclude' ||
        name === 'Extract'
      ) {
        const arg = node.typeArguments?.[0];
        if (arg) visitType(arg, ctx);
        if (name === 'Omit' || name === 'Pick') {
          // The excluded/picked key union contains literals only; no schema declarations.
        }
        return;
      }
      if (
        name === 'SchemaValue' ||
        name === 'SchemaObject' ||
        name === 'SourceSchema' ||
        name === 'OwnershipMode' ||
        name === 'unknown' ||
        name === 'any'
      ) {
        return;
      }
      const decls = resolveTypeReferenceNode(node, mod);
      for (const decl of decls) visitDecl(decl, ctx.rootName);
      for (const arg of node.typeArguments ?? []) visitType(arg, ctx);
      return;
    }
    if (ts.isImportTypeNode(node)) {
      const resolved = resolveImportType(node, mod);
      if (resolved.decls.length > 0) {
        for (const decl of resolved.decls) visitDecl(decl, ctx.rootName);
      }
      for (const arg of node.typeArguments ?? []) visitType(arg, ctx);
      return;
    }
    // Other type forms (mapped/conditional/indexed/function/tuple/literal/keyword) contain no reachable schema declarations of their own.
  }

  const roots = [];
  for (const mod of modules.values()) {
    for (const decls of mod.decls.values()) {
      for (const decl of decls) {
        if (!(decl.name.endsWith('Schema') || decl.name.endsWith('SchemaInput'))) continue;
        // `CompiledSchema` is the compiler-output IR (node-identity.ts), not an
        // authoring schema contract; treating its name collision as a root would
        // pull compiler/runtime internals (SlotRule, RendererDefinition) into the
        // widget vocabulary gate as false positives.
        if (decl.name === 'CompiledSchema' && decl.file.rel.endsWith('/types/node-identity.ts'))
          continue;
        roots.push(decl);
      }
    }
  }
  stats.roots = roots.length;
  for (const root of roots) visitDecl(root, root.name);

  const findings = [...findingsMap.values()].sort(compareFindings);
  return { findings, stats };
}

function compareFindings(a, b) {
  for (const key of ['rule', 'file', 'interface', 'property']) {
    if (a[key] < b[key]) return -1;
    if (a[key] > b[key]) return 1;
  }
  return 0;
}

function entryIdentity(entry) {
  return `${entry.rule}|${entry.file}|${entry.interface}|${entry.property}`;
}

export function validateVocabularyBaseline(baseline) {
  const errors = [];
  if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline)) {
    return ['baseline root must be a JSON object'];
  }
  if (baseline.schemaVersion !== BASELINE_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${BASELINE_SCHEMA_VERSION}`);
  }
  const header = baseline._header;
  if (!header || typeof header !== 'object' || Array.isArray(header)) {
    errors.push('_header must be an object with description, scope, lastUpdated');
  } else {
    if (typeof header.description !== 'string' || !header.description.trim()) {
      errors.push('_header.description must be a non-empty string');
    }
    if (typeof header.scope !== 'string' || !header.scope.trim()) {
      errors.push('_header.scope must be a non-empty string');
    }
    if (typeof header.lastUpdated !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(header.lastUpdated)) {
      errors.push('_header.lastUpdated must be a YYYY-MM-DD string');
    }
  }
  if (!Array.isArray(baseline.entries)) {
    errors.push('entries must be an array');
    return errors;
  }
  const seen = new Set();
  let previousKey;
  let previousIdentity;
  for (const [index, entry] of baseline.entries.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`entries[${index}] must be an object`);
      continue;
    }
    for (const field of ['rule', 'file', 'interface', 'property', 'type']) {
      if (typeof entry[field] !== 'string' || !entry[field]) {
        errors.push(`entries[${index}].${field} must be a non-empty string`);
      }
    }
    if (typeof entry.rule === 'string' && entry.rule && !RULE_IDS.includes(entry.rule)) {
      errors.push(`entries[${index}].rule is unknown: ${entry.rule}`);
    }
    const identity = entryIdentity(entry);
    if (seen.has(identity)) {
      errors.push(`duplicate baseline entry: ${identity}`);
    }
    seen.add(identity);
    const key = `${entry.rule}\u0000${entry.file}\u0000${entry.interface}\u0000${entry.property}`;
    if (previousKey !== undefined && key < previousKey) {
      errors.push(
        `entries[${index}] is out of order (entries must be sorted by rule/file/interface/property)`,
      );
    } else if (identity === previousIdentity) {
      errors.push(`duplicate baseline entry: ${identity}`);
    }
    previousKey = key;
    previousIdentity = identity;
  }
  return errors;
}

export function evaluateVocabularyBaseline(findings, baseline) {
  const baselineErrors = validateVocabularyBaseline(baseline);
  if (baselineErrors.length > 0) {
    return {
      ok: false,
      failures: baselineErrors,
      baselineErrors,
      unregistered: [],
      registered: [],
      resolved: [],
      typeDrifts: [],
    };
  }
  const baselineByKey = new Map();
  for (const entry of baseline.entries) baselineByKey.set(entryIdentity(entry), entry);
  const findingByKey = new Map();
  for (const finding of findings) {
    if (!findingByKey.has(entryIdentity(finding)))
      findingByKey.set(entryIdentity(finding), finding);
  }
  const unregistered = [];
  const registered = [];
  const typeDrifts = [];
  for (const [key, finding] of findingByKey) {
    const entry = baselineByKey.get(key);
    if (!entry) {
      unregistered.push(finding);
      continue;
    }
    registered.push(finding);
    if (entry.type !== finding.type) {
      typeDrifts.push({
        entry,
        finding,
        message: `type-diff ${finding.rule} ${finding.file}:${finding.interface}.${finding.property} baseline=${entry.type} current=${finding.type}`,
      });
    }
  }
  const resolved = baseline.entries.filter((entry) => !findingByKey.has(entryIdentity(entry)));
  const failures = unregistered.map(
    (finding) =>
      `unregistered ${finding.rule} ${finding.file}:${finding.interface}.${finding.property} (${finding.type})${finding.message ? ` — ${finding.message}` : ''}`,
  );
  return {
    ok: failures.length === 0,
    failures,
    baselineErrors: [],
    unregistered,
    registered,
    resolved,
    typeDrifts,
  };
}

export function buildVocabularyBaseline(
  findings,
  { lastUpdated = new Date().toISOString().slice(0, 10) } = {},
) {
  const byIdentity = new Map();
  for (const finding of findings) {
    const entry = {
      rule: finding.rule,
      file: finding.file,
      interface: finding.interface,
      property: finding.property,
      type: finding.type,
    };
    const key = entryIdentity(entry);
    if (!byIdentity.has(key)) byIdentity.set(key, entry);
  }
  const entries = [...byIdentity.values()].sort(compareFindings);
  return {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    _header: {
      description: BASELINE_HEADER_DESCRIPTION,
      scope: BASELINE_HEADER_SCOPE,
      lastUpdated,
    },
    entries,
  };
}

function parseArgs(argv) {
  const get = (flag) => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  const rootArg = get('--root');
  const root = rootArg ? path.resolve(rootArg) : defaultRoot;
  const baselineArg = get('--baseline');
  return {
    root,
    baseline: baselineArg ? path.resolve(baselineArg) : path.join(root, defaultBaselineRel),
    writeBaseline: argv.includes('--write-baseline'),
  };
}

function summarize(result, evaluation) {
  const ruleCounts = Object.fromEntries(RULE_IDS.map((rule) => [rule, 0]));
  for (const finding of result.findings) ruleCounts[finding.rule] += 1;
  const registeredCount = evaluation ? evaluation.registered.length : result.findings.length;
  const unregisteredCount = evaluation ? evaluation.unregistered.length : 0;
  return [
    `[check-widget-vocabulary] files=${result.stats.filesScanned} roots=${result.stats.roots} reachable=${result.stats.reachableDeclarations} properties=${result.stats.checkedProperties}`,
    `[check-widget-vocabulary] findings=${result.findings.length} registered=${registeredCount} unregistered=${unregisteredCount} resolved=${evaluation ? evaluation.resolved.length : 0}`,
    `[check-widget-vocabulary] rules ${RULE_IDS.map((rule) => `${rule}=${ruleCounts[rule]}`).join(' ')}`,
    `[check-widget-vocabulary] options checked=${result.stats.optionsChecked} valid=${result.stats.optionsValid} invalid=${result.stats.optionsInvalid} skippedOptionsTypes=${result.stats.skippedOptionsTypes} skippedOptionRecords=${result.stats.skippedOptionRecords} sourceOptionBranches=${result.stats.sourceOptionBranches}`,
  ];
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let result;
  try {
    result = scanWidgetVocabulary({ root: args.root });
  } catch (error) {
    console.error(`[check-widget-vocabulary] scan failed: ${error?.message ?? error}`);
    process.exit(1);
  }
  if (args.writeBaseline) {
    const baseline = buildVocabularyBaseline(result.findings);
    try {
      mkdirSync(path.dirname(args.baseline), { recursive: true });
      writeFileSync(args.baseline, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
    } catch (error) {
      console.error(
        `[check-widget-vocabulary] cannot write baseline ${args.baseline}: ${error?.message ?? error}`,
      );
      process.exit(1);
    }
    console.log(
      `[check-widget-vocabulary] baseline written: ${args.baseline} entries=${baseline.entries.length}`,
    );
    for (const line of summarize(result, null)) console.log(line);
    return;
  }
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(args.baseline, 'utf8'));
  } catch (error) {
    console.error(
      `[check-widget-vocabulary] cannot read baseline ${args.baseline}: ${error?.message ?? error}`,
    );
    process.exit(1);
  }
  const evaluation = evaluateVocabularyBaseline(result.findings, baseline);
  for (const line of summarize(result, evaluation)) console.log(line);
  for (const drift of evaluation.typeDrifts) {
    console.log(`[check-widget-vocabulary] ${drift.message}`);
  }
  for (const entry of evaluation.resolved) {
    console.log(
      `[check-widget-vocabulary] resolved baseline entry (can be removed): ${entry.rule} ${entry.file}:${entry.interface}.${entry.property}`,
    );
  }
  if (!evaluation.ok) {
    console.error('[check-widget-vocabulary] FAIL');
    for (const failure of evaluation.failures) console.error(`  ${failure}`);
    process.exit(1);
  }
  console.log('[check-widget-vocabulary] ok');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
