#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import {
  compareSourceAndRegistryTypes,
  finding,
  validateRendererDefinitions,
} from './renderer-definition-metadata-validation.mjs';

export {
  compareSourceAndRegistryTypes,
  VALID_PLATFORMS,
  VALID_SUPPORT_LEVELS,
  validateRendererDefinitions,
} from './renderer-definition-metadata-validation.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = path.join(__dirname, '..');

const METADATA_FIELDS = ['type', 'displayName', 'category', 'support', 'a11yPattern'];
const sharedFileRel = 'flux-guide/scripts/shared.mjs';

function unwrapExpression(node) {
  let current = node;
  while (
    current &&
    (ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isNonNullExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

function asObjectLiteral(node) {
  const unwrapped = unwrapExpression(node);
  return unwrapped && ts.isObjectLiteralExpression(unwrapped) ? unwrapped : null;
}

function propertyNameText(name, sourceFile) {
  if (!name) return undefined;
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNoSubstitutionTemplateLiteral(name)
  ) {
    return name.text;
  }
  return name.getText(sourceFile);
}

function findProperty(objectLiteral, name, sourceFile) {
  let found;
  for (const property of objectLiteral.properties) {
    if (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) {
      if (propertyNameText(property.name, sourceFile) === name) found = property;
    }
  }
  return found;
}

function propertyValueNode(property) {
  if (ts.isShorthandPropertyAssignment(property)) return property.name;
  return property.initializer;
}

function callTargetName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return undefined;
}

function isRendererDefinitionTypeNode(typeNode) {
  if (!typeNode) return false;
  if (ts.isTypeReferenceNode(typeNode)) {
    const name = typeNode.typeName;
    if (ts.isIdentifier(name)) return name.text === 'RendererDefinition';
    if (ts.isQualifiedName(name)) return name.right.text === 'RendererDefinition';
  }
  return false;
}

function collectConstInitializers(sourceFile) {
  const constants = new Map();
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      node.parent &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.Const) !== 0 &&
      !constants.has(node.name.text)
    ) {
      constants.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return constants;
}

function resolveStaticValue(node, sourceFile, constants, stack = new Set()) {
  const current = unwrapExpression(node);
  if (!current) return { ok: false, reason: 'missing expression' };
  if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) {
    return { ok: true, value: current.text };
  }
  if (ts.isNumericLiteral(current)) return { ok: true, value: Number(current.text) };
  if (current.kind === ts.SyntaxKind.TrueKeyword) return { ok: true, value: true };
  if (current.kind === ts.SyntaxKind.FalseKeyword) return { ok: true, value: false };
  if (current.kind === ts.SyntaxKind.NullKeyword) return { ok: true, value: null };
  if (ts.isPrefixUnaryExpression(current) && current.operator === ts.SyntaxKind.MinusToken) {
    const operand = resolveStaticValue(current.operand, sourceFile, constants, stack);
    if (operand.ok && typeof operand.value === 'number') return { ok: true, value: -operand.value };
    return { ok: false, reason: 'negative non-numeric literal' };
  }
  if (ts.isIdentifier(current)) {
    if (current.text === 'undefined') return { ok: true, value: undefined };
    if (!constants.has(current.text)) {
      return { ok: false, reason: `identifier "${current.text}" is not a same-file const` };
    }
    if (stack.has(current.text)) {
      return { ok: false, reason: `circular const reference "${current.text}"` };
    }
    const nextStack = new Set(stack);
    nextStack.add(current.text);
    const resolved = resolveStaticValue(
      constants.get(current.text),
      sourceFile,
      constants,
      nextStack,
    );
    if (!resolved.ok) {
      return { ok: false, reason: `const "${current.text}" is not static: ${resolved.reason}` };
    }
    return resolved;
  }
  if (ts.isArrayLiteralExpression(current)) {
    const values = [];
    for (const element of current.elements) {
      if (ts.isSpreadElement(element)) {
        const spread = resolveStaticValue(element.expression, sourceFile, constants, stack);
        if (spread.ok && Array.isArray(spread.value)) {
          values.push(...spread.value);
          continue;
        }
        return { ok: false, reason: 'array spread is not a static array' };
      }
      const resolved = resolveStaticValue(element, sourceFile, constants, stack);
      if (!resolved.ok) return { ok: false, reason: resolved.reason };
      values.push(resolved.value);
    }
    return { ok: true, value: values };
  }
  if (ts.isObjectLiteralExpression(current)) {
    const value = {};
    for (const property of current.properties) {
      if (ts.isSpreadAssignment(property)) {
        const spread = resolveStaticValue(property.expression, sourceFile, constants, stack);
        if (
          !spread.ok ||
          spread.value === null ||
          typeof spread.value !== 'object' ||
          Array.isArray(spread.value)
        ) {
          return { ok: false, reason: 'object spread is not a static object' };
        }
        Object.assign(value, spread.value);
        continue;
      }
      if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
        return { ok: false, reason: 'object property is not a static assignment' };
      }
      const key = propertyNameText(property.name, sourceFile);
      if (!key) return { ok: false, reason: 'object property key is not static' };
      const resolved = resolveStaticValue(
        propertyValueNode(property),
        sourceFile,
        constants,
        stack,
      );
      if (!resolved.ok) return { ok: false, reason: resolved.reason };
      value[key] = resolved.value;
    }
    return { ok: true, value };
  }
  if (ts.isTemplateExpression(current)) {
    return { ok: false, reason: 'template expression is not a plain string literal' };
  }
  if (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
    return { ok: false, reason: 'member access is not a same-file const literal' };
  }
  return {
    ok: false,
    reason: `unsupported non-literal expression (${ts.SyntaxKind[current.kind]})`,
  };
}

function collectFamilyBuilders(sourceFile) {
  const builderFactoryNames = new Set(['defineRendererFamily']);
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause) continue;
    const bindings = statement.importClause.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      if ((element.propertyName ?? element.name).text === 'defineRendererFamily') {
        builderFactoryNames.add(element.name.text);
      }
    }
  }

  const builders = new Set();
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!declaration.initializer) continue;
      const initializer = unwrapExpression(declaration.initializer);
      if (!ts.isCallExpression(initializer)) continue;
      const callee = callTargetName(initializer.expression);
      if (callee && builderFactoryNames.has(callee) && ts.isIdentifier(declaration.name)) {
        builders.add(declaration.name.text);
      }
    }
  }
  return builders;
}

function extractDefinition(objectLiteral, sourceFile, file, via) {
  const constants = collectConstInitializers(sourceFile);
  const definition = {
    file,
    line: sourceFile.getLineAndCharacterOfPosition(objectLiteral.getStart(sourceFile)).line + 1,
    via,
    unresolved: {},
    declaredFields: [],
  };

  for (const field of METADATA_FIELDS) {
    const property = findProperty(objectLiteral, field, sourceFile);
    if (!property) continue;
    definition.declaredFields.push(field);
    const resolved = resolveStaticValue(propertyValueNode(property), sourceFile, constants);
    if (resolved.ok) {
      definition[field] = resolved.value;
    } else {
      definition[field] = undefined;
      definition.unresolved[field] = resolved.reason;
    }
  }
  return definition;
}

/**
 * Discover RendererDefinition objects in one TypeScript source string using
 * only syntax (no type checker). Supported declaration forms:
 *  - first argument object of `bindComponent(...)`
 *  - first argument object of a builder returned by `defineRendererFamily(...)`
 *  - `: RendererDefinition` annotated variable initializers
 *  - objects wrapped in `satisfies RendererDefinition` / `as RendererDefinition`
 */
export function discoverRendererDefinitionsInSource(sourceText, fileName) {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, kind);
  const familyBuilders = collectFamilyBuilders(sourceFile);
  const seen = new Set();
  const objects = [];

  const addObject = (node, via) => {
    const objectLiteral = asObjectLiteral(node);
    if (!objectLiteral || seen.has(objectLiteral)) return;
    seen.add(objectLiteral);
    objects.push({ objectLiteral, via });
  };

  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = callTargetName(node.expression);
      if (callee === 'bindComponent') {
        addObject(
          node.arguments[0],
          `bindComponent@${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1}`,
        );
      } else if (callee && familyBuilders.has(callee)) {
        addObject(
          node.arguments[0],
          `${callee}@${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1}`,
        );
      }
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.type &&
      isRendererDefinitionTypeNode(node.type) &&
      node.initializer
    ) {
      addObject(node.initializer, 'annotated');
    }
    if (
      (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) &&
      isRendererDefinitionTypeNode(node.type)
    ) {
      addObject(node.expression, 'satisfies/as');
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return objects
    .map(({ objectLiteral, via }) => extractDefinition(objectLiteral, sourceFile, fileName, via))
    .sort((a, b) => a.line - b.line);
}

function isFixtureOrTestFile(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  if (normalized.split('/').includes('__tests__')) return true;
  const base = path.posix.basename(normalized);
  if (/\.(test|spec)\.[^/]+$/.test(base)) return true;
  if (base.includes('test-support')) return true;
  if (/^fixtures?/.test(base) || /(^|[-_.])fixtures?([-_.]|$)/.test(base)) return true;
  return false;
}

function collectSourceFiles(directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      collectSourceFiles(fullPath, out);
      continue;
    }
    if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) out.push(fullPath);
  }
  return out;
}

function readSharedPackageList(rootDir) {
  const sharedPath = path.join(rootDir, sharedFileRel);
  if (!existsSync(sharedPath)) return null;
  const sourceText = readFileSync(sharedPath, 'utf8');
  const sourceFile = ts.createSourceFile(
    sharedPath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const lists = { REGISTER_PACKAGES: [], GUIDE_EXTRA_PACKAGES: [] };
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue;
      const name = declaration.name.text;
      if (!(name in lists)) continue;
      const initializer = unwrapExpression(declaration.initializer);
      if (!initializer || !ts.isArrayLiteralExpression(initializer)) continue;
      for (const element of initializer.elements) {
        const objectLiteral = asObjectLiteral(element);
        if (!objectLiteral) continue;
        const pkgProperty = findProperty(objectLiteral, 'pkg', sourceFile);
        if (
          pkgProperty &&
          ts.isPropertyAssignment(pkgProperty) &&
          ts.isStringLiteral(pkgProperty.initializer)
        ) {
          lists[name].push(pkgProperty.initializer.text);
        }
      }
    }
  }
  const registrations = [...lists.REGISTER_PACKAGES, ...lists.GUIDE_EXTRA_PACKAGES];
  return {
    sharedPath,
    registrations,
    registrationsCount: registrations.length,
    packages: [...new Set(registrations)],
  };
}

function resolvePackageList(rootDir) {
  const shared = readSharedPackageList(rootDir);
  if (shared) return shared;
  const packagesDir = path.join(rootDir, 'packages');
  const packages = existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];
  return {
    sharedPath: null,
    registrations: packages,
    registrationsCount: packages.length,
    packages,
  };
}

/**
 * Source-mode collection: scan only the registered renderer packages derived
 * from flux-guide/scripts/shared.mjs (REGISTER_PACKAGES + GUIDE_EXTRA_PACKAGES).
 * No dist/ is read, so this runs in a fresh checkout.
 */
export function collectSourceRendererDefinitions(rootDir = defaultRoot) {
  const root = path.resolve(rootDir);
  const packageList = resolvePackageList(root);
  const definitions = [];
  const files = [];
  for (const pkg of packageList.packages) {
    const packageRoot = path.join(root, 'packages', pkg);
    const srcDir = path.join(packageRoot, 'src');
    if (!existsSync(srcDir)) continue;
    for (const file of collectSourceFiles(srcDir)) {
      if (isFixtureOrTestFile(path.relative(packageRoot, file))) continue;
      files.push(file);
    }
  }
  files.sort();
  for (const file of files) {
    const relativeFile = path.relative(root, file).split(path.sep).join('/');
    const sourceText = readFileSync(file, 'utf8');
    definitions.push(...discoverRendererDefinitionsInSource(sourceText, relativeFile));
  }
  const validation = validateRendererDefinitions(definitions);
  return {
    root,
    packages: packageList.packages,
    registrationsCount: packageList.registrationsCount,
    filesScanned: files.length,
    definitions,
    validation,
    findings: validation.findings,
    total: definitions.length,
  };
}

function formatFinding(item) {
  return `  - [${item.code}] ${item.message}`;
}

function printValidation(title, validation) {
  console.log(`${title}: total=${validation.total}`);
  console.log(
    `  missing displayName (${validation.missingDisplayName.length}): ${validation.missingDisplayName.join(', ') || '(none)'}`,
  );
  console.log(
    `  missing category (${validation.missingCategory.length}): ${validation.missingCategory.join(', ') || '(none)'}`,
  );
  console.log(
    `  duplicates (${validation.duplicateTypes.length}): ${validation.duplicateTypes.join(', ') || '(none)'}`,
  );
}

function printArgErrorsAndUsage(message) {
  console.error(message);
  console.error(
    'usage: node scripts/check-renderer-definition-metadata.mjs [--registry] [--root <dir>]',
  );
}

/**
 * Classify a built-registry load failure without requiring real dist.
 * Kept pure/exported so the duplicate-registration and missing-dist branches
 * are covered by unit tests instead of a live build.
 */
export function classifyRegistryLoadError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/Duplicate renderer definition/i.test(message)) {
    return finding(
      'duplicate-type',
      `built registry registration failed with a duplicate type: ${message}`,
    );
  }
  if (
    /Failed to import|run `pnpm build` first|Cannot find module|ERR_MODULE_NOT_FOUND|missing .*dist/i.test(
      message,
    )
  ) {
    return finding(
      'missing-dist',
      `built registry unavailable (build the registered-package dependency closure first): ${message}`,
    );
  }
  return finding('registry-load-failed', `built registry failed to load: ${message}`);
}

async function runRegistryMode(root) {
  const source = collectSourceRendererDefinitions(root);
  console.log('Renderer definition metadata gate (source discovery)');
  console.log(`  root: ${source.root}`);
  console.log(
    `  registered packages: ${source.packages.length} unique / ${source.registrationsCount} registrations`,
  );
  console.log(`  files scanned: ${source.filesScanned}`);
  printValidation('Source definitions', source.validation);
  for (const item of source.validation.findings) console.error(formatFinding(item));

  const sharedPath = path.join(root, sharedFileRel);
  let registryDefinitions;
  let registryLoadFinding = null;
  try {
    if (!existsSync(sharedPath)) {
      throw new Error(`missing ${sharedFileRel}`);
    }
    const sharedModule = await import(pathToFileURL(sharedPath).href);
    if (typeof sharedModule.loadRegisteredDefinitions !== 'function') {
      throw new Error(`${sharedFileRel} does not export loadRegisteredDefinitions()`);
    }
    registryDefinitions = await sharedModule.loadRegisteredDefinitions();
  } catch (error) {
    registryLoadFinding = classifyRegistryLoadError(error);
  }

  if (registryLoadFinding) {
    console.error('Renderer definition metadata gate (built registry) failed:');
    console.error(formatFinding(registryLoadFinding));
    return 1;
  }

  console.log('Renderer definition metadata gate (built registry)');
  const registryValidation = validateRendererDefinitions(registryDefinitions);
  printValidation('Registry definitions', registryValidation);
  for (const item of registryValidation.findings) console.error(formatFinding(item));

  const sourceTypes = source.definitions
    .map((definition) => definition.type)
    .filter((type) => typeof type === 'string' && type);
  const registryTypes = registryDefinitions.map((definition) => definition.type);
  // Source discovery order is file/line scan order; registry order is each
  // package's registration order. Compare the canonical sorted sequence so
  // the gate checks identical type sets (and deterministic canonical order)
  // without depending on either incidental traversal order.
  const comparison = compareSourceAndRegistryTypes(
    [...sourceTypes].sort(),
    [...registryTypes].sort(),
  );
  console.log('Source vs registry type sets:');
  console.log(
    `  source=${sourceTypes.length} registry=${registryTypes.length} match=${comparison.ok}`,
  );
  console.log('  comparison: canonical sorted type sequence (set + order)');
  console.log(
    `  missing from registry (${comparison.missingFromRegistry.length}): ${comparison.missingFromRegistry.join(', ') || '(none)'}`,
  );
  console.log(
    `  extra in registry (${comparison.extraInRegistry.length}): ${comparison.extraInRegistry.join(', ') || '(none)'}`,
  );
  console.log(`  order mismatch: ${comparison.orderMismatch ? 'yes' : 'no'}`);
  if (!comparison.ok) {
    console.error('Renderer definition metadata gate: source/registry type sets differ.');
  }
  return source.validation.ok && registryValidation.ok && comparison.ok ? 0 : 1;
}

function runSourceMode(root) {
  const source = collectSourceRendererDefinitions(root);
  console.log('Renderer definition metadata gate (source mode)');
  console.log(`  root: ${source.root}`);
  console.log(
    `  registered packages: ${source.packages.length} unique / ${source.registrationsCount} registrations`,
  );
  console.log(`  files scanned: ${source.filesScanned}`);
  printValidation('Source definitions', source.validation);
  if (source.validation.ok) {
    console.log('Renderer definition metadata gate passed.');
    return 0;
  }
  console.error('Renderer definition metadata gate failed:');
  for (const item of source.validation.findings) console.error(formatFinding(item));
  return 1;
}

async function main(argv) {
  let registry = false;
  let root = defaultRoot;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--registry') {
      registry = true;
    } else if (arg === '--root') {
      const value = argv[index + 1];
      if (!value) {
        printArgErrorsAndUsage('--root requires a directory');
        return 2;
      }
      root = path.resolve(value);
      index += 1;
    } else if (arg.startsWith('--root=')) {
      root = path.resolve(arg.slice('--root='.length));
    } else {
      printArgErrorsAndUsage(`unknown argument: ${arg}`);
      return 2;
    }
  }
  if (registry && root !== defaultRoot) {
    printArgErrorsAndUsage('--root is supported only in source mode (fixture tests)');
    return 2;
  }
  return registry ? runRegistryMode(root) : runSourceMode(root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
