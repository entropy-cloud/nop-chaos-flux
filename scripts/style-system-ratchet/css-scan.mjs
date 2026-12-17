// CSS lexing and block-state helpers for the M1-WI2 style regression ratchet.

const OPAQUE_AT_RULES = new Set([
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  '-o-keyframes',
  'font-face',
  'property',
  'page',
  'counter-style',
  'font-feature-values',
  'font-palette-values',
]);

// Remove CSS comments but keep newlines, and blank string literal bodies so
// braces/semicolons/!important/color tokens inside them never reach the lexer.
export function stripCssCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ' ';
      i++;
      while (i < n) {
        const c = source[i];
        if (c === '\\') {
          out += c === '\n' ? '\n' : ' ';
          i++;
          if (i < n) {
            out += source[i] === '\n' ? '\n' : ' ';
            i++;
          }
          continue;
        }
        if (c === quote) {
          out += ' ';
          i++;
          break;
        }
        if (c === '\n') break;
        out += ' ';
        i++;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function findBlockClose(code, openIndex, end) {
  let depth = 0;
  let paren = 0;
  let bracket = 0;
  let quote = '';
  for (let i = openIndex; i < end; i++) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    if (paren === 0 && bracket === 0) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return i;
      }
    }
  }
  return end;
}

function splitTopLevel(text, delimiter) {
  const parts = [];
  let start = 0;
  let paren = 0;
  let bracket = 0;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === delimiter && paren === 0 && bracket === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function subjectCompound(selector) {
  let paren = 0;
  let bracket = 0;
  let quote = '';
  let lastCombinator = -1;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    if (paren === 0 && bracket === 0 && (/\s/.test(ch) || ch === '>' || ch === '+' || ch === '~'))
      lastCombinator = i;
  }
  return selector.slice(lastCombinator + 1).trim();
}

function selectorListHasRootSubject(prelude) {
  if (!prelude || prelude.startsWith('@')) return false;
  for (const selector of splitTopLevel(prelude, ',')) {
    if (/^:root(?:\[|:(?!:)|$)/.test(subjectCompound(selector))) return true;
  }
  return false;
}

function parseAtRuleName(prelude) {
  const match = /^@([a-zA-Z-]+)/.exec(prelude);
  return match ? match[1].toLowerCase() : '';
}

function walkCssBlocks(code, start, end, context, visitors) {
  let buffer = '';
  let i = start;
  let paren = 0;
  let bracket = 0;
  let quote = '';
  while (i < end) {
    const ch = code[i];
    if (quote) {
      buffer += ch;
      if (ch === '\\') {
        i++;
        if (i < end) buffer += code[i];
      } else if (ch === quote) quote = '';
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buffer += ch;
      i++;
      continue;
    }
    if (ch === '\\') {
      buffer += ch;
      i++;
      if (i < end) buffer += code[i];
      i++;
      continue;
    }
    if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    if (paren === 0 && bracket === 0) {
      if (ch === ';') {
        visitors.declaration(buffer, context);
        buffer = '';
        i++;
        continue;
      }
      if (ch === '{') {
        const prelude = buffer.trim();
        buffer = '';
        const close = findBlockClose(code, i, end);
        const childContext = enterCssBlock(prelude, context, visitors);
        walkCssBlocks(code, i + 1, close, childContext, visitors);
        i = close + 1;
        continue;
      }
      if (ch === '}') {
        visitors.declaration(buffer, context);
        buffer = '';
        i++;
        continue;
      }
    }
    buffer += ch;
    i++;
  }
  if (buffer.trim()) visitors.declaration(buffer, context);
}

function enterCssBlock(prelude, context, visitors) {
  if (prelude.startsWith('@')) {
    const name = parseAtRuleName(prelude);
    if (name === 'layer') return { ...context, inLayer: true };
    if (name === 'theme') return { ...context, inTheme: true, selector: null };
    if (OPAQUE_AT_RULES.has(name))
      return { ...context, inOpaque: true, selector: null, inTheme: false };
    return context;
  }
  visitors.styleRule(prelude, context);
  return {
    ...context,
    styleDepth: context.styleDepth + 1,
    selector: prelude,
    inTheme: false,
    globalSelector: selectorListHasRootSubject(prelude),
  };
}

export function countUnlayeredRules(code) {
  let unlayered = 0;
  walkCssBlocks(
    code,
    0,
    code.length,
    {
      inLayer: false,
      inOpaque: false,
      inTheme: false,
      styleDepth: 0,
      selector: null,
      globalSelector: false,
    },
    {
      styleRule: (prelude, context) => {
        if (!context.inLayer && !context.inOpaque && context.styleDepth === 0) unlayered++;
      },
      declaration: () => {},
    },
  );
  return unlayered;
}

export function collectGlobalTokenNames(code) {
  const names = new Set();
  walkCssBlocks(
    code,
    0,
    code.length,
    {
      inLayer: false,
      inOpaque: false,
      inTheme: false,
      styleDepth: 0,
      selector: null,
      globalSelector: false,
    },
    {
      styleRule: () => {},
      declaration: (statement, context) => {
        if (!context.inTheme && !context.globalSelector) return;
        if (context.inOpaque) return;
        const match = /^\s*(--[A-Za-z0-9_-]+)\s*:/.exec(statement);
        if (match) names.add(match[1]);
      },
    },
  );
  return names;
}

export function countImportantDeclarations(code) {
  const matches = code.match(/!\s*important\b/gi);
  return matches ? matches.length : 0;
}
