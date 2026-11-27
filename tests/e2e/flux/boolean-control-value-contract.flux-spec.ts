import type { FtGlobal } from '@nop-chaos/flux-test-driver';

/**
 * T0 interaction pilot (E2) — semantic rewrite (E5 Phase 1 pilot revival; plan
 * 2026-11-26 kernel-semantic-data-plane-runner-liveness Phase 2).
 *
 * Assertion channels are kernel-semantic only: `ft.byCid` (inspect surface),
 * `ft.evalNode` (V2 `evaluateNodeExpression` at the node scope), `ft.expect.cid`
 * (meta/rendered), `ft.expect.why` (attribution report) and the white-box
 * `ft.errors()` gate. The only DOM channel left is the real-input click on the
 * `role="checkbox"` / `role="switch"` controls (whitelist class: real input).
 * The previous HEAD version read value labels via `ft.getByTestId(...).text()`,
 * gated errors via `ft.evaluate`, and polled the `h1` heading through a locator.
 *
 * Value contract under test: checkbox/switch store their schema-level
 * `trueValue` / `falseValue` (1/0, "yes"/"no") instead of raw booleans;
 * fields without the mapping fall back to `true`/`false`.
 */

interface BooleanContractCase {
  name: string;
  displayTestid: string;
  role: 'checkbox' | 'switch';
  controlNth: number;
  on: unknown;
  off: unknown;
}

const CASES: BooleanContractCase[] = [
  { name: 'enabled', displayTestid: 'boolean-contract-value-enabled', role: 'checkbox', controlNth: 0, on: 1, off: 0 },
  { name: 'notify', displayTestid: 'boolean-contract-value-notify', role: 'switch', controlNth: 0, on: 'yes', off: 'no' },
  { name: 'agree', displayTestid: 'boolean-contract-value-agree', role: 'checkbox', controlNth: 1, on: true, off: false },
  { name: 'featured', displayTestid: 'boolean-contract-value-featured', role: 'switch', controlNth: 1, on: true, off: false },
];

function expectNoKernelError(ft: FtGlobal, marker: string): void {
  // kernel white-box: the debugger automation surface tracks the latest errors
  const latest = ft.errors();
  if (latest.length > 0) {
    throw new Error(`kernel error detected (${marker}): ${JSON.stringify(latest).slice(0, 300)}`);
  }
}

async function openPilotPage(ft: FtGlobal): Promise<void> {
  await ft.goto('/#/');
  const homeStable = await ft.waitFor({ type: 'stability' }, { timeoutMs: 20_000 });
  if (!homeStable.ok) throw new Error('home page never stabilized');
  await ft.goto('/#/boolean-control-value-contract');
  // hash route swap renders lazily; gate on the kernel inspect surface seeing
  // the first value-display node instead of polling DOM heading text
  for (let i = 0; i < 50; i++) {
    const display = ft.byCid(CASES[0]!.displayTestid);
    if (display && typeof display.cid === 'number') break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const stable = await ft.waitFor({ type: 'stability' }, { timeoutMs: 15_000 });
  if (!stable.ok) throw new Error('pilot page never stabilized');
}

function requireDisplayCid(ft: FtGlobal, scenario: BooleanContractCase): number {
  const display = ft.byCid(scenario.displayTestid);
  if (!display || typeof display.cid !== 'number') {
    throw new Error(`kernel inspect surface cannot resolve ${scenario.displayTestid}`);
  }
  return display.cid;
}

async function assertValue(
  ft: FtGlobal,
  scenario: BooleanContractCase,
  displayCid: number,
  expected: unknown,
  marker: string,
): Promise<void> {
  const actual = await ft.evalNode(displayCid, scenario.name);
  if (actual !== expected) {
    throw new Error(
      `${marker}: ${scenario.name} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

/**
 * E5 T4 Wave 9 semantic rewrite adjudication: zero converted sites in this
 * spec. pilot spec of the kernel-semantic-data-plane plan — already travels the semantic face (verdict/meta assertions); remaining role-based handles are real-input locators by contract. Phase 3 terminal adjudication.
 */

export default async function booleanContractSpec(ft: FtGlobal): Promise<{ cases: number }> {
  await ft.setViewportSize(1280, 800);
  await openPilotPage(ft);

  // kernel semantic face: every value display node resolves through the inspect
  // surface and reports visible+mounted meta; the why attribution channel is wired
  for (const scenario of CASES) {
    const displayCid = requireDisplayCid(ft, scenario);
    const metaCheck = await ft.expect.cid(displayCid).meta({ visible: true, disabled: false });
    if (!metaCheck.passed) throw new Error(`${scenario.name} meta: ${metaCheck.because}`);
    const renderedCheck = await ft.expect.cid(displayCid).rendered();
    if (!renderedCheck.passed) throw new Error(`${scenario.name} rendered: ${renderedCheck.because}`);
  }
  const whyEvidence = await ft.expect.why(CASES[0]!.displayTestid).evidenceType('cid');
  if (!whyEvidence.passed) throw new Error(`why channel not evidencing cid: ${whyEvidence.because}`);

  // value contract: toggle each control and assert the stored business value
  // through the kernel expression channel (not the rendered label text)
  for (const scenario of CASES) {
    const displayCid = requireDisplayCid(ft, scenario);
    const control = ft.locator(`[role="${scenario.role}"]`).nth(scenario.controlNth);
    await control.waitFor('visible', { timeoutMs: 10_000 });

    await assertValue(ft, scenario, displayCid, scenario.off, `${scenario.name}:initial`);

    await control.click();
    const stableOn = await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
    if (!stableOn.ok) throw new Error(`${scenario.name}: page did not stabilize after toggling on`);
    await assertValue(ft, scenario, displayCid, scenario.on, `${scenario.name}:on`);

    await control.click();
    const stableOff = await ft.waitFor({ type: 'stability' }, { timeoutMs: 10_000 });
    if (!stableOff.ok) throw new Error(`${scenario.name}: page did not stabilize after toggling off`);
    await assertValue(ft, scenario, displayCid, scenario.off, `${scenario.name}:off`);

    expectNoKernelError(ft, scenario.name);
  }

  return { cases: 4 };
}
