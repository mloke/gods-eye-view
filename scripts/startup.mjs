#!/usr/bin/env node
/**
 * Start God's Eye View for a login or custom PC startup script.
 *
 * The process that launchers call exits once the server is accepting
 * connections. The server itself keeps running in the background.
 *
 *   start-gods-eye-view.cmd
 *   node scripts/startup.mjs
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INSTANCE_URL, readInstance, viteServeArgs } from './instance.mjs';
import { isDirectInvocation } from './pinokio-install.mjs';
import { projectRoot } from './project-root.mjs';

const MODULE_PATH = fileURLToPath(import.meta.url);
const READY_TITLE = "God's Eye View";
const SERVER_SCRIPT = fileURLToPath(new URL('./instance-server.mjs', import.meta.url));

export function startupUrl() {
  return INSTANCE_URL;
}

export function parseStartupArgs(argv) {
  let browser = true;
  let foreground = false;
  for (const arg of argv) {
    if (arg === '--no-browser') browser = false;
    else if (arg === '--foreground') foreground = true;
    else if (
      arg === '--host' ||
      arg === '--port' ||
      arg.startsWith('--host=') ||
      arg.startsWith('--port=')
    ) {
      throw new Error(`God's Eye View always runs at ${INSTANCE_URL}`);
    } else throw new Error(`Unknown startup option: ${arg}`);
  }
  return { browser, foreground };
}

/** True when this URL is already serving this app, not some other listener. */
export async function probeServer(url, fetchImpl = globalThis.fetch) {
  try {
    const response = await fetchImpl(url, { cache: 'no-store' });
    const text = typeof response.text === 'function' ? await response.text() : '';
    const ours = response.ok && text.includes(READY_TITLE);
    return { up: ours, foreign: response.ok && !ours };
  } catch {
    return { up: false, foreign: false };
  }
}

export async function waitForServer(
  url,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = 90000,
    intervalMs = 500,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  } = {},
) {
  const deadline = now() + timeoutMs;
  while (now() <= deadline) {
    const probe = await probeServer(url, fetchImpl);
    if (probe.up) return probe;
    if (probe.foreign) return probe;
    await sleep(intervalMs);
  }
  return { up: false, foreign: false };
}

export function openBrowser(url, { spawnImpl = spawn, platform = process.platform } = {}) {
  const common = { detached: true, stdio: 'ignore', windowsHide: true };
  if (platform === 'win32') {
    spawnImpl('cmd', ['/c', 'start', '', url], common).unref?.();
    return;
  }
  if (platform === 'darwin') {
    spawnImpl('open', [url], common).unref?.();
    return;
  }
  spawnImpl('xdg-open', [url], common).unref?.();
}

/**
 * Open the one local server. A second call never starts another process.
 *
 * @returns {Promise<{action: string, url: string}>}
 */
export async function runStartup({
  root = projectRoot(import.meta.url),
  browser = true,
  foreground = false,
  fetchImpl = globalThis.fetch,
  spawnImpl = spawn,
  openImpl = openBrowser,
  log = (line) => console.log(line),
  platform = process.platform,
  execPath = process.execPath,
  wait = {},
} = {}) {
  const url = INSTANCE_URL;
  const running = readInstance(root);
  const initial = await probeServer(url, fetchImpl);
  if (initial.foreign) {
    throw new Error(`${url} is already used by another program.`);
  }
  if (initial.up || running) {
    if (initial.up) {
      if (browser) openImpl(url, { spawnImpl, platform });
      log(`[GodsEyeView] Already running at ${url}`);
      return { action: 'already-running', url };
    }
    const ready = await waitForServer(url, { fetchImpl, ...wait });
    if (ready.foreign) throw new Error(`${url} is already used by another program.`);
    if (ready.up) {
      if (browser) openImpl(url, { spawnImpl, platform });
      log(`[GodsEyeView] Already running at ${url}`);
      return { action: 'already-running', url };
    }
    throw new Error(
      `God's Eye View is already running (pid ${running.pid}) but ${url} is not responding.`,
    );
  }

  const viteBin = viteServeArgs(root)[0];
  if (!existsSync(viteBin)) {
    throw new Error('Dependencies are not installed. From this folder run: npm ci');
  }

  const logDir = path.join(root, '.gev-logs');
  mkdirSync(logDir, { recursive: true });
  const logPath = path.join(logDir, 'startup.log');
  const logFd = openSync(logPath, 'a');
  const child = spawnImpl(execPath, [SERVER_SCRIPT], {
    cwd: root,
    detached: !foreground,
    windowsHide: !foreground,
    stdio: foreground ? 'inherit' : ['ignore', logFd, logFd],
    env: { ...process.env, GEV_PROJECT_ROOT: root },
  });
  if (!foreground) child.unref?.();
  const ready = await waitForServer(url, { fetchImpl, ...wait });
  if (ready.foreign) {
    child.kill?.();
    throw new Error(`${url} is already used by another program.`);
  }
  if (!ready.up) {
    child.kill?.();
    throw new Error(`God's Eye View did not start. See ${logPath}`);
  }
  if (browser) openImpl(url, { spawnImpl, platform });
  log(`[GodsEyeView] Ready at ${url}`);
  if (foreground && child.on) {
    await new Promise((resolve) => child.on('exit', resolve));
  }
  return { action: 'started', url };
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (isDirectInvocation(invokedPath, MODULE_PATH)) {
  let args;
  try {
    args = parseStartupArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[GodsEyeView] ${error.message}`);
    process.exitCode = 1;
  }
  if (args) {
    runStartup({
      ...args,
      root: projectRoot(import.meta.url),
    }).catch((error) => {
      console.error(`[GodsEyeView] ${error.message}`);
      process.exitCode = 1;
    });
  }
}
