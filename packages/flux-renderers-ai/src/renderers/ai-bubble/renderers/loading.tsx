import { useEffect, useState } from 'react';
import { t } from '@nop-chaos/flux-i18n';
import type { BubbleContentRendererProps } from '../types.js';
import { TextShimmer } from '../text-shimmer.js';

/** Loading placeholder shown while waiting for the first chunk.
 * plan 529 Phase 3：三点交错脉冲（业界思考态形态；Spinner 移除）——动画走
 * styles.css（prefers-reduced-motion 降级为静态半透明点）。
 * M2-WI3（design.md §5）：标签 shimmer 为上游运行态标签用例（`TextShimmer`
 * 的 `active` 布尔驱动）。
 * M3-WI3（DSH parity D-P3）：挂载起 client-side 时长时钟「用时 N 秒」——
 * 纯呈现（无引擎契约），随 loading 消失随组件卸载归零。 */
export function LoadingContentRenderer({ message }: BubbleContentRendererProps) {
  void message;
  // Client-side elapsed-seconds clock: starts at mount, ticks every second.
  // The renderer unmounts with the loading state, so the clock disappears
  // with it (no engine elapsed contract — see plan Deferred).
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return (
    <div data-slot="ai-bubble-loading" className="flex items-center gap-2 text-muted-foreground">
      <span data-slot="ai-bubble-loading-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <TextShimmer active className="text-sm">
        {t('flux.ai.thinking')}
      </TextShimmer>
      <span data-slot="ai-bubble-loading-elapsed" role="timer" className="text-sm tabular-nums">
        {t('flux.ai.elapsedSeconds', { seconds: elapsed })}
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {t('flux.ai.thinking')}
      </span>
    </div>
  );
}
