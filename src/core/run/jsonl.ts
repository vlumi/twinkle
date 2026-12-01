import type { LineEvent, Run, RunOrigin } from './run.ts'

const KINDS: ReadonlySet<string> = new Set<LineEvent['kind']>([
  'counted',
  'arrived',
  'started',
  'finished',
  'changeoverStarted',
  'changeoverFinished',
  'down',
  'up',
  'ordered',
  'shipped',
])

/** A run as lines of JSON: its origin on the first line, then one event per line. */
export function toJsonl(run: Run): string {
  const { events, ...origin } = run
  return [origin, ...events].map((line) => JSON.stringify(line)).join('\n') + '\n'
}

export function fromJsonl(text: string): Run {
  const [first, ...rest] = text.split('\n').filter((line) => line.trim() !== '')
  if (first === undefined) throw new Error('the run is empty')
  return {
    ...readOrigin(parse(first, 1)),
    events: rest.map((line, index) => readEvent(parse(line, index + 2), index + 2)),
  }
}

function parse(line: string, number: number): Record<string, unknown> {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    throw new Error(`line ${number} is not JSON`)
  }
  if (typeof value !== 'object' || value === null) throw new Error(`line ${number} is not an object`)
  return value as Record<string, unknown>
}

function readOrigin(value: Record<string, unknown>): RunOrigin {
  const { line, source, seed, durationSeconds } = value
  const valid =
    typeof line === 'string' &&
    (source === 'simulation' || source === 'floor') &&
    typeof seed === 'number' &&
    typeof durationSeconds === 'number' &&
    durationSeconds > 0
  if (!valid) throw new Error('line 1 does not say where the run came from: line, source, seed, durationSeconds')
  return { line, source, seed, durationSeconds }
}

function readEvent(value: Record<string, unknown>, number: number): LineEvent {
  if (typeof value.at !== 'number' || typeof value.kind !== 'string' || !KINDS.has(value.kind)) {
    throw new Error(`line ${number} is not an event of a known kind`)
  }
  return value as LineEvent
}
