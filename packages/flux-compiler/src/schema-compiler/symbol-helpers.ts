import type {
  CompileSymbolTable,
  PreparedImportSpec,
  SchemaInput,
  XuiImportSpec,
} from '@nop-chaos/flux-core';
import { SLOT_LOCALS_KEY, SLOT_PARENT_KEY } from '@nop-chaos/flux-core';

import { XUI_IMPORTS_KEY } from './xui-schema-keys.js';

function isImportSpecCandidate(value: unknown): value is XuiImportSpec {
  return value !== null && typeof value === 'object';
}

export function pushImportSymbols(
  symbolTable: CompileSymbolTable,
  imports: unknown,
  id: string,
): CompileSymbolTable {
  if (!Array.isArray(imports) || imports.length === 0) {
    return symbolTable;
  }

  const symbols: Record<string, import('@nop-chaos/flux-core').SymbolInfo> = {};

  for (const entry of imports) {
    if (!isImportSpecCandidate(entry)) {
      continue;
    }

    const spec = entry;
    if (spec.as) {
      symbols[`$${spec.as}`] = {
        name: `$${spec.as}`,
        kind: 'import-alias',
      };
    }
  }

  return Object.keys(symbols).length === 0
    ? symbolTable
    : symbolTable.push({
        id,
        kind: 'imports',
        symbols,
      });
}

export function normalizeImportSpecKey(schemaUrl: string, spec: XuiImportSpec): string {
  return JSON.stringify({
    schemaUrl,
    from: spec.from,
    as: spec.as,
    options: spec.options ?? null,
  });
}

export function collectSchemaImportSpecs(input: SchemaInput, schemaUrl: string): XuiImportSpec[] {
  const collected = new Map<string, XuiImportSpec>();

  function visit(value: unknown): void {
    if (!value || typeof value !== 'object') {
      return;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        visit(item);
      }
      return;
    }

    const record = value as Record<string, unknown>;
    const imports = record[XUI_IMPORTS_KEY];
    if (Array.isArray(imports)) {
      for (const entry of imports) {
        if (!entry || typeof entry !== 'object') {
          continue;
        }
        const spec = entry as XuiImportSpec;
        if (!spec.from || !spec.as) {
          continue;
        }
        collected.set(normalizeImportSpecKey(schemaUrl, spec), spec);
      }
    }

    for (const child of Object.values(record)) {
      visit(child);
    }
  }

  visit(input);
  return Array.from(collected.values());
}

function buildImportMetaMembers(
  meta: PreparedImportSpec | undefined,
): readonly string[] | undefined {
  return meta?.staticMeta?.helpers ? Object.keys(meta.staticMeta.helpers) : undefined;
}

export function pushPreparedImportSymbols(
  symbolTable: CompileSymbolTable,
  imports: readonly XuiImportSpec[] | undefined,
  preparedImports: ReadonlyMap<string, PreparedImportSpec> | undefined,
  schemaUrl: string | undefined,
  id: string,
): CompileSymbolTable {
  if (!imports?.length || !schemaUrl) {
    return symbolTable;
  }

  const symbols: Record<string, import('@nop-chaos/flux-core').SymbolInfo> = {};

  for (const spec of imports) {
    if (!isImportSpecCandidate(spec)) {
      continue;
    }

    if (!spec.as) {
      continue;
    }

    const prepared = preparedImports?.get(normalizeImportSpecKey(schemaUrl, spec));
    symbols[`$${spec.as}`] = {
      name: `$${spec.as}`,
      kind: 'import-alias',
      members: buildImportMetaMembers(prepared),
      memberDefinitions: prepared?.staticMeta?.helpers,
    };
  }

  return Object.keys(symbols).length === 0
    ? symbolTable
    : symbolTable.push({
        id,
        kind: 'imports',
        symbols,
      });
}

export function pushInjectedLocalSymbols(
  symbolTable: CompileSymbolTable,
  renderer: import('@nop-chaos/flux-core').RendererDefinition,
  id: string,
): CompileSymbolTable {
  const symbols = Object.fromEntries(
    Object.entries(renderer.injectedLocals ?? {}).map(([name, info]) => [
      name,
      {
        name,
        ...info,
      },
    ]),
  ) as Record<string, import('@nop-chaos/flux-core').SymbolInfo>;

  return Object.keys(symbols).length === 0
    ? symbolTable
    : symbolTable.push({
        id,
        kind: 'owner',
        symbols,
      });
}

export function pushRegionParamSymbols(
  symbolTable: CompileSymbolTable,
  params: readonly string[] | undefined,
  id: string,
  ambient = false,
): CompileSymbolTable {
  if (!params?.length) {
    return symbolTable;
  }

  const members = [...params, SLOT_PARENT_KEY];
  const symbols: Record<string, import('@nop-chaos/flux-core').SymbolInfo> = {
    [SLOT_LOCALS_KEY]: {
      name: SLOT_LOCALS_KEY,
      kind: 'slot-root',
      members,
    },
  };
  if (ambient) {
    // `paramsAmbient` regions also flatten each param into top-level scope
    // names at runtime, so bare-name access resolves and the bare-access
    // `unknown-slot-param` warning must not fire.
    for (const name of params) {
      symbols[name] = { name, kind: 'ambient' };
    }
  }
  return symbolTable.push({
    id,
    kind: 'region',
    symbols,
  });
}

export function pushNamedActionSymbols(
  symbolTable: CompileSymbolTable,
  names: readonly string[],
  id: string,
): CompileSymbolTable {
  if (names.length === 0) {
    return symbolTable;
  }

  return symbolTable.push({
    id,
    kind: 'xui-actions',
    symbols: Object.fromEntries(
      names.map((name) => [name, { name, kind: 'xui-action-definition' as const }]),
    ),
  });
}
