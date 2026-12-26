/**
 * 图元位移吸附纯函数（plan 531 S2 Phase 2，526 computeAlignmentGuides 模式移植到 leafer world 坐标系）。
 *
 * - 对齐吸附：left/center/right × top/middle/bottom 三轴候选，按轴 band 剪枝（共享核
 *   flux-core `computeAlignmentSnap`，阈值 8 吸收既有连线吸附惯例
 *   （connection/anchor-snap.ts DEFAULT_SNAP_THRESHOLD = 8，world 坐标同量纲））。
 * - 网格吸附：对齐候选缺失的轴 round 到网格常数兜底（WinCC/HMI 编辑器 10px 网格惯例）。
 * - 对齐优先于网格：命中对齐的轴不叠加网格修正；网格不产生辅助线。
 * 与 React/leafer 零耦合，供 drop 落点与 transformEnd 修正共用。
 */

import { computeAlignmentSnap } from '@nop-chaos/flux-core';

export const MOVE_SNAP_GRID_SIZE = 10;
export const MOVE_SNAP_ALIGNMENT_THRESHOLD = 8;

export interface SnapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MoveSnapResult {
  dx: number;
  dy: number;
  /** 对齐辅助线世界坐标（x = 垂直线，y = 水平线）；网格兜底时为 null。 */
  vertical: number | null;
  horizontal: number | null;
}

export function computeMoveSnap(args: {
  dragged: SnapRect;
  siblings: SnapRect[];
  gridSize?: number;
  threshold?: number;
}): MoveSnapResult {
  const gridSize = args.gridSize ?? MOVE_SNAP_GRID_SIZE;
  const threshold = args.threshold ?? MOVE_SNAP_ALIGNMENT_THRESHOLD;
  const { dragged } = args;

  const aligned = computeAlignmentSnap(dragged, args.siblings, threshold);

  const gridShift = (value: number) => Math.round(value / gridSize) * gridSize - value;

  return {
    dx: aligned.vertical ? aligned.vertical.shift : gridShift(dragged.x),
    dy: aligned.horizontal ? aligned.horizontal.shift : gridShift(dragged.y),
    vertical: aligned.vertical ? aligned.vertical.line : null,
    horizontal: aligned.horizontal ? aligned.horizontal.line : null,
  };
}
