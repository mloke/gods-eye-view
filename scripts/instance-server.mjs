#!/usr/bin/env node
/**
 * Long-lived supervisor for the one local God's Eye View server.
 * Holds the instance lock until Vite exits.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INSTANCE_URL,
  acquireInstance,
  releaseInstance,
  viteServeArgs,
} from './instance.mjs';
import { isDirectInvocation } from './pinokio-install.mjs';
import { projectRoot } from './project-root.mjs';

const MODULE_PATH = fileURLToPath(import.meta.url);

export function serveInstance({
  root = projectRoot(import.meta.url),
  spawnImpl = spawn,
  execPath = process.execPath,
  log = (line) => console.log(line),
} = {}) {
  const viteBin = viteServeArgs(root)[0];
  if (!existsSync(viteBin)) {
    throw new Error('Dependencies are not installed. From this folder run: npm ci');
  }
  const held = acquireInstance(root);
  if (!held.acquired) {
    log(`[GodsEyeView] Already running at ${INSTANCE_URL}`);
    return { action: 'already-running', url: INSTANCE_URL, child: null };
  }

  const child = spawnImpl(execPath, viteServeArgs(root), {
    cwd: root,
    windowsHide: true,
    stdio: 'inherit',
    env: process.env,
  });
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    releaseInstance(root, held.fd, held.pid);
  };
  child.on?.('exit', () => release());
  const stop = () => {
    child.kill?.();
    release();
  };
  process.once?.('SIGINT', stop);
  process.once?.('SIGTERM', stop);
  return { action: 'started', url: INSTANCE_URL, child, release };
}

if (isDirectInvocation(process.argv[1] ? path.resolve(process.argv[1]) : '', MODULE_PATH)) {
  try {
    const running = serveInstance();
    if (running.action === 'already-running') process.exitCode = 0;
  } catch (error) {
    console.error(`[GodsEyeView] ${error.message}`);
    process.exitCode = 1;
  }
}
