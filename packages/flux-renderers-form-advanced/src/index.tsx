import { type RendererRegistry } from '@nop-chaos/flux-core';
import { iconPickerRendererBinding } from './icon-picker.js';
import { arrayEditorRendererBinding } from './array-editor.js';
import { arrayFieldRendererBinding } from './composite-field/array-field.js';
import { comboRendererBinding } from './combo-renderer.js';
import { conditionBuilderRendererBinding } from './condition-builder/condition-builder.js';
import { detailFieldRendererBinding } from './detail-view/detail-field.js';
import { detailViewRendererBinding } from './detail-view/detail-view.js';
import { editorRendererBinding } from './editor-renderer.js';
import { inputFileRendererBinding } from './input-file-renderer.js';
import { inputImageRendererBinding } from './input-image-renderer.js';
import { inputTableRendererBinding } from './input-table-renderer.js';
import { keyValueRendererBinding } from './key-value.js';
import { objectFieldRendererBinding } from './composite-field/object-field.js';
import { pickerRendererBinding } from './picker-renderer.js';
import { tagListRendererBinding } from './tag-list.js';
import { transferRendererBinding } from './transfer-renderer.js';
import { treeControlRendererBindings } from './tree-controls.js';
import { variantFieldRendererBinding } from './variant-field/variant-field.js';

import { installBindings } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { RendererDefinition } from '@nop-chaos/flux-core';
export { IconPickerRenderer, iconPickerRendererDefinition, iconPickerRendererBinding } from './icon-picker.js';
export { ArrayEditorRenderer, arrayEditorRendererDefinition, arrayEditorRendererBinding } from './array-editor.js';
export { ArrayFieldRenderer, arrayFieldRendererDefinition, arrayFieldRendererBinding } from './composite-field/array-field.js';
export { ComboRenderer, comboRendererDefinition, comboRendererBinding } from './combo-renderer.js';
export {

  ConditionBuilderRenderer,
  conditionBuilderRendererDefinition,
  conditionBuilderRendererBinding,
} from './condition-builder/condition-builder.js';
export { DetailFieldRenderer, detailFieldRendererDefinition, detailFieldRendererBinding } from './detail-view/detail-field.js';
export { DetailViewRenderer, detailViewRendererDefinition, detailViewRendererBinding } from './detail-view/detail-view.js';
export { EditorRenderer, editorRendererDefinition, editorRendererBinding } from './editor-renderer.js';
export { InputFileRenderer, inputFileRendererDefinition, inputFileRendererBinding } from './input-file-renderer.js';
export { InputImageRenderer, inputImageRendererDefinition, inputImageRendererBinding } from './input-image-renderer.js';
export { InputTableRenderer, inputTableRendererDefinition, inputTableRendererBinding } from './input-table-renderer.js';
export { KeyValueRenderer, keyValueRendererDefinition, keyValueRendererBinding } from './key-value.js';
export { ObjectFieldRenderer, objectFieldRendererDefinition, objectFieldRendererBinding } from './composite-field/object-field.js';
export { PickerRenderer, pickerRendererBinding } from './picker-renderer.js';
export { pickerRendererDefinition } from './picker-renderer-definition.js';
export { TagListRenderer, tagListRendererDefinition, tagListRendererBinding } from './tag-list.js';
export { TransferRenderer, transferRendererDefinition, transferRendererBinding } from './transfer-renderer.js';
export { treeControlRendererDefinitions } from './tree-controls.js';
export {

  VariantFieldRenderer,
  variantFieldRendererDefinition,
  variantFieldRendererBinding,
} from './variant-field/variant-field.js';
export type * from './condition-builder/types.js';
export type {
  InputFileSchema,
  InputImageSchema,
  UploadResultItem,
  UploadValueMode,
  UploadItemState,
} from './upload-schemas.js';
export type { EditorSchema, EditorToolbarButton } from './editor-schemas.js';

export const formAdvancedRendererBindings: RendererBinding[] = [
  ...treeControlRendererBindings,
  tagListRendererBinding,
  keyValueRendererBinding,
  arrayEditorRendererBinding,
  conditionBuilderRendererBinding,
  objectFieldRendererBinding,
  arrayFieldRendererBinding,
  variantFieldRendererBinding,
  detailFieldRendererBinding,
  detailViewRendererBinding,
  editorRendererBinding,
  inputFileRendererBinding,
  inputImageRendererBinding,
  comboRendererBinding,
  inputTableRendererBinding,
  transferRendererBinding,
  pickerRendererBinding,
  iconPickerRendererBinding,
];

export const formAdvancedRendererDefinitions: RendererDefinition[] =
  formAdvancedRendererBindings.map((binding) => binding.definition);

export function registerFormAdvancedRenderers(registry: RendererRegistry) {
  return installBindings(registry, formAdvancedRendererBindings);
}
