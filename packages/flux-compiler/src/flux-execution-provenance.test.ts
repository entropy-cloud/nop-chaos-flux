import { describe, expect, it } from 'vitest';
import { createRendererRegistry, type RendererDefinition, type SchemaInput } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { compileActions } from './action-compiler.js';
import { createSchemaCompiler } from './schema-compiler.js';

function createTestRegistry() {
  const registry = createRendererRegistry();
  const pageDef: RendererDefinition = {
    type: 'page',
    slots: {
      body: { key: 'body', kind: 'region' },
      onClick: { key: 'onClick', kind: 'event' },
    },
  };
  const buttonDef: RendererDefinition = {
    type: 'button',
    slots: {
      onClick: { key: 'onClick', kind: 'event' },
    },
  };
  registry.register(pageDef);
  registry.register(buttonDef);
  return registry;
}

describe('flux-compiler execution provenance', () => {
  it('preserves pre-normalization author pointers for single-object vs array then/onError/onSettled and never fabricates line/column positions', () => {
    const exprCompiler = createExpressionCompiler(createFormulaCompiler());
    const singleObjProgram = compileActions(
      {
        action: 'save',
        then: {
          action: 'notify',
          onError: { action: 'recover' },
          onSettled: { action: 'cleanup' },
        },
      },
      exprCompiler,
      {
        basePath: '$.onClick',
        authorPointer: '/onClick',
        assetId: 'asset://mes/reporting.json',
        schemaRevision: 'rev-1',
      },
    );

    const rootNode = singleObjProgram.nodes[0]!;
    expect(rootNode.sourcePath).toBe('$.onClick[0]');
    expect(rootNode.sourceOrigin?.callSite).toEqual({
      assetId: 'asset://mes/reporting.json',
      schemaRevision: 'rev-1',
      authorPointer: '/onClick',
      compiledPath: '$.onClick[0]',
    });
    expect(rootNode.sourceOrigin?.callSite?.position).toBeUndefined();

    const thenNode = rootNode.then![0]!;
    expect(thenNode.sourcePath).toBe('$.onClick[0].then[0]');
    expect(thenNode.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/then');
    expect(thenNode.sourceOrigin?.callSite?.position).toBeUndefined();

    const onErrorNode = thenNode.onError![0]!;
    expect(onErrorNode.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/then/onError');

    const onSettledNode = thenNode.onSettled![0]!;
    expect(onSettledNode.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/then/onSettled');

    const arrayProgram = compileActions(
      [
        {
          action: 'save',
          then: [{ action: 'stepA' }, { action: 'stepB' }],
        },
      ],
      exprCompiler,
      {
        basePath: '$.onClick',
        authorPointer: '/onClick',
        assetId: 'asset://mes/reporting.json',
        sourcePositions: new Map([
          ['/onClick/0/then/1', { line: 12, column: 8 }],
        ]),
      },
    );

    const arrRoot = arrayProgram.nodes[0]!;
    expect(arrRoot.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/0');
    expect(arrRoot.sourceOrigin?.callSite?.schemaRevision).toBeUndefined();
    expect(arrRoot.sourceOrigin?.callSite?.missingRevisionReason).toBe('unprovided');
    expect(arrRoot.then![0]!.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/0/then/0');
    expect(arrRoot.then![0]!.sourceOrigin?.callSite?.position).toBeUndefined();
    expect(arrRoot.then![1]!.sourceOrigin?.callSite?.authorPointer).toBe('/onClick/0/then/1');
    expect(arrRoot.then![1]!.sourceOrigin?.callSite?.position).toEqual({ line: 12, column: 8 });
  });

  it('records both callSite and definitionSite for xui:actions and pins independent import revisions without inheriting parent revision', async () => {
    const registry = createTestRegistry();
    const compiler = createSchemaCompiler({ registry });

    const schema: SchemaInput = {
      type: 'page',
      'xui:imports': [
        { from: './pinned-lib.json', as: 'pinnedLib' },
        { from: './unpinned-lib.json', as: 'unpinnedLib' },
      ],
      'xui:actions': {
        submitReport: {
          action: 'setValue',
          args: { path: 'submitted', value: true },
        },
      },
      body: [
        {
          type: 'button',
          onClick: [
            { action: 'submitReport' },
            { action: 'pinnedLib:commit' },
            { action: 'unpinnedLib:commit' },
          ],
        },
      ],
    };

    const prepared = await compiler.prepare!(schema, {
      schemaUrl: 'asset://mes/page.json',
      schemaRevision: 'page-rev-9',
      resolveImportUrl: (_base, from) => `asset://mes/${from.replace('./', '')}`,
      resolveImportRevision: (_base, _from, resolvedUrl) =>
        resolvedUrl.endsWith('/pinned-lib.json') ? 'lib-rev-42' : undefined,
    });

    const pinnedPrepared = Array.from(prepared.preparedImports.values()).find(
      (entry) => entry.spec.as === 'pinnedLib',
    );
    const unpinnedPrepared = Array.from(prepared.preparedImports.values()).find(
      (entry) => entry.spec.as === 'unpinnedLib',
    );
    expect(pinnedPrepared?.revision).toBe('lib-rev-42');
    expect(unpinnedPrepared?.revision).toBeUndefined();

    const compiled = compiler.compile(schema, {
      schemaUrl: 'asset://mes/page.json',
      schemaRevision: 'page-rev-9',
      preparedImports: prepared.preparedImports,
    });

    expect(compiled.schemaUrl).toBe('asset://mes/page.json');
    expect(compiled.schemaRevision).toBe('page-rev-9');

    const rootNode = compiled.node?.kind === 'render' ? compiled.node : undefined;
    expect(rootNode?.schemaRevision).toBe('page-rev-9');

    const bodyNodes = rootNode?.regions.body?.node;
    const buttonNode = Array.isArray(bodyNodes) ? bodyNodes[0] : bodyNodes;
    const onClickNodes = buttonNode?.eventPlans.onClick?.nodes ?? [];

    // Named xui:action has both callSite and definitionSite in the same asset/revision
    expect(onClickNodes[0]?.sourceOrigin?.callSite).toMatchObject({
      assetId: 'asset://mes/page.json',
      schemaRevision: 'page-rev-9',
      authorPointer: '/body/0/onClick/0',
    });
    expect(onClickNodes[0]?.sourceOrigin?.definitionSite).toMatchObject({
      assetId: 'asset://mes/page.json',
      schemaRevision: 'page-rev-9',
      authorPointer: '/xui:actions/submitReport',
    });

    // Pinned imported action uses its own pinned revision, NOT parent revision
    expect(onClickNodes[1]?.sourceOrigin?.callSite).toMatchObject({
      assetId: 'asset://mes/page.json',
      schemaRevision: 'page-rev-9',
      authorPointer: '/body/0/onClick/1',
    });
    expect(onClickNodes[1]?.sourceOrigin?.definitionSite).toMatchObject({
      assetId: 'asset://mes/pinned-lib.json',
      schemaRevision: 'lib-rev-42',
    });

    // Unpinned imported action MUST NOT inherit parent page-rev-9; records missingRevisionReason
    expect(onClickNodes[2]?.sourceOrigin?.definitionSite).toMatchObject({
      assetId: 'asset://mes/unpinned-lib.json',
      missingRevisionReason: 'import-unpinned',
    });
    expect(onClickNodes[2]?.sourceOrigin?.definitionSite?.schemaRevision).toBeUndefined();
  });

  it('omits schemaRevision when not provided instead of fabricating one', () => {
    const registry = createTestRegistry();
    const compiler = createSchemaCompiler({ registry });
    const compiled = compiler.compile(
      { type: 'button', onClick: { action: 'noop' } },
      { schemaUrl: 'asset://mes/no-rev.json' },
    );

    expect(compiled.schemaRevision).toBeUndefined();
    const rootNode = compiled.node?.kind === 'render' ? compiled.node : undefined;
    expect(rootNode?.schemaRevision).toBeUndefined();
    expect(rootNode?.eventPlans.onClick?.nodes[0]?.sourceOrigin?.callSite?.schemaRevision).toBeUndefined();
    expect(rootNode?.eventPlans.onClick?.nodes[0]?.sourceOrigin?.callSite?.missingRevisionReason).toBe('unprovided');
  });
});
