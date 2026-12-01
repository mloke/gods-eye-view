import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';

/** Fixed local address. The startup launcher does not accept another host or port. */
export const INSTANCE_HOST = '127.0.0.1';
export const INSTANCE_PORT = 4173;
export const INSTANCE_URL = `http://${INSTANCE_HOST}:${INSTANCE_PORT}/`;

export function instanceLockPath(root) {
  return path.join(root, '.gev-logs', 'instance.lock');
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function readInstance(root, isAlive = isPidAlive) {
  try {
    const raw = JSON.parse(readFileSync(instanceLockPath(root), 'utf8'));
    const pid = Number(raw.pid);
    if (!isAlive(pid)) return null;
    return { pid, url: INSTANCE_URL };
  } catch {
    return null;
  }
}

/**
 * Hold the single God's Eye View instance for this checkout.
 * The returned file descriptor stays open until releaseInstance.
 */
export function acquireInstance(root, { pid = process.pid, isAlive = isPidAlive } = {}) {
  const lockPath = instanceLockPath(root);
  mkdirSync(path.dirname(lockPath), { recursive: true });
  const payload = JSON.stringify({ pid, url: INSTANCE_URL });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let fd;
    try {
      fd = openSync(lockPath, 'wx');
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      const current = readInstance(root, isAlive);
      if (current) return { acquired: false, pid: current.pid };
      rmSync(lockPath, { force: true });
      continue;
    }
    writeSync(fd, payload);
    return { acquired: true, fd, pid };
  }
  const current = readInstance(root, isAlive);
  return { acquired: false, pid: current?.pid ?? null };
}

export function releaseInstance(root, fd, pid = process.pid) {
  if (fd != null) {
    try {
      closeSync(fd);
    } catch {
      /* The process is leaving anyway. */
    }
  }
  const lockPath = instanceLockPath(root);
  try {
    const raw = JSON.parse(readFileSync(lockPath, 'utf8'));
    if (Number(raw.pid) === pid) rmSync(lockPath, { force: true });
  } catch {
    /* Another start already cleared a stale lock. */
  }
}

export function viteServeArgs(root) {
  return [
    path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--host',
    INSTANCE_HOST,
    '--port',
    String(INSTANCE_PORT),
    '--strictPort',
  ];
}
