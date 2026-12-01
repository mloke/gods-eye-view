import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  INSTANCE_URL,
  acquireInstance,
  instanceLockPath,
  releaseInstance,
  viteServeArgs,
} from '../scripts/instance.mjs';
import {
  openBrowser,
  parseStartupArgs,
  probeServer,
  runStartup,
  startupUrl,
  waitForServer,
} from '../scripts/startup.mjs';

const URL = 'http://127.0.0.1:4173/';

test('startup always uses the fixed local address', () => {
  assert.equal(INSTANCE_URL, URL);
  assert.equal(startupUrl(), URL);
  assert.deepEqual(parseStartupArgs([]), { browser: true, foreground: false });
  assert.deepEqual(parseStartupArgs(['--no-browser', '--foreground']), {
    browser: false,
    foreground: true,
  });
  assert.throws(() => parseStartupArgs(['--port', '4800']), /always runs at/);
  assert.throws(() => parseStartupArgs(['--host', '0.0.0.0']), /always runs at/);
});

test('the dev server command is pinned to that same address', () => {
  const root = 'D:\\app';
  assert.deepEqual(viteServeArgs(root).slice(1), [
    '--host',
    '127.0.0.1',
    '--port',
    '4173',
    '--strictPort',
  ]);
});

test('a ready response is this app only when the page title is present', async () => {
  const page = async () => ({
    ok: true,
    text: async () => '<title>God\'s Eye View</title>',
  });
  assert.deepEqual(await probeServer(URL, page), { up: true, foreign: false });
  const other = async () => ({ ok: true, text: async () => '<title>Other</title>' });
  assert.deepEqual(await probeServer(URL, other), { up: false, foreign: true });
  const down = async () => {
    throw new Error('refused');
  };
  assert.deepEqual(await probeServer(URL, down), { up: false, foreign: false });
});

test('waitForServer returns as soon as the app answers', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls < 2) throw new Error('refused');
    return { ok: true, text: async () => "God's Eye View" };
  };
  const probe = await waitForServer(URL, {
    fetchImpl,
    timeoutMs: 1000,
    intervalMs: 1,
    sleep: async () => {},
  });
  assert.equal(probe.up, true);
  assert.equal(calls, 2);
});

test('only one instance lock can be held', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'gev-instance-'));
  try {
    const first = acquireInstance(root, { pid: 41001, isAlive: (pid) => pid === 41001 });
    assert.equal(first.acquired, true);
    const second = acquireInstance(root, { pid: 41002, isAlive: (pid) => pid === 41001 });
    assert.equal(second.acquired, false);
    assert.equal(second.pid, 41001);
    releaseInstance(root, first.fd, 41001);
    const third = acquireInstance(root, { pid: 41003, isAlive: () => true });
    assert.equal(third.acquired, true);
    releaseInstance(root, third.fd, 41003);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a dead instance lock can be taken over', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'gev-instance-'));
  try {
    mkdirSync(path.dirname(instanceLockPath(root)), { recursive: true });
    writeFileSync(instanceLockPath(root), JSON.stringify({ pid: 41009 }));
    const held = acquireInstance(root, { pid: 41010, isAlive: (pid) => pid === 41010 });
    assert.equal(held.acquired, true);
    releaseInstance(root, held.fd, 41010);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Windows startup opens the browser through cmd start', () => {
  const calls = [];
  openBrowser(URL, {
    platform: 'win32',
    spawnImpl: (...args) => {
      calls.push(args);
      return { unref() {} };
    },
  });
  assert.equal(calls[0][0], 'cmd');
  assert.deepEqual(calls[0][1], ['/c', 'start', '', URL]);
});

test('startup opens an existing server without launching a second one', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'gev-startup-'));
  try {
    const spawned = [];
    const opened = [];
    const result = await runStartup({
      root,
      fetchImpl: async () => ({
        ok: true,
        text: async () => "God's Eye View",
      }),
      spawnImpl: (...args) => {
        spawned.push(args);
        return { unref() {} };
      },
      openImpl: (url) => opened.push(url),
      log: () => {},
    });
    assert.equal(result.action, 'already-running');
    assert.equal(result.url, URL);
    assert.deepEqual(opened, [URL]);
    assert.equal(spawned.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a live instance lock blocks a second server even before the page answers', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'gev-startup-'));
  mkdirSync(path.join(root, '.gev-logs'), { recursive: true });
  writeFileSync(instanceLockPath(root), JSON.stringify({ pid: process.pid }));
  try {
    const spawned = [];
    await assert.rejects(
      () =>
        runStartup({
          root,
          browser: false,
          fetchImpl: async () => {
            throw new Error('refused');
          },
          spawnImpl: (...args) => {
            spawned.push(args);
            return { unref() {} };
          },
          log: () => {},
          wait: { timeoutMs: 20, intervalMs: 1, sleep: async () => {} },
        }),
      /already running/,
    );
    assert.equal(spawned.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('startup launches one detached supervisor for the fixed address', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'gev-startup-'));
  const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  mkdirSync(path.dirname(viteBin), { recursive: true });
  writeFileSync(viteBin, '');
  try {
    let probes = 0;
    const spawned = [];
    const result = await runStartup({
      root,
      browser: false,
      fetchImpl: async () => {
        probes += 1;
        if (probes === 1) throw new Error('refused');
        return { ok: true, text: async () => "God's Eye View" };
      },
      spawnImpl: (command, args, options) => {
        spawned.push({ command, args, options });
        return { unref() {} };
      },
      log: () => {},
      execPath: 'node-test',
    });
    assert.equal(result.action, 'started');
    assert.equal(result.url, URL);
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].command, 'node-test');
    assert.match(spawned[0].args[0], /instance-server\.mjs$/);
    assert.equal(spawned[0].options.detached, true);
    assert.equal(spawned[0].options.cwd, root);
    assert.equal(spawned[0].options.env.GEV_PROJECT_ROOT, root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
