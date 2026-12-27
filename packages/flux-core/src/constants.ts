/**
 * Meta slot keys (M1a: tuple source of truth — the runtime Set and the
 * `MetaKey` type derive from the same literal list, eliminating the
 * 6/8/10-member drift class recorded in roadmap M6 #5).
 */
const META_FIELD_KEYS = [
  'id',
  'className',
  'frameClassName',
  'when',
  'visible',
  'hidden',
  'disabled',
  'testid',
  'frameWrap',
  'contextMenu',
] as const;

export type MetaKey = (typeof META_FIELD_KEYS)[number];

export const META_FIELDS: ReadonlySet<string> = new Set(META_FIELD_KEYS);

/** BaseSchema 基础属性：所有渲染器都接受的通用字段 */
export const BASE_SCHEMA_FIELDS = new Set([
  'name',
  'label',
  'title',
  // 编译器级通用字段：node-compiler 对任意节点构建 classAliasesPlan，
  // node-renderer-resolved 对任意节点应用别名展开 —— 非单个 renderer 的 prop。
  'classAliases',
]);

/** 通用事件词表：仅含统一派发已实现的 onChange/onBlur。renderer 特有事件在 renderer.slots 显式声明。 */
export const COMMON_EVENT_FIELDS = new Set([
  'onChange', // 值变化（字段联动主事件）
  'onBlur', // 失焦
]);

import type { SchemaDefRule, SchemaDefRuleKind } from './types/schema.js';

export interface BuiltInActionDescriptor {
  canonicalName: string;
  compatibilityAliases?: readonly string[];
}

export const BUILT_IN_ACTION_REGISTRY = {
  setValue: { canonicalName: 'setValue' },
  setValues: { canonicalName: 'setValues' },
  ajax: { canonicalName: 'ajax' },
  openDialog: { canonicalName: 'openDialog' },
  openDrawer: { canonicalName: 'openDrawer' },
  closeDrawer: { canonicalName: 'closeDrawer' },
  showToast: { canonicalName: 'showToast' },
  closeDialog: { canonicalName: 'closeDialog' },
  closeSurface: { canonicalName: 'closeSurface' },
  refreshTable: { canonicalName: 'refreshTable' },
  refreshSource: { canonicalName: 'refreshSource' },
  refreshNearest: { canonicalName: 'refreshNearest' },
  submitForm: { canonicalName: 'submitForm', compatibilityAliases: ['submit'] },
  navigate: { canonicalName: 'navigate' },
  print: { canonicalName: 'print' },
  copy: { canonicalName: 'copy' },
  download: { canonicalName: 'download' },
  confirm: { canonicalName: 'confirm' },
  alert: { canonicalName: 'alert' },
  pick: { canonicalName: 'pick' },
} as const satisfies Readonly<Record<string, BuiltInActionDescriptor>>;

const builtInActionDescriptors = Object.values(
  BUILT_IN_ACTION_REGISTRY,
) as readonly BuiltInActionDescriptor[];

const BUILT_IN_ACTION_DESCRIPTOR_BY_NAME = new Map<
  string,
  BuiltInActionDescriptor & { isAlias: boolean }
>();

for (const descriptor of builtInActionDescriptors) {
  BUILT_IN_ACTION_DESCRIPTOR_BY_NAME.set(descriptor.canonicalName, {
    ...descriptor,
    isAlias: false,
  });

  for (const alias of descriptor.compatibilityAliases ?? []) {
    BUILT_IN_ACTION_DESCRIPTOR_BY_NAME.set(alias, {
      ...descriptor,
      isAlias: true,
    });
  }
}

export const CANONICAL_BUILT_IN_ACTION_NAMES = new Set(
  builtInActionDescriptors.map((descriptor) => descriptor.canonicalName),
);

export const BUILT_IN_ACTION_NAMES = new Set(BUILT_IN_ACTION_DESCRIPTOR_BY_NAME.keys());

export function getBuiltInActionDescriptor(
  name: string,
): (BuiltInActionDescriptor & { isAlias: boolean }) | undefined {
  return BUILT_IN_ACTION_DESCRIPTOR_BY_NAME.get(name);
}

export function isCanonicalBuiltInActionName(name: string): boolean {
  return CANONICAL_BUILT_IN_ACTION_NAMES.has(name);
}

export interface BuiltInActionDefinition {
  /** args 必填（'ajax actions require args payload'）。Plan 3 迁移后由校验器消费。 */
  argsRequired?: boolean;
  /**
   * Args field classification. Applied to the action's `args` object:
   * `schema-def` args are validated recursively as schema input,
   * `action` args (e.g. onClose/onSubmitSuccess) are preserved raw at dispatch
   * scope evaluation, `prop` args are expression-evaluated.
   */
  fieldRules: Readonly<Record<string, SchemaDefRule | SchemaDefRuleKind>>;
}

/**
 * Built-in action definition table — one fieldRules per canonical action type.
 * Anchored on `BUILT_IN_ACTION_REGISTRY` ∪ `runBuiltInAction` switch
 * (flux-action-core). Unknown args keys pass through (host passthrough).
 *
 * @see docs/architecture/nested-schema-field-classification.md §3.7
 */
export const BUILT_IN_ACTION_DEFINITIONS: Readonly<Record<string, BuiltInActionDefinition>> = {
  setValue: {
    fieldRules: {
      path: 'prop',
      value: 'prop',
    },
  },
  setValues: {
    fieldRules: {
      path: 'prop',
      values: 'prop',
    },
  },
  ajax: {
    argsRequired: true,
    fieldRules: {
      url: { kind: 'prop', required: true, shape: { kind: 'string' }, nonEmpty: true },
      method: { kind: 'prop', shape: { kind: 'string' } },
      data: { kind: 'prop', shape: { kind: 'object', fields: {} } },
      params: { kind: 'prop', shape: { kind: 'object', fields: {} } },
    },
  },
  openDialog: {
    fieldRules: {
      title: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'unknown' }] },
      },
      body: 'schema-def',
      actions: 'schema-def',
      data: 'prop',
      isolate: { kind: 'prop', shape: { kind: 'boolean' } },
      size: {
        kind: 'prop',
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'xs' },
            { kind: 'literal', value: 'sm' },
            { kind: 'literal', value: 'md' },
            { kind: 'literal', value: 'lg' },
            { kind: 'literal', value: 'xl' },
            { kind: 'literal', value: 'full' },
          ],
        },
      },
      width: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      },
      height: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      },
      showMask: { kind: 'prop', shape: { kind: 'boolean' } },
      showCloseButton: { kind: 'prop', shape: { kind: 'boolean' } },
      closeOnEsc: { kind: 'prop', shape: { kind: 'boolean' } },
      closeOnOutsideClick: { kind: 'prop', shape: { kind: 'boolean' } },
      confirm: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
      },
      draggable: { kind: 'prop', shape: { kind: 'boolean' } },
      allowFullscreen: { kind: 'prop', shape: { kind: 'boolean' } },
      headerClassName: { kind: 'prop', shape: { kind: 'string' } },
      bodyClassName: { kind: 'prop', shape: { kind: 'string' } },
      footerClassName: { kind: 'prop', shape: { kind: 'string' } },
      closeOnSubmit: { kind: 'prop', shape: { kind: 'boolean' } },
      onClose: 'action',
      onSubmitSuccess: 'action',
      onSubmitError: 'action',
    },
  },
  openDrawer: {
    fieldRules: {
      title: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'unknown' }] },
      },
      body: 'schema-def',
      actions: 'schema-def',
      data: 'prop',
      isolate: { kind: 'prop', shape: { kind: 'boolean' } },
      side: {
        kind: 'prop',
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'left' },
            { kind: 'literal', value: 'right' },
            { kind: 'literal', value: 'top' },
            { kind: 'literal', value: 'bottom' },
          ],
        },
      },
      size: {
        kind: 'prop',
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'xs' },
            { kind: 'literal', value: 'sm' },
            { kind: 'literal', value: 'md' },
            { kind: 'literal', value: 'lg' },
            { kind: 'literal', value: 'xl' },
            { kind: 'literal', value: 'full' },
          ],
        },
      },
      width: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      },
      height: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
      },
      showMask: { kind: 'prop', shape: { kind: 'boolean' } },
      showCloseButton: { kind: 'prop', shape: { kind: 'boolean' } },
      closeOnEsc: { kind: 'prop', shape: { kind: 'boolean' } },
      closeOnOutside: { kind: 'prop', shape: { kind: 'boolean' } },
      confirm: {
        kind: 'prop',
        shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
      },
      resizable: { kind: 'prop', shape: { kind: 'boolean' } },
      headerClassName: { kind: 'prop', shape: { kind: 'string' } },
      bodyClassName: { kind: 'prop', shape: { kind: 'string' } },
      footerClassName: { kind: 'prop', shape: { kind: 'string' } },
      closeOnSubmit: { kind: 'prop', shape: { kind: 'boolean' } },
      onClose: 'action',
      onSubmitSuccess: 'action',
      onSubmitError: 'action',
    },
  },
  closeDialog: { fieldRules: {} },
  closeDrawer: { fieldRules: {} },
  closeSurface: { fieldRules: {} },
  refreshTable: { fieldRules: {} },
  refreshSource: { fieldRules: {} },
  refreshNearest: { fieldRules: {} },
  submitForm: { fieldRules: {} },
  print: {
    fieldRules: {},
  },
  copy: {
    argsRequired: true,
    fieldRules: {
      content: { kind: 'prop', required: true, shape: { kind: 'string' }, nonEmpty: true },
      successMessage: { kind: 'prop', shape: { kind: 'string' } },
    },
  },
  download: {
    argsRequired: true,
    fieldRules: {
      api: 'prop',
      url: { kind: 'prop', shape: { kind: 'string' } },
      filename: { kind: 'prop', shape: { kind: 'string' } },
    },
  },
  navigate: {
    fieldRules: {
      url: 'prop',
      back: 'prop',
      replace: 'prop',
    },
  },
  confirm: {
    fieldRules: {
      message: 'prop',
      title: 'prop',
    },
  },
  alert: {
    fieldRules: {
      message: 'prop',
      title: 'prop',
    },
  },
  showToast: {
    fieldRules: {
      level: 'prop',
      message: 'prop',
    },
  },
  /**
   * `pick` — id-free selection trigger for picker popup content. Args carry
   * the selected value/rows; the handler records them into the ambient
   * (popup-local) scope at the well-known publish paths. Cross-scope commit
   * to the form field is the host picker Confirm's job (it knows both sides).
   */
  pick: {
    fieldRules: {
      value: 'prop',
      rows: 'prop',
    },
  },
};

export function getBuiltInActionDefinition(name: string): BuiltInActionDefinition | undefined {
  const descriptor = getBuiltInActionDescriptor(name);
  if (!descriptor) {
    return undefined;
  }
  return BUILT_IN_ACTION_DEFINITIONS[descriptor.canonicalName];
}

export const XUI_ACTIONS_NAMESPACE = '__xui_actions__';

/** ItemScope locals-frame key; the literal value is a frozen byte-path contract. */
export const SLOT_LOCALS_KEY = '$slot';

/** Slot parent-frame key; the literal value is a frozen byte-path contract. */
export const SLOT_PARENT_KEY = '$parent';

/** Wire-protocol keys of the `xui:*` reserved namespace; literal values are frozen contracts. */
export const XUI_ACTIONS_KEY = 'xui:actions';

export const XUI_IMPORTS_KEY = 'xui:imports';

export const XUI_VERSION_KEY = 'xui:version';

export const XUI_SID_KEY = 'xui:sid';
