// Plan 594 (CX-15): thin wrapper over the shared contract-honesty harness (@nop-chaos/flux-react/test-support); discovery baseline pinned from the pre-594 file (plan Phase 1).
import { runContractHonestyGuardSuite } from '@nop-chaos/flux-react/test-support';
import { contentRendererDefinitions } from './index.js';

runContractHonestyGuardSuite({
  packageName: 'flux-renderers-content',
  definitions: contentRendererDefinitions,
  srcDir: import.meta.dirname,
  // capabilityHandles 3 -> 7: flux-contract-alignment E9 declared the four
  // diff-view ComponentHandle methods (toggleViewType/setViewType/expandAll/
  // collapseAll) that were implemented in diff-view-renderer.tsx but absent
  // from componentCapabilityContracts.
  discoveryBaseline: { renderers: 22, eventKeys: 13, capabilityHandles: 7 },
});
