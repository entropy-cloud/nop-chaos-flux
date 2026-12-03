// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AiConnector, AiConnectorRequest } from '@nop-chaos/flux-renderers-ai';
import { createNopDebugger, readShareEvidence } from '@nop-chaos/nop-debugger';
import { createAiDebuggerExtension } from '../panel/extension.js';

it('validates actual external requests with node context, successful tool results, exceptions and repeated tool history', async () => {
  const marker = 'private-ai-fixture-不外发';
  const controller = createNopDebugger({ id: marker, enabled: true, redaction: { enabled: false } });
  const write = vi.fn();
  const applier = { apply: write, revert: write };
  controller.registerSchemaPatchApplier(applier);
  controller.onActionError(new Error(marker), { scope: {} as never, runtime: {} as never });
  const event = controller.automation.queryEvents()[0]!;
  const query = vi.fn(controller.automation.queryEvents)
    .mockReturnValueOnce(Array.from({ length: 60 }, (_, i) => ({ ...event, id: i + 100 })))
    .mockImplementationOnce(() => { throw new Error(marker); });
  const inspectByCid = vi.fn(controller.automation.inspectByCid);
  const requests: AiConnectorRequest[] = [];
  const connector: AiConnector = {
    async *stream(request) {
      requests.push(request);
      if (requests.length === 1 || requests.length === 3) {
        yield { delta: { tool_calls: [{ index: 0, id: `${marker}-${requests.length}`, type: 'function', function: { name: 'query_events', arguments: '{}' } },
          ...(requests.length === 3 ? [{ index: 1, id: 'legacy-inspect', type: 'function' as const, function: { name: 'inspect_node', arguments: JSON.stringify({ cid: 92, path: marker }) } }] : []),
        ] }, finishReason: 'tool_calls' };
      } else {
        yield { delta: { content: `answer-${requests.length}` }, finishReason: 'stop' };
      }
    },
  };
  const extension = createAiDebuggerExtension({ controller, automation: { ...controller.automation, queryEvents: query, inspectByCid }, connector });
  try {
    render(controller.getPanelTabs()[0]!.render({ controller, getInspectSelection: () => ({ cid: 92, path: marker, rendererType: marker, mounted: true }) }));
    function send(text: string) {
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyDown(input, { key: 'Enter' });
    }
    send('human text one');
    await screen.findByText('answer-2', undefined, { timeout: 8_000 });
    send('human text two');
    await screen.findByText('answer-4', undefined, { timeout: 8_000 });
    await waitFor(() => expect(requests).toHaveLength(4));
    expect(JSON.stringify(requests).includes(marker)).toBe(false);
    expect(requests[0]!.tools?.map((tool) => tool.function.name)).toEqual(['query_events', 'propose_schema_patch']);
    expect(requests[0]!.messages.find((message) => message.role === 'user')?.content).toEqual([
      { type: 'text', text: 'human text one' }, { type: 'data-node-context', data: { version: 1, kind: 'node-selected' } },
    ]);
    const history = requests[3]!.messages.filter((message) => message.role === 'tool');
    expect(history).toHaveLength(2);
    const projected = readShareEvidence(history[0]!.content as string, 'ai');
    expect(projected.events[0]).toMatchObject({ kind: 'error', code: 'runtime-error' });
    expect(projected.summary).toMatchObject({ eventCount: 24, omitted: 36 });
    expect(history[1]!.content).toBe('diagnostic-tool-unavailable');
    expect(query).toHaveBeenCalledTimes(2);
    expect(inspectByCid).not.toHaveBeenCalled();
    expect(JSON.stringify(requests)).not.toContain('legacy-inspect');
    expect(write).not.toHaveBeenCalled();
  } finally { extension.dispose(); }
}, 25_000);
