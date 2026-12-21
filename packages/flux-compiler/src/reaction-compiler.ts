import type {
  CompiledReaction,
  ExpressionCompiler,
  ExpressionCompileOptions,
  ReactionSchema,
} from '@nop-chaos/flux-core';
import { normalizeRootPath } from '@nop-chaos/flux-core';
import { compileActions } from './action-compiler.js';

export interface ReactionCompilerOptions extends ExpressionCompileOptions {
  basePath?: string;
}

/**
 * Extract the watch templates from schema.watch.
 * schema.watch can be a string like '${status}' or an array like ['${status}', '${count}'].
 * Array semantics: ANY entry changing triggers the reaction. All string entries
 * are compiled as one composite watch value; entries that are not strings are
 * ignored. An array with no usable entry falls back to an empty template that
 * evaluates to undefined (previous single-entry behavior for empty arrays).
 */
function extractWatchTemplates(watch: unknown): string[] {
  if (typeof watch === 'string') {
    return [watch];
  }

  if (Array.isArray(watch)) {
    const entries = watch
      .filter((entry): entry is string => typeof entry === 'string')
      .map(normalizeWatchEntry);
    if (entries.length > 0) {
      return entries;
    }
  }

  // Return empty template that evaluates to undefined
  return [''];
}

function normalizeWatchEntry(watch: string): string {
  if (watch.includes('${')) {
    return watch;
  }

  const rootPath = normalizeRootPath(watch);
  return rootPath ? `\${${watch}}` : watch;
}

export function compileReaction(
  id: string,
  schema: ReactionSchema,
  compiler: ExpressionCompiler,
  options?: ReactionCompilerOptions,
): CompiledReaction {
  const basePath = options?.basePath ?? '$';

  // Compile the watch expression(s) - a template like '${status}' or, for
  // array watch, one template per entry compiled as a composite value whose
  // runtime evaluation triggers on ANY entry change.
  const watchTemplates = extractWatchTemplates(schema.watch);
  const compiledWatch = compiler.compileValue(watchTemplates.length === 1 ? watchTemplates[0] : watchTemplates, {
    ...options,
    sourcePath: `${basePath}.watch`,
  });

  const compiled: CompiledReaction = {
    id,
    watch: compiledWatch,
    action: compileActions(schema.actions, compiler, {
      ...options,
      basePath: `${basePath}.actions`,
    }),
  };

  // Compile the when condition - this is a raw expression (not a template)
  // that receives special bindings: value, prev, changed, changedPaths, scope
  if (schema.when !== undefined) {
    compiled.when = compiler.formulaCompiler.compileExpression<boolean>(schema.when, {
      ...options,
      sourcePath: `${basePath}.when`,
    });
  }

  if (schema.dependsOn !== undefined && schema.dependsOn.length > 0) {
    compiled.dependsOn = schema.dependsOn;
  }

  if (schema.immediate !== undefined) {
    compiled.immediate = schema.immediate;
  }

  if (schema.debounce !== undefined) {
    compiled.debounce = schema.debounce;
  }

  if (schema.once !== undefined) {
    compiled.once = schema.once;
  }

  return compiled;
}

export function isReactionFullyStatic(compiled: CompiledReaction): boolean {
  if (compiled.when !== undefined) {
    return false; // when expressions always need runtime evaluation
  }

  return compiled.watch.isStatic && compiled.action.isFullyStatic;
}
