import { dirname, isAbsolute, resolve } from 'node:path';
import { equal, exactKeys, isSha, pinnedFile, readFile, requireThat, sha, stable } from './io.mjs';
import { kanbanPreview } from './kanban.mjs';

const ownKeys = (value) => Object.keys(value ?? {});
const byKey = (values, key) => new Map(values.map((value) => [value[key], value]));
const union = (a, b) => [...new Set([...a, ...b])].sort();
const removed = (left, right) => left.filter((name) => !right.includes(name));

export const rollback = {
  unit: [
    'application build',
    'schema and resolved imports',
    'registry/plugins',
    'effective host contract and publication',
  ],
  precondition:
    'The backend still accepts the old contract; otherwise do not rely on frontend rollback. Use a forward fix.',
  retest:
    'Repeat the same host behavior cases on baseline, candidate and restored full combination in fresh sessions.',
};

function emission(target, comparison, asset) {
  return (classification, code, pointer, baseline, candidate, reason, retest) => {
    const data = {
      comparison,
      asset,
      classification,
      code,
      pointer,
      baseline,
      candidate,
      reason,
      retest,
    };
    target.push({ id: sha(stable(data)), ...data });
  };
}

function diagnostics(before, after, emit) {
  const keyOf = (issue) =>
    stable([issue.code, issue.source, issue.authorPointer, issue.contractKey, issue.severity]);
  const beforeIssues = before?.issues ?? [];
  const afterIssues = after?.issues ?? [];
  const remaining = new Set(beforeIssues);
  for (const issue of afterIssues) {
    const matched =
      issue.authorPointer !== null && before && equal(before.schema, after.schema)
        ? beforeIssues.filter(
            (other) => other.authorPointer !== null && keyOf(other) === keyOf(issue),
          )
        : [];
    const prior =
      matched.length === 1 &&
      afterIssues.filter((other) => keyOf(other) === keyOf(issue)).length === 1
        ? matched[0]
        : null;
    if (prior) remaining.delete(prior);
    emit(
      prior ? 'existing' : issue.severity === 'error' ? 'blocker' : 'behavior',
      issue.code,
      issue.authorPointer,
      prior,
      issue,
      prior
        ? 'Same asset, authored bytes, pointer, contract key and rule.'
        : 'Candidate compiler diagnostic without a proven baseline match.',
      `Compile and exercise ${after.id} at ${issue.path || '(root)'}.`,
    );
  }
  for (const issue of remaining) {
    emit(
      'unknown',
      'baseline-diagnostic-unmatched',
      issue.authorPointer,
      issue,
      null,
      'A baseline diagnostic disappeared or moved without a proven source match.',
      `Recheck ${before.id} at ${issue.path || '(root)'} under the actual host.`,
    );
  }
}

function hostDelta(before, after, emit, pointer) {
  if (equal(before, after)) return;
  if (!before || !after || !before.version || !after.version) {
    emit(
      before?.version && !after?.version ? 'blocker' : 'unknown',
      'host-resolution-changed',
      pointer,
      before,
      after,
      'The effective host resolver changed at this owner.',
      'Confirm selector resolution and exercise the owner in both hosts.',
    );
    return;
  }
  const lostProjection = removed(ownKeys(before.projection), ownKeys(after.projection));
  const lostMethods = removed(
    ownKeys(before.capabilities?.methods),
    ownKeys(after.capabilities?.methods),
  );
  const lostEvents = removed(ownKeys(before.events), ownKeys(after.events));
  const narrowed =
    (before.publication.mode === 'whole-owner' && after.publication.mode !== 'whole-owner') ||
    removed(before.publication.regions, after.publication.regions).length > 0 ||
    (before.publication.transitive && !after.publication.transitive);
  const axes = [
    ['host-projection', before.projection, after.projection, lostProjection.length > 0],
    [
      'host-capabilities',
      before.capabilities,
      after.capabilities,
      lostMethods.length > 0 || before.capabilities?.namespace !== after.capabilities?.namespace,
    ],
    ['host-events', before.events, after.events, lostEvents.length > 0],
    ['host-publication', before.publication, after.publication, narrowed],
    [
      'host-version',
      [before.family, before.selector, before.version, before.defaultVersion],
      [after.family, after.selector, after.version, after.defaultVersion],
      before.family !== after.family,
    ],
  ];
  for (const [code, oldValue, newValue, breaking] of axes) {
    if (equal(oldValue, newValue)) continue;
    emit(
      breaking ? 'blocker' : 'behavior',
      code,
      pointer,
      oldValue,
      newValue,
      'The effective host contract changed independently of compiler diagnostics.',
      'Read the projection and run the real capability/event from both allowed and denied regions; verify payload, result and side effects.',
    );
  }
}

function compareAsset(before, after, emit) {
  diagnostics(before, after, emit);
  if (!before || !after) {
    emit(
      before ? 'blocker' : 'behavior',
      'asset-set-changed',
      null,
      before?.id ?? null,
      after?.id ?? null,
      'Asset coverage differs between the two combinations.',
      'Open the host route and check loaders/navigation.',
    );
    return;
  }
  const axes = [
    ['authored-schema', before.schema, after.schema],
    ['input-references', before.references, after.references],
    ['resolved-imports', before.imports, after.imports],
  ];
  for (const [code, oldValue, newValue] of axes) {
    if (equal(oldValue, newValue)) continue;
    emit(
      'behavior',
      code,
      null,
      oldValue,
      newValue,
      'The delivered page input or resolved dependency changed.',
      'Re-run the same page action sequence and verify the host result, including step ordering.',
    );
  }
  for (const { pointer, value } of after.dynamic) {
    emit(
      'unknown',
      'dynamic-selector',
      pointer,
      before.dynamic.find((item) => item.pointer === pointer)?.value ?? null,
      value,
      'The target or selector cannot be established statically.',
      'Exercise each runtime target with representative data and denied cases.',
    );
  }
  const oldNodes = byKey(before.nodes, 'position');
  const newNodes = byKey(after.nodes, 'position');
  for (const pointer of union(oldNodes.keys(), newNodes.keys())) {
    const oldNode = oldNodes.get(pointer);
    const newNode = newNodes.get(pointer);
    hostDelta(oldNode?.host ?? null, newNode?.host ?? null, emit, pointer);
    if (!equal(oldNode, newNode)) {
      const projection = (node) =>
        node
          ? [
              node.type,
              node.schema,
              node.defaults,
              node.staticProps,
              node.eventKeys,
              node.eventContracts,
              node.namedActionKeys,
            ]
          : null;
      const oldValue = projection(oldNode);
      const newValue = projection(newNode);
      if (!equal(oldValue, newValue))
        emit(
          'behavior',
          'compiled-page-surface',
          pointer,
          oldValue,
          newValue,
          'The canonical node, effective static defaults, or action surface changed.',
          'Exercise the renderer defaults and ordered page actions under each combination.',
        );
    }
  }
}

export function compareScenario(findings, comparison, baseline, candidate) {
  const before = byKey(baseline, 'id');
  const after = byKey(candidate, 'id');
  for (const id of union(before.keys(), after.keys()))
    compareAsset(before.get(id), after.get(id), emission(findings, comparison, id));
}

export function compareIntegration(findings, before, after) {
  if (!before || !after) return;
  const emit = emission(findings, 'facade', '@nop-chaos/flux');
  for (const key of [
    'exports',
    'entrypoints',
    'declarations',
    'peers',
    'peerRequirements',
    'uiVersion',
    'defaultRenderers',
  ]) {
    if (equal(before[key], after[key])) continue;
    const lostExports =
      ['exports', 'defaultRenderers'].includes(key) && removed(before[key], after[key]).length > 0;
    const lostEntrypoint =
      key === 'entrypoints' && removed(ownKeys(before[key]), ownKeys(after[key])).length > 0;
    emit(
      lostExports || lostEntrypoint ? 'blocker' : 'behavior',
      `facade-${key}`,
      null,
      before[key],
      after[key],
      'Installed facade integration surface changed.',
      'Install each exact artifact and repeat the consuming host typecheck, imports and default registration assertions.',
    );
  }
}

export function migrationPreviews(findings, assets) {
  return assets
    .map((asset) => {
      const preview = kanbanPreview(asset);
      for (const refusal of preview.refused) {
        const emit = emission(findings, 'migration', asset.id);
        emit(
          'blocker',
          'kanban-migration-refused',
          refusal.source,
          refusal,
          null,
          refusal.reason,
          'Resolve the ambiguity in the source, preview again, and test the Kanban board ownership behavior.',
        );
      }
      return preview;
    })
    .filter((preview) => preview.refused.length || preview.operations.length);
}

export function addApprovals(findings, path, lockDigests) {
  if (!path) return [];
  const pin = process.env.FLUX_DELIVERY_APPROVAL_SHA256;
  const bytes = readFile(path);
  requireThat(
    isSha(pin) && sha(bytes) === pin,
    'Missing or mismatched independent approval trust digest',
  );
  const approvals = JSON.parse(bytes.toString('utf8'));
  exactKeys(approvals, ['version', 'locks', 'findings'], 'approvals');
  requireThat(
    approvals.version === 1 &&
      equal(approvals.locks, lockDigests) &&
      Array.isArray(approvals.findings),
    'Approval lock digest mismatch or missing approval list',
  );
  const seen = new Set();
  const now = new Date().toISOString().slice(0, 10);
  return approvals.findings.map((approval) => {
    exactKeys(approval, ['finding', 'owner', 'reason', 'evidence', 'expires'], 'approval');
    exactKeys(approval.evidence, ['path', 'sha256'], 'approval evidence');
    const finding = findings.find((item) => item.id === approval.finding);
    requireThat(
      finding && ['behavior', 'unknown'].includes(finding.classification) && !seen.has(finding.id),
      'Approval missing a unique, eligible finding',
    );
    seen.add(finding.id);
    requireThat(
      typeof approval.owner === 'string' &&
        approval.owner.trim() &&
        typeof approval.reason === 'string' &&
        approval.reason.trim() &&
        typeof approval.expires === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(approval.expires) &&
        Number.isFinite(Date.parse(approval.expires)) &&
        new Date(approval.expires).toISOString().slice(0, 10) === approval.expires &&
        now < approval.expires,
      'Missing or expired release approval evidence',
    );
    const pointer = approval.evidence.path;
    requireThat(
      typeof pointer === 'string' &&
        pointer &&
        !isAbsolute(pointer) &&
        !pointer.split(/[/\\]/).includes('..') &&
        resolve(dirname(path), pointer) !== path,
      'Approval evidence needs a local relative path',
    );
    const proof = pinnedFile(dirname(path), pointer, approval.evidence.sha256, 'approval evidence');
    requireThat(proof.toString('utf8').trim(), 'Empty release approval evidence');
    return {
      finding: finding.id,
      owner: approval.owner,
      reason: approval.reason,
      evidence: approval.evidence,
      expires: approval.expires,
    };
  });
}
