import { describe, expect, it } from 'vitest'
import type { LineModel } from '../model/line.ts'
import { sampleLine } from '../model/sample.ts'
import { sensitivities, weight } from './sensitivity.ts'

/** Never short of material or orders: process b, at 20 s a piece, sets the pace. */
const line: LineModel = {
  schemaVersion: 1,
  name: 'Test line',
  shiftSeconds: 10_000,
  supplier: { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 1 }, deliveryQuantity: 5 },
  processes: [
    {
      id: 'a',
      name: 'A',
      inbound: { capacity: 5, initialStock: 0 },
      cycleTime: { kind: 'constant', value: 10 },
      operators: 1,
    },
    {
      id: 'b',
      name: 'B',
      inbound: { capacity: 5, initialStock: 0 },
      cycleTime: { kind: 'constant', value: 20 },
      failures: { timeBetween: { kind: 'constant', value: 900 }, timeToRepair: { kind: 'constant', value: 100 } },
      operators: 1,
    },
  ],
  finishedGoods: { initialStock: 0 },
  customer: { name: 'Customer', demandPerShift: 2000 },
  variants: [{ id: 'v', share: 1 }],
  schedule: { pacemaker: 'a', batchSize: 1 },
}

const options = { seed: 1, replications: 2, durationSeconds: 100_000 }

describe('sensitivities', () => {
  const found = sensitivities(line, options)
  const of = (where: string, parameter: string) =>
    found.find((each) => each.where === where && each.parameter === parameter)!

  it('tries every parameter a process has, and none it has not', () => {
    expect(found.map((each) => `${each.where} ${each.parameter}`).toSorted()).toEqual([
      'a cycle time',
      'b cycle time',
      'b time between failures',
      'b time to repair',
    ])
  })

  it('finds the throughput falling as fast as the cycle of the bottleneck grows', () => {
    expect(of('b', 'cycle time').elasticity.throughput).toBeCloseTo((1 / 1.1 - 1) / 0.1, 1)
  })

  it('finds the throughput unmoved by a process with time to spare', () => {
    expect(of('a', 'cycle time').elasticity.throughput).toBeCloseTo(0, 2)
  })

  it('finds longer repairs costing output and rarer failures giving some back', () => {
    expect(of('b', 'time to repair').elasticity.throughput).toBeCloseTo(-0.1, 1)
    expect(of('b', 'time between failures').elasticity.throughput).toBeGreaterThan(0)
  })

  it('puts the parameter the line hinges on most first', () => {
    expect(found[0]).toMatchObject({ where: 'b', parameter: 'cycle time' })
    expect(found.map(weight)).toEqual(found.map(weight).toSorted((x, y) => y - x))
  })

  it('takes the step it is given', () => {
    const [first] = sensitivities(line, { ...options, step: 0.5 })
    expect(first!.elasticity.throughput).toBeCloseTo((1 / 1.5 - 1) / 0.5, 1)
  })

  it('is the same for the same seed', () => {
    expect(sensitivities(line, options)).toEqual(found)
  })
})

describe('sensitivities of the sample line', () => {
  it('point at painting, the bottleneck', () => {
    const [first] = sensitivities(sampleLine(), { seed: 1, replications: 10, durationSeconds: 27_000 * 2 })
    expect(first!.where).toBe('painting')
  })
})
