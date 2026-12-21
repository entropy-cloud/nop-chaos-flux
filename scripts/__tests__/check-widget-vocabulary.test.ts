import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import {
  evaluateVocabularyBaseline,
  scanWidgetVocabulary,
  validateVocabularyBaseline,
} from '../check-widget-vocabulary.mjs';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..', '..');
const scriptPath = resolve(rootDir, 'scripts', 'check-widget-vocabulary.mjs');

interface GateResult {
  code: number;
  stdout: string;
  stderr: string;
}

const fixtureDirs: string[] = [];

async function createFixture(
  files: Record<string, string>,
): Promise<{ root: string; baseline: string }> {
  const root = await mkdtemp(join(tmpdir(), 'widget-vocabulary-'));
  fixtureDirs.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, content, 'utf8');
  }
  return { root, baseline: join(root, 'baseline.json') };
}

async function runCli(args: string[]): Promise<GateResult> {
  try {
    const result = await execFileAsync(process.execPath, [scriptPath, ...args], {
      cwd: rootDir,
      env: process.env,
    });
    return { code: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failure.code ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

function hits(result: { findings: any[] }, rule: string): string[] {
  return result.findings
    .filter((finding) => finding.rule === rule)
    .map((finding) => `${finding.interface}.${finding.property}`)
    .sort();
}

const coreFiles = {
  'packages/flux-core/package.json': JSON.stringify({ name: '@nop-chaos/flux-core' }),
  'packages/flux-core/src/index.ts': [
    'export type SchemaValue = string | number | boolean | null | undefined | { [key: string]: SchemaValue } | SchemaValue[];',
    'export interface SchemaObject { [key: string]: SchemaValue; }',
    "export type OwnershipMode = 'local' | 'controlled' | 'scope';",
    'export interface BaseSchema { type?: string; when?: SchemaValue; }',
    "export interface SourceSchema { type?: 'source'; url?: string; }",
    'export interface BoundFieldSchemaBase extends BaseSchema {',
    '  name: string;',
    '  hint?: string;',
    '  description?: string;',
    '  remark?: string;',
    '  labelRemark?: string;',
    "  format?: 'email' | 'url' | 'integer';",
    '  valueFormat?: string;',
    '  displayFormat?: string;',
    '}',
  ].join('\n'),
};

const ruleFiles = {
  ...coreFiles,
  'packages/demo/src/rules.ts': [
    "import type { BoundFieldSchemaBase, OwnershipMode, SchemaValue, SourceSchema } from '@nop-chaos/flux-core';",
    'export interface AmisSchema extends BoundFieldSchemaBase {',
    '  valueField?: string;',
    '  labelField?: string;',
    '  joinValues?: boolean;',
    '  actionType?: string;',
    '  label?: string;',
    '  value?: SchemaValue;',
    '}',
    'export interface PositiveSchema extends BoundFieldSchemaBase {',
    '  notEnabled?: boolean;',
    '  disabled?: boolean;',
    '  clearable?: boolean;',
    '  notLabel?: string;',
    '}',
    'export interface OwnershipSchema extends BoundFieldSchemaBase {',
    '  selectionOwnership?: OwnershipMode;',
    '  boardOwnership?: OwnershipMode;',
    '  selectionStatePath?: string;',
    '  valueStatePath?: string | undefined;',
    '  kanbanOwnership?: OwnershipMode;',
    '  filterOwnership?: string;',
    '  sortStatePath?: number;',
    '  columnWidthsOwnership?: OwnershipMode;',
    '}',
    'export interface SelectOptionSchema {',
    '  [key: string]: SchemaValue;',
    '  label: string;',
    '  value: string | number | boolean;',
    '  disabled?: boolean;',
    '  disabledTip?: string;',
    '}',
    'export type SelectOptionsValue = SelectOptionSchema[] | SourceSchema;',
    'export interface OptionsSchema extends BoundFieldSchemaBase {',
    '  options?: SelectOptionsValue;',
    '}',
    'export interface InlineOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: { label: string; value: string | number | boolean; disabled?: boolean; disabledTip?: string; [key: string]: unknown }[];',
    '}',
    'export interface MissingLabelOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: { value: string }[];',
    '}',
    'export interface MissingValueOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: { label: string }[];',
    '}',
    'export interface WrongValueOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: { label: string; value: object }[];',
    '}',
    'export interface LegacyItemOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: { label: string; value: string; valueField?: string }[];',
    '}',
    'export interface OpaqueOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: SchemaValue;',
    '}',
    'export interface UnknownOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: unknown;',
    '}',
    'export interface RecordOptionsSchema extends BoundFieldSchemaBase {',
    '  options?: Record<string, SchemaValue>;',
    '}',
    'export interface OptionListAliasSchema extends BoundFieldSchemaBase {',
    '  optionList?: SelectOptionSchema[];',
    '  choices?: SelectOptionSchema[];',
    '}',
    'export interface OrgNode { [key: string]: SchemaValue; id: string; name: string; }',
    'export interface OrgSelectSchema extends BoundFieldSchemaBase {',
    '  options?: OrgNode[];',
    '}',
    'export interface TableCellEditableOption { label?: string; value?: SchemaValue; }',
    'export interface TableEditableSchema extends BoundFieldSchemaBase {',
    '  options?: TableCellEditableOption[];',
    '}',
    'export interface OptionRowConfig { valueField?: string; }',
    'export interface TableSchema extends BoundFieldSchemaBase {',
    '  optionRow?: OptionRowConfig;',
    '}',
    'export interface FormattedSchema extends BoundFieldSchemaBase {',
    '  format?: string;',
    '  valueFormat?: string;',
    '  displayFormat?: string;',
    '}',
    'export interface HelperTextSchema extends BoundFieldSchemaBase {',
    '  remark?: string;',
    '  labelRemark?: string;',
    '  fooRemark?: string;',
    '  hint?: string;',
    '  description?: string;',
    '}',
  ].join('\n'),
};

afterAll(async () => {
  for (const dir of fixtureDirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('check-widget-vocabulary scan rules', () => {
  it('enforces amis-blacklist while allowing canonical label/value', async () => {
    const fixture = await createFixture(ruleFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    expect(hits(result, 'amis-blacklist')).toEqual(
      expect.arrayContaining([
        'AmisSchema.valueField',
        'AmisSchema.labelField',
        'AmisSchema.joinValues',
        'AmisSchema.actionType',
        'OptionRowConfig.valueField',
      ]),
    );
    expect(hits(result, 'amis-blacklist')).not.toEqual(
      expect.arrayContaining(['AmisSchema.label', 'AmisSchema.value']),
    );
  });

  it('enforces positive boolean naming only for boolean props', async () => {
    const fixture = await createFixture(ruleFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    expect(hits(result, 'positive-boolean')).toEqual(['PositiveSchema.notEnabled']);
  });

  it('enforces the ownership axis allowlist, OwnershipMode, and StatePath string', async () => {
    const fixture = await createFixture(ruleFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    expect(hits(result, 'ownership-pattern')).toEqual([
      'OwnershipSchema.filterOwnership',
      'OwnershipSchema.kanbanOwnership',
      'OwnershipSchema.sortStatePath',
    ]);
  });

  it('validates standard options shape and skips opaque or record shapes', async () => {
    const fixture = await createFixture(ruleFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    expect(hits(result, 'options-standard')).toEqual([
      'LegacyItemOptionsSchema.options',
      'MissingLabelOptionsSchema.options',
      'MissingValueOptionsSchema.options',
      'OptionListAliasSchema.choices',
      'OptionListAliasSchema.optionList',
      'OrgSelectSchema.options',
      'TableEditableSchema.options',
      'WrongValueOptionsSchema.options',
    ]);
    expect(result.stats.skippedOptionsTypes).toBeGreaterThanOrEqual(2);
    expect(result.stats.skippedOptionRecords).toBeGreaterThanOrEqual(1);
    expect(result.stats.sourceOptionBranches).toBeGreaterThanOrEqual(1);
  });

  it('enforces helper text vocabulary and format vocabulary with the legal validation exception', async () => {
    const fixture = await createFixture(ruleFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    expect(hits(result, 'helper-text-vocabulary')).toEqual([
      'BoundFieldSchemaBase.labelRemark',
      'BoundFieldSchemaBase.remark',
      'HelperTextSchema.fooRemark',
      'HelperTextSchema.labelRemark',
      'HelperTextSchema.remark',
    ]);
    expect(hits(result, 'format-vocabulary')).toEqual(['FormattedSchema.format']);
  });
});

describe('check-widget-vocabulary reachability and root resolution', () => {
  it('resolves type alias roots, cross-package imports, nesting/wrappers, cycles, and skips unreachable helpers', async () => {
    const fixture = await createFixture({
      ...coreFiles,
      'packages/word-editor-core/package.json': JSON.stringify({
        name: '@nop-chaos/word-editor-core',
      }),
      'packages/word-editor-core/src/index.ts': "export * from './types';\n",
      'packages/word-editor-core/src/types.ts': [
        'export interface DocChart { valueField?: string; labelField?: string; }',
        'export interface WordDocument { charts?: DocChart[]; }',
      ].join('\n'),
      'packages/designer/package.json': JSON.stringify({ name: '@nop-chaos/designer' }),
      'packages/designer/src/schemas.ts': [
        "import type { BaseSchema } from '@nop-chaos/flux-core';",
        "import type { WordDocument } from '@nop-chaos/word-editor-core';",
        'export interface WordEditorPageSchemaInput extends BaseSchema {',
        '  document?: WordDocument;',
        '  documents?: readonly (WordDocument | undefined)[];',
        '  pending?: Promise<WordDocument>;',
        '  cycle?: CycleA;',
        '}',
        'export type WordEditorPageSchema = BaseSchema & WordEditorPageSchemaInput;',
        'export interface CycleA { self?: CycleA; valueField?: string; }',
        'export interface DesignerPageSchemaInput extends BaseSchema { chart?: DocChart; }',
        'export type DesignerPageSchema = BaseSchema & DesignerPageSchemaInput;',
        'export interface DocChart { valueField?: string; }',
        'export interface UnreachableHelper { valueField?: string; notEnabled?: boolean; }',
      ].join('\n'),
    });
    const result = scanWidgetVocabulary({ root: fixture.root });
    const blacklist = hits(result, 'amis-blacklist');
    expect(blacklist).toEqual(
      expect.arrayContaining(['CycleA.valueField', 'DocChart.valueField', 'DocChart.labelField']),
    );
    expect(blacklist.some((hit) => hit.startsWith('UnreachableHelper.'))).toBe(false);
    expect(result.findings.some((finding: any) => finding.interface === 'CycleA')).toBe(true);
  });
});

describe('check-widget-vocabulary baseline protocol', () => {
  const baselineFixtureFiles = {
    'packages/flux-core/package.json': JSON.stringify({ name: '@nop-chaos/flux-core' }),
    'packages/flux-core/src/index.ts': [
      'export interface BaseSchema { type?: string; }',
      "export type OwnershipMode = 'local' | 'controlled' | 'scope';",
      'export interface BoundFieldSchemaBase extends BaseSchema { name: string; }',
    ].join('\n'),
    'packages/demo/src/schema.ts': [
      "import type { BoundFieldSchemaBase, OwnershipMode } from '@nop-chaos/flux-core';",
      'export interface DemoOptionsSchema extends BoundFieldSchemaBase {',
      '  notEnabled?: boolean;',
      '  selectionStatePath?: number;',
      '  kanbanOwnership?: OwnershipMode;',
      '}',
    ].join('\n'),
  };

  it('writes a sorted/deduped baseline and passes registered hits through CLI', async () => {
    const fixture = await createFixture(baselineFixtureFiles);
    const written = await runCli([
      '--write-baseline',
      '--root',
      fixture.root,
      '--baseline',
      fixture.baseline,
    ]);
    expect(written.code).toBe(0);
    const baseline = JSON.parse(await readFile(fixture.baseline, 'utf8'));
    expect(baseline.schemaVersion).toBe(1);
    expect(baseline._header).toMatchObject({
      description: expect.any(String),
      scope: expect.any(String),
      lastUpdated: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(baseline.entries.length).toBe(4);
    const keys = baseline.entries.map(
      (entry: any) => `${entry.rule}:${entry.file}:${entry.interface}:${entry.property}`,
    );
    expect(keys).toEqual([...keys].sort());
    expect(baseline.entries[0]).toMatchObject({
      rule: expect.any(String),
      file: expect.stringMatching(/^packages\//),
      interface: 'DemoOptionsSchema',
      property: expect.any(String),
      type: expect.any(String),
    });

    const passed = await runCli(['--root', fixture.root, '--baseline', fixture.baseline]);
    expect(passed.code).toBe(0);
    expect(passed.stdout).toContain('unregistered=0');
  });

  it('fails unregistered findings and prints each one', async () => {
    const fixture = await createFixture(baselineFixtureFiles);
    await runCli(['--write-baseline', '--root', fixture.root, '--baseline', fixture.baseline]);
    await writeFile(
      join(fixture.root, 'packages/demo/src/schema.ts'),
      [
        "import type { BoundFieldSchemaBase, OwnershipMode } from '@nop-chaos/flux-core';",
        'export interface DemoOptionsSchema extends BoundFieldSchemaBase {',
        '  notEnabled?: boolean;',
        '  selectionStatePath?: number;',
        '  kanbanOwnership?: OwnershipMode;',
        '  actionType?: string;',
        '}',
      ].join('\n'),
      'utf8',
    );
    const failed = await runCli(['--root', fixture.root, '--baseline', fixture.baseline]);
    expect(failed.code).toBe(1);
    expect(`${failed.stdout}${failed.stderr}`).toContain('DemoOptionsSchema.actionType');
    expect(`${failed.stdout}${failed.stderr}`).toContain('unregistered=1');
  });

  it('ignores type-only drift with a diagnostic and reports resolved baseline entries without failing', async () => {
    const fixture = await createFixture(baselineFixtureFiles);
    await runCli(['--write-baseline', '--root', fixture.root, '--baseline', fixture.baseline]);
    await writeFile(
      join(fixture.root, 'packages/demo/src/schema.ts'),
      [
        "import type { BoundFieldSchemaBase, OwnershipMode } from '@nop-chaos/flux-core';",
        'export interface DemoOptionsSchema extends BoundFieldSchemaBase {',
        '  notEnabled?: boolean | undefined;',
        '  selectionStatePath?: number;',
        '}',
      ].join('\n'),
      'utf8',
    );
    const passed = await runCli(['--root', fixture.root, '--baseline', fixture.baseline]);
    expect(passed.code).toBe(0);
    expect(`${passed.stdout}${passed.stderr}`).toContain('type-diff');
    expect(`${passed.stdout}${passed.stderr}`).toContain('DemoOptionsSchema.kanbanOwnership');
    expect(passed.stdout).toContain('unregistered=0');
  });

  it('rejects duplicate and malformed baseline entries', async () => {
    const fixture = await createFixture(baselineFixtureFiles);
    await runCli(['--write-baseline', '--root', fixture.root, '--baseline', fixture.baseline]);
    const baseline = JSON.parse(await readFile(fixture.baseline, 'utf8'));
    const duplicate = {
      ...baseline,
      entries: [...baseline.entries, { ...baseline.entries[0], type: 'string' }],
    };
    const duplicatePath = join(fixture.root, 'duplicate.json');
    await writeFile(duplicatePath, JSON.stringify(duplicate), 'utf8');
    expect(validateVocabularyBaseline(duplicate).length).toBeGreaterThan(0);
    const duplicateRun = await runCli(['--root', fixture.root, '--baseline', duplicatePath]);
    expect(duplicateRun.code).toBe(1);
    expect(`${duplicateRun.stdout}${duplicateRun.stderr}`).toContain('duplicate');

    const malformedPath = join(fixture.root, 'malformed.json');
    await writeFile(
      malformedPath,
      '{"schemaVersion":1,"entries":[{"rule":"amis-blacklist"}]}',
      'utf8',
    );
    const malformedRun = await runCli(['--root', fixture.root, '--baseline', malformedPath]);
    expect(malformedRun.code).toBe(1);
    const invalidJsonPath = join(fixture.root, 'invalid.json');
    await writeFile(invalidJsonPath, '{not json', 'utf8');
    const invalidJsonRun = await runCli(['--root', fixture.root, '--baseline', invalidJsonPath]);
    expect(invalidJsonRun.code).toBe(1);
  });

  it('evaluates baseline identities ignoring type', async () => {
    const fixture = await createFixture(baselineFixtureFiles);
    const result = scanWidgetVocabulary({ root: fixture.root });
    const baseline = {
      schemaVersion: 1,
      _header: { description: 'test', scope: 'test', lastUpdated: '2026-12-21' },
      entries: result.findings.map((finding: any) => ({ ...finding, type: 'stale-type-text' })),
    };
    const evaluation = evaluateVocabularyBaseline(result.findings, baseline);
    expect(evaluation.ok).toBe(true);
    expect(evaluation.unregistered).toHaveLength(0);
    expect(evaluation.typeDrifts.length).toBe(result.findings.length);
  });

  it('real repository scan passes with zero unregistered findings', async () => {
    const result = await runCli([]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('unregistered=0');
  });
});
