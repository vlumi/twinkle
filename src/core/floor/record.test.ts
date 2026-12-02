import { describe, expect, it } from 'vitest'
import { fingerprint } from '../model/fingerprint.ts'
import { sampleLine } from '../model/sample.ts'
import type { LineEvent, Run } from '../run/run.ts'
import { derivedSeed } from '../sim/random.ts'
import { simulate } from '../sim/simulate.ts'
import { ALL_EFFECTS, NO_EFFECTS } from './effects.ts'
import { recordShift } from './record.ts'

type ProcessEvent = Extract<LineEvent, { process: string }>

function eventsOf(run: Run, process: string): ProcessEvent[] {
  return run.events.filter((event): event is ProcessEvent => 'process' in event && event.process === process)
}

interface Interval {
  from: number
  to: number
}

/** The stretches between an opening event and the closing one after it; one left open runs to the end of the run. */
function intervals(run: Run, process: string, opens: LineEvent['kind'], closes: LineEvent['kind']): Interval[] {
  const found: Interval[] = []
  let from: number | undefined
  for (const event of eventsOf(run, process)) {
    if (event.kind === opens) from = event.at
    if (event.kind === closes && from !== undefined) {
      found.push({ from, to: event.at })
      from = undefined
    }
  }
  if (from !== undefined) found.push({ from, to: run.durationSeconds })
  return found
}

function overlap(a: Interval[], b: Interval[]): number {
  let total = 0
  for (const x of a) {
    for (const y of b) total += Math.max(0, Math.min(x.to, y.to) - Math.max(x.from, y.from))
  }
  return total
}

const line = sampleLine()
const ids = line.processes.map((process) => process.id)
const shift = recordShift(line, { seed: 1, effects: ALL_EFFECTS })

describe('a shift on the floor', () => {
  it('is a run of the nominal line, one shift long', () => {
    expect(shift).toMatchObject({ line: 'Bracket line', source: 'floor', seed: 1, durationSeconds: 27_000 })
  })

  it('is measured against the nominal model, not the hidden one, and says what the floor had switched on', () => {
    expect(shift.model).toBe(fingerprint(line))
    expect(shift.conditions).toEqual({ noise: true, drift: true, sharedOperator: true })
    const quiet = recordShift(line, { seed: 1, effects: { ...ALL_EFFECTS, sharedOperator: false } })
    expect(quiet.conditions).toEqual({ noise: true, drift: true, sharedOperator: false })
  })

  it('is the same shift for the same seed, and another for another', () => {
    expect(recordShift(line, { seed: 1, effects: ALL_EFFECTS })).toEqual(shift)
    expect(recordShift(line, { seed: 2, effects: ALL_EFFECTS }).events).not.toEqual(shift.events)
  })

  it('is a plain simulation of the nominal line when every effect is off', () => {
    const plain = recordShift(line, { seed: 1, effects: NO_EFFECTS })
    const simulated = simulate(line, { seed: derivedSeed(1, 'floor'), durationSeconds: 27_000 })
    expect(plain.events).toEqual(simulated.events)
  })

  it('shares no luck with a simulation of the same seed', () => {
    const plain = recordShift(line, { seed: 1, effects: NO_EFFECTS })
    const breakdowns = (events: LineEvent[]) => events.filter((event) => event.kind === 'down').map((event) => event.at)
    expect(breakdowns(plain.events)).not.toEqual(
      breakdowns(simulate(line, { seed: 1, durationSeconds: 27_000 }).events),
    )
  })

  it.each(ids)('finishes every piece %s starts, one at a time', (id) => {
    const pieces = eventsOf(shift, id).filter((event) => event.kind === 'started' || event.kind === 'finished')

    pieces.forEach((event, index) => {
      expect(event.kind).toBe(index % 2 === 0 ? 'started' : 'finished')
      if (event.kind === 'finished') expect(event.item).toBe((pieces[index - 1] as typeof event).item)
    })
    expect(pieces.length).toBeGreaterThan(100)
  })

  it.each(ids)('starts and finishes nothing at %s while it is down', (id) => {
    const down = intervals(shift, id, 'down', 'up')
    const duringDowntime = eventsOf(shift, id).filter(
      (event) =>
        (event.kind === 'started' || event.kind === 'finished') &&
        down.some((interval) => interval.from < event.at && event.at < interval.to),
    )
    expect(duringDowntime).toEqual([])
  })

  it.each(ids)('starts no piece at %s during a changeover', (id) => {
    const changeovers = intervals(shift, id, 'changeoverStarted', 'changeoverFinished')
    const cycles = intervals(shift, id, 'started', 'finished')
    expect(overlap(changeovers, cycles)).toBe(0)
  })

  it('breaks down only the processes that can fail', () => {
    const failing = ids.filter((id) => intervals(shift, id, 'down', 'up').length > 0)
    expect(failing).toEqual(['welding', 'painting'])
  })

  it('never runs the two processes that share an operator at the same time', () => {
    const stamping = intervals(shift, 'stamping', 'started', 'finished')
    const packing = intervals(shift, 'packing', 'started', 'finished')
    expect(overlap(stamping, packing)).toBe(0)
  })

  it('runs them at the same time once they no longer share the operator', () => {
    const free = recordShift(line, { seed: 1, effects: { ...ALL_EFFECTS, sharedOperator: false } })
    const stamping = intervals(free, 'stamping', 'started', 'finished')
    const packing = intervals(free, 'packing', 'started', 'finished')
    expect(overlap(stamping, packing)).toBeGreaterThan(0)
  })

  it('takes longer over a cycle late in the shift than early in it', () => {
    const drifting = recordShift(line, { seed: 1, effects: { ...NO_EFFECTS, drift: true } })
    const cycles = intervals(drifting, 'packing', 'started', 'finished')
    const meanLength = (some: Interval[]) => some.reduce((sum, each) => sum + each.to - each.from, 0) / some.length

    const early = meanLength(cycles.filter((cycle) => cycle.to < 9000))
    const late = meanLength(cycles.filter((cycle) => cycle.from > 18_000))
    expect(late / early).toBeGreaterThan(1.01)
  })
})
