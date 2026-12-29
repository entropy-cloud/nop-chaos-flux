export type NopDebuggerTab = 'overview' | 'timeline' | 'network' | 'node' | 'recording';

/** Host-registered panel tab ids live in the `x-` namespace and can never collide with built-in tabs. */
export type NopDebuggerExtensionTabId = `x-${string}`;

export type NopDebuggerAnyTab = NopDebuggerTab | NopDebuggerExtensionTabId;

export type DebuggerWindowDock = 'floating' | 'bottom-left';
