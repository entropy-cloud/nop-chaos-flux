import React from 'react';
import type {
  BaseSchema,
  RendererComponentProps,
  RendererDefinition,
  Slot,
} from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import {
  resolveRendererSlotContent,
  useCurrentForm,
  useCurrentFormState,
  useCurrentValidationScope,
  useRenderScope,
  useRendererRuntime,
  useScopeSelector,
  bindComponent,
} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  formFieldSlots,
  formFieldGenericSlots,
  resolveFieldLabelContent,
} from '@nop-chaos/flux-renderers-form';
import type { VariantFieldSchema } from '../composite-field/composite-schemas.js';
import { useVariantFieldController } from './variant-field-controller.js';
import type { VariantResolvedOption } from './variant-field-helpers.js';
import { useVariantFieldOwners } from './variant-field-owner.js';
import { VariantFieldView } from './variant-field-view.js';

export function VariantFieldRenderer(props: RendererComponentProps<VariantFieldSchema>) {
  const runtime = useRendererRuntime();
  const parentForm = useCurrentForm();
  const parentValidationOwner = useCurrentValidationScope();
  const parentScope = useRenderScope();
  const schemaProps = props.props;
  const name = String(schemaProps.name ?? '');
  const readOnly = schemaProps.readOnly === true;
  const variants = React.useMemo(
    () => (schemaProps.variants ?? []) as VariantResolvedOption[],
    [schemaProps.variants],
  );
  const selectorMode =
    (schemaProps.selector as { mode?: string } | undefined)?.mode ??
    schemaProps.selectorMode ??
    'tabs';
  const rawValue = useCurrentFormState(
    (state) => (name ? getIn(state.values, name) : state.values),
    Object.is,
    { enabled: Boolean(parentForm), path: name || undefined },
  );
  const scopeValue = useScopeSelector((data) => (name ? getIn(data, name) : data), Object.is, {
    enabled: !parentForm,
    paths: name ? [name] : undefined,
  });
  const currentValue = parentForm ? rawValue : scopeValue;

  const { activeContentRegion, activeKey, activeViewerRegion, triggerVariantSwitch } =
    useVariantFieldController({
      currentValue,
      defaultVariant: schemaProps.defaultVariant,
      name,
      parentForm,
      parentScope,
      props,
      readOnly,
      runtimeNotify: runtime.env.notify,
      variants,
    });
  const { variantForm, variantScope, variantValidationOwner } = useVariantFieldOwners({
    name,
    activeKey,
    readOnly,
    parentForm,
    parentScope,
    parentValidationOwner,
    regions: props.regions,
    validationOwnerPlan: props.templateNode.validationOwnerPlan,
    variants,
  });
  const resolvedHintContent = resolveRendererSlotContent(props, 'hint');
  const resolvedDescriptionContent = resolveRendererSlotContent(props, 'description');
  const hintContent = resolvedHintContent as React.ReactNode;
  const descriptionContent = resolvedDescriptionContent as React.ReactNode;
  const resolvedLabelContent = resolveFieldLabelContent(props);
  const labelContent = resolvedLabelContent as React.ReactNode;

  return (
    <VariantFieldView
      rendererType={props.templateNode.rendererType}
      activeContentRegion={activeContentRegion}
      activeKey={activeKey}
      activeViewerRegion={activeViewerRegion}
      descriptionContent={descriptionContent}
      effectiveDisabled={schemaProps.disabled === true}
      hintContent={hintContent}
      labelContent={labelContent}
      meta={props.meta}
      onVariantSwitch={triggerVariantSwitch}
      readOnly={readOnly}
      schemaProps={schemaProps}
      selectorMode={selectorMode}
      variantForm={variantForm}
      variantScope={variantScope}
      variantValidationOwner={variantValidationOwner}
      variants={variants}
    />
  );
}

export const variantFieldRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'variant-field',
  displayName: 'Variant Field',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  slots: {
    ...formFieldSlots,
    variants: {
      key: 'variants',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            content: { kind: 'region', regionKey: 'contentRegionKey' },
            viewer: { kind: 'region', regionKey: 'viewerRegionKey' },
            match: { kind: 'literal', sourceKey: 'when' },
          },
        },
      },
      authoring: {
        displayName: 'Variants',
        description:
          'Variant option collection. Each option carries content/viewer regions; expression match.when is literal-preserved.',
        editorType: 'object-array',
      },
    },
    selector: {
      key: 'selector',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    selectorMode: {
      key: 'selectorMode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    defaultVariant: {
      key: 'defaultVariant',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    detectVariantAction: {
      key: 'detectVariantAction',
      kind: 'event',
    },
    transformInAction: {
      key: 'transformInAction',
      kind: 'raw',
    },
    transformOutAction: {
      key: 'transformOutAction',
      kind: 'raw',
    },
    validateValueAction: {
      key: 'validateValueAction',
      kind: 'raw',
    },
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldGenericSlots,
  },
  validation: {
    kind: 'field',
    valueKind: 'object',
    getFieldPath(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
    getChildFieldPathPrefix(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
  },
};

export const variantFieldRendererBinding: RendererBinding = bindComponent(
  variantFieldRendererDefinition,
  VariantFieldRenderer,
);
