import type { LineModel } from '../model/line.ts'
import { CUSTOMER } from '../model/places.ts'
import type { LineEvent, Run } from '../run/run.ts'
import { ProcessTime } from '../run/tally.ts'

/** What runs show of a line, pooled: the raw material of calibration. */
export interface Observations {
  processes: Map<string, ProcessObservations>
  /** Per process id, and for the customer: the stock counted at the start of each run. */
  stockCounts: Map<string, number[]>
}

export interface ProcessObservations {
  /** Seconds from start to finish of each piece, without the breakdowns in between. */
  cycles: number[]
  changeovers: number[]
  repairs: number[]
  failures: number
  /** Time not spent broken down: what the failures are counted against. */
  upSeconds: number
}

export function observe(runs: Run[], model: LineModel): Observations {
  const places = [...model.processes.map((process) => process.id), CUSTOMER]
  const observers = new Map(model.processes.map((process) => [process.id, new ProcessObserver()]))
  const stockCounts = new Map(places.map((place) => [place, [] as number[]]))

  for (const run of runs) {
    const counted = new Map(places.map((place) => [place, 0]))
    for (const event of run.events) {
      if (event.kind === 'counted') counted.set(event.before, (counted.get(event.before) ?? 0) + 1)
      if ('process' in event) observers.get(event.process)?.see(event)
    }
    for (const observer of observers.values()) observer.endRun(run.durationSeconds)
    for (const place of places) stockCounts.get(place)!.push(counted.get(place)!)
  }

  return {
    processes: new Map([...observers].map(([id, observer]) => [id, observer.observations])),
    stockCounts,
  }
}

class ProcessObserver {
  readonly observations: ProcessObservations = { cycles: [], changeovers: [], repairs: [], failures: 0, upSeconds: 0 }
  private time = new ProcessTime()
  private mark = 0
  private downSince = 0

  see(event: Extract<LineEvent, { process: string }>): void {
    this.time.advance(event.at)
    switch (event.kind) {
      case 'started':
        this.time.processing = true
        this.mark = this.time.secondsOf('busy')
        break
      case 'finished':
        this.time.processing = false
        this.observations.cycles.push(this.time.secondsOf('busy') - this.mark)
        break
      case 'changeoverStarted':
        this.time.changing = true
        this.mark = this.time.secondsOf('changeover')
        break
      case 'changeoverFinished':
        this.time.changing = false
        this.observations.changeovers.push(this.time.secondsOf('changeover') - this.mark)
        break
      case 'down':
        this.time.down = true
        this.downSince = event.at
        this.observations.failures++
        break
      case 'up':
        this.time.down = false
        this.observations.repairs.push(event.at - this.downSince)
        break
    }
  }

  /** Whatever is under way at the end of a run is left out: a cycle, changeover or repair cut short says nothing of its length. */
  endRun(durationSeconds: number): void {
    this.time.advance(durationSeconds)
    this.observations.upSeconds += durationSeconds - this.time.secondsOf('down')
    this.time = new ProcessTime()
  }
}
