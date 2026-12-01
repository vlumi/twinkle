import type { Parameter } from '../calibrate/calibrate.ts'
import { scaled } from '../model/distribution.ts'
import type { LineModel, Process } from '../model/line.ts'
import { overallMeasures, type OverallMeasures } from '../run/overall.ts'
import type { Report } from '../run/report.ts'
import { replicate } from '../sim/replicate.ts'
import { average } from '../stats/moments.ts'

export type Lever = Exclude<Parameter, 'stock' | 'cycle time spread'>

/** How much the line's measures move when one parameter of one process does. */
export interface Sensitivity {
  where: string
  parameter: Lever
  /** The percent each measure changes for one percent more of the parameter. */
  elasticity: OverallMeasures
}

export interface SensitivityOptions {
  seed: number
  replications: number
  durationSeconds: number
  /** The share by which each parameter is raised; a tenth unless said otherwise. */
  step?: number
}

/**
 * Raises one parameter at a time and simulates again with the same seeds, so that what differs between
 * the two predictions is the parameter and not the luck of the draw. The most influential come first.
 */
export function sensitivities(model: LineModel, options: SensitivityOptions): Sensitivity[] {
  const step = options.step ?? 0.1
  const predict = (line: LineModel): OverallMeasures => meanOf(replicate(line, options))
  const baseline = predict(model)

  return model.processes
    .flatMap((process, index) =>
      leversOf(process).map(({ parameter, raise }): Sensitivity => {
        const raised = predict({ ...model, processes: model.processes.with(index, raise(1 + step)) })
        return {
          where: process.id,
          parameter,
          elasticity: {
            throughput: elasticity(baseline.throughput, raised.throughput, step),
            leadTime: elasticity(baseline.leadTime, raised.leadTime, step),
            stock: elasticity(baseline.stock, raised.stock, step),
          },
        }
      }),
    )
    .toSorted((a, b) => weight(b) - weight(a))
}

/** The largest of a parameter's effects, whichever measure it falls on. */
export function weight(sensitivity: Sensitivity): number {
  return Math.max(...Object.values(sensitivity.elasticity).map(Math.abs))
}

interface LeverOf {
  parameter: Lever
  raise: (factor: number) => Process
}

function leversOf(process: Process): LeverOf[] {
  const { changeover, failures } = process
  return [
    { parameter: 'cycle time', raise: (factor) => ({ ...process, cycleTime: scaled(process.cycleTime, factor) }) },
    ...(changeover
      ? [
          {
            parameter: 'changeover' as const,
            raise: (factor: number) => ({ ...process, changeover: scaled(changeover, factor) }),
          },
        ]
      : []),
    ...(failures
      ? [
          {
            parameter: 'time between failures' as const,
            raise: (factor: number) => ({
              ...process,
              failures: { ...failures, timeBetween: scaled(failures.timeBetween, factor) },
            }),
          },
          {
            parameter: 'time to repair' as const,
            raise: (factor: number) => ({
              ...process,
              failures: { ...failures, timeToRepair: scaled(failures.timeToRepair, factor) },
            }),
          },
        ]
      : []),
  ]
}

function meanOf(reports: Report[]): OverallMeasures {
  const measures = reports.map(overallMeasures)
  return {
    throughput: average(measures.map((each) => each.throughput)),
    leadTime: average(measures.map((each) => each.leadTime)),
    stock: average(measures.map((each) => each.stock)),
  }
}

function elasticity(before: number, after: number, step: number): number {
  return before === 0 ? 0 : (after / before - 1) / step
}
