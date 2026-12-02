import { calibrate, type Difference } from '../calibrate/calibrate.ts'
import { observe } from '../calibrate/observe.ts'
import { InputError } from '../input-error.ts'
import type { Buffer, LineModel } from '../model/line.ts'
import { CUSTOMER } from '../model/places.ts'
import { measure } from '../run/measure.ts'
import type { Run, RunOrigin } from '../run/run.ts'
import { replicate } from '../sim/replicate.ts'
import { average } from '../stats/moments.ts'
import { compare, excess, type Comparison, type Comparisons } from './compare.ts'

export interface ValidationOptions {
  /** How many shifts to simulate for the prediction. */
  replications?: number
  /** The seed of the first replication; the others count up from it. */
  seed?: number
}

/** A model fitted to some runs, tried against a run it has not seen. */
export interface Validation extends Comparisons {
  calibratedOn: RunOrigin[]
  against: RunOrigin
  prediction: { seed: number; replications: number; durationSeconds: number }
  /** The calibrated model, starting from the stock counted at the start of the run it is tried against. */
  model: LineModel
  /** What the calibration changed, and on how many observations. */
  differences: Difference[]
  /** The mean relative error of the overall measures. */
  errorScore: number
  /** Whether every measure agrees with the run: of the line, of each process and of the finished goods. */
  holds: boolean
  /** The process whose measures are furthest outside what the model allows, or null when all are inside. */
  errorLivesAt: string | null
}

export function validate(
  nominal: LineModel,
  calibrationRuns: Run[],
  against: Run,
  options: ValidationOptions = {},
): Validation {
  const seed = options.seed ?? 1
  const replications = options.replications ?? 50
  if (calibrationRuns.some((run) => isSameRun(run, against))) {
    throw new InputError('the run to try the model against is one of the runs it is calibrated on')
  }

  const calibration = calibrate(nominal, calibrationRuns)
  const model = startingFrom(calibration.model, against)
  const predictions = replicate(model, { seed, replications, durationSeconds: against.durationSeconds })
  const comparisons = compare(measure(against, model), predictions, model)

  return {
    calibratedOn: calibrationRuns.map(originOf),
    against: originOf(against),
    prediction: { seed, replications, durationSeconds: against.durationSeconds },
    model,
    differences: calibration.differences,
    ...comparisons,
    errorScore: average(comparisons.overall.map(relativeError)),
    holds: all(comparisons).every((comparison) => comparison.holds),
    errorLivesAt: worstProcess(comparisons),
  }
}

/**
 * The stock on hand at the start of a run is the state the prediction starts from, not a parameter the
 * model was fitted to: the run stays unseen even though its first count is read.
 */
function startingFrom(model: LineModel, run: Run): LineModel {
  const { stockCounts } = observe([run], model)
  const startingWith = (buffer: Buffer, place: string): Buffer => {
    const [counted] = stockCounts.get(place)!
    return counted === undefined ? buffer : { ...buffer, initialStock: Math.min(counted, buffer.capacity ?? counted) }
  }
  return {
    ...model,
    processes: model.processes.map((process) => ({ ...process, inbound: startingWith(process.inbound, process.id) })),
    finishedGoods: startingWith(model.finishedGoods, CUSTOMER),
  }
}

/** Runs of one origin with the same events to the last are one run, however many times it was read. */
function isSameRun(a: Run, b: Run): boolean {
  return (
    a.source === b.source &&
    a.seed === b.seed &&
    a.durationSeconds === b.durationSeconds &&
    a.events.length === b.events.length &&
    JSON.stringify(a.events.at(-1)) === JSON.stringify(b.events.at(-1))
  )
}

function originOf(run: Run): RunOrigin {
  const { line, source, seed, durationSeconds } = run
  return { line, source, seed, durationSeconds }
}

function all(comparisons: Comparisons): Comparison[] {
  return [
    ...comparisons.overall,
    ...comparisons.processes.flatMap((process) => process.comparisons),
    ...comparisons.finishedGoods,
  ]
}

function relativeError(comparison: Comparison): number {
  if (comparison.predicted === 0) return comparison.measured === 0 ? 0 : 1
  return Math.abs(comparison.measured - comparison.predicted) / Math.abs(comparison.predicted)
}

function worstProcess(comparisons: Comparisons): string | null {
  const worst = comparisons.processes
    .map((process) => ({ id: process.id, excess: Math.max(...process.comparisons.map(excess)) }))
    .reduce((a, b) => (b.excess > a.excess ? b : a))
  return worst.excess > 1 ? worst.id : null
}
