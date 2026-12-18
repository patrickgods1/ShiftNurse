/**
 * Which solver backends exist, which one a unit gets by default, and what runs when the chosen
 * one cannot.
 *
 * ## Why a fallback instead of an error
 *
 * CP-SAT and the hybrid need the OR-Tools runner, a native binary bundled per platform. A
 * missing or broken binary must not leave a manager unable to generate a schedule on the day
 * it is due, so a request for an unavailable backend resolves to the next available one in
 * `FALLBACK_ORDER`, and the report says which ran and why (`SolveStats.fellBackFrom`). SA + LNS
 * is pure TypeScript and is always available, so resolution only fails if the caller claims
 * nothing at all can run.
 *
 * The same holds when CP-SAT runs but finds the model INFEASIBLE. A correct encoding is never
 * infeasible (every variable off satisfies it), so that is an encoding bug; the desktop's
 * `solveCpsat` still runs SA + LNS so the manager gets a schedule, and says it is a bug.
 *
 * Only the pure backends are registered here. The OR-Tools ones talk to a subprocess, which
 * core may not do; the desktop main process registers them next to the runner.
 */

import { localSearchSolver } from './solver.js';
import type { Solver, SolverId } from './types.js';

export const SOLVER_IDS: readonly SolverId[] = ['hybrid', 'sa-lns', 'cp-sat'];

export const DEFAULT_SOLVER_ID: SolverId = 'hybrid';

/** A unit's saved choice. `maxIterations` absent means the job's default budget. */
export interface SolverSettings {
  solverId: SolverId;
  maxIterations?: number;
}

export const DEFAULT_SOLVER_SETTINGS: SolverSettings = { solverId: DEFAULT_SOLVER_ID };

/**
 * Measured by `BENCH_SEEDS=10 npm run bench:solvers` (docs/solver-bench.md, 2026-12-18). The clean
 * comparison is the 24-nurse synthetic unit, built identically every run: the hybrid beat SA + LNS
 * on all 10 seeds (7.9% at the median) for about 7× the run time, and the two tie on the small
 * tight unit. The demo row is re-seeded with fresh ids for every run, so its ordering is noise: the
 * hybrid's median led by 4.2% here, SA + LNS led by 4.1% on 2026-10-22. Whole-period CP-SAT came
 * last on the two larger units (on the demo its median left 13 floors short, up to 6 on one shift,
 * against the others' 2) and tied on the small one, so it comes last.
 */
export const FALLBACK_ORDER: readonly SolverId[] = ['hybrid', 'sa-lns', 'cp-sat'];

export const PURE_SOLVERS: Partial<Record<SolverId, Solver>> = { 'sa-lns': localSearchSolver };

export function requiresOrTools(id: SolverId): boolean {
  return PURE_SOLVERS[id] === undefined;
}

export function isSolverId(value: unknown): value is SolverId {
  return typeof value === 'string' && (SOLVER_IDS as readonly string[]).includes(value);
}

export interface ResolvedSolver {
  id: SolverId;
  fellBackFrom?: { solver: SolverId; reason: string };
}

/** The requested backend if it can run, else the first available one in `FALLBACK_ORDER`. */
export function resolveSolverId(
  requested: SolverId,
  available: readonly SolverId[],
): ResolvedSolver {
  if (available.includes(requested)) return { id: requested };
  const id = FALLBACK_ORDER.find((candidate) => available.includes(candidate));
  if (!id) throw new Error('No solver is available to run');
  return {
    id,
    fellBackFrom: {
      solver: requested,
      reason: requiresOrTools(requested)
        ? `${requested} is not available: the OR-Tools runner is not installed`
        : `${requested} is not available`,
    },
  };
}
