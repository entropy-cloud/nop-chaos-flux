import React, { useRef } from 'react';
import type { RendererComponentProps, RendererDefinition } from '@nop-chaos/flux-core';
import { useInputComponentHandle, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  cn,
  useIsMobile,
} from '@nop-chaos/ui';
import { ChevronsUpDownIcon, XIcon } from 'lucide-react';
import {
  createFieldValidation,
  formFieldSlots,
  formFieldGenericSlots,
  validateInputFieldSchema,
} from '@nop-chaos/flux-renderers-form';
import type { InputTreeSchema, TreeSelectSchema } from '@nop-chaos/flux-renderers-form';
import { useTreeControlPipeline } from './tree-control-pipeline.js';
import { useTreeSelectController } from './tree-control-controllers.js';

const TREE_METHODS = ['clear', 'focus'] as const;

function InputTreeRenderer(props: RendererComponentProps<InputTreeSchema>) {
  const name = String(props.props.name ?? '');
  const fieldLabel = String((props.props.label ?? name) || 'tree');
  const searchLabel = `${t('flux.common.search')} ${fieldLabel}`;
  const pipeline = useTreeControlPipeline({
    props,
    fieldLabel,
    searchLabel,
    slotPrefix: 'input-tree',
  });
  const {
    value,
    handlers,
    presentation,
    multiple,
    baseOptions,
    lazyEnabled,
    optionListElement,
    sourceFeedbackElement,
  } = pipeline;
  // [G7-R2-视角4-01] schema `clearable` exposure for input-tree — the clear
  // affordance was previously reachable only through the component handle.
  const clearableEnabled = (props.props as InputTreeSchema).clearable === true;
  const hasSelection = multiple
    ? Array.isArray(value) && value.length > 0
    : value !== undefined && value !== null && value !== '';
  if (!lazyEnabled && baseOptions.some((opt) => opt.deferChildren === true)) {
    console.warn(
      '[input-tree] Node has deferChildren=true but no childrenSource declared. ' +
        'Lazy children will not load; node degrades to no children.',
    );
  }

  const rootRef = useRef<HTMLDivElement | null>(null);

  useInputComponentHandle({
    id: props.id,
    name,
    type: 'input-tree',
    cid: props.meta.cid,
    methods: TREE_METHODS,
    getFocusTarget: () =>
      rootRef.current?.querySelector<HTMLElement>('input, button, [tabindex]') ?? rootRef.current,
    isInteractive: () => presentation.interactive,
    isVisible: () => props.meta.visible !== false,
    clearValue: () => handlers.onChange(multiple ? [] : undefined),
  });

  return (
    <div
      ref={rootRef}
      className={cn('nop-input-tree', props.meta.className)}
      data-slot="input-tree-control"
    >
      <div data-slot="input-tree-options">
        {clearableEnabled && hasSelection && !presentation.readOnly ? (
          <div className="flex justify-end" data-slot="input-tree-clear-row">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('flux.common.clear')}
              disabled={presentation.effectiveDisabled}
              onClick={() => handlers.onChange(multiple ? [] : undefined)}
              data-slot="input-tree-clear"
            >
              <XIcon className="size-4" />
            </Button>
          </div>
        ) : null}
        {optionListElement}
      </div>
      {sourceFeedbackElement}
    </div>
  );
}

function TreeSelectRenderer(props: RendererComponentProps<TreeSelectSchema>) {
  const name = String(props.props.name ?? '');
  const fieldLabel = String(props.props.label ?? name);
  const searchLabel = `${t('flux.common.search')} ${fieldLabel || 'tree'}`;
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  const isMobile = useIsMobile();
  const pipeline = useTreeControlPipeline({
    props,
    fieldLabel,
    searchLabel,
    slotPrefix: 'tree-select',
    onSinglePickClose: () => {
      setPopoverOpen(false);
      setSheetOpen(false);
    },
  });
  const {
    value,
    handlers,
    presentation,
    multiple,
    treeConfig,
    options,
    optionListDisabled: triggerDisabled,
    optionListElement,
    sourceError,
    sourceErrorAriaDescribedBy,
    sourceErrorAriaErrorMessage,
    sourceFeedbackElement,
  } = pipeline;
  const { triggerText, triggerLabel, hasSelection } = useTreeSelectController({
    options,
    treeConfig,
    value,
    multiple,
    placeholder: props.props.placeholder,
  });

  const rootRef = useRef<HTMLDivElement | null>(null);

  useInputComponentHandle({
    id: props.id,
    name,
    type: 'tree-select',
    cid: props.meta.cid,
    methods: TREE_METHODS,
    getFocusTarget: () => rootRef.current?.querySelector<HTMLElement>('button, [tabindex]') ?? null,
    isInteractive: () => presentation.interactive,
    isVisible: () => props.meta.visible !== false,
    clearValue: () => handlers.onChange(multiple ? [] : undefined),
  });

  const triggerValueSpan = (
    <span
      data-slot="tree-select-value"
      className={cn(triggerText ? undefined : 'text-muted-foreground')}
    >
      {triggerText || triggerLabel}
    </span>
  );
  const triggerIconsSpan = (
    <span data-slot="tree-select-icons">
      <ChevronsUpDownIcon className="size-4 text-muted-foreground" />
    </span>
  );

  return (
    <div
      ref={rootRef}
      className={cn('nop-tree-select', props.meta.className)}
      data-slot="tree-select-control"
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
    >
      <div className="flex items-center gap-2" data-slot="tree-select-trigger-row">
        {isMobile ? (
          <Button
            type="button"
            variant="outline"
            aria-label={fieldLabel}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            aria-describedby={sourceErrorAriaDescribedBy}
            aria-errormessage={sourceErrorAriaErrorMessage}
            aria-invalid={sourceError ? true : undefined}
            disabled={triggerDisabled}
            data-slot="tree-select-mobile-trigger"
            onClick={() => setSheetOpen(true)}
          >
            {triggerValueSpan}
            {triggerIconsSpan}
          </Button>
        ) : (
          <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  aria-label={fieldLabel}
                  aria-describedby={sourceErrorAriaDescribedBy}
                  aria-errormessage={sourceErrorAriaErrorMessage}
                  aria-invalid={sourceError ? true : undefined}
                  disabled={triggerDisabled}
                >
                  {triggerValueSpan}
                  {triggerIconsSpan}
                </Button>
              }
            />
            <PopoverContent align="start">
              <div className="max-h-[60vh] overflow-y-auto" data-slot="tree-select-popover-options">
                {optionListElement}
              </div>
            </PopoverContent>
          </Popover>
        )}
        {props.props.clearable === true && hasSelection ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('flux.common.clear')}
            disabled={triggerDisabled}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              handlers.onChange(multiple ? [] : undefined);
            }}
          >
            <XIcon className="size-4" />
          </Button>
        ) : null}
      </div>
      {isMobile ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            className="nop-safe-bottom max-h-[80vh] gap-0"
            data-testid="tree-select-mobile-sheet"
          >
            <SheetHeader className="nop-hairline nop-hairline-bottom">
              <SheetTitle className="truncate">{fieldLabel}</SheetTitle>
            </SheetHeader>
            <div
              className="flex max-h-[65vh] flex-col overflow-y-auto p-2"
              data-slot="tree-select-mobile-options"
            >
              {optionListElement}
            </div>
            <div
              className="nop-hairline nop-hairline-top p-3"
              data-slot="tree-select-mobile-footer"
            >
              <Button
                type="button"
                size="sm"
                className="w-full"
                data-slot="tree-select-mobile-confirm"
                onClick={() => setSheetOpen(false)}
              >
                {t('flux.common.confirm')}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
      {sourceFeedbackElement}
    </div>
  );
}

export const treeControlRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'input-tree',
      displayName: 'Input Tree',
      category: 'Form Advanced',
      sourcePackage: '@nop-chaos/flux-renderers-form-advanced',
      slots: {
        ...formFieldSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        treeMode: {
          key: 'treeMode',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenKey: {
          key: 'childrenKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        labelField: {
          key: 'labelField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        valueField: {
          key: 'valueField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        cascade: {
          key: 'cascade',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        searchable: {
          key: 'searchable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        onlyLeaf: {
          key: 'onlyLeaf',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        showPathLabel: {
          key: 'showPathLabel',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        virtualThreshold: {
          key: 'virtualThreshold',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenSource: {
          key: 'childrenSource',
          kind: 'prop',
          shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
          authoring: {
            displayName: 'Children Source',
            description:
              'On-demand lazy child source descriptor (ActionSchema). Template-preserved; ${expandedNodeValue} evaluated at dispatch.',
          },
        },
        searchSource: {
          key: 'searchSource',
          kind: 'prop',
          shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
          authoring: {
            displayName: 'Search Source',
            description:
              'On-demand remote search action descriptor (ActionSchema). Template-preserved; ${searchQuery} evaluated at dispatch.',
          },
        },
        enableNodePath: {
          key: 'enableNodePath',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        pathSeparator: {
          key: 'pathSeparator',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: [
        {
          id: 'clear',
          displayName: 'Clear',
          description: 'Clear the tree selection (multi-select to [], single-select to undefined).',
        },
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the tree control.',
        },
      ],
      wrap: true,
      frameRootTag: 'div',
    },
    InputTreeRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'tree-select',
      displayName: 'Tree Select',
      category: 'Form Advanced',
      sourcePackage: '@nop-chaos/flux-renderers-form-advanced',
      slots: {
        ...formFieldSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        treeMode: {
          key: 'treeMode',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenKey: {
          key: 'childrenKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        labelField: {
          key: 'labelField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        valueField: {
          key: 'valueField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        cascade: {
          key: 'cascade',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        searchable: {
          key: 'searchable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        onlyLeaf: {
          key: 'onlyLeaf',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        showPathLabel: {
          key: 'showPathLabel',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        virtualThreshold: {
          key: 'virtualThreshold',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenSource: {
          key: 'childrenSource',
          kind: 'prop',
          shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
          authoring: {
            displayName: 'Children Source',
            description:
              'On-demand lazy child source descriptor (ActionSchema). Template-preserved; ${expandedNodeValue} evaluated at dispatch.',
          },
        },
        searchSource: {
          key: 'searchSource',
          kind: 'prop',
          shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
          authoring: {
            displayName: 'Search Source',
            description:
              'On-demand remote search action descriptor (ActionSchema). Template-preserved; ${searchQuery} evaluated at dispatch.',
          },
        },
        enableNodePath: {
          key: 'enableNodePath',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        pathSeparator: {
          key: 'pathSeparator',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: [
        {
          id: 'clear',
          displayName: 'Clear',
          description: 'Clear the tree-select selection.',
        },
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the tree-select trigger.',
        },
      ],
      wrap: true,
    },
    TreeSelectRenderer,
  ),
];

export const treeControlRendererDefinitions: RendererDefinition[] = treeControlRendererBindings.map(
  (binding) => binding.definition,
);
