import type { LineModel } from '../model/line.ts'
import { measure } from '../run/measure.ts'
import type { Report } from '../run/report.ts'
import { simulate } from './simulate.ts'

export interface ReplicationOptions {
  /** The seed of the first replication; the others count up from it. */
  seed: number
  replications: number
  durationSeconds: number
}

/** The same line simulated again and again with different seeds, each run measured: what chance alone does to it. */
export function replicate(model: LineModel, options: ReplicationOptions): Report[] {
  return Array.from({ length: options.replications }, (_, index) => {
    const run = simulate(model, { seed: options.seed + index, durationSeconds: options.durationSeconds })
    return measure(run, model)
  })
}
