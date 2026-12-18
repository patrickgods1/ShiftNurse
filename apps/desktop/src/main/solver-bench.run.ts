/**
 * The M15 solver benchmark: every backend, three seeds (`BENCH_SEEDS` for more), three units, written to
 * docs/solver-bench.md. `FALLBACK_ORDER` in core cites the result.
 *
 * Units:
 * - demo — the seeded test-scenario unit's draft period (`seedScenarioUnit`; the row keeps its
 *   original name so earlier results stay comparable) (loaded exactly as Generate loads it);
 * - synthetic-24 — 24 RNs, 4 weeks, mixed 8/12-hour shifts, night and weekend preferences;
 * - small-8 — 8 RNs, 2 weeks, tight enough that not every floor can be filled.
 *
 * Budgets are the app's own defaults: 200k annealing iterations for SA + LNS and the hybrid
 * (which also spends 8 × 2 units of deterministic time on CP-SAT windows), and 60 units of
 * deterministic time for whole-period CP-SAT.
 *
 * For a one-off study of a soft rule's price before it ships on, `BENCH_ENABLE_RULES` (comma-separated
 * rule ids) switches those rules on as soft with their default params in every unit, and `BENCH_OUT`
 * writes the report to that path (relative to the repo root) instead of docs/solver-bench.md, so a
 * study never overwrites the committed results. `BENCH_WEIGHTS` (a JSON object of objective
 * weights, e.g. `{"tourRotation":22.5}`) is passed to every backend run to price such a rule. With
 * none of them set the run is unchanged.
 */

import { writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_RULES,
  DEFAULT_OBJECTIVE_WEIGHTS,
  isoDate,
  type ObjectiveWeights,
  type RuleConfig,
  type SolveInput,
  type SolveReport,
  solve,
} from '@shiftnurse/core';
import {
  coverageAllWeek,
  DAY_8,
  DAY_12,
  EVENING_8,
  makeNurse,
  NIGHT_8,
  NIGHT_12,
  resetFixtureCounters,
  solveInputFrom,
  timeOff,
} from '@shiftnurse/core/testing';
import {
  getPeriod,
  loadPeriodInput,
  openTestDatabase,
  seedScenarioUnit,
  transact,
} from '@shiftnurse/db';
import { expect, it } from 'vitest';
import { CpsatRunner, resolveRunnerPath } from './cpsat-process.js';
import { solveCpsat, solveHybrid } from './ortools-solvers.js';

const ITERATIONS = 200_000;
/**
 * Seeds 1..N. Three by default; `BENCH_SEEDS` raises it when three medians are too close to call
 * (the demo's seed-to-seed spread can exceed the gap between two solvers).
 */
function parseSeedCount(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 3;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error('BENCH_SEEDS: expected a positive integer');
  return n;
}
const SEEDS = Array.from({ length: parseSeedCount(process.env.BENCH_SEEDS) }, (_, i) => i + 1);
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const OUT = process.env.BENCH_OUT
  ? resolve(REPO_ROOT, process.env.BENCH_OUT)
  : fileURLToPath(new URL('../../../../docs/solver-bench.md', import.meta.url));
const ENABLED_RULES = (process.env.BENCH_ENABLE_RULES ?? '')
  .split(',')
  .map((id) => id.trim())
  .filter((id) => id !== '');
for (const id of ENABLED_RULES) {
  if (!ALL_RULES.some((r) => r.id === id))
    throw new Error(`BENCH_ENABLE_RULES: unknown rule id "${id}"`);
}

function parseWeights(raw: string | undefined): Partial<ObjectiveWeights> | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('BENCH_WEIGHTS: expected a JSON object');
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (!(key in DEFAULT_OBJECTIVE_WEIGHTS))
      throw new Error(`BENCH_WEIGHTS: unknown weight "${key}"`);
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`BENCH_WEIGHTS: "${key}" must be a number`);
    }
  }
  return parsed as Partial<ObjectiveWeights>;
}
const WEIGHTS = parseWeights(process.env.BENCH_WEIGHTS);
const WEIGHT_OPTIONS = WEIGHTS ? { weights: WEIGHTS } : {};

/** Switches the study's rules on as soft, replacing whatever the unit's rule set had for them. */
function withEnabledRules(input: SolveInput): SolveInput {
  if (ENABLED_RULES.length === 0) return input;
  const configs = input.ruleSet.configs.filter((c) => !ENABLED_RULES.includes(c.ruleId));
  for (const id of ENABLED_RULES) {
    const rule = ALL_RULES.find((r) => r.id === id)!;
    configs.push({
      ruleId: id,
      enabled: true,
      severityOverride: 'soft',
      params: rule.defaultParams as Record<string, unknown>,
    } satisfies RuleConfig);
  }
  return { ...input, ruleSet: { ...input.ruleSet, configs } };
}
const RUNNER = resolveRunnerPath({
  packaged: false,
  resourcesPath: '',
  appPath: fileURLToPath(new URL('../..', import.meta.url)),
});

function demo(): SolveInput {
  const { db } = openTestDatabase();
  const seeded = transact(db, (tx) => seedScenarioUnit(tx, { today: isoDate('2026-09-23') }));
  return loadPeriodInput(db, getPeriod(db, seeded.draftPeriodId)!);
}

function synthetic24(): SolveInput {
  resetFixtureCounters();
  const nurses = Array.from({ length: 24 }, (_, i) =>
    makeNurse({ isChargeEligible: i % 3 === 0, contractedHoursPerPeriod: i % 4 === 3 ? 64 : 72 }),
  );
  const preferences = nurses.flatMap((n, i) => [
    ...(i % 3 === 0
      ? [
          {
            id: `p${i}`,
            nurseId: n.id,
            kind: 'avoid_shift_type' as const,
            shiftTypeId: NIGHT_12.id,
            weight: 4,
          },
        ]
      : []),
    ...(i % 3 === 1
      ? [
          {
            id: `p${i}`,
            nurseId: n.id,
            kind: 'prefer_shift_type' as const,
            shiftTypeId: NIGHT_12.id,
            weight: 4,
          },
        ]
      : []),
    ...(i % 5 === 0
      ? [{ id: `w${i}`, nurseId: n.id, kind: 'weekend_appetite' as const, level: -1, weight: 3 }]
      : []),
  ]);
  return solveInputFrom({
    startDate: isoDate('2026-01-04'),
    endDate: isoDate('2026-01-31'),
    nurses,
    shiftTypes: [DAY_12, NIGHT_12, DAY_8, EVENING_8, NIGHT_8],
    coverageRequirements: [
      ...coverageAllWeek(DAY_12, 'RN', 3, 4),
      ...coverageAllWeek(NIGHT_12, 'RN', 3, 3),
      ...coverageAllWeek(EVENING_8, 'RN', 1, 1),
    ],
    preferences,
  });
}

function small8(): SolveInput {
  resetFixtureCounters();
  const nurses = Array.from({ length: 8 }, (_, i) =>
    makeNurse({ isChargeEligible: i % 2 === 0, isNovice: i === 7 }),
  );
  return solveInputFrom({
    startDate: isoDate('2026-01-04'),
    endDate: isoDate('2026-01-17'),
    nurses,
    shiftTypes: [DAY_12, NIGHT_12, EVENING_8],
    coverageRequirements: [
      ...coverageAllWeek(DAY_12, 'RN', 2, 2),
      ...coverageAllWeek(NIGHT_12, 'RN', 1, 2),
      ...coverageAllWeek(EVENING_8, 'RN', 0, 1),
    ],
    timeOff: [timeOff(nurses[0]!.id, '2026-01-08', '2026-01-10')],
  });
}

const UNITS: [string, () => SolveInput][] = [
  ['demo', demo],
  ['synthetic-24', synthetic24],
  ['small-8', small8],
];
type Backend = 'sa-lns' | 'hybrid' | 'cp-sat';
const BACKENDS: Backend[] = ['sa-lns', 'hybrid', 'cp-sat'];

async function run(backend: Backend, input: SolveInput, seed: number): Promise<SolveReport> {
  const runnerPath = RUNNER!;
  switch (backend) {
    case 'sa-lns':
      return solve(input, { seed, maxIterations: ITERATIONS, ...WEIGHT_OPTIONS });
    case 'hybrid':
      return solveHybrid(input, { seed, maxIterations: ITERATIONS, runnerPath, ...WEIGHT_OPTIONS });
    case 'cp-sat':
      return solveCpsat(input, { seed, maxIterations: ITERATIONS, runnerPath, ...WEIGHT_OPTIONS });
  }
}

interface Row {
  unit: string;
  backend: Backend;
  seed: number;
  report: SolveReport;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
// Convex pricing can trade one deep hole for several shallow ones, so the count of short slots
// alone hides whether the worst shift got better.
const mostShort = (r: SolveReport) => {
  const byShift = new Map<string, number>();
  for (const u of r.unfilled) {
    const k = `${u.date}|${u.shiftTypeId}`;
    byShift.set(k, (byShift.get(k) ?? 0) + u.shortfall);
  }
  return Math.max(0, ...byShift.values());
};
const f0 = (x: number) => Math.round(x).toLocaleString('en-US');

it.skipIf(RUNNER === undefined)(
  'benchmarks every solver and writes docs/solver-bench.md',
  async () => {
    const probe = new CpsatRunner(RUNNER!);
    let version: string;
    try {
      version = await probe.start().then(
        (v) => v,
        () => 'unknown',
      );
    } finally {
      probe.dispose();
    }
    const rows: Row[] = [];
    for (const [unit, make] of UNITS) {
      for (const backend of BACKENDS) {
        for (const seed of SEEDS) {
          const report = await run(backend, withEnabledRules(make()), seed);
          rows.push({ unit, backend, seed, report });
          console.log(
            unit,
            backend,
            seed,
            Math.round(report.objective.total),
            `${report.stats.elapsedMs}ms`,
          );
        }
      }
    }

    const lines: string[] = [];
    lines.push('# Solver benchmark (M15)');
    lines.push('');
    lines.push(
      `Generated ${new Date().toISOString().slice(0, 10)} by \`npm run bench:solvers\` on ${platform()} ${release()}, ` +
        `${cpus()[0]?.model ?? 'unknown CPU'} × ${cpus().length}; OR-Tools ${version}.`,
    );
    if (ENABLED_RULES.length > 0) {
      lines.push('');
      lines.push(`Rules switched on (soft) for this run: ${ENABLED_RULES.join(', ')}.`);
    }
    if (WEIGHTS) {
      lines.push('');
      lines.push(`Weights overridden for this run: ${JSON.stringify(WEIGHTS)}.`);
    }
    lines.push('');
    lines.push(
      `Budgets: SA + LNS and hybrid ${ITERATIONS.toLocaleString('en-US')} annealing iterations ` +
        '(the hybrid adds 8 CP-SAT windows of 3 days × 2 units of deterministic time); CP-SAT 60 units ' +
        'of deterministic time over the whole period. Objective is in points (lower is better); the ' +
        'first slot short on a shift costs 3,000, the second 6,000 more, the third 9,000 more ' +
        '(convex, D10). ' +
        'Each column is its own median over the seeds, so the parts need not add up to the Objective.',
    );
    lines.push('');
    lines.push(`## Median over seeds 1–${SEEDS.length}`);
    lines.push('');
    lines.push(
      '| Unit | Solver | Objective | Coverage | Hours | Fairness | Preferences | Cost | Floors short | Most short on one shift | Time (s) |',
    );
    lines.push('|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|');
    const winners: Record<string, Backend> = {};
    for (const [unit] of UNITS) {
      let best: [Backend, number] | undefined;
      for (const backend of BACKENDS) {
        const rs = rows
          .filter((r) => r.unit === unit && r.backend === backend)
          .map((r) => r.report);
        const m = (pick: (r: SolveReport) => number) => median(rs.map(pick));
        const total = m((r) => r.objective.total);
        if (!best || total < best[1]) best = [backend, total];
        lines.push(
          `| ${unit} | ${backend} | ${f0(total)} | ${f0(m((r) => r.objective.coverage))} | ` +
            `${f0(m((r) => r.objective.hours))} | ${f0(m((r) => r.objective.fairness))} | ` +
            `${f0(m((r) => r.objective.preferences))} | ${f0(m((r) => r.objective.cost))} | ` +
            `${m((r) => r.unfilled.length)} | ${m(mostShort)} | ${(m((r) => r.stats.elapsedMs) / 1000).toFixed(1)} |`,
        );
      }
      winners[unit] = best![0];
    }
    lines.push('');
    lines.push('## Every run');
    lines.push('');
    lines.push(
      '| Unit | Solver | Seed | Objective | Floors short | Most short on one shift | Gap | Windows improved | Time (s) |',
    );
    lines.push('|---|---|--:|--:|--:|--:|--:|--:|--:|');
    for (const r of rows) {
      const s = r.report.stats;
      lines.push(
        `| ${r.unit} | ${r.backend} | ${r.seed} | ${f0(r.report.objective.total)} | ${r.report.unfilled.length} | ${mostShort(r.report)} | ` +
          `${s.gap === undefined ? '—' : `${(s.gap * 100).toFixed(0)}%`} | ` +
          `${s.windows ? `${s.windows.improved}/${s.windows.tried}` : '—'} | ${(s.elapsedMs / 1000).toFixed(1)} |`,
      );
    }

    // Fallback after hybrid: whichever of SA + LNS and CP-SAT has the lower median on more units.
    const saWins = UNITS.filter(([u]) => {
      const med = (b: Backend) =>
        median(
          rows.filter((r) => r.unit === u && r.backend === b).map((r) => r.report.objective.total),
        );
      return med('sa-lns') <= med('cp-sat');
    }).length;
    const second: Backend = saWins * 2 >= UNITS.length ? 'sa-lns' : 'cp-sat';
    const third: Backend = second === 'sa-lns' ? 'cp-sat' : 'sa-lns';
    lines.push('');
    lines.push('## Result');
    lines.push('');
    lines.push(
      `Best median per unit: ${UNITS.map(([u]) => `${u} → ${winners[u]}`).join(', ')}. ` +
        `SA + LNS beats whole-period CP-SAT on ${saWins} of ${UNITS.length} units, so the fallback ` +
        `order after hybrid is **${second}, then ${third}**: \`FALLBACK_ORDER = ['hybrid', '${second}', '${third}']\`.`,
    );
    lines.push('');
    writeFileSync(OUT, `${lines.join('\n')}`);
    expect(rows.length).toBe(UNITS.length * BACKENDS.length * SEEDS.length);
  },
);
