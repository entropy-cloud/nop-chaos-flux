import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { formAdvancedRendererBindings } from '../index.js';

export const allFormDefs = [...formRendererBindings, ...formAdvancedRendererBindings];
