import { useEffect, useState } from 'react';
import { sanitizeHtml, type SanitizeOptions } from '@nop-chaos/flux-renderers-content';

/**
 * Mermaid fence renderer (M2-WI2, design.md §10.4 2026-12-30 re-adjudication).
 *
 * The original ruling kept mermaid out of the package on bundle size
 * (~120KB gzip); this loader answers that with a lazy single-flight dynamic
 * import — the library chunk is fetched only when the first ```mermaid fence
 * appears, and the common path never pays for it.
 *
 * Rendering contract:
 * - `initialize` once with `securityLevel: 'strict'` (no htmlLabels, no click
 *   callbacks) and `deterministicIds: true` — the generated SVG must be
 *   stable across runs for the e2e visual baselines.
 * - The library's SVG string is sanitized before injection (defense in
 *   depth): svg profile + mermaid's scoped `<style>` diagram CSS, but
 *   `foreignObject`/`use`/SMIL animation stay forbidden even though the hast
 *   strip pass is not involved on this path.
 * - Any load/render failure falls back to the fenced code block (the caller
 *   passes the regular `CodeBlock` as `fallback`), so a broken diagram never
 *   takes the message content down.
 * - Streaming is safe by construction: `safeMarkdownSlice` holds an unclosed
 *   fence back, so `mermaid.render` only ever sees complete diagram source.
 */

interface MermaidApi {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, source: string) => Promise<{ svg: string }>;
}

let mermaidPromise: Promise<MermaidApi> | null = null;

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((mod) => {
      const api = mod.default as MermaidApi;
      api.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        deterministicIds: true,
      });
      return api;
    });
    // A failed chunk load must not poison the single-flight promise forever —
    // reset so the next fence (or a retry) can attempt the import again.
    mermaidPromise.catch(() => {
      mermaidPromise = null;
    });
  }
  return mermaidPromise;
}

// sanitizeHtml forbids by lowercase tag name.
const MERMAID_SANITIZE_OPTIONS: SanitizeOptions = {
  allowSvg: true,
  allowSvgStyleTag: true,
  forbidTags: ['foreignObject', 'use', 'animate', 'set', 'animateMotion', 'animateTransform', 'handler'],
};

/** FNV-1a — deterministic render id keeps mermaid output stable across runs. */
function diagramIdFor(source: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `mmd-${(hash >>> 0).toString(16)}`;
}

type MermaidRenderState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; svg: string };

export function MermaidBlock({ source, fallback }: { source: string; fallback: React.ReactNode }) {
  const [state, setState] = useState<MermaidRenderState>({ kind: 'loading' });
  const [renderedSource, setRenderedSource] = useState(source);

  // Render-time adjust (same pattern as useThrottledMarkdownSource): a source
  // change snaps back to the loading placeholder during render instead of a
  // cascading setState at the top of the effect.
  if (renderedSource !== source) {
    setRenderedSource(source);
    setState({ kind: 'loading' });
  }

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(diagramIdFor(source), source))
      .then(({ svg }) => {
        if (!cancelled) setState({ kind: 'ok', svg });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  if (state.kind === 'error') {
    return <>{fallback}</>;
  }
  if (state.kind === 'loading') {
    return <div data-slot="ai-bubble-mermaid" data-state="loading" />;
  }
  return (
    <div
      data-slot="ai-bubble-mermaid"
      data-state="done"
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(state.svg, { ...MERMAID_SANITIZE_OPTIONS }) }}
    />
  );
}
