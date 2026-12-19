import type { RendererRegistry } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, installBindings } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { CodeEditorSchema } from './types.js';
import {
  codeEditorRendererDefinition as _codeEditorRendererDefinition,
} from './code-editor-renderer-definition.js';

const LazyCodeEditorRenderer = createLazyRendererComponent<CodeEditorSchema>(
  () => import('./code-editor-renderer.js').then((m) => m.CodeEditorRenderer),
);

export type {
  CodeEditorSchema,
  CodeEditorResolvedProps,
  EditorLanguage,
  EditorMode,
  ExpressionEditorConfig,
  ExpressionLintConfig,
  ExpressionLintRule,
  VariableItem,
  VariableSourceRef,
  FuncGroup,
  FuncItem,
  FuncParam,
  FuncSourceRef,
  SQLEditorConfig,
  SQLDialect,
  SQLSchemaSourceRef,
  TableSchema,
  ColumnSchema,
  SQLFormatConfig,
  CodeSnippetTemplate,
  VariablePanelConfig,
  SQLExecutionConfig,
} from './types.js';

export {
  getDefaultLineNumbers,
  getDefaultAutoHeight,
  getDefaultHeight,
  isVariableSourceRef,
  isFuncSourceRef,
  isSQLSchemaSourceRef,
  resolveFormatConfig,
  renderInsertTemplate,
} from './types.js';

export {
  useResolvedVariables,
  useResolvedFunctions,
  useResolvedTables,
  useResolvedSQLVariables,
} from './source-resolvers.js';

export { useCodeMirror } from './use-code-mirror.js';
export type { UseCodeMirrorOptions, UseCodeMirrorResult } from './use-code-mirror.js';

export { getLanguageParser, createLanguageExtension, createBaseExtensions } from './extensions/base.js';
export type { CreateBaseExtensionsOptions, CompletionConfig } from './extensions/base.js';
export {
  registerLanguage,
  type LanguageRegistryEntry,
} from './extensions/base.js';
export { ColorizeView } from './code-editor-renderer/colorize.js';
export type { ColorizeViewProps } from './code-editor-renderer/colorize.js';

export { codeEditorFieldRules, codeEditorCapabilityContracts, codeEditorRendererDefinition } from './code-editor-renderer-definition.js';
export const codeEditorRendererBinding: RendererBinding = {
  definition: _codeEditorRendererDefinition,
  component: LazyCodeEditorRenderer,
};
export const codeEditorRendererDefinitions = [_codeEditorRendererDefinition] as const;
export const codeEditorRendererBindings = [codeEditorRendererBinding] as const;

export function registerCodeEditorRenderers(registry: RendererRegistry) {
  return installBindings(registry, codeEditorRendererBindings);
}
