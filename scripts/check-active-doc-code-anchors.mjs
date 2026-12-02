import { access, readdir, readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = process.env.NOP_ACTIVE_DOC_ROOT
  ? path.resolve(process.env.NOP_ACTIVE_DOC_ROOT)
  : path.join(__dirname, '..');

const activeDocRoots = ['docs/architecture', 'docs/components', 'docs/references'];
const explicitActiveDocs = [
  'docs/index.md',
  'docs/testing/wcag-2.1-aa-baseline.md',
  'docs/testing/coverage-thresholds.md',
  'docs/testing/e2e-baseline-ledger.md',
];
const ignoredDirectoryNames = new Set(['node_modules']);
const ignoredPathPrefixes = [
  'docs/analysis/',
  'docs/archive/',
  'docs/amis-types/',
  'docs/logs/',
  'docs/plans/',
  'docs/ppts/assets/',
];

const repoPathPattern = /`((?:apps|packages|docs|scripts|tests)\/[^`\r\n]+)`/g;
const defaultDriftConfigPath = path.join(
  rootDir,
  'scripts',
  'baselines',
  'active-doc-drift-config.json',
);

function getLineNumber(content, matchIndex) {
  return content.slice(0, matchIndex).split(/\r?\n/).length;
}

function looksLikeFilePath(candidate) {
  if (!/\.[a-z0-9]+$/i.test(candidate)) {
    return false;
  }

  if (candidate.includes('{') || candidate.includes('}') || candidate.includes('*')) {
    return false;
  }

  if (candidate.includes('<') || candidate.includes('>')) {
    return false;
  }

  return true;
}

async function pathExists(relativePath) {
  try {
    await access(path.join(rootDir, relativePath));
    return true;
  } catch {
    return false;
  }
}

function toPosixPath(filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join('/');
}

function shouldIgnoreDoc(relativePath) {
  return ignoredPathPrefixes.some((prefix) => relativePath.startsWith(prefix));
}

async function collectMarkdownFiles(dir) {
  const files = [];
  let entries;

  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return files;
    }
    throw error;
  }

  for (const entry of entries) {
    if (ignoredDirectoryNames.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMarkdownFiles(fullPath)));
      continue;
    }

    if (!entry.isFile() || path.extname(entry.name) !== '.md') {
      continue;
    }

    const relativePath = toPosixPath(fullPath);
    if (!shouldIgnoreDoc(relativePath)) {
      files.push(relativePath);
    }
  }

  return files;
}

async function getActiveDocPaths() {
  const discovered = new Set();
  for (const explicit of explicitActiveDocs) {
    if (await pathExists(explicit)) {
      discovered.add(explicit);
    }
  }

  for (const root of activeDocRoots) {
    for (const file of await collectMarkdownFiles(path.join(rootDir, root))) {
      discovered.add(file);
    }
  }

  return [...discovered].sort((a, b) => a.localeCompare(b));
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toMatcher(entry) {
  return entry.regex
    ? new RegExp(entry.pattern, 'g')
    : new RegExp(escapeRegExp(entry.pattern), 'g');
}

async function loadDriftConfig() {
  const configPath = process.env.NOP_DRIFT_CONFIG
    ? path.resolve(process.env.NOP_DRIFT_CONFIG)
    : defaultDriftConfigPath;
  try {
    return JSON.parse(await readFile(configPath, 'utf8'));
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

async function collectSourceRoots() {
  const override = process.env.NOP_DRIFT_SRC_ROOTS;
  if (override) {
    return override
      .split(',')
      .map((dir) => path.resolve(rootDir, dir.trim()))
      .filter(Boolean);
  }
  const roots = [];
  for (const base of ['packages', 'apps']) {
    let entries;
    try {
      entries = await readdir(path.join(rootDir, base), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        roots.push(path.join(rootDir, base, entry.name, 'src'));
      }
    }
  }
  return roots;
}

async function collectSourceFiles(roots) {
  const files = [];
  async function walk(dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (ignoredDirectoryNames.has(entry.name)) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (/\.(ts|tsx|js|jsx|mjs|cts|mts|json|css)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
  }
  for (const root of roots) {
    await walk(root);
  }
  return files;
}

async function findSourceHits(sourceFiles, matcher, tombstones = []) {
  const tombstoneSet = new Set(tombstones.map((file) => path.resolve(rootDir, file)));
  const hits = [];
  for (const file of sourceFiles) {
    if (tombstoneSet.has(file)) {
      continue;
    }
    let content;
    try {
      content = await readFile(file, 'utf8');
    } catch {
      continue;
    }
    matcher.lastIndex = 0;
    if (matcher.test(content)) {
      hits.push(toPosixPath(file));
    }
  }
  return hits;
}

function findDocHits(docs, matcher) {
  const hits = [];
  for (const doc of docs) {
    const content = doc.content;
    matcher.lastIndex = 0;
    for (const match of content.matchAll(matcher)) {
      hits.push({ docPath: doc.relativePath, line: getLineNumber(content, match.index ?? 0) });
    }
  }
  return hits;
}

function extractQuotedLiterals(text) {
  return [...text.matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
}

async function extractLiveConstantSet(liveSource) {
  const content = await readFile(path.join(rootDir, liveSource.file), 'utf8');
  const declaration = new RegExp(
    `${escapeRegExp(liveSource.declaration)}[^=]*=\\s*\\[([\\s\\S]*?)\\]`,
  );
  const match = content.match(declaration);
  if (!match) {
    throw new Error(
      `constantSet live source unreadable: ${liveSource.file} has no ${liveSource.declaration} array literal`,
    );
  }
  return extractQuotedLiterals(match[1]);
}

function extractDocConstantSet(docs, docFace) {
  const doc = docs.find((candidate) => candidate.relativePath === docFace.file);
  if (!doc) {
    return { error: `docFace ${docFace.file} is not among the scanned active docs` };
  }
  const fence = /```[a-z]*\r?\n([\s\S]*?)```/g;
  for (const block of doc.content.matchAll(fence)) {
    if (block[1].includes(docFace.blockMarker)) {
      return {
        members: extractQuotedLiterals(block[1]),
        line: getLineNumber(doc.content, block.index ?? 0),
      };
    }
  }
  return { error: `docFace ${docFace.file} has no fenced block containing ${docFace.blockMarker}` };
}

async function runDriftDetections(config, docs) {
  const failures = [];
  const absorbed = [];
  const sourceRoots = await collectSourceRoots();
  const sourceFiles = await collectSourceFiles(sourceRoots);
  const whitelist = Array.isArray(config.whitelist) ? config.whitelist : [];
  const matchWhitelist = (entry) =>
    whitelist.find(
      (candidate) =>
        candidate.file === entry.docPath &&
        candidate.kind === entry.kind &&
        candidate.key === entry.key,
    );

  for (const entry of config.symbolAnchors ?? []) {
    const matcher = toMatcher(entry);
    const alive = await findSourceHits(sourceFiles, matcher);
    if (alive.length > 0) {
      continue;
    }
    for (const hit of findDocHits(docs, toMatcher(entry))) {
      const failure = {
        kind: 'symbol',
        key: entry.pattern,
        detail: `symbol '${entry.name}' is cited but has zero hits under packages/*/src + apps/*/src`,
        ...hit,
      };
      const allow = matchWhitelist(failure);
      if (allow) {
        absorbed.push({ ...failure, state: allow.state });
      } else {
        failures.push(failure);
      }
    }
  }

  for (const entry of config.constantSets ?? []) {
    const docSet = extractDocConstantSet(docs, entry.docFace);
    if (docSet.error) {
      failures.push({
        kind: 'constant',
        key: entry.name,
        docPath: entry.docFace.file,
        line: 0,
        detail: docSet.error,
      });
      continue;
    }
    const liveSet = await extractLiveConstantSet(entry.liveSource);
    const missingInDoc = liveSet.filter((member) => !docSet.members.includes(member));
    const extraInDoc = docSet.members.filter((member) => !liveSet.includes(member));
    if (missingInDoc.length > 0 || extraInDoc.length > 0) {
      const detail = `frozen set mismatch — missingInDoc=[${missingInDoc.join(', ')}] extraInDoc=[${extraInDoc.join(', ')}]`;
      const failure = {
        kind: 'constant',
        key: entry.name,
        docPath: entry.docFace.file,
        line: docSet.line,
        detail,
      };
      const allow = matchWhitelist(failure);
      if (allow) {
        absorbed.push({ ...failure, state: allow.state });
      } else {
        failures.push(failure);
      }
    }
  }

  for (const entry of config.retiredMechanisms ?? []) {
    const alive = await findSourceHits(
      sourceFiles,
      toMatcher({ pattern: entry.deletedSymbol }),
      entry.tombstoneFiles,
    );
    if (alive.length > 0) {
      continue;
    }
    for (const hit of findDocHits(docs, toMatcher({ pattern: entry.keyword }))) {
      const failure = {
        kind: 'retired',
        key: entry.keyword,
        detail: `retired mechanism '${entry.keyword}' (implementation deleted, tombstones outside src hits) is cited`,
        ...hit,
      };
      const allow = matchWhitelist(failure);
      if (allow) {
        absorbed.push({ ...failure, state: allow.state });
      } else {
        failures.push(failure);
      }
    }
  }

  const whitelistErrors = [];
  const knownStates = new Set(['fix-in-this-plan', 'adjudicated-residual']);
  for (const entry of whitelist) {
    if (!knownStates.has(entry.state)) {
      whitelistErrors.push(
        `whitelist entry ${entry.file} [${entry.kind}] ${entry.key} has unknown state '${entry.state}'`,
      );
    }
  }
  const matchedKeys = new Set(absorbed.map((hit) => `${hit.docPath}|${hit.kind}|${hit.key}`));
  for (const entry of whitelist) {
    if (!matchedKeys.has(`${entry.file}|${entry.kind}|${entry.key}`)) {
      whitelistErrors.push(
        `stale whitelist entry (no current hit): ${entry.file} [${entry.kind}] ${entry.key} — remove it (whitelist only shrinks)`,
      );
    }
  }
  const baselineCount = config.whitelistBaseline?.count;
  if (typeof baselineCount !== 'number' || baselineCount !== whitelist.length) {
    whitelistErrors.push(
      `whitelistBaseline.count (${baselineCount}) must equal whitelist length (${whitelist.length}) — update it only in the same change that removes resolved entries (只减不增)`,
    );
  }

  return { failures, absorbed, whitelistErrors };
}

async function main() {
  const failures = [];
  const activeDocPaths = await getActiveDocPaths();
  const docs = [];
  for (const docPath of activeDocPaths) {
    const content = await readFile(path.join(rootDir, docPath), 'utf8');
    docs.push({ relativePath: docPath, content });
    const seenPaths = new Set();

    for (const match of content.matchAll(repoPathPattern)) {
      const candidate = match[1];
      if (!looksLikeFilePath(candidate) || seenPaths.has(candidate)) {
        continue;
      }

      seenPaths.add(candidate);
      if (!(await pathExists(candidate))) {
        failures.push({
          docPath,
          line: getLineNumber(content, match.index ?? 0),
          missingPath: candidate,
        });
      }
    }
  }

  const config = await loadDriftConfig();
  let absorbed = [];
  let whitelistErrors = [];
  let driftFailures = [];
  if (config) {
    ({
      failures: driftFailures,
      absorbed,
      whitelistErrors,
    } = await runDriftDetections(config, docs));
  }

  if (failures.length > 0 || driftFailures.length > 0 || whitelistErrors.length > 0) {
    console.error('[check-active-doc-code-anchors] ERROR: unresolved code/doc anchors found:');
    for (const failure of failures) {
      console.error(`  - ${failure.docPath}:${failure.line} -> ${failure.missingPath}`);
    }
    for (const failure of driftFailures) {
      console.error(
        `  - [${failure.kind}] ${failure.docPath}:${failure.line} (${failure.key}) ${failure.detail}`,
      );
    }
    for (const error of whitelistErrors) {
      console.error(`  - [whitelist] ${error}`);
    }
    process.exit(1);
  }

  for (const hit of absorbed) {
    console.log(
      `[check-active-doc-code-anchors] absorbed drift hit (${hit.state}): [${hit.kind}] ${hit.docPath}:${hit.line} (${hit.key})`,
    );
  }
  console.log(
    `[check-active-doc-code-anchors] Verified code/doc anchors in ${activeDocPaths.length} active docs` +
      (config
        ? `; drift detections: ${absorbed.length} whitelisted hit(s), 0 unregistered`
        : '; drift config absent (detections skipped)'),
  );
}

main().catch((error) => {
  console.error('[check-active-doc-code-anchors] Error:', error);
  process.exit(1);
});
