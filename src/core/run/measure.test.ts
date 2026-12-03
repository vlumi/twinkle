import { describe, expect, it } from 'vitest'
import type { LineModel } from '../model/line.ts'
import { measure } from './measure.ts'
import type { LineEvent, Run } from './run.ts'

function lineOf(...ids: string[]): LineModel {
  return {
    schemaVersion: 1,
    name: 'Test line',
    shiftSeconds: 100,
    supplier: { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 10 }, deliveryQuantity: 1 },
    processes: ids.map((id) => ({
      id,
      name: id,
      inbound: { initialStock: 0 },
      cycleTime: { kind: 'constant', value: 20 },
      operators: 1,
    })),
    finishedGoods: { initialStock: 0 },
    customer: { name: 'Customer', demandPerShift: 5 },
    variants: [{ id: 'v', share: 1 }],
    schedule: { pacemaker: ids[0]!, batchSize: 1 },
  }
}

function runOf(events: LineEvent[]): Run {
  return { line: 'Test line', model: 'abc', source: 'simulation', seed: 1, durationSeconds: 100, events }
}

describe('measure, on a run of one process written out by hand', () => {
  const report = measure(
    runOf([
      { at: 0, kind: 'counted', item: 1, variant: 'v', before: 'a' },
      { at: 0, kind: 'started', process: 'a', item: 1 },
      { at: 10, kind: 'arrived', item: 2, variant: 'v' },
      { at: 20, kind: 'finished', process: 'a', item: 1 },
      { at: 20, kind: 'started', process: 'a', item: 2 },
      { at: 30, kind: 'down', process: 'a' },
      { at: 40, kind: 'up', process: 'a' },
      { at: 50, kind: 'finished', process: 'a', item: 2 },
      { at: 60, kind: 'ordered', order: 1, variant: 'v' },
      { at: 60, kind: 'shipped', item: 1, order: 1 },
      { at: 70, kind: 'ordered', order: 2, variant: 'v' },
      { at: 70, kind: 'shipped', item: 2, order: 2 },
      { at: 80, kind: 'ordered', order: 3, variant: 'v' },
    ]),
    lineOf('a'),
    { stockSampleSeconds: 25 },
  )
  const process = report.processes[0]!

  it('carries the origin of the run', () => {
    expect(report).toMatchObject({
      line: 'Test line',
      model: 'abc',
      source: 'simulation',
      seed: 1,
      durationSeconds: 100,
    })
  })

  it('measures the wait in front of the process', () => {
    expect(process.inbound.waitingSeconds).toBe((0 + 10) / 2)
    expect(process.inbound.stock.mean).toBe(10 / 100)
    expect(process.inbound.stock.max).toBe(1)
  })

  it('leaves the breakdown out of the cycle time', () => {
    expect(process.cycleSeconds).toBe(20)
    expect(process.completed).toBe(2)
  })

  it('splits the time of the process into busy, down and idle', () => {
    expect(process.timeShares).toEqual({ busy: 0.4, changeover: 0, down: 0.1, idle: 0.5 })
  })

  it('measures finished goods', () => {
    expect(report.finishedGoods.waitingSeconds).toBe((40 + 20) / 2)
    expect(report.finishedGoods.stock.mean).toBe((40 + 20) / 100)
    expect(report.finishedGoods.stock.max).toBe(2)
  })

  it('samples the stock, a change at the instant of a sample included', () => {
    expect(report.finishedGoods.stock.series).toEqual([0, 1, 2, 0, 0])
    expect(process.inbound.stock.series).toEqual([0, 0, 0, 0, 0])
  })

  it('adds the ladder up to the lead time', () => {
    expect(report.valueAddedSeconds).toBe(20)
    expect(report.leadTimeSeconds).toBe(5 + 20 + 30)
  })

  it('scales the output to a shift', () => {
    expect(report.throughputPerShift).toBe(2)
  })

  it('counts the orders served from stock and those left waiting', () => {
    expect(report.service).toMatchObject({ orders: 3, fillRate: 2 / 3, backlog: 1 })
  })

  it('calls the only process the bottleneck', () => {
    expect(report.bottleneck).toBe('a')
  })
})

describe('measure', () => {
  it('counts the wait of a piece still waiting at the end, where a mean over the pieces that left would miss it', () => {
    const report = measure(
      runOf([
        { at: 0, kind: 'arrived', item: 1, variant: 'v' },
        { at: 0, kind: 'arrived', item: 2, variant: 'v' },
        { at: 10, kind: 'started', process: 'a', item: 1 },
      ]),
      lineOf('a'),
    )
    expect(report.processes[0]!.inbound.waitingSeconds).toBe(10 + 100)
  })

  it('gives no wait for a buffer that nothing left', () => {
    const report = measure(runOf([{ at: 0, kind: 'arrived', item: 1, variant: 'v' }]), lineOf('a'))
    expect(report.processes[0]!.inbound.waitingSeconds).toBe(0)
  })

  it('counts a changeover as its own share, and a breakdown inside it as down', () => {
    const report = measure(
      runOf([
        { at: 10, kind: 'changeoverStarted', process: 'a', variant: 'v' },
        { at: 20, kind: 'down', process: 'a' },
        { at: 25, kind: 'up', process: 'a' },
        { at: 40, kind: 'changeoverFinished', process: 'a' },
      ]),
      lineOf('a'),
    )
    expect(report.processes[0]!.timeShares).toEqual({ busy: 0, changeover: 0.25, down: 0.05, idle: 0.7 })
    expect(report.processes[0]!.changeoverSeconds).toBe(25)
  })

  it('hands a piece from one process to the buffer of the next, and from the last to finished goods', () => {
    const report = measure(
      runOf([
        { at: 0, kind: 'arrived', item: 1, variant: 'v' },
        { at: 0, kind: 'started', process: 'a', item: 1 },
        { at: 10, kind: 'finished', process: 'a', item: 1 },
        { at: 40, kind: 'started', process: 'b', item: 1 },
        { at: 50, kind: 'finished', process: 'b', item: 1 },
      ]),
      lineOf('a', 'b'),
    )
    expect(report.processes[1]!.inbound.waitingSeconds).toBe(30)
    expect(report.finishedGoods.stock.mean).toBe(0.5)
  })

  it('counts stock found in front of the customer at the start', () => {
    const report = measure(runOf([{ at: 0, kind: 'counted', item: 1, variant: 'v', before: 'customer' }]), lineOf('a'))
    expect(report.finishedGoods.stock.mean).toBe(1)
  })

  it('counts a piece that is still in the process at the end as busy time, not as a cycle', () => {
    const report = measure(
      runOf([
        { at: 0, kind: 'arrived', item: 1, variant: 'v' },
        { at: 90, kind: 'started', process: 'a', item: 1 },
      ]),
      lineOf('a'),
    )
    expect(report.processes[0]!.timeShares.busy).toBe(0.1)
    expect(report.processes[0]!.completed).toBe(0)
    expect(report.processes[0]!.cycleSeconds).toBe(0)
  })

  it('names the most occupied process as the bottleneck', () => {
    const report = measure(
      runOf([
        { at: 0, kind: 'started', process: 'a', item: 1 },
        { at: 30, kind: 'finished', process: 'a', item: 1 },
        { at: 30, kind: 'started', process: 'b', item: 1 },
        { at: 90, kind: 'finished', process: 'b', item: 1 },
      ]),
      lineOf('a', 'b'),
    )
    expect(report.bottleneck).toBe('b')
  })

  it('names no bottleneck when two processes are equally occupied', () => {
    const report = measure(
      runOf([
        { at: 0, kind: 'started', process: 'a', item: 1 },
        { at: 30, kind: 'finished', process: 'a', item: 1 },
        { at: 30, kind: 'started', process: 'b', item: 1 },
        { at: 61, kind: 'finished', process: 'b', item: 1 },
      ]),
      lineOf('a', 'b'),
    )
    expect(report.bottleneck).toBeNull()
  })

  it('says whether the line made what was ordered', () => {
    const made = (pieces: number): LineEvent[] =>
      Array.from({ length: pieces }, (_, item) => [
        { at: item * 10, kind: 'started' as const, process: 'a', item },
        { at: item * 10 + 5, kind: 'finished' as const, process: 'a', item },
      ]).flat()
    const ordered: LineEvent[] = Array.from({ length: 100 }, (_, order) => ({
      at: 1000 + order,
      kind: 'ordered',
      order,
      variant: 'v',
    }))

    expect(measure(runOf([...made(99), ...ordered]), lineOf('a')).service.keepsUp).toBe(true)
    expect(measure(runOf([...made(90), ...ordered]), lineOf('a')).service.keepsUp).toBe(false)
  })

  it('rejects a run that mentions a process the line does not have', () => {
    const run = runOf([{ at: 0, kind: 'down', process: 'x' }])
    expect(() => measure(run, lineOf('a'))).toThrow('"x"')
  })

  it('shares the time of a process out over its machines', () => {
    const line = lineOf('a')
    line.processes[0]!.machines = 2
    const report = measure(
      runOf([
        { at: 0, kind: 'started', process: 'a', machine: 1, item: 1 },
        { at: 0, kind: 'down', process: 'a', machine: 2 },
        { at: 50, kind: 'up', process: 'a', machine: 2 },
        { at: 50, kind: 'started', process: 'a', machine: 2, item: 2 },
        { at: 60, kind: 'finished', process: 'a', machine: 1, item: 1 },
        { at: 80, kind: 'finished', process: 'a', machine: 2, item: 2 },
      ]),
      line,
    )

    expect(report.processes[0]).toMatchObject({
      completed: 2,
      cycleSeconds: 45,
      timeShares: { busy: 0.45, changeover: 0, down: 0.25, idle: 0.3 },
    })
  })

  it('rejects a run that mentions a machine the process does not have', () => {
    const run = runOf([{ at: 0, kind: 'down', process: 'a', machine: 3 }])
    expect(() => measure(run, lineOf('a'))).toThrow('machine 3 of "a", which has 1')
  })
})
