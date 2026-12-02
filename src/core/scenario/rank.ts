import type { LineModel } from '../model/line.ts'
import { overallMeasures, type OverallMeasures } from '../run/overall.ts'
import type { Report } from '../run/report.ts'
import { replicate } from '../sim/replicate.ts'
import { average, deviation } from '../stats/moments.ts'
import { studentQuantile } from '../stats/quantiles.ts'
import { applyChanges, type Scenario } from './scenario.ts'

export type RankingMeasure = keyof OverallMeasures

/** More output is better; less lead time and less stock are. */
const HIGHER_IS_BETTER: Record<RankingMeasure, boolean> = { throughput: true, leadTime: false, stock: false }

export interface RankingOptions {
  measure: RankingMeasure
  seed: number
  replications: number
  durationSeconds: number
}

export interface Outcome {
  /** Means over the replications. */
  measures: OverallMeasures
  /** The bottleneck of most replications. */
  bottleneck: string | null
}

export interface ScenarioOutcome extends Outcome {
  scenario: Scenario
  /** The ranking measure against the baseline, as a share of the baseline: +0.02 is two percent more. */
  change: number
  /** Whether that difference stands clear of the chance in the replications; a ranking by anything less is a coin toss. */
  clear: boolean
}

export interface Ranking {
  measure: RankingMeasure
  prediction: { seed: number; replications: number; durationSeconds: number }
  baseline: Outcome
  /** Best first on the measure. */
  scenarios: ScenarioOutcome[]
}

/** A difference is clear when chance would give one as large less often than this. */
const CHANCE_OF_A_FLUKE = 0.05

/**
 * Tries each scenario on the baseline with the same seeds as the baseline itself, replication by
 * replication, so that a scenario is compared with the baseline under the same breakdowns and the same
 * slow cycles. The answer is an order, and how far to believe it; the numbers are only as good as the model.
 */
export function rankScenarios(baseline: LineModel, scenarios: Scenario[], options: RankingOptions): Ranking {
  const { measure, seed, replications, durationSeconds } = options
  const baselineReports = replicate(baseline, options)
  const baselineValues = baselineReports.map((report) => overallMeasures(report)[measure])

  const outcomes = scenarios.map((scenario): ScenarioOutcome => {
    const reports = replicate(applyChanges(baseline, scenario.changes), options)
    const differences = reports.map((report, index) => overallMeasures(report)[measure] - baselineValues[index]!)
    const baselineValue = average(baselineValues)
    return {
      scenario,
      ...outcomeOf(reports),
      change: baselineValue === 0 ? 0 : average(differences) / baselineValue,
      clear: isClear(differences),
    }
  })

  const direction = HIGHER_IS_BETTER[measure] ? -1 : 1
  return {
    measure,
    prediction: { seed, replications, durationSeconds },
    baseline: outcomeOf(baselineReports),
    scenarios: outcomes.toSorted((a, b) => direction * (a.measures[measure] - b.measures[measure])),
  }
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
  }
}

function mostCommon<T>(values: T[]): T {
  const counts = new Map<T, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
}
