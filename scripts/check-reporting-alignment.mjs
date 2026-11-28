#!/usr/bin/env node
// Reporting alignment matrix audit (TR7, plan docs/plans/2026-11-29-tr7-alignment-matrix-audit-plan.md).
// Mechanical checks ONLY — no semantic re-enumeration of the reference clones:
//   1. tuple completeness (flux rows carry implFiles + testEvidence)
//   2. dual-side symmetry (refSide evidence structure identical across sides)
//   3. reference-has-flux-missing rows must carry a tradeoffRef (enforced at freeze; draft warns)
//   4. tradeoff anchor exact match (sectionHeader + quotedAnchorText substrings of the plan原文)
//   5. header fields present + schemaVersion parseable
//   6. when clones present: pinned commit == clone HEAD (drift forces re-enumeration);
//      clones absent → `source-clones-absent` degradation, checks 1–5 only.
// Zero-install: node stdlib only (same house style as check-scanner-baselines.mjs).

import { execFile } from 'child_process';
import { promisify } from 'util';
import { access, readFile } from 'fs/promises';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.join(__dirname, '..');
const matrixFile = path.join(rootDir, 'docs', 'testing', 'reporting-alignment-matrix.json');
const DOC_ROOTS = [rootDir, path.join(rootDir, 'packages'), path.join(rootDir, 'apps')];

const CLONES = {
  playwright: {
    env: 'FLUX_PW_SOURCE',
    defaultPath: path.join(os.homedir(), 'sources', 'playwright'),
    headerKey: 'playwrightRef',
  },
  cypress: {
    env: 'FLUX_CY_SOURCE',
    defaultPath: path.join(os.homedir(), 'sources', 'cypress'),
    headerKey: 'cypressRef',
  },
};

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function resolveClone(side) {
  const cfg = CLONES[side];
  const fromEnv = process.env[cfg.env];
  if (fromEnv !== undefined) return (await exists(fromEnv)) ? fromEnv : null;
  if (await exists(cfg.defaultPath)) return cfg.defaultPath;
  return null;
}

async function cloneHead(clonePath) {
  const { stdout } = await execFileAsync('git', ['-C', clonePath, 'rev-parse', 'HEAD']);
  return stdout.trim();
}

function fail(messages, message) {
  messages.push(message);
}

async function resolveWorkspacePath(relPath, messages, rowId, kind) {
  if (path.isAbsolute(relPath)) {
    if (await exists(relPath)) return true;
  } else {
    for (const root of DOC_ROOTS) {
      if (await exists(path.join(root, relPath))) return true;
    }
  }
  fail(messages, `[${rowId}] ${kind} path does not exist: ${relPath}`);
  return false;
}

function evidenceStructure(sideRef) {
  if (!sideRef || typeof sideRef !== 'object') return 'absent';
  const ev = sideRef.evidence;
  return ev ? 'evidence' : 'malformed';
}

// Slice of the document from the sectionHeader line up to (excluding) the next
// header line of the same or higher level. Returns null when the header is absent.
function extractSection(docText, sectionHeader) {
  const level = (sectionHeader.match(/^#+/) ?? [''])[0].length;
  if (level === 0) return docText.includes(sectionHeader) ? docText : null;
  const headerRegex = new RegExp(`^${'#'.repeat(level)} ${escapeRegExp(sectionHeader.slice(level + 1)).replace(/^ /, '')}\\s*$`, 'm');
  const match = headerRegex.exec(docText);
  if (!match) {
    // Fall back to a plain-text find at line start semantics: locate the line
    // whose trimmed content equals the header, regardless of exact '# ' spacing.
    const lines = docText.split('\n');
    const startIdx = lines.findIndex((line) => line.trim() === sectionHeader.trim());
    if (startIdx < 0) return null;
    return sliceSectionFromLines(lines, startIdx, level);
  }
  const startIdx = docText.slice(0, match.index).split('\n').length - 1;
  const lines = docText.split('\n');
  return sliceSectionFromLines(lines, startIdx, level);
}

function sliceSectionFromLines(lines, startIdx, level) {
  const headerPattern = new RegExp(`^#{1,${level}} `);
  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (headerPattern.test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  return lines.slice(startIdx, endIdx).join('\n');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function main() {
  const messages = [];
  const warnings = [];

  let matrix;
  try {
    matrix = JSON.parse(await readFile(matrixFile, 'utf8'));
  } catch (error) {
    console.error(`[check:reporting-alignment] cannot parse matrix file ${matrixFile}: ${error.message}`);
    process.exit(1);
  }

  const rows = Array.isArray(matrix.rows) ? matrix.rows : null;

  // Check 5: header fields + schemaVersion parseable.
  const header = matrix ?? {};
  if (header.schemaVersion !== 1) {
    fail(messages, `header.schemaVersion must be the literal 1 (got: ${JSON.stringify(header.schemaVersion)})`);
  }
  for (const side of Object.keys(CLONES)) {
    const ref = header[CLONES[side].headerKey];
    if (!ref || typeof ref !== 'object') {
      fail(messages, `header.${CLONES[side].headerKey} missing`);
    } else {
      if (typeof ref.commit !== 'string' || !/^[0-9a-f]{7,40}$/.test(ref.commit)) {
        fail(messages, `header.${CLONES[side].headerKey}.commit not a git commit prefix: ${JSON.stringify(ref.commit)}`);
      }
      if (typeof ref.version !== 'string' || ref.version.length === 0) {
        fail(messages, `header.${CLONES[side].headerKey}.version missing`);
      }
    }
  }
  if (!('frozenAt' in header)) {
    fail(messages, 'header.frozenAt missing (use null while the matrix is an unfrozen draft)');
  }
  if (!rows) {
    fail(messages, 'matrix.rows must be an array');
  }

  if (rows) {
    const seenIds = new Set();
    const planCache = new Map();
    const frozen = typeof header.frozenAt === 'string' && header.frozenAt.length > 0;

    for (const row of rows) {
      const id = row?.id;
      if (typeof id !== 'string' || id.length === 0) {
        fail(messages, `row without an id: ${JSON.stringify(row).slice(0, 120)}`);
        continue;
      }
      if (seenIds.has(id)) fail(messages, `[${id}] duplicate row id`);
      seenIds.add(id);
      if (typeof row.domain !== 'string' || row.domain.length === 0) {
        fail(messages, `[${id}] domain missing`);
      }

      // Check 2: dual-side symmetry — both sides use the same evidence structure.
      const pwShape = evidenceStructure(row.refSide?.playwright);
      const cyShape = evidenceStructure(row.refSide?.cypress);
      const shapes = [pwShape, cyShape].filter((s) => s !== 'absent');
      if (shapes.length > 0 && new Set(shapes).size > 1) {
        fail(messages, `[${id}] dual-side asymmetry: playwright=${pwShape} cypress=${cyShape}`);
      }
      for (const side of ['playwright', 'cypress']) {
        const ev = row.refSide?.[side]?.evidence;
        if (ev !== undefined && (typeof ev !== 'string' || !/:\d+$/.test(ev))) {
          fail(messages, `[${id}] refSide.${side}.evidence must be "file:line" (got: ${JSON.stringify(ev)})`);
        }
      }

      const flux = row.flux;
      if (!flux || typeof flux !== 'object') {
        fail(messages, `[${id}] flux section missing`);
        continue;
      }

      if (flux.missing === true) {
        // Check 3: reference-has-flux-missing rows need a declared tradeoff.
        if (row.tradeoff === undefined) {
          const message = `[${id}] flux lacks the capability and no declared tradeoff is attached`;
          if (frozen) fail(messages, message);
          else warnings.push(`${message} (draft state — must resolve before freeze)`);
        }
      } else {
        // Check 1: three-part tuple completeness.
        if (!Array.isArray(flux.implFiles) || flux.implFiles.length < 1) {
          fail(messages, `[${id}] flux.implFiles must list at least one file`);
        } else {
          for (const file of flux.implFiles) {
            await resolveWorkspacePath(file, messages, id, 'implFiles');
          }
        }
        if (!Array.isArray(flux.testEvidence) || flux.testEvidence.length < 1) {
          fail(messages, `[${id}] flux.testEvidence must list at least one test file`);
        } else {
          for (const file of flux.testEvidence) {
            if (!/\.(test|spec)\.(ts|tsx|mjs)$|__tests__\//.test(file)) {
              fail(messages, `[${id}] testEvidence entry does not look like a test file: ${file}`);
            }
            await resolveWorkspacePath(file, messages, id, 'testEvidence');
          }
        }
      }

      // Check 4: tradeoff anchor exact match in the plan原文 — the quote must
      // co-occur with the sectionHeader, i.e. appear inside the section
      // (between the sectionHeader line and the next header line of the same
      // or higher level), not anywhere else in the file.
      if (row.tradeoff !== undefined) {
        const t = row.tradeoff;
        if (typeof t.planFile !== 'string' || typeof t.sectionHeader !== 'string' || typeof t.quotedAnchorText !== 'string') {
          fail(messages, `[${id}] tradeoff anchor must be {planFile, sectionHeader, quotedAnchorText}`);
        } else {
          let planText = planCache.get(t.planFile);
          if (planText === undefined) {
            const planPath = path.isAbsolute(t.planFile) ? t.planFile : path.join(rootDir, t.planFile);
            try {
              planText = await readFile(planPath, 'utf8');
            } catch {
              planText = null;
            }
            planCache.set(t.planFile, planText);
          }
          if (planText === null) {
            fail(messages, `[${id}] tradeoff planFile not found: ${t.planFile}`);
          } else {
            const sectionSlice = extractSection(planText, t.sectionHeader);
            if (sectionSlice === null) {
              fail(messages, `[${id}] tradeoff sectionHeader not found in ${t.planFile}: ${t.sectionHeader}`);
            } else if (!sectionSlice.includes(t.quotedAnchorText)) {
              if (planText.includes(t.quotedAnchorText)) {
                fail(messages, `[${id}] tradeoff quotedAnchorText exists in ${t.planFile} but outside section "${t.sectionHeader}" (co-occurrence drift): ${t.quotedAnchorText}`);
              } else {
                fail(messages, `[${id}] tradeoff quotedAnchorText drifted from ${t.planFile} ${t.sectionHeader}: ${t.quotedAnchorText}`);
              }
            }
          }
        }
      }
    }
  }

  // Check 6: pinned commit == clone HEAD when clones are present; degrade otherwise.
  const cloneStatus = {};
  let degraded = false;
  for (const side of Object.keys(CLONES)) {
    const clonePath = await resolveClone(side);
    if (!clonePath) {
      cloneStatus[side] = 'absent';
      degraded = true;
      continue;
    }
    cloneStatus[side] = 'present';
    const ref = header[CLONES[side].headerKey];
    let head;
    try {
      head = await cloneHead(clonePath);
    } catch (error) {
      fail(messages, `cannot read HEAD of ${side} clone at ${clonePath}: ${error.message}`);
      continue;
    }
    if (ref && typeof ref.commit === 'string' && !head.startsWith(ref.commit)) {
      fail(messages, `${side} reference drifted: matrix pins ${ref.commit} but clone HEAD is ${head} — re-enumerate and diff the frozen matrix (freeze discipline)`);
    }
  }

  if (degraded) {
    console.log('[check:reporting-alignment] source-clones-absent: skipping pinned-commit==HEAD verification (checks 1–5; check 7 skipped unless FLUX_ENUM_RECEIPT is set)');
  }

  // Check 7: enumeration mapping ledger — total function over the receipt rows;
  // every mapping target must resolve to an existing matrix row. Runs when the
  // receipt is explicitly configured or clones are present (CI without clones
  // degrades alongside check 6).
  const receiptPath = process.env.FLUX_ENUM_RECEIPT
    ?? path.join(rootDir, 'docs', 'testing', 'reporting-alignment-enumeration-receipt.json');
  const ledger = matrix.enumerationMapping ?? null;
  const receiptConfigured = process.env.FLUX_ENUM_RECEIPT !== undefined;
  if (!receiptConfigured && degraded) {
    console.log('[check:reporting-alignment] enumeration-mapping check skipped alongside source-clones-absent degradation');
  } else if (!ledger || typeof ledger !== 'object') {
    fail(messages, 'header.enumerationMapping missing — reconciliation ledger must map every enumerator receipt row id to a matrix row id');
  } else {
    let receipt;
    try {
      receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
    } catch (error) {
      fail(messages, `cannot read enumeration receipt at ${receiptPath}: ${error.message}`);
      receipt = null;
    }
    if (receipt) {
      const receiptIds = Array.isArray(receipt.rows) ? receipt.rows.map((r) => r?.id).filter((v) => typeof v === 'string') : null;
      if (!receiptIds || receiptIds.length === 0) {
        fail(messages, `enumeration receipt at ${receiptPath} has no rows[]`);
      } else {
        const matrixIds = new Set((rows ?? []).map((r) => r?.id).filter((v) => typeof v === 'string'));
        for (const receiptId of receiptIds) {
          if (!(receiptId in ledger)) {
            fail(messages, `enumerationMapping is not total: receipt row "${receiptId}" has no mapping entry`);
          } else if (!matrixIds.has(ledger[receiptId])) {
            fail(messages, `enumerationMapping["${receiptId}"] → "${ledger[receiptId]}" does not resolve to an existing matrix row`);
          }
        }
        const receiptIdSet = new Set(receiptIds);
        for (const [from, to] of Object.entries(ledger)) {
          if (!receiptIdSet.has(from)) {
            fail(messages, `enumerationMapping contains stale key "${from}" not present in the receipt rows`);
          }
        }
        console.log(`[check:reporting-alignment] enumeration ledger: ${receiptIds.length} receipt rows → ${Object.keys(ledger).length} mapping entries → ${matrixIds.size} matrix rows`);
      }
    }
  }

  for (const warning of warnings) {
    console.warn(`[check:reporting-alignment] WARN ${warning}`);
  }
  if (messages.length > 0) {
    console.error(`[check:reporting-alignment] FAIL (${messages.length} issue(s)):`);
    for (const message of messages) console.error(`  - ${message}`);
    process.exit(1);
  }
  console.log(`[check:reporting-alignment] OK: ${rows ? rows.length : 0} rows audited (checks 1–${degraded ? 5 : 7})`);
}

main().catch((error) => {
  console.error(`[check:reporting-alignment] unexpected failure: ${error?.stack ?? error}`);
  process.exit(1);
});
