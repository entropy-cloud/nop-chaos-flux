export function parseFluxReport(json, exitCode) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.results) || json.results.length === 0) {
    return {
      infraFailure: true,
      exitCode,
      passed: 0,
      failed: 0,
      durationMs: null,
      cases: [],
      error: 'missing or malformed flux-test JSON report',
    };
  }
  const cases = [];
  let durationMs = 0;
  for (const specResult of json.results) {
    const specDur = typeof specResult.durationMs === 'number' ? specResult.durationMs : 0;
    durationMs += specDur;
    if (Array.isArray(specResult.tests) && specResult.tests.length > 0) {
      for (const testCase of specResult.tests) {
        cases.push({
          title: testCase.title ?? specResult.spec ?? 'unnamed',
          status: testCase.status ?? specResult.status ?? 'unknown',
          durationMs: typeof testCase.durationMs === 'number' ? testCase.durationMs : specDur,
        });
      }
    } else {
      cases.push({
        title: specResult.spec ?? 'unnamed',
        status: specResult.status ?? 'unknown',
        durationMs: specDur,
      });
    }
  }
  return {
    infraFailure: false,
    exitCode,
    passed: typeof json.passed === 'number' ? json.passed : cases.filter((c) => c.status === 'passed').length,
    failed: typeof json.failed === 'number' ? json.failed : cases.filter((c) => c.status !== 'passed').length,
    durationMs,
    cases,
  };
}

function collectPlaywrightSuiteCases(suites, prefix, out) {
  for (const suite of suites ?? []) {
    const titlePrefix = suite.title ? (prefix ? `${prefix} > ${suite.title}` : suite.title) : prefix;
    for (const spec of suite.specs ?? []) {
      const fullTitle = titlePrefix ? `${titlePrefix} > ${spec.title}` : spec.title;
      for (const test of spec.tests ?? []) {
        const results = Array.isArray(test.results) ? test.results : [];
        const duration = results.reduce((acc, r) => acc + (typeof r.duration === 'number' ? r.duration : 0), 0);
        const lastStatus = results.length > 0 ? results[results.length - 1].status : spec.ok ? 'passed' : 'failed';
        out.push({
          title: fullTitle,
          status: lastStatus,
          durationMs: duration,
        });
      }
    }
    if (Array.isArray(suite.suites) && suite.suites.length > 0) {
      collectPlaywrightSuiteCases(suite.suites, titlePrefix, out);
    }
  }
}

/**
 * Playwright exit code semantics (B1 drift-red rule):
 * exitCode === 1 with a valid JSON report containing suites/tests is a VALID
 * measurement (failed test duration still counted). Only missing/malformed JSON
 * or process crash without valid report counts as an infra failure.
 */
export function parsePlaywrightReport(json, exitCode) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.suites)) {
    return {
      infraFailure: true,
      exitCode,
      passed: 0,
      failed: 0,
      durationMs: null,
      cases: [],
      error: 'missing or malformed Playwright JSON report',
    };
  }
  const cases = [];
  collectPlaywrightSuiteCases(json.suites, '', cases);
  if (cases.length === 0) {
    return {
      infraFailure: true,
      exitCode,
      passed: 0,
      failed: 0,
      durationMs: null,
      cases: [],
      error: 'Playwright JSON report contained zero test cases',
    };
  }
  const passed = cases.filter((c) => c.status === 'passed' || c.status === 'expected').length;
  const failed = cases.filter((c) => c.status !== 'passed' && c.status !== 'expected' && c.status !== 'skipped').length;
  const durationMs = cases.reduce((acc, c) => acc + c.durationMs, 0);
  return {
    infraFailure: false,
    exitCode,
    passed,
    failed,
    durationMs,
    cases,
  };
}
