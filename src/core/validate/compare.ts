import type { LineModel } from '../model/line.ts'
import { taktSeconds } from '../model/nominal.ts'
import { overallMeasures } from '../run/overall.ts'
import type { BufferReport, ProcessReport, Report } from '../run/report.ts'
import { average, deviation, sum } from '../stats/moments.ts'
import { studentQuantile } from '../stats/quantiles.ts'

export type Measure = 'throughput' | 'lead time' | 'stock' | 'wait' | 'cycle time' | 'occupied'

/** One measure of the measured run against the same measure of the simulated ones. */
export interface Comparison {
  measure: Measure
  measured: number
  /** The mean over the replications. */
  predicted: number
  /** Their standard deviation: how much one shift differs from the next by chance alone. */
  spread: number
  /** The largest difference, on the side the measured value lies, that still counts as agreement. */
  tolerance: number
  holds: boolean
  /**
   * Whether the comparison could have told a difference worth telling. Where chance alone moves a measure
   * by more than a quarter of its prediction, agreement says little, and is not a reason for trust.
   */
  sharp: boolean
}

export interface Comparisons {
  overall: Comparison[]
  processes: { id: string; comparisons: Comparison[] }[]
  finishedGoods: Comparison[]
}

/** The chance that a correct model is found off somewhere, over all the comparisons of a validation together. */
const FALSE_ALARMS = 0.05
/** Closer than this share of the prediction is agreement, however little the replications vary. */
const EQUIVALENT_SHARE = 0.02
/** Two points of a process's time. */
const OCCUPIED_FLOOR = 0.02
/** A comparison is sharp when its tolerance is within this share of the prediction. */
const SHARP_SHARE = 0.25
const COMPARISONS_PER_PROCESS = 3
const OTHER_COMPARISONS = 4

/**
 * The measured run is one more draw from what the replications are draws of, if the model is right. Each
 * measure may then lie within a prediction interval around their mean: Student's t for the number of
 * replications, at a level that shares the allowed false alarms among all the comparisons (Bonferroni),
 * and with the spread taken separately above and below the mean, since a shift with one long breakdown
 * leans to one side. The interval does not widen as replications are added.
 */
export function compare(measured: Report, replications: Report[], model: LineModel): Comparisons {
  const takt = taktSeconds(model)
  const count = replications.length
  const comparisons = model.processes.length * COMPARISONS_PER_PROCESS + OTHER_COMPARISONS
  const spreads =
    count < 2
      ? Number.POSITIVE_INFINITY
      : studentQuantile(1 - FALSE_ALARMS / (2 * comparisons), count - 1) * Math.sqrt(1 + 1 / count)

  const comparison = (measure: Measure, of: (report: Report) => number, floor = 0): Comparison => {
    const predictions = replications.map(of)
    const predicted = average(predictions)
    const value = of(measured)
    const margin = Math.max(EQUIVALENT_SHARE * Math.abs(predicted), floor, SMALLEST_TOLERANCE)
    const chance =
      spreads === Number.POSITIVE_INFINITY ? spreads : spreads * sideDeviation(predictions, predicted, value)
    const tolerance = Math.max(chance, margin)
    return {
      measure,
      measured: value,
      predicted,
      spread: deviation(predictions),
      tolerance,
      holds: Math.abs(value - predicted) <= tolerance,
      sharp: tolerance <= Math.max(SHARP_SHARE * Math.abs(predicted), margin),
    }
  }

  /**
   * A wait shorter than one takt is not worth telling apart. The stock of a buffer is its wait seen from the
   * other side, so it is not compared again: one buffer gets one verdict.
   */
  const buffer = (of: (report: Report) => BufferReport): Comparison[] => [
    comparison('wait', (report) => of(report).waitingSeconds, takt),
  ]

  return {
    overall: [
      comparison('throughput', (report) => overallMeasures(report).throughput),
      comparison('lead time', (report) => overallMeasures(report).leadTime),
      comparison('stock', (report) => overallMeasures(report).stock, 1),
    ],
    processes: model.processes.map((process, index) => {
      const of = (report: Report): ProcessReport => report.processes[index]!
      return {
        id: process.id,
        comparisons: [
          ...buffer((report) => of(report).inbound),
          comparison('cycle time', (report) => of(report).cycleSeconds),
          comparison('occupied', (report) => occupied(of(report)), OCCUPIED_FLOOR),
        ],
      }
    }),
    finishedGoods: buffer((report) => report.finishedGoods),
  }
}

/** How far outside its tolerance a comparison falls: one is the edge, above it the comparison is off. */
export function excess(comparison: Comparison): number {
  return Math.abs(comparison.measured - comparison.predicted) / comparison.tolerance
}

/** So that a measure predicted at exactly nothing, with no spread, still has an edge to be outside of. */
const SMALLEST_TOLERANCE = 1e-9

/**
 * The standard deviation of the predictions on the side of their mean where the value lies: twice the
 * squared distances on that side, which for a symmetric sample is the ordinary deviation.
 */
function sideDeviation(predictions: number[], center: number, value: number): number {
  const side = Math.sign(value - center) || 1
  const squares = predictions.map((prediction) => ((prediction - center) * side > 0 ? (prediction - center) ** 2 : 0))
  return Math.sqrt((2 * sum(squares)) / (predictions.length - 1))
}

function occupied(process: ProcessReport): number {
  return 1 - process.timeShares.idle
}
