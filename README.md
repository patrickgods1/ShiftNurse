<div align="center">

<img src="apps/desktop/build/icon.png" alt="ShiftNurse icon" width="96">

# ShiftNurse

**Nurse unit schedules that keep to the contract, share the hard shifts fairly, and show what they cost.**

[![CI](https://github.com/patrickgods1/ShiftNurse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/patrickgods1/ShiftNurse/actions/workflows/ci.yml)
[![Coverage 91%](https://img.shields.io/badge/coverage-91%25-brightgreen)](#quality)
[![Release](https://img.shields.io/github/v/release/patrickgods1/ShiftNurse?filter=v*)](https://github.com/patrickgods1/ShiftNurse/releases)
[![License: Apache-2.0](https://img.shields.io/github/license/patrickgods1/ShiftNurse)](LICENSE)
[![Platforms: macOS and Windows 11](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%2011-blue)](#installing)
[![Node 22.12 or later, to develop](https://img.shields.io/badge/node-%E2%89%A522.12%20(to%20develop)-339933)](docs/DEVELOPMENT.md)

[Download](https://github.com/patrickgods1/ShiftNurse/releases/latest) ·
[Features](docs/FEATURES.md) ·
[IT guide](docs/IT-GUIDE.md) ·
[Development](docs/DEVELOPMENT.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/schedule-dark.png">
  <img src="docs/images/schedule-light.png" width="880" alt="The schedule grid for the demo unit, 5 North Medical-Surgical: nurses down the side, days across the top, 12-hour day and night shifts as coloured blocks. Above the grid, summary chips read 10 requests to decide, 13 hard violations and 4 soft, the period's cost of $527,421 against budget, and 3 things to act on before publishing. Shifts that break a rule carry a red marker, and the staffing row at the bottom shows which days are one nurse short.">
</picture>

<sub>The demo unit's draft schedule. It leaves 13 slots short of a hard minimum, and ShiftNurse
shows them rather than hiding them.</sub>

A nurse manager builds the unit's schedule by hand, against a union contract and state law, for
weeks at a time. It is slow work, and a mistake surfaces weeks later as an understaffed night or a
grievance. ShiftNurse generates the schedule, checks every change against the rules
as you make it, and carries the schedule through requests, publishing and the day itself.

It is a desktop app for one manager. Everything stays in a database file on that computer.

## What it does

- **Generates a full schedule** for the period (the demo's is six weeks) without breaking a contract
  rule on any shift it fills; where there aren't enough nurses, it shows the shifts it couldn't
  fill. Generate makes up to ten variations; compare them side by side on staffing, rule breaks,
  fairness, preferences, overtime and cost, and keep the one you want.
- **Checks every edit as you make it.** 26 rules cover rest between shifts, consecutive shifts,
  hours in a week and in any 24, patient ratios, credentials, the ban on mandatory overtime,
  weekends, holidays and more. Drag a shift on the grid and its markers update at once.
- **Staffs to acuity.** Coverage floors, patient ratios and a census forecast set how many nurses
  each shift needs. Acuity can only raise staffing above the floor, never lower it.
- **Shares the hard shifts fairly.** Nights, weekends, holidays and on-call are tracked per nurse
  across periods, as a share of the days each nurse was available, so the next schedule makes up
  for the last.
- **Prices the schedule.** Pay rates, shift differentials, daily and weekly overtime, 8/80 and
  California's daily rules, with budget against actual and a running cost while you edit.
- **Turns conflicts into choices.** Every time-off request and shift trade is tested against the
  schedule, and when demand can't be met you get ranked options, each with its effect on
  coverage, fairness and cost, instead of an error.
- **Runs the day.** The Today page tracks who is on shift, finds ranked replacements for a call-off,
  and orders who goes home first when the census drops.
- **Keeps the record.** Published versions, a change log with reasons, an audit log the database
  refuses to edit, PDF, CSV and Excel exports, a Title 22 staffing record and automatic backups.

Version 1 is for the manager alone: nurses don't log in. Each request is stored with who submitted
it and who decided it, so a nurse-facing app can be added later without changing the data.

The features, in more detail: [docs/FEATURES.md](docs/FEATURES.md).

## A tour

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/generate-dark.gif">
  <img src="docs/images/generate-light.gif" width="800" alt="Animation: the Generate dialog on the demo unit asks for three options with the recommended solver. Each option reports its progress and then how many shifts it leaves short; the first is previewed on the grid with its changes outlined, and saved as the draft.">
</picture>

<sub>Generate on the demo unit: three options, the first previewed on the grid and saved.</sub>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/compare-dark.png">
  <img src="docs/images/compare-light.png" width="420" alt="The Compare options table: the schedule on the grid beside three generated options, row by row, for short shifts, rule breaks, warnings, nights and weekends each, preferences, nurses under contract, average and lowest fairness, overtime, total cost, against budget and shifts that change. The best value in each row is marked.">
</picture>
<br><sub><b>Compare.</b> Each generated option beside the schedule on the grid, with the best on every row marked.</sub>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/requests-dark.png">
  <img src="docs/images/requests-light.png" width="420" alt="The Requests page: counts of hard conflicts, soft conflicts and slots short, a list of ratio breaches by date, and for the selected one a ranked list of fixes, such as assigning a named nurse at authorised extra hours, each with its effect on coverage, fairness and cost and an Apply button.">
</picture>
<br><sub><b>Requests.</b> A ratio breach with ranked fixes, each priced and scored for fairness.</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/today-dark.png">
  <img src="docs/images/today-light.png" width="420" alt="The Today page: nurses on shift now, open call-offs and short shifts, the current day shift's required and staffed counts by role, the census entry, and a census-drop panel listing which aide goes home first and why.">
</picture>
<br><sub><b>Today.</b> The shift in progress, against the census, with who goes home first when it drops.</sub>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fairness-dark.png">
  <img src="docs/images/fairness-light.png" width="420" alt="The Fairness page: average fairness, the range from lowest to highest, how evenly the burden is shared and the biggest gap, then a table of each burden (nights, weekends, holidays, on-call, preferences, hours over contract) with its weight, unevenness and range across nurses.">
</picture>
<br><sub><b>Fairness.</b> Who carries more than their share, and of what.</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/demand-dark.png">
  <img src="docs/images/demand-light.png" width="420" alt="The Staffing needs page: a census forecast for each day and shift of the period, built from history with a seasonal adjustment, with buttons to propose figures from history and to export the Title 22 staffing record.">
</picture>
<br><sub><b>Staffing needs.</b> A census forecast from history that sets each shift's demand.</sub>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/setup-state-law-dark.png">
  <img src="docs/images/setup-state-law-light.png" width="420" alt="Step 1 of the setup guide, State and contract law, with California chosen. The page lists what California asks: Title 22 ratios by unit type, breaks, Labor Code 510 overtime, and the questions about a 12-hour alternative workweek.">
</picture>
<br><sub><b>Setup.</b> A state preset fills in what the law asks, and says what it filled in.</sub>
</td>
</tr>
</table>

## How a schedule moves through ShiftNurse

```mermaid
flowchart LR
  setup["Set up the unit<br/>state preset, contract rules,<br/>roster, staffing floors"] --> generate
  generate["Generate<br/>up to ten variations"] --> review
  review["Review and edit<br/>live rule checks,<br/>fairness, cost"] --> requests
  requests["Decide requests<br/>ranked fixes for<br/>each conflict"] --> publish
  publish["Publish<br/>versioned, audited,<br/>exported, backed up"] --> today
  today["Run the day<br/>call-offs, census,<br/>who goes home"] --> ledger
  ledger["Fairness ledger<br/>nights, weekends, holidays<br/>carried forward"] -. next period .-> generate
```

## Law and contract presets

Choosing a state in Settings › Unit (or in the setup guide) fills in what that state's law asks.
A preset only tightens: it switches rules on and never off, and each cites its statute. Presets
are a starting point, not legal advice: check them against your contract and your state's law.

| Preset | What it sets |
|---|---|
| California | Title 22 ratios by unit type and Labor Code § 510 overtime. With a 12-hour alternative workweek, no nurse may be required past 12 hours in any 24 (16 in a declared emergency) |
| Oregon | The ORS 441.765 ratio table, the nursing-assistant caps when CNAs take every patient, and the ban on mandatory overtime |
| Massachusetts | ICU nurses at 1:2, the ban on mandatory overtime, and at most 16 consecutive hours, then 8 off |
| New York, Washington, Connecticut, New Jersey | The ban on mandatory overtime |
| Texas | The ban on mandatory overtime only, with no hour caps |
| Illinois | The ban on mandatory overtime, a required holdover of at most 4 hours, and 8 hours off after a 12-hour stretch with required overtime |
| Pennsylvania | The ban on mandatory overtime, and 10 hours off after more than 12 consecutive hours |
| Rhode Island | The ban on mandatory overtime, and no one required past 12 consecutive hours |
| West Virginia | The ban on mandatory overtime, at most 16 hours in any 24, and 8 hours off after 12 or more |
| Alaska | The ban on mandatory overtime, at most 14 consecutive hours, and 10 hours of rest between shifts (this app's reading, not checked against the enacted text) |
| Maine, New Hampshire | No ban on mandatory overtime. A required holdover past 12 consecutive hours only in a recorded emergency, then 10 hours off (8 in New Hampshire) |
| Minnesota | Nothing: its law is a right to refuse unsafe hours, which only the nurse can judge |
| VA (federal, Title 38) | The § 7459 cap on required hours, rest, weekends and tours, § 7453 premiums, in-lieu holidays and a Title 5 leave policy, read from the VA–NNU 2023 Master Agreement |

Only California, Oregon and Massachusetts set patient ratios; on other units you set your own.
California and Oregon also count a charge nurse who takes no patients toward the ratio's staff, and
California an hour of break relief per nurse, so their presets raise how many nurses a shift needs.
Each preset in full: [docs/FEATURES.md](docs/FEATURES.md#law-and-contract-presets).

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

## Installing

Download the installer for your computer from the
[latest release](https://github.com/patrickgods1/ShiftNurse/releases/latest): `…-mac-arm64.dmg` for
a Mac with Apple silicon (M1 or later), `…-mac-x64.dmg` for an Intel Mac, `…-win-x64.exe` for 64-bit
Windows 11. The first time ShiftNurse opens, the welcome screen offers a demo unit to explore or a
setup guide for your own.

The builds are not code-signed (an owner decision, 2026-10-19), so your computer warns that it
cannot verify the developer the first time ShiftNurse opens:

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
and compare the output with the file's line. Releases from 0.2.0 on also carry a build-provenance
attestation: `gh attestation verify <file> -R patrickgods1/ShiftNurse` checks that a download was
built by this repository's release workflow.

ShiftNurse keeps its database in your user folder. Installing a newer version keeps it, and an
update that changes the database backs it up first. ShiftNurse tells you when a newer release is
out; it cannot update itself.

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

## Under the hood

```mermaid
flowchart LR
  renderer["Renderer<br/>React UI"] -- "typed IPC" --> main["Main process<br/>Electron"]
  renderer --> core["packages/core<br/>rules, solver, fairness, cost"]
  main --> db["packages/db<br/>SQLite, migrations, repositories"]
  main --> core
  db --> core
  main --> worker["Solver worker thread"]
  worker --> runner["CP-SAT runner<br/>C++ process, OR-Tools"]
```

**A pure core.** `packages/core` holds the rules, the solvers, fairness and pay as plain
TypeScript that imports nothing from Electron, the database or Node's I/O; lint and the compiler
enforce it. The database belongs to the main process alone, and the window reaches it through a
typed IPC surface shaped like a future HTTP API. So moving to a server later is a re-hosting job,
not a rewrite.

**Wall-clock time.** Contracts are written in wall-clock time: "10 hours between shifts", "no more
than 4 consecutive 12-hour shifts". A schedule kept in UTC would make one night 11 hours long and
another 13 at the twice-yearly clock changes, and every rest check would drift by an hour on those
days. ShiftNurse keeps the schedule on a local timeline in which every day is 1,440 minutes and the
clock never changes, takes a shift's length from its declared hours, and counts real elapsed time
only where pay and the statutory hour caps need it. The tests run in New York's time zone, so a
slip back to local-clock arithmetic fails the daylight-saving suites on any machine.

**Three solvers.**

Generate offers three, behind one interface. Whichever runs, its schedule goes
back through the same rule engine as a manual edit before you see it.

- **Hybrid** (the default): simulated annealing in eight chunks, and between them Google
  OR-Tools' CP-SAT re-solves the worst three days exactly, with every other shift held fixed.
- **SA + LNS**: simulated annealing with ruin-and-recreate moves, in TypeScript, always available.
- **CP-SAT** over the whole period: it reports a bound, but its relaxation is weak for this
  objective.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/bench-dark.svg">
  <img src="docs/images/bench-light.svg" width="720" alt="Bar chart of how far each solver's median objective sits above the best solver's on each of three benchmark units. demo: Hybrid best, SA + LNS 4.2% above, CP-SAT 259% above. synthetic-24: Hybrid best, SA + LNS 7.9% above, CP-SAT 175% above. small-8: Hybrid and SA + LNS tied, CP-SAT 0.1% above.">
</picture>

| Unit | Hybrid | SA + LNS | CP-SAT |
|---|--:|--:|--:|
| demo | **98,054** (31 s) | 102,146 (10 s) | 351,574 (97 s) |
| synthetic-24 | **5,449** (28 s) | 5,882 (4 s) | 14,994 (21 s) |
| small-8 | **13,362** (11 s) | **13,362** (2 s) | 13,370 (13 s) |

<sub>Median objective over seeds 1–10 (lower is better) and median run time, from
`BENCH_SEEDS=10 npm run bench:solvers` on an Apple M1, 2026-12-18. The units are the frozen test
scenario (named "demo" from earlier runs; not the 5 North demo above), a synthetic 24-nurse unit
over four weeks, and an 8-nurse unit over two weeks too tight to fill every floor. Every run is in
[docs/solver-bench.md](docs/solver-bench.md).</sub>

The hybrid is the default because it gives the better schedule where the comparison is clean: on
the 24-nurse unit, which is built the same way every run, it beat SA + LNS on all 10 seeds, by 7.9%
at the median, and the two tie on the small unit. It takes three to seven times as long. The demo
row is rebuilt with new ids for every run, so its ordering moves between runs (SA + LNS was ahead
by about 4% in October; the hybrid is now) and settles nothing. CP-SAT on its own came last on the
two larger units and tied on the small one. If the OR-Tools runner is missing or fails, Generate
falls back to SA + LNS and says so.

### Quality

- 5,385 tests across 404 files, all passing on `main` in December 2026 (macOS, with the CP-SAT
  runner required). Line coverage is 93% and statement coverage 91%, on Linux.
- CI runs lint and type checks on Linux and the tests on Linux, macOS and Windows, and boots the
  real app headlessly on Linux.
- Every installer is built on its own platform and, before a release is drafted, launched from
  outside the repository in a self-test that generates with each solver, publishes, exports and
  runs the day-of console.
- Domain code is written test-first, and tests are named for what a nurse manager would say:
  "flags the night-to-day turnaround".

## Development

```bash
git clone https://github.com/patrickgods1/ShiftNurse.git
cd ShiftNurse
npm install
npm run dev     # builds the packages, then runs the app with hot reload
npm run check   # lint + typecheck + test, the gate CI runs
```

You need Node 22.12 or later to build ShiftNurse; the installed app needs nothing. Prerequisites,
every command, tests, packaging and releasing are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
[ARCHITECTURE.md](ARCHITECTURE.md) explains why the app is built this way, and
[ROADMAP.md](ROADMAP.md) is the plan of record.

## Status

ShiftNurse is at version 0.2.0 and not yet 1.0. Milestones M1–M16 and M18–M44 are done, and the
installers have been checked on macOS and Windows 11. Code signing and self-update (M17) will not
be done: the builds stay unsigned by the owner's decision. What comes next is in
[ROADMAP.md](ROADMAP.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [CHANGELOG.md](CHANGELOG.md) for what
changed in each release. If you use Claude Code here, start with [CLAUDE.md](CLAUDE.md): it sets
out the conventions and invariants, the wall-clock time model above all.

Most of this code was written with Claude Code; the CLAUDE.md files and an AI pre-commit review
are part of the workflow, and every change goes through the same tests and CI.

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

## License

ShiftNurse is licensed under the [Apache License 2.0](LICENSE). The CP-SAT runner's bundled
components keep their own licences, listed in
[native/cpsat-runner/THIRD_PARTY_NOTICES.md](native/cpsat-runner/THIRD_PARTY_NOTICES.md). Vendored
skills in `.claude/skills` keep their upstream licences; see each SOURCE.md.
