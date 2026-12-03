import type { RunOrigin } from './run.ts'

/** The measures of one run, simulated or recorded, all taken from its events in the same way. */
export interface Report extends RunOrigin {
  /** Pieces off the last process, per shift. */
  throughputPerShift: number
  /** The timeline ladder added up: the mean wait in every buffer plus the mean cycle of every process. */
  leadTimeSeconds: number
  valueAddedSeconds: number
  processes: ProcessReport[]
  finishedGoods: BufferReport
  service: ServiceReport
  /** The most occupied process, or null when no process stands out from the next one. */
  bottleneck: string | null
  stockSampleSeconds: number
}

export interface ProcessReport {
  id: string
  inbound: BufferReport
  completed: number
  /** Mean time from start to finish of a piece, without the breakdowns in between. */
  cycleSeconds: number
  /** Mean length of a changeover, without the breakdowns in between; zero when there was none. */
  changeoverSeconds: number
  timeShares: TimeShares
}

/** How a process spent the run; the four shares add up to one. */
export interface TimeShares {
  busy: number
  changeover: number
  down: number
  idle: number
}

export interface BufferReport {
  /** The time pieces spent here over the pieces that left: the wait of a piece, those still waiting counted in. */
  waitingSeconds: number
  stock: StockReport
}

export interface StockReport {
  mean: number
  max: number
  /** The level every `stockSampleSeconds`, from the start of the run to its end. */
  series: number[]
}

export interface ServiceReport {
  orders: number
  /** The share of orders shipped from stock the moment they came in. */
  fillRate: number
  /** Orders still waiting at the end of the run. */
  backlog: number
  /** Whether the line made what was ordered: when it did, demand limits its output and no process does. */
  keepsUp: boolean
}
