import type { CommitSample } from './capture/commit-sample-channel.js';
import { P8_DURATION_CALIBER_NOTE } from './capture/commit-sample-channel.js';

/**
 * FW-9 Phase 2 (plan 2026-12-28-fw9-commit-profile-why-verdict-plan): PURE
 * alignment logic — commit samples × kernel per-write timeline by revision /
 * timestamp. No IO, no module state; fully unit-testable.
 *
 * Honest degradation: a sample with no kernel write at or before its
 * timestamp is marked `unattributed` (never guessed attribution).
 */

/** Structural shape of `__kernelWriteTimeline__()` output (FW-9 Phase 1). */
export interface KernelWriteTimelineEntryLike {
  revision: number;
  paths: readonly string[];
  notifiedCount: number;
  timestamp: number;
}

interface KernelFanoutRowLike {
  path: string;
  hits: number;
}

export type CommitAttribution =
  | {
      kind: 'direct-write';
      revision: number;
      paths: readonly string[];
      fanoutHits: number;
    }
  | {
      kind: 'cascade';
      revision: number;
      paths: readonly string[];
      fanoutHits: number;
      /** Number of commit samples aligned to the same kernel write revision. */
      cascadeCommitCount: number;
    }
  | { kind: 'unattributed'; reason: string };

export interface CommitAlignmentRow {
  commitId: string;
  actualDurationMs: number;
  phase: CommitSample['phase'];
  timestamp: number;
  /** P8 caliber annotation, carried through every aligned row. */
  durationCaliber: CommitSample['durationCaliber'];
  durationCaliberNote: string;
  attribution: CommitAttribution;
}

interface CommitAlignmentInput {
  samples: readonly CommitSample[];
  timeline?: { entries?: readonly KernelWriteTimelineEntryLike[] } | undefined;
  fanout?: { paths?: readonly KernelFanoutRowLike[] } | undefined;
}

function fanoutHitsForPaths(paths: readonly string[], fanout: CommitAlignmentInput['fanout']): number {
  if (!fanout?.paths) {
    return 0;
  }
  const hitsByPath = new Map(fanout.paths.map((row) => [row.path, row.hits]));
  let total = 0;
  for (const path of paths) {
    total += hitsByPath.get(path) ?? 0;
  }
  return total;
}

/**
 * Align each commit sample to the latest kernel write at or before the
 * sample's timestamp. Multiple samples aligning to the same write revision
 * are a cascade; a lone sample is a direct write. Samples before the first
 * recorded write (or against an empty timeline) are `unattributed`.
 */
export function alignCommitSamples(input: CommitAlignmentInput): CommitAlignmentRow[] {
  const entries = [...(input.timeline?.entries ?? [])].sort((a, b) => a.timestamp - b.timestamp);

  // Pre-pass: map each sample to its candidate write revision (or none).
  const sampleRevisions = input.samples.map((sample) => {
    let candidate: KernelWriteTimelineEntryLike | undefined;
    for (const entry of entries) {
      if (entry.timestamp <= sample.timestamp) {
        candidate = entry;
      } else {
        break;
      }
    }
    return candidate;
  });

  // Cascade counting: how many samples align to each revision.
  const commitCountByRevision = new Map<number, number>();
  for (const entry of sampleRevisions) {
    if (entry) {
      commitCountByRevision.set(entry.revision, (commitCountByRevision.get(entry.revision) ?? 0) + 1);
    }
  }

  return input.samples.map((sample, index) => {
    const base = {
      commitId: sample.commitId,
      actualDurationMs: sample.actualDurationMs,
      phase: sample.phase,
      timestamp: sample.timestamp,
      durationCaliber: sample.durationCaliber,
      durationCaliberNote: sample.durationCaliberNote,
    };
    const entry = sampleRevisions[index];
    if (!entry) {
      return {
        ...base,
        attribution: {
          kind: 'unattributed',
          reason: entries.length === 0 ? 'kernel write timeline empty' : 'no kernel write at or before the commit timestamp',
        },
      };
    }
    const fanoutHits = fanoutHitsForPaths(entry.paths, input.fanout);
    const cascadeCount = commitCountByRevision.get(entry.revision) ?? 1;
    if (cascadeCount > 1) {
      return {
        ...base,
        attribution: {
          kind: 'cascade',
          revision: entry.revision,
          paths: entry.paths,
          fanoutHits,
          cascadeCommitCount: cascadeCount,
        },
      };
    }
    return {
      ...base,
      attribution: { kind: 'direct-write', revision: entry.revision, paths: entry.paths, fanoutHits },
    };
  });
}

export interface CommitProfileSection {
  enabled: boolean;
  status: 'ok' | 'disabled';
  caliberNote: string;
  degraded?: string[];
  commits?: readonly CommitAlignmentRow[];
}

/**
 * Bundle section builder. Gate off (sample bridge never installed → samples
 * undefined) → explicit disabled marker (FW-13 kernelPerf shape). Kernel
 * surfaces missing → rows degrade to `unattributed` with an explicit reason —
 * samples are real, attribution is honestly unavailable.
 */
export function buildCommitProfileSection(input: {
  samples?: readonly CommitSample[] | undefined;
  kernelTimeline?: { entries?: readonly KernelWriteTimelineEntryLike[] } | undefined;
  kernelFanout?: { paths?: readonly KernelFanoutRowLike[] } | undefined;
}): CommitProfileSection {
  if (!input.samples) {
    return { enabled: false, status: 'disabled', caliberNote: P8_DURATION_CALIBER_NOTE };
  }
  const degraded: string[] = [];
  if (!input.kernelTimeline) {
    degraded.push('kernel write timeline unavailable — attribution degraded to unattributed');
  }
  const commits = alignCommitSamples({
    samples: input.samples,
    timeline: input.kernelTimeline,
    fanout: input.kernelFanout,
  });
  const section: CommitProfileSection = {
    enabled: true,
    status: 'ok',
    caliberNote: P8_DURATION_CALIBER_NOTE,
    commits,
  };
  if (degraded.length > 0) {
    section.degraded = degraded;
  }
  return section;
}
