import type {
  BaseSchema,
  SchemaValue,
  NodeMetaProgram,
  CompiledRuntimeValue,
  ExpressionCompileOptions,
  ExpressionCompiler,
  RendererDefinition,
  SlotRule,
} from '@nop-chaos/flux-core';
import { COMMON_EVENT_FIELDS, META_FIELDS, findExplicitFieldRule } from '@nop-chaos/flux-core';

const BOOLEAN_META_FIELDS = new Set(['when', 'visible', 'hidden', 'disabled']);

function normalizeBooleanLikeCandidate(candidate: unknown): boolean | undefined {
  return typeof candidate === 'boolean' ? candidate : undefined;
}

export const DEFAULT_FIELD_RULES: Record<string, SlotRule> = {
  body: { key: 'body', kind: 'region', regionKey: 'body' },
  actions: { key: 'actions', kind: 'region', regionKey: 'actions' },
  header: { key: 'header', kind: 'region', regionKey: 'header' },
  footer: { key: 'footer', kind: 'region', regionKey: 'footer' },
  toolbar: { key: 'toolbar', kind: 'region', regionKey: 'toolbar' },
  dialog: { key: 'dialog', kind: 'prop' },
  columns: { key: 'columns', kind: 'schema-def' },
};

const LIFECYCLE_KEYS = new Set(['onMount', 'onUnmount']);

export function classifyField(renderer: RendererDefinition, key: string): SlotRule {
  // M1b: explicit declarations read slots → genericSlots (the classification
  // ladder handles every unlisted key).
  const explicit = findExplicitFieldRule(renderer, key);

  if (explicit) {
    return explicit;
  }

  if (META_FIELDS.has(key)) {
    return { key, kind: 'meta' };
  }

  if (LIFECYCLE_KEYS.has(key)) {
    // Raw pass-through: known key, accepted, not deep-compiled (lifecycle
    // actions are consumed by the runtime host, not the node compiler).
    return { key, kind: 'raw' };
  }

  if (/^on[A-Z]/.test(key)) {
    // 显式声明驱动：通用词表 ∪ renderer 声明（explicit 已查）才归为 event；否则不归 event（走 unknown-property 检测）
    if (COMMON_EVENT_FIELDS.has(key)) {
      return { key, kind: 'event' };
    }
    return DEFAULT_FIELD_RULES[key] ?? { key, kind: 'prop' };
  }

  return DEFAULT_FIELD_RULES[key] ?? { key, kind: 'prop' };
}

export function buildMetaProgram(
  schema: BaseSchema,
  renderer: RendererDefinition,
  expressionCompiler: ExpressionCompiler,
  options?: Pick<ExpressionCompileOptions, 'symbolTable' | 'sourcePath' | 'reportDiagnostic'>,
): NodeMetaProgram {
  const meta: NodeMetaProgram = {};

  // SchemaValue 与各槽位编译类型无法经动态 key 静态关联（switch 串键写会退化
  // 为 as 断言）；经单一泛型 assign 入口以 bracket 串键写入保持 K 双侧关联。
  // 槽位访问统一走 bracket 串键而非点访问——A5 metamodel-residue 扫描器把
  // 点访问登记为受裁决的读取路径成员（code-health wave 1 执行约束）。
  function assignMetaSlot<K extends keyof NodeMetaProgram & string>(
    slot: K,
    value: SchemaValue,
  ): void {
    meta[slot] = compileMetaSlot(slot, value);
  }

  function compileMetaSlot<K extends keyof NodeMetaProgram & string>(
    slot: K,
    value: SchemaValue,
  ): NonNullable<NodeMetaProgram[K]> {
    const compiled = expressionCompiler.compileValue(value, {
      symbolTable: options?.symbolTable,
      sourcePath: options?.sourcePath ? `${options.sourcePath}.${slot}` : undefined,
      reportDiagnostic: options?.reportDiagnostic,
      transform: BOOLEAN_META_FIELDS.has(slot) ? normalizeBooleanLikeCandidate : undefined,
    });
    return compiled as NonNullable<NodeMetaProgram[K]>;
  }

  for (const key of META_FIELDS) {
    if (classifyField(renderer, key).kind !== 'meta') {
      continue;
    }

    const value = schema[key as keyof BaseSchema];

    if (value === undefined) {
      continue;
    }

    if (key === 'id') assignMetaSlot('id', value);
    else if (key === 'className') assignMetaSlot('className', value);
    else if (key === 'frameClassName') assignMetaSlot('frameClassName', value);
    else if (key === 'when') assignMetaSlot('when', value);
    else if (key === 'visible') assignMetaSlot('visible', value);
    else if (key === 'hidden') assignMetaSlot('hidden', value);
    else if (key === 'disabled') assignMetaSlot('disabled', value);
    else if (key === 'testid') assignMetaSlot('testid', value);
    else if (key === 'frameWrap') assignMetaSlot('frameWrap', value);
    else if (key === 'contextMenu') assignMetaSlot('contextMenu', value);
  }

  return meta;
}

export { buildMetaProgram as buildCompiledMeta };

export function isCompiledStatic(compiled: CompiledRuntimeValue<unknown> | undefined): boolean {
  return !compiled || compiled.kind === 'static';
}
