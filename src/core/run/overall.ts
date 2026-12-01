import { sum } from '../stats/moments.ts'
import type { Report } from './report.ts'

/** The measures of the line as a whole: what a validation scores, a sensitivity analysis watches and a ranking orders by. */
export interface OverallMeasures {
  /** Pieces per shift. */
  throughput: number
  /** Seconds. */
  leadTime: number
  /** Pieces in all buffers together, on average. */
  stock: number
}

export function overallMeasures(report: Report): OverallMeasures {
  return {
    throughput: report.throughputPerShift,
    leadTime: report.leadTimeSeconds,
    stock: sum(report.processes.map((process) => process.inbound.stock.mean)) + report.finishedGoods.stock.mean,
  }
}
