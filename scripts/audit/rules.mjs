import {
  createResult,
  findMatchingBrace,
  findMatchingParen,
  findStatementEnd,
  getCodeTextForLine,
  getLineNumber,
  hasTopLevelComma,
  isCodePosition,
  isTestFile,
  scanTopLevelLets,
} from './shared.mjs';
import { runtimeRawSchemaAliasRules } from './runtime-raw-schema-alias-rules.mjs';
import { react19OptimizationRules } from './react19-rules.mjs';
import { canvasWrapperA11yRules } from './canvas-a11y-rules.mjs';
import { rendererMarkerRules } from './marker-rules.mjs';

export { react19OptimizationRules } from './react19-rules.mjs';
export { canvasWrapperA11yRules } from './canvas-a11y-rules.mjs';
export { rendererMarkerRules } from './marker-rules.mjs';

const allowedFieldFrameOwnerPrefixes = ['packages/flux-react/src/'];
const documentedFieldFrameBypassAllowlist = new Set([
  'packages/flux-renderers-form-advanced/src/variant-field/variant-field-view.tsx',
]);

const knownReactiveReadSafePaths = [
  /^apps\/playground\/src\/pages\//,
  /^packages\/flux-react\/src\/schema-renderer\.tsx$/,
  /^packages\/flux-renderers-form\/src\/field-utils\.tsx$/,
  /^packages\/flux-renderers-form\/src\/renderers\/form\.tsx$/,
  /\/test-support\.tsx$/,
];

const knownSafeFireAndForgetPatterns = [
  /\b(?:currentForm|parentForm)\.(?:validateField|validateSubtree|validateAll)\b/,
  /\bcurrentValidationScope\.validateAt\b/,
  /\b(?:ctx|ownerRuntime)\.revalidateDependents\b/,
  /\b(?:handleSave|runSave|handleQuerySubmit|invokeAction|setSelectionTarget|refreshDerivedState|refreshFieldSources)\b/,
  /\b(?:handleContextCopy|handleContextCut|handleContextPaste|handleContextClear|handleContextSort|handleContextFilterBySelectedValue|handleContextClearFilter|handleContextMerge|handleContextUnmerge|handleContextFreeze|handleContextUnfreeze|handleContextInsertRow|handleContextInsertRowBelow|handleContextDeleteRow|handleContextInsertColumn|handleContextInsertColumnRight|handleContextDeleteColumn)\b/,
  /\bbridge\.dispatch\b/,
  /\bPromise\.resolve\(\)\.then\(/,
  /\b(?:runRequest|runReaction)\b/,
];

const knownAsyncSafePaths = [
  /^packages\/flux-runtime\/src\/async-data\//,
  /^packages\/spreadsheet-renderers\/src\/spreadsheet-grid\/spreadsheet-grid-context-menu\.tsx$/,
  /^packages\/spreadsheet-renderers\/src\/spreadsheet-interactions\/use-selection\.ts$/,
  /^packages\/report-designer-renderers\/src\/report-spreadsheet-canvas\.tsx$/,
  /^packages\/report-designer-core\/src\/core\.ts$/,
  /^packages\/flow-designer-renderers\/src\/designer-toolbar\.tsx$/,
  /^packages\/flux-renderers-data\/src\/table-renderer\/table-quick-edit-cell\.tsx$/,
  /^packages\/word-editor-renderers\/src\/word-editor-page\.tsx$/,
  /^packages\/flux-renderers-data\/src\/crud-renderer\.tsx$/,
  /^packages\/flux-renderers-form\/src\/renderers\/form\.tsx$/,
];

function shouldIgnoreReactiveRenderRead(relativePath, lineText, content, line) {
  if (knownReactiveReadSafePaths.some((pattern) => pattern.test(relativePath))) {
    return true;
  }

  if (lineText.includes('=>')) {
    return true;
  }

  const lines = content.split(/\r?\n/);
  const windowStart = Math.max(0, line - 20);
  const windowEnd = Math.min(lines.length, line + 1);
  const windowText = lines.slice(windowStart, windowEnd).join('\n');

  if (windowText.includes('registerField({')) {
    return true;
  }

  if (
    windowText.includes('getValue() {') ||
    windowText.includes('validate() {') ||
    windowText.includes('validateChild(')
  ) {
    return true;
  }

  if (windowText.includes('fetcher<') || windowText.includes('fetcher(')) {
    return true;
  }

  return false;
}

function shouldIgnoreAsyncFailure(relativePath, lineText, content, line) {
  if (knownAsyncSafePaths.some((pattern) => pattern.test(relativePath))) {
    return true;
  }

  if (lineText.includes('.catch(')) {
    return true;
  }

  if (knownSafeFireAndForgetPatterns.some((pattern) => pattern.test(lineText))) {
    return true;
  }

  const lines = content.split(/\r?\n/);
  const windowStart = Math.max(0, line - 25);
  const windowEnd = Math.min(lines.length, line + 5);
  const windowText = lines.slice(windowStart, windowEnd).join('\n');

  if (
    windowText.includes('onClick={() => void') ||
    windowText.includes('onMouseDown={(e) =>') ||
    windowText.includes('onBlurCapture')
  ) {
    return true;
  }

  if (
    windowText.includes('try {') &&
    (windowText.includes('catch') || windowText.includes('finally'))
  ) {
    return true;
  }

  if (windowText.includes('setTimeout(() => {')) {
    return true;
  }

  return false;
}

function shouldIgnoreTestGlobalPatch(lineText, content) {
  const trimmed = lineText.trim();

  if (trimmed.includes('window.__NOP_DEBUGGER__')) {
    if (
      content.includes('delete window.__NOP_DEBUGGER__') ||
      content.includes('vi.unstubAllGlobals()')
    ) {
      return true;
    }
  }

  return false;
}

function scanCatchWithoutStructuredFailurePath({ rule, relativePath, content }) {
  const results = [];
  const catchPattern = /\bcatch\s*(?:\([^)]*\))?\s*\{/g;
  let match;

  while ((match = catchPattern.exec(content)) !== null) {
    const blockStart = content.indexOf('{', match.index);
    const blockEnd = findMatchingBrace(content, blockStart);
    if (blockEnd < 0) {
      continue;
    }

    const body = content.slice(blockStart + 1, blockEnd).trim();
    const normalized = body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .trim();
    const hasStructuredFailurePath =
      /\bthrow\b/.test(normalized) ||
      /\b(?:monitor|telemetry|diagnostic|diagnostics|reportError|reportRuntimeHostIssue|onError|errorHandler)\b/.test(
        normalized,
      ) ||
      /\bset[A-Z]\w*(?:Error|Failure|Status)\b/.test(normalized) ||
      /\b(?:toast|notify)\s*\(/.test(normalized) ||
      /\bcause\s*:/.test(normalized);
    const looksSwallowed =
      normalized.length === 0 ||
      /^(?:void\s+\w+\s*;?\s*)+$/.test(normalized) ||
      !hasStructuredFailurePath;

    if (looksSwallowed) {
      results.push(
        createResult(
          rule,
          relativePath,
          getLineNumber(content, match.index),
          content.split(/\r?\n/)[getLineNumber(content, match.index) - 1] ?? '',
          'catch without structured failure path',
        ),
      );
    }
  }

  return results;
}

function scanThenWithoutCatch({ rule, relativePath, content }) {
  const results = [];
  const thenPattern = /\.then\s*\(/g;
  let match;

  while ((match = thenPattern.exec(content)) !== null) {
    const thenOpenIndex = content.indexOf('(', match.index);
    const thenCloseIndex = findMatchingParen(content, thenOpenIndex);
    if (thenCloseIndex < 0) {
      continue;
    }

    const statementStart = content.lastIndexOf('\n', match.index) + 1;
    const statementEnd = findStatementEnd(content, statementStart);
    const statement = content.slice(statementStart, statementEnd + 1);
    const line = getLineNumber(content, match.index);
    const lineText = content.split(/\r?\n/)[line - 1] ?? '';
    const thenArgs = content.slice(thenOpenIndex + 1, thenCloseIndex);

    if (
      statement.includes('.catch(') ||
      statement.trim().startsWith('return ') ||
      statement.includes('import(') ||
      hasTopLevelComma(thenArgs)
    ) {
      continue;
    }

    if (shouldIgnoreAsyncFailure(relativePath, lineText, content, line)) {
      continue;
    }

    results.push(createResult(rule, relativePath, line, lineText, 'then chain without catch'));
  }

  return results;
}

function scanBroadScopeSelectors({ rule, relativePath, content }) {
  const results = [];
  const selectorPattern = /\buseScopeSelector\s*\(/g;
  let match;

  while ((match = selectorPattern.exec(content)) !== null) {
    if (!isCodePosition(content, match.index)) {
      continue;
    }

    const openIndex = content.indexOf('(', match.index);
    const closeIndex = findMatchingParen(content, openIndex);
    if (closeIndex < 0) {
      continue;
    }

    const callText = content.slice(match.index, closeIndex + 1);
    if (/\bpaths\s*:/.test(callText)) {
      continue;
    }

    const line = getLineNumber(content, match.index);
    const lineText = content.split(/\r?\n/)[line - 1] ?? '';
    results.push(
      createResult(rule, relativePath, line, lineText, 'useScopeSelector without paths'),
    );
  }

  return results;
}

function scanJsonStringifyChangeDetection({ rule, relativePath, content }) {
  const results = [];
  const lines = content.split(/\r?\n/);
  const pattern = /\bJSON\.stringify\s*\(/g;
  let match;

  while ((match = pattern.exec(content)) !== null) {
    if (!isCodePosition(content, match.index)) {
      continue;
    }

    const line = getLineNumber(content, match.index);
    const windowStart = Math.max(0, line - 3);
    const windowEnd = Math.min(lines.length, line + 3);
    const windowText = lines
      .slice(windowStart, windowEnd)
      .map((_, windowLine) => getCodeTextForLine(content, windowStart + windowLine + 1))
      .join('\n');
    const lineText = lines[line - 1] ?? '';

    const looksLikeSerialization =
      /\b(?:localStorage|sessionStorage|fetch|Request|Response|Blob|postMessage|writeFile|setItem)\b/.test(
        windowText,
      ) ||
      /\b(?:body|payload|clipboardData)\b\s*:/.test(windowText) ||
      /JSON\.stringify\([^\n]+,\s*null\s*,\s*2\s*\)/.test(windowText) ||
      /\b(?:append|serialize|parse|format|stringifyDebugValue|stringifyAuditValue)\b/.test(
        windowText,
      );
    const looksLikeChangeDetection =
      /\b(?:useMemo|useEffect|useCallback)\b/.test(windowText) ||
      /(?:===|!==|==|!=)/.test(windowText) ||
      /(?:Key|key|Hash|hash)\s*=/.test(windowText);

    if (!looksLikeSerialization && looksLikeChangeDetection) {
      results.push(
        createResult(rule, relativePath, line, lineText, 'JSON.stringify change detection'),
      );
    }
  }

  return results;
}

function scanBareDataSlotSelectors({ rule, relativePath, content }) {
  const results = [];
  const lines = content.split(/\r?\n/);
  let parenDepth = 0;
  // Last structural/non-blank character of the preceding lines. A line that
  // starts with [data-slot while a selector prelude is still open (previous
  // character is not `{`, `}`, `;` or `,`) is a continuation of a selector
  // whose first compound already carried the scoping selector, not a bare
  // top-level selector. Prettier reflows long selector lists across lines, so
  // the line-based heuristic must not flag those continuations.
  let lastSignificantChar = '';

  for (let index = 0; index < lines.length; index += 1) {
    const lineText = lines[index] ?? '';
    const codeText = getCodeTextForLine(content, index + 1);
    const trimmed = codeText.trim();
    // A line continuing a functional pseudo-class argument list (`:is(`,
    // `:where(`, `:not(`, `:has(`) is scoped by the selector that opened it;
    // the line-based heuristic must not read it as a bare top-level selector.
    const continuesArgumentList = parenDepth > 0;
    const continuesSelector = lastSignificantChar !== '' && !/[{};,]/.test(lastSignificantChar);

    if (trimmed.includes('[data-slot') && !continuesArgumentList && !continuesSelector) {
      if (
        /^(?:>|\+|~|,)?\s*\[data-slot/.test(trimmed) &&
        !/^\[data-slot[^\]]+\]\.[A-Za-z_-]/.test(trimmed)
      ) {
        results.push(
          createResult(rule, relativePath, index + 1, lineText, 'bare [data-slot] selector'),
        );
      }
    }

    parenDepth += countUnquotedParens(codeText);
    for (const char of codeText) {
      if (!/\s/.test(char)) lastSignificantChar = char;
    }
  }

  return results;
}

/** Net `(` − `)` count outside quoted strings (CSS attribute values may hold parens). */
function countUnquotedParens(text) {
  let depth = 0;
  let quote = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
  }
  return depth;
}

export const reactiveRenderReadRules = [
  {
    id: 'reactive-render-read',
    severity: 'high',
    description: 'Possible imperative scope/store read in render-sensitive code',
    include: (filePath) => /\.(tsx|jsx)$/.test(filePath) && !isTestFile(filePath),
    patterns: [
      /\bscope\.get\s*\(/g,
      /\bscope\.read\s*\(/g,
      /\bscope\.readOwn\s*\(/g,
      /\b(?:runtime|store)\.getState\s*\(/g,
    ],
    filterMatch: ({ match, relativePath, lineText, content, line }) => {
      if (!isCodePosition(content, match.index)) {
        return false;
      }
      return !shouldIgnoreReactiveRenderRead(relativePath, lineText, content, line);
    },
  },
  {
    id: 'broad-scope-selector',
    severity: 'medium',
    description: 'useScopeSelector call has no explicit paths option',
    include: (filePath) => {
      return (
        /\.(tsx|jsx)$/.test(filePath) &&
        !isTestFile(filePath) &&
        !filePath.includes('/test-support')
      );
    },
    scanWithContent: scanBroadScopeSelectors,
  },
];

export const asyncFailureRules = [
  {
    id: 'void-promise-no-catch',
    severity: 'high',
    description: 'Possible fire-and-forget async with no explicit local failure path',
    include: (filePath) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath) && !isTestFile(filePath),
    patterns: [
      /\bvoid\s+[A-Za-z_$][\w$.]*\([^;\n]*\)\s*;?/g,
      /\.then\s*\([^\n]*\)\s*\.finally\s*\(/g,
    ],
    filterMatch: ({ match, relativePath, lineText, content, line }) => {
      if (!isCodePosition(content, match.index)) {
        return false;
      }
      return !shouldIgnoreAsyncFailure(relativePath, lineText, content, line);
    },
  },
  {
    id: 'then-chain-no-catch',
    severity: 'medium',
    description: 'Promise .then() chain appears to have no local catch path',
    include: (filePath) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath) && !isTestFile(filePath),
    scanWithContent: scanThenWithoutCatch,
  },
  {
    id: 'catch-without-structured-failure-path',
    severity: 'medium',
    description: 'catch block appears to swallow or flatten failure without structured reporting',
    include: (filePath) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath) && !isTestFile(filePath),
    scanWithContent: scanCatchWithoutStructuredFailurePath,
  },
];

export const performanceAuditRules = [
  {
    id: 'json-stringify-change-detection',
    severity: 'medium',
    description: 'JSON.stringify appears to be used as change detection or dependency keying',
    include: (filePath) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath) && !isTestFile(filePath),
    scanWithContent: scanJsonStringifyChangeDetection,
  },
];

export const stylingAuditRules = [
  {
    id: 'bare-data-slot-selector',
    severity: 'medium',
    description: 'CSS selector targets [data-slot] without a package/component scoping selector',
    include: (filePath) => /^packages\/.*\/src\/.*\.css$/.test(filePath),
    scanWithContent: scanBareDataSlotSelectors,
  },
];

export const fieldFrameBypassRules = [
  {
    id: 'fieldframe-bypass',
    severity: 'medium',
    description: 'Direct FieldFrame usage may bypass shared renderer contract paths',
    include: (filePath) => {
      return (
        /\.(tsx|jsx)$/.test(filePath) &&
        !isTestFile(filePath) &&
        !documentedFieldFrameBypassAllowlist.has(filePath) &&
        !allowedFieldFrameOwnerPrefixes.some((prefix) => filePath.startsWith(prefix))
      );
    },
    patterns: [/\bFieldFrame\b/g],
    filterMatch: ({ match, content }) => {
      return isCodePosition(content, match.index);
    },
  },
];

export const testLeakRules = [
  {
    id: 'test-module-top-let',
    severity: 'medium',
    description: 'Mutable module-top state in tests can leak across cases',
    include: (filePath) => isTestFile(filePath),
    scanWithContent: scanTopLevelLets,
  },
  {
    id: 'test-global-patch',
    severity: 'medium',
    description: 'Global patch in tests may need explicit cleanup coverage',
    include: (filePath) => isTestFile(filePath),
    patterns: [
      /\bglobalThis\.[A-Za-z_$][\w$]*\s*=(?!=)\s*/g,
      /\bwindow\.[A-Za-z_$][\w$]*\s*=(?!=)\s*/g,
    ],
    filterMatch: ({ match, lineText, content }) => {
      if (!isCodePosition(content, match.index)) {
        return false;
      }
      return !shouldIgnoreTestGlobalPatch(lineText, content);
    },
  },
];

export const runtimeRawSchemaReadRules = [
  ...runtimeRawSchemaAliasRules,
  {
    id: 'runtime-raw-schema-read',
    severity: 'high',
    description:
      'Renderer reads from templateNode.schema at runtime instead of compiled/normalized props (violates compile-once principle)',
    include: (filePath) => {
      return (
        /\.(tsx|ts)$/.test(filePath) &&
        !isTestFile(filePath) &&
        !filePath.includes('/test-support') &&
        (filePath.includes('/flux-renderers-') ||
          filePath.includes('/flow-designer-renderers/') ||
          filePath.includes('/word-editor-renderers/') ||
          filePath.includes('/spreadsheet-renderers/') ||
          filePath.includes('/report-designer-renderers/') ||
          filePath.includes('/flux-code-editor/') ||
          filePath.includes('/nop-debugger/') ||
          filePath.includes('/flux-react/src/') ||
          filePath.includes('/flux-runtime/src/'))
      );
    },
    patterns: [
      /\btemplateNode\.schema\b/g,
      /\bprops\.schema\b/g,
      /\bas\s+TemplateNode\)\.schema\b/g,
      /\bas\s+BaseSchema\)\.schema\b/g,
    ],
    filterMatch: ({ lineText, content, relativePath, line }) => {
      // RM-8 (plan 610): retained-channel marker exempts the line. The
      // register lives in docs/architecture/renderer-runtime.md
      // (Runtime Schema-Retention Policy → Retained channel register).
      if (lineText.includes('raw-schema: retained(#')) {
        return false;
      }
      const codeText = getCodeTextForLine(content, line);
      const hasSchemaRead =
        codeText.includes('templateNode.schema') ||
        codeText.includes('props.schema') ||
        /\bas\s+(?:TemplateNode|BaseSchema)\)\.schema\b/.test(codeText);

      if (!hasSchemaRead) {
        return false;
      }

      if (lineText.includes('useSchemaProps')) {
        return false;
      }

      if (
        lineText.includes('templateNode.schema') &&
        (lineText.includes('normalizeCrudSchema') ||
          lineText.includes('normalizeTableSchema') ||
          lineText.includes('normalize'))
      ) {
        return false;
      }

      if (
        relativePath.includes('variant-field/') &&
        (lineText.includes('templateNode.schema as VariantFieldSchema') ||
          lineText.includes('authoredSchema?.hint') ||
          lineText.includes('authoredSchema.hint') ||
          lineText.includes('authoredSchema?.description') ||
          lineText.includes('authoredSchema.description') ||
          lineText.includes('authoredSchema?.detectVariantAction') ||
          lineText.includes('authoredDetectVariantAction') ||
          lineText.includes('getAuthoredVariantOption(authoredSchema') ||
          lineText.includes('authoredNextOption') ||
          lineText.includes('authoredSchema,'))
      ) {
        return false;
      }

      // Narrow adjudicated exclusion (2026-08-08, plan
      // `2026-08-08-0150-1`): `crud-renderer-schema-builders.ts`
      // `extractRegionSchema` composes/carries region-handle schemas into the
      // carrier schema — region handle schema combination/carriage, not a
      // compile-once violation (consistent with the audit ruling). The
      // `(n as TemplateNode).schema` cast is the only such form in the repo,
      // so a path + exact line-shape branch keeps the exclusion narrow.
      if (
        relativePath.includes('crud-renderer-schema-builders.ts') &&
        /\bnodes\.map\(\(n\)\s*=>\s*\(n\s+as\s+TemplateNode\)\.schema\b/.test(codeText)
      ) {
        return false;
      }

      return true;
    },
  },
];

const hardcodedTypeDispatchSafePaths = [
  /^packages\/flux-formula\/src\//,
  /^packages\/spreadsheet-core\/src\//,
  /^packages\/word-editor-core\/src\//,
  /^packages\/report-designer-core\/src\//,
  /^packages\/flow-designer-core\/src\//,
  /^packages\/flow-designer-renderers\/src\//,
  /^packages\/spreadsheet-renderers\/src\//,
];

const hardcodedTypeDispatchSafePatterns = [
  /\btypeof\s+\w+\.type\s*===?\s*['"]/,
  /\bnode\.type\s*===?\s*['"]Identifier/,
  /\bnode\.property\.type\s*===?\s*['"]Identifier/,
  /\bnode\.property\.type\s*===?\s*['"]Literal/,
  /\bnode\.callee\.type\s*===?\s*['"]MemberExpression/,
  /\bnode\.type\s*===?\s*['"]MemberExpression/,
  /\bnode\.type\s*===?\s*['"]CallExpression/,
  /\bsegment\.type\s*===?\s*['"]text/,
  /\bchange\.type\s*===?\s*['"](?:remove|position)/,
  /\bcmd\.type\s*===?\s*['"]/,
  /\bresizeState\.type\s*===?\s*['"]/,
  /\bcurrent\.type\s*===?\s*['"]/,
  /\brecord\.type\b/,
  /\bcolumnRecord\.type\b/,
  /\bactionCtx\.event\b/,
  /\bevent\.type\s*===?\s*['"]lifecycleHookError/,
  /\bschemaRowSelection.*\.type\s*===?\s*['"]radio/,
];

function shouldIgnoreHardcodedTypeDispatch(relativePath, lineText) {
  if (hardcodedTypeDispatchSafePaths.some((pattern) => pattern.test(relativePath))) {
    return true;
  }

  if (hardcodedTypeDispatchSafePatterns.some((pattern) => pattern.test(lineText))) {
    return true;
  }

  if (lineText.includes('value.type') && lineText.includes('source')) {
    return true;
  }

  return false;
}

export const hardcodedTypeDispatchRules = [
  {
    id: 'hardcoded-type-dispatch',
    severity: 'high',
    description:
      'Compiler or runtime core code compares renderer/schema/templateNode type against a fixed string literal instead of using declarative RendererDefinition metadata',
    include: (filePath) => {
      return (
        /\.(ts|tsx)$/.test(filePath) &&
        !isTestFile(filePath) &&
        !filePath.includes('/test-support') &&
        (filePath.includes('/flux-compiler/src/') ||
          filePath.includes('/flux-react/src/') ||
          filePath.includes('/flux-runtime/src/'))
      );
    },
    patterns: [
      /\brenderer\.type\s*===?\s*['"][a-z-]+['"]/g,
      /\bschema\.type\s*===?\s*['"][a-z-]+['"]/g,
      /\btemplateNode\.type\s*===?\s*['"][a-z-]+['"]/g,
    ],
    filterMatch: ({ match, relativePath, lineText, content }) => {
      if (!isCodePosition(content, match.index)) {
        return false;
      }
      if (shouldIgnoreHardcodedTypeDispatch(relativePath, lineText)) {
        return false;
      }
      return true;
    },
  },
];

export const allAuditSuspectRules = [
  ...reactiveRenderReadRules,
  ...asyncFailureRules,
  ...performanceAuditRules,
  ...stylingAuditRules,
  ...fieldFrameBypassRules,
  ...testLeakRules,
  ...rendererMarkerRules,
  ...runtimeRawSchemaReadRules,
  ...hardcodedTypeDispatchRules,
  ...canvasWrapperA11yRules,
];
