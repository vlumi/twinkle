import { describe, expect, it } from 'vitest'
import type { LineModel } from '../model/line.ts'
import type { Report } from '../run/report.ts'
import { compare, excess } from './compare.ts'

/** One process, takt 60 s. */
const line: LineModel = {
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
    service: { orders: 100, fillRate: 1, backlog: 0 },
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

describe('compare', () => {
  it('sets the measured value against the mean and the spread of the replications', () => {
    const replications = [900, 1000, 1100].map((leadTime) => report({ leadTime }))
    expect(overall(report({ leadTime: 1250 }), replications, 'lead time')).toEqual({
      measure: 'lead time',
      measured: 1250,
      predicted: 1000,
      spread: 100,
      tolerance: 300,
      holds: true,
    })
  })

  it('finds a value beyond three spreads off', () => {
    const replications = [900, 1000, 1100].map((leadTime) => report({ leadTime }))
    const comparison = overall(report({ leadTime: 1301 }), replications, 'lead time')
    expect(comparison.holds).toBe(false)
    expect(excess(comparison)).toBeCloseTo(301 / 300)
  })

  it('lets a value pass that is no further out than the furthest replication', () => {
    const replications = [...Array(20).fill(100), 80].map((throughput) => report({ throughput }))
    const comparison = overall(report({ throughput: 82 }), replications, 'throughput')
    expect(comparison.tolerance).toBeCloseTo(100 - 80 - 20 / 21)
    expect(comparison.holds).toBe(true)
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

  it('does not tell stocks apart that differ by less than one piece', () => {
    const replications = [report({ stock: 0.2 }), report({ stock: 0.2 })]
    expect(ofProcess(report({ stock: 1.1 }), replications, 'stock').holds).toBe(true)
    expect(ofProcess(report({ stock: 1.3 }), replications, 'stock').holds).toBe(false)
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
      'stock',
      'cycle time',
      'occupied',
    ])
    expect(comparisons.finishedGoods.map((each) => each.measure)).toEqual(['wait', 'stock'])
  })
})
