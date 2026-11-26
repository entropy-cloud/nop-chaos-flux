import type { FtGlobal } from '@nop-chaos/flux-test-driver';

// fail-as-expected discriminative spec: run with --expected-fail demo-must-fail
// E5 T4 Wave 1 semantic rewrite: the deliberate failure now travels the kernel
// semantic face (`ft.expect.cid(...).rendered()`) instead of an `h1` locator
// text read — the phantom cid never resolves on any page, so the run must
// exit non-zero for the same discriminative reason.
export default async function mustFail(ft: FtGlobal): Promise<void> {
  const check = await ft.expect.cid('this-cid-never-exists-anywhere').rendered();
  if (check.passed) {
    throw new Error('deliberate failure precondition broken: phantom node unexpectedly resolved');
  }
  throw new Error(`deliberate failure: phantom node must never render (${check.because})`);
}
