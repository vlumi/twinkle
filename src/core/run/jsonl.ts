import { InputError } from '../input-error.ts'
import type { LineEvent, Run, RunOrigin } from './run.ts'

type FieldType = 'number' | 'string'

/** What each kind of event has to carry besides its time. */
const FIELDS: {
  [Kind in LineEvent['kind']]: Record<Exclude<keyof Extract<LineEvent, { kind: Kind }>, 'at' | 'kind'>, FieldType>
} = {
  counted: { item: 'number', variant: 'string', before: 'string' },
  arrived: { item: 'number', variant: 'string' },
  started: { process: 'string', item: 'number' },
  finished: { process: 'string', item: 'number' },
  changeoverStarted: { process: 'string', variant: 'string' },
  changeoverFinished: { process: 'string' },
  down: { process: 'string' },
  up: { process: 'string' },
  ordered: { order: 'number', variant: 'string' },
  shipped: { item: 'number', order: 'number' },
}

const LARGEST_SEED = 2 ** 32 - 1

/** A run as lines of JSON: its origin on the first line, then one event per line. */
export function toJsonl(run: Run): string {
  const { events, ...origin } = run
  return [origin, ...events].map((line) => JSON.stringify(line)).join('\n') + '\n'
}

/**
 * Reads a run that may come from anywhere. What comes back is a run the rest of the core can take at its
 * word: every event complete for its kind, in time order, within the duration.
 */
export function fromJsonl(text: string): Run {
  const [first, ...rest] = text.split('\n').filter((line) => line.trim() !== '')
  if (first === undefined) throw new InputError('the run is empty')
  const origin = readOrigin(parse(first, 1))

  let previous = 0
  const events = rest.map((line, index) => {
    const number = index + 2
    const event = readEvent(parse(line, number), number)
    if (event.at < previous) throw new InputError(`line ${number} goes back in time`)
    if (event.at > origin.durationSeconds) throw new InputError(`line ${number} is after the end of the run`)
    previous = event.at
    return event
  })
  return { ...origin, events }
}

function parse(line: string, number: number): Record<string, unknown> {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    throw new InputError(`line ${number} is not JSON`)
  }
  if (typeof value !== 'object' || value === null) throw new InputError(`line ${number} is not an object`)
  return value as Record<string, unknown>
}

function readOrigin(value: Record<string, unknown>): RunOrigin {
  const { line, source, seed, durationSeconds } = value
  const valid =
    typeof line === 'string' &&
    (source === 'simulation' || source === 'floor') &&
    typeof seed === 'number' &&
    Number.isInteger(seed) &&
    seed >= 0 &&
    seed <= LARGEST_SEED &&
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0
  if (!valid) {
    throw new InputError('line 1 does not say where the run came from: line, source, seed, durationSeconds')
  }
  return { line, source, seed, durationSeconds }
}

function readEvent(value: Record<string, unknown>, number: number): LineEvent {
  const { at, kind } = value
  if (typeof kind !== 'string' || !Object.hasOwn(FIELDS, kind)) {
    throw new InputError(`line ${number} is not an event of a known kind`)
  }
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) {
    throw new InputError(`line ${number} has no time from the start of the run`)
  }
  const fields: Record<string, FieldType> = FIELDS[kind as LineEvent['kind']]
  for (const [field, type] of Object.entries(fields)) {
    if (typeof value[field] !== type)
      throw new InputError(`line ${number}: a ${kind} event needs "${field}", a ${type}`)
  }
  return value as LineEvent
}
