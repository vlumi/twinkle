import type { Distribution } from '../model/distribution.ts'
import type { Buffer, LineModel, Process } from '../model/line.ts'
import { nominalNumbers } from '../model/nominal.ts'
import { Random } from '../sim/random.ts'

/** The ways in which the floor differs from the nominal model, each of which can be switched off. */
export interface FloorEffects {
  /** The true parameters are not the nominal ones. */
  noise: boolean
  /** Cycles get slower over a shift. */
  drift: boolean
  /** Two processes share one operator, which the model has no way to say. */
  sharedOperator: boolean
}

export const ALL_EFFECTS: FloorEffects = { noise: true, drift: true, sharedOperator: true }
export const NO_EFFECTS: FloorEffects = { noise: false, drift: false, sharedOperator: false }

/** The line as it really is. Nothing outside the floor gets to see this; the twin has to find it in the events. */
export interface HiddenLine {
  line: LineModel
  /** Per process, how much longer a cycle takes at the end of a shift than at its start, as a share. */
  drift: Record<string, number>
  sharedOperator: string[] | undefined
}

/** One plant per nominal model: the same model always hides the same line. */
const PLANT_SEED = 20261201

type Range = readonly [low: number, high: number]

const CYCLE_MEAN: Range = [0.96, 1.08]
const CYCLE_SPREAD: Range = [1, 1.5]
const CHANGEOVER: Range = [1, 1.2]
const TIME_BETWEEN_FAILURES: Range = [0.75, 1.1]
const TIME_TO_REPAIR: Range = [0.9, 1.3]
const STOCK: Range = [0.7, 1.3]
const DRIFT: Range = [0.02, 0.08]

export function hiddenLine(nominal: LineModel, effects: FloorEffects): HiddenLine {
  const plant = new Random(PLANT_SEED)
  const within = (random: Random, [low, high]: Range): number => low + (high - low) * random.next()

  const noisyBuffer = (buffer: Buffer, random: Random): Buffer => {
    const stock = Math.round(buffer.initialStock * within(random, STOCK))
    return { ...buffer, initialStock: Math.min(stock, buffer.capacity ?? stock) }
  }

  const noisyProcess = (process: Process): Process => {
    const random = plant.stream(process.id)
    return {
      ...process,
      inbound: noisyBuffer(process.inbound, random),
      cycleTime: skewed(process.cycleTime, within(random, CYCLE_MEAN), within(random, CYCLE_SPREAD)),
      ...(process.changeover && { changeover: skewed(process.changeover, within(random, CHANGEOVER)) }),
      ...(process.failures && {
        failures: {
          timeBetween: skewed(process.failures.timeBetween, within(random, TIME_BETWEEN_FAILURES)),
          timeToRepair: skewed(process.failures.timeToRepair, within(random, TIME_TO_REPAIR)),
        },
      }),
    }
  }

  const line: LineModel = effects.noise
    ? {
        ...nominal,
        processes: nominal.processes.map(noisyProcess),
        finishedGoods: noisyBuffer(nominal.finishedGoods, plant.stream('finished goods')),
      }
    : nominal

  const drift = Object.fromEntries(
    nominal.processes.map((process) => [
      process.id,
      effects.drift ? within(plant.stream(`${process.id}:drift`), DRIFT) : 0,
    ]),
  )

  return { line, drift, sharedOperator: effects.sharedOperator ? leastLoadedPair(nominal) : undefined }
}

/** Scales the mean, and the spread around it by a further factor. */
function skewed(distribution: Distribution, mean: number, spread = 1): Distribution {
  switch (distribution.kind) {
    case 'constant':
      return { kind: 'constant', value: distribution.value * mean }
    case 'exponential':
      return { kind: 'exponential', mean: distribution.mean * mean }
    case 'normal':
    case 'lognormal':
      return { kind: distribution.kind, mean: distribution.mean * mean, sd: distribution.sd * mean * spread }
  }
}

/** The two processes with the most time to spare are the ones a plant would put under one operator. */
function leastLoadedPair(nominal: LineModel): string[] | undefined {
  if (nominal.processes.length < 2) return undefined
  return nominalNumbers(nominal)
    .processes.toSorted((a, b) => a.utilization - b.utilization)
    .slice(0, 2)
    .map((process) => process.id)
}
