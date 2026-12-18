# ShiftNurse — Nurse Scheduling Desktop App

## Context

A nurse manager today builds unit schedules by hand against union/contract rules — slow,
error-prone work where a mistake becomes a grievance. ShiftNurse generates a compliant
schedule for a scheduling period automatically, lets the manager override it, scores the
result for fairness across the team, handles the day-of disruptions that wreck a published
schedule, and when demand can't be met presents the conflict with concrete, ranked
resolutions rather than an error.

**v1 is manager-only by design.** Nurses do not log in. The manager records everything on
their behalf — time-off requests, shift exchanges, preferences — and hands out schedules as
printed grids and per-nurse sheets. A later phase adds nurse self-service (schedule viewer,
vacation requests, shift exchange marketplace). Every request type in v1 is therefore
modeled as *a request with a submitter and a decider*, so that later phase adds an intake
surface rather than a new data model. See **Future: nurse self-service** below.

### Decisions locked in

| Dimension | Decision |
|---|---|
| Users | Manager only. Nurses do not log in; the manager enters everything on their behalf. |
| Automation | Auto-generate a full period, then manual edit with live rule validation. |
| Platform | Local desktop app, Windows 11 + macOS. Later migration to web/mobile. |
| Scope | One unit, 20–60 nurses. |
| Shifts | Mixed 8h and 12h, differing contracted lengths, plus on-call/standby. |
| Hard rules | Rest & consecutive limits; contracted hours/FTE; skill & credential coverage; patient-ratio compliance. |
| Fairness inputs | Seniority weighting, historical balance, preference satisfaction, time-off approval equity, on-call burden. |
| Conflicts | Ranked resolution options, plus auto-resolve-with-audit-log below an impact threshold. |
| Shift exchange | 1:1 trades **and** giveaway/pickup. Hard-rule breaches blocked; fairness/soft impacts warn and can be overridden with a logged reason. |
| Solver | ~~Pure TypeScript engine (no Python runtime to bundle).~~ *Superseded by M15:* SA + LNS stays pure TypeScript; CP-SAT and the hybrid add a native OR-Tools runner (C++, built in CI, bundled per target). |
| Staffing demand | Full acuity model — acuity tiers, HPPD targets, census forecasting, ratio rules. |
| Day-of ops | Call-off handling with ranked replacement finder. |
| Cost | Pay rates, differentials, OT and agency premiums; dollar impact on every decision. |
| Data intake | Manual in-app entry **and** CSV import from day one. Historical seeding, demo dataset. |
| Output | Print/PDF grid, per-nurse sheets, CSV/Excel export, draft→publish lifecycle. |
| UI | React 19 + TypeScript + Vite, Radix primitives + Tailwind (shadcn approach), TanStack Router/Query (decided on 18; upgraded to 19 with the 2026-09 dependency bumps). |
| Intent | Real use on a real unit, architected to become a product. |

### Stated assumptions

- *Weekend/holiday equity* is a heavily weighted **soft** objective, promotable to a hard
  rule through config without a code change.
- Auto-resolve ships **off** by default; enabling it applies only below the configured
  impact threshold, and always writes its reasoning to the audit log.
- Installers are unsigned initially — expect Gatekeeper/SmartScreen warnings. Signing later.
- Ratio rules ship as a seeded, fully editable table using California-style med-surg ratios
  as an example. Your jurisdiction's actual ratios are configuration, not code.
- **npm workspaces, not pnpm** (pnpm is not installed on this machine; npm workspaces are
  also the safer pairing with Electron and native modules).

---

## Architecture

The rule engine, solver, acuity model, fairness and cost logic live in a **pure TypeScript
package with zero Electron and zero database dependencies**. That is what makes the later
move to a web/mobile backend a re-host rather than a rewrite.

```
shiftnurse/
├── packages/
│   ├── core/          # domain: rules, acuity, solver, fairness, conflicts, cost. Pure TS.
│   └── db/            # Drizzle schema + migrations + repositories (better-sqlite3)
└── apps/
    └── desktop/
        ├── main/      # Electron main: DB ownership, IPC handlers, solver worker, backups
        ├── preload/   # contextBridge — typed, narrow IPC surface, contextIsolation on
        └── renderer/  # React + Vite + Radix + Tailwind + TanStack Router/Query
```

- **Electron** over Tauri: no Rust toolchain, the solver is already TS, one language end to end.
- **better-sqlite3 + Drizzle ORM**, database owned by the main process only. Drizzle's dialect
  abstraction targets Postgres when this becomes a web app.
- Renderer never touches the DB or filesystem; everything goes through typed IPC whose
  contract is shaped like the future HTTP API.
- **electron-builder** → `.dmg` (x64 + arm64) and NSIS `.exe`.

---

## Current state

`packages/core`, `packages/db` and `apps/desktop` through M44 are green (M17 won't do): lint,
typecheck and the full test suite pass in CI on Linux, macOS and Windows (`npm run check`; no
count kept here — it went stale within a milestone the last time).

- [x] Monorepo scaffold (npm workspaces, TS project references, vitest)
- [x] `domain/time.ts` — DST-safe wall-clock timeline, shift windows, configurable weekend definitions
- [x] `domain/entities.ts` — full entity model
- [x] `acuity/demand.ts` — census + acuity → staffing demand, ratio maths, coverage floors
- [x] `schedule/view.ts` — indexed read model with prior-period lookback
- [x] `rules/` — registry + all 8 hard rules, severity overrides, rule-set versioning
- [x] `fairness/` — ledger derivation, decayed burden index, seniority multiplier, 0–100 score, Gini
- [x] `cost/` — rate resolution, itemised per-shift pricing with stacked differentials and daily/weekly overtime, marginal cost of a candidate, overtime concentration, budget variance
- [x] `testing/fixtures.ts` — scenario builder reused by tests and the demo seeder

---

## Shift exchange

Recorded by the manager on a nurse's behalf; later opened to nurses directly.

- **1:1 trade** — two nurses exchange specific shifts. Both sides are re-validated through
  the existing rule engine: rest, consecutive limits, weekly hours, FTE, credentials, charge
  coverage, and the ratio/coverage impact on both affected shifts.
- **Giveaway / pickup** — one nurse drops a shift and a named nurse takes it. No shift comes
  back, so this moves hours between nurses: FTE targets and the overtime threshold are the
  checks that matter most, and the cost engine prices any overtime the pickup creates.
- **Decision policy** — a hard-rule breach blocks the exchange and names the rule. Fairness
  and soft-rule impacts are shown as a before/after warning that the manager can approve
  anyway, with their reason captured in the audit log.

Entities: `shift_swap` (kind, requesting nurse, counterparty, the assignment(s) involved,
status, submitted/decided timestamps, `enteredBy`, decision reason).

---

## Future: nurse self-service

Not built in v1, but the seams are preserved now so the later phase is additive:

- Every request — time off, shift exchange, open-shift pickup — carries a submitter, a
  status and a decider. v1 sets `enteredBy: 'manager'`; self-service sets `'nurse'` and
  reuses the identical approval workflow, tables and validation.
- `packages/core` stays free of Electron and DB imports, so it becomes the server engine.
- The IPC contract is shaped like a REST/tRPC surface, so the renderer can be repointed.
- Per-nurse schedule rendering already exists in v1 as the per-nurse PDF sheet; the nurse
  schedule viewer reuses that same projection.

---

## Milestones

### M1 — Core domain ✅
- [x] Monorepo, TypeScript config, vitest harness
- [x] Time model with DST/midnight/weekend handling
- [x] Entity definitions
- [x] Acuity → demand derivation
- [x] Schedule read model
- [x] Rule engine + 8 hard rules + tests

### M2 — Data layer ✅
- [x] `packages/db`: Drizzle schema for every entity in `core/domain/entities.ts` (26 tables)
- [x] Migrations generated, WAL mode, foreign keys enforced, transaction helper
- [x] Repository functions per aggregate — `roster`, `config`, `schedule`, `timeoff`, `operations` — each under test
- [x] Append-only `audit_log` writer; denials/overrides refuse to record without a reason
- [x] Demo seed: 42-nurse unit, 6 months of history, census actuals, planted PTO conflict and expiring credentials, deterministic per seed
- [x] Verify: `npm run seed:demo` produces a queryable database (0.4s; 3.4k assignments, zero double-bookings, hours within 0.5% of contract)

### M3 — Electron shell ✅
- [x] `electron-vite` main/preload/renderer build
- [x] Main process opens the database in `userData` via `openDatabase` from `@shiftnurse/db`
- [x] Typed IPC bridge with `contextIsolation`, renderer has no direct DB/FS access
- [x] React + TanStack Router shell, Radix + Tailwind design tokens, light/dark
- [x] App boots to a dashboard reading real seeded data
- [x] Install the React-specific skills deferred from tooling setup, now that a renderer
      exists to apply them to: `vercel/react-best-practices` and
      `vercel-labs/web-interface-guidelines` (deferred deliberately — an installed skill
      costs context in every session, so it should not be carried before it is useful).
      Both now live in `vercel-labs/agent-skills`; vendored at a pinned commit under
      `.claude/skills/`, with `web-design-guidelines` rewritten to read a local copy of its
      rules instead of fetching from GitHub `main` on every review

### M4 — Roster & configuration ✅
- [x] Nurse CRUD: FTE, seniority, role, employment type, charge/novice flags, contact
- [x] Credentials with expiry; preferences editor
- [x] Shift type editor (8h, 12h, on-call), coverage floors by weekday, holiday calendar
- [x] CSV import **and** export for the roster, reusing one parser
- [x] Verify: import 60 nurses from CSV, round-trip through export

### M5 — Acuity & demand ✅
- [x] Acuity tier editor, ratio rule table with citations, HPPD target
- [x] Census forecast entry per date × shift, with acuity mix validation
- [x] Historical forecaster (day-of-week + seasonal moving average) proposing values
- [x] Derived-demand view showing which constraint binds each number
- [x] Forecast-vs-actual back-test
- [x] Verify: a high-acuity mix raises required staffing above the coverage floor

> **Follow-up (found in M9):** ratio demand is derived per (date, shift type), so overlapping
> shift types that both carry a census forecast (a D8 inside a D12) each demand a full complement
> for the same patients. The demo now forecasts only the two 12-hour shifts; the proper fix is
> concurrent time-of-day coverage, which M10's conflict detector is the natural home for.

### M6 — Schedule grid & live validation ✅
- [x] Nurses × days grid, mixed shift lengths, colour-coded
- [x] Drag-and-drop assignment, cell locking
- [x] Live violation badges per cell, row and column, driven by the existing rule engine
- [x] Rules configuration screen: hard-rule params, soft weights, severity overrides
      (params + enable/disable + severity overrides + weekend definition, versioned saves;
      soft-rule *weights* land with M7 since every shipped rule is hard today)
- [x] Verify: dragging a shift to break minimum rest turns the cell red immediately

### M7 — Fairness ✅
- [x] `core/fairness`: per-nurse 0–100 composite with explainable component breakdown
      (eight components; each carries carried-vs-fair-share and a sentence for the UI)
- [x] Seniority as a multiplier on preference weight, not an absolute override
- [x] Rolling historical burden from `fairness_ledger`; signed burden index for the solver
      (13-period window, 0.85 decay; fair share pinned to contracted hours so the score is monotone)
- [x] Unit-level distribution (Gini + min/max spread), per component and over the composite
- [x] CSV import of historical schedules to seed the ledger (`employee_id,date,shift`, bucketed
      into pay periods, derived with the same `deriveCounters` a publish will use)
- [x] Fairness screen: per-nurse breakdown and trend; soft weights editable and versioned with
      the rule set (the M6 deferral)
- [x] Verify: fairness monotonicity — a worse assignment never raises a nurse's score
      (property test over random rosters through `deriveCounters` → `scoreFairness`, plus the
      same check against seeded data in the smoke test)

### M8 — Cost ✅
- [x] Pay rates, night/weekend/holiday/charge/on-call differentials, OT rules, agency premiums
      (repositories with audit, `cost` IPC resource, Settings › Pay editor; rates are dated so a
      raise never re-prices earlier shifts)
- [x] Costing function over any schedule or candidate assignment (`costSchedule` /
      `marginalCost`: flats add to base, multipliers scale `(base + flats)`, overtime is an
      FLSA-style premium on the straight rate, an hour is overtime once, weekly OT lands on the
      later shifts and counts the lookback tail)
- [x] Budget vs. actual on the dashboard; overtime concentration by nurse (ranked shares,
      top-three share, Gini; running cost strip on the Schedule page re-prices on every edit)
- [x] Verify: hand-computed payroll scenarios with stacked differentials match (31 core tests
      with hand-worked dollar figures; smoke test prices seeded history to $149k with nothing
      unpriced and sees +$576 for one added weekday D12)

### M9 — Solver ✅
- [x] `Solver` interface so a CP-SAT backend can be swapped in later (`solver/types.ts`: plain-data
      `SolveInput` → `SolveReport`; `localSearchSolver` is the shipped implementation)
- [x] Greedy seed: most-constrained slot first, highest fairness debt wins (dynamic eligibility
      counts that see leave, the day, the pay-period cap and the weekly overtime threshold; ties go
      to the objective delta, where the coverage term cancels and fairness debt decides)
- [x] Simulated annealing / large-neighbourhood search over the weighted objective (reassign,
      swap, add, remove, relocate, convert-12-to-8s moves — 70% aimed at short shifts and
      under-hours nurses — plus a two-day ruin-and-recreate every 2,500 iterations; rules are
      evaluated incrementally on single-nurse / single-shift views via the new `Rule.scope`)
- [x] Runs in a worker thread with progress and cancellation; seeded RNG for determinism
      (`main/solver-worker.ts` via electron-vite `?nodeWorker`, cancel through a shared
      `Int32Array`, `solver.start/status/cancel` IPC polled by the renderer; seed defaults to a
      hash of the period id)
- [x] Generate flow honouring locked cells; solve report with unfilled slots and cost
      (Schedule › Generate: confirm → live progress with Stop → report of unfilled slots,
      hard/soft counts, fairness and cost; result applied in one `replaceAssignments` transaction)
- [x] Verify: property test — solver output never violates a hard rule; re-running
      unchanged inputs produces an identical schedule (24 core tests incl. random-unit property
      test re-judged by the full engine; smoke test generates the demo draft twice in ~1s each with
      the locked row kept and byte-identical output; full budget on the demo unit fills every floor)

### M10 — Time off & conflicts ✅
- [x] Time-off request entry and queue; calendar heatmap of overlapping requests
- [x] Approve/deny showing projected staffing impact before deciding; denial reason required
- [x] `ConflictDetector`: understaffing, ratio breach, competing PTO, FTE, credentials, budget
- [x] `ResolutionGenerator`: each option simulated for coverage, fairness **and** dollar impact
- [x] Ranked resolution cards; auto-resolve threshold (off by default) with audit logging
- [x] Verify: over-approving PTO on one weekend surfaces ranked options with real deltas
      (`core/conflicts/analyse.test.ts` asserts the scenario; the smoke test exercises
      `timeOff.impact`, `conflicts.analyse` and a policy-off `autoResolve` on the demo draft)

> **Note:** the smoke's conflict/option counts differ run to run because a fresh `userData`
> mints a new demo period id and therefore a new solver seed; within a run analysis is
> byte-identical on rerun. The M5 follow-up (concurrent time-of-day coverage across
> overlapping shift types) is still open — the detector reads demand per (date, shift type).

### M11 — Shift exchange ✅
- [x] `shift_swap` entity and repository (`core/exchange/types.ts` is the contract;
      `db/repositories/exchange.ts` — the assignment ids carry no FK because an approval
      replaces the original rows and the swap must keep pointing at the historical ids)
- [x] 1:1 trade and giveaway/pickup entry, manager-recorded (Requests › Exchanges, with a live
      evaluation panel in the proposal dialog)
- [x] Re-validation of both nurses through the rule engine; hard breaches block with reason
      (`evaluateExchange` simulates on the M10 `ConflictEngine`; `approve` re-evaluates
      server-side and never trusts a renderer verdict)
- [x] Fairness and cost before/after preview; override path captures a reason
      (`warn` needs a reason and sets `overrode`; the audit entry is written before any row)
- [x] Audit entries for every proposal and decision
- [x] Verify: a trade breaking minimum rest is refused; a legal-but-unfair one warns and can
      be approved with a logged reason (`core/exchange/evaluate.test.ts`; the smoke test
      proposes a trade on the demo draft, approves the `warn` verdict with a reason, denies a
      blocked one, and confirms a blank denial is refused)

### M12 — Publish & output ✅
- [x] Draft → published lifecycle with diff against the previous published version
      (`schedule_version` freezes the assignments per publication; `core/publish/diff.ts` keys
      the diff on nurse/date/shift so a regenerate with new row ids is "no change"; a republish
      needs a reason and refuses when nothing changed; publish also books the fairness ledger
      through the same `deriveCounters` scoring and import use)
- [x] Change log with reasons for every post-publish edit (`schedule_change`; main's
      `editSchedule` wraps every grid mutation, refuses a published-period edit without a reason,
      and exchange approvals on a published period log as `source: 'exchange'`; the board
      collects the reason in a dialog before each edit)
- [x] PDF unit grid + per-nurse schedule sheets (`core/publish/output.ts` projections →
      `main/print-html.ts` → Chromium `printToPDF` in a sandboxed hidden window)
- [x] CSV/Excel export (grid CSV, long CSV in the history-import format so an export re-imports,
      and a dependency-free xlsx writer in `main/xlsx.ts`)
- [x] Compliance alerts: credential expiry inside the period, FTE/OT drift, ratio-risk days
      (`core/publish/compliance.ts`; contract hours scaled to the schedule length; ratio-risk only
      where a patient ratio binds, not a coverage floor the solver fills to on purpose)
- [x] Automatic backups on publish, rolling daily backup, one-click restore (`main/backups.ts`
      via SQLite's online backup API; 14 dailies kept; restore saves a `pre-restore` copy and
      relaunches; Settings › Backups)
- [x] Verify: publish, edit, and confirm the change log and audit entries tell the full story
      (`db/repositories/publish.test.ts`; the smoke test publishes the generated demo draft, sees
      a reasonless edit refused, edits with a reason, reads the change log, republishes as v2 with
      the +1/−0/~0 diff, and renders the grid PDF, nurse-sheet PDF and xlsx headlessly)

### M13 — Day-of console ✅
- [x] "Today" screen: current and next shift, actual census entry, live ratio re-check
      (`core/dayof/staffing.ts`: `shiftsAround` on the wall-clock timeline — a night shift
      running at 03:00 is yesterday's slot — and `checkStaffing`, which swaps the actual census
      into the same `deriveDemand` the Demand page uses; `dayOf.today` IPC; Today page)
- [x] Report a call-off against an assignment (`call_off` now carries period/nurse/shift/date
      beside the assignment id with no FK, migration 0005 — a backfill replaces that row and the
      record must outlive it, as `schedule_change` does)
- [x] Ranked replacement finder: eligibility → cost → fairness debt → recency of last call
      (`core/dayof/replacements.ts` simulates every same-role nurse on the conflicts engine —
      straight time first, authorised overtime only when that is all that stands in the way —
      and orders lexicographically: pay tier, marginal cost, burden index, least-recently called;
      the excluded list names the rule for each nurse ruled out)
- [x] Call log with outcomes, feeding the fairness ledger (`call_attempt` per call; the backfill
      row is `source: 'callout'`, which `deriveCounters` books as a call-out covered on publish)
- [x] Backfills flow through the published-schedule change log (`dayOf.backfill` re-runs the
      finder inside `editSchedule` before writing, logs `removed` + `added` as `source: 'backfill'`
      with the absent nurse's call-off as the reason; uncovered/cancel audit before they write)
- [x] Verify: the replacement list excludes rest-noncompliant and uncredentialed nurses and
      orders straight-time before overtime before agency (`core/dayof/replacements.test.ts`;
      the smoke test reports a call-off on the published demo period, checks the ranked list is
      eligible-only and tier-ordered, backfills the top candidate and reads the change log)

### M14 — Packaging ✅
- [x] electron-builder config for Windows 11 (NSIS) and macOS (dmg, x64 + arm64)
      (`apps/desktop/electron-builder.yml`; `npm run dist` builds both mac dmgs, `npm run dist --
      --win --x64` cross-builds the NSIS installer from macOS with no wine; Electron pinned exact
      because electron-builder refuses a range; everything electron-vite bundles moved to
      devDependencies so the asar carries only `better-sqlite3-electron`, `drizzle-orm` and
      `@electron-toolkit/utils` — 23 MB → 8 MB. Since PR #6 `drizzle-orm` is bundled into the
      main process instead, so the `better-sqlite3` alias applies to it; the asar's runtime
      dependencies are `better-sqlite3-electron` and `@electron-toolkit/utils`) *Superseded:
      better-sqlite3 13 is Node-API, so the Electron copy, the postinstall swap, the alias and the
      host-binary restore are gone; see ARCHITECTURE › Packaging trade-offs.*
- [x] Native module rebuild for better-sqlite3 against the Electron ABI
      (`npmRebuild: false` — electron-builder's own rebuild recompiled the *hoisted* copy and broke
      `npm test`; `scripts/before-pack.mjs` fetches the prebuild for each *target* platform/arch
      through the same `rebuild-sqlite-for-electron.mjs` postinstall uses, and `scripts/dist.mjs`
      restores the host binary in a `finally` so `npm run dev` survives a dist run) *Superseded:
      better-sqlite3 13 is Node-API, so the Electron copy, the postinstall swap, the alias and the
      host-binary restore are gone; see ARCHITECTURE › Packaging trade-offs.*
- [x] Verify: install and launch the built artifact on macOS
      (both dmgs mounted, `ShiftNurse.app` copied out and booted via `npm run smoke:packaged` —
      arm64 passes the full smoke natively: migrations from `resources/`, native module, solver,
      publish, PDFs; x64 under Rosetta renders every screen and runs the solver but exceeds the
      smoke's 60 s budget under emulation — the budget is now 240 s, raised further in CI through
      `SHIFTNURSE_SMOKE_TIMEOUT_MS`)
- [x] Verify: install and launch the built artifact on Windows 11
      (the NSIS installer builds from macOS and carries the win32-x64 `.node`, but no Windows
      machine was available to install and launch it — needs real Windows 11 hardware.
      M16: the packaged app now boots and passes its full self-test on `windows-2022` in CI, run
      from outside the repo. The first real Windows 11 install (v0.1.0's first draft) crashed on
      launch — fixed in PR #6. Verified: the fixed installer installs and launches on a native
      Windows machine.)

### M15 — Selectable solvers ✅
Plan of record with checkable steps: [`docs/SOLVER_PLAN.md`](docs/SOLVER_PLAN.md). Three backends
behind the existing `Solver` seam, chosen per unit in Settings › Solver with a per-run override:
**Hybrid** (default — annealing with CP-SAT re-optimising small windows), **SA + LNS** (the current
engine plus the Ceschia/Guido/Schaerf block moves; the only one needing no native binary) and
**CP-SAT** (exact, with an optimality gap). Fallback: hybrid, then whichever of SA+LNS / CP-SAT
the benchmark ranks higher.
- [x] Phase 1 — solver registry, `solver_settings` table, IPC, Settings › Solver, Generate override
- [x] Phase 2 — SA + LNS: block-swap and multi-day reassign moves
- [x] Phase 3 — OR-Tools C++ runner, GitHub Actions build, per-target bundling, main-process client
- [x] Phase 4 — CP-SAT backend: pure encode/decode in core, an encoder for every registered rule
- [x] Phase 5 — Hybrid backend, `bench:solvers`, fallback order set from measured results
- [x] Phase 6 — CLAUDE.md, README, ARCHITECTURE, credits and bundled licences
- [x] Generate variations — a batch of 1–10 seeds held as candidates (not written until saved),
      time estimate per solver, candidates bar with grid preview, comparison against the draft,
      stale-input detection, the grid's schedule scored as a contender, "Generate more" with new
      seeds; verified by `api/solver.test.ts` and the smoke run's Generate UI step
- [x] Verify: every backend passes the property suite (no nurse-scope hard violation, same seed →
      identical schedule, locks preserved); Generate fills every floor on the demo with each;
      `smoke:packaged` green on mac with the runner bundled

### M16 — CI/CD and GitHub releases ✅
Plan of record with checkable steps: [`docs/CI_PLAN.md`](docs/CI_PLAN.md). CI (lint and typecheck
on Linux; tests on Linux, macOS and Windows) on every push and pull request, required before
merging into `main`; a `vX.Y.Z` tag builds and smoke-tests the mac arm64, mac x64 and Windows x64
installers natively on GitHub and attaches them to a **draft** release. Unsigned for now.
- [x] Phase 1 — `ci.yml`: lint, typecheck, tests on three OSes; Windows `tar` pin in the runner fetch
- [x] Phase 2 — `release.yml`: native builds + packaged smoke per platform, draft release with SHA256SUMS
- [x] Phase 3 — branch protection on `main`; first draft release `v0.1.0`
- [x] Phase 4 — README, CLAUDE.md, ARCHITECTURE
- [x] Verify: CI green on branch, PR and `main`; a failing PR is blocked; the `v0.1.0` draft carries
      three installers whose `SHA256SUMS` verify, and one installs and runs locally

### First-run setup
A fresh install used to seed a fictional 42-nurse unit into every real database. It now opens a
welcome screen: explore the demo, set up a bare unit manually, or follow the guided setup, whose
every step offers one-click starting points and can be skipped. Settings › Unit reopens the guide
and can start over (after a `pre-reset` backup).
- [x] Core: `setup/` — step order and `setupPhase`, shift/acuity/coverage presets, US federal
      holidays (test-first, hand-checked dates)
- [x] DB: `setup_state` (migration 0008), `repositories/setup.ts` — demo/unit starts refuse over an
      existing unit, idempotent audited presets
- [x] Main/IPC: `setup` resource, `units.update`, Start over via `resetDatabase`; no seeding at open
- [x] Renderer: setup gate, welcome screen, assisted guide embedding the Settings editors,
      Settings › Unit
- [x] Verify: `npm run check` green; smoke passes from an empty database (welcome → demo →
      dashboard, then the guide walked end to end)
- [ ] Verify by hand: a guided setup on a fresh `userData` applying every preset, quit and resume
      mid-guide, Generate fills the floors of a new period; Start over returns to the welcome
      screen and its `pre-reset` backup restores
- [x] Hand check: fresh userData → Guided setup → step 1 pick a state → Continue applies it with no
      dialog and 'Last applied' shows → walk to Summary → Open ShiftNurse; Settings › Unit › 'Open
      the setup guide' reopens on 'State and contract law'
- [x] Realistic demo (`seed/demo.ts`): a 28-bed med-surg unit sized from real staffing practice;
      the planted-problem dataset moved unchanged to `seed/scenarios.ts` (fingerprint of its
      output identical before and after) for tests, the benchmark, `npm run seed:scenarios` and a
      dev-only "Load test scenarios" welcome option
- [x] Verify: `demo.test.ts` — history legal under the rule engine, no ratio breach, every past
      shift priced within 6% of budget, Generate fills every floor of the draft; smoke passes on
      the new demo (hybrid and SA + LNS 0 unfilled)
- [x] A choice of demo units: the demo became a profile-driven engine; the welcome screen lists
      community med-surg, a VA San Francisco medicine-surgery ward (six 12s and an 8 a pay
      period with overtime over the pay period, LVNs, no ratio law, Title 38 premiums, federal
      holidays and pay calendar) and a California ICU
      (Title 22 1:2/1:1, ACLS for all, 12-hour alternative workweek)
- [x] Verify: `seed/demo/*.test.ts` — the shared realism checks on every unit (legal history,
      Generate fills every floor) plus each unit's own facts, Title 38 pay factors computed by
      hand; mutating the weekend premium or pay calendar fails them; smoke picks a unit from the
      list

### Leave by shift and paid leave hours ✅
Leave is booked against the shifts dated in it, as unit scheduling systems do, and paid leave
counts toward contracted hours — a nurse back from a paid week off is not "36 hours short".
- [x] Time-off rule: the night into leave's first morning counts only where a rule set makes a
      day off a whole calendar day (off by default), judged by the shift's end, not its night flag
- [x] Paid hours on leave requests (suggested as the shifts the nurse would have worked) and
      paid sick hours on call-offs (migration 0009); a "sick" leave type
- [x] Contracted-hours rule credits paid leave; the max-hours rule counts it toward overtime only
      when a contract says so, never toward the weekly cap — rule engine, solver model, CP-SAT,
      cost engine and compliance alerts all read the one credit
- [x] Demos: paid leave and sick pay, a removal check in the history scheduler, realistic
      per-diem pools; under-contract readings fell from 8–15% of nurse-pay-periods to under 5%
- [x] Verify: rule, parity (400 random rosters with leave, both settings), solver and model tests
      written first and mutation-checked; `npm run check`; `npm run bench:solvers` re-run —
      rankings unchanged; synthetic-24 identical; small-8's hybrid fills one more floor because
      the night before its nurse's leave is now available; the scenario row moves within its
      run-to-run noise (random UUIDs; the leave settings were checked to have no effect on it)

### Incompatible staff ✅
Managers keep some nurses off the floor together — a clash, an HR investigation — and the
problem is often a group of three or more, not a pair.
- [x] `IncompatibilityGroup` (members, `maxTogether`, reason, optional start/end dates);
      `incompatibility_group` + `incompatibility_member` (migration 0011); repository refuses a
      group of one, another unit's nurse, a cap that allows everyone, and any change without a
      reason (audited)
- [x] "Together" is by the hour (`schedule/overlap.ts`): a mid overlapping a day 12 counts, a
      night ending at 07:00 does not overlap the 07:00 day
- [x] Two rules: `incompatible-staff-cap` (soft: more members on at once than the cap) and
      `incompatible-staff-buffer` (hard: while members overlap, `minOutsideStaff` — default 2 —
      from outside the group on the floor every shared hour); the reason never appears in a
      violation
- [x] Solver prices both per person-hour over floor stretches (`SolverModel.stretches`), CP-SAT
      term for term; conflicts engine judges overlapping rosters, so backfill cards warn and
      exchanges block the same way the grid does
- [x] Roster › Kept apart (create/edit/remove with reason), groups on the nurse drawer;
      `minOutsideStaff` on Settings › Rules
- [x] Verify: rule, overlap, model cache-vs-rebuild, CP-SAT parity (hand-worked prices, random
      rosters, annealer schedules), backfill, repository and grid tests written first and
      mutation-checked; `npm run check`; `npm run smoke`. `bench:solvers` not re-run: with no
      groups every new term is zero and no rule list changes, so its inputs price identically

### M17 — Signed installers and updates (won't do, owner decision 2026-10-19)
Won't do, by owner decision (2026-10-19): builds stay unsigned and there is no self-update; the
"new version available" banner stays and must work. History: deferred 2026-10-03, when 1.0 shipped unsigned with install instructions (M18 › Phase 8);
the icon moves to M18. v0.1.0 ships unsigned: macOS users are told to run `xattr` and Windows
users to click past SmartScreen, and an installed copy has no way to learn that a fix exists — the
crash-on-launch fix in PR #6 reached nobody who had already installed the first draft. Signing and
self-update will not be started. The icon landed with M18 › Phase 8, and the "new version available"
banner ships (`main/updates.ts`), shown by an installed v0.1.0 for the published v0.2.0 (2026-12-18).
- Not doing: Apple Developer ID signing and notarisation, Windows Authenticode signing, and
  `electron-updater` (a "restart to update" prompt).
- [x] An app icon (`apps/desktop/build/icon.{icns,ico,png}`) — installers use Electron's default
      (drawn: `build/icon.png` from `scripts/make-icon.mjs`; tick once a packaged build shows it)
      (M18 Phase 8: all three committed; both mac apps carry the .icns, the Windows exe all seven
      .ico images)
- [x] An in-app "new version available" banner from GitHub's release list, newest vX.Y.Z app release (`main/updates.ts`;
      tick once a packaged v0.1.x has shown it for a published v0.1.y)
      (2026-12-18: an installed v0.1.0 showed "ShiftNurse 0.2.0 is available" once v0.2.0 was
      published, checked by the owner; a fresh v0.1.0 profile logged the same release)

Fuses and the release gate landed first (review-fix phase 19). The banner box was verified by hand
on 2026-12-18: v0.1.0 installed, v0.2.0 published.

### M18 — Release hardening ✅
The 2026-10-03 release audit: data safety, renderer correctness, maintainability, tests, the
manager's experience and the contract rules a real hospital would check first. One PR per phase.

**Phase 1 — Data safety and robustness**
- [x] Backups written to `.partial`, `quick_check`ed, then renamed; quit waits for one in flight
- [x] Restore refuses a damaged backup or one from a newer version; the restore is audited in the
      restored database
- [x] Backup trash moves and their audit rows succeed or fail together
- [x] The CP-SAT runner is killed on a failed start, a hung solve and a crashed worker
- [x] Hardening: CSP `object-src`/`base-uri`/`form-action`, redirect and frame navigation guards,
      permission check handler, smoke harness loaded only in a smoke run, xlsx control characters
- [x] Every patch goes through an allow-list (`updatePayRate`, conflict policy, solver settings)
- [x] Every IPC call's arguments are checked at runtime (`shared/schemas`, zod) before main runs it
- [x] Time off loaded for the period and its lookback only; Generate's freshness check recomputes
      the fingerprint only after a write
- [x] Verify: `npm run check` (1,283 tests); `npm run smoke`; `npm run dist` + `smoke:packaged`
      (mac arm64); SA + LNS output unchanged on fixed inputs (no core change in this phase)

**Phase 2 — Renderer correctness**
- [x] Configuration edits refresh every read model derived from them (`invalidateUnitDerived`);
      publish no longer refetches the whole app
- [x] A failed save always reaches the manager (toast for any mutation without an inline error)
- [x] Undo for grid edits (toast + Cmd/Ctrl-Z), published edits carrying an "Undo:" reason
- [x] `board.tsx` split into edit, generate and dialog hooks; shared `Modal`, `EditorShell`,
      `DateField`; instants formatted once
- [x] Verify: invalidation matrix and mounted-query tests, 17 undo tests (incl. concurrent edits),
      `npm run check` (1,386 tests), `npm run smoke`

**Phase 3 — The manager's experience**
- [x] Settings grouped (My unit, Contract & pay, Scheduling, Data) with links from where the
      question comes up; navigation in workflow order with a pending-requests badge
- [x] Generate says "options", not variations or seeds; unfilled shifts explained in words
- [x] Fairness lists the actual nights, weekends and holidays, with "Show on schedule"
- [x] Violation chips distinguishable without colour; 12px minimum on the grid at 1366×768
- [x] "Someone called off" as the first action on Today
- [x] Status banners collapsed into one row of pills so the grid has the screen at 1366×768
- [x] Verify: `npm run check` (1,416+ tests); `npm run smoke`; screenshots at 1366×768 (five nurse
      rows and the staffing footer visible, up from two or three)
- [x] Fit at small and scaled windows: Generate's summary in a wide dialog (Cost no longer cut
      off); the grid's per-shift headcount collapsed into one "Staffing" row (✓ / "N short", the
      breakdown a remembered click away); dialog button rows wrap, tables scroll sideways, pages
      lay out by content width (`@container`); Today's pay actions on the nurse's own row; minimum
      window 840×440 and clamped to the work area, slimmer nav below 1024px, a `short:` variant
      (≤ 640px tall) that drops subtitles and explanations, never actions or data
      (verified 2026-10-05: `npm run check` 2,050 tests; screenshots of every route at 840×440,
      910×480 (1366×768 at 150%), 1000×640, 1097×617 (1920×1080 at 175%) and 1366×768; smoke PASS
      at 910×480, 1097×617 and 1366×768)

**Phase 4 — Core maintainability**
- [x] Typed rule parameters (`paramsOf`/`requireParams`/`asParams`; no `as unknown as` params
      outside the one accessor) and violation details read through `detailNumber`/`detailString`,
      which refuse a missing value instead of reading it as zero
- [x] `SolverModel`'s fixed setup (shifts, work calendar, hours buckets, pay context, carried
      history) moved to `model-setup.ts`; shift types by map. The incremental pricing state stays
      in the class: splitting it further risks the hash-identical guarantee for little gain
- [x] Soft-rule pricing parity test between the rule engine and `SolverModel` (every natively
      soft rule accounted for)
- [x] `dayNumber` refuses a malformed date; memo caches bounded; `defaultRuleSet` takes its clock
- [x] Conflicts analysis: fairness scored by `FairnessEvaluator` (bit-identical to
      `scoreFairness`), a fix priced against the state it came from, indexes instead of `.find`
      in loops — 2.5 s → ~640 ms on the scenario period; auto-resolve applies independent fixes
      per analysis (minutes → seconds). Target was < 500 ms: the rest is one full `ScheduleView`
      per simulated fix, which needs a copy-on-write view (follow-up below)
- [x] Follow-up: copy-on-write `ScheduleView` for simulated fixes, to reach < 500 ms (M44 phase 5:
      `ScheduleView.derive` landed, 1.17 s → ~505 ms median, output hash unchanged; the rest is
      fairness scoring in `burden.ts`, shared with `scoreFairness`)
      → ~420 ms median from ~510 ms (2026-12-17), output hash unchanged: `FairnessEvaluator`
      remembers a version's scores by each nurse's interim, since an analysis asks ~2,700 times
      about ~110 versions; `burden.ts` and the solvers untouched
- [x] Named core exports (243, from ~470); conflicts engine indexes and `resolve.ts` split into
      candidates and scoring; shared audited update in `packages/db`
- [x] Verify: SA + LNS output hashes unchanged on fixed inputs after every solver-touching change;
      deterministic conflicts fixture hash unchanged; `bench:solvers` re-run

**Phase 5 — Tests**
- [x] Renderer harness (fake bridge) and dialog tests: decide, publish, generate/save, call-off,
      new period, rules, assisted setup
- [x] IPC channel-table test; DST and leap-day solver/cost/fairness tests; leave and day-of API
      cases; property tests (diff, exchange, locks, dates, overtime)
- [x] Coverage run passes first time; CP-SAT suites required on one CI leg; desktop main ≥ 70%
      (measured 2026-10-04: main 77.1% lines, renderer 47.8% and now in the table, core 96.1%,
      db 91.5%; the in-app smoke driver is excluded, Electron bootstrap is left to smoke)
- [x] Smoke: generate→save, leave with cover, undo, call-off button, settings groups

**Phase 6 — Contract rules for 1.0**
- [x] A charge nurse without patients does not count toward the ratio (`chargeNurseTakesPatients`)
- [x] Break relief so ratios hold at all times (`breakMinutesPerNurse`)
- [x] California overtime: daily by workday, banded 1.5×/2×, seventh day
- [x] No mandatory overtime: volunteer records and the `no-mandatory-overtime` rule
- [x] Weekend pattern rule (every other weekend, weekends per period)
- [x] Credential expiry day judged the same everywhere; 30-day look-ahead; the Dashboard's
      next-steps count agrees with its "Credentials expiring" tile (1 vs 9 on the demo)
- [x] Posting lead time; jurisdiction presets (CA, OR, NY, WA, MA) with citations checked
      against the statute text (2026-10-04)
- [x] Stated limits: what 1.0 does not enforce, in the app and the README
      (verified 2026-10-04: `npm run check` 1,771 tests, smoke PASS; SA + LNS output unchanged on
      the fixed fixtures; the new rules ship off. The plan's "rank unvolunteered overtime last"
      became "volunteers first within the overtime tier": a phoned nurse who says yes is not
      mandated. Found on the way: `weekendKey` filed an 'overlaps' Friday night under the
      weekend before.)

*(There is no Phase 7; the numbering is kept so references to "M18 › Phase 8" stay valid.)*

**Phase 8 — Distribution without signing**
- [x] App icon in the dmg and installer
- [x] Install instructions for unsigned builds; checksums in the release
      (verified 2026-10-04: `iconutil` decodes every size of the .icns; `npm run dist` mac and
      Windows; `smoke:packaged` PASS. README › Installing and the release notes give macOS 15's
      Privacy & Security › Open Anyway route, which replaced Control-click › Open, and SmartScreen's;
      the release page lists each installer's SHA-256. No screenshots: the Gatekeeper and
      SmartScreen prompts only appear on a quarantined download, so they wait for the next
      release's first install.)

### M19–M26 — Union and HR features (after 1.0)
Each is a milestone of its own: core algorithm and rules test-first, then entity, IPC and UI.
- [x] M19 Seniority leave bidding (bid rounds awarded in seniority order, every denial reasoned)
- [x] M20 Low-census cancellation order (policy tiers, rotation from cancellation history, Today flow)
- [x] M21 Float pool and multi-unit staff (other-unit shifts as busy time, float members on the roster;
      float rotation is a stated limit)
- [x] M22 Leave balances and FMLA (balances entered from payroll, certifications, balance and FMLA
      warnings; accrual from hours worked is a stated limit)
- [x] M23 Pay realism (missed-break premium, reporting-time pay, call-back with a minimum; on-call pay
      was already priced)
- [x] M24 Pooled licensed-nurse ratios with a minimum RN share
- [x] M25 Preceptor pairing rule
- [x] M26 Grievance export of the audit trail (kept-apart groups and FMLA certifications excluded)
      (verified 2026-10-05: `npm run check` 2,043 tests, smoke PASS; each core written test-first and
      mutation-checked; SA + LNS output on the fixed fixtures unchanged, as the new rules and
      settings are absent there)

### M27–M32 — Law, contracts and a realistic VA demo (after 1.0)

A 2026-10-05 review of federal and state nurse-scheduling law, nursing union contracts and the
VA's own rules (38 U.S.C. §§7453, 7456, 7456A, 7459; the VA–NNU 2023 Master Agreement; VHA
Directive 1351) against what a unit can configure. One PR per milestone.

- [x] M27 Title 38 rules and a federal preset: a cap on required hours in the
      `no-mandatory-overtime` rule (38 U.S.C. §7459(a): 40 a week, 24 on the weekend plan), night and
      evening differentials earned by clock time (§7453(b): whole tour at 4 hours in 6 pm–6 am),
      and a `US-VA` preset that applies no state law
      (verified 2026-10-05: `npm run check` lint and typecheck clean, 2,090 tests passed — the two
      real-runner CP-SAT tests timed out under full-suite load and pass alone; smoke PASS)
- [x] M28 A realistic SF VA demo: the `US-VA` preset, the clock-time night differential, NFFE
      Local 1 as the union, and seeded FMLA, balances, volunteers, preceptors, floats and a VA bid round
      (11h rest and two weekends off in four; overtime past the scheduled tour waits on M31
      holdovers) (verified 2026-10-05: `npm run check` 2,105 tests passed, 2 skipped; the VA
      history passes every demo check seeded on eight dates across 2026–27; the community and ICU
      demos' data unchanged, table by table)
- [x] M29 Leave model: VA and state leave types, a hire date apart from seniority, FMLA by
      regime (Title I / Title 5) and leave-year method, accrual with carryover caps
      (a unit `leavePolicy` set under Settings › Leave or by the `US-VA` and `CA` presets; balances
      projected from payroll's figure to the request's first day; VA ceilings checked against the
      VA's Title 38 leave fact sheet and 5 C.F.R. § 630.1203) (verified 2026-10-06: `npm run check`
      lint and typecheck clean, 2,212 tests passed, 2 skipped; smoke PASS; the community and ICU
      demos' tables byte-identical before and after)
- [x] M30 Contract rules: tour rotation limits, rest waivers, overtime rosters, float rotation,
      per-diem commitments, holiday priority, consent to change a posted shift, hard accommodations
      (one migration, 0028; a waiver excuses one turnaround keyed on the later shift; tours named by
      start time, the rule soft and off by default and not priced by Generate while soft; overtime
      rosters and consent are unit choices; the per-diem commitment is a pre-publish alert; holiday
      priority is advice on the Requests screen) (verified 2026-10-06: `npm run check` lint and
      typecheck clean, 2,421 tests passed, 2 skipped; smoke PASS; seeds untouched)
- [x] M31 Holdovers: worked time past a shift's end, mandated or volunteered, recorded on Today
      for a published shift (migration 0029); rest, hour caps, overtime and pay count it, the
      contract comparison does not. A `max-hours-in-24` rule (16 in 24, hard, off by default,
      encoded for CP-SAT), §7459(a)'s consecutive limit on required hours (8, or 12 on a compressed
      tour) in `no-mandatory-overtime` and the `US-VA` preset, and overtime bases past the scheduled
      tour and after consecutive hours (§7453(e)); the VA demo prices overtime past the tour and
      seeds volunteered holdovers. Oregon's and Massachusetts' caps go into their presets with M32
      (verified 2026-10-06: `npm run check` lint and typecheck clean, 2,518 tests passed, 2 skipped;
      the one failure, the VA demo's "keep them apart" Generate test, timed out at 80s under
      full-suite load and passes alone in 14s, as before the change; smoke PASS; the community and
      ICU demos' tables identical before and after)
- [x] M32 More state presets: IL, CT, MN, NJ, ME, PA, NH, RI, WV, AK and TX, each read against
      the statute (CT is § 19a-490l, NH RSA 275:67, Oregon's overtime law now ORS 441.770); the
      full Title 22 table and Oregon's ORS 441.765 table by unit kind; a `long-stretch` rule
      (hard, off by default, CP-SAT encoded) for caps on consecutive hours and the rest owed after
      a long stretch (MA 16 then 8, WV, PA, AK, and required-only in IL, ME, NH), and limits even
      an emergency does not lift on `no-mandatory-overtime` (IL 4 hours past the shift, RI 12
      consecutive). Oregon's CNA limit (ORS 441.768) caps one aide's assignment rather than
      requiring aides, so it is stated in the summary, not set as a ratio; labor and delivery
      and postpartum ratios turn on the patient and are left to acuity tiers
      (verified 2026-10-06: `npm run check` lint and typecheck clean, 2,590 tests passed, 2
      skipped; smoke PASS; the encoder agrees with the rule engine on 400 random rosters)

### M33–M41 — Law and contract audit fixes (after 1.0)

A 2026-10-06 re-audit of what M27–M32 produced, read against the primary texts rather than the
summaries (38 U.S.C. §§ 7453, 7456, 7456A, 7459; the VA–NNU 2023 Master Agreement Arts. 10 and
12–14; Cal. Code Regs. tit. 22 § 70217; IWC Wage Order 5; Cal. Lab. Code §§ 246 and 510; UC–CNA
Art. 14). One PR per milestone; the documentation update that records them has no box of its own.

- [x] M33 Correctness defects: every state preset reaches IPC (the schema enumerates
      `JURISDICTION_IDS` instead of a hand-kept list), the California ICU demo prices hours past 12
      at 2×, the demo engine applies the jurisdiction after the profile's overtime rules, and
      stale solver comments are corrected (verified 2026-10-06: `npm run check` 2,587 passed, 4
      tests that timed out under full-suite load pass alone; smoke PASS)
- [x] M34 Pay model for California and UC: no pyramiding of overtime (Lab. Code § 510; UC–CNA
      Art. 14 § M; 2025–2030: § L.2.c.1), `beyond_scheduled_days` overtime at 2× (Wage Order 5 § 3(B)(8)), additive
      premium stacking (UC–CNA Art. 14 § N; 2025–2030: § M) and a minimum overtime increment (38 U.S.C.
      § 7453(e)(2)); migration 0030 (verified 2026-10-06: `npm run check` 2,627 passed; smoke PASS)
- [x] M35 Presets apply what the app can do: apply-time options (the VA's compressed tour,
      California's alternative workweek), the VA contract's rules and § 7453 premiums, and
      `protectedRuleChanges`, which requires a stated reason to loosen a ratio or a rule the
      unit's preset enables; both California demos now run on the CA preset (verified 2026-10-06:
      `npm run check` 2,668 passed; smoke PASS). V4: the NFFE Local 1 agreement could not be
      retrieved, so the VA's values cite the VA–NNU agreement instead
- [x] M36 Weekends and competing requests: `maxWeekendsPer4Weeks` on `weekend-pattern`, the
      `days-off-together` rule (VA–NNU Art. 13 § 2.D.3), the `weekends_off_per_year` alert
      (migration 0031) and `competingRequestPriority` advice on competing time-off conflicts
      (verified 2026-10-06: `npm run check` 2,700 passed, 5 tests that timed out under
      full-suite load pass alone; smoke PASS)
- [x] M37 Feasibility and publish safety: a CP-SAT run made infeasible by a locked shift falls
      back to SA + LNS and names the locked breaches, and the overtime alert is priced from the
      unit's own overtime rules (verified 2026-10-06: `npm run check` 2,724 passed; smoke PASS)
- [x] M38 The 72/80 and Baylor schedules (38 U.S.C. § 7456A and § 7456): `Nurse.scheduleKind`
      (migration 0032), overtime rules scoped by kind and to tour days, the hard
      `schedule-kind-tours` rule with its CP-SAT encoder, Baylor tours without § 7453 premiums
      and exempt from weekend and holiday rotation, the 24-hour Baylor mandatory-overtime cap,
      leave charged 10 for 9 on 72/80, the VA preset's per-plan rules and three plan nurses in
      the VA demo (verified 2026-10-06: `npm run check` 2,815 passed; smoke PASS)
- [x] M39 Audit follow-ups: the two-of-four weekend quota made real (a 28-day lookback tail
      everywhere, `PRIOR_ASSIGNMENT_LOOKBACK_DAYS`, and the demo engine on the rule's own
      `weekendBreaches`), Baylor pay per 38 U.S.C. § 7456(b)(3) (premiums on an extra tour, the
      `weekend` overtime basis, tour days by calendar, no pyramiding on the 72/80 weekly rule),
      the `holiday_appetite` preference with `holidayWorkPriority` (VA–NNU Art. 10 § 4.D.6;
      migration 0035), the VA preset's contract provenance and `ownContract` option
      (`Unit.jurisdictionChoices`, migration 0033), the `consecutive_shift` differential (UC–CNA
      Art. 14 § I.3; 2025–2030: § G.3; migration 0034), California sick-leave use cap, front-loading and PDL,
      `tour-rotation`'s `exemptAfterYearsOfService` (UC–CNA Art. 14 § P.1.a; 2025–2030: § O.1.a), the roster CSV's
      `scheduled_days_per_week`, and the vitest `unit` / `solver-heavy` projects (verified
      2026-10-07: `npm run check` 2,920 passed, 2 skipped, 264 files; smoke PASS)
- [x] M40 VA pay by statute (38 U.S.C. § 7453): `PaySettings.holidayPayCoversOvertime` (migration
      0036) and the US-VA preset's additive stacking, two-hour call-back, holiday pay in place
      of overtime, `overlaps` weekend and 15% on-call differential, threaded through the db, IPC,
      Settings › Pay and the VA demo (verified 2026-10-07: `npm run check` lint and typecheck
      clean, 2,939 tests passed, 2 skipped, 264 files; smoke PASS; the reseeded VA demo holds four
      differentials, additive pay settings and an `overlaps` weekend)
- [x] M41 California hours in 24 and audit docs: `no-mandatory-overtime` gains
      `maxRequiredHoursIn24` and `emergencyMaxHoursIn24` (Wage Order 5 § 3(B)(9)–(11)), the CA
      preset's alternative workweek sets 12 and 16 and the 24-then-8-off rest, critical-care unit
      aliases (CCU, MICU, SICU, CVICU, neuro, trauma, PICU) reach Title 22's 1:2, and the README
      records the audit's remaining limits (verified 2026-10-07: `npm run check` lint and
      typecheck clean, 2,949 tests passed, 2 skipped, 264 files, plus the nurse-isolation test
      added after it, 50 of 50 in its file)

### M42 — Setup guide: state law first, unit/leave/requests steps (after 1.0)

The guide grows from eight steps to twelve: state and contract law (moved out of the Acuity step
and now first; manual setup still starts as an empty unit), shift types, coverage, acuity,
holidays, rules, pay, unit policies, leave, requests and generation (including the solver), roster
and the summary.

- [x] Guide: the twelve steps in that order, the state-law preset applied by Continue through the
      preset registry, `UnitPoliciesForm` shared with Settings › Unit
- [x] Verify: the hand check under First-run setup above (fresh `userData` → state → Summary →
      reopen on 'State and contract law')

### M43 — 2026-10-16 in-depth review fixes ✅

The 2026-10-16 in-depth code review (`reports/ShiftNurse in depth code review.md`): 383 findings in
24 phases, one PR per phase; plan of record outside the repo.

- [x] Phase 1 — Test and boundary guardrails: TZ-pinned DST tests, core purity lint,
      IPC table exhaustiveness, hook fixes, solver test hang guards (verify: npm run check; smoke)
- [x] Phase 2 — Rule geometry: night runs by tour (D1), whole-timeline overlap/rest/tour change,
      CP-SAT exact rest pairs, elsewhere off the floor, days-off-together crediting (D5), bridged
      long stretches (D4), holdover into next shift refused (verify: npm run check; smoke; bench
      re-run)
- [x] Phase 3 — Rule hours, OT authorisation, charge; violation amount and complete ids (verify:
      npm run check; smoke; SA + LNS hash unchanged on synthetic-24)
- [x] Phase 4 — Solver soundness: identity gate, final-state decode, typed CP-SAT errors, convex
      shortfall (D10), same-day retype move, bench re-run (verify: npm run check; smoke;
      bench:solvers)
- [x] Phase 5 — Periods, assignments, time-off lifecycle, publish path: one publish path, archive
      with reason, placeable shifts, overlap-aware tail, time-off transition table, D31
      night-before lift, republish ledger reconciliation, holdover-safe moves (verify: npm run
      check; smoke)
- [x] Phase 6 — Audit identity and referenced-config deletes: holdover/orientation/holiday-work
      entries reach the nurse record, tier and recorded-holiday deletes refused, ledger re-import
      keeps replaced rows, audit-after-write, audited backup pruning, record completeness test
      (verify: npm run check; smoke)
- [x] Phase 7 — Main re-judges every decision: one shared rule context for grid/Generate/conflicts,
      conflicts resolved by id, publish over rule breaks needs a counted reason, leave covers judged
      together, Today clock and roster, worked hours from published shifts and PDL per pregnancy
      (D14), reporting-time pay only when late (D13), exchange checked on entry, IPC input bounds,
      refusals in words (verify: npm run check; smoke)
- [x] Phase 8 — Float seam: one membership predicate (`nurseWorksOnUnit`), floats' own records
      reach Generate/grid/cost/alerts (`perNurseRecordsFor`), floated shifts kept and off the floor
      (D20), floats go home first on low census (D21) (verify: npm run check; smoke)
- [x] Phase 9 — Renderer foundations: dialog focus return, cache roots and refresh helpers,
      field helpers, AA contrast tokens, home unit by id (verify: npm run check; smoke)
- [x] Phase 10 — Renderer: setup guide guards unsaved edits, one shared period choice, Requests
      close date / coverage / decide dialog, leave across two periods, Today refresh and cards,
      tierless census, budget removal, honest loading states (verify: npm run check; smoke)
- [x] Phase 11 — Renderer: schedule grid and dialogs; deactivation lifts drafts and refuses on
      posted shifts, leavers' rows marked, licensed pool in Staffing, pay-period hours from main
      (verify: npm run check; smoke)
- [x] Phase 12 — Rule parameter validation and jurisdiction presets: unusable settings refused
      at save and at judging, presets tighten booleans, loosening a law's figure needs a reason,
      CA sick caps in hours or days, OR/AK preset corrections, nested 8s in the "both" pattern
      (verify: npm run check; smoke; seed:demo and seed:scenarios succeed)
- [x] Phase 13 — Conflicts engine: worsened breaches, cross-day moves, authorised OT outside the
      FTE ceiling, unpriced ranked pessimistically (verify: npm run check; smoke)
- [x] Phase 14 — Day-of, leave and bidding: removal safety, one pickup planner, one seniority
      order, bid round lifecycle (D32), accrual timing (D12), alert windows (verify: npm run
      check; smoke)
- [x] Phase 15 — Renderer: Settings screens (HPPD first target, differential validation,
      coverage drafts and fillWeek, blank-safe fields, EditorShell save bars, destructive-action
      dialogs, Settings component tests) (verify: npm run check; smoke)
- [x] Phase 16 — Renderer: Roster editors and import (drawer keyed by nurse, preferences load
      guard, one-transaction new credential, confirmed revoke, accommodation basis kept, preceptor
      eligibility, CSV import plan with opt-in reactivation) (verify: npm run check; smoke)
- [x] Phase 17 — Database validation sweep: cancelled call-offs credit no sick pay, natural keys
      for coverage floors and pay rates (repairing migrations), cost/census/leave/day-of-pay writers
      validate, validation triggers and nurse-history delete guard, absent-key mappers, multi-write
      functions take ShiftNurseTx, DB tests that can fail (verify: npm run check)
- [x] Phase 18 — Desktop main robustness: quit guard, crash/hang handling, all-or-relaunch
      restore, runner stop/pid/kill, PDF from temp file, unit paper size (verify: npm run check;
      smoke; owner macOS quit check)
- [x] Phase 19 — Release and CI hardening: gated release tags + ancestry, wider packaging dry run
      and dev smoke in CI, shipped-dependency audit, Electron Fuses, Windows CP-SAT required,
      notices, data-folder warning and IT guide (verify: npm run check; smoke; dist +
      smoke:packaged mac arm64; PR release dry run on 3 targets; cpsat-runner workflow green)
- [x] Phase 20 — fairness model: exposure-normalised, age-decayed history (D15); one counter
      definition shared by ledger and both solvers (verify: npm run check; smoke; bench re-run)
- [x] Phase 21 — Pay model: weekly regular rate, week-boundary split, FLSA crediting, DST hours for
      pay and statutory caps, holiday attribution (verify: npm run check; smoke; bench)
- [x] Phase 22 — configuration versioning: shift-type lock and duplicate, ratio reasons, pay
      snapshots, holiday re-dating, draft rule versions, history triggers (M-37 M-38 M-34 L-48
      P2-10; verify: npm run check; smoke)
- [x] Phase 23 — seeds through app paths: demo ledger via publish, dated history, SB 525 CNA
      floor, scenario audited (M-49 M-50 M-51 L-70…L-75 L-77 N-39 N-40 T-15; verify: npm run
      check; smoke)
- [x] Phase 24 — Docs sweep and CHANGELOG: docs match the code, CHANGELOG back-filled from v0.1.0
      and the review's changes written for managers (verify: npm run check; milestone line; link
      check)

Deferred items and owner decisions (not boxes):

- INRC-II pattern terms and pricing the soft rules Generate ignored while soft: done in M44
  phase 8 (`complete-weekends` and `short-work-runs` added; the pattern rules priced while soft;
  everything ships off by default, see `docs/pattern-terms-bench.md`).
- On-call caps and call-back rest (L-18): done in M44 phase 9 (`on-call-limit`, off by default
  with no invented numbers; timed call-backs count toward hours, rest optional).
- Signed installers and self-update: M17, won't do (owner decision 2026-10-19).
- Encryption at rest for HR text: deferred with no date, because an unsigned app cannot keep a key
  in the system keychain without prompting on every update; full-disk encryption is the
  protection (see README › What data ShiftNurse stores).

### M44 — Deferred decisions and stated gaps (2026-10-19) ✅

Owner decisions of 2026-10-19: M17 signing and self-update is won't do (builds stay unsigned; the
"new version available" banner stays and must work); encryption at rest stays deferred with no
date, with full-disk encryption as the protection; the Windows installer stays per-user by design.
The plan researched and planned every deferred or decision-gated item and every gap the README
states, in 15 phases, one PR per phase.

- [x] Phase 1 — Release hygiene: update banner, docs, attestations
- [x] Phase 2 — Repository tidy-ups + limits tripwire
- [x] Phase 3 — Float staff only inside their membership dates
- [x] Phase 4 — Demand rules as they were on each past date
- [x] Phase 5 — Conflicts analysis speed (copy-on-write ScheduleView)
- [x] Phase 6 — A ledger row for every available home nurse
- [x] Phase 7 — Weekly hours split by the clock
- [x] Phase 8 — Pattern terms and soft-rule prices
- [x] Phase 9 — On-call caps and timed call-backs
- [x] Phase 10 — Pay: spring-forward, break premium, rest premium, consecutive tiers, UC–CNA re-check
- [x] Phase 11 — Comp time earned
- [x] Phase 12 — In-lieu-of holidays
- [x] Phase 13 — Oregon CNA cap (ratio by tour)
- [x] Phase 14 — Title 22 staffing record
- [x] Phase 15 — Close-out

### Backlog

Open items from the early-October 2026 improvement review (`review-the-project-to-calm-minsky`),
triaged at M44 close-out, and known gaps M44's phases left; not scheduled.

- Old review (2026-10) P3.3: removing an assignment still finds it with a linear `indexOf` + `splice` in `spliceOut` (`packages/core/src/solver/model.ts`, used on `unlocked`, `byNurse` and `byShift`); use an index map with swap-remove for `unlocked`, measured with `npm run bench:solvers`.
- Old review (2026-10) P3.6: `resolvePayRate` (`packages/core/src/cost/rates.ts`) filters every pay rate on each call from `cost/cost.ts` and `cost/events.ts`; index the rates by nurse and by role once per cost context.
- Old review (2026-10) P3.7: `pendingOn` in `packages/core/src/conflicts/engine.ts` scans all time off for every nurse and date; group the pending requests by nurse once in the constructor.
- Old review (2026-10) P4.3: the date+shift key is still written four separate ways (`acuity/demand.ts`, `schedule/view.ts`, `publish/diff.ts`, `conflicts/engine.ts`); move it into one `packages/core/src/domain/keys.ts` helper.
- Old review (2026-10) P4.3: `ObjectiveWeights` still lives in `packages/core/src/solver/types.ts`, so `conflicts/types.ts`, `candidates.ts` and `resolution-score.ts` import from the solver; move the weights to a neutral module.
- M44 phase 9 (#122): timed call-backs count in the rules and solvers, but the shift-exchange preview (`overtimeHoursAround` in `packages/core/src/rules/hours-rules.ts`, called from `exchange/evaluate.ts`) and the compliance alerts (`windowHours`, called from `publish/compliance.ts`) are not given the call-backs and ignore them; pass them through the rule context.
- M44 phase 10 (#123): `SolveCostInput` (`packages/core/src/solver/types.ts`) lacks the spring-forward-as-scheduled and break-premium-rate pay settings, so conflict and resolution cost deltas price the spring-forward night as worked and breaks at base; carry both settings.

---

## Verification

- `npm test` — core rule, acuity, fairness, cost and solver suites, including property tests.
- `npm run dev` — Electron boots on the first-run welcome screen; "Explore the demo" loads the sample unit.
- End-to-end manual pass:
  1. Enter a high-acuity census → derived demand rises above the coverage floor.
  2. Generate a 6-week period → zero hard violations, everyone within FTE tolerance,
     projected cost shown against budget.
  3. Over-approve PTO on one weekend → ranked resolutions with coverage, fairness and
     dollar deltas → apply one.
  4. Drag a shift to break minimum rest, and another to breach ratio → both flag immediately.
  5. Record a 1:1 swap that breaks rest → refused with the rule named. Record a legal one →
     approved, with fairness before/after shown.
  6. Publish → PDF grid, per-nurse sheets, CSV export, change log, audit entries.
  7. Report a call-off on the Today screen → ranked, eligible-only replacement list.
  8. Expire a credential inside the period → compliance alert names affected assignments.
- Determinism: re-run Generate on unchanged inputs → identical schedule.
- `npm run dist` on macOS and Windows 11; install and launch each artifact.

---

## Keeping this file current

Tick a box when the work lands and its verification step passes, not when the code is
written. The plan of record lives here.
