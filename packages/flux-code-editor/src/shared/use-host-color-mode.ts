import { useSyncExternalStore } from 'react';

function readHostColorMode(): 'light' | 'dark' {
  if (typeof document === 'undefined') {
    return 'light';
  }
  const mode = document.documentElement.dataset.mode;
  if (mode === 'dark' || mode === 'light') {
    return mode;
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function subscribeHostColorMode(onStoreChange: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return () => {};
  }
  const observer = new MutationObserver(() => {
    onStoreChange();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-mode', 'class'],
  });
  return () => observer.disconnect();
}

export function useHostColorMode(): 'light' | 'dark' {
  return useSyncExternalStore(subscribeHostColorMode, readHostColorMode, () => 'light');
}
