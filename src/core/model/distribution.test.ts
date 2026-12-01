import { describe, expect, it } from 'vitest'
import { coefficientOfVariation, mean, scaled, standardDeviation, type Distribution } from './distribution.ts'

const distributions: Distribution[] = [
  { kind: 'constant', value: 30 },
  { kind: 'exponential', mean: 30 },
  { kind: 'normal', mean: 30, sd: 6 },
  { kind: 'lognormal', mean: 30, sd: 6 },
]

describe('a distribution', () => {
  it('has a mean', () => {
    expect(distributions.map(mean)).toEqual([30, 30, 30, 30])
  })

  it('has a spread, none for a constant and the mean for an exponential', () => {
    expect(distributions.map(standardDeviation)).toEqual([0, 30, 6, 6])
    expect(distributions.map(coefficientOfVariation)).toEqual([0, 1, 0.2, 0.2])
  })

  it.each(distributions)('keeps its shape when scaled: $kind', (distribution) => {
    const stretched = scaled(distribution, 1.5)
    expect(stretched.kind).toBe(distribution.kind)
    expect(mean(stretched)).toBe(45)
    expect(coefficientOfVariation(stretched)).toBeCloseTo(coefficientOfVariation(distribution))
  })
})
