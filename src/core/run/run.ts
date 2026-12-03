/**
 * What a line tells about itself, whether it is the simulated one or the one on the floor. Items carry an
 * identity from the moment they enter the line to the moment they are shipped; times are seconds from the
 * start of the run.
 */
export type LineEvent =
  /** The stock count at the start of a run: an item already waiting in front of a process or the customer. */
  | { at: number; kind: 'counted'; item: number; variant: string; before: string }
  | { at: number; kind: 'arrived'; item: number; variant: string }
  | (AtProcess & { at: number; kind: 'started'; item: number })
  | (AtProcess & { at: number; kind: 'finished'; item: number })
  | (AtProcess & { at: number; kind: 'changeoverStarted'; variant: string })
  | (AtProcess & { at: number; kind: 'changeoverFinished' })
  | (AtProcess & { at: number; kind: 'down' })
  | (AtProcess & { at: number; kind: 'up' })
  | { at: number; kind: 'ordered'; order: number; variant: string }
  | { at: number; kind: 'shipped'; item: number; order: number }

export interface AtProcess {
  process: string
  /** Which of the machines of the process, counted from 1; absent where the process has one. */
  machine?: number
}

export type RunSource = 'simulation' | 'floor'

export interface RunOrigin {
  /** The name of the line, for people. */
  line: string
  /** The fingerprint of the model the run is a run of: what a simulation simulated, what a floor shift is measured against. */
  model: string
  source: RunSource
  seed: number
  durationSeconds: number
  /** Whatever else it takes to make the run again, such as the effects the floor had switched on. */
  conditions?: Record<string, boolean>
}

export interface Run extends RunOrigin {
  /** In time order. */
  events: LineEvent[]
}

export function originOf(run: Run): RunOrigin {
  const { events: _events, ...origin } = run
  return origin
}
