import { mean, standardDeviation, type Distribution } from '../model/distribution.ts'
import type { Buffer, Failures, LineModel, Process } from '../model/line.ts'
import { CUSTOMER, type Run } from '../run/run.ts'
import { observe, type ProcessObservations } from './observe.ts'

export interface Calibration {
  /** The nominal model with every parameter the runs could tell replaced by what they showed. */
  model: LineModel
  differences: Difference[]
}

export type Parameter =
  'cycle time' | 'cycle time spread' | 'changeover' | 'time between failures' | 'time to repair' | 'stock'

export interface Difference {
  /** A process id, or the customer for finished goods. */
  where: string
  parameter: Parameter
  nominal: number
  calibrated: number
  /** How many observations the calibrated value rests on. */
  samples: number
}

/** A spread needs at least this many observations before it replaces the nominal one. */
const ENOUGH_FOR_SPREAD = 10

export function calibrate(nominal: LineModel, runs: Run[]): Calibration {
  const observations = observe(runs, nominal)
  const differences: Difference[] = []

  const calibratedBuffer = (buffer: Buffer, where: string): Buffer => {
    const counts = observations.stockCounts.get(where)!
    if (counts.length === 0) return buffer
    const stock = Math.round(average(counts))
    differences.push({
      where,
      parameter: 'stock',
      nominal: buffer.initialStock,
      calibrated: stock,
      samples: counts.length,
    })
    return { ...buffer, initialStock: Math.min(stock, buffer.capacity ?? stock) }
  }

  const calibratedProcess = (process: Process): Process => {
    const seen = observations.processes.get(process.id)!
    const note = (parameter: Parameter, before: number, after: number, samples: number) =>
      differences.push({ where: process.id, parameter, nominal: before, calibrated: after, samples })

    const inbound = calibratedBuffer(process.inbound, process.id)

    const cycleTime = fitted(process.cycleTime, seen.cycles)
    note('cycle time', mean(process.cycleTime), mean(cycleTime), seen.cycles.length)
    note('cycle time spread', standardDeviation(process.cycleTime), standardDeviation(cycleTime), seen.cycles.length)

    const changeover = process.changeover && fitted(process.changeover, seen.changeovers)
    if (process.changeover && changeover) {
      note('changeover', mean(process.changeover), mean(changeover), seen.changeovers.length)
    }

    const failures = process.failures && calibratedFailures(process.failures, seen)
    if (process.failures && failures) {
      note('time between failures', mean(process.failures.timeBetween), mean(failures.timeBetween), seen.failures)
      note('time to repair', mean(process.failures.timeToRepair), mean(failures.timeToRepair), seen.repairs.length)
    }

    return { ...process, inbound, cycleTime, ...(changeover && { changeover }), ...(failures && { failures }) }
  }

  const model: LineModel = {
    ...nominal,
    processes: nominal.processes.map(calibratedProcess),
    finishedGoods: calibratedBuffer(nominal.finishedGoods, CUSTOMER),
  }
  return { model, differences }
}

/**
 * The time between failures is the time up over the number of failures, which stays right when a run ends
 * between two of them; the mean of the gaps seen would leave the longest, unfinished one out.
 */
function calibratedFailures(nominal: Failures, seen: ProcessObservations): Failures {
  return {
    timeBetween:
      seen.failures === 0 ? nominal.timeBetween : withMean(nominal.timeBetween, seen.upSeconds / seen.failures),
    timeToRepair: fitted(nominal.timeToRepair, seen.repairs),
  }
}

/** The nominal distribution refitted to the samples by their moments, keeping its family. */
function fitted(nominal: Distribution, samples: number[]): Distribution {
  if (samples.length === 0) return nominal
  const refitted = withMean(nominal, average(samples))
  if (refitted.kind !== 'normal' && refitted.kind !== 'lognormal') return refitted
  return samples.length < ENOUGH_FOR_SPREAD ? refitted : { ...refitted, sd: rounded(sampleDeviation(samples)) }
}

/** Moves the mean and keeps the coefficient of variation. */
function withMean(distribution: Distribution, to: number): Distribution {
  const value = rounded(to)
  switch (distribution.kind) {
    case 'constant':
      return { kind: 'constant', value }
    case 'exponential':
      return { kind: 'exponential', mean: value }
    case 'normal':
    case 'lognormal':
      return { kind: distribution.kind, mean: value, sd: rounded((distribution.sd / distribution.mean) * to) }
  }
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function sampleDeviation(values: number[]): number {
  const center = average(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - center) ** 2, 0) / (values.length - 1))
}

/** To the millisecond: the model is read by people too. */
function rounded(seconds: number): number {
  return Math.round(seconds * 1000) / 1000
}
