import { createResult, isTestFile } from './shared.mjs';

// M3 (plan 2026-11-27-mmr-m3 Phase 4): propagation faces the four line-shape
// patterns in `runtimeRawSchemaReadRules` cannot see — renamed schema bindings
// (`const s = props.schema; s.x` downstream uses), destructuring entries
// (`const { schema } = props`), and templateNode midpoint aliases
// (`const tn = node.templateNode; tn.schema`). Whole-file alias tracking via
// scanWithContent; lines already matching the line-shape rule are not
// re-reported, and the retained-channel marker exempts the line (binding-
// level adjudication: a declaration marked retained(#N) exempts its alias's
// downstream uses).

// Single-pass batch form of shared.mjs getCodeTextForLine: code-only text of
// every line (comment/string state carried across lines). Local to this rule
// so shared.mjs keeps its size budget (oversized-code-files gate).
function getCodeLines(content) {
  const lines = content.split(/\r?\n/);
  const out = new Array(lines.length);
  let inBlockComment = false;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const lineText = lines[lineIndex] ?? '';
    let lineOut = '';
    let inString = false;
    let stringQuote = '';

    for (let column = 0; column < lineText.length; column += 1) {
      const char = lineText[column];
      const nextChar = lineText[column + 1] ?? '';

      if (inBlockComment) {
        if (char === '*' && nextChar === '/') {
          inBlockComment = false;
          column += 1;
        }
        continue;
      }

      if (inString) {
        lineOut += char;
        if (char === '\\') {
          column += 1;
          lineOut += lineText[column] ?? '';
          continue;
        }
        if (char === stringQuote) {
          inString = false;
        }
        continue;
      }

      if (char === '/' && nextChar === '/') {
        break;
      }

      if (char === '/' && nextChar === '*') {
        inBlockComment = true;
        column += 1;
        continue;
      }

      if (char === "'" || char === '"' || char === '`') {
        inString = true;
        stringQuote = char;
        lineOut += char;
        continue;
      }

      lineOut += char;
    }

    out[lineIndex] = lineOut;
  }

  return out;
}

export const runtimeRawSchemaAliasRules = [
  // M3 (plan 2026-11-27-mmr-m3 Phase 4): propagation faces the four line-shape
  // patterns cannot see — renamed schema bindings (`const s = props.schema; s.x`
  // downstream uses), destructuring entries (`const { schema } = props`), and
  // templateNode midpoint aliases (`const tn = node.templateNode; tn.schema`).
  // Whole-file alias tracking via scanWithContent; lines already matching the
  // line-shape rule above are not re-reported, and the retained-channel marker
  // exempts the line.
  {
    id: 'runtime-raw-schema-alias-read',
    severity: 'high',
    description:
      'Raw schema reach through renamed bindings, destructuring, or templateNode aliases (propagation faces of the compile-once principle)',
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
    scanWithContent({ rule, relativePath, content }) {
      const results = [];
      const reportedLines = new Set();
      const schemaAliases = new Set();
      const templateAliases = new Set();
      // Aliases whose DECLARATION line carries the retained-channel marker:
      // the register row adjudicates the binding, so its downstream uses are
      // exempt (no per-use marker needed).
      const markerExemptAliases = new Set();

      const lines = content.split(/\r?\n/);
      const codeLines = getCodeLines(content);
      const lineMatchesRule1 = (codeText) =>
        codeText.includes('templateNode.schema') ||
        codeText.includes('props.schema') ||
        /\bas\s+(?:TemplateNode|BaseSchema)\)\.schema\b/.test(codeText);

      for (let index = 0; index < lines.length; index += 1) {
        const line = index + 1;
        const lineText = lines[index];
        const codeText = codeLines[index] ?? '';
        if (!codeText.trim()) {
          continue;
        }

        // Declaration collection (forward pass — decl before use). Sources are
        // restricted to the RUNTIME raw-schema faces: `props.schema` (the
        // renderer-props read) and `.templateNode` midpoint aliases. Compile-
        // time `context.schema` (schemaValidator / slot.compile hooks — the
        // authoring boundary) and compiled-artifact members
        // (`compileResult.schema`) are NOT raw-schema reads and must not seed
        // aliases.
        const varDecl =
          /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;]+)?=\s*([^;=][^;]*)/.exec(codeText);
        if (varDecl) {
          const name = varDecl[1];
          const source = varDecl[2];
          const sourceIdentifierMatch = /^\s*([A-Za-z_$][\w$]*)\s*(?:as\s+\w+)?\s*$/.exec(source);
          const sourceIdentifier = sourceIdentifierMatch?.[1];
          if (/\bprops\s*\??\.\s*schema\b/.test(source)) {
            schemaAliases.add(name);
            if (lineText.includes('raw-schema: retained(#')) {
              markerExemptAliases.add(name);
            }
          } else if (/[A-Za-z_$][\w$]*(?:\??\.)templateNode\b/.test(source)) {
            templateAliases.add(name);
          } else if (sourceIdentifier && schemaAliases.has(sourceIdentifier)) {
            schemaAliases.add(name);
          } else if (sourceIdentifier && templateAliases.has(sourceIdentifier)) {
            templateAliases.add(name);
          }
        }

        // Destructuring entry: `const { schema } = props` (or renamed
        // `schema: alias`), including destructuring off a templateNode alias.
        const destructureDecl = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*([A-Za-z_$][\w$.]*)/.exec(
          codeText,
        );
        if (destructureDecl) {
          const source = destructureDecl[2];
          const sourceIsProps = /^props(\.|$)/.test(source);
          const sourceIsTemplateAlias =
            templateAliases.has(source) || /\.templateNode$/.test(source);
          if (sourceIsProps || sourceIsTemplateAlias) {
            const spec = destructureDecl[1];
            for (const entry of spec.split(',')) {
              const memberMatch = /^\s*(?:schema\b|schema\s*:\s*([A-Za-z_$][\w$]*))/.exec(
                entry.trim(),
              );
              if (memberMatch) {
                const localName = memberMatch[1] ?? 'schema';
                schemaAliases.add(localName);
                if (!lineText.includes('raw-schema: retained(#') && !reportedLines.has(line)) {
                  reportedLines.add(line);
                  results.push(createResult(rule, relativePath, line, lineText, codeText.trim()));
                }
              }
            }
          }
        }

        if (lineText.includes('raw-schema: retained(#')) {
          continue;
        }

        // Usage flags.
        // (a) chained schema-alias declaration not carrying a rule-1 pattern
        //     (`const s2 = s;`) — the propagation entry itself is a raw read.
        if (varDecl && !lineMatchesRule1(codeText) && !reportedLines.has(line)) {
          const sourceIdentifierMatch = /^\s*([A-Za-z_$][\w$]*)\s*(?:as\s+\w+)?\s*$/.exec(
            varDecl[2],
          );
          if (sourceIdentifierMatch && schemaAliases.has(sourceIdentifierMatch[1])) {
            reportedLines.add(line);
            results.push(createResult(rule, relativePath, line, lineText, codeText.trim()));
            continue;
          }
        }

        // (b) templateNode-alias midpoint read (`tn.schema` / `tn?.schema`).
        let templateAliasHit = false;
        for (const alias of templateAliases) {
          if (new RegExp(`\\b${alias}\\s*\\??\\.\\s*schema\\b`).test(codeText)) {
            templateAliasHit = true;
            break;
          }
        }
        if (templateAliasHit && !lineMatchesRule1(codeText) && !reportedLines.has(line)) {
          reportedLines.add(line);
          results.push(createResult(rule, relativePath, line, lineText, codeText.trim()));
          continue;
        }

        // (c) downstream uses of a schema alias (renamed binding propagation).
        if (schemaAliases.size > 0 && !reportedLines.has(line)) {
          const identifierRe = /[A-Za-z_$][\w$]*/g;
          let identifierMatch;
          let schemaAliasHit = false;
          while ((identifierMatch = identifierRe.exec(codeText)) !== null) {
            const identifier = identifierMatch[0];
            if (schemaAliases.has(identifier) && !markerExemptAliases.has(identifier)) {
              schemaAliasHit = true;
              break;
            }
          }
          if (schemaAliasHit && !lineMatchesRule1(codeText)) {
            reportedLines.add(line);
            results.push(createResult(rule, relativePath, line, lineText, codeText.trim()));
          }
        }
      }

      return results;
    },
  },
];
