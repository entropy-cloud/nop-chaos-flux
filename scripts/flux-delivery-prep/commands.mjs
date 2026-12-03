import { spawnSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { requireThat } from '../../flux-guide/scripts/delivery/io.mjs';

const buildEnv = Object.fromEntries(
  [
    'PATH',
    'Path',
    'SYSTEMROOT',
    'WINDIR',
    'USERPROFILE',
    'HOME',
    'APPDATA',
    'LOCALAPPDATA',
    'TEMP',
    'TMP',
    'COMSPEC',
    'PATHEXT',
    'PNPM_HOME',
  ]
    .filter((key) => process.env[key])
    .map((key) => [key, process.env[key]]),
);
Object.assign(buildEnv, {
  CI: 'true',
  HUSKY: '0',
  npm_config_offline: 'true',
  TURBO_TELEMETRY_DISABLED: '1',
});

export function command(exe, args, cwd, log) {
  if (log) appendFileSync(log, `$ ${exe} ${args.join(' ')}\n`);
  const result = spawnSync(exe, args, {
    cwd,
    env: buildEnv,
    shell: false,
    windowsHide: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 900_000,
  });
  if (log) appendFileSync(log, `${result.stdout ?? ''}${result.stderr ?? ''}\n`);
  requireThat(
    result.status === 0 && !result.error && !result.signal,
    `${exe} ${args[0]} failed: ${result.error?.message || result.stderr?.trim().slice(-3000) || result.stdout?.trim().slice(-3000) || result.signal || result.status}`,
  );
  return result.stdout.trim();
}

export function pnpm(cwd, log, ...args) {
  requireThat(
    args.every((arg) => /^[a-zA-Z0-9_@.\/:=,-]+$/.test(arg)),
    'Unsupported pnpm arguments',
  );
  if (process.platform === 'win32')
    return command('cmd.exe', ['/d', '/s', '/c', `pnpm ${args.join(' ')}`], cwd, log);
  return command('pnpm', args, cwd, log);
}

export function soleTarball(dir) {
  const names = readdirSync(dir, { withFileTypes: true }).filter(
    (item) => item.isFile() && item.name.endsWith('.tgz'),
  );
  requireThat(names.length === 1, `Expected one exact tarball in ${dir}; found ${names.length}`);
  return join(dir, names[0].name);
}
