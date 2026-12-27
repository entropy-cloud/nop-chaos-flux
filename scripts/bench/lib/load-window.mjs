// FW-11 load-window helpers (plan 2026-12-27-fw11-bench-toolchain-plan).
// Shared by probe / batch / ab drivers. Contract caliber: numbers are contract
// numbers only when the recorded 1-minute load average is < 40 (M5-prereq
// benchmark contract); quiet-window caliber is < 25 (wi11 collector).

import { spawn } from 'node:child_process';

const DEFAULT_MAX_LOAD = 40;
const DEFAULT_QUIET_LOAD = 25;

export function parseLoadAverage(text) {
  const m = /load averages?: ([\d.]+)/.exec(String(text ?? ''));
  if (!m) return -1;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : -1;
}

export function readLoadAverage() {
  return new Promise((resolve) => {
    const child = spawn('uptime', [], { stdio: ['ignore', 'pipe', 'ignore'] });
    let text = '';
    child.stdout?.on('data', (c) => {
      text += String(c);
    });
    child.on('close', () => resolve(parseLoadAverage(text)));
    child.on('error', () => resolve(-1));
  });
}

export function isContractWindow(load, max = DEFAULT_MAX_LOAD) {
  return Number.isFinite(load) && load >= 0 && load < max;
}
