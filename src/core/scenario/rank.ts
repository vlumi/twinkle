import { fingerprint } from '../model/fingerprint.ts'
import type { LineModel } from '../model/line.ts'
import { overallMeasures, type OverallMeasures } from '../run/overall.ts'
import type { Report } from '../run/report.ts'
import { replicate, type ReplicationOptions } from '../sim/replicate.ts'
import { average, deviation } from '../stats/moments.ts'
import { studentQuantile } from '../stats/quantiles.ts'
import { applyChanges, type Scenario } from './scenario.ts'

export type RankingMeasure = keyof OverallMeasures

/** More output is better; less lead time and less stock are. */
const HIGHER_IS_BETTER: Record<RankingMeasure, boolean> = { throughput: true, leadTime: false, stock: false }

export interface RankingOptions extends ReplicationOptions {
  measure: RankingMeasure
}

/** A baseline and scenarios on it, each simulated under the same seeds: what any ranking of them is read from. */
export interface Trials {
  /** The fingerprint of the baseline model. */
  model: string
  prediction: ReplicationOptions
  baseline: Report[]
  scenarios: { scenario: Scenario; reports: Report[] }[]
}

export interface Outcome {
  /** Means over the replications. */
  measures: OverallMeasures
  /** The bottleneck of most replications. */
  bottleneck: string | null
  /** Whether the line made what was ordered in most replications. */
  keepsUp: boolean
}

export interface ScenarioOutcome extends Outcome {
  scenario: Scenario
  /** The ranking measure against the baseline, as a share of the baseline: +0.02 is two percent more. */
  change: number
  /** Whether that difference stands clear of the chance in the replications; a ranking by anything less is a coin toss. */
  clear: boolean
  /** Whether the bottleneck is another process than the baseline's, or none where there was one. */
  bottleneckMoved: boolean
}

export interface Ranking {
  measure: RankingMeasure
  /** The fingerprint of the baseline model. */
  model: string
  prediction: ReplicationOptions
  baseline: Outcome
  /** Best first on the measure. */
  scenarios: ScenarioOutcome[]
}

/** A difference is clear when chance would give one as large less often than this. */
const CHANCE_OF_A_FLUKE = 0.05

/**
 * Tries each scenario on the baseline with the same seeds as the baseline itself, replication by
 * replication, so that a scenario is compared with the baseline under the same breakdowns and the same
 * slow cycles. This is where the simulating is done; ranking on one measure or another reads the same trials.
 */
export function tryScenarios(baseline: LineModel, scenarios: Scenario[], options: ReplicationOptions): Trials {
  const { seed, replications, durationSeconds } = options
  return {
    model: fingerprint(baseline),
    prediction: { seed, replications, durationSeconds },
    baseline: replicate(baseline, options),
    scenarios: scenarios.map((scenario) => ({
      scenario,
      reports: replicate(applyChanges(baseline, scenario.changes), options),
    })),
  }
}

/** The answer is an order, and how far to believe it; the numbers are only as good as the model. */
export function rank(trials: Trials, measure: RankingMeasure): Ranking {
  const baseline = outcomeOf(trials.baseline)
  const baselineValues = trials.baseline.map((report) => overallMeasures(report)[measure])
  const baselineValue = average(baselineValues)

  const outcomes = trials.scenarios.map(({ scenario, reports }): ScenarioOutcome => {
    const differences = reports.map((report, index) => overallMeasures(report)[measure] - baselineValues[index]!)
    const outcome = outcomeOf(reports)
    return {
      scenario,
      ...outcome,
      change: baselineValue === 0 ? 0 : average(differences) / baselineValue,
      clear: isClear(differences),
      bottleneckMoved: outcome.bottleneck !== baseline.bottleneck,
    }
  })

  const direction = HIGHER_IS_BETTER[measure] ? -1 : 1
  return {
    measure,
    model: trials.model,
    prediction: trials.prediction,
    baseline,
    scenarios: outcomes.toSorted((a, b) => direction * (a.measures[measure] - b.measures[measure])),
  }
}

export function rankScenarios(baseline: LineModel, scenarios: Scenario[], options: RankingOptions): Ranking {
  return rank(tryScenarios(baseline, scenarios, options), options.measure)
}

/** A paired t-test on the differences, replication by replication; one replication can tell nothing. */
function isClear(differences: number[]): boolean {
  const count = differences.length
  if (count < 2) return false
  const standardError = deviation(differences) / Math.sqrt(count)
  return Math.abs(average(differences)) > studentQuantile(1 - CHANCE_OF_A_FLUKE / 2, count - 1) * standardError
}

function outcomeOf(reports: Report[]): Outcome {
  const measures = reports.map(overallMeasures)
  return {
    measures: {
      throughput: average(measures.map((each) => each.throughput)),
      leadTime: average(measures.map((each) => each.leadTime)),
      stock: average(measures.map((each) => each.stock)),
    },
    bottleneck: mostCommon(reports.map((report) => report.bottleneck)),
    keepsUp: mostCommon(reports.map((report) => report.service.keepsUp)),
  }
}

function mostCommon<T>(values: T[]): T {
  const counts = new Map<T, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
}
