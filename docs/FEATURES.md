# ShiftNurse features in detail

What ShiftNurse does, feature by feature, and what its law and contract presets set.

## Features

- **Schedule generation** — three selectable solvers produce a full-period schedule under hard
  union/contract rules: **Hybrid** (the default: simulated annealing with Google OR-Tools'
  CP-SAT re-optimising the hardest few days exactly), **SA + LNS** (pure TypeScript, always
  available) and **CP-SAT** over the whole period. Settings › Generate picks the unit's default;
  the Generate dialog can override it for one run. See [solver-bench.md](solver-bench.md)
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

## Holidays on a day off

Settings › Unit › Holidays on a day off set to the federal rule makes publishing list, for each full-time nurse whose holiday falls on her day off, the workday that is her holiday (the day before; the day after for a Sunday holiday), as an information note that never blocks publishing. Part-time, per-diem, Baylor and 72/80 nurses have none. It changes no pay.

## Law and contract presets

The state presets in Settings › Unit are a starting point, not legal advice: check them against your contract and your state's law. Each cites its statute. A preset only tightens: it switches rules on and never off. Only California, Oregon and Massachusetts set patient ratios. The others set no ratios. Most switch on some of these: a ban on mandatory overtime, limits on long stretches of work, and the rest owed after one. Minnesota's switches on nothing. Each state is listed below.

- **California**: the full Title 22 ratio table, and the overtime pay of Labor Code § 510. Applying it asks whether the unit has a health-care alternative workweek of 12-hour shifts. If so, no nurse may be required past 12 hours in any 24, a declared emergency may run to 16, and 24 hours straight earns 8 off. If not, it switches on neither the ban on mandatory overtime nor the limit on long stretches.
- **Oregon**: the ORS 441.765 ratio table and, when your CNAs take every patient, the ORS 441.768 nursing-assistant caps by shift. It switches on the ban on mandatory overtime.
- **New York, Washington, Connecticut and New Jersey**: the ban on mandatory overtime, and nothing else.
- **Texas**: the ban on mandatory overtime only, with no hour caps.
- **Massachusetts**: ICU nurses at 1:2, the ban on mandatory overtime, and a limit of 16 consecutive hours worked, required or volunteered, after which 8 hours off are owed. No emergency lifts the limit, and a break of up to an hour between shifts does not end the stretch.
- **Illinois**: the ban on mandatory overtime, with a required holdover limited to 4 hours past the shift even in an emergency, and 8 hours off after a 12-hour stretch that includes required overtime.
- **Pennsylvania**: the ban on mandatory overtime, and 10 hours off after more than 12 consecutive hours, required or volunteered, which a recorded rest waiver excuses.
- **Rhode Island**: the ban on mandatory overtime, and no one required to work more than 12 consecutive hours, emergency or not.
- **West Virginia**: the ban on mandatory overtime, no more than 16 hours in any 24, and 8 hours off after a stretch of 12 or more hours. The statute lifts the 16-hour limit in an emergency; here it holds until you switch it off.
- **Alaska**: the ban on mandatory overtime, a limit of 14 consecutive hours, and 10 hours of rest between shifts, which is this app's reading and is not verified against the enacted text.
- **Maine**: no ban on mandatory overtime. A required holdover that runs a stretch past 12 consecutive hours is refused unless the shift records an emergency, and 10 hours off are owed after it even then.
- **New Hampshire**: as Maine, with 8 hours off after a stretch past 12 consecutive hours.
- **Minnesota**: nothing is switched on. Its law is only a right to refuse hours past a normal work period when patient safety is at risk, and the app cannot know the nurse's judgment.

The federal VA preset (Title 38) sets the § 7459 cap on required hours (40 a week, 8 consecutive, or 12 on a compressed tour), 11 hours of rest between shifts, two weekends off in four, at most two tours a schedule, five consecutive shifts, two consecutive days off in any pay period in which every weekend is worked, a 28-day posting lead, overtime offered by roster, in-lieu holidays (5 U.S.C. § 6103(b)), the § 7453 night, weekend and holiday premiums and overtime bases (premiums added on basic pay, no overtime premium on holiday hours, the weekend touching Friday night, on-call at 15% and a two-hour call-back minimum), and a leave policy (Title 5 FMLA, RN annual leave at 8 hours a pay period, sick leave at 4); its contract values are read from the VA–NNU 2023 Master Agreement (Arts. 10 and 12–14), so a unit under a different local (San Francisco's is NFFE Local 1) should check them against its own agreement; ratios stay with the unit. Mark a nurse 72/80 or Baylor on the roster form (which fills their worked FTE and hours) and the preset's per-plan overtime, the Baylor cap of 24 required hours, the 10-for-9 leave charge and the premium-free Baylor tour follow; the hourly rate is annual ÷ 1,872 for a 72/80 nurse or ÷ 1,248 for a Baylor nurse.
