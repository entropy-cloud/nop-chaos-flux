import DOMPurify from 'dompurify';
import { isSafeNavigationUrl } from '@nop-chaos/flux-core';

export { isSafeNavigationUrl };

export interface SanitizeOptions {
  /**
   * When `false`, the input is returned unchanged as an explicit trusted
   * escape hatch. The caller assumes full responsibility for the content.
   * Defaults to `true` (sanitize on).
   */
  sanitize?: boolean;
  /**
   * M2-WI2: additionally allow the static SVG subset via DOMPurify's svg +
   * svgFilters profiles. Default `false` keeps the html-only profile so the
   * four existing consumers keep today's behavior. Script tags, `on*`
   * handlers and unsafe URIs inside svg stay stripped regardless.
   */
  allowSvg?: boolean;
  /**
   * Only meaningful together with `allowSvg`: also keep `<style>` elements
   * (mermaid emits scoped diagram CSS inside its svg). The markdown source
   * path must never set this — untrusted `<style>` would restyle the page.
   */
  allowSvgStyleTag?: boolean;
  /**
   * Extra tags to forbid, merged with the default `['style']`. The mermaid
   * injection path uses it to keep `foreignObject`/`use`/SMIL animation out
   * of the library output even though that path bypasses the hast layer.
   */
  forbidTags?: string[];
}

const DEFAULT_FORBID_TAGS = ['style'];

/**
 * Sanitize an HTML string against XSS payloads using DOMPurify.
 *
 * Strategy (controlled-rendering security gate):
 * - `sanitize: false` (explicit trusted) → passthrough, caller's risk.
 * - default (`sanitize` omitted / `true`) → run DOMPurify with its safe HTML
 *   allowlist, which strips `<script>`, inline event handlers (`onerror` …)
 *   and dangerous URIs (`javascript:`). Common presentational tags
 *   (a/p/img/table/code/b …) are preserved.
 * - SSR / no-DOM environment → fail-closed: strip every tag so no markup can
 *   leak when there is no live DOM to sanitize against.
 *
 * This fills the content-rendering XSS sanitize dimension that
 * `docs/architecture/security-design-requirements.md` (permission / dynamic
 * execution / fail-closed) does not itself cover.
 */
export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
  if (options.sanitize === false) {
    return html;
  }

  if (typeof window === 'undefined' || !DOMPurify.isSupported) {
    // Fail-closed when no DOM is available (SSR): iteratively strip tags to a
    // fixed point and escape any residual angle brackets so nested payloads like
    // `<<script>script>` or unclosed `<img onerror=...` can never emit live markup.
    let stripped = html;
    let prev: string;
    do {
      prev = stripped;
      stripped = stripped.replace(/<[^>]*>/g, '');
    } while (stripped !== prev);
    return stripped.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const forbidTags = new Set(DEFAULT_FORBID_TAGS);
  if (options.allowSvg && options.allowSvgStyleTag) {
    forbidTags.delete('style');
  }
  for (const tag of options.forbidTags ?? []) {
    forbidTags.add(tag.toLowerCase());
  }

  return DOMPurify.sanitize(html, {
    USE_PROFILES: options.allowSvg ? { html: true, svg: true, svgFilters: true } : { html: true },
    FORBID_TAGS: Array.from(forbidTags),
  });
}

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const UNSAFE_HAST_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'base',
  'link',
  'meta',
  'noscript',
  'template',
  // SMIL/MathML executable elements (P1-MA2.2-004, narrowed by M2-WI2): static
  // `<svg>` now passes through (the source string was already sanitized with
  // the svg profile), but `<animate>`/`<set>` can rewrite parent `href`/event
  // attributes at runtime without carrying a static unsafe property.
  // `foreignObject`/`use` stay forbidden — DOMPurify's svg profile permits
  // them, so this tree pass is the only gate against smuggling vectors.
  'math',
  'foreignobject',
  'animate',
  'set',
  'animatemotion',
  'animatetransform',
  'use',
  'handler',
]);

const URL_HAST_PROPERTIES = new Set(['href', 'src', 'action', 'formAction', 'xLinkHref', 'poster', 'cite', 'background']);

function stripUnsafeHastProperties(properties: Record<string, unknown>): void {
  for (const name of Object.keys(properties)) {
    const value = properties[name];
    if (/^on/i.test(name) || name === 'srcDoc' || name === 'srcdoc') {
      delete properties[name];
    } else if (URL_HAST_PROPERTIES.has(name) && typeof value === 'string' && !isSafeNavigationUrl(value)) {
      delete properties[name];
    }
  }
}

function stripUnsafeHastChildren(node: HastNode): void {
  if (!node.children) {
    return;
  }
  node.children = node.children.filter(
    (child) => !(child.type === 'element' && child.tagName && UNSAFE_HAST_TAGS.has(child.tagName.toLowerCase())),
  );
  for (const child of node.children) {
    if (child.type === 'element' && child.properties) {
      stripUnsafeHastProperties(child.properties);
    }
    stripUnsafeHastChildren(child);
  }
}

/**
 * Rehype plugin that re-checks the parsed HTML tree after `rehype-raw`.
 * `sanitizeHtml` cleans the markdown source as a string, but `rehype-raw`
 * re-parses that string with a different parser, so a parser-differential
 * mutation could reconstitute markup between the two steps. This pass removes
 * executable elements, inline event-handler properties and unsafe URL
 * properties from the final tree that React will render.
 */
export function rehypeStripUnsafeHtml() {
  return (tree: HastNode) => {
    stripUnsafeHastChildren(tree);
  };
}
