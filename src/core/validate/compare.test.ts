import { describe, expect, it } from 'vitest'
import type { LineModel } from '../model/line.ts'
import type { Report } from '../run/report.ts'
import { studentQuantile } from '../stats/quantiles.ts'
import { compare, excess } from './compare.ts'

/** One process, takt 60 s. */
const line: LineModel = {
  schemaVersion: 1,
  name: 'Test line',
  shiftSeconds: 6000,
  supplier: { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 60 }, deliveryQuantity: 1 },
  processes: [
    { id: 'a', name: 'A', inbound: { initialStock: 0 }, cycleTime: { kind: 'constant', value: 30 }, operators: 1 },
  ],
  finishedGoods: { initialStock: 0 },
  customer: { name: 'Customer', demandPerShift: 100 },
  variants: [{ id: 'v', share: 1 }],
  schedule: { pacemaker: 'a', batchSize: 1 },
}

interface Numbers {
  throughput?: number
  leadTime?: number
  wait?: number
  stock?: number
  cycle?: number
  idle?: number
}

function report(numbers: Numbers = {}): Report {
  const idle = numbers.idle ?? 0.5
  return {
    line: 'Test line',
    model: 'abc',
    source: 'simulation',
    seed: 1,
    durationSeconds: 6000,
    throughputPerShift: numbers.throughput ?? 100,
    leadTimeSeconds: numbers.leadTime ?? 1000,
    valueAddedSeconds: 30,
    processes: [
      {
        id: 'a',
        inbound: { waitingSeconds: numbers.wait ?? 600, stock: { mean: numbers.stock ?? 10, max: 20, series: [] } },
        completed: 100,
        cycleSeconds: numbers.cycle ?? 30,
        changeoverSeconds: 0,
        timeShares: { busy: 1 - idle, changeover: 0, down: 0, idle },
      },
    ],
    finishedGoods: { waitingSeconds: 0, stock: { mean: 0, max: 0, series: [] } },
    service: { orders: 100, fillRate: 1, backlog: 0, keepsUp: true },
    bottleneck: 'a',
    stockSampleSeconds: 300,
  }
}

function overall(measured: Report, replications: Report[], measure: string) {
  return compare(measured, replications, line).overall.find((each) => each.measure === measure)!
}

function ofProcess(measured: Report, replications: Report[], measure: string) {
  return compare(measured, replications, line).processes[0]!.comparisons.find((each) => each.measure === measure)!
}

/** What the rule allows for seven comparisons (one process) and this many replications, in side deviations. */
function allowedSpreads(replications: number): number {
  return studentQuantile(1 - 0.05 / (2 * 7), replications - 1) * Math.sqrt(1 + 1 / replications)
}

const spreadOut = [960, 980, 990, 1000, 1000, 1010, 1020, 1040]

describe('compare', () => {
  it('sets the measured value against the mean and the spread of the replications', () => {
    const replications = spreadOut.map((leadTime) => report({ leadTime }))
    const comparison = overall(report({ leadTime: 1050 }), replications, 'lead time')

    expect(comparison).toMatchObject({
      measure: 'lead time',
      measured: 1050,
      predicted: 1000,
      holds: true,
      sharp: true,
    })
    expect(comparison.spread).toBeCloseTo(Math.sqrt(4200 / 7))
    expect(comparison.tolerance).toBeCloseTo(allowedSpreads(8) * Math.sqrt(4200 / 7))
  })

  it('finds a value beyond the interval off, and says by how much', () => {
    const replications = spreadOut.map((leadTime) => report({ leadTime }))
    const edge = allowedSpreads(8) * Math.sqrt(4200 / 7)

    expect(overall(report({ leadTime: 1000 + edge - 1 }), replications, 'lead time').holds).toBe(true)
    const beyond = overall(report({ leadTime: 1000 + 2 * edge }), replications, 'lead time')
    expect(beyond.holds).toBe(false)
    expect(excess(beyond)).toBeCloseTo(2)
  })

  it('takes the spread on the side of the mean where the value lies', () => {
    const leaningLow = [...Array(20).fill(100), 60].map((throughput) => report({ throughput }))
    const mean = (20 * 100 + 60) / 21

    const below = overall(report({ throughput: mean - 15 }), leaningLow, 'throughput')
    const above = overall(report({ throughput: mean + 15 }), leaningLow, 'throughput')

    expect(below.holds).toBe(true)
    expect(above.holds).toBe(false)
    expect(below.tolerance).toBeGreaterThan(above.tolerance * 3)
  })

  it('does not widen the interval as replications are added', () => {
    const tolerance = (copies: number) =>
      overall(
        report(),
        Array.from({ length: copies }, () => spreadOut)
          .flat()
          .map((leadTime) => report({ leadTime })),
        'lead time',
      ).tolerance

    expect(tolerance(10)).toBeLessThan(tolerance(1))
    expect(tolerance(40)).toBeLessThan(tolerance(10))
  })

  it('cannot tell anything from a single replication, and says so', () => {
    const comparison = overall(report({ leadTime: 5000 }), [report()], 'lead time')
    expect(comparison).toMatchObject({ holds: true, sharp: false, tolerance: Number.POSITIVE_INFINITY })
  })

  it('is not sharp when chance alone moves the measure by more than a quarter of the prediction', () => {
    const wide = [600, 800, 1000, 1200, 1400].map((leadTime) => report({ leadTime }))
    const narrow = [990, 995, 1000, 1005, 1010].map((leadTime) => report({ leadTime }))
    expect(overall(report(), wide, 'lead time').sharp).toBe(false)
    expect(overall(report(), narrow, 'lead time').sharp).toBe(true)
  })

  it('finds nothing against nothing in agreement', () => {
    const idle = () => report({ cycle: 0 })
    const comparison = ofProcess(idle(), [idle(), idle()], 'cycle time')
    expect(comparison.holds).toBe(true)
    expect(excess(comparison)).toBe(0)
  })

  it('takes two percent of the prediction as agreement when the replications do not vary', () => {
    const replications = [report(), report()]
    expect(overall(report({ throughput: 102 }), replications, 'throughput').holds).toBe(true)
    expect(overall(report({ throughput: 103 }), replications, 'throughput').holds).toBe(false)
  })

  it('does not tell waits apart that differ by less than one takt', () => {
    const replications = [report({ wait: 5 }), report({ wait: 5 })]
    expect(ofProcess(report({ wait: 60 }), replications, 'wait')).toMatchObject({ tolerance: 60, holds: true })
    expect(ofProcess(report({ wait: 70 }), replications, 'wait').holds).toBe(false)
  })

  it('does not tell the stock of the line apart when it differs by less than one piece', () => {
    const replications = [report({ stock: 0.2 }), report({ stock: 0.2 })]
    expect(overall(report({ stock: 1.1 }), replications, 'stock').holds).toBe(true)
    expect(overall(report({ stock: 1.3 }), replications, 'stock').holds).toBe(false)
  })

  it('compares how much of its time a process is occupied, within two points', () => {
    const replications = [report({ idle: 0.5 }), report({ idle: 0.5 })]
    expect(ofProcess(report({ idle: 0.485 }), replications, 'occupied')).toMatchObject({ predicted: 0.5, holds: true })
    expect(ofProcess(report({ idle: 0.47 }), replications, 'occupied').holds).toBe(false)
  })

  it('compares the line, every process and the finished goods', () => {
    const comparisons = compare(report(), [report(), report()], line)
    expect(comparisons.overall.map((each) => each.measure)).toEqual(['throughput', 'lead time', 'stock'])
    expect(comparisons.processes).toHaveLength(1)
    expect(comparisons.processes[0]!.comparisons.map((each) => each.measure)).toEqual([
      'wait',
      'cycle time',
      'occupied',
    ])
    expect(comparisons.finishedGoods.map((each) => each.measure)).toEqual(['wait'])
  })
})
