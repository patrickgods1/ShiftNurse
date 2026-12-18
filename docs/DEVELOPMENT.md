# Developing ShiftNurse

How to build, test, run, package and release ShiftNurse, for anyone working in this repository.

## Prerequisites

- **Node.js ≥ 22.12** (see `engines` in [package.json](../package.json); `.nvmrc` pins the major CI uses).
- **npm** — this is an npm-workspaces monorepo. Do not introduce a pnpm lockfile; pnpm is
  intentionally not used here (see [CLAUDE.md](../CLAUDE.md#conventions-cross-cutting)).
- A C/C++ toolchain capable of building native Node modules (`better-sqlite3` ships
  prebuilds for common platforms, but npm may need to compile it if none matches):
  - **macOS**: Xcode Command Line Tools (`xcode-select --install`).
  - **Windows**: Visual Studio Build Tools with the "Desktop development with C++" workload.
- Git.

## Developer setup

```bash
git clone https://github.com/patrickgods1/ShiftNurse.git
cd ShiftNurse
npm install
```

`npm install` runs the `prepare` script, which points git at the repo's hooks
(`.githooks/`) — see [Git hooks](#git-hooks) below — and a `postinstall` step in
`apps/desktop` that downloads the CP-SAT runner for this machine into `apps/desktop/.cpsat/host` (`scripts/fetch-cpsat.mjs`). The download needs network access;
offline it only warns, and the app falls back to SA + LNS until
`npm run fetch:cpsat -w @shiftnurse/desktop` succeeds.

Then see [Launching the app](#launching-the-app).

## File structure

```
packages/core/     # Pure TypeScript domain: rules, acuity, solver, fairness, cost,
                    # conflicts, exchange, publish, day-of. No Electron, no database, no I/O.
native/cpsat-runner/ # C++ CP-SAT runner linked against OR-Tools, built by CI (see below).
packages/db/        # Drizzle schema (54 tables) + migrations + repositories over
                    # better-sqlite3. Owned by the Electron main process only.
apps/desktop/       # Electron app.
  src/shared/api.ts   #   The IPC contract (ShiftNurseApi, API_CHANNELS) — read this first.
  src/main/           #   Opens the DB, implements the IPC contract, runs the solver in a
                      #   worker thread (spawning the CP-SAT runner for CP-SAT/hybrid),
                      #   handles backups/output/print/xlsx.
  src/preload/        #   Exposes window.shiftnurse from the same channel table (CommonJS).
  src/renderer/src/   #   React 19 + TanStack Router/Query + Tailwind v4. Routes: Dashboard,
                      #   Today, Schedule (grid, generate, publish, export), Demand, Fairness,
                      #   Roster, Requests (time off + exchanges), Settings (shift types,
                      #   coverage, acuity, holidays, rules, pay, solver, conflicts, backups).
.claude/             # Claude Code skills, agents and hooks used while developing this repo.
.githooks/           # pre-commit (fast gate + AI review) and prepare-commit-msg.
ROADMAP.md           # Plan of record: milestones, locked-in decisions, verification steps.
CLAUDE.md            # Architecture and conventions for anyone (human or AI) working here.
ARCHITECTURE.md      # Why this stack, trade-offs considered.
docs/                # README.md (index), FEATURES.md, IT-GUIDE.md, DEVELOPMENT.md, solver-bench.md,
                    # pattern-terms-bench.md and the plans SOLVER_PLAN.md (M15) and CI_PLAN.md (M16).
```

Each package/app has its own `package.json`, `tsconfig.json`, and (for `core`/`db`) a
`dist/` build output — see [Architecture](#architecture-overview) below for how they compose.

## Commands

Run from the repo root unless noted.

| Command | What it does |
|---|---|
| `npm run dev` | Builds packages, then runs package watchers + `electron-vite dev` with HMR. |
| `npm test` | `vitest run` over `packages/*/src/**/*.test.ts` and the desktop app's main, shared and renderer tests (`unit` project, then the `solver-heavy` files one at a time). |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run test:coverage` | Tests with v8 coverage over `packages/*` and the desktop main, shared and renderer code. |
| `npm run lint` | `biome check .` — format + lint, no writes. |
| `npm run lint:fix` | `biome check --write .`. |
| `npm run format` | `biome format --write .`. |
| `npm run typecheck` | Builds `core` and `db`, then `tsc --build --force` against the root `tsconfig.json` (core and db sources **including their tests**, which their build configs exclude), then the desktop's own `tsc --noEmit` over `tsconfig.node.json` (main, preload, shared) and `tsconfig.web.json` (renderer, shared), tests included. |
| `npm run check` | lint + typecheck + test — the full gate CI runs. |
| `npm run build:packages` | Builds `core` then `db` with `tsc`. `dev`, `build` and `seed:demo` run it for you; run it by hand after touching core before trusting a smoke result. |
| `npm run seed:demo` | Builds and runs the demo seeder into a standalone `packages/db/demo.sqlite` (optional; the app loads its own demo from the welcome screen). `-- --demo <id>` picks the unit (`community-med-surg`, `va-sf-med-surg`, `ca-icu`), `-- --force` overwrites, `-- --seed <n>` changes the RNG seed. |
| `npm run seed:scenarios` | The same for the test-scenario database, into `packages/db/scenarios.sqlite`. |
| `npm run build` | Production bundle into `apps/desktop/out` (via `electron-vite build`). |
| `npm run dist` | Builds, then packages installers with electron-builder (see [Compiling executables](#compiling-executables)). |
| `npm run smoke -w @shiftnurse/desktop` | Builds and boots the real app headlessly against a temp `userData`, asserts the preload bridge and dashboard rendered. `-- --screenshot <png>` captures the window. Run after touching main/preload/IPC. |
| `npm run smoke:packaged -w @shiftnurse/desktop` | Same, but boots the packaged `.app`/`.exe` from `release/`. Run after any packaging change. With the CP-SAT runner installed the smoke run generates with every solver twice and takes a few minutes; an emulated x64 run on Apple silicon may need `SHIFTNURSE_SMOKE_TIMEOUT_MS=900000`. |
| `npm run shots -w @shiftnurse/desktop` | Regenerates the README's screenshots and Generate GIFs in `docs/images/` from the real dev app (a smoke sub-mode on the demo, light and dark), then prints their sizes against the budget. macOS only; needs `brew install gifski oxipng` and the CP-SAT runner, takes several minutes, and the window must stay uncovered while it runs. Re-run it only when a pictured screen changes. |
| `npm run bench:conflicts` | Times conflict analysis on the scenario period and prints the median and an output hash (the hash must not change in a performance-only change). |
| `npm run bench:solvers` | Runs every solver on the demo and two fixture units at three seeds and writes [solver-bench.md](solver-bench.md). `BENCH_SEEDS=10` runs ten, as the committed results do (about 35 minutes). Needs the CP-SAT runner; takes several minutes. Not part of `npm test`. Afterwards, `node scripts/bench-chart.mjs` (no runner needed) redraws the README's chart (`docs/images/bench-{light,dark}.svg`) from the results file. |
| `npm run fetch:cpsat -w @shiftnurse/desktop` | Downloads the pinned CP-SAT runner for this machine into `apps/desktop/.cpsat/host` (fails loudly, unlike the `postinstall` step). |
| `node scripts/check-links.mjs` | Checks that every repo-relative link and `#anchor` in the README, `docs/` and the other top-level Markdown files resolves, as GitHub would resolve it. Run it after moving or renaming a heading; not part of `npm run check`. |

## Running tests

```bash
npm test
```

This runs every `*.test.ts` under `packages/*/src`, `apps/desktop/src/renderer/src`, and
`apps/desktop/src/main` in two Vitest projects (see [vitest.config.ts](../vitest.config.ts)): `unit` in parallel, then `solver-heavy`, the files that run a full solve, one file at a time so they do not time out under load. For
iterative work:

```bash
npm run test:watch
```

Before opening a pull request, run the full gate (CI enforces it; the pre-commit hook runs a
faster subset):

```bash
npm run check   # lint + typecheck + test
```

`packages/core` follows test-first development for domain logic (rules, solver, fairness,
acuity, cost) — write the failing test, watch it fail, then make it pass. See
[CLAUDE.md](../CLAUDE.md#development-discipline) for why this matters here specifically:
scheduling bugs are silent (a rule that never fires, an off-by-one in a rest calculation) —
they don't crash, they produce a schedule that *looks* plausible and is wrong.

UI/IPC changes should also be exercised by hand: launch with `npm run dev` and click through
the affected page, and/or run the smoke script (`npm run smoke -w @shiftnurse/desktop`),
since unit tests can't see a preload that never ran or a wrong-ABI native module.

## Launching the app

Development, with hot reload:

```bash
npm run dev
```

This builds `packages/core` and `packages/db`, starts their watchers, and starts
`electron-vite dev`. On first launch the app creates an empty SQLite database in the OS
`userData` directory and opens a welcome screen with three choices:

- **Explore a demo unit** lists realistic, deterministic demo units, each with its own shifts,
  staffing rules and pay rules, six months of history staffed under those rules, a schedule
  ready to generate, and requests waiting for a decision:
  - *5 North Medical-Surgical* — a 28-bed community-hospital med-surg unit: RNs and CNAs on
    12-hour days and nights, RN ratios 1:5 / 1:4 / 1:3, travelers, seniority step pay.
  - *4A Medicine-Surgery (VA San Francisco sample)* — a federal ward on VA practice: a
    compressed schedule of six 12-hour tours and one 8 per pay period (44 hours one week, 36 the
    next) on the federal pay calendar, with the 8 running inside the day 12 under its charge
    nurse; RNs with LVNs and nursing assistants, no legislated ratios (VHA staffs to nursing
    hours per patient day), the federal VA preset (no required overtime past 40 hours a week
    without a volunteer), Title 38 premium pay (10% night differential by the clock: the whole
    tour at 4 hours between 6 pm and 6 am, 25% weekend premium, double-time holidays), overtime
    past a 12-hour tour or 80 hours a pay period, all 11 federal holidays; NFFE Local 1's unit,
    with 11 hours between tours and two weekends off in four. It also seeds leave balances, FMLA
    certifications, an overtime-volunteer roster, orientees with preceptors, float memberships
    to a sibling telemetry unit and an open annual-leave bid round.
  - *3 West Medical-Surgical ICU* — a 12-bed California ICU: Title 22 ratios 1:2 and 1:1,
    ACLS for every RN, overtime on the 12-hour alternative workweek.
- **Manual setup** creates just the unit (name, type, pay-period calendar); everything else is
  entered from Settings and Roster.
- **Guided setup** creates the unit, then walks twelve steps: state and contract law, shift types,
  staffing floors, acuity and ratios, holidays, contract rules, pay, unit policies, leave,
  requests and generation (including the solver), roster and a summary. Each step offers one-click starting points
  (12- or 8-hour shift patterns, typical ratios for the unit type, US federal holidays, the
  recommended rules, role base rates) above the real Settings editor, and every step can be
  skipped. Progress is saved, so quitting halfway resumes at the same step.

Settings › Unit reopens the guide on an existing unit, and **Start over** saves a `pre-reset`
backup, deletes the database and relaunches into the welcome screen (restore the backup from
Settings › Backups to undo it). To get back to a clean first launch in development, use Start
over or delete `shiftnurse.sqlite` from `userData`.

Under `npm run dev` only, the welcome screen offers a fourth choice, **Load test scenarios**:
the dataset the automated tests are built on (`packages/db/src/seed/scenarios.ts`). It is
rigged on purpose — six nurses wanting the same weekend off, three ACLS cards expiring inside
the draft, skewed night history, an on-call shift, LPNs, a preceptor requirement — so every
feature has a known problem to show. Use it to try a change by hand against the same data the
tests see; use the demo to see what a manager would. Built and installed apps never offer it.

`npm run seed:demo` and `npm run seed:scenarios` are separate and optional: they write standalone
`packages/db/demo.sqlite` / `scenarios.sqlite` files for inspecting the schema with sqlite
tooling or reproducing seeder issues. The app never reads those files. Each refuses to overwrite
an existing file unless you pass `--force` (`npm run seed:demo -- --force`).

> **VS Code integrated terminal note:** VS Code exports `ELECTRON_RUN_AS_NODE`, which turns
> the Electron binary into a bare Node runtime and breaks the app with an error like
> `'electron' does not provide an export named 'BrowserWindow'`. Run `unset
> ELECTRON_RUN_AS_NODE` before `npm run dev` in that terminal (the smoke and dist scripts do
> this automatically).

## Continuous integration

GitHub Actions runs [`ci.yml`](../.github/workflows/ci.yml) on every push to `main` and every pull
request:

| Job | Runs on | What |
|---|---|---|
| `lint-typecheck` | ubuntu-latest | `npm run lint`, `node scripts/check-single-copies.mjs`, `npm run typecheck`, `npm run build -w @shiftnurse/desktop`, `node scripts/audit-shipped.mjs` (high advisories in anything that ships) |
| `test (…)` | ubuntu-latest, macos-15, windows-2022 | `npm run build:packages`, `npm test` — on macOS and Windows against the real CP-SAT runner, which CI fetches with `npm run fetch:cpsat` and requires (one retry); on ubuntu with coverage, summarised on the run page |
| `smoke (ubuntu-latest)` | ubuntu-latest | boots the dev build under xvfb and walks the smoke harness (preload, IPC wiring); not yet a required check |

`main` is protected: a pull request merges only when those four checks pass (admins may still
push directly). Lint runs on Linux only because Windows checks out with CRLF line endings, which
Biome's format check would flag in every file. The pre-commit AI review stays local.

All workflows set up through one composite action, [`.github/actions/setup`](../.github/actions/setup/action.yml),
pin third-party actions by commit SHA, and set a timeout on every job. Dependabot opens weekly
grouped updates for npm and for the actions themselves.

## Releasing

1. Re-run `npm run shots -w @shiftnurse/desktop` if a pictured screen changed.
2. Bump `version` in **both** `package.json` and `apps/desktop/package.json` (the release
   workflow refuses a tag that does not match both), merge to `main`.
3. `git tag vX.Y.Z && git push origin vX.Y.Z`.
4. [`release.yml`](../.github/workflows/release.yml) first re-runs the CI gate on the tagged commit
   and refuses a tag that is not on `main`. Then it builds each installer **natively** — mac arm64
   on `macos-15`, mac x64 on `macos-15-intel`, Windows x64 on `windows-2022` — and boots each
   packaged app in smoke mode, **from a copy outside the repo**, generating with every solver and
   running publish, exports and the day-of console. Then it creates a **draft** GitHub release
   with the three installers and `SHA256SUMS` (no blockmaps: only an
   auto-updater reads them, and there is none yet), and notes from
   [`.github/release-notes.md`](../.github/release-notes.md).
5. Review the draft (download an installer, check it against `SHA256SUMS`, install it) and press
   **Publish**. Nothing is public before that.

To do (repository settings): a tag ruleset for `v*` so only maintainers create tags and nobody
moves or deletes them.

A dry run (the same builds and smoke tests, no release) runs on any pull request that touches
packaging, or by hand: `gh workflow run release.yml`. Builds are **unsigned** by owner decision (2026-10-19) — the
release notes explain macOS Gatekeeper's and Windows SmartScreen's one-time "open anyway" steps,
and the workflow lists (commented out) the secrets that signing would need.

## Compiling executables

Production bundle only (no installer):

```bash
npm run build
```

Full installers via [electron-builder](../apps/desktop/electron-builder.yml):

```bash
npm run dist
```

From macOS this builds a macOS DMG (x64 + arm64). Windows installers can be cross-built from
macOS with the explicit workspace form so extra flags reach electron-builder:

```bash
npm run dist -w @shiftnurse/desktop -- --win --x64
```

Both forms rebuild the app bundles before packaging. The workspace form used to package
whatever `apps/desktop/out` already held, so an installer could ship a renderer older than the
code it was built from.

Notes:

- Electron is pinned to an exact version — electron-builder refuses a version range.
- `electron-builder.yml` sets `npmRebuild: false`. `better-sqlite3` (13+) is a Node-API module
  that ships a prebuilt binary for every platform, valid under Node and Electron alike, so there
  is nothing to rebuild; each installer keeps only its own OS's prebuilds.
- `before-pack.mjs` also fetches the **CP-SAT runner** for each target from the pinned
  `cpsat-runner-v*` GitHub release (checked against the SHA-256 in
  `apps/desktop/scripts/fetch-cpsat.mjs`) into `apps/desktop/.cpsat/target`, which
  `electron-builder.yml` ships as `resources/cpsat`. A failed fetch fails the build — an
  installer without it would silently lose two solvers. The runner and its OR-Tools libraries
  add roughly 50 MB unpacked (~20 MB compressed) per platform.
- A local `npm run dist` builds both mac dmgs on this machine (and can cross-build Windows);
  release builds are made per platform in CI instead (see [Releasing](#releasing)).
- `npm run smoke:packaged` runs a **copy of the app outside the repo** and passes only on the
  app's final `[smoke] PASS` line. Inside the repo, Node would find a module the app forgot to
  ship in the repo's own `node_modules`, and a crash-on-launch dialog exits 0 when dismissed —
  both let v0.1.0's first draft pass here and crash on every real install.
- The packaged app is **fused** (`electronFuses` in `electron-builder.yml`): it cannot be run as
  plain Node (`ELECTRON_RUN_AS_NODE`), ignores `NODE_OPTIONS` and `--inspect`, and refuses an
  `app.asar` changed after packaging. That would matter if the app were ever signed: a signed app that ran
  anyone's JavaScript would lend them its signature. `smoke:packaged` reads the fuses and fails
  before launching if one is wrong. Cookie encryption (no cookies to protect, and it would ask
  for Keychain access on an unsigned mac build) and file-protocol privileges (the window is a
  local file) stay at Electron's defaults on purpose.
- Installers are unsigned (unsigned by owner decision, 2026-10-19; M17 will not be done), so Gatekeeper (macOS) and SmartScreen
  (Windows) warn on first launch — [Installing](../README.md#installing) has the steps users follow. Unsigned builds cannot update themselves; a
  packaged app asks GitHub's release list (`releases?per_page=30`) at launch, picks the newest
  `vX.Y.Z` app release (not a `cpsat-runner-v*` one) and shows a banner linking to it.
- The app icon is drawn by `node apps/desktop/scripts/make-icon.mjs`, which writes
  `build/icon.png`, `icon.icns` and `icon.ico` at every size from the same shapes. All three are
  committed and named in `electron-builder.yml`, so every build machine ships the same icon.
- Main's log is `userData/logs/main.log` (Settings › About › Open logs folder). Ask for it with
  any bug report: a packaged app has no visible console.
- After any packaging-related change, run `npm run smoke:packaged -w @shiftnurse/desktop` to
  boot the actual built binary and catch what unit tests structurally can't (a missing
  migration file, a wrong-ABI native module).

## The CP-SAT runner

OR-Tools has no JavaScript bindings, so CP-SAT runs in a small C++ program,
[`native/cpsat-runner`](../native/cpsat-runner/README.md), that the app spawns and talks to over
stdin/stdout (JSON lines defined in `runner.proto`). The app never compiles it:

- **CI** ([`.github/workflows/cpsat-runner.yml`](../.github/workflows/cpsat-runner.yml)) builds it
  for macOS arm64 (`macos-15`), macOS x64 (`macos-15-intel`) and Windows x64 on every push that
  touches `native/cpsat-runner/`, and checks each build solves a hand-worked model.
- **Releasing a new runner**: push a tag `cpsat-runner-vN`. CI publishes
  `cpsat-runner-<platform>-<arch>.tar.gz` and `SHA256SUMS` as a GitHub release. Then update
  `RUNNER_TAG` and the three hashes in `apps/desktop/scripts/fetch-cpsat.mjs` and run
  `npm run fetch:cpsat -w @shiftnurse/desktop`.
- **Building locally** (only needed to change the runner): `brew install cmake`, download the
  OR-Tools C++ archive and build with CMake — the exact commands are in
  [native/cpsat-runner/README.md](../native/cpsat-runner/README.md).
- **Bumping OR-Tools**: change the version and the two `.proto` hashes in
  `native/cpsat-runner/CMakeLists.txt` and the archive names in the workflow, then cut a new
  `cpsat-runner-v*` tag.

## Git hooks

Installed automatically by `npm install` (`prepare` script points git at `.githooks/`):

- **`pre-commit`** — a fast gate (Biome on the staged files, incremental typecheck, the tests
  related to the staged files; a few seconds), then sends the staged diff to a headless Claude
  reviewer briefed on this repo's invariants; a `VERDICT: BLOCK` aborts the commit with
  findings printed. The reviewer needs the `claude` CLI on your PATH; without it the hook
  skips the review and keeps the gate. `FULL_CHECK=1 git commit …` runs the full
  `npm run check` instead; `SKIP_REVIEW=1 git commit …` skips the review;
  `git commit --no-verify` skips both (avoid unless you have a specific reason).
- **`prepare-commit-msg`** — drafts a commit message from the staged diff for a bare `git
  commit` (never touches a message given with `-m`/`-F`).

## Architecture overview

See [ARCHITECTURE.md](../ARCHITECTURE.md) for the full write-up. In short: `packages/core` is a
pure-TypeScript domain package with zero Electron/database/filesystem dependencies, so it can
be re-hosted behind a future web/mobile backend unchanged. `packages/db` owns all persistence
(Drizzle + better-sqlite3) and is only ever imported by the Electron main process.
`apps/desktop`'s renderer never touches the database directly — it goes through a typed IPC
surface (`src/shared/api.ts`) deliberately shaped like the eventual HTTP API.
