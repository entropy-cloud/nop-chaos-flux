import { jsonrepair } from 'jsonrepair';

/**
 * Repair truncated streamed JSON (e.g. incomplete `function.arguments`) and
 * syntax-highlight it via a token regex. Falls back to the raw text when
 * `jsonrepair` cannot parse (Failure Path `tool-args-truncated`).
 *
 * P2 (FP `highlight-special-chars`): tokens are located on the **raw** pretty
 * JSON *before* HTML-escaping. Each token is then escaped individually and
 * re-emitted wrapped in its highlight span. This guarantees a string literal
 * containing `&`/`<`/`>`/`"` is captured as a single token (the previous
 * escape-then-regex approach fragmented on the first `&` of an entity).
 * XSS safety is preserved: every token substring still passes through
 * `escapeHtml` before reaching the output, and inter-token text is also
 * escaped — no unescaped substring ever lands in the returned HTML.
 */
export function highlightJson(raw: string): string {
  if (!raw) return '';
  let repaired: string;
  try {
    repaired = jsonrepair(raw);
  } catch {
    return escapeHtml(raw);
  }
  const pretty = tryPretty(repaired);
  return tokenizeJson(pretty)
    .map((tok) => {
      const escaped = escapeHtml(tok.text);
      if (tok.kind === 'bool') return `<span class="tok-bool">${escaped}</span>`;
      if (tok.kind === 'key') return `<span class="tok-key">${escaped}</span>`;
      if (tok.kind === 'str') return `<span class="tok-str">${escaped}</span>`;
      if (tok.kind === 'num') return `<span class="tok-num">${escaped}</span>`;
      return escaped;
    })
    .join('');
}

interface JsonToken {
  kind: 'bool' | 'key' | 'str' | 'num' | 'other';
  text: string;
}

/**
 * Walk the pretty-printed JSON string and slice it into tokens. A string
 * literal (double-quoted, with escape handling) immediately followed by
 * optional whitespace + `:` is classified as a `key`; otherwise as a `str`.
 * `true`/`false`/`null` and numbers fall into their own categories; all
 * other punctuation/whitespace is `other`.
 */
function tokenizeJson(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let i = 0;
  const len = text.length;
  const push = (kind: JsonToken['kind'], start: number, end: number): void => {
    if (end > start) tokens.push({ kind, text: text.slice(start, end) });
  };
  while (i < len) {
    const ch = text[i];
    if (ch === '"') {
      // String literal — consume through the closing unescaped quote.
      let j = i + 1;
      while (j < len) {
        const cj = text[j];
        if (cj === '\\') {
          j += 2;
          continue;
        }
        if (cj === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      const strEnd = j;
      // Peek ahead: optional whitespace then ':' → key, else str.
      let k = strEnd;
      while (k < len && (text[k] === ' ' || text[k] === '\t')) k += 1;
      const isKey = text[k] === ':';
      push(isKey ? 'key' : 'str', i, strEnd);
      i = strEnd;
      continue;
    }
    if (/[tfn]/.test(ch)) {
      // Word boundary match for true/false/null.
      const wordMatch = text.slice(i).match(/^(true|false|null)\b/);
      if (wordMatch) {
        push('bool', i, i + wordMatch[0].length);
        i += wordMatch[0].length;
        continue;
      }
    }
    if (ch === '-' || /[0-9]/.test(ch)) {
      const numMatch = text.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        push('num', i, i + numMatch[0].length);
        i += numMatch[0].length;
        continue;
      }
    }
    // Default: accumulate as `other` up to the next token-start character.
    let j = i + 1;
    while (
      j < len &&
      text[j] !== '"' &&
      !/[0-9-]/.test(text[j]) &&
      !/[tfn]/.test(text[j])
    ) {
      j += 1;
    }
    push('other', i, j);
    i = j;
  }
  return tokens;
}

function tryPretty(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
