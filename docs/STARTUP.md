# Start God's Eye View when the PC turns on

Use this when a custom Windows startup script should launch the app. The
launcher lives at the root of this checkout:

`D:\Github_Personal\gods-eye-view\start-gods-eye-view.cmd`

## Add this line to your startup script

Command Prompt or a `.cmd` / `.bat` script:

```bat
call D:\Github_Personal\gods-eye-view\start-gods-eye-view.cmd
```

PowerShell:

```powershell
& "D:\Github_Personal\gods-eye-view\start-gods-eye-view.cmd"
```

`call` / `&` waits until the server is accepting connections, then returns.
The server stays running after that. The rest of your startup script can
continue.

The address is fixed: [http://127.0.0.1:4173/](http://127.0.0.1:4173/). There is
no host or port flag. A second call does not start a second copy. If one
instance is already running, the command opens the browser to that same
address and returns.

## One-time setup

Do this once in a normal terminal, not from the startup script. Login scripts
often cannot see `npm`.

```bat
cd /d D:\Github_Personal\gods-eye-view
npm ci
npm run doctor
```

`npm ci` installs dependencies. The startup command refuses to launch until
that has been done. Optional keys belong in the repo-root `.env`; Vite reads
that file. The startup command does not take keys as arguments.

Node.js 24.14 or newer, or Node 26, must be installed. The `.cmd` looks for
it in `C:\Program Files\nodejs\node.exe`, then
`%LocalAppData%\Programs\node\node.exe`, then on `PATH`.

## What the command does

1. Finds Node.js without relying on the login `PATH`.
2. Runs `scripts/startup.mjs` from this folder.
3. If an instance is already running, opens `http://127.0.0.1:4173/` and exits. It does not start another process.
4. Otherwise starts one background server on that address, waits up to 90 seconds, then opens the browser. The server process holds `.gev-logs\instance.lock` until it exits, which is what keeps the app to a single instance.
5. Writes server output to `.gev-logs\startup.log`.
6. Exits `0` when the app is ready. Exits non-zero if Node is missing, dependencies were never installed, something else already has port 4173, or the server did not come up. The error text is printed to the console that ran the command.

## Options

Append these after the `.cmd` path.

| Option | Effect |
| --- | --- |
| `--no-browser` | Start the server and do not open a browser. |
| `--foreground` | Keep the server attached to this console instead of detaching it. Your script will not continue until you stop the server. |

`--host` and `--port` are rejected. The app always listens on `127.0.0.1:4173`.

From a terminal that already has Node on `PATH`, `npm start` runs this same launcher. `npm run dev` uses the same single-instance lock, so it will not start a second copy while this one is running.

## If it does not come up

Open `.gev-logs\startup.log` in this folder. Then run the app by hand:

```bat
cd /d D:\Github_Personal\gods-eye-view
npm run dev
```

Stop the background server from Task Manager by ending the `node.exe` process whose command line contains `instance-server.mjs`, or close the console if you used `--foreground`. After that process exits, the next startup command can start the one instance again.
