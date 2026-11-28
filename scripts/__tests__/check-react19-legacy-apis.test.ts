import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import {
  isContextProviderJsxTag,
  isTestPathExempt,
  scanReact19LegacyApis,
} from '../check-react19-legacy-apis.mjs';

function scanSourceText(sourceText: string, fileName = 'packages/probe/src/example.tsx') {
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  return scanReact19LegacyApis(sourceFile);
}

function issuesWithRule(issues: ReturnType<typeof scanReact19LegacyApis>, rule: string) {
  return issues.filter((issue) => issue.rule === rule);
}

function forwardRefIssues(issues: ReturnType<typeof scanReact19LegacyApis>) {
  return issuesWithRule(issues, 'forwardRef');
}

function contextProviderIssues(issues: ReturnType<typeof scanReact19LegacyApis>) {
  return issuesWithRule(issues, 'contextProvider');
}

describe('check-react19-legacy-apis forwardRef discriminator (plan 2026-11-27-mmr-m4 Phase 1)', () => {
  it('flags a production-form React.forwardRef call (inject -> red)', () => {
    const issues = scanSourceText(`
      import React from 'react';
      export const Overlay = React.forwardRef<HTMLButtonElement, { onClick: () => void }>(
        function Overlay({ onClick }, ref) {
          return <button ref={ref} onClick={onClick} />;
        },
      );
    `);
    expect(forwardRefIssues(issues)).toHaveLength(1);
    expect(forwardRefIssues(issues)[0].message).toContain('ref as a regular prop');
  });

  it('flags a bare forwardRef(...) call (import { forwardRef } from react form)', () => {
    const issues = scanSourceText(`
      import { forwardRef } from 'react';
      export const Overlay = forwardRef((props) => <div {...props} />);
    `);
    expect(forwardRefIssues(issues)).toHaveLength(1);
  });

  it('reports no forwardRef issue for the ref-as-prop equivalent (reset -> green)', () => {
    const issues = scanSourceText(`
      import React from 'react';
      export function Overlay({
        onClick,
        ref,
      }: { onClick: () => void } & { ref?: React.Ref<HTMLButtonElement> }) {
        return <button ref={ref} onClick={onClick} />;
      }
    `);
    expect(forwardRefIssues(issues)).toHaveLength(0);
  });

  it('exempts exactly *.test.* basenames and __tests__ path segments (plan-literal set)', () => {
    expect(isTestPathExempt('packages/flux-react/src/example.test.tsx')).toBe(true);
    expect(isTestPathExempt('packages/flux-react/src/example.test.ts')).toBe(true);
    expect(isTestPathExempt('packages/flux-react/src/__tests__/example.tsx')).toBe(true);
    expect(isTestPathExempt('tests/e2e/__tests__/helper.ts')).toBe(true);
  });

  it('does NOT exempt src-level test-support assembly files (iter2 Minor-1 discriminator)', () => {
    expect(isTestPathExempt('packages/flux-react/src/test-support-core.tsx')).toBe(false);
    expect(isTestPathExempt('packages/flux-react/src/test-support/runtime.tsx')).toBe(false);
    expect(isTestPathExempt(
      'packages/flux-renderers-3d/src/test-support/renderer-test-support.tsx',
    )).toBe(false);
    expect(isTestPathExempt('packages/flux-react/src/example.tsx')).toBe(false);
    expect(isTestPathExempt('tests/e2e/flux/example.flux-spec.ts')).toBe(false);
  });

  it('forwardRef issues stay reported for non-exempt probe path and carry the forwardRef rule tag', () => {
    const issues = scanSourceText(
      "import React from 'react';\nexport const X = React.forwardRef(() => null);\n",
      'packages/flux-react/src/test-support-core.tsx',
    );
    expect(forwardRefIssues(issues)).toHaveLength(1);
    expect(forwardRefIssues(issues)[0].rule).toBe('forwardRef');
    expect(forwardRefIssues(issues)[0].filePath).toBe('packages/flux-react/src/test-support-core.tsx');
  });
});

describe('check-react19-legacy-apis context-provider JSX discriminator (plan 2026-11-27-mmr-m4 Phase 3)', () => {
  it('flags a production-form <Ctx.Provider value> opening/closing pair (inject -> red)', () => {
    const issues = scanSourceText(`
      import { FormContext } from './contexts.js';
      export function Shell() {
        return (
          <FormContext.Provider value={runtime}>
            <Body />
          </FormContext.Provider>
        );
      }
    `);
    expect(contextProviderIssues(issues)).toHaveLength(2);
    expect(contextProviderIssues(issues)[0].message).toContain('<Ctx value>');
  });

  it('flags a self-closing <Ctx.Provider /> tag', () => {
    const issues = scanSourceText(`
      export function Shell() {
        return <FormContext.Provider value={runtime} />;
      }
    `);
    expect(contextProviderIssues(issues)).toHaveLength(1);
  });

  it('reports no contextProvider issue for the direct-use equivalent (reset -> green)', () => {
    const issues = scanSourceText(`
      import { FormContext } from './contexts.js';
      export function Shell() {
        return (
          <FormContext value={runtime}>
            <Body />
          </FormContext>
        );
      }
    `);
    expect(contextProviderIssues(issues)).toHaveLength(0);
  });

  it('does NOT flag non-JSX member access (plain component alias destructure/value reads)', () => {
    const issues = scanSourceText(`
      import { TooltipPrimitive } from '@base-ui/react/tooltip';
      const { Provider: TooltipProviderPrimitive } = TooltipPrimitive;
      export function TooltipProvider(props: ComponentProps<typeof TooltipProviderPrimitive>) {
        return <TooltipProviderPrimitive {...props} />;
      }
    `);
    expect(contextProviderIssues(issues)).toHaveLength(0);
    expect(isContextProviderJsxTag(undefined as never)).toBe(false);
  });
});
