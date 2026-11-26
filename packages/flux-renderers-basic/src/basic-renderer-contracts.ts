/**
 * Plan 462 (2026-08-23): extracted the inline prop-contract blocks
 * for the basic package renderers into this sibling module so the
 * main `basic-renderer-definitions.ts` file stays under the 710-line
 * lint ceiling. Each entry is a `{ shape, authoring }` pair keyed by prop
 * name; renderers in the parent file reference these from their
 * `fields` entries as `contract: containerContracts.direction` etc.
 * (RM-4, plan 606: absorbed from the former `propContracts` records).
 *
 * Conventions:
 * - union-of-literals shapes are kept inline (the `anyOf` array
 *   benefits from being next to the field declaration in many
 *   definitions; we only hoist here when the file is too long).
 * - `displayName` and `editorType` are mirrored from the closest
 *   existing pattern (e.g. `union` of 2-3 literals → `select`,
 *   `boolean` → `switch`).
 * - `defaultValue` matches the convention used by the existing
 *   `button` renderer's `variant` (line ~218 of the parent file).
 */
import type { SlotContractPair } from '@nop-chaos/flux-core';

export const containerContracts: Record<string, SlotContractPair> = {
  direction: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'row' },
        { kind: 'literal', value: 'column' },
      ],
    },
    authoring: {
      displayName: 'Direction',
      description:
        'Container axis. "col" (amis short form) is rejected at compile time; use "column".',
      editorType: 'select',
      defaultValue: 'row',
    },
  },
  wrap: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Wrap',
      editorType: 'switch',
    },
  },
  align: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'start' },
        { kind: 'literal', value: 'center' },
        { kind: 'literal', value: 'end' },
        { kind: 'literal', value: 'stretch' },
      ],
    },
    authoring: {
      displayName: 'Align',
      editorType: 'select',
      defaultValue: 'stretch',
    },
  },
};

export const flexContracts: Record<string, SlotContractPair> = {
  direction: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'row' },
        { kind: 'literal', value: 'column' },
        { kind: 'literal', value: 'row-reverse' },
        { kind: 'literal', value: 'column-reverse' },
      ],
    },
    authoring: {
      displayName: 'Direction',
      description:
        'Flex axis. Invalid values (e.g. "col") silently degrade at runtime — schema-level contract catches typos at compile time.',
      editorType: 'select',
      defaultValue: 'row',
    },
  },
  wrap: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Wrap',
      description: 'Whether children wrap to the next line (flex-wrap).',
      editorType: 'switch',
    },
  },
  align: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'start' },
        { kind: 'literal', value: 'center' },
        { kind: 'literal', value: 'end' },
        { kind: 'literal', value: 'stretch' },
        { kind: 'literal', value: 'baseline' },
      ],
    },
    authoring: {
      displayName: 'Align (cross axis)',
      editorType: 'select',
      defaultValue: 'stretch',
    },
  },
  justify: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'start' },
        { kind: 'literal', value: 'center' },
        { kind: 'literal', value: 'end' },
        { kind: 'literal', value: 'between' },
        { kind: 'literal', value: 'around' },
        { kind: 'literal', value: 'evenly' },
      ],
    },
    authoring: {
      displayName: 'Justify (main axis)',
      editorType: 'select',
      defaultValue: 'start',
    },
  },
  alignContent: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'start' },
        { kind: 'literal', value: 'center' },
        { kind: 'literal', value: 'end' },
        { kind: 'literal', value: 'between' },
        { kind: 'literal', value: 'around' },
        { kind: 'literal', value: 'evenly' },
        { kind: 'literal', value: 'stretch' },
      ],
    },
    authoring: {
      displayName: 'Align Content',
      description: 'Cross-axis distribution of multi-line flex lines.',
      editorType: 'select',
      defaultValue: 'stretch',
    },
  },
};

export const textContracts: Record<string, SlotContractPair> = {
  tag: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'span' },
        { kind: 'literal', value: 'p' },
        { kind: 'literal', value: 'h1' },
        { kind: 'literal', value: 'h2' },
        { kind: 'literal', value: 'h3' },
        { kind: 'literal', value: 'h4' },
        { kind: 'literal', value: 'h5' },
        { kind: 'literal', value: 'h6' },
        { kind: 'literal', value: 'label' },
        { kind: 'literal', value: 'div' },
      ],
    },
    authoring: {
      displayName: 'Tag',
      description: 'HTML tag wrapping the text. Defaults to "span".',
      editorType: 'select',
      defaultValue: 'span',
    },
  },
  copyable: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Copyable',
      description: 'Whether the text exposes a copy-to-clipboard action.',
      editorType: 'switch',
    },
  },
  maxLineToggle: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Max Line Toggle',
      description: 'Show a "show more" affordance when text exceeds maxLine.',
      editorType: 'switch',
    },
  },
};

export const iconContracts: Record<string, SlotContractPair> = {
  icon: {
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Icon',
      description: 'Lucide icon name (kebab-case).',
      editorType: 'text',
      defaultValue: 'star',
    },
  },
  size: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'number' },
        { kind: 'literal', value: 'sm' },
        { kind: 'literal', value: 'md' },
        { kind: 'literal', value: 'lg' },
      ],
    },
    authoring: {
      displayName: 'Size',
      description:
        'Numeric pixel size (e.g. 24) or named token (sm/md/lg). Renderer falls back to 16 on invalid values.',
      editorType: 'text',
      defaultValue: 'md',
    },
  },
};

export const badgeContracts: Record<string, SlotContractPair> = {
  level: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'info' },
        { kind: 'literal', value: 'success' },
        { kind: 'literal', value: 'warning' },
        { kind: 'literal', value: 'danger' },
      ],
    },
    authoring: {
      displayName: 'Level',
      description: 'Semantic color level. Maps to bg-{level} tokens.',
      editorType: 'select',
      defaultValue: 'info',
    },
  },
};
