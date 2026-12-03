import type { DesignerSnapshot } from '../types.js';
import type { DesignerCore } from '../designer-core-types.js';

export interface DesignerStoreAdapter {
  getState(): DesignerSnapshot;
  subscribe(listener: () => void): () => void;
  getSnapshot(): DesignerSnapshot;
}

export function createDesignerStoreAdapter(core: DesignerCore): DesignerStoreAdapter {
  function getState(): DesignerSnapshot {
    return core.getSnapshot();
  }

  function getSnapshot(): DesignerSnapshot {
    return core.getSnapshot();
  }

  function subscribe(listener: () => void): () => void {
    return core.subscribe(() => {
      listener();
    });
  }

  return { getState, subscribe, getSnapshot };
}
