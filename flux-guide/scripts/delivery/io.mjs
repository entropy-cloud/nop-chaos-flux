import { createHash, randomUUID } from 'node:crypto';
import {
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const isSha = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isRevision = (value) =>
  typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
export const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const own = (value, key) => Object.hasOwn(value, key);

export function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (isObject(value))
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}

export const stable = (value) => JSON.stringify(canonical(value));
export const equal = (a, b) => stable(a) === stable(b);

export function exactKeys(value, keys, label) {
  requireThat(
    isObject(value) && equal(Object.keys(value).sort(), [...keys].sort()),
    `Invalid ${label} fields`,
  );
}

export function argsFor(args, required, optional = []) {
  const parsed = Object.create(null);
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].slice(2);
    const value = args[i + 1];
    requireThat(
      args[i].startsWith('--') &&
        [...required, ...optional].includes(key) &&
        !own(parsed, key) &&
        value &&
        !value.startsWith('--'),
      `Invalid option ${args[i]}`,
    );
    parsed[key] = resolve(value);
  }
  for (const key of required) requireThat(own(parsed, key), `Missing --${key}`);
  return parsed;
}

export function inside(root, target) {
  const path = relative(root, target);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
}

export function readFile(path) {
  const info = lstatSync(path);
  requireThat(info.isFile() && !info.isSymbolicLink(), `Expected regular file: ${path}`);
  return readFileSync(path);
}

export const readJson = (path) => JSON.parse(readFile(path).toString('utf8'));

export function pinnedFile(root, path, digest, label) {
  requireThat(isSha(digest), `Missing or invalid ${label} digest`);
  const absolute = join(root, path);
  requireThat(inside(root, realpathSync(absolute)), `Escaped ${label} input`);
  const bytes = readFile(absolute);
  requireThat(sha(bytes) === digest, `${label} digest mismatch`);
  return bytes;
}

export function treeDigest(root) {
  requireThat(lstatSync(root).isDirectory(), `Expected real directory ${root}`);
  const entries = [];
  function walk(dir, base) {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const rel = `${base}${name}`;
      const info = lstatSync(path);
      if (info.isDirectory()) walk(path, `${rel}/`);
      else entries.push([rel, sha(readFile(path))]);
    }
  }
  walk(root, '');
  requireThat(entries.length > 0, `Empty input tree ${root}`);
  return sha(stable(entries));
}

export function writeJson(path, value) {
  const next = join(dirname(path), `.delivery-${randomUUID()}.json`);
  writeFileSync(next, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
  try {
    renameSync(next, path);
  } catch (error) {
    unlinkSync(next);
    throw error;
  }
}
