#!/usr/bin/env node
// TR8 flux-side orchestrator (S1–S13).
import { runScenario, withStaticServer } from './run-flux.mjs';

await withStaticServer(async () => {
  const summaries = [];
  summaries.push(await runScenario(1, 'assert-fail', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(2, 'throw', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(3, 'timeout', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(4, 'semantic', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(5, 'screenshot', ['--reporter', 'json=./v2.json', '--screenshot', 'viewport']));
  summaries.push(await runScenario(6, 'console', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(7, 'network', ['--reporter', 'json=./v2.json']));
  summaries.push(await runScenario(8, 'video', ['--reporter', 'json=./v2.json', '--video']));
  summaries.push(await runScenario(9, 'junit', ['--reporter', 'junit=./junit.xml,json=./v2.json']));
  summaries.push(await runScenario(10, 'annotations', ['--reporter', 'github=./github.txt,json=./v2.json']));
  summaries.push(await runScenario(11, 'flake', ['--reporter', 'json=./v2.json'], 5));
  // analytics pass: 6th invocation with --flake-stats reads the same runs dir
  summaries.push(await runScenario(11, 'flake', ['--reporter', 'json=./v2.json', '--flake-stats', '--flake-summary'], 1, true));
  summaries.push(await runScenario(12, 'trend', ['--reporter', 'json=./v2.json'], 5));
  summaries.push(await runScenario(12, 'trend', ['--reporter', 'json=./v2.json', '--flake-stats', '--flake-summary'], 1, true));
  summaries.push(await runScenario(13, 'timing', ['--reporter', 'html=./flux-report,junit=./junit.xml']));
  for (const s of summaries) {
    console.log(JSON.stringify({
      scenario: s.scenario,
      runDirs: s.runDirs.length,
      walls: s.runs.map((r) => r.wallMs),
      exitCodes: s.runs.map((r) => r.exitCode),
      stdoutTails: s.runs.map((r) => r.stdoutTail.slice(-300)),
      stderrTails: s.runs.map((r) => r.stderrTail.slice(-200)),
    }));
  }
  console.log('FLUX-DONE');
});
