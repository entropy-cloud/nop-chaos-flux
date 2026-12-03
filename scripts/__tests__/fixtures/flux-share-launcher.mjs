import { registerHooks } from 'node:module';
import { createContext, runInContext } from 'node:vm';

const launcher = new URL('../../../packages/flux-test-server/dist/launcher.js', import.meta.url);
const comparable = (url) => process.platform === 'win32' ? url.toLowerCase() : url;
const fixtureUrl = new URL(import.meta.url);
registerHooks({
  load(url, context, next) {
    if (comparable(url) !== comparable(launcher.href)) return next(url, context);
    return {
      format: 'module', shortCircuit: true,
      source: `export * from ${JSON.stringify(`${url}?delegate`)};
        export { launchBrowser, waitForHttpReady } from ${JSON.stringify(fixtureUrl.href)};`,
    };
  },
});

export async function launchBrowser() {
  return {
    client: {}, close: async () => {},
    async newPage() {
      const context = createContext({ window: {}, TextEncoder, crypto, console: { error() {} } });
      return {
        targetId: 'offline-page', sessionId: 'offline-session', close: async () => {},
        evaluate: async (expression) => runInContext(expression, context, { timeout: 1_000 }),
      };
    },
  };
}

export async function waitForHttpReady() {}
