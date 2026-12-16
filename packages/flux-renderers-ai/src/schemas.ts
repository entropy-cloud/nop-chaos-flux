import type { ActionSchema, BaseSchema, SchemaInput, SchemaObject, SchemaValue } from '@nop-chaos/flux-core';

export interface AiChatSchema extends BaseSchema {
  type: 'ai-chat';
  /** Expression resolving to an `AiConnector` instance (host injects via xui:imports). */
  connector?: SchemaValue;
  /**
   * Optional host-injected external `MessageEngine` to bind instead of
   * self-creating one (design.md §11.2/§11.5). Typically `${engine}` (relative
   * scope read of page-data) or `${$ai.engine}` — symmetric with
   * `connector` / `conversationController`: these are resolved prop values
   * (host objects), NOT reactive scope snapshots, so this does not violate the
   * "engine instance must not enter reactive scope" rule (§11.5 line 467
   * constrains scope snapshots, not resolved props). When bound (e.g. to
   * `useConversation.activeEngine`), `ai-chat` shares the conversation
   * manager's single engine so persistence / multi-conversation scenarios
   * reuse all `ai-chat` capabilities (regions, namespace, ComponentHandle).
   * When omitted, `ai-chat` self-creates an engine (zero-regression default).
   */
  engine?: SchemaValue;
  placeholder?: string;
  systemPrompt?: string;
  submitType?: 'enter' | 'ctrlEnter' | 'shiftEnter';
  maxLength?: number;
  showWordLimit?: boolean;
  /**
   * A-4 timestamp footer: when true, every bubble in the message list renders
   * its `metadata.createdAt` as a localized time. Forwarded through
   * `ai-message-list` to each `ai-bubble` (the bubble itself defaults to
   * `showTimestamp=false` when used standalone without the prop).
   */
  showTimestamp?: boolean;
  /**
   * D3 (product-spec §3.1): when true, every bubble in the message list
   * renders its avatar (lucide `Bot`/`User` by role). Forwarded through
   * `ai-message-list` to each `ai-bubble` (the bubble itself defaults to
   * `showAvatar=false` when used standalone without the prop).
   */
  showAvatar?: boolean;
  initialMessages?: SchemaValue;
  /**
   * P6 (A6): host-injected rich-text extension for the embedded `ai-sender`.
   * Expression resolving to a `React.ComponentType<AiSenderExtensionProps>`
   * (typically `${$ai.tiptapSender}`). See `AiSenderSchema.senderExtensions`
   * for the full contract. When omitted, the built-in `<Textarea>` is used.
   */
  senderExtensions?: SchemaValue;
  /**
   * Optional host-side conversation controller (expression-resolved, typically
   * `${$ai.controller}`). When bound, the `ai` namespace's conversation actions
   * delegate to it. P1 (design.md §14.2).
   */
  conversationController?: SchemaValue;
  /** Optional scope-owned active conversation id (host manages via useConversation). */
  activeConversationId?: SchemaValue;
  /**
   * P2 agentic tool loop: expression resolving to `AiToolSchema[]` (host
   * injects via xui:imports). When set with `toolExecutor`, the engine runs a
   * multi-round tool_calls loop (design.md §engine §8.3).
   */
  tools?: SchemaValue;
  /** Expression resolving to a `ToolExecutor` (host injects via xui:imports). */
  toolExecutor?: SchemaValue;
  /** Max consecutive tool rounds before the loop terminates (default 8). */
  maxToolRounds?: number;
  /**
   * Layer C: explicit component identity for `component:<method>` actions.
   * Defaults to the node id / testid when omitted (design.md §11.1/§14.3).
   */
  componentId?: string;
  componentName?: string;

  header?: SchemaInput;
  footer?: SchemaInput;
  beforeMessages?: SchemaInput;
  afterMessages?: SchemaInput;
  emptyState?: SchemaInput;
  /**
   * M2-WI4 (design.md §6): question-card region rendered between afterMessages
   * and the footer. ACTIVATION CONTRACT (binding): when the region is present
   * AND renders non-null it REPLACES `AiSenderView` (takeover composer slot);
   * when absent or rendering null the built-in sender falls back (a host
   * rendering empty must never strip the composer). `requestKey` is a
   * host-content parameter projected into the region scope — it is NOT
   * engine-driven.
   */
  questionCard?: SchemaInput;
  /**
   * M2-WI4: host-owned `requestKey` for the `questionCard` region (DSH §6
   * semantics — a key change re-arms the card). Projected into the region
   * scope so templates read `${requestKey}`; never engine-driven.
   */
  requestKey?: SchemaValue;

  onResponseComplete?: ActionSchema | ActionSchema[];
  onError?: ActionSchema | ActionSchema[];
  onAbort?: ActionSchema | ActionSchema[];
  onConversationChange?: ActionSchema | ActionSchema[];
  /**
   * A-16 message branches: host-managed branch set + active id, projected into
   * the `ai-chat` context so each `ai-bubble` can render a prev/next picker for
   * messages that are branch points. The engine stores NO branch set; the host
   * owns full branch history and loads a branch via `component:setMessages`
   * (or `engine.setMessages`) on `onBranchChange`.
   */
  branches?: SchemaValue;
  activeBranchId?: SchemaValue;

  onBranchChange?: ActionSchema | ActionSchema[];

  /**
   * P2-4 (2026-08-10 multi-audit): HITL approval dispatch for the bubble path.
   * Threaded from `ai-chat` schema events → AiChatContextValue → AiMessageList
   * → AiBubbleView → the message-level tools renderer → FallbackToolCallCard,
   * so a pending tool-call card rendered inside a bubble can approve/reject
   * (mirrors the `onBranchChange` chain).
   */
  onApproval?: ActionSchema | ActionSchema[];

  /**
   * A-6 per-tool card registry (M2-WI2 closure re-audit B1): host objects
   * resolving to `BubbleToolRendererMatch[]`, threaded schema → context →
   * ai-message-list → bubble so custom tool cards reach the block path inside
   * a chat. Omitted → generic fallback card.
   */
  toolRenderers?: SchemaValue;
}

/**
 * A-16: a single message branch. The host builds this list (e.g. keyed by the
 * user message being regenerated) and the engine's `regenerate` stamps
 * `metadata.branchId` on the assistant messages it produces.
 */
export interface AiBranch {
  id: string;
  messageId: string;
}

export interface AiMessageListSchema extends BaseSchema {
  type: 'ai-message-list';
  autoScroll?: boolean;
  emptyRegion?: SchemaInput;
  /** A-4: when true, bubbles render their `metadata.createdAt` time footer. */
  showTimestamp?: boolean;
  /** D3: when true, bubbles render their role-dispatched lucide avatar. */
  showAvatar?: boolean;
}

export interface AiBubbleSchema extends BaseSchema {
  type: 'ai-bubble';
  message?: SchemaValue;
  placement?: 'start' | 'end' | 'auto';
  shape?: 'corner' | 'rounded' | 'none';
  showAvatar?: boolean;
  showTimestamp?: boolean;
  /**
   * D3 (product-spec §3.1): host-provided avatar override (expression
   * resolving to a ReactNode, injected via `xui:imports` / programmatic use).
   * Consumed by `AiBubbleRenderer` and forwarded to `AiBubbleView.avatar`;
   * when absent the avatar renders lucide `Bot`/`User` dispatched by role.
   */
  avatar?: SchemaValue;
  /**
   * A-16 message branches: the host-managed branch set this message belongs to.
   * Each entry maps a branch id to a message id; the picker renders prev/next +
   * a counter when the current message's id appears in the set. Omitting it
   * (or an empty list) renders no picker (`branch-no-host-data`).
   */
  branches?: SchemaValue;
  activeBranchId?: SchemaValue;

  onBranchChange?: ActionSchema | ActionSchema[];

  /**
   * P2-4 (2026-08-10 multi-audit): HITL approval dispatch for the standalone
   * bubble path (schema-driven `ai-bubble` outside a chat). In an `ai-chat`
   * subtree the context-wired callback wins; this event is the standalone
   * equivalent.
   */
  onApproval?: ActionSchema | ActionSchema[];

  /**
   * A-6 per-tool card registry (M2-WI2 closure re-audit B1): host objects
   * resolving to `BubbleToolRendererMatch[]`. Threaded to
   * `AiBubbleView.toolRenderers` so schema/message-list hosts can override the
   * generic tool card on the block path. Omitted → fallback card.
   */
  toolRenderers?: SchemaValue;
}

export interface AiSenderSchema extends BaseSchema {
  type: 'ai-sender';
  placeholder?: string;
  loading?: SchemaValue;
  maxLength?: number;
  showWordLimit?: boolean;
  submitType?: 'enter' | 'ctrlEnter' | 'shiftEnter';
  clearOnSubmit?: boolean;
  /**
   * P6 Tiptap rich-text extension (A6, design.md §10). Expression resolving to
   * a `React.ComponentType<AiSenderExtensionProps>` that the host injects via
   * `xui:imports` (typically `${$ai.tiptapSender}`). When present, `ai-sender`
   * delegates the input area to this component (host-owned — usually a Tiptap
   * editor from `./rich-text` subpath); when absent, falls back to the
   * built-in `<Textarea>` (zero-regression P0 behavior). The component receives
   * draft/onChange/onSubmit/onCancel/loading/etc. via `AiSenderExtensionProps`
   * and serializes its content to plain text before calling `onSubmit` — the
   * engine contract (`sendMessage(text: string)`) is unchanged.
   */
  senderExtensions?: SchemaValue;

  onSubmit?: ActionSchema | ActionSchema[];
  onCancel?: ActionSchema | ActionSchema[];
  onChange?: ActionSchema | ActionSchema[];
}

/**
 * Props the host-injected rich-text extension component receives (P6, A6).
 *
 * `ai-sender` constructs this object and renders `<ExtensionComponent {...ctx} />`
 * when `senderExtensions` resolves to a component. The extension owns the
 * editing surface (e.g. Tiptap from `@nop-chaos/flux-renderers-ai/rich-text`);
 * it serializes its content to a plain `string` for `onChange`/`onSubmit` so
 * the message-engine contract stays unchanged.
 *
 * Erased at compile time (`export type` only from `src/index.ts`) — importing
 * this interface does NOT pull Tiptap into the host bundle.
 */
export interface AiSenderExtensionProps {
  /** Current draft plain-text value (controlled). */
  value: string;
  /** Fired with the serialized plain text whenever the editor content changes. */
  onChange: (text: string) => void;
  /** Submit the current draft (already plain-text-serialized by the extension). */
  onSubmit: () => void;
  /** Abort the in-flight request (maps to `engine.abort()`). */
  onCancel: () => void;
  /** True while a request is streaming — disables input + shows the stop button. */
  loading?: boolean;
  /** Placeholder text for the empty editor. */
  placeholder?: string;
  /** Max draft length in characters; extension should enforce / count this. */
  maxLength?: number;
  /** When true, render a `n/maxLength` counter (mirror of the Textarea version). */
  showWordLimit?: boolean;
  /** Submit trigger mode (extension wires its own keymap accordingly). */
  submitType?: 'enter' | 'ctrlEnter' | 'shiftEnter';
  /**
   * Whether the whole sender is disabled.
   */
  disabled?: boolean;
  /**
   * N-2: when true (default), the extension should clear its own editing
   * surface after a successful submit. The Tiptap keymap reads this so a
   * focused Enter submit clears the editor immediately (instead of relying on
   * the parent's external-clear effect, which is gated on `!editor.isFocused`
   * and would skip exactly the focused-submit case — Failure Path FP-2).
   */
  clearOnSubmit?: boolean;
  /** Optional refocus target hook (host may ignore; ai-sender keeps ownership). */
  refocusAfterSubmit?: boolean;
}

// ---- P1 renderers (A2) ----

export interface AiConversationMenuItem extends SchemaObject {
  key: string;
  label?: string;
}

export interface AiConversationsSchema extends BaseSchema {
  type: 'ai-conversations';
  /** Expression resolving to `AiConversationInfo[]` (scope-owned, host manages). */
  conversations?: SchemaValue;
  /** Expression resolving to the active conversation id. */
  activeId?: SchemaValue;
  showRenameControls?: boolean;

  onItemClick?: ActionSchema | ActionSchema[];
  onItemRename?: ActionSchema | ActionSchema[];
  onItemDelete?: ActionSchema | ActionSchema[];
  onCreate?: ActionSchema | ActionSchema[];
}

export interface AiWelcomeSchema extends BaseSchema {
  type: 'ai-welcome';
  title?: string;
  description?: string;
  /**
   * Icon value. A string hitting the D3 preset map (`bot` / `user` /
   * `sparkles` / `chat` / `lightbulb` / `search`) renders the corresponding
   * lucide component; any other non-empty string renders literally
   * (backward-compatible fallback, product-spec §3.2).
   */
  icon?: string;
  /**
   * D3 (product-spec §3.2): expression resolving to a host-injected lucide
   * component reference (via `xui:imports`). Takes priority over the `icon`
   * string when it resolves to a component.
   */
  iconLucide?: SchemaValue;
  align?: 'left' | 'center' | 'right';
  footer?: SchemaInput;
}

export interface AiPromptItem extends SchemaObject {
  label: string;
  description?: string;
  icon?: string;
  badge?: string;
}

export interface AiPromptsSchema extends BaseSchema {
  type: 'ai-prompts';
  items?: SchemaValue;
  layout?: 'vertical' | 'horizontal' | 'wrap';
  size?: 'sm' | 'md' | 'lg';

  onSelect?: ActionSchema | ActionSchema[];
}

export interface AiFeedbackSchema extends BaseSchema {
  type: 'ai-feedback';
  /** Expression resolving to a `ChatMessage` (content source for copy / refresh). */
  message?: SchemaValue;
  actions?: SchemaValue;

  onAction?: ActionSchema | ActionSchema[];
}

// ---- P2 renderers (A3) ----

export interface AiToolCallSchema extends BaseSchema {
  type: 'ai-tool-call';
  /** Expression resolving to a `ChatToolCall`. */
  toolCall?: SchemaValue;
  /** Expression resolving to `ChatToolCallUIState` (status / open / result / approval). */
  state?: SchemaValue;
  /** Whether the args panel is open by default. */
  defaultOpen?: boolean;
  /**
   * M2-WI4 (design.md §3): host-rendered expanded BODY for the tool card. When
   * present it replaces the built-in args + result `<pre>` expansion while the
   * row frame (status icon / tool name / collapsed summary / approval footer)
   * persists. Absent ⇒ zero-regression fallback expansion.
   */
  body?: SchemaInput;
  /**
   * P3 HITL (A-14): fired when the user clicks approve/reject. Payload is
   * `{ action: 'approve'|'reject', toolCall, toolCallId }`. The engine only
   * holds `state.approval`; it does NOT mutate it — the host action handler
   * decides the workflow outcome.
   */
  onApproval?: ActionSchema | ActionSchema[];
}

export interface AiAttachmentItem extends SchemaObject {
  id: string;
  /** Object URL or remote URL. */
  url: string;
  /** File name. */
  name?: string;
  /** MIME type. */
  contentType?: string;
  /** Size in bytes. */
  size?: number;
  /** Upload status (host-driven). */
  status?: 'uploading' | 'success' | 'error';
}

export interface AiAttachmentsSchema extends BaseSchema {
  type: 'ai-attachments';
  /** Controlled attachment list (expression-resolved). */
  value?: SchemaValue;
  /** `image` (thumbnails) or `card` (file rows). Default auto-detects by MIME. */
  mode?: 'image' | 'card' | 'auto';
  /** Accepted file types (HTML `accept` attribute). */
  accept?: string;
  /** Allow multiple files (default true). */
  multiple?: boolean;
  /** Max bytes per file. */
  maxSize?: number;
  /** Max number of files. */
  maxFiles?: number;
  /** Enable drag-and-drop + paste (default true). */
  enableDrop?: boolean;

  onChange?: ActionSchema | ActionSchema[];
  onError?: ActionSchema | ActionSchema[];
  onUpload?: ActionSchema | ActionSchema[];
}

// ---- P3 renderers (A4) ----

/**
 * A single citation source (A-13). `index` is the 1-based `[N]` marker it
 * resolves to; `title` / `url` / `snippet` populate the hover card.
 */
export interface AiCitationSource {
  index: number;
  title?: string;
  url?: string;
  snippet?: string;
}

export interface AiCitationsSchema extends BaseSchema {
  type: 'ai-citations';
  /** Expression resolving to a `ChatMessage` (content source for `[N]` parsing). */
  message?: SchemaValue;
  /** Explicit sources (overrides `metadata.sources` / `data-sources` part). */
  sources?: SchemaValue;
  /**
   * `inline` (default): parse `[N]` in `message.content` and render hoverable
   * `<sup>` markers. `list`: render the sources as a bottom reference list.
   */
  mode?: 'inline' | 'list';

  onSourceClick?: ActionSchema | ActionSchema[];
}

// ---- P4 renderers (A5) ----

/**
 * A-15: a standalone voice-input button widget. `SpeechRecognition` (Web Speech
 * API) is called directly — it is a user-gesture-triggered browser API (mic
 * input), NOT network IO, so per INV-1 adjudication (`improvement §5.3`) it does
 * NOT go through `RendererEnv`. The recognized transcript is emitted via
 * `onResult`; the host typically feeds it into `ai-sender` draft or
 * `component:sendMessage`.
 */
export interface AiVoiceInputSchema extends BaseSchema {
  type: 'ai-voice-input';
  /** BCP-47 language tag passed to `SpeechRecognition.lang` (e.g. `en-US`). */
  lang?: string;
  /** Continuous recognition (default false — single utterance). */
  continuous?: boolean;
  /** Emit interim (non-final) results (default false). */
  interimResults?: boolean;

  onResult?: ActionSchema | ActionSchema[];
  onError?: ActionSchema | ActionSchema[];
}

/**
 * A-17: a pure-display widget that reads token usage from
 * `message.metadata.usage` (populated by the connector) and renders a ring
 * (used / context limit) plus textual counts. When no usage is present it
 * degrades (`token-no-usage`). Cost accounting (rates / pricing) is a host
 * concern — this widget only renders the raw `usage` fields.
 */
export interface AiTokenUsageSchema extends BaseSchema {
  type: 'ai-token-usage';
  /** Expression resolving to a `ChatMessage` whose `metadata.usage` is read. */
  message?: SchemaValue;
  /** Explicit usage (overrides `message.metadata.usage`). */
  usage?: SchemaValue;
  /**
   * Context window cap (max tokens) used for the ring denominator. When
   * omitted the ring renders full / is omitted and only textual counts show.
   */
  contextLimit?: number;
  /** Render the cost field when present (default true). */
  showCost?: boolean;

  onClick?: ActionSchema | ActionSchema[];
}

/** OpenAI-compatible token usage shape (subset the widget renders). */
export interface AiTokenUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  /** Optional monetary cost (host/connector fills). */
  cost?: number;
}

/**
 * P4 `ai-suggestions` (demoted from P2 — `ai-prompts` already covers static
 * recommendations). Renders a list of suggestion pills; overflow collapses into
 * a Popover with a counter. `onSelect` fires `{ item, index }`.
 */
export interface AiSuggestionItem extends SchemaObject {
  text: string;
  icon?: string;
}

export interface AiSuggestionsSchema extends BaseSchema {
  type: 'ai-suggestions';
  items?: SchemaValue;
  /** `expand` (show all) / `scroll` (horizontal scroll, default) / `popover` (collapse overflow into a Popover). */
  overflowMode?: 'expand' | 'scroll' | 'popover';
  /** Max visible pills before overflow kicks in (popover mode, default 3). */
  maxVisible?: number;

  onSelect?: ActionSchema | ActionSchema[];
}
