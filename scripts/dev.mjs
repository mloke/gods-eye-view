#!/usr/bin/env node
/**
 * Manual dev server. Refuses to start when the singleton instance is already up.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INSTANCE_URL, acquireInstance, releaseInstance, viteServeArgs } from './instance.mjs';
import { isDirectInvocation } from './pinokio-install.mjs';
import { projectRoot } from './project-root.mjs';

const MODULE_PATH = fileURLToPath(import.meta.url);

export function runDev({
  root = projectRoot(import.meta.url),
  extraArgs = [],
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
  const child = spawnImpl(execPath, [viteBin, ...extraArgs], {
    cwd: root,
    windowsHide: true,
    stdio: 'inherit',
    env: process.env,
  });
  const release = () => releaseInstance(root, held.fd, held.pid);
  child.on?.('exit', release);
  return { action: 'started', url: INSTANCE_URL, child, release };
}

if (isDirectInvocation(process.argv[1] ? path.resolve(process.argv[1]) : '', MODULE_PATH)) {
  try {
    const running = runDev({ extraArgs: process.argv.slice(2) });
    if (running.child) {
      running.child.on?.('exit', (code) => {
        process.exitCode = code ?? 0;
      });
    }
  } catch (error) {
    console.error(`[GodsEyeView] ${error.message}`);
    process.exitCode = 1;
  }
}
