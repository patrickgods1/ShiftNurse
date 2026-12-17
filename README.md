# ShiftNurse

[![ci](https://github.com/patrickgods1/ShiftNurse/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickgods1/ShiftNurse/actions/workflows/ci.yml)
[![release](https://github.com/patrickgods1/ShiftNurse/actions/workflows/release.yml/badge.svg)](https://github.com/patrickgods1/ShiftNurse/actions/workflows/release.yml)

A local desktop app (Electron, Windows 10/11 and macOS) that builds nurse unit schedules. It
generates a union/contract-compliant schedule for a scheduling period, scores the result for
fairness across the team, prices it, and — when demand can't be met — presents ranked
resolution options instead of an error.

A nurse manager today builds unit schedules by hand against union/contract rules: slow,
error-prone work where a mistake becomes a grievance. ShiftNurse automates the generation,
lets the manager override it with live rule validation, and handles the downstream lifecycle
(fairness scoring, cost pricing, time-off/exchange conflicts, day-of call-offs, publish +
audit trail) that a schedule goes through in a real unit.

**v1 is manager-only.** Nurses do not log in — every request (time off, shift exchange,
pickup) is modelled as *a request with a submitter and a decider*, with v1 always setting
`enteredBy: 'manager'`. That seam is deliberate: nurse self-service later becomes an intake
surface on the same data model, not a rewrite.

**Status:** pre-1.0. Milestones M1–M16 and M19–M44 are complete, with installers verified on
macOS and on native Windows. M18 (release hardening) has one follow-up open. Signed installers
and self-update (M17) will not be done: builds stay unsigned by owner decision (2026-10-19).

See [ROADMAP.md](ROADMAP.md) for the full plan of record (locked-in decisions, milestone
detail, verification steps) and [CLAUDE.md](CLAUDE.md) for the conventions and invariants
this codebase is held to. [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) is the practical "how do I build/run/ship it" guide;
[ARCHITECTURE.md](ARCHITECTURE.md) covers the "why is it built this way."

## Features

- **Schedule generation** — three selectable solvers produce a full-period schedule under hard
  union/contract rules: **Hybrid** (the default: simulated annealing with Google OR-Tools'
  CP-SAT re-optimising the hardest few days exactly), **SA + LNS** (pure TypeScript, always
  available) and **CP-SAT** over the whole period. Settings › Generate picks the unit's default;
  the Generate dialog can override it for one run. See [docs/solver-bench.md](docs/solver-bench.md)
  for how they compare. Generate produces up to ten variations at once (with an estimate of how
  long they take on this machine); page through them, preview any on the grid with its changes
  outlined, compare them side by side with the current draft on staffing, rule breaks, fairness,
  preferences, overtime and cost, and save the one to keep — nothing changes until you do.
  **Generate more** carries on with new seeds (variations 4–6 after 1–3), and the schedule already
  on the grid is scored alongside, so a batch that cannot beat it says so. A
  manual drag-and-drop grid with live violation badges handles edits afterward.
- **Rule engine** — rest periods, days off after nights, consecutive-shift limits, contracted
  hours/FTE (a shortfall is advice; approved paid leave is credited in whole shifts), credential
  and skill coverage, patient-ratio compliance. Rules are data plus a small evaluator, so a
  new contract clause is a new rule, not new solver code.
- **Incompatible staff** — Roster › Kept apart groups two or more nurses who should not work
  the same hours, with how many of them may overlap at once and optional dates. Judged by the
  hours actually shared (a mid shift overlapping a day shift counts). Generate avoids pairing
  them; the grid warns when they are; and whenever they do overlap, a rule-set minimum of staff
  from outside the group (default 2) must be on with them. Every change is audited with a
  reason, which never appears on the schedule or in exports.
- **Acuity-driven demand** — coverage floors, acuity tiers/ratios/HPPD, a same-weekday
  moving-average forecaster with seasonal index and back-test, and a census grid.
- **Title 22 staffing record** — on the Demand page, "Staffing record (Title 22)…" exports a CSV
  or PDF of what 22 CCR § 70217(c) asks a hospital to document: for each day and shift, the
  required staff, the staff who actually worked, the variance (actual minus required) and the
  census it was judged by (actual, forecast or floor only), by role (RN, LPN, CNA, and the pooled
  licensed line where a licensed ratio governs). It covers dates a published or archived schedule
  holds, up to today; a nurse floated to another unit or whose call-off is open or uncovered is not
  counted as worked. The regulation asks for the records to be kept for at least one year: export
  the period when it ends and keep the file. ShiftNurse never deletes published history.
- **Fairness scoring** — per-nurse and unit-wide distribution of nights, weekends, holidays,
  on-call and denied requests, weighted by seniority, with trend history. A nurse available all period with no
  shifts is booked as zero burden, so she is first in line next time.
- **Cost & pricing** — pay rates, shift differentials, overtime rules, budget-vs-actual and
  overtime-concentration reporting, and a running cost strip while editing the grid. Weekly
  hours count each hour in the work week it was worked, as payroll pays it: a night that crosses
  the week's start is split there. Settings › Rules › Weekly hour cap › "Work week starts at"
  sets the time the week begins (29 CFR 778.105); set it to payroll's, often the shift change
  nearest midnight (Saturday 19:00), so no night is split. The same time starts an 8/80 pay
  period. The rule, Generate, pay and the overtime alerts all read it. "Night nurses' work week
  starts on/at" gives nurses whose permanent tour is nights a week of their own (Providence
  Portland–ONA Art. 7.A); each nurse is on one week, chosen by her tour, and left empty everyone
  is on the unit's. Comp time in place of overtime pay is for public employers only (29 U.S.C.
  § 207(o)): switch it on under Settings › Pay, record each nurse's election under Roster ›
  nurse › Leave, and once a published schedule is over, bank it from the Dashboard's cost panel,
  which credits the nurses' comp balances (overtime past the cap stays paid). Banked credits are
  final; a wrong figure is corrected by entering payroll's comp balance.
- **Time off, conflicts & exchanges** — a conflict-detection engine simulates every request
  against the schedule, ranks resolution options, supports policy-driven auto-resolve with an
  audit trail, and evaluates 1:1 trades and giveaways for hard-rule and fairness impact.
  Leave is booked against the shifts dated in it (a nurse off on the 7th can still work the
  night of the 6th), and paid leave — PTO, paid sick calls, bereavement, paid education —
  counts toward contracted hours, not toward overtime unless a contract says so.
- **Publish lifecycle** — versioned publishes, a reasoned post-publish change log, compliance
  alerts, PDF/CSV/xlsx export, and scheduled backups via SQLite's online backup API.
- **Day-of console** — call-off handling with a ranked replacement finder and live
  re-staffing check against the current census.
- **CSV import/export** for roster and history data (a roster re-import leaves a column the
  file lacks alone and reactivates no one unasked), and a realistic demo unit to explore
  from the first-launch welcome screen.

See [docs/FEATURES.md](docs/FEATURES.md) for these in more detail, and for what the state law presets set.

## What ShiftNurse does not enforce yet

These are yours to do by hand until the app handles them (the same list is in Settings › About):

- Some state limits stay with you: Oregon's CNA cap limits each aide's own patients; ShiftNurse checks it only when your CNAs together take every patient (Settings › Unit › State law); labor and delivery and postpartum ratios, which turn on the patient (set them as acuity-tier ratios); and the emergencies that lift West Virginia's 16 hours in 24, which here holds until you switch "Most hours in any 24" off.
- Oregon's staffing-plan deviations: record and justify any departure from the unit's staffing plan yourself.
- Leave accrual is projected from the last payroll figure under Settings › Leave: part-time accrual counts hours worked, not other paid hours, so re-enter payroll's figures now and then.
- Military leave (120 hours a fiscal year), court leave and paid parental leave are leave types without entitlements of their own: check the hours available with HR.
- FMLA leave already taken is counted at the nurse's current contract: if their FTE changed during the year, check the hours used with HR.
- Pregnancy disability leave is counted per pregnancy through the certification you record. Without one it is counted over the last 12 months.
- Most hours in any 24 and long stretches of work are checked on the grid, but Generate does not steer away from them while they are soft: make them hard to have Generate keep to them.
- Leave bids and other requests are entered by the manager: nurses do not submit them in the app yet.
- In-lieu-of holidays (federal, 5 U.S.C. § 6103(b)): ShiftNurse names each full-time nurse's in-lieu day when you turn it on in Settings › Unit, but does not pay work on that day at the holiday premium; holiday pay applies only to the calendar holiday.
- California's shortened alternative-workweek day (Wage Order 5 § 3(B)(2)): when you require a 12-hour nurse to work fewer hours than scheduled, that day's overtime is past 8 hours at 1.5× and past 12 at 2×; the app prices the day by the unit's usual rules.
- Patient-by-patient assignment records (22 CCR § 70217(d)) are not kept here.

## Law and contract presets

The state and VA presets in Settings › Unit, and what each sets, are in [docs/FEATURES.md](docs/FEATURES.md#law-and-contract-presets).

## Installing

Download the installer for your computer from the
[releases page](https://github.com/patrickgods1/ShiftNurse/releases): `…-mac-arm64.dmg` for a Mac
with Apple silicon (M1 or later), `…-mac-x64.dmg` for an Intel Mac, `…-win-x64.exe` for 64-bit
Windows 10 or 11.

Unsigned by owner decision (2026-10-19): the builds are not code-signed, so your computer warns that it cannot verify the developer the
first time ShiftNurse opens:

- **macOS**: open the `.dmg` and drag ShiftNurse to Applications, then open it once. macOS says
  it cannot verify the developer: click **Done**. Then open **System Settings › Privacy &
  Security**, scroll to **Security**, click **Open Anyway** next to "ShiftNurse was blocked", and
  confirm with your password. ShiftNurse opens normally from then on. (On macOS 14 and earlier,
  right-click ShiftNurse in Applications and choose **Open** instead; macOS 15 removed that
  shortcut for unsigned apps.) If macOS says the app "is damaged and can't be opened", run this
  once in Terminal and open it again: `xattr -dr com.apple.quarantine /Applications/ShiftNurse.app`
- **Windows**: if SmartScreen says "Windows protected your PC", click **More info**, then
  **Run anyway**.

Each release lists the SHA-256 of every file in `SHA256SUMS`. To check a download, run
`shasum -a 256 <file>` (macOS Terminal) or `certutil -hashfile <file> SHA256` (Windows PowerShell)
and compare the output with the file's line. ShiftNurse keeps its database in your user folder;
installing a newer version keeps it, and an update that changes the database backs it up first.
To verify where a download came from, run `gh attestation verify <file> -R patrickgods1/ShiftNurse`;
releases from 0.2.0 on carry build-provenance attestations. Deploying to many computers? See [For hospital IT](#for-hospital-it).

## For hospital IT

Deploying to many computers? [docs/IT-GUIDE.md](docs/IT-GUIDE.md) has everything IT needs. In short:

- [Silent install](docs/IT-GUIDE.md#silent-install-windows) (Windows, per user, `/S`).
- [Allowlisting an unsigned build](docs/IT-GUIDE.md#allowlisting-an-unsigned-build), by file hash.
- [Turning off the update check](docs/IT-GUIDE.md#network-access-and-the-update-check), the app's one network request.

**Where the data lives, and roaming profiles.** The database, its backups and the log are in
`%APPDATA%\ShiftNurse` on Windows (`~/Library/Application Support/ShiftNurse` on macOS). On Windows
that is the **Roaming** profile. If your domain redirects AppData\Roaming to a network share, or
roams profiles, exclude `AppData\Roaming\ShiftNurse`: through the Folder Redirection policy's
exclusions, or the "Exclude directories in roaming profile" Group Policy setting (User
Configuration › Administrative Templates › System › User Profiles). A database on a network share
can be damaged, and ShiftNurse shows a warning when it detects one. With the folder kept on one PC,
that PC holds the schedule. Move it with Settings › Backups (back up, then restore on the new PC).

## What data ShiftNurse stores

Everything lives in one SQLite database file on this computer, next to its backups and a log, in
the data folder ([where that is](#for-hospital-it)). Nothing is sent anywhere; the one network
request is the update check, which sends no schedule data.

The audit log keeps every reason you type, and the database itself refuses to edit or delete it, so
write reasons as you would for a grievance file. Nothing is encrypted yet: use full-disk encryption
(FileVault on macOS, BitLocker on Windows) and a computer account only you use.

The full list of what the file holds is in
[docs/IT-GUIDE.md](docs/IT-GUIDE.md#what-data-shiftnurse-stores).

## Developing

```bash
git clone https://github.com/patrickgods1/ShiftNurse.git
cd ShiftNurse
npm install
npm run dev     # builds the packages, then runs the app with hot reload
npm run check   # lint + typecheck + test, the gate CI runs
```

Prerequisites, every command, tests, releasing and packaging are in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Credits and references

### Solvers and libraries ShiftNurse ships

- **[Google OR-Tools](https://developers.google.com/optimization) and its CP-SAT solver**
  (Apache-2.0) power the CP-SAT and hybrid solvers, through the C++ runner in
  [native/cpsat-runner](native/cpsat-runner/README.md). Please cite them as the OR-Tools
  project asks ([how to cite](https://developers.google.com/optimization/support/cite)):
  - Laurent Perron and Vincent Furnon. *OR-Tools*, v9.15. Google.
    https://developers.google.com/optimization/
  - Laurent Perron and Frédéric Didier. *CP-SAT*, v9.15. Google.
    https://developers.google.com/optimization/cp/cp_solver/
  - Laurent Perron, Frédéric Didier and Steven Gay. "The CP-SAT-LP Solver." *CP 2023*, LIPIcs
    280, 3:1–3:2. [doi:10.4230/LIPIcs.CP.2023.3](https://doi.org/10.4230/LIPIcs.CP.2023.3)
- The runner bundles OR-Tools' own dependencies — Abseil, Protocol Buffers, RE2, HiGHS, SCIP,
  SoPlex (and, inside them, TClique, TinyCThread, {fmt} and zstr), COIN-OR CBC/CLP, Eigen,
  zlib, bzip2 and, on Windows, the Microsoft Visual C++ runtime. Each keeps its licence; see
  [native/cpsat-runner/THIRD_PARTY_NOTICES.md](native/cpsat-runner/THIRD_PARTY_NOTICES.md), and
  every installer carries the full texts in `resources/cpsat/licenses/`.
- **mulberry32**, the seeded random-number generator behind the solvers' determinism
  (`packages/core/src/solver/rng.ts`), is by Tommy Ettinger and in the public domain
  ([original](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c)).
- The app is built on [Electron](https://www.electronjs.org), [React](https://react.dev),
  [TanStack Router and Query](https://tanstack.com), [Radix UI](https://www.radix-ui.com),
  [Tailwind CSS](https://tailwindcss.com), [Drizzle ORM](https://orm.drizzle.team) over
  [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) and SQLite,
  [electron-vite](https://electron-vite.org), [electron-builder](https://www.electron.build),
  [Vitest](https://vitest.dev) and [Biome](https://biomejs.dev); CI uses
  [ilammy/msvc-dev-cmd](https://github.com/ilammy/msvc-dev-cmd) for the Windows runner build.

### Research the solvers draw on

The solver design (M15, [docs/SOLVER_PLAN.md](docs/SOLVER_PLAN.md)) follows published work on
the nurse rostering problem and on the local-search methods it uses:

1. S. Kirkpatrick, C. D. Gelatt Jr. and M. P. Vecchi. "Optimization by simulated annealing."
   *Science* 220(4598):671–680, 1983. [doi:10.1126/science.220.4598.671](https://doi.org/10.1126/science.220.4598.671)
   — the annealing at the core of SA + LNS and the hybrid.
2. G. Schrimpf, J. Schneider, H. Stamm-Wilbrandt and G. Dueck. "Record breaking optimization
   results using the ruin and recreate principle." *Journal of Computational Physics*
   159(2):139–171, 2000. [doi:10.1006/jcph.1999.6413](https://doi.org/10.1006/jcph.1999.6413)
   — the ruin-and-recreate move.
3. S. Ceschia, R. Guido and A. Schaerf. "Solving the static INRC-II nurse rostering problem by
   simulated annealing based on large neighborhoods." *Annals of Operations Research*
   288:95–113, 2020. [doi:10.1007/s10479-020-03527-6](https://doi.org/10.1007/s10479-020-03527-6)
   — the two-nurse multi-day block moves (`solver/block-moves.ts`).
4. S. Ceschia, N. Dang, P. De Causmaecker, S. Haspeslagh and A. Schaerf. "The Second
   International Nurse Rostering Competition." *Annals of Operations Research* 274(1):171–186,
   2019. [doi:10.1007/s10479-018-2816-0](https://doi.org/10.1007/s10479-018-2816-0); problem
   description [arXiv:1501.04177](https://arxiv.org/abs/1501.04177) — the benchmark the
   literature comparison rests on.
5. A. Legrain and J. Omer. "A dedicated pricing algorithm to solve a large family of nurse
   scheduling problems with branch-and-price." *INFORMS Journal on Computing* 36(4):1108–1128,
   2024. [doi:10.1287/ijoc.2023.0019](https://doi.org/10.1287/ijoc.2023.0019) — the
   state of the art for exact methods, weighed against CP-SAT and the hybrid.
6. C. Valouxis, C. Gogos, G. Goulas, P. Alefragis and E. Housos. "A systematic two phase
   approach for the nurse rostering problem." *European Journal of Operational Research*
   219(2):425–433, 2012. [doi:10.1016/j.ejor.2011.12.042](https://doi.org/10.1016/j.ejor.2011.12.042)
   — the INRC-I winner, and the case for mixing exact sub-problems into local search.
7. E. K. Burke and T. Curtois. "New approaches to nurse rostering benchmark instances."
   *European Journal of Operational Research* 237(1):71–81, 2014.
   [doi:10.1016/j.ejor.2014.01.039](https://doi.org/10.1016/j.ejor.2014.01.039)

## Contributing / working in this repo

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow, and [CHANGELOG.md](CHANGELOG.md) for
what changed in each release.

If you're using Claude Code in this repository, start with [CLAUDE.md](CLAUDE.md) — it
documents the conventions, invariants (especially the wall-clock time model in
`packages/core/src/domain/time.ts`), and the skills/hooks set up under `.claude/`.
