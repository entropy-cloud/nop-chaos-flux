import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button, ScrollArea } from '@nop-chaos/ui';
import type { ViewerDomSnapshot, ViewerSpec } from './types.js';
import { EmptyState } from './empty-state.js';

/**
 * WT9 DOM snapshot replay tab (new module — spec-panels gains wiring only):
 * `sandbox="allow-same-origin"` (explicitly excluding allow-scripts) iframe
 * rendering of the sampled snapshot MHTML, post-hoc inspection through the
 * parent document (mousemove highlight overlay, click selection via
 * contentDocument.elementFromPoint, scroll preservation), the AXTree panel
 * with focused markers, and Before/After adjacent-anchor dual panes.
 * Honest degrade chain: no snapshots / fetch failure / file:// viewing.
 */

interface AxNodeView {
  nodeId?: string;
  /** CDP AXTree `name`/`role` are typed values ({ type, value }) in real
   * captures — normalized on render (raw objects must never reach a React child). */
  name?: string | { type?: string; value?: string };
  role?: string | { type?: string; value?: string };
  focused?: boolean;
}

function axName(name: AxNodeView['name'] | AxNodeView['role']): string | undefined {
  if (typeof name === 'string') return name || undefined;
  if (name && typeof name === 'object' && typeof name.value === 'string' && name.value) return name.value;
  return undefined;
}

const DEGRADE_NO_SNAPSHOTS = '该 spec 无 DOM 快照（未开 --capture-dom-snapshots，或采样锚未命中）——回放页签如实缺席，不虚构';
const DEGRADE_FETCH = 'DOM 快照加载失败（file:// 直开时 iframe 受限——请经 console 服务或 http 打开报告）';
const FILE_VIEW_NOTE = '快照为 MHTML（同源沙箱渲染）；外链资源按 Content-Location 绝对 URL 加载，file:// 场景如实降级';

const HOVER_CLASS = 'flux-wt9-replay-hover';

function overlayCss(doc: Document): void {
  if (doc.getElementById('flux-wt9-replay-style')) return;
  const style = doc.createElement('style');
  style.id = 'flux-wt9-replay-style';
  style.textContent = [
    `.${HOVER_CLASS} { outline: 2px solid #f59e0b !important; outline-offset: -2px; }`,
    'html, body { overscroll-behavior: contain; }',
    '::-webkit-scrollbar { width: 10px; height: 10px; }',
    '::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }',
    '::-webkit-scrollbar-thumb { background-color: rgba(72, 86, 106, 0.25); border-radius: 9999px; border: 1px solid transparent; background-clip: content-box; min-height: 32px; min-width: 32px; }',
    '::-webkit-scrollbar-thumb:hover { background-color: rgba(72, 86, 106, 0.45); }',
    '::-webkit-scrollbar-thumb:active { background-color: rgba(72, 86, 106, 0.6); }',
  ].join('\n');
  doc.head?.appendChild(style);
}

function ensureOverlayMarker(doc: Document): HTMLElement | null {
  overlayCss(doc);
  let marker = doc.querySelector<HTMLElement>('[data-flux-replay-overlay]');
  if (!marker && doc.body) {
    marker = doc.createElement('div');
    marker.setAttribute('data-flux-replay-overlay', '');
    doc.body.appendChild(marker);
  }
  return marker;
}

function applyHover(doc: Document, target: Element | null): void {
  doc.querySelectorAll(`.${HOVER_CLASS}`).forEach((el) => el.classList.remove(HOVER_CLASS));
  if (target) {
    target.classList.add(HOVER_CLASS);
    const marker = ensureOverlayMarker(doc);
    if (marker) marker.setAttribute('data-flux-replay-overlay-target', target.tagName.toLowerCase());
  }
}

interface FramePaneProps {
  snapshot: ViewerDomSnapshot;
  side?: 'before' | 'after';
  mainRef?: (frame: HTMLIFrameElement | null) => void;
  /** Parent-side inspection hook: same-origin injection into the snapshot
   * document (pointer events over an iframe never bubble to the parent). */
  onInspect?: (clientX: number, clientY: number, mode: 'move' | 'click', frameLocal?: boolean) => void;
  onFrameLoad?: () => void;
}

/** One replay pane: explicit allow-same-origin sandbox only (no allow-scripts
 * — snapshot content never executes; all inspection runs from the parent). */
/** Resource resolution Decision (viewer side): Chrome renders MHTML only as a
 * top-level document, so the panel reconstructs the archived text/html part
 * (quoted-printable decoded) and renders it in a same-origin sandboxed srcdoc
 * iframe. External assets keep their absolute Content-Location URLs — resolvable
 * when the app origin is reachable; offline/file:// degrades with the honest note. */
export function parseMhtmlSnapshot(mhtml: string): string | null {
  // real Blink MHTML folds the Content-Type header across lines (type=...,
  // boundary=... on continuation lines) — match lazily across them
  const contentType = /Content-Type:\s*multipart\/related;[\s\S]{0,200}?boundary="?([^"\r\n;]+)"?/i.exec(mhtml);
  if (!contentType) return null;
  const boundary = `--${contentType[1]!.trim()}`;
  for (const rawPart of mhtml.split(boundary)) {
    if (rawPart.includes('Content-Type: text/html') || rawPart.includes('Content-Type: text/html')) {
      const splitAt = rawPart.search(/\r?\n\r?\n/);
      if (splitAt < 0) continue;
      const headers = rawPart.slice(0, splitAt);
      const body = rawPart.slice(splitAt).replace(/^\r?\n\r?\n/, '');
      if (!/quoted-printable/i.test(headers)) return body.replace(/=\r?\n/g, '');
      const decoded = body
        .replace(/=\r?\n/g, '')
        .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      return decoded;
    }
  }
  return null;
}

function SnapshotPane({ snapshot, side, mainRef, onInspect, onFrameLoad }: FramePaneProps) {
  return (
    <div className="min-w-0 flex-1 space-y-1" data-testid={side ? `dom-replay-${side}` : 'dom-replay-frame-pane'}>
      {side ? (
        <p className="text-xs font-medium">
          {side === 'before' ? 'Before' : 'After'} · 锚 #{snapshot.seq}
        </p>
      ) : null}
      <SnapshotBody key={snapshot.html} snapshot={snapshot} side={side} mainRef={side ? undefined : mainRef} onInspect={side ? undefined : onInspect} onFrameLoad={side ? undefined : onFrameLoad} />
    </div>
  );
}

function SnapshotBody({ snapshot, side, mainRef, onInspect, onFrameLoad }: FramePaneProps) {
  const [body, setBody] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`artifacts/${snapshot.html}`)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((text) => {
        const html = parseMhtmlSnapshot(text);
        if (!alive) return;
        if (html === null) setFailed(true);
        else setBody(html);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [snapshot.html]);
  if (failed) {
    return (
      <div className="h-72 w-full rounded border p-3 text-xs text-muted-foreground" data-testid="dom-replay-fetch-failed">
        {DEGRADE_FETCH}
      </div>
    );
  }
  return (
    <>
      {body !== null ? (
        <iframe
          ref={mainRef}
          data-testid={side ? `dom-replay-${side}-frame` : 'dom-replay-frame'}
          sandbox="allow-same-origin"
          srcDoc={body}
          className="h-72 w-full rounded border bg-white"
          title={`DOM snapshot ${snapshot.html}`}
          onLoad={(event) => {
            onFrameLoad?.();
            const doc = (event.target as HTMLIFrameElement).contentDocument;
            if (!doc) return;
            overlayCss(doc);
            if (!onInspect) return;
            // parent-injected same-origin listeners: raw pointer events fire in the
            // frame's document; the parent synthesizes inspection from them
            doc.addEventListener('mousemove', (e) => onInspect(e.clientX, e.clientY, 'move', true));
            doc.addEventListener('click', (e) => onInspect(e.clientX, e.clientY, 'click', true));
          }}
        />
      ) : (
        <div className="h-72 w-full rounded border p-3 text-xs text-muted-foreground" data-testid="dom-replay-loading">
          {DEGRADE_FETCH}
        </div>
      )}
    </>
  );
}

function AxTreePanel({ snapshot }: { snapshot: ViewerDomSnapshot }) {
  return <AxTreeBody key={snapshot.ax} snapshot={snapshot} />;
}

function AxTreeBody({ snapshot }: { snapshot: ViewerDomSnapshot }) {
  const [nodes, setNodes] = useState<AxNodeView[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`artifacts/${snapshot.ax}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((parsed: unknown) => {
        if (!alive) return;
        setNodes(Array.isArray(parsed) ? (parsed as AxNodeView[]) : []);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [snapshot.ax]);
  if (failed) return <p className="text-xs text-muted-foreground" data-testid="ax-absent">{DEGRADE_FETCH}</p>;
  if (nodes === null) return <p className="text-xs text-muted-foreground">AXTree 加载中…</p>;
  const focused = nodes.find((node) => node.focused === true);
  return (
    <div data-testid="ax-panel">
      <div className="mb-1 flex items-center gap-2 flex-wrap">
        <Badge variant="outline">AXTree {nodes.length} 节点</Badge>
        {focused ? (
          <Badge variant="secondary" data-testid="ax-focused">
            focused: {axName(focused.role) ?? 'node'}
            {axName(focused.name) ? ` — ${axName(focused.name)}` : ''}
          </Badge>
        ) : (
          <span className="text-muted-foreground" data-testid="ax-focused-absent">快照锚无 focused 节点（如实）</span>
        )}
      </div>
      <ScrollArea className="max-h-40 rounded border" data-testid="ax-tree-scroll">
        <ul className="space-y-0.5 p-2 pr-5 text-xs font-mono">
          {nodes.slice(0, 100).map((node, index) => (
            <li key={node.nodeId ?? index} data-testid="ax-node" data-focused={node.focused ? 'true' : undefined}>
              {axName(node.role) ?? 'node'}
              {axName(node.name) ? ` "${axName(node.name)}"` : ''}
              {node.focused ? ' ← focused' : ''}
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}

export function DomReplayPanel({ spec }: { spec: ViewerSpec }) {
  const snapshots = spec.trace?.domSnapshots ?? [];
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [scrollNote, setScrollNote] = useState<string | null>(null);
  const scrollBySeq = useRef(new Map<number, number>());
  const pendingScrollSeq = useRef<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const inspectAt = useCallback((clientX: number, clientY: number, mode: 'move' | 'click', frameLocal = true): void => {
    const iframe = frameRef.current;
    const content = iframe?.contentDocument;
    if (!iframe || !content) return;
    // injected frame listeners already report frame-viewport coordinates; only
    // parent-level events need the iframe-rect translation
    const rect = iframe.getBoundingClientRect();
    const x = frameLocal ? clientX : clientX - rect.left;
    const y = frameLocal ? clientY : clientY - rect.top;
    const el = typeof content.elementFromPoint === 'function' ? content.elementFromPoint(x, y) : null;
    if (!el) return;
    applyHover(content, el);
    if (mode === 'click') {
      const testid = el.getAttribute('data-testid');
      setSelected(`${el.tagName.toLowerCase()}${testid ? ` · testid ${testid}` : ''}${el.classList.length > 0 ? ` · class ${el.classList[0]}` : ''}`);
    }
  }, []);

  if (snapshots.length === 0) {
    return (
      <div data-testid="dom-replay-panel">
        <EmptyState testid="dom-replay-absent" note={DEGRADE_NO_SNAPSHOTS} reason="trace.captureDomSnapshots 开启后按锚点链采样落盘；未开启或无锚时如实缺席。" />
      </div>
    );
  }
  const activeIndex = Math.min(index, snapshots.length - 1);
  const active = snapshots[activeIndex]!;
  const before = activeIndex > 0 ? snapshots[activeIndex - 1] : undefined;
  const after = activeIndex < snapshots.length - 1 ? snapshots[activeIndex + 1] : undefined;

  const scrollerOf = (frame: HTMLIFrameElement | null): Element | null => frame?.contentDocument?.scrollingElement ?? null;

  const onMouseMove = (event: React.MouseEvent): void => inspectAt(event.clientX, event.clientY, 'move', false);
  const onClick = (event: React.MouseEvent): void => inspectAt(event.clientX, event.clientY, 'click', false);
  const onClickCenter = (): void => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (rect) inspectAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 'click', false);
  };

  const saveScroll = (): void => {
    const scroller = scrollerOf(frameRef.current);
    if (scroller) scrollBySeq.current.set(active.seq, scroller.scrollTop);
  };

  const restoreScrollSeq = (seq: number): void => {
    const scroller = scrollerOf(frameRef.current);
    if (!scroller) return;
    scroller.scrollTop = scrollBySeq.current.get(seq) ?? 0;
    setScrollNote(`scrollTop ${scroller.scrollTop}（切换恢复）`);
  };
  const restoreScroll = (target: ViewerDomSnapshot): void => {
    pendingScrollSeq.current = target.seq;
  };

  return (
    <div className="space-y-3" data-testid="dom-replay-panel">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline">DOM 快照 {snapshots.length}</Badge>
        {spec.trace?.domTruncated ? <Badge variant="outline" data-testid="dom-replay-truncated">快照已截断（20 上限）</Badge> : null}
        {spec.trace?.frameStrategy && spec.trace.frameStrategy !== 'off' ? (
          <Badge variant="outline" data-testid="dom-replay-strategy">
            帧策略 {spec.trace.frameStrategy}
            {spec.trace.frameStrategy === 'every-event' ? '（b 档：逐锚强制帧，体积随锚线性增长）' : '（c 档：仅合成器静默补帧）'}
          </Badge>
        ) : null}
        <span className="text-muted-foreground">{FILE_VIEW_NOTE}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain pb-1" data-testid="dom-replay-anchor-picker">
          {snapshots.map((snap, snapIndex) => (
            <Button
              key={snap.seq}
              size="sm"
              variant={snap.seq === active.seq ? 'default' : 'outline'}
              data-testid="dom-replay-anchor"
              data-seq={snap.seq}
              data-at={snap.at}
              className="h-auto flex-col px-2 py-1 font-mono text-xs leading-tight"
              onClick={() => {
                saveScroll();
                setIndex(snapshots.findIndex((entry) => entry.seq === snap.seq));
                setSelected(null);
              }}
            >
              <span>#{snap.seq}</span>
              <span className="text-[10px] font-normal opacity-70">+{snap.at}ms</span>
              <span aria-hidden className="text-[10px]">{snapIndex === 0 ? '↓' : snapIndex === snapshots.length - 1 ? '↑' : '·'}</span>
            </Button>
          ))}
        </div>
        <Button size="sm" variant="outline" disabled={activeIndex === 0} onClick={() => { saveScroll(); setIndex(activeIndex - 1); restoreScroll(before!); }} data-testid="dom-replay-step-back">
          ← 前一锚
        </Button>
        <Button size="sm" variant="outline" disabled={activeIndex >= snapshots.length - 1} onClick={() => { saveScroll(); setIndex(activeIndex + 1); restoreScroll(after!); }} data-testid="dom-replay-step-forward">
          后一锚 →
        </Button>
        {scrollNote ? <span className="text-xs text-muted-foreground" data-testid="dom-replay-scroll">{scrollNote}</span> : null}
      </div>
      <div className="grid gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" data-testid="dom-replay-layout">
        <div
          onMouseMove={onMouseMove}
          onClick={onClick}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onClickCenter();
          }}
          role="button"
          tabIndex={0}
          className="space-y-2 rounded border p-2"
          data-testid="dom-replay-stage"
        >
          <p className="text-xs text-muted-foreground">锚 #{active.seq} · t=+{active.at}ms · 移入高亮 / 点击选中（父文档 contentDocument.elementFromPoint 合成检视）</p>
          <SnapshotPane
            snapshot={active}
            mainRef={(frame) => (frameRef.current = frame)}
            onInspect={inspectAt}
            onFrameLoad={() => {
              // the reconstructed document reloads on every anchor switch — scroll
              // positions must be re-applied at load time, not at click time
              const pending = pendingScrollSeq.current;
              pendingScrollSeq.current = null;
              if (pending !== null) restoreScrollSeq(pending);
            }}
          />
          {selected ? <p className="text-xs font-mono" data-testid="dom-replay-selected">{selected}</p> : null}
        </div>
        <div className="space-y-2" data-testid="dom-replay-dual">
          <p className="text-xs font-medium text-muted-foreground">Before / After 相邻锚（同屏并排，对齐 PW 参考形态）</p>
          {before ? <SnapshotPane snapshot={before} side="before" /> : <p className="text-xs text-muted-foreground" data-testid="dom-replay-before-absent">无更早锚（首锚）</p>}
          {after ? <SnapshotPane snapshot={after} side="after" /> : <p className="text-xs text-muted-foreground" data-testid="dom-replay-after-absent">无更晚锚（末锚）</p>}
        </div>
      </div>
      <AxTreePanel snapshot={active} />
    </div>
  );
}
