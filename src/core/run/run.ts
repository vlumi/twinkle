/**
 * What a line tells about itself, whether it is the simulated one or the one on the floor. Items carry an
 * identity from the moment they enter the line to the moment they are shipped; times are seconds from the
 * start of the run.
 */
export type LineEvent =
  /** The stock count at the start of a run: an item already waiting in front of a process or the customer. */
  | { at: number; kind: 'counted'; item: number; variant: string; before: string }
  | { at: number; kind: 'arrived'; item: number; variant: string }
  | { at: number; kind: 'started'; process: string; item: number }
  | { at: number; kind: 'finished'; process: string; item: number }
  | { at: number; kind: 'changeoverStarted'; process: string; variant: string }
  | { at: number; kind: 'changeoverFinished'; process: string }
  | { at: number; kind: 'down'; process: string }
  | { at: number; kind: 'up'; process: string }
  | { at: number; kind: 'ordered'; order: number; variant: string }
  | { at: number; kind: 'shipped'; item: number; order: number }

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
