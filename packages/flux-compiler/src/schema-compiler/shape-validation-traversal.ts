import type { BaseSchema, RendererDefinition } from '@nop-chaos/flux-core';
import { XUI_VERSION_KEY } from './xui-schema-keys.js';
import { schemaPathToJsonPointer, type SchemaCompilerDiagnosticsContext } from './diagnostics.js';
import {
  createHostActionValidationContext,
  type HostActionValidationContext,
} from './host-action-validation.js';

export interface ValidationTraversalState {
  hostContext?: HostActionValidationContext;
  symbolTable?: import('@nop-chaos/flux-core').CompileSymbolTable;
  visibleImports?: ReadonlyMap<string, import('@nop-chaos/flux-core').PreparedImportSpec | undefined>;
  componentTargets?: ReadonlyMap<string, ComponentTargetContractResolution>;
  startsHostBoundary: boolean;
}

export type ComponentTargetContractResolution =
  import('@nop-chaos/flux-core').ComponentTargetContract;

function collectComponentTargetsInto(
  inputValue: unknown,
  out: Map<string, ComponentTargetContractResolution | null>,
  registry: import('@nop-chaos/flux-core').RendererRegistry,
) {
  if (Array.isArray(inputValue)) {
    inputValue.forEach((entry) => collectComponentTargetsInto(entry, out, registry));
    return;
  }

  if (!inputValue || typeof inputValue !== 'object') {
    return;
  }

  const schema = inputValue as BaseSchema;
  if (typeof schema.type === 'string') {
    const renderer = registry.get(schema.type);
    if (renderer && typeof schema.id === 'string' && schema.id.length > 0) {
      const nextEntry: ComponentTargetContractResolution = {
        rendererType: renderer.type,
        componentCapabilityContracts: renderer.componentCapabilityContracts ?? [],
      };
      const previous = out.get(schema.id);
      if (!previous) {
        out.set(schema.id, nextEntry);
      } else {
        out.set(schema.id, null);
      }
    }
  }

  for (const value of Object.values(schema)) {
    collectComponentTargetsInto(value, out, registry);
  }
}

export function collectComponentTargets(
  inputValue: unknown,
  registry: import('@nop-chaos/flux-core').RendererRegistry,
): Map<string, ComponentTargetContractResolution> {
  const componentTargets = new Map<string, ComponentTargetContractResolution>();
  const rawTargets = new Map<string, ComponentTargetContractResolution | null>();
  collectComponentTargetsInto(inputValue, rawTargets, registry);
  for (const [id, resolution] of rawTargets) {
    if (resolution) {
      componentTargets.set(id, resolution);
    }
  }
  return componentTargets;
}

export function createDefaultValidationTraversalState(
  diagnostics: SchemaCompilerDiagnosticsContext,
  inputValue?: unknown,
  registry?: import('@nop-chaos/flux-core').RendererRegistry,
  prebuiltComponentTargets?: ReadonlyMap<string, ComponentTargetContractResolution>,
): ValidationTraversalState {
  const componentTargets = new Map<string, ComponentTargetContractResolution>(
    prebuiltComponentTargets ?? [],
  );
  if (inputValue !== undefined && registry) {
    const rawTargets = new Map<string, ComponentTargetContractResolution | null>();
    collectComponentTargetsInto(inputValue, rawTargets, registry);
    for (const [id, resolution] of rawTargets) {
      if (resolution) {
        componentTargets.set(id, resolution);
      }
    }
  }

  return {
    hostContext: diagnostics.validation.hostContractContext
      ? createHostActionValidationContext(diagnostics.validation.hostContractContext)
      : undefined,
    symbolTable: undefined,
    visibleImports: undefined,
    componentTargets,
    startsHostBoundary: false,
  };
}

export function resolveNodeHostContext(
  schema: BaseSchema,
  renderer: RendererDefinition,
  path: string,
  diagnostics: SchemaCompilerDiagnosticsContext,
  inheritedHostContext: HostActionValidationContext | undefined,
): {
  hostContext?: HostActionValidationContext;
  startsHostBoundary: boolean;
} {
  const hostContract = renderer.hostContract;

  if (!hostContract) {
    return {
      hostContext: inheritedHostContext,
      startsHostBoundary: false,
    };
  }

  const versionSelector =
    typeof schema[XUI_VERSION_KEY] === 'string' && schema[XUI_VERSION_KEY].length > 0
      ? schema[XUI_VERSION_KEY]
      : hostContract.defaultVersion;
  const manifest = hostContract.resolveManifest(versionSelector);

  if (!manifest) {
    diagnostics.emit({
      code: 'unsupported-host-contract-version',
      path: schemaPathToJsonPointer(path),
      message: `Renderer type "${renderer.type}" does not support host contract version selector "${versionSelector}" for family "${hostContract.family}".`,
      source: 'host-contract',
    });

    return {
      hostContext: undefined,
      startsHostBoundary: true,
    };
  }

  if (manifest.family !== hostContract.family) {
    diagnostics.emit({
      code: 'unknown-host-contract-family',
      path: schemaPathToJsonPointer(path),
      message: `Renderer type "${renderer.type}" resolved host contract family "${manifest.family}" but declared "${hostContract.family}".`,
      source: 'host-contract',
    });
  }

  if (
    inheritedHostContext &&
    inheritedHostContext.manifest.family === manifest.family &&
    inheritedHostContext.manifest.version !== manifest.version
  ) {
    diagnostics.emit({
      code: 'host-contract-version-mismatch',
      path: schemaPathToJsonPointer(path),
      message: `Renderer type "${renderer.type}" resolved host contract version "${manifest.version}" but the enclosing validation context uses version "${inheritedHostContext.manifest.version}" for family "${manifest.family}".`,
      severity: 'warning',
      source: 'host-contract',
    });
  }

  return {
    hostContext: createHostActionValidationContext({
      family: manifest.family,
      version: manifest.version,
      manifest,
      capabilityPublication: hostContract.capabilityPublication,
    }),
    startsHostBoundary: true,
  };
}

export function createChildTraversalState(
  state: ValidationTraversalState,
  regionKey: string,
  startsHostBoundary: boolean,
): ValidationTraversalState {
  if (!state.hostContext || !startsHostBoundary) {
    return state;
  }

  return {
    ...state,
    hostContext: {
      ...state.hostContext,
      currentRegion: regionKey,
    },
  };
}

export function createRegionTraversalState(
  state: ValidationTraversalState,
  regionKey: string,
  params: readonly string[] | undefined,
  startsHostBoundary: boolean,
): ValidationTraversalState {
  const nextState = createChildTraversalState(state, regionKey, startsHostBoundary);

  if (!params?.length) {
    return nextState;
  }

  return {
    ...nextState,
    hostContext: nextState.hostContext,
  };
}
