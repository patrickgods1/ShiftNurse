/**
 * Boot the built app headlessly and assert the dashboard rendered. See src/main/smoke.ts.
 *
 * Exists as a script rather than an npm one-liner because `ELECTRON_RUN_AS_NODE` must be
 * absent: VS Code's terminal exports it, and with it set the Electron binary behaves as a
 * bare Node runtime and `import { app } from 'electron'` has nothing to import.
 *
 *   node scripts/smoke.mjs [--screenshot <file.png>] [--window-size <WxH>] [--screenshot-route <#/route>]
 *
 * `--window-size 1366x768` opens the window at that size (default 1400x900); `--screenshot-route
 * '#/schedule'` captures that page instead of the dashboard (single-file screenshots only).
 *
 * `--packaged` boots the electron-builder output under `release/` (the real `.app`/`.exe`)
 * instead of the dev `electron` binary running `out/`. Unit tests and the plain dev-binary
 * smoke above can't see packaging mistakes — migrations missing from `resources/`, a native
 * module packed for the wrong ABI, an asar that excluded a runtime dependency — because they
 * never touch the packaged artifact. `src/main/index.ts` gates the headless self-check on
 * `SHIFTNURSE_SMOKE=1` alone (it doesn't check `app.isPackaged`), so the same env var drives
 * both. The packaged executable is auto-detected from `process.platform`/`process.arch`
 * under `release/`; `--app <path>` overrides that, e.g. to run the x64 build under Rosetta
 * on an arm64 Mac.
 *
 *   node scripts/smoke.mjs --packaged [--app <path-to-executable>] [--screenshot <file.png>]
 *
 * Two guards, both learned from v0.1.0's first draft, which launched fine here and crashed on
 * every real install (`Cannot find package 'better-sqlite3'`):
 *
 * - **A packaged app is run from a copy outside the repo.** Inside it, Node resolves a module the
 *   app forgot to ship by walking up the folders to the repo's own `node_modules`, so a missing
 *   runtime dependency passes the smoke test and fails on a user's machine. The `.app` bundle (or
 *   the unpacked Windows folder) is copied, symlinks and all, into a fresh temp directory first.
 * - **Success is a line, not an exit code.** A main process that throws on startup shows an
 *   error dialog and exits 0 once it is dismissed. The run passes only if the app printed
 *   `[smoke] PASS`, and a run that hangs (a dialog nobody will click) is killed.
 *
 * A packaged run also reads the copy's Electron fuses before launching it (electron-builder.yml
 * `electronFuses`): a build that still runs as Node or takes NODE_OPTIONS/--inspect fails here.
 * The dev binary is unfused by design, so a dev run skips that check.
 *
 *   node scripts/smoke.mjs --shots <dir> [--keep-raw] [--window-size <WxH>]
 *
 * `--shots` (`npm run shots`) captures the README's screenshots and Generate GIFs from the dev
 * app as a smoke sub-mode (src/main/smoke-shots.ts), so the pictures come from the same app, IPC
 * bridge and temp database the smoke test checks rather than from hand-taken shots that go stale.
 * The app writes raw frames to a temp folder; once it has printed `[smoke] PASS` and exited 0,
 * this script optimises them with oxipng and gifski into `<dir>` (resolved against the cwd), prints
 * their sizes and fails over budget: a GIF over 1.5 MB or more than 6 MB in all, since every
 * re-run adds the whole set to git history. macOS only, with `brew install gifski oxipng`; the raw
 * folder is removed unless `--keep-raw`.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';

const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const packaged = args.includes('--packaged');
const appIndex = args.indexOf('--app');
const appOverride = appIndex !== -1 ? args[appIndex + 1] : undefined;
const shotIndex = args.indexOf('--screenshot');
const screenshot = shotIndex !== -1 ? args[shotIndex + 1] : undefined;
const sizeIndex = args.indexOf('--window-size');
const windowSize = sizeIndex !== -1 ? args[sizeIndex + 1] : undefined;
if (windowSize !== undefined && !/^\d{3,5}x\d{3,5}$/.test(windowSize)) {
  console.error(`[smoke] --window-size wants WIDTHxHEIGHT, e.g. 1366x768 (got "${windowSize}")`);
  process.exit(1);
}
const routeIndex = args.indexOf('--screenshot-route');
const screenshotRoute = routeIndex !== -1 ? args[routeIndex + 1] : undefined;
const shotsIndex = args.indexOf('--shots');
const shotsArg = shotsIndex !== -1 ? args[shotsIndex + 1] : undefined;
const keepRaw = args.includes('--keep-raw');

// Refused before anything is copied or created: a shots run is the dev app on a Mac with the two
// encoders, and nothing else.
if (shotsIndex !== -1) {
  if (shotsArg === undefined || shotsArg.startsWith('--')) {
    console.error(
      '[smoke] --shots wants the folder to write the images to, e.g. ../../docs/images',
    );
    process.exit(1);
  }
  if (packaged || shotIndex !== -1) {
    console.error(
      '[smoke] --shots captures the dev app on its own; it cannot be combined with --packaged or --screenshot',
    );
    process.exit(1);
  }
  // Retina capture, the hiddenInset title bar and the pictured fonts are the macOS app's; shots
  // from another platform would not match the README's other images.
  if (process.platform !== 'darwin') {
    console.error(`[smoke] --shots runs on macOS only (this is ${process.platform})`);
    process.exit(1);
  }
  const missing = ['gifski', 'oxipng'].filter(
    (tool) => spawnSync(tool, ['--version'], { stdio: 'ignore' }).error !== undefined,
  );
  if (missing.length > 0) {
    console.error(
      `[smoke] --shots needs ${missing.join(' and ')} on PATH: brew install gifski oxipng`,
    );
    process.exit(1);
  }
}
const shotsDir = shotsArg !== undefined ? resolve(shotsArg) : undefined;

// Number('4min') is NaN, and a NaN timer fires at once: the run would kill the app it just
// started. People and CI set these by hand, so a typo stops the run instead of falling back.
for (const name of ['SHIFTNURSE_SMOKE_TIMEOUT_MS', 'SHIFTNURSE_SMOKE_SOLVE_TIMEOUT_MS']) {
  const raw = process.env[name];
  if (raw === undefined) continue;
  const ms = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(ms) || ms <= 0) {
    console.error(
      `[smoke] ${name} must be a positive number of milliseconds, e.g. 1200000 (got "${raw}")`,
    );
    process.exit(1);
  }
}

function packagedExecutablePath() {
  const root = join(import.meta.dirname, '..');
  if (process.platform === 'darwin') {
    const dir = process.arch === 'arm64' ? 'mac-arm64' : 'mac';
    return join(root, 'release', dir, 'ShiftNurse.app', 'Contents', 'MacOS', 'ShiftNurse');
  }
  if (process.platform === 'win32') {
    return join(root, 'release', 'win-unpacked', 'ShiftNurse.exe');
  }
  console.error(`[smoke] --packaged has no target for platform "${process.platform}"`);
  process.exit(1);
}

/** The folder that is the whole packaged app: the .app on macOS, the unpacked dir on Windows. */
function appRoot(execPath) {
  const marker = `.app${join('/', 'Contents', 'MacOS')}`;
  const at = execPath.indexOf(marker);
  if (at !== -1) return execPath.slice(0, at + '.app'.length);
  return dirname(execPath);
}

// A fuse's state is a character code in the wire: '0' (48) off, '1' (49) on. `FuseState` is not
// re-exported from @electron/fuses' package root, hence the local copies.
const FUSE_DISABLED = 48;
const FUSE_ENABLED = 49;

/**
 * Exits 1 unless the packaged executable carries the fuses electron-builder.yml asks for. Read
 * from the copy that is about to run, so what is checked is exactly what launches.
 */
async function assertFuses(executable) {
  const { getCurrentFuseWire, FuseV1Options } = await import('@electron/fuses');
  const wire = await getCurrentFuseWire(executable);
  const expected = [
    ['RunAsNode', FUSE_DISABLED],
    ['EnableNodeOptionsEnvironmentVariable', FUSE_DISABLED],
    ['EnableNodeCliInspectArguments', FUSE_DISABLED],
    ['EnableEmbeddedAsarIntegrityValidation', FUSE_ENABLED],
    ['OnlyLoadAppFromAsar', FUSE_ENABLED],
  ];
  for (const [name, want] of expected) {
    if (wire[FuseV1Options[name]] === want) continue;
    const has = want === FUSE_ENABLED ? 'disabled' : 'enabled';
    const asks = want === FUSE_ENABLED ? 'enabled' : 'disabled';
    console.error(
      `[smoke] FAIL: the packaged app has fuse ${name} ${has}; electron-builder.yml asks for ` +
        `${asks}. A packaged build must not run as Node or accept NODE_OPTIONS/--inspect.`,
    );
    return false;
  }
  console.log(
    '[smoke] fuses: run-as-node off, NODE_OPTIONS off, inspect off, asar integrity on, asar-only on',
  );
  return true;
}

let command;
let commandArgs;
let scratch;
if (packaged) {
  const execPath = appOverride ?? packagedExecutablePath();
  if (!existsSync(execPath)) {
    console.error(`[smoke] packaged executable not found at ${execPath}`);
    console.error('[smoke] build it first with `npm run dist`');
    process.exit(1);
  }
  const root = appRoot(execPath);
  scratch = mkdtempSync(join(tmpdir(), 'shiftnurse-smoke-'));
  const copy = join(scratch, basename(root));
  cpSync(root, copy, { recursive: true, verbatimSymlinks: true });
  command = join(copy, relative(root, execPath));
  commandArgs = [];
  if (!(await assertFuses(command))) {
    rmSync(scratch, { recursive: true, force: true });
    process.exit(1);
  }
  console.log(`[smoke] running a copy of the packaged app outside the repo: ${command}`);
} else {
  command = require('electron');
  commandArgs = ['.'];
}

// A fresh userData per run, removed below: the app would otherwise leave a database and backups
// in temp every time.
const userDataDir = mkdtempSync(join(tmpdir(), 'shiftnurse-smoke-data-'));
const env = { ...process.env, SHIFTNURSE_SMOKE: '1', SHIFTNURSE_SMOKE_USER_DATA: userDataDir };
delete env.ELECTRON_RUN_AS_NODE;
if (screenshot) env.SHIFTNURSE_SMOKE_SCREENSHOT = screenshot;
if (windowSize) env.SHIFTNURSE_SMOKE_WINDOW_SIZE = windowSize;
if (screenshotRoute) env.SHIFTNURSE_SMOKE_SCREENSHOT_ROUTE = screenshotRoute;
let rawDir;
if (shotsDir) {
  rawDir = mkdtempSync(join(tmpdir(), 'shiftnurse-shots-raw-'));
  env.SHIFTNURSE_SMOKE_SHOTS = rawDir;
  // The README's images are framed for this size; --window-size still overrides it.
  if (!windowSize) env.SHIFTNURSE_SMOKE_WINDOW_SIZE = '1280x800';
  // A hybrid Generate at the demo's own budget takes minutes; set before killAfterMs below reads
  // it, or the outer timer would kill a healthy run at the smoke test's 240 s.
  env.SHIFTNURSE_SMOKE_TIMEOUT_MS ??= '1200000';
}

const PASS = '[smoke] PASS';
// The app enforces its own limit (SHIFTNURSE_SMOKE_TIMEOUT_MS, default 240 s); this one only
// catches a process that can no longer enforce anything — stuck on a crash dialog, say.
const killAfterMs = Number(env.SHIFTNURSE_SMOKE_TIMEOUT_MS ?? 240_000) + 60_000;

const outcome = await new Promise((resolve) => {
  let passed = false;
  const child = spawn(command, commandArgs, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const watch = (stream, sink) => {
    let buffered = '';
    stream.on('data', (chunk) => {
      sink.write(chunk);
      buffered += chunk.toString();
      if (buffered.includes(PASS)) passed = true;
      buffered = buffered.slice(-PASS.length);
    });
  };
  watch(child.stdout, process.stdout);
  watch(child.stderr, process.stderr);
  const timer = setTimeout(() => {
    console.error(`[smoke] FAIL: no result after ${killAfterMs / 1000}s; killing the app`);
    child.kill('SIGKILL');
  }, killAfterMs);
  child.on('error', (err) => {
    clearTimeout(timer);
    console.error(`[smoke] FAIL: could not start ${command}: ${err.message}`);
    resolve(1);
  });
  child.on('close', (code) => {
    clearTimeout(timer);
    if (code === 0 && !passed) {
      console.error(
        '[smoke] FAIL: the app exited 0 without printing "[smoke] PASS" — it crashed or never ran ' +
          'the checks (a startup error dialog exits 0 when dismissed)',
      );
      resolve(1);
    } else {
      resolve(code ?? 1);
    }
  });
});

if (scratch) rmSync(scratch, { recursive: true, force: true });
rmSync(userDataDir, { recursive: true, force: true });

/** Run a tool to completion, echoing its output; false (with the reason) if it failed. */
function runTool(tool, toolArgs) {
  const result = spawnSync(tool, toolArgs, { stdio: ['ignore', 'ignore', 'inherit'] });
  if (result.status === 0) return true;
  console.error(`[smoke] FAIL: ${tool} ${result.error?.message ?? `exited ${result.status}`}`);
  return false;
}

const KB = 1024;
const MB = 1024 * 1024;
// Every re-run adds the whole set to git history, so the set is held to a size budget.
const GIF_LIMIT = 1.5 * MB;
const TOTAL_LIMIT = 6 * MB;
const PNG_WARN = 250 * KB;

/**
 * Optimise what the app captured into `shotsDir`, print the sizes and enforce the budget. Only
 * after the app passed: half a set of images from a failed run would replace good ones.
 */
function encodeShots() {
  mkdirSync(shotsDir, { recursive: true });
  // The previous set goes first, or a shot this run no longer takes (live-checks, say) would stay
  // pictured and counted. Only the harness's own names: the folder holds hand-made files too.
  for (const file of readdirSync(shotsDir)) {
    if (/-(light|dark)\.png$/.test(file) || /^generate-.*\.gif$/.test(file)) {
      rmSync(join(shotsDir, file));
    }
  }
  const written = [];
  const stills = readdirSync(rawDir)
    .filter((f) => f.endsWith('.png'))
    .sort();
  for (const file of stills) {
    const raw = join(rawDir, file);
    if (!runTool('oxipng', ['-o', '4', '--strip', 'safe', '--quiet', raw])) return false;
    copyFileSync(raw, join(shotsDir, file));
    written.push(file);
  }
  const gifRoot = join(rawDir, 'gif');
  const themes = existsSync(gifRoot) ? readdirSync(gifRoot).sort() : [];
  for (const theme of themes) {
    // No shell, so no glob: gifski gets the frames as an explicit, ordered list.
    const frames = readdirSync(join(gifRoot, theme))
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => join(gifRoot, theme, f));
    const name = `generate-${theme}.gif`;
    const gifArgs = ['--fps', '8', '--width', '800', '--quiet', '-o', join(shotsDir, name)];
    if (!runTool('gifski', [...gifArgs, ...frames])) return false;
    written.push(name);
  }

  let total = 0;
  let over = false;
  const rows = written.map((name) => {
    const size = statSync(join(shotsDir, name)).size;
    total += size;
    return { name, size };
  });
  const width = Math.max(...rows.map((r) => r.name.length), 'total'.length);
  console.log(`[smoke] shots written to ${shotsDir}:`);
  for (const { name, size } of rows) {
    console.log(`  ${name.padEnd(width)}  ${(size / KB).toFixed(0).padStart(6)} KB`);
  }
  console.log(`  ${'total'.padEnd(width)}  ${(total / KB).toFixed(0).padStart(6)} KB`);
  for (const { name, size } of rows) {
    if (name.endsWith('.gif') && size > GIF_LIMIT) {
      console.error(
        `[smoke] FAIL: ${name} is ${(size / MB).toFixed(2)} MB, over the 1.5 MB budget`,
      );
      over = true;
    }
    if (name.endsWith('.png') && size > PNG_WARN) {
      console.warn(`[smoke] warning: ${name} is ${(size / KB).toFixed(0)} KB, over 250 KB`);
    }
  }
  if (total > TOTAL_LIMIT) {
    console.error(`[smoke] FAIL: the set is ${(total / MB).toFixed(2)} MB, over the 6 MB budget`);
    over = true;
  }
  return !over;
}

let exitCode = outcome;
if (rawDir) {
  if (outcome === 0 && !encodeShots()) exitCode = 1;
  if (keepRaw) console.log(`[smoke] raw frames kept in ${rawDir}`);
  else rmSync(rawDir, { recursive: true, force: true });
}
process.exit(exitCode);
