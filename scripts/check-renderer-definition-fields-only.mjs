import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import process from 'node:process';

const repoRoot = process.cwd();

function collectSourceFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'dist' || entry.name === 'node_modules') {
      continue;
    }

    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
      continue;
    }

    if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      files.push(fullPath);
    }
  }

  return files;
}

const files = collectSourceFiles(resolve(repoRoot, 'packages'));

const failures = [];

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  if (source.includes('RendererDefinition.regions') || source.includes('renderer.regions')) {
    failures.push(`${relative(repoRoot, file)}: legacy RendererDefinition.regions reference`);
  }

  const regionLiteralPattern = /\bregions\s*:\s*\[/g;
  if (regionLiteralPattern.test(source)) {
    failures.push(`${relative(repoRoot, file)}: legacy regions: [...] definition`);
  }

  // M1b semantic flip (plan 2026-11-23-mmr-m1b Phase 4): the former guard
  // mandated fields-only declarations; the `fields` member is deleted —
  // declarations must now be slots-only. A `fields: [` declaration carrying
  // slot-shaped entries (`key:` within the entry window) is a violation;
  // unrelated `fields: [` arrays (inspector models, dataset payloads whose
  // entries carry no `key:`) stay out of scope. Test files are exempt: the
  // contract-honesty suites intentionally embed legacy-form source fixtures
  // (the honesty scanner is definition-driven, so those strings are inert).
  const isTestFile = /\.test\./.test(file) || file.includes('test-support') || file.includes('__tests__');
  if (!isTestFile) {
    const fieldsDeclarationPattern = /\bfields\s*:\s*\[\s*\{[\s\S]{0,200}?key\s*:/g;
    if (fieldsDeclarationPattern.test(source)) {
      failures.push(`${relative(repoRoot, file)}: legacy fields: [...] definition (M1b: declare slots)`);
    }
  }
}

if (failures.length > 0) {
  console.error('Renderer definition slots-only guard failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('Renderer definition slots-only guard passed.');
