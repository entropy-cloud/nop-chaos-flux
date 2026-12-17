import React from 'react';
import type { ReactNode } from 'react';
import type { ResolvedNodeMeta, TemplateNode } from '@nop-chaos/flux-core';
import type { RenderRegionHandle } from '@nop-chaos/flux-react-bindings';
import { FieldFrame, toFieldRemarkProps } from './field-frame.js';
import type { FieldRemarkSchemaLike } from './field-frame.js';
import { resolveFrameWrapMode } from './node-renderer-utils.js';
import { useNodeContextMenu, warnContextMenuOnNonWrappedNode } from './context-menu-surface.js';
import type { ContextMenuConfig } from './context-menu-surface.js';

export function NodeFrameWrapper(props: {
  templateNode: TemplateNode;
  definitionWrap: boolean | undefined;
  definitionFrameWrap: 'label' | 'group' | 'none' | undefined;
  resolvedMeta: ResolvedNodeMeta;
  resolvedPropsValue: Record<string, unknown>;
  regions: Readonly<Record<string, RenderRegionHandle>>;
  dispatchAction?: (action: import('@nop-chaos/flux-core').ActionSchema) => Promise<unknown>;
  children: ReactNode;
}) {
  const frameWrapMode = resolveFrameWrapMode(
    props.definitionWrap,
    props.definitionFrameWrap,
    props.resolvedMeta.frameWrap,
  );

  const contextMenuConfig = props.resolvedMeta.contextMenu as ContextMenuConfig | undefined;
  const dispatchAction = props.dispatchAction;
  const { contextMenuHandlers, contextMenuSurface } = useNodeContextMenu(
    contextMenuConfig,
    props.resolvedMeta.disabled === true,
    dispatchAction ?? (() => Promise.resolve(undefined)),
  );

  if (frameWrapMode === 'none') {
    if (contextMenuConfig) {
      warnContextMenuOnNonWrappedNode(props.templateNode.rendererType);
    }
    return <>{props.children}</>;
  }

  const fieldName =
    typeof props.resolvedPropsValue.name === 'string' ? props.resolvedPropsValue.name : undefined;
  const labelValue =
    typeof props.resolvedPropsValue.label !== 'undefined'
      ? (props.resolvedPropsValue.label as ReactNode)
      : (props.regions.label?.render() as ReactNode);
  const requiredValue =
    typeof props.resolvedPropsValue.required === 'boolean'
      ? props.resolvedPropsValue.required
      : undefined;
  const hintValue =
    typeof props.resolvedPropsValue.hint !== 'undefined'
      ? (props.resolvedPropsValue.hint as ReactNode)
      : (props.regions.hint?.render() as ReactNode);
  const descriptionValue =
    typeof props.resolvedPropsValue.description !== 'undefined'
      ? (props.resolvedPropsValue.description as ReactNode)
      : (props.regions.description?.render() as ReactNode);

  const remarkValue =
    typeof props.resolvedPropsValue.remark === 'object' && props.resolvedPropsValue.remark !== null
      ? toFieldRemarkProps(props.resolvedPropsValue.remark as FieldRemarkSchemaLike)
      : undefined;
  const labelRemarkValue =
    typeof props.resolvedPropsValue.labelRemark === 'object' &&
    props.resolvedPropsValue.labelRemark !== null
      ? toFieldRemarkProps(props.resolvedPropsValue.labelRemark as FieldRemarkSchemaLike)
      : undefined;

  const labelAlignValue =
    props.resolvedPropsValue.labelAlign as 'top' | 'left' | 'right' | 'inherit' | undefined;
  const labelWidthValue = props.resolvedPropsValue.labelWidth as string | number | undefined;

  return (
    <>
    <FieldFrame
      name={fieldName}
      renderer={props.templateNode.rendererType}
      label={labelValue}
      required={requiredValue}
      hint={hintValue}
      description={descriptionValue}
      remark={remarkValue}
      labelRemark={labelRemarkValue}
      labelAlign={labelAlignValue === 'inherit' ? undefined : labelAlignValue}
      labelWidth={labelWidthValue}
      rootTag={props.templateNode.component.definition.frameRootTag}
      layout={frameWrapMode === 'group' ? 'checkbox' : 'default'}
      className={props.resolvedMeta.frameClassName}
      testid={props.resolvedMeta.testid}
      cid={props.resolvedMeta.cid}
      rootProps={contextMenuHandlers}
    >
      {props.children}
    </FieldFrame>
    {contextMenuSurface}
    </>
  );
}
