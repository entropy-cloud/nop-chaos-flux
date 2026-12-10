import { isSafeNavigationUrl } from '@nop-chaos/flux-core';

const RELATIVE_URL_BASE = 'https://relative.invalid/';

export function sanitizeSafeSourceUrl(url: string): string | undefined {
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (!isSafeNavigationUrl(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed, RELATIVE_URL_BASE);
    if (parsed.protocol === 'data:') return undefined;
  } catch {
    return undefined;
  }
  return trimmed;
}
