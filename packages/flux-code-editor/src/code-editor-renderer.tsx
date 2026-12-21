import './code-editor-styles.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssertTrue, CapabilityBinding } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import { resolveRendererSlotContent, useRenderScope, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { cn } from '@nop-chaos/ui';
import {
  codeEditorCapabilityContracts,
  codeEditorRendererDefinition,
} from './code-editor-renderer-definition.js';

export { codeEditorFieldRules, codeEditorCapabilityContracts, codeEditorRendererDefinition } from './code-editor-renderer-definition.js';
import { Maximize2Icon, XIcon } from 'lucide-react';
import { ToolbarButton } from './code-editor-renderer/toolbar-button.js';
import type { CodeEditorRendererProps } from './code-editor-renderer/shared.js';
import { ColorizeView } from './code-editor-renderer/colorize.js';
import { useCodeEditorBinding } from './code-editor-renderer/use-code-editor-binding.js';
import {
  SUPPORTED_METHODS,
  useCodeEditorHandle,
} from './code-editor-renderer/use-code-editor-handle.js';
import {
  useSQLEditorSlots,
  hasSQLToolbarFlags,
} from './code-editor-renderer/sql-editor-assembly.js';
import { createBaseExtensions } from './extensions/base.js';
import {
  useResolvedFunctions,
  useResolvedTables,
  useResolvedVariables,
} from './source-resolvers.js';
import type {
  EditorLanguage,
  EditorMode,
  ExpressionEditorConfig,
  SQLEditorConfig,
} from './types.js';
import { getDefaultAutoHeight, getDefaultHeight, getDefaultLineNumbers } from './types.js';
import { useCodeMirror } from './use-code-mirror.js';
import { useMergeView } from './use-merge-view.js';
import { useHostColorMode } from './shared/use-host-color-mode.js';

function isEditorMode(value: unknown): value is EditorMode {
  return value === 'expression' || value === 'template' || value === 'code';
}

function isEditorTheme(value: unknown): value is 'light' | 'dark' {
  return value === 'light' || value === 'dark';
}

function sanitizeExpressionConfig(value: unknown): ExpressionEditorConfig | undefined {
  return value && typeof value === 'object' ? (value as ExpressionEditorConfig) : undefined;
}

function sanitizeSqlConfig(value: unknown): SQLEditorConfig | undefined {
  return value && typeof value === 'object' ? (value as SQLEditorConfig) : undefined;
}

export function CodeEditorRenderer(props: CodeEditorRendererProps) {
  const scope = useRenderScope();
  const name = String(props.props.name ?? '');
  const forwardedProps = props as CodeEditorRendererProps & {
    id?: string;
    'aria-label'?: string;
    'aria-labelledby'?: string;
    'aria-describedby'?: string;
    'aria-errormessage'?: string;
    'aria-invalid'?: boolean;
    onFocus?: React.FocusEventHandler<HTMLDivElement>;
    onBlur?: React.FocusEventHandler<HTMLDivElement>;
  };
  const contentAttributes = Object.fromEntries(
    Object.entries({
      'aria-label': forwardedProps['aria-labelledby'] ? undefined : forwardedProps['aria-label'],
      'aria-labelledby': forwardedProps['aria-labelledby'],
      'aria-describedby': forwardedProps['aria-describedby'],
      'aria-errormessage': forwardedProps['aria-errormessage'],
      'aria-invalid': forwardedProps['aria-invalid'] ? 'true' : undefined,
    }).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );

  const language = (props.props.language as EditorLanguage) ?? 'plaintext';
  const mode = isEditorMode(props.props.mode) ? props.props.mode : undefined;
  const readOnly = props.props.readOnly || props.props.disabled || false;
  const placeholder = props.props.placeholder as string | undefined;
  const hostColorMode = useHostColorMode();
  const editorTheme = isEditorTheme(props.props.editorTheme)
    ? props.props.editorTheme
    : hostColorMode;
  const lineNumbers =
    (props.props.lineNumbers as boolean | undefined) ?? getDefaultLineNumbers(language);
  const folding = (props.props.folding as boolean | undefined) ?? false;
  const autoHeight =
    (props.props.autoHeight as boolean | undefined) ?? getDefaultAutoHeight(language);
  const allowFullscreen = (props.props.allowFullscreen as boolean | undefined) ?? false;
  const expressionConfig = sanitizeExpressionConfig(props.props.expressionConfig);
  const sqlConfig = sanitizeSqlConfig(props.props.sqlConfig);
  const labelContent = resolveRendererSlotContent(props, 'label');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const exitFullscreen = () => {
    setIsFullscreen(false);
    const prev = prevFocusRef.current;
    prevFocusRef.current = null;
    if (prev && prev.isConnected) {
      prev.focus();
    }
  };
  const toggleFullscreen = () => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setIsFullscreen(true);
    }
  };

  const { value, handleChange, handleFocus, handleBlur } = useCodeEditorBinding(props, name);

  const diffValue = props.props.diffValue;
  const isDiffMode = typeof diffValue === 'string';
  const colorizeFlag = props.props.colorize === true;
  const isColorizeMode = colorizeFlag && !isDiffMode;

  const resolvedVariables = useResolvedVariables(expressionConfig, scope);
  const resolvedFunctions = useResolvedFunctions(expressionConfig);
  const resolvedTables = useResolvedTables(sqlConfig, scope);

  const completionConfig = (() => {
    if (language === 'expression' && expressionConfig) {
      return {
        variables: resolvedVariables,
        functions: resolvedFunctions,
      };
    }
    if (language === 'sql' && sqlConfig) {
      return {
        tables: resolvedTables,
      };
    }
    return undefined;
  })();

  const extensions = createBaseExtensions({
    language,
    mode,
    lineNumbers,
    folding,
    autoHeight,
    editorTheme,
    sqlDialect: sqlConfig?.dialect,
    completionConfig,
    lintConfig: language === 'expression' ? expressionConfig?.lint : undefined,
    showFriendlyNames: language === 'expression' ? expressionConfig?.showFriendlyNames : undefined,
  });

  const height = (props.props.height as number | string | undefined) ?? getDefaultHeight(language);
  const width = (props.props.width as number | string | undefined) ?? '100%';

  const containerStyle = useMemo<React.CSSProperties>(
    () => ({
      height: typeof height === 'number' ? `${height}px` : height,
      width: typeof width === 'number' ? `${width}px` : width,
      overflow: autoHeight ? undefined : 'auto',
    }),
    [height, width, autoHeight],
  );

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFullscreen(false);
        const prev = prevFocusRef.current;
        prevFocusRef.current = null;
        if (prev && prev.isConnected) {
          prev.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const singleEditor = useCodeMirror({
    initialValue: value,
    placeholder,
    readOnly,
    extensions,
    contentAttributes,
    onChange: handleChange,
    onFocus: handleFocus,
    onBlur: handleBlur,
  });

  const mergeEditor = useMergeView({
    original: typeof diffValue === 'string' ? diffValue : '',
    modified: value,
    placeholder,
    readOnly,
    extensions,
    contentAttributes,
    onChange: handleChange,
    onFocus: handleFocus,
    onBlur: handleBlur,
  });

  const isSQL = !isDiffMode && language === 'sql' && Boolean(sqlConfig);
  const editorRef = isDiffMode ? mergeEditor.editorRef : singleEditor.editorRef;
  const view = isDiffMode ? mergeEditor.view : singleEditor.view;

  const initialValueRef = useRef(value);
  useEffect(() => {
    initialValueRef.current = value;
  }, [value]);

  useCodeEditorHandle(props, { view, initialValueRef });

  // Fire onEditorMount after the editor view is ready.
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!view || mountedRef.current) return;
    mountedRef.current = true;
    const editorId = String(props.id ?? props.meta.cid ?? '');
    props.events.onEditorMount?.({ editorId });
  }, [view, props.events, props.id, props.meta.cid]);

  const sqlSlots = useSQLEditorSlots({
    props,
    sqlConfig,
    scope,
    view,
    allowFullscreen,
    isFullscreen,
    toggleFullscreen,
    editorRef,
  });

  const hasSQLToolbar = isSQL && hasSQLToolbarFlags(sqlConfig);
  const showToolbar = (allowFullscreen && !isFullscreen) || hasSQLToolbar;

  if (isColorizeMode) {
    return (
      <div
        className={cn('nop-code-editor', props.meta.className)}
        data-theme={editorTheme}
        data-colorize-container=""
        data-readonly
        style={!isFullscreen ? containerStyle : undefined}
      >
        <ColorizeView
          value={value}
          language={language}
          editorTheme={editorTheme}
          className="nop-code-editor-colorize"
          style={{
            margin: 0,
            padding: '8px 12px',
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
            fontSize: '13px',
            lineHeight: 1.5,
            overflow: autoHeight ? undefined : 'auto',
            height: '100%',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={cn('nop-code-editor', props.meta.className)}
      role={isFullscreen ? 'dialog' : undefined}
      aria-modal={isFullscreen ? true : undefined}
      aria-label={
        isFullscreen ? String(labelContent || t('flux.codeEditor.fullscreen')) : undefined
      }
      data-theme={editorTheme}
      data-fullscreen={isFullscreen || undefined}
      data-has-toolbar={showToolbar || undefined}
      data-readonly={readOnly || undefined}
      data-diff={isDiffMode || undefined}
      style={!isFullscreen ? containerStyle : undefined}
    >
      {isFullscreen && allowFullscreen ? (
        <div data-slot="code-editor-header">
          <span data-slot="code-editor-header-title">{String(labelContent ?? '')}</span>
          <ToolbarButton
            data-slot="code-editor-header-close"
            onClick={exitFullscreen}
            aria-label={t('flux.codeEditor.exitFullscreen')}
            title={t('flux.codeEditor.exitFullscreen')}
          >
            <XIcon />
          </ToolbarButton>
        </div>
      ) : null}

      {isSQL ? sqlSlots.toolbar : null}

      {!isSQL && allowFullscreen && !isFullscreen ? (
        <div data-slot="code-editor-toolbar">
          <ToolbarButton
            data-slot="code-editor-toolbar-fullscreen"
            onClick={toggleFullscreen}
            aria-label={t('flux.codeEditor.enterFullscreen')}
            title={t('flux.codeEditor.fullscreen')}
          >
            <Maximize2Icon />
          </ToolbarButton>
        </div>
      ) : null}

      {isSQL ? sqlSlots.body : <div data-slot="code-editor-content" ref={editorRef} />}

      {isSQL ? sqlSlots.resultPanel : null}
    </div>
  );
}

export const codeEditorRendererBinding: RendererBinding = bindComponent(
  codeEditorRendererDefinition,
  CodeEditorRenderer,
);

type CodeEditorCapabilityId = (typeof codeEditorCapabilityContracts)[number]['id'];

/**
 * Type-level capability binding (replaces the retired contract-honesty source
 * regex): the handle's `listMethods()` literals and the declared capability
 * ids must match in both directions.
 */
export type AssertCodeEditorCapabilityBinding = AssertTrue<
  CapabilityBinding<(typeof SUPPORTED_METHODS)[number], CodeEditorCapabilityId>
>;
