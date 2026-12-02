import { describe, expect, it } from 'vitest'
import { normalQuantile, studentQuantile } from './quantiles.ts'

describe('normalQuantile', () => {
  it.each([
    [0.5, 0],
    [0.975, 1.959964],
    [0.025, -1.959964],
    [0.999, 3.090232],
    [0.0001, -3.719016],
  ])('at %f is %f', (probability, quantile) => {
    expect(normalQuantile(probability)).toBeCloseTo(quantile, 5)
  })

  it('has no answer outside the open interval', () => {
    expect(() => normalQuantile(0)).toThrow()
    expect(() => normalQuantile(1)).toThrow()
  })
})

describe('studentQuantile', () => {
  it.each([
    [0.975, 4, 2.7764],
    [0.975, 9, 2.2622],
    [0.975, 19, 2.093],
    [0.975, 49, 2.0096],
    [0.995, 9, 3.2498],
    [0.9987, 19, 3.4526],
    [0.9987, 49, 3.1665],
  ])('at %f with %d degrees of freedom is about %f', (probability, degreesOfFreedom, quantile) => {
    expect(studentQuantile(probability, degreesOfFreedom) / quantile).toBeCloseTo(1, 2)
  })

  it('comes down to the normal as the degrees of freedom grow', () => {
    expect(studentQuantile(0.975, 1e6)).toBeCloseTo(normalQuantile(0.975), 4)
  })
})
