import { type RendererRegistry  } from '@nop-chaos/flux-core';
import { mobileRendererBindings } from './mobile-renderer-definitions.js';

import { installBindings } from '@nop-chaos/flux-react';
export type {
  PickerViewSchema,
  WheelPickerOption,
  WheelPickerSchema,
  WheelDatePickerSchema,
  WheelTimePickerSchema,
  WheelCascaderOption,
  WheelCascaderSchema,
  FloatingPanelSchema,
  FloatingBubbleSchema,
  ActionSheetItem,
  ActionSheetSchema,
  ImageViewerSchema,
  IndexBarItem,
  IndexBarSchema,
  NumberKeyboardSchema,
  ScrollMaskAxis,
  PullRefreshSchema,
  InfiniteScrollSchema,
  SwipeCellSchema,
  CountdownSchema,
  NoticeBarSchema,
  NoticeBarVariant,
} from './schemas.js';

// 统一延迟加载：实现组件只能经 mobile-renderer-definitions*.ts 的异步 chunk 触达；
// 包入口不再静态再导出 *Renderer 实现（3d 包「heavy re-exports trimmed」先例），
// 宿主运行时只需 registerMobileRenderers；实现直用方走包内 relative path。

export { mobileRendererDefinitions, mobileRendererBindings } from './mobile-renderer-definitions.js';
export type { MobileRendererSchema } from './mobile-renderer-definitions.js';

export { useTouch } from './hooks/use-touch.js';
export type {
  TouchState,
  TouchDirection,
  UseTouchOptions,
  UseTouchReturn,
} from './hooks/use-touch.js';

// M6 gesture infrastructure (plan 664): shared algorithm layer for the
// mobile package's own surfaces (M7 picker / M8 panels) and for hosts
// building custom mobile interactions.
export {
  rubberband,
  nearest,
  momentumDistance,
  momentumDuration,
  quartEaseOut,
  RUBBERBAND_CONSTANT,
  MOMENTUM_DECELERATION,
} from './hooks/gesture-math.js';
export { VelocityTracker } from './hooks/velocity-tracker.js';
export { MomentumAnimator } from './hooks/momentum-animator.js';
export type { MomentumAnimationOptions } from './hooks/momentum-animator.js';
export { supportsPassiveEvents } from './hooks/supports-passive.js';
export { suppressClickAfterDrag } from './hooks/click-suppression.js';
export { useLockScroll } from './hooks/use-lock-scroll.js';
export type { UseLockScrollOptions } from './hooks/use-lock-scroll.js';

export function registerMobileRenderers(registry: RendererRegistry) {
  return installBindings(registry, mobileRendererBindings);
}
