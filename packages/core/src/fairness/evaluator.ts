/**
 * Fairness scores for many versions of one period, cheaply — what the conflicts engine needs
 * when it prices every candidate fix ("approve this leave and cover with Ana: unit fairness
 * 82.4 → 81.9").
 *
 * `scoreFairness` answers the question once, with explanations, and was two thirds of a
 * conflicts analysis: each simulated fix re-grouped and re-sorted the whole ledger, re-folded
 * every nurse's history and wrote every explanation string. Here the history windows are built
 * once, a nurse's folded totals are reused whenever a fix left their period counters exactly as
 * they were, and only numbers are produced.
 *
 * The numbers must equal `scoreFairness`'s exactly — a card's "before" is the Fairness page's
 * score — so nothing is approximated: a reused interim was computed from identical inputs by the
 * same function, the team pass (`burdenByNurse`) runs over the whole roster for every version it
 * has not seen because every deviation depends on the team totals, and the composite is
 * `compositeScore`, which `scoreFairness` itself uses. `evaluator.test.ts` checks equality against
 * `scoreFairness`.
 *
 * An analysis asks about far fewer versions than it simulates — every candidate that puts the
 * same nurse on the same shift is the same version, ~2,700 questions about ~110 versions on the
 * scenario period — so a version's scores are remembered by which interim each nurse has. Two
 * versions with the same interim per nurse have the same input to every step after it, so the
 * remembered answer is the one the team pass would give again, not an approximation of it.
 */

import type { FairnessLedgerEntry, Id, Nurse } from '../domain/entities.js';
import {
  absentCounters,
  buildInterim,
  burdenByNurse,
  type HistoryWindows,
  historyWindows,
  type NurseInterim,
} from './burden.js';
import { compositeScore } from './score.js';
import {
  type BurdenCounters,
  type BurdenOptions,
  type BurdenScope,
  DEFAULT_BURDEN_OPTIONS,
  DEFAULT_FAIRNESS_WEIGHTS,
  EMPTY_COUNTERS,
  type FairnessWeights,
  type ScoreInput,
} from './types.js';

export interface FairnessEvaluatorInput {
  nurses: readonly Nurse[];
  history: readonly FairnessLedgerEntry[];
  /** The period every simulated fix belongs to; fixed, so a cached interim stays exact. */
  scope: BurdenScope;
  weights?: FairnessWeights;
  burden?: ScoreInput['burden'];
}

export interface FairnessScores {
  /** The unit score: the mean composite over nurses with a fair share to compare against. */
  mean: number;
  byNurse: ReadonlyMap<Id, number>;
}

/** A nurse's interims are remembered per distinct set of period counters, up to this many. */
const INTERIMS_PER_NURSE = 64;
/** Versions whose scores are remembered; forgetting costs a team pass, never a wrong number. */
const SCORES_REMEMBERED = 1024;

/** An interim and a number no other interim of this evaluator has, to key a version by. */
interface KeyedInterim {
  interim: NurseInterim;
  serial: number;
}

const COUNTER_KEYS = Object.keys(EMPTY_COUNTERS) as (keyof BurdenCounters)[];

function counterKey(counters: BurdenCounters): string {
  return COUNTER_KEYS.map((key) => counters[key]).join('|');
}

export class FairnessEvaluator {
  private readonly nurses: readonly Nurse[];
  /** `scoreFairness` reports nurses in id order; the mean is summed in that order too. */
  private readonly byIdOrder: readonly Nurse[];
  private readonly windows: HistoryWindows;
  private readonly options: BurdenOptions;
  private readonly scope: BurdenScope;
  private readonly absent: BurdenCounters;
  private readonly weights: FairnessWeights;
  private readonly interims = new Map<Id, Map<string, KeyedInterim>>();
  /**
   * Serials are never reused, so an interim rebuilt after its nurse's cache was cleared gets a
   * new one and can never be mistaken for a version remembered under the old.
   */
  private nextSerial = 0;
  /** Keyed by each nurse's interim serial, in `nurses` order: who carries what, not just totals. */
  private readonly scores = new Map<string, FairnessScores>();

  constructor(input: FairnessEvaluatorInput) {
    this.nurses = input.nurses;
    this.byIdOrder = [...input.nurses].sort((a, b) => a.id.localeCompare(b.id));
    this.weights = input.weights ?? DEFAULT_FAIRNESS_WEIGHTS;
    this.options = { ...DEFAULT_BURDEN_OPTIONS, ...input.burden, weights: this.weights };
    this.scope = input.scope;
    this.absent = absentCounters(input.scope);
    this.windows = historyWindows(input.history, input.scope.asOf, this.options.windowDays);
  }

  /**
   * Scores for one version of the period, given its counters (`deriveCounters`). A version seen
   * before gets the very object it got then; callers read it and never change it.
   */
  score(current: ReadonlyMap<Id, BurdenCounters>): FairnessScores {
    const keyed = this.nurses.map((nurse) =>
      this.interimFor(nurse, current.get(nurse.id) ?? this.absent),
    );
    const versionKey = keyed.map((k) => k.serial).join(',');
    const remembered = this.scores.get(versionKey);
    if (remembered) return remembered;

    const interims = keyed.map((k) => k.interim);
    const burden = burdenByNurse(interims, this.options);

    const byNurse = new Map<Id, number>();
    let comparableTotal = 0;
    let comparableCount = 0;
    for (const nurse of this.byIdOrder) {
      const nurseBurden = burden.get(nurse.id);
      if (!nurseBurden) throw new Error(`No burden computed for nurse ${nurse.id}`);
      const score = compositeScore(nurseBurden, this.weights);
      byNurse.set(nurse.id, score);
      if (nurseBurden.comparable) {
        comparableTotal += score;
        comparableCount += 1;
      }
    }
    const scores = { mean: comparableCount > 0 ? comparableTotal / comparableCount : 0, byNurse };
    if (this.scores.size >= SCORES_REMEMBERED) this.scores.clear();
    this.scores.set(versionKey, scores);
    return scores;
  }

  private interimFor(nurse: Nurse, counters: BurdenCounters): KeyedInterim {
    let byKey = this.interims.get(nurse.id);
    if (!byKey) {
      byKey = new Map();
      this.interims.set(nurse.id, byKey);
    }
    const key = counterKey(counters);
    const cached = byKey.get(key);
    if (cached) return cached;
    if (byKey.size >= INTERIMS_PER_NURSE) byKey.clear();
    const interim = {
      interim: buildInterim(nurse, this.windows, this.options, this.scope, counters),
      serial: this.nextSerial++,
    };
    byKey.set(key, interim);
    return interim;
  }
}
