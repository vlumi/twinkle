import type { StockReport, TimeShares } from './report.ts'

export class Mean {
  private total = 0
  private count = 0

  add(value: number): void {
    this.total += value
    this.count++
  }

  /** Zero when nothing was added: a stage nothing passed through contributes nothing to the ladder. */
  get value(): number {
    return this.count === 0 ? 0 : this.total / this.count
  }
}

/** A stock level followed through a run: its time-weighted mean, its peak and regular samples of it. */
export class StockLevel {
  private level = 0
  private since = 0
  private area = 0
  private max = 0
  private readonly series: number[] = []
  private readonly sampleSeconds: number

  constructor(sampleSeconds: number) {
    this.sampleSeconds = sampleSeconds
  }

  change(at: number, delta: number): void {
    this.advance(at)
    this.level += delta
    this.max = Math.max(this.max, this.level)
  }

  report(durationSeconds: number): StockReport {
    this.advance(durationSeconds)
    this.series.push(...this.samplesUpTo(durationSeconds, true))
    return { mean: this.area / durationSeconds, max: this.max, series: this.series }
  }

  /** The time all pieces together have spent in the stock, up to the last change or report. */
  get pieceSeconds(): number {
    return this.area
  }

  /** A sample taken at the instant of a change shows the level after it. */
  private advance(to: number): void {
    this.series.push(...this.samplesUpTo(to, false))
    this.area += this.level * (to - this.since)
    this.since = to
  }

  private samplesUpTo(to: number, inclusive: boolean): number[] {
    const samples: number[] = []
    for (;;) {
      const next = (this.series.length + samples.length) * this.sampleSeconds
      if (next > to || (next === to && !inclusive)) return samples
      samples.push(this.level)
    }
  }
}

export type Activity = keyof TimeShares

/**
 * How a process spends its time. A breakdown overrides whatever it interrupts, and a changeover whatever
 * piece is waiting in the process, so every second is counted once.
 */
export class ProcessTime {
  processing = false
  changing = false
  down = false
  private since = 0
  private readonly seconds: Record<Activity, number> = { busy: 0, changeover: 0, down: 0, idle: 0 }

  /** Call before changing a flag, and once at the end of the run. */
  advance(to: number): void {
    this.seconds[this.activity()] += to - this.since
    this.since = to
  }

  secondsOf(activity: Activity): number {
    return this.seconds[activity]
  }

  shares(durationSeconds: number): TimeShares {
    const { busy, changeover, down, idle } = this.seconds
    return {
      busy: busy / durationSeconds,
      changeover: changeover / durationSeconds,
      down: down / durationSeconds,
      idle: idle / durationSeconds,
    }
  }

  private activity(): Activity {
    if (this.down) return 'down'
    if (this.changing) return 'changeover'
    return this.processing ? 'busy' : 'idle'
  }
}
