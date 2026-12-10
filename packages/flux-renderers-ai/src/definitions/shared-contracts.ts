const SUBMIT_TYPE_LITERALS = ['enter', 'ctrlEnter', 'shiftEnter'] as const;
export const BUBBLE_PLACEMENT_LITERALS = ['start', 'end', 'auto'] as const;
export const BUBBLE_SHAPE_LITERALS = ['corner', 'rounded', 'none'] as const;
export const WELCOME_ALIGN_LITERALS = ['left', 'center', 'right'] as const;
export const PROMPTS_LAYOUT_LITERALS = ['vertical', 'horizontal', 'wrap'] as const;
export const PROMPTS_SIZE_LITERALS = ['sm', 'md', 'lg'] as const;
export const FEEDBACK_ACTION_LITERALS = ['copy', 'refresh', 'like', 'dislike', 'sources'] as const;

export const submitTypeContract = {
  displayName: 'Submit Type',
  shape: {
    kind: 'union' as const,
    anyOf: SUBMIT_TYPE_LITERALS.map((v) => ({ kind: 'literal' as const, value: v })),
  },
  editorType: 'select',
  defaultValue: 'enter',
};
