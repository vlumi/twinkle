import { describe, expect, it } from 'vitest'
import { recordShift } from '../floor/record.ts'
import { ALL_EFFECTS } from '../floor/effects.ts'
import { sampleLine } from '../model/sample.ts'
import { measure } from '../run/measure.ts'
import { simulate } from '../sim/simulate.ts'
import { nominalMapNumbers, reportMapNumbers } from './numbers.ts'

const line = sampleLine()

describe('the nominal numbers of a map', () => {
  const numbers = nominalMapNumbers(line)
  const painting = numbers.processes[2]!

  it('come from the model alone', () => {
    expect(numbers.source).toBe('nominal')
    expect(numbers.bottleneck).toBe('painting')
    expect(numbers.valueAddedSeconds).toBe(182)
  })

  it('show the stock on hand and how long it lasts', () => {
    expect(painting.inbound).toEqual({ stock: 25, waitingSeconds: 25 * 56.25 })
    expect(numbers.finishedGoods).toEqual({ stock: 60, waitingSeconds: 60 * 56.25 })
  })

  it('show each process as its data box does', () => {
    expect(painting.cycleSeconds).toBe(42)
    expect(painting.changeoverSeconds).toBe(240)
    expect(painting.uptime).toBeCloseTo(3600 / 3900)
    expect(painting.load).toBeCloseTo(0.932, 2)
    expect(numbers.processes[1]!.changeoverSeconds).toBe(0)
  })

  it('expect the demand to be met when every process has the capacity', () => {
    expect(numbers.throughputPerShift).toBe(480)
  })

  it('expect no more than the bottleneck can make, and show it fully loaded', () => {
    const overloaded = sampleLine()
    overloaded.customer.demandPerShift = 600
    const short = nominalMapNumbers(overloaded)
    expect(short.throughputPerShift).toBeCloseTo(27_000 / 52.43, 0)
    expect(short.processes[2]!.load).toBe(1)
  })
})

describe('the numbers of a map from a report', () => {
  it('are called simulated when the run was', () => {
    const report = measure(simulate(line, { seed: 1, durationSeconds: 27_000 }), line)
    const numbers = reportMapNumbers(report)
    const painting = numbers.processes[2]!

    expect(numbers.source).toBe('simulated')
    expect(numbers.leadTimeSeconds).toBe(report.leadTimeSeconds)
    expect(numbers.bottleneck).toBe(report.bottleneck)
    expect(painting.inbound.stock).toBe(report.processes[2]!.inbound.stock.mean)
    expect(painting.changeoverSeconds).toBeCloseTo(240)
    expect(painting.uptime).toBeCloseTo(1 - report.processes[2]!.timeShares.down)
    expect(painting.load).toBeCloseTo(1 - report.processes[2]!.timeShares.idle)
  })

  it('are called measured when the run came from the floor', () => {
    const report = measure(recordShift(line, { seed: 1, effects: ALL_EFFECTS }), line)
    expect(reportMapNumbers(report).source).toBe('measured')
  })
})
