import { useState } from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@nop-chaos/ui';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaRenderer, createDefaultRegistry } from '@nop-chaos/flux-react';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { registerBasicRenderers } from '@nop-chaos/flux-renderers-basic';
import { registerXlangDebugEditorRenderers } from '@nop-chaos/flux-xlang-debug';
import { createDefaultOpenSocket } from '../env/socket-impl';

/** xlang 在线调试演示页（plan 621 Phase 2，M4：经 schema+registry+SchemaRenderer
 * 路径渲染——renderer definition 获得 live 消费方）。token/后端地址为演示态手工
 * 注入（playground 无登录流与 dev proxy——真实后端联调归 item 21/22）。
 * registry：basic（'page' 容器）+ xlang-debug-editor；整页随路由 lazy 加载。 */
const registry = createDefaultRegistry();
registerBasicRenderers(registry);
registerXlangDebugEditorRenderers(registry);
const formulaCompiler = createFormulaCompiler();
const SchemaRenderer = createSchemaRenderer();

const schema = {
  type: 'page',
  body: [
    {
      type: 'xlang-debug-editor',
      name: 'xlangDebugEditor',
      sourcePath: 'demo.xpl',
      serverUrl: '/ws/xlang-debugger',
      initialSource:
        'function greet(name) {\n  return "hello, " + name;\n}\n\nreturn greet("xlang");\n',
    },
  ],
};

export default function XlangDebugPage() {
  const [token, setToken] = useState('');
  const [connected, setConnected] = useState(false);
  const openSocket = createDefaultOpenSocket();

  if (!connected || !token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-foreground">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <h1 className="text-base font-semibold">XLang 在线调试（演示）</h1>
            </CardTitle>
            <CardDescription>
              输入平台 access token 并连接 WS 调试网关（/ws/xlang-debugger）。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="xlang-debug-token">Access Token</Label>
              <Input
                id="xlang-debug-token"
                type="text"
                placeholder="access token"
                aria-label="Access Token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </div>
            <Button
              type="button"
              disabled={!token.trim()}
              onClick={() => setConnected(true)}
            >
              连接调试会话
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // token 注入 WS URL（playground 无登录流——演示态手工 token）
  const env = {
    fetcher: async (
      api: { url: string; method?: string; headers?: Record<string, string>; data?: unknown },
      _ctx?: unknown,
    ) => {
      const response = await fetch(api.url, {
        method: api.method ?? 'POST',
        headers: { ...api.headers, Authorization: `Bearer ${token}` },
        body: api.data == null ? undefined : JSON.stringify(api.data),
      });
      const data = (await response.json().catch(() => null)) as unknown;
      return { status: response.ok ? 0 : response.status, data };
    },
    notify: () => undefined,
    openSocket: (url: string) => {
      const separator = url.includes('?') ? '&' : '?';
      return openSocket(`${url}${separator}nopDebugToken=${encodeURIComponent(token)}`);
    },
  } as RendererEnv;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 px-4 py-2 border-b border-border bg-background shrink-0">
        <h1 className="text-lg font-semibold">XLang 在线调试（演示）</h1>
        <Button type="button" variant="outline" size="sm" onClick={() => setConnected(false)}>
          断开连接
        </Button>
      </header>
      <main className="flex-1 p-6">
        <SchemaRenderer
          schemaUrl="playground://pages/xlang-debug"
          schema={schema}
          env={env}
          registry={registry}
          formulaCompiler={formulaCompiler}
        />
      </main>
    </div>
  );
}
