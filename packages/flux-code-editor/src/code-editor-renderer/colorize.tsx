import type { HighlightStyle } from '@codemirror/language';
import { defaultHighlightStyle } from '@codemirror/language';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { highlightTree } from '@lezer/highlight';
import { getLanguageParser } from '../extensions/base.js';
import type { EditorLanguage } from '../types.js';
export interface ColorizeViewProps {
  value: string;
  language: EditorLanguage;
  editorTheme: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
}
interface HighlightRange {
  from: number;
  to: number;
  classes: string;
}
function resolveHighlightStyle(editorTheme: 'light' | 'dark'): HighlightStyle {
  return editorTheme === 'dark' ? oneDarkHighlightStyle : defaultHighlightStyle;
}
// PF-10: style-mod's getRules() re-joins the full ruleset on every call, yet
// only the two module-level HighlightStyle constants above can reach it. Cache
// the rules string per style so per-render cost drops to one Map lookup; the
// cached string content is identical to a fresh getRules() result, so the
// content-keyed injection adjudication below is unchanged.
const colorizeRulesCache = new WeakMap<HighlightStyle, string>();
function getColorizeRules(highlightStyle: HighlightStyle): string {
  const cached = colorizeRulesCache.get(highlightStyle);
  if (cached !== undefined) {
    return cached;
  }
  const rules = highlightStyle.module?.getRules() ?? '';
  colorizeRulesCache.set(highlightStyle, rules);
  return rules;
}
interface ColorizeResult {
  ranges: HighlightRange[] | null;
  fallback: boolean;
}
function buildColorize(
  code: string,
  language: EditorLanguage,
  highlightStyle: HighlightStyle,
): ColorizeResult {
  const parser = getLanguageParser(language);
  if (!parser) {
    return { ranges: null, fallback: true };
  }
  try {
    const tree = parser.parse(code);
    const ranges: HighlightRange[] = [];
    highlightTree(tree, highlightStyle, (from, to, classes) => {
      if (from < to && classes) ranges.push({ from, to, classes });
    });
    ranges.sort((a, b) => a.from - b.from || a.to - b.to);
    return { ranges, fallback: false };
  } catch {
    return { ranges: null, fallback: true };
  }
}
function renderHighlighted(code: string, ranges: HighlightRange[] | null): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  if (!ranges || ranges.length === 0) {
    parts.push(code);
    return parts;
  }
  let pos = 0;
  let key = 0;
  for (const range of ranges) {
    if (range.from > pos) {
      parts.push(code.slice(pos, range.from));
    }
    if (range.to > range.from) {
      parts.push(
        <span key={`tok-${key++}`} className={range.classes}>
          {code.slice(range.from, range.to)}
        </span>,
      );
    }
    pos = Math.max(pos, range.to);
  }
  if (pos < code.length) {
    parts.push(code.slice(pos));
  }
  return parts;
}
const injectedColorizeRules = new Map<string, HTMLStyleElement>();

// Content-derived short discriminant for the head style attribute (djb2). The
// Map itself is keyed by the full rules content, so equal rulesets share one
// element and different rulesets never collide on it.
function colorizeRulesKey(cssRules: string): string {
  let hash = 5381;
  for (let i = 0; i < cssRules.length; i++) {
    hash = ((hash << 5) + hash + cssRules.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

// ARCH-02 adjudication (plan 2026-12-26-code-health-wave-2): lezer-generated
// highlight rules are delivered as a monotonic ruleset-keyed head singleton
// instead of a per-instance inline <style>. Elements are never removed on theme
// switch — a stale ruleset is inert because token span classes come only from
// the active HighlightStyle, and removal would race sibling instances sharing
// the same ruleset. Render-phase injection keeps the pre-paint delivery timing
// of the old inline style; it is idempotent under StrictMode/concurrent discards
// (content-keyed) and self-heals if the head element is removed externally.
export function ensureColorizeRulesInjected(cssRules: string): void {
  if (!cssRules || typeof document === 'undefined') {
    return;
  }
  const existing = injectedColorizeRules.get(cssRules);
  if (existing?.isConnected) {
    return;
  }
  const element = document.createElement('style');
  element.setAttribute('data-colorize-rules', colorizeRulesKey(cssRules));
  element.textContent = cssRules;
  document.head.appendChild(element);
  injectedColorizeRules.set(cssRules, element);
}

export function ColorizeView({ value, language, editorTheme, className, style }: ColorizeViewProps) {
  const code = value ?? '';
  const highlightStyle = resolveHighlightStyle(editorTheme);
  const result = buildColorize(code, language, highlightStyle);
  ensureColorizeRulesInjected(getColorizeRules(highlightStyle));
  const content = renderHighlighted(code, result.ranges);
  return (
    <pre
      data-colorize=""
      data-colorize-language={language}
      data-colorize-theme={editorTheme}
      data-colorize-fallback={result.fallback ? '' : undefined}
      className={className}
      style={style}
    >
      <code>{content}</code>
    </pre>
  );
}
