// Parser-backed source string extraction and token/color counters for the
// M1-WI2 style regression ratchet.

import path from 'node:path';
import ts from 'typescript';

// --- source string extraction -------------------------------------------------

function collectTsStrings(sourceFile) {
  const strings = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      strings.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return strings;
}

function collectJsonStrings(value, out) {
  if (typeof value === 'string') {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectJsonStrings(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      out.push(key);
      collectJsonStrings(nested, out);
    }
  }
}

export function extractSourceStrings(relPath, text) {
  if (relPath.toLowerCase().endsWith('.json')) {
    const out = [];
    collectJsonStrings(JSON.parse(text), out);
    return out;
  }
  const ext = path.extname(relPath).toLowerCase();
  const kind =
    ext === '.tsx'
      ? ts.ScriptKind.TSX
      : ext === '.ts'
        ? ts.ScriptKind.TS
        : ext === '.jsx'
          ? ts.ScriptKind.JSX
          : ts.ScriptKind.JS;
  const sourceFile = ts.createSourceFile(relPath, text, ts.ScriptTarget.Latest, true, kind);
  return collectTsStrings(sourceFile);
}

// --- arbitrary-value utility tokens ------------------------------------------

function splitWhitespaceTokens(content) {
  const tokens = [];
  let start = -1;
  let bracket = 0;
  let paren = 0;
  let quote = '';
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      if (start < 0) start = i;
      continue;
    }
    if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    if (/\s/.test(ch) && bracket === 0 && paren === 0) {
      if (start >= 0) {
        tokens.push(content.slice(start, i));
        start = -1;
      }
      continue;
    }
    if (start < 0) start = i;
  }
  if (start >= 0) tokens.push(content.slice(start));
  return tokens;
}

function splitColonSegments(token) {
  const segments = [];
  let start = 0;
  let bracket = 0;
  let paren = 0;
  let quote = '';
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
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
    else if (ch === ':' && bracket === 0 && paren === 0) {
      segments.push(token.slice(start, i));
      start = i + 1;
    }
  }
  segments.push(token.slice(start));
  return segments;
}

function findMatchingBracket(text, openIndex) {
  let depth = 0;
  let quote = '';
  for (let i = openIndex; i < text.length; i++) {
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
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function bracketBodyHasStructuralMarker(text, openIndex, closeIndex) {
  let quote = '';
  for (let i = openIndex + 1; i < closeIndex; i++) {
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
    if (ch === '&' || ch === ':') return true;
  }
  return false;
}

function isArbitraryUtilityToken(token) {
  for (const segment of splitColonSegments(token)) {
    if (!segment) continue;
    const prefix = /^!?-?[a-z][a-z0-9-]*-\[/.exec(segment);
    if (prefix) {
      const openIndex = segment.indexOf('[', prefix.index);
      if (openIndex >= 0 && findMatchingBracket(segment, openIndex) !== -1) return true;
    }
    if (segment.startsWith('[')) {
      const closeIndex = findMatchingBracket(segment, 0);
      if (closeIndex !== -1 && bracketBodyHasStructuralMarker(segment, 0, closeIndex)) return true;
    }
  }
  return false;
}

// --- literal colors -----------------------------------------------------------

function findMatchingParen(text, openIndex) {
  let depth = 0;
  let quote = '';
  for (let i = openIndex; i < text.length; i++) {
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
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function countLiteralColors(text) {
  let count = 0;
  const hexMatches = text.match(/#[0-9a-fA-F]{3,8}\b/g);
  if (hexMatches) count += hexMatches.length;
  const colorFunction = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color|hwb)\s*\(/gi;
  for (const match of text.matchAll(colorFunction)) {
    const openIndex = text.indexOf('(', match.index);
    if (openIndex < 0) continue;
    const closeIndex = findMatchingParen(text, openIndex);
    if (closeIndex === -1) continue;
    const body = text.slice(openIndex + 1, closeIndex);
    if (!/\bvar\s*\(/i.test(body)) count++;
  }
  return count;
}

export function countArbitraryUtilityTokens(strings) {
  let count = 0;
  for (const content of strings) {
    for (const token of splitWhitespaceTokens(content)) {
      if (isArbitraryUtilityToken(token)) count++;
    }
  }
  return count;
}
