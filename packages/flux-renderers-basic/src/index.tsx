import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { basicRendererBindings } from './basic-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export * from './schemas.js';
export { PageRenderer } from './page.js';
export { ContainerRenderer } from './container.js';
export { FlexRenderer } from './flex.js';
export { TextRenderer } from './text.js';
export { ButtonRenderer } from './button.js';
export { IconRenderer } from './icon.js';
export { BadgeRenderer } from './badge.js';
export { DynamicRenderer } from './dynamic-renderer.js';
export { ReactionRenderer } from './reaction.js';
export { DialogRenderer } from './dialog.js';
export { DrawerRenderer } from './drawer.js';
export { CommandPaletteRenderer } from './command-palette.js';
export { TabsRenderer } from './tabs.js';
export { FragmentRenderer } from './fragment.js';
export { LoopRenderer } from './loop.js';
export { RecurseRenderer } from './recurse.js';
export { ScopeDebugRenderer } from './scope-debug.js';
export { basicRendererBindings, basicRendererDefinitions } from './basic-renderer-definitions.js';
export { copyToClipboard } from './copy-to-clipboard.js';
export type { CopyToClipboardResult } from './copy-to-clipboard.js';
export { useCopyFeedback } from './use-copy-feedback.js';
export type { UseCopyFeedbackOptions } from './use-copy-feedback.js';

export function registerBasicRenderers(registry: RendererRegistry) {
  return installBindings(registry, basicRendererBindings);
}
