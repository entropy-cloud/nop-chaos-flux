import type { AiConnector, AiConnectorRequest, AiToolSchema, ChatMessage, ChatMessageContentPart, ToolExecutor } from '@nop-chaos/flux-renderers-ai';
import { projectShareEvidence, readShareEvidence, type NopDebuggerAutomationApi } from '@nop-chaos/nop-debugger';
import { nodeSelectionPart } from './prompt.js';

const QUERY = 'query_events';
const PROPOSE = 'propose_schema_patch';
const UNAVAILABLE = 'diagnostic-tool-unavailable';
const STAGED = 'proposal-staged';
const encoder = new TextEncoder();
const querySchema: AiToolSchema = {
  type: 'function', function: { name: QUERY, description: 'Read recent diagnostic event kinds and stable error codes.',
    parameters: { type: 'object', additionalProperties: false } },
};

export function createShareToolFace(automation: NopDebuggerAutomationApi, local: { tools: AiToolSchema[]; toolExecutor: ToolExecutor }) {
  const tools = [querySchema, ...local.tools.filter((tool) => tool.function.name === PROPOSE)];
  const toolExecutor: ToolExecutor = async (input) => {
    if (input.signal.aborted) return { ok: false, error: UNAVAILABLE };
    const name = input.toolCall.function?.name;
    try {
      if (name === QUERY) {
        const args: unknown = JSON.parse(input.toolCall.function.arguments || '{}');
        if (args === null || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== 0) {
          return { ok: false, error: UNAVAILABLE };
        }
        const result = projectShareEvidence(automation.queryEvents({ limit: 400 }), { destination: 'ai' });
        return { ok: true, result: JSON.stringify(result) };
      }
      if (name === PROPOSE) {
        const result = await local.toolExecutor(input);
        if (typeof result === 'object' && result.ok) return { ok: true, result: STAGED };
      }
    } catch {
      return { ok: false, error: UNAVAILABLE };
    }
    return { ok: false, error: UNAVAILABLE };
  };
  return { tools, toolExecutor };
}

function safeUserContent(content: ChatMessage['content']): ChatMessage['content'] {
  if (typeof content === 'string') return content;
  return content.flatMap((part): ChatMessageContentPart[] => {
    if (part.type === 'text' && typeof part.text === 'string') return [{ type: 'text', text: part.text }];
    return part.type === 'data-node-context' ? [nodeSelectionPart()] : [];
  });
}

function projectRequest(request: AiConnectorRequest, tools: AiToolSchema[], systemPrompt: string): AiConnectorRequest {
  const calls = new Map<string, { id: string; name: typeof QUERY | typeof PROPOSE }>();
  const approved = new Set(tools.map((tool) => tool.function.name));
  const messages: ChatMessage[] = [];
  let sequence = 0;
  let budget = 8192;
  const retainedEvidence = new Map<number, string>();
  for (let i = request.messages.length - 1; i >= 0; i--) {
    const message = request.messages[i]!;
    if (message.role !== 'tool' || message.name !== QUERY || typeof message.content !== 'string') continue;
    try {
      const evidence = JSON.stringify(readShareEvidence(message.content, 'ai'));
      const size = encoder.encode(evidence).length;
      if (size <= budget) { retainedEvidence.set(i, evidence); budget -= size; }
    } catch {
      // Errors and unknown projections are replaced on the outbound request.
    }
  }
  for (const [index, raw] of request.messages.entries()) {
    const { role } = raw;
    const id = `message-${index + 1}`;
    if (role === 'system') {
      if (!messages.some((message) => message.role === 'system')) messages.push({ id, role, content: systemPrompt });
    } else if (role === 'user') {
      messages.push({ id, role, content: safeUserContent(raw.content) });
    } else if (role === 'assistant') {
      const toolCalls = raw.tool_calls?.flatMap((call) => {
        const name = call.function?.name;
        if ((name !== QUERY && name !== PROPOSE) || !approved.has(name)) return [];
        const id = `tool-${++sequence}`;
        calls.set(call.id, { id, name });
        return [{ index: sequence - 1, id, type: 'function' as const, function: { name, arguments: '{}' } }];
      });
      const content = typeof raw.content === 'string' ? raw.content : '';
      messages.push({ id, role, content, ...(toolCalls?.length ? { tool_calls: toolCalls } : {}) });
    } else if (role === 'tool' && raw.tool_call_id) {
      const call = calls.get(raw.tool_call_id);
      if (!call) continue;
      calls.delete(raw.tool_call_id);
      const content = call.name === QUERY ? retainedEvidence.get(index) ?? UNAVAILABLE : raw.content === STAGED ? STAGED : UNAVAILABLE;
      messages.push({ id, role, content, name: call.name, tool_call_id: call.id });
    }
  }
  return { signal: request.signal, messages, ...(request.tools ? { tools } : {}) };
}

export function withShareConnector(connector: AiConnector, tools: AiToolSchema[], systemPrompt: string): AiConnector {
  return {
    stream: (request) => connector.stream(projectRequest(request, tools, systemPrompt)),
    ...(connector.complete ? { complete: (request: AiConnectorRequest) => connector.complete!(projectRequest(request, tools, systemPrompt)) } : {}),
  };
}
