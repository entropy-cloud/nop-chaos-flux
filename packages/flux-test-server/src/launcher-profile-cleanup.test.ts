import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { rmSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchBrowser } from './launcher.js';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  rmSync: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('Chrome profile cleanup on launch timeout', () => {
  it('preserves the typed timeout when Windows still holds the Chrome profile open', async () => {
    vi.useFakeTimers();
    const kill = vi.fn();
    const child = Object.assign(new EventEmitter(), { kill, stderr: new EventEmitter() });
    vi.mocked(spawn).mockReturnValue(child as unknown as ChildProcess);
    vi.mocked(rmSync).mockImplementation(() => {
      throw Object.assign(new Error('profile is still in use'), { code: 'EPERM' });
    });

    const launchError = launchBrowser({ executablePath: process.execPath }).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await launchError).toMatchObject({
      code: 'cdp-launch-failed',
      message: expect.stringContaining('did not print DevTools ws endpoint'),
    });
    expect(kill).toHaveBeenCalledWith('SIGKILL');
    const spawnArgs = (vi.mocked(spawn).mock.calls[0]?.[1] ?? []) as string[];
    const userDataDirArg = spawnArgs.find((arg) => arg.startsWith('--user-data-dir='));
    expect(userDataDirArg).toBeDefined();
    const profileDir = userDataDirArg!.slice('--user-data-dir='.length);
    expect(rmSync).toHaveBeenCalledWith(profileDir, { recursive: true, force: true });
  });
});
