import { describe, expect, it } from 'vitest'
import type { LineModel } from '../model/line.ts'
import { fingerprint } from '../model/fingerprint.ts'
import { rank, rankScenarios, tryScenarios } from './rank.ts'
import type { Scenario } from './scenario.ts'

/** Never short of material or orders: b sets the pace at 20 s a piece, with exponential times all round. */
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
      cycleTime: { kind: 'exponential', mean: 15 },
      operators: 1,
    },
    {
      id: 'b',
      name: 'B',
      inbound: { capacity: 5, initialStock: 0 },
      cycleTime: { kind: 'exponential', mean: 20 },
      operators: 1,
    },
  ],
  finishedGoods: { initialStock: 0 },
  customer: { name: 'Customer', demandPerShift: 2000 },
  variants: [{ id: 'v', share: 1 }],
  schedule: { pacemaker: 'a', batchSize: 1 },
}

const fasterB: Scenario = { name: 'Faster b', changes: [{ target: 'b', lever: 'cycle time', value: 16 }] }
const muchFasterB: Scenario = { name: 'Much faster b', changes: [{ target: 'b', lever: 'cycle time', value: 10 }] }
const slowerB: Scenario = { name: 'Slower b', changes: [{ target: 'b', lever: 'cycle time', value: 25 }] }
const nothing: Scenario = { name: 'Nothing', changes: [] }
const biggerBuffer: Scenario = { name: 'Bigger buffer', changes: [{ target: 'b', lever: 'buffer capacity', value: 6 }] }

const options = { measure: 'throughput', seed: 1, replications: 10, durationSeconds: 20_000 } as const

describe('rankScenarios', () => {
  const ranking = rankScenarios(line, [slowerB, fasterB, nothing, muchFasterB], options)
  const names = ranking.scenarios.map((each) => each.scenario.name)

  it('puts the scenario with the most output first when ranking on throughput', () => {
    expect(names).toEqual(['Much faster b', 'Faster b', 'Nothing', 'Slower b'])
  })

  it('puts the scenario with the least first when ranking on lead time or stock', () => {
    const byStock = rankScenarios(line, [slowerB, muchFasterB, nothing], { ...options, measure: 'stock' })
    const stocks = byStock.scenarios.map((each) => each.measures.stock)
    expect(stocks).toEqual(stocks.toSorted((a, b) => a - b))
    expect(byStock.measure).toBe('stock')
  })

  it('gives the change against the baseline as a share of it', () => {
    const faster = ranking.scenarios.find((each) => each.scenario === fasterB)!
    expect(faster.change).toBeCloseTo(faster.measures.throughput / ranking.baseline.measures.throughput - 1)
    expect(faster.change).toBeGreaterThan(0.1)
    expect(ranking.scenarios.find((each) => each.scenario === slowerB)!.change).toBeLessThan(-0.1)
  })

  it('finds a scenario that changes nothing equal to the baseline, and not clear of it', () => {
    const same = ranking.scenarios.find((each) => each.scenario === nothing)!
    expect(same.measures).toEqual(ranking.baseline.measures)
    expect(same).toMatchObject({ change: 0, clear: false })
  })

  it('finds a real difference clear of chance', () => {
    expect(ranking.scenarios.find((each) => each.scenario === fasterB)!.clear).toBe(true)
    expect(ranking.scenarios.find((each) => each.scenario === slowerB)!.clear).toBe(true)
  })

  it('calls nothing clear on the strength of one replication, however large the difference', () => {
    const thin = rankScenarios(line, [muchFasterB, slowerB], { ...options, replications: 1 })
    expect(thin.scenarios.map((each) => each.clear)).toEqual([false, false])
    expect(thin.scenarios[0]!.change).toBeGreaterThan(0.1)
  })

  it('asks more of a difference seen through few replications than through many', () => {
    const clearAt = (replications: number) =>
      rankScenarios(line, [biggerBuffer], { ...options, replications, durationSeconds: 5000 }).scenarios[0]!.clear
    expect(clearAt(2)).toBe(false)
    expect(clearAt(40)).toBe(true)
  })

  it('says where the bottleneck is before and after', () => {
    expect(ranking.baseline.bottleneck).toBe('b')
    expect(ranking.scenarios.find((each) => each.scenario === muchFasterB)!.bottleneck).toBe('a')
    expect(ranking.scenarios.find((each) => each.scenario === slowerB)!.bottleneck).toBe('b')
  })

  it('says that a line short of its orders does not keep up', () => {
    expect(ranking.baseline.keepsUp).toBe(false)
  })

  it('names the model, the seed, the replications and the duration it was made with', () => {
    expect(ranking.model).toBe(fingerprint(line))
    expect(ranking.prediction).toEqual({ seed: 1, replications: 10, durationSeconds: 20_000 })
  })

  it('says whether the bottleneck moved, by which process it is and not by what it is called', () => {
    const moved = (scenario: Scenario) => ranking.scenarios.find((each) => each.scenario === scenario)!.bottleneckMoved
    expect(moved(muchFasterB)).toBe(true)
    expect(moved(slowerB)).toBe(false)
    expect(moved(nothing)).toBe(false)
  })

  it('reads a ranking on any measure from the same trials, without simulating again', () => {
    const trials = tryScenarios(line, [slowerB, fasterB, nothing, muchFasterB], options)
    expect(rank(trials, 'throughput')).toEqual(ranking)
    const byStock = rank(trials, 'stock')
    expect(byStock.measure).toBe('stock')
    expect(byStock.scenarios.map((each) => each.measures)).toEqual(
      expect.arrayContaining(ranking.scenarios.map((each) => each.measures)),
    )
  })

  it('is the same ranking for the same seed', () => {
    expect(rankScenarios(line, [slowerB, fasterB, nothing, muchFasterB], options)).toEqual(ranking)
  })

  it('ranks nothing when there is nothing to rank', () => {
    expect(rankScenarios(line, [], options).scenarios).toEqual([])
  })
})
