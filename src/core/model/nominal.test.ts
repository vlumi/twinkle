import { describe, expect, it } from 'vitest'
import { nominalNumbers, taktSeconds } from './nominal.ts'
import { sampleLine } from './sample.ts'

describe('nominal numbers of the sample line', () => {
  const line = sampleLine()
  const numbers = nominalNumbers(line)
  const byId = Object.fromEntries(numbers.processes.map((process) => [process.id, process]))

  it('takes takt from the shift and the demand', () => {
    expect(taktSeconds(line)).toBe(56.25)
  })

  it('adds the cycle times up to the value-added time', () => {
    expect(numbers.valueAddedSeconds).toBe(20 + 46 + 42 + 46 + 30)
  })

  it("turns stock into waiting time at the customer's pace", () => {
    expect(byId.stamping!.waitingSeconds).toBe(90 * 56.25)
    expect(numbers.finishedGoodsWaitingSeconds).toBe(60 * 56.25)
  })

  it('adds waiting and value-added time up to the lead time', () => {
    const stock = 90 + 30 + 25 + 20 + 10 + 60
    expect(numbers.leadTimeSeconds).toBe(stock * 56.25 + 184)
  })

  it('takes availability from the time between failures and the time to repair', () => {
    expect(byId.welding!.availability).toBeCloseTo(7200 / 7440)
    expect(byId.packing!.availability).toBe(1)
  })

  it('spreads changeovers over the batch and downtime over the uptime', () => {
    expect(byId.stamping!.effectiveCycleSeconds).toBeCloseTo(20 + (450 * 0.8) / 30, 1)
    expect(byId.painting!.effectiveCycleSeconds).toBeCloseTo((42 + (240 * 0.8) / 30) / (3600 / 3900), 1)
    expect(byId.packing!.effectiveCycleSeconds).toBe(30)
  })

  it('names the process with the least spare capacity as the bottleneck', () => {
    expect(numbers.bottleneck).toBe('painting')
    expect(byId.painting!.utilization).toBeCloseTo(0.932, 2)
    expect(byId.painting!.capacityPerShift).toBeCloseTo(480 / 0.932, 0)
  })
})

describe('a line of one variant', () => {
  it('pays no changeovers', () => {
    const line = sampleLine()
    line.variants = [{ id: 'only', share: 1 }]
    expect(nominalNumbers(line).processes[0]!.effectiveCycleSeconds).toBe(20)
  })
})
