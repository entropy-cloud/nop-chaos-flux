/**
 * Shared alignment-snap core for canvas editors (flow-designer and industrial
 * HMI shells consume it with their own threshold constants). Pure function:
 * per-axis candidate band pruning + best-shift selection over the three
 * candidate lines (min / center / max) of each sibling.
 */
export interface AlignmentSnapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlignmentSnapAxis {
  shift: number;
  line: number;
}

export interface AlignmentSnapResult {
  /** x-axis snap (left/center/right lines); null = no alignment candidate within threshold. */
  vertical: AlignmentSnapAxis | null;
  /** y-axis snap (top/middle/bottom lines); null = no alignment candidate within threshold. */
  horizontal: AlignmentSnapAxis | null;
}

export function computeAlignmentSnap(
  dragged: AlignmentSnapRect,
  siblings: AlignmentSnapRect[],
  threshold: number,
): AlignmentSnapResult {
  let bestVertical: AlignmentSnapAxis | null = null;
  let bestHorizontal: AlignmentSnapAxis | null = null;

  const draggedXs = [dragged.x, dragged.x + dragged.width / 2, dragged.x + dragged.width];
  const draggedYs = [dragged.y, dragged.y + dragged.height / 2, dragged.y + dragged.height];

  // Candidate lines on one axis only depend on that axis' distance — exact
  // per-axis band pruning keeps far-away siblings out of the candidate loops.
  const verticalBandMin = dragged.x - threshold;
  const verticalBandMax = dragged.x + dragged.width + threshold;
  const horizontalBandMin = dragged.y - threshold;
  const horizontalBandMax = dragged.y + dragged.height + threshold;

  for (const sibling of siblings) {
    const inVerticalBand =
      sibling.x + sibling.width >= verticalBandMin && sibling.x <= verticalBandMax;
    const inHorizontalBand =
      sibling.y + sibling.height >= horizontalBandMin && sibling.y <= horizontalBandMax;
    if (!inVerticalBand && !inHorizontalBand) {
      continue;
    }

    if (inVerticalBand) {
      for (const target of [sibling.x, sibling.x + sibling.width / 2, sibling.x + sibling.width]) {
        for (const current of draggedXs) {
          const shift = target - current;
          if (
            Math.abs(shift) <= threshold &&
            (!bestVertical || Math.abs(shift) < Math.abs(bestVertical.shift))
          ) {
            bestVertical = { shift, line: target };
          }
        }
      }
    }
    if (inHorizontalBand) {
      for (const target of [sibling.y, sibling.y + sibling.height / 2, sibling.y + sibling.height]) {
        for (const current of draggedYs) {
          const shift = target - current;
          if (
            Math.abs(shift) <= threshold &&
            (!bestHorizontal || Math.abs(shift) < Math.abs(bestHorizontal.shift))
          ) {
            bestHorizontal = { shift, line: target };
          }
        }
      }
    }
  }

  return { vertical: bestVertical, horizontal: bestHorizontal };
}
