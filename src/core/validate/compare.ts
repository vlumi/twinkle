import type { LineModel } from '../model/line.ts'
import { taktSeconds } from '../model/nominal.ts'
import type { BufferReport, ProcessReport, Report } from '../run/report.ts'
import { average, deviation, sum } from '../stats/moments.ts'

export type Measure = 'throughput' | 'lead time' | 'stock' | 'wait' | 'cycle time' | 'occupied'

/** One measure of the measured run against the same measure of the simulated ones. */
export interface Comparison {
  measure: Measure
  measured: number
  /** The mean over the replications. */
  predicted: number
  /** Their standard deviation: how much one shift differs from the next by chance alone. */
  spread: number
  /** The largest difference that still counts as agreement. */
  tolerance: number
  holds: boolean
}

export interface Comparisons {
  overall: Comparison[]
  processes: { id: string; comparisons: Comparison[] }[]
  finishedGoods: Comparison[]
}

/**
 * A measured shift is one draw: it may sit this many spreads from the mean of the replications, and as far
 * from it as the furthest replication does, since a shift with one long breakdown is no normal draw.
 */
const TOLERATED_SPREADS = 3
/** Closer than this share of the prediction is agreement, however little the replications vary. */
const EQUIVALENT_SHARE = 0.02
/** Two points of a process's time. */
const OCCUPIED_FLOOR = 0.02

export function compare(measured: Report, replications: Report[], model: LineModel): Comparisons {
  const takt = taktSeconds(model)

  const comparison = (measure: Measure, of: (report: Report) => number, floor = 0): Comparison => {
    const predictions = replications.map(of)
    const predicted = average(predictions)
    const spread = deviation(predictions)
    const furthest = Math.max(...predictions.map((prediction) => Math.abs(prediction - predicted)))
    const tolerance = Math.max(TOLERATED_SPREADS * spread, furthest, EQUIVALENT_SHARE * Math.abs(predicted), floor)
    const value = of(measured)
    return { measure, measured: value, predicted, spread, tolerance, holds: Math.abs(value - predicted) <= tolerance }
  }

  /** A wait shorter than one takt and a stock of less than one piece are not worth telling apart. */
  const buffer = (of: (report: Report) => BufferReport): Comparison[] => [
    comparison('wait', (report) => of(report).waitingSeconds, takt),
    comparison('stock', (report) => of(report).stock.mean, 1),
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

export interface OverallMeasures {
  /** Pieces per shift. */
  throughput: number
  /** Seconds. */
  leadTime: number
  /** Pieces in all buffers together, on average. */
  stock: number
}

/** The measures of the line as a whole: what a validation scores and a sensitivity analysis watches. */
export function overallMeasures(report: Report): OverallMeasures {
  return {
    throughput: report.throughputPerShift,
    leadTime: report.leadTimeSeconds,
    stock: sum(report.processes.map((process) => process.inbound.stock.mean)) + report.finishedGoods.stock.mean,
  }
}

function occupied(process: ProcessReport): number {
  return 1 - process.timeShares.idle
}
