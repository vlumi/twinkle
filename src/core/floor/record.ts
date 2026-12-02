import { fingerprint } from '../model/fingerprint.ts'
import type { LineModel } from '../model/line.ts'
import type { Run } from '../run/run.ts'
import { derivedSeed } from '../sim/random.ts'
import { simulate } from '../sim/simulate.ts'
import { type FloorEffects } from './effects.ts'
import { hiddenLine } from './hidden.ts'

export interface ShiftOptions {
  seed: number
  effects: FloorEffects
}

/**
 * One shift on the floor, as the events a real line would report. Every shift starts from the stock count
 * of the hidden line; the seed sets what happens during it. The floor draws from a domain of its own: no
 * seed given to the simulator reproduces the luck of a shift, whatever number the two happen to share.
 */
export function recordShift(nominal: LineModel, options: ShiftOptions): Run {
  const hidden = hiddenLine(nominal, options.effects)
  const run = simulate(hidden.line, {
    seed: derivedSeed(options.seed, 'floor'),
    durationSeconds: nominal.shiftSeconds,
    disturbances: {
      cycleFactor: (process, at) => 1 + hidden.drift[process]! * (at / nominal.shiftSeconds),
      sharedOperators: hidden.sharedOperator ? [hidden.sharedOperator] : [],
    },
  })
  return {
    ...run,
    line: nominal.name,
    model: fingerprint(nominal),
    source: 'floor',
    seed: options.seed,
    conditions: { ...options.effects },
  }
}
