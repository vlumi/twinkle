import { InputError } from '../input-error.ts'
import { machinesOf, type LineModel } from '../model/line.ts'
import { CUSTOMER } from '../model/places.ts'
import type { LineEvent, Run } from '../run/run.ts'
import { ProcessTime } from '../run/tally.ts'

/** What runs show of a line, pooled: the raw material of calibration. */
export interface Observations {
  processes: Map<string, ProcessObservations>
  /** Per process id, and for the customer: the stock counted at the start of each run that has a stock count. */
  stockCounts: Map<string, number[]>
}

export interface ProcessObservations {
  /** Seconds from start to finish of each piece, without the breakdowns in between. */
  cycles: number[]
  changeovers: number[]
  repairs: number[]
  failures: number
  /** Time not spent broken down, of all the machines of the process together: what the failures are counted against. */
  upSeconds: number
}

export function observe(runs: Run[], model: LineModel): Observations {
  const places = [...model.processes.map((process) => process.id), CUSTOMER]
  const observers = new Map(
    model.processes.map((process) => [process.id, new ProcessObserver(process.id, machinesOf(process))]),
  )
  const stockCounts = new Map(places.map((place) => [place, [] as number[]]))

  const known = <T>(found: T | undefined, id: string): T => {
    if (found === undefined) throw new InputError(`the run mentions "${id}", which the line does not have`)
    return found
  }

  for (const run of runs) {
    const counted = new Map(places.map((place) => [place, 0]))
    let hasCount = false
    for (const event of run.events) {
      if (event.kind === 'counted') {
        counted.set(event.before, known(counted.get(event.before), event.before) + 1)
        hasCount = true
      }
      if ('process' in event) known(observers.get(event.process), event.process).see(event)
    }
    for (const observer of observers.values()) observer.endRun(run.durationSeconds)
    if (hasCount) {
      for (const place of places) stockCounts.get(place)!.push(counted.get(place)!)
    }
  }

  return {
    processes: new Map([...observers].map(([id, observer]) => [id, observer.observations])),
    stockCounts,
  }
}

/** A process through the runs: what its machines show, pooled, since they are taken to be alike. */
class ProcessObserver {
  readonly observations: ProcessObservations = { cycles: [], changeovers: [], repairs: [], failures: 0, upSeconds: 0 }
  private readonly id: string
  private readonly machines: MachineObserver[]

  constructor(id: string, machines: number) {
    this.id = id
    this.machines = Array.from({ length: machines }, () => new MachineObserver(this.observations))
  }

  see(event: Extract<LineEvent, { process: string }>): void {
    const machine = this.machines[(event.machine ?? 1) - 1]
    if (!machine) {
      throw new InputError(
        `the run mentions machine ${event.machine} of "${this.id}", which has ${this.machines.length}`,
      )
    }
    machine.see(event)
  }

  endRun(durationSeconds: number): void {
    for (const machine of this.machines) machine.endRun(durationSeconds)
  }
}

/**
 * Follows one machine through the runs. A cycle, changeover or repair counts when both its ends fall in
 * the same run: one cut short by the end of a run, or already under way when a run begins, says nothing
 * of its length.
 */
class MachineObserver {
  private readonly observations: ProcessObservations
  private time = new ProcessTime()
  private busyAtStart = 0
  private changingAtStart = 0
  private downSince = 0

  constructor(observations: ProcessObservations) {
    this.observations = observations
  }

  see(event: Extract<LineEvent, { process: string }>): void {
    this.time.advance(event.at)
    switch (event.kind) {
      case 'started':
        this.time.processing = true
        this.busyAtStart = this.time.secondsOf('busy')
        break
      case 'finished':
        if (this.time.processing) this.observations.cycles.push(this.time.secondsOf('busy') - this.busyAtStart)
        this.time.processing = false
        break
      case 'changeoverStarted':
        this.time.changing = true
        this.changingAtStart = this.time.secondsOf('changeover')
        break
      case 'changeoverFinished':
        if (this.time.changing) {
          this.observations.changeovers.push(this.time.secondsOf('changeover') - this.changingAtStart)
        }
        this.time.changing = false
        break
      case 'down':
        this.time.down = true
        this.downSince = event.at
        this.observations.failures++
        break
      case 'up':
        if (this.time.down) this.observations.repairs.push(event.at - this.downSince)
        this.time.down = false
        break
    }
  }

  endRun(durationSeconds: number): void {
    this.time.advance(durationSeconds)
    this.observations.upSeconds += durationSeconds - this.time.secondsOf('down')
    this.time = new ProcessTime()
  }
}
