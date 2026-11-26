import type { RendererDefinition } from './types/renderer-definition-types.js';
import type { ValueShape } from './value-shape.js';
import { resolveDefinitionSlots } from './renderer-definition-slots.js';

/**
 * Prop-contract view (M1b Phase 3): the tooling face over a renderer's prop
 * slots — the former prop-contract record re-homed as a local view type
 * derived from slots (RM-3 plan 605 / RM-4 plan 606 lineage; the inline
 * `contract` envelope and the `fields` array are deleted).
 */
export interface PropContractView {
  shape: ValueShape;
  displayName: string;
  description?: string;
  editorType?: string;
  defaultValue?: unknown;
  required?: boolean;
}

/**
 * Event-contract view (M1b Phase 3): the tooling face over a renderer's
 * event slots — the former event-contract record re-homed as a local view
 * type derived from slots (RM-5 plan 607 lineage).
 */
export interface EventContractView {
  displayName: string;
  description?: string;
  payload?: ValueShape;
}

/**
 * Contract view over a renderer's slot declarations. Slot-form prop
 * membership is judged by `authoring` presence (never by `shape ≠ unknown`,
 * which would pull the ~90 shape-only props into the view); the four carrier
 * kinds (`region`/`reaction`/`raw`/`meta`) surface their uploaded alternate
 * prop-form contract (`shape` ∨ `authoring` present); `event` and
 * `schema-def` never enter the prop view. `required` is read from the prop
 * slot's own `required` member (the M1b Phase 3 落位定案 — one axis, one
 * member; not an authoring member).
 */
export function resolveRendererPropContracts(
  renderer: RendererDefinition,
): Readonly<Record<string, PropContractView>> {
  const contracts: Record<string, PropContractView> = {};

  for (const slot of resolveDefinitionSlots(renderer)) {
    if (!slot.key || slot.key in contracts) {
      continue;
    }
    if (slot.kind === 'event' || slot.kind === 'schema-def') {
      continue;
    }
    if (slot.kind === 'prop') {
      if (!slot.authoring) {
        continue;
      }
      contracts[slot.key] = {
        shape: slot.shape ?? { kind: 'unknown' },
        displayName: slot.authoring.displayName ?? slot.key,
        description: slot.authoring.description,
        editorType: slot.authoring.editorType,
        defaultValue: slot.authoring.defaultValue,
        required: slot.required,
      };
      continue;
    }
    // Carrier kinds: the alternate prop-form contract metadata uploaded by
    // the duplicate-key merge rule (compile kind stays the carrier's).
    if (!slot.shape && !slot.authoring) {
      continue;
    }
    contracts[slot.key] = {
      shape: slot.shape ?? { kind: 'unknown' },
      displayName: slot.authoring?.displayName ?? slot.key,
      description: slot.authoring?.description,
      editorType: slot.authoring?.editorType,
      defaultValue: slot.authoring?.defaultValue,
    };
  }

  return contracts;
}

/**
 * Event-contract view over a renderer's slot declarations (RM-5, plan 607
 * lineage): `kind: 'event'` slots carrying contract metadata surface their
 * `payload` / `displayName` / `description` as `EventContractView`s. Slots
 * without any metadata are classified events with no authoring metadata and
 * do not appear in the view.
 */
export function resolveRendererEventContracts(
  renderer: RendererDefinition,
): Readonly<Record<string, EventContractView>> {
  const events: Record<string, EventContractView> = {};

  for (const slot of resolveDefinitionSlots(renderer)) {
    if (slot.kind !== 'event' || !slot.key || slot.key in events) {
      continue;
    }
    if (!slot.payload && !slot.authoring) {
      continue;
    }
    events[slot.key] = {
      displayName: slot.authoring?.displayName ?? slot.key,
      description: slot.authoring?.description,
      payload: slot.payload,
    };
  }

  return events;
}

/**
 * Scope-export view over a renderer's `injectedLocals` entries (RM-6, plan
 * 608): entries that carry a `shape` surface it for tooling. Entries without
 * a shape (pure compiler symbols like `$page`) do not appear — matching the
 * former `scopeExportContracts` channel's key set exactly.
 */
export function resolveRendererScopeExports(
  renderer: RendererDefinition,
): Readonly<Record<string, ValueShape>> {
  const exports: Record<string, ValueShape> = {};

  for (const [name, info] of Object.entries(renderer.injectedLocals ?? {})) {
    if (info.shape) {
      exports[name] = info.shape;
    }
  }

  return exports;
}
