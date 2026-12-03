import { escapePointer, MAX_DIAGNOSTICS, walk } from './compiler-inputs.mjs';
import { isObject, requireThat, sha, stable } from './io.mjs';

export function collectAuthored(schema) {
  const references = [];
  const dynamic = [];
  const authored = new Map();
  walk(schema, (value, pointer) => {
    authored.set(pointer, value);
    if (typeof value !== 'string') return;
    const key = pointer.slice(pointer.lastIndexOf('/') + 1);
    if (['type', 'action', 'from', 'xui:version'].includes(key) || value.includes('${'))
      references.push({ pointer, value });
    if (
      (['action', 'selector', 'target', 'xui:version'].includes(key) && /\$\{|^=/.test(value)) ||
      (value.includes('${') && /\[[^'"\d\]]/.test(value))
    )
      dynamic.push({ pointer, value });
  });
  return { authored, references, dynamic };
}

export function diagnosticsFor(issues, authored, asset) {
  requireThat(
    Array.isArray(issues) && issues.length < MAX_DIAGNOSTICS,
    `Diagnostic limit reached or invalid diagnostics for ${asset}`,
  );
  return issues.map((issue) => {
    const { code, path, severity, source, message } = issue;
    requireThat(
      typeof code === 'string' &&
        typeof path === 'string' &&
        ['error', 'warning', 'info'].includes(severity),
      `Invalid diagnostic for ${asset}`,
    );
    requireThat(
      !/^(?:unhandled-compilation-error|.*(?:limit-reached|truncat).*)$/.test(code),
      `Incomplete diagnostics for ${asset}: ${code}: ${message ?? ''}`,
    );
    const hasPointer = authored.has(path);
    return {
      code,
      path,
      severity,
      source: source ?? null,
      message: message ?? null,
      authorPointer: hasPointer ? path : null,
      contractKey: hasPointer ? sha(stable(authored.get(path))) : null,
    };
  });
}

function hostAt(registry, node) {
  const definition = registry.get(node.type);
  const contract = definition?.hostContract;
  if (!contract) return null;
  const selector = node.schema['xui:version'] || contract.defaultVersion;
  const manifest = contract.resolveManifest(selector);
  const declaration = contract.capabilityPublication;
  return {
    family: contract.family,
    selector,
    defaultVersion: contract.defaultVersion,
    projection: manifest?.projection.fields ?? null,
    capabilities: manifest?.capabilities ?? null,
    version: manifest?.version ?? null,
    events: manifest?.events ?? rendererEvents(definition),
    publication: {
      mode: declaration?.mode ?? 'whole-owner',
      regions:
        declaration?.mode === 'region-scoped'
          ? [...new Set(declaration.capableRegions ?? [])].sort()
          : Object.keys(node.regions).sort(),
      transitive: declaration?.transitiveInheritance !== false,
    },
  };
}

function rendererEvents(definition) {
  return Object.fromEntries(
    Object.entries({ ...definition?.genericSlots, ...definition?.slots })
      .filter(([, slot]) => slot.kind === 'event')
      .map(([key, slot]) => [key, slot.payload ?? null]),
  );
}

export function compiledSurface(node, registry, issues) {
  const nodes = [];
  function visit(current, position) {
    if (current === null) return;
    if (Array.isArray(current)) {
      current.forEach((child, index) => visit(child, `${position}/${index}`));
      return;
    }
    switch (current?.kind) {
      case 'nodes':
        visit(current.children, position);
        return;
      case 'empty':
        return;
      case 'error':
        requireThat(
          issues.some((issue) => issue.severity === 'error'),
          `Unexplained compile failure at ${position}`,
        );
        return;
      case 'render':
        break;
      default:
        throw new Error(`Unknown compiler output at ${position}`);
    }
    requireThat(
      isObject(current.schema) && isObject(current.regions),
      `Unrecognized compiled renderer at ${position}`,
    );
    const definition = registry.get(current.type);
    nodes.push({
      position,
      path: current.templatePath,
      type: current.type,
      schema: current.schema,
      defaults: definition?.defaultProps ?? definition?.defaultSchema ?? null,
      staticProps: current.propsProgram?.isStatic ? current.propsProgram.value : null,
      eventKeys: Object.keys(current.eventPlans ?? {}).sort(),
      eventContracts: rendererEvents(definition),
      namedActionKeys: Object.keys(current.namedActionPlans ?? {}).sort(),
      slots: Object.keys(definition?.slots ?? {}).sort(),
      host: hostAt(registry, current),
    });
    for (const [region, child] of Object.entries(current.regions).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      visit(child.node, `${position}/${escapePointer(region)}`);
    }
  }
  visit(node, '');
  return nodes;
}
