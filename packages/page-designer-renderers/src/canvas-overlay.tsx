/**
 * 画布覆盖层（S1 §5：选择/hover/DropHint 视觉全部由覆盖层按 token 绘制，
 * 不写进运行时样式）。覆盖层 `pointer-events: none`——事件全部由画布根
 * （bridge wrapper）接管后穿透给运行时；矩形每帧按锚点 `getBoundingClientRect`
 * 重算（相对画布根），滚动/布局位移免监听。
 *
 * ux-r5：空容器占位框（`emptyContainers`，0 尺寸时合成最小盒）与根回退提示
 * （`viaRootFallback` 的 inside hint → 底部插入线 + 标签，替代整页描边）。
 */

import './page-designer-tokens.css';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { SessionNodeId } from '@nop-chaos/page-designer-core';
import { t } from '@nop-chaos/flux-i18n';
import { NODE_ANCHOR_ATTRIBUTE } from './constants.js';
import {
  PD_ACCENT,
  PD_ACCENT_BORDER,
  PD_ACCENT_FAINT_BG,
  PD_ACCENT_HOVER_LINE,
  PD_ACCENT_LINE,
  PD_ACCENT_SOFT_BG,
  PD_DESTRUCTIVE,
  PD_DESTRUCTIVE_SOFT_BG,
  PD_OVERLAY_TRANSITION,
} from './page-designer-tokens.js';
import type { PixelRect } from './canvas-layout.js';
import type { DesignerDropHint } from './types.js';
import type { EmptyContainerInfo } from './empty-container-projection.js';

export interface CanvasOverlayProps {
  /** 画布根元素（矩形坐标系原点 + 锚点查询范围）。 */
  rootRef: React.RefObject<HTMLDivElement | null>;
  selection: readonly SessionNodeId[];
  hoverNodeId: SessionNodeId | null;
  dropHint: DesignerDropHint | null;
  /** 编辑态空容器清单（ux-r5）：渲染虚线占位框 + 类型标签。 */
  emptyContainers?: readonly EmptyContainerInfo[];
  /** false = 预览态：不绘制任何编辑 chrome（S1 §5.2）。 */
  visible: boolean;
}

interface AnchorBox {
  sid: string;
  /** frame 身份锚：目标元素 `data-cid` 优先，缺省回退 sid。 */
  anchor: string;
  rect: PixelRect;
}

/** arm6 P1-MA1.5-009: before/after 插入线贴被跨越兄弟（anchorSid）的矩形边，
 * 无锚点信息时才回退父容器。`invalid` 无锚点（返回 null）。 */
function dropAnchorSidOf(hint: DesignerDropHint): SessionNodeId | null {
  if (hint.kind === 'invalid') return null;
  if ((hint.kind === 'before' || hint.kind === 'after') && hint.anchorSid) {
    return hint.anchorSid;
  }
  return hint.parentId;
}

type AnchoredRect = PixelRect & { anchor: string };

interface PlaceholderBox {
  sid: string;
  label: string;
  rect: PixelRect;
}

/** 合成最小可视盒：0 尺寸锚点（jsdom/未布局）也给占位框一个可读形状。 */
const PLACEHOLDER_MIN_WIDTH = 160;
const PLACEHOLDER_MIN_HEIGHT = 44;

function readAnchorBoxes(root: Element, sids: readonly string[]): Map<string, AnchoredRect> {
  const boxes = new Map<string, AnchoredRect>();
  const origin = root.getBoundingClientRect();
  const scrollLeft = root.scrollLeft;
  const scrollTop = root.scrollTop;
  for (const sid of sids) {
    const element = root.querySelector(`[${NODE_ANCHOR_ATTRIBUTE}="${CSS.escape(sid)}"]`);
    if (!element) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    boxes.set(sid, {
      anchor: element.getAttribute('data-cid') || sid,
      left: rect.left - origin.left + scrollLeft,
      top: rect.top - origin.top + scrollTop,
      width: rect.width,
      height: rect.height,
    });
  }
  return boxes;
}

function readPlaceholderBoxes(
  root: Element,
  emptyContainers: readonly EmptyContainerInfo[],
): PlaceholderBox[] {
  const origin = root.getBoundingClientRect();
  const scrollLeft = root.scrollLeft;
  const scrollTop = root.scrollTop;
  const boxes: PlaceholderBox[] = [];
  for (const info of emptyContainers) {
    const element = root.querySelector(
      `[${NODE_ANCHOR_ATTRIBUTE}="${CSS.escape(info.sid)}"]`,
    );
    if (!element) continue;
    const rect = element.getBoundingClientRect();
    const width = Math.max(rect.width, PLACEHOLDER_MIN_WIDTH);
    const height = Math.max(rect.height, PLACEHOLDER_MIN_HEIGHT);
    boxes.push({
      sid: info.sid,
      label: element.getAttribute('data-pd-empty-label') ?? info.type,
      rect: {
        left: rect.left - origin.left + scrollLeft,
        top: rect.top - origin.top + scrollTop,
        width,
        height,
      },
    });
  }
  return boxes;
}

function anchorBoxesEqual(
  prev: Map<string, AnchoredRect>,
  next: Map<string, AnchoredRect>,
): boolean {
  if (prev.size !== next.size) return false;
  for (const [sid, a] of prev) {
    const b = next.get(sid);
    if (
      !b ||
      a.anchor !== b.anchor ||
      a.left !== b.left ||
      a.top !== b.top ||
      a.width !== b.width ||
      a.height !== b.height
    ) {
      return false;
    }
  }
  return true;
}

function placeholderBoxesEqual(
  prev: readonly PlaceholderBox[],
  next: readonly PlaceholderBox[],
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (
      a.sid !== b.sid ||
      a.label !== b.label ||
      a.rect.left !== b.rect.left ||
      a.rect.top !== b.rect.top ||
      a.rect.width !== b.rect.width ||
      a.rect.height !== b.rect.height
    ) {
      return false;
    }
  }
  return true;
}

function OverlayBox(props: {
  box: AnchorBox;
  className: string;
  style: React.CSSProperties;
  marker?: string;
  dropHintKind?: string;
  /** 选中 frame 专属：`nop-frame-${anchor}` 身份（契约 Design-Time Frame Protocol）。 */
  frameFor?: string;
}) {
  return (
    <div
      data-page-designer-box={props.marker}
      data-drop-hint={props.dropHintKind}
      data-frame-for={props.frameFor}
      id={props.frameFor ? `nop-frame-${props.frameFor}` : undefined}
      className={props.className}
      style={{
        position: 'absolute',
        left: props.box.rect.left,
        top: props.box.rect.top,
        width: props.box.rect.width,
        height: props.box.rect.height,
        pointerEvents: 'none',
        transition: PD_OVERLAY_TRANSITION,
        ...props.style,
      }}
    />
  );
}

export function CanvasOverlay(props: CanvasOverlayProps) {
  const { rootRef, selection, hoverNodeId, dropHint, emptyContainers, visible } = props;
  // 锚点矩形在 rAF 回调中读取并写入 state（渲染期不触碰 ref；每帧重读，
  // 滚动/布局位移免监听）。
  const [boxes, setBoxes] = useState<Map<string, AnchoredRect>>(() => new Map());
  const [placeholderBoxes, setPlaceholderBoxes] = useState<PlaceholderBox[]>([]);
  const lastBoxesRef = useRef<Map<string, AnchoredRect>>(new Map());
  const lastPlaceholderBoxesRef = useRef<PlaceholderBox[]>([]);
  const sidsKey = useMemo(() => {
    const sids = [...selection];
    if (hoverNodeId) sids.push(hoverNodeId);
    if (dropHint && dropHint.kind !== 'invalid') {
      const anchorSid = dropAnchorSidOf(dropHint);
      if (anchorSid) sids.push(anchorSid);
    }
    return sids.join('|');
  }, [selection, hoverNodeId, dropHint]);

  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const tick = () => {
      const root = rootRef.current;
      if (root) {
        const sids = sidsKey.length > 0 ? sidsKey.split('|') : [];
        const nextBoxes = readAnchorBoxes(root, sids);
        if (!anchorBoxesEqual(lastBoxesRef.current, nextBoxes)) {
          lastBoxesRef.current = nextBoxes;
          setBoxes(nextBoxes);
        }
        const nextPlaceholders = readPlaceholderBoxes(root, emptyContainers ?? []);
        if (!placeholderBoxesEqual(lastPlaceholderBoxesRef.current, nextPlaceholders)) {
          lastPlaceholderBoxesRef.current = nextPlaceholders;
          setPlaceholderBoxes(nextPlaceholders);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, sidsKey, emptyContainers, rootRef]);

  if (!visible) {
    return <div data-page-designer-overlay="" style={{ display: 'none' }} />;
  }

  const selectedBoxes: AnchorBox[] = selection
    .map((sid): AnchorBox | null =>
      boxes.has(sid) ? { sid, anchor: boxes.get(sid)!.anchor, rect: boxes.get(sid)! } : null,
    )
    .filter((box): box is AnchorBox => box !== null);
  const hoverBox =
    hoverNodeId && boxes.has(hoverNodeId) && !selection.includes(hoverNodeId)
      ? { sid: hoverNodeId, anchor: boxes.get(hoverNodeId)!.anchor, rect: boxes.get(hoverNodeId)! }
      : null;
  const dropAnchorSid =
    dropHint && dropHint.kind !== 'invalid' ? dropAnchorSidOf(dropHint) : null;
  const dropParentBox =
    dropAnchorSid && boxes.has(dropAnchorSid)
      ? {
          sid: dropAnchorSid,
          anchor: boxes.get(dropAnchorSid)!.anchor,
          rect: boxes.get(dropAnchorSid)!,
        }
      : null;

  return (
    <div
      data-page-designer-overlay=""
      data-overlay-selection={selection.length > 0 ? 'true' : undefined}
      data-overlay-hover={hoverNodeId ?? undefined}
      data-overlay-placeholders={placeholderBoxes.length > 0 ? String(placeholderBoxes.length) : undefined}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 20 }}
    >
      {dropHint?.kind === 'invalid' ? (
        <div
          data-drop-hint="invalid"
          style={{
            position: 'absolute',
            inset: 0,
            border: `2px dashed ${PD_DESTRUCTIVE}`,
            background: PD_DESTRUCTIVE_SOFT_BG,
            pointerEvents: 'none',
            transition: PD_OVERLAY_TRANSITION,
          }}
        />
      ) : null}
      {placeholderBoxes.map((box) => (
        <div
          key={box.sid}
          data-page-designer-box="placeholder"
          data-placeholder-for={box.sid}
          style={{
            position: 'absolute',
            left: box.rect.left,
            top: box.rect.top,
            width: box.rect.width,
            height: box.rect.height,
            border: `1.5px dashed ${PD_ACCENT_LINE}`,
            borderRadius: 6,
            background: PD_ACCENT_FAINT_BG,
            pointerEvents: 'none',
            transition: PD_OVERLAY_TRANSITION,
          }}
        >
          <span
            style={{
              position: 'absolute',
              left: 6,
              top: 4,
              fontSize: 10,
              lineHeight: '14px',
              padding: '0 6px',
              borderRadius: 999,
              color: 'var(--nop-text-strong, #1f2937)',
              background: `color-mix(in srgb, ${PD_ACCENT} 14%, var(--nop-surface, #fff))`,
              border: `1px solid ${PD_ACCENT_BORDER}`,
            }}
          >
            {box.label} · {t('flux.pageDesigner.emptyContainerHint')}
          </span>
        </div>
      ))}
      {dropParentBox && dropHint && dropHint.kind === 'inside' && dropHint.viaRootFallback ? (
        <div
          data-drop-hint="root-fallback"
          style={{
            position: 'absolute',
            left: dropParentBox.rect.left,
            top: dropParentBox.rect.top + dropParentBox.rect.height - 4,
            width: Math.max(dropParentBox.rect.width, 24),
            height: 4,
            background: PD_ACCENT,
            pointerEvents: 'none',
            transition: PD_OVERLAY_TRANSITION,
          }}
        >
          <span
            style={{
              position: 'absolute',
              right: 8,
              top: -22,
              fontSize: 11,
              lineHeight: '18px',
              padding: '0 8px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
              color: '#fff',
              background: PD_ACCENT,
            }}
          >
            {t('flux.pageDesigner.rootFallbackHint')}
          </span>
        </div>
      ) : null}
      {dropParentBox && dropHint && dropHint.kind === 'inside' && !dropHint.viaRootFallback ? (
        <OverlayBox
          box={dropParentBox}
          marker={dropHint.kind}
          dropHintKind="inside"
          className=""
          style={{
            border: `2px dashed ${PD_ACCENT}`,
            background: PD_ACCENT_SOFT_BG,
          }}
        />
      ) : null}
      {dropParentBox && dropHint && (dropHint.kind === 'before' || dropHint.kind === 'after') ? (
        <div
          data-drop-hint={dropHint.kind}
          style={{
            position: 'absolute',
            left: dropParentBox.rect.left,
            top:
              dropHint.kind === 'before'
                ? dropParentBox.rect.top - 2
                : dropParentBox.rect.top + dropParentBox.rect.height - 2,
            width: Math.max(dropParentBox.rect.width, 24),
            height: 4,
            background: PD_ACCENT,
            pointerEvents: 'none',
            transition: PD_OVERLAY_TRANSITION,
          }}
        />
      ) : null}
      {hoverBox ? (
        <OverlayBox
          box={hoverBox}
          marker="hover"
          className=""
          style={{ outline: `1px dashed ${PD_ACCENT_HOVER_LINE}` }}
        />
      ) : null}
      {selectedBoxes.map((box) => (
        <OverlayBox
          key={box.sid}
          box={box}
          marker="selection"
          frameFor={box.anchor}
          className=""
          style={{ outline: `2px solid ${PD_ACCENT}` }}
        />
      ))}
    </div>
  );
}
