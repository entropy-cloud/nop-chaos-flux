// DOMPurify requires a spec-compliant DOM; happy-dom's parse/serialize drops
// safe content and strips <p>, so this security-critical test uses jsdom
// (DOMPurify's reference DOM) to assert true sanitization behavior.
// @vitest-environment jsdom

import { createElement } from 'react';
import { render } from '@testing-library/react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import { describe, expect, it } from 'vitest';
import { isSafeNavigationUrl, rehypeStripUnsafeHtml, sanitizeHtml } from './sanitize.js';

describe('sanitizeHtml — controlled HTML sanitization gate', () => {
  it('strips <script> tags entirely', () => {
    const out = sanitizeHtml('<script>alert(1)</script><b>safe</b>');
    expect(out.toLowerCase()).not.toContain('<script');
    expect(out.toLowerCase()).not.toContain('alert');
    expect(out).toContain('<b>safe</b>');
  });

  it('strips inline event handlers like onerror/onload', () => {
    const out = sanitizeHtml('<img src="x.png" onerror="alert(1)">');
    expect(out.toLowerCase()).not.toContain('onerror');
    expect(out.toLowerCase()).not.toContain('alert');
    expect(out.toLowerCase()).toContain('<img');
    expect(out).toContain('x.png');
  });

  it('cleans javascript: URIs from anchors', () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">click</a>');
    expect(out.toLowerCase()).not.toContain('javascript:');
    expect(out.toLowerCase()).not.toContain('alert');
    expect(out).toContain('click');
  });

  it('keeps safe presentational tags', () => {
    const out = sanitizeHtml('<p>hi <b>bold</b> <a href="https://safe.example/">link</a></p>');
    expect(out).toContain('<p>');
    expect(out).toContain('<b>bold</b>');
    expect(out).toContain('https://safe.example/');
    expect(out).toContain('link');
  });

  it('keeps <u> underline marks through the round-trip (plan 480 editor Underline contract pin)', () => {
    const out = sanitizeHtml('<p><u>underlined</u></p>');
    expect(out).toContain('<u>');
    expect(out).toContain('underlined');
  });

  it('keeps <mark> highlight marks through the round-trip (plan 480 Highlight contract pin)', () => {
    const out = sanitizeHtml('<p><mark>highlighted</mark></p>');
    expect(out).toContain('<mark>');
    expect(out).toContain('highlighted');
  });

  it('keeps <img> tags while stripping inline handlers (plan 480 Image contract pin)', () => {
    const out = sanitizeHtml('<img src="https://safe.example/x.png" onerror="alert(1)" alt="x">');
    expect(out).toContain('<img');
    expect(out).toContain('https://safe.example/x.png');
    expect(out.toLowerCase()).not.toContain('onerror');
  });

  it('passes content through unchanged when sanitize is explicitly false (trusted)', () => {
    const payload = '<script>alert(1)</script><b>raw</b>';
    expect(sanitizeHtml(payload, { sanitize: false })).toBe(payload);
  });

  it('defaults to sanitizing when no option is provided', () => {
    const out = sanitizeHtml('<script>alert(1)</script>');
    expect(out.toLowerCase()).not.toContain('<script');
  });

  it('fails closed in an SSR / no-DOM environment (all markup stripped)', () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = undefined;
    try {
      const out = sanitizeHtml('<script>alert(1)</script><b>safe</b><a href="x">l</a>');
      // fail-closed: no markup can leak when there is no live DOM to sanitize
      expect(out).not.toContain('<');
      // text content survives so the payload is never silently swallowed
      expect(out).toContain('alert(1)');
      expect(out).toContain('safe');
      expect(out).toContain('l');
    } finally {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });
});

describe('sanitizeHtml — allowSvg safe-SVG subset (M2-WI2)', () => {
  const SVG_SNIPPET =
    '<svg class="dsh-inline-svg" width="10" height="10" viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg">'
    + '<rect x="1" y="1" width="8" height="8" fill="#4176e6"/><text x="5" y="5" fill="#ffffff">hi</text>'
    + '<path d="M1 1 L9 9" stroke="#22c55e"/></svg>';

  it('strips inline svg by default (html profile unchanged for existing consumers)', () => {
    const out = sanitizeHtml(`<p>a</p>${SVG_SNIPPET}`);
    expect(out.toLowerCase()).not.toContain('<svg');
  });

  it('keeps static svg shapes/text/attributes through the round-trip when allowSvg is set', () => {
    const out = sanitizeHtml(`<p>a</p>${SVG_SNIPPET}`, { allowSvg: true });
    expect(out).toContain('<svg');
    expect(out).toContain('dsh-inline-svg');
    expect(out).toContain('viewBox');
    expect(out).toContain('<rect');
    expect(out).toContain('<text');
    expect(out).toContain('<path');
  });

  it('allowSvg still strips script/handlers/unsafe URIs inside svg', () => {
    const malicious =
      '<svg><script>alert(1)</script><rect onerror="alert(2)" width="4" height="4"/>'
      + '<a href="javascript:alert(3)"><text>x</text></a></svg>';
    const out = sanitizeHtml(malicious, { allowSvg: true });
    expect(out.toLowerCase()).not.toContain('<script');
    expect(out.toLowerCase()).not.toContain('alert');
    expect(out.toLowerCase()).not.toContain('onerror');
    expect(out.toLowerCase()).not.toContain('javascript:');
    expect(out).toContain('<rect');
  });

  it('strips foreignObject already in the allowSvg string pass (DOMPurify svg profile), hast layer stays belt-and-suspenders', () => {
    // DOMPurify's svg profile does NOT permit foreignObject in this version —
    // the string pass removes it. rehypeStripUnsafeHtml keeps it in
    // UNSAFE_HAST_TAGS anyway so a parser-differential reconstitution can
    // never smuggle it back into the ai-bubble tree.
    const withFo = '<svg><foreignObject width="4" height="4"><p>x</p></foreignObject><rect width="4" height="4"/></svg>';
    const out = sanitizeHtml(withFo, { allowSvg: true });
    expect(out).not.toContain('foreignObject');
    expect(out).toContain('<rect');
  });

  it('keeps foreignObject/use/SMIL out of the final tree when composed like the ai-bubble pipeline (string pass → rehype-raw → strip)', () => {
    const withFo = '<svg><foreignObject width="4" height="4"><p>x</p></foreignObject><rect width="4" height="4"/></svg>';
    const source = sanitizeHtml(withFo, { allowSvg: true });
    const { container } = render(
      createElement(ReactMarkdown, { rehypePlugins: [rehypeRaw, rehypeStripUnsafeHtml] }, source),
    );
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('rect')).not.toBeNull();
    expect(container.querySelector('foreignobject')).toBeNull();
    expect(container.textContent).not.toContain('x');
  });

  it('keeps <style> forbidden even with allowSvg unless allowSvgStyleTag is set', () => {
    const withStyle = '<svg><style>.a{fill:red}</style><rect width="4" height="4"/></svg>';
    expect(sanitizeHtml(withStyle, { allowSvg: true })).not.toContain('<style');
    expect(sanitizeHtml(withStyle, { allowSvg: true, allowSvgStyleTag: true })).toContain('<style');
    // the style-tag escape hatch never applies without the svg profile
    expect(sanitizeHtml('<style>.b{}</style><b>x</b>', { allowSvgStyleTag: true })).not.toContain('<style');
  });

  it('forbidTags merges with the default style forbid (mermaid injection path)', () => {
    const out = sanitizeHtml(
      '<svg><foreignObject width="4" height="4"/><rect width="4" height="4"/></svg>',
      { allowSvg: true, forbidTags: ['foreignObject'] },
    );
    expect(out).not.toContain('foreignObject');
    expect(out).toContain('<rect');
    // default forbid still applies alongside the merge
    expect(sanitizeHtml('<svg><style>.c{}</style></svg>', { allowSvg: true, forbidTags: ['foreignObject'] })).not.toContain('<style');
  });

  it('fails closed in SSR / no-DOM even with allowSvg', () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = undefined;
    try {
      const out = sanitizeHtml(SVG_SNIPPET, { allowSvg: true });
      expect(out).not.toContain('<');
      expect(out).toContain('hi');
    } finally {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });
});

describe('isSafeNavigationUrl — URL protocol allowlist for navigation hrefs', () => {
  it('allows http/https/mailto/tel schemes', () => {
    expect(isSafeNavigationUrl('https://safe.example/')).toBe(true);
    expect(isSafeNavigationUrl('http://example.com')).toBe(true);
    expect(isSafeNavigationUrl('mailto:dev@example.com')).toBe(true);
    expect(isSafeNavigationUrl('tel:+1234567890')).toBe(true);
  });

  it('allows data: download links (opaque-origin navigation, export flow)', () => {
    expect(isSafeNavigationUrl('data:text/csv;base64,YSxiLGM=')).toBe(true);
    expect(isSafeNavigationUrl('data:application/octet-stream;base64,AA==')).toBe(true);
  });

  it('allows scheme-less relative URLs', () => {
    expect(isSafeNavigationUrl('/relative/path')).toBe(true);
    expect(isSafeNavigationUrl('#anchor')).toBe(true);
    expect(isSafeNavigationUrl('./sibling')).toBe(true);
    expect(isSafeNavigationUrl('../up')).toBe(true);
    expect(isSafeNavigationUrl('plain-path')).toBe(true);
  });

  it('rejects javascript:/vbscript:/blob:/file: URIs (case-insensitive)', () => {
    expect(isSafeNavigationUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeNavigationUrl('JaVaScRiPt:alert(1)')).toBe(false);
    expect(isSafeNavigationUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeNavigationUrl('blob:https://example.com/abc')).toBe(false);
    expect(isSafeNavigationUrl('file:///etc/passwd')).toBe(false);
  });

  it('allows blob: only when the download option is set (15-02 export-link contract)', () => {
    const blob = 'blob:https://example.com/7c0f1c1f-2a1f-4c0f-8b0f-0f0f0f0f0f0f';
    expect(isSafeNavigationUrl(blob, { download: true })).toBe(true);
    // without download the conservative fail-safe holds: blob: stays rejected
    expect(isSafeNavigationUrl(blob)).toBe(false);
    expect(isSafeNavigationUrl(blob, {})).toBe(false);
    expect(isSafeNavigationUrl(blob, { download: false })).toBe(false);
    // the download channel never unlocks script-execution schemes
    expect(isSafeNavigationUrl('javascript:alert(1)', { download: true })).toBe(false);
    expect(isSafeNavigationUrl('file:///etc/passwd', { download: true })).toBe(false);
  });
});

describe('rehypeStripUnsafeHtml', () => {
  function element(tagName: string, properties: Record<string, unknown> = {}, children: unknown[] = []) {
    return { type: 'element', tagName, properties, children };
  }

  it('removes executable elements, event-handler properties and unsafe URLs from the parsed tree', () => {
    const tree = {
      type: 'root',
      children: [
        element('script', {}, [{ type: 'text', value: 'alert(1)' }]),
        element('p', { className: ['note'] }, [
          element('img', { src: 'x', onError: 'alert(1)', onerror: 'alert(2)', alt: 'pic' }),
          element('a', { href: 'javascript:alert(1)' }, [{ type: 'text', value: 'bad' }]),
          element('a', { href: 'https://example.com', title: 't' }, [{ type: 'text', value: 'ok' }]),
          element('iframe', { srcDoc: '<script>alert(1)</script>' }),
        ]),
        element('style', {}, [{ type: 'text', value: 'body{}' }]),
      ],
    };

    rehypeStripUnsafeHtml()(tree as never);

    expect(tree.children.map((child) => child.tagName)).toEqual(['p']);
    const paragraph = tree.children[0] as ReturnType<typeof element>;
    const [img, badLink, goodLink] = paragraph.children as ReturnType<typeof element>[];
    expect(paragraph.children).toHaveLength(3);
    expect(paragraph.properties).toEqual({ className: ['note'] });
    expect(img.properties).toEqual({ src: 'x', alt: 'pic' });
    expect(badLink.properties).toEqual({});
    expect(goodLink.properties).toEqual({ href: 'https://example.com', title: 't' });
  });

  // plan 861: parser-normalized javascript: variants must be stripped too
  // (the tree pass shares isSafeNavigationUrl with link/button).
  it.each([[' javascript:alert(1)'], ['java\nscript:alert(1)'], ['\u0001javascript:alert(1)']])(
    'strips parser-normalized javascript: href %j from the parsed tree',
    (href) => {
      const tree = { type: 'root', children: [element('a', { href }, [{ type: 'text', value: 'x' }])] };
      rehypeStripUnsafeHtml()(tree as never);
      expect((tree.children[0] as ReturnType<typeof element>).properties).toEqual({});
    },
  );

  it('strips unsanitized raw HTML that reaches react-markdown through rehype-raw', () => {
    const { container } = render(
      createElement(
        ReactMarkdown,
        { rehypePlugins: [rehypeRaw, rehypeStripUnsafeHtml] },
        'hello <img src="x" onerror="alert(1)"> <a href="javascript:alert(1)">x</a> <script>alert(1)</script>',
      ),
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')?.getAttribute('onerror')).toBeNull();
    expect(container.querySelector('a')?.getAttribute('href')).toBeNull();
  });

  it('keeps static <svg> but still strips SMIL/MathML executable elements from rehype-raw output (M2-WI2 narrows P1-MA2.2-004)', () => {
    const { container } = render(
      createElement(
        ReactMarkdown,
        { rehypePlugins: [rehypeRaw, rehypeStripUnsafeHtml] },
        'safe <svg viewBox="0 0 10 10"><rect width="10" height="10"/><animate attributeName="href" values="javascript:alert(1)"/></svg><math><mtext>x</mtext></math>',
      ),
    );
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('rect')).not.toBeNull();
    expect(container.querySelector('animate')).toBeNull();
    expect(container.querySelector('math')).toBeNull();
    expect(container.textContent).toContain('safe');
  });

  it('strips SMIL/MathML tags (svg now kept) directly in the HAST tree (M2-WI2 narrows P1-MA2.2-004)', () => {
    const dangerousTags = [
      'math',
      'foreignObject',
      'animate',
      'set',
      'animateMotion',
      'animateTransform',
      'use',
      'handler',
    ];
    const tree = {
      type: 'root',
      children: [
        ...dangerousTags.map((tag) => element(tag, {}, [])),
        element('svg', {}, [element('rect', {}, [])]),
        element('p', {}, [{ type: 'text', value: 'kept' }]),
      ],
    };
    rehypeStripUnsafeHtml()(tree as never);
    expect(tree.children.map((child) => child.tagName)).toEqual(['svg', 'p']);
  });
});
