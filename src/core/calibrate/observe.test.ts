import { describe, expect, it } from 'vitest'
import { sampleLine } from '../model/sample.ts'
import type { LineEvent, Run } from '../run/run.ts'
import { observe } from './observe.ts'

function runOf(events: LineEvent[], durationSeconds = 100): Run {
  return { line: 'Bracket line', model: 'any', source: 'floor', seed: 1, durationSeconds, events }
}

const line = sampleLine()

describe('observe', () => {
  it('times a cycle without the breakdown inside it', () => {
    const run = runOf([
      { at: 10, kind: 'started', process: 'welding', item: 1 },
      { at: 20, kind: 'down', process: 'welding' },
      { at: 50, kind: 'up', process: 'welding' },
      { at: 60, kind: 'finished', process: 'welding', item: 1 },
    ])

    const welding = observe([run], line).processes.get('welding')!

    expect(welding.cycles).toEqual([20])
    expect(welding.repairs).toEqual([30])
    expect(welding.failures).toBe(1)
    expect(welding.upSeconds).toBe(70)
  })

  it('times a changeover without the breakdown inside it', () => {
    const run = runOf([
      { at: 0, kind: 'changeoverStarted', process: 'painting', variant: 'right' },
      { at: 5, kind: 'down', process: 'painting' },
      { at: 15, kind: 'up', process: 'painting' },
      { at: 40, kind: 'changeoverFinished', process: 'painting' },
    ])

    expect(observe([run], line).processes.get('painting')!.changeovers).toEqual([30])
  })

  it('leaves out what the end of the run cuts short, but counts the failure', () => {
    const run = runOf([
      { at: 10, kind: 'started', process: 'welding', item: 1 },
      { at: 80, kind: 'down', process: 'welding' },
    ])

    const welding = observe([run], line).processes.get('welding')!

    expect(welding.cycles).toEqual([])
    expect(welding.repairs).toEqual([])
    expect(welding.failures).toBe(1)
    expect(welding.upSeconds).toBe(80)
  })

  it('pools runs, each starting afresh', () => {
    const cut = runOf([{ at: 90, kind: 'started', process: 'welding', item: 1 }])
    const whole = runOf([
      { at: 10, kind: 'started', process: 'welding', item: 2 },
      { at: 25, kind: 'finished', process: 'welding', item: 2 },
    ])

    const welding = observe([cut, whole], line).processes.get('welding')!

    expect(welding.cycles).toEqual([15])
    expect(welding.upSeconds).toBe(200)
  })

  it('takes nothing from a cycle, changeover or repair that was under way when the run began', () => {
    const before = runOf([{ at: 90, kind: 'down', process: 'welding' }])
    const after = runOf([
      { at: 10, kind: 'up', process: 'welding' },
      { at: 20, kind: 'finished', process: 'welding', item: 1 },
      { at: 30, kind: 'changeoverFinished', process: 'welding' },
    ])

    const welding = observe([before, after], line).processes.get('welding')!

    expect(welding).toMatchObject({ cycles: [], changeovers: [], repairs: [], failures: 1 })
  })

  it('has no stock count for a run that carries none', () => {
    const counted = runOf([{ at: 0, kind: 'counted', item: 1, variant: 'left', before: 'customer' }])
    const uncounted = runOf([{ at: 5, kind: 'down', process: 'welding' }])

    const { stockCounts } = observe([uncounted, counted], line)

    expect(stockCounts.get('customer')).toEqual([1])
    expect(stockCounts.get('welding')).toEqual([0])
  })

  it.each<[string, Run]>([
    ['a process the line does not have', runOf([{ at: 0, kind: 'down', process: 'plating' }])],
    [
      'stock in a place the line does not have',
      runOf([{ at: 0, kind: 'counted', item: 1, variant: 'left', before: 'plating' }]),
    ],
  ])('rejects a run that mentions %s', (_case, run) => {
    expect(() => observe([run], line)).toThrow('the run mentions "plating", which the line does not have')
  })

  it('counts the stock found at the start of each run', () => {
    const first = runOf([
      { at: 0, kind: 'counted', item: 1, variant: 'left', before: 'customer' },
      { at: 0, kind: 'counted', item: 2, variant: 'left', before: 'customer' },
      { at: 0, kind: 'counted', item: 3, variant: 'left', before: 'welding' },
    ])
    const second = runOf([{ at: 0, kind: 'counted', item: 1, variant: 'left', before: 'customer' }])

    const { stockCounts } = observe([first, second], line)

    expect(stockCounts.get('customer')).toEqual([2, 1])
    expect(stockCounts.get('welding')).toEqual([1, 0])
    expect(stockCounts.get('painting')).toEqual([0, 0])
  })

  it('pools what the machines of a process show, each timed on its own', () => {
    const twoBooths = sampleLine()
    twoBooths.processes[2]!.machines = 2
    const run = runOf([
      { at: 0, kind: 'started', process: 'painting', machine: 1, item: 1 },
      { at: 10, kind: 'started', process: 'painting', machine: 2, item: 2 },
      { at: 20, kind: 'down', process: 'painting', machine: 2 },
      { at: 40, kind: 'finished', process: 'painting', machine: 1, item: 1 },
      { at: 50, kind: 'up', process: 'painting', machine: 2 },
      { at: 70, kind: 'finished', process: 'painting', machine: 2, item: 2 },
    ])

    const painting = observe([run], twoBooths).processes.get('painting')!

    expect(painting.cycles).toEqual([40, 30])
    expect(painting.repairs).toEqual([30])
    expect(painting.failures).toBe(1)
    expect(painting.upSeconds).toBe(100 + 70)
  })

  it('rejects a run that mentions a machine the process does not have', () => {
    const run = runOf([{ at: 0, kind: 'down', process: 'painting', machine: 2 }])
    expect(() => observe([run], line)).toThrow('machine 2 of "painting", which has 1')
  })
})
