export function toggleKeySelection(
  prev: ReadonlySet<string>,
  key: string,
  mode: 'single' | 'multiple',
): Set<string> {
  if (mode === 'single') {
    return prev.has(key) ? new Set<string>() : new Set<string>([key]);
  }
  const next = new Set<string>(prev);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}
