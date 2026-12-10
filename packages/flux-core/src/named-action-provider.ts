import type {
  ActionContext,
  ActionNamespaceProvider,
  ActionResult,
  CompiledActionProgram,
} from './types.js';
import { XUI_ACTIONS_NAMESPACE } from './constants.js';

export function createNamedActionProvider(
  plans: Readonly<Record<string, CompiledActionProgram>>,
  parentActionScope: import('./types.js').ActionScope | undefined,
  executeProgram: (program: CompiledActionProgram, ctx: ActionContext) => Promise<ActionResult>,
): ActionNamespaceProvider {
  return {
    kind: 'import',
    async invoke(method, payload, ctx) {
      const program = Object.hasOwn(plans, method) ? plans[method] : undefined;
      if (program) {
        return executeProgram(program, {
          ...ctx,
          evaluationBindings:
            payload !== undefined
              ? { ...ctx.evaluationBindings, ...payload }
              : ctx.evaluationBindings,
        });
      }

      const parentResolved = parentActionScope?.resolve(`${XUI_ACTIONS_NAMESPACE}:${method}`);
      if (parentResolved) {
        return parentResolved.provider.invoke(method, payload, ctx);
      }

      return { ok: false, error: new Error(`Unknown named action: ${method}`) };
    },
    listMethods() {
      const parentResolved = parentActionScope?.resolve(
        `${XUI_ACTIONS_NAMESPACE}:__list_methods__`,
      );
      const parentMethods = parentResolved?.provider.listMethods?.() ?? [];
      return [...new Set([...Object.keys(plans), ...parentMethods])];
    },
  };
}
