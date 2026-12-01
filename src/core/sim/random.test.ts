import { describe, expect, it } from 'vitest'
import type { Distribution } from '../model/distribution.ts'
import { Random } from './random.ts'

function draws(random: Random, count: number): number[] {
  return Array.from({ length: count }, () => random.next())
}

function moments(distribution: Distribution, count = 200_000): { mean: number; sd: number; min: number } {
  const random = new Random(7)
  const values = Array.from({ length: count }, () => random.sample(distribution))
  const mean = values.reduce((sum, value) => sum + value, 0) / count
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count
  return { mean, sd: Math.sqrt(variance), min: values.reduce((a, b) => Math.min(a, b)) }
}

describe('Random', () => {
  it('repeats itself for the same seed', () => {
    expect(draws(new Random(42), 5)).toEqual(draws(new Random(42), 5))
  })

  it('differs between seeds', () => {
    expect(draws(new Random(42), 5)).not.toEqual(draws(new Random(43), 5))
  })

  it('stays within [0, 1) and fills it evenly', () => {
    const values = draws(new Random(1), 100_000)
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    expect(values.reduce((sum, value) => sum + value, 0) / values.length).toBeCloseTo(0.5, 2)
  })

  it('gives a named stream that does not depend on what was drawn before', () => {
    const fresh = new Random(42)
    const used = new Random(42)
    draws(used, 100)
    expect(draws(used.stream('welding'), 5)).toEqual(draws(fresh.stream('welding'), 5))
  })

  it('gives different streams for different names', () => {
    const random = new Random(42)
    expect(draws(random.stream('welding'), 5)).not.toEqual(draws(random.stream('painting'), 5))
  })
})

describe('sampling', () => {
  it('returns a constant as it is', () => {
    expect(new Random(1).sample({ kind: 'constant', value: 30 })).toBe(30)
  })

  it('draws an exponential with the standard deviation equal to the mean', () => {
    const { mean, sd } = moments({ kind: 'exponential', mean: 50 })
    expect(mean).toBeCloseTo(50, 0)
    expect(sd).toBeCloseTo(50, 0)
  })

  it('draws a normal with the mean and standard deviation asked for', () => {
    const { mean, sd } = moments({ kind: 'normal', mean: 50, sd: 5 })
    expect(mean).toBeCloseTo(50, 1)
    expect(sd).toBeCloseTo(5, 1)
  })

  it('never draws a negative duration from a normal', () => {
    expect(moments({ kind: 'normal', mean: 10, sd: 10 }).min).toBeGreaterThan(0)
  })

  it('draws a lognormal with the mean and standard deviation of the duration itself', () => {
    const { mean, sd } = moments({ kind: 'lognormal', mean: 240, sd: 120 })
    expect(mean / 240).toBeCloseTo(1, 2)
    expect(sd / 120).toBeCloseTo(1, 1)
  })
})
