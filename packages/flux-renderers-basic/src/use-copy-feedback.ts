import React, { useEffect, useRef, useState } from 'react';
import { copyToClipboard } from './copy-to-clipboard.js';

export interface UseCopyFeedbackOptions {
  /** Fired after a successful copy, after the copied-state flip + timer reset. */
  onSuccess?: () => void;
  /** Fired when the copy failed (clipboard denied / unavailable). */
  onError?: () => void;
}

/**
 * Shared copy-button feedback core (text renderer + table cell chrome):
 * copied flag with a 1500ms auto-reset, timer cleanup on unmount, and a
 * click handler that stops propagation before copying. Toast/aria/icon
 * presentation stays with the consumer.
 */
export function useCopyFeedback(value: string, options: UseCopyFeedbackOptions = {}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const onClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const result = await copyToClipboard(value);
    if (result.success) {
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
      options.onSuccess?.();
    } else {
      options.onError?.();
    }
  };

  return { copied, onClick };
}
