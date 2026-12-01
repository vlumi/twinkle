import type { LineModel } from '../model/line.ts'
import type { Run } from '../run/run.ts'
import { simulate } from '../sim/simulate.ts'
import { hiddenLine, type FloorEffects } from './hidden.ts'

export interface ShiftOptions {
  seed: number
  effects: FloorEffects
}

/**
 * One shift on the floor, as the events a real line would report. Every shift starts from the stock count
 * of the hidden line; the seed sets what happens during it.
 */
export function recordShift(nominal: LineModel, options: ShiftOptions): Run {
  const hidden = hiddenLine(nominal, options.effects)
  const run = simulate(hidden.line, {
    seed: options.seed,
    durationSeconds: nominal.shiftSeconds,
    disturbances: {
      cycleFactor: (process, at) => 1 + hidden.drift[process]! * (at / nominal.shiftSeconds),
      sharedOperators: hidden.sharedOperator ? [hidden.sharedOperator] : [],
    },
  })
  return { ...run, line: nominal.name, source: 'floor' }
}
