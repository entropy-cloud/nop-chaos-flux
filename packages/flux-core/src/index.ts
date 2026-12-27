export * from './types.js';
export * from './schema-diagnostics/index.js';
export * from './value-shape.js';
export * from './validation-model.js';
export * from './constants.js';
export * from './compiled-cid.js';
export * from './value-adapter.js';
export { commitCompositeState } from './commit-state.js';
export * from './registry.js';
export * from './format-registry.js';

export {
  clampArrayIndex,
  clampInsertIndex,
  insertArrayValue,
  moveArrayValue,
  removeArrayValue,
  swapArrayValue,
} from './utils/array.js';

export { resolveClassAliases, mergeClassAliases } from './class-aliases.js';

export {
  isPlainObject,
  isRecord,
  toRecord,
  toPositiveNumber,
  toStringArray,
  shallowEqualRecords,
  shallowEqual,
  deepEqual,
} from './utils/object.js';
export {
  parsePath,
  normalizeRootPath,
  normalizeRootPaths,
  DANGEROUS_PATH_SEGMENTS,
  getIn,
  hasOwnSegments,
  setIn,
  resolveRelativePath,
  toJsonPointer,
  appendToJsonPointer,
  toDependencySetWildcardTail,
} from './utils/path.js';
export {
  readOptionField,
  projectOption,
  projectOptions,
  projectChoiceOptions,
  projectChoiceGroups,
} from './option-projection.js';
export type {
  OptionFieldLookup,
  ReadOptionFieldOptions,
  ProjectOptionConfig,
  ProjectedOption,
  ProjectedChoiceOption,
  ProjectedChoiceGroup,
} from './option-projection.js';
export {
  mergeJson,
  diffToDelta,
  classifyList,
  readIdentity,
  planListMerge,
  DEFAULT_IDENTITY_KEYS,
  DEFAULT_OVERRIDE_KEY,
  DEFAULT_UNIQUE_ATTR_KEY,
  DEFAULT_VIRTUAL_KEY,
} from './json-merge/index.js';
export type {
  DeltaResult,
  IdentityRef,
  JsonMergeOptions,
  ListIdentityKind,
  ListMergeSlot,
  MergeDiagnostic,
  MergeDiagnosticCode,
  MergeMarkers,
  MergeResult,
} from './json-merge/index.js';
export { genId } from './utils/id.js';
export { amountInWords } from './utils/amount-in-words.js';
export { cloneDeep } from './utils/object.js';
export {
  extractCompiledRoots,
  firstCompiledRoot,
  isSchema,
  isSchemaArray,
  isSchemaInput,
  isCompiledNode,
  isTemplateNode,
  createNodeId,
} from './utils/schema.js';
export { decorateRendererEnv } from './utils/renderer-env.js';
export {
  createSnapshotId,
  getSnapshotRegistry,
  recordSnapshotRegistry,
  releaseSnapshotRegistry,
  releaseSnapshotsOfOwner,
  snapshotRegistrySize,
} from './snapshot-index.js';
export {
  isReportedImportError,
  markImportErrorReported,
  reportImportFailure,
} from './utils/import-failure.js';
export { createLazyLibLoader } from './utils/lazy-lib.js';
export {
  computeAlignmentSnap,
  type AlignmentSnapAxis,
  type AlignmentSnapRect,
  type AlignmentSnapResult,
} from './utils/alignment-snap.js';
export { captureVerbatimValue } from './utils/verbatim-capture.js';
export type { LazyLibLoader } from './utils/lazy-lib.js';
export { reportRuntimeHostIssue } from './utils/runtime-host-reporting.js';
export {
  createLifecycleGuard,
  createWriteDrain,
  invokeIsolated,
  linkDisposal,
  runWithExitResets,
} from './utils/lifecycle/index.js';
export type {
  DisposableGenerator,
  DisposalLink,
  DisposalLinkOptions,
  InvokeIsolatedOptions,
  LifecycleGuard,
  LifecycleToken,
  WriteDrain,
} from './utils/lifecycle/index.js';

export { createNamedActionProvider } from './named-action-provider.js';
export { createTemplateRegion, validateRegionParams } from './nested-regions.js';
export type { RegionCompileSchema } from './nested-regions.js';

export {
  FAIL_ON_SCHEMA_DIAGNOSTICS_KEY,
  STRICT_VALIDATION_KEY,
  isStrictValidationEnabled,
  shouldFailOnSchemaDiagnostics,
  setFailOnSchemaDiagnosticsGlobal,
  setStrictValidationGlobal,
} from './strict-mode.js';

export type { PathBindingContext, PathBindingService } from './utils/path-binding.js';
export { createPathBinding, projectBooleanMap, projectFieldStates } from './utils/path-binding.js';
export type { RendererEnvDecoratorHooks } from './utils/renderer-env.js';
export type { RuntimeHostIssueInput } from './utils/runtime-host-reporting.js';

export { validationErrorsEqual } from './utils/validation-utils.js';
export { normalizeInstancePath } from './utils/instance-path.js';
export { cancelPendingDebounce, scheduleDebounce } from './utils/debounce.js';
export { isSafeNavigationUrl } from './utils/url.js';
export { isBacktrackingSafePattern } from './utils/safe-regex.js';
export type { SafeNavigationUrlOptions } from './utils/url.js';
export { composeAbortSignals } from './utils/abort-signals.js';
export type { AbortSignalLike } from './utils/abort-signals.js';
export {
  matchesValueShape,
  validateHostMethodPayload,
} from './schema-diagnostics/value-shape-runtime.js';
export { defineRendererFamily } from './renderer-definition-builder.js';
export {
  resolveRendererPropContracts,
  resolveRendererEventContracts,
  resolveRendererScopeExports,
  type PropContractView,
  type EventContractView,
} from './renderer-prop-contracts.js';
export {
  resolveDefinitionSlots,
  findExplicitFieldRule,
  resolveExplicitFieldRules,
  shapeContainsBoolean,
  slotRuleRequiresBooleanLiteral,
} from './renderer-definition-slots.js';
export {
  createHostActionProvider,
  createHostMethodValidator,
  toHostActionError,
  type HostActionProviderFactoryOptions,
  type HostCommandResult,
} from './host-action-provider.js';

export { setMessageFormatter, getMessageFormatter } from './i18n-sink.js';
export type { MessageFormatter } from './i18n-sink.js';

export type {
  DomainBridge,
  BusyActionPhase,
  BusyActionState,
  WorkbenchSessionState,
  ResourceBrowserInteractionPolicy,
} from './workbench/index.js';

export type {
  StructuralLoopBindings,
  StructuralLoopRenderContext,
} from './types/renderer-hooks.js';
export type { ReactionHandleConfigureOptions } from './types/renderer-core.js';
export type {
  RendererMonitor,
  RendererMonitorErrorEvent,
  RendererMonitorEvent,
} from './types/monitor.js';

export { isAbortError, buildScopeChain } from './runtime-inspection.js';

export {
  isImeComposingKeyEvent,
  hasModifierKeys,
  isEditableKeyTarget,
  isActivatingKeyTarget,
  isEnterSubmitGuardBlocked,
} from './keymap-guard.js';
export type { KeymapEventLike, KeymapTargetLike } from './keymap-guard.js';

export {
  findUnreferencedContracts,
  isRendererEventKeyReferenced,
  buildPerRendererSourceResolver,
} from './contract-honesty.js';
export { collectCapabilityContractDrift } from './capability-contract-drift.js';
export type { CapabilityContractDriftIssue } from './capability-contract-drift.js';
export type {
  ContractHonestyViolation,
  ContractHonestySources,
  ContractHonestySourceResolver,
  ContractHonestySourceFile,
} from './contract-honesty.js';
export {
  INSPECTOR_ADAPTER_KEY,
  INSPECTOR_EDITOR_TYPE_KEY,
  INSPECTOR_EVENTS_KEY,
  INSPECTOR_RAW_JSON_FIELD,
  INSPECTOR_READONLY_KEY,
  buildInspectorSchema,
  deriveControlFromShape,
  resolveInspectorRoutedKeys,
  type InspectorBuildOptions,
  type InspectorControlAdapter,
} from './authoring/index.js';
